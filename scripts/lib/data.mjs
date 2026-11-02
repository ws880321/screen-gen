/**
 * 数据完整性判断。
 *
 * 用于两条路径：
 * - --require-data：渲染前发现缺数据的组件，直接报错，绝不编造；
 * - --no-demo：缺数据的组件渲染「暂无数据」，而不是空白或 undefined。
 */

import { flattenWidgets } from './layout.mjs'
import { parseNumber } from './numbers.mjs'

const DATA_WIDGETS = new Set([
  'kpi', 'stat', 'chart', 'map', 'rank', 'table',
  'progress', 'timeline', 'status', 'list',
])

const PIE_KINDS = new Set(['pie', 'donut', 'funnel'])

export function isDataWidget(type) {
  return DATA_WIDGETS.has(type)
}

function nonEmpty(value) {
  return typeof value === 'string' ? value.trim().length > 0 : Number.isFinite(value)
}

function hasSeriesData(series) {
  return Array.isArray(series) && series.some(s => Array.isArray(s?.data) && s.data.length > 0)
}

export function hasWidgetData(node) {
  if (!node || typeof node !== 'object') return false
  switch (node.type) {
    case 'kpi':
    case 'stat':
      return nonEmpty(node.value)
    case 'chart': {
      const kind = node.kind || 'line'
      if (kind === 'gauge') return parseNumber(node.value) !== null
      if (kind === 'radar') return Array.isArray(node.indicators) && node.indicators.length > 0 && hasSeriesData(node.series)
      if (PIE_KINDS.has(kind)) return Array.isArray(node.items) && node.items.length > 0
      if (kind === 'scatter') return hasSeriesData(node.series)
      return Array.isArray(node.categories) && node.categories.length > 0 && hasSeriesData(node.series)
    }
    case 'map':
      return Array.isArray(node.regions) && node.regions.length > 0
    case 'rank':
    case 'progress':
    case 'timeline':
    case 'status':
    case 'list':
      return Array.isArray(node.items) && node.items.length > 0
    case 'table':
      return Array.isArray(node.rows) && node.rows.length > 0
    case 'text':
      return nonEmpty(node.content)
    case 'custom':
      return nonEmpty(node.html) || nonEmpty(node.svg)
    case 'image':
      return nonEmpty(node.src)
    default:
      return true
  }
}

/** 返回所有缺数据的组件（只统计需要数据的类型）。 */
export function findMissingData(doc) {
  return flattenWidgets(doc.layout)
    .filter(w => isDataWidget(w.type) && !hasWidgetData(w))
    .map(w => ({ id: w.id, type: w.type, title: w.title || '' }))
}
