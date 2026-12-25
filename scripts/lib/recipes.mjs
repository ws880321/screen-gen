/**
 * 自适应布局配方库。
 *
 * 每个配方把「组件信号」映射成按语义槽位（kpi / hero / support / detail）组成的
 * row/col 树。配方只决定“哪类组件该占哪个位置”，不写死具体组件。
 * 放不下的组件由 layout-advisor 统一收进底部补充区，绝不静默丢弃。
 */

export const RECIPE_IDS = [
  'ops-command',
  'production-line',
  'monitor-wall',
  'chart-matrix',
  'map-center',
  'map-hero',
  'globe-hero',
  'image-hero',
  'isometric',
  'editorial-split',
  'business-overview',
  'hero-orbit',
  'bento',
]

const KPI_TYPES = new Set(['kpi', 'metrics'])
const SMALL_CHART_KINDS = new Set(['pie', 'donut', 'funnel', 'radar', 'gauge', 'ring'])
const STACKED_KINDS = new Set(['stackedBar', 'stackedHorizontalBar'])

export function kindOf(widget) {
  return widget?.kind || 'line'
}

/** 把组件池按语义分桶；返回的都是原对象引用，配方可以直接消费。 */
export function categorize(widgets) {
  const buckets = {
    kpi: [], map: [], trend: [], smallChart: [],
    rank: [], table: [], list: [], timeline: [],
    status: [], flow: [], progress: [], hero: [], decor: [],
  }
  for (const widget of widgets) {
    if (!widget || typeof widget !== 'object') continue
    const type = widget.type
    if (KPI_TYPES.has(type)) buckets.kpi.push(widget)
    else if (type === 'map') buckets.map.push(widget)
    else if (type === 'chart') {
      if (SMALL_CHART_KINDS.has(kindOf(widget))) buckets.smallChart.push(widget)
      else buckets.trend.push(widget)
    }
    else if (type === 'hero') buckets.hero.push(widget)
    else if (type === 'rank') buckets.rank.push(widget)
    else if (type === 'table') buckets.table.push(widget)
    else if (type === 'list') buckets.list.push(widget)
    else if (type === 'timeline') buckets.timeline.push(widget)
    else if (type === 'status') buckets.status.push(widget)
    else if (type === 'flow') buckets.flow.push(widget)
    else if (type === 'progress') buckets.progress.push(widget)
    else buckets.decor.push(widget)
  }
  return buckets
}

function shift(bucket) {
  return bucket.length ? bucket.shift() : null
}

function take(bucket, n) {
  return bucket.splice(0, n)
}

function stack(list) {
  const kids = list.filter(Boolean)
  if (!kids.length) return null
  return kids.length === 1 ? kids[0] : { type: 'col', children: kids }
}

function row(children, weight) {
  const kids = children.filter(Boolean)
  if (!kids.length) return null
  const node = { type: 'row', children: kids }
  if (weight !== undefined) node.weight = weight
  return node
}

function col(children, weight) {
  const kids = children.filter(Boolean)
  if (!kids.length) return null
  const node = { type: 'col', children: kids }
  if (weight !== undefined) node.weight = weight
  return node
}

/** 只在不覆盖用户显式 weight 的前提下给槽位一个建议权重 */
function weigh(node, value) {
  if (node && typeof node === 'object' && node.weight === undefined) node.weight = value
  return node
}

/** KPI 条：最多 6 个一行，更多时折成多行，避免每张卡被压到最小宽度以下 */
function kpiBand(buckets, weight = 0.5) {
  const items = buckets.kpi.splice(0)
  if (!items.length) return null
  if (items.length <= 6) return row(items, weight)
  const rows = []
  for (let i = 0; i < items.length; i += 6) rows.push(row(items.slice(i, i + 6), 1))
  return col(rows, weight)
}

/** 从趋势图里按“适合当 hero”的优先级拿一张，消费掉该项 */
function shiftHeroChart(buckets) {
  const priority = ['line', 'area', 'combo', 'stackedBar', 'bar', 'bar3d', 'scatter', 'horizontalBar', 'stackedHorizontalBar', 'mirrorBar', 'waterfall']
  for (const kind of priority) {
    const index = buckets.trend.findIndex(w => kindOf(w) === kind)
    if (index >= 0) return buckets.trend.splice(index, 1)[0]
  }
  return shift(buckets.trend) || shift(buckets.smallChart)
}

/** 从 decor 桶里按类型取一个组件（globe / image / media / scene / figure / text） */
function shiftType(buckets, types) {
  const list = Array.isArray(types) ? types : [types]
  for (const type of list) {
    const index = buckets.decor.findIndex(widget => widget?.type === type)
    if (index >= 0) return buckets.decor.splice(index, 1)[0]
  }
  return null
}

/** 把剩余组件尽量收进 2–4 个侧栏 HUD，避免 hero 布局被底部补充区拉变形 */
function takeSideWidgets(buckets, limit = 4) {
  const out = []
  const pools = [buckets.rank, buckets.list, buckets.status, buckets.trend, buckets.smallChart, buckets.table, buckets.flow, buckets.progress, buckets.timeline, buckets.decor]
  let progressed = true
  while (out.length < limit && progressed) {
    progressed = false
    for (const pool of pools) {
      if (out.length >= limit) break
      const item = shift(pool)
      if (item) {
        out.push(item)
        progressed = true
      }
    }
  }
  return out
}

/**
 * 通用舞台主视觉：hero 铺满 stage，顶部放 KPI 带，左右各留 1–2 个 HUD 卡片。
 * 只改 hero 自身字段（保持对象引用，layout-advisor 才能识别已消费组件）。
 */
function buildStageHero(hero, buckets, options = {}) {
  if (!hero) return kpiBand(buckets)
  hero.panel = 'none'
  hero.bleed = true
  if (options.mapHero) {
    hero.mapHero = true
    if (options.extrude && !hero.map3d && hero.engine !== 'three') hero.map3d = 'extrude'
  }
  // 顶部 KPI dock 优先放纯 KPI（最多 6 个），metrics 留给侧栏/底部
  const kpis = []
  const kpiList = buckets.kpi
  for (let i = 0; i < kpiList.length && kpis.length < 6;) {
    if (kpiList[i]?.type === 'kpi') kpis.push(kpiList.splice(i, 1)[0])
    else i += 1
  }
  if (!kpis.length) while (kpis.length < Math.min(4, kpiList.length)) kpis.push(kpiList.shift())
  const side = takeSideWidgets(buckets, 6)
  while (side.length < 6 && buckets.kpi.length) side.push(buckets.kpi.shift())
  const left = side.filter((_, i) => i % 2 === 0)
  const right = side.filter((_, i) => i % 2 === 1)
  // 主视觉配方统一产出 cockpit 槽位：顶/底只占侧栏之间，宽屏自动 side-expand / stage-expand
  const cockpit = { type: 'cockpit', gap: 12, railWidth: 380, topHeight: 110, base: hero }
  if (kpis.length) cockpit.top = kpis
  if (left.length) cockpit.left = left
  if (right.length) cockpit.right = right
  return cockpit
}

function buildMapHero(signals, b) {
  const map = shift(b.map) || shiftHeroChart(b)
  return buildStageHero(map, b, { mapHero: true, extrude: true })
}

function buildGlobeHero(signals, b) {
  const globe = shiftType(b, 'globe')
  return buildStageHero(globe, b)
}

function buildImageHero(signals, b) {
  const image = shiftType(b, ['image', 'media'])
  return buildStageHero(image, b)
}

function buildIsometric(signals, b) {
  const hero = shiftType(b, ['scene', 'figure']) || shift(b.hero) || shiftHeroChart(b)
  if (!hero) return buildHeroOrbit(signals, b)
  const kpis = take(b.kpi, 4)
  const side = takeSideWidgets(b, 4)
  const left = side.filter((_, i) => i % 2 === 0)
  const right = side.filter((_, i) => i % 2 === 1)
  const node = { type: 'hero-rails', hero }
  if (kpis.length) {
    node.top = kpis
    node.topHeight = 0.15
  }
  if (left.length) {
    node.left = left
    node.leftWidth = 0.19
  }
  if (right.length) {
    node.right = right
    node.rightWidth = 0.19
  }
  return node
}

function buildEditorialSplit(signals, b) {
  const main = shift(b.map) || shiftHeroChart(b) || shift(b.table) || shift(b.trend)
  const editorialDecor = b.decor.filter(widget => widget && ['text', 'custom', 'insight'].includes(widget.type))
  const leftItems = [
    ...take(editorialDecor, 2),
    ...take(b.kpi, 3),
    ...take(b.progress, 1),
    ...take(b.rank, 1),
  ]
  // 剩余的 text/custom/insight 也从 decor 里移除，避免重复进入补充区
  b.decor = b.decor.filter(widget => !widget || !['text', 'custom', 'insight'].includes(widget.type))
  const rightSub = [
    ...take(b.smallChart, 1),
    ...take(b.status, 1),
    ...take(b.list, 1),
    ...take(b.trend, 2),
  ]
  const left = stack(leftItems)
  const right = stack([
    weigh(main, 1.8),
    rightSub.length ? weigh(row(rightSub, 0.88), 1) : null,
  ])
  return row([weigh(left, 0.72), weigh(right, 1.62)])
}

/* ---------------- 配方 ---------------- */

function buildOps(signals, b) {
  const kpi = kpiBand(b)
  const center = weigh(shift(b.map) || shift(b.trend) || shift(b.smallChart), 2.0)
  const left = weigh(stack([shift(b.list), shift(b.rank)]), 0.85)
  const right = weigh(stack([shift(b.smallChart), shift(b.status)]), 0.85)
  const main = row([left, center, right], 1.95)
  const bottom = row([
    shift(b.timeline), shift(b.flow), shift(b.table), shift(b.list), shift(b.rank),
    ...b.trend.splice(0), ...b.smallChart.splice(0), ...b.map.splice(0),
    ...b.status.splice(0), ...b.progress.splice(0), ...b.timeline.splice(0),
    ...b.table.splice(0), ...b.list.splice(0), ...b.rank.splice(0), ...b.decor.splice(0),
  ], 0.72)
  return col([kpi, main, bottom].filter(Boolean))
}

function buildBusiness(signals, b) {
  const kpi = kpiBand(b)
  const hero = weigh(shiftHeroChart(b) || shift(b.map) || shift(b.table), 2.0)
  // 侧栏只放 2 个：再多就会低于图表/排行的最小高度
  const side = weigh(stack([...take(b.trend, 1), ...take(b.smallChart, 1)]), 0.9)
  const main = row([hero, side], 1.95)
  const bottom = row([
    shift(b.table), shift(b.list), shift(b.timeline), shift(b.progress),
    ...b.trend.splice(0), ...b.smallChart.splice(0), ...b.map.splice(0),
    ...b.rank.splice(0), ...b.status.splice(0), ...b.flow.splice(0),
    ...b.table.splice(0), ...b.list.splice(0), ...b.timeline.splice(0), ...b.progress.splice(0),
    ...b.decor.splice(0),
  ], 0.72)
  return col([kpi, main, bottom].filter(Boolean))
}

function buildMapCenter(signals, b) {
  const kpi = kpiBand(b, 0.48)
  const center = weigh(shift(b.map) || shiftHeroChart(b), 2.2)
  const left = weigh(stack([shift(b.rank), shift(b.list)]), 0.82)
  const right = weigh(stack([shift(b.smallChart), shift(b.status)]), 0.82)
  const main = row([left, center, right], 2.0)
  const bottom = row([
    shift(b.table), shift(b.timeline), shift(b.flow), shift(b.progress),
    ...b.trend.splice(0), ...b.smallChart.splice(0), ...b.map.splice(0),
    ...b.rank.splice(0), ...b.list.splice(0), ...b.status.splice(0),
    ...b.table.splice(0), ...b.timeline.splice(0), ...b.flow.splice(0), ...b.progress.splice(0),
    ...b.decor.splice(0),
  ], 0.70)
  return col([kpi, main, bottom].filter(Boolean))
}

function buildMonitor(signals, b) {
  const kpi = kpiBand(b)
  const pool = [
    ...b.status.splice(0), ...b.list.splice(0), ...b.flow.splice(0),
    ...b.progress.splice(0), shift(b.timeline), shift(b.table),
  ].filter(Boolean)
  const groups = [[], [], []]
  pool.forEach((widget, i) => groups[i % 3].push(widget))
  const wall = row(groups.map(group => weigh(stack(group), 1)), 1.95)
  const bottom = row([
    ...b.trend.splice(0), ...b.smallChart.splice(0), ...b.map.splice(0),
    ...b.rank.splice(0), ...b.table.splice(0), ...b.timeline.splice(0),
    ...b.decor.splice(0),
  ], 0.70)
  return col([kpi, wall, bottom].filter(Boolean))
}

function buildChartMatrix(signals, b) {
  const kpi = kpiBand(b, 0.5)
  const charts = [...b.trend.splice(0), ...b.smallChart.splice(0), ...b.map.splice(0)]
  const extra = [
    ...b.rank.splice(0), ...b.table.splice(0), ...b.list.splice(0),
    ...b.status.splice(0), ...b.flow.splice(0), ...b.timeline.splice(0),
    ...b.progress.splice(0), ...b.decor.splice(0),
  ].filter(Boolean)
  const blocks = []
  if (charts.length) {
    // 图表矩阵也需要主视觉：第一张图放大，其余再按矩阵排，避免所有面板等权堆叠
    const hero = charts.shift()
    const second = charts.shift()
    blocks.push(row([weigh(hero, 1.8), second ? weigh(second, 1) : null].filter(Boolean), 1.2))
    const perRow = charts.length <= 3 ? 2 : 3
    for (let i = 0; i < charts.length; i += perRow) {
      blocks.push(row(charts.slice(i, i + perRow), 0.9))
    }
  }
  if (extra.length) blocks.push(row(extra, 0.8))
  return col([kpi, col(blocks, 2)].filter(Boolean))
}

function buildProduction(signals, b) {
  const kpi = kpiBand(b)
  const flow = weigh(shift(b.flow), 1.5)
  const stackedIndex = b.trend.findIndex(w => STACKED_KINDS.has(kindOf(w)))
  const stacked = stackedIndex >= 0 ? b.trend.splice(stackedIndex, 1)[0] : shiftHeroChart(b)
  const hero = row([
    flow,
    weigh(stacked, 1.2),
    ...take(b.smallChart, 1),
  ], 1.9)
  const bottom = row([
    shift(b.table), shift(b.rank), shift(b.list), shift(b.timeline),
    ...b.trend.splice(0), ...b.smallChart.splice(0), ...b.map.splice(0),
    ...b.status.splice(0), ...b.progress.splice(0),
    ...b.table.splice(0), ...b.rank.splice(0), ...b.list.splice(0),
    ...b.timeline.splice(0), ...b.decor.splice(0),
  ], 0.72)
  return col([kpi, hero, bottom].filter(Boolean))
}

function buildHeroOrbit(signals, b) {
  // 显式 hero 组件：中心件放进 orbit，其余小卡环绕；放不下的交给 layout-advisor 收进底部补充区
  if (b.hero.length) {
    const center = shift(b.hero)
    const ring = []
    const pools = [b.kpi, b.rank, b.smallChart, b.list, b.status, b.progress, b.timeline, b.trend]
    while (ring.length < 8 && pools.some(bucket => bucket.length)) {
      for (const bucket of pools) {
        if (ring.length >= 8) break
        const item = shift(bucket)
        if (item) ring.push(item)
      }
    }
    return ring.length ? { type: 'orbit', center, ring } : center
  }
  const kpi = kpiBand(b)
  const hero = weigh(shift(b.map) || shiftHeroChart(b), 1.6)
  const left = weigh(stack([shift(b.rank), shift(b.list)]), 1)
  const right = weigh(stack([shift(b.smallChart), shift(b.status)]), 1)
  const main = row([left, hero, right], 1.9)
  const bottom = row([
    shift(b.table), shift(b.flow), shift(b.timeline), shift(b.progress),
    ...b.trend.splice(0), ...b.smallChart.splice(0), ...b.map.splice(0),
    ...b.status.splice(0), ...b.progress.splice(0), ...b.list.splice(0), ...b.rank.splice(0),
    ...b.table.splice(0), ...b.flow.splice(0), ...b.timeline.splice(0), ...b.decor.splice(0),
  ], 0.95)
  return col([kpi, main, bottom].filter(Boolean))
}

/** 从多个桶轮流取组件，最多 max 个 */
function takeFromPools(buckets, pools, max) {
  const out = []
  let progressed = true
  while (out.length < max && progressed) {
    progressed = false
    for (const key of pools) {
      const bucket = buckets[key]
      if (!Array.isArray(bucket)) continue
      const item = shift(bucket)
      if (item) { out.push(item); progressed = true }
      if (out.length >= max) break
    }
  }
  return out
}

/** 递归收集当前布局树里已使用的 id，避免自动配方补 id 时撞名 */
function collectIds(value, set = new Set()) {
  if (!value || typeof value !== 'object') return set
  if (Array.isArray(value)) { for (const item of value) collectIds(item, set); return set }
  if (value.id) set.add(String(value.id))
  for (const child of value.children || []) collectIds(child, set)
  return set
}

function ensureIds(nodes, used) {
  for (const node of nodes) {
    if (!node || typeof node !== 'object' || node.id) continue
    let n = 1
    let id = `bento-${n}`
    while (used.has(id)) { n += 1; id = `bento-${n}` }
    node.id = id
    used.add(id)
  }
  return nodes
}

/** Bento：非对称网格主视觉（主图跨 2×2）+ 左侧纵向卡 + 右侧叠卡 + 底部细节带 */
function buildBento(signals, b) {
  const kpi = kpiBand(b, 0.5)
  const allWidgets = Object.values(b).flat().filter(Boolean)
  const used = collectIds(allWidgets)
  const heroPick = () => shift(b.map) || shift(b.hero) || shiftHeroChart(b) || shift(b.table)
  const hero = heroPick()
  const sideItems = takeFromPools(b, ['rank', 'list', 'status', 'progress', 'timeline', 'flow'], 2)
  const rightItems = takeFromPools(b, ['smallChart', 'trend', 'status', 'progress', 'flow', 'list'], 2)
  const bottomItems = takeFromPools(b, ['trend', 'smallChart', 'table', 'rank', 'list', 'status', 'progress', 'flow', 'timeline'], 2)
  const blocks = []
  if (kpi) blocks.push(kpi)
  if (hero && sideItems.length && rightItems.length && bottomItems.length >= 2) {
    ensureIds([hero, ...sideItems, ...rightItems, ...bottomItems], used)
    const sideNode = { type: 'col', id: 'bento-side', gap: 14, children: sideItems }
    const rightNode = { type: 'col', id: 'bento-right', gap: 14, children: rightItems }
    // 容器 id 也避让组件 id
    for (const node of [sideNode, rightNode]) {
      let n = 1
      while (used.has(node.id)) { node.id = `${node.id}-${n}`; n += 1 }
      used.add(node.id)
    }
    const areas = [
      `bento-side ${hero.id} ${hero.id} bento-right`,
      `bento-side ${bottomItems[0].id} ${bottomItems[1].id} bento-right`,
    ]
    // 容器 id 若被避让，areas 也要跟着改
    const sideId = sideNode.id
    const rightId = rightNode.id
    const grid = {
      type: 'grid',
      id: 'bento-grid',
      weight: 2.25,
      gap: 14,
      columns: '0.82fr 1.18fr 1.18fr 0.88fr',
      rows: '1.06fr 1fr',
      areas: [
        `${sideId} ${hero.id} ${hero.id} ${rightId}`,
        `${sideId} ${bottomItems[0].id} ${bottomItems[1].id} ${rightId}`,
      ],
      children: [sideNode, hero, bottomItems[0], bottomItems[1], rightNode],
    }
    blocks.push(grid)
  }
  else {
    const sideStack = weigh(stack(sideItems), 0.85)
    const rightStack = weigh(stack(rightItems), 0.9)
    const main = row([sideStack, weigh(hero, 1.9), rightStack].filter(Boolean), 1.9)
    if (main) blocks.push(main)
    if (bottomItems.length) blocks.push(row(bottomItems, 0.95))
  }
  const rest = [
    ...b.trend.splice(0), ...b.smallChart.splice(0), ...b.map.splice(0),
    ...b.hero.splice(0), ...b.table.splice(0), ...b.rank.splice(0),
    ...b.list.splice(0), ...b.timeline.splice(0), ...b.status.splice(0),
    ...b.flow.splice(0), ...b.progress.splice(0), ...b.decor.splice(0),
  ].filter(Boolean)
  if (rest.length) blocks.push(row(rest, 0.85))
  return col(blocks)
}

/* ---------------- 打分 ---------------- */

function scoreOps(signals) {
  if (!signals.hasMap) return 0
  let score = 3
  if (signals.listCount) score += 2
  if (signals.statusCount) score += 1.5
  if (signals.timelineCount) score += 1
  if (signals.flowCount) score += 0.5
  if (signals.hasDrill) score += 0.5
  if (signals.tableCount && !signals.listCount && !signals.statusCount) score -= 1
  return score
}

function scoreProduction(signals) {
  if (!signals.hasFlow) return 0
  let score = 2.5
  if (signals.hasStacked) score += 1.5
  if (signals.hasTable) score += 1
  if (signals.hasMap) score -= 1.5
  return score
}

function scoreMonitor(signals) {
  if (signals.hasMap) return 0
  let score = 0
  if (signals.statusCount >= 2) score += 2
  if (signals.hasFlow) score += 1.5
  if (signals.listCount >= 1) score += 1
  if (signals.chartCount >= 1) score += 0.5
  if (signals.statusCount + signals.flowCount + signals.listCount >= 3) score += 1
  return score
}

function scoreChartMatrix(signals) {
  if (signals.hasMap || signals.chartCount < 3) return 0
  let score = 3.2
  if (signals.chartCount >= 4) score += 1
  const others = signals.total - signals.chartCount - signals.kpiCount
  if (others <= 1) score += 1.5
  else if (others <= 2) score += 0.5
  if (signals.hasTable || signals.hasFlow || signals.hasStatus) score -= 1.5
  return Math.max(0, score)
}

function scoreMapCenter(signals) {
  if (!signals.hasMap) return 0
  let score = 2.5
  if (signals.mapCount === 1) score += 1
  if (signals.total <= 9) score += 1
  if (!signals.kpiCount) score += 0.5
  if (signals.listCount || signals.rankCount) score += 0.5
  return score
}

function scoreBusiness(signals) {
  if (!signals.hasChart) return 0
  let score = 1.5
  if (signals.hasKpi) score += 2
  if (signals.kpiCount >= 3) score += 1
  if (signals.hasTable) score += 1.5
  if (signals.hasPie) score += 1
  if (signals.hasMap) score -= 2
  if (signals.hasFlow) score -= 1.5
  return Math.max(0, score)
}

function scoreHero(signals) {
  // 显式 hero 组件是最强信号，直接压过地图/图表矩阵配方
  if (signals.hasHero) {
    let score = 10.5
    if (signals.total >= 4 && signals.total <= 12) score += 0.8
    return score
  }
  if (signals.total < 4 || !signals.heroCandidate) return 0
  let score = 1
  if (signals.total >= 5 && signals.total <= 12) score += 1
  if (!signals.hasMap) score += 0.3
  return score
}

function scoreMapHero(signals) {
  if (!signals.hasMap) return 0
  // 显式 mapHero/bleed 一定命中；少量组件的地图屏默认走 hero-first
  if (signals.hasMapHero) return signals.total <= 12 ? 10.4 : 9.2
  if (signals.total <= 8 && signals.mapCount === 1) return 8.2
  // 条件优先：单地图是首个非指标主内容 + ≥4 个辅助面板（列表/状态/时间线最多 2 个，避免抢走告警运维屏）
  const opsLead = signals.listCount + signals.statusCount + signals.timelineCount + signals.flowCount
  const supporting = signals.total - signals.kpiCount - signals.mapCount
  if (signals.mapCount === 1 && signals.mapFirst && signals.total <= 14 && supporting >= 4 && opsLead <= 2) {
    return 8.6
  }
  return 0
}

function scoreGlobeHero(signals) {
  return signals.globeCount > 0 ? 10.2 : 0
}

function scoreImageHero(signals) {
  return signals.imageCount > 0 ? 10 : 0
}

function scoreIsometric(signals) {
  return signals.sceneCount + signals.figureCount > 0 ? 9.8 : 0
}

function scoreEditorialSplit(signals) {
  if (!signals.hasText || !(signals.hasChart || signals.hasMap)) return 0
  if (signals.total > 10 || signals.chartCount > 4) return 0
  let score = 6.2
  if (signals.kpiCount >= 2) score += 0.5
  if (signals.hasMap) score += 0.3
  return score
}

function scoreBento(signals) {
  // 复杂的非地图 / 非 hero 屏优先 bento；保留既有小组合的选型结果避免回归
  if (signals.hasMapHero || signals.hasHero || signals.globeCount || signals.imageCount || signals.sceneCount || signals.figureCount) return 0
  if (signals.total < 10 || !signals.hasChart) return 0
  if (!(signals.hasTable || signals.hasRank)) return 0
  if (signals.chartCount < 2) return 0
  const activity = signals.statusCount + signals.listCount + signals.timelineCount + signals.flowCount + signals.rankCount
  if (activity < 2) return 0
  let score = 6.6
  if (signals.chartCount >= 3) score += 0.5
  if (signals.hasMap) score += 0.3
  if (signals.kpiCount >= 3) score += 0.4
  return score
}

export const RECIPES = [
  {
    id: 'ops-command',
    label: '运维指挥中心',
    description: '地图 hero + 告警列表 + 状态墙 + 底部明细',
    when: scoreOps,
    build: buildOps,
  },
  {
    id: 'production-line',
    label: '产线监控',
    description: '流程 hero + 堆叠柱 + 明细表',
    when: scoreProduction,
    build: buildProduction,
  },
  {
    id: 'monitor-wall',
    label: '三栏监控墙',
    description: '三列分组状态/流程 + 顶部 KPI',
    when: scoreMonitor,
    build: buildMonitor,
  },
  {
    id: 'chart-matrix',
    label: '图表矩阵',
    description: '均分图表网格，不强行造 hero',
    when: scoreChartMatrix,
    build: buildChartMatrix,
  },
  {
    id: 'map-center',
    label: '地图中心',
    description: '地图 hero + 两侧列表/排行 + 底部图',
    when: scoreMapCenter,
    build: buildMapCenter,
  },
  {
    id: 'map-hero',
    label: '地图主视觉',
    description: '满屏舞台地图（默认 2.5D 挤出）+ KPI 带 + 2–4 个侧栏 HUD',
    when: scoreMapHero,
    build: buildMapHero,
  },
  {
    id: 'globe-hero',
    label: '地球主视觉',
    description: '地球铺满舞台 + 顶部 KPI 带 + 两侧 HUD',
    when: scoreGlobeHero,
    build: buildGlobeHero,
  },
  {
    id: 'image-hero',
    label: '影像主视觉',
    description: '本地图片/视频铺满舞台 + 透明悬浮卡片',
    when: scoreImageHero,
    build: buildImageHero,
  },
  {
    id: 'isometric',
    label: '场景主视觉',
    description: 'scene / figure 中心件 + 顶部 KPI + 左右轨',
    when: scoreIsometric,
    build: buildIsometric,
  },
  {
    id: 'editorial-split',
    label: '编辑风分栏',
    description: '左侧大结论/指标 + 右侧主图放大（1.8 倍层级）+ 少量数据卡',
    when: scoreEditorialSplit,
    build: buildEditorialSplit,
  },
  {
    id: 'business-overview',
    label: '经营总览',
    description: 'KPI 条 + 主趋势 hero + 次图/饼 + 明细',
    when: scoreBusiness,
    build: buildBusiness,
  },
  {
    id: 'hero-orbit',
    label: '中心环绕',
    description: '中心 hero + 环绕小卡 + 底部补充',
    when: scoreHero,
    build: buildHeroOrbit,
  },
  {
    id: 'bento',
    label: 'Bento 便当格',
    description: '主视觉跨 2×2 + 左侧纵列 + 右侧叠卡 + 底部明细带',
    when: scoreBento,
    build: buildBento,
  },
]

/** 选出得分最高的配方；同分按 RECIPES 顺序裁决。forced 用于 --layout。 */
export function pickRecipe(signals, forcedId, preferredRecipes = []) {
  if (forcedId) {
    const recipe = RECIPES.find(item => item.id === forcedId)
    if (!recipe) {
      return {
        recipe: null,
        score: 0,
        forced: true,
        error: `未知布局配方 "${forcedId}"，可用：${RECIPE_IDS.join(', ')}`,
      }
    }
    return { recipe, score: recipe.when(signals), forced: true }
  }

  const preferred = Array.isArray(preferredRecipes) ? preferredRecipes : []
  const bonusFor = id => {
    const idx = preferred.indexOf(id)
    return idx >= 0 ? 2.4 - idx * 0.15 : 0
  }
  let best = null
  for (const recipe of RECIPES) {
    const base = recipe.when(signals)
    const score = base > 0 ? base + bonusFor(recipe.id) : base
    if (!best || score > best.score) best = { recipe, score, base }
  }
  if (!best || best.score <= 0) {
    const preferredRecipe = preferred.map(id => RECIPES.find(item => item.id === id)).find(Boolean)
    if (preferredRecipe) return { recipe: preferredRecipe, score: 0, forced: false, preferred: true }
    const fallback = RECIPES.find(item => item.id === 'business-overview')
    return { recipe: fallback, score: 0, forced: false, fallback: true }
  }
  return { ...best, forced: false, preferred: preferred.includes(best.recipe.id) }
}

/** 从组件集合提取选型信号（不消费组件）。 */
export function extractSignals(spec, widgets) {
  const buckets = categorize(widgets)
  const chartCount = buckets.trend.length + buckets.smallChart.length
  const drillAxes = spec?.state?.axes && typeof spec.state.axes === 'object'
    ? Object.values(spec.state.axes).filter(axis => axis && axis.control === 'drill').length
    : 0
  return {
    total: widgets.length,
    kpiCount: buckets.kpi.length,
    chartCount,
    mapCount: buckets.map.length,
    tableCount: buckets.table.length,
    listCount: buckets.list.length,
    rankCount: buckets.rank.length,
    timelineCount: buckets.timeline.length,
    statusCount: buckets.status.length,
    flowCount: buckets.flow.length,
    progressCount: buckets.progress.length,
    heroCount: buckets.hero.length,
    decorCount: buckets.decor.length,
    globeCount: widgets.filter(w => w?.type === 'globe').length,
    imageCount: widgets.filter(w => w?.type === 'image' || w?.type === 'media').length,
    sceneCount: widgets.filter(w => w?.type === 'scene').length,
    figureCount: widgets.filter(w => w?.type === 'figure').length,
    textCount: widgets.filter(w => w?.type === 'text').length,
    hasHero: buckets.hero.length > 0,
    mapFirst: (() => {
      const primary = widgets.find(w => w && !KPI_TYPES.has(w.type))
      return primary?.type === 'map'
    })(),
    hasMap: buckets.map.length > 0,
    hasMapHero: buckets.map.some(w => w && (w.mapHero === true || w.bleed === true || w.panel === 'none')),
    hasChart: chartCount > 0,
    hasKpi: buckets.kpi.length > 0,
    hasTable: buckets.table.length > 0,
    hasList: buckets.list.length > 0,
    hasRank: buckets.rank.length > 0,
    hasTimeline: buckets.timeline.length > 0,
    hasStatus: buckets.status.length > 0,
    hasFlow: buckets.flow.length > 0,
    hasText: widgets.some(w => w?.type === 'text'),
    hasPie: buckets.smallChart.some(w => ['pie', 'donut', 'funnel'].includes(kindOf(w))),
    hasStacked: buckets.trend.some(w => STACKED_KINDS.has(kindOf(w))),
    hasDrill: drillAxes > 0 || widgets.some(w => w && (w.drill || w.stateAxis)),
    heroCandidate: buckets.map[0] || pickHeroFromBuckets(buckets),
  }
}

function pickHeroFromBuckets(buckets) {
  const priority = ['line', 'area', 'combo', 'stackedBar', 'bar', 'bar3d', 'scatter', 'horizontalBar', 'stackedHorizontalBar', 'mirrorBar', 'waterfall']
  for (const kind of priority) {
    const found = buckets.trend.find(w => kindOf(w) === kind)
    if (found) return found
  }
  return buckets.trend[0] || buckets.smallChart[0] || null
}
