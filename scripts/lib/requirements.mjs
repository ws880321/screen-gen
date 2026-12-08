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
import path from 'node:path'
import { applyLayoutProfile, flattenWidgets } from './layout.mjs'

const CHECK_TYPES = ['component', 'field', 'text', 'textExact', 'slot', 'boundTitle', 'source', 'state', 'manual']

export function loadRequirements(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  }
  catch (e) {
    throw new Error(`需求清单读取失败：${e.message}`)
  }
}

function collectWidgets(rawSpec) {
  // stage.profile 会换掉 layout；需求门禁必须看实际渲染的那棵树
  const spec = applyLayoutProfile(rawSpec)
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

function normalizeText(value) {
  return String(value ?? '').normalize('NFKC').replace(/\s+/g, '').trim()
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

/** 需求清单自身的结构问题：不改变判定，只提示「这条需求为什么判不出来」 */
function lintRequirements(requirements) {
  const warnings = []
  requirements.forEach((req, i) => {
    const label = req?.id ? `需求 ${req.id}` : `requirements[${i}]`
    const checks = req?.checks
    if (!Array.isArray(checks) || !checks.length) {
      warnings.push(`${label}: checks 为空，该需求不会被判为完全覆盖`)
      return
    }
    checks.forEach((check, j) => {
      const type = check?.type || 'text'
      if (!CHECK_TYPES.includes(type)) {
        warnings.push(`${label}: checks[${j}] 未知检查类型「${type}」，按未覆盖处理`)
        return
      }
      if (type === 'component') {
        const selectors = (check.types?.length || 0) + (check.titleAny?.length || 0) + (check.kinds?.length || 0)
        if (!selectors) warnings.push(`${label}: checks[${j}] component 未指定 types/titleAny/kinds，会命中所有组件`)
      }
      else if (type === 'field' || type === 'text') {
        const terms = check.terms || check.keywords || []
        if (!Array.isArray(terms) || !terms.length) {
          warnings.push(`${label}: checks[${j}] ${type} 缺少 terms，无法判定`)
        }
      }
      else if (type === 'textExact' && !check.widgetId) {
        warnings.push(`${label}: checks[${j}] textExact 缺少 widgetId`)
      }
      else if (type === 'slot' && !check.slot) {
        warnings.push(`${label}: checks[${j}] slot 缺少 slot`)
      }
      else if (type === 'boundTitle' && (!check.widgetId || !check.axis)) {
        warnings.push(`${label}: checks[${j}] boundTitle 缺少 widgetId/axis`)
      }
      else if (type === 'state' && !check.axis) {
        warnings.push(`${label}: checks[${j}] state 缺少 axis`)
      }
    })
  })
  return warnings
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

  if (type === 'textExact') {
    const target = check.widgetId || check.id
    const widget = target ? ctx.widgets.find(w => w.id === target) : null
    if (!widget) return { pass: false, detail: `找不到组件 ${target || '（未指定 widgetId）'}` }
    // 与 screen-score 一致：显式写 text:null 不算回退到 value
    const expected = Object.prototype.hasOwnProperty.call(check, 'text') ? check.text : check.value
    const actual = widget[check.field || 'title']
    const pass = normalizeText(actual) === normalizeText(expected)
    return { pass, detail: pass ? `「${expected}」精确匹配` : `实际「${actual ?? ''}」≠ 期望「${expected ?? ''}」` }
  }

  if (type === 'slot') {
    const slot = String(check.slot || '')
    const types = check.types || []
    const minimum = Number(check.min) || 1
    // 平台 components 形态会把 slot 包在 option 里；screen.json 用顶层 slot
    const slotOf = w => w.slot ?? w.option?.slot
    const matched = ctx.widgets.filter(w => slotOf(w) === slot && (!types.length || types.includes(w.type)))
    return { pass: matched.length >= minimum, detail: `槽位 ${slot || '（未指定）'} 命中 ${matched.length} 个` }
  }

  if (type === 'boundTitle') {
    const widget = ctx.widgets.find(w => w.id === check.widgetId)
    if (!widget) return { pass: false, detail: `找不到组件 ${check.widgetId}` }
    const axis = String(check.axis || '')
    if (axis && String(widget.title || '').includes(`{${axis}}`)) {
      return { pass: true, detail: `标题已绑定 {${axis}}` }
    }
    const options = ctx.spec?.state?.axes?.[axis]?.options || []
    const covered = options.length > 0 && options.every(option => (
      option && typeof option === 'object' && option.widgets?.[check.widgetId]?.title != null
    ))
    return { pass: covered, detail: covered ? `每个「${axis}」状态都有标题覆盖` : `标题未绑定 {${axis}}，且状态选项没有逐个覆盖` }
  }

  if (type === 'source') {
    const meta = ctx.spec?.dataStatus || {}
    const requires = check.requires || check.require || ['asOf', 'version']
    // JSON null 也算缺失，与 screen-score coverage_check.py 一致
    const missing = requires.filter(key => meta[key] === undefined || meta[key] === null || meta[key] === '')
    return { pass: missing.length === 0, detail: missing.length ? `缺少 dataStatus.${missing.join('、')}` : '数据口径字段完整' }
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
    // 与 screen-score coverage_check.py 对齐：full + partial 都算「实质覆盖」
    substantiveCoverageRate: total
      ? Number(((count('full') + count('partial')) / total).toFixed(4))
      : 0,
    allMustFull: blocking.length === 0,
    pass: blocking.length === 0 && total > 0,
  }
  const unmet = mustRows.filter(row => row.status !== 'full')

  return {
    // 与 screen-score 的 coverage.json 对齐，下游 generation_gate.py / extract_evidence.py 可直接消费
    input: {
      requirements: requirementsSpec?.id || '',
      title: requirementsSpec?.title || '',
    },
    rule: 'R1 完全覆盖：每条 must 需求必须达到 full，partial / none 均不通过',
    pass: summary.pass,
    summary,
    blocking,
    requirements: rows,
    repairInstructions: unmet.map(row => ({ id: row.id, text: row.text, repair: row.repair || '' })),
    repairs: unmet.map(row => ({ id: row.id, text: row.text, repair: row.repair || '待补充' })),
    lint: lintRequirements(requirements),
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
  for (const warning of report.lint || []) {
    lines.push(`  ⚠ ${warning}`)
  }
  return lines.join('\n')
}

/** 与 screen-score coverage_check.py 的 --md 输出对齐 */
export function formatRequirementsMarkdown(report) {
  const s = report.summary
  const lines = [
    '# 需求完全覆盖校验（规则 R1）',
    '',
    `- 判定：**${report.pass ? '通过' : '未通过'}**`,
    `- 需求总数 ${s.total} 条（must ${s.must} 条）`,
    `- 完全覆盖 ${s.full} · 部分覆盖 ${s.partial} · 未覆盖 ${s.none}`,
    `- 完全覆盖率 ${(s.fullCoverageRate * 100).toFixed(1)}% · 实质覆盖率 ${(s.substantiveCoverageRate * 100).toFixed(1)}%`,
    '',
    '## 未完全覆盖的 must 需求',
    '',
    '| ID | 需求 | 状态 | 命中检查 | 修复方向 |',
    '|---|---|---|---:|---|',
  ]
  for (const row of report.requirements) {
    if (row.must && row.status !== 'full') {
      lines.push(
        `| ${row.id} | ${row.text} | ${row.status} | `
        + `${row.passedChecks}/${row.totalChecks} | ${row.repair || '待补充'} |`,
      )
    }
  }
  lines.push('', '## 全量明细', '', '| ID | 需求 | 状态 | 命中检查 |', '|---|---|---|---:|')
  for (const row of report.requirements) {
    lines.push(`| ${row.id} | ${row.text} | ${row.status} | ${row.passedChecks}/${row.totalChecks} |`)
  }
  if (report.lint?.length) {
    lines.push('', '## 需求清单告警', '')
    for (const warning of report.lint) lines.push(`- ${warning}`)
  }
  return lines.join('\n') + '\n'
}

/** 把门禁结果写成 coverage.json / report.md，字段与 screen-score 对齐 */
export function writeRequirementsArtifacts(report, { out, md } = {}) {
  const files = []
  if (out) {
    const target = path.resolve(out)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, JSON.stringify(report, null, 2) + '\n', 'utf8')
    files.push(target)
  }
  if (md) {
    const target = path.resolve(md)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, formatRequirementsMarkdown(report), 'utf8')
    files.push(target)
  }
  return files
}
