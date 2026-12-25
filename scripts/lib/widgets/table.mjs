import { numberItem } from '../collect-shared.mjs'
import { SYSTEMS, int, pick } from '../demo-shared.mjs'
import { parseNumber } from '../numbers.mjs'
import { attr, esc, panel, rowDrillAttrs } from './shared.mjs'

const ROW_H = 30

function rowHeightOf(node) {
  const value = Number(node?.rowHeight)
  return Number.isFinite(value) ? Math.max(20, Math.min(40, value)) : ROW_H
}
const SCROLL_MODES = new Set(['marquee', 'paged', 'none', 'auto'])
const TONE_TEXT = { bad: '异常', warn: '警示', ok: '正常' }

/** 嵌入 DOM 的 JSON：转义 "<" 防止数据里的 </script> 提前结束脚本块 */
function jsonForHtml(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c')
}

function maxAtOnce(node, rect) {
  const available = rect.h - (node.title ? 46 : 10) - 32
  return Math.max(1, Math.floor(available / rowHeightOf(node)))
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

/** 把数据行展开成“组标题行 + 数据行”的显示序列；index 指向排序后的原始行 */
function buildEntries(rows, groupBy) {
  if (!groupBy) return rows.map((row, index) => ({ kind: 'row', row, index }))
  const groups = new Map()
  rows.forEach((row, index) => {
    const key = row[groupBy] ?? ''
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push({ row, index })
  })
  const entries = []
  for (const [key, list] of groups) {
    entries.push({ kind: 'group', name: key, count: list.length })
    for (const item of list) entries.push({ kind: 'row', row: item.row, index: item.index })
  }
  return entries
}

/** bar 单元格的归一化最大值：显式 max 优先，否则取该列数值最大值（至少 1，避免除零） */
function barMaxByKey(columns, rows) {
  const out = new Map()
  for (const column of columns) {
    if (!column || column.cell !== 'bar') continue
    const explicit = Number(column.max)
    if (Number.isFinite(explicit) && explicit > 0) {
      out.set(column.key, explicit)
      continue
    }
    let max = 0
    for (const row of rows) {
      const value = parseNumber(row?.[column.key])
      if (value != null && value > max) max = value
    }
    out.set(column.key, max > 0 ? max : 1)
  }
  return out
}

function renderCellContent(column, row, maxByKey) {
  const raw = row[column.key]
  const text = raw == null ? '' : String(raw)
  if (column.cell === 'bar') {
    const value = parseNumber(raw)
    const max = maxByKey?.get(column.key) || 1
    const pct = value == null ? 0 : Math.max(0, Math.min(100, (value / max) * 100))
    return `<span class="tbl-bar" aria-hidden="true"><i style="width:${pct.toFixed(1)}%"></i></span><span class="tbl-bar-val">${esc(text)}</span>`
  }
  return esc(text)
}

function renderEntries(entries, columns, highlight, clickable, rowDrill, decorative = false, sortable = false, selected = null, selectedField = 'year', linkGroup = null, maxByKey = null) {
  return entries.map((entry) => {
    if (entry.kind === 'group') {
      return `<div class="tbl-group"><span>${esc(entry.name || '（空）')}</span><i>${entry.count} 条</i></div>`
    }
    const row = entry.row
    const tone = rowTone(row, highlight)
    const rowAttr = clickable && entry.index !== undefined ? ` data-row="${entry.index}"` : ''
    const selectedClass = selected != null && String(row[selectedField]) === String(selected) ? ' is-selected' : ''
    // 走马灯的重复副本是 aria-hidden 的装饰层：保留点击数据，但不给 tabindex/role，避免重复 tab 停靠
    const drillAttr = rowDrillAttrs({ rowDrill }, row, { focusable: !decorative })
    // title 让被列宽省略号截断的单元格悬停时仍能看到完整内容
    // 着色规则同时补一段隐藏文字，色觉障碍 / 读屏用户不依赖颜色也能拿到严重度
    const linkAttr = linkGroup && row?.name !== undefined && row?.name !== null ? ` data-link-key="${attr(row.name)}"` : ''
    return `<div class="tbl-row${tone ? ` hl-${esc(tone)}` : ''}${selectedClass}${clickable || rowDrill ? ' is-clickable' : ''}"${linkAttr}${rowAttr}${drillAttr}>${columns.map((c, ci) => {
      const bar = c.cell === 'bar'
      const align = c.align || (bar ? 'right' : 'left')
      return `<span class="tbl-cell${c.align === 'right' || bar ? ' is-num' : ''}${bar ? ' tbl-bar-cell' : ''}" title="${esc(row[c.key] ?? '')}"${sortable ? ` data-sort-value="${attr(row[c.key] ?? '')}"` : ''} style="text-align:${align}">${ci === 0 && tone ? `<span class="v-hide">${TONE_TEXT[tone] || tone}：</span>` : ''}${renderCellContent(c, row, maxByKey)}</span>`
    }).join('')}</div>`
  }).join('')
}

function Table(node, rect, ctx) {
  const columns = node.columns || []
  const rows = sortRows(node.rows || [], node.sort)
  const maxByKey = barMaxByKey(columns, rows)
  const cols = columns.map(c => (Number.isFinite(c.width) ? `${c.width}px` : '1fr')).join(' ')

  const atOnce = maxAtOnce(node, rect)
  const pageSize = clampPageSize(node, atOnce)
  const entries = buildEntries(rows, node.groupBy)
  const requestedMode = SCROLL_MODES.has(node.scroll) ? node.scroll : 'marquee'
  const mode = requestedMode === 'auto' ? (entries.length > atOnce ? 'paged' : 'none') : requestedMode
  const sortable = node.sortable === true && mode === 'none'
  const head = columns.map((c, index) => `<span class="tbl-cell${sortable ? ' is-sortable' : ''}" style="text-align:${c.align || 'left'}"${sortable ? ` data-sort-key="${attr(c.key)}" data-sort-index="${index}"` : ''}>${esc(c.label ?? c.key)}</span>`).join('')
  const overflow = entries.length > atOnce
  const rowDrill = node.rowDrill !== undefined
  const clickable = !rowDrill && node.rowClick !== undefined && node.rowClick !== false
  const exportOn = node.export === true || typeof node.export === 'string'
  const exportName = typeof node.export === 'string' && node.export.trim()
    ? node.export.trim()
    : (node.title || 'table')

  let body
  if (mode === 'none') {
    const shown = entries.slice(0, pageSize)
    body = `<div class="tbl-track" style="animation:none">${renderEntries(shown, columns, node.highlight, clickable, node.rowDrill, false, sortable, node.selected, node.selectedField || 'year', node.linkGroup, maxByKey)}</div>`
  }
  else if (mode === 'paged' && overflow) {
    const pages = []
    for (let i = 0; i < entries.length; i += pageSize) pages.push(entries.slice(i, i + pageSize))
    const uid = `t${++ctx.seq}`
    // 每页固定高度，轨道按“页高”平移；用 px 而不是 %，因为 % 相对整条轨道而不是一页
    const pageH = pageSize * rowHeightOf(node)
    const frames = pages
      .map((_, i) => `${((i * 100) / pages.length).toFixed(2)}%{transform:translateY(-${i * pageH}px)}`)
      .join('')
    const style = `<style>@keyframes tbl-page-${uid}{${frames}}
      .tbl-paged-${uid}{position:relative;height:${pageH}px;overflow:hidden}
      .tbl-paged-${uid} .tbl-track{animation:tbl-page-${uid} ${pages.length * 4}s step-end infinite}
      .tbl-paged-${uid} .tbl-page{height:${pageH}px}</style>`
    const pageHtml = pages.map(page => `<div class="tbl-page">${renderEntries(page, columns, node.highlight, clickable, node.rowDrill, false, false, node.selected, node.selectedField || 'year', node.linkGroup, maxByKey)}</div>`).join('')
    body = `${style}<div class="tbl-paged tbl-paged-${uid}"><div class="tbl-track">${pageHtml}</div></div>`
  }
  else {
    // 默认走马灯：复制全量数据做无缝循环。副本单独包一层，动效关闭时只留第一份并可手动滚动，
    // 否则仍会看到重复数据、且超出可视区的行永远不可达
    const dur = Math.max(8, (entries.length * 1.2).toFixed(1))
    const copy = renderEntries(entries, columns, node.highlight, clickable, node.rowDrill, false, false, node.selected, node.selectedField || 'year', node.linkGroup, maxByKey)
    const copyDecor = overflow
      ? renderEntries(entries, columns, node.highlight, clickable, node.rowDrill, true, false, node.selected, node.selectedField || 'year', node.linkGroup, maxByKey)
      : ''
    body = `<div class="tbl-track" style="${overflow ? `--dur:${dur}s` : 'animation:none'}">`
      + `<div class="tbl-copy">${copy}</div>`
      + (overflow ? `<div class="tbl-copy" aria-hidden="true">${copyDecor}</div>` : '')
      + '</div>'
  }

  // 行点击/导出共用一份嵌入数据：与当前状态渲染出的行完全一致
  const dataTag = clickable || exportOn
    ? `<script type="application/json" class="tbl-data">${jsonForHtml({
      name: exportName,
      columns,
      rows,
      detail: clickable && typeof node.rowClick === 'object' ? node.rowClick : undefined,
    })}</script>`
    : ''
  const actions = exportOn
    ? '<button type="button" class="w-action" data-export="1" title="导出 CSV">导出</button>'
    : ''

  const caption = node.captionStat && typeof node.captionStat === 'object'
    ? `<div class="tbl-caption"><span>${esc(node.captionStat.label || '')}</span>`
      + `<b>${esc(node.captionStat.value ?? '')}</b><small>${esc(node.captionStat.unit || '')}</small></div>`
    : ''
  const html = caption
    + `<div class="tbl${clickable || rowDrill ? ' is-clickable' : ''}${node.tone === 'risk' ? ' is-risk' : ''}${node.paired ? ' is-paired' : ''}"${clickable && !rowDrill ? ' data-row-click="1"' : ''} style="--cols:${cols};--row-h:${rowHeightOf(node)}px">`
    + `<div class="tbl-head">${head}</div>`
    + `<div class="tbl-scroll">${body}</div>`
    + '</div>'
    + dataTag
  return panel(node, rect, html, ctx, { className: 'w-table', actions, linkGroup: node.linkGroup })
}

export default {
  type: 'table',
  minSize: [320, 200],
  needsTitle: true,
  dataWidget: true,
  render: Table,
  hasData: node => Array.isArray(node.rows) && node.rows.length > 0,
  capacity(node, rect) {
    const atOnce = maxAtOnce(node, rect)
    const pageSize = clampPageSize(node, atOnce)
    // 分组标题也占行高：可见数据行要按实际展开后的序列数
    const entries = buildEntries(node.rows || [], node.groupBy)
    const requested = SCROLL_MODES.has(node.scroll) ? node.scroll : 'marquee'
    const mode = requested === 'auto' ? (entries.length > atOnce ? 'paged' : 'none') : requested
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
  validate(node, label, { err, warn, info }) {
    if (node.columns && !Array.isArray(node.columns)) err(`${label}: columns 必须是数组`)
    if (Array.isArray(node.columns)) {
      node.columns.forEach((col, idx) => {
        if (!col || typeof col !== 'object') {
          err(`${label}: columns[${idx}] 必须是对象`)
          return
        }
        if (col.cell !== undefined && !['text', 'bar'].includes(col.cell)) {
          err(`${label}: columns[${idx}].cell 只能是 text / bar，当前 "${col.cell}"`)
        }
        if (col.max !== undefined && (!Number.isFinite(Number(col.max)) || Number(col.max) <= 0)) {
          err(`${label}: columns[${idx}].max 必须是 > 0 的数字`)
        }
      })
    }
    if (node.rows && !Array.isArray(node.rows)) err(`${label}: rows 必须是数组`)
    if (node.scroll && !SCROLL_MODES.has(node.scroll)) err(`${label}: scroll 只能是 marquee / paged / none / auto`)
    if (Array.isArray(node.rows) && node.rows.length > 8 && !node.scroll) {
      info(`${label}: ${node.rows.length} 行且未指定 scroll，默认走马灯；固定阅读建议 scroll:"paged" 或 "none" + rowHeight`)
    }
    if (node.pageSize !== undefined && (!Number.isFinite(node.pageSize) || node.pageSize <= 0)) {
      err(`${label}: pageSize 必须是正整数`)
    }
    if (node.sortable !== undefined && typeof node.sortable !== 'boolean') {
      err(`${label}: sortable 必须是布尔值`)
    }
    if (node.sortable === true && node.scroll !== 'none') {
      err(`${label}: sortable 只支持 scroll:"none"（其它滚动模式有副本行，排序会错位）`)
    }
    if (node.sortable === true && node.groupBy) err(`${label}: sortable 不支持 groupBy（排序会打乱分组）`)
    if (node.sortable === true && node.export) err(`${label}: sortable 不支持 export（导出顺序与本地排序不一致）`)
    if (node.sortable === true && node.pageSize && node.rows?.length > node.pageSize) {
      warn(`${label}: sortable 只排序当前可见的 ${node.pageSize} 行，隐藏行不参与排序`)
    }
    if (node.groupBy !== undefined && typeof node.groupBy !== 'string') err(`${label}: groupBy 必须是字段名`)
    if (node.export !== undefined && node.export !== true && node.export !== false && typeof node.export !== 'string') {
      err(`${label}: export 只能是 true / false 或导出文件名`)
    }
    if (node.highlight !== undefined) {
      const rules = Array.isArray(node.highlight) ? node.highlight : [node.highlight]
      for (const [i, rule] of rules.entries()) {
        if (!rule || typeof rule !== 'object' || !rule.field) {
          err(`${label}: highlight[${i}] 必须是 { field, op?, value?, tone? }`)
          continue
        }
        if (rule.tone !== undefined && !['ok', 'warn', 'bad'].includes(rule.tone)) {
          err(`${label}: highlight[${i}].tone 只能是 ok / warn / bad`)
        }
      }
    }
    if (node.rowClick !== undefined && typeof node.rowClick !== 'boolean') {
      if (!node.rowClick || typeof node.rowClick !== 'object' || Array.isArray(node.rowClick)) {
        err(`${label}: rowClick 只能是 true / false 或 { title, subtitle, note }`)
      }
    }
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
