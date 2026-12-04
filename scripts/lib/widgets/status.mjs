import { numberItem } from '../collect-shared.mjs'
import { SYSTEMS, int } from '../demo-shared.mjs'
import { esc, panel } from './shared.mjs'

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
  const cards = items.map((item) => {
    const status = item.status || 'idle'
    const label = STATUS_TEXT[status] || status
    return `<div class="status-card s-${esc(status)}">`
      + `<div class="status-line"><span class="dot"></span><span class="status-name">${esc(item.name)}</span>`
      + `<span class="status-pill">${esc(label)}</span></div>`
      + `<div class="status-detail">${esc(item.detail || label)}</div>`
      + '</div>'
  }).join('')
  return panel(node, rect, `<div class="status-grid" style="--cols:${cols}">${cards}</div>`, ctx, { className: 'w-status' })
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
  numbers(node, id) {
    const out = []
    for (const it of node.items || []) {
      const item = numberItem(id, `items[${it.name || ''}]`, it.value)
      if (item) out.push(item)
    }
    return out
  },
}
