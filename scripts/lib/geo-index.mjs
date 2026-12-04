/**
 * 内置地市边界索引（assets/provinces）。
 *
 * 只做名称解析与按需读取，不注册 ECharts、不碰浏览器：
 * 构建期（state/chart/widgets/render）用它决定「当前状态该用哪张底图」，
 * 运行时注册的地图名统一是 prov-<adcode>。
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PROVINCE_ADCODES, cityShortName, normalizeProvince, provinceShortByAdcode } from './map-names.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const GEO_DIR = path.resolve(HERE, '../../assets/provinces')
const INDEX_FILE = path.join(GEO_DIR, 'index.json')

let indexCache
const geoCache = new Map()

function loadIndex() {
  if (indexCache !== undefined) return indexCache
  try {
    indexCache = JSON.parse(fs.readFileSync(INDEX_FILE, 'utf8'))
  }
  catch {
    indexCache = null
  }
  return indexCache
}

/** 地市边界是否可用（assets/provinces 是否已构建） */
export function geoAvailable() {
  return !!loadIndex()
}

/** 所有已收录省份，按 adcode 排序 */
export function allProvinces() {
  const index = loadIndex()
  if (!index) return []
  return Object.keys(index).sort().map(adcode => index[adcode])
}

/** 省份条目：接受简称 / 全称 / adcode；找不到返回 null */
export function provinceEntry(name) {
  const index = loadIndex()
  if (!index || name == null) return null
  const raw = String(name).trim()
  let adcode = null
  if (/^\d{6}$/.test(raw)) {
    adcode = raw
  }
  else {
    const short = provinceShortByAdcode(raw)
    if (short) adcode = PROVINCE_ADCODES[short]
    if (!adcode) {
      const full = normalizeProvince(raw)
      const pair = Object.entries(PROVINCE_ADCODES).find(([s]) => normalizeProvince(s) === full)
      if (pair) adcode = pair[1]
    }
  }
  return adcode && index[adcode] ? index[adcode] : null
}

export function provinceAdcodeOf(name) {
  return provinceEntry(name)?.adcode || null
}

export function hasProvinceGeo(name) {
  return !!provinceEntry(name)
}

export function mapNameFor(province) {
  const entry = provinceEntry(province)
  return entry ? `prov-${entry.adcode}` : null
}

/** 读取精简后的省级 GeoJSON（缓存在内存里；构建期只读一次） */
export function provinceCollection(name) {
  const entry = provinceEntry(name)
  if (!entry) return null
  if (geoCache.has(entry.adcode)) return geoCache.get(entry.adcode)
  let geo = null
  try {
    geo = JSON.parse(fs.readFileSync(path.join(GEO_DIR, `${entry.adcode}.json`), 'utf8'))
  }
  catch {
    geo = null
  }
  geoCache.set(entry.adcode, geo)
  return geo
}

export function provinceFeatures(name) {
  return provinceCollection(name)?.features || []
}

/** 某省下的地市/区县列表；找不到省时返回空数组 */
export function citiesOf(province) {
  return provinceEntry(province)?.cities?.slice() || []
}

/** 解析地市：接受简称 / 全称；省分可选（跨省重名时用来消歧） */
export function resolveCity(name, province) {
  if (name == null) return null
  const raw = String(name).trim()
  if (!raw) return null
  const candidates = province
    ? citiesOf(province)
    : allProvinces().flatMap(entry => entry.cities.map(city => ({ ...city, province: entry.name })))
  return candidates.find(city => city.name === raw || city.short === raw || cityShortName(city.name) === raw) || null
}

/**
 * 地市全称（GeoJSON feature 的 properties.name）。
 * 找不到时原样返回：地图会因此露出空块，由 check 提示未知城市。
 */
export function fullCityName(name, province) {
  return resolveCity(name, province)?.name || String(name ?? '')
}

export function shortCityName(name, province) {
  const city = resolveCity(name, province)
  return city?.short || cityShortName(name)
}

/** 某省是否收录了该地市（简称或全称） */
export function isCityOf(name, province) {
  return !!resolveCity(name, province)
}

/** 省份简称（用于轴值与派生键） */
export function shortProvinceName(name) {
  const entry = provinceEntry(name)
  if (entry) return entry.name
  return provinceShortByAdcode(name) || normalizeProvince(name)
}
