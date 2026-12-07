/**
 * 结构化错误（E1）。
 *
 * 内部仍用字符串收集诊断；JSON 输出时统一转成
 * { code, message, path?, hint? }，agent 可以按 code/path 精确修复。
 */

const CODE_PREFIX = /^((?:DSL|E_)[A-Z0-9_]+):\s*/

const MESSAGE_CODES = [
  [/组件 id 重复/, 'DSL010'],
  [/state 组合数/, 'DSL050'],
  [/title 过长/, 'DSL020'],
  [/组件数量/, 'DSL040'],
  [/id 不符合/, 'DSL011'],
  [/手写字面量/, 'DSL030'],
  [/已移除的旧写法/, 'DSL060'],
  [/^data\.[^:]+:\s*未知字段/, 'DSL002'],
  [/^state 校验失败/, 'E_STATE'],
  [/^布局求解失败/, 'E_LAYOUT'],
  [/^数据审计未通过/, 'E_AUDIT'],
  [/^以下组件没有真实数据/, 'E_MISSING_DATA'],
  [/绑定路径|不能通过 bind|bind\.value/, 'E_BINDING'],
  [/^spec 校验失败/, 'E_VALIDATE'],
]

const DEFAULT_CODE = {
  error: 'E_VALIDATE',
  warn: 'W000',
  info: 'I000',
}

/** 从已有文案推断稳定规则码；无法归类时按级别给默认码。 */
export function inferCode(message, level = 'error') {
  const explicit = String(message).match(CODE_PREFIX)
  if (explicit) return explicit[1]
  for (const [pattern, code] of MESSAGE_CODES) {
    if (pattern.test(message)) return code
  }
  return DEFAULT_CODE[level] || DEFAULT_CODE.error
}

/** 单条文案 → 结构化诊断。 */
export function structuredError(message, level = 'error') {
  const raw = String(message)
  const code = inferCode(raw, level)
  const text = raw.replace(CODE_PREFIX, '')
  let path = null
  let body = text
  const pathMatch = text.match(/^([A-Za-z0-9_.[\]]+):\s+(.*)$/s)
  if (pathMatch) {
    path = pathMatch[1]
    body = pathMatch[2]
  }
  const hintMatch = text.match(/（((?:可用|建议|请|是否)[^）]*)）/)
  const hint = hintMatch ? hintMatch[1] : undefined
  return {
    code,
    message: body,
    ...(path ? { path } : {}),
    ...(hint ? { hint } : {}),
    level,
  }
}

export function structuredErrors(list, level = 'error') {
  return (list || []).map(message => structuredError(message, level))
}

/** 文本输出沿用原来的 `path: message` 形态，不额外插入规则码。 */
export function formatDiagnostic(item) {
  const path = item.path ? `${item.path}: ` : ''
  return `${path}${item.message}`
}
