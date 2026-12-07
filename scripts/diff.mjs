#!/usr/bin/env node
/**
 * 两个 screen.json 的结构化 diff（B2）。
 *
 * 忽略键序与缩进；数组能按 id 匹配时按 id 匹配。
 * 退出码：0 = 无差异；1 = 有差异；2 = 参数/文件问题。
 */

import fs from 'node:fs'
import path from 'node:path'
import { formatDiff, structuralDiff } from './lib/structural-diff.mjs'

function usage() {
  console.log(`screen-gen diff — 结构化比较两个 screen.json

用法:
  screen-gen diff <old.json> <new.json> [--json]

选项:
  --json       输出 { same, changes }
  -h, --help   显示帮助
`)
}

function parseArgs(argv) {
  const opts = { oldFile: null, newFile: null, json: false }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--json') opts.json = true
    else if (arg === '-h' || arg === '--help') opts.help = true
    else if (arg.startsWith('-')) {
      console.error(`未知选项：${arg}`)
      usage()
      process.exit(2)
    }
    else if (!opts.oldFile) opts.oldFile = arg
    else if (!opts.newFile) opts.newFile = arg
    else {
      console.error(`只接受两个文件，收到 "${opts.oldFile}" / "${opts.newFile}" / "${arg}"`)
      process.exit(2)
    }
  }
  return opts
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'))
  }
  catch (e) {
    console.error(`读取 ${file} 失败：${e.message}`)
    process.exit(2)
  }
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) {
    usage()
    return
  }
  if (!opts.oldFile || !opts.newFile) {
    usage()
    process.exit(2)
  }

  const changes = structuralDiff(readJson(opts.oldFile), readJson(opts.newFile))
  const same = changes.length === 0

  if (opts.json) {
    console.log(JSON.stringify({ same, changes }, null, 2))
  }
  else {
    console.log(formatDiff(changes))
  }

  process.exit(same ? 0 : 1)
}

main()
