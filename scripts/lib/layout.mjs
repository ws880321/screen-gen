/**
 * 1920×1080 舞台的布局求解。
 *
 * spec 里的 layout 只描述结构与权重，渲染器负责算出每个组件的绝对矩形。
 * 弹性容器：{ type: 'row' | 'col', gap?, weight?, children: [] }
 * 命名网格：{ type: 'grid', columns, rows, areas, children: [] }
 * 组件：    { type: 'kpi' | 'chart' | ..., weight? }
 */

export const STAGE = { width: 1920, height: 1080 }

export const FRAME = {
  padding: 24,
  header: { x: 24, y: 16, w: 1872, h: 78 },
  body: { x: 24, y: 104, w: 1872, h: 938 },
  footer: { x: 24, y: 1052, w: 1872, h: 16 },
}

export const CONTAINER_TYPES = new Set(['row', 'col', 'grid'])

const DEFAULT_GAP = 14
export const MAX_DEPTH = 6
export const GRID_MAX_CHILDREN = 16

export function isContainer(node) {
  return !!node && CONTAINER_TYPES.has(node.type)
}

/* ---------------- 命名网格 ---------------- */

function parseTrack(item, label, index, errors) {
  if (typeof item === 'number') {
    if (!Number.isFinite(item) || item <= 0) {
      errors.push(`${label}[${index}] 必须是正数`)
      return { weight: 1, fixed: 0 }
    }
    return { weight: item, fixed: 0 }
  }
  const text = String(item).trim()
  const fr = text.match(/^(\d+(?:\.\d+)?)fr$/)
  if (fr) {
    // 0fr 是合法的零宽占位轨道，不能当成 1fr
    const weight = Number(fr[1])
    return { weight: Number.isFinite(weight) ? weight : 1, fixed: 0 }
  }
  const px = text.match(/^(\d+(?:\.\d+)?)px$/)
  if (px) return { weight: 0, fixed: Number(px[1]) }
  if (text === 'auto') return { weight: 1, fixed: 0 }
  errors.push(`${label}[${index}] 无法识别 "${text}"（支持 1 / 1.5fr / 240px / auto）`)
  return { weight: 1, fixed: 0 }
}

function parseTracks(value, expected, label, errors) {
  if (value === undefined) return Array.from({ length: expected }, () => ({ weight: 1, fixed: 0 }))
  if (typeof value === 'number') {
    if (!Number.isInteger(value) || value <= 0) {
      errors.push(`${label} 必须是正整数或轨道数组`)
      return Array.from({ length: expected }, () => ({ weight: 1, fixed: 0 }))
    }
    if (value !== expected) errors.push(`${label} 声明 ${value} 条轨道，但 areas 有 ${expected} 条`)
    return Array.from({ length: expected }, () => ({ weight: 1, fixed: 0 }))
  }
  const list = Array.isArray(value) ? value : String(value).trim().split(/\s+/).filter(Boolean)
  if (list.length !== expected) {
    errors.push(`${label} 有 ${list.length} 条轨道，但 areas 有 ${expected} 条`)
  }
  const tracks = list.map((item, i) => parseTrack(item, label, i, errors))
  while (tracks.length < expected) tracks.push({ weight: 1, fixed: 0 })
  return tracks
}

function parseAreaRows(areas, errors) {
  if (!Array.isArray(areas) || !areas.length) {
    errors.push('grid 缺少 areas（命名区域矩阵）')
    return []
  }
  return areas.map((row, i) => {
    const cells = Array.isArray(row) ? row.map(String) : String(row).trim().split(/\s+/).filter(Boolean)
    if (!cells.length) errors.push(`areas[${i}] 为空行`)
    return cells
  })
}

/**
 * 解析并校验网格，不计算像素。
 * @returns {{errors: string[], rows: Array, cols: number, placements: Map<string, {r0:number,c0:number,r1:number,c1:number}>}}
 */
export function analyzeGrid(node) {
  const errors = []
  const children = Array.isArray(node.children) ? node.children.filter(Boolean) : []
  const byId = new Map()
  for (const child of children) {
    if (!child.id) {
      errors.push(`grid 的子组件必须有 id（areas 靠 id 定位）：${child.type || '未命名组件'}`)
      continue
    }
    if (byId.has(child.id)) errors.push(`grid 内组件 id 重复：${child.id}`)
    byId.set(child.id, child)
  }

  const rows = parseAreaRows(node.areas, errors)
  const cols = rows.reduce((max, row) => Math.max(max, row.length), 0)
  for (let r = 0; r < rows.length; r += 1) {
    if (rows[r].length !== cols) errors.push(`areas[${r}] 有 ${rows[r].length} 列，其它行是 ${cols} 列`)
  }

  // 每个名字占据的单元格
  const cells = new Map()
  for (let r = 0; r < rows.length; r += 1) {
    for (let c = 0; c < rows[r].length; c += 1) {
      const name = rows[r][c]
      if (!name || name === '.') continue
      if (!cells.has(name)) cells.set(name, [])
      cells.get(name).push([r, c])
    }
  }

  const placements = new Map()
  for (const [name, list] of cells) {
    if (!byId.has(name)) {
      errors.push(`areas 引用了不存在的组件 id "${name}"`)
      continue
    }
    const r0 = Math.min(...list.map(([r]) => r))
    const r1 = Math.max(...list.map(([r]) => r))
    const c0 = Math.min(...list.map(([, c]) => c))
    const c1 = Math.max(...list.map(([, c]) => c))
    const area = (r1 - r0 + 1) * (c1 - c0 + 1)
    if (area !== list.length) {
      errors.push(`areas 中 "${name}" 占据的区域不是矩形`)
      continue
    }
    placements.set(name, { r0, r1, c0, c1 })
  }

  for (const [id] of byId) {
    if (!cells.has(id)) errors.push(`组件 "${id}" 没有放进 areas`)
  }
  if (children.length > GRID_MAX_CHILDREN) {
    errors.push(`grid 子组件 ${children.length} 个，超过上限 ${GRID_MAX_CHILDREN}`)
  }

  parseTracks(node.columns, cols, 'grid.columns', errors)
  parseTracks(node.rows, rows.length, 'grid.rows', errors)

  return { errors, rows, cols, placements, byId }
}

function trackSizes(tracks, total, gap, label, errors) {
  const fixed = tracks.reduce((sum, t) => sum + t.fixed, 0)
  const weights = tracks.reduce((sum, t) => sum + t.weight, 0)
  // 用 epsilon 容忍浮点误差：恰好填满（available === 0）是合法布局
  const available = total - gap * (tracks.length - 1) - fixed
  if (available < -1e-6) {
    errors.push(`${label} 固定尺寸与 gap 超出可用空间`)
    return Array.from({ length: tracks.length }, () => Math.max(0, total / tracks.length))
  }
  const unit = weights > 0 ? Math.max(0, available) / weights : 0
  return tracks.map(t => (t.fixed > 0 ? t.fixed : t.weight * unit))
}

function walkGrid(node, rect, out, depth) {
  const analysis = analyzeGrid(node)
  if (analysis.errors.length) throw new Error(analysis.errors[0])

  const gap = Number.isFinite(node.gap) ? Math.max(0, node.gap) : DEFAULT_GAP
  const trackErrors = []
  const colSizes = trackSizes(
    parseTracks(node.columns, analysis.cols, 'grid.columns', trackErrors),
    rect.w,
    gap,
    'grid.columns',
    trackErrors,
  )
  const rowSizes = trackSizes(
    parseTracks(node.rows, analysis.rows.length, 'grid.rows', trackErrors),
    rect.h,
    gap,
    'grid.rows',
    trackErrors,
  )
  if (trackErrors.length) throw new Error(trackErrors[0])

  const xs = []
  let x = rect.x
  for (const size of colSizes) {
    xs.push(x)
    x += size + gap
  }
  const ys = []
  let y = rect.y
  for (const size of rowSizes) {
    ys.push(y)
    y += size + gap
  }

  for (const [id, p] of analysis.placements) {
    const child = analysis.byId.get(id)
    const childRect = {
      x: xs[p.c0],
      y: ys[p.r0],
      w: xs[p.c1] + colSizes[p.c1] - xs[p.c0],
      h: ys[p.r1] + rowSizes[p.r1] - ys[p.r0],
    }
    walk(child, childRect, out, depth + 1)
  }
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

  if (node.type === 'grid') {
    walkGrid(node, rect, out, depth)
    return
  }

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
  const global = new Set()
  let seq = 0
  // 状态覆盖布局允许复用主布局的组件 id（同一个槽位在不同系统里可以同名），
  // 只给缺 id 的组件补，且避开全局已用 id
  function assign(layout) {
    if (!layout || typeof layout !== 'object') return
    const local = new Set()
    for (const w of flattenWidgets(layout)) {
      seq += 1
      if (!w.id || local.has(w.id)) {
        let id = `w-${seq}`
        while (global.has(id)) id = `${id}x`
        w.id = id
      }
      local.add(w.id)
      global.add(w.id)
    }
  }
  assign(spec.layout)
  const state = spec.state && typeof spec.state === 'object' ? spec.state : null
  if (state) {
    for (const axis of Object.values(state.axes || {})) {
      if (!axis || !Array.isArray(axis.options)) continue
      for (const option of axis.options) {
        if (option && typeof option === 'object') assign(option.layout)
      }
    }
    for (const scene of Array.isArray(state.scenes) ? state.scenes : []) {
      if (scene && typeof scene === 'object') assign(scene.layout)
    }
  }
  return spec
}
