#!/usr/bin/env node
/**
 * 校验 screen.json：结构、组件类型、数据形状、地图省份、实际尺寸。
 *
 * 用法：node scripts/check.mjs screen.json [--data data.json] [--json]
 * 退出码：0 = 通过（可能有警告），1 = 有错误。
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { applyWidgetPatches, prepareDoc } from './lib/bindings.mjs'
import { resolveLayout } from './lib/layout.mjs'
import { checkRects, validateSpec } from './lib/validate.mjs'

function parseArgs(argv) {
  const opts = { input: null, dataFile: null, json: false }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--data') opts.dataFile = argv[++i]
    else if (arg === '--json') opts.json = true
    else if (arg === '-h' || arg === '--help') {
      console.log('用法：node scripts/check.mjs <screen.json> [--data data.json] [--json]')
      process.exit(0)
    }
    else if (!arg.startsWith('-')) opts.input = arg
  }
  return opts
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (!opts.input) {
    console.error('用法：node scripts/check.mjs <screen.json> [--data data.json] [--json]')
    process.exit(2)
  }

  let spec
  try {
    spec = JSON.parse(fs.readFileSync(path.resolve(opts.input), 'utf8'))
  }
  catch (e) {
    console.error(`读取失败：${e.message}`)
    process.exit(2)
  }

  // 先合并 --data.datasets、解析 bind，再应用组件补丁：
  // 补丁优先级最高，且未知字段不会被写进 spec 再被 validateSpec 重复报告。
  let data = null
  if (opts.dataFile) {
    try {
      data = JSON.parse(fs.readFileSync(path.resolve(opts.dataFile), 'utf8'))
    }
    catch (e) {
      console.error(`data 读取失败：${e.message}`)
      process.exit(2)
    }
  }

  const prepared = prepareDoc(spec, data)
  const patched = data ? applyWidgetPatches(prepared.doc, data) : null
  const dataErrors = []
  if (patched) {
    for (const { id, field } of patched.unknownFields) {
      dataErrors.push(`data.${id}.${field}: 未知字段（会被忽略；可用字段见 references/spec.md）`)
    }
    for (const { id, field } of patched.forbiddenFields || []) {
      dataErrors.push(`data.${id}.${field}: 不能在 --data 中改写 bind，请覆盖 datasets`)
    }
  }

  spec = prepared.doc
  const validation = validateSpec(spec, { resolve: false })
  const { infos } = validation
  const warnings = [...prepared.warnings, ...validation.warnings]
  const errors = [...prepared.errors, ...validation.errors, ...dataErrors]
  let rectIssues = []
  try {
    const resolved = resolveLayout(spec.layout)
    rectIssues = checkRects(resolved)
    if (!opts.json) {
      console.log(`\n组件布局（${resolved.length} 个）：`)
      for (const { node, rect } of resolved) {
        console.log(
          `  ${String(node.id || '-').padEnd(16)} ${String(node.type).padEnd(9)} `
          + `${Math.round(rect.w)}×${Math.round(rect.h)} @ ${Math.round(rect.x)},${Math.round(rect.y)}`
          + `${node.title ? `  ${node.title}` : ''}`,
        )
      }
    }
  }
  catch (e) {
    errors.push(`布局求解失败：${e.message}`)
  }

  const result = { ok: errors.length === 0, errors, warnings, infos, rectIssues, theme: validation.theme }

  if (opts.json) {
    console.log(JSON.stringify(result, null, 2))
  }
  else {
    // 自定义主题对象不能直接插值（会显示 [object Object]），统一用解析后的标签
    const themeLabel = validation.theme ? `${validation.theme.label}（${validation.theme.id}）` : '未知'
    console.log(`\n标题：${spec.title || '（缺失）'}  主题：${themeLabel}`)
    if (validation.theme) {
      const { contrast, palette } = validation.theme
      const parts = []
      if (contrast.text != null) parts.push(`主文字 ${contrast.text}:1`)
      if (contrast.muted != null) parts.push(`弱化 ${contrast.muted}:1`)
      if (palette.length) parts.push(`图表最低 ${Math.min(...palette)}:1`)
      if (parts.length) console.log(`对比度：${parts.join(' · ')}`)
    }
    if (errors.length) {
      console.log(`\n✗ 错误 ${errors.length}：`)
      errors.forEach(e => console.log(`  - ${e}`))
    }
    if (warnings.length) {
      console.log(`\n⚠ 警告 ${warnings.length}：`)
      warnings.forEach(w => console.log(`  - ${w}`))
    }
    if (rectIssues.length) {
      console.log(`\n⚠ 尺寸 ${rectIssues.length}：`)
      rectIssues.forEach(i => console.log(`  - ${i.id}: ${i.message}`))
    }
    if (infos.length) {
      console.log(`\nℹ 提示 ${infos.length}：`)
      infos.forEach(i => console.log(`  - ${i}`))
    }
    console.log(errors.length ? '\n结果：不通过\n' : '\n结果：通过\n')
  }

  process.exit(errors.length ? 1 : 0)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
