/**
 * 数据完整性判断。
 *
 * 用于两条路径：
 * - --require-data：渲染前发现缺数据的组件，直接报错，绝不编造；
 * - --no-demo：缺数据的组件渲染「暂无数据」，而不是空白或 undefined。
 *
 * 具体判断交给组件注册表，避免这里再维护一份类型 switch。
 */

import { flattenWidgets } from './layout.mjs'
import { getWidgetDef, hasWidgetData } from './widgets/index.mjs'

export { hasWidgetData }

export function isDataWidget(type) {
  return !!getWidgetDef(type)?.dataWidget
}

/** 返回所有缺数据的组件（只统计需要数据的类型）。 */
export function findMissingData(doc) {
  return flattenWidgets(doc.layout)
    .filter(w => !w.hidden && isDataWidget(w.type) && !hasWidgetData(w))
    .map(w => ({ id: w.id, type: w.type, title: w.title || '' }))
}
