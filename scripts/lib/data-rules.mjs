/**
 * 需求数据规则（dataRules）校验：
 * 支持安全算术表达式 + 路径引用 + sum(path[, field]) / abs / min / max / round / count。
 * 不执行 eval，只解析白名单语法；规则在 requirements 门禁里作为 must 规则阻断。
 *
 * 示例：
 *   { "id": "D-active", "expr": "\"activeStats-employee-month[0].value\" - \"activeStats-employee-month[1].value\" - \"activeStats-employee-month[2].value\"", "equals": 0, "tolerance": 0.05 }
 *   { "id": "D-share", "expr": "sum(\"models-employee-month\", \"sharePct\")", "equals": 100, "tolerance": 0.5 }
 *   { "id": "D-peak", "expr": "\"kpi-employee-month.k5.value\" < \"kpi-employee-month.k6.value\"", "equals": true }
 */

import { applyDerives } from './derive.mjs'

const COMPARE_OPS = ['==', '!=', '>=', '<=', '>', '<']

/** 合并 spec.datasets 与 --data，构造可寻址的数据视图。 */
export function createDatasetStore(spec, data) {
  const store = {}
  const assign = obj => {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return
    Object.assign(store, obj)
  }
  assign(spec?.datasets)
  if (data && typeof data === 'object') {
    if (Array.isArray(data)) { store.records = data; return store }
    assign(data.datasets)
    if (Array.isArray(data.records)) store.records = data.records
    for (const [key, value] of Object.entries(data)) {
      if (['datasets', 'records', 'widgets', 'charts', 'dataStatus', 'asOf', 'version', 'quality'].includes(key)) continue
      store[key] = value
    }
  }
  return store
}

function splitPath(path) {
  const out = []
  let clean = String(path ?? '').trim()
  if (!clean) return out
  if (clean.startsWith('datasets.')) clean = clean.slice('datasets.'.length)
  const re = /([^.[\]]+)|\[(\d+)\]/g
  let m
  while ((m = re.exec(clean))) out.push(m[1] !== undefined ? m[1] : Number(m[2]))
  return out
}

export function resolveDataPath(store, path) {
  const keys = splitPath(path)
  if (!keys.length) return undefined
  let cur = store
  for (const key of keys) {
    if (cur == null) return undefined
    if (Array.isArray(cur) && typeof key === 'number') { cur = cur[key]; continue }
    if (typeof cur !== 'object' || !Object.prototype.hasOwnProperty.call(cur, key)) return undefined
    cur = cur[key]
  }
  return cur
}

export function sumValue(value, field) {
  if (value == null) return null
  if (Array.isArray(value)) {
    let total = 0
    for (const item of value) {
      let n
      if (field) n = item && typeof item === 'object' ? item[field] : undefined
      else n = item
      const num = typeof n === 'number' ? n : (typeof n === 'string' && n.trim() !== '' && Number.isFinite(Number(n)) ? Number(n) : NaN)
      if (Number.isFinite(num)) total += num
    }
    return total
  }
  if (typeof value === 'object') {
    if (field) {
      const item = value[field]
      const num = Number(item)
      return Number.isFinite(num) ? num : null
    }
    let total = 0
    let count = 0
    for (const item of Object.values(value)) {
      const num = Number(item)
      if (Number.isFinite(num)) { total += num; count += 1 }
    }
    return count ? total : null
  }
  const num = Number(value)
  return Number.isFinite(num) ? num : null
}

function countValue(value, field) {
  if (value == null) return 0
  if (Array.isArray(value)) {
    if (!field) return value.length
    return value.filter(item => item && typeof item === 'object' && item[field] !== undefined).length
  }
  if (typeof value === 'object') return Object.keys(value).length
  return 1
}

function tokenize(src) {
  const tokens = []
  let i = 0
  const text = String(src ?? '')
  while (i < text.length) {
    const ch = text[i]
    if (/\s/.test(ch)) { i += 1; continue }
    if (/[0-9.]/.test(ch) && /[0-9]/.test(ch)) {
      const m = text.slice(i).match(/^\d+(?:\.\d+)?/)
      tokens.push({ t: 'num', v: Number(m[0]) })
      i += m[0].length
      continue
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch
      let j = i + 1
      let out = ''
      while (j < text.length && text[j] !== quote) {
        if (text[j] === '\\' && j + 1 < text.length) { out += text[j + 1]; j += 2 }
        else { out += text[j]; j += 1 }
      }
      if (j >= text.length) throw new Error('字符串未闭合')
      tokens.push({ t: 'str', v: out })
      i = j + 1
      continue
    }
    const two = text.slice(i, i + 2)
    if (COMPARE_OPS.includes(two)) { tokens.push({ t: 'op', v: two }); i += 2; continue }
    if ('+-*/(),'.includes(ch)) { tokens.push({ t: 'op', v: ch }); i += 1; continue }
    if (/[A-Za-z_]/.test(ch)) {
      const m = text.slice(i).match(/^[A-Za-z_][A-Za-z0-9_]*/)
      tokens.push({ t: 'id', v: m[0] })
      i += m[0].length
      continue
    }
    if (COMPARE_OPS.includes(ch)) { tokens.push({ t: 'op', v: ch }); i += 1; continue }
    throw new Error(`表达式包含非法字符「${ch}」`)
  }
  return tokens
}

function parseExpression(src) {
  const tokens = tokenize(src)
  let pos = 0
  const peek = () => tokens[pos]
  const eat = (v) => {
    const token = tokens[pos]
    if (!token || (v !== undefined && token.v !== v)) return null
    pos += 1
    return token
  }
  function parseComparison() {
    let left = parseAdd()
    while (peek() && peek().t === 'op' && ['==', '!=', '>=', '<=', '>', '<'].includes(peek().v)) {
      const op = eat().v
      const right = parseAdd()
      left = { t: 'cmp', op, left, right }
    }
    return left
  }
  function parseAdd() {
    let left = parseMul()
    while (peek() && peek().t === 'op' && (peek().v === '+' || peek().v === '-')) {
      const op = eat().v
      left = { t: 'bin', op, left, right: parseMul() }
    }
    return left
  }
  function parseMul() {
    let left = parseUnary()
    while (peek() && peek().t === 'op' && (peek().v === '*' || peek().v === '/')) {
      const op = eat().v
      left = { t: 'bin', op, left, right: parseUnary() }
    }
    return left
  }
  function parseUnary() {
    if (peek() && peek().t === 'op' && (peek().v === '-' || peek().v === '+')) {
      const op = eat().v
      const arg = parseUnary()
      return op === '-' ? { t: 'neg', arg } : arg
    }
    return parsePrimary()
  }
  function parsePrimary() {
    const token = peek()
    if (!token) throw new Error('表达式不完整')
    if (token.t === 'num') { eat(); return { t: 'num', v: token.v } }
    if (token.t === 'str') { eat(); return { t: 'str', v: token.v } }
    if (token.t === 'id') {
      eat()
      if (peek() && peek().t === 'op' && peek().v === '(') {
        eat('(')
        const args = []
        if (!(peek() && peek().t === 'op' && peek().v === ')')) {
          args.push(parseComparison())
          while (peek() && peek().t === 'op' && peek().v === ',') {
            eat(',')
            args.push(parseComparison())
          }
        }
        if (!eat(')')) throw new Error('函数缺少右括号')
        return { t: 'call', name: token.v.toLowerCase(), args }
      }
      return { t: 'ref', path: token.v }
    }
    if (token.t === 'op' && token.v === '(') {
      eat('(')
      const expr = parseComparison()
      if (!eat(')')) throw new Error('缺少右括号')
      return expr
    }
    throw new Error(`意外的 token「${token.v}」`)
  }
  const ast = parseComparison()
  if (pos < tokens.length) throw new Error(`表达式末尾有多余内容「${tokens[pos].v}」`)
  return ast
}

function evalArgs(args, store) {
  return args.map(arg => evalNode(arg, store))
}

function rawStringArg(node, fallback) {
  if (!node) return fallback
  if (node.t === 'str') return node.v
  if (node.t === 'ref') return node.path
  return fallback
}

function evalNode(node, store) {
  if (!node) return null
  if (node.t === 'num') return node.v
  if (node.t === 'str') return resolveDataPath(store, node.v)
  if (node.t === 'ref') return resolveDataPath(store, node.path)
  if (node.t === 'neg') {
    const v = evalNode(node.arg, store)
    return typeof v === 'number' ? -v : null
  }
  if (node.t === 'bin') {
    const a = evalNode(node.left, store)
    const b = evalNode(node.right, store)
    if (typeof a !== 'number' || typeof b !== 'number') return null
    if (node.op === '+') return a + b
    if (node.op === '-') return a - b
    if (node.op === '*') return a * b
    if (node.op === '/') return b === 0 ? null : a / b
    return null
  }
  if (node.t === 'cmp') {
    const a = evalNode(node.left, store)
    const b = evalNode(node.right, store)
    if (typeof a !== 'number' || typeof b !== 'number') return null
    if (node.op === '==') return a === b
    if (node.op === '!=') return a !== b
    if (node.op === '>') return a > b
    if (node.op === '>=') return a >= b
    if (node.op === '<') return a < b
    if (node.op === '<=') return a <= b
    return null
  }
  if (node.t === 'call') {
    const name = node.name
    if (name === 'sum') {
      const path = rawStringArg(node.args[0], '')
      const field = node.args[1] ? rawStringArg(node.args[1], '') : ''
      return sumValue(resolveDataPath(store, path), field || undefined)
    }
    if (name === 'count') {
      const path = rawStringArg(node.args[0], '')
      const field = node.args[1] ? rawStringArg(node.args[1], '') : ''
      return countValue(resolveDataPath(store, path), field || undefined)
    }
    const args = evalArgs(node.args, store)
    if (args.some(v => typeof v !== 'number' || !Number.isFinite(v))) return null
    if (name === 'abs') return Math.abs(args[0])
    if (name === 'min') return Math.min(...args)
    if (name === 'max') return Math.max(...args)
    if (name === 'round') {
      const digits = Number.isFinite(args[1]) ? Math.max(0, Math.min(8, Math.trunc(args[1]))) : 0
      const factor = 10 ** digits
      return Math.round(args[0] * factor) / factor
    }
    return null
  }
  return null
}

function compareResult(actual, rule) {
  const tolerance = Number.isFinite(Number(rule.tolerance)) ? Number(rule.tolerance) : 0.01
  if (rule.equals !== undefined) {
    const expected = rule.equals
    if (typeof expected === 'boolean' || typeof actual === 'boolean') {
      return { pass: actual === expected, expected }
    }
    const num = Number(expected)
    if (!Number.isFinite(num) || typeof actual !== 'number' || !Number.isFinite(actual)) {
      return { pass: false, expected }
    }
    return { pass: Math.abs(actual - num) <= tolerance, expected: num }
  }
  if (rule.min !== undefined || rule.max !== undefined) {
    if (typeof actual !== 'number' || !Number.isFinite(actual)) return { pass: false, expected: null }
    if (rule.min !== undefined && actual < Number(rule.min) - tolerance) return { pass: false, expected: rule }
    if (rule.max !== undefined && actual > Number(rule.max) + tolerance) return { pass: false, expected: rule }
    return { pass: true, expected: rule }
  }
  return { pass: typeof actual === 'boolean' ? actual : false, expected: true }
}

function evaluateRule(rule, store, fallbackId) {
  const id = String(rule?.id || fallbackId)
  const must = rule?.must !== false
  try {
    if (rule?.type === 'sumEquals' || (rule?.dataset && rule?.field && rule?.equals !== undefined && !rule.expr)) {
      const path = rule.path || (rule.dataset + (rule.field ? '' : '.' + rule.field))
      const value = sumValue(resolveDataPath(store, rule.path || rule.dataset), rule.field || undefined)
      const { pass, expected } = compareResult(value, rule)
      return { id, must, pass, type: 'sumEquals', actual: value, expected, detail: `sum(${path}) = ${value ?? 'null'}，期望 ${expected}` }
    }
    if (rule?.type === 'valueEquals' && rule.left !== undefined) {
      const actual = typeof rule.left === 'number' ? rule.left : resolveDataPath(store, rule.left)
      let right
      if (rule.rightPath !== undefined) right = resolveDataPath(store, rule.rightPath)
      else if (rule.right !== undefined) right = typeof rule.right === 'number' ? rule.right : resolveDataPath(store, rule.right)
      else right = rule.equals
      const { pass, expected } = compareResult(actual, { ...rule, equals: right })
      return { id, must, pass, type: 'valueEquals', actual, expected, detail: `left = ${actual ?? 'null'}，期望 ${expected}` }
    }
    const expr = rule?.expr
    if (typeof expr !== 'string' || !expr.trim()) {
      return { id, must, pass: false, type: 'invalid', actual: null, expected: null, detail: 'rule 缺少 expr（或 sumEquals/valueEquals 字段）' }
    }
    const ast = parseExpression(expr)
    const actual = evalNode(ast, store)
    const { pass, expected } = compareResult(actual, rule)
    return {
      id, must, pass, type: 'expr', expr, actual, expected,
      detail: `${expr} = ${actual === null || actual === undefined ? 'null' : JSON.stringify(actual)}，期望 ${typeof expected === 'object' ? JSON.stringify(expected) : String(expected)}`,
    }
  }
  catch (e) {
    return { id, must, pass: false, type: 'error', actual: null, expected: null, detail: `规则解析失败：${e.message}` }
  }
}

function stateAxisMap(spec) {
  const axes = spec?.state?.axes || {}
  const map = new Map()
  for (const [name, cfg] of Object.entries(axes)) {
    if (!cfg || typeof cfg !== 'object') continue
    map.set(name, { ...cfg, name, allKey: cfg.allKey === undefined ? null : cfg.allKey })
  }
  return map
}

function defaultStateValues(spec) {
  const values = {}
  for (const [name, cfg] of Object.entries(spec?.state?.axes || {})) {
    if (!cfg || typeof cfg !== 'object') continue
    if (cfg.default !== undefined) values[name] = cfg.default
    else if (Array.isArray(cfg.options) && cfg.options.length) {
      const first = cfg.options[0]
      values[name] = first && typeof first === 'object' ? first.value : first
    }
  }
  return values
}

function stateCombosOf(spec, axisByName) {
  const axes = Object.entries(spec?.state?.axes || {}).filter(([, cfg]) => cfg && typeof cfg === 'object')
  if (!axes.length) return []
  let combos = [{}]
  for (const [name, cfg] of axes) {
    const options = Array.isArray(cfg.options) ? cfg.options : []
    const values = options.map(option => option && typeof option === 'object' ? option.value : option)
    const allowed = cfg.appliesTo && typeof cfg.appliesTo === 'object' ? cfg.appliesTo : null
    const next = []
    for (const combo of combos) {
      if (allowed && !Object.entries(allowed).every(([dep, want]) => {
        const list = Array.isArray(want) ? want : [want]
        return combo[dep] !== undefined && list.map(String).includes(String(combo[dep]))
      })) {
        const dv = cfg.default !== undefined ? cfg.default : values[0]
        next.push({ ...combo, [name]: dv })
        continue
      }
      for (const value of values) next.push({ ...combo, [name]: value })
    }
    combos = next
  }
  void axisByName
  return combos
}

function buildRuleStore(spec, data, stateValues, axisByName, cache) {
  const key = JSON.stringify(stateValues || {})
  if (cache.has(key)) return cache.get(key)
  const store = createDatasetStore(spec, data)
  // state 选项里的 datasets 覆盖（与渲染期一致）
  if (stateValues && spec?.state?.axes) {
    for (const [axisName, cfg] of Object.entries(spec.state.axes)) {
      const value = stateValues[axisName]
      if (value === undefined) continue
      const option = (cfg?.options || []).find(item => (item && typeof item === 'object' ? String(item.value) : String(item)) === String(value))
      if (option && typeof option === 'object' && option.datasets && typeof option.datasets === 'object') {
        Object.assign(store, option.datasets)
      }
    }
  }
  if (spec?.derive && typeof spec.derive === 'object' && Object.keys(spec.derive).length) {
    const doc = { derive: spec.derive, datasets: { ...store } }
    const errors = []
    const warnings = []
    const overrides = new Set(Object.keys(data?.datasets || {}))
    try {
      applyDerives(doc, {
        errors,
        warnings,
        overrides,
        stateValues: stateValues || null,
        axisByName: axisByName && axisByName.size ? axisByName : null,
      })
    }
    catch { /* derive 失败时下游规则按 null 判定 */ }
    Object.assign(store, doc.datasets)
    store.__deriveStats = { errors, warnings, names: Object.keys(spec.derive) }
  }
  cache.set(key, store)
  return store
}

export function evaluateDataRules(spec, data, rules) {
  const list = Array.isArray(rules) ? rules : []
  const axisByName = stateAxisMap(spec)
  const defaults = defaultStateValues(spec)
  const cache = new Map()
  const resolveState = (when) => {
    if (!when || typeof when !== 'object') return { ...defaults }
    const values = { ...defaults }
    for (const [axis, value] of Object.entries(when)) values[axis] = value
    return values
  }
  const results = list.map((rule, index) => {
    const id = String(rule?.id || `dataRule-${index + 1}`)
    const must = rule?.must !== false
    if (rule?.eachState === true && axisByName.size) {
      const combos = stateCombosOf(spec, axisByName)
      if (combos.length > 1) {
        const stateResults = combos.map(combo => {
          const store = buildRuleStore(spec, data, combo, axisByName, cache)
          return { state: combo, result: evaluateRule(rule, store, id) }
        })
        const failed = stateResults.filter(item => !item.result.pass)
        const detail = failed.length
          ? `eachState ${stateResults.length} 状态中 ${failed.length} 个不通过：` + failed.slice(0, 3).map(item => `${JSON.stringify(item.state)} → ${item.result.detail}`).join('；')
          : `eachState ${stateResults.length} 个状态全部通过`
        return { id, must, pass: failed.length === 0, type: 'eachState', detail, states: stateResults }
      }
    }
    const stateValues = rule?.when && typeof rule.when === 'object'
      ? resolveState(rule.when)
      : (axisByName.size ? { ...defaults } : null)
    const store = buildRuleStore(spec, data, stateValues, axisByName, cache)
    const result = evaluateRule(rule, store, id)
    if (rule?.when && typeof rule.when === 'object') {
      result.when = rule.when
      result.detail = `[when ${JSON.stringify(rule.when)}] ${result.detail}`
    }
    return result
  })
  const blocking = results.filter(row => row.must && !row.pass).map(row => row.id)
  return {
    total: results.length,
    passed: results.filter(row => row.pass).length,
    pass: blocking.length === 0,
    blocking,
    results,
  }
}
