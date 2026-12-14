import { esc, panel } from './shared.mjs'

/** 人物轮廓 + 四周指标：客群画像、人员态势类页面用 */
function Figure(node, rect, ctx) {
  const points = Array.isArray(node.points) ? node.points.filter(item => item && (item.label || item.value !== undefined)) : []
  const spots = [[18, 20], [82, 20], [18, 80], [82, 80]]
  const nodes = points.slice(0, 8).map((item, index) => {
    const fallback = spots[index % spots.length]
    const x = Number.isFinite(Number(item.x)) ? Number(item.x) : fallback[0]
    const y = Number.isFinite(Number(item.y)) ? Number(item.y) : fallback[1]
    return `<div class="figure-point" style="left:${x}%;top:${y}%;--figure-delay:${index * 0.08}s">`
      + `<span>${esc(item.label || '')}</span>`
      + `<b>${esc(item.value ?? '')}${esc(item.unit || '')}</b></div>`
  }).join('')
  const tone = node.color ? ` style="--figure-color:${esc(node.color)}"` : ''
  const body = `<div class="figure"${tone}>`
    + '<svg class="figure-body" viewBox="0 0 100 220" aria-hidden="true">'
    + '<circle cx="50" cy="34" r="19"/><path d="M19 214c0-46 13-72 31-72s31 26 31 72"/>'
    + '<path d="M31 118c-9 8-15 20-18 34M69 118c9 8 15 20 18 34"/>'
    + '</svg>'
    + nodes
    + '</div>'
  return panel(node, rect, body, ctx, { className: 'w-figure' })
}

export default {
  type: 'figure',
  minSize: [260, 300],
  needsTitle: false,
  dataWidget: false,
  render: Figure,
  hasData: node => Array.isArray(node.points) && node.points.length > 0,
  demo(w) {
    if (!w.points?.length) {
      w.points = [
        { label: '男性', value: 45, unit: '%' },
        { label: '女性', value: 55, unit: '%' },
        { label: '20–30 岁', value: 32, unit: '%' },
        { label: '30–40 岁', value: 28, unit: '%' },
      ]
    }
  },
  validate(node, label, { warn }) {
    if (node.points !== undefined && !Array.isArray(node.points)) warn(`${label}: points 必须是数组`)
  },
}
