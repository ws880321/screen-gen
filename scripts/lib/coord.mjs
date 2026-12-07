/**
 * 坐标系转换（G3）：WGS84 ↔ GCJ-02 ↔ BD-09。
 *
 * 内置省市边界按 GCJ-02 标注；用户 GPS 数据（WGS84）或百度数据（BD-09）
 * 渲染前统一转成 GCJ-02，避免 300–500m 的偏移。
 */

const PI = Math.PI
const A = 6378245.0
const EE = 0.00669342162296594323
const X_PI = (PI * 3000.0) / 180.0

export const COORD_SYSTEMS = ['gcj02', 'wgs84', 'bd09']

function outOfChina(lng, lat) {
  return lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271
}

function transformLat(x, y) {
  let ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x))
  ret += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0
  ret += ((20.0 * Math.sin(y * PI) + 40.0 * Math.sin((y / 3.0) * PI)) * 2.0) / 3.0
  ret += ((160.0 * Math.sin((y / 12.0) * PI) + 320 * Math.sin((y * PI) / 30.0)) * 2.0) / 3.0
  return ret
}

function transformLng(x, y) {
  let ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x))
  ret += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0
  ret += ((20.0 * Math.sin(x * PI) + 40.0 * Math.sin((x / 3.0) * PI)) * 2.0) / 3.0
  ret += ((150.0 * Math.sin((x / 12.0) * PI) + 300.0 * Math.sin((x / 30.0) * PI)) * 2.0) / 3.0
  return ret
}

export function wgs84ToGcj02(lng, lat) {
  if (outOfChina(lng, lat)) return [lng, lat]
  let dLat = transformLat(lng - 105.0, lat - 35.0)
  let dLng = transformLng(lng - 105.0, lat - 35.0)
  const radLat = (lat / 180.0) * PI
  let magic = Math.sin(radLat)
  magic = 1 - EE * magic * magic
  const sqrtMagic = Math.sqrt(magic)
  dLat = (dLat * 180.0) / (((A * (1 - EE)) / (magic * sqrtMagic)) * PI)
  dLng = (dLng * 180.0) / ((A / sqrtMagic) * Math.cos(radLat) * PI)
  return [lng + dLng, lat + dLat]
}

/** 迭代逼近逆变换，保证往返误差小于 1m。 */
export function gcj02ToWgs84(lng, lat) {
  if (outOfChina(lng, lat)) return [lng, lat]
  let wgsLng = lng
  let wgsLat = lat
  for (let i = 0; i < 4; i += 1) {
    const [gcjLng, gcjLat] = wgs84ToGcj02(wgsLng, wgsLat)
    wgsLng += lng - gcjLng
    wgsLat += lat - gcjLat
  }
  return [wgsLng, wgsLat]
}

export function gcj02ToBd09(lng, lat) {
  const z = Math.sqrt(lng * lng + lat * lat) + 0.00002 * Math.sin(lat * X_PI)
  const theta = Math.atan2(lat, lng) + 0.000003 * Math.cos(lng * X_PI)
  return [z * Math.cos(theta) + 0.0065, z * Math.sin(theta) + 0.006]
}

export function bd09ToGcj02(lng, lat) {
  const x = lng - 0.0065
  const y = lat - 0.006
  const z = Math.sqrt(x * x + y * y) - 0.00002 * Math.sin(y * X_PI)
  const theta = Math.atan2(y, x) - 0.000003 * Math.cos(x * X_PI)
  return [z * Math.cos(theta), z * Math.sin(theta)]
}

/** 任意两套坐标之间转换；未知坐标系统返回原值。 */
export function convertCoord(lng, lat, from, to) {
  if (!COORD_SYSTEMS.includes(from) || !COORD_SYSTEMS.includes(to) || from === to) return [lng, lat]
  let gcj
  if (from === 'gcj02') gcj = [lng, lat]
  else if (from === 'wgs84') gcj = wgs84ToGcj02(lng, lat)
  else gcj = bd09ToGcj02(lng, lat)
  if (to === 'gcj02') return gcj
  return to === 'wgs84' ? gcj02ToWgs84(gcj[0], gcj[1]) : gcj02ToBd09(gcj[0], gcj[1])
}

/** 渲染前统一转成 GCJ-02；coord 缺省时视为 GCJ-02。 */
export function toGcj02(lng, lat, coord) {
  return convertCoord(lng, lat, coord || 'gcj02', 'gcj02')
}
