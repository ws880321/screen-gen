#!/usr/bin/env node
/** 根据状态轴和组件类型自动补全 drill / rowDrill / linkGroup。 */
import fs from 'node:fs'
import path from 'node:path'
import { flattenWidgets } from './lib/layout.mjs'
const [input, ...rest] = process.argv.slice(2)
let out = null; let apply = false
for (let i = 0; i < rest.length; i += 1) {
  if (rest[i] === '--out') out = rest[++i]
  else if (rest[i] === '--write') apply = true
}
if (!input) { console.error('用法：screen-gen interact screen.json [--out spec.json] [--write]'); process.exit(2) }
const spec = JSON.parse(fs.readFileSync(path.resolve(input), 'utf8'))
const axes = Object.entries(spec.state?.axes || {}).filter(([, axis]) => axis?.control === 'drill').map(([name]) => name)
const drill = axes[0] || null
const widgets = flattenWidgets(spec.layout).concat(...(spec.state?.axes?.page?.options || []).map(o => flattenWidgets(o.layout || {})))
const suggestions = []
const seen = new Set()
for (const w of widgets) {
  if (w.id && seen.has(w.id)) continue
  if (w.id) seen.add(w.id)
  if (w.type === 'map' && drill && !w.drill) { suggestions.push({ id: w.id, type: 'map', set: 'drill', value: drill }); w.drill = drill }
  if (w.type === 'table' && drill && !w.rowDrill) { suggestions.push({ id: w.id, type: 'table', set: 'rowDrill', value: drill }); w.rowDrill = drill }
  if (['chart', 'metrics', 'rank', 'progress'].includes(w.type) && !w.linkGroup) { suggestions.push({ id: w.id, type: w.type, set: 'linkGroup', value: 'main' }); w.linkGroup = 'main' }
}
if (apply) {
  const target = out ? path.resolve(out) : path.resolve(input)
  fs.writeFileSync(target, `${JSON.stringify(spec, null, 2)}\n`)
  console.error(`✓ 已写入交互补全 → ${target}`)
}
else console.log(JSON.stringify({ drillAxis: drill, suggestions }, null, 2))
