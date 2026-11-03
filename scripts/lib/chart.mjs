/**
 * 把 widget 数据转成 ECharts option。
 *
 * 约束：option 必须是纯 JSON（可序列化），因为它会被写进 HTML 的
 * window.__SCREEN_CHARTS__ 再由浏览器端 setOption。
 */

import { normalizeProvince } from './map-names.mjs'
import { parseNumber } from './numbers.mjs'
import { withAlpha } from './themes.mjs'

export const CHART_KINDS = [
  'line',
  'area',
  'bar',
  'horizontalBar',
  'stackedBar',
  'pie',
  'donut',
  'radar',
  'gauge',
  'scatter',
  'funnel',
]

const AXIS_KINDS = new Set(['line', 'area', 'bar', 'horizontalBar', 'stackedBar'])

export function isAxisChart(kind) {
  return AXIS_KINDS.has(kind)
}

function palette(theme, i) {
  const colors = theme.colors || []
  return colors[i % Math.max(1, colors.length)] || theme.accent
}

function baseText(theme) {
  return { color: theme.text2, fontSize: 11 }
}

function tooltip(theme) {
  return {
    show: true,
    backgroundColor: withAlpha(theme.bg, 0.94),
    borderColor: theme.border,
    borderWidth: 1,
    padding: [6, 10],
    textStyle: { color: theme.text, fontSize: 12 },
  }
}

function legend(theme, show) {
  return {
    show: show !== false,
    top: 0,
    right: 4,
    itemWidth: 9,
    itemHeight: 9,
    itemGap: 12,
    textStyle: { color: theme.text2, fontSize: 11 },
  }
}

function legendFor(theme, series, show) {
  return { ...legend(theme, show), data: series.map(s => s.name) }
}

function axisCommon(theme) {
  return {
    axisLabel: baseText(theme),
    axisLine: { lineStyle: { color: withAlpha(theme.accent, 0.35) } },
    axisTick: { show: false },
    splitLine: { lineStyle: { color: withAlpha(theme.accent, 0.1), type: 'dashed' } },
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
      { offset: 0, color: withAlpha(color, 0.38) },
      { offset: 1, color: withAlpha(color, 0) },
    ],
  }
}

export function buildChartOption(widget, theme) {
  const kind = widget.kind || widget.chart || 'line'
  const withLegend = widget.legend !== false && (widget.series?.length || 0) > 1
  switch (kind) {
    case 'line':
    case 'area':
      return lineOption(widget, theme, kind === 'area')
    case 'bar':
      return barOption(widget, theme, false)
    case 'stackedBar':
      return barOption(widget, theme, true)
    case 'horizontalBar':
      return horizontalBarOption(widget, theme)
    case 'pie':
    case 'donut':
      return pieOption(widget, theme, kind === 'donut')
    case 'radar':
      return radarOption(widget, theme)
    case 'gauge':
      return gaugeOption(widget, theme)
    case 'scatter':
      return scatterOption(widget, theme)
    case 'funnel':
      return funnelOption(widget, theme)
    default:
      return lineOption(widget, theme, false)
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
      lineStyle: { width: 2, color },
      itemStyle: { color },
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
      borderRadius: stacked ? 0 : [3, 3, 0, 0],
      color: s.color || palette(theme, i),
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

function horizontalBarOption(widget, theme) {
  const categories = widget.categories || []
  const series = (widget.series || []).map((s, i) => ({
    name: s.name || `系列${i + 1}`,
    type: 'bar',
    barMaxWidth: 14,
    itemStyle: {
      borderRadius: [0, 4, 4, 0],
      color: s.color || palette(theme, i),
    },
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

function pieOption(widget, theme, donut) {
  const items = widget.items || []
  const radius = donut ? ['44%', '78%'] : ['0%', '74%']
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
      lineStyle: { width: 2, color },
      itemStyle: { color },
      areaStyle: { color: withAlpha(color, 0.22) },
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
      indicator: indicators.map(it => ({ name: it.name, max: it.max ?? 100 })),
      axisName: { color: theme.text2, fontSize: 11 },
      splitLine: { lineStyle: { color: withAlpha(theme.accent, 0.15) } },
      splitArea: { areaStyle: { color: [withAlpha(theme.accent, 0.02), 'transparent'] } },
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
  return {
    animationDuration: 1000,
    series: [
      {
        type: 'gauge',
        startAngle: 210,
        endAngle: -30,
        min: 0,
        max,
        progress: { show: true, width: 10, itemStyle: { color } },
        axisLine: { lineStyle: { width: 10, color: [[1, withAlpha(theme.accent, 0.12)]] } },
        pointer: { show: false },
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: { show: false },
        anchor: { show: false },
        detail: {
          valueAnimation: true,
          offsetCenter: [0, '2%'],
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
      itemStyle: { color: withAlpha(color, 0.85) },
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
          color: theme.id === 'light' ? '#fff' : theme.bg,
          fontSize: 11,
          fontWeight: 600,
          position: 'inside',
        },
        itemStyle: { borderColor: withAlpha(theme.bg, 0.8), borderWidth: 1 },
        data: items.map((it, i) => ({
          name: it.name,
          value: it.value,
          itemStyle: { color: it.color || palette(theme, i) },
        })),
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

/** 中国地图（省级） */
export function buildMapOption(widget, theme) {
  const regions = (widget.regions || []).map(r => ({
    name: normalizeProvince(r.name),
    value: Number(r.value) || 0,
  }))
  const values = regions.map(r => r.value)
  const min = Number.isFinite(widget.min) ? widget.min : Math.min(...values, 0)
  const max = Number.isFinite(widget.max) ? widget.max : Math.max(...values, 1)
  const accent = theme.accent
  const accent2 = theme.accent2
  const isLight = theme.id === 'light'
  const mapBase = isLight ? '#e8f0fb' : withAlpha(accent, 0.1)
  const mapBorder = isLight ? '#93c5fd' : withAlpha(accent, 0.45)
  const mapRange = isLight
    ? ['#dbeafe', '#60a5fa', '#1d4ed8']
    : [withAlpha(accent, 0.12), withAlpha(accent, 0.55), accent2]
  return {
    animationDuration: 900,
    tooltip: {
      ...tooltip(theme),
      trigger: 'item',
      formatter: '{b}<br/>{c}',
    },
    visualMap: {
      show: widget.legend !== false,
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
    series: [
      {
        type: 'map',
        map: 'china',
        roam: false,
        zoom: widget.zoom ?? 1.04,
        layoutCenter: ['50%', '50%'],
        layoutSize: '98%',
        label: {
          show: !!widget.labels,
          color: theme.text2,
          fontSize: 10,
        },
        itemStyle: {
          areaColor: mapBase,
          borderColor: mapBorder,
          borderWidth: 1,
        },
        emphasis: {
          label: { show: true, color: theme.text, fontSize: 11 },
          itemStyle: { areaColor: withAlpha(accent, 0.45) },
        },
        select: { disabled: true },
        data: regions,
      },
    ],
  }
}
