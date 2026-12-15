import { numberItem } from '../collect-shared.mjs'
import { iconSvg } from '../icons.mjs'
import { esc, panel } from './shared.mjs'

const TONES = new Set(['accent', 'ok', 'warn', 'bad', 'info'])
const VARIANTS = new Set(['strip', 'alert', 'quote'])

/**
 * 数据叙事组件：结论条 / 摘要条 / 告警条。
 * 每个主视觉旁边配 1–2 个结论型条目，把「图上的数字」翻译成「人话结论」。
 */
function Insight(node, rect, ctx) {
  const variant = VARIANTS.has(node.variant) ? node.variant : 'strip'
  const items = (Array.isArray(node.items) ? node.items : []).slice(0, 4)
  const rows = items.map((item, index) => {
    if (!item || typeof item !== 'object') return ''
    const tone = TONES.has(item.tone) ? item.tone : 'accent'
    const icon = item.icon ? `<span class="insight-icon">${iconSvg(item.icon, 'ui-icon')}</span>` : ''
    const label = item.label ? `<span class="insight-label">${esc(item.label)}</span>` : ''
    const text = item.text ? `<p class="insight-text" title="${esc(item.text)}">${esc(item.text)}</p>` : ''
    const hasValue = item.value !== undefined && item.value !== null && item.value !== ''
    const value = hasValue
      ? `<b class="insight-value">${esc(item.value)}${item.unit ? `<small>${esc(item.unit)}</small>` : ''}</b>`
      : ''
    return `<div class="insight-item is-${tone}" style="--insight-delay:${index * 80}ms">`
      + `${icon}<div class="insight-main">${label}${text}</div>${value}</div>`
  }).join('')
  const itemCount = items.filter(item => item && typeof item === 'object').length || 1
  // 面板高度不足以放下一行 ~40px 时切到单行紧凑排布，避免第二条结论被面板裁掉
  const dense = variant !== 'quote' && rect.h < 18 + itemCount * 42
  const body = rows
    ? `<div class="insight-list is-${variant}${dense ? ' is-dense' : ''}">${rows}</div>`
    : '<div class="placeholder">暂无结论</div>'
  return panel(node, rect, body, ctx, { className: `w-insight is-${variant}`, title: node.titleBar === true })
}

export default {
  type: 'insight',
  minSize: [240, 76],
  needsTitle: false,
  dataWidget: true,
  render: Insight,
  hasData: node => Array.isArray(node.items) && node.items.length > 0,
  demo(w) {
    if (!w.items?.length) {
      w.items = [
        { label: '核心结论', text: '华东区域增速领先，建议优先保障重点园区供电与运力', value: '+8.6', unit: '%', tone: 'ok', icon: 'chart' },
        { label: '风险提示', text: 'A 栋配电房温度连续 3 小时高于阈值', value: 86, unit: '℃', tone: 'bad', icon: 'alert' },
      ]
    }
  },
  validate(node, label, { err, warn }) {
    if (node.variant !== undefined && !VARIANTS.has(node.variant)) {
      warn(`${label}: variant 只能是 strip / alert / quote，当前 ${JSON.stringify(node.variant)}`)
    }
    if (node.items !== undefined && !Array.isArray(node.items)) {
      err(`${label}: items 必须是数组`)
      return
    }
    if (!Array.isArray(node.items) || !node.items.length) {
      warn(`${label}: insight 建议提供 1–2 条 items（结论 / 风险提示）`)
      return
    }
    if (node.items.length > 4) warn(`${label}: items 超过 4 条，只显示前 4 条`)
    node.items.slice(0, 4).forEach((item, index) => {
      if (!item || typeof item !== 'object') {
        err(`${label}: items[${index}] 必须是对象`)
        return
      }
      if (!item.text && !item.label && (item.value === undefined || item.value === '')) {
        warn(`${label}: items[${index}] 缺少 text / label / value`)
      }
      if (item.tone !== undefined && !TONES.has(item.tone)) {
        warn(`${label}: items[${index}].tone 只能是 accent / ok / warn / bad / info`)
      }
    })
  },
  numbers(node, id) {
    const out = []
    for (const [index, item] of (node.items || []).slice(0, 4).entries()) {
      const entry = numberItem(id, `items[${index}]`, item?.value)
      if (entry) out.push(entry)
    }
    return out
  },
}
