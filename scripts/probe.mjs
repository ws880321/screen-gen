#!/usr/bin/env node
/**
 * 截图视觉探针 CLI。
 *
 *   node scripts/probe.mjs --screenshot shot.png [--spec screen.json] [--out probe.json] [--json]
 *   node scripts/probe.mjs shot.png --out probe.json
 *   node scripts/probe.mjs --out dir/probe.json   # 输出便于 worker/bench 读取
 *   --p0   存在 P0 问题时退出码 1
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { probeFile } from './lib/probe.mjs'
import { resolveDocLayout } from './lib/layout.mjs'

function parseArgs(argv) {
  const opts = { screenshot: null, out: null, json: false, p0: false, spec: null }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--screenshot' || arg === '-s') opts.screenshot = argv[++i]
    else if (arg === '--out' || arg === '-o') opts.out = argv[++i]
    else if (arg === '--spec' || arg === '-c') opts.spec = argv[++i]
    else if (arg === '--json') opts.json = true
    else if (arg === '--p0') opts.p0 = true
    else if (arg === '-h' || arg === '--help') {
      console.log('用法：node scripts/probe.mjs --screenshot <png> [--spec screen.json] [--out probe.json] [--json] [--p0]')
      process.exit(0)
    }
    else if (!arg.startsWith('-')) opts.screenshot = arg
    else {
      console.error(`未知选项：${arg}`)
      process.exit(2)
    }
  }
  return opts
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (!opts.screenshot) {
    console.error('用法：node scripts/probe.mjs --screenshot <png> [--spec screen.json] [--out probe.json] [--json] [--p0]')
    process.exit(2)
  }
  let result
  try {
    let probeOptions = {}
    if (opts.spec) {
      const spec = JSON.parse(fs.readFileSync(path.resolve(opts.spec), 'utf8'))
      if (spec?.layout && typeof spec.layout === 'object') {
        try {
          probeOptions = {
            layoutRects: resolveDocLayout(spec).map(({ node, rect }) => ({
              id: node.id, type: node.type, x: rect.x, y: rect.y, w: rect.w, h: rect.h, bare: node.bare, safe: node.safeRect || null,
            })),
          }
        }
        catch { probeOptions = {} }
      }
    }
    result = probeFile(path.resolve(opts.screenshot), probeOptions)
  }
  catch (e) {
    console.error(`视觉探针失败：${e.message}`)
    process.exit(2)
  }
  if (opts.out) {
    fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true })
    fs.writeFileSync(path.resolve(opts.out), `${JSON.stringify(result, null, 2)}\n`, 'utf8')
  }
  if (opts.json) {
    console.log(JSON.stringify(result, null, 2))
  }
  else {
    const detected = result.summary.detectedChecks
    console.log(`视觉探针：${detected.length ? `命中 ${detected.join(' / ')}` : '无异常'}`)
    for (const item of result.p0) console.log(`  P0 ${item.code}（${item.candidateCode}）：${item.reason}`)
    if (opts.out) console.log(`已写出：${path.relative(process.cwd(), path.resolve(opts.out))}`)
  }
  process.exit(opts.p0 && result.p0.length ? 1 : 0)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
