/**
 * 100 需求验证台账：数据模型、路径、会话 token 统计。
 *
 * 目录结构：
 *   benchmarks/bench.json                 需求清单与汇总（唯一入口）
 *   benchmarks/projects/<id>/requirement.md
 *   benchmarks/projects/<id>/meta.json    运行元数据（时间、token、模型、commit）
 *   benchmarks/projects/<id>/screen.json
 *   benchmarks/projects/<id>/dist/        生成产物（本地，默认不进 git）
 *   benchmarks/projects/<id>/screenshot.png
 *   benchmarks/projects/<id>/thumb.png
 *   benchmarks/projects/<id>/score/       evidence.json / gate.json / report.md
 */

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { flattenWidgets } from './layout.mjs'
import { TITLE_BAR_STYLES, resolveTheme } from './themes.mjs'

export const BENCH_VERSION = '1.0'

export function defaultBench() {
  return {
    version: BENCH_VERSION,
    title: 'Screen-Gen 100 需求验证',
    target: 100,
    profile: 'default',
    createdAt: new Date().toISOString(),
    requirements: [],
  }
}

export function benchPaths(root) {
  return {
    root,
    manifest: path.join(root, 'bench.json'),
    projects: path.join(root, 'projects'),
    site: path.join(root, 'index.html'),
  }
}

export function loadBench(root) {
  const { manifest } = benchPaths(root)
  if (!fs.existsSync(manifest)) return defaultBench()
  try {
    const data = JSON.parse(fs.readFileSync(manifest, 'utf8'))
    if (!Array.isArray(data.requirements)) data.requirements = []
    if (!Number.isFinite(Number(data.target))) data.target = 100
    return data
  }
  catch (e) {
    throw new Error(`bench.json 解析失败：${e.message}`)
  }
}

export function saveBench(root, bench) {
  const { manifest } = benchPaths(root)
  fs.mkdirSync(root, { recursive: true })
  fs.writeFileSync(manifest, `${JSON.stringify(bench, null, 2)}\n`, 'utf8')
}

export function projectSlug(id) {
  return String(id).trim().toLowerCase().replace(/[^\w.-]+/g, '-')
}

export function projectDir(root, id) {
  return path.join(benchPaths(root).projects, projectSlug(id))
}

export function findRequirement(bench, id) {
  const key = String(id).toLowerCase()
  return bench.requirements.find(item => String(item.id).toLowerCase() === key) || null
}

export function requireRequirement(bench, id) {
  const hit = findRequirement(bench, id)
  if (!hit) throw new Error(`需求 ${id} 不存在，请先运行 bench add --id ${id} --title "..."`)
  return hit
}

export function addRequirement(bench, input) {
  if (!input.id) throw new Error('缺少 --id')
  if (!input.title) throw new Error('缺少 --title')
  if (findRequirement(bench, input.id)) throw new Error(`需求 ${input.id} 已存在`)
  const item = {
    id: String(input.id),
    title: String(input.title),
    industry: input.industry ? String(input.industry) : '',
    tags: Array.isArray(input.tags) ? input.tags : [],
    patterns: Array.isArray(input.patterns) ? input.patterns : [],
    status: 'pending',
    project: projectSlug(input.id),
    createdAt: new Date().toISOString(),
    summary: null,
  }
  bench.requirements.push(item)
  return item
}

export function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  }
  catch {
    return null
  }
}

/** 当前 repo 对应的 Claude Code 会话目录：/Users/a/b → -Users-a-b */
export function claudeProjectDir(cwd = process.cwd()) {
  const encoded = cwd.replace(/[^a-zA-Z0-9]/g, '-')
  return path.join(os.homedir(), '.claude', 'projects', encoded)
}

export function latestSessionFile(cwd = process.cwd()) {
  const dir = claudeProjectDir(cwd)
  if (!fs.existsSync(dir)) return null
  const files = fs.readdirSync(dir)
    .filter(name => name.endsWith('.jsonl'))
    .map(name => path.join(dir, name))
  if (!files.length) return null
  files.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)
  return files[0]
}

/** 从 byteOffset 开始读 JSONL；会话日志可能很大，不整文件读。 */
export function readFrom(file, byteOffset = 0) {
  const stat = fs.statSync(file)
  if (stat.size <= byteOffset) return ''
  const fd = fs.openSync(file, 'r')
  try {
    const buffer = Buffer.alloc(stat.size - byteOffset)
    fs.readSync(fd, buffer, 0, buffer.length, byteOffset)
    return buffer.toString('utf8')
  }
  finally {
    fs.closeSync(fd)
  }
}

export function emptyUsage() {
  return {
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheCreate: 0,
    total: 0,
    turns: 0,
    models: [],
  }
}

/**
 * 统计会话日志里的 assistant usage。同一 message.id 会因多个内容块重复出现，按 id 去重。
 * @param {string} text JSONL 文本
 * @param {{ since?: string, until?: string }} options ISO 时间过滤
 */
export function parseUsage(text, options = {}) {
  const since = options.since ? Date.parse(options.since) : null
  const until = options.until ? Date.parse(options.until) : null
  const seen = new Set()
  const usage = emptyUsage()
  const models = new Set()
  for (const line of String(text || '').split('\n')) {
    if (!line.trim()) continue
    let entry
    try {
      entry = JSON.parse(line)
    }
    catch {
      continue
    }
    if (entry.type !== 'assistant') continue
    const message = entry.message
    if (!message || !message.usage) continue
    const id = message.id || entry.uuid
    if (!id || seen.has(id)) continue
    const at = entry.timestamp ? Date.parse(entry.timestamp) : null
    if (since !== null && at !== null && at < since) continue
    if (until !== null && at !== null && at > until) continue
    seen.add(id)
    const item = message.usage
    usage.input += Number(item.input_tokens) || 0
    usage.output += Number(item.output_tokens) || 0
    usage.cacheRead += Number(item.cache_read_input_tokens) || 0
    usage.cacheCreate += Number(item.cache_creation_input_tokens) || 0
    if (message.model) models.add(message.model)
  }
  usage.total = usage.input + usage.output + usage.cacheRead + usage.cacheCreate
  usage.turns = seen.size
  usage.models = [...models]
  return usage
}

export function usageFromMeta(meta, now = new Date().toISOString()) {
  if (!meta?.startedAt) return null
  let usage = null
  if (meta.startSession && fs.existsSync(meta.startSession)) {
    usage = parseUsage(readFrom(meta.startSession, Number(meta.startOffset) || 0), {
      since: meta.startedAt,
      until: now,
    })
  }
  // 会话被 compact / 换文件时，startSession 不再增长：退回到最新会话按 startedAt 过滤
  if (!usage || usage.turns === 0) {
    const latest = latestSessionFile()
    if (latest && latest !== meta.startSession) {
      const fallback = parseUsage(readFrom(latest, 0), { since: meta.startedAt, until: now })
      if (fallback.turns > 0) usage = fallback
    }
  }
  return usage
}

/** 按 H/L/K/S 模式聚合：样本数、平均分、平均耗时/token。 */
export function summarizePatterns(entries) {
  const map = new Map()
  for (const entry of entries) {
    for (const pattern of entry.patterns || []) {
      if (!pattern) continue
      if (!map.has(pattern)) map.set(pattern, { pattern, count: 0, scores: [], durations: [], tokens: [] })
      const bucket = map.get(pattern)
      bucket.count += 1
      if (Number.isFinite(entry.score)) bucket.scores.push(entry.score)
      if (Number.isFinite(entry.durationMs)) bucket.durations.push(entry.durationMs)
      if (Number.isFinite(entry.tokens)) bucket.tokens.push(entry.tokens)
    }
  }
  const avg = values => (values.length ? Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10 : null)
  return [...map.values()]
    .map(item => ({
      pattern: item.pattern,
      count: item.count,
      avgScore: avg(item.scores),
      avgDurationMs: avg(item.durations),
      avgTokens: avg(item.tokens),
    }))
    .sort((a, b) => b.count - a.count || String(a.pattern).localeCompare(String(b.pattern)))
}

export const PROBE_CODES = ['SC-CLIP', 'SC-OVERLAY', 'SC-BLANK-PANEL', 'SC-CONTRAST', 'SC-NO-CONTAINER']

/** 分布统计：中位数 / P90 / 最大值 / 平均（空列表返回 null） */
export function distribution(values) {
  const list = values.map(Number).filter(Number.isFinite).sort((a, b) => a - b)
  if (!list.length) return { median: null, p90: null, max: null, avg: null, count: 0 }
  const at = q => list[Math.min(list.length - 1, Math.max(0, Math.ceil(q * list.length) - 1))]
  return {
    median: at(0.5),
    p90: at(0.9),
    max: list[list.length - 1],
    avg: Math.round((list.reduce((sum, value) => sum + value, 0) / list.length) * 10) / 10,
    count: list.length,
  }
}

export function specMetrics(specText) {
  let spec = null
  try { spec = JSON.parse(specText) } catch { /* ignore */ }
  if (!spec || typeof spec !== 'object') return { themeId: '', themeLabel: '', themeFamily: '', titleStyle: '', pages: 1, components: 0 }
  let theme = null
  try { theme = resolveTheme(spec.theme) } catch { theme = resolveTheme('deep-space') }
  const pageAxis = spec.state?.axes?.page
  const pages = Array.isArray(pageAxis?.options) && pageAxis.options.length > 1 ? pageAxis.options.length : 1
  const headerStyle = spec.header && spec.header.style && spec.header.style !== 'auto' ? spec.header.style : null
  const titleStyle = headerStyle
    || (TITLE_BAR_STYLES.includes(spec.titleStyle) ? spec.titleStyle : null)
    || theme.titleBar
    || ''
  let components = 0
  try {
    components = flattenWidgets(spec.layout).length
    if (pages > 1) {
      for (const option of pageAxis.options) {
        if (option && option.layout) components = Math.max(components, flattenWidgets(option.layout).length)
      }
    }
  }
  catch { /* 状态页布局可能不存在 */ }
  return {
    themeId: theme.id,
    themeLabel: theme.label,
    themeFamily: theme.family || (theme.mode === 'light' ? 'light-editorial' : 'dark-command'),
    titleStyle,
    pages,
    components,
  }
}

export function summarizeProbes(entries) {
  return PROBE_CODES.map(code => {
    const matched = entries.filter(entry => {
      const detected = entry.probe?.detected || []
      return detected.includes(code)
    })
    return {
      code,
      count: matched.length,
      rate: entries.length ? Math.round((matched.length / entries.length) * 1000) / 10 : 0,
      top: matched.slice(0, 8).map(entry => ({ id: entry.id, title: entry.title })),
    }
  })
}

export function summarizeBench(bench) {
  const total = bench.requirements.length
  const done = bench.requirements.filter(item => item.status === 'done').length
  const scored = bench.requirements.filter(item => Number.isFinite(item.summary?.score))
  const anovScored = bench.requirements.filter(item => Number.isFinite(item.summary?.anovScore?.score))
  const withMetrics = bench.requirements.filter(item => item.summary && !item.summary.sample)
  const avg = values => (values.length
    ? Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10
    : null)
  const pass = scored.filter(item => item.summary?.decision === 'pass').length
  const tokensStats = distribution(withMetrics.map(item => item.summary.tokens))
  const durationStats = distribution(withMetrics.map(item => item.summary.durationMs))
  const costValues = withMetrics
    .map(item => item.summary.costUsd ?? item.summary.tokenDetail?.costUsd ?? item.summary.tokensDetail?.costUsd)
    .filter(Number.isFinite)
  const totalCostUsd = costValues.length ? Math.round(costValues.reduce((sum, value) => sum + value, 0) * 10000) / 10000 : null
  const anovModes = { heuristic: 0, agent: 0, other: 0 }
  for (const item of bench.requirements) {
    if (!item.summary?.anovScore) continue
    const mode = item.summary.anovScore.mode || 'heuristic'
    if (mode === 'heuristic' || mode === 'agent') anovModes[mode] += 1
    else anovModes.other += 1
  }
  const timestamps = bench.requirements
    .map(item => ({
      start: Date.parse(item.startedAt || item.createdAt || ''),
      end: Date.parse(item.completedAt || item.summary?.finishedAt || ''),
    }))
    .filter(item => Number.isFinite(item.start) && Number.isFinite(item.end) && item.end >= item.start)
  const wallClockMs = timestamps.length
    ? Math.max(...timestamps.map(item => item.end)) - Math.min(...timestamps.map(item => item.start))
    : null
  const pageCases = withMetrics.filter(item => (Number(item.summary.pages) || 1) > 1)
  const multiPageCaptured = pageCases.filter(item => Number(item.summary.pageScreenshots) >= Number(item.summary.pages)).length
  return {
    target: bench.target,
    registered: total,
    done,
    pending: bench.requirements.filter(item => item.status !== 'done').length,
    scored: scored.length,
    avgScore: avg(scored.map(item => item.summary.score)),
    anovScored: anovScored.length,
    avgAnovScore: avg(anovScored.map(item => item.summary.anovScore.score)),
    anovModes,
    passRate: scored.length ? Math.round((pass / scored.length) * 1000) / 10 : null,
    blocking: bench.requirements.filter(item => (item.summary?.blockingCodes || []).length).length,
    avgDurationMs: avg(withMetrics.map(item => item.summary.durationMs).filter(Number.isFinite)),
    avgTokens: avg(withMetrics.map(item => item.summary.tokens).filter(Number.isFinite)),
    totalTokens: withMetrics.reduce((sum, item) => sum + (Number(item.summary.tokens) || 0), 0),
    totalDurationMs: withMetrics.reduce((sum, item) => sum + (Number(item.summary.durationMs) || 0), 0),
    medianTokens: tokensStats.median,
    p90Tokens: tokensStats.p90,
    maxTokens: tokensStats.max,
    medianDurationMs: durationStats.median,
    p90DurationMs: durationStats.p90,
    maxDurationMs: durationStats.max,
    totalCostUsd,
    avgCostUsd: costValues.length ? Math.round((totalCostUsd / costValues.length) * 10000) / 10000 : null,
    costCases: costValues.length,
    wallClockMs,
    repairCases: withMetrics.filter(item => Number(item.summary.repairRounds) > 0 || Number(item.summary.repair) > 0).length,
    warningCases: withMetrics.filter(item => Number(item.summary.warningCount) > 0).length,
    multiPageCases: pageCases.length,
    multiPageCaptured,
  }
}

/** 给页面用：读取每条需求的项目文件与评分。 */
function normalizeProbe(probeJson, gate, meta) {
  if (probeJson && probeJson.summary) {
    const detected = probeJson.summary.detectedChecks || []
    return {
      source: 'probe.json',
      detected,
      p0: probeJson.p0 || [],
      candidateCodes: probeJson.candidateCodes || probeJson.summary.candidateCodes || [],
      mode: probeJson.input?.mode || null,
    }
  }
  if (meta?.visual) {
    return {
      source: 'meta.visual',
      detected: meta.visual.detected || [],
      p0: meta.visual.p0 || [],
      candidateCodes: meta.visual.candidateCodes || [],
      mode: meta.visual.mode || null,
    }
  }
  const gateProbe = gate?.receipt?.screenshotProbe
  if (gateProbe) {
    return {
      source: 'gate.json',
      detected: gateProbe.detectedChecks || [],
      p0: [],
      candidateCodes: gateProbe.candidateCodes || [],
      mode: null,
    }
  }
  return null
}

export function collectEntries(root, bench) {
  return bench.requirements.map(item => {
    const dir = projectDir(root, item.id)
    const meta = readJson(path.join(dir, 'meta.json')) || {}
    const gate = readJson(path.join(dir, 'score', 'gate.json')) || null
    const anovSummary = readJson(path.join(dir, 'score-anov', 'summary.json')) || null
    const anovReport = readJson(path.join(dir, 'score-anov', 'evaluation-report.json')) || null
    const revision = readJson(path.join(dir, 'revision', 'revision.json')) || null
    const probeJson = readJson(path.join(dir, 'probe.json'))
    const readText = (file, limit = 240_000) => {
      try {
        return fs.readFileSync(path.join(dir, file), 'utf8').slice(0, limit)
      }
      catch {
        return ''
      }
    }
    const requirementText = readText('requirement.md', 20_000)
    const specText = readText('screen.json')
    const reportText = readText('score/report.md', 40_000)
    const scoreInputText = readText('score/scores.json', 20_000)
    const gateText = readText('score/gate.json', 80_000)
    const anovReportText = readText('score-anov/evaluation-report.json', 200_000)
    const metaText = readText('meta.json', 20_000)
    const revisionText = readText('revision/revision.json', 20_000)
    const rel = (...parts) => path.posix.join('projects', item.project, ...parts)
    const score = gate?.score ?? item.summary?.score ?? null
    const anov = anovSummary || anovReport
    const anovScore = anov?.score?.total ?? item.summary?.anovScore?.score ?? null
    const spec = specMetrics(specText)
    const pageAxis = (() => { try { return JSON.parse(specText)?.state?.axes?.page } catch { return null } })()
    const pageOptions = Array.isArray(pageAxis?.options) ? pageAxis.options : []
    const pageShots = fs.existsSync(dir)
      ? fs.readdirSync(dir)
        .map(name => name.match(/^screenshot-p(\d+)\.png$/))
        .filter(Boolean)
        .map(match => ({
          page: Number(match[1]),
          file: rel(`screenshot-p${match[1]}.png`),
          label: pageOptions[Number(match[1]) - 1]?.label || pageOptions[Number(match[1]) - 1]?.value || `第 ${match[1]} 页`,
        }))
        .sort((a, b) => a.page - b.page)
      : []
    const probe = normalizeProbe(probeJson, gate, meta)
    const warnings = Array.isArray(meta.warnings) && meta.warnings.length
      ? meta.warnings
      : (meta.check?.warnings || item.summary?.warnings || [])
    const tokenDetail = meta.tokens || null
    const costUsd = tokenDetail?.costUsd ?? meta.costUsd ?? item.summary?.costUsd ?? null
    const attempts = Array.isArray(meta.attempts) ? meta.attempts.length : (item.summary?.attempts ?? null)
    const repair = meta.repair || item.summary?.repair || null
    const repairRounds = Array.isArray(repair?.rounds) ? repair.rounds.length : (Number(item.summary?.repairRounds) || 0)
    return {
      id: item.id,
      title: item.title,
      industry: item.industry || '',
      tags: item.tags || [],
      patterns: item.patterns || meta.patterns || [],
      status: item.status || 'pending',
      createdAt: item.createdAt || null,
      completedAt: item.completedAt || meta.finishedAt || null,
      score: Number.isFinite(Number(score)) ? Number(score) : null,
      grade: gate?.grade || item.summary?.grade || '',
      decision: gate?.decision || item.summary?.decision || '',
      blockingCodes: gate?.blockingCodes || item.summary?.blockingCodes || [],
      reasons: gate?.reasons || [],
      repairInstructions: gate?.repairInstructions || [],
      anovScore: Number.isFinite(Number(anovScore)) ? Number(anovScore) : null,
      anovGrade: anov?.score?.grade || item.summary?.anovScore?.grade || '',
      anovCoverage: anov?.score?.assessment_coverage_percent ?? item.summary?.anovScore?.coverage ?? null,
      anovMode: anov?.score?.score_mode || item.summary?.anovScore?.mode || '',
      anovDimensions: anov?.dimensions || [],
      anovRecommendations: anov?.recommendations || [],
      anovReportText,
      anovEvaluatedAt: anov?.evaluatedAt || anov?.evaluation?.finished_at || null,
      scoreInputText,
      revision,
      revisionText,
      durationMs: meta.durationMs ?? item.summary?.durationMs ?? null,
      tokens: meta.tokens?.total ?? item.summary?.tokens ?? null,
      tokenDetail,
      costUsd: Number.isFinite(Number(costUsd)) ? Number(costUsd) : null,
      attempts,
      repair,
      repairRounds,
      warnings,
      warningCount: warnings.length,
      probe,
      theme: spec.themeId,
      themeLabel: spec.themeLabel,
      themeFamily: spec.themeFamily,
      titleStyle: spec.titleStyle,
      pages: spec.pages,
      pageShots,
      components: spec.components,
      model: meta.model || (meta.tokens?.models || []).join(', '),
      commit: meta.commit || '',
      renderMs: meta.renderMs ?? null,
      sample: !!(item.summary?.sample || meta.sample),
      artifacts: meta.artifacts || {},
      skill: meta.skill || null,
      sealedAt: meta.sealedAt || null,
      requirementText,
      specText,
      reportText,
      gateText,
      metaText,
      files: {
        requirement: rel('requirement.md'),
        meta: rel('meta.json'),
        spec: rel('screen.json'),
        dist: rel('dist', 'index.html'),
        probe: rel('probe.json'),
        screenshot: rel('screenshot.png'),
        thumb: rel('thumb.png'),
        ...Object.fromEntries(pageShots.map(shot => [`screenshotP${shot.page}`, shot.file])),
        gate: rel('score', 'gate.json'),
        report: rel('score', 'report.md'),
        scoreInput: rel('score', 'scores.json'),
        anovReport: rel('score-anov', 'evaluation-report.json'),
        anovHtml: rel('score-anov', 'evaluation-report.html'),
        anovSummary: rel('score-anov', 'summary.json'),
        revision: rel('revision', 'revision.json'),
      },
    }
  })
}

export function gitCommit(cwd = process.cwd()) {
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd, encoding: 'utf8' }).trim()
  }
  catch {
    return ''
  }
}
