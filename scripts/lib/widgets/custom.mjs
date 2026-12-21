import { sanitizeHtml } from '../sanitize.mjs'
import { nonEmpty, panel } from './shared.mjs'
import { renderArtTemplate } from './art-render.mjs'

function Custom(node, rect, ctx) {
  const raw = renderArtTemplate(node.html || node.svg || '', node)
  const inner = ctx.allowHtml ? raw : sanitizeHtml(raw)
  return panel(node, rect, `<div class="custom">${inner}</div>`, ctx, { className: 'w-custom' })
}

export default {
  type: 'custom',
  minSize: [100, 60],
  needsTitle: false,
  dataWidget: false,
  render: Custom,
  hasData: node => nonEmpty(node.html) || nonEmpty(node.svg),
  validate(node, label, { warn }) {
    if (!node.html && !node.svg) warn(`${label}: custom 需要 html 或 svg`)
  },
}
