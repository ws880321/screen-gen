/**
 * 声明式交互配置（v8 Phase 1-2）。
 *
 * interaction: {
 *   filterBar?: boolean | FilterSpec[],
 *   crossFilter?: boolean | string | { group?: string },
 *   drillPath?: string[] | { axes?: string[], map?: string, rank?: string },
 *   deepLink?: boolean,
 *   embed?: boolean,
 *   kiosk?: boolean | { intervalMs?: number },
 *   multiSelect?: boolean | { max?: number }
 * }
 *
 * 映射到现有机制：filters → state.axes + derive.filter；crossFilter → linkGroup；
 * drillPath → drill 轴与组件 drill/rowDrill；deepLink/embed/kiosk/multiSelect 由
 * 可选内联运行时 interaction-runtime.mjs 消费。
 */

import { flattenWidgets } from './layout.mjs'

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

export function normalizeInteraction(raw) {
  if (!isPlainObject(raw)) return null
  return {
    filterBar: raw.filterBar,
    crossFilter: raw.crossFilter,
    drillPath: raw.drillPath,
    deepLink: raw.deepLink !== false,
    embed: raw.embed === true,
    kiosk: raw.kiosk,
    multiSelect: raw.multiSelect,
  }
}

export function interactionConfig(spec) {
  const cfg = normalizeInteraction(spec?.interaction)
  if (!cfg) return null
  return {
    deepLink: cfg.deepLink,
    embed: cfg.embed,
    kiosk: cfg.kiosk === true ? { intervalMs: 8000 } : (isPlainObject(cfg.kiosk) ? { intervalMs: Math.max(1500, Number(cfg.kiosk.intervalMs) || 8000) } : null),
    crossFilter: cfg.crossFilter ? { group: typeof cfg.crossFilter === 'string' ? cfg.crossFilter : (isPlainObject(cfg.crossFilter) && cfg.crossFilter.group ? String(cfg.crossFilter.group) : 'main') } : null,
    multiSelect: cfg.multiSelect ? { max: isPlainObject(cfg.multiSelect) ? Math.max(1, Math.min(8, Number(cfg.multiSelect.max) || 4)) : 4 } : null,
  }
}

/** 把 interaction 声明展开到现有 DSL 字段（在 prepareDoc 里调用） */
export function applyInteractionSpec(doc) {
  if (!doc || !isPlainObject(doc.interaction)) return
  const cfg = normalizeInteraction(doc.interaction)
  if (!cfg) return
  // filterBar 数组等价于顶层 filters 简写
  if (Array.isArray(cfg.filterBar) && cfg.filterBar.length) {
    if (!Array.isArray(doc.filters)) doc.filters = []
    const existing = new Set(doc.filters.map(item => item && item.id))
    for (const filter of cfg.filterBar) {
      if (filter && filter.id && !existing.has(filter.id)) doc.filters.push(filter)
    }
  }
  const widgets = flattenWidgets(doc.layout)
  if (Array.isArray(doc.widgets)) widgets.push(...doc.widgets.filter(w => w && typeof w === 'object'))
  // crossFilter：自动把支持联动的组件接到同一个 linkGroup
  if (cfg.crossFilter) {
    const group = typeof cfg.crossFilter === 'string'
      ? cfg.crossFilter
      : (isPlainObject(cfg.crossFilter) && cfg.crossFilter.group ? String(cfg.crossFilter.group) : 'main')
    const targets = isPlainObject(cfg.crossFilter) && Array.isArray(cfg.crossFilter.targets) ? new Set(cfg.crossFilter.targets) : null
    for (const widget of widgets) {
      if (!widget) continue
      if (!['chart', 'rank', 'metrics', 'map', 'table', 'list', 'status'].includes(widget.type)) continue
      if (targets && !targets.has(widget.id)) continue
      if (widget.linkGroup === undefined) widget.linkGroup = group
    }
  }
  // drillPath：多级下钻路径，按顺序补 control:"drill" + parent 链，并接到地图/排行/表格
  if (cfg.drillPath !== undefined) {
    const axes = Array.isArray(cfg.drillPath)
      ? cfg.drillPath
      : (isPlainObject(cfg.drillPath) && Array.isArray(cfg.drillPath.axes) ? cfg.drillPath.axes : [])
    const names = axes.map(item => (typeof item === 'string' ? item : item?.name || item?.axis)).filter(Boolean)
    if (names.length) {
      if (!isPlainObject(doc.state)) doc.state = {}
      if (!isPlainObject(doc.state.axes)) doc.state.axes = {}
      names.forEach((name, index) => {
        const existing = isPlainObject(doc.state.axes[name]) ? doc.state.axes[name] : {}
        doc.state.axes[name] = {
          ...existing,
          control: 'drill',
          ...(index > 0 && existing.parent === undefined ? { parent: names[index - 1] } : {}),
        }
      })
      const first = names[0]
      const config = isPlainObject(cfg.drillPath) ? cfg.drillPath : {}
      for (const widget of widgets) {
        if (!widget) continue
        if (widget.type === 'map' && widget.drill === undefined) widget.drill = config.map || first
        if ((widget.type === 'rank' || widget.type === 'list') && widget.drill === undefined) widget.drill = config.rank || first
        if (widget.type === 'table' && widget.rowDrill === undefined) widget.rowDrill = { axis: config.table || first, field: config.field || 'name' }
      }
    }
  }
}
