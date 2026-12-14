/**
 * 需求驱动的布局家族。所有家族共用同一份 datasets，只改变容器、主视觉与信息层级。
 */

function kpiChild(ctx, index) {
  const k = ctx.kpis[index]
  if (!k) return null
  const child = {
    type: 'kpi',
    id: `kpi-${index}`,
    title: k.name,
    variant: k.variant,
    bind: `overview.kpi${index}`,
  }
  if (k.max) child.max = k.max
  return child
}

function extraKpis(ctx) {
  return [
    { type: 'kpi', id: 'kpi-completeness', title: '指标完整度', variant: 'ring', max: 100, bind: 'overview.completeness' },
    { type: 'kpi', id: 'kpi-regions', title: '监测区域', variant: 'number', bind: 'overview.regions' },
    { type: 'kpi', id: 'kpi-indicators', title: '核心指标数', variant: 'number', bind: 'overview.indicatorCount' },
  ].filter((item) => {
    if (item.id === 'kpi-completeness') return true
    if (item.id === 'kpi-regions') return ctx.kpiCount < 7
    return true
  })
}

function chartArea(ctx) {
  return {
    type: 'chart', id: 'chart-area', title: `${ctx.shortLabel(ctx.compareInds[0])} 区域对比`,
    kind: 'bar', bind: { categories: 'areaCompare.categories', series: 'areaCompare.series' },
  }
}

function chartTrend(ctx) {
  return {
    type: 'chart', id: 'chart-trend', title: '近 30 日趋势',
    kind: 'combo', bind: { categories: 'trend.categories', series: 'trend.series' },
    axisName: ctx.trendInds.map(ind => `${ctx.shortLabel(ind)}${ctx.unitOf[ind] ? `(${ctx.unitOf[ind]})` : ''}`).slice(0, 2),
  }
}

function chartStructure(ctx) {
  return {
    type: 'chart', id: 'chart-structure', title: `${ctx.shortLabel(ctx.compareInds[0])} 区域构成`,
    kind: 'donut', bind: { items: 'structure.items' },
  }
}

const listEvents = ctx => ({ type: 'list', id: 'list-events', title: '实时事件 / 监测提示', bind: { items: ctx.shortEvents ? 'eventsTop.items' : 'events.items' } })
const tableArea = ctx => ({
  type: 'table', id: 'table-area', title: '区域指标对照',
  bind: { columns: 'areaTable.columns', rows: 'areaTable.rows' }, scroll: 'none',
  rowHeight: ctx.tableRowHeight || 30,
})
const rankArea = ctx => ({ type: 'rank', id: 'rank-area', title: `${ctx.shortLabel(ctx.rankInd)} TOP ${ctx.shortRank ? 5 : 8}`, bind: { items: ctx.shortRank ? 'topAreasTop.items' : 'topAreas.items' } })
const statusArea = ctx => ({ type: 'status', id: 'status-area', title: '区域偏离监测', bind: { items: ctx.shortRank ? 'areaStatusTop.items' : 'areaStatus.items' }, columns: 2 })

/** 监控墙：KPI 条 + 中央主趋势 + 左侧事件 + 右侧排行 + 底部表格/状态。 */
function ops(ctx) {
  const children = [
    ...Array.from({ length: 6 }, (_, i) => kpiChild(ctx, i)).filter(Boolean),
    listEvents(ctx), chartTrend(ctx), rankArea(ctx), tableArea(ctx), statusArea(ctx),
  ]
  return {
    layout: {
      type: 'grid', gap: 12, columns: Array(12).fill(1),
      rows: '0.8fr 3.2fr 1.9fr',
      areas: [
        ['kpi-0', 'kpi-0', 'kpi-1', 'kpi-1', 'kpi-2', 'kpi-2', 'kpi-3', 'kpi-3', 'kpi-4', 'kpi-4', 'kpi-5', 'kpi-5'],
        ['list-events', 'list-events', 'chart-trend', 'chart-trend', 'chart-trend', 'chart-trend', 'chart-trend', 'chart-trend', 'chart-trend', 'rank-area', 'rank-area', 'rank-area'],
        ['table-area', 'table-area', 'table-area', 'table-area', 'table-area', 'table-area', 'table-area', 'status-area', 'status-area', 'status-area', 'status-area', 'status-area'],
      ],
    },
    children,
  }
}

/** 经营总览：4 个大 KPI + 大趋势 + 构成环图 + 底部表格/排行/状态。 */
function executive(ctx) {
  const children = [
    ...Array.from({ length: 4 }, (_, i) => kpiChild(ctx, i)).filter(Boolean),
    chartTrend(ctx), chartStructure(ctx), tableArea(ctx), rankArea(ctx), statusArea(ctx),
  ]
  return {
    layout: {
      type: 'grid', gap: 12, columns: Array(12).fill(1),
      rows: '1.1fr 3fr 1.8fr',
      areas: [
        ['kpi-0', 'kpi-0', 'kpi-0', 'kpi-1', 'kpi-1', 'kpi-1', 'kpi-2', 'kpi-2', 'kpi-2', 'kpi-3', 'kpi-3', 'kpi-3'],
        ['chart-trend', 'chart-trend', 'chart-trend', 'chart-trend', 'chart-trend', 'chart-trend', 'chart-trend', 'chart-trend', 'chart-structure', 'chart-structure', 'chart-structure', 'chart-structure'],
        ['table-area', 'table-area', 'table-area', 'table-area', 'table-area', 'rank-area', 'rank-area', 'rank-area', 'status-area', 'status-area', 'status-area', 'status-area'],
      ],
    },
    children,
  }
}

/** 对比分析：左侧 KPI 轨 + 区域对比/趋势 + 明细表/排行。 */
function comparison(ctx) {
  const side = {
    type: 'col', id: 'side', gap: 10,
    children: [
      ...Array.from({ length: 4 }, (_, i) => kpiChild(ctx, i)).filter(Boolean),
      statusArea(ctx),
    ],
  }
  const children = [side, chartArea(ctx), chartTrend(ctx), tableArea(ctx), rankArea(ctx)]
  return {
    layout: {
      type: 'grid', gap: 12, columns: Array(12).fill(1),
      rows: '3.2fr 2fr',
      areas: [
        ['side', 'side', 'side', 'chart-area', 'chart-area', 'chart-area', 'chart-trend', 'chart-trend', 'chart-trend', 'chart-trend', 'chart-trend', 'chart-trend'],
        ['side', 'side', 'side', 'table-area', 'table-area', 'table-area', 'table-area', 'table-area', 'rank-area', 'rank-area', 'rank-area', 'rank-area'],
      ],
    },
    children,
  }
}

/** 诊断详情：表格做主角 + 右侧状态/事件 + 底部趋势/排行。 */
function detail(ctx) {
  ctx.tableRowHeight = 38
  ctx.shortRank = true
  const side = {
    type: 'col', id: 'side', gap: 10,
    children: [statusArea(ctx), listEvents(ctx)],
  }
  const children = [
    ...Array.from({ length: 6 }, (_, i) => kpiChild(ctx, i)).filter(Boolean),
    tableArea(ctx), side, chartTrend(ctx), rankArea(ctx),
  ]
  return {
    layout: {
      type: 'grid', gap: 12, columns: Array(12).fill(1),
      rows: '0.8fr 3.4fr 1.6fr',
      areas: [
        ['kpi-0', 'kpi-0', 'kpi-1', 'kpi-1', 'kpi-2', 'kpi-2', 'kpi-3', 'kpi-3', 'kpi-4', 'kpi-4', 'kpi-5', 'kpi-5'],
        ['table-area', 'table-area', 'table-area', 'table-area', 'table-area', 'table-area', 'table-area', 'table-area', 'side', 'side', 'side', 'side'],
        ['chart-trend', 'chart-trend', 'chart-trend', 'chart-trend', 'chart-trend', 'chart-trend', 'chart-trend', 'chart-trend', 'rank-area', 'rank-area', 'rank-area', 'rank-area'],
      ],
    },
    children,
  }
}

/** 主视觉环绕：hero-rails，中央趋势为主，四周 KPI/事件/构成/排行/明细。 */
function hero(ctx) {
  ctx.tableRowHeight = 30
  ctx.shortRank = true
  const children = [
    ...Array.from({ length: 4 }, (_, i) => kpiChild(ctx, i)).filter(Boolean),
    chartTrend(ctx),
    listEvents(ctx), statusArea(ctx), chartStructure(ctx), rankArea(ctx),
    tableArea(ctx), chartArea(ctx),
  ]
  return {
    layout: {
      type: 'hero-rails', gap: 10, leftWidth: 0.18, rightWidth: 0.18, topHeight: 0.12, bottomHeight: 0.36,
      top: Array.from({ length: 4 }, (_, i) => kpiChild(ctx, i)).filter(Boolean),
      left: [listEvents(ctx), statusArea(ctx)],
      right: [chartStructure(ctx), rankArea(ctx)],
      bottom: [tableArea(ctx), chartArea(ctx)],
      hero: chartTrend(ctx),
    },
    children,
  }
}

export const FAMILIES = ['ops', 'executive', 'comparison', 'detail', 'hero', 'stage']

export function buildFamily(family, ctx) {
  switch (family) {
    case 'ops': return ops(ctx)
    case 'executive': return executive(ctx)
    case 'comparison': return comparison(ctx)
    case 'detail': return detail(ctx)
    case 'hero': return hero(ctx)
    case 'stage': return stage(ctx)
    default: return ops(ctx)
  }
}

/** R011 式全屏舞台：中央 hero 主视觉铺底，左右/底部浮层面板。 */
function stage(ctx) {
  const variant = ctx.stageVariant || 0
  const base = {
    type: 'hero', id: 'hero-main', title: '', chrome: false, panel: 'none', bleed: true,
    variant: variant === 1 ? 'orb' : 'ring', bind: 'heroData',
  }
  const panel = (item) => ({ ...item, panel: 'translucent' })
  const left = variant === 1
    ? [
        ...Array.from({ length: 3 }, (_, i) => kpiChild(ctx, i)).filter(Boolean),
        listEvents(ctx),
      ].map(panel)
    : [kpiChild(ctx, 0), kpiChild(ctx, 1), chartArea(ctx)].filter(Boolean).map(panel)
  const right = [rankArea(ctx), chartStructure(ctx)].map(panel)
  const bottom = [tableArea({ ...ctx, tableRowHeight: 22 })].map(panel)
  return {
    layout: {
      type: 'stage',
      base,
      overlay: [
        { type: 'col', rect: { x: 24, y: 104, w: 360, h: 640 }, gap: 10, children: left },
        { type: 'col', rect: { x: 1536, y: 104, w: 360, h: 640 }, gap: 10, children: right },
        { type: 'row', rect: { x: 408, y: 760, w: 1104, h: 270 }, gap: 10, children: bottom },
      ],
    },
    children: [base, ...left, ...right, ...bottom],
  }
}
