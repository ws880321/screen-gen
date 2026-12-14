/**
 * 通用数据加工：从原始记录（records）或其他数据集生成派生数据集。
 *
 * 目标是让“汇总、比率、取列”由工具算，而不是作者手算后写死：
 *
 *   "derive": {
 *     "teams": {
 *       "source": "records",
 *       "filter": { "问题": "今年前三季度各团队的出勤请假情况" },
 *       "groupBy": "团队名称",
 *       "sum": { "驻地": "总驻地出勤天数", "请假": "总请假天数" },
 *       "compute": { "出勤率": "round({驻地}/({驻地}+{请假})*100,1)" },
 *       "sort": { "by": "出勤率", "dir": "desc" }
 *     },
 *     "teamNames": { "source": "teams", "pluck": "团队名称" }
 *   }
 *
 * 表达式只支持四则运算、括号、字段引用 {字段} 和 round/abs/min/max，
 * 不做 eval，避免执行任意代码。
 */

import { citiesOf, fullCityName, shortCityName, shortProvinceName } from './geo-index.mjs'
import { normalizeProvince } from './map-names.mjs'
import { parseNumber } from './numbers.mjs'

const FORBIDDEN_NAMES = new Set(['__proto__', 'prototype', 'constructor'])
const AGGREGATES = ['sum', 'count', 'avg', 'min', 'max', 'distinct']
const OPS = new Set(['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'in', 'nin', 'contains', 'exists'])
const FUNCS = new Set(['round', 'abs', 'min', 'max'])

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

/**
 * 读取字段。
 *
 * 先按字面键取（CSV 表头里可能就叫 "a.b"），取不到再按点号路径下钻。
 * 这样字面点号列名和嵌套对象都能读。
 */
export function readField(row, field) {
  if (row == null || typeof row !== 'object') return undefined
  if (Object.prototype.hasOwnProperty.call(row, field)) return row[field]
  if (!field.includes('.')) return undefined
  let value = row
  for (const part of field.split('.')) {
    if (value == null || typeof value !== 'object') return undefined
    value = value[part]
  }
  return value
}

function truthyNumber(value) {
  return parseNumber(value)
}

/**
 * 分类字段判断用的严格数值：只认 number 和纯数字字符串。
 * parseNumber("1月") 会得到 1，不能用来区分“标签列”和“数值列”。
 */
function strictNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string') return null
  const text = value.trim().replace(/,/g, '')
  if (!/^-?\d+(?:\.\d+)?$/.test(text)) return null
  return Number(text)
}

/** 比较相等：两边都能解析成数字时按数值比（"1,234" == 1234），否则按字符串。 */
function looseEquals(a, b) {
  const blankA = a == null || a === ''
  const blankB = b == null || b === ''
  if (blankA || blankB) return blankA && blankB
  const na = parseNumber(a)
  const nb = parseNumber(b)
  if (na != null && nb != null) return na === nb
  return String(a) === String(b)
}

/** 数值比较；任一侧无法解析为数字时视为不匹配。 */
function compareNumber(a, b, test) {
  const na = parseNumber(a)
  const nb = parseNumber(b)
  return na != null && nb != null && test(na, nb)
}

/* ---------------- 过滤 ---------------- */

function normalizeFilter(filter) {
  if (!filter) return []
  if (Array.isArray(filter)) {
    return filter.map(item => ({
      field: String(item?.field ?? ''),
      op: String(item?.op || 'eq'),
      value: item?.value,
    })).filter(item => item.field)
  }
  if (!isPlainObject(filter)) return []
  const rules = []
  for (const [field, cond] of Object.entries(filter)) {
    if (isPlainObject(cond) && !Array.isArray(cond)) {
      for (const [op, value] of Object.entries(cond)) rules.push({ field, op, value })
    }
    else if (Array.isArray(cond)) {
      rules.push({ field, op: 'in', value: cond })
    }
    else {
      rules.push({ field, op: 'eq', value: cond })
    }
  }
  return rules
}

/**
 * 过滤值里的状态变量。
 *
 *   filter: { stage_id: "{stage}" }
 *
 * 轴当前值等于 allKey（或 "*"）时整条规则被丢弃，表示「全部」不过滤；
 * 其余情况把 {轴名} 换成当前值。没有 state 的屏幕写 {轴名} 直接报错，
 * 避免拿字面量 "{stage}" 去匹配数据而静默筛空。
 */
function resolveStateValue(raw, stateValues, axisByName, errors, label) {
  if (typeof raw !== 'string' || !raw.includes('{')) {
    return raw === '*' ? { drop: true } : { drop: false, value: raw }
  }
  if (!axisByName) {
    errors.push(`derive.${label}.filter: 过滤值 "${raw}" 使用了状态变量，但屏幕没有定义 state`)
    return null
  }
  const exact = raw.match(/^\{([^{}]+)\}$/)
  if (exact) {
    const name = exact[1].trim()
    const axis = axisByName.get(name)
    if (!axis) {
      errors.push(`derive.${label}.filter: 未知状态轴 "${name}"`)
      return null
    }
    if (!stateValues || stateValues[name] === undefined) {
      errors.push(`derive.${label}.filter: 状态轴 "${name}" 没有值`)
      return null
    }
    const value = stateValues[name]
    if (value === '*' || (axis.allKey !== null && axis.allKey !== undefined && String(value) === String(axis.allKey))) {
      return { drop: true }
    }
    return { drop: false, value }
  }
  const missing = []
  const text = raw.replace(/\{([^{}]+)\}/g, (match, name) => {
    const key = name.trim()
    const axis = axisByName.get(key)
    if (!axis || !stateValues || stateValues[key] === undefined) {
      missing.push(key)
      return match
    }
    return String(stateValues[key])
  })
  if (missing.length) {
    errors.push(`derive.${label}.filter: 未知状态轴 "${missing.join(', ')}"`)
    return null
  }
  return { drop: false, value: text }
}

function resolveStateFilter(rules, stateValues, axisByName, errors, label) {
  if (!axisByName) return rules
  const out = []
  for (const rule of rules) {
    const resolved = resolveStateValue(rule.value, stateValues, axisByName, errors, label)
    if (!resolved || resolved.drop) continue
    out.push({ ...rule, value: resolved.value })
  }
  return out
}

function matches(row, rules, errors, label) {
  for (const rule of rules) {
    if (!OPS.has(rule.op)) {
      errors.push(`derive.${label}: 不支持的过滤操作 "${rule.op}"`)
      return false
    }
    const actual = readField(row, rule.field)
    const target = rule.value
    let ok = false
    switch (rule.op) {
      case 'eq': ok = looseEquals(actual, target); break
      case 'ne': ok = !looseEquals(actual, target); break
      case 'gt': ok = compareNumber(actual, target, (a, b) => a > b); break
      case 'gte': ok = compareNumber(actual, target, (a, b) => a >= b); break
      case 'lt': ok = compareNumber(actual, target, (a, b) => a < b); break
      case 'lte': ok = compareNumber(actual, target, (a, b) => a <= b); break
      case 'in': ok = Array.isArray(target) && target.some(v => looseEquals(actual, v)); break
      case 'nin': ok = Array.isArray(target) && !target.some(v => looseEquals(actual, v)); break
      case 'contains': ok = String(actual ?? '').includes(String(target ?? '')); break
      case 'exists': ok = actual !== undefined && actual !== null && actual !== ''; break
      default: ok = false
    }
    if (!ok) return false
  }
  return true
}

/* ---------------- 表达式 ---------------- */

function tokenize(expr) {
  const tokens = []
  let i = 0
  while (i < expr.length) {
    const ch = expr[i]
    if (/\s/.test(ch)) { i += 1; continue }
    if ('+-*/%(),'.includes(ch)) { tokens.push({ t: ch }); i += 1; continue }
    if (ch === '{') {
      const end = expr.indexOf('}', i)
      if (end < 0) throw new Error(`表达式缺少 "}"：${expr}`)
      tokens.push({ t: 'ref', v: expr.slice(i + 1, end).trim() })
      i = end + 1
      continue
    }
    const num = expr.slice(i).match(/^\d+(?:\.\d+)?/)
    if (num) { tokens.push({ t: 'num', v: Number(num[0]) }); i += num[0].length; continue }
    const id = expr.slice(i).match(/^[A-Za-z_]\w*/)
    if (id) { tokens.push({ t: 'id', v: id[0] }); i += id[0].length; continue }
    throw new Error(`表达式含无法识别的字符 "${ch}"：${expr}`)
  }
  return tokens
}

/** 把表达式编译成 AST；语法错误直接抛。 */
export function compileExpression(expr) {
  const tokens = tokenize(expr)
  let pos = 0
  const peek = () => tokens[pos]
  const next = () => tokens[pos++]
  const expect = (type) => {
    const token = next()
    if (!token || token.t !== type) throw new Error(`表达式语法错误：${expr}`)
    return token
  }

  function parseExpression() {
    let left = parseTerm()
    while (peek() && (peek().t === '+' || peek().t === '-')) {
      const op = next().t
      left = { kind: 'bin', op, left, right: parseTerm() }
    }
    return left
  }

  function parseTerm() {
    let left = parseFactor()
    while (peek() && (peek().t === '*' || peek().t === '/' || peek().t === '%')) {
      const op = next().t
      left = { kind: 'bin', op, left, right: parseFactor() }
    }
    return left
  }

  function parseFactor() {
    if (peek() && peek().t === '-') {
      next()
      return { kind: 'neg', value: parseFactor() }
    }
    if (peek() && peek().t === '+') {
      next()
      return parseFactor()
    }
    return parsePrimary()
  }

  function parsePrimary() {
    const token = next()
    if (!token) throw new Error(`表达式不完整：${expr}`)
    if (token.t === 'num') return { kind: 'num', value: token.v }
    if (token.t === 'ref') {
      if (!token.v) throw new Error(`表达式有空字段引用：${expr}`)
      return { kind: 'ref', field: token.v }
    }
    if (token.t === '(') {
      const node = parseExpression()
      expect(')')
      return node
    }
    if (token.t === 'id') {
      if (!FUNCS.has(token.v)) {
        throw new Error(`不支持的函数 "${token.v}"（可用：${[...FUNCS].join(' / ')}）`)
      }
      const args = []
      expect('(')
      if (peek() && peek().t !== ')') {
        args.push(parseExpression())
        while (peek() && peek().t === ',') {
          next()
          args.push(parseExpression())
        }
      }
      expect(')')
      const [minArgs, maxArgs] = token.v === 'round'
        ? [1, 2]
        : token.v === 'abs' ? [1, 1] : [1, Infinity]
      if (args.length < minArgs || args.length > maxArgs) {
        throw new Error(`函数 ${token.v} 的参数个数不正确：${expr}`)
      }
      return { kind: 'call', name: token.v, args }
    }
    throw new Error(`表达式语法错误：${expr}`)
  }

  const ast = parseExpression()
  if (pos !== tokens.length) throw new Error(`表达式有多余内容：${expr}`)
  return ast
}

/** 收集表达式里引用的 {字段}，用于运行时提示「字段不存在」 */
function collectRefs(ast, out = new Set()) {
  if (!ast || typeof ast !== 'object') return out
  if (ast.kind === 'ref') out.add(ast.field)
  else if (ast.kind === 'neg') collectRefs(ast.value, out)
  else if (ast.kind === 'bin') {
    collectRefs(ast.left, out)
    collectRefs(ast.right, out)
  }
  else if (ast.kind === 'call') {
    for (const arg of ast.args) collectRefs(arg, out)
  }
  return out
}

function containsDivision(ast) {
  if (!ast || typeof ast !== 'object') return false
  if (ast.kind === 'bin' && (ast.op === '/' || ast.op === '%')) return true
  if (ast.kind === 'bin' || ast.kind === 'neg') return containsDivision(ast.left) || containsDivision(ast.right) || containsDivision(ast.value)
  if (ast.kind === 'call') return (ast.args || []).some(containsDivision)
  return false
}

function evaluate(ast, row) {
  switch (ast.kind) {
    case 'num': return ast.value
    case 'ref': return truthyNumber(readField(row, ast.field))
    case 'neg': {
      const value = evaluate(ast.value, row)
      return value == null ? null : -value
    }
    case 'bin': {
      const a = evaluate(ast.left, row)
      const b = evaluate(ast.right, row)
      if (a == null || b == null) return null
      switch (ast.op) {
        case '+': return a + b
        case '-': return a - b
        case '*': return a * b
        case '/': return b === 0 ? null : a / b
        case '%': return b === 0 ? null : a % b
        default: return null
      }
    }
    case 'call': {
      const args = ast.args.map(arg => evaluate(arg, row))
      if (args.some(value => value == null)) return null
      switch (ast.name) {
        case 'round': {
          const digits = Math.max(0, Math.min(6, Math.floor(args[1] ?? 0)))
          const factor = 10 ** digits
          return Math.round(args[0] * factor) / factor
        }
        case 'abs': return Math.abs(args[0])
        case 'min': return Math.min(...args)
        case 'max': return Math.max(...args)
        default: return null
      }
    }
    default: return null
  }
}

/* ---------------- 聚合 ---------------- */

function aggregateRows(rows, node, label, errors) {
  const out = {}
  for (const agg of AGGREGATES) {
    const spec = node[agg]
    if (spec === undefined) continue
    if (!isPlainObject(spec)) {
      errors.push(`derive.${label}.${agg} 必须是对象：{ 输出字段: 输入字段 }`)
      continue
    }
    for (const [field, input] of Object.entries(spec)) {
      if (FORBIDDEN_NAMES.has(field)) {
        errors.push(`derive.${label}.${agg} 的输出字段 "${field}" 不合法`)
        continue
      }
      if (agg === 'count' && input === true) {
        out[field] = rows.length
        continue
      }
      const fields = Array.isArray(input) ? input : [input]
      if (fields.some(item => typeof item !== 'string')) {
        errors.push(`derive.${label}.${agg}.${field} 必须是字段名或字段名数组`)
        continue
      }
      const values = []
      for (const row of rows) {
        if (agg === 'sum') {
          // 多字段求和：把几列相加
          let total = 0
          let seen = false
          for (const name of fields) {
            const number = truthyNumber(readField(row, name))
            if (number != null) { total += number; seen = true }
          }
          if (seen) values.push(total)
        }
        else {
          const raw = readField(row, fields[0])
          if (agg === 'count') {
            if (raw !== undefined && raw !== null && String(raw).trim() !== '') values.push(1)
          }
          else if (agg === 'distinct') {
            if (raw !== undefined && raw !== null && String(raw).trim() !== '') values.push(String(raw))
          }
          else {
            const number = truthyNumber(raw)
            if (number != null) values.push(number)
          }
        }
      }
      if (agg === 'sum') out[field] = values.reduce((a, b) => a + b, 0)
      else if (agg === 'count') out[field] = values.length
      else if (agg === 'distinct') out[field] = new Set(values).size
      else if (agg === 'avg') out[field] = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null
      // 不用 Math.min(...values)：几十万行会超过 V8 的参数上限
      else if (agg === 'min') out[field] = values.length ? values.reduce((a, b) => Math.min(a, b)) : null
      else if (agg === 'max') out[field] = values.length ? values.reduce((a, b) => Math.max(a, b)) : null
    }
  }
  return out
}

function firstNumericField(row) {
  for (const key of Object.keys(row || {})) {
    if (truthyNumber(row[key]) != null) return key
  }
  return null
}

function compareValues(a, b, dir) {
  if (a === b) return 0
  if (a === null || a === undefined) return -1 * dir
  if (b === null || b === undefined) return dir
  const na = truthyNumber(a)
  const nb = truthyNumber(b)
  if (na != null && nb != null && na !== nb) return (na - nb) * dir
  return String(a).localeCompare(String(b), 'zh-Hans-CN') * dir
}

/** select 投影：输出字段 → 源字段；危险输出名直接跳过（由 validateSelect 统一报一次） */
function projectRow(row, selectNode) {
  const out = {}
  for (const [to, from] of Object.entries(selectNode)) {
    if (FORBIDDEN_NAMES.has(to)) continue
    out[to] = readField(row, from)
  }
  return out
}

/**
 * select + sort 一起排序：键先看投影后的输出字段，取不到再回源行。
 * 这样 {name, value} 这种改名/裁列后按 value 排、和混用源字段的多键排序都成立。
 */
function comparePairs(a, b, rules) {
  for (const rule of rules) {
    const key = rule && (rule.by || rule.key)
    if (!key) continue
    const valueOf = pair => (Object.prototype.hasOwnProperty.call(pair.out, key)
      ? pair.out[key]
      : readField(pair.source, key))
    const diff = compareValues(valueOf(a), valueOf(b), rule.dir === 'desc' ? -1 : 1)
    if (diff) return diff
  }
  return 0
}

/* ---------------- 主流程 ---------------- */

function resolveSource(name, datasets, derived) {
  if (name === 'records') return datasets.records
  const short = name.startsWith('datasets.') ? name.slice('datasets.'.length) : name
  if (derived.has(short)) return derived.get(short)
  if (Object.prototype.hasOwnProperty.call(datasets, short)) return datasets[short]
  return undefined
}

function evaluateNode(name, node, datasets, derived, errors, warnings, stateContext = {}) {
  if (!isPlainObject(node)) throw new Error('配置必须是对象')
  const sourceName = node.source || 'records'
  const source = resolveSource(sourceName, datasets, derived)
  if (source === undefined) throw new Error(`source "${sourceName}" 不存在`)
  if (Array.isArray(source)) {
    // ok
  }
  else if (isPlainObject(source)) {
    // 对象数据集按单行处理
  }
  else {
    throw new Error(`source "${sourceName}" 必须是记录数组或对象`)
  }

  const inputRows = Array.isArray(source) ? source : [source]
  const rules = resolveStateFilter(
    normalizeFilter(node.filter),
    stateContext.stateValues,
    stateContext.axisByName,
    errors,
    name,
  )
  const rows = inputRows.filter(row => matches(row, rules, errors, name))

  const groupBy = Array.isArray(node.groupBy) ? node.groupBy : node.groupBy ? [node.groupBy] : []
  for (const field of groupBy) {
    if (FORBIDDEN_NAMES.has(field)) errors.push(`derive.${name}.groupBy 的字段 "${field}" 不合法`)
  }
  const buckets = new Map()
  for (const row of rows) {
    const key = JSON.stringify(groupBy.map(field => readField(row, field) ?? null))
    if (!buckets.has(key)) buckets.set(key, [])
    buckets.get(key).push(row)
  }
  if (!buckets.size && groupBy.length) {
    buckets.set(JSON.stringify(groupBy.map(() => null)), [])
  }

  // 表达式只编译一次：逐行加工时不会因为行数多而重复报同一个语法错误
  const computeEntries = []
  if (node.compute !== undefined) {
    if (!isPlainObject(node.compute)) {
      errors.push(`derive.${name}.compute 必须是对象`)
    }
    else {
      for (const [field, expr] of Object.entries(node.compute)) {
        if (FORBIDDEN_NAMES.has(field)) {
          errors.push(`derive.${name}.compute 的输出字段 "${field}" 不合法`)
          continue
        }
        if (typeof expr !== 'string') {
          errors.push(`derive.${name}.compute.${field} 必须是表达式字符串`)
          continue
        }
        try {
          const ast = compileExpression(expr)
          computeEntries.push([field, ast, collectRefs(ast)])
        }
        catch (e) {
          errors.push(`derive.${name}.compute.${field}: ${e.message}`)
        }
      }
    }
  }
  // select 先投影（改名 / 裁列），compute 再基于投影结果计算：表达式里写的是 select
  // 之后的字段名（如 总驻地出勤天数 → 驻地出勤），未选中的源字段仍可回退读取。
  // 计算出来的字段会保留在结果里，不会被 select 丢掉。
  const selectNode = isPlainObject(node.select) ? node.select : null
  if (node.select && !selectNode) errors.push(`derive.${name}.select 必须是对象`)
  if (selectNode) {
    for (const to of Object.keys(selectNode)) {
      if (FORBIDDEN_NAMES.has(to)) errors.push(`derive.${name}.select 的输出字段 "${to}" 不合法`)
    }
  }

  // 表达式引用了数据里根本没有的字段时，结果会静默变成 null（KPI 全 0、图表全空）。
  // 运行时按行检查并只提示一次，别让字段名写错悄悄产出「看起来能跑」的坏数据。
  const warnedMissing = new Set()
  const applyCompute = (target, source = target) => {
    // 表达式优先读当前行（select 后的字段 / 聚合结果），取不到回退到加工前的行
    const scope = source === target ? target : { ...source, ...target }
    for (const [field, ast, refs] of computeEntries) {
      const value = evaluate(ast, scope)
      target[field] = value
      scope[field] = value
      for (const ref of refs) {
        if (warnedMissing.has(`${field}\u0000${ref}`)) continue
        if (readField(scope, ref) !== undefined) continue
        warnedMissing.add(`${field}\u0000${ref}`)
        warnings.push(`derive.${name}.compute.${field}: 字段「${ref}」在数据里不存在，结果为 null`)
      }
    }
  }

  const project = row => (selectNode ? projectRow(row, selectNode) : { ...row })

  const hasAggregate = AGGREGATES.some(key => node[key] !== undefined)
  // 每项保留 out（最终行）与 source（加工前的行）：sort 可以按被 select 裁掉的源字段排
  const computed = []
  if (!groupBy.length && !hasAggregate) {
    // 不分组也不聚合：逐行加工（select / compute / sort / limit），不要压成一行
    for (const row of rows) {
      const out = project(row)
      applyCompute(out, row)
      computed.push({ out, source: row })
    }
  }
  else {
    for (const bucketRows of buckets.values()) {
      const row = {}
      if (groupBy.length) {
        for (const field of groupBy) {
          // 不赋值到 __proto__ 之类的键：那会改写行对象的原型而不是加一个字段
          if (FORBIDDEN_NAMES.has(field)) continue
          const value = bucketRows.length ? readField(bucketRows[0], field) : null
          row[field] = value ?? null
        }
      }
      Object.assign(row, aggregateRows(bucketRows, node, name, errors))
      const out = project(row)
      applyCompute(out, row)
      computed.push({ out, source: row })
    }
  }

  // 整列都算成 null 几乎一定是字段名写错或源数据缺失：提示出来，别让屏幕静默变成 0 / 空
  if (computed.length) {
    for (const [field, ast] of computeEntries) {
      const nulls = computed.filter(pair => pair.out[field] === null || pair.out[field] === undefined).length
      if (nulls === computed.length) {
        warnings.push(`derive.${name}.compute.${field}: 所有行的结果都是 null，检查字段名或源数据`)
      }
      else if (nulls > 0 && containsDivision(ast)) {
        warnings.push(`derive.${name}.compute.${field}: ${nulls}/${computed.length} 行为 null，可能是分母为 0；请补零分母兜底或确认口径`)
      }
    }
  }

  // sort 的键可以是最终输出字段，也可以是被 select 裁掉的源字段；
  // 逐条按「输出优先、源字段兜底」解析，混合规则也不会静默失效。
  const sortRules = Array.isArray(node.sort) ? node.sort : node.sort ? [node.sort] : []
  const ordered = sortRules.length
    ? computed.slice().sort((a, b) => comparePairs(a, b, sortRules))
    : computed
  let result = ordered.map(pair => pair.out)

  // limit 始终在排序之后：先截断再排序会留下「不是前 N」的结果
  if (Number.isFinite(node.limit) && node.limit > 0) result = result.slice(0, Math.floor(node.limit))

  if (node.pluck !== undefined) {
    if (typeof node.pluck !== 'string') errors.push(`derive.${name}.pluck 必须是字段名`)
    else return result.map(row => readField(row, node.pluck))
  }

  if (node.shape === 'series') {
    let category = node.category || (groupBy.length === 1 ? groupBy[0] : null)
    if (!category && result.length) {
      // 没写 category 时用第一行的第一个非数值字段（分组结果的组名通常就是它）。
      // 这里必须用严格数值判断：parseNumber("1月") 会得到 1，会把月份标签当成指标。
      const keys = Object.keys(result[0])
      category = keys.find(key => strictNumber(readField(result[0], key)) == null)
    }
    if (typeof category !== 'string' || !category) {
      errors.push(`derive.${name}: shape 为 series 时必须指定 category（分类字段）`)
      return result
    }
    const categories = result.map(row => readField(row, category) ?? null)
    let fields = []
    if (node.series !== undefined) {
      if (!isPlainObject(node.series)) {
        errors.push(`derive.${name}.series 必须是对象：{ 系列名: 字段名 }`)
      }
      else {
        fields = Object.entries(node.series)
      }
    }
    else {
      // 未指定系列：把除分类外的数值列都画上
      const keys = new Set()
      for (const row of result) for (const key of Object.keys(row)) keys.add(key)
      for (const key of keys) {
        if (key === category || AGGREGATES.includes(key)) continue
        if (result.some(row => truthyNumber(readField(row, key)) != null)) fields.push([key, key])
      }
    }
    const series = fields.map(([label, field]) => ({
      name: label,
      data: result.map(row => truthyNumber(readField(row, field))),
    }))
    return { categories, series }
  }

  if (node.shape === 'map') {
    if (typeof node.key !== 'string' || !node.key) {
      errors.push(`derive.${name}: shape 为 map 时必须指定 key（键字段）`)
      return result
    }
    const out = {}
    for (const row of result) {
      const key = readField(row, node.key)
      if (key === undefined || key === null || key === '') continue
      if (FORBIDDEN_NAMES.has(String(key))) continue
      out[String(key)] = row
    }
    return out
  }

  if (node.shape === 'scope') {
    if (typeof node.key !== 'string' || !node.key) {
      errors.push(`derive.${name}: shape 为 scope 时必须指定 key（键字段）`)
      return result
    }
    if (typeof node.national !== 'string' || !node.national) {
      errors.push(`derive.${name}: shape 为 scope 时必须指定 national（全国汇总数据集名）`)
      return result
    }
    const national = resolveSource(node.national, datasets, derived)
    if (!isPlainObject(national)) {
      errors.push(`derive.${name}: national "${node.national}" 必须是单行对象（先用 shape=object 汇总）`)
      return result
    }
    let scaleFields
    if (node.scale === undefined) {
      scaleFields = Object.keys(national).filter(key => truthyNumber(national[key]) != null)
    }
    else if (!Array.isArray(node.scale) || node.scale.some(field => typeof field !== 'string')) {
      errors.push(`derive.${name}.scale 必须是字段名数组`)
      return result
    }
    else {
      scaleFields = node.scale.slice()
    }
    const carryFields = Array.isArray(node.carry) ? node.carry.filter(field => typeof field === 'string') : []
    if (node.carry !== undefined && !Array.isArray(node.carry)) {
      errors.push(`derive.${name}.carry 必须是字段名数组`)
    }
    const shareBy = typeof node.shareBy === 'string' && node.shareBy ? node.shareBy : scaleFields[0]
    if (!shareBy) {
      errors.push(`derive.${name}: 无法确定份额字段，请设置 shareBy 或 scale`)
      return result
    }
    const digits = Math.max(0, Math.min(6, Number.isInteger(node.round) ? node.round : 2))
    const roundTo = value => {
      const factor = 10 ** digits
      return Math.round(value * factor) / factor
    }
    let nationalShare = truthyNumber(national[shareBy])
    // national 常是 KPI 汇总（k1..kn），不一定带 shareBy 字段。这时退回
    // 各分组 shareBy 之和做分母，否则所有地区都会乘 0。
    if (nationalShare == null) {
      const total = result.reduce((sum, row) => {
        const value = truthyNumber(readField(row, shareBy))
        return value == null ? sum : sum + value
      }, 0)
      if (total > 0) nationalShare = total
      else warnings.push(`derive.${name}: 全国汇总与分组数据都没有份额字段 "${shareBy}"，份额按 0 处理`)
    }
    const out = { nation: { ...national, share: 1 } }
    for (const row of result) {
      const key = readField(row, node.key)
      if (key === undefined || key === null || key === '') continue
      const groupShare = truthyNumber(readField(row, shareBy))
      if (groupShare == null) {
        warnings.push(`derive.${name}: 行 "${key}" 缺少份额字段 "${shareBy}"，按 0 处理`)
      }
      const share = nationalShare ? (groupShare ?? 0) / nationalShare : 0
      const scoped = { ...national }
      for (const field of scaleFields) {
        const value = truthyNumber(national[field])
        if (value != null) scoped[field] = roundTo(value * share)
      }
      for (const field of carryFields) {
        if (readField(row, field) !== undefined) scoped[field] = readField(row, field)
      }
      scoped.share = roundTo(share)
      if (!FORBIDDEN_NAMES.has(String(key))) out[String(key)] = scoped
    }
    return out
  }

  /**
   * shape=tree：全国 → 省 → 市三层。
   *
   *   { nation: { 全部: {...} },
   *     广东:   { 全部: {...}, 广州市: {...} } }
   *
   * 直接用筛选后的原始行分组聚合，而不是把已经聚合过的行再加一遍，
   * 否则 avg/min/max 会算错。省/市键用简称，regions 默认输出全称（地图 feature 名）。
   */
  if (node.shape === 'tree') {
    const groupFields = Array.isArray(node.groupBy) ? node.groupBy : node.groupBy ? [node.groupBy] : []
    const provinceField = typeof node.provinceField === 'string' && node.provinceField
      ? node.provinceField
      : groupFields[0]
    const cityField = typeof node.cityField === 'string' && node.cityField
      ? node.cityField
      : groupFields[1]
    if (!provinceField || !cityField) {
      errors.push(`derive.${name}: shape 为 tree 时必须指定 provinceField / cityField（或 groupBy 两个字段）`)
      return result
    }
    const allKey = typeof node.allKey === 'string' && node.allKey ? node.allKey : '全部'
    const fullNames = node.fullNames !== false
    const digits = Math.max(0, Math.min(6, Number.isInteger(node.round) ? node.round : 2))
    const roundTo = value => {
      const factor = 10 ** digits
      return Number.isFinite(value) ? Math.round(value * factor) / factor : value
    }
    // regions 默认只带 name/value；地图 Tooltip 需要多字段时用 carry 把
    // 聚合结果挂到 regions[].fields，避免为了一个悬浮窗再派生一份平行数组。
    const carryFields = Array.isArray(node.carry) ? node.carry.filter(field => typeof field === 'string') : []
    if (node.carry !== undefined && !Array.isArray(node.carry)) {
      errors.push(`derive.${name}.carry 必须是字段名数组`)
    }
    const carryOf = row => {
      if (!carryFields.length) return undefined
      const fields = {}
      for (const field of carryFields) {
        const value = readField(row, field)
        if (value !== undefined) fields[field] = value
      }
      return Object.keys(fields).length ? fields : undefined
    }

    const aggregate = subset => {
      const row = aggregateRows(subset, node, name, errors)
      applyCompute(row)
      return row
    }

    const provinceGroups = new Map()
    const cityGroups = new Map()
    for (const row of rows) {
      const provinceRaw = readField(row, provinceField)
      if (provinceRaw === undefined || provinceRaw === null || String(provinceRaw).trim() === '') continue
      const province = shortProvinceName(provinceRaw)
      if (!provinceGroups.has(province)) {
        provinceGroups.set(province, { rows: [], cities: new Map(), standalone: 0 })
      }
      const group = provinceGroups.get(province)
      group.rows.push(row)
      const cityRaw = readField(row, cityField)
      const cityText = cityRaw === undefined || cityRaw === null ? '' : String(cityRaw).trim()
      if (!cityText || cityText === allKey) {
        group.standalone += 1
        continue
      }
      const city = shortCityName(cityText, province)
      if (!group.cities.has(city)) group.cities.set(city, [])
      group.cities.get(city).push(row)
    }

    const shareBy = typeof node.shareBy === 'string' && node.shareBy
      ? node.shareBy
      : firstNumericField(aggregate(rows)) || 'value'
    const valueOf = row => truthyNumber(readField(row, shareBy))
    const nation = aggregate(rows)
    const nationValue = valueOf(nation)
    if (nationValue == null) {
      warnings.push(`derive.${name}: 全国汇总缺少数值字段 "${shareBy}"，份额将按 0 计算`)
    }

    const sortRule = Array.isArray(node.sort) ? node.sort[0] : node.sort
    const sortField = typeof sortRule?.by === 'string' ? sortRule.by : shareBy
    const sortDir = sortRule?.dir === 'asc' ? 1 : -1
    const limit = Number.isFinite(node.limit) && node.limit > 0 ? Math.floor(node.limit) : Infinity

    const entriesOf = (cityMap, province) => {
      const list = []
      for (const [city, cityRows] of cityMap) {
        const row = aggregate(cityRows)
        const value = valueOf(row)
        if (value == null) warnings.push(`derive.${name}: 城市「${city}」缺少数值字段 "${shareBy}"`)
        list.push({ city, row, value: value ?? 0 })
      }
      list.sort((a, b) => {
        const va = truthyNumber(readField(a.row, sortField)) ?? a.value
        const vb = truthyNumber(readField(b.row, sortField)) ?? b.value
        if (va === vb) return 0
        return (va > vb ? 1 : -1) * sortDir
      })
      return list.slice(0, limit).map(({ city, row, value }) => {
        const entry = {
          name: fullNames ? fullCityName(city, province) : city,
          short: city,
          value: roundTo(value),
        }
        const fields = carryOf(row)
        if (fields) entry.fields = fields
        return entry
      })
    }

    const out = { nation: {} }
    const provinceEntries = [...provinceGroups].map(([province, group]) => {
      const row = aggregate(group.rows)
      const entry = {
        name: normalizeProvince(province),
        short: province,
        value: roundTo(valueOf(row) ?? 0),
      }
      const fields = carryOf(row)
      if (fields) entry.fields = fields
      return entry
    })
    provinceEntries.sort((a, b) => (a.value === b.value ? 0 : (a.value > b.value ? 1 : -1)) * sortDir)
    const pctOf = ratio => roundTo(ratio * 100)
    const nationEntry = {
      ...nation,
      share: 1,
      sharePct: 100,
      // 聚合态在「省内占比」这个口径下就是 100%，保证按层绑定的字段每一层都存在
      shareOfProvince: 1,
      shareOfProvincePct: 100,
      regions: provinceEntries.slice(0, limit),
    }
    nationEntry.rank = nationEntry.regions
    out.nation[allKey] = nationEntry
    // 轴值常用「全国」而不是内部键 nation；两种写法都能 bind
    const provinceAllKey = typeof node.provinceAllKey === 'string' && node.provinceAllKey
      ? node.provinceAllKey
      : '全国'
    out[provinceAllKey] = out.nation

    for (const [province, group] of provinceGroups) {
      const provinceRow = aggregate(group.rows)
      const provinceValue = valueOf(provinceRow)
      const regions = entriesOf(group.cities, province)
      if (group.cities.size && group.standalone > 0) {
        // 有省合计行又给城市明细分组时容易重复计数；只提示，不改数
        warnings.push(`derive.${name}: 省「${province}」同时有 ${group.standalone} 行无城市明细的数据，省级合计与城市合计可能重复计数`)
      }
      const provinceShare = nationValue ? (provinceValue ?? 0) / nationValue : 0
      const provinceEntry = {
        ...provinceRow,
        share: roundTo(provinceShare),
        sharePct: pctOf(provinceShare),
        shareOfProvince: 1,
        shareOfProvincePct: 100,
        regions,
        rank: regions,
      }
      const provinceNode = { [allKey]: provinceEntry }
      const addCity = (city, row, value) => {
        const share = nationValue ? (value ?? 0) / nationValue : 0
        const shareOfProvince = provinceValue ? (value ?? 0) / provinceValue : 0
        const leaf = {
          ...row,
          share: roundTo(share),
          sharePct: pctOf(share),
          shareOfProvince: roundTo(shareOfProvince),
          shareOfProvincePct: pctOf(shareOfProvince),
          // 地图/排行的 bind 在市级状态下仍要能读到所在省的明细
          regions,
          rank: regions,
        }
        provinceNode[city] = leaf
        // 轴值可能写全称（广州市）；给出全称别名，bind 不用关心写法
        const cityFull = fullCityName(city, province)
        if (cityFull && cityFull !== city) provinceNode[cityFull] = leaf
      }
      for (const [city, cityRows] of group.cities) {
        const row = aggregate(cityRows)
        addCity(city, row, valueOf(row))
      }
      // 省内有地市边界但数据没覆盖的城市：补零行，保证市级状态的 bind 能解析；
      // regions/rank 仍只含有数据的城市，避免空城市刷屏。
      const zeroRow = aggregate([])
      applyCompute(zeroRow)
      for (const city of citiesOf(province)) {
        if (!group.cities.has(city.short)) addCity(city.short, { ...zeroRow }, 0)
      }
      out[province] = provinceNode
      // 轴值可能写全称（广东省）；同时给出全称别名，bind 不用关心写法
      const provinceFull = normalizeProvince(province)
      if (provinceFull !== province) out[provinceFull] = provinceNode
    }
    return out
  }

  if (node.shape === 'object') {
    if (result.length > 1) warnings.push(`derive.${name}: shape 为 object，但有 ${result.length} 行，只取第一行`)
    return result[0] || {}
  }
  return result
}

function collectNumbers(value, out = []) {
  if (typeof value === 'number') {
    if (Number.isFinite(value)) out.push(value)
    return out
  }
  if (typeof value === 'string') {
    const number = parseNumber(value)
    if (number != null) out.push(number)
    return out
  }
  if (Array.isArray(value)) {
    for (const item of value) collectNumbers(item, out)
    return out
  }
  if (isPlainObject(value)) {
    for (const item of Object.values(value)) collectNumbers(item, out)
  }
  return out
}

/**
 * 执行 spec.derive，把结果写进 doc.datasets。
 *
 * overrides 里的名字来自 --data.datasets：按文档约定 --data 优先，
 * 同名派生数据集直接跳过，不当作冲突。
 *
 * @returns {{names:string[], numbers:number[]}}
 */
export function applyDerives(doc, {
  errors = [],
  warnings = [],
  overrides = new Set(),
  stateValues = null,
  axisByName = null,
} = {}) {
  const config = doc?.derive
  if (config === undefined) return { names: [], numbers: [] }
  if (!isPlainObject(config)) {
    errors.push('derive 必须是对象：{ "数据集名": { ...规则 } }')
    return { names: [], numbers: [] }
  }
  if (!isPlainObject(doc.datasets)) doc.datasets = {}
  const datasets = doc.datasets
  const derived = new Map()
  const names = []
  for (const [name, node] of Object.entries(config)) {
    if (FORBIDDEN_NAMES.has(name)) {
      errors.push(`derive 数据集名 "${name}" 不合法`)
      continue
    }
    if (Object.prototype.hasOwnProperty.call(datasets, name)) {
      if (overrides.has(name)) continue // --data.datasets 显式覆盖，按数据文件执行
      errors.push(`derive "${name}" 与 datasets 中的同名数据集冲突，请改名`)
      continue
    }
    try {
      const value = evaluateNode(name, node, datasets, derived, errors, warnings, {
        stateValues,
        axisByName,
      })
      derived.set(name, value)
      datasets[name] = value
      names.push(name)
    }
    catch (e) {
      errors.push(`derive "${name}" 失败：${e.message}`)
    }
  }
  const numbers = []
  for (const name of names) collectNumbers(datasets[name], numbers)
  return { names, numbers }
}
