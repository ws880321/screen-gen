#!/usr/bin/env node
/**
 * screen-gen 统一入口。
 *
 *   screen-gen init <dir> [--example alarm-center]
 *   screen-gen plan <需求.md> [--out <dir>]
 *   screen-gen data <原始数据文件> [--out data.json]
 *   screen-gen check <screen.json> [--data data.json]
 *   screen-gen audit <screen.json|data.json> --source <原始数据文件>
 *   screen-gen render <screen.json> [--out dist] [--data data.json] [--audit-source data.md] [--vue] [--cdn|--assets shared] [--json]
 *   screen-gen verify <screen.json> [--data data.json] [--screenshot]
 *   screen-gen serve <dir> [--port 8080]
 */

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
const SCRIPTS = {
  plan: 'scripts/plan.mjs',
  describe: 'scripts/describe.mjs',
  docs: 'scripts/docs.mjs',
  fmt: 'scripts/fmt.mjs',
  lint: 'scripts/lint.mjs',
  edit: 'scripts/edit.mjs',
  diff: 'scripts/diff.mjs',
  fit: 'scripts/fit.mjs',
  derive: 'scripts/derive.mjs',
  regen: 'scripts/regen.mjs',
  'case-index': 'scripts/case-index.mjs',
  migrate: 'scripts/migrate.mjs',
  synth: 'scripts/synth.mjs',
  upgrade: 'scripts/upgrade.mjs',
  cache: 'scripts/cache.mjs',
  gallery: 'scripts/gallery.mjs',
  interact: 'scripts/interact.mjs',
  scaffold: 'scripts/scaffold.mjs',
  deliver: 'scripts/deliver.mjs',
  dev: 'scripts/dev.mjs',
  brief: 'scripts/brief.mjs',
  data: 'scripts/data.mjs',
  render: 'scripts/render.mjs',
  showcase: 'scripts/showcase.mjs',
  check: 'scripts/check.mjs',
  audit: 'scripts/audit.mjs',
  verify: 'scripts/verify.mjs',
  probe: 'scripts/probe.mjs',
  serve: 'scripts/serve.mjs',
  live: 'scripts/live.mjs',
}

function usage() {
  console.log(`screen-gen — 生成 1920×1080 数据大屏

用法:
  screen-gen init <dir> [--example <name> | --template operations|comparison|detail | --showcase | --clean [--name 标题]]
  screen-gen plan <需求.md> [--out <dir>] [--page-level N] [--json]
  screen-gen brief <brief.json> --out screen.json [--requirements requirements.json] [--check]
  screen-gen describe [type] [--json] [--out catalog.json]
  screen-gen docs [--out docs/dsl.md] [--stdout]
  screen-gen fmt <screen.json> [--check] [--out <file>]
  screen-gen lint <screen.json> [--data data.json] [--json]
  screen-gen edit <screen.json> --set <path>=<value> [--unset <path>] [--dry-run]
  screen-gen diff <old.json> <new.json> [--json]
  screen-gen fit <screen.json> [--out fitted.json] [--write] [--min-only] [--json]
  screen-gen derive <screen.json> --data data.json [--out derive.json] [--apply]
  screen-gen interact <screen.json> [--out spec.json] [--write]
  screen-gen scaffold <需求.md> --out screen.json [--page-level N]
  screen-gen regen <源目录> --out <新目录> [--only id1,id2]   # 批量再生成，不覆盖源目录
  screen-gen case-index scan <caseRoot> [--json]
  screen-gen case-index annotate <overview.html> --root <caseRoot> [--write|--check]
  screen-gen migrate <screen.json|目录...> [--motion brush|scan|fade|auto] [--no-motion] [--write] [--check] [--json]
  screen-gen gallery <案例根目录> [--out <overview.html>] [--title <标题>] [--json]
  screen-gen deliver <screen.json> --out dist [--data data.json] [--gzip] [--pages] [--zip] [--check] [--json]
  screen-gen dev <screen.json> [--out dist] [--port 8080]
  screen-gen brief brief.json --out screen.json --requirements requirements.json --check
  screen-gen data <file> [--out data.json] [--table N] [--format json|csv|markdown|xlsx]
  screen-gen synth <screen.json> [--out data.json] [--no-vary] [--json]
  screen-gen upgrade <screen.json|目录...> [--motion brush|scan|fade|auto] [--no-motion] [--no-render] [--check] [--json]
  screen-gen cache stats|prune|clean [--dir .screen-cache] [--max-age-days 14] [--max-entries 20000] [--dry-run] [--json]
  screen-gen check <screen.json> [--data data.json] [--requirements requirements.json] [--fit]
  screen-gen audit <screen.json|data.json> --source <原始数据文件> [--data data.json]
  screen-gen render <screen.json> [--out dist] [--data data.json] [--requirements requirements.json] [--audit-source data.md] [--vue] [--motion] [--cdn|--assets shared] [--json]
  screen-gen render --showcase [--out dist/showcase]
  screen-gen showcase [dir] [--out <dir>] [--json]
  screen-gen verify <screen.json> [--data data.json] [--requirements requirements.json] [--screenshot] [--motion] [--probe] [--rendered] [--interaction] [--json]
  screen-gen probe --screenshot <shot.png> [--spec screen.json] [--out probe.json] [--json] [--p0]
  screen-gen serve <dir> [--port 8080]
  screen-gen serve <screen.json> --out dist --live [--source <url|file|api>] [--interval 60]
  screen-gen live <screen.json> [--out dist] [--source <url|file|api>] [--interval 60] [--port 8080] [--once]
  screen-gen --version

示例:
  screen-gen plan 需求.md --out docs/plan
  screen-gen describe chart
  screen-gen describe --out catalog.json
  screen-gen fmt screen.json --check
  screen-gen lint screen.json --json
  screen-gen edit screen.json --set widgets.kpi-1.value=42 --dry-run
  screen-gen diff old.json new.json
  screen-gen deliver screen.json --out dist --gzip
  screen-gen dev screen.json --out dist --port 8080
  screen-gen data raw.csv --out data.json
  screen-gen init demo --template operations
  screen-gen init demo --example alarm-center
  screen-gen init demo --showcase
  screen-gen render --showcase --out dist/showcase
  screen-gen showcase dist/showcase
  screen-gen check demo/screen.json --data data.json
  screen-gen check demo/screen.json --requirements docs/quality/requirements-map.json
  screen-gen audit demo/screen.json --source data.md
  screen-gen verify demo/screen.json --data data.json --requirements requirements.json --screenshot
  screen-gen render demo/screen.json --out demo/dist
  screen-gen render a.json --out dist --name a.html --assets shared
  screen-gen serve demo/dist
  screen-gen serve demo/screen.json --out dist --live --source http://127.0.0.1:9000/snapshot --interval 60
  screen-gen live demo/screen.json --out dist --source data.json --once
`)
}

function listDir(name) {
  const dir = path.join(ROOT, name)
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir).filter(f => f.endsWith('.json')).map(f => f.replace(/\.json$/, ''))
}

function init(argv) {
  const dir = argv[0]
  if (!dir || dir.startsWith('-')) {
    console.error('用法：screen-gen init <dir> [--example <name> | --template <name> | --showcase]')
    process.exit(2)
  }
  if (argv.includes('--showcase')) {
    const out = path.resolve(dir)
    const result = spawnSync(process.execPath, [path.join(ROOT, 'scripts/showcase.mjs'), '--out', out], { stdio: 'inherit' })
    process.exit(result.status ?? 1)
  }
  if (argv.includes('--clean')) {
    const outDir = path.resolve(dir)
    fs.mkdirSync(outDir, { recursive: true })
    const target = path.join(outDir, 'screen.json')
    if (fs.existsSync(target)) {
      console.error(`已存在：${target}（请先删除或换目录）`)
      process.exit(1)
    }
    const nameIdx = argv.indexOf('--name')
    const title = nameIdx >= 0 && argv[nameIdx + 1] ? String(argv[nameIdx + 1]) : '数据大屏'
    const now = new Date().toISOString().slice(0, 16).replace('T', ' ')
    const kpi = (id, label) => ({ type: 'kpi', id, title: label, value: null, emptyHint: '待接入数据', hint: '待补齐口径与数据' })
    const spec = {
      version: '1.0',
      title,
      subtitle: 'CLEAN START · 空白骨架（待接入数据）',
      theme: 'deep-space',
      dataStatus: { asOf: `${now}:00`, versionLabel: '待接入数据 · 待确认口径', sources: [] },
      footer: '草稿：空白起始页（--clean），按需求补充页面、数据与交互后运行 check/verify',
      layout: {
        type: 'col',
        gap: 12,
        children: [
          { type: 'row', gap: 12, weight: 0.42, children: [kpi('kpi-1', '核心指标一'), kpi('kpi-2', '核心指标二'), kpi('kpi-3', '核心指标三'), kpi('kpi-4', '核心指标四')] },
          { type: 'row', gap: 12, weight: 1.58, children: [
            { type: 'text', id: 'placeholder', title: '空白骨架', content: '已清空模板示例内容：请按需求补充主视觉、图表、列表与数据口径', align: 'center', size: 'md' },
          ] },
        ],
      },
    }
    fs.writeFileSync(target, `${JSON.stringify(spec, null, 2)}\n`)
    console.log(`✓ 已创建干净骨架 ${target}（--clean，标题：${title}）`)
    console.log(`  下一步：补充页面与数据后运行 screen-gen check ${path.relative(process.cwd(), target)}`)
    return
  }
  const exampleIdx = argv.indexOf('--example')
  const templateIdx = argv.indexOf('--template')
  const kind = templateIdx >= 0 ? 'templates' : 'examples'
  const name = templateIdx >= 0 ? argv[templateIdx + 1] : (exampleIdx >= 0 ? argv[exampleIdx + 1] : 'alarm-center')
  const available = listDir(kind)
  if (!available.includes(name)) {
    console.error(`${kind === 'templates' ? '模板' : '示例'}不存在：${name}\n可用：${available.join(', ')}`)
    process.exit(2)
  }
  const outDir = path.resolve(dir)
  fs.mkdirSync(outDir, { recursive: true })
  const target = path.join(outDir, 'screen.json')
  if (fs.existsSync(target)) {
    console.error(`已存在：${target}（请先删除或换目录）`)
    process.exit(1)
  }
  fs.copyFileSync(path.join(ROOT, kind, `${name}.json`), target)
  // 模板可能引用本地主视觉图/视频，模板目录下的 assets/ 一并复制
  const templateAssets = path.join(ROOT, kind, 'assets')
  if (kind === 'templates' && fs.existsSync(templateAssets)) {
    fs.cpSync(templateAssets, path.join(outDir, 'assets'), { recursive: true })
  }
  console.log(`✓ 已创建 ${target}（${kind === 'templates' ? '模板' : '示例'}：${name}）`)
  console.log(`  下一步：screen-gen check ${path.relative(process.cwd(), target)}`)
}

function main() {
  const [cmd, ...rest] = process.argv.slice(2)
  if (!cmd || cmd === '-h' || cmd === '--help') {
    usage()
    process.exit(cmd ? 0 : 2)
  }
  if (cmd === '-v' || cmd === '--version' || cmd === 'version') {
    console.log(`screen-gen ${PKG.version}`)
    return
  }

  if (cmd === 'init') {
    init(rest)
    return
  }

  if (cmd === 'render' && rest.includes('--showcase')) {
    const args = rest.filter(arg => arg !== '--showcase')
    const result = spawnSync(process.execPath, [path.join(ROOT, 'scripts/showcase.mjs'), ...args], { stdio: 'inherit' })
    process.exit(result.status ?? 1)
  }

  if (cmd === 'data' && rest[0] === 'synth') {
    const result = spawnSync(process.execPath, [path.join(ROOT, 'scripts/synth.mjs'), ...rest.slice(1)], { stdio: 'inherit' })
    process.exit(result.status ?? 1)
  }

  const script = SCRIPTS[cmd]
  if (!script) {
    console.error(`未知命令：${cmd}`)
    usage()
    process.exit(2)
  }

  const result = spawnSync(process.execPath, [path.join(ROOT, script), ...rest], { stdio: 'inherit' })
  process.exit(result.status ?? 1)
}

main()
