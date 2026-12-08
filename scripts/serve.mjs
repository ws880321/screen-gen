#!/usr/bin/env node
/**
 * 极简静态服务器，用于本地预览产物。
 *
 * 用法：node scripts/serve.mjs <dir> [--port 8080]
 *       node scripts/serve.mjs <screen.json> --out dist --live \
 *         [--source <url|file|api>] [--interval 60] [--port 8080]
 * 默认只监听 127.0.0.1，避免把大屏暴露到局域网。
 *
 * --live 交给 live.mjs：定时取数并重建 HTML，浏览器轮询版本自动刷新。
 */

import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { resolveRequest, sendFile } from './lib/static.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function parseArgs(argv) {
  const opts = { dir: '.', port: 8080 }
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--port') opts.port = Number(argv[++i]) || 8080
    else if (argv[i] === '-h' || argv[i] === '--help') {
      console.log('用法：node scripts/serve.mjs <dir> [--port 8080]')
      process.exit(0)
    }
    else if (!argv[i].startsWith('-')) opts.dir = argv[i]
  }
  return opts
}

function main() {
  const argv = process.argv.slice(2)
  // 实时网关是另一个进程模型（定时重建 + 版本端点），单独实现
  if (argv.includes('--live')) {
    const args = argv.filter(arg => arg !== '--live')
    const result = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'live.mjs'), ...args], { stdio: 'inherit' })
    process.exit(result.status ?? 1)
  }

  const { dir, port } = parseArgs(argv)
  const root = path.resolve(dir)
  if (!fs.existsSync(root)) {
    console.error(`目录不存在：${root}`)
    process.exit(2)
  }

  const server = http.createServer((req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)
    const target = resolveRequest(root, url.pathname)
    if (target.status) {
      res.statusCode = target.status
      res.end(target.message)
      return
    }
    sendFile(res, target.filePath)
  })

  server.listen(port, '127.0.0.1', () => {
    console.log(`预览：http://127.0.0.1:${port}/`)
    console.log(`目录：${root}`)
  })
}

main()
