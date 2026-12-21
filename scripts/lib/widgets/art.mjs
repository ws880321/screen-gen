import { sanitizeHtml } from '../sanitize.mjs'
import { nonEmpty, panel } from './shared.mjs'
import { renderArtTemplate } from './art-render.mjs'

function Art(node, rect, ctx) {
  const template = node.svg || node.html || ''
  const rendered = renderArtTemplate(template, node)
  const safe = ctx.allowHtml ? rendered : sanitizeHtml(rendered)
  const panelSurface = node.panel === 'solid' || node.panel === 'translucent'
  return panel(node, rect, `<div class="art-layer">${safe || '<span class="art-fallback">待补充图形</span>'}</div>`, ctx, {
    className: 'w-art',
    bare: !panelSurface,
  })
}

export default {
  type: 'art',
  minSize: [60, 40],
  needsTitle: false,
  dataWidget: false,
  render: Art,
  hasData: node => nonEmpty(node.svg) || nonEmpty(node.html),
  validate(node, label, { warn }) {
    if (!node.svg && !node.html) warn(`${label}: art 需要 svg 或 html 图形模板`)
    if (node.data !== undefined && (typeof node.data !== 'object' || Array.isArray(node.data) || node.data === null)) {
      warn(`${label}: art.data 必须是对象（模板插值上下文）`)
    }
  },
}
