/**
 * 意图级二次修改（v8 Phase 1）：把常见改法收敛为少量高层操作。
 *
 * 每个操作只做「参数 → 现有 DSL 字段」的确定性映射，仍然走 validateSpec：
 *   restyle / relayout / set-copy / rebind / add-widget / replace-widget /
 *   remove-widget / toggle-interaction / brand
 */

import { flattenWidgets } from './layout.mjs'
import { findWidgetById } from './edit-path.mjs'
import { isKnownStylePack } from './packs.mjs'
import { isKnownScenePack } from './packs.mjs'
import { getSnippet } from './snippets.mjs'

const CONTAINER_ARRAY_KEYS = ['children', 'rail', 'ring', 'overlay', 'top', 'left', 'right', 'bottom']

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function ensureHeader(doc) {
  if (!isPlainObject(doc.header)) doc.header = {}
  return doc.header
}

function themeObject(doc) {
  if (doc.theme === undefined || doc.theme === null) {
    doc.theme = {}
    return doc.theme
  }
  if (typeof doc.theme === 'string') doc.theme = { preset: doc.theme }
  if (!isPlainObject(doc.theme)) doc.theme = {}
  return doc.theme
}

function firstDrillAxis(doc) {
  const axes = doc.state?.axes
  if (!isPlainObject(axes)) return null
  for (const [name, axis] of Object.entries(axes)) {
    if (isPlainObject(axis) && axis.control === 'drill') return name
  }
  return null
}

function cloneValue(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value))
}

/* ---------- widget 增删改 ---------- */

function removeFromArrays(node, id) {
  if (!node || typeof node !== 'object') return false
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i += 1) {
      if (node[i] && node[i].id === id && node[i].type) {
        node.splice(i, 1)
        return true
      }
      if (removeFromArrays(node[i], id)) return true
    }
    return false
  }
  for (const key of CONTAINER_ARRAY_KEYS) {
    if (Array.isArray(node[key]) && removeFromArrays(node[key], id)) return true
  }
  for (const key of ['center', 'base']) {
    if (node[key] && node[key].id === id) {
      delete node[key]
      return true
    }
  }
  for (const value of Object.values(node)) {
    if (value && typeof value === 'object' && !Array.isArray(value) && removeFromArrays(value, id)) return true
  }
  return false
}

function replaceInArrays(node, id, replacement) {
  if (!node || typeof node !== 'object') return false
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i += 1) {
      if (node[i] && node[i].id === id && node[i].type) {
        node[i] = replacement
        return true
      }
      if (replaceInArrays(node[i], id, replacement)) return true
    }
    return false
  }
  for (const key of CONTAINER_ARRAY_KEYS) {
    if (Array.isArray(node[key]) && replaceInArrays(node[key], id, replacement)) return true
  }
  for (const key of ['center', 'base']) {
    if (node[key] && node[key].id === id) {
      node[key] = replacement
      return true
    }
  }
  for (const value of Object.values(node)) {
    if (value && typeof value === 'object' && !Array.isArray(value) && replaceInArrays(value, id, replacement)) return true
  }
  return false
}

function findContainer(node, id) {
  if (!node || typeof node !== 'object') return null
  if (Array.isArray(node)) {
    for (const item of node) {
      const hit = findContainer(item, id)
      if (hit) return hit
    }
    return null
  }
  if (node.id === id && node.type && !['kpi', 'chart', 'map', 'rank', 'table', 'metrics', 'progress', 'timeline', 'status', 'list', 'flow', 'scene', 'figure', 'hero', 'text', 'custom', 'image', 'globe', 'media', 'dock', 'selector', 'ticker', 'profile', 'insight'].includes(node.type)) return node
  for (const key of CONTAINER_ARRAY_KEYS) {
    if (Array.isArray(node[key])) {
      const hit = findContainer(node[key], id)
      if (hit) return hit
    }
  }
  for (const key of ['center', 'base']) {
    if (node[key]) {
      const hit = findContainer(node[key], id)
      if (hit) return hit
    }
  }
  return null
}

function appendWidget(doc, widget, parentId = null) {
  if (parentId) {
    const container = findContainer(doc.layout, parentId)
    if (!container) return `找不到容器 "${parentId}"`
    if (!Array.isArray(container.children)) container.children = []
    container.children.push(widget)
    return null
  }
  if (Array.isArray(doc.widgets) && (doc.layout === undefined || doc.layout === 'auto')) {
    doc.widgets.push(widget)
    return null
  }
  if (isPlainObject(doc.layout)) {
    if (Array.isArray(doc.layout.children)) {
      doc.layout.children.push(widget)
      return null
    }
    if (doc.layout.type === 'stage') return 'stage 布局请用 --parent 指定容器，或改用 --layout auto'
    if (!Array.isArray(doc.layout.children)) doc.layout.children = [widget]
    return null
  }
  doc.widgets = Array.isArray(doc.widgets) ? doc.widgets : []
  doc.widgets.push(widget)
  if (doc.layout === undefined) doc.layout = 'auto'
  return null
}

/* ---------- 操作实现 ---------- */

function opRestyle(doc, params) {
  if (params.stylePack !== undefined) {
    if (!isKnownStylePack(params.stylePack)) return [`未知 stylePack：${params.stylePack}`]
    doc.stylePack = params.stylePack
    // 换风格包时清掉旧的风格类字段，再按显式参数覆盖；保留 header 里的品牌/标题字段
    delete doc.theme
    delete doc.fx
    delete doc.decor
    delete doc.motion
    delete doc.titleStyle
    if (isPlainObject(doc.header)) delete doc.header.style
  }
  if (params.theme !== undefined) doc.theme = typeof params.theme === 'string' ? params.theme : cloneValue(params.theme)
  if (params.headerStyle !== undefined || params.surface !== undefined || params.mapSkin !== undefined || params.panelFrame !== undefined || params.chrome !== undefined) {
    const theme = themeObject(doc)
    if (params.surface !== undefined) theme.surface = params.surface
    if (params.mapSkin !== undefined) theme.mapSkin = params.mapSkin
    if (params.panelFrame !== undefined) theme.panelFrame = params.panelFrame
    if (params.chrome !== undefined) theme.chrome = params.chrome
  }
  if (params.headerStyle !== undefined) {
    const header = ensureHeader(doc)
    if (params.headerStyle === 'auto' || params.headerStyle === null) delete header.style
    else header.style = params.headerStyle
  }
  if (params.fx !== undefined) doc.fx = params.fx
  if (params.decor !== undefined) doc.decor = params.decor
  if (params.motion !== undefined) doc.motion = typeof params.motion === 'string' ? { preset: params.motion } : cloneValue(params.motion)
  return []
}

function opRelayout(doc, params) {
  if (params.scene !== undefined) {
    if (params.scene === null || params.scene === '') delete doc.scene
    else if (!isKnownScenePack(params.scene)) return [`未知 scene：${params.scene}`]
    else doc.scene = params.scene
  }
  if (params.layout !== undefined) {
    if (params.layout === null || params.layout === '') {
      delete doc.layout
    }
    else if (params.layout === 'auto') {
      if (isPlainObject(doc.layout) && !Array.isArray(doc.widgets)) {
        // 显式布局切回自动布局：把现有组件摊平为 widgets 池
        doc.widgets = flattenWidgets(doc.layout).map(widget => cloneValue(widget))
        for (const widget of doc.widgets) delete widget.children
      }
      if (Array.isArray(doc.widgets) && doc.widgets.length) doc.layout = 'auto'
      else return ['当前 spec 没有可摊平的组件池（widgets），无法切到 layout:"auto"']
    }
    else if (isPlainObject(params.layout)) {
      doc.layout = cloneValue(params.layout)
      delete doc.widgets
    }
    else return ['layout 只能是 "auto" 或布局对象']
  }
  return []
}

function opSetCopy(doc, params) {
  const map = {
    title: 'title',
    subtitle: 'subtitle',
    footer: 'footer',
    footerRight: 'footerRight',
    footer_right: 'footerRight',
    hudLeft: ['hud', 'left'],
    hudRight: ['hud', 'right'],
    hudLocation: ['hud', 'location'],
  }
  for (const [key, value] of Object.entries(params)) {
    if (key === 'widgetId' || key === 'widgetTitle' || key === 'widgetTitleEn') continue
    const target = map[key]
    if (!target) continue
    if (typeof target === 'string') {
      if (value === null) delete doc[target]
      else doc[target] = String(value)
    }
    else {
      if (!isPlainObject(doc[target[0]])) doc[target[0]] = {}
      if (value === null) delete doc[target[0]][target[1]]
      else doc[target[0]][target[1]] = String(value)
    }
  }
  if (params.widgetId) {
    const widget = findWidgetById(doc, params.widgetId)
    if (!widget) return [`找不到组件 "${params.widgetId}"`]
    if (params.widgetTitle !== undefined) widget.title = String(params.widgetTitle)
    if (params.widgetTitleEn !== undefined) widget.titleEn = String(params.widgetTitleEn)
  }
  return []
}

function opRebind(doc, params) {
  const widget = findWidgetById(doc, params.widgetId)
  if (!widget) return [`找不到组件 "${params.widgetId}"`]
  if (params.unbind) {
    delete widget.bind
    return []
  }
  if (params.bind === undefined) return ['rebind 需要 --bind <path|json> 或 --unbind']
  if (typeof params.bind === 'string') {
    widget.bind = params.bind
    return []
  }
  if (!isPlainObject(params.bind)) return ['bind 必须是字符串或对象']
  if (isPlainObject(widget.bind)) widget.bind = { ...widget.bind, ...cloneValue(params.bind) }
  else widget.bind = cloneValue(params.bind)
  return []
}

function opAddWidget(doc, params, context) {
  let widget
  if (params.snippet) {
    const fromSnippet = getSnippet(params.snippet, isPlainObject(params.widget) ? params.widget : {})
    if (fromSnippet.error) return [fromSnippet.error]
    widget = cloneValue(fromSnippet.widget)
    context.snippetSource = params.snippet
  }
  else {
    if (!isPlainObject(params.widget)) return ['add-widget 需要 --widget <json 对象> 或 --snippet <name>']
    if (!params.widget.type) return ['新组件缺少 type']
    widget = cloneValue(params.widget)
  }
  let source = 'json'
  if (!widget.id) {
    let n = 1
    while (findWidgetById(doc, `w-new-${n}`)) n += 1
    widget.id = `w-new-${n}`
  }
  if (findWidgetById(doc, widget.id)) return [`组件 id 重复：${widget.id}`]
  if (context.snippetSource) source = context.snippetSource
  const error = appendWidget(doc, widget, params.parent || null)
  if (error) return [error]
  return []
}

function opReplaceWidget(doc, params) {
  if (!params.widget || !isPlainObject(params.widget)) return ['replace-widget 需要 --widget <json 对象>']
  if (!params.id) return ['replace-widget 需要 --id']
  const old = findWidgetById(doc, params.id)
  if (!old) return [`找不到组件 "${params.id}"`]
  const replacement = cloneValue(params.widget)
  if (!replacement.type) return ['新组件缺少 type']
  replacement.id = params.id
  if (!replaceInArrays(doc.layout, params.id, replacement)) {
    if (Array.isArray(doc.widgets)) {
      const index = doc.widgets.findIndex(widget => widget && widget.id === params.id)
      if (index >= 0) doc.widgets[index] = replacement
      else return [`找不到组件 "${params.id}"`]
    }
    else return [`找不到组件 "${params.id}"`]
  }
  return []
}

function opRemoveWidget(doc, params) {
  if (!params.id) return ['remove-widget 需要 --id']
  let removed = removeFromArrays(doc.layout, params.id)
  if (!removed && Array.isArray(doc.widgets)) {
    const index = doc.widgets.findIndex(widget => widget && widget.id === params.id)
    if (index >= 0) { doc.widgets.splice(index, 1); removed = true }
  }
  return removed ? [] : [`找不到组件 "${params.id}"`]
}

function opToggleInteraction(doc, params) {
  const ids = Array.isArray(params.widgetIds) ? params.widgetIds : (params.widgetId ? [params.widgetId] : [])
  if (!ids.length) return ['toggle-interaction 需要 --widget <id> 或 --widgets a,b']
  if (!params.feature) return ['toggle-interaction 需要 --feature linkGroup|rowClick|export|sortable|drill|rowDrill|roam']
  const enable = params.enable !== false
  const errors = []
  const drillAxis = params.value || firstDrillAxis(doc)
  for (const id of ids) {
    const widget = findWidgetById(doc, id)
    if (!widget) { errors.push(`找不到组件 "${id}"`); continue }
    switch (params.feature) {
      case 'linkGroup':
        if (enable) widget.linkGroup = params.value || 'main'
        else delete widget.linkGroup
        break
      case 'rowClick':
      case 'export':
      case 'sortable':
      case 'roam':
        if (enable) widget[params.feature] = true
        else delete widget[params.feature]
        break
      case 'drill':
        if (enable) {
          if (!drillAxis) errors.push('spec 没有定义 control:"drill" 的 state 轴，无法开启 drill')
          else widget.drill = drillAxis
        }
        else delete widget.drill
        break
      case 'rowDrill':
        if (enable) {
          if (!drillAxis) errors.push('spec 没有定义 control:"drill" 的 state 轴，无法开启 rowDrill')
          else widget.rowDrill = drillAxis
        }
        else delete widget.rowDrill
        break
      default:
        errors.push(`不支持的交互 feature "${params.feature}"`)
    }
  }
  return errors
}

function opBrand(doc, params) {
  const kit = isPlainObject(doc.brandKit) ? doc.brandKit : (doc.brandKit = {})
  if (params.name !== undefined) kit.name = String(params.name)
  if (params.nameEn !== undefined) kit.nameEn = String(params.nameEn)
  if (params.logo !== undefined) kit.logo = String(params.logo)
  if (params.mode !== undefined) kit.mode = params.mode
  if (params.font !== undefined) kit.font = typeof params.font === 'string' ? params.font : cloneValue(params.font)
  const colorKeys = ['primary', 'secondary', 'accent', 'accent2', 'success', 'ok', 'danger', 'bad', 'warning', 'warn', 'background', 'surface', 'surface2', 'bg', 'bg2', 'panel', 'panel2', 'border', 'text', 'text2', 'muted', 'grid', 'glow', 'info', 'neutral']
  const colors = { ...(isPlainObject(kit.colors) ? kit.colors : {}) }
  let touched = false
  for (const key of colorKeys) {
    if (params[key] !== undefined) { colors[key] = String(params[key]); touched = true }
  }
  if (touched) kit.colors = colors
  return []
}

export const EDIT_OPS = ['restyle', 'relayout', 'set-copy', 'rebind', 'add-widget', 'replace-widget', 'remove-widget', 'toggle-interaction', 'brand']

/** 顺序执行一组意图操作；doc 会被就地修改（调用方负责 clone） */
export function applyIntentOps(doc, ops = [], context = {}) {
  const applied = []
  const errors = []
  for (const op of ops) {
    if (!op || !EDIT_OPS.includes(op.name)) {
      errors.push(`未知编辑操作 "${op?.name}"（可用：${EDIT_OPS.join(' / ')}）`)
      continue
    }
    let opErrors = []
    switch (op.name) {
      case 'restyle': opErrors = opRestyle(doc, op.params || {}); break
      case 'relayout': opErrors = opRelayout(doc, op.params || {}); break
      case 'set-copy': opErrors = opSetCopy(doc, op.params || {}); break
      case 'rebind': opErrors = opRebind(doc, op.params || {}); break
      case 'add-widget': opErrors = opAddWidget(doc, op.params || {}, context); break
      case 'replace-widget': opErrors = opReplaceWidget(doc, op.params || {}); break
      case 'remove-widget': opErrors = opRemoveWidget(doc, op.params || {}); break
      case 'toggle-interaction': opErrors = opToggleInteraction(doc, op.params || {}); break
      case 'brand': opErrors = opBrand(doc, op.params || {}); break
      default: opErrors = []
    }
    if (opErrors.length) errors.push(...opErrors.map(message => `[${op.name}] ${message}`))
    else applied.push(op.name)
  }
  return { applied, errors }
}

/** 修改影响分析：字段 diff + 受影响组件 id + 诊断 */
export function explainEdit(before, after, validation = null, changes = []) {
  const beforeIds = new Set(flattenWidgets(before?.layout).map(widget => widget?.id).filter(Boolean))
  const afterIds = new Set(flattenWidgets(after?.layout).map(widget => widget?.id).filter(Boolean))
  const addedWidgets = [...afterIds].filter(id => !beforeIds.has(id))
  const removedWidgets = [...beforeIds].filter(id => !afterIds.has(id))
  const intersected = [...afterIds].filter(id => beforeIds.has(id))
  const beforeWidgetMap = new Map(flattenWidgets(before?.layout).map(widget => [widget?.id, widget]))
  const touchedWidgets = []
  for (const widget of flattenWidgets(after?.layout)) {
    if (!widget?.id) continue
    const old = beforeWidgetMap.get(widget.id)
    if (old && JSON.stringify(old) !== JSON.stringify(widget)) touchedWidgets.push(widget.id)
  }
  return {
    changes,
    addedWidgets,
    removedWidgets,
    touchedWidgets,
    untouchedWidgets: intersected.filter(id => !touchedWidgets.includes(id) && !beforeIds.has(id)),
    errors: validation?.errors || [],
    warnings: validation?.warnings || [],
    theme: validation?.themeInfo || null,
  }
}
