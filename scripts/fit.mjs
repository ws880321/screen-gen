#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { fitDensity } from './lib/density-fit.mjs'
import { autoFitSpec } from './lib/auto-fit.mjs'
import { resolveDocLayout } from './lib/layout.mjs'
import { checkRects } from './lib/validate.mjs'

const [input, ...rest] = process.argv.slice(2)
if (!input) { console.error('用法：node bin/screen-gen.mjs fit screen.json [--out fitted.json] [--write] [--min-only] [--json]'); process.exit(2) }
let out = null; let write = false; let minOnly = false; let asJson = false
for (let i = 0; i < rest.length; i += 1) {
  if (rest[i] === '--out') out = rest[++i]
  else if (rest[i] === '--write') write = true
  else if (rest[i] === '--min-only') minOnly = true
  else if (rest[i] === '--json') asJson = true
}
const spec = JSON.parse(fs.readFileSync(path.resolve(input), 'utf8'))
if (Array.isArray(spec.widgets) || spec.layout === 'auto') { console.error('fit 只处理显式 layout；auto 布局请直接用 render'); process.exit(1) }
const initialIssues = checkRects(resolveDocLayout(spec), { spec })
const density = fitDensity(spec.layout)
spec.layout = density.tree
let auto = null
if (!minOnly) {
  auto = autoFitSpec(spec)
  spec.layout = auto.spec.layout
}
const target = out ? path.resolve(out) : (write ? path.resolve(input) : path.resolve(input.replace(/\.json$/i, '') + '.fit.json'))
fs.writeFileSync(target, `${JSON.stringify(spec, null, 2)}\n`)
if (asJson) {
  console.log(JSON.stringify({
    ok: true,
    out: target,
    densityChanged: density.changed,
    initial: initialIssues.length,
    before: initialIssues.length,
    after: auto?.after?.length ?? 0,
    iterations: auto?.iterations ?? 0,
    changes: auto?.changes ?? [],
    remaining: auto?.after ?? [],
  }, null, 2))
}
else {
  const fix = auto ? `，尺寸问题 ${initialIssues.length}→${auto.after.length}（${auto.iterations} 轮）` : ''
  console.log(`✓ 密度拟合：调整 ${density.changed} 个权重${fix} → ${target}`)
  if (auto?.after?.length) for (const issue of auto.after) console.log(`  ⚠ 仍未完全解决：${issue.id} ${issue.message}`)
}
