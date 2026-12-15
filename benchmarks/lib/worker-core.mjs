/**
 * v7 worker 的纯逻辑：门禁判定、预算、repair 提示与用量合并。
 * 不依赖 claude / 浏览器 / 文件系统，便于单测。
 */

export const WORKER_DEFAULTS = {
  maxAttempts: 3,
  maxRepairRounds: 1,
  timeoutMs: 20 * 60_000,
  tokenBudget: null,
  timeBudgetMs: null,
}

export function emptyUsage() {
  return { input: 0, output: 0, cacheRead: 0, cacheCreate: 0, total: 0, costUsd: 0 }
}

/** 从 claude -p --output-format json 的结果提取 token / cost 明细 */
export function usageOf(result) {
  const usage = result?.usage || {}
  const input = Number(usage.input_tokens) || 0
  const output = Number(usage.output_tokens) || 0
  const cacheRead = Number(usage.cache_read_input_tokens) || 0
  const cacheCreate = Number(usage.cache_creation_input_tokens) || 0
  return {
    input,
    output,
    cacheRead,
    cacheCreate,
    total: input + output + cacheRead + cacheCreate,
    costUsd: Number(result?.total_cost_usd) || 0,
  }
}

export function mergeUsage(a = {}, b = {}) {
  const left = { ...emptyUsage(), ...a }
  const right = { ...emptyUsage(), ...b }
  return {
    input: left.input + right.input,
    output: left.output + right.output,
    cacheRead: left.cacheRead + right.cacheRead,
    cacheCreate: left.cacheCreate + right.cacheCreate,
    total: left.total + right.total,
    costUsd: left.costUsd + right.costUsd,
  }
}

export function budgetReasons({ tokens = 0, durationMs = 0 }, budget = {}) {
  const reasons = []
  if (Number.isFinite(Number(budget.tokenBudget)) && Number(budget.tokenBudget) > 0 && Number(tokens) >= Number(budget.tokenBudget)) {
    reasons.push(`token ${Number(tokens).toLocaleString()} 达到预算 ${Number(budget.tokenBudget).toLocaleString()}`)
  }
  if (Number.isFinite(Number(budget.timeBudgetMs)) && Number(budget.timeBudgetMs) > 0 && Number(durationMs) >= Number(budget.timeBudgetMs)) {
    reasons.push(`耗时 ${Math.round(Number(durationMs) / 1000)}s 达到预算 ${Math.round(Number(budget.timeBudgetMs) / 1000)}s`)
  }
  return reasons
}

/**
 * v7 单案门禁：
 *   check.ok && warnings.length === 0 && render.ok
 * 运行了视觉探针时，P0 问题也视为未通过（触发 repair）。
 */
export function evaluateCase({ check, render, probe } = {}) {
  const warnings = Array.isArray(check?.warnings) ? check.warnings : []
  const errors = Array.isArray(check?.errors) ? check.errors : []
  const p0 = Array.isArray(probe?.p0) ? probe.p0 : []
  const checkOk = !!check?.ok
  const renderOk = !!render?.ok
  const warningsClear = warnings.length === 0
  const visualOk = !probe || p0.length === 0
  const ok = checkOk && warningsClear && renderOk && visualOk
  const reasons = []
  if (!checkOk) reasons.push(`check 失败：${errors[0] || check?.error || '未知错误'}`)
  if (checkOk && !warningsClear) reasons.push(`check 仍有 ${warnings.length} 条 warning：${warnings.slice(0, 3).join('；')}`)
  if (checkOk && !renderOk) reasons.push(`render 失败：${render?.error || '未知错误'}`)
  if (probe && !visualOk) reasons.push(`视觉探针 ${p0.length} 项 P0：${p0.map(item => item.code).join('、')}`)
  return {
    ok,
    gateOk: checkOk && warningsClear && renderOk,
    warningsOk: warningsClear,
    renderOk,
    visualOk,
    warnings,
    errors,
    p0,
    reasons,
  }
}

/** 修复会话提示词：聚焦当前失败项，要求改完重新 check + render */
export function buildRepairPrompt({ id, evaluation, round = 1 }) {
  if (!evaluation) return ''
  const lines = [
    `案例 ${id} 的门禁未通过（第 ${round} 轮 repair）。请只修下列问题，改完重新运行 check 与 render：`,
  ]
  if (evaluation.errors?.length) {
    lines.push('check errors:', ...evaluation.errors.slice(0, 8).map(line => `- ${line}`))
  }
  if (evaluation.warnings?.length) {
    lines.push(`check warnings（v7 要求 0 warning）：`, ...evaluation.warnings.slice(0, 12).map(line => `- ${line}`))
  }
  if (evaluation.p0?.length) {
    lines.push(`视觉探针 P0：`, ...evaluation.p0.map(item => `- ${item.code}（${item.candidateCode}）：${item.reason}`))
  }
  lines.push('')
  lines.push('要求：')
  lines.push('- 只改 screen.json / data.json（必要时补 SPEC.md），不改 scripts / schema / 其他案例。')
  lines.push('- 修完后运行 screen-gen check，必须 0 error 且 0 warning；运行 screen-gen render 必须 ok:true。')
  lines.push('- 保留已有业务语义，不要为了消警告删掉核心模块。完成后只输出简短总结。')
  return lines.join('\n')
}

export function createMetaSeed(id, worker, startedAt) {
  return {
    id,
    worker,
    status: 'running',
    startedAt,
    attempts: [],
    repair: null,
    tokens: emptyUsage(),
  }
}
