#!/usr/bin/env node
/**
 * screen-gen spec → screen-score result.json / 覆盖检查用合并 spec。
 *
 * 用法：
 *   node scripts/score-result.mjs screen.json --out result.json
 *   node scripts/score-result.mjs screen.json --out result.json --coverage-spec merged.json
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { flattenWidgets, resolveDocLayout, resolveLayout } from './lib/layout.mjs'
import { prepareForCheck } from './lib/state-prepare.mjs'

const VIEW_BY_TYPE = {
  kpi: 'GoKpiCard',
  metrics: 'GoMetricCard',
  chart: 'GoChart',
  map: 'GoMap',
  table: 'GoTable',
  rank: 'GoRankingList',
  progress: 'GoProgressList',
  timeline: 'GoTimeline',
  status: 'GoStatusLight',
  list: 'GoList',
  flow: 'GoFlow',
  hero: 'GoDecorator',
  scene: 'GoDecorator',
  figure: 'GoDecorator',
  text: 'GoText',
  custom: 'GoText',
  image: 'GoText',
}

function chartView(kind) {
  if (['pie', 'donut', 'funnel'].includes(kind)) return kind === 'donut' ? 'GoDonutChart' : 'GoPieChart'
  if (['line', 'area'].includes(kind)) return 'GoLineChart'
  if (kind === 'combo') return 'GoComboChart'
  return 'GoBarChart'
}

function viewOf(node) {
  if (node.type === 'chart') return chartView(node.kind || 'line')
  return VIEW_BY_TYPE[node.type] || 'GoText'
}

function componentOf(node, rect, ext = null) {
  return {
    id: node.id || `${node.type}-auto`,
    viewComName: viewOf(node),
    name: node.title || node.id || node.type,
    transformStyle: {
      left: Math.round(rect.x),
      top: Math.round(rect.y),
      width: Math.round(rect.w),
      height: Math.round(rect.h),
    },
    ...(ext ? { ext } : {}),
    option: {
      ...(node.title ? { title: node.title } : {}),
      ...(node.kind ? { kind: node.kind } : {}),
      ...(node.drill ? { drill: node.drill } : {}),
      ...(node.stateAxis ? { stateAxis: node.stateAxis } : {}),
      ...(node.slot ? { slot: node.slot } : {}),
    },
  }
}

function segmentAxes(spec) {
  const axes = spec?.state?.axes || {}
  return Object.entries(axes)
    .filter(([, axis]) => (axis.control || 'segment') === 'segment')
    .map(([name, axis]) => ({ name, axis }))
}

export function buildScoreResult(spec, data = null) {
  const checked = prepareForCheck(JSON.parse(JSON.stringify(spec)), data, { demo: true })
  const doc = checked.layoutDoc
  let resolved = []
  try {
    resolved = resolveDocLayout(doc)
  }
  catch {
    resolved = flattenWidgets(doc.layout).map((node, index) => ({
      node,
      rect: { x: 24, y: 104 + index * 40, w: 400, h: 120 },
    }))
  }

  const components = [{
    id: 'page',
    viewComName: 'GoPage',
    name: '页面',
    transformStyle: { left: 0, top: 0, width: 1920, height: 1080 },
    option: {},
  }]

  const axes = segmentAxes(spec)
  axes.forEach(({ name, axis }, index) => {
    components.push({
      id: `segment-tabs-${name}`,
      viewComName: 'GoSegmentTabs',
      name: axis.label || name,
      transformStyle: { left: 24 + index * 520, top: 54, width: 500, height: 40 },
      option: {
        variable: name,
        options: (axis.options || []).map(option => (
          typeof option === 'string' || typeof option === 'number'
            ? { label: String(option), value: option }
            : { label: option.label || String(option.value), value: option.value }
        )),
      },
    })
  })

  const stageBaseId = doc.layout?.type === 'stage' ? doc.layout.base?.id : null
  // stage 的浮层卡片是底图的组合子件：它们与满屏底图的重叠是设计语义，
  // 不参与 hero 面积比和重叠判定；底图本身才是这一屏的 hero。
  const stageOverlayIds = doc.layout?.type === 'stage'
    ? new Set((doc.layout.overlay || []).flatMap(item => flattenWidgets(item)).map(node => node.id))
    : null
  for (const { node, rect } of resolved) {
    let ext = null
    if (stageBaseId && node.id === stageBaseId) ext = { bleed: true }
    else if (stageOverlayIds?.has(node.id)) ext = { compositeChild: true }
    components.push(componentOf(node, rect, ext))
  }
  const pageAxis = spec.state?.axes?.page
  const smallKinds = new Set(['pie', 'donut', 'funnel', 'radar', 'gauge', 'ring'])
  const mainVisualTypes = new Set(['map', 'globe', 'hero', 'scene', 'figure'])
  const pages = Array.isArray(pageAxis?.options) && pageAxis.options.length > 1
    ? pageAxis.options.map(option => {
      const list = flattenWidgets(option.layout || doc.layout)
      const kpiCount = list.filter(item => item.type === 'kpi' || item.type === 'metrics').length
      const mainVisual = list.find(item => mainVisualTypes.has(item.type)
        || (item.type === 'chart' && !smallKinds.has(item.kind || 'line'))) || null
      return {
        value: option.value,
        label: option.label || String(option.value),
        componentCount: list.length,
        types: [...new Set(list.map(item => item.type))],
        kpiCount,
        mainVisual: mainVisual ? { id: mainVisual.id || null, type: mainVisual.type, kind: mainVisual.kind || null } : null,
        components: list.map(item => item.id).filter(Boolean),
      }
    })
    : null
  return {
    ok: true,
    page: axes.length ? axes[0].name : 'page',
    componentCount: components.length,
    components,
    ...(pages ? { pages } : {}),
    warnings: (checked.warnings || []).map(item => (
      typeof item === 'string' ? { code: 'W', message: item } : item
    )),
    pageErrors: checked.errors || [],
  }
}

/** 覆盖检查只摊平顶层 layout；把各状态页的 layout 合并成一个合成 spec。 */
export function buildCoverageSpec(spec) {
  const seen = new Set()
  const widgets = []
  const push = (node) => {
    for (const widget of flattenWidgets(node)) {
      const key = widget.id || JSON.stringify(widget)
      if (seen.has(key)) continue
      seen.add(key)
      widgets.push(widget)
    }
  }
  const profile = spec?.stage?.profile
  if (profile && spec?.layouts?.[profile]) push(spec.layouts[profile])
  else push(spec.layout)
  for (const [, axis] of Object.entries(spec?.state?.axes || {})) {
    for (const option of axis.options || []) {
      if (option && typeof option === 'object' && option.layout) push(option.layout)
    }
  }
  if (Array.isArray(spec.widgets)) push({ type: 'row', children: spec.widgets })
  return {
    version: '1.0',
    title: spec.title || 'coverage',
    ...(spec.state ? { state: { axes: spec.state.axes || {}, ...(spec.state.scenes ? { scenes: spec.state.scenes } : {}) } } : {}),
    layout: { type: 'row', children: widgets },
  }
}

function parseArgs(argv) {
  const opts = { input: null, data: null, out: null, coverageSpec: null }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--out') opts.out = argv[++i]
    else if (arg === '--data') opts.data = argv[++i]
    else if (arg === '--coverage-spec') opts.coverageSpec = argv[++i]
    else if (!arg.startsWith('-')) opts.input = arg
    else {
      console.error(`未知选项：${arg}`)
      process.exit(2)
    }
  }
  return opts
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (!opts.input || !opts.out) {
    console.error('用法：node scripts/score-result.mjs screen.json [--data data.json] --out result.json [--coverage-spec merged.json]')
    process.exit(2)
  }
  const spec = JSON.parse(fs.readFileSync(path.resolve(opts.input), 'utf8'))
  const data = opts.data ? JSON.parse(fs.readFileSync(path.resolve(opts.data), 'utf8')) : null
  const result = buildScoreResult(spec, data)
  fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true })
  fs.writeFileSync(path.resolve(opts.out), `${JSON.stringify(result, null, 2)}\n`, 'utf8')
  if (opts.coverageSpec) {
    fs.writeFileSync(path.resolve(opts.coverageSpec), `${JSON.stringify(buildCoverageSpec(spec), null, 2)}\n`, 'utf8')
  }
  console.log(`✓ ${path.relative(process.cwd(), path.resolve(opts.out))}（${result.componentCount} 个组件）`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
