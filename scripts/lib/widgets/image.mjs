import { safeImageUrl, safeMediaUrl } from '../sanitize.mjs'
import { attr, nonEmpty, panel } from './shared.mjs'

function Image(node, rect, ctx) {
  const video = node.media === 'video'
  const src = video ? safeMediaUrl(node.src) : safeImageUrl(node.src)
  let inner = '<div class="image-placeholder">IMAGE</div>'
  if (src) {
    const fit = attr(node.fit || 'cover')
    if (video) {
      const poster = node.poster && safeImageUrl(node.poster) ? ` poster="${attr(safeImageUrl(node.poster))}"` : ''
      const attrs = `${node.autoplay !== false ? ' autoplay' : ''}${node.muted !== false ? ' muted' : ''}`
        + `${node.loop !== false ? ' loop' : ''}${node.controls === true ? ' controls' : ''} playsinline preload="metadata"`
      inner = `<video class="image" src="${attr(src)}"${poster}${attrs} style="object-fit:${fit}"></video>`
    }
    else {
      inner = `<img class="image" src="${attr(src)}" alt="${attr(node.title || '')}" style="object-fit:${fit}"/>`
    }
  }
  return panel(node, rect, inner, ctx, {
    bare: node.bare !== false,
    // stage 底图自动铺满：去掉面板内边距，图片/视频贴住内容区
    bleed: !!ctx.stageBaseId && ctx.stageBaseId === node.id,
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
