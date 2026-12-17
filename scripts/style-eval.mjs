#!/usr/bin/env node
/**
 * 正向视觉评价 CLI（v8）：缩略图主视觉识别度 / 风格一致性 / 同需求 StylePack 盲评。
 *
 * 用法：
 *   node scripts/style-eval.mjs --spec examples/flagship-command.json --out eval.json --md eval.md
 *   node scripts/style-eval.mjs --spec examples/flagship-command.json --packs all --blind --out blind.json
 *   node scripts/style-eval.mjs --shots <dir-of-png> --out eval.json
 *
 * 产出：整屏截图 + 320×180 缩略图截图，再跑 probeImage 与 visual-eval 指标。
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderHtml } from './render.mjs'
import { applyPacks, STYLE_PACK_IDS } from './lib/packs.mjs'
import { validateSpec } from './lib/validate.mjs'
import { takeScreenshot } from './verify.mjs'
import { decodePng } from './lib/png.mjs'
import { probeImage } from './lib/probe.mjs'
import {
  THUMB_SIZE,
  blindRank,
  describeThresholds,
  downsampleImage,
  evaluateScreen,
  styleConsistency,
  thumbnailMetrics,
} from './lib/visual-eval.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function parseArgs(argv) {
  const opts = {
    specs: [],
    packs: null,
    blind: false,
    shots: null,
    out: null,
    md: null,
    outDir: null,
    keep: false,
    seed: 'screen-gen',
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--spec') opts.specs.push(argv[++i])
    else if (arg === '--packs') opts.packs = argv[++i]
    else if (arg === '--blind') opts.blind = true
    else if (arg === '--shots') opts.shots = argv[++i]
    else if (arg === '--out') opts.out = argv[++i]
    else if (arg === '--md') opts.md = argv[++i]
    else if (arg === '--out-dir') opts.outDir = argv[++i]
    else if (arg === '--seed') opts.seed = argv[++i]
    else if (arg === '--keep') opts.keep = true
    else if (arg === '--help' || arg === '-h') {
      console.log('用法见文件头部注释：--spec / --packs / --blind / --shots / --out / --md / --out-dir / --seed')
      process.exit(0)
    }
    else {
      console.error(`未知参数：${arg}`)
      process.exit(2)
    }
  }
  return opts
}

function loadSpec(file) {
  const abs = path.isAbsolute(file) ? file : path.resolve(process.cwd(), file)
  const spec = JSON.parse(fs.readFileSync(abs, 'utf8'))
  if (spec.version === undefined) spec.version = '1.0'
  return { abs, spec }
}

/** 盲评时由 StylePack 接管主题/标题栏/装饰/动效，保留需求与布局内容 */
function variantForPack(base, pack) {
  const copy = JSON.parse(JSON.stringify(base))
  delete copy.stylePack
  delete copy.scene
  delete copy.theme
  delete copy.fx
  delete copy.decor
  delete copy.motion
  delete copy.titleStyle
  delete copy.brandKit
  if (copy.header && typeof copy.header === 'object') {
    delete copy.header.style
  }
  copy.stylePack = pack
  applyPacks(copy)
  return copy
}

function resolveSpecs(opts) {
  const jobs = []
  for (const file of opts.specs) {
    const { abs, spec } = loadSpec(file)
    const baseName = path.basename(file).replace(/\.json$/i, '')
    if (!opts.packs) {
      jobs.push({ id: baseName, specPath: abs, stylePack: spec.stylePack || null, spec })
      continue
    }
    const packs = opts.packs === 'all'
      ? STYLE_PACK_IDS.slice()
      : String(opts.packs).split(',').map(name => name.trim()).filter(Boolean)
    for (const pack of packs) {
      if (!STYLE_PACK_IDS.includes(pack)) {
        console.error(`未知 StylePack：${pack}，可选：${STYLE_PACK_IDS.join(', ')}`)
        process.exit(2)
      }
      jobs.push({ id: `${baseName}__${pack}`, specPath: abs, stylePack: pack, spec: variantForPack(spec, pack) })
    }
  }
  return jobs
}

function evaluateFromImages({ full, thumb }) {
  const probe = probeImage(full)
  const evaluation = evaluateScreen(probe, full, thumb)
  return { probe, evaluation }
}

function analyzeShotsDir(dir) {
  const abs = path.resolve(process.cwd(), dir)
  if (!fs.existsSync(abs) || !fs.statSync(abs).isDirectory()) {
    console.error(`--shots 目录不存在：${dir}`)
    process.exit(2)
  }
  const files = fs.readdirSync(abs).filter(name => name.endsWith('.png')).sort()
  if (!files.length) {
    console.error(`目录中没有 PNG：${dir}`)
    process.exit(2)
  }
  const entries = []
  for (const file of files) {
    const image = decodePng(path.join(abs, file))
    const id = file.replace(/\.png$/i, '')
    const thumb = downsampleImage(image, THUMB_SIZE.width, THUMB_SIZE.height)
    const { probe, evaluation } = evaluateFromImages({ full: image, thumb })
    entries.push({ id, style: null, probe, image, thumb, evaluation, file: path.join(abs, file) })
  }
  return entries
}

function writeReport(opts, report) {
  if (opts.out) {
    const target = path.resolve(process.cwd(), opts.out)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, `${JSON.stringify(report, null, 2)}\n`)
    console.log(`✓ 报告：${path.relative(process.cwd(), target)}`)
  }
  if (opts.md) {
    const target = path.resolve(process.cwd(), opts.md)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, `${reportToMarkdown(report)}\n`)
    console.log(`✓ Markdown：${path.relative(process.cwd(), target)}`)
  }
}

function reportToMarkdown(report) {
  const lines = []
  lines.push('# 正向视觉评价报告')
  lines.push('')
  lines.push(`- 生成时间：${report.generatedAt}`)
  lines.push(`- 模式：${report.mode === 'blind' ? 'StylePack 盲评' : report.mode === 'shots' ? '已有截图分析' : '单页/多页评估'}`)
  lines.push(`- 缩略图尺寸：${report.thresholds.thumb.width}×${report.thresholds.thumb.height}`)
  lines.push('')
  lines.push('## 排名')
  lines.push('')
  lines.push('| 排名 | 方案 | 风格（揭晓） | 总分 | 主视觉占比 | 峰值对比 | 缩略图识别 | P0 | 诊断项 |')
  lines.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- |')
  for (const item of report.entries) {
    const reveal = report.blind ? (report.reveal?.[item.label] || {}) : { style: item.stylePack || '—' }
    const style = reveal.style || '—'
    const m = item.evaluation.thumbnail
    lines.push(`| ${item.rank || ''} | ${item.label || item.id} | ${report.blind ? style : style} | ${item.score} | ${m.centerShare} | ${m.centerPeakRatio} | ${m.grade}${m.heroRecognizable ? ' ✓' : ' ✗'} | ${item.evaluation.p0Count} | ${item.evaluation.diagnostics.join(', ') || '—'} |`)
  }
  if (report.styleConsistency) {
    lines.push('')
    lines.push('## StylePack 家族一致性')
    lines.push('')
    lines.push(`- 一致性得分：${report.styleConsistency.score} / 100（阈值 ${report.styleConsistency.pass}，${report.styleConsistency.consistent ? '通过' : '未通过'}）`)
    lines.push(`- 平均相似度：${report.styleConsistency.averageSimilarity}`)
  }
  if (report.entries.some(item => item.evaluation.issues.length)) {
    lines.push('')
    lines.push('## 问题清单')
    lines.push('')
    for (const item of report.entries) {
      if (!item.evaluation.issues.length) continue
      lines.push(`### ${item.label || item.id}`)
      for (const issue of item.evaluation.issues) lines.push(`- ${issue}`)
    }
  }
  return lines.join('\n')
}

function printSummary(report) {
  console.log(`\n正向视觉评价（${report.mode}）`)
  for (const item of report.entries) {
    const m = item.evaluation.thumbnail
    const reveal = report.blind ? (report.reveal?.[item.label] || {}) : {}
    const suffix = report.blind ? `  ${reveal.id || ''}${reveal.style ? ` · ${reveal.style}` : ''}` : ''
    console.log(`  ${item.rank ? `#${item.rank} ` : ''}${item.label || item.id}  ${item.score} 分  主视觉 ${m.centerShare} / 峰值 ${m.centerPeakRatio} / ${m.grade}${m.heroRecognizable ? '' : '（识别度不足）'}${suffix}`)
  }
  if (report.styleConsistency) {
    console.log(`  风格一致性 ${report.styleConsistency.score}/100（${report.styleConsistency.consistent ? '通过' : '未通过'}）`)
  }
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (!opts.specs.length && !opts.shots) {
    console.error('用法：node scripts/style-eval.mjs --spec <screen.json> [--packs all --blind] [--out report.json] [--md report.md]')
    console.error('      或 node scripts/style-eval.mjs --shots <png-dir> [--out report.json]')
    process.exit(2)
  }
  if (opts.shots) {
    const entries = analyzeShotsDir(opts.shots)
    const consistency = styleConsistency(entries.map(item => ({ id: item.id, image: item.image })))
    const ranked = opts.blind ? blindRank(entries, { seed: opts.seed }) : null
    const report = {
      generatedAt: new Date().toISOString(),
      mode: opts.blind ? 'blind' : 'shots',
      thresholds: describeThresholds(),
      entries: ranked
        ? ranked.labels.map(item => ({
          rank: item.rank,
          label: item.label,
          id: item.id,
          stylePack: item.style,
          score: item.score,
          evaluation: item.evaluation,
        }))
        : entries.map(item => ({
          id: item.id,
          label: item.id,
          stylePack: null,
          score: item.evaluation.score,
          evaluation: item.evaluation,
        })),
      ...(ranked ? { reveal: ranked.reveal } : {}),
      styleConsistency: consistency,
    }
    writeReport(opts, report)
    printSummary(report)
    return
  }

  const jobs = resolveSpecs(opts)
  const outDir = path.resolve(opts.outDir || fs.mkdtempSync(path.join(os.tmpdir(), 'screen-eval-')))
  fs.mkdirSync(outDir, { recursive: true })
  const entries = []
  const failures = []
  for (const job of jobs) {
    const validation = validateSpec(JSON.parse(JSON.stringify(job.spec)))
    if (validation.errors.length) {
      failures.push(`${job.id}: 校验错误 ${validation.errors.slice(0, 2).join('; ')}`)
      continue
    }
    const dir = path.join(outDir, job.id)
    fs.mkdirSync(dir, { recursive: true })
    let html
    try { html = renderHtml(job.spec).html }
    catch (err) {
      failures.push(`${job.id}: 渲染失败 ${err.message}`)
      continue
    }
    const htmlPath = path.join(dir, 'index.html')
    fs.writeFileSync(htmlPath, html)
    const fullPath = path.join(dir, 'screen.png')
    const thumbPath = path.join(dir, 'thumb.png')
    const shot = takeScreenshot(htmlPath, fullPath, { width: 1920, height: 1080 })
    if (!shot.ok) {
      failures.push(`${job.id}: 整屏截图失败 ${shot.error}`)
      continue
    }
    const thumbShot = takeScreenshot(htmlPath, thumbPath, { width: 320, height: 180 })
    const full = decodePng(fullPath)
    const thumb = thumbShot.ok && fs.existsSync(thumbPath)
      ? decodePng(thumbPath)
      : downsampleImage(full, THUMB_SIZE.width, THUMB_SIZE.height)
    const { probe, evaluation } = evaluateFromImages({ full, thumb })
    entries.push({ id: job.id, style: job.stylePack, probe, image: full, thumb, evaluation, dir })
  }
  if (failures.length) {
    for (const line of failures) console.error(`✗ ${line}`)
  }
  if (!entries.length) {
    console.error('没有可评估的页面')
    process.exit(1)
  }
  const consistency = styleConsistency(entries.map(item => ({ id: item.id, image: item.image })))
  const ranked = opts.blind ? blindRank(entries, { seed: opts.seed }) : null
  const report = {
    generatedAt: new Date().toISOString(),
    mode: ranked ? 'blind' : 'single',
    outDir,
    thresholds: describeThresholds(),
    entries: ranked
      ? ranked.labels.map(item => ({
        rank: item.rank,
        label: item.label,
        id: item.id,
        stylePack: item.style,
        score: item.score,
        evaluation: item.evaluation,
      }))
      : entries.map(item => ({
        id: item.id,
        label: item.id,
        stylePack: item.style,
        score: item.evaluation.score,
        evaluation: item.evaluation,
      })),
    ...(ranked ? { reveal: ranked.reveal } : {}),
    styleConsistency: consistency,
    failures,
  }
  writeReport(opts, report)
  printSummary(report)
  if (opts.keep || opts.outDir) console.log(`产物目录：${outDir}`)
  else fs.rmSync(outDir, { recursive: true, force: true })
  if (failures.length && !entries.length) process.exit(1)
}

main()
