#!/usr/bin/env node
/**
 * 批量跑案例：从需求库按目录名排序，跳过已入账案例，逐个调用 run-case.mjs。
 * 用法：node benchmarks/lib/run-batch.mjs <起始编号> <数量> [需求库目录]
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const start = Number(process.argv[2] || 17)
const count = Number(process.argv[3] || 5)
const library = path.resolve(process.argv[4] || '/Users/wangshuai/Desktop/需求库')
const indexPath = path.join(ROOT, 'benchmarks', 'projects', '_case-index.json')
const index = fs.existsSync(indexPath) ? JSON.parse(fs.readFileSync(indexPath, 'utf8')) : {}
const used = new Set(Object.keys(index))
const manual = new Set(['数字农田案例001'])
const cases = fs.readdirSync(library, { withFileTypes: true })
  .filter(entry => entry.isDirectory() && entry.name.includes('案例'))
  .map(entry => entry.name)
  .sort()
  .filter(name => !used.has(name) && !manual.has(name))

let id = start
let done = 0
let skipped = 0
const results = []
while (done < count && id <= 100) {
  const caseName = cases.shift()
  if (!caseName) break
  const rid = `R${String(id).padStart(3, '0')}`
  console.log(`▶ ${rid} ${caseName}`)
  const run = spawnSync(process.execPath, [
    path.join(ROOT, 'benchmarks', 'lib', 'run-case.mjs'),
    path.join(library, caseName),
    rid,
  ], { cwd: ROOT, encoding: 'utf8', timeout: 600_000, maxBuffer: 16 * 1024 * 1024 })
  if (run.status !== 0) {
    skipped += 1
    console.error(`✗ ${rid} ${caseName} 跳过：${(run.stdout || run.stderr || '').trim().split('\n').slice(-4).join(' | ')}`)
    continue
  }
  let summary
  try {
    summary = JSON.parse(run.stdout.slice(run.stdout.lastIndexOf('{')))
  }
  catch {
    skipped += 1
    console.error(`✗ ${rid} ${caseName} 输出无法解析：${run.stdout.slice(-300)}`)
    continue
  }
  index[caseName] = rid
  fs.writeFileSync(indexPath, `${JSON.stringify(index, null, 2)}\n`)
  results.push(summary)
  done += 1
  id += 1
  console.log(`✓ ${rid} ${caseName} · ${summary.title} · screen ${summary.screen} (${summary.decision}) · Anov ${summary.anov}`)
}
console.log(JSON.stringify({
  done,
  skipped,
  nextId: id,
  summary: results.map(item => `${item.id} ${item.title} screen ${item.screen} ${item.decision} anov ${item.anov}`),
}))
