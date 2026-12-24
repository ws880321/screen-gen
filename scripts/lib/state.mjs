/**
 * 交互状态矩阵。
 *
 * spec.state 声明若干正交轴（系统、周期、下钻范围）与若干场景覆盖：
 *
 *   "state": {
 *     "axes": {
 *       "system": { "control": "segment", "default": "employee", "options": [...] },
 *       "period": { "control": "segment", "options": [...] },
 *       "province": { "control": "drill", "options": [...] }
 *     },
 *     "scenes": [{ "when": { "system": "maas" }, "widgets": { "k1": {...} } }]
 *   }
 *
 * 构建期把轴做笛卡尔积，每个组合合并出一份完整 doc 再渲染；
 * 运行时只按状态键应用文本 / 主题 / 组件 HTML / 图表补丁。
 */

import { allProvinces, citiesOf, provinceEntry } from './geo-index.mjs'
import { FX_LEVELS } from './effects.mjs'
import { flattenWidgets } from './layout.mjs'
import { normalizeProvince } from './map-names.mjs'
import { THEME_ID_ALIASES, isKnownTheme } from './themes.mjs'
import { normalizeI18nConfig, resolveI18nDoc, i18nLocaleFromValues, resolveI18nText, isI18nText } from './i18n.mjs'

const FORBIDDEN_NAMES = new Set(['__proto__', 'prototype', 'constructor'])
const AXIS_CONTROLS = new Set(['segment', 'drill', 'chart'])
const AXIS_KEYS = new Set([
  'control', 'label', 'default', 'backLabel', 'options',
  'parent', 'fromGeo', 'provinces', 'cities', 'allKey', 'resetDrill', 'nav', 'tabsStyle', 'appliesTo',
])
const OVERRIDE_KEYS = new Set([
  'value', 'label', 'theme', 'fx', 'title', 'subtitle', 'footer', 'footerRight',
  'hud', 'datasets', 'widgets', 'focus', 'layout', 'dataStatus', 'hint', 'icon', 'id', 'when', 'breadcrumb',
])
const MAX_STATES = 2048
const WARN_STATES = 200

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

export function stateValueKey(value) {
  return String(value)
}

export function stateKey(axisNames, values) {
  return axisNames
    .map(name => `${name}=${encodeURIComponent(stateValueKey(values[name]))}`)
    .join('&')
}

export function defaultValues(axes) {
  const values = {}
  for (const axis of axes) values[axis.name] = axis.default
  return values
}

/**
 * 轴组合展开。
 *
 * 普通轴做笛卡尔积；带 parent 的轴按父值查 optionsByParent（树状展开），
 * 不再和父轴做全量积。例如「省 → 市」只生成 全国+全部、省A+全部、省A+市1……
 */
/** 轴当前是否适用于该组合：appliesTo: { page: ["p2"] } 表示仅在 page=p2 时展开选项 */
export function axisAppliesToCombo(axis, combo) {
  if (!axis?.appliesTo || !Object.keys(axis.appliesTo).length) return true
  for (const [dep, allowed] of Object.entries(axis.appliesTo)) {
    const current = combo ? combo[dep] : undefined
    if (current === undefined) return false
    if (!allowed.map(stateValueKey).includes(stateValueKey(current))) return false
  }
  return true
}

function orderAxesForCombos(axes) {
  const base = axes.slice().sort((a, b) => (a.depth || 0) - (b.depth || 0))
  const byName = new Map(base.map(axis => [axis.name, axis]))
  const out = []
  const placed = new Set()
  while (out.length < base.length) {
    let progressed = false
    for (const axis of base) {
      if (placed.has(axis.name)) continue
      const deps = []
      if (axis.parent && byName.has(axis.parent)) deps.push(axis.parent)
      for (const dep of Object.keys(axis.appliesTo || {})) if (byName.has(dep)) deps.push(dep)
      if (deps.every(dep => placed.has(dep))) {
        out.push(axis)
        placed.add(axis.name)
        progressed = true
      }
    }
    if (!progressed) {
      // 循环 appliesTo 依赖：保持声明顺序补齐，剩余轴在 buildCombos 中按默认值处理
      for (const axis of base) if (!placed.has(axis.name)) { out.push(axis); placed.add(axis.name) }
    }
  }
  return out
}

export function buildCombos(axes) {
  let combos = [{}]
  const ordered = orderAxesForCombos(axes)
  for (const axis of ordered) {
    const next = []
    const defaultOption = axis.options.find(option => stateValueKey(option.value) === stateValueKey(axis.default)) || axis.options[0]
    for (const combo of combos) {
      const active = axisAppliesToCombo(axis, combo)
      let list
      if (!active) list = defaultOption ? [defaultOption] : []
      else if (axis.parent) list = axis.optionsByParent?.get(stateValueKey(combo[axis.parent])) || []
      else list = axis.options
      for (const option of list) {
        next.push({ ...combo, [axis.name]: option.value })
      }
    }
    combos = next
  }
  return combos
}

function normalizeAppliesTo(raw, axisName, errors) {
  if (raw === undefined || raw === null) return null
  if (!isPlainObject(raw)) {
    errors.push(`state.axes.${axisName}.appliesTo 必须是对象：{ 依赖轴: 取值 | [取值...] }`)
    return null
  }
  const out = {}
  for (const [dep, value] of Object.entries(raw)) {
    if (FORBIDDEN_NAMES.has(dep)) {
      errors.push(`state.axes.${axisName}.appliesTo 的依赖轴 "${dep}" 不合法`)
      continue
    }
    if (dep === axisName) {
      errors.push(`state.axes.${axisName}.appliesTo 不能引用自身`)
      continue
    }
    const list = Array.isArray(value) ? value : [value]
    if (!list.length || list.some(item => item === null || item === undefined || (typeof item !== 'string' && typeof item !== 'number' && typeof item !== 'boolean'))) {
      errors.push(`state.axes.${axisName}.appliesTo.${dep} 必须是取值或取值数组`)
      continue
    }
    out[dep] = list.map(stateValueKey)
  }
  return Object.keys(out).length ? out : null
}

function normalizeOption(raw, axisName, index, errors, i18n = null) {
  if (typeof raw === 'string' || typeof raw === 'number') {
    return { value: raw, label: String(raw) }
  }
  if (!isPlainObject(raw)) {
    errors.push(`state.axes.${axisName}.options[${index}] 必须是字符串、数字或对象`)
    return null
  }
  if (raw.value === undefined || raw.value === null || raw.value === '') {
    errors.push(`state.axes.${axisName}.options[${index}] 缺少 value`)
    return null
  }
  for (const key of Object.keys(raw)) {
    if (!OVERRIDE_KEYS.has(key)) {
      errors.push(`state.axes.${axisName}.options[${index}] 不支持字段 "${key}"`)
    }
  }
  const rawLabel = raw.label
  const label = isI18nText(rawLabel, i18n)
    ? resolveI18nText(rawLabel, i18n, i18n.defaultLocale)
    : (rawLabel || String(raw.value))
  return { ...raw, label }
}

function checkTheme(value, label, errors) {
  if (value === undefined) return
  if (typeof value === 'string') {
    if (!isKnownTheme(value)) {
      errors.push(`${label}: 未知主题 "${value}"，可选：${THEME_ID_ALIASES.join(', ')}`)
    }
    return
  }
  if (!isPlainObject(value)) errors.push(`${label}: theme 必须是主题 id 或对象`)
}

function checkWidgetOverrides(widgets, ids, label, errors) {
  if (widgets === undefined) return
  if (!isPlainObject(widgets)) {
    errors.push(`${label}.widgets 必须是对象：{ "组件id": { 字段: 值 } }`)
    return
  }
  for (const [id, patch] of Object.entries(widgets)) {
    if (FORBIDDEN_NAMES.has(id)) {
      errors.push(`${label}.widgets 的组件 id "${id}" 不合法`)
      continue
    }
    if (!ids.has(id)) {
      errors.push(`${label}.widgets 引用了不存在的组件 id "${id}"`)
      continue
    }
    if (!isPlainObject(patch)) {
      errors.push(`${label}.widgets.${id} 必须是对象`)
    }
  }
}

function checkOverrideShape(override, label, ids, errors) {
  checkTheme(override.theme, label, errors)
  if (override.fx !== undefined && !FX_LEVELS.includes(override.fx)) {
    errors.push(`${label}.fx 必须是 ${FX_LEVELS.join(' / ')}`)
  }
  if (override.layout !== undefined && !isPlainObject(override.layout)) {
    errors.push(`${label}.layout 必须是布局对象（同 layout 字段结构）`)
  }
  if (override.hud !== undefined && !isPlainObject(override.hud)) {
    errors.push(`${label}.hud 必须是对象`)
  }
  if (override.datasets !== undefined && !isPlainObject(override.datasets)) {
    errors.push(`${label}.datasets 必须是对象`)
  }
  if (override.dataStatus !== undefined && !isPlainObject(override.dataStatus)) {
    errors.push(`${label}.dataStatus 必须是对象（{ asOf, version, versionLabel, sources }）`)
  }
  if (override.breadcrumb !== undefined
    && typeof override.breadcrumb !== 'string'
    && !(Array.isArray(override.breadcrumb) && override.breadcrumb.every(item => typeof item === 'string'))) {
    errors.push(`${label}.breadcrumb 必须是字符串或字符串数组`)
  }
  checkWidgetOverrides(override.widgets, ids, label, errors)
  if (override.focus !== undefined) {
    if (!isPlainObject(override.focus)) errors.push(`${label}.focus 必须是对象`)
    else {
      if (override.focus.center !== undefined) {
        const center = override.focus.center
        if (!Array.isArray(center) || center.length !== 2 || center.some(n => !Number.isFinite(n))) {
          errors.push(`${label}.focus.center 必须是 [经度, 纬度]`)
        }
      }
      if (override.focus.zoom !== undefined && !Number.isFinite(override.focus.zoom)) {
        errors.push(`${label}.focus.zoom 必须是数字`)
      }
    }
  }
}

function normalizeCityWhitelist(raw, axisName, errors) {
  if (raw === undefined) return null
  if (Array.isArray(raw)) {
    return raw.map(item => String(item).trim()).filter(Boolean)
  }
  if (raw && typeof raw === 'object') {
    const out = {}
    for (const [province, list] of Object.entries(raw)) {
      if (!Array.isArray(list)) {
        errors.push(`state.axes.${axisName}.cities.${province} 必须是城市数组`)
        continue
      }
      out[province] = list.map(item => String(item).trim()).filter(Boolean)
    }
    return out
  }
  errors.push(`state.axes.${axisName}.cities 必须是数组或 { 省: [城市] } 对象`)
  return null
}

function normalizeWhitelist(raw, axisName, errors) {
  if (raw === undefined) return null
  if (!Array.isArray(raw)) {
    errors.push(`state.axes.${axisName}.provinces 必须是省份数组`)
    return null
  }
  const out = []
  for (const item of raw) {
    const entry = provinceEntry(item)
    if (!entry) {
      errors.push(`state.axes.${axisName}.provinces: 未知省份 "${item}"（不会下钻到城市）`)
      continue
    }
    if (!out.includes(entry.name)) out.push(entry.name)
  }
  return out.length ? out : null
}

function cityOption(value) {
  return { value: String(value), label: String(value) }
}

function shortProvinceOf(value) {
  const entry = provinceEntry(value)
  return entry?.name || null
}

function dedupeOptions(list, allKey) {
  const seen = new Set()
  const out = []
  if (allKey !== undefined && allKey !== null) {
    const first = list.find(option => stateValueKey(option.value) === stateValueKey(allKey))
    if (first) {
      out.push(first)
      seen.add(stateValueKey(first.value))
    }
  }
  for (const option of list) {
    const key = stateValueKey(option.value)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(option)
  }
  return out
}

function unionOptions(optionsByParent) {
  const seen = new Set()
  const out = []
  for (const list of optionsByParent.values()) {
    for (const option of list) {
      const key = stateValueKey(option.value)
      if (seen.has(key)) continue
      seen.add(key)
      out.push(option)
    }
  }
  return out
}

function axisDepth(axis, byName, seen = new Set()) {
  if (!axis.parent || seen.has(axis.name)) return axis.control === 'drill' ? 1 : 0
  seen.add(axis.name)
  const parent = byName.get(axis.parent)
  if (!parent) return 1
  return Math.max(axisDepth(parent, byName, seen) + 1, 1)
}

function optionPools(axis, context) {
  if (!axis.parent) return [axis.options]
  const parentValue = context?.[axis.parent]
  if (parentValue !== undefined && axis.optionsByParent?.has(stateValueKey(parentValue))) {
    return [axis.optionsByParent.get(stateValueKey(parentValue))]
  }
  return [...(axis.optionsByParent?.values() || [])]
}

/** 把 scene.when 的写法（简称/全称/标签）归一成轴里的规范值；找不到返回 null */
function canonicalAxisValue(axis, raw, context) {
  const rawKey = stateValueKey(raw)
  const full = normalizeProvince(raw)
  for (const pool of optionPools(axis, context)) {
    const hit = pool.find(option => stateValueKey(option.value) === rawKey
      || (option.full && stateValueKey(option.full) === rawKey)
      || stateValueKey(option.label) === rawKey)
    if (hit) return hit.value
  }
  for (const pool of optionPools(axis, context)) {
    const hit = pool.find(option => normalizeProvince(option.value) === full
      || (option.full && normalizeProvince(option.full) === full))
    if (hit) return hit.value
  }
  return null
}

/**
 * 解析并校验 state 声明。
 * @returns {{present:boolean, axes:Array, scenes:Array, defaults:object, combos:Array, errors:string[], warnings:string[], drillAxis:object|null, drillAxes:Array, axisByName:Map<string,object>}}
 */
export function analyzeState(spec) {
  const errors = []
  const warnings = []
  const raw = spec?.state
  const i18n = normalizeI18nConfig(spec)
  const ids = new Set(flattenWidgets(spec?.layout).map(w => w.id).filter(Boolean))
  // 状态可以整块换布局；覆盖布局里的组件 id 同样要能作为 widgets 补丁的目标
  const collectLayoutIds = (entry) => {
    if (!isPlainObject(entry) || !isPlainObject(entry.layout)) return
    for (const widget of flattenWidgets(entry.layout)) {
      if (widget?.id) ids.add(widget.id)
    }
  }
  if (isPlainObject(raw)) {
    for (const axisRaw of Object.values(raw.axes || {})) {
      if (isPlainObject(axisRaw) && Array.isArray(axisRaw.options)) axisRaw.options.forEach(collectLayoutIds)
    }
    if (Array.isArray(raw.scenes)) raw.scenes.forEach(collectLayoutIds)
  }
  const empty = {
    present: !!raw,
    axes: [],
    scenes: [],
    defaults: {},
    combos: [],
    errors,
    warnings,
    drillAxis: null,
    axisByName: new Map(),
  }
  if (raw === undefined || raw === null) return empty
  if (!isPlainObject(raw)) {
    errors.push('state 必须是对象：{ axes, scenes }')
    return empty
  }
  for (const key of Object.keys(raw)) {
    if (key !== 'axes' && key !== 'scenes') errors.push(`state 不支持字段 "${key}"（可用：axes / scenes）`)
  }
  if (raw.axes !== undefined && !isPlainObject(raw.axes)) {
    errors.push('state.axes 必须是对象：{ "轴名": { options: [...] } }')
    return empty
  }

  const axes = []
  const axisByName = new Map()
  for (const [name, axisRaw] of Object.entries(raw.axes || {})) {
    if (FORBIDDEN_NAMES.has(name)) {
      errors.push(`state.axes 的轴名 "${name}" 不合法`)
      continue
    }
    if (!isPlainObject(axisRaw)) {
      errors.push(`state.axes.${name} 必须是对象`)
      continue
    }
    for (const key of Object.keys(axisRaw)) {
      if (!AXIS_KEYS.has(key)) errors.push(`state.axes.${name} 不支持字段 "${key}"`)
    }
    const control = axisRaw.control || 'segment'
    if (!AXIS_CONTROLS.has(control)) {
      errors.push(`state.axes.${name}.control 只能是 segment / drill / chart`)
    }
    if (axisRaw.parent !== undefined && (typeof axisRaw.parent !== 'string' || !axisRaw.parent)) {
      errors.push(`state.axes.${name}.parent 必须指向另一个 drill 轴的轴名`)
    }
    if (axisRaw.allKey !== undefined && typeof axisRaw.allKey !== 'string' && typeof axisRaw.allKey !== 'number') {
      errors.push(`state.axes.${name}.allKey 必须是字符串或数字`)
    }
    if (axisRaw.resetDrill !== undefined && typeof axisRaw.resetDrill !== 'boolean') {
      errors.push(`state.axes.${name}.resetDrill 必须是布尔值`)
    }
    if (axisRaw.provinces !== undefined && !Array.isArray(axisRaw.provinces)) {
      errors.push(`state.axes.${name}.provinces 必须是省份数组`)
    }
    const parent = typeof axisRaw.parent === 'string' && axisRaw.parent ? axisRaw.parent : null
    if (axisRaw.cities !== undefined && !parent) {
      errors.push(`state.axes.${name}.cities 只能用于带 parent 的地市轴`)
    }
    const axisLabel = isI18nText(axisRaw.label, i18n)
      ? resolveI18nText(axisRaw.label, i18n, i18n.defaultLocale)
      : (axisRaw.label || name)
    const rawBackLabel = axisRaw.backLabel
    const axisBackLabel = isI18nText(rawBackLabel, i18n)
      ? resolveI18nText(rawBackLabel, i18n, i18n.defaultLocale)
      : rawBackLabel
    const axis = {
      name,
      label: axisLabel,
      control: AXIS_CONTROLS.has(control) ? control : 'segment',
      nav: ['left', 'center', 'right', 'bottom'].includes(axisRaw.nav) ? axisRaw.nav : null,
      tabsStyle: ['pill', 'bevel', 'underline', 'chip'].includes(axisRaw.tabsStyle) ? axisRaw.tabsStyle : null,
      parent,
      allKey: axisRaw.allKey === undefined || axisRaw.allKey === null ? null : axisRaw.allKey,
      fromGeo: axisRaw.fromGeo === true,
      provinces: normalizeWhitelist(axisRaw.provinces, name, errors),
      cities: normalizeCityWhitelist(axisRaw.cities, name, errors),
      default: axisRaw.default,
      backLabel: axisBackLabel || (parent ? '返回省级' : '返回全国'),
      resetDrill: axisRaw.resetDrill !== false,
      appliesTo: normalizeAppliesTo(axisRaw.appliesTo, name, errors),
      options: [],
      explicitOptions: false,
      depth: 0,
      optionsByParent: null,
    }
    if (axisRaw.options !== undefined) {
      if (!Array.isArray(axisRaw.options) || !axisRaw.options.length) {
        errors.push(`state.axes.${name}.options 至少需要一个选项`)
      }
      else {
        if (axisRaw.options.length > 64) errors.push(`state.axes.${name}.options 超过 64 项`)
        axis.explicitOptions = true
        axis.options = axisRaw.options
          .map((option, index) => normalizeOption(option, name, index, errors, i18n))
          .filter(Boolean)
        const seen = new Set()
        for (const option of axis.options) {
          const key = stateValueKey(option.value)
          if (seen.has(key)) errors.push(`state.axes.${name} 的选项值重复："${key}"`)
          seen.add(key)
          checkOverrideShape(option, `state.axes.${name}.options["${key}"]`, ids, errors)
        }
      }
    }
    axes.push(axis)
    axisByName.set(name, axis)
  }

  // 父轴 → 子轴；用来把子轴的省份白名单上收到父轴选项，以及计算层级
  const childrenByParent = new Map()
  for (const axis of axes) {
    if (!axis.parent) continue
    if (!childrenByParent.has(axis.parent)) childrenByParent.set(axis.parent, [])
    childrenByParent.get(axis.parent).push(axis)
  }

  // 先算层级，再按深浅生成选项：子轴依赖父轴已生成的 options
  for (const axis of axes) axis.depth = axisDepth(axis, axisByName)
  const byDepthInit = axes.slice().sort((a, b) => a.depth - b.depth)
  for (const axis of byDepthInit) {
    if (axis.parent) {
      const parent = axisByName.get(axis.parent)
      if (!parent) {
        errors.push(`state.axes.${axis.name}.parent 引用了不存在的轴 "${axis.parent}"`)
        continue
      }
      if (parent.control !== 'drill') {
        errors.push(`state.axes.${axis.name}.parent "${axis.parent}" 必须是 drill 轴`)
      }
      if (axis.explicitOptions) {
        errors.push(`state.axes.${axis.name} 带 parent，请删掉 options：选项由父轴与地市边界自动生成`)
        continue
      }
      if (axis.control !== 'drill') {
        errors.push(`state.axes.${axis.name} 带 parent 时必须声明 control:"drill"`)
        continue
      }
      if (axis.allKey === null) axis.allKey = '全部'
      axis.optionsByParent = new Map()
      const allKey = stateValueKey(axis.allKey)
      for (const parentOption of parent.options) {
        const parentKey = stateValueKey(parentOption.value)
        if (stateValueKey(parent.allKey) === parentKey) {
          axis.optionsByParent.set(parentKey, [cityOption(axis.allKey)])
          continue
        }
        const province = shortProvinceOf(parentOption.value)
        if (!province) {
          axis.optionsByParent.set(parentKey, [cityOption(axis.allKey)])
          continue
        }
        const expand = !axis.provinces || axis.provinces.includes(province)
        const list = [cityOption(axis.allKey)]
        if (expand) {
          const whitelist = axis.cities
          const allowed = !whitelist
            ? null
            : new Set(Array.isArray(whitelist)
              ? whitelist
              : (whitelist[province] || whitelist[parentOption.value] || []))
          for (const city of citiesOf(province)) {
            if (allowed && !allowed.has(city.short) && !allowed.has(city.name)) continue
            list.push({ value: city.short, label: city.short, full: city.name })
          }
        }
        axis.optionsByParent.set(parentKey, dedupeOptions(list, allKey))
      }
      axis.options = unionOptions(axis.optionsByParent)
    }
    else if (axis.control === 'drill' && !axis.explicitOptions) {
      // 顶层 drill 轴自动从内置地市边界取省份；子轴写了 provinces 时按白名单收窄
      const allowed = new Set()
      for (const child of childrenByParent.get(axis.name) || []) {
        for (const province of child.provinces || []) allowed.add(province)
      }
      const pool = allowed.size
        ? [...allowed]
        : allProvinces().map(entry => entry.name)
      if (!pool.length) {
        errors.push(`state.axes.${axis.name}: 找不到内置地市边界（assets/provinces），请先构建或显式声明 options`)
        continue
      }
      const list = []
      if (axis.allKey !== null) list.push({ value: String(axis.allKey), label: String(axis.allKey) })
      for (const province of pool) {
        const entry = provinceEntry(province)
        list.push({
          value: province,
          label: province,
          full: entry?.full || normalizeProvince(province),
        })
      }
      axis.options = dedupeOptions(list)
    }
    else if (axis.control !== 'drill' && !axis.explicitOptions) {
      errors.push(`state.axes.${axis.name}.options 至少需要一个选项`)
    }
  }

  // 默认值也按深度从浅到深处理，父轴的 default 修正后才能校验子轴
  for (const axis of byDepthInit) {
    if (!axis.options.length) continue
    let fallback = axis.default
    let pool = axis.options
    if (axis.parent) {
      const parent = axisByName.get(axis.parent)
      const parentValue = parent?.default
      pool = axis.optionsByParent?.get(stateValueKey(parentValue)) || []
    }
    if (fallback === undefined || fallback === null) {
      fallback = pool[0]?.value
    }
    if (!pool.some(option => stateValueKey(option.value) === stateValueKey(fallback))) {
      errors.push(`state.axes.${axis.name}.default "${fallback}" 不在当前可选值中`)
      fallback = pool[0]?.value
    }
    axis.default = fallback
  }

  // appliesTo 引用的轴与取值必须存在（按 stateValueKey 归一）
  for (const axis of axes) {
    if (!axis.appliesTo) continue
    for (const [dep, values] of Object.entries(axis.appliesTo)) {
      const target = axisByName.get(dep)
      if (!target) {
        errors.push(`state.axes.${axis.name}.appliesTo 引用了不存在的轴 "${dep}"`)
        continue
      }
      const available = new Set((target.options || []).map(option => stateValueKey(option.value)))
      const unknown = values.filter(value => !available.has(String(value)))
      if (unknown.length) {
        errors.push(`state.axes.${axis.name}.appliesTo.${dep} 的值 "${unknown.join(', ')}" 不在轴 "${dep}" 的选项里`)
      }
    }
  }

  const drillAxes = axes.filter(axis => axis.control === 'drill')
  const rootDrill = drillAxes.filter(axis => !axis.parent)
  if (rootDrill.length > 1) {
    errors.push('state.axes 只支持一个顶层 drill 轴；多级下钻请用 parent 串联')
  }

  const scenes = []
  if (raw.scenes !== undefined) {
    if (!Array.isArray(raw.scenes)) {
      errors.push('state.scenes 必须是数组')
    }
    else {
      raw.scenes.forEach((scene, index) => {
        const label = scene?.id || `state.scenes[${index}]`
        if (!isPlainObject(scene)) {
          errors.push(`${label} 必须是对象`)
          return
        }
        for (const key of Object.keys(scene)) {
          if (!OVERRIDE_KEYS.has(key)) errors.push(`${label} 不支持字段 "${key}"`)
        }
        if (!isPlainObject(scene.when) || !Object.keys(scene.when).length) {
          errors.push(`${label}.when 至少需要一个条件`)
          return
        }
        for (const [axisName, value] of Object.entries(scene.when)) {
          const axis = axisByName.get(axisName)
          if (!axis) {
            errors.push(`${label}.when 引用了不存在的轴 "${axisName}"`)
            continue
          }
          if (String(value) === '*') continue
          const canonical = canonicalAxisValue(axis, value, scene.when)
          if (canonical === null) {
            errors.push(`${label}.when.${axisName} 的值 "${value}" 不在选项里`)
            continue
          }
          // 场景里可能写全称（广州市），匹配时统一用轴里的简称
          scene.when[axisName] = canonical
        }
        checkOverrideShape(scene, label, ids, errors)
        scenes.push(scene)
      })
    }
  }

  if (!axes.length) errors.push('state 至少需要一个轴')

  // 组件上的 drill 必须指向真实存在的 drill 轴；状态覆盖里改的 drill 也要查
  const axisMap = new Map(axes.map(axis => [axis.name, axis]))
  const checkDrill = (widget, label) => {
    if (!widget || (widget.drill === undefined && widget.rowDrill === undefined)) return
    if (widget.drill !== undefined) {
      if (typeof widget.drill !== 'string' || !axisMap.has(widget.drill)) {
        errors.push(`${label}: drill 引用了不存在的状态轴 "${widget.drill}"`)
      }
      else if (axisMap.get(widget.drill).control !== 'drill') {
        errors.push(`${label}: drill 轴 "${widget.drill}" 必须声明 control:"drill"`)
      }
    }
    if (widget.rowDrill !== undefined) {
      const axisName = typeof widget.rowDrill === 'string' ? widget.rowDrill : widget.rowDrill?.axis
      if (!axisName || !axisMap.has(axisName)) {
        errors.push(`${label}: rowDrill 引用了不存在的状态轴 "${axisName || ''}"`)
      }
      else if (!['drill', 'segment'].includes(axisMap.get(axisName).control)) {
        errors.push(`${label}: rowDrill 轴 "${axisName}" 必须是 drill 或 segment 轴`)
      }
    }
  }
  // 图表点击轴：只有 chart 组件能通过 stateAxis 响应类目点击
  const checkChartAxis = (widget, label) => {
    if (!widget || widget.stateAxis === undefined) return
    if (typeof widget.stateAxis !== 'string' || !axisMap.has(widget.stateAxis)) {
      errors.push(`${label}: stateAxis 引用了不存在的状态轴 "${widget.stateAxis}"`)
      return
    }
    if (widget.type !== 'chart') {
      errors.push(`${label}: 只有 chart 组件可以使用 stateAxis`)
    }
    if (axisMap.get(widget.stateAxis).control !== 'chart') {
      errors.push(`${label}: stateAxis 轴 "${widget.stateAxis}" 必须声明 control:"chart"`)
    }
  }
  const checkPanelControls = (widget, label) => {
    const tabs = Array.isArray(widget.panelTabs)
      ? widget.panelTabs
      : (['chart', 'media'].includes(widget.type) && Array.isArray(widget.tabs) ? widget.tabs : [])
    tabs.forEach((item, i) => {
      if (!item || typeof item !== 'object') {
        errors.push(`${label}: panelTabs[${i}] 必须是对象`)
        return
      }
      if (!item.label) errors.push(`${label}: panelTabs[${i}] 缺少 label`)
      const axis = axisMap.get(item.axis)
      if (!axis) {
        errors.push(`${label}: panelTabs[${i}] 引用了不存在的状态轴 "${item.axis}"`)
        return
      }
      if (axis.control !== 'segment') {
        errors.push(`${label}: panelTabs[${i}] 轴 "${item.axis}" 必须是 segment 轴`)
      }
      const hit = (axis.options || []).some(option => String(option.value) === String(item.value))
      if (!hit) errors.push(`${label}: panelTabs[${i}] 的值 "${item.value}" 不在状态轴 "${item.axis}" 的选项内`)
    })
    const control = widget.panelControl
    if (control !== undefined) {
      if (!control || typeof control !== 'object' || Array.isArray(control)) {
        errors.push(`${label}: panelControl 必须是对象`)
        return
      }
      if (control.type !== undefined && control.type !== 'select') {
        errors.push(`${label}: panelControl.type 目前只支持 "select"`)
      }
      const axis = axisMap.get(control.axis)
      if (!axis) {
        errors.push(`${label}: panelControl 引用了不存在的状态轴 "${control.axis}"`)
        return
      }
      if (axis.control !== 'segment') {
        errors.push(`${label}: panelControl 轴 "${control.axis}" 必须是 segment 轴`)
      }
    }
  }
  const checkWidgetBindings = (widget, label) => {
    checkDrill(widget, label)
    checkChartAxis(widget, label)
    checkPanelControls(widget, label)
  }
  const mainWidgets = flattenWidgets(spec.layout)
  const responderWidgets = [...mainWidgets]
  for (const axis of axes) {
    for (const option of axis.options) {
      if (isPlainObject(option.layout)) responderWidgets.push(...flattenWidgets(option.layout))
    }
  }
  for (const widget of mainWidgets) {
    checkWidgetBindings(widget, widget.id || `${widget.type || '组件'}`)
  }
  // 声明了 chart 轴却没有组件响应点击时提示，避免轴只能被 hash/代码手动切换。
  // 响应组件可能只存在于某个状态页布局里，所以主布局 + 所有状态布局一起找。
  for (const axis of axes) {
    if (axis.control !== 'chart') continue
    if (!responderWidgets.some(widget => widget.stateAxis === axis.name)) {
      warnings.push(`state.axes.${axis.name}: control:"chart" 没有组件通过 stateAxis 响应点击`)
    }
  }
  for (const axis of axes) {
    for (const option of axis.options) {
      const label = `state.axes.${axis.name}.options["${option.value}"]`
      if (isPlainObject(option.layout)) {
        for (const widget of flattenWidgets(option.layout)) {
          checkWidgetBindings(widget, `${label}.layout.${widget.id || widget.type || '组件'}`)
        }
      }
      if (!isPlainObject(option.widgets)) continue
      for (const [id, patch] of Object.entries(option.widgets)) {
        checkWidgetBindings(patch, `${label}.widgets.${id}`)
      }
    }
  }
  for (const scene of scenes) {
    if (isPlainObject(scene.layout)) {
      for (const widget of flattenWidgets(scene.layout)) {
        checkWidgetBindings(widget, `${scene.id || 'scene'}.layout.${widget.id || widget.type || '组件'}`)
      }
    }
    if (!isPlainObject(scene.widgets)) continue
    for (const [id, patch] of Object.entries(scene.widgets)) {
      checkWidgetBindings(patch, `${scene.id || 'scene'}.widgets.${id}`)
    }
  }

  const combos = axes.length ? buildCombos(axes) : []
  if (combos.length > MAX_STATES) {
    errors.push(`state 组合数 ${combos.length} 超过上限 ${MAX_STATES}（减少轴或选项）`)
  }
  else if (combos.length > WARN_STATES) {
    warnings.push(`state 组合数 ${combos.length} 较多，产物会明显变大（建议 ≤ ${WARN_STATES}）`)
  }

  const sortedDrill = drillAxes.slice().sort((a, b) => a.depth - b.depth)
  return {
    present: true,
    axes,
    scenes,
    defaults: defaultValues(axes),
    combos,
    errors,
    warnings,
    drillAxes: sortedDrill,
    drillAxis: sortedDrill[sortedDrill.length - 1] || null,
    axisByName,
  }
}

function matchScene(when, values) {
  for (const [axisName, expected] of Object.entries(when || {})) {
    if (String(expected) === '*') continue
    if (stateValueKey(values[axisName]) !== stateValueKey(expected)) return false
  }
  return true
}

function applyOverride(doc, override, label) {
  for (const key of ['title', 'subtitle', 'footer', 'footerRight', 'breadcrumb']) {
    if (override[key] !== undefined) doc[key] = override[key]
  }
  // chrome 是整屏的视觉语言，按状态只换配色时不应退回 classic
  if (override.theme !== undefined) {
    const baseChrome = doc.theme && typeof doc.theme === 'object' ? doc.theme.chrome : undefined
    if (!baseChrome) doc.theme = override.theme
    else if (typeof override.theme === 'string') doc.theme = { preset: override.theme, chrome: baseChrome }
    else doc.theme = { ...override.theme, chrome: override.theme.chrome || baseChrome }
  }
  if (override.fx !== undefined) doc.fx = override.fx
  if (override.hud) doc.hud = { ...(doc.hud || {}), ...override.hud }
  if (override.dataStatus) doc.dataStatus = { ...(doc.dataStatus || {}), ...override.dataStatus }
  if (override.datasets) {
    if (!isPlainObject(doc.datasets)) doc.datasets = {}
    for (const [name, value] of Object.entries(override.datasets)) {
      if (FORBIDDEN_NAMES.has(name)) continue
      doc.datasets[name] = value
    }
  }
  // 整块换布局：先换 layout，再在「换完之后的组件集」上应用 widgets 补丁，
  // 否则目标系统独有的组件补丁会落空
  if (isPlainObject(override.layout)) {
    doc.layout = typeof structuredClone === 'function' ? structuredClone(override.layout) : JSON.parse(JSON.stringify(override.layout))
  }
  if (override.widgets) {
    const widgetsById = new Map(flattenWidgets(doc.layout).map(widget => [widget.id, widget]))
    for (const [id, patch] of Object.entries(override.widgets)) {
      const widget = widgetsById.get(id)
      if (!widget) continue
      Object.assign(widget, patch)
    }
  }
  // focus 只影响渲染期地图视角，不写进 doc
  void label
}

/**
 * 把状态值合并进一份完整 doc（不改输入）。
 * 轴选项覆盖按轴声明顺序应用，scenes 随后按数组顺序应用，后者覆盖前者。
 */
function axisDisplayMap(analysis, values) {
  const out = {}
  for (const axis of analysis.axes || []) {
    const option = (axis.options || []).find(o => stateValueKey(o.value) === stateValueKey(values[axis.name]))
    out[axis.name] = option?.label ?? values[axis.name]
  }
  return out
}

function interpolateStateText(doc, analysis, values) {
  const labels = axisDisplayMap(analysis, values)
  const replace = value => {
    if (typeof value !== 'string' || !value.includes('{')) return value
    return value.replace(/\{([^{}]+)\}/g, (match, name) => (
      Object.prototype.hasOwnProperty.call(labels, name) ? String(labels[name]) : match
    ))
  }
  const walk = node => {
    if (!node || typeof node !== 'object') return
    for (const key of ['title', 'subtitle', 'hint']) {
      if (node[key] !== undefined) node[key] = replace(node[key])
    }
    // stage 的 base/overlay 与 orbit 的 center/ring 不挂在 children 上
    if (node.type === 'stage') {
      walk(node.base)
      for (const item of node.overlay || []) walk(item)
      return
    }
    if (node.type === 'orbit') {
      walk(node.center)
      for (const item of node.ring || []) walk(item)
      return
    }
    for (const child of node.children || []) walk(child)
  }
  walk(doc.layout)
  for (const key of ['title', 'subtitle', 'footer', 'footerRight']) {
    if (doc[key] !== undefined) doc[key] = replace(doc[key])
  }
  if (doc.hud) {
    for (const key of ['left', 'location', 'right']) {
      if (doc.hud[key] !== undefined) doc.hud[key] = replace(doc.hud[key])
    }
  }
  if (typeof doc.breadcrumb === 'string') doc.breadcrumb = replace(doc.breadcrumb)
  else if (Array.isArray(doc.breadcrumb)) doc.breadcrumb = doc.breadcrumb.map(item => replace(item))
}

export function resolveStateDoc(spec, analysis, values) {
  const doc = typeof structuredClone === 'function' ? structuredClone(spec) : JSON.parse(JSON.stringify(spec))
  for (const axis of analysis.axes) {
    const option = axis.options.find(o => stateValueKey(o.value) === stateValueKey(values[axis.name]))
    if (option) applyOverride(doc, option, `轴 ${axis.name}`)
  }
  for (const scene of analysis.scenes) {
    if (matchScene(scene.when, values)) {
      applyOverride(doc, scene, scene.id || 'scene')
    }
  }
  const i18n = normalizeI18nConfig(spec)
  if (i18n) resolveI18nDoc(doc, i18n, i18nLocaleFromValues(i18n, values))
  interpolateStateText(doc, analysis, values)
  return doc
}

/**
 * 当前状态下最深的非聚合 drill 值：
 *   全国 → null；广东 → { axis: 省, value: 广东 }；广东/广州市 → { axis: 市, value: 广州市 }。
 * 地图据此决定 focus 到省还是市。
 */
export function stateFocusTarget(analysis, values) {
  const drillAxes = analysis.drillAxes
    || (analysis.drillAxis ? [analysis.drillAxis] : [])
  const sorted = drillAxes.slice().sort((a, b) => (b.depth || 0) - (a.depth || 0))
  for (const axis of sorted) {
    const value = values?.[axis.name]
    if (value === undefined || value === null) continue
    if (axis.allKey !== null && stateValueKey(value) === stateValueKey(axis.allKey)) continue
    const option = axis.options.find(o => stateValueKey(o.value) === stateValueKey(value))
    return { axis, value, explicit: option?.focus || null }
  }
  return null
}

/** 当前状态下 drill 选项显式声明的 focus（没有则返回 null，交给地图自动计算） */
export function stateFocus(analysis, values) {
  return stateFocusTarget(analysis, values)?.explicit || null
}

/**
 * 把 bind 路径里的 {轴名} 替换成当前状态值。
 * @returns {{path:string, errors:string[]}}
 */
export function interpolateBindPath(expr, values, axisByName) {
  const errors = []
  if (typeof expr !== 'string') return { path: expr, errors }
  const path = expr.replace(/\{([^{}]+)\}/g, (match, name) => {
    if (!axisByName?.has(name)) {
      errors.push(`未知状态轴 "${name}"（可用：${[...(axisByName?.keys() || [])].join(', ') || '无'}）`)
      return match
    }
    if (values[name] === undefined) {
      errors.push(`状态轴 "${name}" 没有值`)
      return match
    }
    return stateValueKey(values[name])
  })
  return { path, errors }
}

/** 递归收集 GeoJSON 坐标，返回 [minLng, minLat, maxLng, maxLat] */
function bboxOfCoordinates(node, box) {
  if (!Array.isArray(node)) return
  if (typeof node[0] === 'number' && typeof node[1] === 'number') {
    if (!box) return
    box[0] = Math.min(box[0], node[0])
    box[1] = Math.min(box[1], node[1])
    box[2] = Math.max(box[2], node[0])
    box[3] = Math.max(box[3], node[1])
    return
  }
  for (const item of node) bboxOfCoordinates(item, box)
}

/** 一组 feature 的经纬度包围盒；无有效坐标时返回 null */
export function featuresBBox(features) {
  const box = [Infinity, Infinity, -Infinity, -Infinity]
  for (const feature of features || []) bboxOfCoordinates(feature?.geometry?.coordinates, box)
  if (!Number.isFinite(box[0])) return null
  return {
    minLng: box[0],
    minLat: box[1],
    maxLng: box[2],
    maxLat: box[3],
    spanLng: box[2] - box[0],
    spanLat: box[3] - box[1],
    center: [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2],
  }
}

/**
 * 根据当前底图里的 feature 轮廓算下钻视角。
 *
 * baseSpan 是整张底图的经纬跨度（全国 [62,36]，省图用实际 bbox）；
 * 目标 feature 占底图比例越小，放大倍数越大。minSpan 保证城市级至少保留视野。
 */
export function focusForFeature(features, value, explicit, options = {}) {
  if (explicit?.center) {
    return { center: explicit.center, zoom: Number.isFinite(explicit.zoom) ? explicit.zoom : 3 }
  }
  if (!Array.isArray(features)) return { center: null, zoom: explicit?.zoom }
  const nameOf = typeof options.nameOf === 'function' ? options.nameOf : normalizeProvince
  const target = String(nameOf(value))
  const feature = features.find(f => f?.properties?.name === target)
    || features.find(f => String(f?.properties?.name) === String(value))
  if (!feature) return { center: null, zoom: explicit?.zoom }
  const box = [Infinity, Infinity, -Infinity, -Infinity]
  bboxOfCoordinates(feature.geometry?.coordinates, box)
  const center = Array.isArray(feature.properties?.centroid)
    ? feature.properties.centroid
    : Array.isArray(feature.properties?.center)
      ? feature.properties.center
      : Number.isFinite(box[0])
        ? [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2]
        : null
  const base = Array.isArray(options.baseSpan)
    && Number.isFinite(options.baseSpan[0]) && Number.isFinite(options.baseSpan[1])
    ? options.baseSpan
    : [62, 36]
  const spanX = Number.isFinite(box[0]) ? (box[2] - box[0]) / base[0] : 0.1
  const spanY = Number.isFinite(box[1]) ? (box[3] - box[1]) / base[1] : 0.1
  const span = Math.max(spanX, spanY, 0.02)
  const minVisible = Number.isFinite(options.minSpan) ? options.minSpan : 1.5
  const maxZoom = Math.max(1.3, Math.min(9, Math.min(base[0], base[1]) / minVisible))
  const zoom = Math.max(1.3, Math.min(maxZoom, 0.42 / span))
  return {
    center,
    zoom: Number.isFinite(explicit?.zoom) ? explicit.zoom : Number(zoom.toFixed(1)),
  }
}

/** 兼容旧签名：省级下钻视角 */
export function focusForRegion(features, value, explicit) {
  return focusForFeature(features, value, explicit)
}
