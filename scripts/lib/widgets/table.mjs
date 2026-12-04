import { numberItem } from '../collect-shared.mjs'
import { SYSTEMS, int, pick } from '../demo-shared.mjs'
import { parseNumber } from '../numbers.mjs'
import { esc, panel } from './shared.mjs'

const ROW_H = 30
const SCROLL_MODES = new Set(['marquee', 'paged', 'none'])

function maxAtOnce(node, rect) {
  const available = rect.h - (node.title ? 46 : 10) - 32
  return Math.max(1, Math.floor(available / ROW_H))
}

/** 请求的 pageSize 不能超过一屏能放下的行数，否则超出部分永远不可见 */
function clampPageSize(node, atOnce) {
  const requested = Number.isFinite(node.pageSize) && node.pageSize > 0 ? Math.floor(node.pageSize) : atOnce
  return Math.min(requested, atOnce)
}

function sortRows(rows, sort) {
  const rules = (Array.isArray(sort) ? sort : sort ? [sort] : []).filter(r => r && (r.key || r.by))
  if (!rules.length) return rows.slice()
  return rows.slice().sort((a, b) => {
    for (const rule of rules) {
      const key = rule.key || rule.by
      const dir = rule.dir === 'desc' ? -1 : 1
      const av = a[key]
      const bv = b[key]
      if (av === bv) continue
      if (av === null || av === undefined) return -1 * dir
      if (bv === null || bv === undefined) return dir
      const na = parseNumber(av)
      const nb = parseNumber(bv)
      if (na != null && nb != null) {
        const diff = na - nb
        if (diff) return diff * dir
        continue
      }
      const diff = String(av).localeCompare(String(bv), 'zh-Hans-CN')
      if (diff) return diff * dir
    }
    return 0
  })
}

function matchRule(row, rule) {
  if (!rule || !rule.field) return false
  const value = row[rule.field]
  const target = rule.value
  const na = parseNumber(value)
  const nb = parseNumber(target)
  switch (rule.op || 'gte') {
    case 'eq': return na != null && nb != null ? na === nb : String(value) === String(target)
    case 'ne': return na != null && nb != null ? na !== nb : String(value) !== String(target)
    case 'gt': return na != null && nb != null && na > nb
    case 'gte': return na != null && nb != null && na >= nb
    case 'lt': return na != null && nb != null && na < nb
    case 'lte': return na != null && nb != null && na <= nb
    case 'contains': return String(value ?? '').includes(String(target))
    case 'exists': return value !== null && value !== undefined
    default: return false
  }
}

function rowTone(row, highlight) {
  const rules = Array.isArray(highlight) ? highlight : highlight ? [highlight] : []
  for (const rule of rules) {
    if (matchRule(row, rule)) return rule.tone || 'bad'
  }
  return null
}

/** 把数据行展开成“组标题行 + 数据行”的显示序列 */
function buildEntries(rows, groupBy) {
  if (!groupBy) return rows.map(row => ({ kind: 'row', row }))
  const groups = new Map()
  for (const row of rows) {
    const key = row[groupBy] ?? ''
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(row)
  }
  const entries = []
  for (const [key, list] of groups) {
    entries.push({ kind: 'group', name: key, count: list.length })
    for (const row of list) entries.push({ kind: 'row', row })
  }
  return entries
}

function renderEntries(entries, columns, highlight) {
  return entries.map((entry) => {
    if (entry.kind === 'group') {
      return `<div class="tbl-group"><span>${esc(entry.name || '（空）')}</span><i>${entry.count} 条</i></div>`
    }
    const row = entry.row
    const tone = rowTone(row, highlight)
    // title 让被列宽省略号截断的单元格悬停时仍能看到完整内容
    return `<div class="tbl-row${tone ? ` hl-${esc(tone)}` : ''}">${columns.map(c => `<span class="tbl-cell${c.align === 'right' ? ' is-num' : ''}" title="${esc(row[c.key] ?? '')}" style="text-align:${c.align || 'left'}">${esc(row[c.key] ?? '')}</span>`).join('')}</div>`
  }).join('')
}

function Table(node, rect, ctx) {
  const columns = node.columns || []
  const rows = sortRows(node.rows || [], node.sort)
  const cols = columns.map(c => (Number.isFinite(c.width) ? `${c.width}px` : '1fr')).join(' ')
  const head = columns.map(c => `<span class="tbl-cell" style="text-align:${c.align || 'left'}">${esc(c.label ?? c.key)}</span>`).join('')

  const mode = SCROLL_MODES.has(node.scroll) ? node.scroll : 'marquee'
  const atOnce = maxAtOnce(node, rect)
  const pageSize = clampPageSize(node, atOnce)
  const entries = buildEntries(rows, node.groupBy)
  const overflow = entries.length > atOnce

  let body
  if (mode === 'none') {
    const shown = entries.slice(0, pageSize)
    body = `<div class="tbl-track" style="animation:none">${renderEntries(shown, columns, node.highlight)}</div>`
  }
  else if (mode === 'paged' && overflow) {
    const pages = []
    for (let i = 0; i < entries.length; i += pageSize) pages.push(entries.slice(i, i + pageSize))
    const uid = `t${++ctx.seq}`
    // 每页固定高度，轨道按“页高”平移；用 px 而不是 %，因为 % 相对整条轨道而不是一页
    const pageH = pageSize * ROW_H
    const frames = pages
      .map((_, i) => `${((i * 100) / pages.length).toFixed(2)}%{transform:translateY(-${i * pageH}px)}`)
      .join('')
    const style = `<style>@keyframes tbl-page-${uid}{${frames}}
      .tbl-paged-${uid}{position:relative;height:${pageH}px;overflow:hidden}
      .tbl-paged-${uid} .tbl-track{animation:tbl-page-${uid} ${pages.length * 4}s step-end infinite}
      .tbl-paged-${uid} .tbl-page{height:${pageH}px}</style>`
    const pageHtml = pages.map(page => `<div class="tbl-page">${renderEntries(page, columns, node.highlight)}</div>`).join('')
    body = `${style}<div class="tbl-paged tbl-paged-${uid}"><div class="tbl-track">${pageHtml}</div></div>`
  }
  else {
    // 默认走马灯：复制全量数据做无缝循环，不能只复制可视区（否则后面的行永远看不到）
    const trackEntries = overflow ? entries.concat(entries) : entries
    const dur = Math.max(8, (entries.length * 1.2).toFixed(1))
    body = `<div class="tbl-track" style="${overflow ? `--dur:${dur}s` : 'animation:none'}">${renderEntries(trackEntries, columns, node.highlight)}</div>`
  }

  const html = `<div class="tbl" style="--cols:${cols}">`
    + `<div class="tbl-head">${head}</div>`
    + `<div class="tbl-scroll">${body}</div>`
    + '</div>'
  return panel(node, rect, html, ctx, { className: 'w-table' })
}

export default {
  type: 'table',
  minSize: [320, 200],
  needsTitle: true,
  dataWidget: true,
  render: Table,
  hasData: node => Array.isArray(node.rows) && node.rows.length > 0,
  capacity(node, rect) {
    const mode = SCROLL_MODES.has(node.scroll) ? node.scroll : 'marquee'
    const atOnce = maxAtOnce(node, rect)
    const pageSize = clampPageSize(node, atOnce)
    // 分组标题也占行高：可见数据行要按实际展开后的序列数
    const entries = buildEntries(node.rows || [], node.groupBy)
    const shown = entries.slice(0, mode === 'none' ? pageSize : atOnce)
    return {
      visible: shown.filter(entry => entry.kind === 'row').length,
      scrolls: mode !== 'none',
    }
  },
  demo(w, rand) {
    if (!w.columns?.length) {
      w.columns = [
        { key: 'name', label: '名称' },
        { key: 'value', label: '数值', align: 'right' },
        { key: 'status', label: '状态' },
        { key: 'time', label: '更新时间' },
      ]
    }
    if (!w.rows?.length) {
      const statuses = ['正常', '告警', '离线', '维护中']
      w.rows = Array.from({ length: 8 }, (_, i) => ({
        name: `${pick(rand, SYSTEMS)}-${String(i + 1).padStart(2, '0')}`,
        value: int(rand, 10, 999),
        status: pick(rand, statuses),
        time: `09:${String(int(rand, 0, 59)).padStart(2, '0')}`,
      }))
    }
  },
  validate(node, label, { err, warn }) {
    if (node.columns && !Array.isArray(node.columns)) err(`${label}: columns 必须是数组`)
    if (node.rows && !Array.isArray(node.rows)) err(`${label}: rows 必须是数组`)
    if (node.scroll && !SCROLL_MODES.has(node.scroll)) err(`${label}: scroll 只能是 marquee / paged / none`)
    if (node.pageSize !== undefined && (!Number.isFinite(node.pageSize) || node.pageSize <= 0)) {
      err(`${label}: pageSize 必须是正整数`)
    }
    if (node.groupBy !== undefined && typeof node.groupBy !== 'string') err(`${label}: groupBy 必须是字段名`)
    if (node.rows?.length && node.columns?.length) {
      const keys = new Set(node.columns.map(c => c.key))
      if (node.groupBy && !keys.has(node.groupBy)) warn(`${label}: groupBy "${node.groupBy}" 不是任何列的 key`)
      const missing = node.rows.slice(0, 3).flatMap(r => Object.keys(r).filter(k => !keys.has(k)))
      if (missing.length) warn(`${label}: rows 中的字段 ${[...new Set(missing)].join('、')} 没有对应 column`)
    }
  },
  numbers(node, id) {
    const out = []
    for (const [ri, row] of (node.rows || []).entries()) {
      for (const [k, v] of Object.entries(row)) {
        const item = numberItem(id, `rows[${ri}].${k}`, v)
        if (item) out.push(item)
      }
    }
    return out
  },
}
