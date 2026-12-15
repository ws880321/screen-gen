import { safeImageUrl, safeMediaUrl } from '../sanitize.mjs'
import { iconSvg } from '../icons.mjs'
import { attr, nonEmpty, panel } from './shared.mjs'

const TONES = new Set(['accent', 'ok', 'warn', 'bad', 'info'])
const KINDS = new Set(['hotspot', 'alert', 'label', 'card', 'progress'])

function posValue(value, fallback) {
  if (typeof value === 'number' && Number.isFinite(value)) return `${Math.max(0, Math.min(100, value))}%`
  if (typeof value === 'string' && value.trim()) {
    const text = value.trim()
    if (/^-?\d+(\.\d+)?$/.test(text)) return `${Math.max(0, Math.min(100, Number(text)))}%`
    if (/^-?\d+(\.\d+)?%$/.test(text)) return `${Math.max(0, Math.min(100, Number.parseFloat(text)))}%`
  }
  return `${fallback}%`
}

function overlayBody(item, tone, valueText) {
  const label = item.label || item.title || ''
  const kind = KINDS.has(item.kind) ? item.kind : 'card'
  const icon = item.icon ? iconSvg(item.icon, 'hero-overlay-icon') : ''
  if (kind === 'hotspot') {
    return `<i class="hero-hotspot-dot"></i><span class="hero-hotspot-label">${icon}${label ? `<span>${attr(label)}</span>` : ''}${valueText ? `<b>${attr(valueText)}</b>` : ''}</span>`
  }
  if (kind === 'alert') {
    return `<span class="hero-alert-head">${icon || iconSvg('alert', 'hero-overlay-icon')}<span>${attr(label)}</span></span>${valueText ? `<b>${attr(valueText)}</b>` : ''}${item.text ? `<small>${attr(item.text)}</small>` : ''}`
  }
  if (kind === 'label') {
    return `<i class="hero-label-dot"></i>${label ? `<span>${attr(label)}</span>` : ''}${valueText ? `<b>${attr(valueText)}</b>` : ''}`
  }
  if (kind === 'progress') {
    const pct = Math.max(0, Math.min(100, Number(item.progress ?? item.value) || 0))
    return `<span class="hero-progress-head"><span>${attr(label)}</span><b>${valueText || `${Math.round(pct)}%`}</b></span>`
      + `<span class="hero-progress-track"><i style="width:${pct.toFixed(1)}%"></i></span>`
  }
  const fields = Array.isArray(item.fields)
    ? `<span class="hero-card-fields">${item.fields.filter(field => field && field.label).slice(0, 6).map(field => (
      `<span><small>${attr(field.label)}</small><b>${attr(field.value ?? '')}</b></span>`
    )).join('')}</span>`
    : ''
  return `<span class="hero-card-head">${icon}<span>${attr(label)}</span></span>`
    + (valueText ? `<b class="hero-card-value">${attr(valueText)}</b>` : '')
    + (item.text ? `<small class="hero-card-text">${attr(item.text)}</small>` : '')
    + fields
}

function overlayHtml(list) {
  if (!Array.isArray(list) || !list.length) return ''
  const items = list.slice(0, 16).map((raw, index) => {
    if (!raw || typeof raw !== 'object') return ''
    const kind = KINDS.has(raw.kind) ? raw.kind : 'card'
    const tone = TONES.has(raw.tone) ? raw.tone : (kind === 'alert' ? 'bad' : 'accent')
    const x = posValue(raw.x, 14 + (index % 4) * 22)
    const y = posValue(raw.y, 24 + Math.floor(index / 4) * 20)
    const valueText = raw.value === undefined || raw.value === null || raw.value === ''
      ? ''
      : `${raw.value}${raw.unit ? ` ${raw.unit}` : ''}`
    const style = `left:${x};top:${y}`
    const body = overlayBody(raw, tone, valueText)
    const cls = `hero-overlay hero-${kind} is-${tone}`
    const hasAxis = typeof raw.axis === 'string' && raw.axis && raw.axisValue !== undefined && raw.axisValue !== null && raw.axisValue !== ''
    const common = `class="${cls}${hasAxis ? ' is-clickable' : ''}" style="${style}"`
    if (hasAxis) {
      return `<button type="button" ${common} data-axis="${attr(raw.axis)}" data-value="${attr(raw.axisValue)}" aria-label="${attr(raw.label || raw.title || kind)}">${body}</button>`
    }
    return `<div ${common}>${body}</div>`
  }).join('')
  return items ? `<div class="hero-overlays" aria-label="影像叠层信息">${items}</div>` : ''
}

function Image(node, rect, ctx) {
  const video = node.media === 'video'
  const src = video ? safeMediaUrl(node.src) : safeImageUrl(node.src)
  const poster = node.poster && safeImageUrl(node.poster) ? safeImageUrl(node.poster) : ''
  const fit = attr(node.fit || 'cover')
  let inner = `<div class="image-placeholder">${video ? 'VIDEO' : 'IMAGE'}</div>`
  if (src) {
    if (video) {
      const posterAttr = poster ? ` poster="${attr(poster)}"` : ''
      const attrs = `${node.autoplay !== false ? ' autoplay' : ''}${node.muted !== false ? ' muted' : ''}`
        + `${node.loop !== false ? ' loop' : ''}${node.controls === true ? ' controls' : ''} playsinline preload="metadata"`
      inner = `<video class="image" src="${attr(src)}"${posterAttr}${attrs} style="object-fit:${fit}"></video>`
    }
    else {
      inner = `<img class="image" src="${attr(src)}" alt="${attr(node.title || '')}" style="object-fit:${fit}"/>`
    }
  }
  // 视频面板没有正片时降级为封面图；封面也没有才显示占位块
  else if (video && poster) {
    inner = `<img class="image is-poster" src="${attr(poster)}" alt="${attr(node.title || '视频封面')}" style="object-fit:${fit}"/>`
  }
  const scrim = ['left', 'right', 'bottom', 'top', 'full'].includes(node.scrim) ? node.scrim : 'none'
  const opacity = Number.isFinite(Number(node.scrimOpacity))
    ? Math.max(0, Math.min(1, Number(node.scrimOpacity)))
    : 0.6
  const scrimHtml = scrim === 'none'
    ? ''
    : `<div class="image-scrim is-${scrim}" style="--scrim-opacity:${opacity}" aria-hidden="true"></div>`
  const overlays = overlayHtml(node.overlays)
  const isStageBase = !!ctx.stageBaseId && ctx.stageBaseId === node.id
  return panel(node, rect, `<div class="image-hero-stage">${inner}${scrimHtml}${overlays}</div>`, ctx, {
    bare: node.bare !== false,
    // stage 底图自动铺满：去掉面板内边距，图片/视频贴住内容区
    bleed: isStageBase,
    className: `w-image${scrim !== 'none' || overlays ? ' is-hero-media' : ''}`,
  })
}

export default {
  type: 'image',
  minSize: [100, 60],
  needsTitle: false,
  dataWidget: false,
  render: Image,
  hasData: node => nonEmpty(node.src),
  validate(node, label, { info, warn }) {
    if (!node.src) {
      info(node.media === 'video' && node.poster
        ? `${label}: 视频没有 src，将降级显示 poster 封面`
        : `${label}: image 缺少 src，将渲染占位块`)
    }
    if (node.scrim !== undefined && !['none', 'left', 'right', 'bottom', 'top', 'full'].includes(node.scrim)) {
      warn(`${label}: scrim 只能是 none / left / right / bottom / top / full，当前 ${JSON.stringify(node.scrim)}`)
    }
    if (node.overlays !== undefined && !Array.isArray(node.overlays)) {
      warn(`${label}: overlays 必须是数组，叠层会被忽略`)
      return
    }
    ;(node.overlays || []).forEach((item, index) => {
      if (!item || typeof item !== 'object') {
        warn(`${label}: overlays[${index}] 必须是对象`)
        return
      }
      if (item.kind !== undefined && !KINDS.has(item.kind)) {
        warn(`${label}: overlays[${index}].kind 只能是 ${[...KINDS].join(' / ')}`)
      }
      for (const field of ['x', 'y']) {
        const value = item[field]
        if (value === undefined) continue
        const ok = (typeof value === 'number' && Number.isFinite(value))
          || (typeof value === 'string' && /^-?\d+(\.\d+)?%?$/.test(value.trim()))
        if (!ok) warn(`${label}: overlays[${index}].${field} 应为数字或百分比字符串`)
      }
      if (item.progress !== undefined && (!Number.isFinite(Number(item.progress)) || item.progress < 0 || item.progress > 100)) {
        warn(`${label}: overlays[${index}].progress 应在 0–100`)
      }
      if (item.axis !== undefined && item.axisValue === undefined) {
        warn(`${label}: overlays[${index}] 写了 axis 但缺少 axisValue，点击不会联动状态`)
      }
    })
  },
}
