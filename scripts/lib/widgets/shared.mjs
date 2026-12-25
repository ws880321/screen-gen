/**
 * 组件渲染共享工具：转义、面板外壳、图表挂载点。
 *
 * 所有组件定义（kpi/chart/...）共用这里的 panel 与 chartEl，
 * 保证外框、标题、动画延迟在全屏一致。
 */

const CORNERS = '<i class="w-corner tl"></i><i class="w-corner tr"></i><i class="w-corner bl"></i><i class="w-corner br"></i>'

import { ICON_NAMES as ALL_ICON_NAMES, iconSvg, isKnownIcon as isKnownBaseIcon } from '../icons.mjs'

/** 面板标题图标：静态 SVG，不接受用户 HTML；名称进 schema 枚举 */
export const ICON_NAMES = ALL_ICON_NAMES

export function isKnownIcon(name) {
  return isKnownBaseIcon(name)
}

function iconPlate(name, variant = 'linear') {
  if (!isKnownIcon(name)) return ''
  const icon = iconSvg(name, 'ui-icon', { variant, strokeWidth: 1.6 })
  return `<i class="w-ic${variant === 'duotone' ? ' is-duotone' : ''}" aria-hidden="true">${icon}</i>`
}

const TYPE_ICON = {
  chart: 'chart', map: 'map', globe: 'globe', table: 'data', metrics: 'data',
  rank: 'chart', list: 'data', status: 'check', timeline: 'clock', ticker: 'bell',
  flow: 'network', scene: 'network', figure: 'users', insight: 'info', progress: 'target',
  profile: 'wave', media: 'camera', image: 'camera', dock: 'home', selector: 'list',
  custom: 'cube', text: 'info', hero: 'target', kpi: 'gauge',
}

// 标题关键词 → 语义图标：按顺序匹配，首条命中即用，避免同类面板有的有图标有的没有
const TITLE_ICON_RULES = [
  [/地图|点位|分布图|空间|GIS|一张图/i, 'map'],
  [/告警|报警|预警|风险|异常|隐患|故障|应急|事件/, 'alert'],
  [/管网|管道|管线|供水|水质|漏损|排水|涝/, 'drop'],
  [/压力|达标率|水位|流量|库容/, 'gauge'],
  [/温度|冷链|冷库|失温/, 'snow'],
  [/收费|通行|收费额|堵|拥堵|路段|高速|道路/, 'road'],
  [/物流|运输|配送|车辆|班次|运单|司机|线路/, 'truck'],
  [/库存|仓储|仓库|仓位|货架|库容/, 'box'],
  [/能源|电力|用电|能耗|负荷|煤|发电|充电/, 'bolt'],
  [/碳|排放|生态|环保|绿色|绿化/, 'leaf'],
  [/人员|用户|读者|人群|游客|班组|团队|员工|客流/, 'users'],
  [/设备|机组|风机|泵|阀|传感器|设施/, 'gear'],
  [/收入|营收|金额|预算|成本|利润|费用|缴费|财务/, 'finance'],
  [/建筑|场馆|楼宇|园区|图书馆|场馆/, 'building'],
  [/借阅|书目|检索|热词|词/, 'search'],
  [/排期|日程|计划|进度|时间|周期|值班|交接/, 'clock'],
  [/趋势|走势|变化|曲线|对比|构成|结构|占比|排行|排名|TOP|榜/i, 'chart'],
  [/表格|明细|清单|记录|日志|列表|台账/, 'data'],
  [/运行|状态|监测|调度/, 'chart'],
]

/** 面板标题图标：显式 icon 优先，否则按标题关键词 / 组件类型自动补齐 */
export function inferPanelIcon(node) {
  if (!node || typeof node !== 'object') return ''
  if (node.icon && isKnownIcon(node.icon)) return node.icon
  const title = String(node.title || node.name || '').trim()
  for (const [pattern, icon] of TITLE_ICON_RULES) {
    if (pattern.test(title)) return isKnownIcon(icon) ? icon : ''
  }
  const fallback = TYPE_ICON[node.type]
  return fallback && isKnownIcon(fallback) ? fallback : ''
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
  const linkKey = node?.linkGroup && row?.name !== undefined && row?.name !== null && row?.name !== ''
    ? ` data-link-key="${attr(row.name)}"` : ''
  if (!node?.rowDrill) return linkKey
  const cfg = typeof node.rowDrill === 'string'
    ? { axis: node.rowDrill, field: 'name' }
    : node.rowDrill
  if (!cfg?.axis) return ''
  const field = cfg.field || 'name'
  const value = row?.[field]
  if (value === undefined || value === null || value === '') return ''
  const base = `${linkKey} data-drill-axis="${attr(cfg.axis)}" data-drill-value="${attr(value)}"`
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
  const surface = ['none', 'flat', 'edge', 'floating'].includes(node.surface) ? node.surface : null
  const classes = ['w', bare && 'bare', !chrome && 'no-chrome', !hasTitle && 'no-title',
    surface && `surface-${surface}`,
    node.density === 'compact' && 'is-compact',
    (node.bleed || opts.bleed) && 'bleed',
    node.panel === 'translucent' && 'panel-translucent',
    ['technical', 'minimal', 'glass'].includes(node.frame) && `frame-${node.frame}`,
    node.decor === 'wing-frame' && 'decor-wing-frame',
    quiet && 'is-quiet',
    ctx.heroId && node.id === ctx.heroId && 'is-hero', opts.className]
    .filter(Boolean)
    .join(' ')
  const index = ctx.seq += 1
  // 入场编排：KPI → 主视觉 → 其余面板，避免所有卡片同一节奏出现
  const isKpi = node.type === 'kpi' || node.type === 'metrics'
  const isHero = !!(ctx.heroId && node.id === ctx.heroId)
  const delayMs = isKpi
    ? Math.min(260, 40 + index * 34)
    : isHero
      ? 95
      : Math.min(620, 135 + index * 30)
  // 编号只发给有标题的面板（KPI 卡没有标题栏），保证第一个编号仍是 01
  const badgeIndex = hasTitle && !bare ? (ctx.badgeSeq = (ctx.badgeSeq || 0) + 1) : 0
  const badge = badgeIndex ? `<em class="w-index">${String(badgeIndex).padStart(2, '0')}</em>` : ''
  const actions = hasTitle && opts.actions ? `<span class="w-actions">${opts.actions}</span>` : ''
  const trend = hasTitle && node.trend && typeof node.trend === 'object' ? trendBadge(node.trend) : ''
  const chip = hasTitle && node.chip
    ? `<em class="w-chip is-${CHIP_TONES.has(node.chipTone) ? node.chipTone : 'accent'}">${esc(node.chip)}</em>`
    : ''
  const atomBadge = hasTitle && node.badge
    ? `<em class="atom-badge is-${['ok', 'warn', 'bad', 'info'].includes(node.badgeTone) ? (node.badgeTone === 'info' ? 'accent' : node.badgeTone) : 'accent'}">${esc(node.badge)}</em>`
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
  const iconName = hasTitle ? (opts.icon || inferPanelIcon(node)) : ''
  const iconVariant = opts.iconVariant || (node.iconVariant === 'duotone' ? 'duotone' : 'linear')
  const wing = !bare && chrome && node.decor === 'wing-frame' ? '<i class="w-wing" aria-hidden="true"></i>' : ''
  const zIndex = Number.isFinite(Number(node.z)) ? `;z-index:${Math.round(Number(node.z))}` : ''
  const priorityAttr = Number.isInteger(node.priority) ? ` data-priority="${node.priority}"` : ''
  return `<section class="${classes}" style="left:${num(rect.x)}px;top:${num(rect.y)}px;width:${num(rect.w)}px;height:${num(rect.h)}px${zIndex};--choreo-delay:${delayMs}ms;animation-delay:${delayMs}ms" data-id="${attr(node.id)}"${priorityAttr}${node.atmosphere ? ' data-atmosphere="true"' : ''}${node.decor === 'wing-frame' ? ' data-decor="wing-frame"' : ''}${linkGroup}>`
    + `${bare || !chrome ? '' : CORNERS + '<i class="w-edge"></i><i class="w-sheen"></i>' + wing}`
    + `${hasTitle ? `<div class="w-title${tools || actions || controls || titleActions || titleEn || atomBadge ? ' has-tools' : ''}">${badge}${iconPlate(iconName, iconVariant)}<span>${esc(node.title)}</span>${atomBadge}${titleEn}${controls}${tools}${titleActions}${actions}</div>` : ''}`
    + `<div class="w-body"${opts.bodyStyle ? ` style="${attr(opts.bodyStyle)}"` : ''}>${body}</div>`
    + '</section>'
}

/** 图表挂载点：把 option 推进 ctx.charts，由页面运行时统一 init。 */
export function chartEl(node, rect, ctx, option, meta) {
  const el = `chart-${node.id}`
  ctx.charts.push(meta ? { el, option, ...meta } : { el, option })
  return `<div class="echart" id="${attr(el)}" role="img" aria-label="${attr(node.title || node.id || '图表')}"></div>`
}
