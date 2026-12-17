import { numberItem } from '../collect-shared.mjs'
import { int } from '../demo-shared.mjs'
import { esc, panel, rowDrillAttrs } from './shared.mjs'

const LEVEL_TEXT = { critical: '严重', major: '重要', minor: '次要', info: '提示' }
const LEVELS = new Set(Object.keys(LEVEL_TEXT))

function List(node, rect, ctx) {
  const items = (node.items || []).slice(0, Math.max(1, Math.floor((rect.h - 50) / 44)))
  const rows = items.map((item) => {
    const level = item.level || 'info'
    return `<div class="list-item ${esc(level)}"${rowDrillAttrs(node, item)}>`
      + `<span class="t">${esc(item.time || '')}</span>`
      + `<span class="x"><span class="v-hide">${LEVEL_TEXT[level] || level}：</span>${esc(item.text || '')}</span>`
      + '</div>'
  }).join('')
  const sparse = items.length > 0 && items.length * 44 < Math.max(0, rect.h - 50) * 0.72
  return panel(node, rect, `<div class="list${sparse ? ' is-sparse' : ''}">${rows}</div>`, ctx, { className: 'w-list', linkGroup: node.linkGroup })
}

export default {
  type: 'list',
  minSize: [280, 170],
  needsTitle: true,
  dataWidget: true,
  render: List,
  hasData: node => Array.isArray(node.items) && node.items.length > 0,
  capacity: (node, rect) => ({ visible: Math.max(1, Math.floor((rect.h - 50) / 44)), scrolls: false }),
  demo(w, rand) {
    if (!w.items?.length) {
      const levels = ['critical', 'major', 'minor', 'info']
      const texts = [
        '数据库连接数超过阈值',
        '接口 P99 延迟升高',
        '磁盘使用率达到 82%',
        '节点心跳恢复',
        '任务队列积压 1200 条',
        '证书将在 7 天后过期',
      ]
      w.items = texts.map((text, i) => ({
        level: levels[i % levels.length],
        time: `09:${String(int(rand, 0, 59)).padStart(2, '0')}:${String(int(rand, 0, 59)).padStart(2, '0')}`,
        text,
      }))
    }
  },
  validate(node, label, { err, warn }) {
    if (node.items !== undefined && !Array.isArray(node.items)) err(`${label}: items 必须是数组`)
    for (const [i, item] of (node.items || []).entries()) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        err(`${label}: items[${i}] 必须是 { level, time, text }`)
        continue
      }
      if (item.level !== undefined && !LEVELS.has(item.level)) {
        warn(`${label}: items[${i}].level "${item.level}" 不在 critical / major / minor / info 内`)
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
