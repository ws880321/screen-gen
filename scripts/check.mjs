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
import { flattenWidgets, resolveLayout } from './lib/layout.mjs'
import { validateSpec, checkRects, isKnownWidgetField } from './lib/validate.mjs'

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

  // data 补丁里的字段名同样严格校验；未知字段直接算错误，且不合并进 spec，
  // 避免 validateSpec 再把同一个字段报一遍。
  const dataErrors = []
  if (opts.dataFile) {
    try {
      const data = JSON.parse(fs.readFileSync(path.resolve(opts.dataFile), 'utf8'))
      const map = data.widgets || data.data || data
      const byId = new Map(flattenWidgets(spec.layout).map(w => [w.id, w]))
      for (const [id, patch] of Object.entries(map)) {
        if (id === 'widgets' || id === 'data') continue
        if (!byId.has(id)) continue
        if (!patch || typeof patch !== 'object') continue
        const known = {}
        for (const [field, value] of Object.entries(patch)) {
          if (isKnownWidgetField(field)) known[field] = value
          else dataErrors.push(`data.${id}.${field}: 未知字段（会被忽略；可用字段见 references/spec.md）`)
        }
        Object.assign(byId.get(id), known)
      }
    }
    catch (e) {
      console.error(`data 读取失败：${e.message}`)
      process.exit(2)
    }
  }

  const { errors, warnings, infos } = validateSpec(spec)
  errors.push(...dataErrors)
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

  const result = { ok: errors.length === 0, errors, warnings, infos, rectIssues }

  if (opts.json) {
    console.log(JSON.stringify(result, null, 2))
  }
  else {
    console.log(`\n标题：${spec.title || '（缺失）'}  主题：${spec.theme || 'tech-blue'}`)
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
