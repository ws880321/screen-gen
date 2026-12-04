/**
 * 需求门禁（规则 R1）：需求清单里每条 must 必须「完全覆盖」。
 *
 * 口径与 screen-score/coverage_check.py 一致：
 *   component  types / titleAny / kinds / min
 *   field/text terms + mode（all|any）
 *   state      axis + values + mode；省略 values 时只要声明了该轴即算覆盖
 *   manual     永远不算 full
 *
 * partial 与 none 都不通过；非 must 需求只记录，不阻断。
 */

import fs from 'node:fs'
import { flattenWidgets } from './layout.mjs'

export function loadRequirements(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  }
  catch (e) {
    throw new Error(`需求清单读取失败：${e.message}`)
  }
}

function collectWidgets(spec) {
  const out = []
  const seen = new Set()
  const add = (layout) => {
    if (!layout || typeof layout !== 'object') return
    for (const widget of flattenWidgets(layout)) {
      if (seen.has(widget)) continue
      seen.add(widget)
      out.push(widget)
    }
  }
  add(spec.layout)
  // 自动布局还没展开时，组件池在顶层 widgets 里
  if (Array.isArray(spec?.widgets)) {
    for (const widget of spec.widgets) {
      if (!widget || typeof widget !== 'object' || seen.has(widget)) continue
      seen.add(widget)
      out.push(widget)
    }
  }
  const axes = spec?.state?.axes || {}
  for (const cfg of Object.values(axes)) {
    for (const option of cfg?.options || []) {
      if (option && typeof option === 'object') add(option.layout)
    }
  }
  for (const scene of spec?.state?.scenes || []) add(scene.layout)
  return out
}

function hasAxis(spec, axis) {
  if (!axis) return false
  const axes = spec?.state?.axes
  return !!axes && typeof axes === 'object' && Object.prototype.hasOwnProperty.call(axes, axis)
}

function axisValues(spec, axis) {
  const values = new Set()
  const cfg = spec?.state?.axes?.[axis] || {}
  for (const option of cfg.options || []) {
    if (option && typeof option === 'object') {
      if (option.value != null) values.add(String(option.value))
      if (option.label != null) values.add(String(option.label))
    }
    else if (option != null) {
      values.add(String(option))
    }
  }
  for (const scene of spec?.state?.scenes || []) {
    for (const [key, value] of Object.entries(scene?.when || {})) {
      if (key === axis) values.add(String(value))
    }
  }
  return values
}

function matchComponent(check, widgets) {
  const types = check.types || []
  const titleAny = check.titleAny || []
  const kinds = check.kinds || []
  const minimum = Number(check.min) || 1
  const matched = []
  for (const widget of widgets) {
    if (types.length && !types.includes(widget.type)) continue
    const title = String(widget.title || '')
    if (titleAny.length && !titleAny.some(term => title.includes(String(term)))) continue
    if (kinds.length && !kinds.includes(widget.kind)) continue
    matched.push(widget.id || title || widget.type)
  }
  return {
    pass: matched.length >= minimum,
    detail: `命中组件 ${matched.length} 个${matched.length ? `（${matched.slice(0, 6).join(', ')}）` : ''}`,
  }
}

function runCheck(check, ctx) {
  const type = check.type || 'text'

  if (type === 'manual') {
    return { pass: false, detail: '需人工确认（不自动判为完全覆盖）' }
  }

  if (type === 'component') {
    return matchComponent(check, ctx.widgets)
  }

  if (type === 'field' || type === 'text') {
    const terms = check.terms || check.keywords || []
    const mode = check.mode || 'all'
    const hits = terms.filter(term => ctx.haystack.includes(String(term)))
    const pass = mode === 'any'
      ? hits.length > 0
      : terms.length > 0 && hits.length === terms.length
    const missing = terms.filter(term => !hits.includes(term))
    return {
      pass,
      detail: `命中 ${hits.length ? hits.join('、') : '无'}；缺失 ${missing.length ? missing.join('、') : '无'}`,
    }
  }

  if (type === 'state') {
    const axis = String(check.axis || '')
    const declared = hasAxis(ctx.spec, axis)
    const available = axisValues(ctx.spec, axis)
    const values = check.values || []
    if (!values.length) {
      return {
        pass: declared,
        detail: declared ? `轴 ${axis} 已声明` : `轴 ${axis} 未声明`,
      }
    }
    const mode = check.mode || 'all'
    const hits = values.filter(value => available.has(String(value)))
    const pass = mode === 'any'
      ? hits.length > 0
      : hits.length === values.length
    return {
      pass,
      detail: `轴 ${axis} 命中 ${hits.length ? hits.join('、') : '无'}；可用 ${available.size ? [...available].sort().join('、') : '无'}`,
    }
  }

  return { pass: false, detail: `未知检查类型 ${type}` }
}

export function evaluateRequirements(spec, requirementsSpec, { data = null } = {}) {
  const requirements = Array.isArray(requirementsSpec?.requirements) ? requirementsSpec.requirements : []
  const widgets = collectWidgets(spec)
  const haystack = JSON.stringify(data == null ? spec : { screen: spec, data })

  const rows = requirements.map((req) => {
    const checks = req.checks || []
    const mode = req.mode || 'all'
    const outcomes = checks.map(check => runCheck(check, { spec, widgets, haystack }))
    const passedChecks = outcomes.filter(o => o.pass).length
    let status = 'none'
    if (mode === 'any') {
      status = passedChecks >= 1 ? 'full' : 'none'
    }
    else if (checks.length && passedChecks === checks.length) {
      status = 'full'
    }
    else if (passedChecks > 0) {
      status = 'partial'
    }
    return {
      id: req.id || '',
      section: req.section || '',
      text: req.text || '',
      must: req.must !== false,
      status,
      passedChecks,
      totalChecks: checks.length,
      matched: checks.map((check, i) => ({
        check: check.type || 'text',
        detail: outcomes[i].detail,
        pass: outcomes[i].pass,
      })),
      repair: req.repair || '',
    }
  })

  const mustRows = rows.filter(row => row.must)
  const count = status => rows.filter(row => row.status === status).length
  const blocking = mustRows.filter(row => row.status !== 'full').map(row => row.id)
  const total = rows.length
  const summary = {
    total,
    must: mustRows.length,
    full: count('full'),
    partial: count('partial'),
    none: count('none'),
    fullCoverageRate: total ? Number((count('full') / total).toFixed(4)) : 0,
    allMustFull: blocking.length === 0,
    pass: blocking.length === 0 && total > 0,
  }

  return {
    rule: 'R1 完全覆盖：每条 must 需求必须达到 full，partial / none 均不通过',
    pass: summary.pass,
    summary,
    blocking,
    requirements: rows,
    repairs: mustRows
      .filter(row => row.status !== 'full')
      .map(row => ({ id: row.id, text: row.text, repair: row.repair || '待补充' })),
  }
}

export function formatRequirementsGate(report) {
  const s = report.summary
  const lines = [
    `${report.pass ? '✓' : '✗'} 需求门禁（R1 完全覆盖）：`
    + `${report.pass ? '通过' : '未通过'} · 完全 ${s.full} · 部分 ${s.partial} · 未覆盖 ${s.none}`
    + `（must ${s.must}/${s.total}）`,
  ]
  for (const item of report.repairs) {
    lines.push(`  - ${item.id} ${item.text}（修复：${item.repair}）`)
  }
  if (!s.total) lines.push('  - 需求清单为空，无法判定完全覆盖')
  return lines.join('\n')
}
