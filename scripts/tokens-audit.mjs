#!/usr/bin/env node
/**
 * Design Token 审计：统计 styles.mjs 里仍直接写死的颜色字面量，
 * 确保中性透明度家族（white/ink/black alpha）全部走 token，并守住字面量预算。
 *
 * 用法：
 *   node scripts/tokens-audit.mjs [--json]
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { auditColorLiterals, RAW_COLOR_BUDGET, NEUTRAL_FAMILIES } from './lib/tokens.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const STYLES_FILE = path.join(ROOT, 'scripts', 'lib', 'styles.mjs')

function main() {
  const json = process.argv.includes('--json')
  const source = fs.readFileSync(STYLES_FILE, 'utf8')
  const audit = auditColorLiterals(source)
  const failures = []
  if (audit.neutralRaw > 0) {
    failures.push(`中性透明度字面量仍有 ${audit.neutralRaw} 处（应收敛到 var(--white/ink/black-xxx)）：${audit.neutralSamples.join(', ')}`)
  }
  if (audit.rawLiterals > RAW_COLOR_BUDGET) {
    failures.push(`颜色字面量 ${audit.rawLiterals} 超出预算 ${RAW_COLOR_BUDGET}，请改用 Design Token`)
  }
  const result = {
    ok: failures.length === 0,
    file: 'scripts/lib/styles.mjs',
    budget: RAW_COLOR_BUDGET,
    neutralFamilies: NEUTRAL_FAMILIES,
    ...audit,
    failures,
  }
  if (json) {
    console.log(JSON.stringify(result, null, 2))
  }
  else {
    console.log(`${result.ok ? '✓' : '✗'} Design Token 审计：颜色字面量 ${audit.rawLiterals}/${RAW_COLOR_BUDGET}（唯一 ${audit.rawUnique}）· 中性透明度残留 ${audit.neutralRaw} · CSS 变量引用 ${audit.varRefs}（唯一 ${audit.uniqueVarRefs}）· Token 定义 ${audit.tokenDefinitions}`)
    for (const failure of failures) console.log(`  ✗ ${failure}`)
  }
  process.exit(result.ok ? 0 : 1)
}

main()
