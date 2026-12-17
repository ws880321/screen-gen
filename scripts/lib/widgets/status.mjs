import { numberItem } from '../collect-shared.mjs'
import { SYSTEMS, int } from '../demo-shared.mjs'
import { esc, panel, rowDrillAttrs } from './shared.mjs'

const STATUS_TEXT = {
  online: '在线',
  running: '运行中',
  warning: '告警',
  error: '故障',
  offline: '离线',
  idle: '空闲',
}

function Status(node, rect, ctx) {
  const cols = Math.max(1, Math.min(6, node.columns || (rect.w > 520 ? 3 : 2)))
  const rows = Math.max(1, Math.floor((rect.h - 50) / 64))
  const items = (node.items || []).slice(0, cols * rows)
  const sparse = items.length > 0 && items.length <= 3
  const cards = items.map((item) => {
    const status = item.status || 'idle'
    const label = STATUS_TEXT[status] || status
    return `<div class="status-card s-${esc(status)}"${rowDrillAttrs(node, item)}>`
      + `<div class="status-line"><span class="dot"></span><span class="status-name">${esc(item.name)}</span>`
      + `<span class="status-pill">${esc(label)}</span></div>`
      + `<div class="status-detail">${esc(item.detail || label)}</div>`
      + '</div>'
  }).join('')
  return panel(node, rect, `<div class="status-grid${sparse ? ' is-sparse' : ''}" style="--cols:${cols}">${cards}</div>`, ctx, { className: 'w-status', linkGroup: node.linkGroup })
}

export default {
  type: 'status',
  minSize: [240, 150],
  needsTitle: true,
  dataWidget: true,
  render: Status,
  hasData: node => Array.isArray(node.items) && node.items.length > 0,
  capacity: (node, rect) => {
    const cols = Math.max(1, Math.min(6, node.columns || (rect.w > 520 ? 3 : 2)))
    return { visible: cols * Math.max(1, Math.floor((rect.h - 50) / 64)), scrolls: false }
  },
  demo(w, rand) {
    if (!w.items?.length) {
      const states = ['online', 'running', 'warning', 'offline', 'online', 'warning']
      w.items = SYSTEMS.slice(0, 6).map((name, i) => ({
        name,
        status: states[i],
        detail: states[i] === 'offline' ? '无响应' : `负载 ${int(rand, 20, 90)}%`,
      }))
    }
  },
  validate(node, label, { err, warn }) {
    if (node.items !== undefined && !Array.isArray(node.items)) err(`${label}: items 必须是数组`)
    if (node.columns !== undefined && (!Number.isInteger(node.columns) || node.columns < 1 || node.columns > 6)) {
      warn(`${label}: columns 建议为 1–6 的整数，当前 ${node.columns}`)
    }
    for (const [i, item] of (node.items || []).entries()) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        err(`${label}: items[${i}] 必须是 { name, status, detail }`)
        continue
      }
      if (item.status !== undefined && !STATUS_TEXT[item.status]) {
        warn(`${label}: items[${i}].status "${item.status}" 不在 ${Object.keys(STATUS_TEXT).join(' / ')} 内`)
      }
      if (!item.name) warn(`${label}: items[${i}] 缺少 name`)
    }
  },
  numbers(node, id) {
    const out = []
    for (const it of node.items || []) {
      const item = numberItem(id, `items[${it.name || ''}]`, it.value)
      if (item) out.push(item)
    }
    return out
  },
}
