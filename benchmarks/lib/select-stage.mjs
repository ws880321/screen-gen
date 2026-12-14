#!/usr/bin/env node
// 把重复度最高的 布局家族+主题 组合里多出来的案例改成 stage（R011 式），优先需求里带“一张图/态势/驾驶舱/数字孪生/总览”的。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const planPath = path.join(ROOT, 'benchmarks', 'projects', '_layout-plan.json')
const plan = JSON.parse(fs.readFileSync(planPath, 'utf8'))
const rows = []
for (const [id, entry] of Object.entries(plan)) {
  const dir = path.join(ROOT, 'benchmarks', 'projects', id.toLowerCase())
  const screen = JSON.parse(fs.readFileSync(path.join(dir, 'screen.json'), 'utf8'))
  const theme = screen.theme?.preset || screen.theme
  const reqPath = path.join(dir, 'requirement.md')
  const req = fs.existsSync(reqPath) ? fs.readFileSync(reqPath, 'utf8') : ''
  const fit = (req.match(/一张图|态势|驾驶舱|数字孪生|总览|指挥中心|运行中心|综合/g) || []).length
  rows.push({ id, case: entry.case, family: entry.family, theme, fit })
}
const groups = new Map()
for (const row of rows) {
  const key = `${row.family}|${row.theme}`
  if (!groups.has(key)) groups.set(key, [])
  groups.get(key).push(row)
}
const selected = []
const counts = {}
for (const [key, list] of groups) {
  if (list.length <= 4) continue
  list.sort((a, b) => b.fit - a.fit || b.id.localeCompare(a.id))
  const extra = list.slice(4, list.length)
  for (const row of extra) selected.push(row)
}
for (const row of selected) plan[row.id].family = 'stage'
fs.writeFileSync(planPath, `${JSON.stringify(plan, null, 2)}\n`)
fs.writeFileSync(path.join(ROOT, 'benchmarks', 'projects', '_stage-selected.json'), `${JSON.stringify(selected, null, 2)}\n`)
for (const row of selected) console.log(`${row.id} ${row.case} ${row.family}/${row.theme} fit=${row.fit}`)
console.log(`selected ${selected.length}`)
