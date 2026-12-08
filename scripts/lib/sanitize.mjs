/**
 * 轻量净化。
 *
 * 大屏产物是本地文件，但仍可能把用户/模型生成的内容放进 custom.html。
 * 默认剥掉可执行内容和脚本协议，避免“打开大屏就执行任意代码”。
 * 需要完全可信的自定义内容时用 --allow-html。
 */

const DANGEROUS_TAGS = 'script|iframe|object|embed|link|meta|base|form'

export function sanitizeHtml(input) {
  let html = String(input ?? '')
  // 成对标签连同内容一起移除
  html = html.replace(new RegExp(`<\\s*(${DANGEROUS_TAGS})\\b[^>]*>[\\s\\S]*?<\\s*\\/\\s*\\1\\s*>`, 'gi'), '')
  // 自闭合 / 未闭合的危险标签
  html = html.replace(new RegExp(`<\\s*(${DANGEROUS_TAGS})\\b[^>]*\\/?>`, 'gi'), '')
  // 内联事件处理器
  html = html.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
  // 脚本协议（带引号与不带引号两种写法）
  html = html.replace(
    /\b(href|src|xlink:href|action|formaction)\s*=\s*(["'])([^"']*(?:javascript:|vbscript:|data:text\/html)[^"']*)\2/gi,
    '$1="#"',
  )
  html = html.replace(
    /\b(href|src|xlink:href|action|formaction)\s*=\s*([^\s>]*(?:javascript:|vbscript:|data:text\/html)[^\s>]*)/gi,
    '$1="#"',
  )
  return html
}

const SAFE_IMAGE = /^(?:https?:|data:image\/|file:|blob:|\/|\.{0,2}\/)/i
const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i

const SAFE_MEDIA = /^(?:https?:|data:(?:image|video)\/|file:|blob:|\/|\.{0,2}\/)/i

/** 图片/视频统一允许 http(s)、data:image|video、file、blob 和相对路径。 */
export function safeMediaUrl(url) {
  const text = String(url ?? '').trim()
  if (!text) return ''
  if (SAFE_MEDIA.test(text)) return text
  if (HAS_SCHEME.test(text)) return ''
  return text
}

/** 只允许 http(s)、data:image、file、blob 和相对路径。 */
export function safeImageUrl(url) {
  const text = String(url ?? '').trim()
  if (!text) return ''
  if (SAFE_IMAGE.test(text)) return text
  if (HAS_SCHEME.test(text)) return ''
  return text
}
