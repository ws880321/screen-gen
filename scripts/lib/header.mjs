/**
 * v6 A1–A3：头部槽位模型与页签位置解析器
 *
 * 目标：
 * - 把头部决策集中到一处，不再让每个 tab 自己算 50% ± 620px / 固定 top；
 * - 根据标题宽度、副标题、tab 实际估算宽度、右侧 HUD 宽度自动选位置；
 * - 左标题优先 right-of-title，放不下降 below-title；
 * - 居中标题只有宽度足够才 split，否则 below-title；
 * - 一屏头部最多两组 tab；超过给出 warning，交给后续 A4/A7 下沉。
 *
 * 本模块不依赖 layout.mjs，避免循环引用；stage 由调用方传入。
 */

export const HEADER_TAB_POSITIONS = [
  'auto', 'below-title', 'right-of-title', 'split', 'bottom-bar', 'header-right', 'none',
]
export const HEADER_TAB_STYLES = ['pill', 'bevel', 'underline', 'chip']
export const HEADER_TAB_OVERFLOW = ['more', 'none']

import { TITLE_BAR_STYLES, resolveTheme } from './themes.mjs'

/** 标题栏风格包：header.style > titleStyle(风格包值) > 主题 titleBar 默认 */
export function resolveHeaderStyle(spec, theme) {
  const header = isPlainObject(spec?.header) ? spec.header : {}
  if (header.style && header.style !== 'auto' && TITLE_BAR_STYLES.includes(header.style)) return header.style
  if (TITLE_BAR_STYLES.includes(spec?.titleStyle)) return spec.titleStyle
  let resolved = theme
  if (!resolved) {
    try { resolved = resolveTheme(spec?.theme) }
    catch { resolved = null }
  }
  if (TITLE_BAR_STYLES.includes(resolved?.titleBar)) return resolved.titleBar
  return 'line-glow'
}

const CONTAINER_EXTRA = 26 // below-title 额外占用的头部高度（px）
const BOTTOM_BAR_EXTRA = 52 // A6：底部导航独立预留带（px）

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

/** header.tabs 兼容字符串旧写法和对象新写法 */
export function normalizeHeaderTabs(header = {}) {
  const raw = header && header.tabs
  const fallbackStyle = HEADER_TAB_STYLES.includes(header?.tabsStyle) ? header.tabsStyle : null
  if (isPlainObject(raw)) {
    const position = HEADER_TAB_POSITIONS.includes(raw.position) ? raw.position : 'auto'
    const style = HEADER_TAB_STYLES.includes(raw.style) ? raw.style : fallbackStyle
    const max = Number.isFinite(Number(raw.max)) ? Math.max(1, Math.min(12, Math.trunc(Number(raw.max)))) : 6
    const overflow = HEADER_TAB_OVERFLOW.includes(raw.overflow) ? raw.overflow : 'more'
    return { position, style, max, overflow, requested: position, object: true }
  }
  const legacy = typeof raw === 'string' ? raw : ''
  const map = {
    inline: 'right-of-title',
    below: 'below-title',
    split: 'split',
    bottom: 'bottom-bar',
    auto: 'auto',
  }
  return {
    position: map[legacy] || 'auto',
    style: fallbackStyle,
    max: 6,
    overflow: 'more',
    requested: map[legacy] || 'auto',
    legacy,
    object: false,
  }
}

/** 服务端文本宽度估算：CJK 按 1em，ASCII 按 0.52–0.62em */
export function estimateTextWidth(text, size = 13, spacing = 0) {
  let width = 0
  for (const ch of String(text ?? '')) {
    if (ch === ' ') width += size * 0.32
    else if (/[⺀-鿿豈-﫿＀-￯]/.test(ch)) width += size
    else if (/[A-Z0-9]/.test(ch)) width += size * 0.62
    else width += size * 0.52
    width += spacing
  }
  return width
}

function tabButtonWidth(label, style) {
  const text = estimateTextWidth(label, 12, 0.4)
  const icon = 20
  if (style === 'bevel') return Math.max(66, text + icon + 40 + 18)
  if (style === 'underline') return text + icon + 4
  if (style === 'chip') return Math.max(48, text + icon + 20)
  return text + icon + 24
}

function groupWidth(axis, style) {
  const options = Array.isArray(axis?.options) ? axis.options : []
  if (!options.length) return 0
  const buttons = options.reduce((sum, option) => sum + tabButtonWidth(option?.label ?? option?.value ?? '', style), 0)
  const gaps = style === 'underline' ? 20 * Math.max(0, options.length - 1) : style === 'chip' ? 6 * Math.max(0, options.length - 1) : 2 * Math.max(0, options.length - 1)
  return buttons + gaps + 6
}

function axesWidth(axes, style) {
  return axes.reduce((sum, axis) => sum + groupWidth(axis, axis.tabsStyle || style), 0)
}

function splitOptions(axis, style) {
  const options = Array.isArray(axis.options) ? axis.options : []
  const cut = Math.ceil(options.length / 2)
  return {
    left: { ...axis, options: options.slice(0, cut) },
    right: { ...axis, options: options.slice(cut) },
  }
}

function normalizeAxes(spec, state) {
  const raw = state?.axes
    ? (Array.isArray(state.axes) ? state.axes : Object.entries(state.axes).map(([name, axis]) => ({ name, ...axis })))
    : Object.entries(spec?.state?.axes || {}).map(([name, axis]) => ({ name, ...axis }))
  return raw
    .filter(axis => axis && (axis.control || 'segment') === 'segment')
    .map(axis => ({
      ...axis,
      options: (Array.isArray(axis.options) ? axis.options : []).map(option => (
        option && typeof option === 'object' && !Array.isArray(option)
          ? option
          : { value: option, label: String(option) }
      )),
    }))
}

/**
 * @param {object} spec screen.json
 * @param {object|null} state 渲染状态（analyzeState 结果或原始 state）
 * @param {string[]} hiddenAxes 皮肤面板轴等不参与头部的轴
 * @param {{stage?:{width:number,height:number}, titleSize?:number, titleSpacing?:number}} options
 */
export function resolveHeaderLayout(spec = {}, state = null, hiddenAxes = [], options = {}) {
  const header = isPlainObject(spec.header) ? spec.header : {}
  const layout = header.layout === 'left' ? 'left' : 'center'
  const tabs = normalizeHeaderTabs(header)
  const stage = options.stage || { width: 1920, height: 1080 }
  const stageWidth = Number(stage.width) || 1920
  const available = Math.max(640, stageWidth - 48)
  const warnings = []

  const axes = normalizeAxes(spec, state)
    .filter(axis => !hiddenAxes.includes(axis.name))
  const primaryAxes = axes.filter(axis => axis.nav === 'center')
  const secondaryAxes = axes.filter(axis => axis.nav === 'right')
  const filterAxes = axes.filter(axis => !axis.nav)
  const bottomAxes = axes.filter(axis => axis.nav === 'bottom')

  // header.tabs:"bottom" 或对象 position:"bottom-bar" 时，主页面轴整体下沉
  if (tabs.position === 'bottom-bar' && primaryAxes.length) {
    bottomAxes.push(...primaryAxes.splice(0))
  }

  const requestedStyle = tabs.style || 'pill'
  const titleSize = Number(options.titleSize) || 42
  const titleSpacing = Number(options.titleSpacing) || 5
  const title = String(spec.title || '')
  const subtitle = String(spec.subtitle || '')
  const baseTitleScale = layout === 'left' ? 0.82 : (primaryAxes.length ? 0.8 : 1)
  const titleWidth = estimateTextWidth(title, titleSize * baseTitleScale, titleSpacing * baseTitleScale)
  const subtitleWidth = estimateTextWidth(subtitle, 13, layout === 'left' ? 3 : 5)
  const titleMax = Number(header.titleMaxWidth) > 0
    ? Math.max(200, Math.min(900, Number(header.titleMaxWidth)))
    : (layout === 'left' ? Math.min(640, available * 0.5 - 120) : 920)
  const titleBlock = Math.max(140, Math.min(Math.max(titleWidth, subtitleWidth) + 30, titleMax))
  const titleHalf = titleBlock / 2

  const rightHud = Math.min(460, 250
    + (Array.isArray(header.chips) ? header.chips.length * 62 : 0)
    + (Array.isArray(header.actions) && header.actions.includes('home') ? 30 : 0))
  const leftHud = layout === 'left' ? 0 : 250

  const primaryWidth = axesWidth(primaryAxes, requestedStyle)
  const secondaryWidth = axesWidth(secondaryAxes, requestedStyle)
  const splitWidths = primaryAxes.map(axis => {
    const parts = splitOptions(axis, axis.tabsStyle || requestedStyle)
    return [groupWidth(parts.left, requestedStyle), groupWidth(parts.right, requestedStyle)]
  })
  const splitLeft = splitWidths.reduce((sum, pair) => sum + pair[0], 0)
  const splitRight = splitWidths.reduce((sum, pair) => sum + pair[1], 0)

  const canRightOfTitle = layout === 'left'
    && titleBlock + 20 + primaryWidth + 24 + rightHud <= available - 12
  const canSplit = layout === 'center'
    && primaryAxes.length > 0
    && titleBlock <= available * 0.52
    && leftHud + splitLeft + titleBlock + splitRight + rightHud + 72 <= available

  let position = tabs.position
  if (!primaryAxes.length) {
    position = position === 'bottom-bar' ? 'bottom-bar' : 'none'
  }
  else if (position === 'auto') {
    position = layout === 'left' ? (canRightOfTitle ? 'right-of-title' : 'below-title') : 'below-title'
  }
  else if (position === 'right-of-title' && layout !== 'left') {
    warnings.push('header.tabs:"right-of-title" 只适用于 header.layout:"left"，已降级为 below-title')
    position = 'below-title'
  }
  else if (position === 'right-of-title' && !canRightOfTitle) {
    warnings.push('标题 + 页签 + 右侧 HUD 宽度不足，right-of-title 已降级为 below-title')
    position = 'below-title'
  }
  else if (position === 'split' && layout === 'left') {
    warnings.push('header.tabs:"split" 只适用于居中标题（header.layout:"center"），已降级为 below-title')
    position = 'below-title'
  }
  else if (position === 'split' && !canSplit) {
    warnings.push('居中标题两侧空间不足，split 已降级为 below-title')
    position = 'below-title'
  }
  else if (position === 'bottom-bar' && !bottomAxes.length) {
    position = 'none'
  }

  // 次要筛选：默认右侧；右侧空间不足时提示后续 A7/A8 下沉到面板
  if (position === 'header-right' && secondaryAxes.length) {
    warnings.push('主页面 tab 与次筛选同时放在 header-right 会拥挤，建议主 tab 用 below-title 或把筛选下沉到面板')
  }
  let secondaryPosition = secondaryAxes.length ? 'header-right' : 'none'
  if (secondaryAxes.length && rightHud + secondaryWidth > available * 0.46) {
    warnings.push('右侧页签组 + HUD 偏宽，建议把筛选下沉到面板（v6 A7/A8）')
    secondaryPosition = 'header-right'
  }

  // A4：头部最多一组主 tab + 一组次筛选；第三组自动折叠为「筛选」。
  const headerGroups = [primaryAxes.length, secondaryAxes.length, filterAxes.length].filter(Boolean).length
  const foldFilters = headerGroups > 2 && filterAxes.length > 0 && tabs.overflow !== 'none'
  if (headerGroups > 2 && !foldFilters) {
    warnings.push(`头部有 ${headerGroups} 组页签，建议最多保留「主页面 + 次筛选」两组，其余下沉到面板`)
  }
  // A9：超过 max 的选项默认折叠为「更多」；显式 overflow:"none" 时只告警。
  if (tabs.overflow === 'none') {
    for (const axis of [...primaryAxes, ...secondaryAxes, ...filterAxes]) {
      if (Array.isArray(axis.options) && axis.options.length > tabs.max) {
        warnings.push(`state.axes.${axis.name} 有 ${axis.options.length} 个选项，超过 ${tabs.max} 个；建议折叠为「更多」或下沉到面板`)
      }
    }
  }

  const below = position === 'below-title'
  const split = position === 'split'
  // A5：below-title 默认用紧凑 chip；显式 style 仍然优先
  const style = tabs.style || (below ? 'chip' : 'pill')
  const rightOfTitle = position === 'right-of-title'
  const titleScale = split ? 0.86 : baseTitleScale
  const headerExtra = below ? CONTAINER_EXTRA : 0
  const bottomExtra = bottomAxes.length ? BOTTOM_BAR_EXTRA : 0
  const tabsTop = below ? 86 : split ? 18 : rightOfTitle ? 17 : 42

  const classes = [
    layout === 'left' ? 'is-left' : '',
    rightOfTitle ? 'is-tabs-right-of-title' : '',
    below ? 'is-tabs-below' : '',
    split ? 'is-tabs-split' : '',
    position === 'bottom-bar' ? 'is-tabs-bottom-bar' : '',
    secondaryPosition === 'header-right' ? 'is-tabs-header-right' : '',
    below || split ? 'is-title-compact' : '',
  ].filter(Boolean)

  const styleVars = [
    `--header-title-block-w:${Math.round(titleBlock)}px`,
    `--header-title-half:${Math.round(titleHalf)}px`,
    `--header-hud-right-w:${Math.round(rightHud)}px`,
    `--header-tabs-top:${tabsTop}px`,
    `--header-tabs-left:${Math.round(24 + titleBlock + 20)}px`,
    `--header-title-scale:${titleScale}`,
  ].join(';')

  return {
    layout,
    tabs,
    position,
    style,
    titleBarStyle: resolveHeaderStyle(spec, options.theme),
    primary: { axes: primaryAxes, width: primaryWidth, position, style },
    secondary: { axes: secondaryAxes, width: secondaryWidth, position: secondaryPosition },
    filters: { axes: filterAxes, folded: foldFilters },
    bottom: { axes: bottomAxes },
    split: { left: splitLeft, right: splitRight, widths: splitWidths },
    title: { width: titleWidth, subtitleWidth, block: titleBlock, half: titleHalf, scale: titleScale, align: layout },
    widths: { available, leftHud, rightHud, primary: primaryWidth, secondary: secondaryWidth },
    headerExtra,
    bottomExtra,
    tabsTop,
    classes,
    styleVars,
    warnings,
    can: { rightOfTitle: canRightOfTitle, split: canSplit },
  }
}

/** 只取影响内容区的头部/底栏增量，供 layout.mjs 使用（避免循环依赖） */
export function headerFrameOffsets(spec = {}, state = null, options = {}) {
  const model = resolveHeaderLayout(spec, state, [], options)
  return { headerExtra: model.headerExtra, bottomExtra: model.bottomExtra }
}

export function headerBodyOffset(spec = {}, state = null, options = {}) {
  return headerFrameOffsets(spec, state, options).headerExtra
}
