import { esc, nonEmpty, panel } from './shared.mjs'
function Media(node, rect, ctx) {
  if (Array.isArray(node.items) && node.items.length) {
    const cols = Math.max(1, Math.min(4, Number(node.columns) || 2))
    const all = node.items
    const pageSize = Math.max(1, Math.min(12, Number(node.pageSize) || all.length))
    const tileHtml = item => {
      const src = item?.src ? `<img src="${esc(item.src)}" alt="${esc(item.title || '')}" loading="lazy"/>` : '<span class="media-placeholder"></span>'
      const live = item?.live ? '<i class="media-live">LIVE</i>' : ''
      return `<figure class="media-tile">${src}<figcaption><span>${esc(item?.title || '')}</span>${live}</figcaption></figure>`
    }
    const pages = []
    for (let i = 0; i < all.length; i += pageSize) pages.push(all.slice(i, i + pageSize))
    if (pages.length > 1) {
      const pageHtml = pages.map((page, i) => `<div class="media-page${i === 0 ? ' is-active' : ''}" data-page="${i}">${page.map(tileHtml).join('')}</div>`).join('')
      const pager = `<div class="media-pager">${pages.map((_, i) => `<button type="button" class="media-page-btn${i === 0 ? ' is-active' : ''}" data-media-page="${i}" aria-label="第 ${i + 1} 页">${i + 1}</button>`).join('')}</div>`
      return panel(node, rect, `<div class="media-wall is-paged" style="--media-cols:${cols}">${pageHtml}${pager}</div>`, ctx, {
        className: 'w-media w-media-wall',
      })
    }
    return panel(node, rect, `<div class="media-wall" style="--media-cols:${cols}">${all.map(tileHtml).join('')}</div>`, ctx, {
      className: 'w-media w-media-wall',
    })
  }
  const img = node.src ? `<img src="${esc(node.src)}" alt="${esc(node.title || '')}" loading="lazy"/>` : ''
  const meta = node.meta ? `<div class="media-meta">${esc(node.meta)}</div>` : ''
  const text = node.text ? `<p class="media-text">${esc(node.text)}</p>` : ''
  const body = `<div class="media-card${node.layout === 'right' ? ' is-right' : ''}">`
    + (img ? `<div class="media-thumb">${img}</div>` : '')
    + `<div class="media-body"><div class="media-title">${esc(node.title || '')}</div>${meta}${text}</div>`
    + '</div>'
  return panel(node, rect, body, ctx, { className: 'w-media' })
}
export default {
  type: 'media', minSize: [260, 150], needsTitle: false, dataWidget: false,
  render: Media,
  hasData: node => (Array.isArray(node.items) && node.items.length > 0)
    || nonEmpty(node.src) || nonEmpty(node.text) || nonEmpty(node.title),
  validate(node, label, { warn }) {
    if (Array.isArray(node.items) && node.items.some(item => !nonEmpty(item?.src))) {
      warn(`${label}: media.items 中有条目缺少 src`)
    }
    if (!node.items?.length && !node.src && !node.text && !node.title) {
      warn(`${label}: media 需要 src / title / text 或 items`)
    }
  },
}
