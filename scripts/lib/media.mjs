/**
 * 本地图片/视频资产打包。
 *
 * image 组件的 src / poster 指向本地文件时，渲染阶段把引用改写成
 * `<out>/assets/media/<hash>-<basename>`，并登记到 mediaAssets，由 CLI
 * （render / deliver）负责落盘。这样把 dist/ 单独发给别人不会丢图。
 *
 * - 只处理本地相对路径；http(s)、data:、file:、blob:、根路径 `/...` 原样保留
 * - inline 模式下小于 inlineLimit 的图片内联为 data URI，视频一律外置
 * - 文件不存在时给出 warning，保留原 src，不中断渲染（deliver --check 会再拦一次）
 */

import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { flattenWidgets } from './layout.mjs'

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.svg'])
const MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ogg': 'video/ogg',
  '.ogv': 'video/ogg',
  '.mov': 'video/quicktime',
  '.m4v': 'video/mp4',
}

/** 带协议、协议相对或根路径的引用不当作可复制的本地文件 */
const NON_LOCAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/|\/)/i

function isLocalRef(value) {
  return typeof value === 'string' && value.trim() !== '' && !NON_LOCAL.test(value.trim())
}

function safeName(file) {
  return path.basename(file).replace(/[^\w.-]+/g, '-') || 'media'
}

function contentHash(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 12)
}

function mediaUrl(assetBase, name) {
  const prefix = assetBase && assetBase !== '.' ? `${assetBase.replace(/\/+$/, '')}/` : ''
  return `${prefix}media/${name}`
}

function normalizeLicense(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const out = {}
  for (const key of ['source', 'license', 'author', 'credit', 'url']) {
    if (typeof value[key] === 'string' && value[key].trim()) out[key] = value[key].trim()
  }
  return Object.keys(out).length ? out : null
}

/** 读取项目 assets/licenses.json（支持对象映射或数组 [{file, ...}]），按文件第一次解析后缓存 */
function loadLicenseRegistry(baseDir) {
  const file = path.join(baseDir, 'assets', 'licenses.json')
  if (!fs.existsSync(file)) return { map: new Map(), error: null }
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'))
    const map = new Map()
    if (Array.isArray(raw)) {
      for (const item of raw) {
        if (!item || typeof item !== 'object') continue
        const key = item.file || item.path
        const license = normalizeLicense(item)
        if (key && license) map.set(String(key).replace(/^\.\//, ''), license)
      }
    }
    else if (raw && typeof raw === 'object') {
      for (const [key, value] of Object.entries(raw)) {
        const license = normalizeLicense(value)
        if (license) map.set(String(key).replace(/^\.\//, ''), license)
      }
    }
    return { map, error: null }
  }
  catch (e) {
    return { map: new Map(), error: `assets/licenses.json 解析失败：${e.message}` }
  }
}

/** 本地媒体授权：优先 <file>.license.json 边车，其次 assets/licenses.json */
export function licenseForMedia(file, value, baseDir, registry = null) {
  const sidecar = `${file}.license.json`
  if (fs.existsSync(sidecar)) {
    try {
      const parsed = normalizeLicense(JSON.parse(fs.readFileSync(sidecar, 'utf8')))
      if (parsed) return parsed
    }
    catch { /* 授权文件格式错误时继续找注册表 */ }
  }
  if (!registry) return null
  const relative = path.relative(baseDir, file).split(path.sep).join('/').replace(/^\.\//, '')
  const keys = [
    String(value).replace(/^\.\//, ''),
    relative,
    path.posix.basename(relative),
    path.basename(file),
  ]
  for (const key of keys) {
    if (registry.has(key)) return registry.get(key)
  }
  return null
}

/** 遍历 image 组件，收集本地 src / poster 引用 */
export function collectLocalMedia(doc) {
  const refs = []
  for (const node of flattenWidgets(doc?.layout)) {
    if (node.type !== 'image' && node.type !== 'media') continue
    for (const field of ['src', 'poster']) {
      if (isLocalRef(node[field])) refs.push({ node, field, value: node[field].trim() })
    }
    // media.items 视频墙：同样支持本地文件
    if (node.type === 'media' && Array.isArray(node.items)) {
      node.items.forEach((item, index) => {
        for (const field of ['src', 'poster']) {
          if (item && isLocalRef(item[field])) refs.push({ node, field, index, value: item[field].trim() })
        }
      })
    }
  }
  return refs
}

/**
 * 改写 doc 里的本地媒体引用。
 *
 * @returns {{ assets: Array<{ from: string, path: string, url: string, bytes: number }>,
 *             inline: number, missing: Array<{ from: string, value: string }>,
 *             warnings: string[] }}
 */
export function resolveMediaAssets(doc, options = {}) {
  const {
    assetMode = 'inline',
    assetBase = 'assets',
    inlineLimit = 64 * 1024,
  } = options
  // 显式传 null（renderHtml 直调）时回退到 cwd
  const baseDir = options.baseDir || process.cwd()
  const assets = []
  const missing = []
  const warnings = []
  const byFile = new Map()
  const licenseRegistry = loadLicenseRegistry(baseDir)
  if (licenseRegistry.error) warnings.push(licenseRegistry.error)
  const licenseMissingSet = new Set()
  let inline = 0

  for (const ref of collectLocalMedia(doc)) {
    const { node, field, index, value } = ref
    const target = index === undefined ? node : node.items[index]
    const from = path.resolve(baseDir, value)
    let entry = byFile.get(from)
    if (entry === undefined) {
      let bytes = null
      try {
        if (fs.statSync(from).isFile()) bytes = fs.readFileSync(from)
      }
      catch {
        bytes = null
      }
      if (bytes === null) {
        missing.push({ from, value })
        warnings.push(`本地媒体不存在：${value}（${from}）`)
        byFile.set(from, null)
        continue
      }
      const ext = path.extname(from).toLowerCase()
      const isImage = IMAGE_EXT.has(ext)
      const license = licenseForMedia(from, value, baseDir, licenseRegistry.map)
      if (assetMode === 'inline' && isImage && bytes.length <= inlineLimit) {
        entry = {
          url: `data:${MIME[ext] || 'application/octet-stream'};base64,${bytes.toString('base64')}`,
          inline: true,
          license,
        }
        inline += 1
      }
      else {
        const name = `${contentHash(bytes)}-${safeName(from)}`
        entry = {
          from,
          path: `assets/media/${name}`,
          url: mediaUrl(assetBase, name),
          bytes: bytes.length,
          inline: false,
          license,
        }
        assets.push(entry)
      }
      byFile.set(from, entry)
    }
    if (entry) {
      target[field] = entry.url
      if (!entry.license) licenseMissingSet.add(value)
    }
  }

  return { assets, inline, missing, warnings, licenseMissing: [...licenseMissingSet] }
}
