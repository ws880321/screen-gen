#!/usr/bin/env node
/**
 * render --watch（B5）：监听 spec / data / patch，变更后增量重渲染。
 *
 * 终端只打印错误、警告与体积变化。依赖 B4 缓存，重复渲染很快。
 */

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function parse(argv) {
  const opts = { input: null, files: [], passthrough: [], once: false }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--watch' || arg === '-w') continue
    if (arg === '--once') {
      opts.once = true
      continue
    }
    if (['--data', '--patch', '--out', '--layout', '--cache-dir', '--audit-source'].includes(arg)) {
      opts.passthrough.push(arg, argv[i + 1])
      opts.files.push(argv[i + 1])
      i += 1
      continue
    }
    if (!arg.startsWith('-') && !opts.input) {
      opts.input = arg
      opts.files.push(arg)
      opts.passthrough.push(arg)
      continue
    }
    opts.passthrough.push(arg)
  }
  return opts
}

function stamp() {
  const d = new Date()
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map(n => String(n).padStart(2, '0')).join(':')
}

function renderOnce(opts) {
  const result = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'render.mjs'), ...opts.passthrough], {
    encoding: 'utf8',
    cwd: process.cwd(),
    env: { ...process.env, SCREEN_GEN_WATCH: '1' },
  })
  const output = `${result.stdout || ''}${result.stderr || ''}`
  const lines = output.split('\n')
  const interesting = lines.filter(line => (
    /✓ 已生成|HTML：|缓存：|✗|⚠|错误|警告|Error|error/.test(line)
  ))
  console.log(`[${stamp()}] ${result.status === 0 ? '渲染完成' : '渲染失败'}`)
  for (const line of interesting) console.log(`  ${line.trim()}`)
  return result.status === 0
}

function main() {
  const opts = parse(process.argv.slice(2))
  if (!opts.input) {
    console.error('用法：render <screen.json> --watch [--data data.json] [--out dist]')
    process.exit(2)
  }
  const files = [...new Set(opts.files.filter(Boolean).map(file => path.resolve(file)))]
    .filter(file => {
      try {
        return fs.statSync(file).isFile()
      }
      catch {
        return false
      }
    })
  if (!files.length) {
    console.error('没有可监听的文件')
    process.exit(2)
  }

  console.log(`监听：${files.map(file => path.relative(process.cwd(), file)).join(', ')}`)
  renderOnce(opts)
  if (opts.once) return

  let timer = null
  const trigger = () => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => renderOnce(opts), 180)
  }
  for (const file of files) fs.watchFile(file, { interval: 300 }, trigger)
  console.log('按 Ctrl+C 退出。')

  const stop = () => {
    for (const file of files) fs.unwatchFile(file)
    process.exit(0)
  }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
}

main()
