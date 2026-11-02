#!/usr/bin/env node
/**
 * screen-gen 统一入口。
 *
 *   screen-gen init <dir> [--example alarm-center]
 *   screen-gen check <screen.json> [--data data.json]
 *   screen-gen audit <screen.json|data.json> --source <原始数据文件>
 *   screen-gen render <screen.json> [--out dist] [--data data.json] [--audit-source data.md] [--vue] [--cdn] [--json]
 *   screen-gen serve <dir> [--port 8080]
 */

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
const SCRIPTS = {
  render: 'scripts/render.mjs',
  check: 'scripts/check.mjs',
  audit: 'scripts/audit.mjs',
  serve: 'scripts/serve.mjs',
}

function usage() {
  console.log(`screen-gen — 生成 1920×1080 数据大屏

用法:
  screen-gen init <dir> [--example alarm-center|production-monitor|city-operations]
  screen-gen check <screen.json> [--data data.json]
  screen-gen audit <screen.json|data.json> --source <原始数据文件> [--data data.json]
  screen-gen render <screen.json> [--out dist] [--data data.json] [--audit-source data.md] [--vue] [--cdn] [--json]
  screen-gen serve <dir> [--port 8080]
  screen-gen --version

示例:
  screen-gen init demo --example alarm-center
  screen-gen check demo/screen.json
  screen-gen audit demo/screen.json --source data.md
  screen-gen render demo/screen.json --out demo/dist
  screen-gen serve demo/dist
`)
}

function listExamples() {
  const dir = path.join(ROOT, 'examples')
  return fs.readdirSync(dir).filter(f => f.endsWith('.json')).map(f => f.replace(/\.json$/, ''))
}

function init(argv) {
  const dir = argv[0]
  if (!dir || dir.startsWith('-')) {
    console.error('用法：screen-gen init <dir> [--example <name>]')
    process.exit(2)
  }
  let name = 'alarm-center'
  const idx = argv.indexOf('--example')
  if (idx >= 0) name = argv[idx + 1]
  const available = listExamples()
  if (!available.includes(name)) {
    console.error(`示例不存在：${name}\n可用：${available.join(', ')}`)
    process.exit(2)
  }
  const outDir = path.resolve(dir)
  fs.mkdirSync(outDir, { recursive: true })
  const target = path.join(outDir, 'screen.json')
  if (fs.existsSync(target)) {
    console.error(`已存在：${target}（请先删除或换目录）`)
    process.exit(1)
  }
  fs.copyFileSync(path.join(ROOT, 'examples', `${name}.json`), target)
  console.log(`✓ 已创建 ${target}`)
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
