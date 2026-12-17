/**
 * 正向视觉评价（v8）：缩略图主视觉识别度、风格一致性、盲评排序。
 *
 * 只做像素级启发式评估，不依赖外部模型：
 *   - 320×180 缩略图：中心主视觉的能量占比（目标 40–55%）与相对边栏的峰值对比
 *   - 风格一致性：亮度/对比度/饱和度/冷暖/主视觉占比特征向量相似度
 *   - 盲评：同一需求套多个 StylePack 后匿名编号排序，评分本身不看 style 标签
 */

import { PROBE_THRESHOLDS } from './probe.mjs'

export const THUMB_SIZE = { width: 320, height: 180 }

export const THUMB_THRESHOLDS = {
  minCenterShare: 0.27,
  excellentCenterShare: [0.40, 0.58],
  maxCenterShare: 0.72,
  minCenterPeakRatio: 1.45,
  excellentCenterPeakRatio: 1.8,
  minGlobalContrast: 10,
  consistencyPass: 70,
}

function clamp01(n) {
  return Math.max(0, Math.min(1, n))
}

function round(n, digits = 2) {
  const p = 10 ** digits
  return Math.round(n * p) / p
}

/** 面积平均降采样到目标尺寸（默认 320×180） */
export function downsampleImage(image, targetWidth = THUMB_SIZE.width, targetHeight = THUMB_SIZE.height) {
  const { width, height, data } = image || {}
  if (!width || !height || !data) throw new Error('downsampleImage: 缺少图片数据')
  if (width === targetWidth && height === targetHeight) return image
  const out = Buffer.alloc(targetWidth * targetHeight * 4)
  for (let ty = 0; ty < targetHeight; ty += 1) {
    const y0 = Math.floor((ty * height) / targetHeight)
    const y1 = Math.max(y0 + 1, Math.ceil(((ty + 1) * height) / targetHeight))
    for (let tx = 0; tx < targetWidth; tx += 1) {
      const x0 = Math.floor((tx * width) / targetWidth)
      const x1 = Math.max(x0 + 1, Math.ceil(((tx + 1) * width) / targetWidth))
      let r = 0
      let g = 0
      let b = 0
      let a = 0
      let count = 0
      for (let y = y0; y < Math.min(height, y1); y += 1) {
        for (let x = x0; x < Math.min(width, x1); x += 1) {
          const p = (y * width + x) * 4
          r += data[p]
          g += data[p + 1]
          b += data[p + 2]
          a += data[p + 3]
          count += 1
        }
      }
      const o = (ty * targetWidth + tx) * 4
      out[o] = Math.round(r / Math.max(1, count))
      out[o + 1] = Math.round(g / Math.max(1, count))
      out[o + 2] = Math.round(b / Math.max(1, count))
      out[o + 3] = Math.round(a / Math.max(1, count))
    }
  }
  return { width: targetWidth, height: targetHeight, data: out }
}

function lumaAt(data, p) {
  return 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]
}

/**
 * 缩略图主视觉识别度：中心主视觉能量占比 + 中心相对边栏的峰值对比。
 * centerShare 目标 0.40–0.58（对应「主视觉 + 两侧指标」的层次，避免满屏同权重卡片）。
 */
export function thumbnailMetrics(image, options = {}) {
  const targetWidth = options.width || THUMB_SIZE.width
  const targetHeight = options.height || THUMB_SIZE.height
  const thumb = downsampleImage(image, targetWidth, targetHeight)
  const { width, height, data } = thumb
  const cell = Math.max(4, Math.round(options.cell || (width / 20)))
  const gw = Math.floor(width / cell)
  const gh = Math.floor(height / cell)
  if (gw < 4 || gh < 4) throw new Error('thumbnailMetrics: 图片尺寸过小')

  const cells = []
  const lumValues = []
  for (let cy = 0; cy < gh; cy += 1) {
    for (let cx = 0; cx < gw; cx += 1) {
      let sum = 0
      let sum2 = 0
      let count = 0
      for (let dy = 0; dy < cell; dy += 1) {
        const y = cy * cell + dy
        if (y >= height) break
        for (let dx = 0; dx < cell; dx += 1) {
          const x = cx * cell + dx
          if (x >= width) break
          const v = lumaAt(data, (y * width + x) * 4)
          sum += v
          sum2 += v * v
          lumValues.push(v)
          count += 1
        }
      }
      const mean = sum / Math.max(1, count)
      const std = Math.sqrt(Math.max(0, sum2 / Math.max(1, count) - mean * mean))
      const nx = (cx + 0.5) / gw
      const ny = (cy + 0.5) / gh
      const inCenter = nx >= 0.28 && nx <= 0.72 && ny >= 0.18 && ny <= 0.82
      cells.push({ cx, cy, mean, std, inCenter })
    }
  }
  let totalEnergy = 0
  let centerEnergy = 0
  let centerPeak = 0
  const frameEnergy = []
  for (const item of cells) {
    totalEnergy += item.std
    if (item.inCenter) {
      centerEnergy += item.std
      if (item.std > centerPeak) centerPeak = item.std
    }
    else {
      frameEnergy.push(item.std)
    }
  }
  frameEnergy.sort((a, b) => a - b)
  const frameMedian = frameEnergy.length ? frameEnergy[Math.floor(frameEnergy.length / 2)] : 0
  const centerShare = totalEnergy > 1e-6 ? centerEnergy / totalEnergy : 0
  const centerPeakRatio = centerPeak / Math.max(0.5, frameMedian)
  const meanLum = lumValues.reduce((a, b) => a + b, 0) / Math.max(1, lumValues.length)
  const lumVar = lumValues.reduce((a, b) => a + (b - meanLum) ** 2, 0) / Math.max(1, lumValues.length)
  const globalContrast = Math.sqrt(lumVar)

  const t = { ...THUMB_THRESHOLDS, ...(options.thresholds || {}) }
  const recognizable = centerShare >= t.minCenterShare
    && centerPeakRatio >= t.minCenterPeakRatio
    && globalContrast >= t.minGlobalContrast
  let grade = 'flat'
  if (recognizable) {
    if (centerShare >= t.excellentCenterShare[0] && centerShare <= t.excellentCenterShare[1] && centerPeakRatio >= t.excellentCenterPeakRatio) grade = 'excellent'
    else if (centerShare <= t.maxCenterShare) grade = 'good'
    else grade = 'ok'
  }
  return {
    size: [width, height],
    centerShare: round(centerShare, 3),
    centerPeakRatio: round(centerPeakRatio, 2),
    frameMedianEnergy: round(frameMedian, 2),
    centerEnergy: round(centerEnergy, 2),
    totalEnergy: round(totalEnergy, 2),
    globalContrast: round(globalContrast, 1),
    heroRecognizable: recognizable,
    grade,
    thresholds: t,
  }
}

/** 风格特征向量：亮度 / 对比度 / 饱和度 / 冷暖 / 主视觉占比 */
export function styleSignature(image) {
  const thumb = downsampleImage(image, THUMB_SIZE.width, THUMB_SIZE.height)
  const { width, height, data } = thumb
  let sumL = 0
  let sumL2 = 0
  let sumS = 0
  let sumWarm = 0
  let count = 0
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const p = (y * width + x) * 4
      const r = data[p]
      const g = data[p + 1]
      const b = data[p + 2]
      const l = 0.299 * r + 0.587 * g + 0.114 * b
      const max = Math.max(r, g, b)
      const min = Math.min(r, g, b)
      sumL += l
      sumL2 += l * l
      sumS += (max - min) / 255
      sumWarm += (r - b) / 255
      count += 1
    }
  }
  const meanL = sumL / Math.max(1, count)
  const contrast = Math.sqrt(Math.max(0, sumL2 / Math.max(1, count) - meanL * meanL)) / 128
  const metrics = thumbnailMetrics(thumb)
  return {
    luma: clamp01(meanL / 255),
    contrast: clamp01(contrast),
    saturation: clamp01(sumS / Math.max(1, count)),
    warmth: clamp01((sumWarm / Math.max(1, count) + 1) / 2),
    centerShare: clamp01(metrics.centerShare),
  }
}

const STYLE_WEIGHTS = { luma: 0.24, contrast: 0.22, saturation: 0.18, warmth: 0.16, centerShare: 0.2 }

export function styleSimilarity(a, b) {
  let diff = 0
  for (const [key, weight] of Object.entries(STYLE_WEIGHTS)) diff += Math.abs((a[key] ?? 0) - (b[key] ?? 0)) * weight
  return clamp01(1 - diff)
}

/** StylePack 家族一致性：同风格包的页面在色调/对比度/饱和度/主视觉占比上应保持接近 */
export function styleConsistency(items, options = {}) {
  const list = (items || []).map((item, index) => ({
    id: item.id || `item-${index + 1}`,
    signature: item.signature || styleSignature(item.image),
  }))
  const pairs = []
  for (let i = 0; i < list.length; i += 1) {
    for (let j = i + 1; j < list.length; j += 1) {
      pairs.push({ a: list[i].id, b: list[j].id, similarity: round(styleSimilarity(list[i].signature, list[j].signature), 3) })
    }
  }
  const avg = pairs.length ? pairs.reduce((sum, pair) => sum + pair.similarity, 0) / pairs.length : 1
  const score = Math.round(clamp01(avg) * 1000) / 10
  const pass = (options.pass ?? THUMB_THRESHOLDS.consistencyPass)
  return {
    score,
    pass,
    consistent: score >= pass,
    averageSimilarity: round(avg, 3),
    pairs,
    signatures: list.map(item => ({ id: item.id, ...Object.fromEntries(Object.entries(item.signature).map(([k, v]) => [k, round(v, 3)])) })),
  }
}

/** 整屏正向评价：视觉探针 P0 + 诊断项 + 缩略图主视觉识别度 */
export function evaluateScreen(probeResult, image, thumbImage = null) {
  const metrics = thumbnailMetrics(thumbImage ? downsampleImage(thumbImage, THUMB_SIZE.width, THUMB_SIZE.height) : image)
  const p0 = probeResult?.p0 || []
  const detected = probeResult?.summary?.detectedChecks || []
  const diagnostics = detected.filter(code => ['SC-WHITESPACE', 'SC-DENSITY', 'SC-ALIGN', 'SC-FOCAL'].includes(code))
  let score = 100
  score -= p0.length * 18
  score -= diagnostics.length * 4
  if (!metrics.heroRecognizable) score -= 8
  if (metrics.centerShare < THUMB_THRESHOLDS.minCenterShare) score -= 4
  if (metrics.centerPeakRatio < 1.2) score -= 4
  score = Math.max(0, Math.min(100, score))
  const issues = []
  for (const item of p0) issues.push(`P0 ${item.code}: ${item.reason}`)
  for (const code of diagnostics) issues.push(`诊断 ${code}`)
  if (!metrics.heroRecognizable) issues.push(`缩略图主视觉识别度不足（centerShare ${metrics.centerShare}，peak ${metrics.centerPeakRatio}）`)
  return {
    score: round(score, 1),
    p0Count: p0.length,
    p0,
    detectedChecks: detected,
    diagnostics,
    thumbnail: metrics,
    issues,
  }
}

function hashSeed(text) {
  let hash = 2166136261
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

/**
 * 盲评：评分只看图像/探针结果，风格标签仅作揭晓映射；
 * 匿名标签顺序按 seed + id 哈希打乱，不由风格名决定。
 */
export function blindRank(entries, options = {}) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const seed = String(options.seed || 'screen-gen')
  const decorated = (entries || []).map(entry => {
    const label = ''
    return { ...entry, _hash: hashSeed(`${seed}:${entry.id}`), label }
  }).sort((a, b) => a._hash - b._hash)
  decorated.forEach((entry, index) => {
    const suffix = index >= alphabet.length ? String(Math.floor(index / alphabet.length) + 1) : ''
    entry.label = `方案 ${alphabet[index % alphabet.length]}${suffix}`
  })
  const scored = decorated.map(entry => {
    const evaluation = evaluateScreen(entry.probe, entry.image, entry.thumb)
    return {
      label: entry.label,
      id: entry.id,
      style: entry.style || null,
      score: evaluation.score,
      evaluation,
    }
  })
  scored.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label))
  return {
    blind: true,
    seed,
    labels: scored.map((item, index) => ({ rank: index + 1, ...item })),
    reveal: Object.fromEntries(scored.map(item => [item.label, { id: item.id, style: item.style }])),
  }
}

export function describeThresholds() {
  return {
    thumb: THUMB_SIZE,
    thumbThresholds: THUMB_THRESHOLDS,
    probe: {
      whitespace: PROBE_THRESHOLDS['SC-WHITESPACE'],
      focal: PROBE_THRESHOLDS['SC-FOCAL'],
    },
  }
}
