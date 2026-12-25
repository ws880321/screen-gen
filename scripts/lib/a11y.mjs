/**
 * 主题可访问性检查：WCAG 对比度 + 色觉障碍（CVD）模拟。
 *
 * 只依赖颜色计算，不读写文件，check / render 都可以直接调用。
 * 面板是半透明渐变，这里按最不利的情况（叠在较亮的 bg2 上）取对比度。
 */

const NAMED = {
  black: [0, 0, 0, 1],
  white: [255, 255, 255, 1],
  transparent: [0, 0, 0, 0],
}

/** 解析 #rgb / #rgba / #rrggbb / #rrggbbaa / rgb() / rgba()；失败返回 null */
export function parseColor(value) {
  if (value == null) return null
  if (typeof value === 'object' && Number.isFinite(value.r)) return value
  const text = String(value).trim().toLowerCase()
  if (NAMED[text]) {
    const [r, g, b, a] = NAMED[text]
    return { r, g, b, a }
  }
  if (text.startsWith('#')) {
    const hex = text.slice(1)
    if (![3, 4, 6, 8].includes(hex.length)) return null
    if (!/^[0-9a-f]+$/.test(hex)) return null
    const full = hex.length <= 4 ? hex.split('').map(c => c + c).join('') : hex
    const r = Number.parseInt(full.slice(0, 2), 16)
    const g = Number.parseInt(full.slice(2, 4), 16)
    const b = Number.parseInt(full.slice(4, 6), 16)
    const a = full.length === 8 ? Number.parseInt(full.slice(6, 8), 16) / 255 : 1
    return { r, g, b, a }
  }
  const match = text.match(/^rgba?\(([^)]+)\)$/)
  if (!match) return null
  const parts = match[1].split(/[\s,/]+/).filter(Boolean)
  if (parts.length < 3) return null
  const channel = (v) => {
    const n = Number.parseFloat(v)
    if (!Number.isFinite(n)) return null
    return v.endsWith('%') ? Math.round((n / 100) * 255) : n
  }
  const [r, g, b] = parts.slice(0, 3).map(channel)
  if ([r, g, b].some(n => n == null)) return null
  let a = 1
  if (parts.length > 3) {
    a = Number.parseFloat(parts[3])
    if (!Number.isFinite(a)) return null
    if (parts[3].endsWith('%')) a /= 100
  }
  return { r: clampByte(r), g: clampByte(g), b: clampByte(b), a: clamp01(a) }
}

function clampByte(n) {
  return Math.max(0, Math.min(255, Math.round(n)))
}

function clamp01(n) {
  return Math.max(0, Math.min(1, n))
}

/** 按 alpha 把 fg 叠到 bg 上；bg 视为最终不透明背景 */
export function blend(fg, bg) {
  const f = parseColor(fg)
  const b = parseColor(bg)
  if (!f || !b) return null
  const alpha = f.a + b.a * (1 - f.a)
  if (alpha <= 0) return { r: 0, g: 0, b: 0, a: 0 }
  const mix = channel => (channel(f) * f.a + channel(b) * b.a * (1 - f.a)) / alpha
  return {
    r: Math.round(mix(c => c.r)),
    g: Math.round(mix(c => c.g)),
    b: Math.round(mix(c => c.b)),
    a: clamp01(alpha),
  }
}

function srgbToLinear(channel) {
  const c = channel / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function linearToSrgb(channel) {
  const c = channel <= 0.0031308 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - 0.055
  return clampByte(c * 255)
}

/** WCAG 相对亮度 */
export function luminance(color) {
  const c = parseColor(color)
  if (!c) return null
  return 0.2126 * srgbToLinear(c.r) + 0.7152 * srgbToLinear(c.g) + 0.0722 * srgbToLinear(c.b)
}

/** 背景是否偏亮（相对亮度 > 0.5）；用于给自定义主题挑配套的语义色 */
export function isLightColor(color) {
  const value = luminance(color)
  return value != null && value > 0.5
}

/** WCAG 对比度；fg 会先按 alpha 叠到 bg 上 */
export function contrastRatio(fg, bg) {
  const background = parseColor(bg)
  const foreground = blend(fg, background)
  if (!background || !foreground) return null
  const l1 = luminance(foreground)
  const l2 = luminance(background)
  if (l1 == null || l2 == null) return null
  const [light, dark] = l1 >= l2 ? [l1, l2] : [l2, l1]
  return (light + 0.05) / (dark + 0.05)
}

// Machado et al. 2009，severity 1.0，作用于线性 RGB
const CVD_MATRIX = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.011820, 0.042940, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.303900],
  ],
}

export const CVD_TYPES = Object.keys(CVD_MATRIX)

export const CVD_LABELS = {
  protanopia: '红色盲',
  deuteranopia: '绿色盲',
  tritanopia: '蓝色盲',
}

/** 模拟色觉障碍后的颜色（输入 sRGB，输出 sRGB） */
export function simulateCvd(color, type) {
  const c = parseColor(color)
  const matrix = CVD_MATRIX[type]
  if (!c || !matrix) return null
  const rgb = [c.r, c.g, c.b].map(srgbToLinear)
  const out = matrix.map(row => row[0] * rgb[0] + row[1] * rgb[1] + row[2] * rgb[2])
  return { r: linearToSrgb(out[0]), g: linearToSrgb(out[1]), b: linearToSrgb(out[2]), a: c.a }
}

// sRGB → CIE Lab（D65）
function toLab(color) {
  const c = parseColor(color)
  if (!c) return null
  const [r, g, b] = [c.r, c.g, c.b].map(srgbToLinear)
  const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047
  const y = 0.2126729 * r + 0.7151522 * g + 0.0721750 * b
  const z = (0.0193339 * r + 0.1191920 * g + 0.9503041 * b) / 1.08883
  const f = (t) => {
    const d = 6 / 29
    return t > d ** 3 ? Math.cbrt(t) : t / (3 * d * d) + 4 / 29
  }
  return { l: 116 * f(y) - 16, a: 500 * (f(x) - f(y)), b: 200 * (f(y) - f(z)) }
}

/** CIE76 色差；ΔE 越大越容易区分 */
export function deltaE(colorA, colorB) {
  const a = toLab(colorA)
  const b = toLab(colorB)
  if (!a || !b) return null
  return Math.sqrt((a.l - b.l) ** 2 + (a.a - b.a) ** 2 + (a.b - b.b) ** 2)
}

/** 面板渐变的两端叠在较亮的页面底色上的实际颜色 */
function panelSurfaces(theme) {
  const backdrop = theme.bg2 || theme.bg || '#000000'
  const panel = blend(theme.panel || theme.bg || '#000000', backdrop)
  const panel2 = blend(theme.panel2 || theme.panel || theme.bg || '#000000', backdrop)
  // 嵌套面板：内嵌卡（panel2）实际叠在一级面板（panel）之上，按有效 alpha 合成后再算对比
  const nested = panel ? blend(theme.panel2 || theme.panel || theme.bg || '#000000', panel) : null
  return [
    { name: 'panel', color: panel },
    { name: 'panel2', color: panel2 },
    { name: 'panel2-nested', color: nested },
  ].filter(item => item.color)
}

function worstContrast(color, surfaces) {
  let worst = null
  for (const surface of surfaces) {
    const ratio = contrastRatio(color, surface.color)
    if (ratio == null) continue
    if (!worst || ratio < worst.ratio) worst = { ratio, surface: surface.name }
  }
  return worst
}

const TEXT_FIELDS = [
  { key: 'text', label: '主文字 text', role: '正文' },
  { key: 'text2', label: '次要文字 text2', role: '正文' },
  { key: 'muted', label: '弱化文字 muted', role: '正文' },
  { key: 'accent', label: '强调色 accent', role: '大字号/图形' },
  { key: 'accent2', label: '次强调色 accent2', role: '大字号/图形' },
  { key: 'ok', label: '语义色 ok', role: '正文' },
  { key: 'bad', label: '语义色 bad', role: '正文' },
  { key: 'warn', label: '语义色 warn', role: '正文' },
]

const CVD_CLOSE_DELTA_E = 6
const CVD_INFO_DELTA_E = 15
/** 建议替换色时追求的最小色觉障碍色差（ΔE）与对面板最低对比度 */
export const CVD_SAFE_TARGET_DELTA_E = 8
const CVD_SUGGEST_MIN_CONTRAST = 3

function colorToHex(color) {
  const c = parseColor(color)
  if (!c) return null
  return `#${[c.r, c.g, c.b].map(v => clampByte(v).toString(16).padStart(2, '0')).join('')}`
}

function rgbToHsl(color) {
  const c = parseColor(color)
  if (!c) return null
  const r = c.r / 255
  const g = c.g / 255
  const b = c.b / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  let h = 0
  let s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h /= 6
  }
  return [h * 360, s * 100, l * 100]
}

function hslToColor(h, s, l) {
  const hh = ((h % 360) + 360) % 360 / 60
  const ss = clamp01(s / 100)
  const ll = clamp01(l / 100)
  const c = (1 - Math.abs(2 * ll - 1)) * ss
  const x = c * (1 - Math.abs((hh % 2) - 1))
  const m = ll - c / 2
  let rgb = [0, 0, 0]
  if (hh < 1) rgb = [c, x, 0]
  else if (hh < 2) rgb = [x, c, 0]
  else if (hh < 3) rgb = [0, c, x]
  else if (hh < 4) rgb = [0, x, c]
  else if (hh < 5) rgb = [x, 0, c]
  else rgb = [c, 0, x]
  return { r: clampByte((rgb[0] + m) * 255), g: clampByte((rgb[1] + m) * 255), b: clampByte((rgb[2] + m) * 255), a: 1 }
}

/** 某颜色与一组颜色在三种色觉障碍模拟下的最小色差；others 为空返回 null */
export function cvdMinDeltaE(color, others = []) {
  let min = Infinity
  let worst = null
  for (const type of CVD_TYPES) {
    const a = simulateCvd(color, type)
    for (const other of others) {
      const b = simulateCvd(other, type)
      const d = deltaE(a, b)
      if (d == null) continue
      if (d < min) {
        min = d
        worst = { type, other, deltaE: d }
      }
    }
  }
  return worst ? worst : { type: null, other: null, deltaE: null }
}

const cvdSuggestionCache = new Map()

function candidateColors(baseColor) {
  const base = parseColor(baseColor)
  const hsl = rgbToHsl(baseColor)
  if (!base || !hsl) return []
  const [h, s, l] = hsl
  const seen = new Map()
  const hueOffsets = []
  for (let d = 0; d <= 180; d += 15) {
    hueOffsets.push(d)
    if (d) hueOffsets.push(-d)
  }
  const satOffsets = [0, 15, -15]
  const lightOffsets = [0, 8, -8, 16, -16, 26, -26]
  for (const ho of hueOffsets) {
    for (const so of satOffsets) {
      for (const lo of lightOffsets) {
        const col = hslToColor(h + ho, Math.max(0, Math.min(100, s + so)), Math.max(0, Math.min(100, l + lo)))
        const hex = colorToHex(col)
        if (hex && !seen.has(hex)) seen.set(hex, col)
      }
    }
  }
  return [...seen.entries()]
    .map(([hex, col]) => ({ hex, color: col, shift: deltaE(base, col) }))
    .filter(item => item.shift != null && item.shift >= 2)
    .sort((a, b) => a.shift - b.shift)
}

/**
 * 为单个颜色寻找 CVD-safe 替换色：在色相/饱和度/亮度网格中取
 * 满足 minCvdDeltaE >= targetDeltaE 且对面板对比度 >= minContrast 的最小改动色。
 */
export function suggestCvdSafeColor(color, others = [], options = {}) {
  const target = Number.isFinite(Number(options.targetDeltaE)) ? Number(options.targetDeltaE) : CVD_SAFE_TARGET_DELTA_E
  const minContrast = Number.isFinite(Number(options.minContrast)) ? Number(options.minContrast) : CVD_SUGGEST_MIN_CONTRAST
  const surfaces = Array.isArray(options.surfaces) ? options.surfaces : []
  const otherHexes = others.map(item => colorToHex(item)).filter(Boolean)
  const cacheKey = [colorToHex(color), [...otherHexes].sort().join(','), target, minContrast, surfaces.map(s => colorToHex(s)).join(',')].join('|')
  if (cvdSuggestionCache.has(cacheKey)) return cvdSuggestionCache.get(cacheKey)
  const before = cvdMinDeltaE(color, others)
  const baseCheck = before.deltaE ?? 0
  let best = null
  for (const candidate of candidateColors(color)) {
    if (otherHexes.includes(candidate.hex)) continue
    if (surfaces.length && surfaces.some(surface => (contrastRatio(candidate.color, surface) ?? 0) < minContrast)) continue
    const result = cvdMinDeltaE(candidate.color, others)
    if (result.deltaE == null) continue
    const entry = {
      color: candidate.hex,
      deltaE: result.deltaE,
      type: result.type,
      other: colorToHex(result.other),
      shift: candidate.shift,
    }
    if (result.deltaE >= target) {
      best = entry
      break
    }
    if (!best || result.deltaE > best.deltaE || (result.deltaE === best.deltaE && candidate.shift < best.shift)) best = entry
  }
  const output = best ? { ...best, beforeDeltaE: baseCheck, resolved: best.deltaE >= target } : null
  if (cvdSuggestionCache.size > 5000) cvdSuggestionCache.clear()
  cvdSuggestionCache.set(cacheKey, output)
  return output
}

function surfacesOfTheme(theme) {
  const surfaces = panelSurfaces(theme)
  return surfaces.map(item => item.color)
}

/**
 * 给整套主题/系列色生成 CVD-safe 建议色板（不修改输入）：
 * 按顺序保留靠前的颜色，对与已保留颜色在任一色觉障碍下过近的颜色给出最小改动替换。
 * 返回 { colors, changes, remaining }，remaining 为仍低于目标的颜色下标。
 */
export function suggestCvdSafePalette(themeOrColors, options = {}) {
  const isArray = Array.isArray(themeOrColors)
  const colors = (isArray ? themeOrColors : themeOrColors?.colors || []).map(item => colorToHex(item) || String(item))
  const target = Number.isFinite(Number(options.targetDeltaE)) ? Number(options.targetDeltaE) : CVD_SAFE_TARGET_DELTA_E
  const count = Number.isFinite(Number(options.colorCount)) && Number(options.colorCount) > 0
    ? Math.min(Number(options.colorCount), colors.length)
    : colors.length
  const surfaces = Array.isArray(options.surfaces)
    ? options.surfaces
    : (isArray ? [] : surfacesOfTheme(themeOrColors))
  const next = colors.slice()
  const changes = []
  // 从后往前处理：优先保留排在前面的主色/品牌色，改动靠后的扩展系列色
  for (let i = count - 1; i >= 1; i -= 1) {
    const used = next.slice(0, count)
    const others = used.filter((_, j) => j !== i)
    const check = cvdMinDeltaE(next[i], others)
    if (check.deltaE == null || check.deltaE >= target) continue
    const suggestion = suggestCvdSafeColor(next[i], others, { targetDeltaE: target, surfaces, minContrast: options.minContrast })
    if (!suggestion || !suggestion.resolved) continue
    const from = next[i]
    next[i] = suggestion.color
    changes.push({
      index: i,
      from,
      to: suggestion.color,
      beforeDeltaE: Number(check.deltaE.toFixed(1)),
      afterDeltaE: Number(suggestion.deltaE.toFixed(1)),
      type: check.type,
      other: colorToHex(check.other),
      shift: Number(suggestion.shift.toFixed(1)),
    })
  }
  const remaining = []
  for (let i = 1; i < count; i += 1) {
    const others = next.slice(0, count).filter((_, j) => j !== i)
    const check = cvdMinDeltaE(next[i], others)
    if (check.deltaE != null && check.deltaE < target) remaining.push(i)
  }
  return { colors: next, changes, remaining }
}

/**
 * 检查一个已解析的主题。
 * @returns {{errors:string[],warnings:string[],infos:string[],metrics:object}}
 */
export function checkTheme(theme, options = {}) {
  const errors = []
  const warnings = []
  const infos = []
  const metrics = { contrast: {}, panel: null, palette: [], cvd: [] }
  const surfaces = panelSurfaces(theme)
  if (!surfaces.length) {
    return { errors: ['主题缺少可解析的 bg/panel 颜色'], warnings, infos, metrics }
  }

  // 只检查实际用到的系列色：没上屏的颜色报色盲/对比问题只会制造噪音
  const allColors = theme.colors || []
  const count = Number.isFinite(options.colorCount) && options.colorCount > 0
    ? Math.min(options.colorCount, allColors.length)
    : allColors.length
  const usedColors = allColors.slice(0, count)

  for (const field of TEXT_FIELDS) {
    const value = theme[field.key]
    if (!value) continue
    const worst = worstContrast(value, surfaces)
    if (!worst) continue
    metrics.contrast[field.key] = Number(worst.ratio.toFixed(2))
    const ratio = worst.ratio.toFixed(2)
    const min = field.role === '正文' ? 4.5 : 3
    if (worst.ratio < 3) {
      errors.push(`主题 ${field.label} 与面板对比度 ${ratio}:1，低于 3:1（WCAG AA 大字/图形下限）`)
    }
    else if (worst.ratio < min) {
      warnings.push(`主题 ${field.label} 与面板对比度 ${ratio}:1，低于 ${min}:1（${field.role} WCAG AA 建议值）`)
    }
  }

  const panelRatio = contrastRatio(theme.panel || theme.bg, theme.bg2 || theme.bg)
  if (panelRatio != null) metrics.panel = Number(panelRatio.toFixed(2))

  const palette = (theme.colors || []).map(parseColor).filter(Boolean)
  if (palette.length) {
    if (new Set(palette.map(c => `${c.r},${c.g},${c.b}`)).size !== palette.length) {
      warnings.push('主题 colors 存在重复颜色，图表系列会无法区分')
    }
    // 细线/小色块属于 WCAG 1.4.11 的图形对象，对面板至少 3:1
    for (const color of usedColors) {
      const worst = worstContrast(color, surfaces)
      if (!worst) continue
      metrics.palette.push(Number(worst.ratio.toFixed(2)))
      if (worst.ratio < 3) {
        warnings.push(
          `主题图表色 ${color} 与面板对比度 ${worst.ratio.toFixed(2)}:1，低于 3:1，细线和小色块会看不清`,
        )
      }
    }

    // 三种色觉障碍各取最近色对，只把全局最接近的一对作为提示，避免刷屏
    let global = null
    for (const type of CVD_TYPES) {
      const simulated = usedColors.map(color => simulateCvd(color, type))
      let closest = null
      for (let i = 0; i < simulated.length; i += 1) {
        for (let j = i + 1; j < simulated.length; j += 1) {
          const value = deltaE(simulated[i], simulated[j])
          if (value == null) continue
          if (!closest || value < closest.deltaE) closest = { i, j, deltaE: value }
        }
      }
      if (!closest) continue
      const pair = [usedColors[closest.i], usedColors[closest.j]]
      metrics.cvd.push({ type, pair, deltaE: Number(closest.deltaE.toFixed(1)) })
      if (!global || closest.deltaE < global.deltaE) global = { ...closest, type, pair }
    }
    if (global && global.deltaE < CVD_INFO_DELTA_E) {
      const [a, b] = global.pair
      const detail = global.deltaE < CVD_CLOSE_DELTA_E
        ? '几乎同色，必须用图例/数值/图案区分'
        : '色差偏小，依赖图例区分即可'
      const others = usedColors.filter((_, idx) => idx !== global.j)
      const suggestion = suggestCvdSafeColor(usedColors[global.j], others, { surfaces: surfacesOfTheme(theme), targetDeltaE: CVD_SAFE_TARGET_DELTA_E })
      let hint = ''
      if (suggestion && suggestion.resolved) {
        hint = `；建议将 ${b} 调整为 ${suggestion.color}（ΔE ${global.deltaE.toFixed(1)}→${suggestion.deltaE.toFixed(1)}）`
        metrics.cvdSuggestion = {
          from: b,
          to: suggestion.color,
          type: global.type,
          beforeDeltaE: Number(global.deltaE.toFixed(1)),
          afterDeltaE: Number(suggestion.deltaE.toFixed(1)),
        }
      }
      infos.push(
        `主题图表色 ${a} 与 ${b} 在${CVD_LABELS[global.type]}下${detail}（ΔE ${global.deltaE.toFixed(1)}）${hint}`,
      )
    }

    const bad = parseColor(theme.bad)
    const ok = parseColor(theme.ok)
    if (bad && ok) {
      const green = luminance(ok)
      const red = luminance(bad)
      const lightnessGap = Math.abs(green - red)
      const redGreenGap = deltaE(simulateCvd(ok, 'deuteranopia'), simulateCvd(bad, 'deuteranopia'))
      if (redGreenGap != null && redGreenGap < 12 && lightnessGap < 0.22) {
        infos.push('主题语义色 ok/bad 在红绿色盲下接近，涨跌必须同时用 ▲/▼ 或文字标注')
      }
    }
  }

  return { errors, warnings, infos, metrics }
}
