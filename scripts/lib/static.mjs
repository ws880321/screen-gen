/**
 * 本地静态服务共用逻辑：MIME、路径解析、请求处理。
 *
 * serve.mjs（纯静态预览）与 live.mjs（同源实时网关）共用，
 * 保证两者的目录穿越防护与 404 行为一致。
 */

import fs from 'node:fs'
import path from 'node:path'

export const MIME = {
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

export function contentType(filePath) {
  return MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream'
}

/**
 * 把请求路径解析成 root 内的文件。
 * @returns {{filePath: string} | {status: number, message: string}}
 */
export function resolveRequest(root, pathname) {
  let decoded
  try {
    decoded = decodeURIComponent(pathname)
  }
  catch {
    return { status: 400, message: 'bad request' }
  }
  let filePath = path.join(root, decoded)
  if (filePath !== root && !filePath.startsWith(root + path.sep)) {
    return { status: 403, message: 'forbidden' }
  }
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html')
  }
  if (!fs.existsSync(filePath)) return { status: 404, message: 'not found' }
  return { filePath }
}

/**
 * 读取并输出一个静态文件。
 * @param {object} options
 * @param {(filePath: string, content: string) => string} [options.rewrite]
 *   HTML 改写钩子（live 模式注入轮询脚本、放开 connect-src）
 */
export function sendFile(res, filePath, options = {}) {
  res.setHeader('Content-Type', contentType(filePath))
  res.setHeader('Cache-Control', 'no-store')
  const ext = path.extname(filePath).toLowerCase()
  if (options.rewrite && (ext === '.html' || ext === '.htm')) {
    const content = options.rewrite(filePath, fs.readFileSync(filePath, 'utf8'))
    res.end(content)
    return
  }
  fs.createReadStream(filePath).pipe(res)
}

/** 极简 JSON 响应，live 的 /live/version 等端点共用。 */
export function sendJson(res, value, status = 200) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(value))
}
