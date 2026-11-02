import { safeImageUrl } from '../sanitize.mjs'
import { attr, nonEmpty, panel } from './shared.mjs'

function Image(node, rect, ctx) {
  const src = safeImageUrl(node.src)
  const inner = src
    ? `<img class="image" src="${attr(src)}" alt="${attr(node.title || '')}" style="object-fit:${attr(node.fit || 'cover')}"/>`
    : '<div class="image-placeholder">IMAGE</div>'
  return panel(node, rect, inner, ctx, {
    bare: node.bare !== false,
    className: 'w-image',
  })
}

export default {
  type: 'image',
  minSize: [100, 60],
  needsTitle: false,
  dataWidget: false,
  render: Image,
  hasData: node => nonEmpty(node.src),
  validate(node, label, { info }) {
    if (!node.src) info(`${label}: image 缺少 src，将渲染占位块`)
  },
}
