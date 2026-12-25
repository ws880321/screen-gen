/**
 * 设计舞台的布局求解；默认 1920×1080，stage.design 可切换 2K/4K 信息容量。
 *
 * spec 里的 layout 只描述结构与权重，渲染器负责算出每个组件的绝对矩形。
 * 弹性容器：{ type: 'row' | 'col', gap?, weight?, children: [] }
 * 命名网格：{ type: 'grid', columns, rows, areas, children: [] }
 * 环绕容器：{ type: 'orbit', center, ring: [], startAngle?, gap? }
 * 自由画布：{ type: 'layers', coord?: 'body'|'stage', children: [{ ...node, rect: { x, y, w, h } }] }
 * 组件：    { type: 'kpi' | 'chart' | ..., weight? }
 */

import { headerFrameOffsets } from './header.mjs'
import { shellOffsets } from './shell.mjs'

export const STAGE = { width: 1920, height: 1080, outputWidth: 1920, outputHeight: 1080, scale: 1, density: 'comfortable' }

function stagePair(value, fallback) {
  if (Array.isArray(value) && value.length >= 2) {
    const width = Number(value[0])
    const height = Number(value[1])
    if (Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0) return { width, height }
  }
  if (value && typeof value === 'object') {
    const width = Number(value.width)
    const height = Number(value.height)
    if (Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0) return { width, height }
  }
  return fallback
}

/**
 * 设计舞台与输出分辨率。
 *
 * stage.output : 输出画布（默认等同 design）
 * stage.design : 布局求解使用的设计坐标（默认 1920×1080）
 * stage.density: comfortable / compact / dense；未写 design 时按档位从输出宽度反推
 *
 * 例：output 3840×2160 + density compact → design 2560×1440，UI 实际放大 1.5×。
 */
export function resolveStage(spec = {}) {
  const cfg = spec?.stage && typeof spec.stage === 'object' ? spec.stage : {}
  const density = ['comfortable', 'compact', 'dense'].includes(cfg.density) ? cfg.density : 'comfortable'
  const outputInput = cfg.output ?? cfg.size ?? (cfg.width && cfg.height ? { width: cfg.width, height: cfg.height } : null)
  const explicitOutput = outputInput ? stagePair(outputInput, null) : null
  let design = cfg.design ? stagePair(cfg.design, null) : null
  if (!design && explicitOutput) {
    const baseWidth = density === 'dense' ? 3072 : density === 'compact' ? 2560 : 1920
    const width = Math.min(baseWidth, explicitOutput.width)
    design = { width, height: Math.round(width * explicitOutput.height / explicitOutput.width) }
  }
  if (!design) design = { width: 1920, height: 1080 }
  const output = explicitOutput || { width: design.width, height: design.height }
  return {
    ...design,
    outputWidth: output.width,
    outputHeight: output.height,
    scale: output.width / design.width,
    density,
  }
}

export function frameFor(stage = STAGE, options = {}) {
  const padding = 24
  // v6 A3：below-title 页签需要额外一行，内容区整体下移，避免压住标题/副标题。
  const headerExtra = Math.max(0, Number(options.headerExtra) || 0)
  // v6 A6：底部导航独立预留带，内容区缩短，导航不再贴舞台底。
  const bottomExtra = Math.max(0, Number(options.bottomExtra) || 0)
  // v7 Phase 2：多页 Shell 左侧导航 / 底部信息栏预留空间
  const leftExtra = Math.max(0, Number(options.leftExtra) || 0)
  return {
    padding,
    // v7：头部 74px 垂直居中 + 内容区从 94px 开始，减少头部下方空白并把空间让给组件
    header: { x: padding, y: 10, w: stage.width - padding * 2, h: 74 + headerExtra },
    body: {
      x: padding + leftExtra,
      y: 94 + headerExtra,
      w: stage.width - padding * 2 - leftExtra,
      h: stage.height - 132 - headerExtra - bottomExtra,
    },
    footer: { x: padding, y: stage.height - 28, w: stage.width - padding * 2, h: 16 },
  }
}

export function stageCssVars(stage = STAGE) {
  return `--stage-w:${stage.width}px;--stage-h:${stage.height}px;--stage-scale:${stage.scale};`
}

export const FRAME = frameFor(STAGE)

/** 按文档头部模式取帧：below-title 下移内容区，底部导航缩短内容区 */
export function frameForDoc(doc, state = null, stage = null) {
  const resolvedStage = stage || resolveStage(doc)
  const { headerExtra, bottomExtra } = headerFrameOffsets(doc, state, { stage: resolvedStage })
  const shell = shellOffsets(doc)
  return frameFor(resolvedStage, {
    headerExtra,
    bottomExtra: bottomExtra + shell.bottom,
    leftExtra: shell.left,
  })
}

export function resolveDocLayout(doc, state = null) {
  const stage = resolveStage(doc)
  const frame = frameForDoc(doc, state, stage)
  return resolveLayout(doc.layout, frame.body, stage)
}

export const CONTAINER_TYPES = new Set(['row', 'col', 'grid', 'orbit', 'stage', 'hero-rails', 'rail', 'layers'])

const DEFAULT_GAP = 14
export const MAX_DEPTH = 6
export const GRID_MAX_CHILDREN = 32
export const ORBIT_RING_MAX = 8

// 中心占短边的比例；环绕项按尺寸比例收缩，直到不重叠
const ORBIT_CENTER_RATIO = 0.50
const ORBIT_MIN_SIZE = [140, 90]
const ORBIT_SCALES = [1, 0.88, 0.76, 0.64]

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

function walkGrid(node, rect, out, depth, meta) {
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
    walk(child, childRect, out, depth + 1, meta)
  }
}

/* ---------------- 环绕布局 ---------------- */

export function orbitParts(node) {
  const center = node && node.center && typeof node.center === 'object' ? node.center : null
  const ring = node && Array.isArray(node.ring) ? node.ring.filter(Boolean) : []
  return { center, ring }
}

export function analyzeOrbit(node) {
  const errors = []
  const { center, ring } = orbitParts(node)
  if (!center) errors.push('orbit 缺少 center（中心组件）')
  if (!ring.length) errors.push('orbit 缺少 ring（至少 1 个环绕组件）')
  if (ring.length > ORBIT_RING_MAX) errors.push(`orbit.ring 有 ${ring.length} 个组件，超过上限 ${ORBIT_RING_MAX}`)
  if (node.startAngle !== undefined && !Number.isFinite(node.startAngle)) {
    errors.push('orbit.startAngle 必须是数字（度）')
  }
  return { errors, center, ring }
}

function rectInside(inner, outer) {
  return inner.x >= outer.x - 0.5 && inner.y >= outer.y - 0.5
    && inner.x + inner.w <= outer.x + outer.w + 0.5
    && inner.y + inner.h <= outer.y + outer.h + 0.5
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w - 0.5 && a.x + a.w > b.x + 0.5
    && a.y < b.y + b.h - 0.5 && a.y + a.h > b.y + 0.5
}

/** 尝试一组环绕几何；ok 为 false 表示越界或重叠 */
function orbitCandidate(rect, count, startAngle, scale) {
  const short = Math.min(rect.w, rect.h)
  const cw = short * ORBIT_CENTER_RATIO
  const ch = short * ORBIT_CENTER_RATIO
  const centerRect = { x: rect.x + (rect.w - cw) / 2, y: rect.y + (rect.h - ch) / 2, w: cw, h: ch }
  if (!count) return { centerRect, items: [], ok: true }

  const iw = Math.min(rect.w * 0.34, Math.max(ORBIT_MIN_SIZE[0], short * 0.34)) * scale
  const ih = Math.min(rect.h * 0.30, Math.max(ORBIT_MIN_SIZE[1], short * 0.24)) * scale
  const rx = Math.max(0, (rect.w - iw) / 2)
  const ry = Math.max(0, (rect.h - ih) / 2)
  const cx = rect.x + rect.w / 2
  const cy = rect.y + rect.h / 2
  const items = []
  for (let i = 0; i < count; i += 1) {
    const angle = ((startAngle + (360 / count) * i) * Math.PI) / 180
    items.push({
      x: cx + rx * Math.cos(angle) - iw / 2,
      y: cy + ry * Math.sin(angle) - ih / 2,
      w: iw,
      h: ih,
    })
  }
  const all = [centerRect, ...items]
  const ok = items.every(item => rectInside(item, rect)
      && item.w >= ORBIT_MIN_SIZE[0] && item.h >= ORBIT_MIN_SIZE[1])
    && all.every((a, i) => all.every((b, j) => i === j || !rectsOverlap(a, b)))
  return { centerRect, items, ok }
}

/** 放不下时退化成「中心一行 + 环绕项栅格」 */
function orbitFallback(node) {
  const { center, ring } = orbitParts(node)
  const rows = []
  const perRow = ring.length <= 3 ? Math.max(1, ring.length) : 3
  for (let i = 0; i < ring.length; i += perRow) {
    rows.push({ type: 'row', weight: 1, children: ring.slice(i, i + perRow) })
  }
  const head = center ? { type: 'row', weight: 1.1, children: [center] } : null
  return { type: 'col', children: [head, ...rows].filter(Boolean) }
}

function rectCenter(rect) {
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 }
}

/** 从矩形中心射向 toward，取落在矩形边界上的交点 */
function edgePoint(rect, toward) {
  const center = rectCenter(rect)
  const dx = toward.x - center.x
  const dy = toward.y - center.y
  if (!dx && !dy) return center
  const sx = dx ? rect.w / 2 / Math.abs(dx) : Infinity
  const sy = dy ? rect.h / 2 / Math.abs(dy) : Infinity
  const k = Math.min(sx, sy)
  return { x: center.x + dx * k, y: center.y + dy * k }
}

function connectorBetween(from, to) {
  const a = edgePoint(from, rectCenter(to))
  const b = edgePoint(to, rectCenter(from))
  const round = n => Math.round(n * 10) / 10
  return [round(a.x), round(a.y), round(b.x), round(b.y)]
}

function walkOrbit(node, rect, out, depth, meta) {
  const analysis = analyzeOrbit(node)
  if (analysis.errors.length) throw new Error(analysis.errors[0])
  const { center, ring } = analysis
  const startAngle = Number.isFinite(node.startAngle) ? node.startAngle : -90

  let chosen = null
  for (const scale of ORBIT_SCALES) {
    chosen = orbitCandidate(rect, ring.length, startAngle, scale)
    if (chosen.ok) break
  }

  if (!chosen || !chosen.ok) {
    if (meta) meta.notes.push(`orbit "${node.id || '未命名'}" 环绕空间不足，已退化为栅格排列`)
    walk(orbitFallback(node), rect, out, depth, meta)
    return
  }

  walk(center, chosen.centerRect, out, depth + 1, meta)
  ring.forEach((child, i) => {
    walk(child, chosen.items[i], out, depth + 1, meta)
    if (meta) meta.connectors.push(connectorBetween(chosen.centerRect, chosen.items[i]))
  })
}

/**
 * 把布局树摊平为 [{ node, rect, depth }]。
 * 求解结果的 connectors / notes 是附加属性：connectors 供环绕连接线使用，
 * notes 记录 orbit 退化等需要在 check 里提示的情况。
 */
export function resolveLayout(root, rect = null, stage = STAGE) {
  const out = []
  const meta = { connectors: [], notes: [], stage }
  walk(root, rect || frameFor(stage).body, out, 1, meta)
  out.connectors = meta.connectors
  out.notes = meta.notes
  return out
}

function walk(node, rect, out, depth, meta) {
  if (!node || typeof node !== 'object') return
  if (depth > MAX_DEPTH) {
    throw new Error(`布局嵌套超过 ${MAX_DEPTH} 层：${node.type || node.id || '未命名容器'}`)
  }

  if (!isContainer(node)) {
    out.push({ node, rect, depth })
    return
  }

  // grid / orbit 的组件不在 children 里，必须先分流，不能走下面的空 children 早退
  if (node.type === 'hero-rails') {
    walkHeroRails(node, rect, out, depth, meta)
    return
  }

  if (node.type === 'grid') {
    walkGrid(node, rect, out, depth, meta)
    return
  }

  if (node.type === 'orbit') {
    walkOrbit(node, rect, out, depth, meta)
    return
  }

  if (node.type === 'stage') {
    walkStage(node, rect, out, depth, meta)
    return
  }

  if (node.type === 'layers') {
    walkLayers(node, rect, out, depth, meta)
    return
  }

  if (node.type === 'rail') {
    walkRail(node, rect, out, depth, meta)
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

  const sizes = weights.map(w => (available * w) / total)
  // KPI 指标行默认按内容收紧：权重按比例分配时，纯 KPI 行常被撑到 150px+，
  // 卡片里出现大块上下留白。这里给纯数字 KPI 行设上限，把多出的高度让给后续内容行。
  if (!horizontal && children.length > 1) {
    const caps = children.map(child => kpiRowHeightCap(child))
    const flexible = children.map((_, i) => i).filter(i => caps[i] == null)
    if (flexible.length) {
      let freed = 0
      for (let i = 0; i < children.length; i += 1) {
        if (caps[i] != null && sizes[i] > caps[i]) {
          freed += sizes[i] - caps[i]
          sizes[i] = caps[i]
        }
      }
      if (freed > 0) {
        const flexTotal = flexible.reduce((sum, i) => sum + weights[i], 0)
        if (flexTotal > 0) {
          for (const i of flexible) sizes[i] += (freed * weights[i]) / flexTotal
        }
      }
    }
  }

  let offset = horizontal ? rect.x : rect.y
  children.forEach((child, i) => {
    const size = sizes[i]
    const childRect = horizontal
      ? { x: offset, y: rect.y, w: size, h: rect.h }
      : { x: rect.x, y: offset, w: rect.w, h: size }
    walk(child, childRect, out, depth + 1, meta)
    offset += size + gap
  })
}

/**
 * 纯 KPI 指标行的高度上限；含环/柱/对比等特殊变体、或混入其他组件时返回 null（不限制）。
 * 依据 KPI 卡片内容高度：标签 17 + 数值 40 + 涨跌 16 + 间距/内边距 ≈ 110，
 * 带 sparkline 再 +24；留少量呼吸空间。
 */
export function kpiRowHeightCap(node) {
  if (!node || node.type !== 'row') return null
  const children = Array.isArray(node.children) ? node.children.filter(Boolean) : []
  if (!children.length) return null
  let cap = 0
  for (const child of children) {
    if (!child || child.type !== 'kpi') return null
    const variant = child.variant || 'number'
    if (variant !== 'number' && variant !== 'odometer') return null
    const hasSpark = Array.isArray(child.spark) && child.spark.length > 1
    const own = variant === 'odometer' ? 150 : (hasSpark ? 160 : 138)
    cap = Math.max(cap, own)
  }
  return cap || null
}

/** 左/右轨 + 主画布：轨固定宽度，主区放剩余空间。 */
function walkRail(node, rect, out, depth, meta) {
  const rail = Array.isArray(node.rail) ? node.rail.filter(Boolean) : []
  const main = Array.isArray(node.children) ? node.children.filter(Boolean) : []
  if (!rail.length) throw new Error(`rail "${node.id || '未命名'}" 缺少 rail 子项`)
  if (!main.length) throw new Error(`rail "${node.id || '未命名'}" 缺少 children 主区`)
  const gap = Number.isFinite(node.gap) ? Math.max(0, node.gap) : DEFAULT_GAP
  const ratio = Number.isFinite(node.railWidth) ? Math.max(0.1, Math.min(0.4, node.railWidth)) : 0.16
  const railW = Math.max(0, rect.w * ratio - gap / 2)
  const mainW = rect.w - railW - gap
  if (railW <= 0 || mainW <= 0) throw new Error(`rail "${node.id || '未命名'}" 可用空间不足`)
  const side = node.side === 'right' ? 'right' : 'left'
  const railRect = side === 'left'
    ? { x: rect.x, y: rect.y, w: railW, h: rect.h }
    : { x: rect.x + mainW + gap, y: rect.y, w: railW, h: rect.h }
  const mainRect = side === 'left'
    ? { x: rect.x + railW + gap, y: rect.y, w: mainW, h: rect.h }
    : { x: rect.x, y: rect.y, w: mainW, h: rect.h }
  walk({ type: 'col', gap, children: rail }, railRect, out, depth + 1, meta)
  walk({ type: 'col', gap, children: main }, mainRect, out, depth + 1, meta)
}

/** 中央 hero + 左右栏 + 可选顶部/底部条；hero 天然不被侧栏遮挡。 */
function walkHeroRails(node, rect, out, depth, meta) {
  if (!node.hero) throw new Error(`hero-rails "${node.id || '未命名'}" 缺少 hero`)
  const gap = Number.isFinite(node.gap) ? Math.max(0, node.gap) : 8
  const top = Array.isArray(node.top) ? node.top.filter(Boolean) : []
  const bottom = Array.isArray(node.bottom) ? node.bottom.filter(Boolean) : []
  const left = Array.isArray(node.left) ? node.left.filter(Boolean) : []
  const right = Array.isArray(node.right) ? node.right.filter(Boolean) : []
  const clamp = (value, fallback, min, max) => {
    const n = Number(value)
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback
  }
  const topH = top.length ? rect.h * clamp(node.topHeight, 0.12, 0, 0.4) : 0
  const bottomH = bottom.length ? rect.h * clamp(node.bottomHeight, 0.2, 0, 0.4) : 0
  const leftW = left.length ? rect.w * clamp(node.leftWidth, 0.18, 0.1, 0.45) : 0
  const rightW = right.length ? rect.w * clamp(node.rightWidth, 0.18, 0.1, 0.45) : 0
  const middleH = rect.h - topH - bottomH - (top.length ? gap : 0) - (bottom.length ? gap : 0)
  const middleW = rect.w - leftW - rightW - (left.length ? gap : 0) - (right.length ? gap : 0)
  if (middleH <= 0 || middleW <= 0) throw new Error(`hero-rails "${node.id || '未命名'}" 可用空间不足`)
  let y = rect.y
  if (top.length) {
    walk({ type: 'row', gap, children: top }, { x: rect.x, y, w: rect.w, h: topH }, out, depth + 1, meta)
    y += topH + gap
  }
  if (left.length) {
    walk({ type: 'col', gap, children: left }, { x: rect.x, y, w: leftW, h: middleH }, out, depth + 1, meta)
  }
  if (right.length) {
    walk({ type: 'col', gap, children: right }, { x: rect.x + rect.w - rightW, y, w: rightW, h: middleH }, out, depth + 1, meta)
  }
  walk(node.hero, {
    x: rect.x + leftW + (left.length ? gap : 0),
    y,
    w: middleW,
    h: middleH,
  }, out, depth + 1, meta)
  if (bottom.length) {
    walk({ type: 'row', gap, children: bottom }, {
      x: rect.x,
      y: rect.y + rect.h - bottomH,
      w: rect.w,
      h: bottomH,
    }, out, depth + 1, meta)
  }
}

/** 满屏舞台：base 铺满内容区，overlay 用屏幕坐标（px 或 %）压在四周。 */
/** 自由画布：子项用 rect 指定位置（px 或相对父区域百分比），允许重叠/出血/跨区；coord=stage 时以整屏为基准 */
function walkLayers(node, rect, out, depth, meta) {
  const children = Array.isArray(node.children) ? node.children.filter(Boolean) : []
  const stage = meta.stage || STAGE
  const base = node.coord === 'stage' ? { x: 0, y: 0, w: stage.width, h: stage.height } : rect
  for (const child of children) {
    const spec = child?.rect
    if (!spec) throw new Error(`layers 子项 "${child?.id || child?.type || '未命名'}" 缺少 rect`)
    const x = base.x + stageLength(spec.x, base.w)
    const y = base.y + stageLength(spec.y, base.h)
    const w = stageLength(spec.w, base.w)
    const h = stageLength(spec.h, base.h)
    if ([x, y, w, h].some(value => !Number.isFinite(value))) {
      throw new Error(`layers 子项 "${child?.id || child?.type || '未命名'}" 的 rect 含非法数值`)
    }
    if (w <= 0 || h <= 0) throw new Error(`layers 子项 "${child?.id || child?.type || '未命名'}" 的 rect 宽高必须大于 0`)
    if (x < 0 || y < 0 || x + w > stage.width + 1 || y + h > stage.height + 1) {
      meta.notes.push(`layers 子项 "${child?.id || child?.type || '未命名'}" 超出 ${stage.width}×${stage.height} 舞台`)
    }
    walk(child, { x, y, w, h }, out, depth + 1, meta)
  }
}

function walkStage(node, rect, out, depth, meta) {
  if (!node.base) throw new Error(`stage "${node.id || '未命名'}" 缺少 base（底图组件）`)
  walk(node.base, rect, out, depth + 1, meta)
  const overlays = Array.isArray(node.overlay) ? node.overlay.filter(Boolean) : []
  const stage = meta.stage || STAGE
  const parsed = overlays.map(item => {
    const spec = item.rect
    if (!spec) throw new Error(`stage 浮层 "${item.id || item.type || '未命名'}" 缺少 rect`)
    const x = stageLength(spec.x, stage.width)
    const y = stageLength(spec.y, stage.height)
    const w = stageLength(spec.w, stage.width)
    const h = stageLength(spec.h, stage.height)
    if ([x, y, w, h].some(value => !Number.isFinite(value))) {
      throw new Error(`stage 浮层 "${item.id || item.type || '未命名'}" 的 rect 含非法数值`)
    }
    return { item, rect: { x, y, w, h } }
  })
  // 左右侧栏自动补齐到内容区上下沿：组件少时不会被压成半截，
  // 下方留出的大块空白也会被分摊到卡片高度里。只在同一 x 带没有其它浮层时生效。
  for (const entry of parsed) {
    if (entry.item.type !== 'col') continue
    const r = entry.rect
    if (r.w > rect.w * 0.45) continue
    const alignedLeft = Math.abs(r.x - rect.x) <= 2
    const alignedRight = Math.abs(r.x + r.w - (rect.x + rect.w)) <= 2
    if (!alignedLeft && !alignedRight) continue
    const sharesBand = other => other !== entry
      && other.rect.x < r.x + r.w - 1
      && other.rect.x + other.rect.w > r.x + 1
    const below = parsed.some(other => sharesBand(other) && other.rect.y >= r.y + r.h - 1)
    const above = parsed.some(other => sharesBand(other) && other.rect.y + other.rect.h <= r.y + 1)
    const bottom = rect.y + rect.h
    const top = rect.y
    if (!below && bottom - (r.y + r.h) > 8) r.h = bottom - r.y
    if (!above && r.y - top > 8) {
      r.h += r.y - top
      r.y = top
    }
  }
  for (const { item, rect: r } of parsed) {
    if (r.x < 0 || r.y < 0 || r.x + r.w > stage.width || r.y + r.h > stage.height) {
      meta.notes.push(`stage 浮层 "${item.id || item.type || '未命名'}" 超出 ${stage.width}×${stage.height} 舞台`)
    }
    walk(item, r, out, depth + 1, meta)
  }
}

function stageLength(value, base) {
  if (typeof value === 'number') return value
  if (typeof value === 'string' && value.trim().endsWith('%')) {
    return (Number.parseFloat(value) / 100) * base
  }
  return Number(value)
}

/** 遍历 spec 中所有组件节点（与布局求解无关，用于校验/补数据） */
export function flattenWidgets(node, out = []) {
  if (!node || typeof node !== 'object') return out
  if (node.type === 'cockpit') {
    if (node.base) flattenWidgets(node.base, out)
    for (const key of ['top', 'bottom', 'left', 'right']) {
      for (const item of node[key] || []) flattenWidgets(item, out)
    }
    return out
  }
  if (node.type === 'stage') {
    if (node.base) flattenWidgets(node.base, out)
    for (const item of node.overlay || []) flattenWidgets(item, out)
    return out
  }
  if (node.type === 'hero-rails') {
    if (node.hero) flattenWidgets(node.hero, out)
    for (const key of ['top', 'left', 'right', 'bottom']) {
      for (const item of node[key] || []) flattenWidgets(item, out)
    }
    return out
  }
  if (node.type === 'orbit') {
    const { center, ring } = orbitParts(node)
    if (center) flattenWidgets(center, out)
    for (const child of ring) flattenWidgets(child, out)
    return out
  }
  if (node.type === 'rail') {
    for (const item of node.rail || []) flattenWidgets(item, out)
  }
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


/**
 * cockpit 布局语法糖 → stage 布局：
 * { type:"cockpit", base, top?, left?, right?, bottom?, gap?, railWidth?, topHeight?, bottomHeight?, wideStrategy? }
 * - base 为中央主视觉（出血到内容区，靠自动安全区避让浮层）
 * - top/bottom 只占左右侧栏之间的中央区，水平居中
 * - left/right 为满高侧栏列；宽屏（宽高比 ≥2.15）时按 wideStrategy 决定是否拆成双列
 * - 支持嵌套权重（widget.weight）分配侧栏纵向高度；最终编译成普通的 stage 布局树
 */
export function expandCockpitLayout(spec) {
  if (!spec || typeof spec !== 'object') return spec
  const compile = layout => {
  if (!layout || typeof layout !== 'object' || layout.type !== 'cockpit') return layout
  if (!layout.base) return layout
  const stage = resolveStage(spec)
  const body = frameForDoc(spec, null, stage).body
  const gap = Number.isFinite(Number(layout.gap)) ? Math.max(0, Number(layout.gap)) : 14
  const baseRailW = Number.isFinite(Number(layout.railWidth)) && Number(layout.railWidth) > 0 ? Number(layout.railWidth) : 320
  const topItems = Array.isArray(layout.top) ? layout.top.filter(Boolean) : []
  const bottomItems = Array.isArray(layout.bottom) ? layout.bottom.filter(Boolean) : []
  const leftItems = Array.isArray(layout.left) ? layout.left.filter(Boolean) : []
  const rightItems = Array.isArray(layout.right) ? layout.right.filter(Boolean) : []
  const topH = topItems.length ? Math.max(40, Number(layout.topHeight) || 100) : 0
  const bottomH = bottomItems.length ? Math.max(40, Number(layout.bottomHeight) || 80) : 0
  const wide = stage.width / Math.max(1, stage.height) >= 2.15
  const strategy = ['auto', 'side-expand', 'stage-expand'].includes(layout.wideStrategy) ? layout.wideStrategy : 'auto'
  const allowSplit = wide && (strategy === 'side-expand' || (strategy === 'auto' && leftItems.length + rightItems.length >= 6))
  // 每个侧栏至少 4 项才拆双列，避免 3 项拆成 2+1 后单列面板被拉满整高
  const doubleRail = items => allowSplit && items.length >= 4
  const railWidthFor = items => doubleRail(items) ? baseRailW * 2 + gap : baseRailW
  const hasLeft = leftItems.length > 0
  const hasRight = rightItems.length > 0
  const leftW = hasLeft ? railWidthFor(leftItems) : 0
  const rightW = hasRight ? railWidthFor(rightItems) : 0
  const centerX = body.x + leftW + (hasLeft ? gap : 0)
  const centerW = Math.max(160, body.w - leftW - rightW - (hasLeft ? gap : 0) - (hasRight ? gap : 0))
  const makeRail = (id, items, x) => {
    if (!items.length) return null
    const rect = { x, y: body.y, w: railWidthFor(items), h: body.h }
    if (doubleRail(items)) {
      const cols = [items.filter((_, i) => i % 2 === 0), items.filter((_, i) => i % 2 === 1)].filter(list => list.length)
      return {
        type: 'row', id, gap, rect,
        children: cols.map((kids, ci) => ({ type: 'col', id: `${id}-col-${ci + 1}`, gap, children: kids })),
      }
    }
    return { type: 'col', id, gap, rect, children: items }
  }
  const overlay = []
  const leftRail = makeRail('cockpit-left', leftItems, body.x)
  if (leftRail) overlay.push(leftRail)
  const rightRail = makeRail('cockpit-right', rightItems, body.x + body.w - rightW)
  if (rightRail) overlay.push(rightRail)
  const bandRect = (w, y, h) => {
    const width = Number.isFinite(Number(w)) && Number(w) > 0 ? Math.min(centerW, Math.max(120, Number(w))) : centerW
    return { x: centerX + (centerW - width) / 2, y, w: width, h }
  }
  if (topItems.length) {
    overlay.push({ type: 'row', id: 'cockpit-top', gap, rect: bandRect(layout.topWidth, body.y, topH), children: topItems })
  }
  if (bottomItems.length) {
    overlay.push({ type: 'row', id: 'cockpit-bottom', gap, rect: bandRect(layout.bottomWidth, body.y + body.h - bottomH, bottomH), children: bottomItems })
  }
  const baseType = layout.base.type
  const base = ['map', 'globe', 'image', 'scene', 'figure'].includes(baseType) && layout.base.bleed === undefined
    ? { ...layout.base, bleed: true }
    : layout.base
  const stageLayout = {
    type: 'stage',
    base,
    overlay,
    ...(layout.safeArea !== undefined ? { safeArea: layout.safeArea } : {}),
  }
  return stageLayout
  }
  const nextLayout = compile(spec.layout)
  let nextState = spec.state
  if (spec.state && typeof spec.state === 'object') {
    let stateChanged = false
    let nextAxes = spec.state.axes
    if (spec.state.axes && typeof spec.state.axes === 'object') {
      for (const [axisName, axis] of Object.entries(spec.state.axes)) {
        if (!axis || !Array.isArray(axis.options)) continue
        let optionChanged = false
        const options = axis.options.map(option => {
          if (!option || typeof option !== 'object' || !option.layout) return option
          const layout = compile(option.layout)
          if (layout === option.layout) return option
          optionChanged = true
          return { ...option, layout }
        })
        if (optionChanged) {
          stateChanged = true
          nextAxes = { ...nextAxes, [axisName]: { ...axis, options } }
        }
      }
    }
    let nextScenes = spec.state.scenes
    if (Array.isArray(spec.state.scenes)) {
      let sceneChanged = false
      const scenes = spec.state.scenes.map(scene => {
        if (!scene || typeof scene !== 'object' || !scene.layout) return scene
        const layout = compile(scene.layout)
        if (layout === scene.layout) return scene
        sceneChanged = true
        return { ...scene, layout }
      })
      if (sceneChanged) {
        stateChanged = true
        nextScenes = scenes
      }
    }
    if (stateChanged) {
      nextState = { ...spec.state, ...(nextAxes !== spec.state.axes ? { axes: nextAxes } : {}), ...(nextScenes !== spec.state.scenes ? { scenes: nextScenes } : {}) }
    }
  }
  if (nextLayout === spec.layout && nextState === spec.state) return spec
  return { ...spec, layout: nextLayout, ...(nextState !== spec.state ? { state: nextState } : {}) }
}

/** 按 stage.profile 选择 layouts 中的布局树；未配置时沿用 layout。cockpit 布局自动编译为 stage。 */
export function applyLayoutProfile(spec) {
  let profile = spec?.stage?.profile
  // 未显式指定 profile 时，按 stage 宽高比自动选择 layouts 里的异形布局
  if ((!profile || profile === 'default') && spec?.layouts && spec?.stage) {
    const stage = resolveStage(spec)
    const ratio = stage.width / Math.max(1, stage.height)
    const keys = Object.keys(spec.layouts)
    const candidates = ratio >= 3.2
      ? ['32:9', 'ultrawide', '24:9', 'wide', 'short']
      : ratio >= 2.3
        ? ['24:9', 'ultrawide', 'wide', 'short']
        : ratio >= 2.2
          ? ['ultrawide', '24:9', 'wide', 'short']
          : ratio >= 1.9
            ? ['short', 'wide']
            : ratio <= 1.3 ? ['tall', 'portrait'] : []
    profile = candidates.find(key => keys.includes(key)) || profile
  }
  let next = spec
  if (profile && profile !== 'default') {
    const tree = spec?.layouts?.[profile]
    if (tree) {
      // 标记为已应用：后续 prepare/validate 不应再用未绑定的 layouts 覆盖已解析 layout
      next = { ...spec, layout: tree, layouts: undefined, stage: spec.stage ? { ...spec.stage, profile: undefined } : spec.stage }
    }
  }
  return expandCockpitLayout(next)
}
