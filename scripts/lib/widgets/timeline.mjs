import { numberItem } from '../collect-shared.mjs'
import { esc, panel } from './shared.mjs'

const STATUS_TEXT = { done: '已完成', active: '进行中', pending: '待开始', error: '异常', warning: '警告' }
const STATUSES = new Set(Object.keys(STATUS_TEXT))

function Timeline(node, rect, ctx) {
  const items = (node.items || []).slice(0, Math.max(1, Math.floor((rect.h - 50) / 38)))
  const rows = items.map((item) => {
    const status = item.status || 'pending'
    // 状态色之外补一段隐藏文字，不依赖颜色也能读出进度
    return `<div class="tl-item ${esc(status)}">`
      + `<span class="tl-time">${esc(item.time || '')}</span>`
      + `<span class="tl-text"><span class="v-hide">${STATUS_TEXT[status] || status}：</span>${esc(item.text || '')}</span>`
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
  validate(node, label, { err, warn }) {
    if (node.items !== undefined && !Array.isArray(node.items)) err(`${label}: items 必须是数组`)
    for (const [i, item] of (node.items || []).entries()) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        err(`${label}: items[${i}] 必须是 { time, text, status }`)
        continue
      }
      if (item.status !== undefined && !STATUSES.has(item.status)) {
        warn(`${label}: items[${i}].status "${item.status}" 不在 done / active / pending / error 内`)
      }
      if (item.text !== undefined && typeof item.text !== 'string') err(`${label}: items[${i}].text 必须是字符串`)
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
