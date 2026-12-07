#!/usr/bin/env node
/**
 * DSL 规则码检查：在 check 之上输出稳定规则码，不渲染产物。
 *
 * 用法：node scripts/lint.mjs screen.json [--data data.json] [--json]
 * 退出码：0 = 没有 error 级问题；1 = 有 error 级问题。
 */

import fs from 'node:fs'
import path from 'node:path'
import { applyWidgetPatches, prepareDoc } from './lib/bindings.mjs'
import { formatLint, lintSpec } from './lib/lint.mjs'

function usage() {
  console.log(`screen-gen lint — DSL 规则码检查

用法:
  screen-gen lint <screen.json> [--data data.json] [--json]

规则码:
  DSL001 顶层未知字段        DSL002 组件未知/跨类型字段
  DSL003 版本缺失/不支持      DSL010 组件 id 重复
  DSL011 id 非 kebab-case     DSL020 标题过长
  DSL030 手写字面量           DSL040 组件数量偏离
  DSL050 state 组合过多       DSL060 已移除的旧写法
`)
}

function parseArgs(argv) {
  const opts = { input: null, dataFile: null, json: false }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--data') opts.dataFile = argv[++i]
    else if (arg === '--json') opts.json = true
    else if (arg === '-h' || arg === '--help') opts.help = true
    else if (arg.startsWith('-')) {
      console.error(`未知选项：${arg}`)
      usage()
      process.exit(2)
    }
    else if (!opts.input) opts.input = arg
  }
  return opts
}

function readJson(file, label) {
  try {
    return JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'))
  }
  catch (e) {
    console.error(`${label} 读取失败：${e.message}`)
    process.exit(2)
  }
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

  let spec = readJson(opts.input, 'spec')
  const data = opts.dataFile ? readJson(opts.dataFile, 'data') : null

  // 和 check / render 一样先应用 --data，再 lint：补丁修复的问题不再报
  if (data) {
    const prepared = prepareDoc(spec, data)
    spec = applyWidgetPatches(prepared.doc, data).doc
  }

  const result = lintSpec(spec)

  if (opts.json) {
    console.log(JSON.stringify(result, null, 2))
  }
  else {
    console.log('')
    console.log(formatLint(result))
    console.log('')
  }

  process.exit(result.ok ? 0 : 1)
}

main()
