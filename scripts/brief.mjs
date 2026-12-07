#!/usr/bin/env node
/**
 * brief.json → screen.json 确定性编译器。
 *
 * brief 只描述内容与槽位，不描述自由布局：
 *   template: operations | map-center | comparison | detail
 *   slots: kpi / main.left / main.center / main.right / bottom
 *
 * 同一份 brief 永远编译出同一棵布局树；组件 id 缺省时按槽位稳定生成。
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const TEMPLATES = {
  operations: { label: '运维指挥', weights: { kpi: 0.62, main: 2.2, bottom: 0.9 }, columns: [['main.left', 1.15], ['main.center', 2.15], ['main.right', 1.15]] },
  'map-center': { label: '地图中心', weights: { kpi: 0.62, main: 2.3, bottom: 0.85 }, columns: [['main.left', 1.05], ['main.center', 2.45], ['main.right', 1.05]] },
  comparison: { label: '经营对比', weights: { kpi: 0.62, main: 2.2, bottom: 0.9 }, columns: [['main.left', 1.15], ['main.right', 1.15]] },
  detail: { label: '明细追踪', weights: { kpi: 0.62, main: 2.25, bottom: 0.85 }, columns: [['main.left', 1.35], ['main.right', 1.1]] },
}

const SLOT_PREFIX = {
  kpi: 'kpi',
  'main.left': 'left',
  'main.center': 'center',
  'main.right': 'right',
  bottom: 'bottom',
}

function clone(value) {
  return value === undefined ? value : JSON.parse(JSON.stringify(value))
}

function slotWidgets(brief, slot) {
  const list = brief?.slots?.[slot]
  if (list === undefined) return []
  if (!Array.isArray(list)) throw new Error(`brief.slots.${slot} 必须是数组`)
  return list.map((widget, index) => {
    if (!widget || typeof widget !== 'object' || Array.isArray(widget)) {
      throw new Error(`brief.slots.${slot}[${index}] 必须是组件对象`)
    }
    const out = clone(widget)
    out.id = out.id || `${SLOT_PREFIX[slot] || slot.replace(/\W/g, '-')}-${index + 1}`
    out.slot = slot
    if (out.weight === undefined) out.weight = 1
    return out
  })
}

/** 只接受契约字段；未知字段由后续 screen-gen check 兜底。 */
export function compileBrief(brief) {
  if (!brief || typeof brief !== 'object' || Array.isArray(brief)) throw new Error('brief 必须是对象')
  if (!brief.title) throw new Error('brief.title 必填')
  const template = brief.template || 'operations'
  const mode = brief.mode || (template === 'custom' ? 'guided' : 'contract')
  if (!['contract', 'guided'].includes(mode)) throw new Error('brief.mode 只能是 contract / guided；Free 模式请直接写 screen.json')
  const tpl = TEMPLATES[template]
  if (!tpl) throw new Error(`未知 template "${template}"，可选：${Object.keys(TEMPLATES).join(' / ')}`)

  if (template === 'custom') {
    if (!brief.layout || typeof brief.layout !== 'object') throw new Error('template:"custom" 时 brief.layout 必填')
    const spec = {
      version: brief.version || '1.0',
      mode,
      title: brief.title,
      ...(brief.subtitle ? { subtitle: brief.subtitle } : {}),
      ...(brief.theme ? { theme: clone(brief.theme) } : {}),
      ...(brief.stage ? { stage: clone(brief.stage) } : {}),
      ...(brief.hud ? { hud: clone(brief.hud) } : {}),
      ...(brief.footer ? { footer: brief.footer } : {}),
      ...(brief.footerRight ? { footerRight: brief.footerRight } : {}),
      ...(brief.dataStatus ? { dataStatus: clone(brief.dataStatus) } : {}),
      ...(brief.datasets ? { datasets: clone(brief.datasets) } : {}),
      ...(brief.derive ? { derive: clone(brief.derive) } : {}),
      ...(brief.state ? { state: clone(brief.state) } : {}),
      ...(brief.motion ? { motion: clone(brief.motion) } : {}),
      ...(brief.audit ? { audit: clone(brief.audit) } : {}),
      layout: clone(brief.layout),
    }
    return spec
  }

  const kpi = slotWidgets(brief, 'kpi')
  const bottom = slotWidgets(brief, 'bottom')
  const columns = tpl.columns.map(([slot, weight]) => {
    const widgets = slotWidgets(brief, slot)
    return widgets.length ? { type: 'col', weight, gap: 14, children: widgets } : null
  }).filter(Boolean)
  if (!columns.length) throw new Error('brief.slots 至少需要一个 main.* 栏位')

  const root = {
    version: brief.version || '1.0',
    mode,
    title: brief.title,
    ...(brief.subtitle ? { subtitle: brief.subtitle } : {}),
    ...(brief.theme ? { theme: clone(brief.theme) } : {}),
    ...(brief.stage ? { stage: clone(brief.stage) } : {}),
    ...(brief.hud ? { hud: clone(brief.hud) } : {}),
    ...(brief.footer ? { footer: brief.footer } : {}),
    ...(brief.footerRight ? { footerRight: brief.footerRight } : {}),
    ...(brief.dataStatus ? { dataStatus: clone(brief.dataStatus) } : {}),
    ...(brief.datasets ? { datasets: clone(brief.datasets) } : {}),
    ...(brief.derive ? { derive: clone(brief.derive) } : {}),
    ...(brief.state ? { state: clone(brief.state) } : {}),
    ...(brief.motion ? { motion: clone(brief.motion) } : {}),
    ...(brief.audit ? { audit: clone(brief.audit) } : {}),
    layout: { type: 'col', gap: 14, children: [] },
  }

  if (kpi.length) root.layout.children.push({ type: 'row', weight: tpl.weights.kpi, gap: 14, children: kpi })
  root.layout.children.push({ type: 'row', weight: tpl.weights.main, gap: 14, children: columns })
  if (bottom.length) root.layout.children.push({ type: 'row', weight: tpl.weights.bottom, gap: 14, children: bottom })

  // 先做一次 id 唯一性检查，避免编译器产出不可渲染的 spec
  const ids = new Set()
  const walk = node => {
    if (!node || typeof node !== 'object') return
    if (node.id) {
      if (ids.has(node.id)) throw new Error(`brief 生成的组件 id 重复：${node.id}`)
      ids.add(node.id)
    }
    for (const child of node.children || []) walk(child)
  }
  walk(root.layout)
  return root
}


/** 从 brief 生成 screen-gen gate 清单：文案、槽位、状态标题、数据口径。 */
export function buildBriefRequirements(brief, spec) {
  const requirements = []
  const slots = brief.slots || {}
  for (const [slot, list] of Object.entries(slots)) {
    if (!Array.isArray(list) || !list.length) continue
    const widgets = spec.layout && slot === 'kpi'
      ? (spec.layout.children?.[0]?.children || [])
      : (spec.layout?.children || []).flatMap(row => row.children || []).flatMap(col => col.children || [])
    const ids = widgets.filter(w => w.slot === slot).map(w => w.id)
    requirements.push({
      id: `S-${slot}`,
      must: true,
      text: `槽位 ${slot} 至少 ${list.length} 个组件`,
      checks: [{ type: 'slot', slot, min: list.length }],
    })
    for (const id of ids) {
      const widget = widgets.find(w => w.id === id)
      if (widget?.title) {
        requirements.push({
          id: `T-${id}`,
          must: true,
          text: `组件 ${id} 标题原文`,
          checks: [{ type: 'textExact', widgetId: id, field: 'title', text: widget.title }],
        })
      }
      if (brief.state?.axes && widget?.title && /\{[^{}]+\}/.test(widget.title)) {
        const axis = widget.title.match(/\{([^{}]+)\}/)?.[1]
        if (axis) requirements.push({
          id: `B-${id}`,
          must: true,
          text: `组件 ${id} 标题随 ${axis} 切换`,
          checks: [{ type: 'boundTitle', widgetId: id, axis }],
        })
      }
    }
  }
  if (brief.dataStatus) {
    requirements.push({
      id: 'SRC',
      must: true,
      text: '数据截至/版本/来源',
      checks: [{ type: 'source', requires: ['asOf', 'version', ...(brief.dataStatus.sources?.length ? ['sources'] : [])] }],
    })
  }
  return { id: brief.id || 'contract-brief', title: brief.title, requirements }
}

function parseArgs(argv) {
  const opts = { input: null, out: null, requirements: null }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--out') opts.out = argv[++i]
    else if (arg === '--requirements') opts.requirements = argv[++i]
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
    console.error('用法：node scripts/brief.mjs brief.json --out screen.json')
    process.exit(2)
  }
  const brief = JSON.parse(fs.readFileSync(path.resolve(opts.input), 'utf8'))
  const spec = compileBrief(brief)
  fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true })
  fs.writeFileSync(path.resolve(opts.out), `${JSON.stringify(spec, null, 2)}\n`, 'utf8')
  if (opts.requirements) {
    fs.writeFileSync(path.resolve(opts.requirements), `${JSON.stringify(buildBriefRequirements(brief, spec), null, 2)}\n`, 'utf8')
  }
  const widgets = (spec.layout.children || []).reduce((n, row) => n + (row.children || []).reduce((m, c) => m + (c.children?.length || 1), 0), 0)
  console.log(`✓ ${path.relative(process.cwd(), path.resolve(opts.out))}（${widgets} 个组件，template=${brief.template || 'operations'}）`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
