/**
 * 1920×1080 舞台的弹性布局求解。
 *
 * spec 里的 layout 只描述结构与权重，渲染器负责算出每个组件的绝对矩形。
 * 容器：{ type: 'row' | 'col', gap?, weight?, children: [] }
 * 组件：{ type: 'kpi' | 'chart' | ..., weight? }
 */

export const STAGE = { width: 1920, height: 1080 }

export const FRAME = {
  padding: 24,
  header: { x: 24, y: 16, w: 1872, h: 78 },
  body: { x: 24, y: 104, w: 1872, h: 938 },
  footer: { x: 24, y: 1052, w: 1872, h: 16 },
}

export const CONTAINER_TYPES = new Set(['row', 'col'])

const DEFAULT_GAP = 14
export const MAX_DEPTH = 6

export function isContainer(node) {
  return !!node && CONTAINER_TYPES.has(node.type)
}

/** 把布局树摊平为 [{ node, rect, depth }] */
export function resolveLayout(root, rect = FRAME.body) {
  const out = []
  walk(root, rect, out, 1)
  return out
}

function walk(node, rect, out, depth) {
  if (!node || typeof node !== 'object') return
  if (depth > MAX_DEPTH) {
    throw new Error(`布局嵌套超过 ${MAX_DEPTH} 层：${node.type || node.id || '未命名容器'}`)
  }

  if (!isContainer(node)) {
    out.push({ node, rect, depth })
    return
  }

  const children = Array.isArray(node.children) ? node.children.filter(Boolean) : []
  if (!children.length) return

  const gap = Number.isFinite(node.gap) ? Math.max(0, node.gap) : DEFAULT_GAP
  const weights = children.map(c => {
    const w = Number(c?.weight)
    return Number.isFinite(w) && w > 0 ? w : 1
  })
  const total = weights.reduce((a, b) => a + b, 0)
  const horizontal = node.type === 'row'
  const available = (horizontal ? rect.w : rect.h) - gap * (children.length - 1)
  if (available <= 0) return

  let offset = horizontal ? rect.x : rect.y
  children.forEach((child, i) => {
    const size = (available * weights[i]) / total
    const childRect = horizontal
      ? { x: offset, y: rect.y, w: size, h: rect.h }
      : { x: rect.x, y: offset, w: rect.w, h: size }
    walk(child, childRect, out, depth + 1)
    offset += size + gap
  })
}

/** 遍历 spec 中所有组件节点（与布局求解无关，用于校验/补数据） */
export function flattenWidgets(node, out = []) {
  if (!node || typeof node !== 'object') return out
  if (isContainer(node)) {
    for (const child of node.children || []) flattenWidgets(child, out)
    return out
  }
  out.push(node)
  return out
}

export function assignIds(spec) {
  const seen = new Set()
  let seq = 0
  const widgets = flattenWidgets(spec.layout)
  for (const w of widgets) {
    seq += 1
    if (!w.id || seen.has(w.id)) {
      let id = `w-${seq}`
      while (seen.has(id)) id = `${id}x`
      w.id = id
    }
    seen.add(w.id)
  }
  return spec
}
