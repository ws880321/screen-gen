/**
 * DSL 规则码（A5）。
 *
 * 在 validateSpec 之上补一层稳定规则码：校验文案本身仍可读，
 * 但 JSON 输出给每条诊断一个 code，agent 可以按码批量修复。
 */

import { structuredError } from './errors.mjs'
import { flattenWidgets } from './layout.mjs'
import { validateSpec } from './validate.mjs'
import { drillLinkage } from './state-linkage.mjs'
import { resolveDocTheme } from './effects.mjs'
import { isKnownMapSkin, resolveMapSkin } from './map-skins.mjs'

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
  if (widget.localState && Array.isArray(widget.localState.options)) {
    for (const opt of widget.localState.options) {
      if (!opt || typeof opt !== 'object' || !opt.widget || typeof opt.widget !== 'object' || opt.widget.bind) continue
      const nested = literalFindings({ ...opt.widget, type: opt.widget.type || widget.type, id: `${label}.localState.${opt.value || '?'}` })
      for (const finding of nested) {
        findings.push({
          ...finding,
          path: `${label}.localState.${opt.value || '?'}`,
          message: `localState 视图 ${opt.value || '?'}：${finding.message}（可给 widget 写 bind 随状态解析）`,
        })
      }
    }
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

  // DSL071：地图皮肤深浅与主题模式不匹配（深色主题用浅色皮肤会整块发白）
  let theme = null
  try { theme = resolveDocTheme(spec) } catch { theme = null }
  if (theme) {
    const mapWidgets = []
    const collectMaps = (layout) => {
      if (!layout || typeof layout !== 'object') return
      for (const w of flattenWidgets(layout)) if (w?.type === 'map') mapWidgets.push(w)
    }
    collectMaps(spec?.layout)
    for (const cfg of Object.values(spec?.state?.axes || {})) {
      for (const opt of cfg?.options || []) {
        if (opt && typeof opt === 'object' && opt.layout) collectMaps(opt.layout)
      }
    }
    for (const scene of spec?.state?.scenes || []) collectMaps(scene?.layout)
    for (const widget of mapWidgets) {
      if (!widget.mapSkin || !isKnownMapSkin(widget.mapSkin)) continue
      const skin = resolveMapSkin(widget, theme)
      if (skin.light && theme.mode === 'dark') {
        add(findings, seen, {
          code: 'DSL071',
          level: 'warn',
          path: widget.id || widget.title || 'map',
          message: `深色主题「${theme.label}」使用了浅色地图皮肤「${skin.label}」（mapSkin: "${widget.mapSkin}"），地图会发白；建议删除 mapSkin 跟随主题或改用深色皮肤`,
        })
      }
      else if (!skin.light && theme.mode === 'light') {
        add(findings, seen, {
          code: 'DSL071',
          level: 'warn',
          path: widget.id || widget.title || 'map',
          message: `浅色主题「${theme.label}」使用了深色地图皮肤「${skin.label}」（mapSkin: "${widget.mapSkin}"），与浅色界面不协调；建议删除 mapSkin 跟随主题或改用浅色皮肤`,
        })
      }
    }
  }

  // DSL070：drill 轴下钻后数据组件是否绑定该轴（全屏联动诊断）
  for (const row of drillLinkage(spec).reports) {
    if (!row.declared || !row.unlinked.length) continue
    add(findings, seen, {
      code: 'DSL070',
      level: 'warn',
      path: `state.axes.${row.axis}`,
      message: `下钻轴「${row.axis}」有 ${row.unlinked.length}/${row.total} 个数据组件未绑定 {${row.axis}}（${row.unlinked.slice(0, 8).join(', ')}${row.unlinked.length > 8 ? ' 等' : ''}），下钻后这些组件不会联动`,
    })
  }

  // DSL080：数据面板尺寸过于均匀 → 容易回到“卡片墙”模板感
  const cardTypes = new Set(['chart', 'map', 'table', 'rank', 'status', 'list', 'progress', 'timeline', 'metrics'])
  const cardWidgets = flattenWidgets(spec?.layout).filter(widget => (
    widget && cardTypes.has(widget.type) && (!widget.surface || widget.surface === 'flat' || widget.surface === 'floating')
  ))
  if (cardWidgets.length >= 6) {
    const layoutType = typeof spec?.layout === 'object' ? spec.layout?.type : spec?.layout
    const layered = layoutType === 'layers' || layoutType === 'stage' || layoutType === 'orbit' || layoutType === 'hero-rails'
    if (!layered) {
      // 用面板声明权重估算面积；没有权重时按布局输出仍可通过 stage/hero 等规避
      const areas = cardWidgets.map(w => (Number(w.weight) > 0 ? Number(w.weight) : 1))
      const max = Math.max(...areas)
      const min = Math.min(...areas)
      if (max > 0 && min / max >= 0.82) {
        add(findings, seen, {
          code: 'DSL080',
          level: 'warn',
          path: 'layout',
          message: `有 ${cardWidgets.length} 个数据面板尺寸/权重接近（比例 ≥1.22），容易显得像卡片墙；可提高主视觉权重、合并面板，或改用 layers/art 自由构图`,
        })
      }
    }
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
