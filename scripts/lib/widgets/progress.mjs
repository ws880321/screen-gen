import { numberItem } from '../collect-shared.mjs'
import { int } from '../demo-shared.mjs'
import { isNumericLike } from '../numbers.mjs'
import { iconSvg } from '../icons.mjs'
import { esc, panel } from './shared.mjs'

function Progress(node, rect, ctx) {
  const bodyH = rect.h - (node.title ? 54 : 18)
  const items = (node.items || []).slice(0, Math.max(1, Math.floor((bodyH + 8) / 34)))
  const showPercent = node.showPercent === true
  const rows = items.map((item, i) => {
    const max = Number.isFinite(item.max) ? item.max : 100
    const pct = Math.max(0, Math.min(100, ((Number(item.value) || 0) / max) * 100))
    const icon = item.icon ? `<span class="progress-icon">${iconSvg(item.icon)}</span>` : ''
    // 单位本身就是 % 时，右侧 b 已显示百分比，不再重复渲染 progress-pct
    const unitHasPercent = String(item.unit || '').includes('%')
    const percent = showPercent && !unitHasPercent ? `<em class="progress-pct">${pct.toFixed(0)}%</em>` : ''
    return `<div class="progress-row">`
      + `<div class="progress-top">${icon}<span>${esc(item.name)}</span><b>${esc(item.value)}${esc(item.unit || '')}</b>${percent}</div>`
      + `<div class="progress-bar"><i style="width:${pct.toFixed(1)}%;animation-delay:${i * 80}ms"></i></div>`
      + '</div>'
  }).join('')
  const sparse = items.length > 0 && items.length * 34 < Math.max(0, bodyH) * 0.72
  return panel(node, rect, `<div class="progress${sparse ? ' is-sparse' : ''}">${rows}</div>`, ctx, { className: 'w-progress' })
}

export default {
  type: 'progress',
  minSize: [240, 150],
  needsTitle: true,
  dataWidget: true,
  render: Progress,
  hasData: node => Array.isArray(node.items) && node.items.length > 0,
  capacity: (node, rect) => ({
    visible: Math.max(1, Math.floor((rect.h - (node.title ? 54 : 18) + 8) / 34)),
    scrolls: false,
  }),
  demo(w, rand) {
    if (!w.items?.length) {
      w.items = [
        { name: 'CPU 使用率', value: int(rand, 30, 90), max: 100, unit: '%' },
        { name: '内存使用率', value: int(rand, 30, 90), max: 100, unit: '%' },
        { name: '带宽占用', value: int(rand, 20, 80), max: 100, unit: '%' },
        { name: '磁盘使用率', value: int(rand, 20, 80), max: 100, unit: '%' },
      ]
    }
  },
  validate(node, label, { err, info }) {
    if (node.items && !Array.isArray(node.items)) err(`${label}: items 必须是数组`)
    if (!node.items?.length) info(`${label}: 未提供 items，将使用演示数据`)
    else {
      node.items.forEach((item, i) => {
        if (item && item.value !== undefined && !isNumericLike(item.value)) {
          err(`${label}: items[${i}].value 必须是数字（当前 ${JSON.stringify(item.value)}）`)
        }
      })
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
