import { esc, nonEmpty, panel } from './shared.mjs'

const TEXT_SIZES = { sm: 13, md: 16, lg: 21, xl: 30 }

function Text(node, rect, ctx) {
  const size = ['sm', 'md', 'lg', 'xl'].includes(node.size) ? node.size : 'md'
  const align = node.align || 'left'
  const raw = String(node.content || '')
  const bodyH = Math.max(20, rect.h - (node.title && node.titleBar !== false ? 52 : 20))
  const bodyW = Math.max(40, rect.w - 22)
  const baseFont = TEXT_SIZES[size]
  const charsPerLine = Math.max(1, Math.floor(bodyW / Math.max(8, baseFont * 0.98)))
  const lines = raw.split('\n').reduce((sum, part) => sum + Math.max(1, Math.ceil(part.length / charsPerLine)), 0)
  const maxLines = Math.max(1, Math.floor(bodyH / (baseFont * 1.55)))
  const tight = lines > maxLines
  const xlong = lines > maxLines * 1.6
  const cls = `text-block ${size}${tight ? ' is-tight' : ''}${xlong ? ' is-xlong' : ''}`
  const style = ` style="text-align:${align}${node.color ? `;color:${esc(node.color)}` : ''}"`
  const content = esc(raw).replace(/\n/g, '<br/>')
  // 有标题的文本是「说明面板」，应与其它模块同样有底板/编号/描边；
  // 无标题的大段文本仍默认 bare，避免把标语式文本包成卡片。
  const bare = node.bare !== undefined ? node.bare === true : !node.title
  return panel(node, rect, `<div class="${cls}"${style} title="${esc(raw)}">${content}</div>`, ctx, {
    bare,
    className: 'w-text',
  })
}

export default {
  type: 'text',
  minSize: [100, 36],
  needsTitle: false,
  dataWidget: false,
  render: Text,
  hasData: node => nonEmpty(node.content),
  demo(w) {
    if (!w.content) w.content = w.title || '数据可视化'
  },
  validate(node, label, { warn }) {
    if (!node.content) warn(`${label}: text 缺少 content`)
    if (node.content && String(node.content).length > 400) warn(`${label}: 文本过长（${String(node.content).length} 字），可能溢出`)
  },
}
