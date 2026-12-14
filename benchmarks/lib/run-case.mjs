#!/usr/bin/env node
/**
 * 单个案例的完整 bench 流程：生成 → check → render → 截图 → bench finish → 读门禁。
 * 用法：node benchmarks/lib/run-case.mjs <案例目录> <R0xx> [标题]
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from './build-case.mjs'
import { takeScreenshot } from '../../scripts/verify.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const [caseArg, id, titleArg] = process.argv.slice(2)
if (!caseArg || !id) {
  console.error('用法：node benchmarks/lib/run-case.mjs <案例目录> <R0xx> [标题]')
  process.exit(2)
}
const caseDir = path.resolve(caseArg)
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `screen-${id}-`))
const projectDir = path.join(ROOT, 'benchmarks', 'projects', id.toLowerCase())
const reqFile = (() => {
  const dir = path.join(caseDir, '需求')
  const file = fs.readdirSync(dir).find(name => name.endsWith('.md'))
  return path.join(dir, file)
})()

function run(args, options = {}) {
  const result = spawnSync(process.execPath, args, {
    cwd: ROOT, encoding: 'utf8', timeout: 600_000, ...options,
  })
  if (result.status !== 0) {
    throw new Error(`${args.slice(1, 3).join(' ')} 失败：\n${result.stdout || ''}\n${result.stderr || ''}`)
  }
  return result.stdout || ''
}

const generated = build(caseDir, tmp, titleArg)
const benchNow = JSON.parse(fs.readFileSync(path.join(ROOT, 'benchmarks', 'bench.json'), 'utf8'))
if (benchNow.requirements.some(item => item.title === generated.title)) {
  const suffix = path.basename(caseDir).match(/(\d+)$/)?.[1]
  if (suffix) generated.title = `${generated.title} ${suffix}`
}
const dataFile = path.join(tmp, 'data.json')
const specFile = path.join(tmp, 'screen.json')

run([path.join(ROOT, 'bin', 'screen-gen.mjs'), 'check', specFile, '--data', dataFile])
const distDir = path.join(tmp, 'dist')
const started = Date.now()
run([path.join(ROOT, 'bin', 'screen-gen.mjs'), 'render', specFile, '--data', dataFile, '--out', distDir])
const renderMs = Date.now() - started
const shot = path.join(tmp, 'screenshot.png')
const screenshot = takeScreenshot(path.join(distDir, 'index.html'), shot, { width: 1920, height: 1080 })
if (!screenshot.ok) throw new Error(screenshot.error)

const existing = JSON.parse(fs.readFileSync(path.join(ROOT, 'benchmarks', 'bench.json'), 'utf8'))
const has = existing.requirements.some(item => item.id === id)
if (!has) run([path.join(ROOT, 'scripts', 'bench.mjs'), 'add', '--id', id, '--title', generated.title, '--requirement', reqFile])
run([path.join(ROOT, 'scripts', 'bench.mjs'), 'start', '--id', id])
fs.mkdirSync(projectDir, { recursive: true })
fs.copyFileSync(dataFile, path.join(projectDir, 'data.json'))
fs.copyFileSync(specFile, path.join(projectDir, 'screen.json'))
const finishOut = run([
  path.join(ROOT, 'scripts', 'bench.mjs'), 'finish', '--id', id,
  '--spec', specFile, '--dist', distDir, '--screenshot', shot,
  '--render-ms', String(renderMs), '--data', dataFile,
])
const gate = JSON.parse(fs.readFileSync(path.join(projectDir, 'score', 'gate.json'), 'utf8'))
const anov = JSON.parse(fs.readFileSync(path.join(projectDir, 'score-anov', 'summary.json'), 'utf8'))
console.log(JSON.stringify({
  id,
  case: path.basename(caseDir),
  title: generated.title,
  theme: generated.theme,
  renderMs,
  screen: gate.score,
  decision: gate.decision,
  reasons: gate.reasons,
  anov: anov.score.total,
  finish: finishOut.trim().split('\n').slice(-2),
}, null, 2))
