#!/usr/bin/env node
/**
 * v7 代表案例随手验收：check（0 error / 0 warning）+ 视觉探针 P0 = 0。
 *
 *   node benchmarks/lib/smoke.mjs --root v6-114/cases --ids D005-fraud-detection,D009-mine-safety
 *   node benchmarks/lib/smoke.mjs --root v6-114/cases [--out report.json] [--json]
 *
 * 不生成/不修改案例文件；只读取 screen.json / data.json / screenshot.png。
 */

import fs from 'node:fs'
import path from 'node:path'
import { prepareForCheck } from '../../scripts/lib/state-prepare.mjs'
import { probeFile } from '../../scripts/lib/probe.mjs'

const argv = process.argv.slice(2)
const arg = name => {
  const i = argv.indexOf(name)
  return i >= 0 ? argv[i + 1] : null
}
const rootArg = arg('--root')
if (!rootArg) {
  console.error('用法：node benchmarks/lib/smoke.mjs --root <caseDir> [--ids id1,id2] [--out report.json] [--json]')
  process.exit(2)
}
const ROOT = path.resolve(rootArg)
const only = arg('--ids') ? new Set(arg('--ids').split(',').filter(Boolean)) : null
const outFile = arg('--out')
const json = argv.includes('--json')

const ids = fs.existsSync(ROOT)
  ? fs.readdirSync(ROOT)
    .filter(name => {
      const dir = path.join(ROOT, name)
      if (!fs.statSync(dir).isDirectory() || !fs.existsSync(path.join(dir, 'screen.json'))) return false
      return !only || only.has(name)
    })
    .sort()
  : []

const results = []
for (const id of ids) {
  const dir = path.join(ROOT, id)
  let spec
  try { spec = JSON.parse(fs.readFileSync(path.join(dir, 'screen.json'), 'utf8')) }
  catch (e) {
    results.push({ id, ok: false, error: `screen.json 解析失败：${e.message}` })
    continue
  }
  let data = null
  const dataFile = path.join(dir, 'data.json')
  if (fs.existsSync(dataFile)) {
    try { data = JSON.parse(fs.readFileSync(dataFile, 'utf8')) } catch { /* 交给 check 报错 */ }
  }
  let checked
  try { checked = prepareForCheck(spec, data, { demo: true }) }
  catch (e) { checked = { errors: [e.message], warnings: [] } }
  const shot = path.join(dir, 'screenshot.png')
  let probe = null
  let probeError = null
  if (fs.existsSync(shot)) {
    try { probe = probeFile(shot) }
    catch (e) { probeError = e.message }
  }
  const warnings = checked.warnings || []
  const errors = checked.errors || []
  const p0 = probe?.p0 || []
  const ok = errors.length === 0 && warnings.length === 0 && p0.length === 0 && !probeError
  results.push({
    id,
    ok,
    errors: errors.length,
    warnings: warnings.length,
    warningSamples: warnings.slice(0, 5),
    probe: probe ? { mode: probe.input?.mode, detected: probe.summary?.detectedChecks || [], p0: p0.map(item => item.code) } : null,
    ...(probeError ? { probeError } : {}),
  })
}

const passed = results.filter(item => item.ok).length
if (outFile) {
  fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true })
  fs.writeFileSync(path.resolve(outFile), `${JSON.stringify({ root: ROOT, total: results.length, passed, results }, null, 2)}\n`, 'utf8')
}
if (json) {
  console.log(JSON.stringify({ root: ROOT, total: results.length, passed, results }, null, 2))
}
else {
  for (const item of results) {
    console.log(`${item.ok ? '✓' : '✗'} ${item.id} · error ${item.errors} · warning ${item.warnings} · P0 ${item.probe?.p0?.join(',') || '-'}`)
    if (item.warningSamples?.length) console.log(`  ${item.warningSamples.join(' | ').slice(0, 200)}`)
  }
  console.log(`\n通过 ${passed}/${results.length}`)
}
process.exit(passed === results.length ? 0 : 1)
