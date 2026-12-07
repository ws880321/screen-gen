#!/usr/bin/env node
/**
 * dev 开发循环（E3）：watch 重渲染 + 本地预览。
 *
 * 只给人工调稿用，不进入 agent 默认路径。
 */

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function usage() {
  console.log(`screen-gen dev — 开发循环（watch + serve）

用法:
  screen-gen dev <screen.json> [--out dist] [--port 8080] [--data data.json] [--patch patch.json]

说明:
  首次渲染完成后启动本地预览；修改 spec/data/patch 会自动重渲染。
`)
}

function parse(argv) {
  const opts = { input: null, out: 'dist', port: '8080', data: null, patch: null, help: false }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--out') opts.out = argv[++i]
    else if (arg === '--port') opts.port = argv[++i]
    else if (arg === '--data') opts.data = argv[++i]
    else if (arg === '--patch') opts.patch = argv[++i]
    else if (arg === '-h' || arg === '--help') opts.help = true
    else if (arg.startsWith('-')) {
      console.error(`未知选项：${arg}`)
      usage()
      process.exit(2)
    }
    else if (!opts.input) opts.input = arg
  }
  return opts
}

function waitFor(file, timeoutMs = 15_000) {
  const start = Date.now()
  return new Promise(resolve => {
    const tick = () => {
      if (fs.existsSync(file)) return resolve(true)
      if (Date.now() - start > timeoutMs) return resolve(false)
      setTimeout(tick, 150)
    }
    tick()
  })
}

async function main() {
  const opts = parse(process.argv.slice(2))
  if (opts.help) {
    usage()
    return
  }
  if (!opts.input) {
    usage()
    process.exit(2)
  }

  const renderArgs = [opts.input, '--watch', '--out', opts.out]
  if (opts.data) renderArgs.push('--data', opts.data)
  if (opts.patch) renderArgs.push('--patch', opts.patch)

  console.log(`开发模式：${opts.input} → ${opts.out}（端口 ${opts.port}）`)
  const watcher = spawn(process.execPath, [path.join(ROOT, 'scripts', 'watch.mjs'), ...renderArgs], {
    stdio: 'inherit',
  })

  const html = path.resolve(opts.out, 'index.html')
  if (await waitFor(html)) {
    const server = spawn(process.execPath, [path.join(ROOT, 'scripts', 'serve.mjs'), path.resolve(opts.out), '--port', opts.port], {
      stdio: 'inherit',
    })
    console.log(`预览：http://localhost:${opts.port}`)
    const stop = () => {
      server.kill('SIGTERM')
      watcher.kill('SIGTERM')
      process.exit(0)
    }
    process.on('SIGINT', stop)
    process.on('SIGTERM', stop)
    server.on('exit', code => {
      watcher.kill('SIGTERM')
      process.exit(code ?? 0)
    })
  }
  else {
    console.error('首次渲染超时，未启动预览')
  }

  watcher.on('exit', code => {
    console.log('watch 已退出')
    process.exit(code ?? 0)
  })
}

main()
