#!/usr/bin/env node
/**
 * screen-gen upgrade — 一键升级旧案例：migrate 旧 spec 约定 → 最新技能渲染（含画笔动画）→ 可选校验。
 *
 * 用法：screen-gen upgrade <screen.json|目录...> [--motion brush|scan|fade|auto] [--no-motion]
 *        [--no-render] [--check] [--jobs N] [--json]
 * 默认：写入迁移后的 screen.json，并用最新技能输出 dist/index.html + dist/index.motion.html。
 * --check：只检查是否有待迁移项/缺 dist，不写文件；有待迁移或缺失则退出码 1。
 */
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { migrateSpecObject } from './migrate.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'assets', '.screen-cache', '.cache'])

function parseArgs(argv) {
  const out = { targets: [], motion: 'brush', motionEnabled: true, render: true, check: false, json: false, jobs: 1 }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--motion') out.motion = argv[++i] || 'brush'
    else if (arg.startsWith('--motion=')) out.motion = arg.slice(9)
    else if (arg === '--no-motion') out.motionEnabled = false
    else if (arg === '--no-render') out.render = false
    else if (arg === '--check') out.check = true
    else if (arg === '--jobs') out.jobs = Math.max(1, Number(argv[++i]) || 1)
    else if (arg.startsWith('--jobs=')) out.jobs = Math.max(1, Number(arg.slice(7)) || 1)
    else if (arg === '--json') out.json = true
    else if (arg === '-h' || arg === '--help') out.help = true
    else if (!arg.startsWith('-')) out.targets.push(arg)
  }
  return out
}

function collectSpecs(targets) {
  const files = []
  const seen = new Set()
  const add = file => { const abs = path.resolve(file); if (!seen.has(abs)) { seen.add(abs); files.push(abs) } }
  const walk = (dir, depth) => {
    if (depth > 5) return
    let entries = []
    try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
    entries.sort((a, b) => a.name.localeCompare(b.name))
    for (const entry of entries) {
      if (entry.isFile() && entry.name === 'screen.json') add(path.join(dir, entry.name))
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || SKIP_DIRS.has(entry.name)) continue
      walk(path.join(dir, entry.name), depth + 1)
    }
  }
  for (const target of targets) {
    const abs = path.resolve(target)
    let stat = null
    try { stat = fs.statSync(abs) } catch { stat = null }
    if (!stat) { files.push(abs); continue }
    if (stat.isFile()) add(abs)
    else if (stat.isDirectory()) walk(abs, 0)
  }
  return files
}

function spawnRender(args) {
  return new Promise(resolve => {
    const child = spawn(args.execPath, args.argv, { stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    let timedOut = false
    const timer = setTimeout(() => { timedOut = true; try { child.kill('SIGTERM') } catch { /* ignore */ } }, 120_000)
    child.stdout.on('data', chunk => { stdout += chunk })
    child.stderr.on('data', chunk => { stderr += chunk })
    child.on('error', error => { clearTimeout(timer); resolve({ status: 1, stdout, stderr: `${stderr}\n${error.message}` }) })
    child.on('close', code => { clearTimeout(timer); resolve({ status: timedOut ? 1 : (code ?? 1), stdout, stderr: timedOut ? `${stderr}\nrender 超时` : stderr }) })
  })
}

async function renderItem(file, item, args, parallel) {
  const distDir = path.join(path.dirname(file), 'dist')
  const renderArgs = [path.join(ROOT, 'scripts', 'render.mjs'), file, '--out', distDir, '--json']
  if (args.motionEnabled) renderArgs.push('--motion')
  // 并行渲染时关闭共享 .screen-cache，避免多个子进程同时写同一缓存文件
  if (parallel) renderArgs.push('--no-cache')
  const run = await spawnRender({ execPath: process.execPath, argv: renderArgs })
  let parsed = null
  try { parsed = JSON.parse(String(run.stdout || '').trim() || '{}') } catch { parsed = null }
  if (run.status !== 0 || !parsed?.ok) {
    item.error = parsed?.error?.message || parsed?.error || String(run.stderr || '').trim().split('\n').slice(-2).join(' ') || 'render 失败'
    return false
  }
  item.rendered = true
  item.output = { html: parsed.outputs?.[0] || item.output.html, motion: parsed.motion || item.output.motion }
  item.warnings = parsed.validation?.warnings || []
  item.bytes = { html: parsed.htmlBytes || 0, motion: parsed.motionBytes || 0 }
  return true
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help || !args.targets.length) {
    console.log('用法：screen-gen upgrade <screen.json|目录...> [--motion brush|scan|fade|auto] [--no-motion] [--no-render] [--check] [--jobs N] [--json]')
    process.exit(args.help ? 0 : 2)
  }
  const files = collectSpecs(args.targets)
  const results = new Array(files.length)
  const pending = []
  let failed = 0
  for (let index = 0; index < files.length; index += 1) {
    const file = files[index]
    const item = { file: path.relative(process.cwd(), file), migrated: false, changes: [], rendered: false, output: {}, warnings: [], error: null }
    results[index] = item
    if (!fs.existsSync(file)) { item.error = '文件不存在'; failed += 1; continue }
    let spec
    try { spec = JSON.parse(fs.readFileSync(file, 'utf8')) } catch (e) { item.error = `JSON 解析失败：${e.message}`; failed += 1; continue }
    const migrated = migrateSpecObject(spec, args)
    const changed = migrated.changes.length > 0 && JSON.stringify(migrated.spec) !== JSON.stringify(spec)
    item.migrated = changed
    item.changes = migrated.changes
    const distDir = path.join(path.dirname(file), 'dist')
    item.output = { html: path.relative(process.cwd(), path.join(distDir, 'index.html')), motion: path.relative(process.cwd(), path.join(distDir, 'index.motion.html')) }
    if (args.check) {
      const missingDist = args.render && (!fs.existsSync(path.join(distDir, 'index.html')) || (args.motionEnabled && !fs.existsSync(path.join(distDir, 'index.motion.html'))))
      if (changed || missingDist) { item.needsUpgrade = true; failed += 1 }
      continue
    }
    if (changed) fs.writeFileSync(file, `${JSON.stringify(migrated.spec, null, 2)}\n`, 'utf8')
    if (args.render) pending.push({ file, item, index })
  }

  if (pending.length) {
    const workerCount = Math.max(1, Math.min(args.jobs, pending.length))
    const parallel = workerCount > 1
    let cursor = 0
    const worker = async () => {
      while (true) {
        const current = cursor
        cursor += 1
        if (current >= pending.length) return
        const { file, item } = pending[current]
        const ok = await renderItem(file, item, args, parallel)
        if (!ok) failed += 1
      }
    }
    await Promise.all(Array.from({ length: workerCount }, () => worker()))
  }

  const summary = {
    ok: failed === 0,
    total: results.length,
    migrated: results.filter(r => r.migrated).length,
    rendered: results.filter(r => r.rendered).length,
    failed,
    check: args.check,
    jobs: args.jobs,
    files: results,
  }
  if (args.json) console.log(JSON.stringify(summary, null, 2))
  else {
    for (const item of results) {
      if (item.error) console.log(`✗ ${item.file}：${item.error}`)
      else if (args.check) console.log(`${item.needsUpgrade ? '· 待升级' : '✓ 已是最新'} ${item.file}${item.changes.length ? `（${item.changes.join(', ')}）` : ''}`)
      else console.log(`✓ ${item.file}${item.migrated ? `（迁移：${item.changes.join(', ')}）` : ''}${item.rendered ? ` → ${item.output.html}${item.output.motion ? ' + 动画版' : ''}` : ''}`)
    }
    console.log(`\n${args.check ? '检查完成' : '升级完成'}：${summary.total} 个 · 迁移 ${summary.migrated} · 渲染 ${summary.rendered}${summary.failed ? ` · 失败 ${summary.failed}` : ''}`)
  }
  process.exit(failed ? 1 : 0)
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main().catch(error => { console.error(error?.stack || error); process.exit(1) })
