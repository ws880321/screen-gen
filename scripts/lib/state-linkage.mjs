/**
 * 状态轴绑定覆盖率诊断（公共能力）：
 *
 * drill 轴（省分/地市等下钻）在下钻后应该让整屏数据组件一起收敛到当前区域。
 * 这里检查每个数据组件（dataWidget）的 bind 是否引用了 `{轴名}`；用于：
 *   - lint DSL070：下钻后哪些组件不会联动
 *   - requirements interaction drill linkAll 检查：全屏联动门禁
 */

import { applyLayoutProfile, flattenWidgets } from './layout.mjs'
import { expandAutoLayout } from './layout-advisor.mjs'
import { isDataWidget } from './widgets/index.mjs'

function collectSpecWidgets(spec) {
  let doc = spec
  try {
    doc = applyLayoutProfile(spec)
    if (!doc.layout && Array.isArray(doc.widgets)) {
      const expanded = expandAutoLayout(doc, {})
      if (expanded?.doc) doc = expanded.doc
    }
  }
  catch {
    doc = spec
  }
  const out = []
  const seen = new Set()
  const add = (layout) => {
    if (!layout || typeof layout !== 'object') return
    for (const widget of flattenWidgets(layout)) {
      if (!widget || typeof widget !== 'object' || seen.has(widget)) continue
      seen.add(widget)
      out.push(widget)
    }
  }
  add(doc?.layout)
  if (Array.isArray(doc?.widgets)) for (const widget of doc.widgets) {
    if (!widget || typeof widget !== 'object' || seen.has(widget)) continue
    seen.add(widget)
    out.push(widget)
  }
  for (const cfg of Object.values(doc?.state?.axes || {})) {
    for (const option of cfg?.options || []) {
      if (option && typeof option === 'object') add(option.layout)
    }
  }
  for (const scene of doc?.state?.scenes || []) add(scene?.layout)
  return out
}

export function bindReferencesAxis(widget, axis) {
  if (!widget || !axis) return false
  const token = `{${axis}}`
  const bind = widget.bind
  if (typeof bind === 'string') return bind.includes(token)
  if (bind && typeof bind === 'object' && !Array.isArray(bind)) {
    return Object.values(bind).some(path => typeof path === 'string' && path.includes(token))
  }
  // localState 面板内视图也要跟随下钻轴
  const options = widget.localState?.options
  if (Array.isArray(options)) {
    return options.some(opt => opt && opt.widget && bindReferencesAxis(opt.widget, axis))
  }
  return false
}

function isExempt(widget, exempt) {
  if (!Array.isArray(exempt) || !exempt.length) return false
  return exempt.some(item => item === widget.id || item === widget.type || item === '*')
}

/**
 * @param {object} spec
 * @param {{ axis?: string, widgets?: object[], exempt?: string[] }} options
 */
export function drillLinkage(spec, options = {}) {
  const axes = spec?.state?.axes || {}
  const drillAxes = Object.entries(axes)
    .filter(([, cfg]) => cfg && cfg.control === 'drill')
    .map(([name]) => name)
  const targets = options.axis ? [String(options.axis)] : drillAxes
  const widgets = Array.isArray(options.widgets) ? options.widgets : collectSpecWidgets(spec)
  const dataWidgets = widgets.filter(widget => widget && isDataWidget(widget.type) && !isExempt(widget, options.exempt))
  const reports = targets.map(axis => {
    const linked = []
    const unlinked = []
    const seen = new Set()
    for (const widget of dataWidgets) {
      const id = String(widget.id || widget.title || widget.type || 'widget')
      if (seen.has(id)) continue
      seen.add(id)
      if (bindReferencesAxis(widget, axis)) linked.push(id)
      else unlinked.push(id)
    }
    const total = linked.length + unlinked.length
    return {
      axis,
      declared: Object.prototype.hasOwnProperty.call(axes, axis) && axes[axis]?.control === 'drill',
      linked,
      unlinked,
      total,
      coverage: total ? Number((linked.length / total).toFixed(3)) : 1,
    }
  })
  return {
    ok: reports.every(item => item.unlinked.length === 0),
    axes: drillAxes,
    reports,
  }
}
