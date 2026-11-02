import { esc, nonEmpty, panel } from './shared.mjs'

function Text(node, rect, ctx) {
  const size = ['sm', 'md', 'lg', 'xl'].includes(node.size) ? node.size : 'md'
  const align = node.align || 'left'
  const color = node.color ? ` style="text-align:${align};color:${esc(node.color)}"` : ` style="text-align:${align}"`
  const content = esc(node.content || '').replace(/\n/g, '<br/>')
  return panel(node, rect, `<div class="text-block ${size}"${color}>${content}</div>`, ctx, {
    bare: node.bare !== false,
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
