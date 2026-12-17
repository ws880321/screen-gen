import { esc, panel } from './shared.mjs'

const D2R = Math.PI / 180
// 简化大洲轮廓（[经度, 纬度]），用点阵形式生成可识别的地球陆地纹理，避免引入外部 GeoJSON
const LAND_POLYGONS = [
  [[-168, 72], [-140, 70], [-120, 70], [-95, 72], [-75, 68], [-55, 50], [-60, 25], [-80, 25], [-105, 20], [-115, 30], [-130, 48], [-150, 60]],
  [[-55, 82], [-20, 82], [-20, 60], [-45, 60]],
  [[-80, 10], [-50, 5], [-35, -10], [-45, -30], [-60, -55], [-72, -55], [-80, -30], [-80, -5]],
  [[-10, 36], [5, 36], [25, 40], [40, 48], [30, 70], [5, 70], [-10, 55]],
  [[-17, 35], [10, 37], [35, 30], [52, 12], [42, -15], [25, -35], [15, -35], [10, -5], [-15, 10]],
  [[30, 35], [60, 25], [75, 8], [100, 5], [120, 22], [130, 35], [145, 45], [170, 65], [130, 72], [90, 75], [55, 72], [35, 55], [25, 42]],
  [[113, -22], [130, -12], [145, -15], [154, -28], [145, -39], [125, -35], [113, -28]],
  [[130, 34], [136, 35], [141, 42], [145, 44], [142, 36], [135, 32]],
  [[95, 5], [110, 0], [120, -8], [105, -7]],
]

function pointInPolygon(lng, lat, poly) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const xi = poly[i][0]
    const yi = poly[i][1]
    const xj = poly[j][0]
    const yj = poly[j][1]
    const intersect = ((yi > lat) !== (yj > lat))
      && (lng < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-9) + xi)
    if (intersect) inside = !inside
  }
  return inside
}

function isLand(lng, lat) {
  return LAND_POLYGONS.some(poly => pointInPolygon(lng, lat, poly))
}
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
  const stars = []
  for (let k = 0; k < 46; k += 1) {
    const sx = (k * 197 + 83) % 1000
    const sy = (k * 331 + 47) % 1000
    const sr = 0.7 + ((k * 7) % 5) * 0.25
    stars.push(`<circle class="globe-star" cx="${sx}" cy="${sy}" r="${sr.toFixed(1)}" opacity="${(0.18 + ((k * 13) % 7) * 0.06).toFixed(2)}"/>`)
  }
  for (let lat = -75; lat <= 75; lat += 7.5) {
    for (let lng = -180; lng < 180; lng += 7.5) {
      const p = project(lng, lat)
      if (!p.visible) continue
      const land = isLand(lng, lat)
      if (land) {
        dots.push(`<circle class="globe-land" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${(1.4 + 0.5 * Math.max(0, p.z)).toFixed(1)}" fill="${color2}" opacity="${(0.34 + 0.38 * Math.max(0, p.z)).toFixed(2)}"/>`)
      }
      else if ((Math.round(lng / 7.5) + Math.round(lat / 7.5)) % 2 === 0) {
        dots.push(`<circle class="globe-ocean" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="0.9" fill="${color2}" opacity="${(0.07 + 0.1 * p.z).toFixed(2)}"/>`)
      }
    }
  }
  const projected = points.map((p, i) => {
    const lng = Number(p.lng ?? (Array.isArray(p.value) ? p.value[0] : NaN))
    const lat = Number(p.lat ?? (Array.isArray(p.value) ? p.value[1] : NaN))
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null
    const q = project(lng, lat)
    if (!q.visible) return null
    return { p, q, i, weight: Number(p.value?.[2] ?? p.weight ?? 1) }
  }).filter(Boolean)
  const labelCount = Math.min(projected.length, 4)
  const labeled = new Set(projected.slice().sort((a, b) => b.weight - a.weight).slice(0, labelCount).map(item => item.i))
  const fxOn = node.beams !== false
  const pointSvg = projected.map(({ p, q, i, weight }) => {
    const label = labeled.has(i) && p.name
      ? `<text class="globe-point-label" x="${(q.x + 13).toFixed(1)}" y="${(q.y - 9).toFixed(1)}">${String(p.name).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`
      : ''
    const outerRing = fxOn
      ? `<circle class="globe-ring-outer" cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="17" fill="none" stroke="${color}" stroke-opacity=".5" stroke-width="1.1" stroke-dasharray="3 5"><animateTransform attributeName="transform" type="rotate" from="0 ${q.x.toFixed(1)} ${q.y.toFixed(1)}" to="360 ${q.x.toFixed(1)} ${q.y.toFixed(1)}" dur="${6 + (i % 3)}s" repeatCount="indefinite"/></circle>`
      : ''
    return `<g class="globe-point"><circle cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="${(4 + Math.min(6, weight / 10)).toFixed(1)}" fill="${color}" opacity=".94"/><circle cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="10" fill="none" stroke="${color}" stroke-opacity=".36"><animate attributeName="r" values="6;19;6" dur="${2.4 + (i % 3) * 0.4}s" repeatCount="indefinite"/><animate attributeName="stroke-opacity" values=".5;0;.5" dur="${2.4 + (i % 3) * 0.4}s" repeatCount="indefinite"/></circle>${outerRing}${label}</g>`
  }).join('')
  // 边缘放射光柱：沿地球边缘向外发散的细光柱（青 → 紫，参考 1967 地球主视觉）
  const beamSvg = fxOn
    ? (() => {
      const items = []
      for (let k = 0; k < 38; k += 1) {
        const angle = (k * 360 / 38 + (k % 3) * 3) * D2R
        const r1 = 358
        const r2 = 392 + ((k * 17 + 7) % 6) * 9
        const x1 = 500 + Math.cos(angle) * r1
        const y1 = 500 + Math.sin(angle) * r1
        const x2 = 500 + Math.cos(angle) * r2
        const y2 = 500 + Math.sin(angle) * r2
        const width = 1.2 + (k % 4) * 0.55
        items.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="url(#globe-beam-${esc(node.id || 'g')})" stroke-width="${width.toFixed(2)}" stroke-linecap="round" opacity="${(0.5 + ((k * 7) % 5) * 0.09).toFixed(2)}"/>`)
      }
      return `<g class="globe-beams" aria-hidden="true">${items.join('')}</g>`
    })()
    : ''
  // 轨道弧线：两条沿轨道运行的发光弧段
  const orbitArcSvg = fxOn
    ? `<g class="globe-orbit-arcs" aria-hidden="true">`
      + `<circle class="globe-orbit-spin" cx="500" cy="500" r="414" fill="none" stroke="${color}" stroke-width="2.2" stroke-dasharray="150 2450" stroke-linecap="round"/>`
      + `<circle class="globe-orbit-spin reverse" cx="500" cy="500" r="438" fill="none" stroke="${color2}" stroke-width="1.6" stroke-dasharray="80 2670" stroke-linecap="round"/>`
      + `<ellipse class="globe-orbit-spin slow" cx="500" cy="500" rx="472" ry="168" transform="rotate(-18 500 500)" fill="none" stroke="${color}" stroke-width="1.8" stroke-dasharray="90 2600" stroke-linecap="round"/>`
      + '</g>'
    : ''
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
  const sphereMid = light ? '#e6f2ff' : '#03111f'
  const sphereEdge = light ? '#a9c9e8' : '#010610'
  const svg = `<svg class="globe-svg${rotate}" viewBox="0 0 1000 1000" role="img" aria-label="${esc(node.title || '地球')}">`
    + `<defs><radialGradient id="globe-sphere-${esc(node.id || 'g')}" cx="38%" cy="32%" r="72%"><stop offset="0" stop-color="${color2}" stop-opacity=".26"/><stop offset=".55" stop-color="${sphereMid}" stop-opacity="${light ? '.96' : '.94'}"/><stop offset="1" stop-color="${sphereEdge}"/></radialGradient><radialGradient id="globe-rim-${esc(node.id || 'g')}"><stop offset=".76" stop-color="${color}" stop-opacity="0"/><stop offset=".94" stop-color="${color}" stop-opacity=".65"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient><radialGradient id="globe-beam-${esc(node.id || 'g')}" gradientUnits="userSpaceOnUse" cx="500" cy="500" r="470"><stop offset=".72" stop-color="${color2}" stop-opacity="0"/><stop offset=".79" stop-color="${color2}" stop-opacity=".85"/><stop offset=".9" stop-color="${color2}" stop-opacity=".4"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient><filter id="globe-glow-${esc(node.id || 'g')}"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`
    + `${beamSvg}`
    + `<circle cx="500" cy="500" r="392" fill="url(#globe-rim-${esc(node.id || 'g')})"/>`
    + `<circle cx="500" cy="500" r="360" fill="url(#globe-sphere-${esc(node.id || 'g')})" stroke="${color}" stroke-opacity=".55"/>`
    + `<g class="globe-orbits"><circle cx="500" cy="500" r="414"/><ellipse cx="500" cy="500" rx="472" ry="168" transform="rotate(-18 500 500)"/><ellipse cx="500" cy="500" rx="438" ry="205" transform="rotate(24 500 500)"/></g>`
    + `${orbitArcSvg}`
    + `<g class="globe-stars">${stars.join('')}</g><g class="globe-grid">${dots.join('')}</g><g class="globe-arcs">${arcSvg}</g><g class="globe-points">${pointSvg}</g></svg>`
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
