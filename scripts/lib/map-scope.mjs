/**
 * 地图底图范围推断。
 *
 * 数据只落在某个省（例如北京各区、杭州各区县）时，继续画全国图会把
 * 有效信息压成一小块；这里根据 regions / points / pulse 的行政区名判断
 * 是否应该直接换成省图（prov-<adcode>）。
 *
 * 规则优先级：
 *   1. 显式 scope / province 字段
 *   2. 数据本身的范围（多省 → 全国；单省城市 → 省图）
 *   3. hud.location 作为兜底提示（「中国 · 北京」→ 北京）
 *
 * 跨省重名的区县（城区、市辖区、朝阳等）不做猜测：有 hud 或 point.province
 * 才归到省，否则按「无法识别」处理，宁可留在全国图。
 *
 * 有 drill 状态轴时不走这里：下钻由 state 接管，底图跟着当前省份走。
 */

import { allProvinces, provinceEntry } from './geo-index.mjs'
import { cityShortName } from './map-names.mjs'

const SCOPE_VALUES = ['auto', 'china', 'province']

let cityIndexCache = null
/** 区县/地市名 → 所属省份集合（简称与全称都作键） */
function cityIndex() {
  if (cityIndexCache) return cityIndexCache
  cityIndexCache = new Map()
  for (const entry of allProvinces()) {
    for (const city of entry.cities || []) {
      for (const key of new Set([city.name, city.short, cityShortName(city.name)])) {
        if (!key) continue
        if (!cityIndexCache.has(key)) cityIndexCache.set(key, new Set())
        cityIndexCache.get(key).add(entry.name)
      }
    }
  }
  return cityIndexCache
}

function ownersOf(name) {
  return cityIndex().get(String(name).trim()) || null
}

/** hud.location 里最后一个能解析成省市的分段 */
function hudHint(hudLocation) {
  if (!hudLocation) return { province: null, city: null }
  const tokens = String(hudLocation)
    .split(/[·・/|,，>→]/)
    .map(token => token.trim())
    .filter(Boolean)
  for (let i = tokens.length - 1; i >= 0; i -= 1) {
    const token = tokens[i]
    const entry = provinceEntry(token)
    if (entry) return { province: entry.name, city: null }
    const owners = ownersOf(token)
    if (owners?.size) return { province: [...owners][0], city: token }
  }
  return { province: null, city: null }
}

function collectItems(node) {
  const items = []
  for (const region of node.regions || []) {
    if (region?.name) items.push({ name: String(region.name) })
  }
  for (const field of ['points', 'pulse']) {
    for (const point of node[field] || []) {
      if (point?.name) items.push({ name: String(point.name), province: point.province })
    }
  }
  return items
}

/**
 * 把名字归类到省级归属。
 * @returns {{ provinces: Set<string>, cities: Set<string>, cityCount: number, unknown: string[] }}
 */
function classifyItems(items, hint) {
  const provinces = new Set()
  const cities = new Set()
  const unknown = []
  let cityCount = 0
  for (const item of items) {
    const entry = provinceEntry(item.name)
    if (entry) {
      provinces.add(entry.name)
      continue
    }
    const local = item.province ? provinceEntry(item.province) : null
    if (local) {
      const owners = ownersOf(item.name)
      if (owners?.has(local.name)) {
        cityCount += 1
        cities.add(local.name)
      }
      else {
        unknown.push(item.name)
      }
      continue
    }
    const owners = ownersOf(item.name)
    if (owners?.size === 1) {
      cityCount += 1
      cities.add([...owners][0])
    }
    else if (owners && owners.size > 1 && hint?.province && owners.has(hint.province)) {
      // 跨省重名，用 hud 位置消歧
      cityCount += 1
      cities.add(hint.province)
    }
    else {
      unknown.push(item.name)
    }
  }
  return { provinces, cities, cityCount, unknown }
}

function explicitProvince(node, hint, classified) {
  const candidates = [node.province, hint?.province]
  if (classified.cities.size === 1) candidates.push([...classified.cities][0])
  if (classified.provinces.size === 1) candidates.push([...classified.provinces][0])
  for (const candidate of candidates) {
    if (!candidate) continue
    const entry = provinceEntry(candidate)
    if (entry) return entry.name
  }
  return null
}

function provinceResult(province, reason, summaryOnly) {
  const entry = provinceEntry(province)
  return {
    scope: 'province',
    province: entry.name,
    mapName: `prov-${entry.adcode}`,
    summaryOnly,
    reason,
  }
}

function chinaResult(reason) {
  return { scope: 'china', province: null, mapName: 'china', summaryOnly: false, reason }
}

/**
 * @param {object} node map 组件节点
 * @param {{ hudLocation?: string }} [options]
 * @returns {{ scope: 'china'|'province', province: string|null, mapName: string,
 *   summaryOnly: boolean, reason: string }}
 */
export function inferMapScope(node, options = {}) {
  const hint = hudHint(options.hudLocation)
  const items = collectItems(node)
  const classified = classifyItems(items, hint)
  const hasCityLevel = classified.cityCount > 0

  if (node.scope === 'china') return chinaResult('explicit-china')

  if (node.scope === 'province' || node.province) {
    const province = explicitProvince(node, hint, classified)
    if (!province) return chinaResult('explicit-province-unresolved')
    return provinceResult(province, 'explicit-province', !hasCityLevel)
  }

  if (classified.cities.size > 1) return chinaResult('multi-province-cities')
  if (classified.cities.size === 1) {
    const province = [...classified.cities][0]
    // 数据里还有别的省级名称 → 是全国口径的多省数据
    const otherProvince = [...classified.provinces].some(name => name !== province)
    if (otherProvince) return chinaResult('multi-province')
    return provinceResult(province, 'single-province-cities', !hasCityLevel)
  }
  if (classified.provinces.size === 1) {
    return provinceResult([...classified.provinces][0], 'single-province', true)
  }
  if (classified.provinces.size > 1) return chinaResult('multi-province')

  // 没有可识别数据（或只有重名区县）：用 hud 位置兜底
  if (hint.province) return provinceResult(hint.province, 'hud-location', true)
  return chinaResult(items.length ? 'unresolved-names' : 'no-data')
}

export { SCOPE_VALUES }
