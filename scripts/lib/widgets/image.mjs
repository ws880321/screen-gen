import { safeImageUrl, safeMediaUrl } from '../sanitize.mjs'
import { attr, nonEmpty, panel } from './shared.mjs'

function Image(node, rect, ctx) {
  const video = node.media === 'video'
  const src = video ? safeMediaUrl(node.src) : safeImageUrl(node.src)
  const poster = node.poster && safeImageUrl(node.poster) ? safeImageUrl(node.poster) : ''
  const fit = attr(node.fit || 'cover')
  let inner = `<div class="image-placeholder">${video ? 'VIDEO' : 'IMAGE'}</div>`
  if (src) {
    if (video) {
      const posterAttr = poster ? ` poster="${attr(poster)}"` : ''
      const attrs = `${node.autoplay !== false ? ' autoplay' : ''}${node.muted !== false ? ' muted' : ''}`
        + `${node.loop !== false ? ' loop' : ''}${node.controls === true ? ' controls' : ''} playsinline preload="metadata"`
      inner = `<video class="image" src="${attr(src)}"${posterAttr}${attrs} style="object-fit:${fit}"></video>`
    }
    else {
      inner = `<img class="image" src="${attr(src)}" alt="${attr(node.title || '')}" style="object-fit:${fit}"/>`
    }
  }
  // 视频面板没有正片时降级为封面图；封面也没有才显示占位块
  else if (video && poster) {
    inner = `<img class="image is-poster" src="${attr(poster)}" alt="${attr(node.title || '视频封面')}" style="object-fit:${fit}"/>`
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
    if (!node.src) {
      info(node.media === 'video' && node.poster
        ? `${label}: 视频没有 src，将降级显示 poster 封面`
        : `${label}: image 缺少 src，将渲染占位块`)
    }
  },
}
