import { numberItem } from '../collect-shared.mjs'
import { esc, panel } from './shared.mjs'

function Timeline(node, rect, ctx) {
  const items = (node.items || []).slice(0, Math.max(1, Math.floor((rect.h - 50) / 38)))
  const rows = items.map((item) => {
    const status = item.status || 'pending'
    return `<div class="tl-item ${esc(status)}">`
      + `<span class="tl-time">${esc(item.time || '')}</span>`
      + `<span class="tl-text">${esc(item.text || '')}</span>`
      + '</div>'
  }).join('')
  return panel(node, rect, `<div class="timeline">${rows}</div>`, ctx, { className: 'w-timeline' })
}

export default {
  type: 'timeline',
  minSize: [240, 170],
  needsTitle: true,
  dataWidget: true,
  render: Timeline,
  hasData: node => Array.isArray(node.items) && node.items.length > 0,
  capacity: (node, rect) => ({ visible: Math.max(1, Math.floor((rect.h - 50) / 38)), scrolls: false }),
  demo(w) {
    if (!w.items?.length) {
      const states = ['done', 'done', 'active', 'pending', 'pending']
      w.items = ['任务下发', '参数校验', '执行中', '等待复核', '结果归档'].map((text, i) => ({
        time: `09:${String(10 + i * 7).padStart(2, '0')}`,
        text,
        status: states[i],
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
