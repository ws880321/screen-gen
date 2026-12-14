import { esc, panel } from './shared.mjs'
function Dock(node, rect, ctx) {
  const items = Array.isArray(node.items) ? node.items : []
  const html = items.slice(0, 8).map((item, i) => {
    const active = item.active ? ' is-active' : ''
    const axis = item.axis && item.value !== undefined ? ` data-axis="${esc(item.axis)}" data-value="${esc(item.value)}"` : ''
    const icon = item.icon ? `<span class="dock-icon">${esc(item.icon)}</span>` : `<span class="dock-icon">${String(i + 1).padStart(2, '0')}</span>`
    return `<button type="button" class="dock-item${active}"${axis}>${icon}<span class="dock-label">${esc(item.label || '')}</span></button>`
  }).join('')
  return panel(node, rect, `<div class="dock">${html}</div>`, ctx, { className: 'w-dock', title: false })
}
export default {
  type: 'dock', minSize: [280, 70], needsTitle: false, dataWidget: false,
  render: Dock,
  hasData: node => Array.isArray(node.items) && node.items.length > 0,
  validate(node, label, { warn }) { if (!node.items?.length) warn(`${label}: dock 需要 items`) },
}
