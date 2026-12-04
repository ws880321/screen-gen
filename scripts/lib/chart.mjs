/**
 * 把 widget 数据转成 ECharts option。
 *
 * 约束：option 必须是纯 JSON（可序列化），因为它会被写进 HTML 的
 * window.__SCREEN_CHARTS__ 再由浏览器端 setOption。
 */

import { findCityPoint } from './city-points.mjs'
import { normalizeProvince } from './map-names.mjs'
import { parseNumber } from './numbers.mjs'
import { withAlpha } from './themes.mjs'

export const CHART_KINDS = [
  'line',
  'area',
  'bar',
  'bar3d',
  'horizontalBar',
  'stackedBar',
  'pie',
  'donut',
  'radar',
  'gauge',
  'scatter',
  'funnel',
  'combo',
]

const AXIS_KINDS = new Set(['line', 'area', 'bar', 'bar3d', 'horizontalBar', 'stackedBar', 'combo'])

export function isAxisChart(kind) {
  return AXIS_KINDS.has(kind)
}

function palette(theme, i) {
  const colors = theme.colors || []
  return colors[i % Math.max(1, colors.length)] || theme.accent
}

function baseText(theme) {
  return { color: theme.text2, fontSize: 10.5 }
}

/** 玻璃卡 tooltip：半透明面板 + 细描边 + 投影，深浅主题都成立 */
function tooltip(theme) {
  const shadow = theme.mode === 'light' ? 'rgba(15,23,42,.18)' : 'rgba(0,0,0,.42)'
  return {
    show: true,
    backgroundColor: withAlpha(theme.bg, 0.92),
    borderColor: theme.border,
    borderWidth: 1,
    padding: [7, 11],
    textStyle: { color: theme.text, fontSize: 12 },
    extraCssText: `border-radius:10px;box-shadow:0 12px 32px ${shadow};-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);`,
  }
}

function legend(theme, show) {
  return {
    show: show !== false,
    top: 0,
    right: 4,
    icon: 'circle',
    itemWidth: 8,
    itemHeight: 8,
    itemGap: 12,
    textStyle: { color: theme.text2, fontSize: 10.5 },
  }
}

function legendFor(theme, series, show) {
  return { ...legend(theme, show), data: series.map(s => s.name) }
}

function axisCommon(theme) {
  return {
    axisLabel: baseText(theme),
    axisLine: { lineStyle: { color: withAlpha(theme.accent, 0.24) } },
    axisTick: { show: false },
    splitLine: { lineStyle: { color: withAlpha(theme.accent, 0.075) } },
  }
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
      { offset: 0, color: withAlpha(color, 0.95) },
      { offset: 1, color: withAlpha(color, 0.3) },
    ],
  }
}

/** 折线外发光；细线在深底上更容易看清 */
function lineGlow(color) {
  return { width: 2, color, shadowBlur: 7, shadowColor: withAlpha(color, 0.45), shadowOffsetY: 2 }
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
  return { left: 8, right: 14, top: withLegend ? 32 : 14, bottom: 6, containLabel: true }
}

function areaGradient(color) {
  return {
    type: 'linear',
    x: 0,
    y: 0,
    x2: 0,
    y2: 1,
    colorStops: [
      { offset: 0, color: withAlpha(color, 0.26) },
      { offset: 0.6, color: withAlpha(color, 0.08) },
      { offset: 1, color: withAlpha(color, 0) },
    ],
  }
}

export function buildChartOption(widget, theme, size = {}) {
  const kind = widget.kind || widget.chart || 'line'
  const withLegend = widget.legend !== false && (widget.series?.length || 0) > 1
  switch (kind) {
    case 'line':
    case 'area':
      return lineOption(widget, theme, kind === 'area')
    case 'bar':
      return barOption(widget, theme, false)
    case 'bar3d':
      return bar3dOption(widget, theme)
    case 'stackedBar':
      return barOption(widget, theme, true)
    case 'horizontalBar':
      return horizontalBarOption(widget, theme)
    case 'pie':
    case 'donut':
      return pieOption(widget, theme, kind === 'donut', size)
    case 'radar':
      return radarOption(widget, theme)
    case 'gauge':
      return gaugeOption(widget, theme)
    case 'scatter':
      return scatterOption(widget, theme)
    case 'funnel':
      return funnelOption(widget, theme)
    case 'combo':
      return comboOption(widget, theme, size)
    default:
      return lineOption(widget, theme, false)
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
      item.smooth = s.smooth === true
      item.showSymbol = false
      item.symbol = 'circle'
      item.symbolSize = 5
      item.lineStyle = lineGlow(color)
      item.itemStyle = { color }
      if (s.type === 'area') item.areaStyle = { color: areaGradient(color) }
    }
    else {
      item.barMaxWidth = 18
      item.itemStyle = {
        borderRadius: item.stack ? 2 : [3, 3, 0, 0],
        color: barGradient(color),
        ...(item.stack ? { borderColor: withAlpha(theme.bg, 0.9), borderWidth: 1 } : {}),
      }
      item.emphasis = { focus: 'series' }
    }
    return item
  })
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
  }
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
      graphic.push({ type: 'text', left: 2, top: 2, style: { text: names[0], fill: theme.text2, font: '11px sans-serif' } })
    }
    if (rightUsed && names[1]) {
      // right 定位不会自动右对齐，文字会从右边缘继续往右画而裁掉
      graphic.push({ type: 'text', right: 2, top: 2, style: { text: names[1], fill: theme.text2, font: '11px sans-serif', textAlign: 'right' } })
    }
  }
  return {
    animationDuration: 900,
    tooltip: { ...tooltip(theme), trigger: 'axis' },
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

function lineOption(widget, theme, area) {
  const categories = widget.categories || []
  const series = (widget.series || []).map((s, i) => {
    const color = s.color || palette(theme, i)
    return {
      name: s.name || `系列${i + 1}`,
      type: 'line',
      smooth: widget.smooth !== false,
      showSymbol: false,
      symbol: 'circle',
      symbolSize: 5,
      lineStyle: lineGlow(color),
      itemStyle: { color },
      emphasis: { focus: 'series' },
      areaStyle: area ? { color: areaGradient(color) } : undefined,
      data: s.data || [],
    }
  })
  return {
    animationDuration: 900,
    tooltip: { ...tooltip(theme), trigger: 'axis' },
    legend: legendFor(theme, series, widget.legend !== false && series.length > 1),
    grid: grid(series.length > 1),
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: categories,
      ...axisCommon(theme),
      axisLabel: categoryAxisLabel(theme, categories),
      splitLine: { show: false },
    },
    yAxis: { type: 'value', ...axisCommon(theme), axisLine: { show: false } },
    series,
  }
}

function barOption(widget, theme, stacked) {
  const categories = widget.categories || []
  const series = (widget.series || []).map((s, i) => ({
    name: s.name || `系列${i + 1}`,
    type: 'bar',
    stack: stacked ? 'total' : undefined,
    barMaxWidth: 18,
    itemStyle: {
      borderRadius: stacked ? 2 : [3, 3, 0, 0],
      color: barGradient(s.color || palette(theme, i)),
      ...(stacked ? { borderColor: withAlpha(theme.bg, 0.9), borderWidth: 1 } : {}),
    },
    emphasis: { focus: 'series' },
    data: s.data || [],
  }))
  return {
    animationDuration: 900,
    tooltip: { ...tooltip(theme), trigger: 'axis' },
    legend: legendFor(theme, series, widget.legend !== false && series.length > 1),
    grid: grid(series.length > 1),
    xAxis: {
      type: 'category',
      data: categories,
      ...axisCommon(theme),
      axisLabel: categoryAxisLabel(theme, categories),
      splitLine: { show: false },
    },
    yAxis: { type: 'value', ...axisCommon(theme), axisLine: { show: false } },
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
    tooltip: { ...tooltip(theme), trigger: 'axis' },
    // 图例只列真实系列，顶盖不进去
    legend: { ...legend(theme, specs.length > 1), data: names },
    grid: grid(specs.length > 1),
    xAxis: {
      type: 'category',
      data: categories,
      ...axisCommon(theme),
      axisLabel: categoryAxisLabel(theme, categories),
      splitLine: { show: false },
    },
    yAxis: { type: 'value', ...axisCommon(theme), axisLine: { show: false } },
    series: [...bars, ...caps],
  }
}

function horizontalBarOption(widget, theme) {
  const categories = widget.categories || []
  const series = (widget.series || []).map((s, i) => ({
    name: s.name || `系列${i + 1}`,
    type: 'bar',
    barMaxWidth: 14,
    itemStyle: {
      borderRadius: [0, 4, 4, 0],
      color: barGradient(s.color || palette(theme, i), true),
    },
    emphasis: { focus: 'series' },
    data: s.data || [],
  }))
  return {
    animationDuration: 900,
    tooltip: { ...tooltip(theme), trigger: 'axis' },
    legend: legendFor(theme, series, widget.legend !== false && series.length > 1),
    grid: { left: 8, right: 26, top: series.length > 1 ? 32 : 12, bottom: 6, containLabel: true },
    xAxis: { type: 'value', ...axisCommon(theme), axisLine: { show: false } },
    yAxis: {
      type: 'category',
      inverse: true,
      data: categories,
      ...axisCommon(theme),
      // 横向条形图的类目在纵轴，逐行堆叠不会互相压住，但默认同样会隐藏多余标签
      axisLabel: categoryAxisLabelPlain(theme, categories),
      splitLine: { show: false },
    },
    series,
  }
}

function pieOption(widget, theme, donut, size = {}) {
  const items = widget.items || []
  // 小面板把环收窄一点，避免环壁太薄；大面板留出更明显的环宽
  const short = Math.min(Number(size.w) || 0, Number(size.h) || 0)
  const inner = short && short < 240 ? '52%' : short && short > 340 ? '58%' : '55%'
  const radius = donut ? [inner, '78%'] : ['0%', '74%']
  return {
    animationDuration: 900,
    tooltip: { ...tooltip(theme), trigger: 'item', formatter: '{b}<br/>{c}（{d}%）' },
    // 图例由 widgets.mjs 用 HTML 渲染（需要同时显示数值），这里始终关闭
    legend: { show: false },
    series: [
      {
        type: 'pie',
        radius,
        center: ['50%', '52%'],
        avoidLabelOverlap: true,
        itemStyle: { borderColor: withAlpha(theme.bg, 0.9), borderWidth: 2 },
        label: { show: false },
        labelLine: { show: false },
        emphasis: { scale: true, scaleSize: 4 },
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
      lineStyle: lineGlow(color),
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
  return {
    animationDuration: 900,
    tooltip: { ...tooltip(theme), trigger: 'item' },
    legend: legendFor(theme, series, series.length > 1),
    grid: grid(series.length > 1),
    xAxis: {
      type: 'value',
      name: widget.xName || '',
      nameTextStyle: { color: theme.text2, fontSize: 11 },
      ...axisCommon(theme),
    },
    yAxis: {
      type: 'value',
      name: widget.yName || '',
      nameTextStyle: { color: theme.text2, fontSize: 11 },
      ...axisCommon(theme),
      axisLine: { show: false },
    },
    series,
  }
}

function funnelOption(widget, theme) {
  const items = widget.items || []
  return {
    animationDuration: 900,
    tooltip: { ...tooltip(theme), trigger: 'item', formatter: '{b}<br/>{c}（{d}%）' },
    legend: { ...legend(theme, widget.legend !== false), orient: 'vertical', right: 4, top: 'center' },
    series: [
      {
        type: 'funnel',
        left: '6%',
        right: '28%',
        top: 10,
        bottom: 10,
        minSize: '28%',
        gap: 2,
        label: {
          color: theme.mode === 'light' ? '#fff' : theme.bg,
          fontSize: 11,
          fontWeight: 600,
          position: 'inside',
        },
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
function normalizePoint(point, focusValue) {
  if (!point || typeof point !== 'object') return null
  if (Array.isArray(point.value) && point.value.length >= 3) {
    const [lng, lat, weight] = point.value.map(Number)
    if (!Number.isFinite(lng) || !Number.isFinite(lat) || !Number.isFinite(weight)) return null
    return { name: point.name, lng, lat, weight, color: point.color }
  }
  const weight = Number(point.value)
  if (!Number.isFinite(weight)) return null
  const city = findCityPoint(point.name, point.province || focusValue)
  if (!city) return null
  return { name: point.name, lng: city.lng, lat: city.lat, weight, color: point.color }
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
  const mapName = options.mapName || 'china'
  const focus = options.focus || null
  const focusValue = options.focusValue || null
  // 只有省级汇总时省图上没有地市数值：压暗内部界线当作一整块省域，
  // 否则二十多条高亮地市边界看着像叠了一堆图层
  const aggregateOnly = !!options.aggregateOnly
  const nameOf = typeof options.nameOf === 'function' ? options.nameOf : normalizeProvince
  const focusName = options.focusName != null
    ? String(options.focusName)
    : focusValue ? nameOf(focusValue) : null
  const regions = (widget.regions || []).map(r => {
    const name = nameOf(r.name)
    const item = { name, value: Number(r.value) || 0 }
    if (focusName && name !== focusName) item.itemStyle = { opacity: 0.2 }
    return item
  })
  const values = regions.map(r => r.value)
  const min = Number.isFinite(widget.min) ? widget.min : Math.min(...values, 0)
  const max = Number.isFinite(widget.max) ? widget.max : Math.max(...values, 1)
  const accent = theme.accent
  const accent2 = theme.accent2
  const isLight = theme.mode === 'light'
  const mapBase = isLight ? '#e8f0fb' : withAlpha(accent, 0.1)
  const mapBorder = isLight ? '#93c5fd' : withAlpha(accent, 0.45)
  const mapRange = isLight
    ? ['#dbeafe', '#93c5fd', '#3b82f6', '#1d4ed8']
    : [withAlpha(accent, 0.1), withAlpha(accent, 0.38), withAlpha(accent2, 0.72), accent2]
  // option 会被序列化进 HTML，函数没法保留（会被 JSON.stringify 丢掉）；
  // 所以光斑大小在构建期按权重算好，作为每个数据点的 symbolSize。
  // 点位支持两种写法：[经度, 纬度, 权重]，或 { name, value } 按内置城市坐标解析，
  // 后者让省分下钻只写城市名和数值，不用手抄经纬度。
  const pointProvince = options.focusProvince || focusValue
  const rawPoints = (widget.points || [])
    .map(p => normalizePoint(p, pointProvince))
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
  const points = rawPoints.map((p, i) => {
    const weight = p.weight
    const point = {
      name: p.name,
      value: [p.lng, p.lat, weight],
      symbolSize: Math.round((6 + (weight / pointMax) * 16) * 10) / 10,
      itemStyle: p.color ? { color: p.color } : undefined,
    }
    if (labeled.has(i)) {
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
  const useGeo = points.length > 0 || !!(focus && focus.center)
  const series = [
    {
      type: 'map',
      map: mapName,
      roam: false,
      ...(useGeo ? { coordinateSystem: 'geo' } : {
        zoom: widget.zoom ?? 1.04,
        ...(focus && focus.zoom ? { zoom: focus.zoom } : {}),
        ...(focus && focus.center ? { center: focus.center } : {}),
        layoutCenter: ['50%', '50%'],
        layoutSize: '98%',
      }),
      label: {
        show: !!widget.labels && !focusValue,
        color: theme.text2,
        fontSize: 10,
      },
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
            borderWidth: 1,
          },
      emphasis: aggregateOnly
        ? { disabled: true }
        : {
            label: { show: true, color: theme.text, fontSize: 11 },
            itemStyle: { areaColor: withAlpha(accent, 0.45) },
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
      rippleEffect: { brushType: 'stroke', scale: 4, period: 4, number: 3 },
      itemStyle: {
        color: accent2,
        shadowBlur: 14,
        shadowColor: withAlpha(accent2, 0.8),
      },
      // 名称标签按点逐个开（见上方 labeled），系列级默认关闭
      label: { show: false },
      data: points,
    })
  }
  const option = {
    animationDuration: 900,
    tooltip: {
      ...tooltip(theme),
      // 省域汇总视图没有地市数值，悬停弹出空值反而误导
      show: !aggregateOnly,
      trigger: 'item',
      formatter: params => {
        if (params.seriesType === 'effectScatter') {
          return `${params.name}<br/>${params.value?.[2] ?? ''}`
        }
        return `${params.name}<br/>${params.value ?? ''}`
      },
    },
    visualMap: {
      show: widget.legend !== false && !focusValue,
      min,
      max,
      left: 12,
      bottom: 10,
      orient: 'vertical',
      itemWidth: 9,
      itemHeight: 70,
      text: ['高', '低'],
      textStyle: { color: theme.text2, fontSize: 10 },
      inRange: { color: mapRange },
      calculable: false,
    },
    series,
  }
  if (useGeo) {
    option.geo = {
      map: mapName,
      roam: false,
      silent: true,
      zoom: focus?.zoom ?? widget.zoom ?? 1.04,
      center: focus?.center,
      layoutCenter: ['50%', '50%'],
      layoutSize: '98%',
      label: { show: false },
      itemStyle: {
        areaColor: 'transparent',
        borderColor: withAlpha(accent, 0.28),
      },
      emphasis: { disabled: true },
    }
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
        font: '12px sans-serif',
      },
    }]
  }
  return option
}
