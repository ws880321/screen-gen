import { CHART_KINDS, buildChartOption } from '../chart.mjs'
import { checkNumericList } from '../checks-shared.mjs'
import { numberItem, walkNumbers } from '../collect-shared.mjs'
import { MONTHS, ZONES, int, seriesValues } from '../demo-shared.mjs'
import { isBlank, isNumericLike } from '../numbers.mjs'
import { attr, chartEl, esc, panel } from './shared.mjs'

function Chart(node, rect, ctx) {
  const kind = node.kind || node.chart || 'line'
  if (kind === 'pie' || kind === 'donut') return Pie(node, rect, ctx)
  const option = buildChartOption(node, ctx.theme)
  return panel(node, rect, chartEl(node, rect, ctx, option), ctx, { className: 'w-chart' })
}

function Pie(node, rect, ctx) {
  const items = node.items || []
  const showLegend = rect.w >= 340 && items.length > 0 && items.length <= 8
  const option = buildChartOption({ ...node, legend: false }, ctx.theme)
  const series = option.series?.[0]
  if (series) {
    if (showLegend) series.center = ['34%', '52%']
    else {
      series.label = { show: true, color: ctx.theme.text2, fontSize: 11, formatter: '{b}\n{d}%' }
      series.labelLine = { show: true, length: 8, length2: 8, lineStyle: { color: ctx.theme.accent, opacity: 0.4 } }
    }
  }
  const el = `chart-${node.id}`
  ctx.charts.push({ el, option })

  const colors = ctx.theme.colors || []
  const legend = showLegend
    ? `<ul class="pie-legend">${items.map((it, i) => {
      const color = it.color || colors[i % Math.max(1, colors.length)]
      return `<li><i style="background:${color}"></i><span>${esc(it.name)}</span><b>${esc(it.value)}</b></li>`
    }).join('')}</ul>`
    : ''
  const label = attr(node.title || '图表')
  const body = `<div class="pie-wrap"><div class="echart" id="${attr(el)}" role="img" aria-label="${label}"></div>${legend}</div>`
  return panel(node, rect, body, ctx, { className: 'w-chart w-pie' })
}

const PIE_KINDS = new Set(['pie', 'donut', 'funnel'])

export default {
  type: 'chart',
  minSize: [240, 150],
  needsTitle: true,
  dataWidget: true,
  render: Chart,
  hasData(node) {
    const kind = node.kind || 'line'
    if (kind === 'gauge') return isNumericLike(node.value)
    if (kind === 'radar') return Array.isArray(node.indicators) && node.indicators.length > 0 && hasSeriesData(node.series)
    if (PIE_KINDS.has(kind)) return Array.isArray(node.items) && node.items.length > 0
    if (kind === 'scatter') return hasSeriesData(node.series)
    return Array.isArray(node.categories) && node.categories.length > 0 && hasSeriesData(node.series)
  },
  demo(w, rand) {
    const kind = w.kind || 'line'
    switch (kind) {
      case 'pie':
      case 'donut':
        if (!w.items?.length) {
          w.items = ZONES.slice(0, 5).map(name => ({ name, value: int(rand, 10, 100) }))
        }
        return
      case 'funnel':
        if (!w.items?.length) {
          w.items = ['曝光', '点击', '访问', '加购', '成交'].map((name, i) => ({
            name,
            value: 1000 - i * 160 + int(rand, -40, 40),
          }))
        }
        return
      case 'radar':
        if (!w.indicators?.length) {
          w.indicators = ['性能', '可用性', '安全', '成本', '体验'].map(name => ({ name, max: 100 }))
        }
        if (!w.series?.length) {
          w.series = [{ name: '本期', data: seriesValues(rand, 5, 40, 98) }]
        }
        return
      case 'gauge':
        if (isBlank(w.value)) w.value = int(rand, 45, 95)
        if (!Number.isFinite(w.max)) w.max = 100
        if (!w.unit) w.unit = '%'
        return
      case 'scatter':
        if (!w.series?.length) {
          w.series = [{
            name: '样本',
            data: Array.from({ length: 26 }, () => [int(rand, 10, 100), int(rand, 10, 100)]),
          }]
        }
        return
      case 'horizontalBar':
        if (!w.categories?.length) w.categories = ZONES.slice(0, 6)
        if (!w.series?.length) {
          w.series = [{ name: '数量', data: seriesValues(rand, w.categories.length, 10, 100) }]
        }
        return
      default:
        if (!w.categories?.length) w.categories = MONTHS
        if (!w.series?.length) {
          w.series = [
            { name: '本期', data: seriesValues(rand, w.categories.length, 20, 100) },
            { name: '上期', data: seriesValues(rand, w.categories.length, 15, 85) },
          ]
        }
    }
  },
  validate(node, label, { err, warn, info }) {
    const kind = node.kind || node.chart || 'line'
    if (!CHART_KINDS.includes(kind)) {
      err(`${label}: 未知图表类型 "${kind}"，可用：${CHART_KINDS.join(', ')}`)
      return
    }
    const hasData = Array.isArray(node.series) && node.series.length
      || Array.isArray(node.items) && node.items.length
      || isNumericLike(node.value)
    if (!hasData) info(`${label}: 未提供数据，将使用内置演示数据`)
    if (node.total !== undefined && !isNumericLike(node.total)) err(`${label}: total 必须是数字`)
    if (node.items) {
      node.items.forEach((item, i) => {
        if (!item || typeof item !== 'object' || item.value === undefined) {
          err(`${label}: items[${i}] 缺少 value`)
        }
        else if (!isNumericLike(item.value)) {
          err(`${label}: items[${i}].value 必须是数字（当前 ${JSON.stringify(item.value)}）`)
        }
      })
    }
    if (node.series) {
      node.series.forEach((series, si) => {
        if (!series || !Array.isArray(series.data)) {
          if (series && series.data !== undefined) err(`${label}: series[${si}].data 必须是数组`)
          return
        }
        series.data.forEach((point, pi) => {
          if (Array.isArray(point)) checkNumericList(point, label, `series[${si}].data[${pi}]`, err, warn)
          else checkNumericList([point], label, `series[${si}].data`, err, warn)
        })
      })
    }
    if (kind === 'gauge' && node.value !== undefined && !isNumericLike(node.value)) {
      err(`${label}: gauge 的 value 必须是数字或可解析的数值字符串`)
    }
  },
  numbers(node, id) {
    const out = []
    const value = numberItem(id, 'value', node.value)
    if (value) out.push(value)
    for (const s of node.series || []) walkNumbers(id, `series[${s.name || ''}]`, s.data, 'data', out)
    for (const it of node.items || []) {
      const item = numberItem(id, `items[${it.name || ''}]`, it.value)
      if (item) out.push(item)
    }
    return out
  },
}

function hasSeriesData(series) {
  return Array.isArray(series) && series.some(s => Array.isArray(s?.data) && s.data.length > 0)
}
