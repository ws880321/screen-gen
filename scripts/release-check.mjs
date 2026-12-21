#!/usr/bin/env node
/**
 * 发布包自检（v8）：版本号、发布白名单、必需文件、目录清理与文档同步。
 *
 * 用法：
 *   node scripts/release-check.mjs [--json]
 *
 * 不调用 npm pack（避免扫描本地 case / 验证台账目录）；按 package.json#files
 * 模拟发布白名单，并检查本地案例 / 缓存 / 工作树不会被带入。
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildCatalog } from './lib/catalog.mjs'
import { buildDslDocs } from './lib/docs.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const REQUIRED = [
  'package.json',
  'bin/screen-gen.mjs',
  'SKILL.md',
  'README.md',
  'THIRD_PARTY_NOTICES.md',
  'CHANGELOG.md',
  'catalog.json',
  'docs/dsl.md',
  'schemas/screen.schema.json',
  'references/spec.md',
  'references/widgets.md',
  'references/layouts.md',
  'references/themes.md',
  'references/data.md',
  'references/quality.md',
  'references/packs.md',
  'references/fonts.md',
  'references/3d-assets.md',
  'references/3d-postfx.md',
  'references/contributing.md',
  'assets/echarts.min.js',
  'assets/china.json',
  'assets/vendor/three.min.js',
  'scripts/test.mjs',
  'scripts/style-eval.mjs',
  'examples/flagship-command.json',
  'templates/operations.json',
  'templates/datacenter-2.5d.json',
  'fixtures/golden.json',
  'fixtures/feedback-ledger.json',
  'benchmarks/README.md',
  'benchmarks/visual-eval.md',
]

// 本地案例、验证台账、缓存、工作树、临时产物绝不能进入发布包
const FORBIDDEN_PATTERNS = [
  /^\.claude\//,
  /^\.tmp-/,
  /^\.screen-cache\//,
  /^node_modules\//,
  /^dist\//,
  /^demo\//,
  /^case-library\//,
  /^layout-gallery\//,
  /^showcase\//,
  /^v\d+-\d+(?:-regen\.log)?(?:\/|$)/,
  /^v\d+.*\.zip$/,
  /^benchmarks\/projects\//,
  /^benchmarks\/index\.html$/,
  /^benchmarks\/bench\.json$/,
  /^(?:agriculture-dashboard|beijing-2\.5d-demo|energy-3d-demo|population-dashboard|\d+-dashboard|\d+-demo)\//,
  /\.log$/,
  /\.zip$/,
  /(^|\/)\.DS_Store$/,
  /(^|\/)\.tmp-/,
]

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.DS_Store' || entry.name === 'node_modules') continue
    const abs = path.join(dir, entry.name)
    const rel = path.relative(ROOT, abs).split(path.sep).join('/')
    if (entry.isDirectory()) {
      if (entry.name === 'projects' && rel === 'benchmarks/projects') continue
      if (entry.name === '.tmp' || entry.name.startsWith('.tmp-')) continue
      walk(abs, out)
    }
    else if (entry.isFile()) out.push(rel)
  }
  return out
}

function collectFiles(patterns) {
  const files = new Set()
  for (const raw of patterns || []) {
    const pattern = String(raw).replace(/^\.\//, '').replace(/\/$/, '')
    if (!pattern) continue
    if (pattern.includes('*')) {
      const re = new RegExp('^' + pattern.split('*').map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*') + '$')
      for (const file of walk(ROOT)) if (re.test(file)) files.add(file)
      continue
    }
    const abs = path.join(ROOT, pattern)
    if (!fs.existsSync(abs)) continue
    const stat = fs.statSync(abs)
    if (stat.isDirectory()) {
      for (const file of walk(abs)) files.add(file)
    }
    else if (stat.isFile()) files.add(pattern)
  }
  return [...files].sort()
}

export function checkRelease(root = ROOT) {
  const errors = []
  const warnings = []
  const pkgPath = path.join(root, 'package.json')
  if (!fs.existsSync(pkgPath)) return { ok: false, version: null, files: [], bytes: 0, errors: ['缺少 package.json'], warnings }
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
  const version = pkg.version || ''
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) errors.push(`package.json version 不是合法 semver：${JSON.stringify(version)}`)
  if (pkg.private === true) warnings.push('package.json private=true：仅本地/内部发布，不会发布到 npm registry')
  if (!Array.isArray(pkg.files) || !pkg.files.length) errors.push('package.json 缺少 files 发布白名单')
  const files = collectFiles(pkg.files || [])
  const missing = REQUIRED.filter(file => !files.includes(file))
  if (missing.length) errors.push(`发布白名单缺少必需文件：${missing.join('、')}`)
  const forbidden = files.filter(file => FORBIDDEN_PATTERNS.some(re => re.test(file)))
  if (forbidden.length) errors.push(`发布包混入本地/临时文件：${forbidden.slice(0, 8).join('、')}${forbidden.length > 8 ? ' …' : ''}`)
  let bytes = 0
  for (const file of files) {
    try { bytes += fs.statSync(path.join(root, file)).size } catch { /* ignore */ }
  }
  // 单文件默认交付预算不因重资产被拉起：three vendor 只保留核心库
  for (const heavy of ['assets/vendor/three/examples', 'assets/vendor/gltf', 'assets/vendor/postprocessing']) {
    if (fs.existsSync(path.join(root, heavy))) errors.push(`发布包不应默认携带重资产目录：${heavy}`)
  }
  // CHANGELOG 必须包含当前版本小节，避免版本升了没有发布说明
  const changelogPath = path.join(root, 'CHANGELOG.md')
  if (fs.existsSync(changelogPath)) {
    const changelog = fs.readFileSync(changelogPath, 'utf8')
    const versionRe = new RegExp('^##\\s+' + version.replace(/\./g, '\\.') + '(?:\\s|（|\\(|$)', 'm')
    if (!versionRe.test(changelog)) errors.push(`CHANGELOG.md 缺少当前版本 ${version} 的标题小节`)
  }
  // 文档与 schema / 注册表保持同步（避免发布过期 DSL 文档或 catalog）
  try {
    const catalogPath = path.join(root, 'catalog.json')
    if (fs.existsSync(catalogPath)) {
      const disk = JSON.parse(fs.readFileSync(catalogPath, 'utf8'))
      const fresh = buildCatalog()
      if (JSON.stringify(disk) !== JSON.stringify(fresh)) errors.push('catalog.json 与当前 schema/注册表不同步（运行 screen-gen describe --out catalog.json）')
    }
  }
  catch (e) { warnings.push(`catalog 校验跳过：${e.message}`) }
  try {
    const docsPath = path.join(root, 'docs/dsl.md')
    if (fs.existsSync(docsPath)) {
      const disk = fs.readFileSync(docsPath, 'utf8')
      const fresh = buildDslDocs()
      if (disk !== fresh) errors.push('docs/dsl.md 与当前 schema 不同步（运行 screen-gen docs --out docs/dsl.md）')
    }
  }
  catch (e) { warnings.push(`dsl.md 校验跳过：${e.message}`) }
  return { ok: errors.length === 0, version, files, fileCount: files.length, bytes, errors, warnings }
}

function main() {
  const json = process.argv.includes('--json')
  const result = checkRelease()
  if (json) {
    console.log(JSON.stringify({ ok: result.ok, version: result.version, fileCount: result.fileCount, bytes: result.bytes, errors: result.errors, warnings: result.warnings }, null, 2))
  }
  else {
    console.log(`screen-gen ${result.version} 发布自检：${result.ok ? '通过' : '失败'}`)
    console.log(`发布文件 ${result.fileCount} 个 · ${(result.bytes / 1024 / 1024).toFixed(2)} MB`)
    for (const warning of result.warnings) console.log(`⚠ ${warning}`)
    for (const error of result.errors) console.log(`✗ ${error}`)
  }
  process.exit(result.ok ? 0 : 1)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
