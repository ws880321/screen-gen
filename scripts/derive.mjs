#!/usr/bin/env node
/** 从 records 自动生成常见 derive：分类汇总 + 指标总量。 */
import fs from 'node:fs'
import path from 'node:path'
import { applyDerives } from './lib/derive.mjs'
const [input, ...rest] = process.argv.slice(2)
let dataFile = null; let out = null; let apply = false; let explain = false
for (let i = 0; i < rest.length; i += 1) {
  if (rest[i] === '--data') dataFile = rest[++i]
  else if (rest[i] === '--out') out = rest[++i]
  else if (rest[i] === '--apply') apply = true
  else if (rest[i] === '--explain') explain = true
}
if (!input) { console.error('用法：screen-gen derive screen.json --data data.json [--out derive.json] [--apply]'); process.exit(2) }
const spec = JSON.parse(fs.readFileSync(path.resolve(input), 'utf8'))
let data = {}
if (dataFile && fs.existsSync(path.resolve(dataFile))) data = JSON.parse(fs.readFileSync(path.resolve(dataFile), 'utf8'))
const records = Array.isArray(data) ? data : (data.records || data.datasets?.records || [])
if (!Array.isArray(records) || !records.length) { console.error('没有 records 可供 derive 分析'); process.exit(1) }
const keys = [...new Set(records.flatMap(row => Object.keys(row || {})))]
const numeric = keys.filter(k => records.some(row => Number.isFinite(Number(row[k])) && String(row[k]).trim() !== ''))
const dims = keys.filter(k => !numeric.includes(k) && records.some(row => row[k] != null && String(row[k]).trim() !== ''))
const derive = {}
for (const dim of dims.slice(0, 4)) {
  for (const metric of numeric.slice(0, 4)) {
    derive[`${dim}_${metric}`] = { source: 'records', groupBy: dim, sum: { value: metric }, sort: 'desc', limit: 10 }
  }
}
for (const metric of numeric.slice(0, 6)) {
  derive[`${metric}_total`] = { source: 'records', sum: { value: metric } }
}
const suggestions = {
  records: records.length,
  dimensions: dims.slice(0, 8),
  metrics: numeric.slice(0, 8),
  derive,
}
spec.derive = { ...(spec.derive || {}), ...derive }
if (apply) {
  const target = out ? path.resolve(out) : path.resolve(input)
  fs.writeFileSync(target, `${JSON.stringify(spec, null, 2)}\n`)
  console.error(`✓ 已写入 derive → ${target}`)
}
else console.log(JSON.stringify(suggestions, null, 2))
if (explain) {
  const doc = JSON.parse(JSON.stringify(spec))
  if (!doc.datasets || typeof doc.datasets !== 'object') doc.datasets = {}
  doc.datasets.records = records
  const errors = []
  const warnings = []
  const trace = []
  const result = applyDerives(doc, { errors, warnings, trace })
  console.log(JSON.stringify({ ok: errors.length === 0, names: result.names, trace, errors, warnings }, null, 2))
  process.exit(errors.length ? 1 : 0)
}
