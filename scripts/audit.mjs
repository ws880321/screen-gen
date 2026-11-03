#!/usr/bin/env node
/**
 * 数据溯源审计：检查大屏里的数字是否都能在用户原始数据中找到。
 *
 * 用法：
 *   node scripts/audit.mjs screen.json --source user-data.md
 *   node scripts/audit.mjs screen.json --data data.json --source user-data.md
 *   node scripts/audit.mjs data.json --source user-data.md --allow 8021
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { auditDoc } from './lib/audit.mjs'
import { applyWidgetPatches, prepareDoc } from './lib/bindings.mjs'

function usage() {
  console.log(`screen-gen audit — 检查大屏数字是否来自用户原始数据

用法:
  node scripts/audit.mjs <screen.json|data.json> --source <原始数据文件> [选项]

选项:
  --source <file>      用户给的原始数据（Markdown / CSV / JSON 均可）
  --data <file>        按组件 id 覆盖后再审计（screen.json 用）
  --tolerance <n>      允许的浮点误差，默认 0.001
  --allow <a,b,c>      明确允许的派生值，例如 8021,20000
  --json               输出 JSON
  -h, --help           显示帮助
`)
}

function parseArgs(argv) {
  const opts = { target: null, source: null, data: null, tolerance: 0.001, allow: [], json: false }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    switch (arg) {
      case '--source':
        opts.source = argv[++i]
        break
      case '--data':
        opts.data = argv[++i]
        break
      case '--tolerance':
        opts.tolerance = Number(argv[++i])
        break
      case '--allow':
        opts.allow = String(argv[++i] || '').split(',').map(Number).filter(Number.isFinite)
        break
      case '--json':
        opts.json = true
        break
      case '-h':
      case '--help':
        usage()
        process.exit(0)
        break
      default:
        if (arg.startsWith('-')) {
          console.error(`未知选项：${arg}`)
          usage()
          process.exit(2)
        }
        opts.target = arg
    }
  }
  return opts
}

function readJson(file, label) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  }
  catch (e) {
    console.error(`${label} 读取失败：${e.message}`)
    process.exit(2)
  }
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (!opts.target || !opts.source) {
    usage()
    process.exit(2)
  }

  const targetPath = path.resolve(opts.target)
  const sourcePath = path.resolve(opts.source)
  if (!fs.existsSync(targetPath)) {
    console.error(`找不到目标文件：${targetPath}`)
    process.exit(2)
  }
  if (!fs.existsSync(sourcePath)) {
    console.error(`找不到原始数据：${sourcePath}`)
    process.exit(2)
  }

  let doc = readJson(targetPath, '目标文件')
  let bindingErrors = []
  if (doc.layout) {
    const data = opts.data ? readJson(path.resolve(opts.data), 'data.json') : null
    const prepared = prepareDoc(doc, data)
    bindingErrors = prepared.errors
    doc = prepared.doc
    if (data) applyWidgetPatches(doc, data)
  }

  const sourceText = fs.readFileSync(sourcePath, 'utf8')
  const result = auditDoc(doc, sourceText, { tolerance: opts.tolerance, allow: opts.allow })
  const report = { target: targetPath, source: sourcePath, ...result, bindingErrors }

  if (opts.json) {
    console.log(JSON.stringify(report, null, 2))
  }
  else {
    console.log(`\n源数据：${path.relative(process.cwd(), sourcePath)}（${result.sourceCount} 个不同数字）`)
    console.log(`检查：${result.checked} 个数值`)

    if (bindingErrors.length) {
      console.log(`\n✗ 数据集绑定失败 ${bindingErrors.length} 处：`)
      for (const line of bindingErrors) console.log(`  - ${line}`)
    }

    if (result.missing.length) {
      console.log(`\n✗ ${result.missing.length} 个数值不在源数据中：`)
      for (const m of result.missing) {
        const near = Number.isFinite(m.nearest)
          ? `（最近 ${m.nearest}，差 ${Number(m.diff.toFixed(4))}）`
          : ''
        console.log(`  ${m.widget} ${m.path} = ${m.display ?? m.value}${near}`)
      }
    }
    else {
      console.log('\n✓ 所有数据数值都能在源数据中找到')
    }

    if (result.sums.length) {
      console.log(`\n✗ ${result.sums.length} 处分项合计对不上：`)
      for (const s of result.sums) {
        const label = s.kind === 'percent' ? '占比合计' : '分项合计'
        console.log(`  ${s.widget} ${label} = ${s.value}，应为 ${s.expected}（差 ${s.diff}）`)
      }
    }

    if (result.derived.length) {
      console.log(`\n⚠ ${result.derived.length} 个派生/计算值未在源数据中（确认算法后再交付）：`)
      for (const m of result.derived) {
        const hint = m.hint ? `（可由 ${m.hint} 得到）` : ''
        console.log(`  ${m.widget} ${m.path} = ${m.display ?? m.value}${hint}`)
      }
    }
    if (result.warnings.length) {
      console.log('\n⚠ 结构问题：')
      for (const w of result.warnings) console.log(`  ${w}`)
    }
    console.log('')
  }

  process.exit(result.missing.length || result.sums.length || bindingErrors.length ? 1 : 0)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
