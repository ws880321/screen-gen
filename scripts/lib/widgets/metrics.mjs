import { numberItem } from '../collect-shared.mjs'
import { int } from '../demo-shared.mjs'
import { isNumericLike } from '../numbers.mjs'
import { iconSvg } from '../icons.mjs'
import { attr, esc, panel } from './shared.mjs'

const DEFAULT_LABELS = ['今日处理', '平均时长', '完成率', '异常数', '在线率', '满意度']

function Metrics(node, rect, ctx) {
  const items = node.items || []
  const strip = node.layout === 'strip'
  const icon = node.variant === 'icon'
  const hex = node.variant === 'hex'
  const columns = Math.max(1, Math.min(8, strip ? items.length || 1 : (node.columns || (items.length > 6 ? 3 : 2))))
  const cells = items.map(item => {
    const empty = item.value === null || item.value === undefined
      || (typeof item.value === 'string' && item.value.trim() === '')
    const delta = Number.isFinite(item.delta) ? item.delta : null
    const good = item.deltaGood === false ? delta < 0 : delta > 0
    const tone = delta == null || delta === 0 ? 'flat' : good ? 'ok' : 'bad'
    const arrow = delta > 0 ? '▲' : delta < 0 ? '▼' : '·'
    const deltaHtml = empty
      ? `<div class="metric-delta is-empty">${esc(node.emptyHint || node.emptyText || '暂无数据')}</div>`
      : delta == null
        ? ''
        : `<div class="metric-delta is-${tone}">${arrow}${Math.abs(delta)}${esc(item.deltaUnit || '%')}</div>`
    const linkKey = item.label ?? item.name ?? ''
    const iconHtml = icon
      ? `<span class="metric-icon">${iconSvg(item.icon || node.icon || 'chart', 'metric-icon-svg')}</span>`
      : ''
    const main = `<div class="metric-label">${esc(item.label ?? item.name ?? '')}</div>`
      + `<div class="metric-value">${empty ? '--' : esc(item.value)}<small>${empty ? '' : esc(item.unit || '')}</small></div>`
      + deltaHtml
    return `<div class="metric-cell${empty ? ' is-empty' : ''}"${node.linkGroup ? ` data-link-key="${attr(linkKey)}"` : ''}>`
      + (icon ? `${iconHtml}<div class="metric-main">${main}</div>` : main)
      + '</div>'
  }).join('')
  const sparse = !strip && items.length > 0 && items.length <= 3
  const cls = ['metrics', icon && 'is-icon', hex && 'is-hex', strip && 'is-strip', sparse && 'is-sparse'].filter(Boolean).join(' ')
  return panel(node, rect, `<div class="${cls}" style="--metric-columns:${columns}">${cells}</div>`, ctx, {
    className: 'w-metrics',
    linkGroup: node.linkGroup,
    bare: strip ? true : undefined,
  })
}

export default {
  type: 'metrics',
  minSize: [240, 120],
  needsTitle: true,
  dataWidget: true,
  render: Metrics,
  hasData: node => Array.isArray(node.items) && node.items.length > 0,
  capacity: (node, rect) => {
    const columns = Math.max(1, Math.min(6, node.columns || 2))
    const rows = Math.max(1, Math.floor((rect.h - (node.title ? 54 : 18)) / 74))
    return { visible: columns * rows, scrolls: false }
  },
  demo(w, rand) {
    if (!w.items?.length) {
      w.items = DEFAULT_LABELS.map((label, i) => ({
        label,
        value: int(rand, 20, 980),
        unit: i % 2 ? '%' : '项',
        delta: int(rand, -12, 12),
      }))
    }
  },
  validate(node, label, { err, warn, info }) {
    if (node.items !== undefined && !Array.isArray(node.items)) err(`${label}: items 必须是数组`)
    if (node.columns !== undefined && (!Number.isFinite(node.columns) || node.columns < 1 || node.columns > 6)) {
      err(`${label}: columns 必须是 1–6 的数字`)
    }
    if (!node.items?.length) {
      info(`${label}: 未提供 items，将使用演示数据`)
      return
    }
    node.items.forEach((item, i) => {
      if (!item || typeof item !== 'object') {
        err(`${label}: items[${i}] 必须是对象`)
        return
      }
      if (item.value === undefined) err(`${label}: items[${i}] 缺少 value`)
      else if (item.value !== null && !isNumericLike(item.value)) err(`${label}: items[${i}].value 必须是数字或 null（当前 ${JSON.stringify(item.value)}）`)
      const itemValue = Number(item.value)
      const changeMetric = /同比|增速|增长|变化|波动|差/.test(String(item.label || item.name || ''))
      if (item.unit === '%' && Number.isFinite(itemValue) && (itemValue > 100 || (itemValue < 0 && !changeMetric))) {
        warn(`${label}: items[${i}] 百分比 ${item.value} 超出 0–100，请确认单位或口径`)
      }
      if (item.delta !== undefined && !Number.isFinite(item.delta)) err(`${label}: items[${i}].delta 必须是数字`)
    })
  },
  numbers(node, id) {
    const out = []
    for (const item of node.items || []) {
      const value = numberItem(id, `items[${item.label || item.name || ''}].value`, item.value)
      if (value) out.push(value)
      const delta = numberItem(id, `items[${item.label || item.name || ''}].delta`, item.delta)
      if (delta) out.push(delta)
    }
    return out
  },
}
