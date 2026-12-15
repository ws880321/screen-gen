/**
 * 多页 state 的逐页质量检查。
 *
 * v6 的全局校验只按默认组合或去重后的文案告警，容易出现：
 * R004 第 3 页只有 3 个组件、V5-09 两页没有 KPI 仍通过 check。
 * 这里对 state.axes.page 的每个选项分别检查：
 * - 组件数下限（至少 4 个）
 * - 至少 1 个 KPI / metrics
 * - 至少 1 个主视觉（地图 / 地球 / hero / 场景 / 画像 / 非小图类图表）
 */

import { flattenWidgets } from './layout.mjs'

const SMALL_CHART_KINDS = new Set(['pie', 'donut', 'funnel', 'radar', 'gauge', 'ring'])
const VISUAL_TYPES = new Set(['map', 'globe', 'hero', 'scene', 'figure'])

export const PAGE_MIN_WIDGETS = 4

export function isMainVisual(widget) {
  if (!widget || typeof widget !== 'object') return false
  if (VISUAL_TYPES.has(widget.type)) return true
  if (widget.type === 'chart') return !SMALL_CHART_KINDS.has(widget.kind || 'line')
  return false
}

export function pageWidgets(spec, option) {
  const tree = option && option.layout && typeof option.layout === 'object'
    ? option.layout
    : spec?.layout
  return flattenWidgets(tree).filter(widget => widget && !widget.hidden)
}

/** @returns {string[]} 逐页质量提示（warning 文案） */
export function pageQualityIssues(spec, analysis) {
  const pageAxis = analysis?.axes?.find?.(axis => axis.name === 'page')
    || (analysis?.axisByName?.get ? analysis.axisByName.get('page') : null)
  if (!pageAxis || !Array.isArray(pageAxis.options) || pageAxis.options.length <= 1) return []
  const issues = []
  for (const option of pageAxis.options) {
    if (!option || typeof option !== 'object') continue
    const label = option.label ?? option.value
    const prefix = `state.axes.page["${label}"]`
    const widgets = pageWidgets(spec, option)
    if (widgets.length < PAGE_MIN_WIDGETS) {
      issues.push(`${prefix}: 仅 ${widgets.length} 个组件，每页至少建议 ${PAGE_MIN_WIDGETS} 个`)
    }
    const hasKpi = widgets.some(widget => widget.type === 'kpi' || widget.type === 'metrics')
    if (!hasKpi) issues.push(`${prefix}: 缺少 KPI 概览组件（kpi / metrics）`)
    if (!widgets.some(isMainVisual)) {
      issues.push(`${prefix}: 缺少主视觉组件（map / globe / hero / scene / figure / 趋势类 chart）`)
    }
  }
  return issues
}
