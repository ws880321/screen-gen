#!/usr/bin/env node
/**
 * 提示词足迹预算：Agent 侧默认会加载/按需读取的文档体积守卫。
 *
 * 新增组件、风格包或 schema 都会推高文档体积；组件/风格越多，越不能把所有细节
 * 都塞进默认上下文。此脚本按字符数统计并设上限，CI 与测试同步拦截增长。
 *
 * 用法：
 *   node scripts/prompt-budget.mjs [--json]
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

/** 字符数预算（UTF-16 code units；中文按 1 字计，与模型上下文正相关） */
export const PROMPT_BUDGETS = {
  skill: 40_000,
  references: 165_000,
  catalog: 40_000,
  combined: 240_000,
  dsl: 75_000,
}

function readChars(root, rel) {
  const file = path.join(root, rel)
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').length : 0
}

export function measurePromptFootprint(root = ROOT) {
  const referenceFiles = fs.existsSync(path.join(root, 'references'))
    ? fs.readdirSync(path.join(root, 'references')).filter(name => name.endsWith('.md')).sort()
    : []
  const references = referenceFiles.map(name => ({ file: `references/${name}`, chars: readChars(root, `references/${name}`) }))
  const skill = readChars(root, 'SKILL.md')
  const catalog = readChars(root, 'catalog.json')
  const dsl = readChars(root, 'docs/dsl.md')
  const referencesChars = references.reduce((sum, item) => sum + item.chars, 0)
  const combined = skill + referencesChars + catalog
  const checks = [
    { key: 'skill', chars: skill, budget: PROMPT_BUDGETS.skill, ok: skill <= PROMPT_BUDGETS.skill },
    { key: 'references', chars: referencesChars, budget: PROMPT_BUDGETS.references, ok: referencesChars <= PROMPT_BUDGETS.references },
    { key: 'catalog', chars: catalog, budget: PROMPT_BUDGETS.catalog, ok: catalog <= PROMPT_BUDGETS.catalog },
    { key: 'combined', chars: combined, budget: PROMPT_BUDGETS.combined, ok: combined <= PROMPT_BUDGETS.combined },
    { key: 'dsl', chars: dsl, budget: PROMPT_BUDGETS.dsl, ok: dsl <= PROMPT_BUDGETS.dsl },
  ]
  const failures = checks.filter(item => !item.ok)
  return {
    ok: failures.length === 0,
    budgets: PROMPT_BUDGETS,
    skill,
    references: referencesChars,
    catalog,
    combined,
    dsl,
    referenceFiles: references,
    checks,
    failures: failures.map(item => `${item.key} ${item.chars} 超出预算 ${item.budget}`),
  }
}

function main() {
  const json = process.argv.includes('--json')
  const result = measurePromptFootprint(ROOT)
  if (json) {
    console.log(JSON.stringify(result, null, 2))
  }
  else {
    console.log(`${result.ok ? '✓' : '✗'} 提示词足迹：SKILL ${result.skill}/${PROMPT_BUDGETS.skill} · 参考 ${result.references}/${PROMPT_BUDGETS.references} · catalog ${result.catalog}/${PROMPT_BUDGETS.catalog} · 合计 ${result.combined}/${PROMPT_BUDGETS.combined} · docs/dsl ${result.dsl}/${PROMPT_BUDGETS.dsl}`)
    const top = [...result.referenceFiles].sort((a, b) => b.chars - a.chars).slice(0, 5)
    console.log(`  最大参考文件：${top.map(item => `${path.basename(item.file)} ${item.chars}`).join(' · ')}`)
    for (const failure of result.failures) console.log(`  ✗ ${failure}`)
  }
  process.exit(result.ok ? 0 : 1)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
