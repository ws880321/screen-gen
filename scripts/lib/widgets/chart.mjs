import { CHART_KINDS, buildChartOption, resolveChartKind } from '../chart.mjs'
import { checkNumericList } from '../checks-shared.mjs'
import { numberItem, walkNumbers } from '../collect-shared.mjs'
import { MONTHS, ZONES, int, seriesValues } from '../demo-shared.mjs'
import { isBlank, isNumericLike, parseNumber } from '../numbers.mjs'
import { attr, chartEl, esc, formatNum, panel } from './shared.mjs'

function LocalStateChart(node, rect, ctx) {
  const local = node.localState
  const options = (Array.isArray(local.options) ? local.options : []).filter(opt => opt && opt.value)
  if (!options.length) return null
  const defaultValue = options.some(opt => opt.value === local.default) ? local.default : options[0].value
  const showTabs = local.tabs !== false
  const backLabel = local.backLabel || '返回'
  const chartH = Math.max(90, rect.h - 30)
  const tabs = []
  const panes = []
  options.forEach((opt, idx) => {
    const merged = { ...node, ...(opt.widget && typeof opt.widget === 'object' ? opt.widget : {}) }
    delete merged.localState
    delete merged.bind
    const kind = resolveChartKind(merged)
    const view = merged.kind === kind ? merged : { ...merged, kind }
    const option = buildChartOption(view, ctx.theme, { w: rect.w, h: chartH })
    const el = `chart-${node.id}__ls_${idx}`
    const meta = merged.stateAxis ? { stateAxis: merged.stateAxis } : undefined
    ctx.charts.push(meta ? { el, option, ...meta } : { el, option })
    const active = opt.value === defaultValue
    const label = opt.label || opt.value
    if (showTabs) {
      tabs.push(`<button type="button" class="local-state-tab${active ? ' is-active' : ''}" data-ls-go="${attr(opt.value)}" aria-pressed="${active}">${esc(label)}</button>`)
    }
    const triggers = opt.triggers && typeof opt.triggers === 'object' && !Array.isArray(opt.triggers)
      ? ` data-ls-triggers="${attr(JSON.stringify(opt.triggers))}"`
      : ''
    panes.push(`<div class="local-state-pane${active ? ' is-active' : ''}" data-ls-pane="${attr(opt.value)}" aria-hidden="${!active}"${triggers}>`
      + `<div class="echart" id="${attr(el)}" role="img" aria-label="${attr(merged.title || label || node.title || '图表')}"></div>`
      + '</div>')
  })
  const back = `<button type="button" class="local-state-back" data-ls-back${defaultValue === options[0].value ? '' : ''}${' hidden'}>${esc(backLabel)}</button>`
  const bar = `<div class="local-state-bar">${showTabs ? `<div class="local-state-tabs" role="group" aria-label="${attr(node.title || local.name || '面板视图')}">${tabs.join('')}</div>` : ''}${back}</div>`
  const body = `<div class="local-state" data-ls-default="${attr(defaultValue)}" data-ls-active="${attr(defaultValue)}">${bar}<div class="local-state-panes">${panes.join('')}</div></div>`
  return panel(node, rect, body, ctx, { className: 'w-chart', linkGroup: node.linkGroup })
}

function Chart(node, rect, ctx) {
  if (node.localState && Array.isArray(node.localState.options) && node.localState.options.length) {
    const local = LocalStateChart(node, rect, ctx)
    if (local) return local
  }
  const kind = resolveChartKind(node)
  const view = node.kind === kind ? node : { ...node, kind }
  if (kind === 'pie' || kind === 'donut') return Pie(view, rect, ctx)
  if (kind === 'ringGroup') return RingGroup(view, rect, ctx)
  if (kind === 'cylinderGroup') return CylinderGroup(view, rect, ctx)
  const option = buildChartOption(view, ctx.theme, { w: rect.w, h: rect.h })
  const meta = node.stateAxis ? { stateAxis: node.stateAxis } : undefined
  const note = chartNote(node)
  const body = chartEl(node, rect, ctx, option, meta)
    + (note ? `<div class="chart-note">${esc(note)}</div>` : '')
  return panel(node, rect, body, ctx, { className: 'w-chart', linkGroup: node.linkGroup })
}

/**
 * 局部缺数的说明：优先用 emptyHint；月类目不满 12 个或系列有 null 时自动提示。
 * 整块无数据仍走统一的空态占位，不会到渲染这里。
 */
function chartNote(node) {
  if (node.emptyHint) return node.emptyHint
  // 缺月提示只对常规月度趋势图有意义；themeRiver / candlestick 等 6 期图不误报
  const kind = node.kind || 'line'
  const monthlyKinds = new Set(['line', 'area', 'bar', 'stackedBar', 'combo'])
  if (!monthlyKinds.has(kind)) return ''
  const categories = Array.isArray(node.categories) ? node.categories : []
  if (categories.length >= 1 && categories.length < 12
    && categories.every(item => /^\d{1,2}\s*月$/.test(String(item).trim()))) {
    return '数据月份不足 12 个'
  }
  const gap = (node.series || []).some(series => Array.isArray(series?.data)
    && series.data.some(value => value === null || value === undefined || value === ''))
  return gap ? '存在缺失数据点' : ''
}

function CylinderGroup(node, rect, ctx) {
  const items = (Array.isArray(node.items) ? node.items : []).slice(0, 4)
  const cells = items.map((item, i) => {
    const max = Number(item.max) || 100
    const value = Number(item.value) || 0
    const pct = Math.max(0, Math.min(100, (value / max) * 100))
    const tone = ['accent', 'ok', 'warn', 'bad'].includes(item.tone)
      ? item.tone
      : (i === 0 ? 'accent' : i === 1 ? 'ok' : 'warn')
    return `<div class="cylinder-cell is-${tone}">`
      + `<div class="cylinder" style="--level:${pct.toFixed(1)}%"><span><b>${esc(formatNum(value))}</b><small>${esc(item.unit || '')}</small></span></div>`
      + `<div class="cylinder-label">${esc(item.name || item.label || '')}</div></div>`
  }).join('')
  return panel(node, rect, `<div class="cylinder-group" style="--cyl-count:${Math.max(1, Math.min(4, items.length))}">${cells}</div>`, ctx, {
    className: 'w-chart w-cylinder-group',
    linkGroup: node.linkGroup,
  })
}

function RingGroup(node, rect, ctx) {
  const items = (Array.isArray(node.items) ? node.items : []).slice(0, 3)
  const cells = items.map((item, i) => {
    const max = Number(item.max) || 100
    const value = Number(item.value) || 0
    const pct = Math.max(0, Math.min(100, (value / max) * 100))
    const tone = ['accent', 'ok', 'warn', 'bad'].includes(item.tone)
      ? item.tone
      : (i === 0 ? 'accent' : i === 1 ? 'ok' : 'warn')
    return `<div class="ring-cell is-${tone}">`
      + `<div class="ring-gauge" style="--ring-pct:${pct.toFixed(1)}%">`
      + `<span><b>${esc(formatNum(value))}</b><small>${esc(item.unit || '')}</small></span></div>`
      + `<div class="ring-label">${esc(item.name || item.label || '')}</div></div>`
  }).join('')
  return panel(node, rect, `<div class="ring-group">${cells}</div>`, ctx, {
    className: 'w-chart w-ring-group',
    linkGroup: node.linkGroup,
  })
}

function Pie(node, rect, ctx) {
  const items = node.items || []
  // 图例一律用 HTML 渲染（名称 + 数值）。面板窄或类别多时改为圆环下方两列，
  // 不用 ECharts 外置标签：标签会溢出面板被裁掉，而且小扇区的文字容易互相压。
  // 面板太矮时不堆叠，否则图例会把圆环挤到几乎没有高度（CSS 另有 min-height 兜底）。
  const stacked = items.length > 0 && (rect.w < 340 || items.length > 8) && rect.h >= 200
  const callout = node.labelMode === 'callout'
  const option = buildChartOption({ ...node, legend: false }, ctx.theme, { w: rect.w, h: rect.h })
  const series = option.series?.[0]
  if (series) {
    // 图表容器已经排除了右侧图例，圆心必须取容器中心；
    // 用 34% 偏移会让半径按较短边算出的圆环在左侧出界被裁。
    series.center = ['50%', '52%']
    series.label = callout
      ? {
        show: true,
        formatter: '{b}\n{d}%',
        color: ctx.theme.text2 || ctx.theme.text || 'inherit',
        fontSize: 11,
        lineHeight: 15,
      }
      : { show: false }
    series.labelLine = callout
      ? { show: true, length: 10, length2: 8, lineStyle: { color: ctx.theme.muted || ctx.theme.text2 || 'inherit' } }
      : { show: false }
    if (callout) series.labelLayout = { hideOverlap: true }
  }
  const el = `chart-${node.id}`
  ctx.charts.push(node.stateAxis ? { el, option, stateAxis: node.stateAxis } : { el, option })

  const colors = ctx.theme.colors || []
  const showLegend = node.legend !== false && node.legend !== 'none'
  const legend = items.length && showLegend
    ? `<ul class="pie-legend">${items.map((it, i) => {
      const color = it.color || colors[i % Math.max(1, colors.length)]
      // 图例宽度有限，长名称会省略号截断；title 让悬停仍能看到全名
      return `<li><i style="background:${color}"></i><span title="${esc(it.name)}">${esc(it.name)}</span><b>${esc(it.value)}</b></li>`
    }).join('')}</ul>`
    : ''
  const label = attr(node.title || '图表')
  const body = `<div class="pie-wrap${stacked ? ' is-stacked' : ''}"><div class="echart" id="${attr(el)}" role="img" aria-label="${label}"></div>${legend}</div>`
  return panel(node, rect, body, ctx, { className: 'w-chart w-pie', linkGroup: node.linkGroup })
}

const PIE_KINDS = new Set(['pie', 'donut', 'funnel'])

/** 支持 xName / yName 轴标题的直角坐标图型 */
const NAMED_AXIS_KINDS = new Set([
  'line', 'area', 'bar', 'stackedBar', 'bar3d',
  'horizontalBar', 'stackedHorizontalBar', 'scatter', 'boxplot',
])

export default {
  type: 'chart',
  minSize: [240, 150],
  needsTitle: true,
  dataWidget: true,
  render: Chart,
  hasData(node) {
    const kind = resolveChartKind(node)
    if (kind === 'ringGroup' || kind === 'cylinderGroup') return Array.isArray(node.items) && node.items.length > 0
    if (kind === 'gauge' || kind === 'ring') return isNumericLike(node.value)
    if (kind === 'radar') return Array.isArray(node.indicators) && node.indicators.length > 0 && hasSeriesData(node.series)
    if (PIE_KINDS.has(kind)) return Array.isArray(node.items) && node.items.length > 0
    if (kind === 'scatter' || kind === 'boxplot') return hasSeriesData(node.series)
    if (kind === 'sankey') {
      return (Array.isArray(node.nodes) && node.nodes.length > 0)
        || (Array.isArray(node.links) && node.links.length > 0)
    }
    if (kind === 'graph') {
      return (Array.isArray(node.nodes) && node.nodes.length > 0)
        || (Array.isArray(node.links) && node.links.length > 0)
    }
    if (kind === 'tree' || kind === 'sunburst' || kind === 'treemap') {
      return Array.isArray(node.hierarchy) && node.hierarchy.length > 0
    }
    if (kind === 'wordcloud') return Array.isArray(node.items) && node.items.length > 0
    if (kind === 'heatmap') {
      return Array.isArray(node.categories) && node.categories.length > 0
        && Array.isArray(node.yCategories) && node.yCategories.length > 0
        && hasSeriesData(node.series)
    }
    return Array.isArray(node.categories) && node.categories.length > 0 && hasSeriesData(node.series)
  },
  demo(w, rand) {
    const kind = resolveChartKind(w)
    switch (kind) {
      case 'wordcloud':
        if (!w.items?.length) {
          w.items = ['占道经营', '共享单车', '垃圾满溢', '井盖破损', '路灯不亮', '道路破损', '违法建设', '噪音扰民'].map((name, i) => ({ name, value: 120 - i * 12 }))
        }
        return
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
      case 'cylinderGroup':
        if (!w.items?.length) {
          w.items = [
            { name: '1# 液位', value: 72, unit: '%', tone: 'accent' },
            { name: '2# 液位', value: 58, unit: '%', tone: 'ok' },
            { name: '3# 液位', value: 86, unit: '%', tone: 'warn' },
          ]
        }
        return
      case 'ringGroup':
        if (!w.items?.length) {
          w.items = [
            { name: '覆盖率', value: 86, unit: '%', tone: 'accent' },
            { name: '在线率', value: 94, unit: '%', tone: 'ok' },
            { name: '完成度', value: 68, unit: '%', tone: 'warn' },
          ]
        }
        return
      case 'gauge':
        if (isBlank(w.value)) w.value = int(rand, 45, 95)
        if (!Number.isFinite(w.max)) w.max = 100
        if (!w.unit) w.unit = '%'
        return
      case 'ring':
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
      case 'sankey':
        if (!w.nodes?.length) {
          w.nodes = ['电网', '光伏', '风电', '储能', 'PCS', '负荷', '充电桩'].map(name => ({ name }))
        }
        if (!w.links?.length) {
          w.links = [
            { source: '电网', target: '储能', value: 120 },
            { source: '电网', target: '负荷', value: 260 },
            { source: '电网', target: '充电桩', value: 45 },
            { source: '光伏', target: '储能', value: 80 },
            { source: '光伏', target: '负荷', value: 65 },
            { source: '风电', target: '负荷', value: 70 },
            { source: '储能', target: 'PCS', value: 95 },
            { source: 'PCS', target: '负荷', value: 88 },
          ]
        }
        if (!w.unit) w.unit = 'MWh'
        return
      case 'tree':
      case 'sunburst':
      case 'treemap':
        if (!w.hierarchy?.length) {
          w.hierarchy = [
            { name: '全部业务', children: [
              { name: '数字员工', value: 612, children: [{ name: '智能问答', value: 286 }, { name: '文档处理', value: 196 }, { name: '流程自动化', value: 130 }] },
              { name: 'MaaS 平台', value: 386, children: [{ name: '模型调用', value: 218 }, { name: '应用开发', value: 108 }, { name: '算力调度', value: 60 }] },
            ] },
          ]
        }
        return
      case 'themeRiver':
        if (!w.categories?.length) w.categories = ['1月', '2月', '3月', '4月', '5月', '6月']
        if (!w.series?.length) {
          w.series = ['数字员工', 'MaaS', '生态'].map(name => ({
            name,
            data: w.categories.map(() => int(rand, 20, 100)),
          }))
        }
        return
      case 'candlestick':
        if (!w.categories?.length) w.categories = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月']
        if (!w.series?.length) {
          let base = int(rand, 80, 120)
          const data = w.categories.map(() => {
            const open = base
            const close = open + int(rand, -12, 14)
            const low = Math.min(open, close) - int(rand, 1, 6)
            const high = Math.max(open, close) + int(rand, 1, 6)
            base = close
            return [open, close, low, high]
          })
          w.series = [{ name: '指数', data }]
        }
        return
      case 'graph':
        if (!w.nodes?.length) {
          w.nodes = ['统一网关', '认证中心', '模型路由', '计费中心', 'Token 平台', '数字员工', 'MaaS'].map((name, i) => ({ name, value: 20 + i * 8 }))
        }
        if (!w.links?.length) {
          w.links = [
            { source: '统一网关', target: '认证中心', value: 1 },
            { source: '统一网关', target: '模型路由', value: 2 },
            { source: '模型路由', target: '计费中心', value: 2 },
            { source: '模型路由', target: 'Token 平台', value: 2 },
            { source: '数字员工', target: '统一网关', value: 1 },
            { source: 'MaaS', target: '统一网关', value: 1 },
          ]
        }
        return
      case 'bullet':
        if (!w.categories?.length) w.categories = ZONES.slice(0, 6)
        if (!w.series?.length) w.series = [{ name: '完成', data: w.categories.map(() => int(rand, 40, 96)) }]
        if (!Array.isArray(w.targets) || !w.targets.length) w.targets = w.categories.map(() => int(rand, 80, 120))
        return
      case 'heatmap':
        if (!w.categories?.length) w.categories = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
        if (!w.yCategories?.length) w.yCategories = ZONES.slice(0, 8)
        if (!w.series?.length) {
          w.series = [{
            name: '风险等级',
            data: w.categories.flatMap((_, x) => w.yCategories.map((__, y) => [x, y, int(rand, 0, 3)])),
          }]
        }
        return
      case 'horizontalBar':
        if (!w.categories?.length) w.categories = ZONES.slice(0, 6)
        if (!w.series?.length) {
          w.series = [{ name: '数量', data: seriesValues(rand, w.categories.length, 10, 100) }]
        }
        return
      case 'stackedHorizontalBar':
        if (!w.categories?.length) w.categories = ZONES.slice(0, 4)
        if (!w.series?.length) {
          w.series = ['本期', '上期', '其他'].map(name => ({
            name,
            data: seriesValues(rand, w.categories.length, 10, 60),
          }))
        }
        return
      case 'mirrorBar':
        if (!w.categories?.length) w.categories = ['0–2', '3–5', '6–11', '12–14', '15–17', '18–59']
        if (!w.series?.length) {
          w.series = [
            { name: '男性', data: seriesValues(rand, w.categories.length, 20, 90) },
            { name: '女性', data: seriesValues(rand, w.categories.length, 20, 90) },
          ]
        }
        return
      case 'waterfall':
        if (!w.categories?.length) w.categories = ['期初', '出生', '死亡', '迁入', '迁出', '期末']
        if (!w.series?.length) {
          const start = int(rand, 8000, 12000)
          const birth = int(rand, 200, 500)
          const death = int(rand, 100, 400)
          const inFlow = int(rand, 300, 900)
          const outFlow = int(rand, 200, 700)
          w.series = [{
            name: '人口变动',
            data: [start, birth, -death, inFlow, -outFlow, start + birth - death + inFlow - outFlow],
          }]
        }
        return
      case 'combo': {
        if (!w.categories?.length) w.categories = MONTHS
        if (!w.series?.length) {
          const base = seriesValues(rand, w.categories.length, 80, 140)
          let acc = 0
          const cumulative = base.map(value => { acc += value; return Math.round(acc) })
          w.series = [
            { name: '新增', type: 'bar', data: base },
            { name: '累计', type: 'line', axis: 1, smooth: true, data: cumulative },
          ]
        }
        return
      }
      case 'boxplot':
        if (!w.categories?.length) w.categories = ['华东', '华南', '华北', '西南', '西北']
        if (!w.series?.length) {
          w.series = [{
            name: '处理时长',
            data: w.categories.map(() => {
              const min = int(rand, 5, 20)
              const q1 = min + int(rand, 5, 15)
              const med = q1 + int(rand, 5, 15)
              const q3 = med + int(rand, 5, 15)
              const max = q3 + int(rand, 5, 20)
              return [min, q1, med, q3, max]
            }),
          }]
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
    const kind = resolveChartKind(node)
    const rawKind = node.kind
    if (!CHART_KINDS.includes(kind)) {
      err(`${label}: 未知图表类型 "${rawKind}"，可用：${CHART_KINDS.join(', ')}`)
      return
    }
    if ((kind === 'ringGroup' || kind === 'cylinderGroup') && (!Array.isArray(node.items) || node.items.length === 0)) {
      warn(`${label}: ringGroup 需要 items（最多 3 个环形指标）`)
    }
    const hasData = Array.isArray(node.series) && node.series.length
      || Array.isArray(node.items) && node.items.length
      || Array.isArray(node.nodes) && node.nodes.length
      || Array.isArray(node.links) && node.links.length
      || Array.isArray(node.hierarchy) && node.hierarchy.length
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
    if (kind === 'boxplot') {
      if (Array.isArray(node.series) && node.series.length && (!Array.isArray(node.categories) || !node.categories.length)) {
        err(`${label}: boxplot 需要 categories（类别轴）`)
      }
      ;(node.series || []).forEach((series, si) => {
        const data = Array.isArray(series?.data) ? series.data : []
        if (Array.isArray(node.categories) && node.categories.length && data.length && data.length !== node.categories.length) {
          warn(`${label}: series[${si}].data 有 ${data.length} 组，但 categories 有 ${node.categories.length} 个`)
        }
        data.forEach((point, pi) => {
          if (!Array.isArray(point) || point.length !== 5) {
            err(`${label}: series[${si}].data[${pi}] 需要 [min, Q1, median, Q3, max] 五个数字`)
            return
          }
          const nums = point.map(value => parseNumber(value))
          if (nums.some(value => value == null)) {
            err(`${label}: series[${si}].data[${pi}] 五个值都必须是数字`)
            return
          }
          for (let j = 1; j < nums.length; j += 1) {
            if (nums[j] < nums[j - 1]) {
              err(`${label}: series[${si}].data[${pi}] 需满足 min ≤ Q1 ≤ median ≤ Q3 ≤ max`)
              break
            }
          }
        })
      })
      if ((node.series || []).length > 1) warn(`${label}: boxplot 多系列在同一类别轴会并排/重叠，建议单系列对比类别`)
    }
    if ((kind === 'gauge' || kind === 'ring') && node.value !== undefined && !isNumericLike(node.value)) {
      err(`${label}: ${kind} 的 value 必须是数字或可解析的数值字符串`)
    }
    if (kind === 'heatmap') {
      if (!Array.isArray(node.yCategories) || node.yCategories.length === 0) {
        warn(`${label}: heatmap 缺少 yCategories，纵轴会为空`)
      }
      if (Array.isArray(node.categories) && Array.isArray(node.yCategories) && node.series) {
        const maxX = node.categories.length - 1
        const maxY = node.yCategories.length - 1
        node.series.forEach((series, si) => {
          for (const [pi, point] of (series.data || []).entries()) {
            if (!Array.isArray(point) || point.length < 2) continue
            if (!Number.isInteger(Number(point[0])) || !Number.isInteger(Number(point[1]))) {
              err(`${label}: series[${si}].data[${pi}] 的 x/y 必须是整数索引`)
            }
            else if (Number(point[0]) < 0 || Number(point[0]) > maxX || Number(point[1]) < 0 || Number(point[1]) > maxY) {
              err(`${label}: series[${si}].data[${pi}] 的 x/y 超出 categories/yCategories 范围`)
            }
          }
        })
      }
    }
    if (kind === 'sankey') {
      if (node.series?.length) warn(`${label}: sankey 使用 nodes / links，series 会被忽略`)
      if (node.categories?.length) warn(`${label}: sankey 不使用 categories，节点请写进 nodes`)
      const declared = new Set((node.nodes || []).map(item => item?.name).filter(Boolean))
      ;(node.links || []).forEach((link, i) => {
        if (!link || typeof link !== 'object') {
          err(`${label}: links[${i}] 必须是对象`)
          return
        }
        if (!link.source || !link.target) err(`${label}: links[${i}] 缺少 source / target`)
        if (!isNumericLike(link.value)) err(`${label}: links[${i}].value 必须是数字`)
        if (declared.size) {
          if (link.source && !declared.has(link.source)) err(`${label}: links[${i}].source "${link.source}" 不在 nodes 中`)
          if (link.target && !declared.has(link.target)) err(`${label}: links[${i}].target "${link.target}" 不在 nodes 中`)
        }
      })
    }
    if (kind === 'tree' || kind === 'sunburst' || kind === 'treemap') {
      const checkNode = (item, path) => {
        if (!item || typeof item !== 'object') { err(`${label}: ${path} 必须是对象`); return }
        if (!item.name) err(`${label}: ${path} 缺少 name`)
        if (Array.isArray(item.children)) item.children.forEach((child, i) => checkNode(child, `${path}.children[${i}]`))
      }
      ;(node.hierarchy || []).forEach((item, i) => checkNode(item, `hierarchy[${i}]`))
      if (!node.hierarchy?.length) info(`${label}: 未提供 hierarchy，将使用内置演示数据`)
    }
    if (kind === 'graph') {
      const names = new Set((node.nodes || []).map(item => item?.name).filter(Boolean))
      ;(node.links || []).forEach((link, i) => {
        if (!link?.source || !link?.target) err(`${label}: links[${i}] 缺少 source / target`)
        if (names.size && link?.source && !names.has(link.source)) err(`${label}: links[${i}].source "${link.source}" 不在 nodes 中`)
        if (names.size && link?.target && !names.has(link.target)) err(`${label}: links[${i}].target "${link.target}" 不在 nodes 中`)
      })
    }
    if (kind === 'candlestick') {
      ;(node.series || []).forEach((series, si) => {
        ;(series?.data || []).forEach((point, pi) => {
          if (!Array.isArray(point) || point.length < 4) err(`${label}: series[${si}].data[${pi}] 需要 [开, 收, 低, 高] 四个数`)
        })
      })
    }
    if (kind === 'bullet') {
      if (node.targets !== undefined && !Array.isArray(node.targets)) err(`${label}: targets 必须是数字数组`)
      else if (Array.isArray(node.targets)) {
        node.targets.forEach((target, i) => {
          if (!isNumericLike(target)) err(`${label}: targets[${i}] 必须是数字`)
        })
      }
      if (node.series && node.series.length > 1) warn(`${label}: bullet 只使用第一条系列，其余会被忽略`)
    }
    if (kind === 'mirrorBar' && node.series && node.series.length !== 2) {
      err(`${label}: mirrorBar 需要两条系列（左侧男性 / 右侧女性），当前 ${node.series.length} 条`)
    }
    if (kind === 'waterfall') {
      const data = node.series?.[0]?.data
      if (Array.isArray(data)) {
        if (data.length < 3) err(`${label}: waterfall 至少需要 3 个数据点（期初 / 增减 / 期末）`)
        if (Array.isArray(node.categories) && node.categories.length !== data.length) {
          err(`${label}: waterfall 的 categories（${node.categories.length}）与系列数据（${data.length}）长度不一致`)
        }
      }
    }
    if (kind === 'stackedHorizontalBar') {
      if (node.percent !== undefined && typeof node.percent !== 'boolean') {
        err(`${label}: percent 必须是布尔值`)
      }
      if (node.series && node.series.length < 2) {
        warn(`${label}: stackedHorizontalBar 只有一条系列，堆叠不会产生对比效果`)
      }
    }
    if (node.annotations !== undefined) {
      if (!Array.isArray(node.annotations)) warn(`${label}: annotations 必须是数组，标注会被忽略`)
      else node.annotations.forEach((item, i) => {
        if (!item || typeof item !== 'object') { warn(`${label}: annotations[${i}] 必须是对象`); return }
        if (!['peak', 'valley', 'target', 'threshold', 'anomaly'].includes(item.type)) {
          warn(`${label}: annotations[${i}].type 只能是 peak / valley / target / threshold / anomaly`)
        }
        if (['target', 'threshold', 'anomaly'].includes(item.type) && !isNumericLike(item.value)) {
          warn(`${label}: annotations[${i}].value 必须是数字`)
        }
      })
    }
    if (kind === 'combo') {
      if (node.axisName !== undefined) {
        if (!Array.isArray(node.axisName) || node.axisName.length > 2) {
          err(`${label}: axisName 必须是 [左轴名, 右轴名] 形式的数组`)
        }
        else if (!node.bind && !node.series?.some(s => s && s.axis === 1) && node.axisName[1]) {
          warn(`${label}: 写了右轴名 axisName[1]，但没有 axis:1 的系列，右轴不会出现`)
        }
      }
      node.series?.forEach((series, si) => {
        if (!series || typeof series !== 'object') return
        if (series.type !== undefined && !['bar', 'line', 'area'].includes(series.type)) {
          err(`${label}: series[${si}].type 只能是 bar / line / area（当前 ${JSON.stringify(series.type)}）`)
        }
        if (series.axis !== undefined && series.axis !== 0 && series.axis !== 1) {
          err(`${label}: series[${si}].axis 只能是 0（左轴）或 1（右轴）`)
        }
        if (series.stack !== undefined && (typeof series.stack !== 'string' || !series.stack)) {
          err(`${label}: series[${si}].stack 必须是非空字符串（同名的系列会堆叠）`)
        }
        if (series.smooth !== undefined && typeof series.smooth !== 'boolean') {
          err(`${label}: series[${si}].smooth 必须是布尔值`)
        }
      })
    }
    // 轴标题字段只对部分图型生效，误用时明确提示，不再静默忽略
    if (node.axisName !== undefined && kind !== 'combo') {
      warn(`${label}: axisName 仅 combo（双轴）图生效，${kind} 会忽略；单轴图请用 xName / yName`)
    }
    if ((node.xName !== undefined || node.yName !== undefined) && !NAMED_AXIS_KINDS.has(kind)) {
      warn(`${label}: xName / yName 仅 line / area / bar / horizontalBar / scatter 等常规坐标图生效，${kind} 会忽略`)
    }
  },
  /** 饼图图例也占地方：放不下时提醒减少类别或加大面板（表格以外最容易踩的容量问题） */
  capacity(node, rect) {
    const kind = resolveChartKind(node)
    if (kind !== 'pie' && kind !== 'donut') return null
    const count = node.items?.length || 0
    if (!count) return null
    const bodyH = rect.h - 54
    const stacked = (rect.w < 340 || count > 8) && rect.h >= 200
    const visible = stacked
      ? Math.max(0, Math.floor((bodyH - 56 + 2) / 20)) * 2
      : Math.max(0, Math.floor((bodyH + 8) / 26))
    return { visible, scrolls: false }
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
    for (const [i, target] of (node.targets || []).entries()) {
      const item = numberItem(id, `targets[${i}]`, target)
      if (item) out.push(item)
    }
    for (const link of node.links || []) {
      const item = numberItem(id, `links[${link.source || ''}→${link.target || ''}]`, link.value)
      if (item) out.push(item)
    }
    for (const item of node.nodes || []) {
      const value = numberItem(id, `nodes[${item.name || ''}]`, item.value)
      if (value) out.push(value)
    }
    const walkTree = (items, path) => {
      ;(items || []).forEach((item, i) => {
        const value = numberItem(id, `${path}[${item?.name || i}]`, item?.value)
        if (value) out.push(value)
        if (Array.isArray(item?.children)) walkTree(item.children, `${path}[${item?.name || i}].children`)
      })
    }
    walkTree(node.hierarchy, 'hierarchy')
    return out
  },
}

function hasSeriesData(series) {
  return Array.isArray(series) && series.some(s => Array.isArray(s?.data) && s.data.length > 0)
}
