/**
 * 组件注册表。
 *
 * 每个组件类型在 ./<type>.mjs 里声明一次：
 *   render / hasData / demo / validate / numbers + 最小尺寸、是否需要标题。
 * 渲染、演示数据、校验、审计都从这里取，不再各自 switch。
 */

import chart from './chart.mjs'
import custom from './custom.mjs'
import image from './image.mjs'
import kpi from './kpi.mjs'
import list from './list.mjs'
import map from './map.mjs'
import progress from './progress.mjs'
import rank from './rank.mjs'
import status from './status.mjs'
import table from './table.mjs'
import text from './text.mjs'
import timeline from './timeline.mjs'
import { esc, panel } from './shared.mjs'

export { esc } from './shared.mjs'

const DEFS = [kpi, chart, map, rank, table, progress, timeline, status, list, text, custom, image]

const BY_TYPE = new Map()
const TYPES = []
for (const def of DEFS) {
  TYPES.push(def.type)
  BY_TYPE.set(def.type, def)
  for (const alias of def.aliases || []) {
    TYPES.push(alias)
    BY_TYPE.set(alias, def)
  }
}

export const WIDGET_TYPES = TYPES

export function getWidgetDef(type) {
  return BY_TYPE.get(type) || null
}

export function isDataWidget(type) {
  return !!getWidgetDef(type)?.dataWidget
}

export function hasWidgetData(node) {
  const def = getWidgetDef(node?.type)
  return def ? def.hasData(node) : true
}

export function renderWidget(node, rect, ctx) {
  // --no-demo 且没有真实数据：明确显示空状态，不渲染空图或 undefined
  if (isDataWidget(node.type) && !hasWidgetData(node)) {
    return panel(node, rect, '<div class="placeholder">暂无数据</div>', ctx, { className: `w-${node.type}` })
  }
  const def = getWidgetDef(node.type)
  if (!def) {
    return panel(node, rect, `<div class="placeholder">未知组件类型：${esc(node.type)}</div>`, ctx)
  }
  return def.render(node, rect, ctx)
}

export function fillWidgetDemo(node, rand) {
  getWidgetDef(node.type)?.demo?.(node, rand)
}

export function validateWidgetData(node, label, ctx) {
  getWidgetDef(node.type)?.validate?.(node, label, ctx)
}
