import { esc, panel } from './shared.mjs'

const D2R = Math.PI / 180
function project(lng, lat, centerLng = 105, centerLat = 18) {
  const lam = (lng - centerLng) * D2R
  const phi = lat * D2R
  const cphi = Math.cos(phi)
  const x = 500 + 360 * cphi * Math.sin(lam)
  const y = 500 - 360 * Math.sin(phi)
  const z = Math.cos(phi) * Math.cos(lam)
  return { x, y, z, visible: z > -0.05 }
}

function Globe(node, rect, ctx) {
  const points = Array.isArray(node.points) ? node.points : []
  const arcs = Array.isArray(node.arcs) ? node.arcs : []
  const color = node.color || ctx.theme.accent2 || ctx.theme.accent
  const color2 = node.color2 || ctx.theme.accent
  const dots = []
  for (let lat = -75; lat <= 75; lat += 7.5) {
    for (let lng = -180; lng < 180; lng += 7.5) {
      const p = project(lng, lat)
      if (p.visible) dots.push(`<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="1.1" fill="${color2}" opacity="${(0.12 + 0.18 * p.z).toFixed(2)}"/>`)
    }
  }
  const pointSvg = points.map((p, i) => {
    const lng = Number(p.lng ?? (Array.isArray(p.value) ? p.value[0] : NaN))
    const lat = Number(p.lat ?? (Array.isArray(p.value) ? p.value[1] : NaN))
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return ''
    const q = project(lng, lat)
    if (!q.visible) return ''
    return `<g class="globe-point"><circle cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="${4 + Math.min(6, Number(p.value?.[2] ?? p.weight ?? 1) / 10)}" fill="${color}" opacity=".92"/><circle cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="10" fill="none" stroke="${color}" stroke-opacity=".3"><animate attributeName="r" values="6;18;6" dur="${2.4 + (i % 3) * 0.4}s" repeatCount="indefinite"/><animate attributeName="stroke-opacity" values=".45;0;.45" dur="${2.4 + (i % 3) * 0.4}s" repeatCount="indefinite"/></circle></g>`
  }).join('')
  const arcSvg = arcs.map((a, i) => {
    const from = a.from || a.coords?.[0]
    const to = a.to || a.coords?.[1]
    const p1 = Array.isArray(from) ? project(Number(from[0]), Number(from[1])) : null
    const p2 = Array.isArray(to) ? project(Number(to[0]), Number(to[1])) : null
    if (!p1 || !p2 || !p1.visible || !p2.visible) return ''
    const mx = (p1.x + p2.x) / 2 + (p2.y - p1.y) * 0.18
    const my = (p1.y + p2.y) / 2 - Math.abs(p2.x - p1.x) * 0.16
    return `<path d="M${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}" fill="none" stroke="${a.color || color}" stroke-width="${1 + Math.min(1.4, Number(a.value) || 0)}" stroke-opacity=".62" class="globe-arc" style="animation-delay:${i * 0.2}s"/>`
  }).join('')
  const rotate = node.autoRotate === false ? '' : ' globe-rotate'
  const light = ctx.theme?.mode === 'light'
  const sphereMid = light ? '#f8fbff' : '#03111f'
  const sphereEdge = light ? '#d7e6f5' : '#010610'
  const svg = `<svg class="globe-svg${rotate}" viewBox="0 0 1000 1000" role="img" aria-label="${esc(node.title || '地球')}">`
    + `<defs><radialGradient id="globe-sphere-${esc(node.id || 'g')}" cx="38%" cy="32%" r="72%"><stop offset="0" stop-color="${color2}" stop-opacity=".26"/><stop offset=".55" stop-color="${sphereMid}" stop-opacity="${light ? '.96' : '.94'}"/><stop offset="1" stop-color="${sphereEdge}"/></radialGradient><radialGradient id="globe-rim-${esc(node.id || 'g')}"><stop offset=".76" stop-color="${color}" stop-opacity="0"/><stop offset=".94" stop-color="${color}" stop-opacity=".65"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient><filter id="globe-glow-${esc(node.id || 'g')}"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`
    + `<circle cx="500" cy="500" r="392" fill="url(#globe-rim-${esc(node.id || 'g')})"/>`
    + `<circle cx="500" cy="500" r="360" fill="url(#globe-sphere-${esc(node.id || 'g')})" stroke="${color}" stroke-opacity=".55"/>`
    + `<g class="globe-grid">${dots.join('')}</g>${arcSvg}${pointSvg}</svg>`
  const hud = Array.isArray(node.hud) ? node.hud.filter(item => item && item.label).slice(0, 4) : []
  const hudHtml = hud.length
    ? `<div class="globe-hud">${hud.map(item => {
      const tone = ['accent', 'ok', 'warn', 'bad'].includes(item.tone) ? item.tone : 'accent'
      return `<span class="globe-hud-item is-${tone}"><i></i><b>${esc(item.label)}</b><em>${esc(item.value ?? '')}</em></span>`
    }).join('')}</div>`
    : ''
  const base = '<div class="globe-base" aria-hidden="true"><i class="r1"></i><i class="r2"></i><i class="r3"></i></div>'
  // 球体本身就是主视觉，默认不再压一条标题栏；需要时显式写 titleBar:true。
  return panel(node, rect, `<div class="globe-wrap">${base}${svg}${hudHtml}</div>`, ctx, {
    className: 'w-globe',
    title: node.titleBar === true,
  })
}

export default {
  type: 'globe',
  minSize: [300, 300],
  needsTitle: true,
  dataWidget: true,
  render: Globe,
  hasData: node => (Array.isArray(node.points) && node.points.length > 0) || (Array.isArray(node.arcs) && node.arcs.length > 0),
  validate(node, label, { warn }) {
    if (!node.points?.length && !node.arcs?.length) warn(`${label}: globe 建议提供 points 或 arcs`)
  },
  demo(w, rand) {
    if (!w.points?.length) w.points = [{ name: '北京', value: [116.4, 39.9, 80] }, { name: '上海', value: [121.47, 31.23, 72] }, { name: '深圳', value: [114.06, 22.55, 66] }, { name: '成都', value: [104.06, 30.67, 58] }]
    if (!w.arcs?.length) w.arcs = [{ from: [116.4, 39.9], to: [121.47, 31.23], value: 1 }, { from: [114.06, 22.55], to: [104.06, 30.67], value: 0.8 }]
  },
}
