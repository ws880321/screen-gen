#!/usr/bin/env node
/**
 * screen-gen v7 生成 worker：每个案例一个独立 Claude Code 会话。
 *
 *   node benchmarks/lib/worker.mjs --root v7-114 --worker A [--only id1,id2] [--force]
 *        [--attempts 3] [--timeout-ms 1200000] [--token-budget N] [--time-budget-ms N]
 *        [--repair 1] [--no-repair] [--dry-run]
 *
 * v7 门禁：
 *   - 成功条件 check.ok && warnings.length === 0 && render.ok
 *   - 单案生成后立即截图 + 轻量视觉探针（SC-P0）
 *   - 未通过（warning / render 失败 / P0）自动回传 repair，最多 1 轮，repair 单独记入 meta.repair
 *   - 单案 token / 时间预算；超出即收口并标记 failed
 */

import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { takeScreenshot } from '../../scripts/verify.mjs'
import { probeFile } from '../../scripts/lib/probe.mjs'
import {
  WORKER_DEFAULTS,
  budgetReasons,
  buildRepairPrompt,
  emptyUsage,
  evaluateCase,
  mergeUsage,
  usageOf,
} from './worker-core.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, '../..')
const argv = process.argv.slice(2)
const arg = name => {
  const i = argv.indexOf(name)
  return i >= 0 ? argv[i + 1] : null
}
const hasFlag = name => argv.includes(name)

const runRootArg = arg('--root')
if (!runRootArg) {
  console.error('用法：node benchmarks/lib/worker.mjs --root <runDir> --worker A [--only ids] [--force] [--token-budget N] [--time-budget-ms N]')
  process.exit(2)
}
const ROOT = path.resolve(runRootArg)
const CASES = path.join(ROOT, 'cases')
const worker = arg('--worker') || 'A'
const only = arg('--only') ? new Set(arg('--only').split(',').filter(Boolean)) : null
const force = hasFlag('--force')
const dryRun = hasFlag('--dry-run')
const maxAttempts = Math.max(1, Math.min(4, Number(arg('--attempts')) || WORKER_DEFAULTS.maxAttempts))
const timeoutMs = Math.max(60_000, Number(arg('--timeout-ms')) || WORKER_DEFAULTS.timeoutMs)
const maxRepairRounds = hasFlag('--no-repair') ? 0 : Math.max(0, Math.min(2, Number(arg('--repair') ?? WORKER_DEFAULTS.maxRepairRounds)))
const budget = {
  tokenBudget: Number.isFinite(Number(arg('--token-budget'))) && Number(arg('--token-budget')) > 0 ? Number(arg('--token-budget')) : WORKER_DEFAULTS.tokenBudget,
  timeBudgetMs: Number.isFinite(Number(arg('--time-budget-ms'))) && Number(arg('--time-budget-ms')) > 0 ? Number(arg('--time-budget-ms')) : WORKER_DEFAULTS.timeBudgetMs,
}
const visualQa = !hasFlag('--no-visual-qa')

const batchesFile = path.join(ROOT, 'batches.json')
const batches = fs.existsSync(batchesFile) ? readJson(batchesFile, { batches: [] }) : { batches: [] }
const batchIds = (batches.batches.find(item => item.name === worker) || { ids: [] }).ids
const ids = (batchIds.length ? batchIds : fs.existsSync(CASES) ? fs.readdirSync(CASES).filter(name => fs.statSync(path.join(CASES, name)).isDirectory()).sort() : [])
  .filter(id => !only || only.has(id))

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) }
  catch { return fallback }
}

function writeJson(file, value) {
  const tmp = `${file}.tmp`
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
  fs.renameSync(tmp, file)
}

function parseResult(stdout) {
  const lines = String(stdout || '').split('\n')
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i].trim()
    if (!line.startsWith('{') || !line.includes('"usage"')) continue
    try { return JSON.parse(line) }
    catch { /* keep looking */ }
  }
  return null
}

function run(cmd, args, options = {}) {
  const started = Date.now()
  const out = spawnSync(cmd, args, {
    cwd: REPO,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    timeout: options.timeout || 120_000,
    ...options,
  })
  return { ...out, wallMs: Date.now() - started }
}

function promptFor(id, attempt, previousError) {
  const retry = attempt > 1
    ? `\n这是第 ${attempt} 次尝试。上次失败原因：\n${String(previousError || '').slice(0, 4000)}\n请先修好再继续。`
    : ''
  return `你是 screen-gen v7 生成工人。只处理案例 ${id}。${retry}

1. 先读 ${path.join(ROOT, 'GENERATION.md')}，严格遵守。
2. 只读 ${path.join(CASES, id, 'REQUIREMENT.md')}；如有 api/ 也读。
3. 禁止读取其它案例的生成产物或旧版本 dist / score。
4. 使用 screen-gen skill 完成：
   - 写 ${path.join(CASES, id, 'screen.json')}（version "1.0"）
   - 需要时写 data.json，并写 SPEC.md（FR → 页面 → 组件 → 字段）
   - 运行 check，必须 0 error 且 **0 warning**
   - 运行 render 到 dist/，必须 ok:true
   - 数据写 dataStatus（mock / 口径 / 时间）
5. 不要生成 --motion、不要改 scripts / schema / 其他案例。
6. 完成后只输出简短总结（组件数、check warning 数、render 是否通过）。
`
}

function checkCase(id) {
  const dir = path.join(CASES, id)
  const spec = path.join(dir, 'screen.json')
  if (!fs.existsSync(spec)) return { ok: false, warnings: [], errors: ['缺少 screen.json'], error: '缺少 screen.json' }
  const data = path.join(dir, 'data.json')
  const args = [path.join(REPO, 'bin/screen-gen.mjs'), 'check', spec, '--json']
  if (fs.existsSync(data)) args.push('--data', data)
  const out = run(process.execPath, args, { timeout: 120_000 })
  let parsed = null
  try { parsed = JSON.parse(out.stdout) } catch { /* ignore */ }
  if (!parsed) return { ok: false, warnings: [], errors: [(out.stderr || out.stdout || 'check 输出不可解析').slice(0, 4000)], error: 'check 输出不可解析' }
  const errors = (parsed.errors || []).map(item => typeof item === 'string' ? item : (item.message || JSON.stringify(item)))
  return { ok: !!parsed.ok, warnings: parsed.warnings || [], errors, raw: parsed }
}

function renderCase(id) {
  const dir = path.join(CASES, id)
  const spec = path.join(dir, 'screen.json')
  const data = path.join(dir, 'data.json')
  const out = path.join(dir, 'dist')
  fs.rmSync(out, { recursive: true, force: true })
  const args = [path.join(REPO, 'bin/screen-gen.mjs'), 'render', spec, '--out', out, '--json']
  if (fs.existsSync(data)) args.push('--data', data)
  const result = run(process.execPath, args, { timeout: 180_000 })
  const html = path.join(out, 'index.html')
  const ok = result.status === 0 && fs.existsSync(html)
  return {
    ok,
    renderMs: result.wallMs,
    htmlBytes: ok ? fs.statSync(html).size : null,
    error: ok ? null : (result.stderr || result.stdout || '').slice(0, 4000),
  }
}

function visualProbe(id) {
  if (!visualQa) return { probe: null, screenshot: null }
  const dir = path.join(CASES, id)
  const html = path.join(dir, 'dist', 'index.html')
  if (!fs.existsSync(html)) return { probe: null, screenshot: null, error: '缺少 dist/index.html' }
  const shot = path.join(dir, 'screenshot.png')
  const screenshot = takeScreenshot(html, shot, { outputWidth: 1920, outputHeight: 1080 })
  if (!screenshot.ok) return { probe: null, screenshot: { ok: false, error: screenshot.error }, error: screenshot.error }
  try {
    const probe = probeFile(shot)
    writeJson(path.join(dir, 'probe.json'), probe)
    // 多页案例同步产出逐页截图，供报告展示逐页覆盖
    const spec = readJson(path.join(dir, 'screen.json'), {})
    const pageAxis = spec?.state?.axes?.page
    const pageOptions = Array.isArray(pageAxis?.options) && pageAxis.options.length > 1 ? pageAxis.options : []
    const output = spec?.stage?.output || spec?.stage?.design
    const size = Array.isArray(output)
      ? { width: Number(output[0]) || 1920, height: Number(output[1]) || 1080 }
      : (output && typeof output === 'object'
        ? { width: Number(output.width) || 1920, height: Number(output.height) || 1080 }
        : { outputWidth: 1920, outputHeight: 1080 })
    const pageScreenshots = []
    for (let index = 0; index < pageOptions.length; index += 1) {
      const option = pageOptions[index]
      const file = path.join(dir, `screenshot-p${index + 1}.png`)
      const pageShot = takeScreenshot(html, file, size, `${encodeURIComponent('page')}=${encodeURIComponent(option.value)}`)
      if (pageShot.ok) {
        let pageProbe = null
        try {
          const result = probeFile(file)
          pageProbe = { detected: result.summary?.detectedChecks || [], p0: (result.p0 || []).map(item => item.code) }
        }
        catch { /* 探针失败不阻断逐页截图 */ }
        pageScreenshots.push({
          page: index + 1,
          value: option.value,
          label: option.label || String(option.value),
          file: `screenshot-p${index + 1}.png`,
          ...(pageProbe ? { probe: pageProbe } : {}),
        })
      }
    }
    return { probe, screenshot: { ok: true, file: 'screenshot.png', bytes: screenshot.bytes }, pageScreenshots }
  }
  catch (error) {
    return { probe: null, screenshot: { ok: true, file: 'screenshot.png' }, error: `视觉探针失败：${error.message}` }
  }
}

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
}

function progressFile() {
  return path.join(ROOT, 'progress', `${worker}.json`)
}

function updateProgress(patch) {
  const current = readJson(progressFile(), { done: [], failed: [], current: null })
  writeJson(progressFile(), { ...current, ...patch })
}

const log = (...args) => console.log(`[${worker}]`, ...args)
const results = []
updateProgress({ current: null })

for (const id of ids) {
  const dir = path.join(CASES, id)
  const metaFile = path.join(dir, 'meta.json')
  if (!force && fs.existsSync(metaFile)) {
    const meta = readJson(metaFile, {})
    if (meta.status === 'done' && fs.existsSync(path.join(dir, 'screen.json'))) {
      log(`${id} 已完成，跳过`)
      continue
    }
  }
  log(`开始 ${id}`)
  updateProgress({ current: id })
  const startedAt = new Date().toISOString()
  const wallStart = Date.now()
  const attempts = []
  let tokens = emptyUsage()
  let sessionId = null
  let model = null
  let lastError = null
  let done = false
  let finalCheck = null
  let finalRender = null
  let finalProbe = null
  let finalPages = []
  let repair = null
  let repairUsed = 0
  let budgetStop = null

  const evaluate = () => {
    const check = checkCase(id)
    const render = check.ok ? renderCase(id) : { ok: false, error: 'check 未通过，跳过 render' }
    let probe = null
    let shot = null
    let pageScreenshots = []
    if (check.ok && render.ok) {
      const visual = visualProbe(id)
      probe = visual.probe
      shot = visual.screenshot
      pageScreenshots = visual.pageScreenshots || []
      if (visual.error) render.visualError = visual.error
    }
    const evaluation = evaluateCase({ check, render, probe })
    return { check, render, probe, shot, pageScreenshots, evaluation }
  }

  const invoke = (prompt, name, resumeId = null) => {
    const args = [
      '-p', prompt,
      '--output-format', 'json',
      '--permission-mode', 'bypassPermissions',
      '--append-system-prompt', '只处理指定案例；严格执行 GENERATION.md；绝不读取旧版本生成产物。',
      '--name', name,
    ]
    if (resumeId) args.push('--resume', resumeId)
    const cli = run('claude', args, { timeout: timeoutMs })
    const result = parseResult(cli.stdout)
    const used = usageOf(result)
    tokens = mergeUsage(tokens, used)
    if (result?.session_id) sessionId = result.session_id
    const modelUsage = result?.modelUsage && Object.keys(result.modelUsage)
    if (modelUsage?.length) model = modelUsage[0]
    return { cli, result, used, sessionId: result?.session_id || resumeId }
  }

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    if (dryRun) {
      log(`[dry-run] ${id} attempt ${attempt}`)
      break
    }
    const exceeded = budgetReasons({ tokens: tokens.total, durationMs: Date.now() - wallStart }, budget)
    if (exceeded.length) {
      budgetStop = exceeded.join('；')
      log(`${id} 超出预算：${budgetStop}`)
      break
    }
    const attemptStart = Date.now()
    const attemptStartedAt = new Date().toISOString()
    const { cli, result, used } = invoke(promptFor(id, attempt, lastError), `v7-${id}`)
    let { check, render, probe, shot, pageScreenshots, evaluation } = evaluate()

    // warning / P0 自动回传 repair（每案最多 maxRepairRounds 轮）
    const repairRounds = []
    while (!evaluation.ok && repairUsed < maxRepairRounds && check.ok) {
      const exceededNow = budgetReasons({ tokens: tokens.total, durationMs: Date.now() - wallStart }, budget)
      if (exceededNow.length) {
        budgetStop = exceededNow.join('；')
        break
      }
      repairUsed += 1
      const repairStart = Date.now()
      const repairStartedAt = new Date().toISOString()
      const prompt = buildRepairPrompt({ id, evaluation, round: repairUsed })
      const repaired = invoke(prompt, `v7-${id}-repair-${repairUsed}`, sessionId)
      const after = evaluate()
      const roundInfo = {
        round: repairUsed,
        startedAt: repairStartedAt,
        finishedAt: new Date().toISOString(),
        durationMs: Date.now() - repairStart,
        tokens: repaired.used,
        costUsd: repaired.used.costUsd,
        sessionId: repaired.sessionId,
        before: {
          warnings: evaluation.warnings,
          p0: evaluation.p0.map(item => item.code),
          reasons: evaluation.reasons,
        },
        after: {
          ok: after.evaluation.ok,
          warnings: after.check.warnings,
          p0: after.evaluation.p0.map(item => item.code),
          reasons: after.evaluation.reasons,
        },
      }
      repairRounds.push(roundInfo)
      check = after.check
      render = after.render
      probe = after.probe
      shot = after.shot
      pageScreenshots = after.pageScreenshots || []
      evaluation = after.evaluation
      if (evaluation.ok) break
    }
    if (repairRounds.length) {
      repair = {
        rounds: repairRounds,
        durationMs: repairRounds.reduce((sum, item) => sum + item.durationMs, 0),
        tokens: repairRounds.reduce((sum, item) => mergeUsage(sum, item.tokens), emptyUsage()),
      }
    }

    const ok = cli.status === 0 && !!result && evaluation.ok
    attempts.push({
      attempt,
      startedAt: attemptStartedAt,
      finishedAt: new Date().toISOString(),
      durationMs: Date.now() - attemptStart,
      exitCode: cli.status,
      signal: cli.signal || null,
      tokens: used,
      sessionId: result?.session_id || null,
      check: {
        ok: check.ok,
        warnings: check.warnings || [],
        errors: check.errors || [],
      },
      render,
      visual: probe ? { p0: evaluation.p0, summary: probe.summary } : (shot || null),
      repair: repairRounds,
      evaluation: { ok: evaluation.ok, reasons: evaluation.reasons },
      error: ok ? null : (cli.status !== 0 ? (cli.stderr || '').slice(0, 2000) : evaluation.reasons.join('；')),
    })
    if (ok) {
      done = true
      finalCheck = check
      finalRender = render
      finalProbe = probe
      finalPages = pageScreenshots || []
      log(`${id} 完成 · ${Math.round((Date.now() - attemptStart) / 1000)}s · ${used.total} tokens${repairRounds.length ? ` · repair ${repairRounds.length}` : ''}`)
      break
    }
    lastError = JSON.stringify({
      exitCode: cli.status,
      stdout: (cli.stdout || '').slice(-2000),
      stderr: (cli.stderr || '').slice(-2000),
      reasons: evaluation.reasons,
      check: check.errors || check.error,
      render: render.error,
    })
    log(`${id} 第 ${attempt} 次失败：${String(lastError).slice(0, 240)}`)
  }

  const finishedAt = new Date().toISOString()
  const status = done ? 'done' : (dryRun ? 'dry-run' : 'failed')
  const meta = {
    id,
    worker,
    status,
    startedAt,
    finishedAt,
    durationMs: Date.now() - wallStart,
    model,
    sessionId,
    tokens,
    attempts,
    repair,
    warnings: finalCheck?.warnings || [],
    visual: finalProbe
      ? { mode: finalProbe.input?.mode, detected: finalProbe.summary?.detectedChecks || [], p0: finalProbe.p0 || [], candidateCodes: finalProbe.candidateCodes || [] }
      : null,
    ...(finalPages.length ? { pageScreenshots: finalPages } : {}),
    budget: {
      ...budget,
      exceeded: budgetStop,
      stoppedByBudget: !!budgetStop,
    },
    requirementSha256: fs.existsSync(path.join(dir, 'REQUIREMENT.md'))
      ? sha256(path.join(dir, 'REQUIREMENT.md'))
      : null,
    check: finalCheck ? { ok: true, warnings: finalCheck.warnings } : null,
    render: finalRender,
    error: done ? null : (budgetStop ? `超出预算：${budgetStop}` : undefined),
  }
  writeJson(metaFile, meta)
  if (done) {
    const current = readJson(progressFile(), { done: [], failed: [] })
    updateProgress({ current: null, done: [...new Set([...(current.done || []), id])] })
  }
  else if (!dryRun) {
    const current = readJson(progressFile(), { done: [], failed: [] })
    updateProgress({ current: null, failed: [...new Set([...(current.failed || []), id])] })
  }
  results.push({ id, status: meta.status, durationMs: meta.durationMs, tokens: tokens.total, costUsd: tokens.costUsd, attempts: attempts.length, repair: repair ? repair.rounds.length : 0 })
}

log(`结束：${results.length} 个案例`)
for (const item of results) log(`${item.status} ${item.id} · ${Math.round(item.durationMs / 1000)}s · ${item.tokens} tokens · ${item.attempts} attempts${item.repair ? ` · repair ${item.repair}` : ''}`)
