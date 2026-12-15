#!/usr/bin/env node
/**
 * 交付打包（C1/C2）：校验 + 需求门禁 + 审计 + 渲染 + manifest。
 *
 * 用法：
 *   node scripts/deliver.mjs screen.json --out dist [--data data.json]
 *     [--patch patch.json] [--requirements requirements.json]
 *     [--audit-source data.csv] [--screenshot] [--gzip] [--json]
 *
 * 产出：index.html、screen.json、audit.json、manifest.json、README.txt；
 * 有需求清单时额外产出 coverage.json / report.md；--gzip 额外产出 index.html.gz。
 */

import { spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import zlib from 'node:zlib'
import { loadAuditConfig } from './lib/audit-config.mjs'
import { structuredErrors } from './lib/errors.mjs'
import { RECIPE_IDS } from './lib/layout-advisor.mjs'
import { flattenWidgets } from './lib/layout.mjs'
import { buildViewSpecs, injectViewNav, renderViewIndex } from './lib/split-views.mjs'
import {
  evaluateRequirements,
  loadRequirements,
  writeRequirementsArtifacts,
} from './lib/requirements.mjs'
import { DSL_VERSION, SCHEMA_SHA256 } from './lib/schema.mjs'
import { applySpecPatch, loadPatch } from './lib/spec-patch.mjs'
import { analyzeState } from './lib/state.mjs'
import { prepareForCheck } from './lib/state-prepare.mjs'
import { renderScreen } from './render.mjs'
import { takeScreenshot } from './verify.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))

function usage() {
  console.log(`screen-gen deliver — 打包可交付产物

用法:
  screen-gen deliver <screen.json> [--out dist] [--data data.json]
    [--patch patch.json] [--requirements requirements.json]
    [--audit-source <file>] [--audit-allow <a,b>]
    [--screenshot [file]] [--gzip] [--pages] [--zip] [--check]
    [--assets inline|shared]
    [--no-demo] [--layout <id>] [--split-views [--view-axis <name>]]
    [--json] [--force]

选项:
  --out <dir>            输出目录（默认 ./dist）
  --data <file>          数据 JSON
  --patch <file>         spec 补丁（优先级最高）
  --requirements <file>  需求门禁清单
  --audit-source <file>  原始数据文件，核对数字可溯源
  --screenshot [file]    额外截图（默认 <out>/screen.png）
  --gzip                 额外写 index.html.gz
  --pages                按 state 分页写出 page-<key>.html
  --zip                  调用系统 zip 打包（不可用时保留目录）
  --check                交付校验：manifest 哈希、外链、eval、CSP
  --assets <mode>        inline（默认，单文件）/ shared（ECharts、geo、three 放 assets/，HTML 更小）
  --no-demo              不补演示数据
  --layout <id>          强制自动布局配方（${RECIPE_IDS.join(' | ')}）
  --split-views          分视图构建：每个视图独立 HTML + 入口 index.html
  --require-license      要求本地图片/视频都有授权（<file>.license.json 或 assets/licenses.json）
  --view-axis <name>     指定分视图使用的 state 轴
  --force                门禁/校验失败时也继续（不建议）
  --json                 JSON 输出
`)
}

function parseArgs(argv) {
  const opts = {
    input: null,
    outDir: 'dist',
    dataFile: null,
    patchFile: null,
    requirementsFile: null,
    auditSourceFile: null,
    auditAllow: [],
    screenshot: null,
    gzip: false,
    pages: false,
    zip: false,
    check: false,
    demo: true,
    layoutRecipe: null,
    json: false,
    force: false,
    splitViews: false,
    viewAxis: null,
    requireLicense: false,
  }
  let i = 0
  const value = flag => {
    const next = argv[++i]
    if (next === undefined) throw new Error(`选项 ${flag} 缺少值`)
    return next
  }
  for (; i < argv.length; i += 1) {
    const arg = argv[i]
    switch (arg) {
      case '--out': opts.outDir = value('--out'); break
      case '--data': opts.dataFile = value('--data'); break
      case '--patch': opts.patchFile = value('--patch'); break
      case '--requirements': opts.requirementsFile = value('--requirements'); break
      case '--audit-source': opts.auditSourceFile = value('--audit-source'); break
      case '--audit-allow':
        opts.auditAllow = value('--audit-allow').split(',').map(Number).filter(Number.isFinite)
        break
      case '--screenshot': {
        const next = argv[i + 1]
        opts.screenshot = next && !next.startsWith('-') ? argv[++i] : ''
        break
      }
      case '--assets': {
        const mode = value('--assets')
        if (!['inline', 'shared'].includes(mode)) {
          console.error(`--assets 只支持 inline / shared，收到 "${mode ?? ''}"`)
          process.exit(2)
        }
        opts.assetMode = mode
        break
      }
      case '--gzip': opts.gzip = true; break
      case '--pages': opts.pages = true; break
      case '--zip': opts.zip = true; break
      case '--check': opts.check = true; break
      case '--no-demo': opts.demo = false; break
      case '--split-views': opts.splitViews = true; break
      case '--require-license': opts.requireLicense = true; break
      case '--view-axis': opts.viewAxis = value('--view-axis'); break
      case '--layout': {
        const id = value('--layout')
        if (!RECIPE_IDS.includes(id)) {
          console.error(`--layout 只支持 ${RECIPE_IDS.join(' / ')}，收到 "${id}"`)
          process.exit(2)
        }
        opts.layoutRecipe = id
        break
      }
      case '--json': opts.json = true; break
      case '--force': opts.force = true; break
      case '-h':
      case '--help': usage(); process.exit(0); break
      default:
        if (arg.startsWith('-')) {
          console.error(`未知选项：${arg}`)
          usage()
          process.exit(2)
        }
        opts.input = arg
    }
  }
  return opts
}

function readJson(file, label) {
  try {
    return JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'))
  }
  catch (e) {
    throw new Error(`${label} 读取失败：${e.message}`)
  }
}

function sha256File(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
}

const VENDOR_FILES = [
  'echarts.min.js',
  'vendor/three.min.js',
  'vendor/three-map-3d/index.global.min.js',
]

/** 去掉内联的第三方库再扫用户产物：库自带的 new Function / fetch 不参与判定。 */
function stripVendor(html) {
  let body = html
  for (const name of VENDOR_FILES) {
    try {
      const vendor = fs.readFileSync(path.join(ROOT, 'assets', name), 'utf8')
        .replace(/<\/script/gi, '<\\/script')
      body = body.split(vendor).join('')
    }
    catch {
      // 没有该库的产物继续用原文扫描
    }
  }
  return body
}

function scanSecurity(html, options = {}) {
  const liveClient = options.liveClient === true
  const issues = []
  if (liveClient) {
    if (!/connect-src\s+'self'/.test(html)) {
      issues.push("E_CSP: client 模式需要 connect-src 'self' 才能拉取同源接口")
    }
  }
  else if (!/connect-src\s+'none'/.test(html)) {
    issues.push("E_CSP: 缺少 connect-src 'none'，产物可能发起网络请求")
  }
  const body = stripVendor(html)
  const external = [
    [/<script[^>]+src\s*=\s*["']https?:\/\//i, '外部脚本'],
    [/<link[^>]+href\s*=\s*["']https?:\/\//i, '外部样式'],
    [/<img[^>]+src\s*=\s*["']https?:\/\//i, '外部图片'],
    [/<video[^>]+src\s*=\s*["']https?:\/\//i, '外部视频'],
    [/<source[^>]+src\s*=\s*["']https?:\/\//i, '外部媒体源'],
    [/url\(\s*["']?https?:\/\//i, '外部 CSS 资源'],
    ...(liveClient ? [] : [[/\bfetch\s*\(/, 'fetch 调用']]),
    [/\bWebSocket\s*\(/, 'WebSocket 调用'],
    [/import\s*\(\s*["']https?:\/\//i, '远程动态 import'],
  ]
  for (const [pattern, label] of external) {
    if (pattern.test(body)) issues.push(`E_EXTERNAL: 发现${label}`)
  }
  if (/\beval\s*\(/.test(body)) issues.push('E_EVAL: 发现 eval(')
  if (/\bnew\s+Function\s*\(/.test(body)) issues.push('E_EVAL: 发现 new Function(')
  return { ok: issues.length === 0, issues }
}

/** 交付包里的本地媒体：screen.json 中的相对 src / poster 必须真实存在，不允许外链。 */
function checkMedia(outDir) {
  const specPath = path.join(outDir, 'screen.json')
  if (!fs.existsSync(specPath)) return []
  let doc
  try {
    doc = JSON.parse(fs.readFileSync(specPath, 'utf8'))
  }
  catch {
    return []
  }
  const issues = []
  for (const node of flattenWidgets(doc?.layout)) {
    if (node.type !== 'image') continue
    for (const field of ['src', 'poster']) {
      const value = typeof node[field] === 'string' ? node[field].trim() : ''
      if (!value) continue
      if (/^https?:/i.test(value)) {
        issues.push(`E_MEDIA: ${node.id || 'image'} ${field} 引用外链（离线产物不允许）`)
        continue
      }
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|\/)/i.test(value)) continue
      const file = path.resolve(outDir, value)
      if (!file.startsWith(path.resolve(outDir) + path.sep) || !fs.existsSync(file)) {
        issues.push(`E_MEDIA: ${node.id || 'image'} ${field} 文件缺失 ${value}`)
      }
    }
  }
  return issues
}

export function checkDelivery(outDir) {
  const manifestPath = path.join(outDir, 'manifest.json')
  if (!fs.existsSync(manifestPath)) {
    return { ok: false, issues: ['E_MANIFEST: 找不到 manifest.json'], manifestOk: false, artifacts: [], security: null }
  }
  let manifest
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
  }
  catch (e) {
    return { ok: false, issues: [`E_MANIFEST: manifest.json 解析失败：${e.message}`], manifestOk: false, artifacts: [], security: null }
  }
  const artifacts = []
  for (const artifact of manifest.artifacts || []) {
    const file = path.join(outDir, artifact.path)
    if (!fs.existsSync(file)) {
      artifacts.push({ path: artifact.path, ok: false, issue: '文件缺失' })
      continue
    }
    const bytes = fs.readFileSync(file)
    const actualHash = crypto.createHash('sha256').update(bytes).digest('hex')
    const ok = bytes.length === artifact.bytes && actualHash === artifact.sha256
    artifacts.push({
      path: artifact.path,
      ok,
      bytes: bytes.length,
      expectedBytes: artifact.bytes,
      sha256: actualHash,
      expectedSha256: artifact.sha256,
    })
  }
  const manifestIssues = []
  if (manifest.assetManifest && !fs.existsSync(path.join(outDir, manifest.assetManifest))) {
    manifestIssues.push(`E_MANIFEST: 缺少 ${manifest.assetManifest}`)
  }
  const manifestOk = artifacts.every(item => item.ok) && manifestIssues.length === 0
  let liveClient = false
  try {
    const doc = JSON.parse(fs.readFileSync(path.join(outDir, 'screen.json'), 'utf8'))
    liveClient = doc?.live?.mode === 'client'
  }
  catch { /* 没有 screen.json 时按离线产物处理 */ }
  const htmlArtifacts = (manifest.artifacts || [])
    .map(artifact => artifact.path)
    .filter(name => /\.html$/i.test(name))
  if (!htmlArtifacts.includes('index.html') && fs.existsSync(path.join(outDir, 'index.html'))) {
    htmlArtifacts.unshift('index.html')
  }
  const security = { ok: true, issues: [], files: [] }
  if (!htmlArtifacts.length) {
    security.ok = false
    security.issues.push('E_SECURITY: 缺少 index.html')
  }
  for (const name of htmlArtifacts) {
    const file = path.join(outDir, name)
    if (!fs.existsSync(file)) {
      security.ok = false
      security.issues.push(`E_SECURITY: ${name} 文件缺失`)
      continue
    }
    const report = scanSecurity(fs.readFileSync(file, 'utf8'), { liveClient })
    security.files.push({ path: name, ok: report.ok, issues: report.issues })
    if (!report.ok) {
      security.ok = false
      security.issues.push(...report.issues.map(issue => `${issue}（${name}）`))
    }
  }
  const issues = [
    ...artifacts.filter(item => !item.ok).map(item => `E_MANIFEST: ${item.path} ${item.issue || '哈希/字节不一致'}`),
    ...manifestIssues,
    ...security.issues,
    ...checkMedia(outDir),
  ]
  return { ok: manifestOk && security.ok, manifestOk, artifacts, security, issues }
}

function writeExternalAssets(outDir, result, externalPaths) {
  for (const asset of result.externalAssets || []) {
    const target = path.join(outDir, asset.path)
    if (externalPaths.has(asset.path)) continue
    fs.mkdirSync(path.dirname(target), { recursive: true })
    if (asset.content) fs.writeFileSync(target, asset.content, 'utf8')
    else fs.copyFileSync(path.join(ROOT, 'assets', asset.source), target)
    externalPaths.add(asset.path)
  }
}

function exportPages(spec, outDir, renderOptions, externalPaths) {
  const state = analyzeState(JSON.parse(JSON.stringify(spec)))
  if (!state.present) return []
  const axis = state.axes.find(item => item.name === 'page')
    || state.axes.find(item => item.control === 'segment' && item.options.length > 1)
  if (!axis) return []
  const files = []
  for (const option of axis.options) {
    const clone = JSON.parse(JSON.stringify(spec))
    clone.state.axes[axis.name].default = option.value
    const result = renderScreen(clone, renderOptions)
    const slug = String(option.value).replace(/[^\w.-]+/g, '-')
    const name = `page-${slug}.html`
    fs.writeFileSync(path.join(outDir, name), result.html, 'utf8')
    writeExternalAssets(outDir, result, externalPaths)
    files.push(name)
  }
  return files
}

function makeZip(outDir) {
  const parent = path.dirname(outDir)
  const base = path.basename(outDir)
  const zipPath = path.join(parent, `${base}.zip`)
  fs.rmSync(zipPath, { force: true })
  const result = spawnSync('zip', ['-rq', zipPath, base], { cwd: parent, encoding: 'utf8' })
  if (result.error || result.status !== 0) {
    return { ok: false, error: result.error?.message || result.stderr || 'zip 命令不可用' }
  }
  return { ok: true, file: zipPath, bytes: fs.statSync(zipPath).size }
}

function provenanceOf(result) {
  if (result.bindings?.widgets) return 'bound'
  const stats = result.footerStats || {}
  if (stats.applied > 0 && stats.applied >= stats.total) return 'real'
  return 'demo'
}

function writeReadme(outDir, manifest, artifactNames) {
  const lines = [
    `${manifest.title}`,
    '',
    `screen-gen ${manifest.packageVersion} · DSL ${manifest.dslVersion}`,
    `主题：${manifest.theme} · 组件 ${manifest.widgetCount} 个 · 图表 ${manifest.chartCount} 个`,
    `数据来源：${manifest.dataProvenance}`,
    `生成时间：${manifest.generatedAt}`,
    '',
    '打开 index.html 即可离线查看（ECharts 与地图数据已内联）。',
    ...(manifest.tiles ? [`本地瓦片底图：${manifest.tiles}（XYZ 目录）`] : []),
    ...(manifest.media?.length ? [`本地图片/视频：${manifest.media.length} 个（assets/media）`] : []),
    ...(manifest.assetManifest ? [`资产清单：${manifest.assetManifest}（授权 ${manifest.assetLicenses?.licensed || 0}/${manifest.assetLicenses?.media || 0}）`] : []),
    ...(manifest.splitViews ? [`分视图：${manifest.splitViews.axis} → ${manifest.splitViews.views.map(view => `${view.label}（${view.file}）`).join('、')}`] : []),
    'manifest.json 记录每个产物的 sha256 与字节数。',
    '',
    '产物：',
    ...artifactNames.map(name => `  - ${name}`),
    '',
  ]
  fs.writeFileSync(path.join(outDir, 'README.txt'), lines.join('\n'), 'utf8')
}

function main() {
  let opts
  try {
    opts = parseArgs(process.argv.slice(2))
  }
  catch (e) {
    console.error(e.message)
    usage()
    process.exit(2)
  }
  if (!opts.input) {
    if (!opts.check) {
      usage()
      process.exit(2)
    }
    const report = checkDelivery(path.resolve(opts.outDir))
    if (opts.json) console.log(JSON.stringify(report, null, 2))
    else {
      console.log(`\n交付校验：${report.ok ? '通过' : '不通过'}`)
      for (const item of report.artifacts) {
        console.log(`  ${item.ok ? '✓' : '✗'} ${item.path}${item.ok ? '' : `（${item.issue || '哈希不一致'}）`}`)
      }
      for (const issue of report.issues) console.log(`  ✗ ${issue}`)
      console.log('')
    }
    process.exit(report.ok ? 0 : 1)
  }

  const specPath = path.resolve(opts.input)
  let spec
  let data = null
  let specPatch = null
  let auditSettings
  try {
    spec = readJson(specPath, 'spec')
    if (opts.dataFile) data = readJson(opts.dataFile, 'data')
    if (opts.patchFile) {
      const loaded = loadPatch(fs.readFileSync(path.resolve(opts.patchFile), 'utf8'))
      if (loaded.error) throw new Error(loaded.error)
      specPatch = loaded.patch
    }
    auditSettings = loadAuditConfig(spec, specPath, {
      sourceFile: opts.auditSourceFile,
      allow: opts.auditAllow,
    })
  }
  catch (e) {
    console.error(e.message)
    process.exit(2)
  }

  // 需求门禁先跑：未通过默认不产出交付包
  let requirements = null
  if (opts.requirementsFile) {
    try {
      const gateSpec = specPatch ? applySpecPatch(spec, specPatch).doc : spec
      requirements = evaluateRequirements(gateSpec, loadRequirements(path.resolve(opts.requirementsFile)), { data })
    }
    catch (e) {
      console.error(e.message)
      process.exit(2)
    }
  }
  const requirementsPass = !requirements || requirements.pass

  const checked = prepareForCheck(spec, data, {
    demo: opts.demo,
    layoutRecipe: opts.layoutRecipe,
    specPatch,
  })
  const { errors, warnings, rectIssues, derived } = checked
  const ok = errors.length === 0 && requirementsPass

  const outDir = path.resolve(opts.outDir)
  fs.mkdirSync(outDir, { recursive: true })

  // 门禁产物先落盘，失败时也能按 must 缺口修复
  if (requirements) {
    try {
      writeRequirementsArtifacts(requirements, {
        out: path.join(outDir, 'coverage.json'),
        md: path.join(outDir, 'report.md'),
      })
    }
    catch (e) {
      console.error(`需求门禁产物写入失败：${e.message}`)
      process.exit(2)
    }
  }

  if ((!ok && !opts.force)) {
    const payload = {
      ok: false,
      errors: structuredErrors(errors),
      warnings,
      rectIssues,
      ...(requirements ? { requirements } : {}),
      outputs: null,
    }
    if (opts.json) console.log(JSON.stringify(payload, null, 2))
    else {
      console.error('✗ 交付检查未通过：')
      for (const item of payload.errors) {
        console.error(`  - ${item.code} ${item.path ? `${item.path}: ` : ''}${item.message}`)
      }
      if (!requirementsPass) console.error('  - 需求门禁未通过')
    }
    process.exit(1)
  }

  // --patch 先应用一次，视图轴的 layout / 选项可能在补丁里
  const patchedSpec = specPatch ? applySpecPatch(spec, specPatch) : { doc: spec, errors: [] }
  if (patchedSpec.errors.length) {
    console.error(`spec 补丁失败：\n- ${patchedSpec.errors.join('\n- ')}`)
    process.exit(1)
  }
  let splitPlan = null
  if (opts.splitViews) {
    try {
      splitPlan = buildViewSpecs(patchedSpec.doc, opts.viewAxis)
    }
    catch (e) {
      console.error(`✗ ${e.message}`)
      process.exit(1)
    }
  }
  const renderOptions = {
    data,
    specPatch: splitPlan ? null : specPatch,
    assetMode: opts.assetMode || 'inline',
    assetBase: 'assets',
    baseDir: path.dirname(specPath),
    tilesEnabled: true,
    demo: opts.demo,
    auditSource: auditSettings.sourceText,
    auditAllow: auditSettings.allow,
    force: opts.force,
    layoutRecipe: opts.layoutRecipe,
  }
  const fail = (message) => {
    const payload = {
      ok: false,
      errors: structuredErrors([message]),
      warnings,
      rectIssues,
      ...(requirements ? { requirements } : {}),
      outputs: null,
    }
    if (opts.json) console.log(JSON.stringify(payload, null, 2))
    else console.error(`✗ ${message}`)
    process.exit(1)
  }

  let renderResult = null
  let audit = null
  const htmlPath = path.join(outDir, 'index.html')
  const splitFiles = []
  const mediaNames = []
  const mediaAssetMap = new Map()
  const licenseMissing = new Set()
  const externalPaths = new Set()
  const tileSeen = new Set()
  try {
    if (splitPlan) {
      for (const view of splitPlan.views) {
        const result = renderScreen(view.spec, renderOptions)
        if (result.mediaMissing?.length && !opts.force) {
          fail(`E_MEDIA: 视图「${view.label}」本地媒体不存在：${result.mediaMissing.map(item => item.value).join('、')}`)
        }
        for (const value of result.licenseMissing || []) licenseMissing.add(value)
        if (opts.requireLicense && (result.licenseMissing || []).length) {
          fail(`E_LICENSE: 视图「${view.label}」本地媒体缺少授权：${result.licenseMissing.join('、')}`)
        }
        writeExternalAssets(outDir, result, externalPaths)
        const file = view.file
        fs.writeFileSync(path.join(outDir, file), injectViewNav(result.html, splitPlan, view.value), 'utf8')
        fs.writeFileSync(path.join(outDir, file.replace(/\.html$/, '.json')), `${JSON.stringify(result.doc, null, 2)}\n`, 'utf8')
        splitFiles.push(file, file.replace(/\.html$/, '.json'))
        for (const asset of result.mediaAssets || []) {
          const target = path.join(outDir, asset.path)
          fs.mkdirSync(path.dirname(target), { recursive: true })
          fs.copyFileSync(asset.from, target)
          if (!mediaNames.includes(asset.path)) mediaNames.push(asset.path)
          mediaAssetMap.set(asset.path, asset)
        }
        for (const source of result.tileSources || []) {
          if (tileSeen.has(source.from)) continue
          tileSeen.add(source.from)
          fs.cpSync(source.from, path.join(outDir, 'assets', 'tiles'), { recursive: true })
        }
        if (!renderResult) renderResult = result
        if (!audit) audit = result.audit
      }
      fs.writeFileSync(htmlPath, renderViewIndex(splitPlan, {
        title: spec.title ? `${spec.title} · 视图` : '视图入口',
      }), 'utf8')
    }
    else {
      renderResult = renderScreen(spec, renderOptions)
      audit = renderResult.audit
      if (renderResult.mediaMissing?.length && !opts.force) {
        fail(`E_MEDIA: 本地媒体不存在：${renderResult.mediaMissing.map(item => item.value).join('、')}`)
      }
      for (const value of renderResult.licenseMissing || []) licenseMissing.add(value)
      if (opts.requireLicense && (renderResult.licenseMissing || []).length) {
        fail(`E_LICENSE: 本地媒体缺少授权：${renderResult.licenseMissing.join('、')}`)
      }
      fs.writeFileSync(htmlPath, renderResult.html, 'utf8')
      writeExternalAssets(outDir, renderResult, externalPaths)
      if ((opts.assetMode || 'inline') !== 'shared' && renderResult.hasThree) {
        const htmlBytes = fs.statSync(htmlPath).size
        if (htmlBytes > 2_500_000) {
          warnings.push(`单文件 ${(htmlBytes / 1048576).toFixed(1)} MB；大屏建议加 --assets shared 把 ECharts/geo/three 放到 assets/`)
        }
      }
      if (renderResult.tileSources?.length) {
        fs.cpSync(renderResult.tileSources[0].from, path.join(outDir, 'assets', 'tiles'), { recursive: true })
      }
      for (const asset of renderResult.mediaAssets || []) {
        const target = path.join(outDir, asset.path)
        fs.mkdirSync(path.dirname(target), { recursive: true })
        fs.copyFileSync(asset.from, target)
        mediaNames.push(asset.path)
        mediaAssetMap.set(asset.path, asset)
      }
    }
  }
  catch (e) {
    fail(e.message)
  }
  // 离线资产清单：本地媒体授权、瓦片与三维 vendor 一起固化，便于交付审计
  const mediaManifest = [...mediaAssetMap.values()].map(asset => {
    const file = path.join(outDir, asset.path)
    return {
      path: asset.path,
      bytes: fs.existsSync(file) ? fs.statSync(file).size : asset.bytes,
      sha256: fs.existsSync(file) ? sha256File(file) : null,
      license: asset.license || null,
    }
  }).sort((a, b) => a.path.localeCompare(b.path))
  const vendorManifest = [...externalPaths]
    .filter(name => name.startsWith('assets/vendor/'))
    .sort()
    .map(name => {
      const file = path.join(outDir, name)
      return {
        path: name,
        bytes: fs.existsSync(file) ? fs.statSync(file).size : null,
        sha256: fs.existsSync(file) ? sha256File(file) : null,
        license: '见 THIRD_PARTY_NOTICES.md 与 assets/vendor/*.LICENSE',
      }
    })
  const tileManifest = renderResult?.tileSources?.length
    ? [{ path: 'assets/tiles', files: 'XYZ 瓦片目录（随交付包离线打包）' }]
    : []
  let assetManifestFile = null
  if (mediaManifest.length || vendorManifest.length || tileManifest.length) {
    assetManifestFile = 'assets/asset-manifest.json'
    const payload = {
      version: '1.0',
      generatedAt: new Date().toISOString(),
      media: mediaManifest,
      vendor: vendorManifest,
      ...(tileManifest.length ? { tiles: tileManifest } : {}),
      unlicensed: mediaManifest.filter(item => !item.license).map(item => item.path),
    }
    fs.mkdirSync(path.dirname(path.join(outDir, assetManifestFile)), { recursive: true })
    fs.writeFileSync(path.join(outDir, assetManifestFile), `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
  }

  const deliveredSpec = !splitPlan && renderResult?.doc
    ? renderResult.doc
    : (specPatch ? applySpecPatch(spec, specPatch).doc : spec)
  fs.writeFileSync(path.join(outDir, 'screen.json'), `${JSON.stringify(deliveredSpec, null, 2)}\n`, 'utf8')

  const auditPayload = audit
    ? { enabled: true, ...audit }
    : { enabled: false, note: '未提供 --audit-source，未做数字溯源' }
  fs.writeFileSync(path.join(outDir, 'audit.json'), `${JSON.stringify(auditPayload, null, 2)}\n`, 'utf8')

  if (opts.gzip) {
    fs.writeFileSync(`${htmlPath}.gz`, zlib.gzipSync(fs.readFileSync(htmlPath)))
  }

  let screenshot = null
  if (opts.screenshot !== null) {
    const target = path.resolve(opts.screenshot || path.join(outDir, 'screen.png'))
    screenshot = takeScreenshot(htmlPath, target)
    if (!screenshot.ok) warnings.push(screenshot.error)
  }

  const pageFiles = opts.pages && !splitPlan
    ? exportPages(spec, outDir, {
        data,
        specPatch,
        demo: opts.demo,
        layoutRecipe: opts.layoutRecipe,
        force: opts.force,
      }, externalPaths)
    : []
  if (opts.pages && splitPlan) warnings.push('--pages 与 --split-views 不能同时使用，已忽略 --pages')
  else if (opts.pages && !pageFiles.length) warnings.push('--pages 未找到可导出的 state 分页轴（需要 segment 轴）')

  const widgetCount = renderResult.totalWidgets
  const chartCount = renderResult.charts.length
  const generatedAt = new Date().toISOString()
  const baseManifest = {
    title: renderResult.doc.title,
    packageVersion: PKG.version,
    dslVersion: DSL_VERSION,
    schemaSha256: SCHEMA_SHA256,
    theme: renderResult.theme.id,
    widgetCount,
    chartCount,
    dataProvenance: provenanceOf(renderResult),
    ...(renderResult.tileSources?.length ? { tiles: 'assets/tiles' } : {}),
    ...(mediaNames.length ? { media: mediaNames } : {}),
    ...(assetManifestFile ? { assetManifest: assetManifestFile } : {}),
    assetLicenses: {
      media: mediaManifest.length,
      licensed: mediaManifest.filter(item => item.license).length,
      missing: mediaManifest.filter(item => !item.license).length,
    },
    ...(splitPlan ? {
      splitViews: {
        axis: splitPlan.axis.name,
        views: splitPlan.views.map(view => ({ label: view.label, value: view.value, file: view.file })),
      },
    } : {}),
    generatedAt,
    ...(requirements ? { requirements: { pass: requirements.pass, blocking: requirements.blocking } } : {}),
  }

  const assetNames = [...externalPaths]
  const artifactNames = ['index.html', 'screen.json', 'audit.json', 'README.txt', ...(assetManifestFile ? [assetManifestFile] : []), ...splitFiles, ...pageFiles, ...mediaNames, ...assetNames]
  if (requirements) artifactNames.push('coverage.json', 'report.md')
  if (opts.gzip) artifactNames.push('index.html.gz')
  if (screenshot?.ok && path.dirname(screenshot.file) === outDir) {
    artifactNames.push(path.basename(screenshot.file))
  }

  // README 内容只依赖产物名，先写定，再计算哈希，避免哈希自指
  writeReadme(outDir, baseManifest, artifactNames)
  const artifacts = artifactNames.map(name => {
    const file = path.join(outDir, name)
    const stat = fs.statSync(file)
    return { path: name, bytes: stat.size, sha256: sha256File(file) }
  })
  const manifest = { ...baseManifest, artifacts }
  fs.writeFileSync(path.join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')

  const zip = opts.zip ? makeZip(outDir) : null
  if (zip && !zip.ok) warnings.push(`zip 打包失败：${zip.error}（已保留目录产物）`)

  const deliveryCheck = opts.check ? checkDelivery(outDir) : null
  if (deliveryCheck && !deliveryCheck.ok) warnings.push(...deliveryCheck.issues)

  const outputs = [...artifactNames, 'manifest.json'].map(name => path.join(outDir, name))
  if (renderResult.tileSources?.length) outputs.push(path.join(outDir, 'assets', 'tiles'))
  if (zip?.ok) outputs.push(zip.file)
  const result = {
    ok: true,
    outputs: outputs.map(file => path.relative(process.cwd(), file)),
    manifest,
    warnings,
    rectIssues,
    derives: derived,
    ...(requirements ? { requirements } : {}),
    audit: audit
      ? {
          sourceCount: audit.sourceCount,
          checked: audit.checked,
          missing: audit.missing.length,
          derived: audit.derived.length,
          sums: audit.sums.length,
        }
      : null,
    screenshot,
    pages: pageFiles,
    zip,
    ...(deliveryCheck ? { check: deliveryCheck } : {}),
  }

  if (opts.json) {
    console.log(JSON.stringify(result, null, 2))
  }
  else {
    console.log(`\n✓ 交付包已生成：${path.relative(process.cwd(), outDir)}`)
    console.log(`  标题：${manifest.title}`)
    console.log(`  主题：${manifest.theme} · 组件 ${widgetCount} 个 · 图表 ${chartCount} 个`)
    console.log(`  数据来源：${manifest.dataProvenance}`)
    if (requirements) console.log(`  需求门禁：${requirements.pass ? '通过' : '未通过'}`)
    console.log(`  产物：${artifactNames.join('  ')}  manifest.json`)
    if (mediaNames.length) console.log(`  本地媒体：${mediaNames.join('  ')}`)
    if (screenshot?.ok) console.log(`  截图：${path.relative(process.cwd(), screenshot.file)}`)
    if (zip?.ok) console.log(`  ZIP：${path.relative(process.cwd(), zip.file)}`)
    if (deliveryCheck) console.log(`  交付校验：${deliveryCheck.ok ? '通过' : '不通过'}`)
    if (warnings.length) console.log(`⚠ 警告 ${warnings.length} 个（见 manifest 同级报告）`)
    console.log('')
  }

  process.exit(deliveryCheck && !deliveryCheck.ok ? 1 : 0)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
