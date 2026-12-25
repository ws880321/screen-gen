/**
 * 组件内容测量（Measure pass）：根据组件类型与数据条数估算固有尺寸。
 *
 * 布局求解仍是确定性的权重/轨道求解；measureWidget 为内容感知布局提供
 * 「这个组件至少需要多大才能把内容放下」的依据，供 checkRects 诊断与
 * autoFitSpec 权重拟合使用，不改变已有布局结果。
 */

import { getWidgetDef } from './widgets/index.mjs'

const TITLE_H = 46
const BODY_PAD = 32
const DEFAULT_ROW_H = 30

function int(value, fallback) {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

function itemCount(node) {
  if (Array.isArray(node.rows)) return node.rows.length
  if (Array.isArray(node.items)) return node.items.length
  if (Array.isArray(node.groups)) return node.groups.reduce((sum, group) => sum + (group?.items?.length || 0), 0)
  if (Array.isArray(node.categories)) return node.categories.length
  return 0
}

function columnCount(node) {
  const value = Array.isArray(node.columns) ? node.columns.length : int(node.columns, 0)
  return value > 0 ? value : 0
}

/**
 * @returns {{ min: {w:number,h:number}, preferred: {w:number,h:number}, units: number, reason: string }}
 */
export function measureWidget(node) {
  const type = node?.type || 'unknown'
  const def = getWidgetDef(type)
  const min = def?.minSize || [120, 80]
  let preferredW = min[0]
  let preferredH = min[1]
  let units = itemCount(node)
  let reason = 'minSize'

  const headerH = node?.title ? TITLE_H : 10
  const bodyPad = def?.needsTitle === false ? 0 : BODY_PAD

  if (type === 'table') {
    const rows = Array.isArray(node?.rows) ? node.rows.length : 0
    const rowH = Math.max(20, Math.min(40, int(node?.rowHeight, DEFAULT_ROW_H)))
    // 与 table.mjs 的 maxAtOnce 保持同一口径：标题/内边距 + 行高
    const overhead = (node?.title ? TITLE_H : 10) + BODY_PAD
    const cols = columnCount(node)
    preferredH = overhead + Math.min(rows, 20) * rowH
    preferredW = Math.max(min[0], cols ? Math.min(760, 120 + cols * 96) : min[0])
    units = rows
    reason = `rows ${rows} × rowHeight ${rowH} + 标题/内边距`
  }
  else if (type === 'rank' || type === 'list') {
    const count = Array.isArray(node?.items) ? node.items.length : 0
    preferredH = headerH + bodyPad + count * 34
    units = count
    reason = `${type} items ${count} × 34px`
  }
  else if (type === 'timeline') {
    const count = Array.isArray(node?.items) ? node.items.length : 0
    preferredH = headerH + bodyPad + count * 38
    units = count
    reason = `timeline items ${count} × 38px`
  }
  else if (type === 'gantt') {
    const count = Array.isArray(node?.tasks) ? node.tasks.length : 0
    preferredH = headerH + bodyPad + 22 + count * 24
    preferredW = Math.max(min[0], 420)
    units = count
    reason = `gantt tasks ${count} × 24px`
  }
  else if (type === 'progress') {
    const count = Array.isArray(node?.items) ? node.items.length : 0
    preferredH = headerH + bodyPad + count * 32
    units = count
    reason = `progress items ${count} × 32px`
  }
  else if (type === 'status') {
    const count = Array.isArray(node?.items) ? node.items.length : 0
    const cols = Math.max(1, int(node?.columns, 2))
    const rows = Math.ceil(count / cols)
    preferredH = headerH + bodyPad + rows * 86
    units = count
    reason = `status ${count} 项 / ${cols} 列 × 86px`
  }
  else if (type === 'metrics') {
    const count = Array.isArray(node?.items) ? node.items.length : 0
    const cols = Math.max(1, int(node?.columns, 2))
    const rows = Math.ceil(count / cols)
    preferredH = headerH + bodyPad + rows * 76
    units = count
    reason = `metrics ${count} 项 / ${cols} 列 × 76px`
  }
  else if (type === 'chart') {
    const kind = node?.kind || 'line'
    if (kind === 'pie' || kind === 'donut') {
      const count = Array.isArray(node?.items) ? node.items.length : 0
      // 与 chart.mjs capacity 保持一致：宽度不足 340 或类别 >8 时图例堆叠
      preferredW = Math.max(min[0], 360, Math.min(520, 120 + count * 34))
      const narrow = preferredW < 340 || count > 8
      const rowsNeeded = narrow ? Math.ceil(count / 2) : count
      preferredH = 54 + (narrow ? rowsNeeded * 20 + 54 : rowsNeeded * 26 - 8)
      units = count
      reason = `pie items ${count}（图例 ${narrow ? '堆叠' : '单列'}）`
    }
    else {
      const categories = Array.isArray(node?.categories) ? node.categories.length : 0
      const series = Array.isArray(node?.series) ? node.series.length : 0
      preferredH = Math.max(min[1], 220 + Math.min(series, 6) * 4)
      preferredW = Math.max(min[0], categories > 8 ? Math.min(720, 200 + categories * 28) : min[0])
      units = categories || series
      reason = `chart ${kind} categories ${categories} / series ${series}`
    }
  }
  else if (type === 'map') {
    // 地图按短边等比缩放：偏好 1.4:1 的常见宽高比，宽度由父容器决定
    preferredW = Math.max(min[0], 520)
    preferredH = Math.max(min[1], Math.round(preferredW / 1.4))
    reason = 'map 目标宽高比 1.4:1'
  }
  else if (def?.minSize) {
    preferredW = min[0]
    preferredH = min[1]
  }

  return {
    min: { w: min[0], h: min[1] },
    preferred: { w: Math.round(preferredW), h: Math.round(preferredH) },
    units,
    reason,
  }
}
