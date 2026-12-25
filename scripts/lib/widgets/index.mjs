/**
 * 组件注册表。
 *
 * 每个组件类型在 ./<type>.mjs 里声明一次：
 *   render / hasData / demo / validate / numbers + 最小尺寸、是否需要标题。
 * 渲染、演示数据、校验、审计都从这里取，不再各自 switch。
 */

import art from './art.mjs'
import calendar from './calendar.mjs'
import chart from './chart.mjs'
import custom from './custom.mjs'
import dock from './dock.mjs'
import figure from './figure.mjs'
import globe from './globe.mjs'
import media from './media.mjs'
import selector from './selector.mjs'
import flow from './flow.mjs'
import gantt from './gantt.mjs'
import hero from './hero.mjs'
import image from './image.mjs'
import insight from './insight.mjs'
import kpi from './kpi.mjs'
import list from './list.mjs'
import map from './map.mjs'
import metrics from './metrics.mjs'
import profile from './profile.mjs'
import progress from './progress.mjs'
import rank from './rank.mjs'
import scene from './scene.mjs'
import status from './status.mjs'
import table from './table.mjs'
import text from './text.mjs'
import ticker from './ticker.mjs'
import timeline from './timeline.mjs'
import { esc, panel } from './shared.mjs'

export { esc } from './shared.mjs'

const DEFS = [kpi, chart, map, globe, rank, table, metrics, profile, progress, timeline, ticker, status, list, flow, gantt, scene, figure, hero, text, custom, art, image, media, dock, selector, insight, calendar]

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
  // 状态覆盖里可以隐藏组件；仍然保留 data-id 占位节点，运行时靠它换回可见内容。
  // seq 也要递增：否则同一状态里后续组件的入场延迟会与其它状态错开，组件池无法复用。
  if (node.hidden) {
    ctx.seq = (ctx.seq || 0) + 1
    return `<section class="w is-hidden" hidden data-id="${esc(node.id)}"></section>`
  }
  // --no-demo 且没有真实数据：明确显示空状态，不渲染空图或 undefined
  if (isDataWidget(node.type) && !hasWidgetData(node)) {
    const text = node.emptyText || '暂无数据'
    const hint = node.emptyHint ? `<div class="empty-hint">${esc(node.emptyHint)}</div>` : ''
    // emptyTone 让「无预警」「无滞后」这类空态用正向/告警语义色，而不是灰色缺口
    const tone = ['ok', 'warn', 'bad', 'info'].includes(node.emptyTone) ? ` is-${node.emptyTone}` : ''
    return panel(node, rect, `<div class="placeholder${tone}">${esc(text)}${hint}</div>`, ctx, { className: `w-${node.type}` })
  }
  const def = getWidgetDef(node.type)
  if (!def) {
    return panel(node, rect, `<div class="placeholder">未知组件类型：${esc(node.type)}</div>`, ctx)
  }
  return def.render(node, rect, ctx)
}

export function fillWidgetDemo(node, rand) {
  // 显式写了 emptyText / emptyTone 表示「这就是空态」，不要再用演示数据盖掉；
  // 例如「无预警」绿色安全态、接口未返回时的占位。
  if (node.emptyText || node.emptyTone) return
  getWidgetDef(node.type)?.demo?.(node, rand)
}

export function validateWidgetData(node, label, ctx) {
  getWidgetDef(node.type)?.validate?.(node, label, ctx)
}
