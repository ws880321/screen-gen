/**
 * 组件渲染共享工具：转义、面板外壳、图表挂载点。
 *
 * 所有组件定义（kpi/chart/...）共用这里的 panel 与 chartEl，
 * 保证外框、标题、动画延迟在全屏一致。
 */

const CORNERS = '<i class="w-corner tl"></i><i class="w-corner tr"></i><i class="w-corner bl"></i><i class="w-corner br"></i>'

/** 面板标题图标：静态 SVG，不接受用户 HTML；名称进 schema 枚举 */
const ICONS = {
  alert: '<path d="M12 3 22 20H2L12 3Z"/><path d="M12 9v5"/><path d="M12 17.2v.1"/>',
  shield: '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3Z"/><path d="m9 12 2 2 4-4"/>',
  server: '<rect x="3" y="4" width="18" height="6" rx="1.5"/><rect x="3" y="14" width="18" height="6" rx="1.5"/><path d="M7 7h.1M7 17h.1"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Z"/><path d="M9 3v15M15 6v15"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 5.5a3 3 0 0 1 0 5.8M18 20c0-2.8-1-5-2.5-6"/>',
  database: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  cpu: '<rect x="7" y="7" width="10" height="10" rx="1.5"/><rect x="10" y="10" width="4" height="4"/><path d="M10 2v3M14 2v3M10 19v3M14 19v3M2 10h3M2 14h3M19 10h3M19 14h3"/>',
  network: '<circle cx="12" cy="5" r="2.4"/><circle cx="5" cy="19" r="2.4"/><circle cx="19" cy="19" r="2.4"/><path d="m10.8 7.2-4 9.6M13.2 7.2l4 9.6M7.4 19h9.2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  gauge: '<path d="M4 17a8 8 0 1 1 16 0"/><path d="m12 17 4.5-5"/><circle cx="12" cy="17" r="1.2"/>',
}

export const ICON_NAMES = Object.keys(ICONS)

export function isKnownIcon(name) {
  return Object.prototype.hasOwnProperty.call(ICONS, name)
}

function iconPlate(name) {
  if (!isKnownIcon(name)) return ''
  return `<i class="w-ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg></i>`
}

const CHIP_TONES = new Set(['accent', 'ok', 'warn', 'bad'])

/** 标题栏涨跌标：正数 ▲、负数 ▼；good 显式覆盖默认“涨为好” */
function trendBadge(trend) {
  const value = Number(trend.value)
  if (!Number.isFinite(value)) return ''
  const up = value >= 0
  const good = trend.good !== undefined ? !!trend.good : up
  const unit = trend.unit ? esc(trend.unit) : ''
  const label = trend.label ? ` ${esc(trend.label)}` : ''
  return `<span class="w-trend ${good ? 'is-good' : 'is-bad'}">${up ? '▲' : '▼'} ${num(Math.abs(value))}${unit}${label}</span>`
}

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export const attr = esc

export const num = n => Math.round(n * 10) / 10

/** 数值统一格式化：数字加分千位分隔、最多保留一位小数；字符串（如“1.2万”）原样返回 */
export function formatNum(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value.toLocaleString('en-US', { maximumFractionDigits: 1 })
  }
  return String(value ?? '')
}

/** 非空判断：字符串去空白后非空，数字只认有限值。 */
export function nonEmpty(value) {
  return typeof value === 'string' ? value.trim().length > 0 : Number.isFinite(value)
}

/** 通用行下钻：rowDrill 支持字符串轴名或 { axis, field }。 */
export function rowDrillAttrs(node, row, options = {}) {
  if (!node?.rowDrill) return ''
  const cfg = typeof node.rowDrill === 'string'
    ? { axis: node.rowDrill, field: 'name' }
    : node.rowDrill
  if (!cfg?.axis) return ''
  const field = cfg.field || 'name'
  const value = row?.[field]
  if (value === undefined || value === null || value === '') return ''
  const base = ` data-drill-axis="${attr(cfg.axis)}" data-drill-value="${attr(value)}"`
  // focusable:false 用于 aria-hidden 的走马灯副本，避免重复 tab 停靠
  return options.focusable === false
    ? base
    : `${base} tabindex="0" role="button" aria-label="下钻到 ${attr(value)}"`
}

function axisOptions(axis) {
  return (Array.isArray(axis?.options) ? axis.options : []).map(option => (
    option && typeof option === 'object'
      ? option
      : { value: option, label: String(option) }
  ))
}

/** v6 A7/A8：面板标题栏内的紧凑页签与下拉筛选，复用运行时 data-axis 委托 */
function panelControls(node, ctx) {
  const axes = Array.isArray(ctx.stateAxes) ? ctx.stateAxes : []
  const axisMap = new Map(axes.map(axis => [axis.name, axis]))
  const tabList = Array.isArray(node.panelTabs)
    ? node.panelTabs
    : (['chart', 'media'].includes(node.type) && Array.isArray(node.tabs) ? node.tabs : [])
  const control = node.panelControl && typeof node.panelControl === 'object' ? node.panelControl : null
  if (!tabList.length && !control) return ''
  const tabs = tabList.length
    ? `<span class="w-panel-tabs" role="group" aria-label="面板切换">${tabList.map(item => {
      const axis = axisMap.get(item.axis)
      const options = axisOptions(axis)
      const current = String(axis?.default ?? options[0]?.value ?? '')
      const active = String(item.value) === current
      const icon = item.icon ? iconPlate(item.icon) : ''
      const hint = item.hint ? ` title="${attr(item.hint)}"` : ''
      return `<button type="button" class="w-panel-tab${active ? ' is-active' : ''}"`
        + ` data-axis="${attr(item.axis)}" data-value="${attr(item.value)}" aria-pressed="${active}"${hint}>`
        + `${icon}<span>${esc(item.label)}</span></button>`
    }).join('')}</span>`
    : ''
  const select = control && control.axis
    ? (() => {
      const axis = axisMap.get(control.axis)
      if (!axis) return ''
      const options = axisOptions(axis)
      const current = String(axis.default ?? options[0]?.value ?? '')
      const label = control.label || axis.label || control.axis
      return `<select class="w-panel-select" data-axis="${attr(control.axis)}" aria-label="${attr(label)}">`
        + options.map(option => `<option value="${attr(option.value)}"${String(option.value) === current ? ' selected' : ''}>`
          + `${esc(option.label ?? option.value)}</option>`).join('')
        + '</select>'
    })()
    : ''
  return tabs || select ? `<div class="w-panel-controls">${tabs}${select}</div>` : ''
}

export function panel(node, rect, body, ctx, opts = {}) {
  const bare = opts.bare ?? (!!node.bare || node.panel === 'none')
  // chrome=false 只保留面板底色与标题，去掉描边流光/扫光/角标，适合表格墙或打印
  const chrome = opts.chrome !== false && node.chrome !== false
  const hasTitle = !!node.title && opts.title !== false && node.titleBar !== false
  const quiet = opts.quiet ?? (
    node.type !== 'kpi' && node.type !== 'text' && rect.w * rect.h < 1920 * 1080 * 0.06
  )
  const classes = ['w', bare && 'bare', !chrome && 'no-chrome', !hasTitle && 'no-title',
    node.density === 'compact' && 'is-compact',
    (node.bleed || opts.bleed) && 'bleed',
    node.panel === 'translucent' && 'panel-translucent',
    ['technical', 'minimal', 'glass'].includes(node.frame) && `frame-${node.frame}`,
    quiet && 'is-quiet',
    ctx.heroId && node.id === ctx.heroId && 'is-hero', opts.className]
    .filter(Boolean)
    .join(' ')
  const index = ctx.seq += 1
  // 编号只发给有标题的面板（KPI 卡没有标题栏），保证第一个编号仍是 01
  const badgeIndex = hasTitle && !bare ? (ctx.badgeSeq = (ctx.badgeSeq || 0) + 1) : 0
  const badge = badgeIndex ? `<em class="w-index">${String(badgeIndex).padStart(2, '0')}</em>` : ''
  const actions = hasTitle && opts.actions ? `<span class="w-actions">${opts.actions}</span>` : ''
  const trend = hasTitle && node.trend && typeof node.trend === 'object' ? trendBadge(node.trend) : ''
  const chip = hasTitle && node.chip
    ? `<em class="w-chip is-${CHIP_TONES.has(node.chipTone) ? node.chipTone : 'accent'}">${esc(node.chip)}</em>`
    : ''
  const tools = trend || chip ? `<span class="w-tools">${trend}${chip}</span>` : ''
  const controls = hasTitle ? panelControls(node, ctx) : ''
  const titleEn = hasTitle && node.titleEn ? `<small class="w-title-en">${esc(node.titleEn)}</small>` : ''
  const titleActions = hasTitle && Array.isArray(node.titleActions) && node.titleActions.length
    ? `<span class="w-title-actions">${node.titleActions.slice(0, 3).map(item => {
      if (!item || (!item.label && !item.icon)) return ''
      const axis = item.axis ? ` data-axis="${attr(item.axis)}" data-value="${attr(item.value)}"` : ''
      const hint = item.hint ? ` title="${attr(item.hint)}"` : ''
      return `<button type="button" class="w-title-action"${axis}${hint}>${item.icon ? iconPlate(item.icon) : ''}${item.label ? `<span>${esc(item.label)}</span>` : ''}</button>`
    }).join('')}</span>`
    : ''
  const linkGroup = opts.linkGroup ? ` data-link-group="${attr(opts.linkGroup)}"` : ''
  return `<section class="${classes}" style="left:${num(rect.x)}px;top:${num(rect.y)}px;width:${num(rect.w)}px;height:${num(rect.h)}px;animation-delay:${index * 30}ms" data-id="${attr(node.id)}"${node.atmosphere ? ' data-atmosphere="true"' : ''}${linkGroup}>`
    + `${bare || !chrome ? '' : CORNERS + '<i class="w-edge"></i><i class="w-sheen"></i>'}`
    + `${hasTitle ? `<div class="w-title${tools || actions || controls || titleActions || titleEn ? ' has-tools' : ''}">${badge}${iconPlate(node.icon)}<span>${esc(node.title)}</span>${titleEn}${controls}${tools}${titleActions}${actions}</div>` : ''}`
    + `<div class="w-body">${body}</div>`
    + '</section>'
}

/** 图表挂载点：把 option 推进 ctx.charts，由页面运行时统一 init。 */
export function chartEl(node, rect, ctx, option, meta) {
  const el = `chart-${node.id}`
  ctx.charts.push(meta ? { el, option, ...meta } : { el, option })
  return `<div class="echart" id="${attr(el)}" role="img" aria-label="${attr(node.title || node.id || '图表')}"></div>`
}
