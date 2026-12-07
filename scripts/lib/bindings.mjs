/**
 * 数据集与绑定。
 *
 * 顶层 datasets 放具名数据：
 *   "datasets": { "sales": { "categories": [...], "series": [...] } }
 *
 * 组件用 bind 引用，避免同一份数据在多个组件里重复抄写：
 *   "bind": "sales"                                 整块合并（目标必须是对象）
 *   "bind": { "categories": "sales.categories" }    逐字段绑定
 *
 * 路径从 datasets 根开始，可写 "sales.series" 或 "datasets.sales.series"，
 * 支持点号与数组下标（"rows[0].value"）。
 *
 * 生效顺序：组件内联字段 → bind 覆盖 → --data.datasets 覆盖数据集 → --data 组件补丁。
 * 绑定路径解析失败一律报错，不回退演示数据。
 */

import { applyDerives } from './derive.mjs'
import { isCityOf, shortProvinceName } from './geo-index.mjs'
import { applyLayoutProfile, flattenWidgets } from './layout.mjs'
import { resolveMapSources } from './map-source.mjs'
import { normalizeProvince } from './map-names.mjs'
import { BIND_FORBIDDEN_FIELDS, WIDGET_KEYS } from './schema.mjs'
import { interpolateBindPath } from './state.mjs'

const FORBIDDEN_SEGMENTS = new Set(['__proto__', 'prototype', 'constructor'])

// 状态矩阵会为每个组合重复 prepareDoc；derive 不依赖状态时复用结果
const DERIVE_CACHE_MAX = 16
const DERIVE_CACHE = new Map()
const STATE_PLACEHOLDER = /\{[A-Za-z_一-龥][\w一-龥]*\}/

/** compute 里的 {字段} 是普通字段引用；只有 filter/source 里的才是状态轴占位。 */
export function deriveCacheStats() {
  return { size: DERIVE_CACHE.size, capacity: DERIVE_CACHE_MAX }
}

function deriveUsesState(derive) {
  if (!derive || typeof derive !== 'object') return false
  for (const node of Object.values(derive)) {
    if (!node || typeof node !== 'object') continue
    if (node.filter !== undefined && STATE_PLACEHOLDER.test(JSON.stringify(node.filter))) return true
    if (typeof node.source === 'string' && STATE_PLACEHOLDER.test(node.source)) return true
  }
  return false
}

function pathError(expr, reason) {
  return { error: `路径 "${expr}" ${reason}` }
}

/** 把 "a.b[0].c" 解析成 ['a','b',0,'c']；语法非法时返回 { error }。 */
export function parsePath(expr) {
  if (typeof expr !== 'string' || !expr.trim()) return pathError(String(expr), '必须是非空字符串')
  const text = expr.trim()
  const parts = []
  let i = 0
  let expectSegment = true

  while (i < text.length) {
    const ch = text[i]
    if (ch === '.') {
      if (expectSegment) return pathError(expr, '有连续或多余的 "."')
      expectSegment = true
      i += 1
      continue
    }
    if (ch === '[') {
      if (expectSegment) return pathError(expr, '不能用下标开头')
      const end = text.indexOf(']', i)
      if (end < 0) return pathError(expr, '缺少 "]"')
      const index = text.slice(i + 1, end)
      if (!/^\d+$/.test(index)) return pathError(expr, '数组下标必须是非负整数')
      parts.push(Number(index))
      i = end + 1
      continue
    }
    if (!expectSegment) return pathError(expr, '缺少 "." 分隔符')
    let j = i
    while (j < text.length && text[j] !== '.' && text[j] !== '[') j += 1
    const segment = text.slice(i, j)
    if (!segment.trim()) return pathError(expr, '有空字段名')
    parts.push(segment)
    i = j
    expectSegment = false
  }

  if (expectSegment || !parts.length) return pathError(expr, '不完整')
  for (const part of parts) {
    if (typeof part === 'string' && FORBIDDEN_SEGMENTS.has(part)) {
      return pathError(expr, `不允许访问 "${part}"`)
    }
  }
  return { parts }
}

/**
 * 从 datasets 根解析路径。
 * @returns {{value: any, error?: string}}
 */
export function resolvePath(datasets, expr) {
  const parsed = parsePath(expr)
  if (parsed.error) return parsed
  let parts = parsed.parts
  if (parts[0] === 'datasets') parts = parts.slice(1)
  if (!parts.length) return pathError(expr, '不能只指向 datasets 本身')
  if (!datasets || typeof datasets !== 'object' || Array.isArray(datasets)) {
    return pathError(expr, '无法解析：spec 中没有 datasets')
  }
  const [name, ...rest] = parts
  if (typeof name !== 'string' || !Object.prototype.hasOwnProperty.call(datasets, name)) {
    return {
      error: `引用的数据集 "${name}" 不存在（已有：${Object.keys(datasets).join(', ') || '无'}）`,
    }
  }

  let value = datasets[name]
  for (let k = 0; k < rest.length; k += 1) {
    const key = rest[k]
    const walked = parts.slice(0, k + 1).join('.')
    if (value === null || value === undefined) {
      return pathError(expr, `在 "${parts.slice(0, k).join('.')}" 处中断（值为 null）`)
    }
    if (typeof key === 'number') {
      if (!Array.isArray(value) || key >= value.length) {
        return pathError(expr, `在 "${walked}" 处越界或不是数组`)
      }
      value = value[key]
      continue
    }
    if (typeof value !== 'object' || Array.isArray(value) || !Object.prototype.hasOwnProperty.call(value, key)) {
      return pathError(expr, `在 "${walked}" 处不存在`)
    }
    value = value[key]
  }
  return { value }
}

/** 把 --data.datasets 合并进 doc.datasets（同名数据集整体替换）。 */
export function mergeDatasets(doc, datasets) {
  if (!datasets || typeof datasets !== 'object' || Array.isArray(datasets)) {
    return { error: '--data 中的 datasets 必须是对象（{ "数据集名": ... }）' }
  }
  // 数据集名会被当作对象键写入；__proto__ 之类会改写原型，直接拒绝
  const bad = Object.keys(datasets).find(name => FORBIDDEN_SEGMENTS.has(name))
  if (bad) return { error: `数据集名 "${bad}" 不合法（不能使用 ${[...FORBIDDEN_SEGMENTS].join(' / ')}）` }
  if (!doc.datasets || typeof doc.datasets !== 'object' || Array.isArray(doc.datasets)) {
    doc.datasets = {}
  }
  for (const [name, value] of Object.entries(datasets)) doc.datasets[name] = value
  return { error: null }
}

/**
 * 地图 regions 跟随下钻轴：树状数据里父轴的聚合段（如 nation）换成当前值（如 广东）。
 * 只在替换后的路径能解析时生效；解析不到（例如数据只有省级、没有地市明细）就保持原路径。
 */
function followDrillPath(path, node, datasets, stateValues, axisByName) {
  if (node?.type !== 'map' || !node.drill || !axisByName || !stateValues) return path
  const axis = axisByName.get(node.drill)
  if (!axis) return path
  const selected = stateValues[axis.name]
  const allKey = axis.allKey ?? axis.default
  if (selected === undefined || selected === null || String(selected) === String(allKey)) return path
  const parts = path.split('.')
  const index = parts.findIndex(part => part === String(allKey))
  if (index < 0) return path
  const candidates = [String(selected), normalizeProvince(String(selected)), shortProvinceName(String(selected))]
  const tried = new Set()
  for (const value of candidates) {
    if (!value || tried.has(value)) continue
    tried.add(value)
    const next = parts.slice()
    next[index] = value
    const expr = next.join('.')
    const resolved = resolvePath(datasets, expr)
    if (resolved.error || !Array.isArray(resolved.value)) continue
    // 只有真的是该省的地市才跟随；数据里写「全省」这类聚合占位时保持全国数据，
    // 地图会退回到全国底图 + 聚焦该省，而不是变成一张没有颜色的空图。
    if (!resolved.value.some(region => isCityOf(region?.name, selected))) continue
    return expr
  }
  return path
}

/**
 * 解析所有组件的 bind。返回新 doc（不修改输入）。
 * @returns {{doc: object, errors: string[], applied: Array<{id?:string, field:string, path:string}>, bound: object[]}}
 */
export function resolveBindings(input, options = {}) {
  const doc = JSON.parse(JSON.stringify(input))
  const errors = []
  const applied = []
  const bound = []
  if (!doc || typeof doc !== 'object' || !doc.layout) {
    return { doc, errors, applied, bound }
  }

  const stateValues = options.stateValues || null
  const axisByName = options.axisByName || null
  const withState = expr => {
    if (!stateValues || !axisByName) return { path: expr, errors: [] }
    return interpolateBindPath(expr, stateValues, axisByName)
  }

  const datasets = doc.datasets
  for (const node of flattenWidgets(doc.layout)) {
    if (!node || typeof node !== 'object' || node.bind === undefined) continue
    const label = node.id || node.type || '组件'
    const bind = node.bind
    let touched = false

    const assign = (field, value, path) => {
      if (!WIDGET_KEYS.has(field)) {
        errors.push(`${label}: bind 目标字段 "${field}" 不是组件字段`)
        return
      }
      if (BIND_FORBIDDEN_FIELDS.has(field)) {
        errors.push(`${label}: 不能通过 bind 设置 "${field}"`)
        return
      }
      node[field] = value
      applied.push({ id: node.id, field, path })
      touched = true
    }

    if (typeof bind === 'string') {
      const interpolated = withState(bind)
      if (interpolated.errors.length) {
        errors.push(`${label}: bind ${interpolated.errors.join('；')}`)
        continue
      }
      const bindPath = interpolated.path
      const resolved = resolvePath(datasets, bindPath)
      if (resolved.error) {
        errors.push(`${label}: bind ${resolved.error}`)
        continue
      }
      if (!resolved.value || typeof resolved.value !== 'object' || Array.isArray(resolved.value)) {
        errors.push(`${label}: bind "${bindPath}" 必须指向对象（整块绑定）`)
        continue
      }
      for (const [field, value] of Object.entries(resolved.value)) {
        assign(field, value, `${bindPath}.${field}`)
      }
    }
    else if (bind && typeof bind === 'object' && !Array.isArray(bind)) {
      for (const [field, path] of Object.entries(bind)) {
        if (!WIDGET_KEYS.has(field)) {
          errors.push(`${label}: bind 目标字段 "${field}" 不是组件字段（可用字段见 references/spec.md）`)
          continue
        }
        if (BIND_FORBIDDEN_FIELDS.has(field)) {
          errors.push(`${label}: 不能通过 bind 设置 "${field}"`)
          continue
        }
        if (typeof path !== 'string') {
          errors.push(`${label}: bind.${field} 必须是路径字符串`)
          continue
        }
        const interpolated = withState(path)
        if (interpolated.errors.length) {
          errors.push(`${label}: bind.${field} ${interpolated.errors.join('；')}`)
          continue
        }
        const bindPath = field === 'regions'
          ? followDrillPath(interpolated.path, node, datasets, stateValues, axisByName)
          : interpolated.path
        const resolved = resolvePath(datasets, bindPath)
        if (resolved.error) {
          errors.push(`${label}: bind.${field} ${resolved.error}`)
          continue
        }
        assign(field, resolved.value, bindPath)
      }
    }
    else {
      errors.push(`${label}: bind 必须是路径字符串或 { 字段: 路径 } 对象`)
    }

    if (touched) bound.push(node)
  }

  return { doc, errors, applied, bound }
}

/** 取出 --data 里的数据集（支持顶层或 widgets/data 包一层）。 */
export function extractDatasets(data) {
  if (!data || typeof data !== 'object') return null
  if (data.datasets && typeof data.datasets === 'object' && !Array.isArray(data.datasets)) return data.datasets
  const inner = data.widgets || data.data
  if (inner && typeof inner === 'object' && inner.datasets && typeof inner.datasets === 'object') {
    return inner.datasets
  }
  return null
}

/** 取出 --data 里的原始记录（顶层数组或 { records: [...] }）。 */
export function extractRecords(data) {
  if (!data) return null
  if (Array.isArray(data)) return data
  if (typeof data !== 'object') return null
  if (Array.isArray(data.records)) return data.records
  return null
}

/** 取出 --data 里的组件补丁 { id: patch }。 */
export function widgetPatchMap(data) {
  if (!data || typeof data !== 'object') return {}
  if (Array.isArray(data)) return {}
  const map = data.widgets || data.data || data
  // 无原型对象：组件 id 来自外部 JSON，__proto__ 之类不能改写 map 的原型
  const out = Object.create(null)
  for (const [id, patch] of Object.entries(map)) {
    if (id === 'widgets' || id === 'data' || id === 'datasets') continue
    if (FORBIDDEN_SEGMENTS.has(id)) continue
    if (patch && typeof patch === 'object' && !Array.isArray(patch)) out[id] = patch
  }
  return out
}

/**
 * 应用 --data 组件补丁（必须晚于 bind 解析，保证补丁优先级最高）。
 * @returns {{doc: object, applied: number, appliedIds: string[], unknown: string[], unknownFields: Array, forbiddenFields: Array}}
 */
export function applyWidgetPatches(doc, data) {
  const patchMap = widgetPatchMap(data)
  const byId = new Map(flattenWidgets(doc?.layout).map(w => [w.id, w]))
  const unknown = []
  const unknownFields = []
  const forbiddenFields = []
  const appliedIds = []

  for (const [id, patch] of Object.entries(patchMap)) {
    const widget = byId.get(id)
    if (!widget) {
      unknown.push(id)
      continue
    }
    for (const [field, value] of Object.entries(patch)) {
      if (field === 'bind') {
        forbiddenFields.push({ id, field })
        continue
      }
      if (!WIDGET_KEYS.has(field)) {
        unknownFields.push({ id, field })
        continue
      }
      widget[field] = value
    }
    appliedIds.push(id)
  }

  return { doc, applied: appliedIds.length, appliedIds, unknown, unknownFields, forbiddenFields }
}

/**
 * 合并数据集、执行 derive、解析绑定，返回可供校验/渲染的工作副本。
 *
 * 顺序：--data.datasets → --data.records → derive（读 records/datasets）→ bind。
 * derive 写在 bind 之前，派生数据集才能被组件直接引用。
 */
export function prepareDoc(spec, data = null, options = {}) {
  const doc = applyLayoutProfile(JSON.parse(JSON.stringify(spec)))
  const errors = []
  const warnings = []
  const datasets = extractDatasets(data)
  if (datasets) {
    const merged = mergeDatasets(doc, datasets)
    if (merged.error) errors.push(merged.error)
  }
  const records = extractRecords(data)
  if (records) {
    if (!doc.datasets || typeof doc.datasets !== 'object' || Array.isArray(doc.datasets)) doc.datasets = {}
    doc.datasets.records = records
  }
  // --data.datasets 是显式覆盖：同名派生数据集以数据文件为准
  const overrides = datasets ? new Set(Object.keys(datasets)) : new Set()
  // derive.filter 可写 {轴名}，在有状态构建时按当前状态值过滤（allKey 表示不过滤）
  let derived
  const deriveText = doc.derive ? JSON.stringify(doc.derive) : ''
  const cacheable = deriveText && !deriveUsesState(doc.derive)
  const signature = cacheable
    ? `${deriveText}\n${JSON.stringify(doc.datasets || {})}`
    : null
  const cached = signature ? DERIVE_CACHE.get(signature) : null
  if (cached) {
    if (!doc.datasets || typeof doc.datasets !== 'object' || Array.isArray(doc.datasets)) doc.datasets = {}
    // 派生数据集在渲染阶段只读，跨状态共享引用，避免每个组合再深拷贝一遍
    Object.assign(doc.datasets, cached.added)
    errors.push(...cached.errors)
    warnings.push(...cached.warnings)
    derived = cached.result
  }
  else {
    const beforeKeys = new Set(Object.keys(doc.datasets || {}))
    const deriveErrors = []
    const deriveWarnings = []
    derived = applyDerives(doc, {
      errors: deriveErrors,
      warnings: deriveWarnings,
      overrides,
      stateValues: options.stateValues,
      axisByName: options.axisByName,
    })
    errors.push(...deriveErrors)
    warnings.push(...deriveWarnings)
    if (signature) {
      const added = {}
      for (const [key, value] of Object.entries(doc.datasets || {})) {
        if (!beforeKeys.has(key)) added[key] = value
      }
      if (DERIVE_CACHE.size >= DERIVE_CACHE_MAX) {
        DERIVE_CACHE.delete(DERIVE_CACHE.keys().next().value)
      }
      DERIVE_CACHE.set(signature, {
        added,
        result: derived,
        errors: deriveErrors,
        warnings: deriveWarnings,
      })
    }
  }
  // 地图 source 字段映射：读 datasets/records，把行展开成 points / heatmap / regions
  const mapSources = resolveMapSources(doc)
  errors.push(...mapSources.errors)
  warnings.push(...mapSources.warnings)
  const bound = resolveBindings(doc, {
    stateValues: options.stateValues,
    axisByName: options.axisByName,
  })
  return {
    doc: bound.doc,
    errors: [...errors, ...bound.errors],
    warnings,
    applied: bound.applied,
    bound: bound.bound,
    derived,
  }
}
