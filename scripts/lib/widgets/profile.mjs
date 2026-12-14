import { esc, formatNum, panel } from './shared.mjs'

function rawValue(value) {
  const number = Number(value)
  return Number.isFinite(number) ? formatNum(number) : String(value ?? '')
}

function waterLevel(node, ctx) {
  const water = node.water && typeof node.water === 'object' ? node.water : {}
  const min = Number.isFinite(Number(water.min)) ? Number(water.min) : 0
  const max = Number.isFinite(Number(water.max)) ? Number(water.max) : 100
  const span = Math.max(1, max - min)
  const yOf = value => 58 - ((Number(value) - min) / span) * 48
  const current = Number(water.current) || 0
  const currentY = Math.max(8, Math.min(58, yOf(current)))
  const unit = esc(water.unit || 'm')
  const levels = [
    ['flood', '汛限', ctx.theme.bad || '#ff7676'],
    ['normal', '正常', ctx.theme.accent2 || ctx.theme.accent],
    ['dead', '死水位', ctx.theme.muted || ctx.theme.text2],
  ]
  const lines = levels.map(([key, label, color]) => {
    const value = Number(water[key])
    if (!Number.isFinite(value)) return ''
    const y = Math.max(8, Math.min(58, yOf(value)))
    return `<line x1="4" x2="96" y1="${y.toFixed(2)}" y2="${y.toFixed(2)}" stroke="${esc(color)}" stroke-width=".5" stroke-dasharray="2 2" opacity=".75"/>`
  }).join('')
  const labels = levels.map(([key, label, color]) => {
    const value = Number(water[key])
    if (!Number.isFinite(value)) return ''
    const y = Math.max(8, Math.min(58, yOf(value)))
    return `<span class="wl-label" style="top:${(y / 64 * 100).toFixed(2)}%;color:${esc(color)}"><b>${label}</b><em>${rawValue(value)}${unit}</em></span>`
  }).join('')
  const currentLabel = `<span class="wl-label is-current" style="top:${(currentY / 64 * 100).toFixed(2)}%"><b>当前</b><em>${rawValue(current)}${unit}</em></span>`
  const gid = `water-${String(node.id || 'p').replace(/[^a-zA-Z0-9_-]/g, '')}`
  const capacity = water.capacity !== undefined && water.capacity !== ''
    ? `<div class="profile-badge"><span>当前库容</span><b>${esc(rawValue(water.capacity))}</b><small>${esc(water.capacityUnit || '')}</small></div>`
    : ''
  return `<div class="profile-water">${capacity}`
    + `<svg viewBox="0 0 100 64" preserveAspectRatio="none" aria-hidden="true">`
    + `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">`
    + `<stop offset="0%" stop-color="${esc(ctx.theme.accent)}" stop-opacity=".55"/>`
    + `<stop offset="100%" stop-color="${esc(ctx.theme.accent)}" stop-opacity=".08"/></linearGradient></defs>`
    + `<path d="M4 ${currentY.toFixed(2)}H96V58H4Z" fill="url(#${gid})"/>`
    + `<line x1="4" x2="96" y1="${currentY.toFixed(2)}" y2="${currentY.toFixed(2)}" stroke="${esc(ctx.theme.accent)}" stroke-width=".9"/>`
    + lines
    + `</svg>${currentLabel}${labels}</div>`
}

function pipeProfile(node, ctx) {
  const points = (Array.isArray(node.points) ? node.points : [])
    .filter(item => item && Number.isFinite(Number(item.distance)) && Number.isFinite(Number(item.elevation)))
    .sort((a, b) => Number(a.distance) - Number(b.distance))
  if (!points.length) return '<div class="profile-empty">缺少管道高程点</div>'
  const distances = points.map(item => Number(item.distance))
  const elevations = points.map(item => Number(item.elevation))
  const minD = Math.min(...distances)
  const maxD = Math.max(...distances)
  const minE = Math.min(...elevations)
  const maxE = Math.max(...elevations)
  const spanD = Math.max(1, maxD - minD)
  const spanE = Math.max(1, maxE - minE)
  const xOf = value => 5 + ((value - minD) / spanD) * 90
  const yOf = value => 52 - ((value - minE) / spanE) * 38
  const line = points.map((item, i) => `${i ? 'L' : 'M'}${xOf(Number(item.distance)).toFixed(2)} ${yOf(Number(item.elevation)).toFixed(2)}`).join('')
  const area = `${line}L${xOf(maxD).toFixed(2)} 58L${xOf(minD).toFixed(2)} 58Z`
  const dots = points.map(item => {
    const x = xOf(Number(item.distance))
    const y = yOf(Number(item.elevation))
    return `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="1.2" fill="${esc(ctx.theme.accent)}" stroke="${esc(ctx.theme.bg)}" stroke-width=".4"/>`
  }).join('')
  const labels = points.map(item => {
    if (!item.name) return ''
    const x = Math.max(8, Math.min(92, xOf(Number(item.distance))))
    const y = yOf(Number(item.elevation))
    return `<span class="pipe-label" style="left:${x.toFixed(2)}%;top:${(y / 64 * 100).toFixed(2)}%">${esc(item.name)}</span>`
  }).join('')
  const stats = [
    node.flow !== undefined && node.flow !== '' ? `<div class="profile-badge"><span>流量</span><b>${esc(rawValue(node.flow))}</b></div>` : '',
    node.pressure !== undefined && node.pressure !== '' ? `<div class="profile-badge"><span>压力</span><b>${esc(rawValue(node.pressure))}</b></div>` : '',
  ].filter(Boolean).join('')
  return `<div class="profile-pipe">${stats}`
    + `<svg viewBox="0 0 100 64" preserveAspectRatio="none" aria-hidden="true">`
    + `<path d="${area}" fill="${esc(ctx.theme.accent)}" fill-opacity=".08"/>`
    + `<path d="${line}" fill="none" stroke="${esc(ctx.theme.accent)}" stroke-width=".9" stroke-linejoin="round"/>`
    + dots
    + `<line x1="5" x2="95" y1="58" y2="58" stroke="${esc(ctx.theme.border || '#335')}" stroke-width=".4"/>`
    + `</svg>${labels}</div>`
}

function supplyDemand(node) {
  const column = (title, items, tone) => `<div class="sd-col is-${tone}"><div class="sd-title">${esc(title)}</div>`
    + (Array.isArray(items) && items.length
      ? items.map(item => `<div class="sd-node"><b>${esc(item.name || '')}</b><span>${esc(rawValue(item.value))}${item.unit ? `<small>${esc(item.unit)}</small>` : ''}</span></div>`).join('')
      : '<div class="sd-empty">--</div>')
    + '</div>'
  return `<div class="supply-demand">`
    + column('水源', node.sources, 'source')
    + '<i class="sd-arrow" aria-hidden="true"></i>'
    + column('水厂', node.plants, 'plant')
    + '<i class="sd-arrow" aria-hidden="true"></i>'
    + column('用户', node.users, 'user')
    + '</div>'
}

function Profile(node, rect, ctx) {
  const variant = ['waterLevel', 'pipe', 'supplyDemand'].includes(node.variant) ? node.variant : 'waterLevel'
  const body = variant === 'pipe'
    ? pipeProfile(node, ctx)
    : variant === 'supplyDemand'
      ? supplyDemand(node)
      : waterLevel(node, ctx)
  return panel(node, rect, body, ctx, { className: `w-profile w-profile-${variant}` })
}

export default {
  type: 'profile',
  minSize: [320, 220],
  needsTitle: true,
  dataWidget: true,
  render: Profile,
  hasData(node) {
    if (node.variant === 'pipe') return Array.isArray(node.points) && node.points.length > 0
    if (node.variant === 'supplyDemand') {
      return [node.sources, node.plants, node.users].some(list => Array.isArray(list) && list.length > 0)
    }
    return !!node.water && Number.isFinite(Number(node.water.current))
  },
  demo(w) {
    if (w.variant === 'pipe') {
      if (!w.points?.length) {
        w.points = [
          { distance: 0, elevation: 42, name: '取水口' },
          { distance: 18, elevation: 38, name: '泵站' },
          { distance: 42, elevation: 31, name: '加压站' },
          { distance: 68, elevation: 26, name: '分水口' },
          { distance: 100, elevation: 22, name: '末端' },
        ]
      }
      if (w.flow === undefined) w.flow = '2.8 万 m³/d'
      if (w.pressure === undefined) w.pressure = '0.42 MPa'
      return
    }
    if (w.variant === 'supplyDemand') {
      if (!w.sources?.length) w.sources = [{ name: '东湖水库', value: 42, unit: '万m³' }, { name: '长江取水', value: 36, unit: '万m³' }]
      if (!w.plants?.length) w.plants = [{ name: '第一水厂', value: 48, unit: '万m³' }, { name: '第二水厂', value: 30, unit: '万m³' }]
      if (!w.users?.length) w.users = [{ name: '城区', value: 52, unit: '万m³' }, { name: '园区', value: 18, unit: '万m³' }, { name: '乡镇', value: 8, unit: '万m³' }]
      return
    }
    if (!w.water) w.water = { min: 0, max: 100, normal: 82, flood: 96, dead: 20, current: 68, unit: 'm', capacity: 1286, capacityUnit: '万m³' }
  },
  validate(node, label, { warn }) {
    if (node.variant !== undefined && !['waterLevel', 'pipe', 'supplyDemand'].includes(node.variant)) {
      warn(`${label}: profile.variant 只能是 waterLevel / pipe / supplyDemand`)
    }
    if (node.variant === 'pipe' && (!Array.isArray(node.points) || !node.points.length)) {
      warn(`${label}: pipe 剖面需要 points（distance / elevation）`)
    }
  },
}
