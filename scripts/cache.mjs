#!/usr/bin/env node
/**
 * 增量渲染缓存维护：stats / prune / clean。
 *
 * 用法：
 *   screen-gen cache stats  [--dir .screen-cache] [--json]
 *   screen-gen cache prune  [--dir .screen-cache] [--max-age-days 14] [--max-entries 20000] [--dry-run] [--json]
 *   screen-gen cache clean  [--dir .screen-cache] [--dry-run] [--json]
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { cacheStats, pruneCache } from './lib/cache.mjs'

function parseArgs(argv) {
  const out = {
    cmd: argv[0] || 'stats',
    dir: path.resolve('.screen-cache'),
    maxAgeDays: null,
    maxEntries: null,
    dryRun: false,
    json: false,
  }
  for (let i = 1; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--dir') out.dir = path.resolve(argv[++i] || '.screen-cache')
    else if (arg.startsWith('--dir=')) out.dir = path.resolve(arg.slice(6))
    else if (arg === '--max-age-days') out.maxAgeDays = Number(argv[++i])
    else if (arg.startsWith('--max-age-days=')) out.maxAgeDays = Number(arg.slice(15))
    else if (arg === '--max-entries') out.maxEntries = Number(argv[++i])
    else if (arg.startsWith('--max-entries=')) out.maxEntries = Number(arg.slice(14))
    else if (arg === '--dry-run') out.dryRun = true
    else if (arg === '--json') out.json = true
    else if (arg === '-h' || arg === '--help') out.help = true
  }
  return out
}

function human(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help || !['stats', 'prune', 'clean'].includes(args.cmd)) {
    console.log('用法：screen-gen cache stats|prune|clean [--dir .screen-cache] [--max-age-days 14] [--max-entries 20000] [--dry-run] [--json]')
    process.exit(args.help ? 0 : 2)
  }
  if (args.cmd === 'stats') {
    const stats = cacheStats(args.dir)
    if (args.json) console.log(JSON.stringify(stats, null, 2))
    else console.log(`缓存 ${stats.dir}：${stats.entries} 条 · ${human(stats.bytes)}${stats.oldest ? ` · 最老 ${stats.oldest}` : ''}`)
    return
  }
  const result = args.cmd === 'clean'
    ? pruneCache(args.dir, { all: true, dryRun: args.dryRun })
    : pruneCache(args.dir, {
      maxAgeDays: Number.isFinite(args.maxAgeDays) ? args.maxAgeDays : null,
      maxEntries: Number.isFinite(args.maxEntries) ? args.maxEntries : null,
      dryRun: args.dryRun,
    })
  if (args.json) console.log(JSON.stringify(result, null, 2))
  else {
    const verb = result.dryRun ? '将清理' : '已清理'
    console.log(`${verb} ${result.removed} 条 · 释放 ${human(result.bytesFreed)} · 保留 ${result.kept} 条（${human(result.keptBytes)}）`)
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
