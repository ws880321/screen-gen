/**
 * 增量渲染缓存（B4）。
 *
 * 按「组件子树 + 矩形 + 主题 + 影响渲染的选项」做内容哈希，缓存组件 HTML
 * 与该组件产生的图表配置。命中与全量渲染必须逐字节一致（测试覆盖）。
 *
 * 地图/hero/带下钻的排行/表格不缓存：它们依赖状态轴、地理资源或 ctx.seq。
 */

import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { canonicalize } from './canonical.mjs'
import { DSL_VERSION, SCHEMA_SHA256 } from './schema.mjs'

const CACHE_VERSION = 5

/**
 * 渲染器源码指纹：缓存键必须随组件/样式代码变化，
 * 否则升级 screen-gen 后旧 .screen-cache 会把旧 HTML/图表配置继续吐出来。
 */
function rendererFingerprint() {
  const libDir = path.dirname(fileURLToPath(import.meta.url))
  const scriptsDir = path.resolve(libDir, '..')
  const files = []
  const walk = dir => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const target = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(target)
      else if (entry.isFile() && entry.name.endsWith('.mjs')) files.push(target)
    }
  }
  walk(libDir)
  const renderer = path.join(scriptsDir, 'render.mjs')
  if (fs.existsSync(renderer)) files.push(renderer)
  files.sort()
  const hash = crypto.createHash('sha256')
  for (const file of files) {
    hash.update(path.relative(scriptsDir, file))
    hash.update('\0')
    hash.update(fs.readFileSync(file))
    hash.update('\0')
  }
  return hash.digest('hex')
}

const RENDERER_FINGERPRINT = rendererFingerprint()
const CACHEABLE_TYPES = new Set([
  'kpi', 'chart', 'rank', 'progress', 'timeline', 'status', 'list', 'flow', 'text', 'custom', 'image',
])

function isCacheable(node) {
  if (!CACHEABLE_TYPES.has(node?.type)) return false
  // 带下钻的排行依赖 state.axes 的选项
  if (node.type === 'rank' && node.drill) return false
  return true
}

export class RenderCache {
  constructor(dir, options = {}) {
    this.dir = dir
    this.enabled = options.enabled !== false && !!dir
    this.hits = 0
    this.misses = 0
    if (this.enabled) fs.mkdirSync(this.dir, { recursive: true })
  }

  key(node, rect, theme, flags) {
    const payload = {
      v: CACHE_VERSION,
      dsl: DSL_VERSION,
      schema: SCHEMA_SHA256,
      renderer: RENDERER_FINGERPRINT,
      node: canonicalize(node),
      rect: { x: rect.x, y: rect.y, w: rect.w, h: rect.h },
      theme: canonicalize(theme),
      flags,
    }
    return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex')
  }

  file(key) {
    return path.join(this.dir, `${key}.json`)
  }

  get(key) {
    if (!this.enabled) return null
    const file = this.file(key)
    if (!fs.existsSync(file)) return null
    try {
      const entry = JSON.parse(fs.readFileSync(file, 'utf8'))
      if (entry.v !== CACHE_VERSION) return null
      this.hits += 1
      return entry
    }
    catch {
      return null
    }
  }

  set(key, value) {
    if (!this.enabled) return
    try {
      const entry = { v: CACHE_VERSION, ...value }
      const text = JSON.stringify(entry)
      fs.writeFileSync(this.file(key), text, 'utf8')
      this.misses += 1
    }
    catch {
      // 无法序列化的组件（含函数等）直接跳过缓存，不影响渲染
    }
  }

  stats() {
    return { hits: this.hits, misses: this.misses, dir: this.enabled ? this.dir : null }
  }
}

function flagsOf(ctx) {
  return {
    // panel() 用 ctx.seq 生成入场延迟、ctx.badgeSeq 生成面板编号
    seq: ctx.seq || 0,
    badgeSeq: ctx.badgeSeq || 0,
    allowHtml: !!ctx.allowHtml,
    motion: ctx.motion || null,
    heroId: ctx.heroId || null,
    stageBaseId: ctx.stageBaseId || null,
    hudLocation: ctx.hudLocation || null,
  }
}

/**
 * 缓存包装：命中时回放 HTML 与该组件产生的图表配置。
 * renderFn 即 renderWidget；只有白名单类型进入缓存。
 */
export function renderWithCache(cache, node, rect, ctx, renderFn) {
  if (!cache || !cache.enabled || !isCacheable(node)) return renderFn(node, rect, ctx)
  const seq = ctx.seq || 0
  const badgeSeq = ctx.badgeSeq || 0
  const key = cache.key(node, rect, ctx.theme, flagsOf(ctx))
  const hit = cache.get(key)
  if (hit) {
    for (const chart of hit.charts || []) ctx.charts.push(chart)
    // 回放该组件占用的计数器，保证后续组件的延迟/编号与全量渲染一致
    ctx.seq = seq + (hit.seqDelta || 1)
    ctx.badgeSeq = badgeSeq + (hit.badgeSeqDelta || 0)
    return hit.html
  }
  const before = ctx.charts.length
  const html = renderFn(node, rect, ctx)
  const charts = ctx.charts.slice(before)
  cache.set(key, {
    html,
    charts,
    seqDelta: (ctx.seq || 0) - seq,
    badgeSeqDelta: (ctx.badgeSeq || 0) - badgeSeq,
  })
  return html
}
