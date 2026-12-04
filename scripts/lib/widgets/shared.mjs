/**
 * 组件渲染共享工具：转义、面板外壳、图表挂载点。
 *
 * 所有组件定义（kpi/chart/...）共用这里的 panel 与 chartEl，
 * 保证外框、标题、动画延迟在全屏一致。
 */

const CORNERS = '<i class="w-corner tl"></i><i class="w-corner tr"></i><i class="w-corner bl"></i><i class="w-corner br"></i>'

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export const attr = esc

export const num = n => Math.round(n * 10) / 10

/** 非空判断：字符串去空白后非空，数字只认有限值。 */
export function nonEmpty(value) {
  return typeof value === 'string' ? value.trim().length > 0 : Number.isFinite(value)
}

export function panel(node, rect, body, ctx, opts = {}) {
  const bare = opts.bare ?? !!node.bare
  const hasTitle = !!node.title && opts.title !== false
  const classes = ['w', bare && 'bare', !hasTitle && 'no-title', opts.className]
    .filter(Boolean)
    .join(' ')
  const index = ctx.seq += 1
  // 编号只发给有标题的面板（KPI 卡没有标题栏），保证第一个编号仍是 01
  const badgeIndex = hasTitle && !bare ? (ctx.badgeSeq = (ctx.badgeSeq || 0) + 1) : 0
  const badge = badgeIndex ? `<em class="w-index">${String(badgeIndex).padStart(2, '0')}</em>` : ''
  return `<section class="${classes}" style="left:${num(rect.x)}px;top:${num(rect.y)}px;width:${num(rect.w)}px;height:${num(rect.h)}px;animation-delay:${index * 30}ms" data-id="${attr(node.id)}">`
    + `${bare ? '' : CORNERS}`
    + `${hasTitle ? `<div class="w-title">${badge}<span>${esc(node.title)}</span></div>` : ''}`
    + `<div class="w-body">${body}</div>`
    + '</section>'
}

/** 图表挂载点：把 option 推进 ctx.charts，由页面运行时统一 init。 */
export function chartEl(node, rect, ctx, option, meta) {
  const el = `chart-${node.id}`
  ctx.charts.push(meta ? { el, option, ...meta } : { el, option })
  return `<div class="echart" id="${attr(el)}" role="img" aria-label="${attr(node.title || node.id || '图表')}"></div>`
}
