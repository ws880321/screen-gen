/**
 * 数值解析。
 *
 * 大屏数据里常见的写法：
 *   1234 / "1,234" / "1.2万" / "3.6亿" / "62.7%" / "10.4‰"
 * 展示层可以原样显示，审计和图表必须拿到真实数值。
 */

const SCALES = {
  千: 1e3,
  万: 1e4,
  亿: 1e8,
  k: 1e3,
  K: 1e3,
  w: 1e4,
  W: 1e4,
}

const NUMBER_RE = /^(?:约|≈|近)?\s*(-?\d+(?:\.\d+)?)\s*(千|万|亿|[kKwW])?(.*)$/

/** 解析为数字；无法解析返回 null。百分比保持 0–100 口径。 */
export function parseNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string') return null
  const text = value.trim().replace(/,/g, '').replace(/[−–—]/g, '-')
  const match = text.match(NUMBER_RE)
  if (!match) return null
  const suffix = match[3].trim()
  // 允许 "人/元/户/%/‰" 这类短单位，拒绝 "1.2.3" 这种含数字的尾巴
  if (suffix && !/^(?:%|‰|[^\d\s]{1,4})$/.test(suffix)) return null
  let number = Number(match[1])
  if (!Number.isFinite(number)) return null
  if (match[2]) number *= SCALES[match[2]]
  return Number(number.toPrecision(12))
}

/** 空值判断：null / undefined / 空字符串 / 纯空白。数字 0 不算空。 */
export function isBlank(value) {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '')
}

/** 是否为可展示的数值写法（number 或数字字符串，可带单位）。 */
export function isNumericLike(value) {
  return parseNumber(value) !== null
}
