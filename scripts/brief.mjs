#!/usr/bin/env node
/**
 * brief.json → screen.json 确定性编译器。
 *
 * brief 只描述内容与槽位，不描述自由布局：
 *   template: operations | map-center | comparison | detail | review | custom
 *   slots: kpi / main.left / main.center / main.right / bottom
 *
 * 同一份 brief 永远编译出同一棵布局树；组件 id 缺省时按槽位稳定生成。
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { flattenWidgets } from './lib/layout.mjs'
import { validateSpec } from './lib/validate.mjs'

export const TEMPLATES = {
  operations: { label: '运维指挥', weights: { kpi: 0.62, main: 2.2, bottom: 0.9 }, columns: [['main.left', 1.15], ['main.center', 2.15], ['main.right', 1.15]] },
  'map-center': { label: '地图中心', weights: { kpi: 0.62, main: 2.3, bottom: 0.85 }, columns: [['main.left', 1.05], ['main.center', 2.45], ['main.right', 1.05]] },
  comparison: { label: '经营对比', weights: { kpi: 0.62, main: 2.2, bottom: 0.9 }, columns: [['main.left', 1.15], ['main.right', 1.15]] },
  detail: { label: '明细追踪', weights: { kpi: 0.62, main: 2.25, bottom: 0.85 }, columns: [['main.left', 1.35], ['main.right', 1.1]] },
  // 四段式经营复盘：KPI / 主图整行 / 运营四栏 / 底部四栏，用于保留 PRD 的 Z-KPI→Z-HERO→Z-OPS→Z-BOT
  review: {
    label: '经营复盘',
    rows: [
      { slot: 'kpi', weight: 0.52 },
      { slot: 'hero', weight: 0.97 },
      { slot: 'ops', weight: 1.4 },
      { slot: 'bottom', weight: 0.94 },
    ],
  },
}

const SLOT_PREFIX = {
  kpi: 'kpi',
  'main.left': 'left',
  'main.center': 'center',
  'main.right': 'right',
  hero: 'hero',
  ops: 'ops',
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

/** brief 中与布局无关的顶层字段，各模板共用。 */
function baseSpec(brief, mode) {
  return {
    version: brief.version || '1.0',
    mode,
    title: brief.title,
    ...(brief.subtitle ? { subtitle: brief.subtitle } : {}),
    ...(brief.titleStyle ? { titleStyle: brief.titleStyle } : {}),
    ...(brief.density ? { density: brief.density } : {}),
    ...(brief.decor ? { decor: brief.decor } : {}),
    ...(brief.fx ? { fx: brief.fx } : {}),
    ...(brief.theme ? { theme: clone(brief.theme) } : {}),
    ...(brief.themePanel ? { themePanel: clone(brief.themePanel) } : {}),
    ...(brief.stage ? { stage: clone(brief.stage) } : {}),
    ...(brief.hud ? { hud: clone(brief.hud) } : {}),
    ...(brief.footer ? { footer: brief.footer } : {}),
    ...(brief.footerRight ? { footerRight: brief.footerRight } : {}),
    ...(brief.dataStatus ? { dataStatus: clone(brief.dataStatus) } : {}),
    ...(brief.datasets ? { datasets: clone(brief.datasets) } : {}),
    ...(brief.derive ? { derive: clone(brief.derive) } : {}),
    ...(brief.state ? { state: clone(brief.state) } : {}),
    ...(brief.live ? { live: clone(brief.live) } : {}),
    ...(brief.motion ? { motion: clone(brief.motion) } : {}),
    ...(brief.audit ? { audit: clone(brief.audit) } : {}),
  }
}

/** 先做一次 id 唯一性检查，避免编译器产出不可渲染的 spec。 */
function assertUniqueIds(spec) {
  const ids = new Set()
  const walk = node => {
    if (!node || typeof node !== 'object') return
    if (node.id) {
      if (ids.has(node.id)) throw new Error(`brief 生成的组件 id 重复：${node.id}`)
      ids.add(node.id)
    }
    for (const child of node.children || []) walk(child)
  }
  walk(spec.layout)
}

/** 行式模板（如 review）：每个槽位一行，槽内组件并排。 */
function compileRowsTemplate(brief, tpl, mode) {
  const consumed = new Set(tpl.rows.map(row => row.slot))
  for (const slot of Object.keys(brief.slots || {})) {
    if (!consumed.has(slot)) {
      throw new Error(`template "${brief.template}" 不消费槽位 "${slot}"；可用：${[...consumed].join(' / ')}`)
    }
  }
  const rows = tpl.rows.map(row => {
    const widgets = slotWidgets(brief, row.slot)
    if (!widgets.length) return null
    return { type: 'row', weight: row.weight ?? 1, gap: 14, children: widgets }
  }).filter(Boolean)
  if (!rows.length) throw new Error('brief.slots 至少需要一个顶栏/主区/底栏槽位')
  const spec = { ...baseSpec(brief, mode), layout: { type: 'col', gap: 14, children: rows } }
  assertUniqueIds(spec)
  return spec
}

/** 只接受契约字段；未知字段由后续 screen-gen check 兜底。 */
export function compileBrief(brief) {
  if (!brief || typeof brief !== 'object' || Array.isArray(brief)) throw new Error('brief 必须是对象')
  if (!brief.title) throw new Error('brief.title 必填')
  const template = brief.template || 'operations'
  const mode = brief.mode || (template === 'custom' ? 'guided' : 'contract')
  if (!['contract', 'guided'].includes(mode)) throw new Error('brief.mode 只能是 contract / guided；Free 模式请直接写 screen.json')

  if (template === 'custom') {
    if (!brief.layout || typeof brief.layout !== 'object') throw new Error('template:"custom" 时 brief.layout 必填')
    if (brief.slots && Object.keys(brief.slots).length) {
      throw new Error('template:"custom" 不使用 brief.slots，请把组件写进 brief.layout')
    }
    return { ...baseSpec(brief, mode), layout: clone(brief.layout) }
  }

  const tpl = TEMPLATES[template]
  if (!tpl) throw new Error(`未知 template "${template}"，可选：${[...Object.keys(TEMPLATES), 'custom'].join(' / ')}`)
  if (tpl.rows) return compileRowsTemplate(brief, tpl, mode)

  // 模板没消费的槽位会被静默丢掉，最终需求门禁却仍要求它 → 直接报错
  const consumed = new Set(['kpi', 'bottom', ...tpl.columns.map(([slot]) => slot)])
  for (const slot of Object.keys(brief.slots || {})) {
    if (!consumed.has(slot)) {
      throw new Error(`template "${template}" 不消费槽位 "${slot}"；可用：${[...consumed].join(' / ')}`)
    }
  }

  const kpi = slotWidgets(brief, 'kpi')
  const bottom = slotWidgets(brief, 'bottom')
  const columns = tpl.columns.map(([slot, weight]) => {
    const widgets = slotWidgets(brief, slot)
    return widgets.length ? { type: 'col', weight, gap: 14, children: widgets } : null
  }).filter(Boolean)
  if (!columns.length) throw new Error('brief.slots 至少需要一个 main.* 栏位')

  const root = { ...baseSpec(brief, mode), layout: { type: 'col', gap: 14, children: [] } }
  if (kpi.length) root.layout.children.push({ type: 'row', weight: tpl.weights.kpi, gap: 14, children: kpi })
  root.layout.children.push({ type: 'row', weight: tpl.weights.main, gap: 14, children: columns })
  if (bottom.length) root.layout.children.push({ type: 'row', weight: tpl.weights.bottom, gap: 14, children: bottom })
  assertUniqueIds(root)
  return root
}


/** 从 brief 生成 screen-gen gate 清单：文案、槽位、状态标题、数据口径。 */
export function buildBriefRequirements(brief, spec) {
  const requirements = []
  const slots = brief.slots || {}
  for (const [slot, list] of Object.entries(slots)) {
    if (!Array.isArray(list) || !list.length) continue
    // 行式模板的槽位组件可能直接挂在 row 下，统一摊平再按 slot 过滤
    const widgets = flattenWidgets(spec.layout)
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
  // brief 声明的状态轴必须原样进入产物；轴值集合也一并锁定
  const axes = spec.state?.axes || {}
  for (const [name, axis] of Object.entries(axes)) {
    if (!axis || typeof axis !== 'object') continue
    const values = (axis.options || [])
      .map(option => (option && typeof option === 'object' ? option.value : option))
      .filter(value => value !== undefined && value !== null && value !== '')
      .map(String)
    requirements.push({
      id: `A-${name}`,
      must: true,
      text: values.length ? `状态轴 ${name} 覆盖 ${values.join(' / ')}` : `状态轴 ${name} 已声明`,
      checks: [{ type: 'state', axis: name, ...(values.length ? { values, mode: 'all' } : {}) }],
    })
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
  const opts = { input: null, out: null, requirements: null, check: false }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--out') opts.out = argv[++i]
    else if (arg === '--requirements') opts.requirements = argv[++i]
    else if (arg === '--check') opts.check = true
    else if (!arg.startsWith('-')) opts.input = arg
    else {
      console.error(`未知选项：${arg}`)
      process.exit(2)
    }
  }
  return opts
}

function jsonText(value) {
  return `${JSON.stringify(value, null, 2)}\n`
}

/** --check：只比较，不写盘；用于 CI / 提交前确认 brief 与产物没有漂移。 */
function checkOutputs(opts, spec, requirements) {
  const targets = [{ file: opts.out, content: jsonText(spec), label: 'screen.json' }]
  if (opts.requirements) {
    targets.push({ file: opts.requirements, content: jsonText(requirements), label: 'requirements.json' })
  }
  let failed = false
  for (const target of targets) {
    const resolved = path.resolve(target.file)
    if (!fs.existsSync(resolved)) {
      console.error(`✗ ${target.label} 不存在：${path.relative(process.cwd(), resolved)}`)
      failed = true
      continue
    }
    const actual = fs.readFileSync(resolved, 'utf8')
    if (actual !== target.content) {
      console.error(`✗ ${target.label} 与 brief 编译结果不一致：${path.relative(process.cwd(), resolved)}（请重新运行 brief，不要手改产物）`)
      failed = true
    }
    else {
      console.log(`✓ ${target.label} 字节一致：${path.relative(process.cwd(), resolved)}`)
    }
  }
  return failed ? 1 : 0
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (!opts.input || !opts.out) {
    console.error('用法：node scripts/brief.mjs brief.json --out screen.json [--requirements requirements.json] [--check]')
    process.exit(2)
  }
  const brief = JSON.parse(fs.readFileSync(path.resolve(opts.input), 'utf8'))
  const spec = compileBrief(brief)
  const { errors } = validateSpec(spec)
  if (errors.length) {
    throw new Error(`brief 编译结果校验失败：\n${errors.map(line => `- ${line}`).join('\n')}`)
  }
  const requirements = opts.requirements ? buildBriefRequirements(brief, spec) : null
  if (opts.check) process.exit(checkOutputs(opts, spec, requirements))
  fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true })
  fs.writeFileSync(path.resolve(opts.out), jsonText(spec), 'utf8')
  if (requirements) {
    fs.mkdirSync(path.dirname(path.resolve(opts.requirements)), { recursive: true })
    fs.writeFileSync(path.resolve(opts.requirements), jsonText(requirements), 'utf8')
  }
  const widgets = flattenWidgets(spec.layout).length
  console.log(`✓ ${path.relative(process.cwd(), path.resolve(opts.out))}（${widgets} 个组件，template=${brief.template || 'operations'}）`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main()
  }
  catch (e) {
    console.error(`✗ ${e.message}`)
    process.exit(1)
  }
}
