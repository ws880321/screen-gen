#!/usr/bin/env node
/**
 * 规范化 screen.json：稳定键序、2 空格缩进、UTF-8、末尾换行。
 *
 * 用法：
 *   node scripts/fmt.mjs screen.json           # 原地格式化
 *   node scripts/fmt.mjs screen.json --check   # 只检查，需要格式化时退出码 1
 *   node scripts/fmt.mjs screen.json --out formatted.json
 */

import fs from 'node:fs'
import path from 'node:path'
import { formatJson } from './lib/canonical.mjs'

function usage() {
  console.log(`screen-gen fmt — 规范化 screen.json

用法:
  screen-gen fmt <screen.json> [--check] [--out <file>]

选项:
  --check      不写文件；需要格式化时退出码 1
  --out <file> 写到另一个文件（默认原地写）
  -h, --help   显示帮助
`)
}

function parseArgs(argv) {
  const opts = { input: null, check: false, out: null }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--check') opts.check = true
    else if (arg === '--out') opts.out = argv[++i]
    else if (arg === '-h' || arg === '--help') opts.help = true
    else if (arg.startsWith('-')) {
      console.error(`未知选项：${arg}`)
      usage()
      process.exit(2)
    }
    else if (!opts.input) opts.input = arg
    else {
      console.error(`只能指定一个输入文件，收到 "${opts.input}" 和 "${arg}"`)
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
  if (!opts.input) {
    usage()
    process.exit(2)
  }

  const inputPath = path.resolve(opts.input)
  let text
  try {
    text = fs.readFileSync(inputPath, 'utf8')
  }
  catch (e) {
    console.error(`读取失败：${e.message}`)
    process.exit(2)
  }

  let spec
  try {
    spec = JSON.parse(text)
  }
  catch (e) {
    console.error(`JSON 解析失败：${e.message}`)
    process.exit(2)
  }

  const formatted = formatJson(spec)
  const changed = formatted !== text

  if (opts.check) {
    if (changed) {
      console.error(`需要格式化：${path.relative(process.cwd(), inputPath)}`)
      process.exit(1)
    }
    console.log(`✓ 已规范化：${path.relative(process.cwd(), inputPath)}`)
    return
  }

  if (!changed && !opts.out) {
    console.log(`✓ 无需修改：${path.relative(process.cwd(), inputPath)}`)
    return
  }

  const outPath = opts.out ? path.resolve(opts.out) : inputPath
  fs.mkdirSync(path.dirname(outPath), { recursive: true })
  // 原子写：先写临时文件再 rename，避免中断留下半截 JSON
  const tmp = `${outPath}.tmp-${process.pid}`
  fs.writeFileSync(tmp, formatted, 'utf8')
  fs.renameSync(tmp, outPath)
  console.log(`✓ 已格式化 ${path.relative(process.cwd(), outPath)}（${Buffer.byteLength(formatted)} 字节）`)
}

main()
