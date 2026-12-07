/**
 * 自适应布局选型引擎。
 *
 * 输入 { layout: "auto" | 省略, widgets: [...] }，
 * 输出具体 row/col 布局树（写回 spec.layout，删掉 spec.widgets）。
 *
 * 原则：
 * - 显式 layout 原样保留，不介入；
 * - 自动选型必须给出原因（info），--json 暴露 layoutRecipe；
 * - 放不下的组件进底部补充区并告警，绝不静默丢弃。
 */

import { flattenWidgets, resolveLayout, resolveStage } from './layout.mjs'
import { extractSignals, pickRecipe, categorize, RECIPE_IDS } from './recipes.mjs'
import { getWidgetDef } from './widgets/index.mjs'

export { RECIPE_IDS }

export function isAutoLayout(spec) {
  if (!spec || typeof spec !== 'object') return false
  if (spec.layout === 'auto') return true
  return spec.layout === undefined && Array.isArray(spec.widgets) && spec.widgets.length > 0
}

function describeWidget(widget) {
  return widget?.id || widget?.title || widget?.type || '组件'
}

function describeSignals(signals) {
  const parts = []
  if (signals.mapCount) parts.push(`地图×${signals.mapCount}`)
  if (signals.kpiCount) parts.push(`KPI×${signals.kpiCount}`)
  if (signals.chartCount) parts.push(`图表×${signals.chartCount}`)
  if (signals.listCount) parts.push(`列表×${signals.listCount}`)
  if (signals.statusCount) parts.push(`状态墙×${signals.statusCount}`)
  if (signals.tableCount) parts.push(`表格×${signals.tableCount}`)
  if (signals.flowCount) parts.push(`流程×${signals.flowCount}`)
  if (signals.timelineCount) parts.push(`时间轴×${signals.timelineCount}`)
  if (signals.rankCount) parts.push(`排行×${signals.rankCount}`)
  if (signals.heroCount) parts.push(`中心件×${signals.heroCount}`)
  return parts.join(' + ') || '组件集合'
}

/** 求解后仍低于组件最小尺寸的节点（用于一次拟合） */
function undersized(tree, stage) {
  let resolved
  try {
    resolved = resolveLayout(tree, null, stage)
  }
  catch {
    return []
  }
  return resolved
    .filter(({ node, rect }) => {
      const min = getWidgetDef(node.type)?.minSize
      return !!min && (rect.w < min[0] || rect.h < min[1])
    })
    .map(({ node }) => node)
}

/** 把没有进入主槽位的组件放进底部补充区；补充区与主区等权，统一宽度 */
function finalize(tree, extras) {
  if (!extras.length) return tree
  for (const widget of extras) widget.weight = 1
  const extraRow = { type: 'row', weight: 1, children: extras }
  return tree.type === 'col'
    ? { ...tree, children: [...tree.children, extraRow] }
    : { type: 'col', children: [tree, extraRow] }
}

/** 评估一次“主树 + 补充区”的候选方案 */
function candidate(tree, widgets, smallSet, stage) {
  const used = new Set(flattenWidgets(tree))
  const extras = widgets.filter(widget => !used.has(widget))
  const finalTree = finalize(tree, extras)
  return {
    tree: finalTree,
    extras,
    smallSet,
    count: undersized(finalTree, stage).length,
  }
}

/**
 * 展开自动布局。
 * @returns {null | {recipe, label, info, warnings, ...}} 未触发自动布局时返回 null
 */
export function expandAutoLayout(spec, options = {}) {
  if (!spec || typeof spec !== 'object') return null
  // 显式布局树优先；不介入，也不删除 widgets（冲突留给 validate 报错）
  if (spec.layout && typeof spec.layout === 'object') return null
  if (!isAutoLayout(spec)) return null

  const widgets = Array.isArray(spec.widgets) ? spec.widgets.filter(Boolean) : []
  if (!widgets.length) return null

  const stage = resolveStage(spec)
  const signals = extractSignals(spec, widgets)
  const choice = pickRecipe(signals, options.layoutRecipe)
  if (!choice.recipe) {
    const err = new Error(choice.error || '未知布局配方')
    err.code = 'E_LAYOUT_RECIPE'
    throw err
  }

  // 记录用户显式写的 weight；两次候选构建前恢复，避免上一轮的槽位权重串到下一轮
  const userWeights = new Map(widgets.map(widget => [widget, widget.weight]))
  const resetWeights = () => {
    for (const [widget, weight] of userWeights) {
      if (weight === undefined) delete widget.weight
      else widget.weight = weight
    }
  }

  resetWeights()
  const originalTree = choice.recipe.build(signals, categorize(widgets))
  const originalSmall = new Set(undersized(originalTree, stage))
  let best = candidate(originalTree, widgets, new Set(), stage)

  // 一次拟合：把主槽位里尺寸不达标的组件移到底部补充区后重建一次；
  // 只有确实减少尺寸问题才采用，避免“拟合反而更糟”。
  if (originalSmall.size) {
    const kept = widgets.filter(widget => !originalSmall.has(widget))
    if (kept.length) {
      resetWeights()
      const nextSignals = extractSignals(spec, kept)
      const adjustedTree = choice.recipe.build(nextSignals, categorize(kept))
      const adjusted = candidate(adjustedTree, widgets, originalSmall, stage)
      if (adjusted.count < best.count) best = adjusted
    }
  }

  const { tree, extras: extra, smallSet } = best

  spec.layout = tree
  delete spec.widgets

  const moved = extra.filter(widget => smallSet.has(widget))
  const leftover = extra.filter(widget => !smallSet.has(widget))
  const warnings = []
  if (leftover.length) {
    warnings.push(`自动布局：${leftover.length} 个组件未匹配主槽位，已放入底部补充区（${leftover.map(describeWidget).join('、')}）`)
  }
  if (moved.length) {
    warnings.push(`自动布局：${moved.length} 个组件在主槽位尺寸不足，已放入底部补充区（${moved.map(describeWidget).join('、')}）`)
  }

  const label = choice.recipe.label
  const detail = `检测到 ${describeSignals(signals)}`
  const info = choice.forced
    ? `布局强制指定：${choice.recipe.id}（${label}）`
    : choice.fallback
      ? `布局自动选型：${detail}，没有明显偏向，回退 ${choice.recipe.id}（${label}）`
      : `布局自动选型：${detail} → ${choice.recipe.id}（${label}）`

  return {
    recipe: choice.recipe.id,
    label,
    description: choice.recipe.description,
    score: choice.score,
    forced: !!choice.forced,
    fallback: !!choice.fallback,
    adjusted: moved.length > 0,
    extra: extra.map(describeWidget),
    signals,
    info,
    warnings,
  }
}
