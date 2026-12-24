#!/usr/bin/env node
/**
 * 校验 screen.json：结构、组件类型、数据形状、地图省份、实际尺寸。
 *
 * 用法：node scripts/check.mjs screen.json [--data data.json] [--requirements requirements.json] [--json]
 * 退出码：0 = 通过（可能有警告），1 = 有错误或需求门禁未通过。
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { RECIPE_IDS } from './lib/layout-advisor.mjs'
import { flattenWidgets, resolveDocLayout } from './lib/layout.mjs'
import {
  evaluateRequirements,
  formatRequirementsGate,
  loadRequirements,
  writeRequirementsArtifacts,
} from './lib/requirements.mjs'
import { structuredErrors } from './lib/errors.mjs'
import { loadPatch } from './lib/spec-patch.mjs'
import { prepareForCheck } from './lib/state-prepare.mjs'
import { autoFitSpec } from './lib/auto-fit.mjs'
import { checkContract } from './lib/data-profile.mjs'

function parseArgs(argv) {
  const opts = {
    input: null,
    dataFile: null,
    patchFile: null,
    requirementsFile: null,
    sourcePrdFile: null,
    requirementsOut: null,
    requirementsMd: null,
    dataContractFile: null,
    layoutRecipe: null,
    fit: false,
    json: false,
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--data') opts.dataFile = argv[++i]
    else if (arg === '--patch') opts.patchFile = argv[++i]
    else if (arg === '--requirements') opts.requirementsFile = argv[++i]
    else if (arg === '--source-prd') opts.sourcePrdFile = argv[++i]
    else if (arg === '--requirements-out') opts.requirementsOut = argv[++i]
    else if (arg === '--requirements-md') opts.requirementsMd = argv[++i]
    else if (arg === '--data-contract') opts.dataContractFile = argv[++i]
    else if (arg === '--layout') {
      const id = argv[++i]
      if (!RECIPE_IDS.includes(id)) {
        console.error(`--layout 只支持 ${RECIPE_IDS.join(' / ')}，收到 "${id ?? ''}"`)
        process.exit(2)
      }
      opts.layoutRecipe = id
    }
    else if (arg === '--fit') opts.fit = true
    else if (arg === '--json') opts.json = true
    else if (arg === '-h' || arg === '--help') {
      console.log('用法：node scripts/check.mjs <screen.json> [--data data.json] [--data-contract contract.json] [--patch patch.json] [--requirements requirements.json] [--source-prd <prd.md>] [--requirements-out coverage.json] [--requirements-md report.md] [--layout <id>] [--fit] [--json]')
      process.exit(0)
    }
    else if (!arg.startsWith('-')) opts.input = arg
  }
  return opts
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (!opts.input) {
    console.error('用法：node scripts/check.mjs <screen.json> [--data data.json] [--patch patch.json] [--requirements requirements.json] [--source-prd <prd.md>] [--requirements-out coverage.json] [--requirements-md report.md] [--layout <id>] [--fit] [--json]')
    process.exit(2)
  }
  if ((opts.requirementsOut || opts.requirementsMd) && !opts.requirementsFile) {
    console.error('--requirements-out / --requirements-md 需要同时提供 --requirements')
    process.exit(2)
  }
  if (opts.sourcePrdFile && !opts.requirementsFile) {
    console.error('--source-prd 需要同时提供 --requirements')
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

  // 需求门禁先于其它检查：R1 要求每条 must 完全覆盖
  let requirements = null
  if (opts.requirementsFile) {
    try {
      let sourceText = null
      if (opts.sourcePrdFile) sourceText = fs.readFileSync(path.resolve(opts.sourcePrdFile), 'utf8')
      requirements = evaluateRequirements(spec, loadRequirements(path.resolve(opts.requirementsFile)), { data, sourceText, sourceFile: opts.sourcePrdFile || '' })
    }
    catch (e) {
      console.error(e.message)
      process.exit(2)
    }
    // 落盘覆盖度产物：字段与 screen-score 的 coverage.json / report.md 对齐
    if (opts.requirementsOut || opts.requirementsMd) {
      try {
        writeRequirementsArtifacts(requirements, { out: opts.requirementsOut, md: opts.requirementsMd })
      }
      catch (e) {
        console.error(`需求门禁产物写入失败：${e.message}`)
        process.exit(2)
      }
    }
  }

  let specPatch = null
  if (opts.patchFile) {
    try {
      const loaded = loadPatch(fs.readFileSync(path.resolve(opts.patchFile), 'utf8'))
      if (loaded.error) {
        console.error(loaded.error)
        process.exit(2)
      }
      specPatch = loaded.patch
    }
    catch (e) {
      console.error(`patch 读取失败：${e.message}`)
      process.exit(2)
    }
  }

  let dataContract = null
  if (opts.dataContractFile) {
    try {
      const contract = JSON.parse(fs.readFileSync(path.resolve(opts.dataContractFile), 'utf8'))
      const records = Array.isArray(data) ? data : (Array.isArray(data?.records) ? data.records : (Array.isArray(data?.datasets?.records) ? data.datasets.records : []))
      dataContract = { file: path.relative(process.cwd(), path.resolve(opts.dataContractFile)), ...checkContract(records, contract) }
    }
    catch (e) {
      console.error(`数据契约读取/校验失败：${e.message}`)
      process.exit(2)
    }
  }

  const checked = prepareForCheck(spec, data, { demo: true, layoutRecipe: opts.layoutRecipe, specPatch })
  const { layoutDoc, validation, errors, warnings, infos, rectIssues, autoLayout } = checked
  let fitSuggestion = null
  if (opts.fit && rectIssues.length && layoutDoc?.layout) {
    try {
      const fitted = autoFitSpec({ ...layoutDoc, layout: layoutDoc.layout })
      fitSuggestion = {
        before: fitted.before.length,
        after: fitted.after.length,
        iterations: fitted.iterations,
        changes: fitted.changes,
        remaining: fitted.after,
        canImprove: fitted.changed > 0 && fitted.after.length < fitted.before.length,
      }
    }
    catch (e) {
      fitSuggestion = { error: e.message }
    }
  }
  if (dataContract) {
    errors.push(...dataContract.errors.map(line => `dataContract: ${line}`))
    warnings.push(...dataContract.warnings.map(line => `dataContract: ${line}`))
  }
  const ok = errors.length === 0 && (!requirements || requirements.pass)

  spec = layoutDoc
  if (!opts.json) {
    try {
      const resolved = resolveDocLayout(spec)
      console.log(`\n组件布局（${resolved.length} 个）：`)
      for (const { node, rect } of resolved) {
        console.log(
          `  ${String(node.id || '-').padEnd(16)} ${String(node.type).padEnd(9)} `
          + `${Math.round(rect.w)}×${Math.round(rect.h)} @ ${Math.round(rect.x)},${Math.round(rect.y)}`
          + `${node.title ? `  ${node.title}` : ''}`,
        )
      }
      const pageAxis = spec.state?.axes?.page
      if (pageAxis?.options?.length > 1) {
        const counts = pageAxis.options.map(opt => `${opt.label || opt.value}: ${flattenWidgets(opt.layout || spec.layout).length}`)
        console.log(`\n页面组件数：${counts.join(' · ')}`)
      }
    }
    catch {
      // 布局错误已在上面记录
    }
  }

  const result = {
    ok,
    errors: structuredErrors(errors),
    warnings,
    infos,
    diagnostics: [
      ...structuredErrors(errors, 'error'),
      ...structuredErrors(warnings, 'warn'),
      ...structuredErrors(infos, 'info'),
      ...(rectIssues || []).map(item => ({ code: 'RECT', level: 'rect', path: item.id, message: item.message })),
    ],
    diagnosticCounts: {
      errors: errors.length,
      warnings: warnings.length,
      infos: infos.length,
      rectIssues: (rectIssues || []).length,
    },
    rectIssues,
    ...(fitSuggestion ? { fitSuggestion } : {}),
    theme: validation?.theme,
    layoutRecipe: autoLayout?.recipe || null,
    layoutPlan: autoLayout,
    ...(requirements ? { requirements } : {}),
    ...(dataContract ? { dataContract } : {}),
  }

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
    if (requirements) console.log(`\n${formatRequirementsGate(requirements)}`)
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
    if (fitSuggestion) {
      if (fitSuggestion.error) console.log(`\nℹ 自动拟合建议失败：${fitSuggestion.error}`)
      else if (fitSuggestion.canImprove) console.log(`\nℹ 自动拟合建议：可把尺寸问题 ${fitSuggestion.before} → ${fitSuggestion.after}（${fitSuggestion.iterations} 轮，${fitSuggestion.changes.length} 处权重调整）；运行 screen-gen fit <spec> --write 应用`)
      else console.log('\nℹ 自动拟合建议：当前权重下未找到可自动改善的方案，请手动调整布局')
    }
    if (infos.length) {
      console.log(`\nℹ 提示 ${infos.length}：`)
      infos.forEach(i => console.log(`  - ${i}`))
    }
    console.log(ok ? '\n结果：通过\n' : '\n结果：不通过\n')
  }

  process.exit(ok ? 0 : 1)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
