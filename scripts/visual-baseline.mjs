#!/usr/bin/env node
/**
 * 视觉回归基线：对关键案例渲染 + ?still 截图，保存 PNG + manifest；
 * check 重新截图并用像素阈值与基线对比，可选 JSON 输出。
 *
 * 用法：
 *   node scripts/visual-baseline.mjs snapshot [--dir fixtures/visual-baseline] [--cases flagship-command,alarm-center]
 *   node scripts/visual-baseline.mjs check [--dir fixtures/visual-baseline] [--cases alarm-center] [--json]
 */

import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderHtml } from './render.mjs'
import { compareBaselineFile } from './lib/delivery-gate.mjs'
import { decodePng } from './lib/png.mjs'
import { findChromes, takeScreenshot } from './verify.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const DEFAULT_VISUAL_CASES = ['flagship-command', 'alarm-center', 'city-drill', 'production-monitor', 'header-inline']

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
}

function parseArgs(argv) {
  const args = { cmd: argv[0] || 'check', dir: path.join(ROOT, 'fixtures', 'visual-baseline'), cases: DEFAULT_VISUAL_CASES, json: false }
  for (let i = 1; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--dir') args.dir = path.resolve(argv[++i])
    else if (arg === '--cases') args.cases = String(argv[++i] || '').split(',').map(s => s.trim()).filter(Boolean)
    else if (arg === '--json') args.json = true
  }
  if (!args.cases.length) args.cases = DEFAULT_VISUAL_CASES
  return args
}

function renderExampleToFile(name, dir) {
  const specFile = path.join(ROOT, 'examples', `${name}.json`)
  if (!fs.existsSync(specFile)) throw new Error(`找不到示例：examples/${name}.json`)
  const spec = JSON.parse(fs.readFileSync(specFile, 'utf8'))
  const html = renderHtml(spec).html
  const file = path.join(dir, `${name}.html`)
  fs.writeFileSync(file, html, 'utf8')
  return { file, htmlBytes: Buffer.byteLength(html) }
}

export function snapshotBaselines({ dir = path.join(ROOT, 'fixtures', 'visual-baseline'), cases = DEFAULT_VISUAL_CASES } = {}) {
  const chromes = findChromes()
  if (!chromes.length) return { ok: false, skipped: true, error: '没有找到 Chrome/Chromium，无法生成视觉基线' }
  fs.mkdirSync(dir, { recursive: true })
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'screen-visual-snap-'))
  try {
    const entries = []
    for (const name of cases) {
      if (!/^[A-Za-z0-9._-]+$/.test(name)) throw new Error(`非法案例名：${name}`)
      const { file, htmlBytes } = renderExampleToFile(name, tmp)
      const image = path.join(dir, `${name}.png`)
      const shot = takeScreenshot(file, image)
      if (!shot.ok) throw new Error(`${name} 截图失败：${shot.error}`)
      const png = decodePng(image)
      entries.push({
        name,
        spec: `examples/${name}.json`,
        image: `${name}.png`,
        width: png.width,
        height: png.height,
        bytes: fs.statSync(image).size,
        sha256: sha256(image),
        htmlBytes,
      })
    }
    const manifest = { version: '1.0', cases: entries }
    fs.writeFileSync(path.join(dir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
    return { ok: true, dir, manifest }
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
}

export function checkBaselines({ dir = path.join(ROOT, 'fixtures', 'visual-baseline'), cases = null } = {}) {
  const manifestFile = path.join(dir, 'manifest.json')
  if (!fs.existsSync(manifestFile)) return { ok: false, skipped: true, error: `视觉基线不存在：${manifestFile}（先运行 snapshot）` }
  const chromes = findChromes()
  if (!chromes.length) return { ok: false, skipped: true, error: '没有找到 Chrome/Chromium，跳过视觉回归' }
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'))
  const list = manifest.cases || []
  const selected = cases && cases.length ? list.filter(c => cases.includes(c.name)) : list
  if (!selected.length) return { ok: false, error: `基线中没有匹配的案例：${(cases || []).join(', ')}` }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'screen-visual-check-'))
  try {
    const results = []
    for (const entry of selected) {
      const baselineFile = path.join(dir, entry.image)
      if (!fs.existsSync(baselineFile)) {
        results.push({ name: entry.name, ok: false, error: `缺少基线图片 ${entry.image}` })
        continue
      }
      const { file } = renderExampleToFile(entry.name, tmp)
      const shotFile = path.join(tmp, `${entry.name}.png`)
      const shot = takeScreenshot(file, shotFile)
      if (!shot.ok) {
        results.push({ name: entry.name, ok: false, error: shot.error })
        continue
      }
      const diff = compareBaselineFile(baselineFile, shotFile)
      results.push({
        name: entry.name,
        ok: diff.ok === true,
        ratio: diff.ratio,
        diffPixels: diff.diffPixels,
        totalPixels: diff.totalPixels,
        box: diff.box || null,
        ...(diff.error ? { error: diff.error } : {}),
      })
    }
    return { ok: results.every(r => r.ok), dir, results }
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  let result
  if (args.cmd === 'snapshot') {
    result = snapshotBaselines({ dir: args.dir, cases: args.cases })
  }
  else if (args.cmd === 'check') {
    result = checkBaselines({ dir: args.dir, cases: args.cases.length === DEFAULT_VISUAL_CASES.length ? null : args.cases })
  }
  else {
    console.error('用法：screen-gen visual-baseline snapshot|check [--dir <dir>] [--cases a,b,c] [--json]')
    process.exit(2)
  }
  if (args.json) console.log(JSON.stringify(result, null, 2))
  else if (result.skipped) {
    console.log(`· ${result.error || '跳过视觉回归'}`)
  }
  else if (args.cmd === 'snapshot') {
    console.log(`✓ 已生成视觉基线 ${result.manifest.cases.length} 张 → ${result.dir}`)
    for (const item of result.manifest.cases) console.log(`  - ${item.name}.png · ${item.width}×${item.height} · ${(item.bytes / 1024).toFixed(0)} KB`)
  }
  else {
    console.log(`${result.ok ? '✓' : '✗'} 视觉回归：${result.results.filter(r => r.ok).length}/${result.results.length} 通过`)
    for (const item of result.results) {
      if (item.ok) console.log(`  ✓ ${item.name}（差异 ${((item.ratio || 0) * 100).toFixed(3)}%）`)
      else console.log(`  ✗ ${item.name}${item.error ? `：${item.error}` : `（差异 ${((item.ratio || 0) * 100).toFixed(3)}%）`}`)
    }
  }
  if (result.skipped) process.exit(0)
  process.exit(result.ok ? 0 : 1)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
