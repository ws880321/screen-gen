#!/usr/bin/env node
/** 需求 → screen.json 骨架：页面小节映射为 state 页面，模块标题按关键词映射为组件类型。 */
import fs from 'node:fs'
import path from 'node:path'
import { buildPlan } from './plan.mjs'
import { cleanScaffoldSpec } from './lib/prd-intake.mjs'
const [input, ...rest] = process.argv.slice(2)
let out = null; let pageLevel = null; let title = ''; let clean = false
for (let i = 0; i < rest.length; i += 1) {
  if (rest[i] === '--out') out = rest[++i]
  else if (rest[i] === '--page-level') pageLevel = Number(rest[++i])
  else if (rest[i] === '--title') title = rest[++i]
  else if (rest[i] === '--clean') clean = true
}
if (!input) { console.error('用法：screen-gen scaffold <需求.md> --out screen.json [--page-level N] [--clean]'); process.exit(2) }
const text = fs.readFileSync(path.resolve(input), 'utf8')
const plan = buildPlan(text, { pageLevel: Number.isFinite(pageLevel) ? pageLevel : undefined, title })
if (!plan?.pages?.length) { console.error('没有识别到页面小节，请用 --page-level 指定页面层级'); process.exit(1) }
function kindOf(label) {
  const t = String(label)
  if (/地图|GIS|空间|分布/.test(t)) return 'map'
  if (/排行|排名|TOP/i.test(t)) return 'rank'
  if (/列表|告警|事件/.test(t)) return 'list'
  if (/表格|明细|清单/.test(t)) return 'table'
  if (/进度|完成率|水位/.test(t)) return 'progress'
  if (/状态|监控/.test(t)) return 'status'
  if (/占比|结构|环|饼/.test(t)) return 'chart-donut'
  if (/趋势|曲线|走势/.test(t)) return 'chart-line'
  return 'kpi'
}
function widgetOf(module, i) {
  const k = kindOf(module.label)
  const id = `m-${String(i + 1).padStart(2, '0')}`
  if (k === 'map') return { type: 'map', id, title: module.label, scope: 'china', regions: [{ name: '广东', value: 86 }, { name: '江苏', value: 72 }, { name: '浙江', value: 64 }] }
  if (k === 'rank') return { type: 'rank', id, title: module.label, items: [{ name: '对象一', value: 86 }, { name: '对象二', value: 72 }, { name: '对象三', value: 64 }] }
  if (k === 'list') return { type: 'list', id, title: module.label, items: [{ time: '09:00', text: '待补充事件', level: 'info' }] }
  if (k === 'table') return { type: 'table', id, title: module.label, columns: [{ label: '对象', key: 'name' }, { label: '数值', key: 'value', align: 'right' }], rows: [{ name: '对象一', value: 86 }, { name: '对象二', value: 72 }] }
  if (k === 'progress') return { type: 'progress', id, title: module.label, items: [{ name: '完成', value: 72, unit: '%' }, { name: '覆盖', value: 86, unit: '%' }] }
  if (k === 'status') return { type: 'status', id, title: module.label, columns: 2, items: [{ name: '节点一', status: 'online', detail: '正常' }, { name: '节点二', status: 'warning', detail: '关注' }] }
  if (k === 'chart-donut') return { type: 'chart', id, title: module.label, kind: 'donut', items: [{ name: '类型一', value: 38 }, { name: '类型二', value: 26 }, { name: '类型三', value: 18 }] }
  if (k === 'chart-line') return { type: 'chart', id, title: module.label, kind: 'line', categories: ['1月', '2月', '3月', '4月', '5月', '6月'], series: [{ name: '指标', data: [42, 48, 52, 58, 64, 72] }] }
  return { type: 'kpi', id, title: module.label, value: 1286, unit: '项', hint: '待补齐口径' }
}
const pages = plan.pages.map((page, pi) => {
  const mods = page.modules.length ? page.modules : [{ id: page.id, label: page.label }]
  const widgets = mods.map((m, i) => widgetOf(m, i))
  const rows = []
  for (let i = 0; i < widgets.length; i += 3) rows.push({ type: 'row', gap: 12, weight: 1, children: widgets.slice(i, i + 3) })
  return { value: `p${pi + 1}`, label: page.label, layout: { type: 'col', gap: 12, children: rows } }
})
let spec = {
  version: '1.0',
  title: title || plan.title,
  subtitle: 'SCAFFOLD FROM REQUIREMENTS',
  theme: 'deep-space',
  header: { chips: [{ label: '待完善', tone: 'warn' }] },
  state: pages.length > 1
    ? { axes: { page: { control: 'segment', label: '页面', default: 'p1', nav: 'center', options: pages } } }
    : undefined,
  layout: pages[0].layout,
}
delete spec.state
if (pages.length > 1) spec.state = { axes: { page: { control: 'segment', label: '页面', default: 'p1', nav: 'center', options: pages } } }
if (clean) spec = cleanScaffoldSpec(spec)
const target = out ? path.resolve(out) : path.resolve(input.replace(/\.(md|txt)$/i, '') + '.screen.json')
fs.mkdirSync(path.dirname(target), { recursive: true })
fs.writeFileSync(target, `${JSON.stringify(spec, null, 2)}\n`)
console.log(`✓ 需求骨架：${target}（${pages.length} 页 / ${plan.requirements.length} 条需求）`)
console.log('  下一步：补数据与口径，再运行 screen-gen check')
