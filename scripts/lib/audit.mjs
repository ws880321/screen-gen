/**
 * 数据溯源审计。
 *
 * 回答一个问题：大屏里的每个数字，能不能在用户给的原始数据里找到？
 * 用来抓「为了凑总数/凑 100% 而悄悄改数」这类问题。
 */

import { flattenWidgets } from './layout.mjs'
import { parseNumber } from './numbers.mjs'

const NUMBER_RE = /(-?\d[\d,]*(?:\.\d+)?)\s*(千|万|亿|[kKwW])?\s*(%|‰)?/g
const SCALES = { 千: 1e3, 万: 1e4, 亿: 1e8, k: 1e3, K: 1e3, w: 1e4, W: 1e4 }

/**
 * 从任意文本（Markdown / CSV / JSON / 接口返回）提取所有数字。
 * 带单位的写法会同时保留原值和换算值："1.2万" → 1.2 与 12000。
 */
export function extractNumbers(text) {
  const out = new Set()
  const input = String(text ?? '')
  for (const match of input.matchAll(NUMBER_RE)) {
    const base = Number(match[1].replace(/,/g, ''))
    if (!Number.isFinite(base)) continue
    out.add(base)
    if (match[2]) out.add(Number((base * SCALES[match[2]]).toPrecision(12)))
  }
  return [...out].sort((a, b) => a - b)
}

function nearest(list, value) {
  let best = null
  let bestDiff = Infinity
  for (const n of list) {
    const diff = Math.abs(n - value)
    if (diff < bestDiff) {
      bestDiff = diff
      best = n
    }
  }
  return { value: best, diff: bestDiff }
}

/** 判断某个值能否由源数据中两个数加减得到，返回最多 2 条算式。 */
function pairHints(source, value, tolerance) {
  const hints = []
  // 两个操作数都要“有分量”，否则 88200+7 这种巧合会把改过的数洗成派生值。
  const floor = Math.max(1, Math.abs(value) * 0.05)
  const list = source.slice(0, 2000)
  for (let i = 0; i < list.length; i += 1) {
    for (let j = i + 1; j < list.length; j += 1) {
      const a = list[i]
      const b = list[j]
      if (Math.abs(a) < floor || Math.abs(b) < floor) continue
      if (Math.abs(Math.abs(a - b) - value) <= tolerance) hints.push(`${Math.max(a, b)} - ${Math.min(a, b)}`)
      else if (Math.abs(Math.abs(a + b) - value) <= tolerance) hints.push(`${a} + ${b}`)
      if (hints.length >= 2) return hints
    }
  }
  return hints
}

function numeric(value) {
  return parseNumber(value)
}

function collectWidgetNumbers(doc, only) {
  const items = []
  const push = (widget, path, value, kind = 'data') => {
    const n = numeric(value)
    if (n === null) return
    const display = typeof value === 'string' ? value.trim() : undefined
    items.push({ widget, path, value: n, kind, display })
  }
  const walkData = (widget, path, data, kind = 'data') => {
    if (Array.isArray(data)) {
      data.forEach((v, i) => {
        if (Array.isArray(v)) v.forEach((x, j) => push(widget, `${path}[${i}][${j}]`, x, kind))
        else push(widget, `${path}[${i}]`, v, kind)
      })
    }
  }

  for (const node of flattenWidgets(doc.layout)) {
    const id = node.id || node.type
    if (only && !only.has(node.id)) continue
    switch (node.type) {
      case 'kpi':
      case 'stat':
        push(id, 'value', node.value)
        push(id, 'delta', node.delta, 'derived')
        walkData(id, 'spark', node.spark, 'derived')
        break
      case 'chart': {
        push(id, 'value', node.value)
        for (const s of node.series || []) walkData(id, `series[${s.name || ''}]`, s.data)
        for (const it of node.items || []) push(id, `items[${it.name || ''}]`, it.value)
        break
      }
      case 'map':
        for (const r of node.regions || []) push(id, `regions[${r.name || ''}]`, r.value)
        break
      case 'rank':
      case 'progress':
      case 'timeline':
      case 'status':
      case 'list':
        for (const it of node.items || []) push(id, `items[${it.name || ''}]`, it.value)
        break
      case 'table':
        for (const [ri, row] of (node.rows || []).entries()) {
          for (const [k, v] of Object.entries(row)) push(id, `rows[${ri}].${k}`, v)
        }
        break
      default:
        break
    }
  }
  return items
}

function collectJsonNumbers(json) {
  const items = []
  const skip = new Set(['max', 'min', 'weight', 'zoom', 'width', 'height', 'version'])
  const walk = (value, path) => {
    if (typeof value === 'number') {
      if (Number.isFinite(value)) items.push({ widget: path.split('.')[0] || 'data', path, value, kind: 'data' })
      return
    }
    if (Array.isArray(value)) {
      value.forEach((v, i) => walk(v, `${path}[${i}]`))
      return
    }
    if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) {
        if (skip.has(k)) continue
        walk(v, path ? `${path}.${k}` : k)
      }
    }
  }
  walk(json, '')
  return items
}

const PERCENT_RE = /%|占比|比例|百分比/

/** 分项合计：组件声明了 total，或标题表明是百分比构成时，核对合计。 */
function auditComposition(doc, tolerance, only) {
  const issues = []
  for (const node of flattenWidgets(doc.layout)) {
    if (only && !only.has(node.id)) continue
    if (node.type !== 'chart' || !Array.isArray(node.items) || !node.items.length) continue
    const values = node.items.map(it => numeric(it.value)).filter(v => v !== null)
    if (values.length !== node.items.length) continue
    const sum = values.reduce((a, b) => a + b, 0)
    const declared = numeric(node.total)
    const isPercent = declared === null
      && PERCENT_RE.test(`${node.title || ''} ${node.unit || ''}`)
      && values.every(v => v >= 0 && v <= 100)
    const expected = declared !== null ? declared : (isPercent ? 100 : null)
    if (expected === null) continue
    const slack = Math.max(tolerance, expected === 100 ? 0.05 : tolerance)
    if (Math.abs(sum - expected) > slack) {
      issues.push({
        widget: node.id || node.type,
        path: 'items 合计',
        value: Number(sum.toFixed(4)),
        expected,
        diff: Number((sum - expected).toFixed(4)),
        kind: declared !== null ? 'sum' : 'percent',
      })
    }
  }
  return issues
}

/**
 * @param {object} doc screen.json（含 layout），或 data.json
 * @param {string} sourceText 用户原始数据（Markdown/CSV/JSON 均可）
 * @param {{tolerance?:number, allow?:number[], only?:Set<string>}} [options]
 */
export function auditDoc(doc, sourceText, options = {}) {
  const tolerance = Number.isFinite(options.tolerance) ? Math.abs(options.tolerance) : 0.001
  const allow = new Set((options.allow || []).map(Number))
  const only = options.only instanceof Set ? options.only : null
  const source = extractNumbers(sourceText)
  const checked = doc && doc.layout ? collectWidgetNumbers(doc, only) : collectJsonNumbers(doc)

  const missing = []
  const derived = []
  for (const item of checked) {
    if (allow.has(item.value)) continue
    const hit = source.some(n => Math.abs(n - item.value) <= tolerance)
    if (hit) continue
    if (item.kind === 'data') {
      const hints = pairHints(source, item.value, tolerance)
      // 有算式时不再附 nearest：那个数跟当前值无关，只会干扰判断。
      if (hints.length) derived.push({ ...item, hint: hints[0] })
      else {
        const near = nearest(source, item.value)
        missing.push({ ...item, nearest: near.value, diff: near.diff })
      }
    }
    else {
      const near = nearest(source, item.value)
      derived.push({ ...item, nearest: near.value, diff: near.diff })
    }
  }

  const warnings = []
  const sums = doc && doc.layout ? auditComposition(doc, tolerance, only) : []
  if (doc && doc.layout) {
    for (const node of flattenWidgets(doc.layout)) {
      if (only && !only.has(node.id)) continue
      if (node.type !== 'chart') continue
      const cats = node.categories?.length || 0
      for (const s of node.series || []) {
        if (cats && Array.isArray(s.data) && s.data.length !== cats) {
          warnings.push(`${node.id || 'chart'}: 系列「${s.name || ''}」有 ${s.data.length} 个点，categories 有 ${cats} 个`)
        }
      }
    }
  }

  return {
    sourceCount: source.length,
    checked: checked.length,
    missing,
    derived,
    sums,
    warnings,
  }
}
