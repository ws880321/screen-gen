import { numberItem } from '../collect-shared.mjs'
import { SYSTEMS, int, pick } from '../demo-shared.mjs'
import { esc, panel } from './shared.mjs'

function Table(node, rect, ctx) {
  const columns = node.columns || []
  const rows = node.rows || []
  const cols = columns.map(c => (Number.isFinite(c.width) ? `${c.width}px` : '1fr')).join(' ')
  const head = columns.map(c => `<span class="tbl-cell" style="text-align:${c.align || 'left'}">${esc(c.label ?? c.key)}</span>`).join('')
  const rowHtml = r => `<div class="tbl-row">${columns.map(c => `<span class="tbl-cell" style="text-align:${c.align || 'left'}">${esc(r[c.key] ?? '')}</span>`).join('')}</div>`

  const available = rect.h - (node.title ? 46 : 10) - 32
  const maxRows = Math.max(1, Math.floor(available / 30))
  const scrolling = rows.length > maxRows
  const visible = scrolling ? rows.slice(0, maxRows) : rows
  const trackRows = scrolling ? visible.concat(visible) : visible
  const track = `<div class="tbl-track" style="${scrolling ? `--dur:${Math.max(6, visible.length * 2.2)}s` : 'animation:none'}">${trackRows.map(rowHtml).join('')}</div>`

  const body = `<div class="tbl" style="--cols:${cols}">`
    + `<div class="tbl-head">${head}</div>`
    + `<div class="tbl-scroll">${track}</div>`
    + '</div>'
  return panel(node, rect, body, ctx, { className: 'w-table' })
}

export default {
  type: 'table',
  minSize: [320, 200],
  needsTitle: true,
  dataWidget: true,
  render: Table,
  hasData: node => Array.isArray(node.rows) && node.rows.length > 0,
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
    if (node.rows?.length && node.columns?.length) {
      const keys = new Set(node.columns.map(c => c.key))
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
