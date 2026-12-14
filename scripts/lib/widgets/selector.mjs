import { esc, panel } from './shared.mjs'
function Selector(node, rect, ctx) {
  const items = Array.isArray(node.items) ? node.items : []
  const html = items.slice(0, 10).map(item => {
    const active = item.active ? ' is-active' : ''
    const axis = item.axis && item.value !== undefined ? ` data-axis="${esc(item.axis)}" data-value="${esc(item.value)}"` : ''
    return `<button type="button" class="selector-item${active}"${axis}><span class="selector-label">${esc(item.label || '')}</span>${item.value !== undefined ? `<b>${esc(item.value)}</b>` : ''}</button>`
  }).join('')
  return panel(node, rect, `<div class="selector">${html}</div>`, ctx, { className: 'w-selector', title: false })
}
export default {
  type: 'selector', minSize: [240, 56], needsTitle: false, dataWidget: false,
  render: Selector,
  hasData: node => Array.isArray(node.items) && node.items.length > 0,
  validate(node, label, { warn }) { if (!node.items?.length) warn(`${label}: selector 需要 items`) },
}
