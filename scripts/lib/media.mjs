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
      if (assetMode === 'inline' && isImage && bytes.length <= inlineLimit) {
        entry = {
          url: `data:${MIME[ext] || 'application/octet-stream'};base64,${bytes.toString('base64')}`,
          inline: true,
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
        }
        assets.push(entry)
      }
      byFile.set(from, entry)
    }
    if (entry) target[field] = entry.url
  }

  return { assets, inline, missing, warnings }
}
