/**
 * 布局密度拟合：把显式 row/col 的权重按组件最小尺寸重新分配。
 * 只调整权重，不改变组件顺序；适合 20+ 模块、面板被压到最小尺寸以下的场景。
 */
import { getWidgetDef } from './widgets/index.mjs'

const GAP = 8
function leafMin(node) {
  const min = getWidgetDef(node?.type)?.minSize || [120, 80]
  return { w: min[0], h: min[1] }
}
function minOf(node) {
  if (!node || typeof node !== 'object') return { w: 120, h: 80 }
  if (node.type === 'row' || node.type === 'col') {
    const kids = (node.children || []).filter(Boolean)
    if (!kids.length) return { w: 120, h: 80 }
    const mins = kids.map(minOf)
    if (node.type === 'row') {
      return { w: mins.reduce((a, m) => a + m.w, 0) + GAP * (kids.length - 1), h: Math.max(...mins.map(m => m.h)) }
    }
    return { w: Math.max(...mins.map(m => m.w)), h: mins.reduce((a, m) => a + m.h, 0) + GAP * (kids.length - 1) }
  }
  if (node.type === 'grid' || node.type === 'stage' || node.type === 'orbit' || node.type === 'rail' || node.type === 'hero-rails') {
    return { w: 320, h: 240 }
  }
  return leafMin(node)
}
export function fitDensity(tree, options = {}) {
  const gap = Number(options.gap) || GAP
  const clone = JSON.parse(JSON.stringify(tree))
  let changed = 0
  function walk(node) {
    if (!node || typeof node !== 'object') return
    if (node.type === 'row' || node.type === 'col') {
      const kids = (node.children || []).filter(Boolean)
      if (kids.length > 1) {
        for (const child of kids) walk(child)
        const mins = kids.map(minOf)
        const total = mins.reduce((a, m) => a + (node.type === 'row' ? m.w : m.h), 0) + gap * (kids.length - 1)
        if (total > 0) {
          kids.forEach((child, i) => {
            const next = Math.max(0.2, (node.type === 'row' ? mins[i].w : mins[i].h))
            if (child.weight !== next) { child.weight = next; changed += 1 }
          })
        }
      }
      return
    }
    if (node.type === 'stage') {
      if (node.base) walk(node.base)
      for (const item of node.overlay || []) walk(item)
    }
    else if (node.type === 'hero-rails') {
      for (const key of ['hero', 'top', 'left', 'right', 'bottom']) {
        const v = node[key]
        if (Array.isArray(v)) v.forEach(walk)
        else if (v) walk(v)
      }
    }
    else if (node.type === 'orbit') {
      walk(node.center)
      for (const item of node.ring || []) walk(item)
    }
    else {
      for (const child of node.children || []) walk(child)
    }
  }
  walk(clone)
  return { tree: clone, changed }
}
