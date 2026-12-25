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
  // 传入 layoutRects 时，已有可见内容（≥minContentCells 且占比≥minContentRatio）的组件内局部平坦区不算空面板
  'SC-BLANK-PANEL': {
    maxRegions: 0, minWidth: 520, minHeight: 200, minWidgetContentRatio: 0.01, minWidgetContentCells: 8,
    candidateCode: 'C03',
  },
  // 低对比：至少 1 条严重低于 3:1，或多于 3 条低于 4.5:1；浅色探针仅作候选不触发 P0
  'SC-CONTRAST': { minRatio: 4.5, maxWeakBands: 1, severeRatio: 3.0, maxMildBands: 3, candidateCode: 'V07' },
  // 无容器文字块：暗色模式 3 处以上才触发；浅色仅作候选
  'SC-NO-CONTAINER': { maxRegions: 2, minDiff: 20, candidateCode: 'V08' },
  // 以下为视觉质量诊断项（默认只报告，不单独触发 P0）：空白占比 / 内容密度 / 文本左缘对齐
  'SC-WHITESPACE': {
    minWidth: 260, minHeight: 110, maxRegions: 3,
    // hero 留白判定：单块居中空白且四周有内容时视为有意负空间；带渐变的 hero 光晕不计入空白
    heroSpread: 8, heroCenterCover: 0.55, maxHeroRegions: 1, minContentAround: 0.05, candidateCode: 'C04',
  },
  'SC-DENSITY': { minContentRatio: 0.055, maxImbalance: 7, cell: 40, candidateCode: 'V05' },
  'SC-ALIGN': { minSegments: 12, clusterGap: 10, maxSingletonRatio: 0.65, candidateCode: 'V09' },
  'SC-FOCAL': { cell: 40, minCenterRatio: 0.35, maxCenterDensity: 0.18, heroSpread: 10, heroBrightDelta: 30, candidateCode: 'V10' },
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
  const sat = new Float32Array(width * height)
  let sum = 0
  for (let i = 0, p = 0; i < lum.length; i += 1, p += 4) {
    const r = data[p]
    const g = data[p + 1]
    const b = data[p + 2]
    const v = 0.299 * r + 0.587 * g + 0.114 * b
    lum[i] = v
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    sat[i] = max > 0 ? (max - min) / max : 0
    sum += v
  }
  const mean = sum / Math.max(1, lum.length)
  // 暗色主题文字亮于底色；浅色主题反过来
  return { lum, sat, light: mean > 128 }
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

function probeContrast(lum, width, bands, light, ignoreMask = null, sat = null) {
  const out = []
  for (const [y0, y1] of bands) {
    const textVals = []
    const bgVals = []
    for (let y = y0; y <= y1; y += 1) {
      const row = y * width
      for (let x = 0; x < width; x += 1) {
        if (ignoreMask && ignoreMask[row + x]) continue
        const v = lum[row + x]
        if (light) {
          if (v < 120) textVals.push(v)
          else if (v > 200) bgVals.push(v)
        }
        else {
          // 高饱和亮色属于图表/地图图形而非文字，不计入文字亮度，避免大面积彩色主视觉误报低对比
          if (v > 140) {
            if (!sat || sat[row + x] <= 0.35) textVals.push(v)
          }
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
  const [y0, y1] = bands[bands.length - 1]
  // 整块深色图片/背景被误识别成一条超高的「文字带」时，不做裁切判断
  if (y1 - y0 + 1 > Math.max(80, height * 0.5)) {
    return { detected: false, lastBand: [y0, y1], bottomGap: height - y1, borderNearBelow: null, candidateCode: null, skipped: true, note: '末行检测到整块高对比区域（可能是图片/深色面板），按图复核即可。' }
  }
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

function probeNoContainer(lum, width, height, bands, light, thresholds = {}) {
  const minDiff = thresholds?.minDiff ?? 20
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
  // 大屏有全屏地图时，地图底色可能成为全局众数；优先用低方差平坦区域估计面板底色
  const flatHist = new Array(256).fill(0)
  let flatTotal = 0
  const cell = 20
  for (let cy = 0; cy + cell <= height; cy += cell) {
    for (let cx = 0; cx + cell <= width; cx += cell) {
      let sum = 0
      let sum2 = 0
      for (let dy = 0; dy < cell; dy += 1) {
        const row = (cy + dy) * width + cx
        for (let dx = 0; dx < cell; dx += 1) {
          const v = lum[row + dx]
          sum += v
          sum2 += v * v
        }
      }
      const mean = sum / (cell * cell)
      const std = Math.sqrt(Math.max(0, sum2 / (cell * cell) - mean * mean))
      if (std >= 5.5) continue
      const v = Math.round(mean)
      if (v >= loBound && v < hiBound) {
        flatHist[v] += 1
        flatTotal += 1
      }
    }
  }
  if (flatTotal >= 80) {
    let flatBg = loBound
    for (let v = loBound; v < hiBound; v += 1) {
      if (flatHist[v] > flatHist[flatBg]) flatBg = v
    }
    if (flatHist[flatBg] >= 40) panelBg = flatBg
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
    if (gap >= minDiff) {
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

/**
 * 空白治理：找出面板/画布内大块低方差留白区域，给出面积占比。
 * 与 SC-BLANK-PANEL 的区别：不要求整块面板空白，专门提示局部大片空白。
 */
function probeWhitespace(lum, width, height, light, thresholds = {}) {
  const cell = 20
  const minW = thresholds?.minWidth ?? 260
  const minH = thresholds?.minHeight ?? 110
  const gw = Math.floor(width / cell)
  const gh = Math.floor(height / cell)
  if (gh < 8 || gw < 12) return { detected: false, regions: [], blankRatio: 0, candidateCode: null }
  const flat = new Uint8Array(gw * gh)
  const cellMeans = new Float32Array(gw * gh)
  let contentCells = 0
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
      const std = Math.sqrt(Math.max(0, sum2 / (cell * cell) - mean * mean))
      cellMeans[cy * gw + cx] = mean
      if (std >= 5.5) contentCells += 1
      // 浅色主题画布本身也接近白色：只把更亮的纯白面板区域当留白，排除页面底色
      const inBand = light ? (mean > 247 && mean < 254.5) : (mean > 24 && mean < 62)
      flat[cy * gw + cx] = std < 2.0 && inBand ? 1 : 0
    }
  }
  const heroSpread = thresholds?.heroSpread ?? 8
  const heroCenterCover = thresholds?.heroCenterCover ?? 0.55
  const maxHeroRegions = thresholds?.maxHeroRegions ?? 1
  const minContentAround = thresholds?.minContentAround ?? 0.05
  const contentRatio = contentCells / Math.max(1, gw * gh)
  const seen = new Uint8Array(gw * gh)
  const regions = []
  let flatCount = 0
  for (let i = 0; i < flat.length; i += 1) if (flat[i]) flatCount += 1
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
    let meanMin = Infinity
    let meanMax = -Infinity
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
      const m = cellMeans[cur]
      if (m < meanMin) meanMin = m
      if (m > meanMax) meanMax = m
      const nexts = []
      if (cy > 0) nexts.push(cur - gw)
      if (cy < gh - 1) nexts.push(cur + gw)
      if (cx > 0) nexts.push(cur - 1)
      if (cx < gw - 1) nexts.push(cur + 1)
      for (const next of nexts) {
        if (flat[next] && !seen[next]) { seen[next] = 1; queue.push(next) }
      }
    }
    const bw = (maxX - minX + 1) * cell
    const bh = (maxY - minY + 1) * cell
    if (bw >= minW && bh >= minH && cells >= 80) {
      const area = bw * bh
      const x0 = minX * cell
      const y0 = minY * cell
      const ox = Math.max(0, Math.min(x0 + bw, width * 0.75) - Math.max(x0, width * 0.25))
      const oy = Math.max(0, Math.min(y0 + bh, height * 0.82) - Math.max(y0, height * 0.18))
      const centerCover = (ox * oy) / Math.max(1, area)
      const spread = Math.round((meanMax - meanMin) * 10) / 10
      regions.push({
        bbox: [x0, y0, bw, bh],
        cells,
        areaRatio: Math.round((area / (width * height)) * 1000) / 1000,
        spread,
        centerCover: Math.round(centerCover * 100) / 100,
        kind: spread >= heroSpread ? 'gradient' : 'flat',
      })
    }
  }
  regions.sort((a, b) => b.areaRatio - a.areaRatio)
  const significant = regions.filter(region => region.areaRatio >= 0.04)
  // hero 留白：带渐变的 hero 光晕不算空白；单块居中空白 + 四周有内容时视为有意负空间
  const flatSignificant = significant.filter(region => region.kind === 'flat')
  for (const region of significant) {
    if (region.kind === 'gradient') region.role = 'hero-glow'
    else if (flatSignificant.length <= maxHeroRegions
      && region.centerCover >= heroCenterCover
      && contentRatio >= minContentAround) region.role = 'hero-whitespace'
  }
  const defect = significant.filter(region => !region.role)
  const detected = defect.length >= 2 || (defect.length >= 1 && defect[0].areaRatio >= 0.12)
  return {
    detected,
    regions: regions.slice(0, 16),
    heroRegions: significant.filter(region => region.role).length,
    blankRatio: Math.round((flatCount / Math.max(1, gw * gh)) * 1000) / 1000,
    candidateCode: detected ? 'C04' : null,
    severity: '一般',
    needsManualReview: true,
    note: detected
      ? '大面积低方差空白区域（可能是面板内容过少或留白失衡）；结合题图确认是否为有意的负空间设计。'
      : '检测到大块空白，但位于画面中心且带渐变/四周有内容，按有意 hero 留白处理。',
  }
}

/** 内容密度：按 40px 网格统计有效内容占比，并比较四个象限的密度是否严重失衡 */
function probeDensity(lum, width, height, light, thresholds = {}) {
  const cell = thresholds?.cell ?? 40
  const gw = Math.floor(width / cell)
  const gh = Math.floor(height / cell)
  if (gh < 4 || gw < 4) return { detected: false, density: 0, imbalance: 1, quadrants: null, candidateCode: null }
  const active = []
  const quad = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]
  let out = 0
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
      const std = Math.sqrt(Math.max(0, sum2 / (cell * cell) - mean * mean))
      // 纹理/边缘/文字都会抬高局部方差；纯底色 std 很低
      const on = std >= 5.5 ? 1 : 0
      active.push(on)
      if (on) out += 1
      const qi = (cy >= gh / 2 ? 2 : 0) + (cx >= gw / 2 ? 1 : 0)
      quad[qi][0] += on
      quad[qi][1] += 1
    }
  }
  const total = Math.max(1, gw * gh)
  const density = out / total
  const quadDensity = quad.map(([on, cells]) => Math.round((on / Math.max(1, cells)) * 1000) / 1000)
  const maxQ = Math.max(...quadDensity)
  const minQ = Math.min(...quadDensity)
  const imbalance = maxQ / Math.max(0.015, minQ)
  const detected = density < (thresholds?.minContentRatio ?? 0.055)
    || (imbalance > (thresholds?.maxImbalance ?? 7) && maxQ > 0.12)
  return {
    detected,
    density: Math.round(density * 1000) / 1000,
    imbalance: Math.round(imbalance * 100) / 100,
    quadrants: quadDensity,
    candidateCode: detected ? 'V05' : null,
    severity: '一般',
    needsManualReview: true,
    note: '内容密度偏低或四象限密度失衡（可能是大片空白 / 头轻脚重）；结合题图复核。',
  }
}

/** 对齐诊断：按文本行提取可见文本段左缘，统计是否出现大量孤立左缘（参差对齐） */
function probeAlign(lum, width, height, bands, light, thresholds = {}) {
  const gap = thresholds?.clusterGap ?? 10
  const lefts = []
  for (const [y0, y1] of bands) {
    // 每个文字带取中间一行采样，避免同一行字的每一行像素重复计数
    const row = Math.floor((y0 + y1) / 2) * width
    let runStart = -1
    let lastOn = -1
    for (let x = 0; x <= width; x += 1) {
      const v = x < width ? lum[row + x] : -1
      const isText = x < width && (light ? v < 120 : v > 140)
      if (isText) {
        if (runStart < 0 || x - lastOn > 14) {
          if (runStart >= 0) lefts.push(runStart)
          runStart = x
        }
        lastOn = x
      }
    }
    if (runStart >= 0) lefts.push(runStart)
  }
  if (lefts.length < (thresholds?.minSegments ?? 12)) {
    return { detected: false, clusters: [], segments: lefts.length, singletonRatio: 0, candidateCode: null }
  }
  const sorted = lefts.slice().sort((a, b) => a - b)
  const clusters = []
  for (const x of sorted) {
    const last = clusters[clusters.length - 1]
    if (last && x - last.max <= gap) {
      last.max = x
      last.count += 1
      last.sum += x
    }
    else clusters.push({ min: x, max: x, count: 1, sum: x })
  }
  const summarized = clusters
    .map(c => ({ x: Math.round(c.sum / c.count), count: c.count }))
    .sort((a, b) => b.count - a.count)
  const singletons = summarized.filter(c => c.count === 1).length
  const ratio = singletons / Math.max(1, summarized.length)
  const detected = ratio > (thresholds?.maxSingletonRatio ?? 0.65) && summarized.length >= 8
  return {
    detected,
    clusters: summarized.slice(0, 24),
    segments: lefts.length,
    singletonRatio: Math.round(ratio * 100) / 100,
    candidateCode: detected ? 'V09' : null,
    severity: '一般',
    needsManualReview: true,
    note: '文本左缘出现大量孤立对齐点，疑似面板内边距或行首参差；结合题图复核。',
  }
}

/** 视觉焦点诊断：中心区域的内容密度是否明显低于四周（hero 可能空、或者内容全挤在边栏） */
function probeFocal(lum, width, height, thresholds = {}) {
  const cell = thresholds?.cell ?? 40
  const gw = Math.floor(width / cell)
  const gh = Math.floor(height / cell)
  if (gw < 8 || gh < 6) return { detected: false, centerDensity: 0, frameDensity: 0, ratio: 0, candidateCode: null }
  let centerOn = 0
  let centerAll = 0
  let frameOn = 0
  let frameAll = 0
  let centerMin = Infinity
  let centerMax = -Infinity
  const frameMeans = []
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
      const std = Math.sqrt(Math.max(0, sum2 / (cell * cell) - mean * mean))
      const on = std >= 5.5 ? 1 : 0
      const inCenter = cx >= gw * 0.25 && cx < gw * 0.75 && cy >= gh * 0.2 && cy < gh * 0.8
      if (inCenter) {
        centerAll += 1
        centerOn += on
        if (!on) {
          if (mean < centerMin) centerMin = mean
          if (mean > centerMax) centerMax = mean
        }
      }
      else {
        frameAll += 1
        frameOn += on
        frameMeans.push(mean)
      }
    }
  }
  const centerDensity = centerOn / Math.max(1, centerAll)
  const frameDensity = frameOn / Math.max(1, frameAll)
  const ratio = centerDensity / Math.max(0.02, frameDensity)
  const centerSpread = isFinite(centerMin) ? centerMax - centerMin : 0
  const frameMedian = frameMeans.length ? median(frameMeans) : 0
  // hero 信号：中心存在跨尺度的平滑亮度渐变（光晕/主视觉），或局部高亮明显高于边栏底色
  const heroSpread = thresholds?.heroSpread ?? 10
  const heroBrightDelta = thresholds?.heroBrightDelta ?? 30
  const heroSignal = centerSpread >= heroSpread || (centerMax - frameMedian >= heroBrightDelta && centerSpread >= 4)
  const rawDetected = frameDensity >= 0.12 && centerDensity < (thresholds?.maxCenterDensity ?? 0.18) && ratio < (thresholds?.minCenterRatio ?? 0.35)
  const detected = rawDetected && !heroSignal
  return {
    detected,
    suppressedByHero: rawDetected && heroSignal,
    heroSignal,
    centerDensity: Math.round(centerDensity * 1000) / 1000,
    frameDensity: Math.round(frameDensity * 1000) / 1000,
    ratio: Math.round(ratio * 100) / 100,
    centerSpread: Math.round(centerSpread * 10) / 10,
    candidateCode: detected ? 'V10' : null,
    severity: '一般',
    needsManualReview: true,
    note: detected
      ? '中心区域内容密度明显低于四周，主视觉可能偏空或被边栏抢走焦点；结合题图复核。'
      : (rawDetected ? '中心密度偏低，但检测到主视觉渐变/高亮信号，按有意 hero 留白处理。' : '中心区域有足够视觉焦点或整体密度均衡。'),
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

function rectOverlapRatio(bbox, rect) {
  const [x, y, w, h] = bbox || []
  if (!w || !h || !rect) return 0
  const rx = Number(rect.x) || 0
  const ry = Number(rect.y) || 0
  const rw = Number(rect.w ?? rect.width) || 0
  const rh = Number(rect.h ?? rect.height) || 0
  if (rw <= 0 || rh <= 0) return 0
  const ix = Math.max(0, Math.min(x + w, rx + rw) - Math.max(x, rx))
  const iy = Math.max(0, Math.min(y + h, ry + rh) - Math.max(y, ry))
  return (ix * iy) / (w * h)
}

/**
 * 统计组件内容区（跳过标题带与外圈边框）的非平坦单元格占比。
 * 用于区分「整块组件渲染为空」与「有内容的组件里局部平坦」：
 * 前者才是空面板（C03），后者属于留白/稀疏（由 SC-WHITESPACE 诊断）。
 */
function widgetContentRatio(lum, width, height, rect, light, cell = 20) {
  if (!lum || !rect) return { ratio: 0, cells: 0, total: 0 }
  const headerSkip = Math.min(56, (Number(rect.h) || 0) * 0.2)
  const margin = 8
  // 单元格必须完整落在组件内容区内，避免把外部背景/边框混进统计
  const x0 = Math.max(0, Math.ceil((Number(rect.x) + margin) / cell))
  const y0 = Math.max(0, Math.ceil((Number(rect.y) + headerSkip) / cell))
  const x1 = Math.min(Math.floor(width / cell), Math.floor((Number(rect.x) + Number(rect.w) - margin) / cell))
  const y1 = Math.min(Math.floor(height / cell), Math.floor((Number(rect.y) + Number(rect.h) - margin) / cell))
  if (x1 <= x0 || y1 <= y0) return { ratio: 0, cells: 0, total: 0 }
  let content = 0
  let total = 0
  for (let cy = y0; cy < y1; cy += 1) {
    for (let cx = x0; cx < x1; cx += 1) {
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
      const std = Math.sqrt(Math.max(0, sum2 / (cell * cell) - mean * mean))
      total += 1
      const visible = std >= 1.8 || (light ? mean < 185 : mean > 60)
      if (visible) content += 1
    }
  }
  return { ratio: total ? content / total : 0, cells: content, total }
}

/**
 * 按页面布局语境校准探针（传入 layoutRects 时生效）：
 * - SC-BLANK-PANEL：地图/地球/场景/影像等主视觉内部的暗色留白不算空面板；
 *   已有可见内容的组件内部局部平坦区不算空面板（只有整块组件为空才保留）
 * - SC-NO-CONTAINER：位于任意组件卡片内、或头部/页脚设计带的文字不算无容器文字
 */
function calibrateProbeChecks(checks, options = {}, width = 1920, height = 1080, thresholds = PROBE_THRESHOLDS, context = {}) {
  const rects = Array.isArray(options.layoutRects) ? options.layoutRects : []
  if (!rects.length) return { droppedBlank: 0, droppedNoContainer: 0, droppedOverlay: 0, droppedClip: 0 }
  let droppedBlank = 0
  let droppedNoContainer = 0
  let droppedOverlay = 0
  let droppedClip = 0
  const overlay = checks['SC-OVERLAY']
  if (overlay && Array.isArray(overlay.regions)) {
    const t = thresholds['SC-OVERLAY'] || {}
    const kept = overlay.regions.filter(region => {
      const [, , w, h] = region.bbox || []
      const confident = w >= (t.minWidth ?? 0) && h >= (t.minHeight ?? 0)
        && (region.brightFrac ?? 0) >= (t.minBrightFrac ?? 0)
        && (region.diff ?? 0) >= (t.minDiff ?? 0)
      if (!confident) droppedOverlay += 1
      return confident
    })
    if (droppedOverlay) {
      overlay.regions = kept
      overlay.detected = kept.length > 0
      overlay.candidateCode = kept.length ? 'V03' : null
      overlay.calibrated = { dropped: droppedOverlay, reason: '低于高置信阈值（边框线/装饰线）' }
    }
  }
  const clip = checks['SC-CLIP']
  if (clip?.detected && Array.isArray(clip.lastBand)) {
    const footerBand = options.footerBand ?? 48
    if (clip.lastBand[0] >= height - footerBand) {
      droppedClip += 1
      clip.calibrated = { dropped: droppedClip, reason: '末行位于页脚设计带' }
      clip.detected = false
      clip.candidateCode = null
      clip.suppressed = 'footer-band'
    }
  }
  const visualTypes = new Set(['map', 'globe', 'scene', 'image', 'figure', 'hero'])
  const blank = checks['SC-BLANK-PANEL']
  if (blank && Array.isArray(blank.regions)) {
    const blankT = thresholds['SC-BLANK-PANEL'] || {}
    const minContentRatio = blankT.minWidgetContentRatio ?? 0.01
    const minContentCells = blankT.minWidgetContentCells ?? 8
    let droppedVisual = 0
    let droppedPopulated = 0
    const kept = blank.regions.filter(region => {
      if (rects.some(rect => visualTypes.has(rect.type) && rectOverlapRatio(region.bbox, rect) >= 0.5)) {
        droppedBlank += 1
        droppedVisual += 1
        return false
      }
      // 组件内局部平坦区：组件内容区仍有可见内容（不再连通成整块空面板）则不算渲染失败
      if (context.lum) {
        const hit = rects
          .filter(rect => !visualTypes.has(rect.type) && rectOverlapRatio(region.bbox, rect) >= 0.5)
          .sort((a, b) => rectOverlapRatio(region.bbox, b) - rectOverlapRatio(region.bbox, a))[0]
        if (hit) {
          const stats = widgetContentRatio(context.lum, width, height, hit, context.light)
          if (stats.cells >= minContentCells && stats.ratio >= minContentRatio) {
            droppedBlank += 1
            droppedPopulated += 1
            return false
          }
        }
      }
      return true
    })
    blank.regions = kept
    blank.detected = kept.length > 0
    blank.candidateCode = kept.length ? 'C03' : null
    if (droppedBlank) {
      const reasons = []
      if (droppedVisual) reasons.push('落在主视觉区域内（地图/场景/影像等暗色留白）')
      if (droppedPopulated) reasons.push('位于已有内容的组件内部（局部平坦区）')
      blank.calibrated = { dropped: droppedBlank, droppedVisual, droppedPopulated, reason: reasons.join('；') }
    }
  }
  const noContainer = checks['SC-NO-CONTAINER']
  if (noContainer && Array.isArray(noContainer.regions)) {
    const headerBand = options.headerBand ?? 84
    const footerBand = options.footerBand ?? 40
    const kept = noContainer.regions.filter(region => {
      const bbox = region.bbox || []
      const cy = (bbox[1] || 0) + (bbox[3] || 0) / 2
      if (cy < headerBand || cy > height - footerBand) { droppedNoContainer += 1; return false }
      const inWidget = rects.some(rect => rectOverlapRatio(bbox, rect) >= 0.4)
      if (inWidget) { droppedNoContainer += 1; return false }
      return true
    })
    noContainer.regions = kept
    noContainer.detected = kept.length > 0
    noContainer.candidateCode = kept.length ? 'V08' : null
    if (droppedNoContainer) noContainer.calibrated = { dropped: droppedNoContainer, reason: '位于组件容器内或头部/页脚设计带' }
  }
  return { droppedBlank, droppedNoContainer, droppedOverlay, droppedClip }
}

/** 主视觉安全区遮罩：地图/地球/场景等实际绘制区域内的亮色块不应被当成低对比文字 */
function buildVisualMask(options, width, height) {
  const rects = Array.isArray(options.layoutRects) ? options.layoutRects : []
  const visualTypes = new Set(['map', 'globe', 'scene', 'image', 'figure', 'hero'])
  let mask = null
  for (const rect of rects) {
    if (!rect || !visualTypes.has(rect.type)) continue
    const safe = rect.safe
    if (!safe || !(Number(safe.w) > 0) || !(Number(safe.h) > 0)) continue
    const sx = Math.round(Number(rect.x || 0) + Number(safe.x || 0))
    const sy = Math.round(Number(rect.y || 0) + Number(safe.y || 0))
    const sw = Math.round(Number(safe.w))
    const sh = Math.round(Number(safe.h))
    if (sw <= 0 || sh <= 0) continue
    if (!mask) mask = new Uint8Array(width * height)
    const x0 = Math.max(0, sx)
    const y0 = Math.max(0, sy)
    const x1 = Math.min(width, sx + sw)
    const y1 = Math.min(height, sy + sh)
    for (let y = y0; y < y1; y += 1) {
      const row = y * width
      for (let x = x0; x < x1; x += 1) mask[row + x] = 1
    }
  }
  return mask
}

/** 对已解码的图片（decodePng 结果）跑探针 */
export function probeImage(image, options = {}) {
  const { width, height } = image
  const { lum, sat, light } = luminanceOf(image)
  const thresholds = options.thresholds || PROBE_THRESHOLDS
  const bands = findTextBands(lum, width, height, light)
  const visualMask = buildVisualMask(options, width, height)
  const checks = {
    'SC-OVERLAY': probeOverlay(lum, width, height, bands, light),
    'SC-CONTRAST': probeContrast(lum, width, bands, light, visualMask, sat),
    'SC-CLIP': probeClip(lum, width, height, bands, light),
    'SC-BLANK-PANEL': probeBlankPanel(lum, width, height, light, thresholds['SC-BLANK-PANEL']),
    'SC-NO-CONTAINER': probeNoContainer(lum, width, height, bands, light, thresholds['SC-NO-CONTAINER']),
    'SC-WHITESPACE': probeWhitespace(lum, width, height, light, thresholds['SC-WHITESPACE']),
    'SC-DENSITY': probeDensity(lum, width, height, light, thresholds['SC-DENSITY']),
    'SC-ALIGN': probeAlign(lum, width, height, bands, light, thresholds['SC-ALIGN']),
    'SC-FOCAL': probeFocal(lum, width, height, thresholds['SC-FOCAL']),
  }
  const calibration = calibrateProbeChecks(checks, options, width, height, thresholds, { lum, light })
  const candidateCodes = [...new Set(Object.values(checks)
    .flatMap(check => [check.candidateCode, check.secondaryCode])
    .filter(Boolean))].sort()
  const result = {
    input: { size: [width, height], mode: light ? 'light' : 'dark' },
    checks,
    candidateCodes,
    thresholds,
    calibration,
    summary: { detectedChecks: Object.entries(checks).filter(([, value]) => value?.detected).map(([key]) => key), candidateCodes, calibration },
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
