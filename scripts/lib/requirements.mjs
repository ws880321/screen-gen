/**
 * 需求门禁（规则 R1）：需求清单里每条 must 必须「完全覆盖」。
 *
 * 口径与 screen-score/coverage_check.py 一致：
 *   component  types / titleAny / kinds / min
 *   field/text terms + mode（all|any）
 *   state      axis + values + mode；省略 values 时只要声明了该轴即算覆盖
 *   manual     永远不算 full
 *
 * partial 与 none 都不通过；非 must 需求只记录，不阻断。
 */

import fs from 'node:fs'
import path from 'node:path'
import { applyLayoutProfile, flattenWidgets } from './layout.mjs'
import { createDatasetStore, evaluateDataRules, resolveDataPath, sumValue } from './data-rules.mjs'
import { drillLinkage } from './state-linkage.mjs'
import { evaluateSourceCoverage, formatSourceCoverageMarkdown } from './prd-source.mjs'

export const CHECK_TYPES = ['component', 'field', 'text', 'textExact', 'visibleText', 'slot', 'boundTitle', 'source', 'state', 'manual', 'page', 'layout', 'interaction', 'series', 'columns', 'rule', 'widgetField', 'relation']

export function loadRequirements(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  }
  catch (e) {
    throw new Error(`需求清单读取失败：${e.message}`)
  }
}

function collectWidgets(rawSpec) {
  // stage.profile 会换掉 layout；需求门禁必须看实际渲染的那棵树
  const spec = applyLayoutProfile(rawSpec)
  const out = []
  const seen = new Set()
  const add = (layout) => {
    if (!layout || typeof layout !== 'object') return
    for (const widget of flattenWidgets(layout)) {
      if (seen.has(widget)) continue
      seen.add(widget)
      out.push(widget)
    }
  }
  add(spec.layout)
  // 自动布局还没展开时，组件池在顶层 widgets 里
  if (Array.isArray(spec?.widgets)) {
    for (const widget of spec.widgets) {
      if (!widget || typeof widget !== 'object' || seen.has(widget)) continue
      seen.add(widget)
      out.push(widget)
    }
  }
  const axes = spec?.state?.axes || {}
  for (const cfg of Object.values(axes)) {
    for (const option of cfg?.options || []) {
      if (option && typeof option === 'object') add(option.layout)
    }
  }
  for (const scene of spec?.state?.scenes || []) add(scene.layout)
  return out
}

/* ---------------- 可见文本 / 状态作用域检查 ---------------- */

const VISIBLE_SKIP_KEYS = new Set([
  'type', 'id', 'kind', 'weight', 'rect', 'slot', 'panel', 'hidden', 'chrome', 'decor',
  'surface', 'frame', 'density', 'countUp', 'drill', 'rowDrill', 'stateAxis', 'bind', 'layout',
  'align', 'tone', 'deltaGood', 'deltaTone', 'color', 'sortable', 'scroll', 'export', 'rowHeight',
  'pageSize', 'axis', 'field', 'key', 'op', 'source', 'format', 'min', 'max', 'x', 'y', 'w', 'h', 'z',
  'width', 'height', 'minSize', 'maxSize', 'gap', 'left', 'top', 'right', 'bottom', 'lng', 'lat',
  'triggers', 'valueField', 'labelField', 'nameField', 'icon', 'iconVariant', 'pulseColor', 'mapSkin',
  'threshold', 'thresholds', 'rules', 'lines', 'grid', 'axisLabel', 'axisLine', 'splitLine', 'animation',
  'stagger', 'duration', 'delay', 'fx', 'idField', 'order', 'theme', 'style', 'className',
])

function scopeValuesForCheck(spec, check = {}) {
  const axes = spec?.state?.axes || {}
  const values = {}
  for (const [name, cfg] of Object.entries(axes)) {
    if (cfg && cfg.default !== undefined) values[name] = cfg.default
    else if (Array.isArray(cfg?.options) && cfg.options.length) {
      const first = cfg.options[0]
      values[name] = first && typeof first === 'object' ? first.value : first
    }
  }
  if (check.page !== undefined && axes.page) values.page = check.page
  if (check.state && typeof check.state === 'object') Object.assign(values, check.state)
  if (check.when && typeof check.when === 'object') Object.assign(values, check.when)
  return values
}

function optionValueKey(option) {
  if (option && typeof option === 'object') return String(option.value)
  return String(option)
}

function findAxisOption(cfg, value) {
  if (!cfg || !Array.isArray(cfg.options)) return null
  return cfg.options.find(option => optionValueKey(option) === String(value)) || null
}

/** 按 check.when / check.page / check.state 取对应状态布局与覆盖后的组件（未指定作用域时返回全局组件池） */
function scopedWidgets(ctx, check = {}) {
  const hasScope = check.page !== undefined || check.when !== undefined || check.state !== undefined
  if (!hasScope) return ctx.widgets
  const spec = ctx.spec || {}
  const values = scopeValuesForCheck(spec, check)
  const axes = spec?.state?.axes || {}
  let layout = spec?.layout || null
  const patches = []
  for (const [axisName, cfg] of Object.entries(axes)) {
    const option = findAxisOption(cfg, values[axisName])
    if (!option || typeof option !== 'object') continue
    if (option.layout && typeof option.layout === 'object') layout = option.layout
    if (option.widgets && typeof option.widgets === 'object') patches.push(option.widgets)
  }
  let list = layout ? flattenWidgets(layout).slice() : []
  for (const patchMap of patches) {
    list = list.map(widget => {
      if (!widget || !widget.id) return widget
      const patch = patchMap[widget.id]
      return patch && typeof patch === 'object' ? { ...widget, ...patch } : widget
    })
  }
  return list
}

function interpolateBindPath(pathValue, values) {
  if (typeof pathValue !== 'string') return null
  let missing = false
  const out = pathValue.replace(/\{([^{}]+)\}/g, (match, axis) => {
    if (values && Object.prototype.hasOwnProperty.call(values, axis)) return String(values[axis])
    missing = true
    return match
  })
  return missing ? null : out
}

function resolveBoundValue(bind, field, store, values) {
  if (!bind) return undefined
  if (typeof bind === 'string') {
    if (field !== undefined) return undefined
    const interpolated = interpolateBindPath(bind, values)
    if (!interpolated) return undefined
    return resolveDataPath(store, interpolated)
  }
  if (typeof bind === 'object' && typeof bind[field] === 'string') {
    const interpolated = interpolateBindPath(bind[field], values)
    if (!interpolated) return undefined
    return resolveDataPath(store, interpolated)
  }
  return undefined
}

function collectVisibleStrings(value, out, depth = 0) {
  if (depth > 10 || value === null || value === undefined) return
  if (typeof value === 'string') { if (value) out.push(value); return }
  if (typeof value === 'number') { if (Number.isFinite(value)) out.push(String(value)); return }
  if (typeof value === 'boolean') return
  if (Array.isArray(value)) {
    for (const item of value) collectVisibleStrings(item, out, depth + 1)
    return
  }
  if (typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      if (VISIBLE_SKIP_KEYS.has(key)) continue
      if (key === 'bind') continue
      collectVisibleStrings(item, out, depth + 1)
    }
  }
}

function widgetVisibleStrings(widget, store, values, out) {
  if (!widget || typeof widget !== 'object') return
  for (const [key, value] of Object.entries(widget)) {
    if (key === 'bind' || VISIBLE_SKIP_KEYS.has(key)) continue
    collectVisibleStrings(value, out)
  }
  if (widget.bind) {
    const fields = typeof widget.bind === 'string'
      ? ['*']
      : (widget.bind && typeof widget.bind === 'object' ? Object.keys(widget.bind) : [])
    for (const field of fields) {
      const resolved = resolveBoundValue(widget.bind, field === '*' ? undefined : field, store, values)
      if (resolved !== undefined) collectVisibleStrings(resolved, out)
    }
  }
}

function staticChromeVisibleStrings(spec, values, out) {
  if (!spec) return
  collectVisibleStrings(spec.title, out)
  collectVisibleStrings(spec.subtitle, out)
  collectVisibleStrings(spec.hud, out)
  collectVisibleStrings(spec.footer, out)
  collectVisibleStrings(spec.footerRight, out)
  collectVisibleStrings(spec.dataStatus, out)
  for (const [axisName, cfg] of Object.entries(spec.state?.axes || {})) {
    collectVisibleStrings(cfg?.label, out)
    for (const option of cfg?.options || []) {
      if (option && typeof option === 'object') collectVisibleStrings(option.label, out)
      else collectVisibleStrings(option, out)
    }
    void axisName
  }
  void values
}

function visibleHaystack(ctx, check = {}, widgetsArg = null) {
  const spec = ctx.spec || {}
  const values = scopeValuesForCheck(spec, check)
  const store = ctx.store || {}
  const widgets = widgetsArg || scopedWidgets(ctx, check)
  const selector = check.widgetId || check.id || (check.titleAny?.length) || (check.types?.length)
  let targetWidgets = widgets
  if (selector) {
    const types = check.types || []
    const titleTerms = check.titleAny || []
    const id = check.widgetId || check.id
    targetWidgets = widgets.filter(widget => {
      if (!widget) return false
      if (id && widget.id !== id) return false
      if (types.length && !types.includes(widget.type)) return false
      if (titleTerms.length && !titleTerms.some(term => String(widget.title || '').includes(String(term)))) return false
      return true
    })
  }
  const out = []
  if (!selector) staticChromeVisibleStrings(spec, values, out)
  for (const widget of targetWidgets) widgetVisibleStrings(widget, store, values, out)
  return out.join('\n')
}

function normalizeText(value) {
  return String(value ?? '').normalize('NFKC').replace(/\s+/g, '').trim()
}

function hasAxis(spec, axis) {
  if (!axis) return false
  const axes = spec?.state?.axes
  return !!axes && typeof axes === 'object' && Object.prototype.hasOwnProperty.call(axes, axis)
}

function axisValues(spec, axis) {
  const values = new Set()
  const cfg = spec?.state?.axes?.[axis] || {}
  for (const option of cfg.options || []) {
    if (option && typeof option === 'object') {
      if (option.value != null) values.add(String(option.value))
      if (option.label != null) values.add(String(option.label))
    }
    else if (option != null) {
      values.add(String(option))
    }
  }
  for (const scene of spec?.state?.scenes || []) {
    for (const [key, value] of Object.entries(scene?.when || {})) {
      if (key === axis) values.add(String(value))
    }
  }
  return values
}

/** 需求清单自身的结构问题：不改变判定，只提示「这条需求为什么判不出来」 */
export function lintRequirements(requirements) {
  const warnings = []
  requirements.forEach((req, i) => {
    const label = req?.id ? `需求 ${req.id}` : `requirements[${i}]`
    const checks = req?.checks
    if (!Array.isArray(checks) || !checks.length) {
      warnings.push(`${label}: checks 为空，该需求不会被判为完全覆盖`)
      return
    }
    checks.forEach((check, j) => {
      const type = check?.type || 'text'
      if (!CHECK_TYPES.includes(type)) {
        warnings.push(`${label}: checks[${j}] 未知检查类型「${type}」，按未覆盖处理`)
        return
      }
      if (type === 'component') {
        const selectors = (check.types?.length || 0) + (check.titleAny?.length || 0) + (check.kinds?.length || 0)
        if (!selectors) warnings.push(`${label}: checks[${j}] component 未指定 types/titleAny/kinds，会命中所有组件`)
      }
      else if (type === 'field' || type === 'text' || type === 'visibleText') {
        const terms = check.terms || check.keywords || []
        if (!Array.isArray(terms) || !terms.length) {
          warnings.push(`${label}: checks[${j}] ${type} 缺少 terms，无法判定`)
        }
      }
      else if (type === 'textExact' && !check.widgetId) {
        warnings.push(`${label}: checks[${j}] textExact 缺少 widgetId`)
      }
      else if (type === 'slot' && !check.slot) {
        warnings.push(`${label}: checks[${j}] slot 缺少 slot`)
      }
      else if (type === 'boundTitle' && (!check.widgetId || !check.axis)) {
        warnings.push(`${label}: checks[${j}] boundTitle 缺少 widgetId/axis`)
      }
      else if (type === 'state' && !check.axis) {
        warnings.push(`${label}: checks[${j}] state 缺少 axis`)
      }
      else if (type === 'series') {
        if (!check.widgetId && !check.titleAny?.length && !check.title) {
          warnings.push(`${label}: checks[${j}] series 缺少 widgetId / titleAny`)
        }
        if (!(check.series?.length || check.names?.length || check.min)) {
          warnings.push(`${label}: checks[${j}] series 缺少 series/names 或 min`)
        }
      }
      else if (type === 'columns') {
        if (!check.widgetId && !check.titleAny?.length && !check.title) {
          warnings.push(`${label}: checks[${j}] columns 缺少 widgetId / titleAny`)
        }
        if (!(check.keys?.length || check.columns?.length || check.labels?.length || check.min)) {
          warnings.push(`${label}: checks[${j}] columns 缺少 keys/columns/labels 或 min`)
        }
      }
      else if (type === 'rule' && !check.ruleId && !check.rule && !check.id) {
        warnings.push(`${label}: checks[${j}] rule 缺少 ruleId`)
      }
      else if (type === 'widgetField') {
        if (!check.widgetId && !check.titleAny?.length && !check.title) {
          warnings.push(`${label}: checks[${j}] widgetField 缺少 widgetId / titleAny`)
        }
        if (!check.path && !check.field) warnings.push(`${label}: checks[${j}] widgetField 缺少 path（如 unit / title）`)
        const hasExpectation = Object.prototype.hasOwnProperty.call(check, 'equals')
          || Object.prototype.hasOwnProperty.call(check, 'text')
          || check.oneOf !== undefined || check.notEquals !== undefined
          || check.contains !== undefined || check.pattern !== undefined
        if (!hasExpectation) warnings.push(`${label}: checks[${j}] widgetField 缺少 equals / oneOf / pattern / contains`)
      }
      else if (type === 'relation') {
        if (check.left === undefined) warnings.push(`${label}: checks[${j}] relation 缺少 left`)
        if (check.right === undefined) warnings.push(`${label}: checks[${j}] relation 缺少 right`)
        if (!check.op && !check.operator) warnings.push(`${label}: checks[${j}] relation 缺少 op（如 >= / == / <）`)
      }
    })
  })
  return warnings
}

function collectLayouts(spec) {
  const out = []
  const add = (layout, source) => {
    if (layout && typeof layout === 'object') out.push({ source, layout })
  }
  add(spec?.layout, 'layout')
  for (const [name, cfg] of Object.entries(spec?.state?.axes || {})) {
    for (const option of cfg?.options || []) {
      if (option && typeof option === 'object') add(option.layout, `state.axes.${name}.${option.value}`)
    }
  }
  for (const scene of spec?.state?.scenes || []) {
    if (scene && typeof scene === 'object') add(scene.layout, scene.id || 'scene')
  }
  return out
}

function axisOptionLabels(cfg) {
  const labels = new Set()
  for (const option of cfg?.options || []) {
    if (option && typeof option === 'object') {
      if (option.label != null) labels.add(String(option.label))
      if (option.value != null) labels.add(String(option.value))
    }
    else if (option != null) labels.add(String(option))
  }
  return labels
}

function matchCheckList(expected, actual, mode, order) {
  const list = expected.map(String)
  const values = actual.map(String)
  if (!list.length) return { pass: true, hits: [], missing: [] }
  if (mode === 'any') {
    const hits = list.filter(item => values.includes(item))
    return { pass: hits.length > 0, hits, missing: list.filter(item => !hits.includes(item)) }
  }
  const missing = list.filter(item => !values.includes(item))
  if (!missing.length && order) {
    // 相对顺序必须一致（如 全量户均 → 付费户均 → 免费户均）
    let cursor = -1
    let ordered = true
    for (const item of list) {
      const idx = values.indexOf(item, cursor + 1)
      if (idx < 0) { ordered = false; break }
      cursor = idx
    }
    return { pass: ordered, hits: list, missing: ordered ? [] : ['顺序不一致'] }
  }
  return { pass: missing.length === 0, hits: list.filter(item => values.includes(item)), missing }
}

function findWidget(widgets, check, types = []) {
  if (check.widgetId || check.id) {
    const id = check.widgetId || check.id
    return widgets.find(w => w.id === id) || null
  }
  const titleTerms = check.titleAny || (check.title ? [check.title] : [])
  const candidates = widgets.filter(w => !types.length || types.includes(w.type))
  if (!titleTerms.length) return candidates[0] || null
  return candidates.find(w => titleTerms.some(term => String(w.title || '').includes(String(term)))) || null
}

function boundList(widget, field, store) {
  const direct = widget?.[field]
  if (Array.isArray(direct) && direct.length) return direct
  const bind = widget?.bind
  if (bind && typeof bind === 'object' && typeof bind[field] === 'string') {
    const resolved = resolveDataPath(store, bind[field])
    if (Array.isArray(resolved)) return resolved
  }
  return Array.isArray(direct) ? direct : []
}

function widgetVariants(widget, spec) {
  const variants = [{ title: widget.title, kind: widget.kind, columns: widget.columns, series: widget.series }]
  const addPatch = (map) => {
    if (!map || typeof map !== 'object' || !widget.id) return
    const patch = map[widget.id]
    if (patch && typeof patch === 'object') variants.push({ ...variants[0], ...patch })
  }
  for (const cfg of Object.values(spec?.state?.axes || {})) {
    for (const option of cfg?.options || []) {
      if (option && typeof option === 'object') addPatch(option.widgets)
    }
  }
  for (const scene of spec?.state?.scenes || []) addPatch(scene?.widgets)
  return variants
}

function matchComponent(check, widgets, spec) {
  const types = check.types || []
  const titleAny = check.titleAny || []
  const kinds = check.kinds || []
  const minimum = Number(check.min) || 1
  const matched = []
  for (const widget of widgets) {
    if (types.length && !types.includes(widget.type)) continue
    const variants = widgetVariants(widget, spec)
    if (titleAny.length && !variants.some(v => titleAny.some(term => String(v.title || '').includes(String(term))))) continue
    if (kinds.length && !variants.some(v => kinds.includes(v.kind))) continue
    matched.push(widget.id || String(widget.title || '') || widget.type)
  }
  return {
    pass: matched.length >= minimum,
    detail: `命中组件 ${matched.length} 个${matched.length ? `（${matched.slice(0, 6).join(', ')}）` : ''}`,
  }
}

function runCheck(check, ctx) {
  const type = check.type || 'text'
  const scopedWidgetsList = () => scopedWidgets(ctx, check)

  if (type === 'manual') {
    return { pass: false, detail: '需人工确认（不自动判为完全覆盖）' }
  }

  if (type === 'component') {
    return matchComponent(check, scopedWidgetsList(), ctx.spec)
  }

  if (type === 'field' || type === 'text') {
    const terms = check.terms || check.keywords || []
    const mode = check.mode || 'all'
    const hits = terms.filter(term => ctx.haystack.includes(String(term)))
    const pass = mode === 'any'
      ? hits.length > 0
      : terms.length > 0 && hits.length === terms.length
    const missing = terms.filter(term => !hits.includes(term))
    return {
      pass,
      detail: `命中 ${hits.length ? hits.join('、') : '无'}；缺失 ${missing.length ? missing.join('、') : '无'}`,
    }
  }

  if (type === 'visibleText') {
    const terms = (check.terms || check.keywords || []).map(String)
    const mode = check.mode || 'all'
    const haystack = visibleHaystack(ctx, check, scopedWidgetsList())
    const hits = terms.filter(term => haystack.includes(term))
    const pass = mode === 'any'
      ? hits.length > 0
      : terms.length > 0 && hits.length === terms.length
    const missing = terms.filter(term => !hits.includes(term))
    return {
      pass,
      detail: `可见文本命中 ${hits.length ? hits.join('、') : '无'}；缺失 ${missing.length ? missing.join('、') : '无'}（仅匹配组件可见字段与已绑定的展示数据）`,
    }
  }

  if (type === 'textExact') {
    const target = check.widgetId || check.id
    const widget = target ? scopedWidgetsList().find(w => w.id === target) : null
    if (!widget) return { pass: false, detail: `找不到组件 ${target || '（未指定 widgetId）'}` }
    // 与 screen-score 一致：显式写 text:null 不算回退到 value
    const expected = Object.prototype.hasOwnProperty.call(check, 'text') ? check.text : check.value
    const actual = widget[check.field || 'title']
    const pass = normalizeText(actual) === normalizeText(expected)
    return { pass, detail: pass ? `「${expected}」精确匹配` : `实际「${actual ?? ''}」≠ 期望「${expected ?? ''}」` }
  }

  if (type === 'widgetField') {
    const widget = findWidget(scopedWidgetsList(), check, check.types || [])
    if (!widget) return { pass: false, detail: `找不到组件 ${check.widgetId || (check.titleAny || []).join('/') || check.title || ''}` }
    const path = String(check.path || check.field || 'title')
    const actual = resolveDataPath({ root: widget }, path === '' ? 'root' : `root.${path}`)
    const problems = []
    const normalize = value => String(value ?? '').normalize('NFKC').replace(/\s+/g, '').trim()
    if (Object.prototype.hasOwnProperty.call(check, 'equals') || Object.prototype.hasOwnProperty.call(check, 'text')) {
      const expected = Object.prototype.hasOwnProperty.call(check, 'equals') ? check.equals : check.text
      if (normalize(actual) !== normalize(expected)) problems.push(`期望「${expected}」，实际「${actual ?? ''}」`)
    }
    if (check.notEquals !== undefined && normalize(actual) === normalize(check.notEquals)) {
      problems.push(`不应等于「${check.notEquals}」`)
    }
    if (Array.isArray(check.oneOf) && !check.oneOf.some(item => normalize(actual) === normalize(item))) {
      problems.push(`实际「${actual ?? ''}」不在 ${JSON.stringify(check.oneOf)} 中`)
    }
    if (check.contains !== undefined && !String(actual ?? '').includes(String(check.contains))) {
      problems.push(`实际「${actual ?? ''}」不包含「${check.contains}」`)
    }
    if (typeof check.pattern === 'string') {
      let re = null
      try { re = new RegExp(check.pattern, check.flags || '') }
      catch (e) { problems.push(`pattern 正则无效：${e.message}`) }
      if (re && !re.test(String(actual ?? ''))) problems.push(`实际「${actual ?? ''}」不匹配 /${check.pattern}/`)
    }
    return {
      pass: problems.length === 0,
      detail: problems.length
        ? `${widget.id || widget.title || widget.type}.${path}：${problems.join('；')}`
        : `${widget.id || widget.title || widget.type}.${path} = 「${actual ?? ''}」`,
    }
  }

  if (type === 'relation') {
    const resolveOperand = (operand) => {
      if (typeof operand === 'number' || typeof operand === 'boolean') return operand
      if (typeof operand === 'string') return resolveDataPath(ctx.store, operand)
      if (!operand || typeof operand !== 'object') return undefined
      let value
      if (operand.widgetId || operand.id) {
        const id = operand.widgetId || operand.id
        const widget = ctx.widgets.find(w => w.id === id)
        if (!widget) return undefined
        value = operand.path ? resolveDataPath({ root: widget }, `root.${operand.path}`) : widget
      }
      else if (operand.path) value = resolveDataPath(ctx.store, operand.path)
      else return undefined
      if (operand.sum) return sumValue(value, operand.field)
      if (operand.field) return resolveDataPath({ root: value }, `root.${operand.field}`)
      return value
    }
    const left = resolveOperand(check.left)
    const right = resolveOperand(check.right)
    const op = String(check.op || check.operator || '==')
    const tolerance = Number.isFinite(Number(check.tolerance)) ? Number(check.tolerance) : 0.01
    if (left === undefined || right === undefined) {
      return { pass: false, detail: `relation ${op} 无法取值：left=${JSON.stringify(left)}，right=${JSON.stringify(right)}` }
    }
    let pass = false
    const bothNumeric = typeof left !== 'string' || left.trim() !== ''
      ? [Number(left), Number(right)]
      : [NaN, NaN]
    const numeric = Number.isFinite(bothNumeric[0]) && Number.isFinite(bothNumeric[1])
    if (op === '==' || op === '!=') {
      let equal
      if (typeof left === 'boolean' || typeof right === 'boolean') equal = left === right
      else if (numeric) equal = Math.abs(bothNumeric[0] - bothNumeric[1]) <= tolerance
      else equal = String(left) === String(right)
      pass = op === '==' ? equal : !equal
    }
    else if (numeric) {
      const a = bothNumeric[0]
      const b = bothNumeric[1]
      if (op === '>') pass = a > b
      else if (op === '>=') pass = a >= b
      else if (op === '<') pass = a < b
      else if (op === '<=') pass = a <= b
    }
    return {
      pass,
      detail: `relation：${JSON.stringify(left)} ${op} ${JSON.stringify(right)} → ${pass ? '通过' : '不通过'}${numeric && (op === '==' || op === '!=') ? `（容差 ${tolerance}）` : ''}`,
    }
  }

  if (type === 'slot') {
    const slot = String(check.slot || '')
    const types = check.types || []
    const minimum = Number(check.min) || 1
    // 平台 components 形态会把 slot 包在 option 里；screen.json 用顶层 slot
    const slotOf = w => w.slot ?? w.option?.slot
    const matched = ctx.widgets.filter(w => slotOf(w) === slot && (!types.length || types.includes(w.type)))
    return { pass: matched.length >= minimum, detail: `槽位 ${slot || '（未指定）'} 命中 ${matched.length} 个` }
  }

  if (type === 'boundTitle') {
    const widget = ctx.widgets.find(w => w.id === check.widgetId)
    if (!widget) return { pass: false, detail: `找不到组件 ${check.widgetId}` }
    const axis = String(check.axis || '')
    if (axis && String(widget.title || '').includes(`{${axis}}`)) {
      return { pass: true, detail: `标题已绑定 {${axis}}` }
    }
    const options = ctx.spec?.state?.axes?.[axis]?.options || []
    const covered = options.length > 0 && options.every(option => (
      option && typeof option === 'object' && option.widgets?.[check.widgetId]?.title != null
    ))
    return { pass: covered, detail: covered ? `每个「${axis}」状态都有标题覆盖` : `标题未绑定 {${axis}}，且状态选项没有逐个覆盖` }
  }

  if (type === 'source') {
    const meta = ctx.spec?.dataStatus || {}
    const requires = check.requires || check.require || ['asOf', 'version']
    // JSON null 也算缺失，与 screen-score coverage_check.py 一致
    const missing = requires.filter(key => meta[key] === undefined || meta[key] === null || meta[key] === '')
    return { pass: missing.length === 0, detail: missing.length ? `缺少 dataStatus.${missing.join('、')}` : '数据口径字段完整' }
  }

  if (type === 'state') {
    const axis = String(check.axis || '')
    const declared = hasAxis(ctx.spec, axis)
    const available = axisValues(ctx.spec, axis)
    const values = check.values || []
    if (!values.length) {
      return {
        pass: declared,
        detail: declared ? `轴 ${axis} 已声明` : `轴 ${axis} 未声明`,
      }
    }
    const mode = check.mode || 'all'
    const hits = values.filter(value => available.has(String(value)))
    const pass = mode === 'any'
      ? hits.length > 0
      : hits.length === values.length
    return {
      pass,
      detail: `轴 ${axis} 命中 ${hits.length ? hits.join('、') : '无'}；可用 ${available.size ? [...available].sort().join('、') : '无'}`,
    }
  }

  if (type === 'page') {
    const axis = String(check.axis || 'page')
    const cfg = ctx.spec?.state?.axes?.[axis]
    const declared = !!cfg
    if (!declared) return { pass: false, detail: `页面轴 ${axis} 未声明` }
    const values = check.values || []
    const labels = check.labels || check.labelAny || (check.label ? [check.label] : [])
    const mode = check.mode || 'any'
    let valuePass = true
    let labelPass = true
    let detail = `页面轴 ${axis} 已声明`
    if (values.length) {
      const actualValues = new Set(axisValues(ctx.spec, axis))
      const hits = values.map(String).filter(v => actualValues.has(v))
      valuePass = mode === 'any' ? hits.length > 0 : hits.length === values.length
      detail += `；值命中 ${hits.length}/${values.length}`
    }
    if (labels.length) {
      const actualLabels = axisOptionLabels(cfg)
      const hits = labels.map(String).filter(v => actualLabels.has(v))
      labelPass = mode === 'any' ? hits.length > 0 : hits.length === labels.length
      detail += `；标题命中 ${hits.length}/${labels.length}`
    }
    return { pass: valuePass && labelPass, detail }
  }

  if (type === 'layout') {
    const layouts = collectLayouts(ctx.spec)
    if (!layouts.length) return { pass: false, detail: '没有可识别的布局对象' }
    const allowedTypes = check.layoutType
      ? (Array.isArray(check.layoutType) ? check.layoutType : [check.layoutType])
      : []
    const requiredWidgets = check.widgetTypes || []
    const forbiddenWidgets = check.forbidTypes || []
    const minWidgets = Number(check.minWidgets) || 0
    const minMaps = check.minMaps !== undefined ? Number(check.minMaps) : (check.singleMap ? 1 : 0)
    const maxMaps = check.maxMaps !== undefined ? Number(check.maxMaps) : (check.singleMap ? 1 : Infinity)
    let best = null
    for (const item of layouts) {
      const type = typeof item.layout === 'string' ? item.layout : item.layout?.type
      if (allowedTypes.length && !allowedTypes.includes(type)) continue
      const widgets = flattenWidgets(item.layout)
      const counts = {}
      for (const w of widgets) counts[w.type] = (counts[w.type] || 0) + 1
      const missingTypes = requiredWidgets.filter(t => !(counts[t] > 0))
      const forbiddenHit = forbiddenWidgets.filter(t => counts[t] > 0)
      const maps = counts.map || 0
      const mapOk = maps >= minMaps && maps <= maxMaps
      const heroOk = check.mapHero ? widgets.some(w => w.type === 'map' && (w.mapHero === true || w.bleed === true)) : true
      if (missingTypes.length || forbiddenHit.length || widgets.length < minWidgets || !mapOk || !heroOk) continue
      best = { source: item.source, type, widgets: widgets.length, counts }
      break
    }
    if (!best) {
      return { pass: false, detail: `未找到满足约束的布局（类型 ${allowedTypes.join('/') || '任意'}，必含 ${requiredWidgets.join('/') || '-'}，组件≥${minWidgets}）` }
    }
    return { pass: true, detail: `布局 ${best.type}（${best.widgets} 个组件，地图 ${best.counts.map || 0} 个）` }
  }

  if (type === 'interaction') {
    const feature = String(check.feature || check.kind || 'drill')
    if (feature === 'drill') {
      const axes = ctx.spec?.state?.axes || {}
      const dripAxes = Object.values(axes).filter(a => a && a.control === 'drill')
      const drillWidgets = ctx.widgets.filter(w => w && (w.drill || w.rowDrill))
      const linkAll = check.linkAll === true || check.scope === 'all' || check.allWidgets === true
      if (check.axis) {
        const cfg = axes[check.axis]
        const axisOk = !!cfg && cfg.control === 'drill'
        const widgetOk = !check.widgetType && !check.titleAny
          ? true
          : drillWidgets.some(w => (!check.widgetType || w.type === check.widgetType)
            && (!check.titleAny || check.titleAny.some(t => String(w.title || '').includes(t))))
        let linkOk = true
        let linkDetail = ''
        if (linkAll) {
          const report = drillLinkage(ctx.spec, { axis: check.axis, widgets: ctx.widgets, exempt: check.exempt })
          const row = report.reports[0]
          linkOk = !!row && row.unlinked.length === 0
          linkDetail = row
            ? `；全屏联动 ${row.linked.length}/${row.total}${row.unlinked.length ? `，未绑定 {${check.axis}}：${row.unlinked.slice(0, 8).join(', ')}${row.unlinked.length > 8 ? ' 等' : ''}` : ''}`
            : ''
        }
        return {
          pass: axisOk && widgetOk && linkOk,
          detail: (axisOk
            ? `下钻轴 ${check.axis} 已声明${widgetOk ? '，且有点击下钻组件' : '，但未找到对应下钻组件'}`
            : `下钻轴 ${check.axis || '（未指定）'} 未声明`) + linkDetail,
        }
      }
      if (linkAll) {
        const report = drillLinkage(ctx.spec, { widgets: ctx.widgets, exempt: check.exempt })
        if (!report.reports.length) return { pass: false, detail: '未声明 control:"drill" 状态轴' }
        const bad = report.reports.filter(row => row.unlinked.length)
        const detail = report.reports.map(row => `${row.axis} ${row.linked.length}/${row.total}${row.unlinked.length ? `（未绑定：${row.unlinked.slice(0, 6).join(', ')}）` : ''}`).join('；')
        return { pass: bad.length === 0, detail: `下钻全屏联动：${detail}` }
      }
      return {
        pass: dripAxes.length > 0 || drillWidgets.length > 0,
        detail: `下钻轴 ${dripAxes.length} 个，下钻组件 ${drillWidgets.length} 个`,
      }
    }
    if (feature === 'filters') {
      const filters = Array.isArray(ctx.spec?.filters) ? ctx.spec.filters : []
      const filterAxes = Object.values(ctx.spec?.state?.axes || {}).filter(a => a && a.control === 'segment' && !a.nav)
      return { pass: filters.length > 0 || filterAxes.length > 0, detail: `filters ${filters.length} 个，无 nav 筛选轴 ${filterAxes.length} 个` }
    }
    if (feature === 'panelTabs' || feature === 'panelControl') {
      const found = ctx.widgets.filter(w => Array.isArray(w.panelTabs) && w.panelTabs.length
        || Array.isArray(w.tabs) && w.tabs.length
        || (w.panelControl && w.panelControl.type))
      return { pass: found.length > 0, detail: `带面板控件/页签的组件 ${found.length} 个` }
    }
    const cfg = ctx.spec?.interaction
    if (!cfg || typeof cfg !== 'object') return { pass: false, detail: 'top-level interaction 未声明' }
    const enabled = cfg[feature] !== undefined && cfg[feature] !== null && cfg[feature] !== false
    return { pass: enabled, detail: enabled ? `interaction.${feature} 已启用` : `interaction.${feature} 未启用` }
  }

  if (type === 'series') {
    const widget = findWidget(scopedWidgetsList(), check, ['chart'])
    if (!widget) return { pass: false, detail: `找不到图表组件 ${check.widgetId || (check.titleAny || []).join('/') || ''}` }
    const expected = check.series || check.names || []
    const min = Number(check.min) || 0
    const mode = check.mode || 'all'
    const order = check.order === true
    const variants = widgetVariants(widget, ctx.spec)
    /** 依次尝试组件本体与各状态覆盖版本，任意一个满足即可 */
    let lastNames = []
    for (const variant of variants) {
      const list = Array.isArray(variant.series) && variant.series.length
        ? variant.series
        : boundList(widget, 'series', ctx.store)
      const names = list.map(item => (item && typeof item === 'object' ? item.name : item)).filter(Boolean).map(String)
      lastNames = names
      if (!expected.length) {
        if (names.length >= min) return { pass: true, detail: `系列 ${names.length} 个：${names.join('、') || '无'}` }
        continue
      }
      const match = matchCheckList(expected, names, mode, order)
      if (match.pass && names.length >= min) {
        return {
          pass: true,
          detail: `系列 ${names.join('、') || '无'}；期望 ${expected.join(mode === 'any' ? ' / ' : ' → ')}${order ? '（顺序）' : ''}`,
        }
      }
    }
    return {
      pass: false,
      detail: `系列 ${lastNames.join('、') || '无'}；期望 ${expected.join(mode === 'any' ? ' / ' : ' → ')}${order ? '（顺序）' : ''}`,
    }
  }

  if (type === 'columns') {
    const widget = findWidget(scopedWidgetsList(), check, ['table'])
    if (!widget) return { pass: false, detail: `找不到表格组件 ${check.widgetId || (check.titleAny || []).join('/') || ''}` }
    const expectedKeys = check.keys || check.columns || []
    const expectedLabels = check.labels || []
    const mode = check.mode || 'all'
    const order = check.order === true
    const min = Number(check.min) || 0
    const variants = widgetVariants(widget, ctx.spec)
    let lastLabels = []
    for (const variant of variants) {
      const columns = Array.isArray(variant.columns) && variant.columns.length
        ? variant.columns
        : boundList(widget, 'columns', ctx.store)
      const keys = columns.map(c => (c && typeof c === 'object' ? c.key || c.label : c)).filter(Boolean).map(String)
      const labels = columns.map(c => (c && typeof c === 'object' ? c.label || c.key : c)).filter(Boolean).map(String)
      lastLabels = labels
      const keyMatch = matchCheckList(expectedKeys, keys, mode, order)
      const labelMatch = matchCheckList(expectedLabels, labels, mode, order)
      if (keyMatch.pass && labelMatch.pass && columns.length >= min) {
        return { pass: true, detail: `列 ${labels.join('、') || '无'}（${columns.length} 列）` }
      }
    }
    return { pass: false, detail: `列 ${lastLabels.join('、') || '无'}` }
  }

  if (type === 'rule') {
    const id = String(check.ruleId || check.rule || check.id || '')
    const result = id ? ctx.dataRuleResults.get(id) : null
    if (!result) return { pass: false, detail: `找不到 dataRules 规则 ${id || '（未指定）'}` }
    return { pass: result.pass, detail: result.detail }
  }

  return { pass: false, detail: `未知检查类型 ${type}` }
}

export function evaluateRequirements(spec, requirementsSpec, { data = null, sourceText = null, sourceFile = '' } = {}) {
  const requirements = Array.isArray(requirementsSpec?.requirements) ? requirementsSpec.requirements : []
  const widgets = collectWidgets(spec)
  const haystack = JSON.stringify(data == null ? spec : { screen: spec, data })
  const store = createDatasetStore(spec, data)
  const rules = Array.isArray(requirementsSpec?.dataRules) ? requirementsSpec.dataRules : []
  const dataRuleReport = rules.length ? evaluateDataRules(spec, data, rules) : null
  const dataRuleResults = new Map((dataRuleReport?.results || []).map(row => [row.id, row]))
  const sourceCoverage = sourceText != null
    ? evaluateSourceCoverage(requirementsSpec, sourceText, { sourceFile: sourceFile || requirementsSpec?.source?.file || '' })
    : null

  // 可见性审计：text/field 若只在 datasets/元信息命中而从未出现在组件可见字段，给出 lint 提示（不阻断）
  const visibleAll = visibleHaystack({ spec, store, widgets: collectWidgets(spec) }, {})
  const hiddenOnlyLint = []
  requirements.forEach((req, reqIndex) => {
    for (const [checkIndex, check] of (req?.checks || []).entries()) {
      const type = check?.type || 'text'
      if (type !== 'text' && type !== 'field') continue
      const terms = (check.terms || check.keywords || []).map(String)
      if (!terms.length) continue
      const hiddenOnly = terms.filter(term => haystack.includes(term) && !visibleAll.includes(term))
      if (hiddenOnly.length) {
        const label = req?.id ? `需求 ${req.id}` : `requirements[${reqIndex}]`
        hiddenOnlyLint.push(`${label}: checks[${checkIndex}] 文本「${hiddenOnly.slice(0, 4).join('、')}${hiddenOnly.length > 4 ? ' 等' : ''}」只在 datasets/元信息中命中，未出现在组件可见字段（建议改用 visibleText 或补充展示）`)
      }
    }
  })

  const rows = requirements.map((req) => {
    const checks = req.checks || []
    const mode = req.mode || 'all'
    const outcomes = checks.map(check => runCheck(check, { spec, widgets, haystack, store, dataRuleResults }))
    const passedChecks = outcomes.filter(o => o.pass).length
    let status = 'none'
    if (mode === 'any') {
      status = passedChecks >= 1 ? 'full' : 'none'
    }
    else if (checks.length && passedChecks === checks.length) {
      status = 'full'
    }
    else if (passedChecks > 0) {
      status = 'partial'
    }
    return {
      id: req.id || '',
      section: req.section || '',
      text: req.text || '',
      must: req.must !== false,
      status,
      passedChecks,
      totalChecks: checks.length,
      matched: checks.map((check, i) => ({
        check: check.type || 'text',
        detail: outcomes[i].detail,
        pass: outcomes[i].pass,
      })),
      repair: req.repair || '',
    }
  })

  const mustRows = rows.filter(row => row.must)
  const count = status => rows.filter(row => row.status === status).length
  const reqBlocking = mustRows.filter(row => row.status !== 'full').map(row => row.id)
  const total = rows.length
  const dataRulesPass = !dataRuleReport || dataRuleReport.pass
  const sourcePass = !sourceCoverage || sourceCoverage.pass
  const blocking = [
    ...reqBlocking,
    ...(!dataRulesPass ? dataRuleReport.blocking.map(id => `rule:${id}`) : []),
    ...(!sourcePass ? (sourceCoverage.blocking || []).map(id => `section:${id}`) : []),
  ]
  const summary = {
    total,
    must: mustRows.length,
    full: count('full'),
    partial: count('partial'),
    none: count('none'),
    fullCoverageRate: total ? Number((count('full') / total).toFixed(4)) : 0,
    // 与 screen-score coverage_check.py 对齐：full + partial 都算「实质覆盖」
    substantiveCoverageRate: total
      ? Number(((count('full') + count('partial')) / total).toFixed(4))
      : 0,
    allMustFull: blocking.length === 0,
    ...(sourceCoverage ? {
      sourcePass,
      sourceSectionsTotal: sourceCoverage.total,
      sourceSectionsCovered: sourceCoverage.covered,
      sourceCoverageRate: sourceCoverage.coverageRate,
      sourceSectionsMissing: sourceCoverage.missing,
    } : {}),
    ...(dataRuleReport ? {
      dataRulesPass,
      dataRulesTotal: dataRuleReport.total,
      dataRulesPassed: dataRuleReport.passed,
    } : {}),
    pass: blocking.length === 0 && total > 0,
  }
  const unmet = mustRows.filter(row => row.status !== 'full')
  const repairInstructions = unmet.map(row => ({ id: row.id, text: row.text, repair: row.repair || '' }))
  if (!dataRulesPass) {
    for (const row of dataRuleReport.results.filter(r => r.must && !r.pass)) {
      repairInstructions.push({ id: `rule:${row.id}`, text: `数据规则 ${row.id}`, repair: row.detail })
    }
  }
  if (sourceCoverage && !sourceCoverage.pass) {
    for (const miss of sourceCoverage.missingSections || []) {
      repairInstructions.push({
        id: `section:${miss.id}`,
        text: `PRD 章节未映射：${miss.id} ${miss.title}`,
        repair: '补充 requirements 条目并标注 source.section（或加入 outOfScope 说明原因）',
      })
    }
  }
  const lint = lintRequirements(requirements)
  lint.push(...hiddenOnlyLint)
  if (sourceCoverage) lint.push(...(sourceCoverage.warnings || []))

  return {
    // 与 screen-score 的 coverage.json 对齐，下游 generation_gate.py / extract_evidence.py 可直接消费
    input: {
      requirements: requirementsSpec?.id || '',
      title: requirementsSpec?.title || '',
    },
    rule: 'R1 完全覆盖：每条 must 需求必须达到 full，partial / none 均不通过',
    pass: summary.pass,
    summary,
    blocking,
    requirements: rows,
    ...(sourceCoverage ? { sourceCoverage } : {}),
    ...(dataRuleReport ? { dataRules: dataRuleReport } : {}),
    repairInstructions,
    repairs: repairInstructions.map(row => ({ id: row.id, text: row.text, repair: row.repair || '待补充' })),
    lint,
  }
}

export function formatRequirementsGate(report) {
  const s = report.summary
  const lines = [
    `${report.pass ? '✓' : '✗'} 需求门禁（R1 完全覆盖）：`
    + `${report.pass ? '通过' : '未通过'} · 完全 ${s.full} · 部分 ${s.partial} · 未覆盖 ${s.none}`
    + `（must ${s.must}/${s.total}）`,
  ]
  for (const item of report.repairs) {
    lines.push(`  - ${item.id} ${item.text}（修复：${item.repair}）`)
  }
  if (report.sourceCoverage) {
    const sc = report.sourceCoverage
    lines.push(`  ${sc.pass ? '✓' : '✗'} 源 PRD 章节覆盖：${sc.covered}/${sc.total}`
      + `${sc.outOfScope ? `（排除 ${sc.outOfScope}）` : ''}${sc.missing ? ` · 缺口 ${sc.missing}` : ''}`)
  }
  if (report.dataRules) {
    const dr = report.dataRules
    lines.push(`  ${dr.pass ? '✓' : '✗'} 数据规则：${dr.passed}/${dr.total} 通过`)
    for (const row of dr.results.filter(r => r.must && !r.pass)) lines.push(`  - ${row.id}: ${row.detail}`)
  }
  if (!s.total) lines.push('  - 需求清单为空，无法判定完全覆盖')
  for (const warning of report.lint || []) {
    lines.push(`  ⚠ ${warning}`)
  }
  return lines.join('\n')
}

/** 与 screen-score coverage_check.py 的 --md 输出对齐 */
export function formatRequirementsMarkdown(report) {
  const s = report.summary
  const lines = [
    '# 需求完全覆盖校验（规则 R1）',
    '',
    `- 判定：**${report.pass ? '通过' : '未通过'}**`,
    `- 需求总数 ${s.total} 条（must ${s.must} 条）`,
    `- 完全覆盖 ${s.full} · 部分覆盖 ${s.partial} · 未覆盖 ${s.none}`,
    `- 完全覆盖率 ${(s.fullCoverageRate * 100).toFixed(1)}% · 实质覆盖率 ${(s.substantiveCoverageRate * 100).toFixed(1)}%`,
    '',
    '## 未完全覆盖的 must 需求',
    '',
    '| ID | 需求 | 状态 | 命中检查 | 修复方向 |',
    '|---|---|---|---:|---|',
  ]
  for (const row of report.requirements) {
    if (row.must && row.status !== 'full') {
      lines.push(
        `| ${row.id} | ${row.text} | ${row.status} | `
        + `${row.passedChecks}/${row.totalChecks} | ${row.repair || '待补充'} |`,
      )
    }
  }
  lines.push('', '## 全量明细', '', '| ID | 需求 | 状态 | 命中检查 |', '|---|---|---|---:|')
  for (const row of report.requirements) {
    lines.push(`| ${row.id} | ${row.text} | ${row.status} | ${row.passedChecks}/${row.totalChecks} |`)
  }
  if (report.dataRules) {
    const dr = report.dataRules
    lines.push('', '## 数据规则（dataRules）', '', `判定：**${dr.pass ? '通过' : '未通过'}**（${dr.passed}/${dr.total}）`, '', '| ID | 判定 | 实际/期望 |', '|---|---|---|')
    for (const row of dr.results) {
      lines.push(`| ${row.id} | ${row.pass ? '通过' : '未通过'} | ${String(row.detail).replace(/\|/g, '/')} |`)
    }
  }
  if (report.sourceCoverage) {
    lines.push('', formatSourceCoverageMarkdown(report.sourceCoverage).trimEnd())
  }
  if (report.lint?.length) {
    lines.push('', '## 需求清单告警', '')
    for (const warning of report.lint) lines.push(`- ${warning}`)
  }
  return lines.join('\n') + '\n'
}

/** 把门禁结果写成 coverage.json / report.md，字段与 screen-score 对齐 */
export function writeRequirementsArtifacts(report, { out, md } = {}) {
  const files = []
  if (out) {
    const target = path.resolve(out)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, JSON.stringify(report, null, 2) + '\n', 'utf8')
    files.push(target)
  }
  if (md) {
    const target = path.resolve(md)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, formatRequirementsMarkdown(report), 'utf8')
    files.push(target)
  }
  return files
}
