/**
 * 演示数据兜底。
 *
 * 具体每个组件补什么字段，由注册表里的 demo() 决定；
 * 这里只负责按组件 id 播种，保证同一份 spec 重复渲染结果一致。
 */

import { flattenWidgets } from './layout.mjs'
import { fillWidgetDemo } from './widgets/index.mjs'

function rng(seed) {
  let s = 2166136261
  for (const ch of String(seed)) s = Math.imul(s ^ ch.charCodeAt(0), 16777619) >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** 绑定已解析但结果为空的组件不应补演示数据，否则筛选态会伪造业务对象 */
function isBoundEmpty(widget) {
  if (widget.bind === undefined) return false
  if (Array.isArray(widget.rows) && widget.rows.length === 0) return true
  if (Array.isArray(widget.items) && widget.items.length === 0) return true
  if (Array.isArray(widget.series) && (
    widget.series.length === 0
    || widget.series.every(item => !Array.isArray(item?.data) || item.data.length === 0)
  )) return true
  if (Array.isArray(widget.categories) && widget.categories.length === 0) return true
  return false
}

/** 给缺失数据的组件补演示数据；已有字段一律不覆盖 */
export function fillDemo(spec, { disabled = false } = {}) {
  if (disabled) return spec
  // 只克隆 layout：datasets/records 在渲染阶段只读，整份深拷贝会随数据量线性变慢
  const clone = {
    ...spec,
    layout: spec.layout === undefined ? undefined : JSON.parse(JSON.stringify(spec.layout)),
  }
  for (const w of flattenWidgets(clone.layout)) {
    if (!w || typeof w !== 'object' || w.hidden) continue
    if (isBoundEmpty(w)) continue
    const rand = rng(`${w.id || ''}:${w.type || ''}:${w.title || ''}`)
    fillWidgetDemo(w, rand)
  }
  return clone
}
