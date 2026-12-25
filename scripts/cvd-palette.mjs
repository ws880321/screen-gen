#!/usr/bin/env node
/**
 * 色觉障碍（CVD）安全调色板检查与自动建议：
 * 扫描内置主题的图表系列色，找出在红色盲/绿色盲/蓝色盲下过近的色对，
 * 并给出保持对比度 ≥3:1、改动最小的替换色（默认目标 ΔE ≥ 8）。
 *
 * 用法：
 *   node scripts/cvd-palette.mjs [--theme <id>] [--target 8] [--json]
 *
 * 只输出建议，不直接改主题文件；确认后再手动写入 scripts/lib/themes.mjs。
 */

import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { THEMES } from './lib/themes.mjs'
import {
  CVD_LABELS,
  CVD_SAFE_TARGET_DELTA_E,
  cvdMinDeltaE,
  suggestCvdSafePalette,
} from './lib/a11y.mjs'

function parseArgs(argv) {
  const opts = { theme: null, target: CVD_SAFE_TARGET_DELTA_E, json: false }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--theme') opts.theme = argv[++i]
    else if (arg === '--target') opts.target = Number(argv[++i])
    else if (arg === '--json') opts.json = true
  }
  return opts
}

export function auditThemeCvd(theme, options = {}) {
  const target = Number.isFinite(Number(options.target)) ? Number(options.target) : CVD_SAFE_TARGET_DELTA_E
  const colors = theme.colors || []
  const conflicts = []
  // 找全部过近色对（任一 CVD 类型下 ΔE < target）
  for (let i = 0; i < colors.length; i += 1) {
    for (let j = i + 1; j < colors.length; j += 1) {
      const worst = cvdMinDeltaE(colors[i], [colors[j]])
      if (worst.deltaE != null && worst.deltaE < target) {
        conflicts.push({
          i, j,
          pair: [colors[i], colors[j]],
          type: worst.type,
          label: CVD_LABELS[worst.type],
          deltaE: Number(worst.deltaE.toFixed(1)),
        })
      }
    }
  }
  const suggestion = suggestCvdSafePalette(theme, { targetDeltaE: target })
  return {
    id: theme.id,
    colors,
    conflicts,
    suggestion,
    resolved: suggestion.remaining.length === 0,
  }
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  const ids = opts.theme ? [opts.theme] : Object.keys(THEMES)
  const missing = ids.filter(id => !THEMES[id])
  if (missing.length) {
    console.error(`未知主题：${missing.join(', ')}（可用：${Object.keys(THEMES).join(' / ')}）`)
    process.exit(2)
  }
  const rows = ids.map(id => auditThemeCvd(THEMES[id], { target: opts.target }))
  if (opts.json) {
    console.log(JSON.stringify({ target: opts.target, themes: rows }, null, 2))
    return
  }
  let changeCount = 0
  let unresolved = 0
  for (const row of rows) {
    const { suggestion } = row
    changeCount += suggestion.changes.length
    unresolved += suggestion.remaining.length
    console.log(`${row.suggestion.changes.length ? '⚠' : '✓'} ${row.id} · CVD 过近色对 ${row.conflicts.length} · 建议替换 ${suggestion.changes.length} 色${row.resolved ? '' : ` · 仍有 ${suggestion.remaining.length} 色未达 ΔE ${opts.target}`}`)
    for (const change of suggestion.changes) {
      console.log(`    [${change.index}] ${change.from} → ${change.to} · ${CVD_LABELS[change.type] || change.type}下与 ${change.other} ΔE ${change.beforeDeltaE}→${change.afterDeltaE}（改动 ΔE ${change.shift}）`)
    }
  }
  console.log(`\n合计：${rows.length} 套主题 · 建议替换 ${changeCount} 处 · 未解决 ${unresolved} 处（目标 ΔE ≥ ${opts.target}，替换色保持对面板对比度 ≥ 3:1）`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
