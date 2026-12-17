import { iconSvg } from '../icons.mjs'
import { attr, esc, panel } from './shared.mjs'

/**
 * 等距/生态场景：中心平台 + 图标节点 + 连线。
 * 纯 CSS/SVG，不依赖三维库；节点用面板内百分比定位。
 * v8：支持行业预设（数据中心 / 园区 / 产线 / 能源站 / 水厂）、镜头预设与 2.5D 沙盘底座。
 */
export const SCENE_PRESETS = {
  datacenter: {
    label: '数据中心',
    center: { title: '智算中心', subtitle: 'DATA CENTER', icon: 'data' },
    nodes: [
      { id: 'power', label: '变配电', icon: 'bolt', value: 98, unit: '%', x: 24, y: 22 },
      { id: 'cool', label: '制冷站', icon: 'wave', value: 4.6, unit: '℃', x: 76, y: 22 },
      { id: 'server', label: '服务器集群', icon: 'cube', value: 1286, unit: '台', x: 21, y: 54, active: true },
      { id: 'net', label: '网络出口', icon: 'globe', value: 42, unit: 'Gbps', x: 79, y: 54 },
      { id: 'storage', label: '存储阵列', icon: 'box', value: 78, unit: '%', x: 32, y: 82 },
      { id: 'ups', label: '备电系统', icon: 'shield', value: 99, unit: '%', x: 68, y: 82 },
    ],
    links: [['power', 'server'], ['cool', 'server'], ['server', 'net'], ['server', 'storage'], ['server', 'ups'], ['power', 'ups']],
  },
  park: {
    label: '智慧园区',
    center: { title: '智慧园区', subtitle: 'SMART PARK', icon: 'building' },
    nodes: [
      { id: 'office', label: '办公楼宇', icon: 'building', value: 86, unit: '%', x: 24, y: 22 },
      { id: 'lab', label: '研发中心', icon: 'cube', value: 72, unit: '%', x: 76, y: 22 },
      { id: 'energy', label: '能源站', icon: 'bolt', value: 64, unit: '%', x: 21, y: 54 },
      { id: 'secure', label: '门禁安防', icon: 'shield', value: 98, unit: '%', x: 79, y: 54 },
      { id: 'park', label: '智慧停车', icon: 'travel', value: 53, unit: '%', x: 32, y: 82 },
      { id: 'green', label: '园区绿化', icon: 'leaf', value: 92, unit: '%', x: 68, y: 82 },
    ],
    links: [['office', 'lab'], ['office', 'energy'], ['office', 'secure'], ['energy', 'park'], ['lab', 'green'], ['secure', 'park']],
  },
  line: {
    label: '智能产线',
    center: { title: '智能产线', subtitle: 'SMART LINE', icon: 'factory' },
    nodes: [
      { id: 'feed', label: '上料', icon: 'box', value: 95, unit: '%', x: 21, y: 28 },
      { id: 'machining', label: '加工', icon: 'gear', value: 88, unit: '%', x: 36, y: 68 },
      { id: 'assembly', label: '装配', icon: 'factory', value: 82, unit: '%', x: 50, y: 26, active: true },
      { id: 'inspect', label: '质检', icon: 'search', value: 96, unit: '%', x: 64, y: 68 },
      { id: 'pack', label: '包装入库', icon: 'cube', value: 90, unit: '%', x: 79, y: 32 },
    ],
    links: [['feed', 'machining'], ['machining', 'assembly'], ['assembly', 'inspect'], ['inspect', 'pack']],
  },
  energy: {
    label: '综合能源站',
    center: { title: '综合能源站', subtitle: 'ENERGY HUB', icon: 'bolt' },
    nodes: [
      { id: 'pv', label: '光伏发电', icon: 'leaf', value: 76, unit: '%', x: 24, y: 22 },
      { id: 'bess', label: '储能系统', icon: 'bolt', value: 68, unit: '%', x: 76, y: 22 },
      { id: 'grid', label: '电网并网', icon: 'wave', value: 52, unit: '%', x: 21, y: 54 },
      { id: 'charge', label: '充电桩群', icon: 'truck', value: 44, unit: '%', x: 79, y: 54 },
      { id: 'load', label: '负荷中心', icon: 'chart', value: 61, unit: '%', x: 32, y: 82 },
      { id: 'carbon', label: '碳排监测', icon: 'drop', value: 38, unit: 't', x: 68, y: 82 },
    ],
    links: [['pv', 'bess'], ['pv', 'grid'], ['bess', 'charge'], ['grid', 'load'], ['charge', 'load'], ['load', 'carbon']],
  },
  water: {
    label: '智慧水厂',
    center: { title: '智慧水厂', subtitle: 'WATER PLANT', icon: 'wave' },
    nodes: [
      { id: 'intake', label: '取水口', icon: 'drop', value: 82, unit: '%', x: 24, y: 22 },
      { id: 'dosing', label: '加药间', icon: 'gear', value: 48, unit: '%', x: 76, y: 22 },
      { id: 'settle', label: '沉淀池', icon: 'wave', value: 74, unit: '%', x: 21, y: 54 },
      { id: 'filter', label: '过滤池', icon: 'pipe', value: 88, unit: '%', x: 79, y: 54 },
      { id: 'pump', label: '送水泵房', icon: 'bolt', value: 93, unit: '%', x: 32, y: 82, active: true },
      { id: 'quality', label: '水质监测', icon: 'shield', value: 97, unit: '%', x: 68, y: 82 },
    ],
    links: [['intake', 'settle'], ['dosing', 'settle'], ['settle', 'filter'], ['filter', 'pump'], ['filter', 'quality'], ['pump', 'quality']],
  },
}

export const SCENE_CAMERAS = ['iso', 'oblique', 'front', 'top']

function Scene(node, rect, ctx) {
  const preset = typeof node.preset === 'string' && SCENE_PRESETS[node.preset] ? SCENE_PRESETS[node.preset] : null
  const rawNodes = Array.isArray(node.nodes) && node.nodes.length ? node.nodes : (preset ? preset.nodes : [])
  const nodes = rawNodes.filter(item => item && (item.label || item.icon))
  const rawLinks = Array.isArray(node.links) ? node.links : (preset ? preset.links : [])
  const centerCfg = node.center && typeof node.center === 'object'
    ? node.center
    : (preset ? preset.center : null)
  const camera = SCENE_CAMERAS.includes(node.camera) ? node.camera : 'iso'
  const sandbox = !!preset || node.camera !== undefined
  const positions = new Map()
  const placed = nodes.map((item, index) => {
    let x = Number(item.x)
    let y = Number(item.y)
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      // 默认沿椭圆轨道错落排布，避免正圆排一圈显得平
      const angle = (-90 + (360 / Math.max(1, nodes.length)) * index) * (Math.PI / 180)
      const depth = Math.sin(angle)
      x = 50 + Math.cos(angle) * 36
      y = 50 + depth * 27 + (depth > 0 ? 3 : -2)
    }
    const id = item.id || `n${index}`
    positions.set(id, { x, y })
    return { item, id, x, y }
  })
  const links = rawLinks.map(link => {
    const [from, to] = Array.isArray(link) ? link : [link?.from, link?.to]
    const a = positions.get(from)
    const b = positions.get(to)
    if (!a || !b) return ''
    const path = `M${a.x.toFixed(2)} ${a.y.toFixed(2)} L${b.x.toFixed(2)} ${b.y.toFixed(2)}`
    return `<line class="scene-link-glow" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`
      + `<line class="scene-link-line" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`
      + `<circle class="scene-packet" r="0.72"><animateMotion dur="3.2s" repeatCount="indefinite" path="${path}"/></circle>`
  }).join('')
  const svg = links
    ? `<svg class="scene-links" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${links}</svg>`
    : ''
  const center = centerCfg && (centerCfg.title || centerCfg.icon)
    ? `<div class="scene-center">`
      + `<i class="scene-hub-ring" aria-hidden="true"></i>`
      + (centerCfg.icon ? `<span class="scene-center-icon">${iconSvg(centerCfg.icon)}</span>` : '')
      + `<b>${esc(centerCfg.title || '')}</b>`
      + (centerCfg.subtitle ? `<span class="scene-center-sub">${esc(centerCfg.subtitle)}</span>` : '')
      + '</div>'
    : ''
  const nodeHtml = placed.map(({ item, x, y }, index) => {
    const icon = item.icon ? `<span class="scene-node-icon">${iconSvg(item.icon)}</span>` : ''
    const hasValue = item.value !== undefined && item.value !== ''
    const value = hasValue ? `<b class="scene-node-value">${esc(item.value)}${esc(item.unit || '')}</b>` : ''
    const numeric = Number(item.value)
    const bar = Number.isFinite(numeric) && numeric >= 0 && numeric <= 100
      ? `<span class="scene-node-bar"><i style="width:${Math.max(4, Math.min(100, numeric)).toFixed(1)}%"></i></span>`
      : ''
    return `<div class="scene-node${item.active ? ' is-active' : ''}" style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%;--scene-delay:${index * 0.08}s">`
      + `<span class="scene-node-idx">${String(index + 1).padStart(2, '0')}</span>`
      + `<span class="scene-node-top">${icon}<span class="scene-node-label">${esc(item.label || '')}</span></span>`
      + value + bar + '</div>'
  }).join('')
  const platform = `<div class="scene-floor" aria-hidden="true"></div>`
    + `<div class="scene-platform" aria-hidden="true"><i class="ring r1"></i><i class="ring r2"></i><i class="ring r3"></i><i class="core"></i><i class="beam b1"></i><i class="beam b2"></i></div>`
  const sandboxHtml = sandbox
    ? '<div class="scene-sandbox" aria-hidden="true"><i class="scene-pad"></i><i class="scene-outline"></i>'
      + '<i class="scene-block b1"></i><i class="scene-block b2"></i><i class="scene-block b3"></i>'
      + '<i class="scene-block b4"></i><i class="scene-block b5"></i><i class="scene-block b6"></i></div>'
    : ''

  return panel(node, rect, `<div class="scene${sandbox ? ` is-sandbox is-cam-${camera}` : ''}">${sandboxHtml}${platform}${svg}${center}${nodeHtml}</div>`, ctx, {
    className: 'w-scene',
  })
}

export default {
  type: 'scene',
  minSize: [420, 300],
  needsTitle: false,
  dataWidget: false,
  render: Scene,
  hasData: node => !!node.preset || (Array.isArray(node.nodes) && node.nodes.length > 0),
  demo(w) {
    if (w.preset) return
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
    if (node.preset !== undefined && !Object.prototype.hasOwnProperty.call(SCENE_PRESETS, node.preset)) {
      warn(`${label}: preset 只能是 ${Object.keys(SCENE_PRESETS).join(' / ')}，当前 ${JSON.stringify(node.preset)}`)
    }
    if (node.camera !== undefined && !SCENE_CAMERAS.includes(node.camera)) {
      warn(`${label}: camera 只能是 ${SCENE_CAMERAS.join(' / ')}，当前 ${JSON.stringify(node.camera)}`)
    }
    if (node.nodes !== undefined && !Array.isArray(node.nodes)) warn(`${label}: nodes 必须是数组`)
    const preset = typeof node.preset === 'string' && SCENE_PRESETS[node.preset] ? SCENE_PRESETS[node.preset] : null
    const nodeList = Array.isArray(node.nodes) && node.nodes.length ? node.nodes : (preset ? preset.nodes : [])
    const linkList = Array.isArray(node.links) ? node.links : (preset ? preset.links : [])
    const ids = new Set(nodeList.map((item, index) => item?.id || `n${index}`))
    for (const [index, link] of linkList.entries()) {
      const [from, to] = Array.isArray(link) ? link : [link?.from, link?.to]
      if (!ids.has(from) || !ids.has(to)) warn(`${label}: links[${index}] 引用了不存在的节点`)
    }
  },
}
