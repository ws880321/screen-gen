#!/usr/bin/env node
/**
 * 设计导演（本地多候选）：同一份 screen.json 语义/布局不变，
 * 按多套 StylePack（构图/材质/字体/图表语言）本地渲染出候选，可选截图 + 视觉探针评分，
 * 输出 candidates/<id>/index.html + screen.json 与 summary.json（推荐候选）。
 *
 * 用法：
 *   node scripts/director.mjs <screen.json> [--out dist/director] [--packs a,b,c]
 *     [--layouts ops-command,bento] [--no-screenshot] [--vision-review] [--json]
 *
 * 说明：候选由本地编译器套用风格预设生成，不重复消耗模型文本 token；
 * 截图评分复用 verify/delivery-gate 的视觉探针与正向评价；外部视觉评审为可插拔适配器
 * （SCREEN_VISION_REVIEW_URL / --vision-review），未配置或调用失败时本地回退。
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderHtml } from './render.mjs'
import { STYLE_PACKS, STYLE_PACK_IDS } from './lib/packs.mjs'
import { resolveStage } from './lib/layout.mjs'
import { evaluateVisualDelivery } from './lib/delivery-gate.mjs'
import { reviewCandidate, visionReviewConfig } from './lib/vision-review.mjs'
import { findChromes, takeScreenshot } from './verify.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

export const DEFAULT_DIRECTOR_PACKS = ['hologram-command', 'editorial-ink', 'swiss-grid', 'light-bi-clean']

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function candidateSpecFor(baseSpec, packId) {
  const pack = STYLE_PACKS[packId]
  if (!pack) throw new Error(`未知 StylePack：${packId}`)
  const spec = clone(baseSpec)
  spec.stylePack = packId
  // 候选用于横向比较设计语言：用风格包覆盖主题/动效/装饰/头部，保留数据与布局
  spec.theme = clone(pack.theme)
  if (pack.fx !== undefined) spec.fx = pack.fx
  if (pack.decor !== undefined) spec.decor = pack.decor
  if (pack.motion) spec.motion = clone(pack.motion)
  if (pack.headerStyle) {
    const header = spec.header && typeof spec.header === 'object' && !Array.isArray(spec.header) ? spec.header : {}
    spec.header = { ...header, style: pack.headerStyle }
  }
  return spec
}

function safeId(text) {
  return String(text || 'candidate').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'candidate'
}

function rankCandidates(candidates) {
  return candidates.slice().sort((a, b) => {
    const aP0 = a.probe?.p0?.length ?? 0
    const bP0 = b.probe?.p0?.length ?? 0
    if (aP0 !== bP0) return aP0 - bP0
    const aVision = Number.isFinite(a.vision?.score) ? a.vision.score : -1
    const bVision = Number.isFinite(b.vision?.score) ? b.vision.score : -1
    if (aVision !== bVision) return bVision - aVision
    const aStyle = Number.isFinite(a.probe?.styleScore) ? a.probe.styleScore : -1
    const bStyle = Number.isFinite(b.probe?.styleScore) ? b.probe.styleScore : -1
    if (aStyle !== bStyle) return bStyle - aStyle
    const aWarn = a.warnings ?? 0
    const bWarn = b.warnings ?? 0
    if (aWarn !== bWarn) return aWarn - bWarn
    return (a.bytes || 0) - (b.bytes || 0)
  })
}

/**
 * @param {object} baseSpec screen.json
 * @param {{ outDir?: string, packs?: string[], screenshot?: boolean }} options
 */
export async function runDirector(baseSpec, options = {}) {
  const outDir = path.resolve(options.outDir || path.join(ROOT, 'dist', 'director'))
  const packIds = (options.packs && options.packs.length ? options.packs : DEFAULT_DIRECTOR_PACKS)
    .filter(id => STYLE_PACKS[id])
  if (!packIds.length) throw new Error(`没有可用的 StylePack：${(options.packs || []).join(', ')}`)
  const wantShot = options.screenshot !== false && findChromes().length > 0
  const visionCfg = visionReviewConfig(options.vision || {})
  const layouts = Array.isArray(options.layouts) ? options.layouts.filter(Boolean) : []
  const autoLayout = baseSpec?.layout === 'auto' || (baseSpec?.layout === undefined && Array.isArray(baseSpec?.widgets))
  const candidatesDir = path.join(outDir, 'candidates')
  fs.mkdirSync(candidatesDir, { recursive: true })
  const candidates = []
  for (let packIndex = 0; packIndex < packIds.length; packIndex += 1) {
    const packId = packIds[packIndex]
    const layoutRecipe = autoLayout && layouts.length ? layouts[packIndex % layouts.length] : null
    const id = safeId(layoutRecipe ? `${packId}-${layoutRecipe}` : packId)
    const pack = STYLE_PACKS[packId]
    const spec = candidateSpecFor(baseSpec, packId)
    const dir = path.join(candidatesDir, id)
    fs.mkdirSync(dir, { recursive: true })
    const htmlPath = path.join(dir, 'index.html')
    const specPath = path.join(dir, 'screen.json')
    const entry = {
      id,
      label: pack.label || packId,
      stylePack: packId,
      theme: pack.theme?.preset || '',
      html: path.relative(outDir, htmlPath).split(path.sep).join('/'),
      spec: path.relative(outDir, specPath).split(path.sep).join('/'),
      ok: true,
      bytes: 0,
      warnings: 0,
      errors: 0,
      layoutRecipe: layoutRecipe || null,
      screenshot: null,
      probe: null,
      vision: null,
    }
    try {
      const rendered = renderHtml(spec, layoutRecipe ? { layoutRecipe } : {})
      fs.writeFileSync(htmlPath, rendered.html)
      fs.writeFileSync(specPath, `${JSON.stringify(spec, null, 2)}\n`)
      entry.bytes = Buffer.byteLength(rendered.html)
      entry.warnings = (rendered.validation?.warnings || []).length
      entry.errors = (rendered.validation?.errors || []).length
      if (wantShot) {
        const stage = resolveStage(spec)
        const png = path.join(dir, 'screen.png')
        const shot = takeScreenshot(htmlPath, png, { outputWidth: stage.outputWidth, outputHeight: stage.outputHeight }, '')
        if (shot.ok && fs.existsSync(png)) {
          const visual = evaluateVisualDelivery(png, { doc: rendered.doc, spec })
          entry.screenshot = path.relative(outDir, png).split(path.sep).join('/')
          entry.probe = {
            p0: (visual.probe?.p0 || []).map(item => ({ code: item.code, reason: item.reason })),
            styleScore: visual.styleEval?.score ?? null,
            detectedChecks: visual.probe?.summary?.detectedChecks || [],
          }
          entry.vision = await reviewCandidate(png, { score: entry.probe.styleScore, p0: entry.probe.p0 }, {
            ...(options.vision || {}),
            meta: { id, pack: packId, theme: entry.theme, layoutRecipe: layoutRecipe || null, probe: entry.probe },
          })
        }
        else {
          entry.screenshotError = shot.error || '截图失败'
        }
      }
    }
    catch (e) {
      entry.ok = false
      entry.error = e.message || String(e)
      entry.errors = 1
    }
    candidates.push(entry)
  }
  const valid = candidates.filter(item => item.ok)
  const ranked = rankCandidates(valid)
  const recommended = ranked[0]?.id || null
  const summary = {
    ok: candidates.some(item => item.ok),
    source: options.source || '',
    packs: packIds,
    screenshot: wantShot,
    vision: { enabled: visionCfg.enabled, model: visionCfg.model, endpoint: visionCfg.enabled ? visionCfg.endpoint : '' },
    layouts: layouts.length ? layouts : [],
    recommended,
    candidates,
    summaryPath: path.join(outDir, 'summary.json'),
  }
  fs.writeFileSync(summary.summaryPath, `${JSON.stringify(summary, null, 2)}\n`)
  return summary
}

function parseArgs(argv) {
  const opts = { input: null, outDir: null, packs: null, layouts: null, screenshot: true, json: false, vision: {} }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--out') opts.outDir = argv[++i]
    else if (arg === '--packs') opts.packs = String(argv[++i] || '').split(',').map(s => s.trim()).filter(Boolean)
    else if (arg === '--layouts') opts.layouts = String(argv[++i] || '').split(',').map(s => s.trim()).filter(Boolean)
    else if (arg === '--no-screenshot') opts.screenshot = false
    else if (arg === '--vision-review') opts.vision.enabled = true
    else if (arg === '--no-vision-review') opts.vision.enabled = false
    else if (arg === '--vision-url') opts.vision.endpoint = argv[++i]
    else if (arg === '--vision-token') opts.vision.token = argv[++i]
    else if (arg === '--vision-model') opts.vision.model = argv[++i]
    else if (arg === '--json') opts.json = true
    else if (!arg.startsWith('-')) opts.input = arg
    else if (arg === '-h' || arg === '--help') {
      console.log(`用法：node scripts/director.mjs <screen.json> [--out dist/director] [--packs a,b,c] [--layouts ops-command,bento] [--no-screenshot] [--vision-review] [--json]

可用 StylePack：${STYLE_PACK_IDS.join(' / ')}`)
      process.exit(0)
    }
    else {
      console.error(`未知选项：${arg}`)
      process.exit(2)
    }
  }
  return opts
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (!opts.input) {
    console.error('用法：node scripts/director.mjs <screen.json> [--out dist/director] [--packs a,b,c] [--layouts ops-command,bento] [--no-screenshot] [--vision-review] [--json]')
    process.exit(2)
  }
  const inputPath = path.resolve(opts.input)
  let spec
  try {
    spec = JSON.parse(fs.readFileSync(inputPath, 'utf8'))
  }
  catch (e) {
    console.error(`screen.json 读取失败：${e.message}`)
    process.exit(1)
  }
  let summary
  try {
    summary = await runDirector(spec, {
      outDir: opts.outDir || path.join(ROOT, 'dist', 'director'),
      packs: opts.packs,
      layouts: opts.layouts,
      screenshot: opts.screenshot,
      vision: opts.vision,
      source: opts.input,
    })
  }
  catch (e) {
    console.error(`设计导演失败：${e.message}`)
    process.exit(1)
  }
  if (opts.json) {
    console.log(JSON.stringify(summary, null, 2))
  }
  else {
    console.log(`设计导演：${summary.candidates.length} 个候选${summary.screenshot ? '（含截图/探针评分）' : '（未截图）'}`)
    for (const item of summary.candidates) {
      const p0 = item.probe?.p0?.length ?? 0
      const score = item.probe?.styleScore
      const mark = item.id === summary.recommended ? '★ 推荐' : (item.ok ? '✓' : '✗')
      console.log(`  ${mark} ${item.id} · ${item.label} · ${item.stylePack}${item.layoutRecipe ? ` · layout ${item.layoutRecipe}` : ''}${item.ok ? ` · ${item.bytes}B · warning ${item.warnings}` : ` · 失败：${item.error}`}${item.probe ? ` · P0 ${p0} · 视觉分 ${score ?? '—'}` : ''}${item.vision && item.vision.source !== 'local' ? ` · 评审 ${item.vision.source} ${item.vision.score ?? '—'}` : ''}`)
    }
    console.log(`✓ 候选目录：${path.resolve(summary.summaryPath, '..')}（summary.json）`)
  }
  process.exit(summary.ok ? 0 : 1)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
