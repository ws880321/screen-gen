/**
 * PRD 草稿的地域下钻联动（公共能力）：
 *
 * 当 PRD 提到省分/省份下钻且草稿包含地图时，为全部数据组件生成省分作用域的演示数据：
 *   - 一份省份份额数据集 + 地图省/地市边界数据
 *   - 每个组件模板数据集 + derive shape:scope（按省分份额缩放）
 *   - 组件 bind 自动改为 `{province}` 插值，地图绑定 drill 轴
 *
 * 全部走公共 derive / bind 机制，不修改渲染器；clean 草稿不会调用。
 */

import { allProvinces, citiesOf, geoAvailable } from './geo-index.mjs'
import { flattenWidgets } from './layout.mjs'

export const PROVINCE_AXIS = 'province'
const ALL_KEY = '全国'

const PROVINCE_DRILL_RE = /(?:省分|省份|各省|全省|全国.{0,8}省|31\s*个?省|省.{0,6}(?:下钻|排行|排名|地图)|(?:下钻|穿透).{0,6}省)/

/** 检测草稿是否应该自动加省分下钻：PRD 提到省分/省份且布局中有地图 */
export function shouldScaffoldProvinceDrill(intake, layouts = []) {
  const layoutsArr = Array.isArray(layouts) ? layouts : [layouts]
  const hasMap = layoutsArr.some(layout => layout && typeof layout === 'object'
    && flattenWidgets(layout).some(widget => widget && widget.type === 'map'))
  if (!hasMap) return false
  const text = String([
    intake?.title || '',
    ...(intake?.sections || []).map(section => `${section.raw || ''}\n${section.content || ''}`),
    ...(intake?.modules || []).map(module => `${module.title || ''}\n${module.desc || ''}`),
  ].join('\n'))
  return PROVINCE_DRILL_RE.test(text)
}

/** 省分轴会展开的状态选项数量（用于状态组合预算） */
export function scaffoldProvinceOptionCount(intake) {
  const existing = (intake?.stateAxes || []).find(axis => axis && axis.name === PROVINCE_AXIS)
  const opts = Array.isArray(existing?.options) ? existing.options : []
  if (opts.length >= 2) {
    const values = opts.map(option => (option && typeof option === 'object' ? option.value : option)).filter(v => v !== ALL_KEY)
    if (values.length >= 2) return values.length + 1
  }
  if (!geoAvailable()) return 0
  return allProvinces().filter(entry => !EXCLUDED.has(entry.name)).length + 1
}

const EXCLUDED = new Set(['香港', '澳门', '台湾'])

function provinceWeightMap() {
  const list = geoAvailable() ? allProvinces().filter(entry => !EXCLUDED.has(entry.name)) : []
  return list.map((entry, i) => ({
    name: entry.name,
    full: entry.full || entry.name,
    weight: 24 + ((i * 37 + 13) % 61),
  }))
}

function round1(n) {
  return Math.round(n * 10) / 10
}

function buildMapData(weights) {
  const data = {}
  const national = weights.map(item => ({ name: item.full, short: item.name, value: item.weight }))
  data[ALL_KEY] = { regions: national }
  for (const item of weights) {
    const cities = citiesOf(item.name)
    if (!cities.length) {
      data[item.name] = { regions: [{ name: item.full, short: item.name, value: item.weight }] }
      continue
    }
    const cityWeights = cities.map((city, i) => 1 + ((i * 13 + item.name.length) % 7))
    const totalW = cityWeights.reduce((a, b) => a + b, 0)
    let assigned = 0
    const regions = cities.map((city, i) => {
      const isLast = i === cities.length - 1
      const value = isLast ? round1(item.weight - assigned) : round1(item.weight * cityWeights[i] / totalW)
      assigned = round1(assigned + value)
      return { name: city.name, short: city.short, value }
    })
    data[item.name] = { regions }
  }
  return data
}

function numericKeys(items, exclude = new Set(['rank', 'index', 'id'])) {
  const keys = new Set()
  for (const item of items) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue
    for (const [key, value] of Object.entries(item)) {
      if (exclude.has(key)) continue
      if (typeof value === 'number' && Number.isFinite(value)) keys.add(key)
    }
  }
  return [...keys]
}

/**
 * 为单个组件生成模板派生配置与字段绑定。
 * @returns {{template: object, scale: string[], bind: object} | null}
 */
function templateFor(widget, datasetName) {
  if (!widget || typeof widget !== 'object') return null
  const prefix = (field) => `${datasetName}.{${PROVINCE_AXIS}}.${field}`
  if (widget.type === 'kpi') {
    if (widget.value === undefined) return null
    const scale = typeof widget.value === 'number' && Number.isFinite(widget.value) ? ['value'] : []
    return { template: { value: widget.value }, scale, bind: { value: prefix('value') } }
  }
  if (widget.type === 'map') {
    return { map: true, bind: { regions: `scaffoldProvinceMap.{${PROVINCE_AXIS}}.regions` } }
  }
  if (widget.type === 'chart') {
    if (Array.isArray(widget.series) && widget.series.length) {
      const hasData = widget.series.some(s => Array.isArray(s?.data) && s.data.some(v => typeof v === 'number' && Number.isFinite(v)))
      return {
        template: { categories: widget.categories || [], series: widget.series },
        scale: hasData ? ['series[].data[]'] : [],
        bind: { categories: prefix('categories'), series: prefix('series') },
      }
    }
    if (Array.isArray(widget.items) && widget.items.length) {
      const keys = numericKeys(widget.items)
      return {
        template: { items: widget.items },
        scale: keys.map(key => `items[].${key}`),
        bind: { items: prefix('items') },
      }
    }
    if (widget.value !== undefined) {
      const scale = typeof widget.value === 'number' && Number.isFinite(widget.value) ? ['value'] : []
      return { template: { value: widget.value }, scale, bind: { value: prefix('value') } }
    }
    return null
  }
  if (Array.isArray(widget.items) && widget.items.length) {
    const keys = numericKeys(widget.items)
    return {
      template: { items: widget.items },
      scale: keys.map(key => `items[].${key}`),
      bind: { items: prefix('items') },
    }
  }
  if (Array.isArray(widget.rows) && widget.rows.length) {
    const keys = numericKeys(widget.rows)
    return {
      template: { rows: widget.rows },
      scale: keys.map(key => `rows[].${key}`),
      bind: { rows: prefix('rows') },
    }
  }
  if (widget.type === 'timeline' || widget.type === 'flow') {
    const list = Array.isArray(widget.items) ? widget.items : []
    const keys = numericKeys(list)
    return {
      template: { items: list },
      scale: keys.map(key => `items[].${key}`),
      bind: { items: prefix('items') },
    }
  }
  return null
}

/**
 * 给 scaffold spec 注入省分下钻联动：state.axes.province、地图数据、scope 派生与绑定。
 * @returns {{axisName: string, linked: number, skipped: string[]}}
 */
export function linkScaffoldProvince(spec, options = {}) {
  const axisName = PROVINCE_AXIS
  const weights = provinceWeightMap()
  if (!weights.length) return { axisName, linked: 0, skipped: ['无法读取省份边界索引'] }
  const existingAxis = spec?.state?.axes?.[axisName]
  let names = weights.map(item => item.name)
  if (existingAxis?.options?.length) {
    const explicit = existingAxis.options
      .map(option => (option && typeof option === 'object' ? String(option.value ?? '') : String(option)))
      .filter(value => value && value !== ALL_KEY && weights.some(item => item.name === value || item.full === value))
    if (explicit.length >= 2) names = explicit
  }
  const provinceOptions = [
    { value: ALL_KEY, label: ALL_KEY, hud: { location: ALL_KEY } },
    ...names.map(name => {
      const hit = weights.find(item => item.name === name)
      return { value: name, label: name, hud: { location: hit?.name || name } }
    }),
  ]
  spec.state = spec.state || { axes: {} }
  spec.state.axes = spec.state.axes || {}
  spec.state.axes[axisName] = {
    control: 'drill',
    label: existingAxis?.label && existingAxis.label !== '省分' ? existingAxis.label : '空间',
    default: ALL_KEY,
    backLabel: `返回${ALL_KEY}`,
    options: provinceOptions,
  }

  const datasets = { ...(spec.datasets || {}) }
  datasets.scaffoldProvinceShare = weights.map(item => ({ name: item.name, weight: item.weight }))
  datasets.scaffoldProvinceMap = buildMapData(weights)
  const derive = { ...(spec.derive || {}) }
  const linked = []
  const skipped = []
  const seen = new Set()
  const walk = (layout) => {
    if (!layout || typeof layout !== 'object') return
    for (const widget of flattenWidgets(layout)) {
      if (!widget || typeof widget !== 'object' || seen.has(widget)) continue
      seen.add(widget)
      if (widget.bind && JSON.stringify(widget.bind).includes(`{${axisName}}`)) {
        linked.push(widget.id || widget.type)
        continue
      }
      const datasetName = `scaffoldLink-${widget.id || widget.type}`
      const template = templateFor(widget, datasetName)
      if (!template) {
        skipped.push(widget.id || widget.type || 'widget')
        continue
      }
      if (template.map) {
        widget.bind = template.bind
        widget.drill = axisName
        if (widget.scope === 'china') widget.scope = 'auto'
        linked.push(widget.id || 'map')
        continue
      }
      const templateName = `scaffoldTpl-${widget.id || widget.type}-${linked.length}`
      datasets[templateName] = template.template
      derive[datasetName] = {
        source: 'scaffoldProvinceShare',
        shape: 'scope',
        key: 'name',
        template: templateName,
        scale: template.scale,
        shareBy: 'weight',
        allKey: ALL_KEY,
        round: 2,
      }
      widget.bind = template.bind
      linked.push(widget.id || widget.type)
    }
  }
  walk(spec.layout)
  for (const cfg of Object.values(spec.state?.axes || {})) {
    for (const option of cfg?.options || []) {
      if (option && typeof option === 'object' && option.layout) walk(option.layout)
    }
  }
  for (const scene of spec.state?.scenes || []) if (scene?.layout) walk(scene.layout)
  spec.datasets = datasets
  spec.derive = derive
  return { axisName, linked, skipped }
}
