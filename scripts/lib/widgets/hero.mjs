import { attr, esc, nonEmpty, panel } from './shared.mjs'
import { numberItem } from '../collect-shared.mjs'
import { int } from '../demo-shared.mjs'
import { isBlank, isNumericLike } from '../numbers.mjs'

const VARIANTS = new Set(['ring', 'orb', 'pedestal'])
const TAB_KEYS = new Set(['label', 'axis', 'value'])

/** 纯 CSS 视觉层：不依赖图表实例，fn=off / still 下自然降级为静态 */
function visualLayers(variant) {
  if (variant === 'orb') {
    return '<i class="hv-glow"></i><i class="hv-halo"></i><i class="hv-sphere"></i>'
      + '<i class="hv-spark spark-a"></i><i class="hv-spark spark-b"></i>'
  }
  if (variant === 'pedestal') {
    return '<i class="hv-beam"></i><i class="hv-base"></i><i class="hv-ring-line ped"></i><i class="hv-core"></i>'
  }
  return '<i class="hv-glow"></i><i class="hv-ticks"></i><i class="hv-orbit o1"></i><i class="hv-orbit o2"></i>'
    + '<i class="hv-ring-line l1"></i><i class="hv-ring-line l2"></i><i class="hv-ring-line l3"></i>'
    + '<i class="hv-sweep"></i><i class="hv-node"></i><i class="hv-sat s1"></i><i class="hv-sat s2"></i>'
}

/** 沿下弧（150°→30°，即从左下经正下到右下）摆放 tab */
function tabsHtml(tabs, bodyW, bodyH) {
  if (!tabs.length) return ''
  const cx = bodyW / 2
  const cy = bodyH * 0.46
  const rx = Math.max(40, Math.min(bodyW * 0.44, bodyW / 2 - 64))
  const ry = Math.max(28, Math.min(bodyH * 0.42, bodyH / 2 - 26))
  const start = 150
  const end = 30
  return '<div class="hero-tabs">'
    + tabs.map((tab, i) => {
      const angle = tabs.length === 1 ? 90 : start + (end - start) * i / (tabs.length - 1)
      const rad = angle * Math.PI / 180
      const x = cx + rx * Math.cos(rad)
      const y = cy + ry * Math.sin(rad)
      return `<button type="button" class="seg-btn hero-tab" data-axis="${attr(tab.axis)}" data-value="${attr(tab.value)}"`
        + ` aria-pressed="false" style="left:${Math.round(x)}px;top:${Math.round(y)}px">${esc(tab.label)}</button>`
    })
    .join('')
    + '</div>'
}

function Hero(node, rect, ctx) {
  const variant = VARIANTS.has(node.variant) ? node.variant : 'ring'
  const hasTitle = !!node.title
  const bodyW = rect.w
  const bodyH = Math.max(80, rect.h - (hasTitle ? 39 : 0))
  const diameter = Math.round(Math.max(96, Math.min(bodyW * 0.72, bodyH * 0.9, 520)))
  const valueSize = Math.round(Math.max(20, Math.min(diameter * 0.19, 76)))
  const labelSize = Math.round(Math.max(11, Math.min(diameter * 0.05, 20)))
  const hintSize = Math.round(Math.max(10, Math.min(diameter * 0.033, 14)))

  const value = Number.isFinite(node.value)
    ? node.value
    : (typeof node.value === 'string' && node.value.trim() ? node.value : '')
  const text = String(value ?? '')
  const countUp = node.countUp !== false && ctx.motion?.countUp !== false
  const parts = text && countUp && !text.includes(',')
    ? text.match(/^([^\d-]*)(-?\d+(?:\.\d+)?)([\s\S]*)$/)
    : null
  const number = parts ? Number(parts[2]) : null
  const valueHtml = parts && Number.isFinite(number)
    ? `<b data-countup="${attr(parts[2])}" data-decimals="${parts[2].includes('.') ? parts[2].split('.')[1].length : 0}"`
      + ` data-prefix="${attr(parts[1])}" data-suffix="${attr(parts[3])}">${esc(value)}</b>`
    : `<b>${esc(value)}</b>`
  const unit = node.unit ? `<span class="hero-unit">${esc(node.unit)}</span>` : ''
  const label = node.label ? `<div class="hero-label">${esc(node.label)}</div>` : ''
  const hint = node.hint ? `<div class="hero-hint">${esc(node.hint)}</div>` : ''
  const tabs = Array.isArray(node.tabs)
    ? node.tabs.filter(tab => tab && typeof tab === 'object' && typeof tab.label === 'string')
    : []

  const style = `--hero-size:${diameter}px;--hero-value-size:${valueSize}px;`
    + `--hero-label-size:${labelSize}px;--hero-hint-size:${hintSize}px`
  const body = `<div class="hero hero-${variant}" style="${style}">`
    + `<div class="hero-visual" aria-hidden="true">${visualLayers(variant)}</div>`
    + '<div class="hero-core">'
    + (text ? `<div class="hero-value">${valueHtml}${unit}</div>` : '')
    + label
    + hint
    + '</div>'
    + tabsHtml(tabs, bodyW, bodyH)
    + '</div>'
  return panel(node, rect, body, ctx, { className: 'w-hero', bare: node.bare !== false })
}

export default {
  type: 'hero',
  minSize: [280, 220],
  needsTitle: false,
  dataWidget: false,
  render: Hero,
  hasData: node => nonEmpty(node.value),
  demo(w, rand) {
    if (w.variant === undefined) w.variant = 'ring'
    // 只给完全空白的 hero 一个演示数值；已有值（含 "1.2万"）一律保留
    if (isBlank(w.value) && !w.label) {
      w.value = int(rand, 60, 99)
      w.unit = w.unit || '%'
    }
  },
  validate(node, label, { err, warn }) {
    if (node.variant !== undefined && !VARIANTS.has(node.variant)) {
      err(`${label}: hero.variant 只能是 ring / orb / pedestal，当前 "${node.variant}"`)
    }
    if (node.value !== undefined && typeof node.value !== 'number' && typeof node.value !== 'string') {
      err(`${label}: value 必须是数字或字符串`)
    }
    else if (typeof node.value === 'string' && node.value.trim() && !isNumericLike(node.value)) {
      warn(`${label}: value "${node.value}" 不是可解析的数值，审计将无法核对`)
    }
    if (node.tabs !== undefined) {
      if (!Array.isArray(node.tabs)) {
        err(`${label}: hero.tabs 必须是数组`)
        return
      }
      if (node.tabs.length > 8) err(`${label}: hero.tabs 最多 8 个，当前 ${node.tabs.length} 个`)
      node.tabs.forEach((tab, i) => {
        if (!tab || typeof tab !== 'object' || Array.isArray(tab)) {
          err(`${label}: hero.tabs[${i}] 必须是对象 { label, axis, value }`)
          return
        }
        for (const key of Object.keys(tab)) {
          if (!TAB_KEYS.has(key)) err(`${label}: hero.tabs[${i}] 不支持字段 "${key}"（可用：label, axis, value）`)
        }
        if (!tab.label || typeof tab.label !== 'string') err(`${label}: hero.tabs[${i}].label 必须是非空字符串`)
        else if (tab.label.length > 8) warn(`${label}: hero.tabs[${i}].label 过长（${tab.label.length} 字），弧上会挤`)
        if (!tab.axis || typeof tab.axis !== 'string') err(`${label}: hero.tabs[${i}].axis 必须是非空字符串`)
        if (tab.value === undefined || tab.value === null || tab.value === '') {
          err(`${label}: hero.tabs[${i}].value 不能为空`)
        }
      })
    }
  },
  numbers(node, id) {
    const item = numberItem(id, 'value', node.value)
    return item ? [item] : []
  },
}
