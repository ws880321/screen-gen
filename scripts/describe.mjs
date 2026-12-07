#!/usr/bin/env node
/**
 * 机器目录：从 schema + 注册表生成组件字段速查。
 *
 * 用法：
 *   node scripts/describe.mjs                 # 全部组件摘要
 *   node scripts/describe.mjs kpi             # 单个组件
 *   node scripts/describe.mjs --json          # JSON 输出
 *   node scripts/describe.mjs --out catalog.json
 */

import fs from 'node:fs'
import path from 'node:path'
import { buildCatalog, describeWidget, formatCatalog, formatWidget } from './lib/catalog.mjs'

function usage() {
  console.log(`screen-gen describe — 组件字段目录

用法:
  screen-gen describe [type] [--json] [--out catalog.json]

选项:
  type                组件类型（kpi / chart / map / ...）；省略时输出全部
  --json              JSON 输出
  --out <file>        把完整 catalog 写到文件
  -h, --help          显示帮助
`)
}

function parseArgs(argv) {
  const opts = { type: null, json: false, out: null }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--json') opts.json = true
    else if (arg === '--out') opts.out = argv[++i]
    else if (arg === '-h' || arg === '--help') opts.help = true
    else if (arg.startsWith('-')) {
      console.error(`未知选项：${arg}`)
      usage()
      process.exit(2)
    }
    else if (!opts.type) opts.type = arg
    else {
      console.error(`只能指定一个组件类型，收到 "${opts.type}" 和 "${arg}"`)
      process.exit(2)
    }
  }
  return opts
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) {
    usage()
    return
  }

  const catalog = buildCatalog()

  if (opts.out) {
    const outPath = path.resolve(opts.out)
    fs.mkdirSync(path.dirname(outPath), { recursive: true })
    fs.writeFileSync(outPath, `${JSON.stringify(catalog, null, 2)}\n`, 'utf8')
    if (!opts.json) console.log(`✓ 已写入 ${path.relative(process.cwd(), outPath)}`)
  }

  if (opts.type) {
    const widget = describeWidget(opts.type, catalog)
    if (!widget) {
      console.error(`未知组件类型 "${opts.type}"。可用：${catalog.widgets.map(w => w.type).join(', ')}`)
      process.exit(2)
    }
    console.log(opts.json ? JSON.stringify(widget, null, 2) : formatWidget(widget))
    return
  }

  console.log(opts.json ? JSON.stringify(catalog, null, 2) : formatCatalog(catalog))
}

main()
