#!/usr/bin/env node
/**
 * 批量再生成：读取一个案例目录（cases/<id>/screen.json + data.json + requirement），
 * 复制需求/spec/data 到新目录，用当前 screen-gen 重新渲染并截图。
 * 不覆盖源目录，不删除任何产物。
 */
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
const [src, ...rest] = process.argv.slice(2)
let out = null; let only = null; let noShot = false
for (let i = 0; i < rest.length; i += 1) {
  if (rest[i] === '--out') out = rest[++i]
  else if (rest[i] === '--only') only = new Set(rest[++i].split(','))
  else if (rest[i] === '--no-screenshot') noShot = true
}
if (!src || !out) { console.error('用法：screen-gen regen <源目录> --out <新目录> [--only id1,id2] [--no-screenshot]'); process.exit(2) }
const source = path.resolve(src); const target = path.resolve(out)
const casesDir = path.join(source, 'cases')
if (!fs.existsSync(casesDir)) { console.error(`找不到 ${casesDir}`); process.exit(1) }
fs.mkdirSync(path.join(target, 'cases'), { recursive: true })
let ok = 0; const failed = []
for (const id of fs.readdirSync(casesDir).sort()) {
  if (only && !only.has(id)) continue
  const from = path.join(casesDir, id); const to = path.join(target, 'cases', id)
  if (!fs.existsSync(path.join(from, 'screen.json'))) continue
  fs.mkdirSync(to, { recursive: true })
  for (const name of fs.readdirSync(from)) {
    if (name === 'dist' || name === 'score' || name === 'score-anov' || name === 'screenshot.png' || name.endsWith('.fit.json')) continue
    fs.cpSync(path.join(from, name), path.join(to, name), { recursive: true })
  }
  const args = ['bin/screen-gen.mjs', 'verify', path.join(to, 'screen.json'), '--out', path.join(to, 'dist')]
  if (fs.existsSync(path.join(to, 'data.json'))) args.push('--data', path.join(to, 'data.json'))
  if (!noShot) args.push('--screenshot', path.join(to, 'screenshot.png'))
  const r = spawnSync(process.execPath, args, { cwd: process.cwd(), stdio: 'ignore' })
  if (r.status === 0) { ok += 1; console.log(`✓ ${id}`) }
  else { failed.push(id); console.error(`✗ ${id}`) }
}
fs.writeFileSync(path.join(target, 'regen.json'), `${JSON.stringify({ source, out: target, ok, failed, at: new Date().toISOString() }, null, 2)}\n`)
console.log(`完成：${ok} 个，失败 ${failed.length} 个 → ${target}`)
if (failed.length) process.exit(1)
