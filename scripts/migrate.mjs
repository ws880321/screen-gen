#!/usr/bin/env node
/**
 * screen-gen migrate — 批量把旧 screen.json 迁移到当前 skill 约定。
 *
 * 默认 dry-run，不改文件；加 --write 才写回，--check 有待迁移项时退出码 1。
 * 迁移内容（保守、不改业务布局与数据）：
 *   - version 缺失/数字 → "1.0"
 *   - theme / theme.preset 旧别名 → 当前规范主题 id
 *   - 补充 motion 画笔动画配置（默认 preset=brush；可用 --motion brush|scan|fade|auto，--no-motion 跳过）
 *   - footerRight 里的 SCREEN-GEN x.y.z 版本号更新为当前 package.json 版本
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { THEME_ALIASES } from './lib/themes.mjs'
import { MOTION_PRESETS } from './lib/motion.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version

const MOTION_BRUSH = {
  preset: 'brush',
  pen: true,
  penStyle: 'brush',
  trail: true,
  trailLength: 110,
  rough: true,
  charts: true,
  map: true,
  sequence: 'brush',
  granularity: 'normal',
  stagger: 70,
  order: 'reading',
}

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'assets', '.screen-cache', '.cache'])

function parseArgs(argv) {
  const out = { targets: [], write: false, check: false, json: false, motion: 'brush', motionEnabled: true }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--write') out.write = true
    else if (arg === '--check') out.check = true
    else if (arg === '--json') out.json = true
    else if (arg === '--no-motion') out.motionEnabled = false
    else if (arg === '--motion') out.motion = argv[++i] || 'brush'
    else if (arg.startsWith('--motion=')) out.motion = arg.slice('--motion='.length)
    else if (arg === '-h' || arg === '--help') out.help = true
    else if (!arg.startsWith('-')) out.targets.push(arg)
  }
  return out
}

function collectFiles(targets) {
  const files = []
  const seen = new Set()
  const add = file => {
    const abs = path.resolve(file)
    if (seen.has(abs)) return
    seen.add(abs)
    files.push(abs)
  }
  const walk = (dir, depth) => {
    if (depth > 5) return
    let entries = []
    try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
    entries.sort((a, b) => a.name.localeCompare(b.name))
    for (const entry of entries) {
      if (entry.name.startsWith('.') && entry.name !== '.') continue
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

function motionPatch(presetName) {
  const preset = presetName === 'auto' ? 'brush' : presetName
  if (preset === 'brush') return { ...MOTION_BRUSH }
  const base = { ...MOTION_BRUSH, ...(MOTION_PRESETS[preset] || {}) }
  base.preset = presetName
  return base
}

export function migrateSpecObject(spec, options = {}) {
  const changes = []
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) return { spec, changes: ['not-object'] }
  const out = JSON.parse(JSON.stringify(spec))
  if (out.version !== '1.0') {
    out.version = '1.0'
    changes.push('version')
  }
  if (typeof out.theme === 'string' && THEME_ALIASES[out.theme]) {
    out.theme = THEME_ALIASES[out.theme]
    changes.push('theme:alias')
  }
  else if (out.theme && typeof out.theme === 'object' && typeof out.theme.preset === 'string' && THEME_ALIASES[out.theme.preset]) {
    out.theme.preset = THEME_ALIASES[out.theme.preset]
    changes.push('theme.preset:alias')
  }
  if (options.motionEnabled !== false) {
    const patch = motionPatch(options.motion || 'brush')
    const prev = out.motion && typeof out.motion === 'object' && !Array.isArray(out.motion) ? out.motion : {}
    const before = JSON.stringify(prev)
    const next = { ...patch, ...prev }
    if (JSON.stringify(next) !== before) {
      out.motion = next
      changes.push('motion')
    }
  }
  if (typeof out.footerRight === 'string' && /SCREEN-GEN\s+\d+\.\d+\.\d+/i.test(out.footerRight)) {
    const next = out.footerRight.replace(/SCREEN-GEN\s+\d+\.\d+\.\d+/i, `SCREEN-GEN ${VERSION}`)
    if (next !== out.footerRight) {
      out.footerRight = next
      changes.push('footerRight:version')
    }
  }
  return { spec: out, changes }
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help || !args.targets.length) {
    console.log('用法：screen-gen migrate <screen.json | 目录...> [--motion brush|scan|fade|auto] [--no-motion] [--write] [--check] [--json]')
    process.exit(args.help ? 0 : 2)
  }
  if (!['brush', 'scan', 'fade', 'auto'].includes(args.motion)) {
    console.error(`未知 motion 预设：${args.motion}（可选 brush / scan / fade / auto）`)
    process.exit(2)
  }
  const files = collectFiles(args.targets)
  const results = []
  for (const file of files) {
    if (!fs.existsSync(file)) {
      results.push({ file: path.relative(process.cwd(), file), ok: false, error: '文件不存在', changes: [] })
      continue
    }
    let raw
    try { raw = fs.readFileSync(file, 'utf8') } catch (e) {
      results.push({ file: path.relative(process.cwd(), file), ok: false, error: `读取失败：${e.message}`, changes: [] })
      continue
    }
    let spec
    try { spec = JSON.parse(raw) } catch (e) {
      results.push({ file: path.relative(process.cwd(), file), ok: false, error: `JSON 解析失败：${e.message}`, changes: [] })
      continue
    }
    const migrated = migrateSpecObject(spec, args)
    const changed = migrated.changes.length > 0 && JSON.stringify(migrated.spec) !== JSON.stringify(spec)
    if (args.write && changed) {
      fs.writeFileSync(file, `${JSON.stringify(migrated.spec, null, 2)}\n`, 'utf8')
    }
    results.push({
      file: path.relative(process.cwd(), file),
      ok: true,
      changed,
      written: !!(args.write && changed),
      changes: migrated.changes,
    })
  }
  const changedFiles = results.filter(r => r.changed)
  const errors = results.filter(r => !r.ok)
  const summary = {
    version: VERSION,
    root: process.cwd(),
    total: results.length,
    changed: changedFiles.length,
    errors: errors.length,
    written: args.write ? changedFiles.length : 0,
    dryRun: !args.write,
    files: results,
  }
  if (args.json) {
    console.log(JSON.stringify(summary, null, 2))
  }
  else {
    for (const item of results) {
      if (!item.ok) console.log(`✗ ${item.file}：${item.error}`)
      else if (item.changed) console.log(`${item.written ? '✓ 已写入' : '· 待迁移'} ${item.file}（${item.changes.join(', ')}）`)
      else console.log(`✓ 已是最新 ${item.file}`)
    }
    console.log(`\n${args.write ? '迁移完成' : 'dry-run（加 --write 写回）'}：扫描 ${summary.total} 个 · 待迁移 ${summary.changed} 个${summary.errors ? ` · 错误 ${summary.errors} 个` : ''}`)
  }
  if (errors.length) process.exit(1)
  if (args.check && changedFiles.length && !args.write) process.exit(1)
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
