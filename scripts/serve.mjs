#!/usr/bin/env node
/**
 * 极简静态服务器，用于本地预览产物。
 *
 * 用法：node scripts/serve.mjs <dir> [--port 8080]
 * 默认只监听 127.0.0.1，避免把大屏暴露到局域网。
 */

import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
}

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

const { dir, port } = parseArgs(process.argv.slice(2))
const root = path.resolve(dir)
if (!fs.existsSync(root)) {
  console.error(`目录不存在：${root}`)
  process.exit(2)
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)
  let filePath = path.join(root, decodeURIComponent(url.pathname))
  if (filePath !== root && !filePath.startsWith(root + path.sep)) {
    res.statusCode = 403
    res.end('forbidden')
    return
  }
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html')
  }
  if (!fs.existsSync(filePath)) {
    res.statusCode = 404
    res.end('not found')
    return
  }
  res.setHeader('Content-Type', MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream')
  res.setHeader('Cache-Control', 'no-store')
  fs.createReadStream(filePath).pipe(res)
})

server.listen(port, '127.0.0.1', () => {
  console.log(`预览：http://127.0.0.1:${port}/`)
  console.log(`目录：${root}`)
})
