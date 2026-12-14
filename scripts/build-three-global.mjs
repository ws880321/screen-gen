#!/usr/bin/env node
/**
 * 把 three 的单文件 ESM 构建转成可直接挂 window.THREE 的经典脚本。
 *
 * three@0.171+ 拆成 three.core + three.module，0.186+ 不再发布 minified 构建；
 * 这里只处理最后一批单文件 minified ESM（0.170.x）：
 *
 *   node scripts/build-three-global.mjs /path/to/three/build/three.module.min.js
 *
 * 产物写到 assets/vendor/three.min.js。脚本零依赖，不修改 node_modules。
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const source = process.argv[2]
if (!source) {
  console.error('用法：node scripts/build-three-global.mjs <three.module.min.js>')
  process.exit(2)
}

const code = fs.readFileSync(source, 'utf8')
const start = code.lastIndexOf('export{')
if (start < 0) {
  console.error('没有找到末尾的 export{...}：请确认输入是单文件 ESM 构建（three<=0.170）')
  process.exit(1)
}
const body = code.slice(0, start)
const end = code.lastIndexOf('}')
if (end <= start) {
  console.error('export 语句不完整')
  process.exit(1)
}
const entries = code.slice(start + 'export{'.length, end)
  .split(',')
  .map(item => item.trim())
  .filter(Boolean)
  .map((item) => {
    const as = item.indexOf(' as ')
    if (as < 0) return item
    const local = item.slice(0, as).trim()
    const exported = item.slice(as + 4).trim()
    return `${exported}:${local}`
  })

const out = `(function(){${body};window.THREE={${entries.join(',')}};})();\n`
const target = path.join(ROOT, 'assets', 'vendor', 'three.min.js')
fs.writeFileSync(target, out)
console.log(`✓ ${path.relative(ROOT, target)}（${(out.length / 1024).toFixed(0)} KB，${entries.length} 个导出）`)
