#!/usr/bin/env node
/**
 * 评测与反馈台账仪表盘：
 * 汇总反馈 jsonl、批量生成 manifest、bench 台账与需求门禁 fixture，
 * 输出离线单文件 dashboard.html + dashboard.json（无外链、无脚本）。
 *
 * 用法：
 *   node scripts/eval-dashboard.mjs [--feedback v8-114/feedback.jsonl] [--manifest v8-114/manifest.json]
 *     [--bench benchmarks/bench.json] [--out v8-114/dashboard.html] [--json v8-114/dashboard.json]
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { evaluateRequirements } from './lib/requirements.mjs'
import { summarizeLedger } from './feedback-ledger.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const CATEGORY_RULES = [
  ['需求覆盖', /需求|覆盖|不准确|不符|偏差|缺少|少了|缺了|漏了|口径|理解/],
  ['头部/标题', /标题|头部|背景|页签|顶栏|大字|title/i],
  ['地图/主视觉', /地图|主视觉|3D|场景|地球|影像|hero/i],
  ['布局/高度', /高度|布局|重合|间距|太矮|太高|矮|挤|压|裁切|留白|空|行高|密度|对齐|底部|第一行|最后/],
  ['组件/数据', /组件|重复|堆砌|假|数据|指标|KPI|表格|排行|图表|数字|单位|口径/i],
  ['配色/视觉', /配色|颜色|对比|偏暗|偏亮|协调|质感|视觉|阴影|描边|好看|难看/],
  ['动效/交互', /动画|动效|切换|交互|联动|筛选|卡顿|流畅|入场|离场/],
  ['其他', /./],
]

function escapeHtml(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}
function round(n, digits = 1) {
  if (!Number.isFinite(n)) return null
  const f = 10 ** digits
  return Math.round(n * f) / f
}
function avg(arr) {
  const list = (arr || []).filter(Number.isFinite)
  return list.length ? list.reduce((a, b) => a + b, 0) / list.length : null
}

export function readFeedbackJsonl(file) {
  if (!file || !fs.existsSync(file)) return []
  return fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).map(line => {
    try { return JSON.parse(line) } catch { return null }
  }).filter(Boolean)
}

function classifyEntry(entry) {
  const textParts = []
  for (const tag of Array.isArray(entry.tags) ? entry.tags : []) textParts.push(String(tag))
  if (entry.evaluation) textParts.push(String(entry.evaluation))
  if (entry.question) textParts.push(String(entry.question))
  const text = textParts.join(' ')
  const cats = []
  for (const [name, re] of CATEGORY_RULES) {
    if (name === '其他' && cats.length) continue
    if (re.test(text)) cats.push(name)
  }
  return cats.length ? cats : ['其他']
}

export function summarizeFeedback(entries = []) {
  const list = Array.isArray(entries) ? entries.slice() : []
  const ratings = list.map(e => Number(e.rating)).filter(n => Number.isFinite(n) && n > 0)
  const ratingDist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  for (const r of ratings) ratingDist[Math.min(5, Math.max(1, Math.round(r)))] += 1
  const tagCounts = new Map()
  const categoryCounts = new Map()
  const perCase = new Map()
  let withEvaluation = 0
  let withQuestion = 0
  for (const entry of list) {
    const id = String(entry.id || '')
    if (entry.evaluation && String(entry.evaluation).trim()) withEvaluation += 1
    if (entry.question && String(entry.question).trim()) withQuestion += 1
    for (const tag of Array.isArray(entry.tags) ? entry.tags : []) {
      const key = String(tag || '').trim()
      if (!key) continue
      tagCounts.set(key, (tagCounts.get(key) || 0) + 1)
    }
    const cats = classifyEntry(entry)
    for (const cat of cats) categoryCounts.set(cat, (categoryCounts.get(cat) || 0) + 1)
    if (!perCase.has(id)) perCase.set(id, { id, count: 0, ratings: [], tags: new Map() })
    const item = perCase.get(id)
    item.count += 1
    if (Number.isFinite(Number(entry.rating)) && Number(entry.rating) > 0) item.ratings.push(Number(entry.rating))
    for (const tag of Array.isArray(entry.tags) ? entry.tags : []) item.tags.set(tag, (item.tags.get(tag) || 0) + 1)
  }
  const categories = [...categoryCounts.entries()]
    .map(([name, count]) => ({ name, count, ratio: list.length ? round(count / list.length, 3) : 0 }))
    .sort((a, b) => b.count - a.count)
  const tags = [...tagCounts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
  const cases = [...perCase.values()]
    .map(item => ({
      id: item.id,
      count: item.count,
      avgRating: round(avg(item.ratings), 2),
      topTags: [...item.tags.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name, count]) => ({ name, count })),
    }))
    .sort((a, b) => b.count - a.count)
  const sorted = list.slice().sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')))
  return {
    total: list.length,
    avgRating: round(avg(ratings), 2),
    ratingCount: ratings.length,
    ratingDistribution: ratingDist,
    withEvaluation,
    withQuestion,
    tagCounts: tags,
    categoryCounts: categories,
    perCase: cases,
    recent: sorted.slice(0, 30).map(entry => ({
      at: entry.at || '', id: entry.id || '', rating: entry.rating ?? null,
      tags: Array.isArray(entry.tags) ? entry.tags : [],
      evaluation: String(entry.evaluation || '').slice(0, 500),
      question: String(entry.question || '').slice(0, 500),
      page: entry.page || '',
      categories: classifyEntry(entry),
    })),
  }
}

export function summarizeManifest(manifest) {
  const results = Array.isArray(manifest?.results) ? manifest.results : []
  const total = results.length || Number(manifest?.total) || 0
  const checkOk = results.filter(r => r.checkOk !== false).length
  const renderOk = results.filter(r => r.renderOk !== false).length
  const motionOk = results.filter(r => r.motionOk === true).length
  const warningCases = results.filter(r => Number(r.warningCount) > 0).length
  const totalWarnings = results.reduce((sum, r) => sum + (Number(r.warningCount) || 0), 0)
  const layouts = {}
  const themes = {}
  const headers = {}
  const pages = {}
  const widgets = []
  const htmlBytes = []
  const motionBytes = []
  const warnings = []
  for (const r of results) {
    const f = r.featureNotes || {}
    if (f.layoutType) layouts[f.layoutType] = (layouts[f.layoutType] || 0) + 1
    if (f.theme) themes[f.theme] = (themes[f.theme] || 0) + 1
    if (f.header) headers[f.header] = (headers[f.header] || 0) + 1
    const p = Number(f.pages) || 1
    pages[p] = (pages[p] || 0) + 1
    if (Number.isFinite(Number(f.widgets))) widgets.push(Number(f.widgets))
    if (Number.isFinite(Number(r.htmlBytes))) htmlBytes.push(Number(r.htmlBytes))
    if (Number.isFinite(Number(r.motionBytes))) motionBytes.push(Number(r.motionBytes))
    for (const w of Array.isArray(r.warnings) ? r.warnings : []) warnings.push({ id: r.id, warning: String(w) })
  }
  return {
    total,
    checkOk,
    renderOk,
    motionOk,
    passRate: total ? round((results.filter(r => r.checkOk !== false && r.renderOk !== false).length / total) * 100, 1) : 0,
    zeroWarningCases: results.filter(r => !Number(r.warningCount)).length,
    warningCases,
    totalWarnings,
    fallback: results.filter(r => r.usedFallback).length,
    multiMapCases: results.filter(r => Number(f_r_map(r)) > 1).length,
    interactionCases: results.filter(r => r.featureNotes?.interaction).length,
    deriveCases: results.filter(r => r.featureNotes?.derive).length,
    pages: Object.fromEntries(Object.entries(pages).sort((a, b) => Number(a[0]) - Number(b[0]))),
    layouts: Object.fromEntries(Object.entries(layouts).sort((a, b) => b[1] - a[1])),
    themes: Object.fromEntries(Object.entries(themes).sort((a, b) => b[1] - a[1])),
    headers: Object.fromEntries(Object.entries(headers).sort((a, b) => b[1] - a[1])),
    widgets: { min: widgets.length ? Math.min(...widgets) : 0, avg: round(avg(widgets), 1), max: widgets.length ? Math.max(...widgets) : 0 },
    bytes: {
      htmlTotal: htmlBytes.reduce((a, b) => a + b, 0),
      htmlAvg: Math.round(avg(htmlBytes) || 0),
      htmlMax: htmlBytes.length ? Math.max(...htmlBytes) : 0,
      motionTotal: motionBytes.reduce((a, b) => a + b, 0),
      motionAvg: Math.round(avg(motionBytes) || 0),
    },
    warnings: warnings.slice(0, 60),
  }
}
function f_r_map(r) { return r.featureNotes?.mapCount || 0 }

export function summarizeBench(bench) {
  const list = Array.isArray(bench?.requirements) ? bench.requirements : []
  const done = list.filter(item => item && item.summary)
  const screenScores = done.map(item => Number(item.summary.screenScore?.score ?? item.summary.score)).filter(Number.isFinite)
  const anovScores = done.map(item => Number(item.summary.anovScore?.score)).filter(Number.isFinite)
  const durations = done.map(item => Number(item.summary.durationMs)).filter(Number.isFinite)
  const tokens = done.map(item => Number(item.summary.tokens)).filter(Number.isFinite)
  const trend = done.slice().sort((a, b) => String(a.completedAt || a.createdAt || '').localeCompare(String(b.completedAt || b.createdAt || ''))).map(item => ({
    id: item.id || '',
    title: item.title || '',
    screenScore: Number(item.summary.screenScore?.score ?? item.summary.score ?? NaN),
    anovScore: Number(item.summary.anovScore?.score ?? NaN),
    durationMs: Number(item.summary.durationMs ?? NaN),
    tokens: Number(item.summary.tokens ?? NaN),
    patterns: Array.isArray(item.patterns) ? item.patterns : [],
    completedAt: item.completedAt || item.createdAt || '',
  }))
  return {
    total: list.length,
    done: done.length,
    avgScreenScore: round(avg(screenScores), 2),
    avgAnovScore: round(avg(anovScores), 2),
    avgDurationMs: Math.round(avg(durations) || 0),
    avgTokens: Math.round(avg(tokens) || 0),
    totalTokens: tokens.reduce((a, b) => a + b, 0),
    trend,
  }
}

export function evaluateRequirementFixtures(root = ROOT) {
  const out = []
  const reqDir = path.join(root, 'fixtures', 'requirements')
  if (!fs.existsSync(reqDir)) return out
  for (const name of fs.readdirSync(reqDir).filter(n => n.endsWith('.json')).sort()) {
    try {
      const req = JSON.parse(fs.readFileSync(path.join(reqDir, name), 'utf8'))
      const id = req.id || name.replace(/\.json$/, '')
      const caseId = req.caseId
        || String(req.source?.file || '').match(/cases\/([^/]+)\//)?.[1]
        || (id === 'yuanjing-r002' ? 'R002' : '')
      let spec = null
      let sourceText = null
      if (caseId) {
        const specPath = path.join(root, 'v8-114', 'cases', caseId, 'screen.json')
        const prdPath = path.join(root, 'v5-114', 'cases', caseId, 'REQUIREMENT.md')
        if (fs.existsSync(specPath) && fs.existsSync(prdPath)) {
          spec = JSON.parse(fs.readFileSync(specPath, 'utf8'))
          sourceText = fs.readFileSync(prdPath, 'utf8')
        }
      }
      if (!spec) {
        out.push({ id, caseId, title: req.title || id, total: (req.requirements || []).length, evaluated: false })
        continue
      }
      const report = evaluateRequirements(spec, req, { sourceText })
      out.push({
        id,
        caseId,
        title: req.title || id,
        evaluated: true,
        pass: report.pass,
        full: report.summary.full,
        total: report.summary.total,
        substantiveCoverageRate: report.summary.substantiveCoverageRate ?? null,
        sourceCoverageRate: report.summary.sourceCoverageRate ?? null,
        sectionsTotal: report.summary.sourceSectionsTotal ?? null,
        sourceSectionsCovered: report.summary.sourceSectionsCovered ?? null,
        sourceOutOfScope: (report.summary.sourceSectionsTotal ?? 0) - (report.summary.sourceSectionsCovered ?? 0) - (report.summary.sourceSectionsMissing?.length ?? 0),
        dataRules: report.dataRules ? { passed: report.dataRules.passed, total: report.dataRules.total } : null,
        blocking: report.blocking || [],
      })
    }
    catch (e) {
      out.push({ id: name, error: e.message, evaluated: false })
    }
  }
  return out
}

export function buildDashboardData({
  root = ROOT,
  feedbackFile = path.join(root, 'v8-114', 'feedback.jsonl'),
  manifestFile = path.join(root, 'v8-114', 'manifest.json'),
  benchFile = path.join(root, 'benchmarks', 'bench.json'),
  ledgerFile = path.join(root, 'fixtures', 'feedback-ledger.json'),
  feedbackEntries = null,
} = {}) {
  const feedback = Array.isArray(feedbackEntries) ? feedbackEntries : readFeedbackJsonl(feedbackFile)
  let manifest = null
  try { manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8')) } catch { manifest = null }
  let bench = null
  try { bench = JSON.parse(fs.readFileSync(benchFile, 'utf8')) } catch { bench = null }
  let ledgerRaw = null
  try { ledgerRaw = JSON.parse(fs.readFileSync(ledgerFile, 'utf8')) } catch { ledgerRaw = null }
  let ledger = null
  if (ledgerRaw) {
    try { ledger = summarizeLedger(ledgerRaw, feedback) } catch { ledger = null }
  }
  return {
    title: 'screen-gen 评测仪表盘',
    sources: {
      feedback: path.relative(root, feedbackFile).split(path.sep).join('/'),
      manifest: path.relative(root, manifestFile).split(path.sep).join('/'),
      bench: path.relative(root, benchFile).split(path.sep).join('/'),
      ledger: ledger ? path.relative(root, ledgerFile).split(path.sep).join('/') : '',
    },
    feedback: summarizeFeedback(feedback),
    manifest: summarizeManifest(manifest),
    bench: bench ? summarizeBench(bench) : null,
    requirementFixtures: evaluateRequirementFixtures(root),
    ledger,
  }
}

function barRows(rows, { max = 0, unit = '' } = {}) {
  if (!rows || !rows.length) return '<p class="muted">暂无数据</p>'
  const top = max || Math.max(...rows.map(r => Number(r.value) || 0), 1)
  return `<div class="bars">${rows.map(r => {
    const value = Number(r.value) || 0
    const pct = Math.max(2, Math.round(value / top * 100))
    return `<div class="bar-row"><span class="bar-label" title="${escapeHtml(r.label)}">${escapeHtml(r.label)}</span>`
      + `<span class="bar-track"><i style="width:${pct}%"></i></span>`
      + `<span class="bar-num">${escapeHtml(r.display ?? value)}${escapeHtml(unit)}</span></div>`
  }).join('')}</div>`
}

function kpiCard(label, value, sub = '') {
  return `<div class="kpi"><div class="kpi-label">${escapeHtml(label)}</div><div class="kpi-value">${escapeHtml(value)}</div>${sub ? `<div class="kpi-sub">${escapeHtml(sub)}</div>` : ''}</div>`
}

function distRows(obj) {
  return Object.entries(obj || {}).map(([label, value]) => ({ label, value, display: value }))
}

export function renderDashboardHtml(data, options = {}) {
  const fb = data.feedback || summarizeFeedback([])
  const mf = data.manifest || summarizeManifest(null)
  const bench = data.bench
  const fixtures = data.requirementFixtures || []
  const title = options.title || data.title || 'screen-gen 评测仪表盘'
  const ratingRows = [5, 4, 3, 2, 1].map(n => ({ label: `${n} 星`, value: fb.ratingDistribution?.[n] || 0, display: fb.ratingDistribution?.[n] || 0 }))
  const catRows = (fb.categoryCounts || []).map(c => ({ label: c.name, value: c.count, display: c.count }))
  const tagRows = (fb.tagCounts || []).slice(0, 12).map(t => ({ label: t.name, value: t.count, display: t.count }))
  const warnRows = mf.warnings || []
  const benchRows = (bench?.trend || []).slice(-12).reverse().map(r => (
    `<tr><td>${escapeHtml(r.id)}</td><td>${escapeHtml(r.title)}</td><td>${Number.isFinite(r.screenScore) ? r.screenScore : '—'}</td>`
    + `<td>${Number.isFinite(r.anovScore) ? r.anovScore : '—'}</td><td>${Number.isFinite(r.durationMs) ? Math.round(r.durationMs / 1000) + 's' : '—'}</td>`
    + `<td>${Number.isFinite(r.tokens) ? Math.round(r.tokens).toLocaleString('en-US') : '—'}</td><td>${escapeHtml((r.patterns || []).join(' '))}</td></tr>`
  )).join('')
  const feedbackRows = (fb.recent || []).map(row => (
    `<tr><td class="nowrap">${escapeHtml(String(row.at).replace('T', ' ').slice(0, 16))}</td><td><a href="#case-${escapeHtml(row.id)}">${escapeHtml(row.id)}</a></td>`
    + `<td>${row.rating ? `${row.rating}★` : '—'}</td><td>${escapeHtml((row.categories || []).join(' / '))}</td>`
    + `<td>${escapeHtml((row.tags || []).join('；'))}</td>`
    + `<td class="wrap">${escapeHtml([row.evaluation, row.question].filter(Boolean).join(' | ') || '—')}</td></tr>`
  )).join('')
  const ledger = data.ledger || null
  const ledgerRows = ledger?.issues?.length
    ? ledger.issues.map(issue => (
        `<tr><td class="nowrap">${escapeHtml(issue.id)}</td><td>${escapeHtml(issue.title)}</td><td>${escapeHtml(issue.category)}</td>`
        + `<td>${issue.status === 'fixed' ? '✓ 已修复' : escapeHtml(issue.status)}</td>`
        + `<td class="nowrap">${issue.feedbackCount} 条</td>`
        + `<td class="wrap">${escapeHtml(issue.rootCause)}</td>`
        + `<td class="wrap">${issue.fix.commit ? `<code>${escapeHtml(issue.fix.commit)}</code> ` : ''}${escapeHtml(issue.fix.summary)}</td>`
        + `<td class="wrap">${(issue.tests || []).map(t => escapeHtml(`${t.file} :: ${t.name}`)).join('<br/>')}</td></tr>`
      )).join('')
    : '<tr><td colspan="8" class="muted">未找到 fixtures/feedback-ledger.json</td></tr>'
  const fixtureRows = fixtures.length
    ? fixtures.map(f => {
        if (!f.evaluated) return `<tr><td>${escapeHtml(f.id)}</td><td>${escapeHtml(f.title || '')}</td><td colspan="4" class="muted">${escapeHtml(f.error || '本地 spec 不在当前环境，仅登记清单')}</td></tr>`
        const rules = f.dataRules ? `${f.dataRules.passed}/${f.dataRules.total}` : '—'
        const coverage = f.sourceCoverageRate != null
          ? `${Math.round(f.sourceCoverageRate * 100)}%（${f.sourceSectionsCovered}/${f.sectionsTotal}${f.sourceOutOfScope ? `，排除 ${f.sourceOutOfScope}` : ''}）`
          : '—'
        return `<tr><td>${escapeHtml(f.id)}</td><td>${escapeHtml(f.title)}</td><td>${f.pass ? '✓ 通过' : '✗ 未通过'}</td>`
          + `<td>${f.full}/${f.total}</td><td>${escapeHtml(coverage)}</td><td>${escapeHtml(rules)}</td></tr>`
      }).join('')
    : '<tr><td colspan="6" class="muted">未找到 fixtures/requirements/*.json</td></tr>'

  const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"/>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${escapeHtml(title)}</title>
<style>
:root{color-scheme:dark;--bg:#070b12;--panel:#0d1523;--panel2:#111c2f;--line:#23344d;--text:#e9f1fb;--muted:#8da1bc;--accent:#4fd8ff;--amber:#fbbf24;--ok:#34d399;--bad:#fb7185;--violet:#a78bfa}
*{box-sizing:border-box}
body{margin:0;background:radial-gradient(1200px 600px at 8% -10%,#142543 0,transparent 60%),radial-gradient(900px 500px at 95% 0,#1d173f 0,transparent 55%),var(--bg);color:var(--text);font:13.5px/1.55 "HarmonyOS Sans SC","PingFang SC","Microsoft YaHei",sans-serif}
header{padding:28px clamp(16px,4vw,48px) 16px;border-bottom:1px solid var(--line);display:flex;flex-wrap:wrap;align-items:flex-end;gap:12px 24px}
header h1{margin:0;font-size:26px;letter-spacing:.02em;font-weight:700}
header .sub{color:var(--muted);font-size:12px;letter-spacing:.06em}
header .sources{margin-left:auto;display:flex;gap:6px;flex-wrap:wrap}
.chip{padding:3px 9px;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,.03);color:var(--muted);font:11px/1.5 ui-monospace,SFMono-Regular,monospace}
main{padding:22px clamp(16px,4vw,48px) 64px;display:grid;gap:18px}
.kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px}
@media(max-width:1200px){.kpis{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:700px){.kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
.kpi{background:linear-gradient(160deg,var(--panel2),var(--panel));border:1px solid var(--line);border-radius:14px;padding:14px 16px}
.kpi-label{font-size:11.5px;color:var(--muted);letter-spacing:.04em}
.kpi-value{margin-top:4px;font:700 26px/1.15 ui-monospace,SFMono-Regular,monospace;color:var(--text)}
.kpi-sub{margin-top:6px;font-size:11px;color:var(--muted)}
.panel{background:linear-gradient(165deg,var(--panel2),var(--panel));border:1px solid var(--line);border-radius:16px;padding:16px 18px}
.panel h2{margin:0 0 12px;font-size:15px;letter-spacing:.03em;display:flex;align-items:center;gap:8px}
.panel h2 small{font-size:11px;color:var(--muted);font-weight:400;letter-spacing:.02em}
.cols{display:grid;grid-template-columns:1.1fr 1fr;gap:18px}
@media(max-width:980px){.cols{grid-template-columns:1fr}}
.bars{display:grid;gap:8px}
.bar-row{display:grid;grid-template-columns:minmax(90px,170px) 1fr auto;gap:10px;align-items:center}
.bar-label{font-size:12px;color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bar-track{height:8px;border-radius:999px;background:rgba(255,255,255,.06);overflow:hidden}
.bar-track i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,var(--accent),var(--violet))}
.bar-num{font:12px ui-monospace,SFMono-Regular,monospace;color:var(--muted);min-width:32px;text-align:right}
table{width:100%;border-collapse:collapse;font-size:12px}
th,td{padding:7px 8px;border-bottom:1px solid rgba(255,255,255,.06);text-align:left;vertical-align:top}
th{color:var(--muted);font-weight:500;font-size:11px;letter-spacing:.03em;white-space:nowrap}
td{color:var(--text)}
td.muted,.muted{color:var(--muted)}
td.nowrap{white-space:nowrap}
td.wrap{min-width:220px;max-width:420px;line-height:1.45;word-break:break-word}
a{color:var(--accent);text-decoration:none}
.tag{display:inline-block;padding:1px 7px;margin:0 4px 3px 0;border-radius:999px;border:1px solid var(--line);font-size:11px;color:var(--muted)}
.warn-line{font-size:12px;color:var(--muted);padding:5px 0;border-bottom:1px dashed rgba(255,255,255,.07);display:flex;gap:8px}
.warn-line b{color:var(--text);font-weight:600;white-space:nowrap}
footer{padding:18px clamp(16px,4vw,48px);color:var(--muted);font-size:11px;border-top:1px solid var(--line)}
</style></head>
<body>
<header>
  <div><h1>${escapeHtml(title)}</h1><div class="sub">FEEDBACK LEDGER · REQUIREMENT COVERAGE · QUALITY &amp; PERFORMANCE</div></div>
  <div class="sources"><span class="chip">feedback ${escapeHtml(data.sources?.feedback || '')}</span><span class="chip">manifest ${escapeHtml(data.sources?.manifest || '')}</span><span class="chip">${bench ? `bench ${escapeHtml(data.sources?.bench || '')}` : 'bench 未发现'}</span></div>
</header>
<main>
  <section class="kpis">
    ${kpiCard('案例通过率', `${mf.passRate ?? 0}%`, `check ${mf.checkOk}/${mf.total} · render ${mf.renderOk}/${mf.total} · 动画 ${mf.motionOk}/${mf.total}`)}
    ${kpiCard('0 告警案例', `${mf.zeroWarningCases}/${mf.total}`, `告警合计 ${mf.totalWarnings} · 兜底 ${mf.fallback} · 多地图 ${mf.multiMapCases}`)}
    ${kpiCard('反馈条数', fb.total, `平均评分 ${fb.avgRating ?? '—'} / 5 · 评价 ${fb.withEvaluation} · 提问 ${fb.withQuestion}`)}
    ${kpiCard('需求门禁通过', `${fixtures.filter(f => f.evaluated && f.pass).length}/${fixtures.filter(f => f.evaluated).length}`, fixtures.filter(f => f.evaluated).length ? `fixtures · must ${fixtures.filter(f => f.evaluated).reduce((a, f) => a + f.full, 0)}/${fixtures.filter(f => f.evaluated).reduce((a, f) => a + f.total, 0)} · 源章节 ${fixtures.filter(f => f.evaluated).reduce((a, f) => a + (f.sourceSectionsCovered || 0), 0)}/${fixtures.filter(f => f.evaluated).reduce((a, f) => a + (f.sectionsTotal || 0), 0)}` : 'fixture 待评估')}
    ${kpiCard('Bench 屏幕分', bench?.avgScreenScore ?? '—', bench ? `Anov ${bench.avgAnovScore ?? '—'} · ${bench.done}/${bench.total} 条` : '无台账')}
    ${kpiCard('平均产物体积', `${(mf.bytes?.htmlAvg || 0).toFixed ? Math.round((mf.bytes?.htmlAvg || 0) / 1024) : 0} KB`, `最大 ${Math.round((mf.bytes?.htmlMax || 0) / 1024)} KB · 动画版均 ${Math.round((mf.bytes?.motionAvg || 0) / 1024)} KB`)}
  </section>

  <div class="cols">
    <section class="panel">
      <h2>反馈问题分类 <small>按标签 / 评价 / 提问自动归类（每条每次分类计一次）</small></h2>
      ${barRows(catRows)}
      <h2 style="margin-top:18px">评分分布 <small>${fb.ratingCount} 条带评分反馈</small></h2>
      ${barRows(ratingRows)}
    </section>
    <section class="panel">
      <h2>高频问题选项 <small>Top ${tagRows.length}</small></h2>
      ${barRows(tagRows)}
      <h2 style="margin-top:18px">批量生成结构 <small>${mf.total} 案例</small></h2>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
        <div><div class="muted" style="font-size:11px;margin-bottom:6px">布局分布</div>${barRows(distRows(mf.layouts))}</div>
        <div><div class="muted" style="font-size:11px;margin-bottom:6px">页数分布</div>${barRows(distRows(mf.pages))}</div>
      </div>
      <div style="margin-top:12px"><div class="muted" style="font-size:11px;margin-bottom:6px">主题分布（Top 8）</div>${barRows(distRows(Object.fromEntries(Object.entries(mf.themes || {}).slice(0, 8))))}</div>
    </section>
  </div>

  <section class="panel">
    <h2>反馈闭环台账 <small>${ledger ? `${ledger.total} 个 issue · 已修复 ${ledger.fixed} · 文字反馈覆盖 ${ledger.matchedFeedback}/${ledger.textFeedback}（${Math.round(ledger.coverageRate * 100)}%）· 全部反馈已处置 ${ledger.disposedFeedback ?? ledger.matchedFeedback}/${ledger.totalFeedback ?? ledger.textFeedback}${ledger.ratingOnlyFeedback ? `（无文字评分 ${ledger.ratingOnlyFeedback} 条）` : ''}` : '未登记'}</small></h2>
    <table><thead><tr><th>Issue</th><th>问题</th><th>分类</th><th>状态</th><th>命中反馈</th><th>根因</th><th>修复</th><th>回归测试</th></tr></thead><tbody>${ledgerRows}</tbody></table>
  </section>

  <section class="panel">
    <h2>需求门禁 fixture <small>章节覆盖 / must 覆盖 / 数据规则</small></h2>
    <table><thead><tr><th>ID</th><th>标题</th><th>判定</th><th>需求覆盖</th><th>章节覆盖</th><th>数据规则</th></tr></thead><tbody>${fixtureRows}</tbody></table>
  </section>

  <div class="cols">
    <section class="panel">
      <h2>反馈明细 <small>最近 ${(fb.recent || []).length} 条</small></h2>
      <table><thead><tr><th>时间</th><th>案例</th><th>评分</th><th>问题分类</th><th>选项</th><th>评价 / 提问</th></tr></thead><tbody>${feedbackRows || '<tr><td colspan="6" class="muted">暂无反馈</td></tr>'}</tbody></table>
    </section>
    <section class="panel">
      <h2>质量告警 <small>累计 ${mf.totalWarnings} 条，展示前 ${warnRows.length} 条</small></h2>
      ${warnRows.length ? warnRows.map(w => `<div class="warn-line"><b>${escapeHtml(w.id)}</b><span>${escapeHtml(w.warning)}</span></div>`).join('') : '<p class="muted">无告警</p>'}
      <h2 style="margin-top:18px">反馈案例 Top <small>按反馈次数</small></h2>
      ${barRows((fb.perCase || []).slice(0, 10).map(c => ({ label: c.id, value: c.count, display: `${c.count} 条${c.avgRating ? ` · ${c.avgRating}★` : ''}` })))}
    </section>
  </div>

  ${bench ? `<section class="panel">
    <h2>评分与耗时趋势 <small>${bench.done}/${bench.total} 条 · 平均耗时 ${Math.round((bench.avgDurationMs || 0) / 1000)}s · 平均 token ${bench.avgTokens || 0}</small></h2>
    <table><thead><tr><th>需求</th><th>标题</th><th>Screen 分</th><th>Anov 分</th><th>耗时</th><th>Tokens</th><th>模式</th></tr></thead><tbody>${benchRows || '<tr><td colspan="7" class="muted">暂无 bench 记录</td></tr>'}</tbody></table>
  </section>` : ''}
</main>
<footer>由 scripts/eval-dashboard.mjs 离线生成 · 无外部请求 · 数据来源：feedback.jsonl / manifest.json / bench.json / fixtures/requirements / fixtures/feedback-ledger.json</footer>
</body></html>
`
  return html
}

function parseArgs(argv) {
  const opts = {
    root: ROOT,
    feedback: null,
    manifest: null,
    bench: null,
    out: null,
    json: null,
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--root') opts.root = path.resolve(argv[++i])
    else if (arg === '--feedback') opts.feedback = path.resolve(argv[++i])
    else if (arg === '--manifest') opts.manifest = path.resolve(argv[++i])
    else if (arg === '--bench') opts.bench = path.resolve(argv[++i])
    else if (arg === '--out') opts.out = path.resolve(argv[++i])
    else if (arg === '--json') {
      const next = argv[i + 1]
      if (next && !next.startsWith('--')) { opts.json = path.resolve(next); i += 1 }
      else opts.json = true
    }
  }
  return opts
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  const root = opts.root
  const feedbackFile = opts.feedback || path.join(root, 'v8-114', 'feedback.jsonl')
  const manifestFile = opts.manifest || path.join(root, 'v8-114', 'manifest.json')
  const benchFile = opts.bench || path.join(root, 'benchmarks', 'bench.json')
  const data = buildDashboardData({ root, feedbackFile, manifestFile, benchFile })
  const outFile = opts.out || path.join(root, 'v8-114', 'dashboard.html')
  const html = renderDashboardHtml(data)
  fs.mkdirSync(path.dirname(outFile), { recursive: true })
  fs.writeFileSync(outFile, html, 'utf8')
  let jsonOut = opts.json
  if (jsonOut === true) jsonOut = outFile.replace(/\.html$/, '.json')
  if (jsonOut) {
    const target = typeof jsonOut === 'string' ? jsonOut : path.join(path.dirname(outFile), 'dashboard.json')
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, `${JSON.stringify(data, null, 2)}\n`)
  }
  console.log(`✓ 评测仪表盘：${outFile}`)
  console.log(`  · 反馈 ${data.feedback.total} 条 · 平均 ${data.feedback.avgRating ?? '—'} 分 · 案例 ${data.manifest.total}（通过 ${data.manifest.passRate}%）`)
  if (data.bench) console.log(`  · Bench ${data.bench.done}/${data.bench.total} · 屏幕均分 ${data.bench.avgScreenScore ?? '—'} · Anov ${data.bench.avgAnovScore ?? '—'}`)
  if (data.ledger) console.log(`  · 反馈台账 ${data.ledger.total} 个 issue · 已修复 ${data.ledger.fixed} · 文字反馈覆盖 ${data.ledger.matchedFeedback}/${data.ledger.textFeedback} · 全部反馈已处置 ${data.ledger.disposedFeedback ?? data.ledger.matchedFeedback}/${data.ledger.totalFeedback ?? data.ledger.textFeedback}`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
