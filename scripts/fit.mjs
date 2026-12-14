#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { fitDensity } from './lib/density-fit.mjs'

const [input, ...rest] = process.argv.slice(2)
if (!input) { console.error('用法：node bin/screen-gen.mjs fit screen.json [--out fitted.json] [--write]'); process.exit(2) }
let out = null; let write = false
for (let i = 0; i < rest.length; i += 1) {
  if (rest[i] === '--out') out = rest[++i]
  else if (rest[i] === '--write') write = true
}
const spec = JSON.parse(fs.readFileSync(path.resolve(input), 'utf8'))
if (Array.isArray(spec.widgets) || spec.layout === 'auto') { console.error('fit 只处理显式 layout；auto 布局请直接用 render'); process.exit(1) }
const result = fitDensity(spec.layout)
spec.layout = result.tree
const target = out ? path.resolve(out) : (write ? path.resolve(input) : path.resolve(input.replace(/\.json$/i, '') + '.fit.json'))
fs.writeFileSync(target, `${JSON.stringify(spec, null, 2)}\n`)
console.log(`✓ 密度拟合：调整 ${result.changed} 个权重 → ${target}`)
