/**
 * 地图 source 字段映射（G5）。
 *
 * 把 records / datasets 中的行直接映射成地图点位、热力或区域数据：
 *   "source": { "source": "records", "layer": "points",
 *               "lng": "经度", "lat": "纬度", "name": "站点",
 *               "value": "排放量", "category": "类型" }
 */

import { flattenWidgets } from './layout.mjs'
import { parseNumber } from './numbers.mjs'

function pick(record, path) {
  if (path === undefined || path === null || path === '') return undefined
  if (!String(path).includes('.')) return record[path]
  let value = record
  for (const key of String(path).split('.')) {
    if (value == null || typeof value !== 'object') return undefined
    value = value[key]
  }
  return value
}

function datasetRows(doc, name) {
  const datasets = doc?.datasets
  if (!datasets || typeof datasets !== 'object' || Array.isArray(datasets)) {
    return { error: 'spec 中没有 datasets，无法解析 source' }
  }
  const key = String(name || 'records').replace(/^datasets\./, '')
  const value = datasets[key]
  if (value === undefined) {
    return { error: `source 引用的数据集 "${key}" 不存在（已有：${Object.keys(datasets).join(', ') || '无'}）` }
  }
  if (Array.isArray(value)) return { rows: value }
  if (Array.isArray(value.records)) return { rows: value.records }
  if (Array.isArray(value.rows)) return { rows: value.rows }
  if (Array.isArray(value.data)) return { rows: value.data }
  return { error: `source 数据集 "${key}" 不是数组，也没有 records / rows` }
}

function toNumber(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback
  const parsed = parseNumber(value)
  if (parsed !== null) return parsed
  const num = Number(value)
  return Number.isFinite(num) ? num : fallback
}

export function resolveMapSources(doc) {
  const errors = []
  const warnings = []
  const applied = []

  for (const node of flattenWidgets(doc?.layout)) {
    if (!node || node.type !== 'map' || !node.source) continue
    const src = node.source
    const label = node.id || 'map'
    if (typeof src !== 'object' || Array.isArray(src)) {
      errors.push(`${label}: source 必须是对象`)
      continue
    }
    const layer = src.layer || 'points'
    if (!['points', 'heatmap', 'regions', 'pulse'].includes(layer)) {
      errors.push(`${label}: source.layer 只能是 points / heatmap / regions / pulse，当前 "${layer}"`)
      continue
    }
    const dataset = datasetRows(doc, src.source || src.dataset || 'records')
    if (dataset.error) {
      errors.push(`${label}: ${dataset.error}`)
      continue
    }
    const nameField = src.name || 'name'
    const valueField = src.value || 'value'
    const lngField = src.lng || src.lon
    const latField = src.lat
    const items = []

    dataset.rows.forEach((row, index) => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) return
      const name = pick(row, nameField)
      if (name === undefined || name === null || name === '') {
        warnings.push(`${label}: source 第 ${index + 1} 行缺少 name 字段 "${nameField}"，已跳过`)
        return
      }
      const weight = toNumber(pick(row, valueField), 1)
      const lng = toNumber(lngField ? pick(row, lngField) : undefined, NaN)
      const lat = toNumber(latField ? pick(row, latField) : undefined, NaN)
      const category = src.category ? pick(row, src.category) : undefined

      if (layer === 'heatmap') {
        if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
          warnings.push(`${label}: source 第 ${index + 1} 行缺少有效经纬度，已跳过`)
          return
        }
        items.push({ name: String(name), lng, lat, value: weight })
        return
      }
      if (layer === 'regions') {
        items.push({ name: String(name), value: weight })
        return
      }
      const value = Number.isFinite(lng) && Number.isFinite(lat) ? [lng, lat, weight] : weight
      items.push({
        name: String(name),
        value,
        ...(category !== undefined && category !== null ? { category: String(category) } : {}),
      })
    })

    if (!items.length) {
      warnings.push(`${label}: source 映射后没有可用记录`)
      continue
    }
    if (layer === 'heatmap') node.heatmap = [...(node.heatmap || []), ...items]
    else if (layer === 'regions') node.regions = [...(node.regions || []), ...items]
    else if (layer === 'pulse') node.pulse = [...(node.pulse || []), ...items]
    else node.points = [...(node.points || []), ...items]
    applied.push(node.id || label)
  }

  return { errors, warnings, applied }
}
