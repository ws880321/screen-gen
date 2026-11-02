/**
 * spec 结构校验。
 *
 * 只做静态检查，不依赖浏览器；check.mjs 用它输出错误/警告，
 * render.mjs 在遇到 error 时拒绝渲染（--force 可跳过）。
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { CHART_KINDS } from './chart.mjs'
import { CONTAINER_TYPES, MAX_DEPTH, flattenWidgets, isContainer } from './layout.mjs'
import { PROVINCE_FULL_NAMES, normalizeProvince } from './map-names.mjs'
import { isBlank, isNumericLike } from './numbers.mjs'
import { THEME_IDS } from './themes.mjs'

export const WIDGET_TYPES = [
  'kpi', 'stat', 'chart', 'map', 'rank', 'table', 'progress',
  'timeline', 'status', 'list', 'text', 'custom', 'image',
]

// 字段白名单直接取自 JSON Schema，避免 schema / validate / 文档三份各写一遍
const SCHEMA_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'schemas', 'screen.schema.json')
const SCHEMA = JSON.parse(fs.readFileSync(SCHEMA_PATH, 'utf8'))
const WIDGET_KEYS = new Set(Object.keys(SCHEMA.$defs.widget.properties))
const CONTAINER_KEYS = new Set(Object.keys(SCHEMA.$defs.container.properties))
const SPEC_KEYS = new Set(Object.keys(SCHEMA.properties))

export function isKnownWidgetField(key) {
  return WIDGET_KEYS.has(key)
}

const MIN_SIZE = {
  kpi: [150, 100],
  stat: [150, 100],
  chart: [240, 150],
  map: [380, 280],
  rank: [260, 180],
  table: [320, 200],
  progress: [240, 150],
  timeline: [240, 170],
  status: [240, 150],
  list: [280, 170],
  text: [100, 36],
  custom: [100, 60],
  image: [100, 60],
}

const NEEDS_TITLE = new Set(['chart', 'map', 'rank', 'table', 'progress', 'timeline', 'status', 'list'])

export function validateSpec(spec) {
  const errors = []
  const warnings = []
  const infos = []
  const err = msg => errors.push(msg)
  const warn = msg => warnings.push(msg)

  if (!spec || typeof spec !== 'object') {
    return { errors: ['spec 不是对象'], warnings, infos }
  }

  for (const key of Object.keys(spec)) {
    if (!SPEC_KEYS.has(key)) warn(`未知顶层字段 "${key}"，会被忽略（拼写错误？可用字段：${[...SPEC_KEYS].join(', ')}）`)
  }

  if (!spec.title || typeof spec.title !== 'string') err('缺少 title（大屏标题）')
  else if (spec.title.length > 30) warn(`title 过长（${spec.title.length} 字），建议不超过 16 字`)

  if (spec.theme && typeof spec.theme === 'string' && !THEME_IDS.includes(spec.theme)) {
    err(`未知主题 "${spec.theme}"，可选：${THEME_IDS.join(', ')}`)
  }

  if (spec.size) {
    const { width, height } = spec.size
    if (width !== 1920 || height !== 1080) {
      warn(`size 固定为 1920×1080，当前 ${width}×${height} 会被忽略`)
    }
  }

  if (!spec.layout || typeof spec.layout !== 'object') {
    err('缺少 layout')
    return { errors, warnings, infos }
  }

  // 遍历布局树
  const ids = new Map()
  let widgetCount = 0

  const walk = (node, path, depth) => {
    if (!node || typeof node !== 'object') {
      err(`${path} 不是对象`)
      return
    }
    if (depth > MAX_DEPTH) {
      err(`${path} 嵌套超过 ${MAX_DEPTH} 层`)
      return
    }

    if (isContainer(node)) {
      for (const key of Object.keys(node)) {
        if (!CONTAINER_KEYS.has(key)) err(`${path}: 容器不支持字段 "${key}"（可用：${[...CONTAINER_KEYS].join(', ')}）`)
      }
      if (!Array.isArray(node.children) || !node.children.length) {
        err(`${path}（${node.type}）缺少 children`)
        return
      }
      if (node.children.length > 6) warn(`${path} 有 ${node.children.length} 个子项，横向可能过挤`)
      if (node.gap !== undefined && (!Number.isFinite(node.gap) || node.gap < 0 || node.gap > 48)) {
        warn(`${path}.gap=${node.gap} 超出建议范围 0–48`)
      }
      node.children.forEach((child, i) => walk(child, `${path}.children[${i}]`, depth + 1))
      return
    }

    widgetCount += 1
    const label = node.id || path

    if (!WIDGET_TYPES.includes(node.type)) {
      err(`${label}: 未知组件类型 "${node.type}"，可用：${WIDGET_TYPES.join(', ')}`)
      return
    }
    for (const key of Object.keys(node)) {
      if (!WIDGET_KEYS.has(key)) {
        err(`${label}: 未知字段 "${key}"（会造成数据被忽略并回退到演示数据；可用字段见 references/spec.md）`)
      }
    }
    if (!CONTAINER_TYPES.has(node.type) && node.type !== 'text' && NEEDS_TITLE.has(node.type) && !node.title) {
      warn(`${label}: ${node.type} 建议设置 title（面板标题）`)
    }
    if (node.title && String(node.title).length > 24) {
      warn(`${label}: title 过长（${String(node.title).length} 字）`)
    }
    if (node.id) {
      if (ids.has(node.id)) err(`组件 id 重复：${node.id}`)
      ids.set(node.id, node)
    }
    else {
      warn(`${path}: 缺少 id（渲染时会自动生成，但无法用 --data 覆盖）`)
    }

    checkWidgetData(node, label, err, warn, infos)
  }

  walk(spec.layout, 'layout', 1)

  if (widgetCount < 4) warn(`组件数量只有 ${widgetCount} 个，大屏建议 8–20 个`)
  else if (widgetCount > 26) warn(`组件数量 ${widgetCount} 个，可能过密（建议 ≤ 20）`)
  else if (widgetCount < 6 || widgetCount > 24) infos.push(`组件数量 ${widgetCount}，常见区间 8–20`)

  const widgets = flattenWidgets(spec.layout)
  const types = new Set(widgets.map(w => w.type))
  if (!types.has('kpi') && !types.has('stat')) warn('没有 KPI 指标卡，大屏通常需要一个数字概览区')
  if (!types.has('chart') && !types.has('map')) warn('没有图表或地图，信息密度可能不足')
  if (widgets.length > 3 && types.size === 1) warn('所有组件类型相同，视觉层次会偏平')

  return { errors, warnings, infos }
}

function checkNumericList(values, label, field, err, warn) {
  values.forEach((value, i) => {
    if (value === null || value === undefined) return
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) err(`${label}: ${field}[${i}] 不是有效数字`)
      return
    }
    if (typeof value === 'string' && isNumericLike(value)) {
      warn(`${label}: ${field}[${i}] 是字符串 "${value}"，图表请改用 number`)
      return
    }
    err(`${label}: ${field}[${i}] 必须是数字（当前 ${JSON.stringify(value)}）`)
  })
}

function checkWidgetData(node, label, err, warn, infos) {
  switch (node.type) {
    case 'chart': {
      const kind = node.kind || node.chart || 'line'
      if (!CHART_KINDS.includes(kind)) {
        err(`${label}: 未知图表类型 "${kind}"，可用：${CHART_KINDS.join(', ')}`)
        return
      }
      const hasData = Array.isArray(node.series) && node.series.length
        || Array.isArray(node.items) && node.items.length
        || isNumericLike(node.value)
      if (!hasData) infos.push(`${label}: 未提供数据，将使用内置演示数据`)
      if (node.total !== undefined && !isNumericLike(node.total)) err(`${label}: total 必须是数字`)
      if (node.items) {
        node.items.forEach((item, i) => {
          if (!item || typeof item !== 'object' || item.value === undefined) {
            err(`${label}: items[${i}] 缺少 value`)
          }
          else if (!isNumericLike(item.value)) {
            err(`${label}: items[${i}].value 必须是数字（当前 ${JSON.stringify(item.value)}）`)
          }
        })
      }
      if (node.series) {
        node.series.forEach((series, si) => {
          if (!series || !Array.isArray(series.data)) {
            if (series && series.data !== undefined) err(`${label}: series[${si}].data 必须是数组`)
            return
          }
          series.data.forEach((point, pi) => {
            if (Array.isArray(point)) checkNumericList(point, label, `series[${si}].data[${pi}]`, err, warn)
            else checkNumericList([point], label, `series[${si}].data`, err, warn)
          })
        })
      }
      if (kind === 'gauge' && node.value !== undefined && !isNumericLike(node.value)) {
        err(`${label}: gauge 的 value 必须是数字或可解析的数值字符串`)
      }
      break
    }
    case 'map': {
      if (!Array.isArray(node.regions) || !node.regions.length) {
        infos.push(`${label}: 未提供 regions，将使用内置演示数据`)
        return
      }
      const unknown = node.regions
        .map(r => r?.name)
        .filter(name => name && !PROVINCE_FULL_NAMES.includes(normalizeProvince(name)))
      if (unknown.length) {
        warn(`${label}: 无法匹配的省份 ${unknown.slice(0, 6).join('、')}${unknown.length > 6 ? ' 等' : ''}（只支持省级行政区）`)
      }
      node.regions.forEach((region, i) => {
        if (region && region.value !== undefined && !isNumericLike(region.value)) {
          warn(`${label}: regions[${i}].value 不是数字，地图上不会显示（当前 ${JSON.stringify(region.value)}）`)
        }
      })
      break
    }
    case 'kpi':
    case 'stat': {
      if (isBlank(node.value)) infos.push(`${label}: 未提供 value，将使用演示数据`)
      else if (typeof node.value !== 'number' && typeof node.value !== 'string') {
        err(`${label}: value 必须是数字或字符串`)
      }
      else if (typeof node.value === 'string' && !isNumericLike(node.value)) {
        warn(`${label}: value "${node.value}" 不是可解析的数值，审计将无法核对`)
      }
      if (node.spark !== undefined) {
        if (!Array.isArray(node.spark)) err(`${label}: spark 必须是数组`)
        else checkNumericList(node.spark, label, 'spark', err, warn)
      }
      break
    }
    case 'rank':
    case 'progress': {
      if (node.items && !Array.isArray(node.items)) err(`${label}: items 必须是数组`)
      if (!node.items?.length) infos.push(`${label}: 未提供 items，将使用演示数据`)
      else {
        node.items.forEach((item, i) => {
          if (item && item.value !== undefined && !isNumericLike(item.value)) {
            err(`${label}: items[${i}].value 必须是数字（当前 ${JSON.stringify(item.value)}）`)
          }
        })
      }
      break
    }
    case 'table': {
      if (node.columns && !Array.isArray(node.columns)) err(`${label}: columns 必须是数组`)
      if (node.rows && !Array.isArray(node.rows)) err(`${label}: rows 必须是数组`)
      if (node.rows?.length && node.columns?.length) {
        const keys = new Set(node.columns.map(c => c.key))
        const missing = node.rows.slice(0, 3).flatMap(r => Object.keys(r).filter(k => !keys.has(k)))
        if (missing.length) warn(`${label}: rows 中的字段 ${[...new Set(missing)].join('、')} 没有对应 column`)
      }
      break
    }
    case 'text': {
      if (!node.content) warn(`${label}: text 缺少 content`)
      if (node.content && String(node.content).length > 400) warn(`${label}: 文本过长（${String(node.content).length} 字），可能溢出`)
      break
    }
    case 'custom': {
      if (!node.html && !node.svg) warn(`${label}: custom 需要 html 或 svg`)
      break
    }
    case 'image': {
      if (!node.src) infos.push(`${label}: image 缺少 src，将渲染占位块`)
      break
    }
    default:
      break
  }
}

/**
 * 布局求解后，按真实矩形再检查一次最小尺寸与溢出风险。
 * 返回 [{ id, type, w, h, level, message }]
 */
export function checkRects(resolved) {
  const issues = []
  for (const { node, rect } of resolved) {
    const min = MIN_SIZE[node.type]
    if (min && (rect.w < min[0] || rect.h < min[1])) {
      issues.push({
        id: node.id,
        type: node.type,
        level: 'warn',
        message: `实际尺寸 ${Math.round(rect.w)}×${Math.round(rect.h)} 小于建议最小值 ${min[0]}×${min[1]}，内容可能被截断`,
      })
    }
    if (rect.w < 40 || rect.h < 30) {
      issues.push({
        id: node.id,
        type: node.type,
        level: 'warn',
        message: `实际尺寸 ${Math.round(rect.w)}×${Math.round(rect.h)} 过小`,
      })
    }
  }
  return issues
}
