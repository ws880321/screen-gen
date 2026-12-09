/**
 * anov-screen-evaluator 接入层：采集证据 + 十维评分 + 报告。
 *
 * 评分分工：
 * - `score-anov/profile.json` 存在时，用其中 Agent 给出的十维原始分（0–5）。
 * - 不存在时，用 `heuristicDimensions()` 从 spec / 证据 / 运行元数据推导，
 *   并在报告里明确标记 `scoreMode: "heuristic"`，不冒充人工语义评估。
 *
 * 修改迭代维度没有「修改任务 + 前后版本」时一律 not_assessed，不默认满分。
 */

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

export const ANOV_VERSION = '1.1.0'

/** 与 references/evaluation-rubric.md 保持一致。 */
export const ANOV_WEIGHTS = [
  ['需求理解', 10],
  ['信息架构', 10],
  ['视觉设计', 20],
  ['布局设计', 15],
  ['图表专业性', 10],
  ['数据建模', 8],
  ['技术实现', 10],
  ['交互能力', 5],
  ['质量验证', 7],
  ['修改迭代', 5],
]

const CONTAINERS = new Set(['row', 'col', 'grid', 'orbit', 'stage', 'rail', 'hero-rails'])
const DETAIL_TYPES = new Set(['table', 'list', 'rank', 'timeline', 'status'])
const CHART_OPTIONAL_KINDS = new Set(['donut', 'pie'])

export function resolveAnovSkill() {
  return process.env.ANOV_EVAL_DIR
    || path.join(process.env.HOME || '', '.claude', 'skills', 'anov-screen-evaluator')
}

export function pythonBin() {
  const candidates = [process.env.BENCH_PYTHON, 'python3.10', 'python3'].filter(Boolean)
  for (const candidate of candidates) {
    const probe = spawnSync(candidate, ['-c', 'import PIL'], { encoding: 'utf8' })
    if (probe.status === 0) return candidate
  }
  return null
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  }
  catch {
    return null
  }
}

function pngSize(file) {
  try {
    const buf = fs.readFileSync(file)
    if (buf.length < 24 || buf.toString('ascii', 1, 4) !== 'PNG') return null
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
  }
  catch {
    return null
  }
}

/** 递归收集组件与信号，兼容顶层 widgets / stage.base / stage.overlay / hero-rails。 */
export function collectSpecFacts(spec = {}) {
  const widgets = []
  const visit = node => {
    if (!node || typeof node !== 'object') return
    const type = node.type
    if (type === 'stage') {
      visit(node.base)
      for (const child of node.overlay || []) visit(child)
      return
    }
    if (type === 'hero-rails') {
      for (const key of ['left', 'hero', 'right', 'top', 'bottom']) {
        const value = node[key]
        if (Array.isArray(value)) value.forEach(visit)
        else visit(value)
      }
      for (const child of node.children || []) visit(child)
      return
    }
    if (CONTAINERS.has(type)) {
      for (const child of node.children || []) visit(child)
      return
    }
    if (type) widgets.push(node)
  }
  if (spec.layout) visit(spec.layout)
  if (Array.isArray(spec.widgets)) spec.widgets.forEach(visit)
  else if (spec.widgets && typeof spec.widgets === 'object') {
    for (const [id, widget] of Object.entries(spec.widgets)) visit({ ...widget, id: widget.id || id })
  }

  const types = new Set(widgets.map(widget => widget.type))
  const chartKinds = new Set(widgets.filter(widget => widget.type === 'chart').map(widget => widget.kind || 'line'))
  const stateAxes = Object.entries(spec.state?.axes || {})
  const hasBind = JSON.stringify(widgets).includes('"bind"')
  const dataStatus = spec.dataStatus || {}
  const sources = Array.isArray(dataStatus.sources) ? dataStatus.sources : []
  const layoutType = typeof spec.layout === 'string' ? spec.layout : (spec.layout?.type || '')
  const theme = typeof spec.theme === 'string' ? spec.theme : (spec.theme?.preset || '')
  return {
    widgets,
    widgetCount: widgets.length,
    types,
    chartKinds,
    stateAxes,
    drills: stateAxes.filter(([, axis]) => axis?.control === 'drill'),
    hasKpi: types.has('kpi'),
    hasMap: types.has('map'),
    hasDetail: widgets.some(widget => DETAIL_TYPES.has(widget.type)),
    hasChart: types.has('chart'),
    hasTable: types.has('table'),
    hasHeaderTabs: Boolean(spec.header?.tabs),
    hasChips: Boolean((spec.header?.chips || []).length),
    hasRoam: widgets.some(widget => widget.type === 'map' && widget.roam),
    hasDrill: widgets.some(widget => widget.type === 'map' && widget.drill),
    layoutType,
    theme,
    themeChrome: spec.theme?.chrome || '',
    fx: spec.fx || '',
    dataStatus,
    sourceCount: sources.length,
    hasDataStatus: Boolean(dataStatus.asOf || sources.length),
    datasetCount: Object.keys(spec.datasets || {}).length,
    deriveCount: Object.keys(spec.derive || {}).length,
    hasBind,
    demoLabel: /演示|demo/i.test(String(dataStatus.versionLabel || '')),
  }
}

function clamp(value, min = 0, max = 5) {
  return Math.max(min, Math.min(max, Math.round(value * 100) / 100))
}

function dim(name, raw, rationale, evidence = []) {
  const weight = ANOV_WEIGHTS.find(([label]) => label === name)[1]
  if (raw === null || raw === undefined || !Number.isFinite(Number(raw))) {
    return {
      name,
      weight,
      raw_score_0_to_5: null,
      weighted_score: null,
      status: 'not_assessed',
      rationale,
      evidence,
      issues: [],
    }
  }
  const value = clamp(Number(raw))
  return {
    name,
    weight,
    raw_score_0_to_5: value,
    weighted_score: Math.round((weight * value / 5) * 10) / 10,
    status: 'assessed',
    rationale,
    evidence,
    issues: [],
  }
}

/**
 * 规则化基线：只使用可复核的结构与证据，作为 Agent 评分的兜底。
 * 调用方必须在报告中披露 scoreMode。
 */
/**
 * 需求原文关键词 → 页面证据的粗匹配。只检查需求确实点名的表达，
 * 不在原文里的能力不参与分母。
 */
export function matchRequirementSignals(requirement, facts) {
  const text = String(requirement || '')
  const signals = [
    { label: 'KPI/指标卡', re: /(KPI|指标卡|核心指标|关键指标)/i, ok: facts.hasKpi },
    { label: '地图/空间分布', re: /(地图|空间分布|地理分布|区域分布)/, ok: facts.hasMap },
    { label: '排行/排名', re: /(排行|排名|TOP)/i, ok: facts.types.has('rank') },
    { label: '列表/明细表', re: /(列表|明细|表格|清单)/, ok: facts.types.has('list') || facts.types.has('table') },
    { label: '趋势/折线', re: /(趋势|折线|面积图|时间序列)/, ok: ['line', 'area', 'combo', 'themeRiver', 'candlestick'].some(kind => facts.chartKinds.has(kind)) },
    { label: '占比/结构', re: /(占比|结构|构成)/, ok: ['donut', 'pie', 'stackedBar', 'treemap', 'sunburst'].some(kind => facts.chartKinds.has(kind)) },
    { label: '周期/视图切换', re: /(切换|周期|日度|月度|视图)/, ok: facts.stateAxes.length > 0 },
    { label: '下钻/穿透', re: /(下钻|穿透|点击地图|返回全国)/, ok: facts.hasDrill || facts.drills.length > 0 },
    { label: '告警/风险/状态', re: /(告警|风险|状态|阈值)/, ok: facts.types.has('list') || facts.types.has('status') || facts.types.has('timeline') },
  ]
  const mentioned = signals.filter(signal => signal.re.test(text))
  const matched = mentioned.filter(signal => signal.ok)
  return {
    mentioned: mentioned.map(signal => signal.label),
    matched: matched.map(signal => signal.label),
    ratio: mentioned.length ? matched.length / mentioned.length : 0.7,
  }
}

export function heuristicDimensions({ spec = {}, report = {}, meta = {} }) {
  const facts = collectSpecFacts(spec)
  const htmlSummary = report.static_html_check?.summary || {}
  const findings = report.static_html_check?.findings || report.issues || []
  const serious = findings.filter(item => ['critical', 'high'].includes(item.severity)).length
  const warningCount = (meta.warnings || []).length
  const shot = report.runtime?.screenshots?.length || (report.visual_issues?.screenshot ? 1 : 0)
  const gate = meta.gate || {}
  const requirement = report.requirementText || ''
  const signals = matchRequirementSignals(requirement, facts)

  const requirementScore = clamp(2
    + signals.ratio * 2.2
    + (facts.hasDataStatus ? 0.3 : 0)
    + (facts.sourceCount >= 2 ? 0.2 : 0)
    + (facts.stateAxes.length >= 2 ? 0.3 : 0))

  const architecture = clamp(2.8
    + (facts.widgetCount >= 10 && facts.widgetCount <= 18 ? 0.55 : facts.widgetCount >= 6 ? 0.3 : 0)
    + (facts.types.size >= 6 ? 0.5 : facts.types.size >= 4 ? 0.3 : 0)
    + (facts.hasKpi ? 0.35 : 0)
    + (facts.hasMap ? 0.3 : 0)
    + (facts.hasDetail ? 0.45 : 0))

  const visual = clamp(3.1
    + (facts.theme ? 0.35 : 0)
    + (facts.themeChrome === 'hud' ? 0.3 : 0)
    + (facts.fx && facts.fx !== 'off' ? 0.2 : 0)
    + (shot ? 0.35 : 0)
    + (serious === 0 ? 0.35 : -0.4))

  const layout = clamp(3.1
    + (['grid', 'stage', 'orbit', 'hero-rails', 'rail'].includes(facts.layoutType) ? 0.4 : 0.2)
    + (warningCount === 0 ? 0.55 : -0.5)
    + (facts.widgetCount >= 8 && facts.widgetCount <= 20 ? 0.45 : 0)
    + (facts.hasKpi ? 0.3 : 0))

  const chart = clamp(2.9
    + (facts.chartKinds.size >= 4 ? 0.55 : facts.chartKinds.size >= 3 ? 0.35 : 0)
    + (facts.chartKinds.size > 1 ? 0.25 : 0)
    + (facts.widgets.some(widget => widget.type === 'chart' && widget.unit) ? 0.45 : 0)
    + (facts.widgets.filter(widget => widget.type === 'kpi' && widget.unit).length >= 2 ? 0.3 : 0)
    + (facts.hasKpi && facts.hasChart ? 0.3 : 0))

  const data = clamp(2.4
    + (facts.datasetCount || facts.deriveCount ? 0.45 : 0)
    + (facts.hasBind ? 0.4 : 0)
    + (facts.hasDataStatus ? 0.6 : 0)
    + (facts.sourceCount >= 2 ? 0.3 : 0)
    + (facts.demoLabel ? -0.25 : 0.2))

  const tech = clamp(3.1
    + ((htmlSummary.external_dependencies || []).length === 0 ? 0.5 : 0)
    + (htmlSummary.html_files?.length === 1 ? 0.3 : 0)
    + (serious === 0 ? 0.45 : -0.5)
    + (shot ? 0.3 : 0))

  const interaction = clamp(1.4
    + Math.min(1.2, facts.stateAxes.length * 0.4)
    + (facts.hasDrill ? 0.5 : 0)
    + (facts.hasRoam ? 0.4 : 0)
    + (facts.hasHeaderTabs ? 0.4 : 0)
    + (facts.hasChips ? 0.2 : 0))

  const quality = clamp(2.0
    + (shot ? 0.8 : 0)
    + (gate.decision === 'pass' ? 0.7 : gate.score ? 0.3 : 0)
    + (facts.hasDataStatus ? 0.4 : 0)
    + ((htmlSummary.external_dependencies || []).length === 0 ? 0.3 : 0)
    + (report.visual_issues?.status === 'completed' ? 0.4 : 0))

  return {
    facts,
    dimensions: [
      dim('需求理解', requirementScore, `需求点名能力 ${signals.mentioned.length} 项，页面命中 ${signals.matched.length} 项${signals.matched.length ? `（${signals.matched.join('、')}）` : ''}。`),
      dim('信息架构', architecture, `组件 ${facts.widgetCount} 个、类型 ${facts.types.size} 类；检查 KPI、主视觉与明细层。`),
      dim('视觉设计', visual, '按主题、HUD 装饰、动效、截图与静态检查结果推导，未做像素级人工复核。'),
      dim('布局设计', layout, `布局 ${facts.layoutType || '未声明'}；渲染告警 ${warningCount} 条。`),
      dim('图表专业性', chart, `图表类型 ${facts.chartKinds.size} 类（${[...facts.chartKinds].join('、') || '无'}）。`),
      dim('数据建模', data, `datasets ${facts.datasetCount} 个、derive ${facts.deriveCount} 个；bind ${facts.hasBind ? '有' : '无'}。`),
      dim('技术实现', tech, `外部依赖 ${(htmlSummary.external_dependencies || []).length} 个；高风险静态问题 ${serious} 条。`),
      dim('交互能力', interaction, `状态轴 ${facts.stateAxes.length} 个；下钻 ${facts.hasDrill ? '有' : '无'}；缩放 ${facts.hasRoam ? '有' : '无'}。`),
      dim('质量验证', quality, `截图 ${shot ? '有' : '无'}；screen-score 门禁 ${gate.decision || '未运行'}。`),
      dim('修改迭代', null, '没有二次修改任务与前后版本，按评测规则不评分。'),
    ],
  }
}

/** 把 profile.json 转为十维结果；未给出的维度回落到 heuristic。 */
export function applyProfile(profile = {}, fallback = {}) {
  const map = new Map((fallback.dimensions || []).map(item => [item.name, item]))
  return ANOV_WEIGHTS.map(([name]) => {
    const base = map.get(name) || dim(name, null, '未评估')
    const patch = profile.dimensions?.[name]
    if (!patch) return base
    const status = patch.status || (patch.raw === null || patch.raw === undefined ? 'not_assessed' : 'assessed')
    if (status === 'not_assessed') {
      return {
        ...base,
        raw_score_0_to_5: null,
        weighted_score: null,
        status: 'not_assessed',
        rationale: patch.rationale || base.rationale,
        evidence: patch.evidence || base.evidence,
        issues: patch.issues || [],
      }
    }
    return dim(name, patch.raw, patch.rationale || base.rationale, patch.evidence || base.evidence)
  })
}

export function summarizeAnov(dimensions, policy = {}) {
  const assessed = dimensions.filter(item => item.status === 'assessed')
  const totalWeight = dimensions.reduce((sum, item) => sum + item.weight, 0)
  const assessedWeight = assessed.reduce((sum, item) => sum + item.weight, 0)
  const total = assessed.reduce((sum, item) => sum + item.weighted_score, 0)
  const coverage = totalWeight ? Math.round((assessedWeight / totalWeight) * 1000) / 10 : 0
  const rounded = Math.round(total * 10) / 10
  const grade = rounded >= 90 ? '优秀' : rounded >= 80 ? '良好' : rounded >= 70 ? '合格' : rounded >= 60 ? '待改进' : '不合格'
  return {
    total: rounded,
    max: 100,
    assessment_coverage_percent: coverage,
    grade: coverage < 80 ? `${grade}（覆盖不足）` : grade,
    scoring_policy: policy.scoring_policy || 'Anov 十维评分：每维 0–5 原始分，折算分 = 权重 × 原始分 ÷ 5；未评估维度不计分并披露覆盖率。',
    score_mode: policy.score_mode || 'heuristic',
    policy_note: policy.policy_note || '',
  }
}

function requirementChecklist(requirement, coverage) {
  if (coverage && Array.isArray(coverage.items)) return coverage
  const headings = String(requirement || '')
    .split('\n')
    .map(line => line.match(/^#{2,3}\s+(.+?)\s*$/)?.[1])
    .filter(Boolean)
    .filter(line => !/^(背景|数据口径|视觉与交互|依赖|附录|说明)$/.test(line))
  const items = headings.map((text, index) => ({
    id: `REQ-${String(index + 1).padStart(2, '0')}`,
    text,
    status: 'not_verifiable',
    evidence: ['未提供结构化需求清单；该条仅作为原文索引，不参与语义覆盖判定。'],
  }))
  const counts = { total: items.length, implemented: 0, partial: 0, missing: 0, not_verifiable: items.length, not_applicable: 0 }
  return {
    ...counts,
    coverage_percent: null,
    full_implementation_percent: null,
    items,
  }
}

function scoreHtml(result) {
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))
  const rows = result.dimensions.map(item => `<tr><td>${esc(item.name)}</td><td>${item.weight}</td><td>${item.raw_score_0_to_5 ?? 'N/A'}</td><td>${item.weighted_score ?? '—'}</td><td>${esc(item.status)}</td><td>${esc(item.rationale)}</td></tr>`).join('')
  const issues = (result.issues || []).slice(0, 30).map(item => `<li><b>${esc(item.severity)}</b> ${esc(item.message)}</li>`).join('') || '<li>无</li>'
  const shots = result.screenshot ? `<figure><img src="${esc(result.screenshotRel)}" alt="大屏截图"><figcaption>${esc(result.screenshotRel)}</figcaption></figure>` : ''
  return `<!DOCTYPE html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(result.id)} 大屏质量评估报告</title>
<style>
body{font:15px/1.7 system-ui,-apple-system,"PingFang SC",sans-serif;max-width:1120px;margin:32px auto;padding:0 22px;color:#202938;background:#fff}
h1{font-size:26px;margin:0 0 4px}h2{margin:30px 0 10px;font-size:18px}
.hero{display:flex;gap:26px;align-items:flex-end;padding:20px 24px;border:1px solid #dde3ea;border-radius:12px;background:linear-gradient(180deg,#fbfdff,#f3f7fb)}
.hero b{font:600 56px/1 ui-monospace,monospace;letter-spacing:-.04em}.hero small{color:#667085}
.meta{color:#667085;font-size:13px}.meta span{margin-right:16px}
table{border-collapse:collapse;width:100%;font-size:13px}td,th{border:1px solid #e1e6ec;padding:9px;text-align:left;vertical-align:top}th{background:#f4f7fa}
.note{padding:12px 14px;border-left:4px solid #d9a441;background:#fff8e8;border-radius:4px}
figure{margin:0}img{max-width:100%;border:1px solid #dde3ea;border-radius:8px}
ul{margin:0;padding-left:20px}.muted{color:#667085}
</style>
<h1>可视化大屏质量评估报告 · ${esc(result.id)}</h1>
<p class="meta"><span>${esc(result.title)}</span><span>Skill v${esc(ANOV_VERSION)}</span><span>评分模式 ${esc(result.score.score_mode)}</span></p>
<div class="hero"><div><b>${esc(result.score.total)}</b><small> / 100</small></div><div><strong>${esc(result.score.grade)}</strong><br><span class="muted">评估覆盖率 ${esc(result.score.assessment_coverage_percent)}% · ${esc(result.project.dashboard_path)}</span></div></div>
${result.score.score_mode === 'heuristic' ? '<p class="note">本次为规则化基线评分：仅使用结构、证据与运行元数据推导，不代表人工语义/视觉复核结论。</p>' : ''}
<h2>十维评分</h2>
<table><tr><th>维度</th><th>权重</th><th>原始分</th><th>折算分</th><th>状态</th><th>评分依据</th></tr>${rows}</table>
<h2>视觉证据</h2>${shots || '<p class="muted">未找到截图。</p>'}
<h2>问题与限制</h2><ul>${issues}</ul><ul>${(result.limitations || []).map(item => `<li>${esc(item)}</li>`).join('')}</ul>
<h2>原始材料</h2><ul>
<li><a href="evidence/requirements-extracted.txt">需求抽取</a></li>
<li><a href="evidence/data-profile.json">数据剖析</a></li>
<li><a href="evidence/html-static-check.json">HTML 静态检查</a></li>
<li><a href="evidence/browser-check.json">运行检查</a></li>
<li><a href="requirement-checklist.json">需求清单</a></li>
<li><a href="issues.json">问题清单</a></li>
</ul>
</html>`
}

/**
 * 运行一次评估：evaluate.py 采证 → profile/heuristic 评分 → 生成带分数的报告。
 * @returns {Promise<object>|object}
 */
export function runAnovEvaluator(options) {
  const {
    id, title, projectDir: dir, outDir, requirement, data, dashboard, screenshot,
    profileFile, meta = {}, visualIssues = null, visualUnsupported = true,
  } = options
  const evaluator = options.evaluatorDir || resolveAnovSkill()
  const script = path.join(evaluator, 'scripts', 'evaluate.py')
  if (!fs.existsSync(script)) throw new Error(`找不到 anov-screen-evaluator：${evaluator}`)
  const python = options.python || pythonBin()
  if (!python) throw new Error('找不到 python3.10（需要 Pillow）；设置 BENCH_PYTHON')
  const shot = screenshot || path.join(dir, 'screenshot.png')
  if (!fs.existsSync(shot)) throw new Error(`缺少截图：${shot}`)
  if (!fs.existsSync(dashboard)) throw new Error(`缺少大屏产物：${dashboard}`)
  if (!fs.existsSync(requirement)) throw new Error(`缺少需求原文：${requirement}`)
  if (!fs.existsSync(data)) throw new Error(`缺少数据源：${data}`)

  const out = path.resolve(outDir)
  fs.rmSync(path.join(out, 'evidence'), { recursive: true, force: true })
  fs.mkdirSync(path.join(out, 'evidence', 'screenshots'), { recursive: true })
  for (const name of ['evaluation-report.json', 'evaluation-report.html']) {
    fs.rmSync(path.join(out, name), { force: true })
  }
  const evidenceShot = path.join(out, 'evidence', 'screenshots', 'dashboard-original.png')
  fs.copyFileSync(shot, evidenceShot)
  const size = pngSize(evidenceShot) || { width: 1920, height: 1080 }
  fs.writeFileSync(path.join(out, 'evidence', 'browser-check.json'), `${JSON.stringify({
    status: 'not_tested',
    reason: 'benchmark harness 复用生成阶段截图，未重新启动浏览器；运行时交互未自动化验证。',
    screenshots: [{ file: 'dashboard-original.png', viewport: `${size.width}x${size.height}`, ...size }],
    console_errors: [],
    page_errors: [],
  }, null, 2)}\n`, 'utf8')

  const args = [
    script,
    '--requirements', requirement,
    '--data', data,
    '--dashboard', dashboard,
    '--output', out,
    '--skip-capture',
  ]
  if (visualIssues) args.push('--visual-issues', visualIssues)
  else if (visualUnsupported) {
    args.push('--visual-unsupported', '--visual-reason', 'benchmark harness 未提供视觉问题 JSON；复用项目截图')
  }
  const run = spawnSync(python, args, { encoding: 'utf8' })
  if (run.status !== 0) {
    const detail = [run.stdout, run.stderr].filter(Boolean).join('\n').trim()
    throw new Error(`anov evaluate.py 失败${detail ? `：${detail.slice(0, 1200)}` : ''}`)
  }

  const reportFile = path.join(out, 'evaluation-report.json')
  const report = readJson(reportFile)
  if (!report) throw new Error('anov evaluate.py 没有产出 evaluation-report.json')
  fs.copyFileSync(reportFile, path.join(out, 'evidence', 'evaluation-report.raw.json'))
  const rawHtml = path.join(out, 'evaluation-report.html')
  if (fs.existsSync(rawHtml)) fs.copyFileSync(rawHtml, path.join(out, 'evidence', 'evaluation-report.raw.html'))

  const profilePath = profileFile ? path.resolve(profileFile) : path.join(out, 'profile.json')
  const profile = fs.existsSync(profilePath) ? (readJson(profilePath) || {}) : {}
  const spec = readJson(path.join(dir, 'screen.json')) || {}
  const requirementText = fs.readFileSync(requirement, 'utf8')
  const heuristic = heuristicDimensions({ spec, report: { ...report, requirementText }, meta: { ...meta, gate: readJson(path.join(dir, 'score', 'gate.json')) } })
  const dimensions = applyProfile(profile, heuristic)
  const mode = profile.dimensions ? 'agent' : 'heuristic'
  const score = summarizeAnov(dimensions, {
    score_mode: mode,
    policy_note: mode === 'agent'
      ? '十维原始分来自 score-anov/profile.json（Agent 依据需求、源码、数据与截图给出）。'
      : '十维原始分由 benchmark 规则化基线推导；未提供 profile.json。',
  })
  const coverage = requirementChecklist(requirementText, profile.requirement_coverage)
  const result = {
    ...report,
    id,
    title,
    project: {
      ...(report.project || {}),
      name: title || id,
      requirements_path: path.resolve(requirement),
      data_paths: [path.resolve(data)],
      dashboard_path: path.resolve(dashboard),
    },
    evaluation: {
      ...(report.evaluation || {}),
      agent: 'screen-gen benchmark',
      model: meta.model || '',
      finished_at: new Date().toISOString(),
    },
    score,
    dimensions,
    requirement_coverage: coverage,
    recommendations: profile.recommendations || [],
    limitations: [
      ...(report.limitations || []),
      'benchmark 使用已生成截图，运行/交互检查为 not_tested，不声称自动化验证通过。',
      ...(profile.limitations || []),
    ],
    screenshotRel: path.relative(out, evidenceShot).split(path.sep).join('/'),
    screenshot: evidenceShot,
  }
  fs.writeFileSync(reportFile, `${JSON.stringify(result, null, 2)}\n`, 'utf8')
  fs.writeFileSync(path.join(out, 'requirement-checklist.json'), `${JSON.stringify(coverage, null, 2)}\n`, 'utf8')
  fs.writeFileSync(path.join(out, 'issues.json'), `${JSON.stringify(result.issues || [], null, 2)}\n`, 'utf8')
  fs.writeFileSync(rawHtml, scoreHtml(result), 'utf8')
  const summary = {
    id,
    title,
    version: ANOV_VERSION,
    evaluatedAt: result.evaluation.finished_at,
    score: result.score,
    dimensions: dimensions.map(item => ({
      name: item.name,
      weight: item.weight,
      raw: item.raw_score_0_to_5,
      weighted: item.weighted_score,
      status: item.status,
      rationale: item.rationale,
    })),
    coverage,
    recommendations: result.recommendations || [],
    runtime: result.runtime?.status || 'not_tested',
    visual: result.visual_issues?.status || 'not_executed',
    issueCount: (result.issues || []).length,
  }
  fs.writeFileSync(path.join(out, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`, 'utf8')
  return { ...summary, files: { report: reportFile, html: rawHtml, summary: path.join(out, 'summary.json'), evidence: path.join(out, 'evidence') } }
}
