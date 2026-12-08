#!/usr/bin/env node
/**
 * 视觉回归：对比 baseline 与 current 目录下的同名截图。
 *
 * 用法：
 *   node scripts/visual-check.mjs --baseline <dir> --current <dir> [--out report.json] [--mask-scale 1.5]
 *   node scripts/visual-check.mjs --baseline <dir> --current <dir> --accept
 *
 * 默认遮罩顶栏左右两侧的动态日期/时钟；遮罩按截图高度 / 1080 缩放，
 * 设计高度不是 1080 时用 --mask-scale 显式指定。标题区仍参与对比。
 */

import fs from 'node:fs'
import path from 'node:path'
import { compareImages, decodePng } from './lib/png.mjs'

/**
 * 顶栏左右动态区按 1080 设计高度缩放：16:9 与 32:9 都能覆盖到时钟/HUD，
 * 又不会把标题带一起遮掉。设计高度不是 1080 时用 --mask-scale 显式指定。
 */
function defaultMasks(width, height, override) {
  const f = Number.isFinite(override) && override > 0 ? override : (height || 1080) / 1080
  const w = Math.round(520 * f)
  const h = Math.round(92 * f)
  return [
    { x: 0, y: 0, w, h },
    { x: Math.max(0, width - w), y: 0, w, h },
  ]
}

function parseArgs(argv) {
  const opts = {
    baseline: null,
    current: null,
    out: null,
    threshold: 0.002,
    pixelThreshold: 16,
    masks: [],
    maskScale: null,
    noMask: false,
    accept: false,
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--baseline') opts.baseline = argv[++i]
    else if (arg === '--current') opts.current = argv[++i]
    else if (arg === '--out') opts.out = argv[++i]
    else if (arg === '--threshold') opts.threshold = Number(argv[++i])
    else if (arg === '--pixel') opts.pixelThreshold = Number(argv[++i])
    else if (arg === '--mask') {
      const [x, y, w, h] = String(argv[++i]).split(',').map(Number)
      if ([x, y, w, h].some(value => !Number.isFinite(value))) {
        console.error('--mask 格式：x,y,w,h')
        process.exit(2)
      }
      opts.masks.push({ x, y, w, h })
    }
    else if (arg === '--mask-scale') {
      const scale = Number(argv[++i])
      if (!(Number.isFinite(scale) && scale > 0)) {
        console.error('--mask-scale 必须是正数')
        process.exit(2)
      }
      opts.maskScale = scale
    }
    else if (arg === '--no-mask') opts.noMask = true
    else if (arg === '--accept') opts.accept = true
    else {
      console.error(`未知选项：${arg}`)
      process.exit(2)
    }
  }
  return opts
}

function pngFiles(dir) {
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir).filter(name => name.endsWith('.png')).sort()
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (!opts.baseline || !opts.current) {
    console.error('用法：node scripts/visual-check.mjs --baseline <dir> --current <dir> [--out report.json]')
    process.exit(2)
  }
  const baselineDir = path.resolve(opts.baseline)
  const currentDir = path.resolve(opts.current)
  const files = pngFiles(currentDir)
  if (!files.length) {
    console.error(`当前目录没有 PNG：${currentDir}`)
    process.exit(2)
  }

  if (opts.accept) {
    fs.mkdirSync(baselineDir, { recursive: true })
    for (const name of files) {
      fs.copyFileSync(path.join(currentDir, name), path.join(baselineDir, name))
    }
    console.log(`✓ 已接受 ${files.length} 张基线：${path.relative(process.cwd(), baselineDir)}`)
    return
  }

  const results = []
  let failed = 0
  for (const name of files) {
    const baselinePath = path.join(baselineDir, name)
    if (!fs.existsSync(baselinePath)) {
      results.push({ name, ok: false, missing: true })
      failed += 1
      console.error(`✗ ${name}：缺少基线`)
      continue
    }
    const baseline = decodePng(baselinePath)
    const current = decodePng(path.join(currentDir, name))
    const masks = opts.noMask ? [] : [...defaultMasks(baseline.width, baseline.height, opts.maskScale), ...opts.masks]
    const diff = compareImages(baseline, current, { ...opts, masks })
    results.push({ name, ...diff })
    const tag = diff.ok ? '✓' : '✗'
    console.log(`${tag} ${name}  差异 ${(diff.ratio * 100).toFixed(3)}%（${diff.diffPixels} px）${diff.box ? ` bbox ${diff.box.join(',')}` : ''}`)
    if (!diff.ok) failed += 1
  }

  const report = {
    ok: failed === 0,
    threshold: opts.threshold,
    pixelThreshold: opts.pixelThreshold,
    masks: opts.noMask ? [] : { auto: 'height/1080', scale: opts.maskScale, custom: opts.masks },
    files: results,
  }
  if (opts.out) {
    fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true })
    fs.writeFileSync(path.resolve(opts.out), `${JSON.stringify(report, null, 2)}\n`, 'utf8')
  }
  console.log(`\n结果：${report.ok ? '通过' : '不通过'}（${files.length - failed}/${files.length}）`)
  process.exit(report.ok ? 0 : 1)
}

main()
