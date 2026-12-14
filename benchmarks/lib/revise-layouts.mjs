#!/usr/bin/env node
/**
 * 按 _layout-plan.json 重做指定需求：重建布局 → check → render → 截图 → bench revise。
 * 用法：node benchmarks/lib/revise-layouts.mjs R012,R013,R014
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from './build-case.mjs'
import { takeScreenshot } from '../../scripts/verify.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const library = '/Users/wangshuai/Desktop/需求库'
const plan = JSON.parse(fs.readFileSync(path.join(ROOT, 'benchmarks', 'projects', '_layout-plan.json'), 'utf8'))
const ids = (process.argv[2] || '').split(',').map(item => item.trim()).filter(Boolean)
if (!ids.length) {
  console.error('用法：node benchmarks/lib/revise-layouts.mjs R012,R013')
  process.exit(2)
}

function run(args) {
  const result = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', timeout: 900_000, maxBuffer: 32 * 1024 * 1024 })
  if (result.status !== 0) throw new Error(`${args.slice(1, 3).join(' ')} 失败：\n${result.stdout || ''}\n${result.stderr || ''}`)
  return result.stdout || ''
}

for (const id of ids) {
  const entry = plan[id]
  if (!entry) { console.error(`✗ ${id} 不在布局计划中`); continue }
  const projectDir = path.join(ROOT, 'benchmarks', 'projects', id.toLowerCase())
  const oldScreen = JSON.parse(fs.readFileSync(path.join(projectDir, 'screen.json'), 'utf8'))
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `layout-${id}-`))
  try {
    const generated = build(path.join(library, entry.case), tmp, oldScreen.title, entry.family, entry.variant)
    const spec = path.join(tmp, 'screen.json')
    const data = path.join(tmp, 'data.json')
    run([path.join(ROOT, 'bin', 'screen-gen.mjs'), 'check', spec, '--data', data])
    const dist = path.join(tmp, 'dist')
    const started = Date.now()
    run([path.join(ROOT, 'bin', 'screen-gen.mjs'), 'render', spec, '--data', data, '--out', dist])
    const renderMs = Date.now() - started
    const shot = path.join(tmp, 'screenshot.png')
    const screenshot = takeScreenshot(path.join(dist, 'index.html'), shot, { width: 1920, height: 1080 })
    if (!screenshot.ok) throw new Error(screenshot.error)
    run([
      path.join(ROOT, 'scripts', 'bench.mjs'), 'revise', '--id', id,
      '--spec', spec, '--dist', dist, '--screenshot', shot,
      '--render-ms', String(renderMs), '--data', data,
    ])
    fs.copyFileSync(spec, path.join(projectDir, 'screen.json'))
    fs.copyFileSync(data, path.join(projectDir, 'data.json'))
    const gate = JSON.parse(fs.readFileSync(path.join(projectDir, 'score', 'gate.json'), 'utf8'))
    const anov = JSON.parse(fs.readFileSync(path.join(projectDir, 'score-anov', 'summary.json'), 'utf8'))
    console.log(`✓ ${id} ${entry.case} · ${entry.family} · screen ${gate.score} ${gate.decision} · Anov ${anov.score.total}`)
  }
  catch (e) {
    console.error(`✗ ${id} ${entry.case}：${e.message.split('\n').slice(0, 4).join(' | ')}`)
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
}
