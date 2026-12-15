/**
 * 轻量视觉探针：零依赖（复用 png.mjs 解码），把 screen-score 的截图探针
 * 搬到生成阶段做即时 QA。
 *
 * 检查项与 screen-score 保持一致：
 *   SC-CLIP / SC-OVERLAY / SC-BLANK-PANEL / SC-CONTRAST / SC-NO-CONTAINER
 * 探针只采证，是否触发修复由 PROBE_THRESHOLDS + p0Checks() 决定。
 */

import fs from 'node:fs'
import { decodePng } from './png.mjs'

export const PROBE_THRESHOLDS = {
  // P0 阈值比 screen-score 候选阈值更保守：footer 距底 16–24px 属正常设计，不触发修复
  'SC-CLIP': { maxBottomGap: 8, maxBorderGap: 4, candidateCode: 'V03' },
  // 只统计高置信浮层框：宽≥60、高≥16、框内亮字占比≥0.15、与周边亮度差≥15；
  // 并且至少 4 个独立框（去重后）才视为工具条/浮层残留，避免按钮/图例误报
  'SC-OVERLAY': {
    maxRegions: 3, minWidth: 60, minHeight: 16, minBrightFrac: 0.15, minDiff: 15, candidateCode: 'V03',
  },
  // 空面板需足够大；浅色主题大面积留白容易误报，P0 只在暗色模式启用
  'SC-BLANK-PANEL': { maxRegions: 0, minWidth: 520, minHeight: 200, candidateCode: 'C03' },
  // 低对比：至少 1 条严重低于 3:1，或多于 3 条低于 4.5:1；浅色探针仅作候选不触发 P0
  'SC-CONTRAST': { minRatio: 4.5, maxWeakBands: 1, severeRatio: 3.0, maxMildBands: 3, candidateCode: 'V07' },
  // 无容器文字块：暗色模式 3 处以上才触发；浅色仅作候选
  'SC-NO-CONTAINER': { maxRegions: 2, candidateCode: 'V08' },
}

const quantile = (values, q) => {
  if (!values.length) return 0
  const sorted = values.slice().sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * q)))]
}

function median(values) {
  if (!values.length) return 0
  const sorted = values.slice().sort((a, b) => a - b)
  const mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

function luminanceOf(image) {
  const { width, height, data } = image
  const lum = new Float32Array(width * height)
  let sum = 0
  for (let i = 0, p = 0; i < lum.length; i += 1, p += 4) {
    const v = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]
    lum[i] = v
    sum += v
  }
  const mean = sum / Math.max(1, lum.length)
  // 暗色主题文字亮于底色；浅色主题反过来
  return { lum, light: mean > 128 }
}

function findTextBands(lum, width, height, light) {
  const bands = []
  let cur = null
  for (let y = 0; y < height; y += 1) {
    let count = 0
    const row = y * width
    for (let x = 0; x < width; x += 1) {
      const v = lum[row + x]
      if (light ? v < 120 : v > 140) count += 1
    }
    if (count > 3 && cur === null) cur = y
    else if (count <= 3 && cur !== null) {
      if (y - 1 - cur >= 6) bands.push([cur, y - 1])
      cur = null
    }
  }
  if (cur !== null && height - 1 - cur >= 6) bands.push([cur, height - 1])
  return bands
}

function probeContrast(lum, width, bands, light) {
  const out = []
  for (const [y0, y1] of bands) {
    const textVals = []
    const bgVals = []
    for (let y = y0; y <= y1; y += 1) {
      const row = y * width
      for (let x = 0; x < width; x += 1) {
        const v = lum[row + x]
        if (light) {
          if (v < 120) textVals.push(v)
          else if (v > 200) bgVals.push(v)
        }
        else {
          if (v > 140) textVals.push(v)
          else if (v < 60) bgVals.push(v)
        }
      }
    }
    if (textVals.length < 20 || bgVals.length < 20) continue
    const textMean = textVals.reduce((a, b) => a + b, 0) / textVals.length
    const bgMean = bgVals.reduce((a, b) => a + b, 0) / bgVals.length
    const hi = Math.max(textMean, bgMean)
    const lo = Math.min(textMean, bgMean)
    const ratio = (hi + 5) / (lo + 5)
    out.push({
      band: [y0, y1],
      textLum: Math.round(textMean * 10) / 10,
      bgLum: Math.round(bgMean * 10) / 10,
      contrastRatio: Math.round(ratio * 100) / 100,
      pass: ratio >= 4.5,
    })
  }
  const weak = out.filter(item => !item.pass)
  return {
    detected: weak.length > 0,
    bands: out,
    weakBands: weak,
    candidateCode: weak.length ? 'V07' : null,
    severity: '一般',
    needsManualReview: true,
    note: '对比度按 WCAG 4.5:1 粗判；表头若仅略低于正文可不扣分，以看图为准。',
  }
}

function brightRuns(row, width, y, lo, hi, minLen, maxLen) {
  const runs = []
  let start = -1
  const base = y * width
  for (let x = 0; x <= width; x += 1) {
    const v = x < width ? row[base + x] : -1
    const inside = v > lo && v < hi
    if (inside && start < 0) start = x
    else if (!inside && start >= 0) {
      const len = x - start
      if (len >= minLen && len <= maxLen) runs.push([start, x])
      start = -1
    }
  }
  return runs
}

function probeOverlay(lum, width, height, bands, light) {
  if (light) {
    return {
      detected: false,
      regions: [],
      skipped: true,
      candidateCode: null,
      severity: '严重',
      needsManualReview: true,
      note: '浅色主题暂不启用浮层边框检测，以看图复核为准。',
    }
  }
  const lines = new Map()
  for (let y = 0; y < height; y += 1) {
    const runs = brightRuns(lum, width, y, 58, 105, 36, 190)
    if (runs.length) lines.set(y, runs.slice(0, 40))
  }
  const ys = [...lines.keys()].sort((a, b) => a - b)
  const bandStarts = new Set(bands.map(([y0]) => y0))
  const nearBandStart = y => {
    for (const start of bandStarts) if (Math.abs(y - start) <= 3) return true
    return false
  }
  const regions = []
  const maxGap = 48
  for (let i = 0; i < ys.length; i += 1) {
    const y0 = ys[i]
    for (const [s0, e0] of lines.get(y0)) {
      const boxW = e0 - s0
      if (boxW < 40 || boxW > 150) continue
      if (nearBandStart(y0)) continue
      for (let j = i + 1; j < ys.length; j += 1) {
        const y1 = ys[j]
        if (y1 - y0 > maxGap) break
        if (y1 - y0 < 14 || y1 - y0 > 46) continue
        for (const [s1, e1] of lines.get(y1)) {
          if (Math.abs(s0 - s1) > 10 || Math.abs(e0 - e1) > 10) continue
          const interior = []
          let bright = 0
          for (let yy = y0 + 1; yy < y1; yy += 1) {
            for (let xx = s0 + 2; xx < e0 - 2; xx += 1) {
              const v = lum[yy * width + xx]
              interior.push(v)
              if (v > 130) bright += 1
            }
          }
          const surround = []
          const sx0 = Math.max(0, s0 - 25)
          const sx1 = Math.max(0, s0 - 3)
          for (let yy = y0 + 1; yy < y1; yy += 1) {
            for (let xx = sx0; xx < sx1; xx += 1) surround.push(lum[yy * width + xx])
          }
          if (interior.length < 50 || surround.length < 20) continue
          const brightFrac = bright / interior.length
          if (brightFrac < 0.05) continue
          const iMed = median(interior)
          const sMed = median(surround)
          regions.push({
            bbox: [s0, y0, boxW, y1 - y0],
            borderY: [y0, y1],
            interiorLum: Math.round(iMed * 10) / 10,
            surroundLum: Math.round(sMed * 10) / 10,
            diff: Math.round((iMed - sMed) * 10) / 10,
            brightFrac: Math.round(brightFrac * 1000) / 1000,
          })
        }
      }
    }
  }
  // 同一个框会因边框上下行组合产出多条高度/位置相近的候选，先按重叠聚类去重
  const sortedRegions = regions.sort((a, b) => (b.brightFrac - a.brightFrac) || (b.diff - a.diff))
  const clusters = []
  for (const region of sortedRegions) {
    const [x, y, w, h] = region.bbox
    const overlap = clusters.find(other => {
      const [ox, oy, ow, oh] = other.bbox
      const ix = Math.max(0, Math.min(x + w, ox + ow) - Math.max(x, ox))
      const iy = Math.max(0, Math.min(y + h, oy + oh) - Math.max(y, oy))
      return ix * iy >= Math.min(w * h, ow * oh) * 0.4
    })
    if (!overlap) clusters.push({ ...region, count: 1 })
    else overlap.count += 1
  }
  return {
    detected: clusters.length > 0,
    regions: clusters.slice(0, 30),
    candidateCode: clusters.length ? 'V03' : null,
    severity: '严重',
    needsManualReview: true,
    note: '命中两条平行短边框线围出的小矩形，且浮在文字行中部（非表头栏）：静态交付截图不应有 hover 残留。仍需看图确认。',
  }
}

function probeClip(lum, width, height, bands, light) {
  if (!bands.length) return { detected: false, candidateCode: null }
  const [, y1] = bands[bands.length - 1]
  const gap = height - y1
  let borderY = null
  const end = Math.min(height, y1 + 20)
  for (let y = y1 + 1; y < end; y += 1) {
    let bright = 0
    for (let x = 0; x < width; x += 1) {
      const v = lum[y * width + x]
      if (light ? v < 200 : v > 60) bright += 1
    }
    if (bright / width > 0.5) borderY = y
  }
  const tight = gap <= 24 || (borderY !== null && borderY - y1 <= 10)
  return {
    detected: tight,
    lastBand: [bands[bands.length - 1][0], y1],
    bottomGap: Math.round(gap),
    borderNearBelow: borderY,
    candidateCode: tight ? 'V03' : null,
    severity: '轻微',
    needsManualReview: true,
    note: '末行文字带贴近图像底边或面板边框，可能裁切；需看图确认。',
  }
}

function probeBlankPanel(lum, width, height, light, thresholds) {
  const cell = 20
  const minW = thresholds?.minWidth ?? 320
  const minH = thresholds?.minHeight ?? 220
  const gw = Math.floor(width / cell)
  const gh = Math.floor(height / cell)
  if (gh < 12 || gw < 16) return { detected: false, regions: [], candidateCode: null }
  const flat = new Uint8Array(gw * gh)
  const cellMean = new Float32Array(gw * gh)
  for (let cy = 0; cy < gh; cy += 1) {
    for (let cx = 0; cx < gw; cx += 1) {
      let sum = 0
      let sum2 = 0
      for (let dy = 0; dy < cell; dy += 1) {
        const row = (cy * cell + dy) * width + cx * cell
        for (let dx = 0; dx < cell; dx += 1) {
          const v = lum[row + dx]
          sum += v
          sum2 += v * v
        }
      }
      const mean = sum / (cell * cell)
      const variance = sum2 / (cell * cell) - mean * mean
      const std = Math.sqrt(Math.max(0, variance))
      cellMean[cy * gw + cx] = mean
      const inBand = light ? (mean > 185 && mean < 252) : (mean > 28 && mean < 60)
      flat[cy * gw + cx] = std < 1.8 && inBand ? 1 : 0
    }
  }
  const seen = new Uint8Array(gw * gh)
  const blocks = []
  for (let idx = 0; idx < flat.length; idx += 1) {
    if (!flat[idx] || seen[idx]) continue
    const queue = [idx]
    seen[idx] = 1
    let head = 0
    let minX = gw
    let maxX = 0
    let minY = gh
    let maxY = 0
    let cells = 0
    while (head < queue.length) {
      const cur = queue[head]
      head += 1
      cells += 1
      const cx = cur % gw
      const cy = Math.floor(cur / gw)
      if (cx < minX) minX = cx
      if (cx > maxX) maxX = cx
      if (cy < minY) minY = cy
      if (cy > maxY) maxY = cy
      const neighbors = []
      if (cy > 0) neighbors.push(cur - gw)
      if (cy < gh - 1) neighbors.push(cur + gw)
      if (cx > 0) neighbors.push(cur - 1)
      if (cx < gw - 1) neighbors.push(cur + 1)
      for (const next of neighbors) {
        if (flat[next] && !seen[next]) {
          seen[next] = 1
          queue.push(next)
        }
      }
    }
    const bw = (maxX - minX + 1) * cell
    const bh = (maxY - minY + 1) * cell
    if (bw >= minW && bh >= minH && cells >= 120) {
      blocks.push({
        bbox: [minX * cell, minY * cell, bw, bh],
        cells,
        meanLum: Math.round(cellMean[minY * gw + minX] * 10) / 10,
      })
    }
  }
  blocks.sort((a, b) => b.bbox[2] * b.bbox[3] - a.bbox[2] * a.bbox[3])
  return {
    detected: blocks.length > 0,
    regions: blocks.slice(0, 20),
    candidateCode: blocks.length ? 'C03' : null,
    severity: '严重',
    needsManualReview: true,
    note: '大片低方差无内容矩形，疑似数据面板渲染失败（空面板）。确认非有意留白占位后记 C03。',
  }
}

function probeNoContainer(lum, width, height, bands, light) {
  const hist = new Array(256).fill(0)
  const loBound = light ? 185 : 0
  const hiBound = light ? 256 : 60
  let total = 0
  for (let i = 0; i < lum.length; i += 1) {
    const v = Math.round(lum[i])
    if (v >= loBound && v < hiBound) {
      hist[v] += 1
      total += 1
    }
  }
  if (total < 100) return { detected: false, regions: [], candidateCode: null }
  let panelBg = loBound
  for (let v = loBound; v < hiBound; v += 1) {
    if (hist[v] > hist[panelBg]) panelBg = v
  }
  const regions = []
  const bottomCut = Math.floor(height * 0.94)
  for (const [y0, y1] of bands) {
    if (y1 - y0 < 6) continue
    let minX = width
    let maxX = -1
    for (let y = y0; y <= y1; y += 1) {
      const row = y * width
      for (let x = 0; x < width; x += 1) {
        const v = lum[row + x]
        if (light ? v < 120 : v > 140) {
          if (x < minX) minX = x
          if (x > maxX) maxX = x
        }
      }
    }
    if (maxX - minX + 1 < 250) continue
    const x0 = minX
    const x1 = maxX + 1
    const samples = []
    const ya = Math.max(0, y0 - 12)
    if (y0 - ya >= 6) {
      const vals = []
      for (let y = ya; y < y0; y += 1) {
        for (let x = x0; x < x1; x += 1) vals.push(lum[y * width + x])
      }
      samples.push(median(vals))
    }
    const yb = Math.min(height - 2, y1 + 3)
    if (Math.min(height, yb + 12) - yb >= 6) {
      const vals = []
      for (let y = yb; y < Math.min(height, yb + 12); y += 1) {
        for (let x = x0; x < x1; x += 1) vals.push(lum[y * width + x])
      }
      samples.push(median(vals))
    }
    if (!samples.length) continue
    const localBg = Math.min(...samples)
    const gap = panelBg - localBg
    if (gap >= 7) {
      regions.push({
        bbox: [x0, y0, x1 - x0, y1 - y0 + 1],
        panelBg: Math.round(panelBg * 10) / 10,
        localBg: Math.round(localBg * 10) / 10,
        diff: Math.round(gap * 10) / 10,
      })
    }
  }
  const filtered = regions.filter(region => region.bbox[1] < bottomCut)
  return {
    detected: filtered.length > 0,
    regions: filtered.slice(0, 30),
    candidateCode: filtered.length ? 'V08' : null,
    severity: '一般',
    needsManualReview: true,
    note: '文字块周围是画布底色而非面板底色，疑似缺背景边框容器、悬空突兀。看图确认非有意无边框设计后记 V08。',
  }
}

/** 根据阈值把探针结果折算成 P0 问题列表 */
export function p0Checks(result, thresholds = PROBE_THRESHOLDS) {
  const checks = result?.checks || {}
  const light = result?.input?.mode === 'light'
  const p0 = []
  const clip = checks['SC-CLIP']
  if (clip?.detected) {
    const t = thresholds['SC-CLIP']
    const tightGap = clip.bottomGap <= t.maxBottomGap
    const nearBorder = clip.borderNearBelow != null && clip.borderNearBelow - clip.lastBand[1] <= t.maxBorderGap
    if (tightGap || nearBorder) {
      p0.push({ code: 'SC-CLIP', candidateCode: 'V03', reason: `末行文字距离底边 ${clip.bottomGap}px，可能裁切` })
    }
  }
  const overlay = checks['SC-OVERLAY']
  if (overlay && Array.isArray(overlay.regions)) {
    const t = thresholds['SC-OVERLAY']
    const confident = overlay.regions.filter(region => {
      const [, , w, h] = region.bbox || []
      if (w < (t.minWidth ?? 0) || h < (t.minHeight ?? 0)) return false
      if ((region.brightFrac ?? 0) < (t.minBrightFrac ?? 0)) return false
      if ((region.diff ?? 0) < (t.minDiff ?? 0)) return false
      return true
    })
    if (confident.length > (t.maxRegions ?? 0)) {
      p0.push({ code: 'SC-OVERLAY', candidateCode: 'V03', reason: `疑似悬浮层残留 ${confident.length} 处（高置信框）` })
    }
  }
  const blank = checks['SC-BLANK-PANEL']
  if (!light && blank && (blank.regions || []).length > thresholds['SC-BLANK-PANEL'].maxRegions) {
    p0.push({ code: 'SC-BLANK-PANEL', candidateCode: 'C03', reason: `疑似空白面板 ${blank.regions.length} 处` })
  }
  const contrast = checks['SC-CONTRAST']
  if (!light && contrast) {
    const t = thresholds['SC-CONTRAST']
    const severe = (contrast.bands || []).filter(band => band.contrastRatio < t.severeRatio)
    const mildLimit = t.maxMildBands ?? t.maxWeakBands
    if (severe.length > 0 || (contrast.weakBands || []).length > mildLimit) {
      p0.push({
        code: 'SC-CONTRAST',
        candidateCode: 'V07',
        reason: `低对比文字带 ${contrast.weakBands.length} 处${severe.length ? `（${severe.length} 处低于 ${t.severeRatio}:1）` : ''}`,
      })
    }
  }
  const noContainer = checks['SC-NO-CONTAINER']
  if (!light && noContainer && (noContainer.regions || []).length > thresholds['SC-NO-CONTAINER'].maxRegions) {
    p0.push({ code: 'SC-NO-CONTAINER', candidateCode: 'V08', reason: `疑似无容器文字块 ${noContainer.regions.length} 处` })
  }
  return p0
}

/** 对已解码的图片（decodePng 结果）跑探针 */
export function probeImage(image, options = {}) {
  const { width, height } = image
  const { lum, light } = luminanceOf(image)
  const thresholds = options.thresholds || PROBE_THRESHOLDS
  const bands = findTextBands(lum, width, height, light)
  const checks = {
    'SC-OVERLAY': probeOverlay(lum, width, height, bands, light),
    'SC-CONTRAST': probeContrast(lum, width, bands, light),
    'SC-CLIP': probeClip(lum, width, height, bands, light),
    'SC-BLANK-PANEL': probeBlankPanel(lum, width, height, light, thresholds['SC-BLANK-PANEL']),
    'SC-NO-CONTAINER': probeNoContainer(lum, width, height, bands, light),
  }
  const candidateCodes = [...new Set(Object.values(checks)
    .flatMap(check => [check.candidateCode, check.secondaryCode])
    .filter(Boolean))].sort()
  const result = {
    input: { size: [width, height], mode: light ? 'light' : 'dark' },
    checks,
    candidateCodes,
    thresholds,
    summary: { detectedChecks: Object.entries(checks).filter(([, value]) => value?.detected).map(([key]) => key), candidateCodes },
  }
  const p0 = p0Checks(result, thresholds)
  result.p0 = p0
  result.summary.p0Checks = p0.map(item => item.code)
  return result
}

export function probeFile(file, options = {}) {
  const image = decodePng(fs.existsSync(file) ? file : (() => { throw new Error(`截图不存在：${file}`) })())
  return probeImage(image, options)
}

/** 给修复提示用的短文本 */
export function summarizeP0(p0 = []) {
  if (!p0.length) return ''
  return p0.map(item => `${item.code}（${item.candidateCode}）：${item.reason}`).join('；')
}

export { quantile }
