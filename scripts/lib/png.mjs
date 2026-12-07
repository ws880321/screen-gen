/**
 * 零依赖 PNG 解码与像素对比。
 *
 * 只支持 Chrome 截图常见的 8-bit、非隔行 PNG（RGBA / RGB）；
 * 用于视觉回归，不用于产物生成。
 */

import fs from 'node:fs'
import zlib from 'node:zlib'

export function decodePng(file) {
  const buffer = fs.readFileSync(file)
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  if (!buffer.subarray(0, 8).equals(signature)) throw new Error('不是 PNG 文件')

  let offset = 8
  let width = 0
  let height = 0
  let bitDepth = 0
  let colorType = 0
  let interlace = 0
  const idat = []

  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset)
    const type = buffer.toString('ascii', offset + 4, offset + 8)
    const data = buffer.subarray(offset + 8, offset + 8 + length)
    offset += 12 + length
    if (type === 'IHDR') {
      width = data.readUInt32BE(0)
      height = data.readUInt32BE(4)
      bitDepth = data[8]
      colorType = data[9]
      interlace = data[12]
    }
    else if (type === 'IDAT') idat.push(data)
    else if (type === 'IEND') break
  }

  if (bitDepth !== 8) throw new Error(`只支持 8-bit PNG，当前 ${bitDepth}-bit`)
  if (interlace !== 0) throw new Error('不支持隔行 PNG')
  if (![0, 2, 4, 6].includes(colorType)) throw new Error(`不支持的 PNG colorType ${colorType}`)

  const channels = { 0: 1, 2: 3, 4: 2, 6: 4 }[colorType]
  const raw = zlib.inflateSync(Buffer.concat(idat))
  const bpp = channels
  const stride = width * channels
  const pixels = Buffer.alloc(stride * height)

  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)]
    const source = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1))
    const row = pixels.subarray(y * stride, (y + 1) * stride)
    const prev = y > 0 ? pixels.subarray((y - 1) * stride, y * stride) : null
    for (let x = 0; x < stride; x += 1) {
      const left = x >= bpp ? row[x - bpp] : 0
      const up = prev ? prev[x] : 0
      const upLeft = prev && x >= bpp ? prev[x - bpp] : 0
      let value = source[x]
      if (filter === 1) value += left
      else if (filter === 2) value += up
      else if (filter === 3) value += Math.floor((left + up) / 2)
      else if (filter === 4) value += paeth(left, up, upLeft)
      else if (filter !== 0) throw new Error(`未知 PNG filter ${filter}`)
      row[x] = value & 0xff
    }
  }

  const rgba = Buffer.alloc(width * height * 4)
  for (let i = 0; i < width * height; i += 1) {
    if (colorType === 6) {
      rgba[i * 4] = pixels[i * 4]
      rgba[i * 4 + 1] = pixels[i * 4 + 1]
      rgba[i * 4 + 2] = pixels[i * 4 + 2]
      rgba[i * 4 + 3] = pixels[i * 4 + 3]
    }
    else if (colorType === 2) {
      rgba[i * 4] = pixels[i * 3]
      rgba[i * 4 + 1] = pixels[i * 3 + 1]
      rgba[i * 4 + 2] = pixels[i * 3 + 2]
      rgba[i * 4 + 3] = 255
    }
    else if (colorType === 0) {
      const value = pixels[i]
      rgba[i * 4] = value
      rgba[i * 4 + 1] = value
      rgba[i * 4 + 2] = value
      rgba[i * 4 + 3] = 255
    }
    else {
      const value = pixels[i * 2]
      rgba[i * 4] = value
      rgba[i * 4 + 1] = value
      rgba[i * 4 + 2] = value
      rgba[i * 4 + 3] = pixels[i * 2 + 1]
    }
  }

  return { width, height, data: rgba }
}

function paeth(a, b, c) {
  const p = a + b - c
  const pa = Math.abs(p - a)
  const pb = Math.abs(p - b)
  const pc = Math.abs(p - c)
  if (pa <= pb && pa <= pc) return a
  return pb <= pc ? b : c
}

/**
 * 像素对比；mask 为 [{x,y,w,h}]，命中区域不计入差异。
 * @returns {{ok:boolean, ratio:number, diffPixels:number, totalPixels:number, box:number[]|null}}
 */
export function compareImages(baseline, current, options = {}) {
  if (baseline.width !== current.width || baseline.height !== current.height) {
    return { ok: false, ratio: 1, diffPixels: baseline.width * baseline.height, totalPixels: baseline.width * baseline.height, box: null, sizeMismatch: true }
  }
  const pixelThreshold = Number.isFinite(options.pixelThreshold) ? options.pixelThreshold : 16
  const masks = options.masks || []
  const { width, height } = baseline
  let diffPixels = 0
  let totalPixels = 0
  let box = null
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (masks.some(mask => x >= mask.x && y >= mask.y && x < mask.x + mask.w && y < mask.y + mask.h)) continue
      totalPixels += 1
      const i = (y * width + x) * 4
      const diff = Math.max(
        Math.abs(baseline.data[i] - current.data[i]),
        Math.abs(baseline.data[i + 1] - current.data[i + 1]),
        Math.abs(baseline.data[i + 2] - current.data[i + 2]),
      )
      if (diff > pixelThreshold) {
        diffPixels += 1
        if (!box) box = [x, y, x, y]
        else {
          box[0] = Math.min(box[0], x)
          box[1] = Math.min(box[1], y)
          box[2] = Math.max(box[2], x)
          box[3] = Math.max(box[3], y)
        }
      }
    }
  }
  const ratio = totalPixels ? diffPixels / totalPixels : 0
  const threshold = Number.isFinite(options.threshold) ? options.threshold : 0.002
  return { ok: ratio <= threshold, ratio, diffPixels, totalPixels, box, threshold }
}
