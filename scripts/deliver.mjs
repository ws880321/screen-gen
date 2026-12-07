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

import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import zlib from 'node:zlib'
import { loadAuditConfig } from './lib/audit-config.mjs'
import { structuredErrors } from './lib/errors.mjs'
import { RECIPE_IDS } from './lib/layout-advisor.mjs'
import {
  evaluateRequirements,
  loadRequirements,
  writeRequirementsArtifacts,
} from './lib/requirements.mjs'
import { DSL_VERSION, SCHEMA_SHA256 } from './lib/schema.mjs'
import { applySpecPatch, loadPatch } from './lib/spec-patch.mjs'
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
    [--screenshot [file]] [--gzip] [--no-demo] [--layout <id>]
    [--json] [--force]

选项:
  --out <dir>            输出目录（默认 ./dist）
  --data <file>          数据 JSON
  --patch <file>         spec 补丁（优先级最高）
  --requirements <file>  需求门禁清单
  --audit-source <file>  原始数据文件，核对数字可溯源
  --screenshot [file]    额外截图（默认 <out>/screen.png）
  --gzip                 额外写 index.html.gz
  --no-demo              不补演示数据
  --layout <id>          强制自动布局配方（${RECIPE_IDS.join(' | ')}）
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
    demo: true,
    layoutRecipe: null,
    json: false,
    force: false,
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
      case '--gzip': opts.gzip = true; break
      case '--no-demo': opts.demo = false; break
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
    usage()
    process.exit(2)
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

  let renderResult = null
  let audit = null
  try {
    renderResult = renderScreen(spec, {
      data,
      specPatch,
      demo: opts.demo,
      auditSource: auditSettings.sourceText,
      auditAllow: auditSettings.allow,
      force: opts.force,
      layoutRecipe: opts.layoutRecipe,
    })
    audit = renderResult.audit
  }
  catch (e) {
    const payload = {
      ok: false,
      errors: structuredErrors([e.message]),
      warnings,
      rectIssues,
      ...(requirements ? { requirements } : {}),
      outputs: null,
    }
    if (opts.json) console.log(JSON.stringify(payload, null, 2))
    else console.error(`✗ ${e.message}`)
    process.exit(1)
  }

  const htmlPath = path.join(outDir, 'index.html')
  fs.writeFileSync(htmlPath, renderResult.html, 'utf8')
  fs.writeFileSync(path.join(outDir, 'screen.json'), `${JSON.stringify(renderResult.doc, null, 2)}\n`, 'utf8')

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
    generatedAt,
    ...(requirements ? { requirements: { pass: requirements.pass, blocking: requirements.blocking } } : {}),
  }

  const artifactNames = ['index.html', 'screen.json', 'audit.json', 'README.txt']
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

  const outputs = [...artifactNames, 'manifest.json'].map(name => path.join(outDir, name))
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
    if (screenshot?.ok) console.log(`  截图：${path.relative(process.cwd(), screenshot.file)}`)
    if (warnings.length) console.log(`⚠ 警告 ${warnings.length} 个（见 manifest 同级报告）`)
    console.log('')
  }

  process.exit(0)
}

main()
