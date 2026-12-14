import { iconSvg } from '../icons.mjs'
import { attr, esc, panel } from './shared.mjs'

/**
 * 等距/生态场景：中心平台 + 图标节点 + 连线。
 * 纯 CSS/SVG，不依赖三维库；节点用面板内百分比定位。
 */
function Scene(node, rect, ctx) {
  const nodes = Array.isArray(node.nodes) ? node.nodes.filter(item => item && (item.label || item.icon)) : []
  const positions = new Map()
  const placed = nodes.map((item, index) => {
    let x = Number(item.x)
    let y = Number(item.y)
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      const angle = (-90 + (360 / Math.max(1, nodes.length)) * index) * (Math.PI / 180)
      x = 50 + Math.cos(angle) * 31
      y = 50 + Math.sin(angle) * 30
    }
    const id = item.id || `n${index}`
    positions.set(id, { x, y })
    return { item, id, x, y }
  })
  const links = (Array.isArray(node.links) ? node.links : []).map(link => {
    const [from, to] = Array.isArray(link) ? link : [link?.from, link?.to]
    const a = positions.get(from)
    const b = positions.get(to)
    if (!a || !b) return ''
    return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`
  }).join('')
  const svg = links
    ? `<svg class="scene-links" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${links}</svg>`
    : ''
  const center = node.center && (node.center.title || node.center.icon)
    ? `<div class="scene-center">`
      + (node.center.icon ? `<span class="scene-center-icon">${iconSvg(node.center.icon)}</span>` : '')
      + `<b>${esc(node.center.title || '')}</b>`
      + (node.center.subtitle ? `<span>${esc(node.center.subtitle)}</span>` : '')
      + '</div>'
    : ''
  const nodeHtml = placed.map(({ item, x, y }, index) => {
    const icon = item.icon ? `<span class="scene-node-icon">${iconSvg(item.icon)}</span>` : ''
    const value = item.value !== undefined && item.value !== '' ? `<b>${esc(item.value)}${esc(item.unit || '')}</b>` : ''
    return `<div class="scene-node${item.active ? ' is-active' : ''}" style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%;--scene-delay:${index * 0.08}s">`
      + icon
      + `<span class="scene-node-label">${esc(item.label || '')}</span>${value}</div>`
  }).join('')
  const platform = `<div class="scene-platform" aria-hidden="true"><i class="ring r1"></i><i class="ring r2"></i><i class="ring r3"></i><i class="core"></i></div>`
  return panel(node, rect, `<div class="scene">${platform}${svg}${center}${nodeHtml}</div>`, ctx, {
    className: 'w-scene',
  })
}

export default {
  type: 'scene',
  minSize: [420, 300],
  needsTitle: false,
  dataWidget: false,
  render: Scene,
  hasData: node => Array.isArray(node.nodes) && node.nodes.length > 0,
  demo(w) {
    if (!w.nodes?.length) {
      w.nodes = [
        { id: 'a', label: '数据采集', icon: 'data' },
        { id: 'b', label: '数据清洗', icon: 'search' },
        { id: 'c', label: '数据存储', icon: 'box' },
        { id: 'd', label: '数据分析', icon: 'chart' },
        { id: 'e', label: '数据应用', icon: 'bolt' },
        { id: 'f', label: '数据可视', icon: 'globe' },
      ]
      w.links = [['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'e'], ['e', 'f']]
    }
    if (!w.center) w.center = { title: '数据中台', subtitle: 'DATA PLATFORM', icon: 'cube' }
  },
  validate(node, label, { warn }) {
    if (node.nodes !== undefined && !Array.isArray(node.nodes)) warn(`${label}: nodes 必须是数组`)
    const ids = new Set((node.nodes || []).map((item, index) => item?.id || `n${index}`))
    for (const [index, link] of (node.links || []).entries()) {
      const [from, to] = Array.isArray(link) ? link : [link?.from, link?.to]
      if (!ids.has(from) || !ids.has(to)) warn(`${label}: links[${index}] 引用了不存在的节点`)
    }
  },
}
