import { buildMapOption } from '../chart.mjs'
import { findCityPoint } from '../city-points.mjs'
import { numberItem } from '../collect-shared.mjs'
import { PROVINCES, int } from '../demo-shared.mjs'
import { allProvinces, fullCityName, provinceEntry, resolveCity } from '../geo-index.mjs'
import { PROVINCE_FULL_NAMES, cityShortName, normalizeProvince } from '../map-names.mjs'
import { SCOPE_VALUES, inferMapScope } from '../map-scope.mjs'
import { isNumericLike } from '../numbers.mjs'
import { attr, chartEl, esc, panel } from './shared.mjs'

let regionNamesCache = null
/** 合法区域名：全部省 + 内置地市（简称与全称）。避免市级状态下按省份校验误报 */
function regionNames() {
  if (regionNamesCache) return regionNamesCache
  const names = new Set(PROVINCE_FULL_NAMES)
  for (const province of PROVINCES) names.add(province)
  for (const entry of allProvinces()) {
    names.add(entry.name)
    names.add(entry.full)
    for (const city of entry.cities || []) {
      names.add(city.name)
      names.add(city.short)
    }
  }
  regionNamesCache = names
  return names
}

function jsonForHtml(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c')
}

/**
 * 地图外环：纯 CSS 刻度环 + 可选数字/单位读数，压在地图边缘之上。
 * 不参与布局/安全区计算，也不进 ECharts option，所以状态切换时无需重绘。
 */
function ringMarkup(node, theme) {
  if (!node.ring) return ''
  const cfg = node.ring === true ? {} : node.ring
  const tones = { info: theme.accent2 || theme.accent, ok: theme.ok, warn: theme.warn, bad: theme.bad }
  const tone = Object.prototype.hasOwnProperty.call(tones, cfg.tone) ? cfg.tone : 'info'
  const color = cfg.color || tones[tone] || theme.accent
  const ticks = Math.min(180, Math.max(8, Math.round(Number(cfg.ticks) || 72)))
  const step = (360 / ticks).toFixed(3)
  const hasValue = cfg.value !== undefined && cfg.value !== null && cfg.value !== ''
  const numeric = Number(cfg.value)
  const value = hasValue ? (Number.isFinite(numeric) ? numeric.toLocaleString('en-US') : esc(cfg.value)) : ''
  const unit = cfg.unit ? `<em>${esc(cfg.unit)}</em>` : ''
  const label = cfg.label ? `<small>${esc(cfg.label)}</small>` : ''
  const readout = hasValue || label
    ? `<span class="ring-readout">${value ? `<b>${value}</b>` : ''}${unit}${label}</span>`
    : ''
  return `<div class="map-ring is-${tone}" style="--ring-color:${attr(color)};--ring-step:${step}deg" aria-hidden="true">`
    + '<i class="ring-edge"></i><i class="ring-ticks"></i>'
    + `${readout}</div>`
}

function MapWidget(node, rect, ctx) {
  const rootAxis = node.drill ? ctx.axisByName?.get(node.drill) : null
  const provinceValue = rootAxis && ctx.stateValues ? ctx.stateValues[rootAxis.name] : null
  const childAxis = rootAxis && ctx.childDrillOf ? ctx.childDrillOf(rootAxis.name) : null
  const nationKey = rootAxis ? (rootAxis.allKey ?? rootAxis.default) : null
  const atNation = !rootAxis || provinceValue == null || String(provinceValue) === String(nationKey)
  const cityValue = childAxis && ctx.stateValues ? ctx.stateValues[childAxis.name] : null
  const cityKey = childAxis ? (childAxis.allKey ?? childAxis.default) : null
  const citySelected = !!childAxis && cityValue != null && String(cityValue) !== String(cityKey)
  const explicit = ctx.stateFocus || null
  const focusDrill = node.focusDrill !== false

  let mapName = 'china'
  let nameOf = normalizeProvince
  let focus = null
  let focusName = null
  let summary = null
  let summaryOnly = false
  let focusProvince = null
  let scopeProvince = null
  const customGeo = node.geo ? `custom-${node.geo}` : null

  if (customGeo) {
    // 自定义 GeoJSON：区县名与数据里的简称一一对应，不再走省/市自动选图
    mapName = customGeo
    nameOf = raw => String(raw)
    if (focusDrill && !atNation && provinceValue != null && String(provinceValue) !== String(nationKey)) {
      const features = ctx.customFeatures ? ctx.customFeatures(node.geo) : []
      const box = ctx.featuresBBox ? ctx.featuresBBox(features) : null
      focusName = nameOf(provinceValue)
      focus = ctx.focusFeature
        ? ctx.focusFeature(features, focusName, explicit, {
          nameOf: value => String(value),
          baseSpan: box ? [box.spanLng, box.spanLat] : null,
        })
        : explicit
    }
  }
  else if (!rootAxis) {
    // 没有 drill 轴时按数据范围挑底图：只有北京各区/北京一地时直接画北京
    const scopeInfo = inferMapScope(node, { hudLocation: ctx.hudLocation })
    if (scopeInfo.scope === 'province') {
      mapName = scopeInfo.mapName
      scopeProvince = scopeInfo.province
      focusProvince = scopeInfo.province
      nameOf = raw => fullCityName(raw, scopeInfo.province)
      summaryOnly = scopeInfo.summaryOnly
      if (summaryOnly) {
        const target = normalizeProvince(scopeInfo.province)
        const aggregate = (node.regions || []).find(region => region?.name
          && normalizeProvince(region.name) === target)
        summary = { name: scopeInfo.province, value: aggregate?.value }
      }
    }
  }
  else if (!atNation) {
    const candidate = ctx.mapNameFor ? ctx.mapNameFor(provinceValue) : null
    const cityData = (node.regions || []).some(region => {
      if (!region?.name) return false
      if (childAxis) return true
      return !!ctx.isCityOf?.(region.name, provinceValue)
    })
    // 有省界数据就切到省图：选中省份后地图应该单独渲染该省，即使只有
    // 省级汇总（没有地市数值），在地市边界上显示省份汇总也比在全国图上
    // 放大一块更像「下钻成功」。
    if (candidate && (!ctx.hasProvinceGeo || ctx.hasProvinceGeo(provinceValue))) {
      mapName = candidate
    }
    if (mapName !== 'china' && !cityData) {
      const self = (node.regions || []).find(region => region?.name
        && (String(region.name) === String(provinceValue)
          || normalizeProvince(region.name) === normalizeProvince(provinceValue)))
      summary = { name: normalizeProvince(provinceValue), value: self?.value }
    }
    if (mapName !== 'china') {
      nameOf = raw => (ctx.fullCityName ? ctx.fullCityName(raw, provinceValue) : String(raw))
      if (citySelected && focusDrill) {
        focusName = ctx.fullCityName ? ctx.fullCityName(cityValue, provinceValue) : String(cityValue)
        const features = ctx.provinceFeatures ? ctx.provinceFeatures(provinceValue) : []
        const box = ctx.featuresBBox ? ctx.featuresBBox(features) : null
        focus = ctx.focusFeature
          ? ctx.focusFeature(features, focusName, explicit, {
            nameOf: value => String(value),
            baseSpan: box ? [box.spanLng, box.spanLat] : null,
          })
          : null
      }
    }
    else {
      // 没有地市边界时退回旧的省级放大，底图仍是全国
      focus = ctx.focusFor ? ctx.focusFor(provinceValue, explicit) : explicit
      focusName = normalizeProvince(provinceValue)
    }
  }

  const option = buildMapOption(node, ctx.theme, {
    mapName,
    nameOf,
    focus,
    focusName,
    summary,
    aggregateOnly: summaryOnly || !!summary,
    focusValue: atNation ? null : provinceValue,
    focusProvince: focusProvince || (atNation ? null : provinceValue),
    tileBase: ctx.tileBase,
    tileEnabled: !!(ctx.tilesEnabled || ctx.assetMode === 'shared'),
    dimOthers: node.dimOthers !== false,
  })
  // 标题跟着下钻状态变：省图还写「全国…」会让人以为没切成功；
  // 「全国省分」是运营商口径，换省后「省分」也一起去掉
  let title = node.title
  if (rootAxis && !atNation && node.title) {
    const short = cityShortName(normalizeProvince(provinceValue))
    const full = normalizeProvince(provinceValue)
    title = title.indexOf('全国') >= 0 ? title.replace(/全国省?分?/, full) : `${title} · ${short}`
  }
  else if (scopeProvince && node.title && title.indexOf('全国') >= 0) {
    title = title.replace(/全国省?分?/, normalizeProvince(scopeProvince))
  }
  const view = title === node.title ? node : { ...node, title }
  const meta = rootAxis
    ? {
      drill: {
        axis: rootAxis.name,
        default: rootAxis.default,
        allKey: rootAxis.allKey,
        child: childAxis ? childAxis.name : null,
        childAllKey: childAxis ? childAxis.allKey : null,
      },
    }
    : undefined
  const roam = view.roam === true || view.roam === 'move' || view.roam === 'scale'
  const controls = roam
    ? `<div class="map-ctl" data-map-for="chart-${attr(view.id)}" data-map-base-zoom="${Number(view.zoom ?? 1.04)}">`
      + '<button type="button" data-map-action="in" aria-label="放大">+</button>'
      + '<button type="button" data-map-action="out" aria-label="缩小">−</button>'
      + '<button type="button" data-map-action="reset" aria-label="复位">⤢</button></div>'
    : ''
  const metrics = Array.isArray(node.metrics)
    ? node.metrics.filter(item => item && typeof item.field === 'string')
    : []
  const tooltipFields = node.tooltip && Array.isArray(node.tooltip.fields) ? node.tooltip.fields : []
  const metricData = metrics.length
    ? {
        title: view.title,
        focusName,
        metrics: metrics.map((item, index) => ({
          ...item,
          title: item.title || (index === 0
            ? view.title
            : String(view.title || '').replace('人口分布', `${item.label || item.field}分布`)),
        })),
        tooltipFields,
        regions: (node.regions || []).map(region => ({
          name: nameOf(region?.name),
          value: region?.value,
          fields: region?.fields || {},
        })),
      }
    : null
  const metricActions = metrics.map((item, index) => (
    `<button type="button" class="w-action map-metric${index === 0 ? ' is-active' : ''}"`
    + ` data-map-metric="${attr(item.field)}">${esc(item.label || item.field)}</button>`
  )).join('')
  const metricScript = metricData
    ? `<script type="application/json" class="map-metric-data">${jsonForHtml(metricData)}</script>`
    : ''
  return panel(view, rect, ringMarkup(view, ctx.theme) + chartEl(view, rect, ctx, option, meta) + metricScript + controls, ctx, {
    className: rootAxis ? 'w-map is-drillable' : 'w-map',
    actions: metricActions || undefined,
  })
}

export default {
  type: 'map',
  minSize: [380, 280],
  needsTitle: true,
  dataWidget: true,
  render: MapWidget,
  hasData: node => Array.isArray(node.regions) && node.regions.length > 0,
  demo(w, rand) {
    if (!w.regions?.length) {
      w.regions = PROVINCES.map(name => ({ name, value: int(rand, 10, 100) }))
    }
  },
  validate(node, label, { warn, info }) {
    if (node.scope !== undefined && !SCOPE_VALUES.includes(node.scope)) {
      warn(`${label}: scope 只能是 ${SCOPE_VALUES.join(' / ')}，当前 ${JSON.stringify(node.scope)}`)
    }
    if (node.focusDrill !== undefined && typeof node.focusDrill !== 'boolean') {
      warn(`${label}: focusDrill 必须是布尔值`)
    }
    if (node.dimOthers !== undefined && typeof node.dimOthers !== 'boolean') {
      warn(`${label}: dimOthers 必须是布尔值`)
    }
    if (node.shadow !== undefined && typeof node.shadow !== 'boolean') {
      warn(`${label}: shadow 必须是布尔值`)
    }
    const explicitTarget = node.province ? provinceEntry(node.province) : null
    if (node.province && !explicitTarget) {
      warn(`${label}: province「${node.province}」无法解析为省份，将按数据范围自动选底图`)
    }
    if (explicitTarget && Array.isArray(node.regions)) {
      const stray = node.regions
        .map(region => region?.name)
        .filter(name => name && (provinceEntry(name)
          ? normalizeProvince(name) !== explicitTarget.full
          : !resolveCity(name, explicitTarget.name) && resolveCity(name)))
      if (stray.length) {
        warn(`${label}: ${stray.slice(0, 4).join('、')}${stray.length > 4 ? ' 等' : ''} 不在 ${explicitTarget.name} 下，省图上不会显示`)
      }
    }
    if (!Array.isArray(node.regions) || !node.regions.length) {
      info(`${label}: 未提供 regions，将使用内置演示数据`)
    }
    else {
      const streetLike = node.regions
        .map(region => region?.name)
        .filter(name => name && /(街道|镇|乡|社区|村)$/.test(String(name)))
      if (streetLike.length && !node.geo) {
        warn(`${label}: 检测到街道/乡镇级名称（${streetLike.slice(0, 3).join('、')}${streetLike.length > 3 ? ' 等' : ''}），内置边界只到区县；请改用排行/热力，或提供自定义 geo`)
      }
      // 自定义 GeoJSON 的区县名不在内置省市表里，按原样匹配，不做未知名称告警
      const known = regionNames()
      const unknown = node.geo ? [] : node.regions
        .map(r => r?.name)
        .filter(name => name && !known.has(String(name)) && !known.has(normalizeProvince(name)))
      if (unknown.length) {
        warn(`${label}: 无法匹配的省份/城市 ${unknown.slice(0, 6).join('、')}${unknown.length > 6 ? ' 等' : ''}`)
      }
      node.regions.forEach((region, i) => {
        if (region && region.value !== undefined && !isNumericLike(region.value)) {
          warn(`${label}: regions[${i}].value 不是数字，地图上不会显示（当前 ${JSON.stringify(region.value)}）`)
        }
      })
    }
    if (node.tooltip !== undefined) {
      const fields = node.tooltip?.fields
      if (!Array.isArray(fields) || !fields.length) {
        warn(`${label}: tooltip.fields 为空，地图仍显示「名称 + 数值」`)
      }
      else {
        const seen = new Set()
        fields.forEach((field, i) => {
          if (!field || typeof field !== 'object' || !field.key || !field.label) {
            warn(`${label}: tooltip.fields[${i}] 需要 key 与 label，该项将被忽略`)
            return
          }
          if (seen.has(field.key)) warn(`${label}: tooltip.fields 里 key「${field.key}」重复`)
          seen.add(field.key)
        })
        const extraKeys = fields
          .map(field => field?.key)
          .filter(key => key && key !== 'value')
        // 绑定来的 regions 在无地市明细的省份会退回演示数据，静态校验看不全；
        // 只在手写 regions 时核对字段来源，绑定数据由运行时兜底。
        if (extraKeys.length && !node.bind?.regions && Array.isArray(node.regions) && node.regions.length) {
          const missing = extraKeys.filter(key => !node.regions.some(region => (
            (region?.fields && Object.prototype.hasOwnProperty.call(region.fields, key))
            || (region && Object.prototype.hasOwnProperty.call(region, key))
          )))
          if (missing.length) {
            warn(`${label}: tooltip 字段 ${missing.join('、')} 在 regions[].fields 中不存在；用 derive 的 carry 带出这些字段`)
          }
        }
      }
    }
    const checkPoints = (list, field) => {
      if (list !== undefined && !Array.isArray(list)) {
        warn(`${label}: ${field} 必须是数组，点位将被忽略`)
        return
      }
      if (!Array.isArray(list)) return
      list.forEach((point, i) => {
        if (!point || typeof point.name !== 'string' || !point.name.trim()) {
          warn(`${label}: ${field}[${i}] 缺少 name，点位将被忽略`)
          return
        }
        if (Array.isArray(point.value)) {
          const ok = point.value.length >= 3 && point.value.slice(0, 3).every(n => Number.isFinite(Number(n)))
          if (!ok) warn(`${label}: ${field}[${i}] 应是 [经度, 纬度, 权重]，当前写法不会被渲染`)
          return
        }
        if (!isNumericLike(point.value)) {
          warn(`${label}: ${field}[${i}].value 不是数字，光斑大小无法计算（当前 ${JSON.stringify(point.value)}）`)
        }
        // 对象写法可以直接带 lng/lat（区县中心等内置表没有的点），不必再查城市名
        const hasCoord = Number.isFinite(Number(point.lng)) && Number.isFinite(Number(point.lat))
        if (!hasCoord) {
          const city = findCityPoint(point.name, point.province)
          if (!city) {
            warn(`${label}: ${field}[${i}] 城市「${point.name}」不在内置坐标表，请改用 [经度, 纬度, 权重] 或补 lng/lat`)
          }
        }
      })
    }
    checkPoints(node.points, 'points')
    checkPoints(node.pulse, 'pulse')
    if (node.roam !== undefined && ![true, false, 'move', 'scale'].includes(node.roam)) {
      warn(`${label}: roam 只能是 true / false / "move" / "scale"`)
    }
    if (node.coord !== undefined && !['gcj02', 'wgs84', 'bd09'].includes(node.coord)) {
      warn(`${label}: coord 只能是 gcj02 / wgs84 / bd09`)
    }
    if (node.source !== undefined) {
      if (!node.source || typeof node.source !== 'object' || Array.isArray(node.source)) {
        warn(`${label}: source 必须是对象`)
      }
      else {
        if (node.source.layer !== undefined && !['points', 'heatmap', 'regions', 'pulse'].includes(node.source.layer)) {
          warn(`${label}: source.layer 只能是 points / heatmap / regions / pulse`)
        }
        if (node.source.layer === 'heatmap' && (!node.source.lng && !node.source.lon || !node.source.lat)) {
          warn(`${label}: source.layer="heatmap" 需要 lng / lat 字段映射`)
        }
      }
    }
    if (node.callout !== undefined) {
      if (!Array.isArray(node.callout)) {
        warn(`${label}: callout 必须是数组，标注将被忽略`)
      }
      else {
        node.callout.forEach((item, i) => {
          if (!item || typeof item !== 'object') {
            warn(`${label}: callout[${i}] 必须是对象`)
            return
          }
          const hasCoord = Number.isFinite(Number(item.lng)) && Number.isFinite(Number(item.lat))
          if (!hasCoord && !item.name) warn(`${label}: callout[${i}] 需要 name 或 lng/lat`)
        })
      }
    }
    if (node.ring !== undefined) {
      if (node.ring !== true && (typeof node.ring !== 'object' || node.ring === null)) {
        warn(`${label}: ring 只能是 true 或 { value, unit, label, ticks, tone, color }`)
      }
      else {
        const ring = node.ring === true ? {} : node.ring
        if (ring.value !== undefined && !isNumericLike(ring.value)) {
          warn(`${label}: ring.value 建议写数字，当前 ${JSON.stringify(ring.value)} 会原样显示`)
        }
        if (ring.ticks !== undefined && (!Number.isFinite(Number(ring.ticks)) || Number(ring.ticks) < 8 || Number(ring.ticks) > 180)) {
          warn(`${label}: ring.ticks 建议在 8–180`)
        }
      }
    }
    if (node.map3d !== undefined) {
      if (node.map3d !== 'extrude') warn(`${label}: map3d 目前只支持 "extrude"`)
      if (node.roam) warn(`${label}: map3d "extrude" 为静态伪 3D，roam 会被忽略`)
    }
    if (node.basemap !== undefined && !['vector', 'none', 'tiles'].includes(node.basemap)) {
      warn(`${label}: basemap 只能是 vector / none / tiles`)
    }
    else if (node.basemap === 'tiles') {
      if (!node.tiles) warn(`${label}: basemap "tiles" 需要 tiles 目录；未提供时按 vector 渲染`)
      if (node.tileZoom !== undefined && (!Number.isFinite(node.tileZoom) || node.tileZoom < 2 || node.tileZoom > 8)) {
        warn(`${label}: tileZoom 建议在 2–8`)
      }
    }
    if (node.center !== undefined
      && (!Array.isArray(node.center) || node.center.length !== 2 || !node.center.every(n => Number.isFinite(Number(n))))) {
      warn(`${label}: center 必须是 [经度, 纬度]`)
    }
    if (node.heatmap !== undefined) {
      if (!Array.isArray(node.heatmap)) {
        warn(`${label}: heatmap 必须是数组，热力图将被忽略`)
      }
      else {
        node.heatmap.forEach((item, i) => {
          if (!item || !Number.isFinite(Number(item.lng)) || !Number.isFinite(Number(item.lat)) || !Number.isFinite(Number(item.value))) {
            warn(`${label}: heatmap[${i}] 需要数字 lng / lat / value`)
          }
        })
      }
    }
    const linkField = 'links'
    const links = node.links
    if (links === undefined) return
    if (!Array.isArray(links)) {
      warn(`${label}: ${linkField} 必须是数组，飞线将被忽略`)
      return
    }
    const endpointOk = (endpoint) => {
      if (Array.isArray(endpoint)) {
        return endpoint.length >= 2 && endpoint.slice(0, 2).every(n => Number.isFinite(Number(n)))
      }
      if (typeof endpoint === 'string') return !!findCityPoint(endpoint)
      return !!(endpoint && typeof endpoint === 'object' && findCityPoint(endpoint.name, endpoint.province))
    }
    links.forEach((route, i) => {
      if (!route || route.from === undefined || route.to === undefined) {
        warn(`${label}: ${linkField}[${i}] 需要 from 与 to，飞线将被忽略`)
        return
      }
      if (!endpointOk(route.from)) {
        warn(`${label}: ${linkField}[${i}].from「${JSON.stringify(route.from)}」解析不到坐标，请改用内置城市名或 [经度, 纬度]`)
      }
      if (!endpointOk(route.to)) {
        warn(`${label}: ${linkField}[${i}].to「${JSON.stringify(route.to)}」解析不到坐标，请改用内置城市名或 [经度, 纬度]`)
      }
    })
  },
  numbers(node, id) {
    const out = []
    for (const r of node.regions || []) {
      const item = numberItem(id, `regions[${r.name || ''}]`, r.value)
      if (item) out.push(item)
      if (r?.fields && typeof r.fields === 'object') {
        for (const [key, raw] of Object.entries(r.fields)) {
          const fieldItem = numberItem(id, `regions[${r.name || ''}].fields.${key}`, raw)
          if (fieldItem) out.push(fieldItem)
        }
      }
    }
    for (const field of ['points', 'pulse']) {
      for (const [i, point] of (node[field] || []).entries()) {
        const raw = Array.isArray(point?.value) ? point.value[2] : point?.value
        const item = numberItem(id, `${field}[${point?.name || i}]`, raw)
        if (item) out.push(item)
      }
    }
    for (const [i, point] of (node.heatmap || []).entries()) {
      const item = numberItem(id, `heatmap[${point?.name || i}]`, point?.value)
      if (item) out.push(item)
    }
    for (const [i, callout] of (node.callout || []).entries()) {
      const item = numberItem(id, `callout[${callout?.name || i}]`, callout?.value)
      if (item) out.push(item)
    }
    return out
  },
}
