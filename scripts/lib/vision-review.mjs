/**
 * 设计导演的外部视觉评审适配器（可插拔 + 本地回退）。
 *
 * 默认关闭；仅当传入 options.endpoint 或设置环境变量 SCREEN_VISION_REVIEW_URL 且启用时
 * 才会发起一次 HTTP POST（JSON：{ model, image(dataURL), prompt, meta }）。
 * 未配置、网络失败、超时或响应结构不合法时一律回退本地探针 P0 + 正向视觉分，不阻塞导演流程。
 *
 * 环境变量：
 *   SCREEN_VISION_REVIEW_URL    评审接口地址（OpenAI 兼容 chat/completions 或自定义 JSON 接口）
 *   SCREEN_VISION_REVIEW_TOKEN  可选 Bearer Token
 *   SCREEN_VISION_REVIEW_MODEL  可选模型名
 */

import fs from 'node:fs'

export const VISION_REVIEW_PROMPT = '你是数据大屏视觉评审。根据截图评估视觉质量（层级、可读性、布局均衡、图表清晰度、反模板程度），只输出 JSON：{"score": 0-100, "issues": ["..."], "notes": ["..."]}'

export function visionReviewConfig(options = {}) {
  const endpoint = String(options.endpoint ?? process.env.SCREEN_VISION_REVIEW_URL ?? '').trim()
  const enabled = options.enabled !== undefined ? options.enabled !== false : Boolean(endpoint)
  return {
    enabled: enabled && Boolean(endpoint),
    endpoint,
    token: String(options.token ?? process.env.SCREEN_VISION_REVIEW_TOKEN ?? '').trim(),
    model: String(options.model ?? process.env.SCREEN_VISION_REVIEW_MODEL ?? 'vision-review').trim(),
    timeoutMs: Math.max(1000, Number(options.timeoutMs) || 15000),
    prompt: String(options.prompt || VISION_REVIEW_PROMPT),
  }
}

/** 解析不同形态的评审响应：{score, notes, issues} 或 OpenAI 风格 choices[0].message.content(JSON) */
export function parseVisionReviewResponse(data) {
  if (!data || typeof data !== 'object') return null
  const direct = data.score !== undefined ? data : (data.result && typeof data.result === 'object' ? data.result : null)
  if (direct) {
    const score = Number(direct.score)
    if (!Number.isFinite(score)) return null
    return {
      score: Math.max(0, Math.min(100, score)),
      issues: Array.isArray(direct.issues) ? direct.issues.map(String) : [],
      notes: Array.isArray(direct.notes) ? direct.notes.map(String) : [],
    }
  }
  const choice = Array.isArray(data.choices) ? data.choices[0] : null
  let content = choice?.message?.content ?? choice?.text ?? null
  if (typeof content !== 'string') return null
  content = content.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim()
  try {
    return parseVisionReviewResponse(JSON.parse(content))
  }
  catch {
    return null
  }
}

/**
 * 对单个候选截图做视觉评审；返回 { source, score, issues, notes, error? }。
 * source: local（未启用/无截图）| external（外部成功）| local-fallback（外部失败回退）
 */
export async function reviewCandidate(pngPath, local = {}, options = {}) {
  const localResult = {
    source: 'local',
    score: Number.isFinite(Number(local.score)) ? Number(local.score) : null,
    issues: Array.isArray(local.p0) ? local.p0.map(item => (typeof item === 'string' ? item : item.code || item.reason || '')) : [],
    notes: [],
  }
  const cfg = visionReviewConfig(options)
  if (!cfg.enabled) return localResult
  if (!pngPath || !fs.existsSync(pngPath)) {
    return { ...localResult, source: 'local-fallback', error: '候选截图不存在' }
  }
  if (typeof fetch !== 'function') {
    return { ...localResult, source: 'local-fallback', error: '当前运行时没有 fetch' }
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), cfg.timeoutMs)
  try {
    const image = `data:image/png;base64,${fs.readFileSync(pngPath).toString('base64')}`
    const headers = { 'content-type': 'application/json' }
    if (cfg.token) headers.authorization = `Bearer ${cfg.token}`
    const res = await fetch(cfg.endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: cfg.model,
        image,
        prompt: cfg.prompt,
        meta: options.meta || {},
      }),
      signal: controller.signal,
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    const parsed = parseVisionReviewResponse(data)
    if (!parsed) throw new Error('响应缺少有效 score（需为 0–100 数字或 chat content JSON）')
    return {
      source: 'external',
      score: parsed.score,
      issues: parsed.issues,
      notes: parsed.notes,
      model: cfg.model,
    }
  }
  catch (e) {
    return {
      ...localResult,
      source: 'local-fallback',
      error: e.name === 'AbortError' ? `超时 ${cfg.timeoutMs}ms` : (e.message || String(e)),
    }
  }
  finally {
    clearTimeout(timer)
  }
}
