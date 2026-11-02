/**
 * 组件渲染。
 *
 * 每个函数返回 HTML 字符串；图表类组件把 option 推进 ctx.charts，
 * 由页面底部的运行时代码统一 echarts.init + setOption。
 */

import { buildChartOption, buildMapOption, buildSparklineOption } from './chart.mjs'
import { hasWidgetData, isDataWidget } from './data.mjs'
import { safeImageUrl, sanitizeHtml } from './sanitize.mjs'

const CORNERS = '<i class="w-corner tl"></i><i class="w-corner tr"></i><i class="w-corner bl"></i><i class="w-corner br"></i>'

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const attr = esc
const num = n => Math.round(n * 10) / 10

function panel(node, rect, body, ctx, opts = {}) {
  const bare = opts.bare ?? !!node.bare
  const hasTitle = !!node.title && opts.title !== false
  const classes = ['w', bare && 'bare', !hasTitle && 'no-title', opts.className]
    .filter(Boolean)
    .join(' ')
  const delay = (ctx.seq += 1) * 30
  return `<section class="${classes}" style="left:${num(rect.x)}px;top:${num(rect.y)}px;width:${num(rect.w)}px;height:${num(rect.h)}px;animation-delay:${delay}ms" data-id="${attr(node.id)}">`
    + `${bare ? '' : CORNERS}`
    + `${hasTitle ? `<div class="w-title"><span>${esc(node.title)}</span></div>` : ''}`
    + `<div class="w-body">${body}</div>`
    + '</section>'
}

function chart(node, rect, ctx, option) {
  const el = `chart-${node.id}`
  ctx.charts.push({ el, option })
  return `<div class="echart" id="${attr(el)}" role="img" aria-label="${attr(node.title || node.id || '图表')}"></div>`
}

export function renderWidget(node, rect, ctx) {
  // --no-demo 且没有真实数据：明确显示空状态，不渲染空图或 undefined
  if (isDataWidget(node.type) && !hasWidgetData(node)) {
    return panel(node, rect, '<div class="placeholder">暂无数据</div>', ctx, { className: `w-${node.type}` })
  }
  switch (node.type) {
    case 'kpi':
    case 'stat':
      return Kpi(node, rect, ctx)
    case 'chart':
      return Chart(node, rect, ctx)
    case 'map':
      return MapWidget(node, rect, ctx)
    case 'rank':
      return Rank(node, rect, ctx)
    case 'table':
      return Table(node, rect, ctx)
    case 'progress':
      return Progress(node, rect, ctx)
    case 'timeline':
      return Timeline(node, rect, ctx)
    case 'status':
      return Status(node, rect, ctx)
    case 'list':
      return List(node, rect, ctx)
    case 'text':
      return Text(node, rect, ctx)
    case 'custom':
      return Custom(node, rect, ctx)
    case 'image':
      return Image(node, rect, ctx)
    default:
      return panel(node, rect, `<div class="placeholder">未知组件类型：${esc(node.type)}</div>`, ctx)
  }
}

/* ---------------- KPI ---------------- */

function Kpi(node, rect, ctx) {
  // number 原样显示；字符串视为用户预格式化好的值（如 "1.2万"），不再转数字
  const value = Number.isFinite(node.value)
    ? node.value
    : (typeof node.value === 'string' && node.value.trim() ? node.value : '--')
  const unit = node.unit ? `<span class="kpi-unit">${esc(node.unit)}</span>` : ''
  const hasDelta = Number.isFinite(node.delta)
  let deltaHtml = ''
  if (hasDelta) {
    const up = node.delta >= 0
    const good = node.deltaTone === 'good'
      ? true
      : node.deltaTone === 'bad'
        ? false
        : node.deltaTone === 'neutral'
          ? null
          : node.deltaGood === false ? !up : up
    const toneClass = good === null ? 'neutral' : good ? 'is-good' : 'is-bad'
    const label = node.deltaLabel ? `<span class="kpi-delta-label">${esc(node.deltaLabel)}</span>` : ''
    deltaHtml = `<div class="kpi-meta"><span class="kpi-delta ${toneClass}">${up ? '▲' : '▼'} ${Math.abs(node.delta)}${esc(node.deltaUnit || '%')}</span>${label}</div>`
  }
  else if (node.hint) {
    deltaHtml = `<div class="kpi-meta"><span class="kpi-delta-label">${esc(node.hint)}</span></div>`
  }

  const spark = Array.isArray(node.spark) && node.spark.length > 1 && rect.h >= 140
  let sparkHtml = ''
  if (spark) {
    const el = `spark-${node.id}`
    sparkHtml = `<div class="kpi-spark" id="${attr(el)}"></div>`
    ctx.charts.push({
      el,
      option: buildSparklineOption(node.spark, ctx.theme, node.color || ctx.theme.accent),
    })
  }

  const tone = node.tone === 'danger' || node.tone === 'warning' || node.tone === 'success'
    ? ` tone-${node.tone}`
    : ''
  const body = `<div class="kpi${tone}${spark ? ' has-spark' : ''}${rect.h < 140 ? ' compact' : ''}">`
    + `<div class="kpi-value"><b>${esc(value)}</b>${unit}</div>`
    + deltaHtml
    + sparkHtml
    + '</div>'
  return panel(node, rect, body, ctx, { className: 'w-kpi' })
}

/* ---------------- 图表 ---------------- */

function Chart(node, rect, ctx) {
  const kind = node.kind || node.chart || 'line'
  if (kind === 'pie' || kind === 'donut') return Pie(node, rect, ctx)
  const option = buildChartOption(node, ctx.theme)
  return panel(node, rect, chart(node, rect, ctx, option), ctx, { className: 'w-chart' })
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

function MapWidget(node, rect, ctx) {
  const option = buildMapOption(node, ctx.theme)
  return panel(node, rect, chart(node, rect, ctx, option), ctx, { className: 'w-map' })
}

/* ---------------- 排行 ---------------- */

function Rank(node, rect, ctx) {
  const items = (node.items || []).slice(0, Math.max(1, Math.floor((rect.h - 50) / 34)))
  const max = Number.isFinite(node.max) ? node.max : Math.max(...items.map(i => Number(i.value) || 0), 1)
  const rows = items.map((item, i) => {
    const pct = Math.max(2, Math.min(100, ((Number(item.value) || 0) / max) * 100))
    return `<div class="rank-row">`
      + `<span class="rank-no${i < 3 ? ' top' : ''}">${i + 1}</span>`
      + `<span class="rank-name">${esc(item.name)}</span>`
      + `<span class="rank-bar"><i style="width:${pct.toFixed(1)}%;animation-delay:${i * 60}ms"></i></span>`
      + `<span class="rank-val">${esc(item.value)}</span>`
      + '</div>'
  }).join('')
  return panel(node, rect, `<div class="rank">${rows}</div>`, ctx, { className: 'w-rank' })
}

/* ---------------- 表格 ---------------- */

function Table(node, rect, ctx) {
  const columns = node.columns || []
  const rows = node.rows || []
  const cols = columns.map(c => (Number.isFinite(c.width) ? `${c.width}px` : '1fr')).join(' ')
  const head = columns.map(c => `<span class="tbl-cell" style="text-align:${c.align || 'left'}">${esc(c.label ?? c.key)}</span>`).join('')
  const rowHtml = r => `<div class="tbl-row">${columns.map(c => `<span class="tbl-cell" style="text-align:${c.align || 'left'}">${esc(r[c.key] ?? '')}</span>`).join('')}</div>`

  const available = rect.h - (node.title ? 46 : 10) - 32
  const maxRows = Math.max(1, Math.floor(available / 30))
  const scrolling = rows.length > maxRows
  const visible = scrolling ? rows.slice(0, maxRows) : rows
  const trackRows = scrolling ? visible.concat(visible) : visible
  const track = `<div class="tbl-track" style="${scrolling ? `--dur:${Math.max(6, visible.length * 2.2)}s` : 'animation:none'}">${trackRows.map(rowHtml).join('')}</div>`

  const body = `<div class="tbl" style="--cols:${cols}">`
    + `<div class="tbl-head">${head}</div>`
    + `<div class="tbl-scroll">${track}</div>`
    + '</div>'
  return panel(node, rect, body, ctx, { className: 'w-table' })
}

/* ---------------- 进度 ---------------- */

function Progress(node, rect, ctx) {
  const bodyH = rect.h - (node.title ? 54 : 18)
  const items = (node.items || []).slice(0, Math.max(1, Math.floor((bodyH + 8) / 34)))
  const rows = items.map((item, i) => {
    const max = Number.isFinite(item.max) ? item.max : 100
    const pct = Math.max(0, Math.min(100, ((Number(item.value) || 0) / max) * 100))
    return `<div class="progress-row">`
      + `<div class="progress-top"><span>${esc(item.name)}</span><b>${esc(item.value)}${esc(item.unit || '')}</b></div>`
      + `<div class="progress-bar"><i style="width:${pct.toFixed(1)}%;animation-delay:${i * 80}ms"></i></div>`
      + '</div>'
  }).join('')
  return panel(node, rect, `<div class="progress">${rows}</div>`, ctx, { className: 'w-progress' })
}

/* ---------------- 时间轴 ---------------- */

function Timeline(node, rect, ctx) {
  const items = (node.items || []).slice(0, Math.max(1, Math.floor((rect.h - 50) / 38)))
  const rows = items.map((item) => {
    const status = item.status || 'pending'
    return `<div class="tl-item ${esc(status)}">`
      + `<span class="tl-time">${esc(item.time || '')}</span>`
      + `<span class="tl-text">${esc(item.text || '')}</span>`
      + '</div>'
  }).join('')
  return panel(node, rect, `<div class="timeline">${rows}</div>`, ctx, { className: 'w-timeline' })
}

/* ---------------- 状态 ---------------- */

const STATUS_TEXT = {
  online: '在线',
  running: '运行中',
  warning: '告警',
  error: '故障',
  offline: '离线',
  idle: '空闲',
}

function Status(node, rect, ctx) {
  const cols = Math.max(1, Math.min(6, node.columns || (rect.w > 520 ? 3 : 2)))
  const rows = Math.max(1, Math.floor((rect.h - 50) / 64))
  const items = (node.items || []).slice(0, cols * rows)
  const cards = items.map((item) => {
    const status = item.status || 'idle'
    return `<div class="status-card s-${esc(status)}">`
      + `<div class="status-line"><span class="dot"></span><span class="status-name">${esc(item.name)}</span></div>`
      + `<div class="status-detail">${esc(item.detail || STATUS_TEXT[status] || status)}</div>`
      + '</div>'
  }).join('')
  return panel(node, rect, `<div class="status-grid" style="--cols:${cols}">${cards}</div>`, ctx, { className: 'w-status' })
}

/* ---------------- 列表 ---------------- */

function List(node, rect, ctx) {
  const items = (node.items || []).slice(0, Math.max(1, Math.floor((rect.h - 50) / 44)))
  const rows = items.map((item) => {
    const level = item.level || 'info'
    return `<div class="list-item ${esc(level)}">`
      + `<span class="t">${esc(item.time || '')}</span>`
      + `<span class="x">${esc(item.text || '')}</span>`
      + '</div>'
  }).join('')
  return panel(node, rect, `<div class="list">${rows}</div>`, ctx, { className: 'w-list' })
}

/* ---------------- 文本 ---------------- */

function Text(node, rect, ctx) {
  const size = ['sm', 'md', 'lg', 'xl'].includes(node.size) ? node.size : 'md'
  const align = node.align || 'left'
  const color = node.color ? ` style="text-align:${align};color:${esc(node.color)}"` : ` style="text-align:${align}"`
  const content = esc(node.content || '').replace(/\n/g, '<br/>')
  return panel(node, rect, `<div class="text-block ${size}"${color}>${content}</div>`, ctx, {
    bare: node.bare !== false,
    className: 'w-text',
  })
}

/* ---------------- 自定义 / 图片 ---------------- */

function Custom(node, rect, ctx) {
  const raw = node.html || node.svg || ''
  const inner = ctx.allowHtml ? raw : sanitizeHtml(raw)
  return panel(node, rect, `<div class="custom">${inner}</div>`, ctx, { className: 'w-custom' })
}

function Image(node, rect, ctx) {
  const src = safeImageUrl(node.src)
  const inner = src
    ? `<img class="image" src="${attr(src)}" alt="${attr(node.title || '')}" style="object-fit:${attr(node.fit || 'cover')}"/>`
    : '<div class="image-placeholder">IMAGE</div>'
  return panel(node, rect, inner, ctx, {
    bare: node.bare !== false,
    className: 'w-image',
  })
}
