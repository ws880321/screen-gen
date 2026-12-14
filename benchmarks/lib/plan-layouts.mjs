#!/usr/bin/env node
/**
 * 为已入账案例分配需求驱动的布局家族，并做配额平衡，写 _layout-plan.json。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { classifyFamily } from './build-case.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const indexPath = path.join(ROOT, 'benchmarks', 'projects', '_case-index.json')
const index = JSON.parse(fs.readFileSync(indexPath, 'utf8'))
const FAMILIES = ['ops', 'executive', 'comparison', 'detail', 'hero']

const items = []
for (const [caseName, id] of Object.entries(index)) {
  if (!/^R(0(1[2-9]|[2-9][0-9])|100)$/.test(id)) continue
  const dir = path.join(ROOT, 'benchmarks', 'projects', id.toLowerCase())
  if (!fs.existsSync(path.join(dir, 'screen.json'))) continue
  const screen = JSON.parse(fs.readFileSync(path.join(dir, 'screen.json'), 'utf8'))
  const data = JSON.parse(fs.readFileSync(path.join(dir, 'data.json'), 'utf8'))
  const datasets = data.datasets || {}
  const kpis = (screen.layout?.children || []).filter(item => item.type === 'kpi' && item.bind?.startsWith('overview.kpi'))
  const indicators = kpis.map(item => item.title).slice(0, 7)
  const unitOf = {}
  indicators.forEach((name, i) => { unitOf[name] = datasets.overview?.[`kpi${i}`]?.unit || '' })
  const events = datasets.events?.items || []
  const areaIds = (datasets.areaTable?.rows || []).map(row => row.name)
  const requirementPath = path.join(dir, 'requirement.md')
  const requirement = fs.existsSync(requirementPath) ? fs.readFileSync(requirementPath, 'utf8') : ''
  const family = classifyFamily({ requirement, indicators, unitOf, events, areaIds, caseName })
  // 粗略排序分：关键词命中最多的家族优先
  const scores = Object.fromEntries(FAMILIES.map(f => [f, 0]))
  const kw = {
    ops: /告警|应急|事件|处置|救援|值守|调度|值班|预案|监控/g,
    executive: /总览|经营|驾驶舱|综合|态势|运行|决策|汇报/g,
    comparison: /对比|排行|排名|结构|占比|差距|竞争|同比|环比/g,
    detail: /台账|明细|核验|溯源|审计|清单|档案|质量|治理|监管/g,
    hero: /指数|一张图|主视觉|数字孪生|双碳|碳排|大屏/g,
  }
  for (const [f, re] of Object.entries(kw)) scores[f] = (requirement.match(re) || []).length
  items.push({ id, caseName, family, scores })
}

const quota = Math.ceil(items.length / FAMILIES.length)
const counts = Object.fromEntries(FAMILIES.map(f => [f, 0]))
const ordered = items
  .map(item => {
    const sorted = [...FAMILIES].sort((a, b) => item.scores[b] - item.scores[a])
    return { ...item, ranked: sorted }
  })
  .sort((a, b) => (b.scores[b.ranked[0]] - b.scores[b.ranked[1]]) - (a.scores[a.ranked[0]] - a.scores[a.ranked[1]]))

const plan = {}
for (const item of ordered) {
  let family = item.ranked.find(f => counts[f] < quota) || FAMILIES.reduce((best, f) => counts[f] < counts[best] ? f : best, FAMILIES[0])
  plan[item.id] = { case: item.caseName, family }
  counts[family] += 1
}
// 避免按 ID 顺序出现连续 3 个同家族
const ids = Object.keys(plan).sort()
for (let i = 2; i < ids.length; i += 1) {
  if (plan[ids[i]].family === plan[ids[i - 1]].family && plan[ids[i]].family === plan[ids[i - 2]].family) {
    const alternatives = FAMILIES.filter(f => f !== plan[ids[i]].family)
    const alt = alternatives.sort((a, b) => counts[a] - counts[b])[0]
    counts[plan[ids[i]].family] -= 1
    counts[alt] += 1
    plan[ids[i]].family = alt
  }
}
fs.writeFileSync(path.join(ROOT, 'benchmarks', 'projects', '_layout-plan.json'), `${JSON.stringify(plan, null, 2)}\n`)
console.log(JSON.stringify({ total: ids.length, counts, sample: ids.slice(0, 12).map(id => `${id} ${plan[id].case} → ${plan[id].family}`) }, null, 2))
