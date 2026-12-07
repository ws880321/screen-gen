#!/usr/bin/env node
/**
 * 按路径修改 screen.json（B1）。
 *
 * 用法：
 *   node scripts/edit.mjs screen.json --set widgets.kpi-1.value=42
 *   node scripts/edit.mjs screen.json --set 'hud.left=实时监控' --unset hud.right
 *   node scripts/edit.mjs screen.json --set title=新标题 --dry-run
 *
 * 写入前强制 validateSpec；temp + rename 原子写，并保留 .bak。
 */

import fs from 'node:fs'
import path from 'node:path'
import { formatJson } from './lib/canonical.mjs'
import { structuredErrors } from './lib/errors.mjs'
import { parseEditValue, setValue, unsetValue } from './lib/edit-path.mjs'
import { formatDiff, structuralDiff } from './lib/structural-diff.mjs'
import { validateSpec } from './lib/validate.mjs'

function usage() {
  console.log(`screen-gen edit — 按路径修改 screen.json

用法:
  screen-gen edit <screen.json> --set <path>=<value> [--set ...] [--unset <path> ...]

路径:
  layout.children[0].title
  widgets.<id>.<field>        按组件 id 定位，不依赖数组下标
  state.axes.<axis>.default

选项:
  --dry-run    只输出变更，不写文件
  --force      校验有 error 时仍写入（不建议）
  --json       机读输出
  -h, --help   显示帮助
`)
}

function parseArgs(argv) {
  const opts = { input: null, sets: [], unsets: [], dryRun: false, force: false, json: false }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--set') opts.sets.push(argv[++i])
    else if (arg === '--unset') opts.unsets.push(argv[++i])
    else if (arg === '--dry-run') opts.dryRun = true
    else if (arg === '--force') opts.force = true
    else if (arg === '--json') opts.json = true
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

function fail(message, opts) {
  if (opts.json) console.log(JSON.stringify({ ok: false, error: { code: 'E_EDIT', message } }, null, 2))
  else console.error(`✗ ${message}`)
  process.exit(1)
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
  if (!opts.sets.length && !opts.unsets.length) {
    fail('至少需要一个 --set 或 --unset', opts)
  }

  const inputPath = path.resolve(opts.input)
  let originalText
  let original
  try {
    originalText = fs.readFileSync(inputPath, 'utf8')
    original = JSON.parse(originalText)
  }
  catch (e) {
    fail(`读取失败：${e.message}`, opts)
  }

  const updated = JSON.parse(JSON.stringify(original))
  for (const expr of opts.unsets) {
    const result = unsetValue(updated, expr)
    if (result.error) fail(`--unset ${expr} 失败：${result.error}`, opts)
  }
  for (const assignment of opts.sets) {
    const index = String(assignment).indexOf('=')
    if (index <= 0) fail(`--set 需要 <path>=<value>，收到 "${assignment}"`, opts)
    const expr = assignment.slice(0, index)
    const value = parseEditValue(assignment.slice(index + 1))
    const result = setValue(updated, expr, value)
    if (result.error) fail(`--set ${expr} 失败：${result.error}`, opts)
  }

  const changes = structuralDiff(original, updated)
  // validateSpec 会就地展开 auto layout，校验用副本，避免把展开后的布局写回文件
  const validation = validateSpec(JSON.parse(JSON.stringify(updated)))
  const blocking = validation.errors.length > 0 && !opts.force

  if (blocking) {
    const details = structuredErrors(validation.errors)
    if (opts.json) {
      console.log(JSON.stringify({
        ok: false,
        error: { code: 'E_VALIDATE', message: '修改后的 spec 校验失败' },
        errors: details,
        changes,
      }, null, 2))
    }
    else {
      console.error('✗ 修改后的 spec 校验失败：')
      details.forEach(item => console.error(`  - ${item.code} ${item.path ? `${item.path}: ` : ''}${item.message}`))
    }
    process.exit(1)
  }

  if (!changes.length) {
    if (opts.json) console.log(JSON.stringify({ ok: true, changed: false, changes: [] }, null, 2))
    else console.log('✓ 无变化')
    return
  }

  if (!opts.dryRun) {
    const backup = `${inputPath}.bak`
    fs.writeFileSync(backup, originalText, 'utf8')
    const tmp = `${inputPath}.tmp-${process.pid}`
    const text = formatJson(updated)
    fs.writeFileSync(tmp, text, 'utf8')
    fs.renameSync(tmp, inputPath)
    if (opts.json) {
      console.log(JSON.stringify({
        ok: true,
        changed: true,
        file: path.relative(process.cwd(), inputPath),
        backup: path.relative(process.cwd(), backup),
        changes,
        warnings: validation.warnings,
      }, null, 2))
    }
    else {
      console.log(formatDiff(changes))
      console.log(`\n✓ 已写入 ${path.relative(process.cwd(), inputPath)}，备份 ${path.relative(process.cwd(), backup)}`)
      if (validation.warnings.length) console.log(`⚠ ${validation.warnings.length} 个警告，可用 check 查看`)
    }
    return
  }

  if (opts.json) {
    console.log(JSON.stringify({ ok: true, changed: true, dryRun: true, changes }, null, 2))
  }
  else {
    console.log(formatDiff(changes))
    console.log('\n（--dry-run，未写入）')
  }
}

main()
