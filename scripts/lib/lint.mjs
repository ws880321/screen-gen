/**
 * DSL 规则码（A5）。
 *
 * 在 validateSpec 之上补一层稳定规则码：校验文案本身仍可读，
 * 但 JSON 输出给每条诊断一个 code，agent 可以按码批量修复。
 */

import { structuredError } from './errors.mjs'
import { flattenWidgets } from './layout.mjs'
import { validateSpec } from './validate.mjs'

const KEBAB_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function add(findings, seen, finding) {
  const key = `${finding.code}|${finding.path || ''}|${finding.message}`
  if (seen.has(key)) return
  seen.add(key)
  findings.push(finding)
}

/** 手写字面量：长序列/多分类/成列明细，优先建议 datasets + bind。 */
function literalFindings(widget) {
  if (!widget || widget.bind) return []
  const findings = []
  const label = widget.id || widget.title || widget.type
  if (widget.type === 'chart') {
    const longest = (widget.series || []).reduce(
      (max, series) => Math.max(max, Array.isArray(series?.data) ? series.data.length : 0),
      0,
    )
    if (longest >= 6) {
      findings.push({
        code: 'DSL030',
        level: 'warn',
        path: label,
        message: `图表手写 ${longest} 点序列，建议放进 datasets 并用 bind 引用`,
      })
    }
    if (Array.isArray(widget.categories) && widget.categories.length >= 5) {
      findings.push({
        code: 'DSL030',
        level: 'warn',
        path: label,
        message: `图表手写 ${widget.categories.length} 个类目，建议放进 datasets`,
      })
    }
  }
  if (Array.isArray(widget.items) && widget.items.length >= 5) {
    findings.push({
      code: 'DSL030',
      level: 'warn',
      path: label,
      message: `组件手写 ${widget.items.length} 条明细，建议放进 datasets`,
    })
  }
  if (Array.isArray(widget.rows) && widget.rows.length >= 5) {
    findings.push({
      code: 'DSL030',
      level: 'warn',
      path: label,
      message: `表格手写 ${widget.rows.length} 行明细，建议放进 datasets`,
    })
  }
  return findings
}

export function lintSpec(spec, options = {}) {
  // validateSpec 会就地展开 auto layout，后面的组件遍历看到的是真实布局
  const validation = validateSpec(spec, options)
  const findings = []
  const seen = new Set()

  for (const line of validation.errors) add(findings, seen, structuredError(line, 'error'))
  for (const line of validation.warnings) add(findings, seen, structuredError(line, 'warn'))
  for (const line of validation.infos) add(findings, seen, structuredError(line, 'info'))

  const widgets = flattenWidgets(spec?.layout)
  const kpiVariants = new Set()
  for (const widget of widgets) {
    if (widget?.type === 'kpi') kpiVariants.add(widget.variant || 'number')
  }
  if (kpiVariants.size > 2) {
    add(findings, seen, {
      code: 'DSL061',
      level: 'warn',
      path: 'layout',
      message: `同屏 KPI 形态有 ${kpiVariants.size} 种（${[...kpiVariants].join(' / ')}），建议最多 2 种，避免指标视觉失焦`,
    })
  }

  for (const widget of widgets) {
    if (widget?.id && !KEBAB_ID.test(widget.id)) {
      add(findings, seen, {
        code: 'DSL011',
        level: 'warn',
        path: widget.id,
        message: `组件 id "${widget.id}" 建议使用 kebab-case（小写字母、数字、连字符）`,
      })
    }
    for (const finding of literalFindings(widget)) add(findings, seen, finding)
  }

  const summary = { error: 0, warn: 0, info: 0 }
  for (const finding of findings) summary[finding.level] += 1

  return {
    ok: summary.error === 0,
    findings,
    summary,
    errors: validation.errors,
    warnings: validation.warnings,
    infos: validation.infos,
  }
}

export function formatLint(result) {
  const lines = []
  const icons = { error: '✗', warn: '⚠', info: 'ℹ' }
  for (const finding of result.findings) {
    const path = finding.path ? `${finding.path}: ` : ''
    lines.push(`  ${icons[finding.level]} ${finding.code} ${path}${finding.message}`)
  }
  lines.push('')
  lines.push(`结果：${result.ok ? '通过' : '不通过'}（error ${result.summary.error} · warn ${result.summary.warn} · info ${result.summary.info}）`)
  return lines.join('\n')
}
