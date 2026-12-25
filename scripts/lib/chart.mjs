/**
 * 把 widget 数据转成 ECharts option。
 *
 * 约束：option 必须是纯 JSON（可序列化），因为它会被写进 HTML 的
 * window.__SCREEN_CHARTS__ 再由浏览器端 setOption。
 */

import { findCityPoint } from './city-points.mjs'
import { toGcj02 } from './coord.mjs'
import { fxGlowScale } from './effects.mjs'
import { normalizeProvince } from './map-names.mjs'
import { resolveMapSkin } from './map-skins.mjs'
import { parseNumber } from './numbers.mjs'
import { mixColor, onAccentColor, withAlpha } from './themes.mjs'

export const CHART_KINDS = [
  'auto',
  'line',
  'area',
  'bar',
  'bar3d',
  'horizontalBar',
  'stackedBar',
  'stackedHorizontalBar',
  'mirrorBar',
  'waterfall',
  'pie',
  'donut',
  'radar',
  'gauge',
  'ring',
  'ringGroup',
  'cylinderGroup',
  'scatter',
  'boxplot',
  'funnel',
  'heatmap',
  'wordcloud',
  'sankey',
  'tree',
  'sunburst',
  'treemap',
  'themeRiver',
  'candlestick',
  'bullet',
  'graph',
  'combo',
]

const AXIS_KINDS = new Set([
  'line', 'area', 'bar', 'bar3d', 'horizontalBar', 'stackedBar',
  'stackedHorizontalBar', 'mirrorBar', 'waterfall', 'bullet', 'combo', 'boxplot',
])

export function isAxisChart(kind) {
  return AXIS_KINDS.has(kind)
}

/** 判断类目是否按时间/阶段排列（用于自动推荐趋势类图表） */
function looksLikeTimeCategories(categories) {
  const list = (Array.isArray(categories) ? categories : []).map(value => String(value ?? '').trim()).filter(Boolean)
  if (list.length < 3) return false
  let hits = 0
  for (const text of list) {
    if (/^(\d{4}[-/.]\d{1,2}(?:[-/.]\d{1,2})?|\d{4}年(?:\d{1,2}月)?|\d{1,2}月(?:\d{1,2}日)?|\d{1,2}日|\d{1,2}时|\d{1,2}:\d{2}|Q[1-4]|第?[一二三四1-4]季度|周[一二三四五六日]|星期[一二三四五六日天]|[上下]半年|\d{1,2}周)$/.test(text)
      || /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/i.test(text)) hits += 1
  }
  return hits >= Math.ceil(list.length * 0.6)
}

/**
 * 按数据形状推荐图表类型（供 kind:"auto" 或缺少 kind 时使用）。
 * 只做保守判断：有明确结构字段用结构图，否则按时间/分类与系列数选趋势/对比图。
 */
export function recommendChartKind(widget = {}) {
  const series = Array.isArray(widget.series) ? widget.series.filter(s => s && typeof s === 'object') : []
  if (Array.isArray(widget.indicators) && widget.indicators.length) return 'radar'
  if (Array.isArray(widget.nodes) && widget.nodes.length && Array.isArray(widget.links) && widget.links.length) return 'sankey'
  if (Array.isArray(widget.nodes) && widget.nodes.length) return 'graph'
  if (Array.isArray(widget.hierarchy) && widget.hierarchy.length) return 'sunburst'
  if (!series.length) {
    if (Array.isArray(widget.items) && widget.items.length) {
      if (widget.value !== undefined && widget.max !== undefined) return 'gauge'
      return widget.items.length > 8 ? 'horizontalBar' : 'donut'
    }
    if (widget.value !== undefined) return 'gauge'
    return 'line'
  }
  if (series.length && series.every(item => Array.isArray(item.data) && item.data.length && item.data.every(point => Array.isArray(point) && point.length === 5))) return 'boxplot'
  if (series.some(item => Array.isArray(item.data) && item.data.some(point => Array.isArray(point)))) return 'scatter'
  const categories = Array.isArray(widget.categories) ? widget.categories : []
  const time = looksLikeTimeCategories(categories)
  if (time) return series.length === 1 ? 'area' : 'line'
  if (categories.length > 8 && series.length === 1) return 'horizontalBar'
  if (widget.percent === true && series.length > 1) return 'stackedHorizontalBar'
  return 'bar'
}

/** 解析图表类型：显式类型优先，kind:"auto" 走推荐，缺省时仅对非轴图数据结构做保守推断 */
export function resolveChartKind(node = {}) {
  const raw = typeof node.kind === 'string' ? node.kind.trim() : ''
  if (raw && raw !== 'auto') return raw
  if (raw === 'auto') return recommendChartKind(node)
  const hasSeries = Array.isArray(node.series) && node.series.length > 0
  const hasCategories = Array.isArray(node.categories) && node.categories.length > 0
  if (!hasSeries && !hasCategories) {
    if (Array.isArray(node.nodes) && node.nodes.length) return Array.isArray(node.links) && node.links.length ? 'sankey' : 'graph'
    if (Array.isArray(node.hierarchy) && node.hierarchy.length) return 'sunburst'
    if (Array.isArray(node.indicators) && node.indicators.length) return 'radar'
    if (Array.isArray(node.items) && node.items.length) return node.items.length > 8 ? 'horizontalBar' : 'donut'
    if (node.value !== undefined) return 'gauge'
  }
  return 'line'
}

function palette(theme, i) {
  const colors = theme.colors || []
  return colors[i % Math.max(1, colors.length)] || theme.accent
}

function baseText(theme) {
  return { color: theme.text2, fontSize: 11, fontFamily: theme.font }
}

/** 主题艺术指导对应的图表皮肤参数：让不同主题的图表气质拉开差异 */
export function chartProfile(theme = {}) {
  const skin = theme.chartSkin || 'tech'
  const profiles = {
    tech: { glow: 1, barRadius: 5, lineWidth: 2.2, areaScale: 1, curve: 0.36, legendIcon: 'circle', gridType: 'dashed', gridOpacity: 0.075, tooltipRadius: 10, pointerWidth: 1.2 },
    editorial: { glow: 0.35, barRadius: 2, lineWidth: 2, areaScale: 0.65, curve: 0.28, legendIcon: 'circle', gridType: 'solid', gridOpacity: 0.085, tooltipRadius: 4, pointerWidth: 1 },
    industrial: { glow: 1.1, barRadius: 2, lineWidth: 2.3, areaScale: 0.82, curve: 0.22, legendIcon: 'rect', gridType: 'solid', gridOpacity: 0.11, tooltipRadius: 3, pointerWidth: 1.4 },
    organic: { glow: 0.85, barRadius: 7, lineWidth: 2.4, areaScale: 1.08, curve: 0.46, legendIcon: 'circle', gridType: 'dashed', gridOpacity: 0.07, tooltipRadius: 12, pointerWidth: 1.1 },
    minimal: { glow: 0, barRadius: 1, lineWidth: 1.7, areaScale: 0.42, curve: 0.16, legendIcon: 'rect', gridType: 'solid', gridOpacity: 0.06, tooltipRadius: 2, pointerWidth: 1 },
  }
  return profiles[skin] || profiles.tech
}

/** 环形图中心总计：比空心的圆环更有信息密度 */
function compactTotal(value) {
  const n = Number(value) || 0
  if (Math.abs(n) >= 10000) {
    const v = n / 10000
    return `${v >= 100 ? Math.round(v) : v.toFixed(1)}万`
  }
  return Math.round(n).toLocaleString('zh-CN')
}

/** 图表底层文字继承主题字体：canvas 默认 sans-serif 与面板黑体/数字字体脱节 */
function withThemeFont(option, theme) {
  if (!option || !theme?.font) return option
  return { ...option, textStyle: { ...option.textStyle, fontFamily: theme.font } }
}

/** 玻璃卡 tooltip：半透明面板 + 细描边 + 投影，深浅主题都成立 */
function tooltip(theme) {
  const shadow = theme.mode === 'light' ? 'rgba(15,23,42,.16)' : 'rgba(0,0,0,.48)'
  return {
    show: true,
    confine: true,
    backgroundColor: withAlpha(theme.mode === 'light' ? '#ffffff' : theme.bg, 0.94),
    borderColor: withAlpha(theme.accent || theme.border, 0.38),
    borderWidth: 1,
    padding: [8, 12],
    textStyle: { color: theme.text, fontSize: 12, lineHeight: 18, fontFamily: theme.font },
    extraCssText: `border-radius:${chartProfile(theme).tooltipRadius}px;box-shadow:0 14px 36px ${shadow};-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);`,
  }
}

/** 轴图 tooltip：带主题色虚线指示线，悬停时更容易定位当前类目 */
function axisTooltip(theme) {
  return {
    ...tooltip(theme),
    trigger: 'axis',
    axisPointer: {
      type: 'line',
      snap: true,
      lineStyle: { color: withAlpha(theme.accent || theme.text, 0.34), width: chartProfile(theme).pointerWidth, type: chartProfile(theme).gridType === 'dashed' ? 'dashed' : 'solid' },
      label: {
        backgroundColor: theme.mode === 'light' ? theme.text : withAlpha(theme.accent, 0.9),
        color: theme.mode === 'light' ? '#ffffff' : onAccentColor(theme.accent),
        fontSize: 10,
        fontFamily: theme.font,
        padding: [3, 6],
      },
    },
  }
}

function legend(theme, show) {
  return {
    show: show !== false,
    type: 'scroll',
    top: 0,
    right: 4,
    icon: chartProfile(theme).legendIcon,
    itemWidth: 8,
    itemHeight: 8,
    itemGap: 16,
    pageIconSize: 9,
    pageIconColor: theme.accent,
    pageIconInactiveColor: withAlpha(theme.muted || theme.text2, 0.35),
    pageTextStyle: { color: theme.text2, fontSize: 10, fontFamily: theme.font },
    inactiveColor: withAlpha(theme.muted || theme.text2, 0.45),
    textStyle: { color: theme.text2, fontSize: 10.5, fontFamily: theme.font },
  }
}

function legendFor(theme, series, show) {
  return { ...legend(theme, show), data: series.map(s => s.name) }
}

function axisCommon(theme) {
  return {
    axisLabel: { ...baseText(theme), hideOverlap: true, margin: 10 },
    axisLine: { lineStyle: { color: withAlpha(theme.accent, 0.16) } },
    axisTick: { show: false },
    splitLine: { lineStyle: { color: withAlpha(theme.accent, chartProfile(theme).gridOpacity), type: chartProfile(theme).gridType === 'dashed' ? [3, 5] : 'solid' } },
  }
}

/** 单轴标题：xName 固定写 x 轴、yName 写 y 轴；未设置时不产生多余字段 */
function axisTitle(widget, theme, which) {
  const name = which === 'x' ? widget.xName : widget.yName
  if (name === undefined || name === '') return {}
  return { name, nameTextStyle: { color: theme.text2, fontSize: 11 } }
}

/** 柱体渐变：顶部亮、底部收暗，比纯色更有体积感 */
function barGradient(color, horizontal = false) {
  return {
    type: 'linear',
    x: 0,
    y: 0,
    x2: horizontal ? 1 : 0,
    y2: horizontal ? 0 : 1,
    colorStops: [
      { offset: 0, color: withAlpha(color, 0.98) },
      { offset: 0.62, color: withAlpha(color, 0.72) },
      { offset: 1, color: withAlpha(color, 0.26) },
    ],
  }
}

/** 折线外发光；细线在深底上更容易看清 */
function lineGlow(color, theme) {
  const profile = chartProfile(theme)
  return {
    width: profile.lineWidth,
    color,
    shadowBlur: profile.glow ? 12 * profile.glow : 0,
    shadowColor: profile.glow ? withAlpha(color, 0.6) : 'transparent',
    shadowOffsetY: profile.glow ? 2 : 0,
  }
}

function textWidth(value) {
  let width = 0
  for (const ch of String(value ?? '')) width += /[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/.test(ch) ? 11 : 6.2
  return width
}

/**
 * 类目轴标签：ECharts 默认 interval:'auto' 在标签挤不下时会把一部分直接隐藏
 * （4 个团队名只显示 2 个，看起来像数据缺失）。一律 interval:0，挤的时候转 30°，
 * grid 的 containLabel 会把旋转占的高度算进去。
 */
function categoryAxisLabel(theme, categories) {
  const labels = (categories || []).map(value => String(value ?? ''))
  const longest = labels.reduce((max, text) => Math.max(max, textWidth(text)), 0)
  const label = { ...baseText(theme) }
  // 类别太多（时间点密集）时全量显示只会糊成一片，交给 ECharts 按间隔隐藏
  if (labels.length > 12) return label
  label.interval = 0
  const crowded = (labels.length >= 3 && longest > 44) || (labels.length >= 8 && longest > 26)
  if (crowded) {
    label.rotate = 30
    label.align = 'right'
    label.verticalAlign = 'top'
    label.margin = 8
  }
  return label
}

function categoryAxisLabelPlain(theme, categories) {
  const labels = (categories || []).map(value => String(value ?? ''))
  const label = { ...baseText(theme) }
  if (labels.length <= 12) label.interval = 0
  return label
}

function grid(withLegend) {
  return { left: 10, right: 16, top: withLegend ? 36 : 16, bottom: 8, containLabel: true }
}

function areaGradient(color, strength = 0.28) {
  return {
    type: 'linear',
    x: 0,
    y: 0,
    x2: 0,
    y2: 1,
    colorStops: [
      { offset: 0, color: withAlpha(color, strength) },
      { offset: 0.62, color: withAlpha(color, strength * 0.3) },
      { offset: 1, color: withAlpha(color, 0) },
    ],
  }
}

export function buildChartOption(widget, theme, size = {}) {
  const kind = resolveChartKind(widget)
  const view = widget.kind === kind ? widget : { ...widget, kind }
  return withThemeFont(buildChartOptionBody(view, theme, size), theme)
}


/** 词云：确定性螺旋 + 碰撞检测 + 边界收边，避免词语重叠或被面板裁切。 */
function wordTextWidth(text, fontSize) {
  let width = 0
  for (const ch of String(text)) {
    width += /[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/.test(ch) ? fontSize : fontSize * 0.56
  }
  return width
}

function wordcloudOption(widget, theme, size = {}) {
  const items = (widget.items || []).map((item, index) => ({
    name: item?.name ?? item?.word ?? `词${index + 1}`,
    value: Number(item?.value ?? item?.mentions ?? 0),
  })).filter(item => item.name)
  const sorted = items.sort((a, b) => b.value - a.value)
  const max = Math.max(1, ...sorted.map(item => item.value))
  const min = Math.min(...sorted.map(item => item.value), 0)
  const colors = theme.colors || []
  const n = sorted.length
  const bubble = widget.bubble === true
  // buildChartOption 传入的是面板外框尺寸；扣除 padding/标题栏后才是实际画布
  const W = Math.max(160, (Number(size.w) || 460) - 26)
  const H = Math.max(96, (Number(size.h) || 300) - 66)
  const pad = 6
  const gap = 4
  const boxes = []
  const golden = Math.PI * (3 - Math.sqrt(5))
  const graphic = []
  for (let index = 0; index < n; index += 1) {
    const item = sorted[index]
    const ratio = n <= 1 ? 1 : 1 - index / (n - 1)
    const weight = max === min ? 1 : (item.value - min) / (max - min)
    const baseFont = Math.round(12 + (32 - 12) * Math.max(weight, ratio * 0.55))
    let placed = null
    // 放不下时逐级缩小字号，仍放不下则跳过，宁缺不叠不裁
    for (const scale of [1, 0.86, 0.74, 0.64]) {
      const fontSize = Math.max(10, Math.round(baseFont * scale))
      const textW = wordTextWidth(item.name, fontSize)
      const boxW = textW + (bubble ? fontSize * 1.1 : 6)
      const boxH = fontSize * (bubble ? 1.95 : 1.35) + (bubble ? 2 : 2)
      if (boxW > W - pad * 2 || boxH > H - pad * 2) continue
      const rx = Math.max(0, W / 2 - pad - boxW / 2)
      const ry = Math.max(0, H / 2 - pad - boxH / 2)
      const attempts = 260
      for (let k = 0; k < attempts; k += 1) {
        const angle = k * golden
        const frac = Math.sqrt((k + 0.5) / attempts)
        const cx = W / 2 + Math.cos(angle) * rx * frac
        const cy = H / 2 + Math.sin(angle) * ry * frac
        const box = { x: cx - boxW / 2, y: cy - boxH / 2, w: boxW, h: boxH }
        const hit = boxes.some(other => (
          box.x < other.x + other.w + gap && box.x + box.w + gap > other.x
          && box.y < other.y + other.h + gap && box.y + box.h + gap > other.y
        ))
        if (!hit) { placed = { ...box, cx, cy, fontSize }; break }
      }
      if (placed) break
    }
    if (!placed) continue
    boxes.push(placed)
    const color = colors[index % Math.max(1, colors.length)] || theme.accent
    graphic.push({
      type: 'text',
      left: `${((placed.cx / W) * 100).toFixed(2)}%`,
      top: `${((placed.cy / H) * 100).toFixed(2)}%`,
      style: {
        text: String(item.name),
        fill: color,
        font: `600 ${placed.fontSize}px ${theme.font}`,
        textAlign: 'center',
        textVerticalAlign: 'middle',
        shadowBlur: theme.fx === 'off' ? 0 : 8,
        shadowColor: withAlpha(color, 0.3),
        // 气泡用文字自带的圆角背景，天然以文字为中心，不会像独立 circle 那样偏移
        ...(bubble ? {
          backgroundColor: withAlpha(color, 0.1),
          borderColor: withAlpha(color, 0.4),
          borderWidth: 1,
          borderRadius: 999,
          padding: [Math.round(placed.fontSize * 0.42), Math.round(placed.fontSize * 0.64)],
        } : {}),
      },
    })
  }
  return {
    animation: theme.fx === 'off' ? false : true,
    tooltip: { ...tooltip(theme), show: false },
    graphic,
  }
}

function buildChartOptionBody(widget, theme, size = {}) {
  return enhanceChartOption(buildChartOptionByKind(widget, theme, size), theme)
}

// 地图/飞线/特效散点做形变会糊成一团，只让数据类系列参与过渡
const NO_MORPH = new Set(['map', 'lines', 'effectScatter', 'effectLine', 'graph', 'custom', 'treemap', 'heatmap', 'sankey', 'themeRiver', 'tree', 'sunburst', 'candlestick'])

/**
 * 统一动效：入场补间更长、切状态走缓入缓出，数据系列开 universalTransition。
 * 这些都是纯 JSON，能安全序列化进无状态/有状态产物。
 */
function enhanceChartOption(option, theme = {}) {
  if (!option || typeof option !== 'object') return option
  if (option.animation === false) return option
  option.animationDuration = Math.max(Number(option.animationDuration) || 0, 1100)
  option.animationEasing = option.animationEasing || 'cubicOut'
  option.animationDurationUpdate = Math.max(Number(option.animationDurationUpdate) || 0, 800)
  option.animationEasingUpdate = 'cubicInOut'
  const profile = chartProfile(theme)
  const glow = withAlpha(theme.accent || '#4fd8ff', 0.3 * profile.glow)
  const glow2 = withAlpha(theme.accent2 || theme.accent || '#3cf2c8', 0.42 * profile.glow)
  if (Array.isArray(option.series)) {
    option.series = option.series.map(series => {
      if (!series) return series
      let out = series
      if (!NO_MORPH.has(series.type)) {
        out = { ...out, universalTransition: { enabled: true, divideShape: 'clone' } }
      }
      if (series.type === 'bar') {
        const itemStyle = { ...(out.itemStyle || {}) }
        const radius = itemStyle.borderRadius
        if (typeof radius === 'number' && radius > 0) itemStyle.borderRadius = profile.barRadius
        else if (Array.isArray(radius)) itemStyle.borderRadius = radius.map(v => (v > 0 ? profile.barRadius : 0))
        if (profile.glow) Object.assign(itemStyle, { shadowBlur: 14 * profile.glow, shadowColor: glow, shadowOffsetY: 3 })
        else Object.assign(itemStyle, { shadowBlur: 0, shadowColor: 'transparent' })
        out = { ...out, itemStyle }
      } else if (series.type === 'pie' || series.type === 'funnel') {
        out = { ...out, itemStyle: { ...(out.itemStyle || {}), shadowBlur: profile.glow ? 18 * profile.glow : 0, shadowColor: profile.glow ? glow2 : 'transparent' } }
      } else if (series.type === 'radar') {
        out = { ...out, lineStyle: { ...(out.lineStyle || {}), shadowBlur: profile.glow ? 12 * profile.glow : 0, shadowColor: profile.glow ? glow2 : 'transparent' } }
      }
      return out
    })
  }
  const legendOpt = option.legend
  if (legendOpt && typeof legendOpt === 'object') {
    if (Array.isArray(legendOpt)) legendOpt.forEach(item => { if (item && typeof item === 'object') item.icon = profile.legendIcon })
    else legendOpt.icon = profile.legendIcon
  }
  // fx 档位统一缩放所有外发光（含地图/飞线），off 档连图表补间一起停掉
  if (theme.fx === 'off') {
    option.animation = false
    option.animationDuration = 0
    option.animationDurationUpdate = 0
  }
  const scale = theme.fx ? fxGlowScale(theme.fx) : 1
  return scale === 1 ? option : scaleShadows(option, scale)
}

/** 递归缩放 option 里的 shadowBlur；只处理我们自己加的外发光，不碰其它字段 */
function scaleShadows(value, scale) {
  if (!value || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map(item => scaleShadows(item, scale))
  const out = {}
  for (const key of Object.keys(value)) {
    const item = value[key]
    if (key === 'shadowBlur' && typeof item === 'number') {
      out[key] = Math.round(item * scale * 10) / 10
    }
    else {
      out[key] = scaleShadows(item, scale)
    }
  }
  return out
}

function buildChartOptionByKind(widget, theme, size = {}) {
  const kind = widget.kind || 'line'
  const withLegend = widget.legend !== false && (widget.series?.length || 0) > 1
  switch (kind) {
    case 'line':
    case 'area':
      return lineOption(widget, theme, kind === 'area', size)
    case 'bar':
      return barOption(widget, theme, false, size)
    case 'bar3d':
      return bar3dOption(widget, theme)
    case 'stackedBar':
      return barOption(widget, theme, true, size)
    case 'horizontalBar':
      return horizontalBarOption(widget, theme)
    case 'stackedHorizontalBar':
      return stackedHorizontalBarOption(widget, theme)
    case 'mirrorBar':
      return mirrorBarOption(widget, theme)
    case 'waterfall':
      return waterfallOption(widget, theme)
    case 'pie':
    case 'donut':
      return pieOption(widget, theme, kind === 'donut', size)
    case 'radar':
      return radarOption(widget, theme)
    case 'gauge':
      return gaugeOption(widget, theme)
    case 'ring':
      return ringOption(widget, theme)
    case 'scatter':
      return scatterOption(widget, theme)
    case 'boxplot':
      return boxplotOption(widget, theme)
    case 'funnel':
      return funnelOption(widget, theme)
    case 'heatmap':
      return heatmapOption(widget, theme)
    case 'wordcloud':
      return wordcloudOption(widget, theme, size)
    case 'sankey':
      return sankeyOption(widget, theme, size)
    case 'tree':
      return treeOption(widget, theme)
    case 'sunburst':
      return sunburstOption(widget, theme)
    case 'treemap':
      return treemapOption(widget, theme)
    case 'themeRiver':
      return themeRiverOption(widget, theme)
    case 'candlestick':
      return candlestickOption(widget, theme)
    case 'bullet':
      return bulletOption(widget, theme)
    case 'graph':
      return graphOption(widget, theme)
    case 'combo':
      return comboOption(widget, theme, size)
    default:
      return lineOption(widget, theme, false)
  }
}

/**
 * 热力矩阵：categories 是横轴（如未来 7 天），yCategories 是纵轴（如 13 个区县），
 * series[0].data 使用 [xIndex, yIndex, value] 三元组。值域固定 0–3，
 * 0 无风险 / 1 低 / 2 中 / 3 高，颜色直接取主题语义色，避免把风险等级画成装饰色。
 */
function heatmapOption(widget, theme) {
  const categories = widget.categories || []
  const yCategories = widget.yCategories || []
  const series = (widget.series || []).map((s, i) => ({
    name: s.name || `系列${i + 1}`,
    type: 'heatmap',
    data: s.data || [],
    label: { show: false },
    itemStyle: { borderColor: withAlpha(theme.bg, 0.72), borderWidth: 1 },
    emphasis: {
      itemStyle: {
        borderColor: theme.text,
        borderWidth: 1,
        shadowBlur: 10,
        shadowColor: withAlpha(theme.accent, 0.55),
      },
    },
  }))
  const pieces = [
    { value: 0, label: '无', color: withAlpha(theme.text2, 0.14) },
    { value: 1, label: '低', color: theme.ok },
    { value: 2, label: '中', color: theme.warn },
    { value: 3, label: '高', color: theme.bad },
  ]
  return {
    animationDuration: 700,
    tooltip: { ...tooltip(theme), trigger: 'item' },
    grid: { left: 64, right: 16, top: 12, bottom: 44, containLabel: false },
    xAxis: {
      type: 'category',
      data: categories,
      splitArea: { show: true, areaStyle: { color: [withAlpha(theme.accent, 0.03), 'transparent'] } },
      axisLabel: { ...baseText(theme), interval: 0 },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    yAxis: {
      type: 'category',
      data: yCategories,
      splitArea: { show: true, areaStyle: { color: [withAlpha(theme.accent, 0.03), 'transparent'] } },
      axisLabel: { ...baseText(theme), interval: 0, ...(yCategories.length > 9 ? { fontSize: 9 } : {}) },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    visualMap: {
      type: 'piecewise',
      min: 0,
      max: 3,
      pieces,
      orient: 'horizontal',
      left: 'center',
      bottom: 2,
      itemWidth: 10,
      itemHeight: 10,
      itemGap: 14,
      textStyle: baseText(theme),
      showLabel: true,
    },
    series,
  }
}

/**
 * 桑基/能量流：nodes 可省略 name 之外的字段，links 用 source/target/value。
 * 节点值按入边求和补全；标签直接写「名称 + 数值 + 单位」，避免依赖 formatter 函数
 * （option 要能纯 JSON 序列化进离线产物）。
 */
function sankeyOption(widget, theme, size = {}) {
  const nodesIn = (Array.isArray(widget.nodes) ? widget.nodes : []).filter(n => n && n.name)
  const linksIn = (Array.isArray(widget.links) ? widget.links : []).filter(l => l && l.source && l.target)
  const names = []
  const seen = new Set()
  const addName = name => {
    if (!name || seen.has(name)) return
    seen.add(name)
    names.push(name)
  }
  for (const node of nodesIn) addName(node.name)
  for (const link of linksIn) { addName(link.source); addName(link.target) }

  const inbound = new Map()
  const outbound = new Map()
  const links = []
  for (const link of linksIn) {
    const value = Number(link.value)
    if (!Number.isFinite(value)) continue
    links.push({ source: link.source, target: link.target, value })
    inbound.set(link.target, (inbound.get(link.target) || 0) + value)
    outbound.set(link.source, (outbound.get(link.source) || 0) + value)
  }

  const unit = widget.unit ? String(widget.unit) : ''
  const declared = new Map(nodesIn.map(node => [node.name, node]))
  const data = names.map((name, i) => {
    const node = declared.get(name) || {}
    const own = Number(node.value)
    // 汇点取入边、源点取出边；声明的 value 优先
    const value = Number.isFinite(own) ? own : ((inbound.get(name) || 0) || (outbound.get(name) || 0))
    return {
      name,
      value,
      itemStyle: {
        color: node.color || palette(theme, i),
        borderColor: withAlpha(theme.bg, 0.55),
        borderWidth: 1,
      },
      label: {
        formatter: `${name}\n${compactTotal(value)}${unit ? ` ${unit}` : ''}`,
      },
    }
  })

  const compact = size.w && size.w < 460
  return {
    animationDuration: 900,
    tooltip: { ...tooltip(theme), trigger: 'item' },
    series: [{
      type: 'sankey',
      left: '6%',
      right: '12%',
      top: 10,
      bottom: 10,
      nodeWidth: compact ? 10 : 14,
      nodeGap: size.h && size.h < 220 ? 9 : 14,
      nodeAlign: 'justify',
      draggable: false,
      emphasis: { focus: 'adjacency' },
      itemStyle: { borderWidth: 0 },
      lineStyle: {
        color: 'gradient',
        opacity: 0.42,
        curveness: 0.5,
        shadowBlur: 8,
        shadowColor: withAlpha(theme.accent, 0.22),
      },
      label: {
        color: theme.text2,
        fontSize: compact ? 10 : 11,
        fontFamily: theme.font,
        lineHeight: 15,
      },
      data,
      links,
    }],
  }
}

/** 层级数据 → ECharts tree/sunburst 的 data。 */
function hierarchyData(nodes) {
  return (Array.isArray(nodes) ? nodes : []).filter(node => node && node.name).map(node => {
    const out = { name: String(node.name) }
    if (node.value !== undefined) out.value = Number(node.value)
    if (node.color) out.itemStyle = { color: node.color }
    if (Array.isArray(node.children) && node.children.length) out.children = hierarchyData(node.children)
    return out
  })
}

/** 树图：组织、目录、分类层级。 */
function treeOption(widget, theme) {
  return {
    animationDuration: 700,
    tooltip: { ...tooltip(theme), trigger: 'item' },
    series: [{
      type: 'tree',
      data: hierarchyData(widget.hierarchy),
      layout: 'orthogonal',
      orient: 'LR',
      top: '4%',
      left: '8%',
      bottom: '4%',
      right: '20%',
      symbolSize: 7,
      initialTreeDepth: 2,
      expandAndCollapse: false,
      roam: false,
      label: {
        show: true,
        position: 'left',
        verticalAlign: 'middle',
        align: 'right',
        color: theme.text2,
        fontSize: 10,
        fontFamily: theme.font,
      },
      leaves: {
        label: { show: true, position: 'right', align: 'left', color: theme.text2 },
      },
      itemStyle: { color: withAlpha(theme.accent, 0.85), borderColor: theme.accent2, borderWidth: 1 },
      lineStyle: { color: withAlpha(theme.accent, 0.28), width: 1.2, curveness: 0.5 },
      emphasis: { focus: 'descendant' },
    }],
  }
}

/** 旭日图：层级构成占比。 */
function sunburstOption(widget, theme) {
  return {
    animationDuration: 700,
    tooltip: { ...tooltip(theme), trigger: 'item' },
    series: [{
      type: 'sunburst',
      data: hierarchyData(widget.hierarchy),
      radius: ['10%', '86%'],
      center: ['50%', '52%'],
      nodeClick: false,
      sort: null,
      label: { rotate: 'radial', color: theme.text, fontSize: 10, fontFamily: theme.font },
      itemStyle: { borderColor: theme.bg, borderWidth: 1.5 },
      levels: [
        {},
        { r0: '10%', r: '42%', label: { rotate: 0 } },
        { r0: '42%', r: '70%', label: { align: 'right' } },
        { r0: '70%', r: '86%', label: { position: 'outside', padding: 2, silent: false } },
      ],
      emphasis: { focus: 'ancestor' },
    }],
  }
}

/** 矩形树图：层级构成，面积编码。 */
function treemapOption(widget, theme) {
  return {
    animationDuration: 700,
    tooltip: { ...tooltip(theme), trigger: 'item' },
    series: [{
      type: 'treemap',
      data: hierarchyData(widget.hierarchy),
      roam: false,
      nodeClick: false,
      breadcrumb: { show: false },
      top: 6,
      left: 6,
      right: 6,
      bottom: 6,
      label: { show: true, color: theme.text, fontSize: 11, fontFamily: theme.font, overflow: 'truncate' },
      upperLabel: { show: false },
      itemStyle: { borderColor: theme.bg, borderWidth: 2, gapWidth: 2 },
      levels: [
        { itemStyle: { borderWidth: 0, gapWidth: 2 } },
        { itemStyle: { borderWidth: 0, gapWidth: 2 }, colorSaturation: [0.35, 0.6] },
        { itemStyle: { borderWidth: 0, gapWidth: 1 }, colorSaturation: [0.45, 0.75] },
      ],
      emphasis: { itemStyle: { borderColor: theme.accent2, borderWidth: 2 } },
    }],
  }
}

/** 主题河流：多类别随时间的构成变化。 */
function themeRiverOption(widget, theme) {
  const categories = widget.categories || []
  const series = widget.series || []
  const data = []
  categories.forEach((category, index) => {
    for (const item of series) {
      const value = Number(item.data?.[index])
      if (Number.isFinite(value)) data.push([index, value, item.name || '系列'])
    }
  })
  return {
    animationDuration: 900,
    tooltip: axisTooltip(theme),
    legend: legendFor(theme, series, series.length > 1),
    singleAxis: {
      top: 34,
      bottom: 26,
      left: 12,
      right: 12,
      type: 'category',
      boundaryGap: false,
      data: categories,
      axisLabel: baseText(theme),
      axisLine: { lineStyle: { color: withAlpha(theme.accent, 0.18) } },
      axisTick: { show: false },
      splitLine: { show: false },
    },
    series: [{
      type: 'themeRiver',
      data,
      label: { show: false },
      itemStyle: { opacity: 0.86 },
      emphasis: { focus: 'series' },
      lineStyle: { width: 1 },
    }],
  }
}

/** K 线：开盘/收盘/最低/最高。 */
function candlestickOption(widget, theme) {
  const categories = widget.categories || []
  const series = (widget.series || []).map((item, index) => ({
    name: item.name || `系列${index + 1}`,
    type: 'candlestick',
    data: item.data || [],
    itemStyle: {
      color: theme.ok,
      color0: theme.bad,
      borderColor: theme.ok,
      borderColor0: theme.bad,
      shadowBlur: 10,
      shadowColor: withAlpha(theme.accent, 0.2),
    },
  }))
  return {
    animationDuration: 700,
    tooltip: axisTooltip(theme),
    legend: legendFor(theme, series, series.length > 1),
    grid: grid(series.length > 1),
    xAxis: {
      type: 'category',
      data: categories,
      ...axisCommon(theme),
      axisLabel: categoryAxisLabel(theme, categories),
      splitLine: { show: false },
    },
    yAxis: { type: 'value', scale: true, ...axisCommon(theme), axisLine: { show: false } },
    series,
  }
}

/** 子弹图：横向实际值 + 目标刻度 + 区间底色。 */
function bulletOption(widget, theme) {
  const categories = widget.categories || []
  const series = (widget.series || []).slice(0, 1).map((item, index) => ({
    name: item.name || `系列${index + 1}`,
    type: 'bar',
    barWidth: '46%',
    showBackground: true,
    backgroundStyle: { color: withAlpha(theme.text2, 0.1), borderRadius: 3 },
    itemStyle: {
      borderRadius: 3,
      color: {
        type: 'linear', x: 0, y: 0, x2: 1, y2: 0,
        colorStops: [{ offset: 0, color: withAlpha(theme.accent, 0.95) }, { offset: 1, color: withAlpha(theme.accent2, 0.7) }],
      },
    },
    data: item.data || [],
    ...(Array.isArray(widget.targets) && widget.targets.length
      ? {
          markPoint: {
            symbol: 'rect',
            symbolSize: [3, 16],
            label: { show: false },
            itemStyle: { color: theme.warn, shadowBlur: 8, shadowColor: withAlpha(theme.warn, 0.5) },
            data: categories.map((category, i) => {
              const target = Number(widget.targets[i])
              return Number.isFinite(target) ? { coord: [target, i] } : null
            }).filter(Boolean),
          },
        }
      : {}),
  }))
  return {
    animationDuration: 700,
    tooltip: axisTooltip(theme),
    grid: { ...grid(false), left: 78, right: 24 },
    xAxis: { type: 'value', ...axisCommon(theme), axisLine: { show: false } },
    yAxis: {
      type: 'category',
      data: categories,
      inverse: true,
      ...axisCommon(theme),
      axisLabel: { ...baseText(theme), width: 70, overflow: 'truncate' },
      axisLine: { show: false },
      splitLine: { show: false },
    },
    series,
  }
}

/** 拓扑/关系图：节点 + 边，力导向或环形。 */
function graphOption(widget, theme) {
  const nodesIn = (Array.isArray(widget.nodes) ? widget.nodes : []).filter(node => node && node.name)
  const linksIn = (Array.isArray(widget.links) ? widget.links : []).filter(link => link && link.source && link.target)
  const colors = theme.colors || []
  const maxValue = Math.max(1, ...nodesIn.map(node => Math.abs(Number(node.value)) || 0))
  const nodes = nodesIn.map((node, index) => ({
    name: String(node.name),
    value: Number(node.value) || 0,
    symbolSize: 12 + Math.round(((Math.abs(Number(node.value)) || 0) / maxValue) * 22),
    itemStyle: { color: node.color || colors[index % Math.max(1, colors.length)] || theme.accent },
  }))
  const links = linksIn.map(link => ({
    source: String(link.source),
    target: String(link.target),
    value: Number(link.value) || 0,
  }))
  return {
    animationDuration: 900,
    tooltip: { ...tooltip(theme), trigger: 'item' },
    series: [{
      type: 'graph',
      layout: 'force',
      data: nodes,
      links,
      roam: true,
      draggable: true,
      force: { repulsion: 150, edgeLength: [60, 160], gravity: 0.08 },
      label: { show: true, color: theme.text2, fontSize: 10, fontFamily: theme.font },
      lineStyle: { color: withAlpha(theme.accent, 0.32), width: 1.1, curveness: 0.12 },
      emphasis: { focus: 'adjacency', lineStyle: { width: 2.2 }, itemStyle: { shadowBlur: 18, shadowColor: withAlpha(theme.accent, 0.5) } },
    }],
  }
}

/**
 * 组合图：每个 series 自声明 type（bar / line / area）、axis（0 / 1）、stack、smooth。
 * 右轴只在真有 axis:1 的系列时出现，避免空轴占位置。
 */
function comboOption(widget, theme, size = {}) {
  const categories = widget.categories || []
  const specs = widget.series || []
  const series = specs.map((s, i) => {
    const color = s.color || palette(theme, i)
    const type = s.type === 'line' || s.type === 'area' ? 'line' : 'bar'
    const item = {
      name: s.name || `系列${i + 1}`,
      type,
      yAxisIndex: s.axis === 1 ? 1 : 0,
      data: s.data || [],
    }
    if (s.stack) item.stack = String(s.stack)
    if (type === 'line') {
      item.smooth = s.smooth === true ? true : (s.smooth === false ? false : chartProfile(theme).curve)
      item.showSymbol = false
      item.symbol = 'circle'
      item.symbolSize = 6
      item.lineStyle = lineGlow(color, theme)
      item.itemStyle = { color, borderColor: theme.bg, borderWidth: 1 }
      item.emphasis = { focus: 'series', scale: 1.25 }
      if (s.type === 'area') item.areaStyle = { color: areaGradient(color) }
    }
    else {
      item.barMaxWidth = 18
      item.barCategoryGap = '38%'
      item.itemStyle = {
        borderRadius: item.stack ? 2 : [5, 5, 0, 0],
        color: barGradient(color),
        ...(item.stack ? { borderColor: withAlpha(theme.bg, 0.9), borderWidth: 1 } : {}),
      }
      item.emphasis = { focus: 'series', itemStyle: { shadowBlur: 20, shadowColor: withAlpha(color, 0.45) } }
    }
    return item
  })
  applyMarks(series, widget, theme, categories, size)
  let autoRight = false
  if (!series.some(item => item.yAxisIndex === 1) && series.length > 1) {
    const maxOf = item => Math.max(...(item.data || []).map(v => Math.abs(Number(v))).filter(Number.isFinite), 0)
    const maxes = series.map(maxOf)
    const small = maxes.indexOf(Math.min(...maxes))
    const large = maxes.indexOf(Math.max(...maxes))
    if (small !== large && maxes[large] > 0 && maxes[small] > 0 && maxes[large] / maxes[small] >= 8) {
      series[small].yAxisIndex = 1
      autoRight = true
    }
  }
  const rightUsed = series.some(item => item.yAxisIndex === 1)
  const hasBar = specs.some(s => s.type !== 'line' && s.type !== 'area')
  const names = Array.isArray(widget.axisName) ? widget.axisName : []
  const nameStyle = { color: theme.text2, fontSize: 11 }
  const width = Number(size.w) || 0
  const height = Number(size.h) || 0
  // rect 是面板尺寸，扣掉标题栏才是 ECharts 画布高度
  const bodyH = height > 0 ? Math.max(0, height - 41) : 0
  const compact = bodyH > 0 && bodyH < 150
  // 矮画布放不下 5 档刻度时 ECharts 会把数值标签竖排成一列；降到 2–3 档
  const tickCount = bodyH > 0 && bodyH < 130 ? 2 : (bodyH > 0 && bodyH < 190 ? 3 : 0)
  const showLegend = widget.legend !== false && series.length > 1
  const hasAxisName = Boolean(names[0] || names[1])
  // 短面板把轴标题挪到顶栏左右两角，和图例同一行，给绘图区让出高度；
  // 太窄时轴标题会和图例抢位置，直接省掉，单位仍能在提示框和标题里看到
  const headerNames = compact && hasAxisName && width >= 380
  const keepName = hasAxisName && !compact
  const yBase = axisCommon(theme)
  const yLabel = tickCount ? { ...yBase.axisLabel, hideOverlap: true } : yBase.axisLabel
  const yAxis = [{
    type: 'value',
    ...(keepName && names[0] ? { name: names[0], nameTextStyle: nameStyle, nameGap: 10 } : {}),
    ...yBase,
    axisLabel: yLabel,
    ...(tickCount ? { splitNumber: tickCount } : {}),
    axisLine: { show: false },
  }]
  if (rightUsed) {
    yAxis.push({
      type: 'value',
      ...(keepName && names[1] ? { name: names[1], nameTextStyle: nameStyle, nameGap: 10 } : {}),
      ...yBase,
      axisLabel: yLabel,
      ...(tickCount ? { splitNumber: tickCount } : {}),
      axisLine: { show: false },
      // 右轴不再画一套网格线，避免和左轴叠成双层
      splitLine: { show: false },
    })
    applyAxisRange(yAxis[1], widget, 'y2Min', 'y2Max')
  }
  applyAxisRange(yAxis[0], widget, 'yMin', 'yMax')
  // 轴标题占顶部一行（左/右各一个），图例改到第二行，避免和右轴标题压在一起
  const gridTop = compact
    ? (showLegend ? 24 : 8)
    : showLegend ? (hasAxisName ? 64 : 32) : 14
  const legendBase = legendFor(theme, series, showLegend)
  const legendOption = compact
    ? { ...legendBase, top: 1, ...(showLegend ? { left: 'center', right: undefined } : {}) }
    : { ...legendBase, top: showLegend && hasAxisName ? 18 : 0 }
  const graphic = []
  if (headerNames) {
    if (names[0]) {
      graphic.push({ type: 'text', left: 2, top: 2, style: { text: names[0], fill: theme.text2, font: `11px ${theme.font}` } })
    }
    if (rightUsed && names[1]) {
      // right 定位不会自动右对齐，文字会从右边缘继续往右画而裁掉
      graphic.push({ type: 'text', right: 2, top: 2, style: { text: names[1], fill: theme.text2, font: `11px ${theme.font}`, textAlign: 'right' } })
    }
  }
  return {
    animationDuration: 900,
    tooltip: axisTooltip(theme),
    legend: legendOption,
    grid: { ...grid(showLegend), top: gridTop },
    xAxis: {
      type: 'category',
      boundaryGap: hasBar,
      data: categories,
      ...axisCommon(theme),
      axisLabel: categoryAxisLabel(theme, categories),
      splitLine: { show: false },
    },
    yAxis,
    ...(graphic.length ? { graphic } : {}),
    series,
  }
}

/** 组合图/折线/柱状共用的标注与轴范围。 */
function applyAxisRange(axis, widget, minKey, maxKey) {
  if (Number.isFinite(widget[minKey])) axis.min = widget[minKey]
  if (Number.isFinite(widget[maxKey])) axis.max = widget[maxKey]
  return axis
}

function mergeMark(seriesItem, key, markData) {
  if (!markData.length) return
  const existing = seriesItem[key] && typeof seriesItem[key] === 'object' ? seriesItem[key] : {}
  const data = Array.isArray(existing.data) ? existing.data.slice() : []
  seriesItem[key] = { ...existing, data: [...data, ...markData] }
}

/** 数据叙事标注：peak / valley / target / threshold / anomaly → markPoint / markLine */
function applyAnnotations(series, widget, theme, categories = []) {
  const list = Array.isArray(widget.annotations) ? widget.annotations : []
  if (!list.length) return
  const toneColor = (tone, fallback) => {
    if (tone === 'ok') return theme.ok
    if (tone === 'warn') return theme.warn
    if (tone === 'bad') return theme.bad
    if (tone === 'info') return theme.info || theme.accent2
    if (tone === 'accent') return theme.accent
    return fallback
  }
  for (const annotation of list.slice(0, 8)) {
    if (!annotation || typeof annotation !== 'object') continue
    const index = Number.isInteger(annotation.series) ? annotation.series : 0
    const item = series[index]
    if (!item) continue
    const data = Array.isArray(item.data) ? item.data : []
    const valueAt = i => {
      const raw = data[i]
      const value = raw && typeof raw === 'object' ? raw.value : raw
      return Number(value)
    }
    const coordOf = i => [categories[i] ?? String(i), valueAt(i)]
    const type = annotation.type
    if (type === 'peak' || type === 'valley') {
      let best = -1
      let bestValue = type === 'peak' ? -Infinity : Infinity
      for (let i = 0; i < data.length; i += 1) {
        const value = valueAt(i)
        if (!Number.isFinite(value)) continue
        if ((type === 'peak' && value > bestValue) || (type === 'valley' && value < bestValue)) {
          best = i
          bestValue = value
        }
      }
      if (best < 0) continue
      const color = annotation.color || toneColor(annotation.tone, type === 'peak' ? theme.accent2 : theme.ok)
      mergeMark(item, 'markPoint', [{
        coord: coordOf(best),
        name: annotation.label || (type === 'peak' ? '峰值' : '谷值'),
        value: bestValue,
        symbolSize: 9,
        itemStyle: { color },
        label: {
          show: true,
          position: type === 'peak' ? 'top' : 'bottom',
          formatter: `${annotation.label || (type === 'peak' ? '峰值' : '谷值')} {c}${annotation.tone ? '' : ''}`,
          color: theme.text,
          fontSize: 10,
        },
      }])
      continue
    }
    if (type === 'anomaly') {
      const threshold = Number(annotation.value)
      if (!Number.isFinite(threshold)) continue
      const below = annotation.direction === 'below'
      const color = annotation.color || toneColor(annotation.tone, theme.bad)
      const points = []
      for (let i = 0; i < data.length && points.length < 4; i += 1) {
        const value = valueAt(i)
        if (!Number.isFinite(value)) continue
        if (below ? value <= threshold : value >= threshold) {
          points.push({
            coord: coordOf(i),
            name: annotation.label || '异常',
            value,
            symbolSize: 9,
            itemStyle: { color, shadowBlur: 12, shadowColor: withAlpha(color, 0.6) },
            label: { show: true, position: 'top', formatter: `${annotation.label || '异常'} {c}`, color, fontSize: 10 },
          })
        }
      }
      mergeMark(item, 'markPoint', points)
      continue
    }
    if (type === 'target' || type === 'threshold') {
      const value = Number(annotation.value)
      if (!Number.isFinite(value)) continue
      const color = annotation.color || toneColor(annotation.tone, type === 'target' ? theme.ok : theme.warn)
      const axisKey = annotation.xAxis !== undefined ? 'xAxis' : 'yAxis'
      const axisValue = annotation.xAxis !== undefined ? annotation.xAxis : value
      const name = annotation.label || (type === 'target' ? '目标' : '阈值')
      mergeMark(item, 'markLine', [{
        [axisKey]: axisValue,
        name,
        symbol: 'none',
        lineStyle: { color, width: 1.2, type: type === 'threshold' ? 'dashed' : 'solid' },
        label: { show: true, formatter: `${name} ${axisValue}`, color, fontSize: 10, position: 'insideEndTop' },
      }])
    }
  }
}

/**
 * 自动标注：大面板里的单序列趋势图，如果没有手写 annotations，
 * 自动补峰值 / 谷值两个叙事点；数据过于平坦时不标注，避免视觉噪声。
 */
function applyAutoAnnotations(series, widget, theme, categories = [], size = {}) {
  if (widget.autoAnnotate === false) return
  if (Array.isArray(widget.annotations)) return
  const kind = widget.kind || 'line'
  if (!['line', 'area', 'bar', 'combo'].includes(kind)) return
  const width = Number(size.w) || 0
  const height = Number(size.h) || 0
  if (width && width < 380) return
  if (height && height < 180) return
  const dataSeries = series.filter(item => item && ['line', 'bar'].includes(item.type) && Array.isArray(item.data) && item.data.length >= 5)
  if (dataSeries.length !== 1) return
  const item = dataSeries[0]
  const seriesIndex = series.indexOf(item)
  const values = []
  for (let i = 0; i < item.data.length; i += 1) {
    const raw = item.data[i]
    const value = Number(raw && typeof raw === 'object' ? raw.value : raw)
    if (Number.isFinite(value)) values.push({ i, value })
  }
  if (values.length < 5) return
  let max = values[0]
  let min = values[0]
  for (const entry of values) {
    if (entry.value > max.value) max = entry
    if (entry.value < min.value) min = entry
  }
  const range = max.value - min.value
  if (range <= Math.max(1e-9, Math.max(Math.abs(max.value), Math.abs(min.value)) * 0.035)) return
  if (max.i === min.i) return
  const annotations = [
    { type: 'peak', series: seriesIndex, label: '峰值', tone: 'accent' },
    { type: 'valley', series: seriesIndex, label: '谷值', tone: 'ok' },
  ]
  applyAnnotations(series, { ...widget, annotations }, theme, categories)
}

function applyMarks(series, widget, theme = null, categories = [], size = {}) {
  const apply = (conf, key) => {
    const list = Array.isArray(conf) ? conf : (conf ? [conf] : [])
    for (const item of list) {
      if (!item || typeof item !== 'object') continue
      const index = Number.isInteger(item.series) ? item.series : 0
      if (!series[index]) continue
      const { series: _ignored, ...config } = item
      series[index][key] = { ...(series[index][key] || {}), ...config }
    }
  }
  apply(widget.markPoint, 'markPoint')
  apply(widget.markLine, 'markLine')
  if (widget.selectedYear !== undefined && series[0]) {
    const line = series[0].markLine = series[0].markLine || {}
    const data = Array.isArray(line.data) ? line.data.slice() : []
    data.push({ xAxis: String(widget.selectedYear) })
    line.data = data
  }
  if (theme) applyAnnotations(series, widget, theme, categories)
  if (theme) applyAutoAnnotations(series, widget, theme, categories, size)
  return series
}

function lineOption(widget, theme, area, size = {}) {
  const categories = widget.categories || []
  const total = (widget.series || []).length
  const series = (widget.series || []).map((s, i) => {
    const color = s.color || palette(theme, i)
    // 单序列折线也铺一层很淡的面积渐变，避免细线悬在空画布里
    const profile = chartProfile(theme)
    const fill = area ? areaGradient(color, 0.28 * profile.areaScale) : (total === 1 ? areaGradient(color, 0.1 * profile.areaScale) : undefined)
    return {
      name: s.name || `系列${i + 1}`,
      type: 'line',
      smooth: widget.smooth === false ? false : (widget.smooth === true ? true : chartProfile(theme).curve),
      // null 表示当月缺失：断点，不用直线把缺口连起来
      connectNulls: false,
      showSymbol: false,
      symbol: 'circle',
      symbolSize: 6,
      lineStyle: lineGlow(color, theme),
      itemStyle: { color, borderColor: theme.bg, borderWidth: 1 },
      emphasis: { focus: 'series', scale: 1.25 },
      areaStyle: fill ? { color: fill } : undefined,
      data: s.data || [],
    }
  })
  const showLegend = widget.legend !== false && series.length > 1
  applyMarks(series, widget, theme, categories, size)
  return {
    animationDuration: 900,
    tooltip: axisTooltip(theme),
    legend: legendFor(theme, series, showLegend),
    grid: grid(showLegend),
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: categories,
      ...axisCommon(theme),
      axisLabel: categoryAxisLabel(theme, categories),
      splitLine: { show: false },
      ...axisTitle(widget, theme, 'x'),
    },
    yAxis: applyAxisRange(
      { type: 'value', ...axisCommon(theme), axisLine: { show: false }, ...axisTitle(widget, theme, 'y') },
      widget,
      'yMin',
      'yMax',
    ),
    series,
  }
}

function barOption(widget, theme, stacked, size = {}) {
  const categories = widget.categories || []
  const series = (widget.series || []).map((s, i) => {
    const color = s.color || palette(theme, i)
    return {
      name: s.name || `系列${i + 1}`,
      type: 'bar',
      stack: stacked ? 'total' : undefined,
      barMaxWidth: 18,
      barCategoryGap: '38%',
      itemStyle: {
        borderRadius: stacked ? 2 : [5, 5, 0, 0],
        color: barGradient(color),
        ...(stacked ? { borderColor: withAlpha(theme.bg, 0.9), borderWidth: 1 } : {}),
      },
      emphasis: { focus: 'series', itemStyle: { shadowBlur: 20, shadowColor: withAlpha(color, 0.45) } },
      data: s.data || [],
    }
  })
  const showLegend = widget.legend !== false && series.length > 1
  applyMarks(series, widget, theme, categories, size)
  return {
    animationDuration: 900,
    tooltip: axisTooltip(theme),
    legend: legendFor(theme, series, showLegend),
    grid: grid(showLegend),
    xAxis: {
      type: 'category',
      data: categories,
      ...axisCommon(theme),
      axisLabel: categoryAxisLabel(theme, categories),
      splitLine: { show: false },
      ...axisTitle(widget, theme, 'x'),
    },
    yAxis: applyAxisRange(
      { type: 'value', ...axisCommon(theme), axisLine: { show: false }, ...axisTitle(widget, theme, 'y') },
      widget,
      'yMin',
      'yMax',
    ),
    series,
  }
}

/**
 * 伪 3D 柱：渐变柱体 + 顶面椭圆盖。
 * 不用 echarts-gl（体积大且需要 WebGL），用 pictorialBar 叠在柱顶画出体积感，
 * 离屏渲染和截图都稳定。
 */
function bar3dOption(widget, theme) {
  const categories = widget.categories || []
  const specs = widget.series || []
  const names = specs.map((s, i) => s.name || `系列${i + 1}`)
  const bars = []
  const caps = []
  specs.forEach((s, i) => {
    const color = s.color || palette(theme, i)
    bars.push({
      name: names[i],
      type: 'bar',
      barMaxWidth: 16,
      barGap: '32%',
      itemStyle: {
        borderRadius: [3, 3, 0, 0],
        color: {
          type: 'linear',
          x: 0,
          y: 0,
          x2: 0,
          y2: 1,
          colorStops: [
            { offset: 0, color: withAlpha(color, 1) },
            { offset: 0.55, color: withAlpha(color, 0.8) },
            { offset: 1, color: withAlpha(color, 0.26) },
          ],
        },
        shadowBlur: 9,
        shadowColor: withAlpha(color, 0.3),
        shadowOffsetY: 4,
      },
      emphasis: { focus: 'series' },
      data: s.data || [],
    })
    // 顶盖与柱体同数据：symbolPosition:end 会贴到每根柱子的顶端
    caps.push({
      name: `__cap${i}`,
      type: 'pictorialBar',
      symbol: 'circle',
      symbolSize: [15, 6.5],
      symbolOffset: [0, -3],
      symbolPosition: 'end',
      z: 3,
      silent: true,
      tooltip: { show: false },
      legendHoverLink: false,
      itemStyle: { color, shadowBlur: 6, shadowColor: withAlpha(color, 0.45) },
      data: (s.data || []).map(value => value ?? null),
    })
  })
  return {
    animationDuration: 900,
    tooltip: axisTooltip(theme),
    // 图例只列真实系列，顶盖不进去
    legend: { ...legend(theme, widget.legend !== false && specs.length > 1), data: names },
    grid: grid(widget.legend !== false && specs.length > 1),
    xAxis: {
      type: 'category',
      data: categories,
      ...axisCommon(theme),
      axisLabel: categoryAxisLabel(theme, categories),
      splitLine: { show: false },
      ...axisTitle(widget, theme, 'x'),
    },
    yAxis: { type: 'value', ...axisCommon(theme), axisLine: { show: false }, ...axisTitle(widget, theme, 'y') },
    series: [...bars, ...caps],
  }
}

function horizontalBarOption(widget, theme) {
  const categories = widget.categories || []
  const series = (widget.series || []).map((s, i) => {
    const color = s.color || palette(theme, i)
    return {
      name: s.name || `系列${i + 1}`,
      type: 'bar',
      barMaxWidth: 14,
      barCategoryGap: '40%',
      itemStyle: {
        borderRadius: [0, 5, 5, 0],
        color: barGradient(color, true),
      },
      emphasis: { focus: 'series', itemStyle: { shadowBlur: 16, shadowColor: withAlpha(color, 0.42) } },
      data: s.data || [],
    }
  })
  return {
    animationDuration: 900,
    tooltip: axisTooltip(theme),
    legend: legendFor(theme, series, widget.legend !== false && series.length > 1),
    grid: { left: 8, right: 26, top: series.length > 1 ? 32 : 12, bottom: 6, containLabel: true },
    xAxis: { type: 'value', ...axisCommon(theme), axisLine: { show: false }, ...axisTitle(widget, theme, 'x') },
    yAxis: {
      type: 'category',
      inverse: true,
      data: categories,
      ...axisCommon(theme),
      // 横向条形图的类目在纵轴，逐行堆叠不会互相压住，但默认同样会隐藏多余标签
      axisLabel: categoryAxisLabelPlain(theme, categories),
      splitLine: { show: false },
      ...axisTitle(widget, theme, 'y'),
    },
    series,
  }
}

/**
 * 横向 100% 堆叠条：C05 区域年龄结构这类「同一条里看构成」的场景。
 * percent:true 时按类目归一化到 100；最后一段用 100 减去前几段，保证合计正好 100。
 */
function stackedHorizontalBarOption(widget, theme) {
  const categories = widget.categories || []
  const specs = widget.series || []
  const percent = widget.percent === true
  const totals = categories.map((_, idx) => specs.reduce(
    (sum, s) => sum + (Number(s.data?.[idx]) || 0),
    0,
  ))
  const series = specs.map((s, si) => {
    const color = s.color || palette(theme, si)
    const last = si === specs.length - 1
    const data = (s.data || []).map((value, idx) => {
      const raw = Number(value)
      if (!Number.isFinite(raw)) return null
      if (!percent) return raw
      if (!totals[idx]) return null
      if (last) {
        const prev = specs.slice(0, -1).reduce((sum, sp) => {
          const v = Number(sp.data?.[idx])
          return sum + (Number.isFinite(v) ? Math.round((v / totals[idx]) * 10000) / 100 : 0)
        }, 0)
        return Math.round((100 - prev) * 100) / 100
      }
      return Math.round((raw / totals[idx]) * 10000) / 100
    })
    return {
      name: s.name || `系列${si + 1}`,
      type: 'bar',
      stack: 'total',
      barMaxWidth: 18,
      itemStyle: {
        borderRadius: si === 0 ? [3, 0, 0, 3] : last ? [0, 3, 3, 0] : 0,
        color: barGradient(color, true),
        borderColor: withAlpha(theme.bg, 0.9),
        borderWidth: 1,
      },
      label: last && percent
        ? { show: true, position: 'insideRight', formatter: '{c}%', color: onAccentColor(color), fontSize: 10.5, fontWeight: 700 }
        : undefined,
      emphasis: { focus: 'series' },
      data,
    }
  })
  const showLegend = widget.legend !== false && series.length > 1
  return {
    animationDuration: 900,
    tooltip: axisTooltip(theme),
    legend: legendFor(theme, series, showLegend),
    grid: { left: 8, right: 26, top: showLegend ? 32 : 12, bottom: 6, containLabel: true },
    xAxis: {
      type: 'value',
      min: 0,
      ...(percent ? { max: 100 } : {}),
      ...axisCommon(theme),
      axisLine: { show: false },
      ...(percent ? { axisLabel: { ...baseText(theme), formatter: '{value}%' } } : {}),
      ...axisTitle(widget, theme, 'x'),
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: categories,
      ...axisCommon(theme),
      axisLabel: categoryAxisLabelPlain(theme, categories),
      axisLine: { show: false },
      splitLine: { show: false },
      ...axisTitle(widget, theme, 'y'),
    },
    series,
  }
}

/**
 * 镜像人口谱：左侧男性、右侧女性，共用绝对刻度。
 * 用两个相邻 grid 各自承载一个 value 轴，避免把男性数据写成负数后
 * 让坐标轴出现 -50000 这类误导性刻度（轴标签无法用纯 JSON 取绝对值）。
 */
function mirrorBarOption(widget, theme) {
  const categories = widget.categories || []
  const specs = widget.series || []
  const male = specs[0] || { name: '男性', data: [] }
  const female = specs[1] || { name: '女性', data: [] }
  const values = [...(male.data || []), ...(female.data || [])]
    .map(Number)
    .filter(value => Number.isFinite(value))
  const max = Number.isFinite(widget.max) ? widget.max : Math.max(1, ...values)
  const colors = theme.colors || []
  const maleColor = male.color || colors[1] || palette(theme, 0)
  const femaleColor = female.color || colors[2] || palette(theme, 1)
  const showLegend = widget.legend !== false
  const valueAxis = {
    type: 'value',
    min: 0,
    max,
    ...axisCommon(theme),
    axisLine: { show: false },
    splitNumber: 3,
  }
  const categoryAxis = {
    type: 'category',
    inverse: true,
    data: categories,
    axisLine: { show: false },
    axisTick: { show: false },
    splitLine: { show: false },
  }
  return {
    animationDuration: 900,
    tooltip: { ...tooltip(theme), trigger: 'item' },
    legend: showLegend
      ? { ...legend(theme, true), data: [male.name || '男性', female.name || '女性'] }
      : { show: false },
    // 中间留一条窄槽放类目名：标签不压在从中心往外伸的条形上
    grid: [
      { left: 6, right: '46%', top: showLegend ? 30 : 8, bottom: 6, containLabel: true },
      { left: '54%', right: 16, top: showLegend ? 30 : 8, bottom: 6, containLabel: true },
    ],
    xAxis: [
      { ...valueAxis, gridIndex: 0, inverse: true },
      { ...valueAxis, gridIndex: 1, splitLine: { show: false } },
    ],
    yAxis: [
      {
        ...categoryAxis,
        gridIndex: 0,
        position: 'right',
        axisLabel: {
          ...baseText(theme),
          interval: 0,
          inside: false,
          align: 'left',
          margin: 3,
          color: theme.text,
          fontSize: 11.5,
        },
      },
      { ...categoryAxis, gridIndex: 1, axisLabel: { show: false } },
    ],
    series: [
      {
        name: male.name || '男性',
        type: 'bar',
        xAxisIndex: 0,
        yAxisIndex: 0,
        barMaxWidth: 16,
        itemStyle: { borderRadius: [4, 0, 0, 4], color: barGradient(maleColor, true) },
        emphasis: { focus: 'series' },
        data: male.data || [],
      },
      {
        name: female.name || '女性',
        type: 'bar',
        xAxisIndex: 1,
        yAxisIndex: 1,
        barMaxWidth: 16,
        itemStyle: { borderRadius: [0, 4, 4, 0], color: barGradient(femaleColor, true) },
        emphasis: { focus: 'series' },
        data: female.data || [],
      },
    ],
  }
}

/**
 * 瀑布图：第一条系列的数据是 [期初, +出生, -死亡, ... , 期末]。
 * 首尾视为存量（从 0 画全高），中间视为有符号增量，用透明底座浮在累计值上。
 * 人口动辄百万，坐标轴按累计值的范围收窄，否则几百人的增减在高柱上看不见。
 */
function waterfallOption(widget, theme) {
  const categories = widget.categories || []
  const raw = (widget.series?.[0]?.data || []).map(Number)
  const n = Math.min(categories.length || raw.length, raw.length)
  const cats = categories.slice(0, n)
  const data = raw.slice(0, n)
  const base = []
  const inc = []
  const dec = []
  const tot = []
  let running = 0
  let minRunning = Infinity
  let maxRunning = -Infinity
  for (let i = 0; i < n; i += 1) {
    if (i === 0 || i === n - 1) {
      running = data[i]
      base.push(0)
      tot.push(data[i])
      inc.push(null)
      dec.push(null)
    }
    else if (data[i] >= 0) {
      base.push(running)
      inc.push(data[i])
      dec.push(null)
      tot.push(null)
      running += data[i]
    }
    else {
      const next = running + data[i]
      base.push(next)
      inc.push(null)
      dec.push(Math.abs(data[i]))
      tot.push(null)
      running = next
    }
    if (Number.isFinite(running)) {
      minRunning = Math.min(minRunning, running)
      maxRunning = Math.max(maxRunning, running)
    }
  }
  const span = Math.max(1, maxRunning - minRunning)
  const pad = Math.max(span * 0.35, Math.abs(maxRunning) * 0.0004)
  const min = Math.max(0, (Number.isFinite(minRunning) ? minRunning : 0) - pad)
  const max = (Number.isFinite(maxRunning) ? maxRunning : 100) + pad
  const stack = { type: 'bar', stack: 'wf', barMaxWidth: 22, emphasis: { focus: 'series' } }
  const label = { show: true, fontSize: 10.5, fontWeight: 700 }
  return {
    animationDuration: 900,
    tooltip: { ...tooltip(theme), trigger: 'item' },
    legend: { show: false },
    grid: { left: 10, right: 16, top: 18, bottom: 6, containLabel: true },
    xAxis: {
      type: 'category',
      data: cats,
      ...axisCommon(theme),
      axisLabel: categoryAxisLabel(theme, cats),
      splitLine: { show: false },
    },
    yAxis: {
      type: 'value',
      min,
      max,
      ...axisCommon(theme),
      axisLine: { show: false },
      axisLabel: { show: false },
      splitNumber: 3,
    },
    series: [
      {
        ...stack,
        name: '__wf-base',
        silent: true,
        tooltip: { show: false },
        itemStyle: { color: 'transparent' },
        data: base,
      },
      {
        ...stack,
        name: '增加',
        itemStyle: { borderRadius: [3, 3, 0, 0], color: barGradient(theme.ok, false) },
        label: { ...label, position: 'top', formatter: '+{c}', color: theme.ok },
        data: inc,
      },
      {
        ...stack,
        name: '减少',
        itemStyle: { borderRadius: [0, 0, 3, 3], color: barGradient(theme.bad, false) },
        label: { ...label, position: 'bottom', formatter: '-{c}', color: theme.bad },
        data: dec,
      },
      {
        ...stack,
        name: '合计',
        itemStyle: { borderRadius: [3, 3, 0, 0], color: barGradient(theme.accent, false) },
        label: { ...label, position: 'top', formatter: '{c}', color: theme.text2 },
        data: tot,
      },
    ],
  }
}

function pieOption(widget, theme, donut, size = {}) {
  const items = widget.items || []
  // 小面板把环收窄一点，避免环壁太薄；大面板留出更明显的环宽
  const short = Math.min(Number(size.w) || 0, Number(size.h) || 0)
  const inner = short && short < 240 ? '52%' : short && short > 340 ? '58%' : '55%'
  const radius = donut ? [inner, '78%'] : ['0%', '74%']
  const total = items.reduce((sum, item) => sum + (Number(item.value) || 0), 0)
  // 占比类环形图合计固定 100，不必把「100」再写进圆心
  const showTotal = donut && total >= 10 && Math.abs(total - 100) > 0.01 && short >= 150
  const callout = widget.labelMode === 'callout'
  return {
    animationDuration: 900,
    ...(showTotal ? {
      graphic: [
        {
          type: 'text', left: 'center', top: '42%', silent: true,
          style: {
            text: compactTotal(total), fill: theme.text, fontSize: 20, fontWeight: 700,
            fontFamily: theme.font, textAlign: 'center',
          },
        },
        {
          type: 'text', left: 'center', top: '54%', silent: true,
          style: {
            text: '总计', fill: theme.text2, fontSize: 10, letterSpacing: 2,
            fontFamily: theme.font, textAlign: 'center',
          },
        },
      ],
    } : {}),
    tooltip: { ...tooltip(theme), trigger: 'item', formatter: '{b}<br/>{c}（{d}%）' },
    // 图例由 widgets.mjs 用 HTML 渲染（需要同时显示数值），这里始终关闭
    legend: { show: false },
    series: [
      {
        type: 'pie',
        radius,
        center: ['50%', '52%'],
        avoidLabelOverlap: true,
        padAngle: 1.2,
        itemStyle: { borderColor: withAlpha(theme.bg, 0.9), borderWidth: 1.5, borderRadius: 2 },
        label: callout
          ? { show: true, formatter: '{b}\n{d}%', color: theme.text2, fontSize: 11, lineHeight: 15 }
          : { show: false },
        labelLine: callout
          ? { show: true, length: 10, length2: 8, lineStyle: { color: theme.muted } }
          : { show: false },
        labelLayout: callout ? { hideOverlap: true } : undefined,
        emphasis: { scale: true, scaleSize: 5, itemStyle: { shadowBlur: 22, shadowColor: withAlpha(theme.accent, 0.32) } },
        data: items.map((it, i) => ({
          name: it.name,
          value: it.value,
          itemStyle: { color: it.color || palette(theme, i) },
        })),
      },
    ],
  }
}

function radarOption(widget, theme) {
  const indicators = widget.indicators || []
  const series = (widget.series || []).map((s, i) => {
    const color = s.color || palette(theme, i)
    return {
      name: s.name || `系列${i + 1}`,
      type: 'radar',
      symbolSize: 4,
      lineStyle: lineGlow(color, theme),
      itemStyle: { color },
      areaStyle: { color: withAlpha(color, 0.18) },
      data: [{ value: s.data || [] }],
    }
  })
  return {
    animationDuration: 900,
    tooltip: tooltip(theme),
    legend: { ...legend(theme, series.length > 1), data: series.map(s => s.name) },
    radar: {
      center: ['50%', '54%'],
      radius: '64%',
      splitNumber: 4,
      indicator: indicators.map(it => ({ name: it.name, max: it.max ?? 100 })),
      axisName: { color: theme.text2, fontSize: 11 },
      splitLine: { lineStyle: { color: withAlpha(theme.accent, 0.15) } },
      splitArea: {
        areaStyle: {
          color: [withAlpha(theme.accent, 0.035), withAlpha(theme.accent, 0.01)],
        },
      },
      axisLine: { lineStyle: { color: withAlpha(theme.accent, 0.15) } },
    },
    series,
  }
}

function gaugeOption(widget, theme) {
  const max = parseNumber(widget.max) ?? 100
  const value = parseNumber(widget.value) ?? 0
  const unit = widget.unit || ''
  const color = widget.color || theme.accent
  // half:true 画半圆仪表盘（180°→0°），放在矮面板里更透气
  const half = widget.half === true
  const startAngle = half ? 180 : 210
  const endAngle = half ? 0 : -30
  const arcColor = {
    type: 'linear',
    x: 0,
    y: 0,
    x2: 1,
    y2: 0,
    colorStops: [
      { offset: 0, color: withAlpha(color, 0.55) },
      { offset: 1, color },
    ],
  }
  return {
    animationDuration: 1000,
    series: [
      {
        type: 'gauge',
        startAngle,
        endAngle,
        min: 0,
        max,
        radius: half ? '88%' : '75%',
        center: half ? ['50%', '68%'] : ['50%', '52%'],
        progress: { show: true, width: 10, roundCap: true, itemStyle: { color: arcColor } },
        axisLine: { roundCap: true, lineStyle: { width: 10, color: [[1, withAlpha(theme.accent, 0.12)]] } },
        pointer: { show: false },
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: { show: false },
        anchor: { show: false },
        detail: {
          valueAnimation: true,
          offsetCenter: half ? [0, '-14%'] : [0, '2%'],
          fontSize: 34,
          fontWeight: 700,
          color: theme.text,
          formatter: `{value}${unit}`,
        },
        title: { show: false },
        data: [{ value }],
      },
    ],
  }
}

/** 整圆环仪表：细环 + 中心数值，比 240° gauge 更适合并排展示多项水位 */
function ringOption(widget, theme) {
  const max = parseNumber(widget.max) ?? 100
  const value = parseNumber(widget.value) ?? 0
  const unit = widget.unit || ''
  const color = widget.color || theme.accent
  const arcColor = {
    type: 'linear',
    x: 0,
    y: 0,
    x2: 1,
    y2: 1,
    colorStops: [
      { offset: 0, color: withAlpha(color, 0.6) },
      { offset: 1, color },
    ],
  }
  return {
    animationDuration: 1000,
    series: [
      {
        type: 'gauge',
        startAngle: 90,
        endAngle: -270,
        min: 0,
        max,
        radius: '70%',
        center: ['50%', '50%'],
        progress: {
          show: true,
          width: 8,
          roundCap: true,
          itemStyle: { color: arcColor, shadowBlur: 12, shadowColor: withAlpha(color, 0.5) },
        },
        axisLine: { roundCap: true, lineStyle: { width: 8, color: [[1, withAlpha(theme.accent, 0.1)]] } },
        pointer: { show: false },
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: { show: false },
        anchor: { show: false },
        title: widget.hint
          ? { show: true, offsetCenter: [0, '34%'], fontSize: 11, color: theme.text2 }
          : { show: false },
        detail: {
          valueAnimation: true,
          offsetCenter: [0, '2%'],
          fontSize: 34,
          fontWeight: 700,
          color: theme.text,
          formatter: `{value}${unit}`,
        },
        data: [{ value, name: widget.hint || '' }],
      },
    ],
  }
}

function scatterOption(widget, theme) {
  const series = (widget.series || []).map((s, i) => {
    const color = s.color || palette(theme, i)
    return {
      name: s.name || `系列${i + 1}`,
      type: 'scatter',
      symbolSize: s.size || 9,
      itemStyle: { color: withAlpha(color, 0.85), shadowBlur: 10, shadowColor: withAlpha(color, 0.5) },
      data: s.data || [],
    }
  })
  const showLegend = widget.legend !== false && series.length > 1
  return {
    animationDuration: 900,
    tooltip: { ...tooltip(theme), trigger: 'item' },
    legend: legendFor(theme, series, showLegend),
    grid: grid(showLegend),
    xAxis: {
      type: 'value',
      ...axisCommon(theme),
      ...axisTitle(widget, theme, 'x'),
    },
    yAxis: {
      type: 'value',
      ...axisCommon(theme),
      axisLine: { show: false },
      ...axisTitle(widget, theme, 'y'),
    },
    series,
  }
}


/** 箱线图：categories 为类别轴，series[].data 为 [min, Q1, median, Q3, max] 五数概括 */
function boxplotOption(widget, theme) {
  const categories = widget.categories || []
  const series = (widget.series || []).map((s, i) => {
    const color = s.color || palette(theme, i)
    return {
      name: s.name || `系列${i + 1}`,
      type: 'boxplot',
      boxWidth: [18, 42],
      itemStyle: {
        color: withAlpha(color, 0.22),
        borderColor: color,
        borderWidth: 1.6,
        shadowBlur: 8,
        shadowColor: withAlpha(color, 0.35),
      },
      emphasis: { itemStyle: { borderWidth: 2.2 } },
      data: (s.data || []).map(point => Array.isArray(point) && point.length >= 5
        ? point.slice(0, 5).map(value => Number(value))
        : null),
    }
  })
  const showLegend = widget.legend !== false && series.length > 1
  return {
    animationDuration: 900,
    tooltip: { ...tooltip(theme), trigger: 'item' },
    legend: legendFor(theme, series, showLegend),
    grid: grid(showLegend),
    xAxis: {
      type: 'category',
      data: categories,
      ...axisCommon(theme),
      axisLabel: categoryAxisLabel(theme, categories),
      splitLine: { show: false },
      ...axisTitle(widget, theme, 'x'),
    },
    yAxis: applyAxisRange(
      { type: 'value', ...axisCommon(theme), axisLine: { show: false }, ...axisTitle(widget, theme, 'y') },
      widget,
      'yMin',
      'yMax',
    ),
    series,
  }
}

function funnelOption(widget, theme) {
  const items = widget.items || []
  const outside = widget.labelMode === 'outside'
  return {
    animationDuration: 900,
    tooltip: { ...tooltip(theme), trigger: 'item', formatter: '{b}<br/>{c}（{d}%）' },
    legend: { ...legend(theme, widget.legend !== false), orient: 'vertical', right: 4, top: 'center' },
    series: [
      {
        type: 'funnel',
        left: '6%',
        right: outside ? '34%' : '28%',
        top: 10,
        bottom: 10,
        minSize: '28%',
        gap: 2,
        label: outside
          ? {
            show: true,
            position: 'right',
            color: theme.text2,
            fontSize: 11,
            formatter: '{b} {c}（{d}%）',
          }
          : {
            color: theme.mode === 'light' ? '#fff' : theme.bg,
            fontSize: 11,
            fontWeight: 600,
            position: 'inside',
          },
        labelLine: outside ? { show: true, length: 10, length2: 8 } : { show: false },
        itemStyle: { borderColor: withAlpha(theme.bg, 0.8), borderWidth: 1 },
        data: items.map((it, i) => {
          const tone = it.color || palette(theme, i)
          return {
            name: it.name,
            value: it.value,
            itemStyle: {
              color: {
                type: 'linear',
                x: 0,
                y: 0,
                x2: 0,
                y2: 1,
                colorStops: [
                  { offset: 0, color: withAlpha(tone, 0.95) },
                  { offset: 1, color: withAlpha(tone, 0.5) },
                ],
              },
            },
          }
        }),
      },
    ],
  }
}

/** KPI 卡片里的迷你趋势线 */
export function buildSparklineOption(values = [], theme, color) {
  return withThemeFont(buildSparklineOptionBody(values, theme, color), theme)
}

function buildSparklineOptionBody(values = [], theme, color) {
  const stroke = color || theme.accent
  return {
    animation: false,
    grid: { left: 0, right: 0, top: 4, bottom: 0 },
    xAxis: { type: 'category', show: false, boundaryGap: false, data: values.map((_, i) => i) },
    yAxis: { type: 'value', show: false, min: 'dataMin', max: 'dataMax' },
    series: [
      {
        type: 'line',
        smooth: true,
        showSymbol: false,
        lineStyle: { width: 2, color: stroke },
        areaStyle: { color: areaGradient(stroke) },
        data: values,
      },
    ],
  }
}

/** 点位归一：数组写法直接取经纬度；{ name, value } 用内置城市坐标补全 */
function normalizePoint(point, focusValue, coord) {
  if (!point || typeof point !== 'object') return null
  if (Array.isArray(point.value) && point.value.length >= 3) {
    const [rawLng, rawLat, weight] = point.value.map(Number)
    if (!Number.isFinite(rawLng) || !Number.isFinite(rawLat) || !Number.isFinite(weight)) return null
    const [lng, lat] = toGcj02(rawLng, rawLat, coord)
    return { name: point.name, lng, lat, weight, color: point.color, opacity: point.opacity, category: point.category }
  }
  const weight = Number(point.value)
  if (!Number.isFinite(weight)) return null
  if (Number.isFinite(Number(point.lng)) && Number.isFinite(Number(point.lat))) {
    const [lng, lat] = toGcj02(Number(point.lng), Number(point.lat), coord)
    return { name: point.name, lng, lat, weight, color: point.color, opacity: point.opacity, category: point.category }
  }
  const city = findCityPoint(point.name, point.province || focusValue)
  if (!city) return null
  return { name: point.name, lng: city.lng, lat: city.lat, weight, color: point.color, opacity: point.opacity, category: point.category }
}

function mapLayout(widget) {
  const safe = widget.safeRect
  if (!safe) return { layoutCenter: ['50%', '50%'], layoutSize: '98%' }
  const boxW = Number(safe.boxW) > 0 ? Number(safe.boxW) : 1920
  const boxH = Number(safe.boxH) > 0 ? Number(safe.boxH) : 1080
  const cx = Math.max(0, Math.min(100, (safe.x + safe.w / 2) / boxW * 100))
  const cy = Math.max(0, Math.min(100, (safe.y + safe.h / 2) / boxH * 100))
  const size = Math.max(120, Math.min(safe.w * 0.94, safe.h * 0.94))
  const sizePct = Math.max(4, Math.min(100, size / Math.min(boxW, boxH) * 100))
  // 统一用百分比：extrude 侧壁层可以直接复用同一中心基准并向下偏移，不会和主图层错位。
  return {
    layoutCenter: [`${cx.toFixed(2)}%`, `${cy.toFixed(2)}%`],
    layoutSize: `${sizePct.toFixed(2)}%`,
  }
}

/**
 * 中国地图（全国省级 / 省内市级）。
 *
 * options.mapName: 已注册的地图名（china / prov-440000）
 * options.nameOf: 把数据里的区域名归一成 feature 的 properties.name
 * options.focusName: 需要高亮的 feature 全称，其余区域弱化
 * options.focus: { center, zoom } 下钻视角
 */
export function buildMapOption(widget, theme, options = {}) {
  return withThemeFont(buildMapOptionBody(widget, theme, options), theme)
}

function buildMapOptionBody(widget, theme, options = {}) {
  return enhanceChartOption(buildMapOptionBase(widget, theme, options), theme)
}

function buildMapOptionBase(widget, theme, options = {}) {
  const mapName = options.mapName || 'china'
  const focus = options.focus || null
  const focusValue = options.focusValue || null
  // 只有省级汇总时省图上没有地市数值：压暗内部界线当作一整块省域，
  // 否则二十多条高亮地市边界看着像叠了一堆图层
  const aggregateOnly = !!options.aggregateOnly
  const dimOthers = options.dimOthers !== false
  const nameOf = typeof options.nameOf === 'function' ? options.nameOf : normalizeProvince
  const focusName = options.focusName != null
    ? String(options.focusName)
    : focusValue ? nameOf(focusValue) : null
  const tipFields = Array.isArray(widget.tooltip?.fields) ? widget.tooltip.fields : []
  const tipText = (raw, field) => {
    if (raw === null || raw === undefined || raw === '') return '—'
    const num = Number(raw)
    if (!Number.isFinite(num)) return String(raw)
    const digits = Number.isInteger(field.digits) ? Math.max(0, Math.min(6, field.digits)) : 1
    const text = num.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
    if (!field.unit) return text
    return field.unit === '%' ? `${text}%` : `${text} ${field.unit}`
  }
  const regionTip = region => {
    if (!tipFields.length) return undefined
    const lines = tipFields.map(field => {
      if (!field || typeof field !== 'object' || !field.label) return ''
      const raw = field.key === 'value'
        ? region.value
        : (region.fields && Object.prototype.hasOwnProperty.call(region.fields, field.key)
            ? region.fields[field.key]
            : region[field.key])
      return `${field.label}：${tipText(raw, field)}`
    }).filter(Boolean)
    return lines.length ? lines : undefined
  }
  const regions = (widget.regions || []).map(r => {
    const name = nameOf(r.name)
    const item = { name, value: Number(r.value) || 0 }
    if (Number.isFinite(Number(r.delta))) item.delta = Number(r.delta)
    const tip = regionTip(r)
    if (tip) item.__tip = tip
    if (dimOthers && focusName && name !== focusName) item.itemStyle = { opacity: 0.2 }
    return item
  })
  // 地图标签按数值高低切换深/浅文字，避免亮色区块上浅色文字看不清
  if (widget.labels) {
    const values = regions.map(r => Number(r.value)).filter(Number.isFinite)
    const minV = Math.min(...values)
    const maxV = Math.max(...values)
    if (Number.isFinite(minV) && maxV > minV) {
      for (const item of regions) {
        const value = Number(item.value)
        if (!Number.isFinite(value)) continue
        const t = (value - minV) / (maxV - minV)
        if (t >= 0.56) item.label = { color: theme.bg, fontSize: 10 }
      }
    }
  }
  // colorBy=delta：用同比变化做发散色阶，总量仍保留在 tooltip / 明细里
  const deltaValues = regions.map(r => r.delta).filter(Number.isFinite)
  const useDelta = widget.colorBy === 'delta' && deltaValues.length > 0
  const absMax = Math.max(1, ...deltaValues.map(value => Math.abs(value)))
  if (useDelta) {
    for (const item of regions) {
      if (Number.isFinite(item.delta)) {
        item.__total = item.value
        item.value = item.delta
      }
    }
  }
  const values = regions.map(r => r.value).filter(Number.isFinite)
  const min = useDelta ? -absMax : (Number.isFinite(widget.min) ? widget.min : Math.min(...values, 0))
  const max = useDelta ? absMax : (Number.isFinite(widget.max) ? widget.max : Math.max(...values, 1))
  // ECharts 会给全国图叠加「南海诸岛」inset（georoam 下会变成两个矩形框）。
  // 这里同时隐藏 map series 与 geo 的特殊区域；岛礁/九段线由 GeoJSON 原始要素保留。
  if (mapName === 'china') {
    regions.push({
      name: '南海诸岛',
      value: null,
      silent: true,
      tooltip: { show: false },
      emphasis: { disabled: true },
      itemStyle: { opacity: 0 },
    })
  }
  const accent = theme.accent
  const accent2 = theme.accent2
  const isLight = theme.mode === 'light'
  const skin = resolveMapSkin(widget, theme)
  // 地图皮肤：主题只给默认皮肤，组件可用 mapSkin 切换整套材质与色阶
  const mapBase = skin.base
  const mapBorder = skin.border
  const mapRange = useDelta
    ? (widget.deltaGood
        ? [theme.bad, withAlpha(theme.text2, 0.18), theme.ok]
        : [theme.ok, withAlpha(theme.text2, 0.18), theme.bad])
    : skin.range.slice()
  // 变化幅度最大的前 N 个区域加一圈描边，配合发散色阶形成“重点变化”层
  const topChange = Number.isInteger(widget.topChange) ? Math.max(0, Math.min(20, widget.topChange)) : 0
  if (useDelta && topChange > 0) {
    const topNames = new Set(
      regions
        .filter(item => Number.isFinite(item.delta))
        .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
        .slice(0, topChange)
        .map(item => item.name),
    )
    for (const item of regions) {
      if (!topNames.has(item.name)) continue
      item.itemStyle = {
        ...(item.itemStyle || {}),
        borderColor: withAlpha(accent2, 0.95),
        borderWidth: 1.6,
        shadowBlur: 12,
        shadowColor: withAlpha(accent2, 0.45),
      }
    }
  }
  // option 会被序列化进 HTML，函数没法保留（会被 JSON.stringify 丢掉）；
  // 所以光斑大小在构建期按权重算好，作为每个数据点的 symbolSize。
  // 点位支持两种写法：[经度, 纬度, 权重]，或 { name, value } 按内置城市坐标解析，
  // 后者让省分下钻只写城市名和数值，不用手抄经纬度。
  const pointProvince = options.focusProvince || focusValue
  const opacityRange = (() => {
    const cfg = widget.valueOpacity
    if (cfg === true) return [0.35, 0.95]
    if (Array.isArray(cfg) && cfg.length === 2 && cfg.every(v => Number.isFinite(Number(v)))) {
      const lo = Math.max(0, Math.min(1, Number(cfg[0])))
      const hi = Math.max(0, Math.min(1, Number(cfg[1])))
      return lo <= hi ? [lo, hi] : [hi, lo]
    }
    return null
  })()
  const valueOpacity = (weight, max, explicit) => {
    if (Number.isFinite(Number(explicit))) return Math.max(0, Math.min(1, Number(explicit)))
    if (!opacityRange || !(max > 0)) return undefined
    const ratio = Math.max(0, Math.min(1, Number(weight) / max))
    return Math.round((opacityRange[0] + ratio * (opacityRange[1] - opacityRange[0])) * 100) / 100
  }
  const rawPoints = (widget.points || [])
    .map(p => normalizePoint(p, pointProvince, widget.coord))
    .filter(Boolean)
  const pointMax = Math.max(1, ...rawPoints.map(p => p.weight))
  // 全国视图下默认只给权重最高的 3 个点贴名字，避免密集点位糊成一片；
  // 下钻到省份时点位少，直接全标。labelTop 可显式改数量（0 = 不标）。
  const labelTop = widget.labelTop !== undefined && Number.isFinite(Number(widget.labelTop))
    ? Math.max(0, Math.min(rawPoints.length, Math.floor(Number(widget.labelTop))))
    : Math.min(focusValue ? rawPoints.length : 3, rawPoints.length)
  const ranked = rawPoints
    .map((p, i) => ({ i, weight: p.weight }))
    .sort((a, b) => b.weight - a.weight)
  const labeled = new Set(ranked.slice(0, labelTop).map(item => item.i))
  // 同名 callout 已经展示名称+数值，点位不再重复标注，避免 hideOverlap 把 callout 挤掉
  const calloutNames = new Set((widget.callout || []).map(item => item?.name).filter(Boolean))
  // 点位分类：同名 category 使用同一主题色，便于在地图上区分类型
  const categories = [...new Set(rawPoints.map(p => p.category).filter(Boolean))]
  const categoryColor = category => {
    const index = categories.indexOf(category)
    const colors = theme.colors || []
    return colors.length ? colors[index % colors.length] : theme.accent
  }
  const points = rawPoints.map((p, i) => {
    const weight = p.weight
    const color = p.color || (p.category ? categoryColor(p.category) : undefined)
    const opacity = valueOpacity(weight, pointMax, p.opacity)
    const style = {}
    if (color) style.color = color
    if (opacity !== undefined) style.opacity = opacity
    const point = {
      name: p.name,
      value: [p.lng, p.lat, weight],
      symbolSize: Math.round((6 + (weight / pointMax) * 16) * 10) / 10,
      itemStyle: Object.keys(style).length ? style : undefined,
    }
    if (labeled.has(i) && !calloutNames.has(p.name)) {
      point.label = {
        show: true,
        position: 'right',
        formatter: '{b}',
        color: theme.text,
        fontSize: 10,
        fontWeight: 600,
        // 深底/浅底上都加一层底色描边，避免压在地图边界上看不清
        textBorderColor: withAlpha(theme.bg, 0.85),
        textBorderWidth: 2,
      }
    }
    return point
  })
  // 告警热点：默认主题异常色 + 更快的涟漪，和常规点位分成两个系列，
  // 这样点数多时仍能一眼分出「告警」与「普通分布」。
  const rawPulses = (widget.pulse || [])
    .map(p => normalizePoint(p, pointProvince, widget.coord))
    .filter(Boolean)
  const pulseMax = Math.max(1, ...rawPulses.map(p => p.weight))
  const pulseBaseColor = widget.pulseColor || theme.bad
  const pulses = rawPulses.map(p => {
    const opacity = valueOpacity(p.weight, pulseMax, p.opacity)
    const style = { color: p.color || pulseBaseColor }
    if (opacity !== undefined) style.opacity = opacity
    return {
      name: p.name,
      value: [p.lng, p.lat, p.weight],
      symbolSize: Math.round((9 + (p.weight / pulseMax) * 15) * 10) / 10,
      itemStyle: style,
    }
  })
  // 飞线：城市名在构建期解析成经纬度，只在全国视图显示；
  // 下钻到省后端点会落在省界外，飞线看起来像飘在空中。
  const linkSpec = Array.isArray(widget.links) ? widget.links : null
  const routePoint = (spec) => {
    if (Array.isArray(spec) && spec.length >= 2) {
      const lng = Number(spec[0])
      const lat = Number(spec[1])
      return Number.isFinite(lng) && Number.isFinite(lat) ? toGcj02(lng, lat, widget.coord) : null
    }
    const name = typeof spec === 'string' ? spec : spec && spec.name
    if (!name) return null
    const hit = findCityPoint(name, typeof spec === 'object' ? spec.province : undefined)
    return hit ? [hit.lng, hit.lat] : null
  }
  const routeData = !focusValue && Array.isArray(linkSpec)
    ? linkSpec.map((route) => {
      const from = routePoint(route?.from)
      const to = routePoint(route?.to)
      if (!from || !to) return null
      const item = { coords: [from, to] }
      const width = Number(route.value)
      if (Number.isFinite(width)) item.lineStyle = { width: Math.max(1, Math.min(2.4, width)) }
      if (Number.isFinite(Number(route.curve))) {
        item.lineStyle = { ...(item.lineStyle || {}), curveness: Math.max(-1, Math.min(1, Number(route.curve))) }
      }
      return item
    }).filter(Boolean)
    : []
  const heatData = (widget.heatmap || []).map(item => {
    if (item && typeof item === 'object'
      && Number.isFinite(Number(item.lng)) && Number.isFinite(Number(item.lat))) {
      const weight = Number(item.value)
      if (!Number.isFinite(weight)) return null
      return { name: item.name || '', lng: Number(item.lng), lat: Number(item.lat), weight }
    }
    return normalizePoint(item, pointProvince, widget.coord)
  }).filter(Boolean)
  const heatMax = Math.max(1, ...heatData.map(item => item.weight))
  const callouts = (widget.callout || []).map(item => {
    if (!item || typeof item !== 'object') return null
    let lng
    let lat
    if (Number.isFinite(Number(item.lng)) && Number.isFinite(Number(item.lat))) {
      [lng, lat] = toGcj02(Number(item.lng), Number(item.lat), widget.coord)
    }
    else {
      const match = (widget.points || []).find(p => p && p.name === item.name)
        || (widget.pulse || []).find(p => p && p.name === item.name)
      if (match) {
        if (Array.isArray(match.value) && match.value.length >= 2) {
          ;[lng, lat] = toGcj02(Number(match.value[0]), Number(match.value[1]), widget.coord)
        }
        else if (Number.isFinite(Number(match.lng)) && Number.isFinite(Number(match.lat))) {
          ;[lng, lat] = toGcj02(Number(match.lng), Number(match.lat), widget.coord)
        }
      }
      if (lng === undefined) {
        const city = findCityPoint(item.name, item.province || pointProvince)
        if (!city) return null
        lng = city.lng
        lat = city.lat
      }
    }
    const dx = Number(item.dx) || 30
    const dy = Number(item.dy) || -30
    const labelLng = lng + dx * 0.018
    const labelLat = lat - dy * 0.012
    const unitText = item.unit ? ` ${item.unit}` : ''
    const numericValue = Number(item.value)
    const shownValue = Number.isFinite(numericValue) && String(item.value).trim() !== ''
      ? numericValue.toLocaleString('en-US')
      : String(item.value ?? '')
    const valueText = shownValue
      ? `${shownValue}${unitText}`
      : ''
    const lines = [item.index !== undefined ? `${item.index}. ${item.name || ''}` : String(item.name || '')]
    if (valueText) lines.push(valueText)
    if (item.status) lines.push(String(item.status))
    for (const field of item.fields || []) {
      if (!field || !field.label) continue
      lines.push(`${field.label}：${field.value ?? ''}`)
    }
    const display = item.text || lines.filter(Boolean).join('\n')
    return {
      name: item.name,
      text: item.text || display,
      display,
      card: item.card === true || widget.calloutStyle === 'card',
      width: item.width,
      tone: item.tone,
      pulse: item.pulse === true || item.tone === 'bad',
      lng, lat, labelLng, labelLat, color: item.color,
    }
  }).filter(Boolean)
  // 本地 XYZ 瓦片：仅 shared 模式 + 全国底图；运行时把瓦片图层垫在 geo 下方
  const tileMode = !!options.tileEnabled && widget.basemap === 'tiles' && !!widget.tiles && mapName === 'china'
  // F5：伪 3D 拉伸用多层 geo 偏移模拟厚度；纯 2D，无需 echarts-gl
  const extrude = widget.map3d === 'extrude' && widget.basemap !== 'none' && !tileMode
  const roamMode = extrude ? false
    : (widget.roam === true ? true : (widget.roam === 'move' || widget.roam === 'scale' ? widget.roam : false))
  const useGeo = points.length > 0 || pulses.length > 0 || routeData.length > 0 || heatData.length > 0
    || callouts.length > 0 || extrude || tileMode || !!roamMode || !!(focus && focus.center)
  const series = [
    {
      type: 'map',
      map: mapName,
      roam: false,
      // map series 必须显式绑定 geoIndex，否则会另起一套自己的布局：
      // 彩色区块与 geo 边界错位，geo 缩放时彩色层不跟随。
      ...(useGeo ? { coordinateSystem: 'geo', geoIndex: 0 } : {
        ...(focus?.bounds ? { boundingCoords: focus.bounds, zoom: 1 } : {
          zoom: widget.zoom ?? 1.04,
          ...(focus && focus.zoom ? { zoom: focus.zoom } : {}),
          ...(focus && focus.center ? { center: focus.center } : {}),
        }),
        ...mapLayout(widget),
      }),
      label: {
        show: !!widget.labels && !focusValue,
        color: theme.text2,
        fontSize: 10,
      },
      labelLayout: { hideOverlap: true },
      ...(aggregateOnly ? { silent: true } : {}),
      itemStyle: aggregateOnly
        ? {
            areaColor: withAlpha(accent, 0.16),
            borderColor: withAlpha(accent, 0.2),
            borderWidth: 0.6,
          }
        : {
            areaColor: mapBase,
            borderColor: mapBorder,
            borderWidth: 1.1,
            shadowBlur: 7,
            shadowColor: withAlpha(skin.glow, 0.24),
          },
      emphasis: aggregateOnly
        ? { disabled: true }
        : {
            label: { show: true, color: theme.text, fontSize: 11 },
            itemStyle: {
              areaColor: withAlpha(skin.border, 0.5),
              borderColor: skin.border,
              borderWidth: 1.4,
              shadowBlur: 22,
              shadowColor: withAlpha(skin.glow, 0.65),
            },
          },
      select: { disabled: true },
      data: regions,
    },
  ]
  if (points.length) {
    series.push({
      name: '点位',
      type: 'effectScatter',
      coordinateSystem: 'geo',
      zlevel: 3,
      // 描边涟漪比实心波纹更轻盈，点数多时也不会盖住底图
      rippleEffect: { brushType: 'stroke', scale: 5.6, period: 2.8, number: 4 },
      itemStyle: {
        color: accent2,
        shadowBlur: 22,
        shadowColor: withAlpha(accent2, 0.95),
      },
      // 名称标签按点逐个开（见上方 labeled），系列级默认关闭
      label: { show: false },
      labelLayout: { hideOverlap: true },
      data: points,
    })
  }
  if (pulses.length) {
    series.push({
      name: '告警热点',
      type: 'effectScatter',
      coordinateSystem: 'geo',
      zlevel: 4,
      rippleEffect: { brushType: 'stroke', scale: 7.2, period: 2.1, number: 3 },
      itemStyle: {
        color: pulseBaseColor,
        shadowBlur: 26,
        shadowColor: withAlpha(pulseBaseColor, 0.95),
      },
      label: { show: false },
      data: pulses,
    })
  }
  if (routeData.length) {
    series.push({
      name: '流向',
      type: 'lines',
      coordinateSystem: 'geo',
      zlevel: 2,
      silent: true,
      effect: {
        show: true,
        period: 3.2,
        trailLength: 0.32,
        symbol: 'circle',
        symbolSize: 4.2,
        color: accent2,
      },
      lineStyle: {
        color: withAlpha(accent, 0.46),
        width: 1.1,
        opacity: 0.9,
        curveness: 0.3,
      },
      data: routeData,
    })
  }
  let heatIndex = -1
  if (heatData.length) {
    heatIndex = series.length
    series.push({
      name: '热力',
      type: 'heatmap',
      coordinateSystem: 'geo',
      zlevel: 1,
      silent: true,
      pointSize: 16,
      blurSize: 26,
      minOpacity: 0.12,
      maxOpacity: 0.72,
      data: heatData.map(item => ({
        name: item.name,
        value: [item.lng, item.lat, item.weight],
      })),
    })
  }
  if (callouts.length) {
    const cardMode = callouts.some(item => item.card)
    const toneColor = tone => ({
      ok: theme.ok,
      warn: theme.warn,
      bad: theme.bad,
      info: accent2,
    })[tone] || null
    for (const item of callouts) item.toneColor = toneColor(item.tone)
    series.push({
      name: '标注引线',
      type: 'lines',
      coordinateSystem: 'geo',
      zlevel: 4,
      silent: true,
      symbol: 'none',
      lineStyle: { color: withAlpha(accent2, 0.7), width: 1, type: 'dashed', curveness: 0 },
      data: callouts.map(item => ({
        coords: [[item.lng, item.lat], [item.labelLng, item.labelLat]],
        ...(item.toneColor ? { lineStyle: { color: withAlpha(item.toneColor, 0.8) } } : {}),
      })),
    })
    series.push({
      name: '标注',
      type: 'scatter',
      coordinateSystem: 'geo',
      zlevel: 5,
      silent: true,
      symbolSize: 3,
      itemStyle: { color: accent2 },
      labelLayout: { hideOverlap: true },
      label: {
        show: true,
        position: 'right',
        formatter: '{b}',
        color: theme.text,
        fontSize: 11,
        fontWeight: 600,
        lineHeight: cardMode ? 16 : 13,
        padding: cardMode ? [7, 10] : [3, 6],
        backgroundColor: cardMode ? withAlpha(theme.bg, 0.92) : withAlpha(theme.bg, 0.72),
        borderColor: cardMode ? withAlpha(accent2, 0.68) : withAlpha(accent2, 0.5),
        borderWidth: 1,
        borderRadius: cardMode ? 6 : 4,
        ...(cardMode ? { align: 'left', verticalAlign: 'middle', overflow: 'break', width: 128 } : {}),
      },
      data: callouts.map(item => {
        const label = {
          ...(item.toneColor ? {
            borderColor: withAlpha(item.toneColor, 0.82),
            backgroundColor: withAlpha(theme.bg, 0.94),
          } : {}),
          ...(item.width ? { width: item.width } : {}),
        }
        return {
          name: item.display || item.text,
          value: [item.labelLng, item.labelLat],
          ...(item.toneColor ? {
            itemStyle: {
              color: item.toneColor,
              shadowBlur: 10,
              shadowColor: withAlpha(item.toneColor, 0.6),
            },
          } : {}),
          ...(Object.keys(label).length ? { label } : {}),
        }
      }),
    })
  }
  const pulseCallouts = callouts.filter(item => item.pulse)
  if (pulseCallouts.length) {
    const badColor = theme.bad || accent2
    series.push({
      name: 'POI 告警',
      type: 'effectScatter',
      coordinateSystem: 'geo',
      zlevel: 6,
      silent: true,
      showEffectOn: 'render',
      rippleEffect: { brushType: 'stroke', scale: 3.2, period: 3.6 },
      symbolSize: 7,
      itemStyle: { color: badColor, shadowBlur: 12, shadowColor: withAlpha(badColor, 0.6) },
      data: pulseCallouts.map(item => ({ value: [item.lng, item.lat] })),
    })
  }
  const pieces = Array.isArray(widget.pieces) && widget.pieces.length ? widget.pieces : null
  const safeRect = widget.safeRect
  const mapLegendPos = safeRect
    ? { left: Math.max(8, safeRect.x + 14), bottom: Math.max(8, (Number(safeRect.boxH) || 1080) - (safeRect.y + safeRect.h) + 14) }
    : { left: 12, bottom: 10 }
  const regionVisual = {
    // 省域汇总视图只有一个值，色阶没有意义
    show: widget.legend !== false && !focusValue && !aggregateOnly,
    ...(pieces ? { type: 'piecewise', pieces } : { min, max }),
    ...mapLegendPos,
    orient: 'vertical',
    ...(pieces ? { itemWidth: 14, itemHeight: 14 } : { itemWidth: 9, itemHeight: 70 }),
    text: useDelta ? ['增', '降'] : ['高', '低'],
    textStyle: { color: theme.text2, fontSize: 10 },
    inRange: { color: mapRange },
    calculable: false,
  }
  const option = {
    animationDuration: 900,
    tooltip: {
      ...tooltip(theme),
      // 省域汇总视图没有地市数值，悬停弹出空值反而误导
      show: !aggregateOnly,
      trigger: 'item',
      // 富文本 formatter 是函数，会被 JSON.stringify 丢掉；多字段 tooltip 在
      // 构建期预格式化成 data[].__tip，由 runtime 的 installMapTooltip 注入 formatter。
    },
    visualMap: heatIndex >= 0
      ? [
          { ...regionVisual, seriesIndex: [0] },
          {
            show: false,
            min: 0,
            max: heatMax,
            seriesIndex: [heatIndex],
            inRange: { color: [withAlpha(accent, 0.02), withAlpha(accent, 0.7)] },
          },
        ]
      : regionVisual,
    series,
  }
  if (useGeo) {
    const mainGeo = {
      map: mapName,
      roam: roamMode,
      silent: !roamMode,
      ...(focus?.bounds ? { boundingCoords: focus.bounds, zoom: 1 } : {
        zoom: focus?.zoom ?? widget.zoom ?? 1.04,
        center: focus?.center || (Array.isArray(widget.center)
          ? toGcj02(Number(widget.center[0]), Number(widget.center[1]), widget.coord)
          : undefined),
      }),
      ...(Number.isFinite(widget.minZoom) ? { minZoom: widget.minZoom } : {}),
      ...(Number.isFinite(widget.maxZoom) ? { maxZoom: widget.maxZoom } : {}),
      ...mapLayout(widget),
      label: { show: false },
      ...(mapName === 'china'
        ? {
            regions: [{
              name: '南海诸岛',
              label: { show: false },
              emphasis: { disabled: true },
              itemStyle: { opacity: 0 },
            }],
          }
        : {}),
      itemStyle: {
        areaColor: 'transparent',
        borderColor: withAlpha(skin.border, 0.54),
        shadowBlur: widget.shadow === false ? 0 : 6,
        shadowColor: widget.shadow === false ? 'transparent' : withAlpha(skin.glow, 0.22),
      },
      emphasis: { disabled: true },
    }
    if (extrude) {
      // 越往下的层越暗、偏移越大，形成类似拉伸厚度的侧壁
      // 侧壁颜色由皮肤决定：从顶面亮色逐层压暗，形成受光厚度
      const baseCenter = Array.isArray(mainGeo.layoutCenter) ? mainGeo.layoutCenter : ['50%', '50%']
      const baseCx = baseCenter[0]
      const baseCyRaw = baseCenter[1]
      const baseCyPct = typeof baseCyRaw === 'string' && baseCyRaw.trim().endsWith('%')
        ? Number.parseFloat(baseCyRaw)
        : (Number.isFinite(Number(baseCyRaw)) ? Number(baseCyRaw) : 50)
      const layers = Array.from({ length: 12 }, (_, i) => i + 1).map(depth => ({
        ...mainGeo,
        zlevel: -1,
        z: -depth,
        roam: false,
        silent: true,
        layoutCenter: [baseCx, `${(baseCyPct + depth * 0.30).toFixed(2)}%`],
        itemStyle: {
          areaColor: mixColor(skin.sideTop, skin.sideBottom, Math.min(0.9, depth * 0.075)),
          borderColor: depth <= 3 ? withAlpha(skin.border, 0.18) : 'transparent',
          borderWidth: depth <= 3 ? 0.5 : 0,
          shadowBlur: 0,
          shadowColor: 'transparent',
        },
      }))
      option.geo = [mainGeo, ...layers]
      if (series[0]?.type === 'map') {
        series[0].itemStyle = {
          ...(series[0].itemStyle || {}),
          borderColor: withAlpha(skin.border, 0.92),
          borderWidth: 1,
          shadowBlur: widget.shadow === false ? 0 : 10,
          shadowColor: widget.shadow === false ? 'transparent' : withAlpha(skin.glow, 0.4),
        }
        series[0].emphasis = {
          ...(series[0].emphasis || {}),
          itemStyle: {
            areaColor: withAlpha(skin.border, 0.4),
            borderColor: skin.border,
            borderWidth: 1.4,
            shadowBlur: 18,
            shadowColor: withAlpha(skin.glow, 0.55),
          },
        }
        mainGeo.itemStyle = {
          ...(mainGeo.itemStyle || {}),
          shadowBlur: 0,
          shadowColor: 'transparent',
        }
      }
    }
    else {
      option.geo = mainGeo
    }
  }
  if (tileMode) {
    option.__tiles = {
      template: `${options.tileBase || 'assets'}/tiles/{z}/{x}/{y}.png`,
      bounds: [73, 135, 18, 54],
      zoom: Math.max(2, Math.min(8, Math.round(Number(widget.tileZoom) || 4))),
    }
  }
  // basemap: none / tiles 只保留点位/飞线/热力，底图边界透明
  if (widget.basemap === 'none' || tileMode) {
    if (series[0]?.type === 'map') {
      series[0].itemStyle = { areaColor: 'transparent', borderColor: 'transparent' }
      series[0].label = { show: false }
    }
    if (option.geo) {
      option.geo.itemStyle = { areaColor: 'transparent', borderColor: 'transparent' }
    }
    if (Array.isArray(option.visualMap)) option.visualMap[0].show = false
    else option.visualMap.show = false
  }
  // 只有省级汇总时省图上没有地市色阶，用一行省份汇总顶住视觉重心
  if (options.summary) {
    const value = options.summary.value
    option.graphic = [{
      type: 'text',
      left: 'center',
      bottom: 12,
      style: {
        text: `${options.summary.name}${value == null || value === '' ? '' : ` · ${value}`}`,
        fill: theme.text2,
        font: `12px ${theme.font}`,
      },
    }]
  }
  return option
}
