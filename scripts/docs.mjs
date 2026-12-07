#!/usr/bin/env node
/**
 * 生成 DSL 规范文档 docs/dsl.md。
 *
 * 用法：node scripts/docs.mjs [--out docs/dsl.md] [--stdout]
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildDslDocs } from './lib/docs.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function usage() {
  console.log(`screen-gen docs — 生成 DSL 规范文档

用法:
  screen-gen docs [--out docs/dsl.md] [--stdout]

选项:
  --out <file>  输出路径（默认 docs/dsl.md）
  --stdout      只打印，不写文件
  -h, --help    显示帮助
`)
}

function main() {
  const argv = process.argv.slice(2)
  let out = path.join(ROOT, 'docs', 'dsl.md')
  let stdout = false
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--out') out = path.resolve(argv[++i])
    else if (arg === '--stdout') stdout = true
    else if (arg === '-h' || arg === '--help') {
      usage()
      return
    }
    else {
      console.error(`未知参数：${arg}`)
      usage()
      process.exit(2)
    }
  }

  const markdown = buildDslDocs()
  if (stdout) {
    process.stdout.write(markdown)
    return
  }
  fs.mkdirSync(path.dirname(out), { recursive: true })
  fs.writeFileSync(out, markdown, 'utf8')
  console.log(`✓ 已生成 ${path.relative(process.cwd(), out)}（${Buffer.byteLength(markdown)} 字节）`)
}

main()
