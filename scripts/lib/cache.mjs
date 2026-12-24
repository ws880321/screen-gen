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
    // 两级前缀分片，避免上万个缓存文件堆在同一个目录里拖慢写入/读取
    return path.join(this.dir, key.slice(0, 2), `${key}.json`)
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
      const file = this.file(key)
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, text, 'utf8')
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


/* ---------------- 缓存目录维护（stats / prune / clean） ---------------- */

function collectCacheEntries(dir) {
  const entries = []
  const walk = (current) => {
    let list = []
    try { list = fs.readdirSync(current, { withFileTypes: true }) } catch { return }
    for (const entry of list) {
      const abs = path.join(current, entry.name)
      if (entry.isDirectory()) walk(abs)
      else if (entry.isFile() && entry.name.endsWith('.json')) {
        try {
          const stat = fs.statSync(abs)
          entries.push({ file: abs, bytes: stat.size, mtimeMs: stat.mtimeMs })
        }
        catch { /* ignore */ }
      }
    }
  }
  walk(dir)
  return entries
}

/** 统计缓存目录条目数、体积与最老/最新时间 */
export function cacheStats(dir) {
  const entries = collectCacheEntries(dir)
  let bytes = 0
  let oldest = null
  let newest = null
  for (const entry of entries) {
    bytes += entry.bytes
    if (!oldest || entry.mtimeMs < oldest) oldest = entry.mtimeMs
    if (!newest || entry.mtimeMs > newest) newest = entry.mtimeMs
  }
  return {
    dir,
    entries: entries.length,
    bytes,
    oldest: oldest ? new Date(oldest).toISOString() : null,
    newest: newest ? new Date(newest).toISOString() : null,
  }
}

/**
 * 清理缓存：按全部/年龄/数量上限删除条目，保留最近使用的。
 * @returns {{dir:string, removed:number, bytesFreed:number, kept:number, keptBytes:number, dryRun:boolean}}
 */
export function pruneCache(dir, options = {}) {
  const { maxAgeDays = null, maxEntries = null, all = false, dryRun = false } = options
  let entries = collectCacheEntries(dir)
  const totalEntries = entries.length
  const totalBytes = entries.reduce((sum, entry) => sum + entry.bytes, 0)
  let removed = 0
  let bytesFreed = 0
  const removeSet = new Set()
  if (all) {
    for (const entry of entries) { removeSet.add(entry.file); bytesFreed += entry.bytes; removed += 1 }
  }
  else {
    const now = Date.now()
    if (Number.isFinite(maxAgeDays) && maxAgeDays >= 0) {
      const cutoff = now - maxAgeDays * 24 * 60 * 60 * 1000
      for (const entry of entries) {
        if (entry.mtimeMs < cutoff) { removeSet.add(entry.file); bytesFreed += entry.bytes; removed += 1 }
      }
      entries = entries.filter(entry => !removeSet.has(entry.file))
    }
    if (Number.isFinite(maxEntries) && maxEntries >= 0 && entries.length > maxEntries) {
      // mtime 新的保留，旧的删除
      const sorted = entries.slice().sort((a, b) => b.mtimeMs - a.mtimeMs)
      for (const entry of sorted.slice(maxEntries)) {
        removeSet.add(entry.file); bytesFreed += entry.bytes; removed += 1
      }
    }
  }
  if (!dryRun) {
    for (const file of removeSet) {
      try { fs.unlinkSync(file) } catch { /* ignore */ }
    }
    // 清理空的分片子目录
    try {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue
        const sub = path.join(dir, entry.name)
        try { if (fs.readdirSync(sub).length === 0) fs.rmdirSync(sub) } catch { /* ignore */ }
      }
    }
    catch { /* ignore */ }
  }
  const remaining = dryRun ? null : collectCacheEntries(dir)
  const kept = dryRun ? Math.max(0, totalEntries - removed) : remaining.length
  const keptBytes = dryRun
    ? Math.max(0, totalBytes - bytesFreed)
    : remaining.reduce((sum, entry) => sum + entry.bytes, 0)
  return { dir, removed, bytesFreed, kept, keptBytes, dryRun }
}
