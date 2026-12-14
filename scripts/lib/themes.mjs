/**
 * 大屏主题预设（skill 自持，与平台解耦）。
 *
 * 5 套调色板，每套只描述颜色与字体，具体排版由 scripts/lib/styles.mjs
 * 消费 CSS 变量。旧主题 id 作为别名解析，产物一律写新 id。
 */

import { isLightColor, parseColor } from './a11y.mjs'

const FONT = '"HarmonyOS Sans SC", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif'

/** 标题用宋体，和正文黑体拉开层次；系统缺字时按序回退 */
export const FONT_SERIF = '"Songti SC", "Noto Serif SC", "STSong", "SimSun", serif'
/** 数字用窄体等宽，指标行更紧凑、对齐更稳 */
export const FONT_NUM = '"DIN Alternate", "Barlow Condensed", "Roboto Condensed", ui-monospace, monospace'
/** 展示字体：拉丁用窄体，中文回落到系统黑体；离线可用，不依赖网络字体 */
export const FONT_DISPLAY = '"DIN Alternate", "Avenir Next Condensed", "Bahnschrift", "HarmonyOS Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'

/** 每套主题的艺术指导：圆角、模糊、标题字体、面板装饰强度，而不是只换色 */
export const THEME_ART = {
  'deep-space': { art: 'space', radius: 10, blur: 16, titleFont: 'display', titleSize: 42, titleSpacing: 5, panelSheen: .14, panelGlow: .22, kpiSize: 40 },
  'deep-sea-cyan': { art: 'ocean', radius: 8, blur: 14, titleFont: 'display', titleSize: 42, titleSpacing: 5, panelSheen: .12, panelGlow: .20, kpiSize: 40 },
  'gov-steady': { art: 'paper', radius: 4, blur: 5, titleFont: 'serif', titleSize: 40, titleSpacing: 7, panelSheen: .06, panelGlow: .15, kpiSize: 38 },
  'light-business': { art: 'print', radius: 8, blur: 3, titleFont: 'serif', titleSize: 40, titleSpacing: 6, panelSheen: .05, panelGlow: .10, kpiSize: 38 },
  'industrial-energy': { art: 'industrial', radius: 6, blur: 10, titleFont: 'display', titleSize: 42, titleSpacing: 4, panelSheen: .10, panelGlow: .18, kpiSize: 40 },
  'carbon-green-energy': { art: 'organic', radius: 16, blur: 14, titleFont: 'display', titleSize: 42, titleSpacing: 4, panelSheen: .10, panelGlow: .18, kpiSize: 40 },
  'red-black': { art: 'emergency', radius: 2, blur: 8, titleFont: 'display', titleSize: 42, titleSpacing: 4, panelSheen: .12, panelGlow: .20, kpiSize: 40 },
  'violet': { art: 'violet', radius: 14, blur: 18, titleFont: 'display', titleSize: 42, titleSpacing: 5, panelSheen: .14, panelGlow: .22, kpiSize: 40 },
  'graphite-green': { art: 'minimal', radius: 2, blur: 4, titleFont: 'display', titleSize: 40, titleSpacing: 4, panelSheen: .04, panelGlow: .10, kpiSize: 40 },
  'deep-blue-gold': { art: 'banner', radius: 6, blur: 12, titleFont: 'display', titleSize: 42, titleSpacing: 6, panelSheen: .10, panelGlow: .18, kpiSize: 40 },
}

// 语义色：涨跌、异常、警告。深色底用亮色，浅色底用压深的同色相。
const DARK_SEMANTICS = { ok: '#34e5b0', bad: '#ff7a86', warn: '#ffc14d' }
const LIGHT_SEMANTICS = { ok: '#047857', bad: '#dc2626', warn: '#b45309' }

function pack(id, label, mode, colors) {
  return {
    id,
    label,
    mode,
    font: FONT,
    ...(mode === 'light' ? LIGHT_SEMANTICS : DARK_SEMANTICS),
    ...colors,
  }
}

export const THEMES = {
  'deep-space': pack('deep-space', '深空科技', 'dark', {
    bg: '#02060f',
    bg2: '#0a1c3a',
    glow: 'rgba(79, 216, 255, 0.20)',
    grid: 'rgba(79, 216, 255, 0.05)',
    panel: 'rgba(10, 29, 56, 0.72)',
    panel2: 'rgba(5, 13, 28, 0.58)',
    border: 'rgba(110, 190, 255, 0.22)',
    accent: '#4fd8ff',
    accent2: '#9b8cff',
    text: '#eaf3ff',
    text2: '#93aecb',
    muted: '#7b99bb',
    colors: ['#4fd8ff', '#9b8cff', '#3cf2c8', '#ffb45c', '#7aa2ff', '#ff7a9c'],
  }),

  'deep-sea-cyan': pack('deep-sea-cyan', '深海青', 'dark', {
    bg: '#020b1a',
    bg2: '#052346',
    glow: 'rgba(0, 174, 255, 0.22)',
    grid: 'rgba(0, 246, 255, 0.05)',
    panel: 'rgba(4, 28, 56, 0.78)',
    panel2: 'rgba(2, 16, 36, 0.62)',
    border: 'rgba(0, 174, 255, 0.26)',
    accent: '#00aeff',
    accent2: '#00f6ff',
    ok: '#00db8d',
    warn: '#ffbb00',
    bad: '#ff7676',
    text: '#e8f7ff',
    text2: '#8fb8d9',
    muted: '#6e91b3',
    colors: ['#00aeff', '#00f6ff', '#00db8d', '#ffbb00', '#ff7676', '#5c8cff'],
  }),

  'gov-steady': pack('gov-steady', '政务稳重', 'dark', {
    bg: '#04081a',
    bg2: '#0b1a3a',
    glow: 'rgba(230, 193, 90, 0.16)',
    grid: 'rgba(230, 193, 90, 0.045)',
    panel: 'rgba(11, 26, 58, 0.78)',
    panel2: 'rgba(14, 34, 72, 0.58)',
    border: 'rgba(230, 193, 90, 0.26)',
    accent: '#e6c15a',
    accent2: '#7fb2ff',
    text: '#f3f6ff',
    text2: '#b6c4dd',
    muted: '#8498bb',
    colors: ['#e6c15a', '#7fb2ff', '#5fd0c0', '#f0a35e', '#d98aa8', '#9b8cff'],
  }),

  'light-business': pack('light-business', '浅色商务', 'light', {
    bg: '#eef3f9',
    bg2: '#ffffff',
    glow: 'rgba(37, 99, 235, 0.10)',
    grid: 'rgba(37, 99, 235, 0.05)',
    panel: 'rgba(255, 255, 255, 0.92)',
    panel2: 'rgba(244, 248, 253, 0.75)',
    border: 'rgba(37, 99, 235, 0.20)',
    accent: '#2563eb',
    accent2: '#0369a1',
    text: '#0f172a',
    text2: '#475569',
    muted: '#64748b',
    colors: ['#2563eb', '#0369a1', '#0f766e', '#b45309', '#dc2626', '#6d28d9'],
  }),

  'industrial-energy': pack('industrial-energy', '工业能源', 'dark', {
    bg: '#0b0903',
    bg2: '#241a08',
    glow: 'rgba(245, 181, 68, 0.18)',
    grid: 'rgba(245, 181, 68, 0.045)',
    panel: 'rgba(40, 28, 8, 0.78)',
    panel2: 'rgba(55, 38, 10, 0.58)',
    border: 'rgba(245, 181, 68, 0.26)',
    accent: '#f5b544',
    accent2: '#c08a2e',
    text: '#fff6e5',
    text2: '#d0b483',
    muted: '#a38a5c',
    colors: ['#f5b544', '#ff9f43', '#7bd389', '#4fd8ff', '#f472b6', '#c09bff'],
  }),

  'carbon-green-energy': pack('carbon-green-energy', '低碳能源绿', 'dark', {
    bg: '#03110d',
    bg2: '#06251d',
    glow: 'rgba(61, 220, 151, 0.20)',
    grid: 'rgba(61, 220, 151, 0.05)',
    panel: 'rgba(6, 33, 26, 0.76)',
    panel2: 'rgba(8, 42, 33, 0.56)',
    border: 'rgba(61, 220, 151, 0.24)',
    accent: '#3ddc97',
    accent2: '#2dd4bf',
    text: '#e6fff7',
    text2: '#95c9b8',
    muted: '#619c89',
    colors: ['#3ddc97', '#2dd4bf', '#4fd8ff', '#a3e635', '#ffc14d', '#ff7a9c'],
  }),

  'red-black': pack('red-black', '红黑应急', 'dark', {
    bg: '#070203',
    bg2: '#1a0508',
    glow: 'rgba(255, 64, 82, 0.20)',
    grid: 'rgba(255, 64, 82, 0.05)',
    panel: 'rgba(28, 7, 11, 0.78)',
    panel2: 'rgba(44, 11, 16, 0.56)',
    border: 'rgba(255, 92, 108, 0.26)',
    accent: '#ff4d5e',
    accent2: '#ffb347',
    text: '#ffeef0',
    text2: '#e0b3ba',
    muted: '#c98f98',
    colors: ['#ff4d5e', '#ffb347', '#ff8fa3', '#f5d76e', '#ff7a45', '#ffd8dd'],
  }),

  'violet': pack('violet', '紫曜科技', 'dark', {
    bg: '#080513',
    bg2: '#150a2e',
    glow: 'rgba(168, 108, 255, 0.20)',
    grid: 'rgba(168, 108, 255, 0.05)',
    panel: 'rgba(24, 12, 48, 0.78)',
    panel2: 'rgba(38, 18, 72, 0.56)',
    border: 'rgba(176, 132, 255, 0.26)',
    accent: '#b78cff',
    accent2: '#ff7ad9',
    text: '#f4eeff',
    text2: '#c9b8e8',
    muted: '#a793c9',
    colors: ['#b78cff', '#ff7ad9', '#6ee7ff', '#ffd479', '#ff9f6e', '#8ef0a0'],
  }),

  'graphite-green': pack('graphite-green', '石墨灰绿', 'dark', {
    bg: '#070a09',
    bg2: '#101613',
    glow: 'rgba(0, 255, 153, 0.14)',
    grid: 'rgba(0, 255, 153, 0.04)',
    panel: 'rgba(14, 20, 17, 0.82)',
    panel2: 'rgba(20, 28, 24, 0.66)',
    border: 'rgba(0, 255, 153, 0.18)',
    accent: '#00ff99',
    accent2: '#00bbff',
    text: '#e8f2ec',
    text2: '#9fb5a9',
    muted: '#6f887b',
    colors: ['#00ff99', '#00bbff', '#ff8800', '#a4aab4', '#ffffff', '#5ee0b0'],
  }),

  'deep-blue-gold': pack('deep-blue-gold', '深蓝鎏金', 'dark', {
    bg: '#030b18',
    bg2: '#0a1d38',
    glow: 'rgba(230, 193, 90, 0.18)',
    grid: 'rgba(230, 193, 90, 0.045)',
    panel: 'rgba(7, 24, 46, 0.78)',
    panel2: 'rgba(11, 34, 62, 0.6)',
    border: 'rgba(230, 193, 90, 0.28)',
    accent: '#e6c15a',
    accent2: '#4fd8ff',
    text: '#f3f8ff',
    text2: '#a9c2dd',
    muted: '#7492b3',
    colors: ['#e6c15a', '#4fd8ff', '#3cf2c8', '#ff9f43', '#9b8cff', '#ff7a9c'],
  }),
}

/** 旧 id → 新 id。只解析，不产出。 */
export const THEME_ALIASES = {
  'tech-blue': 'deep-space',
  'ocean': 'deep-space',
  'crimson': 'deep-space',
  'navy-gold': 'gov-steady',
  'light': 'light-business',
  'amber': 'industrial-energy',
  'graphite': 'industrial-energy',
  'emerald': 'carbon-green-energy',
}

/** 面板视觉语言：classic 保持圆角玻璃面板，hud 切到切角铭牌/括号角/刻度轨 */
export const CHROME_MODES = ['classic', 'hud']

/** 产物可写的主题 id（新 id） */
export const THEME_IDS = Object.keys(THEMES)

/** schema / 校验接受的 id 集合（新 id + 旧别名） */
export const THEME_ID_ALIASES = [...THEME_IDS, ...Object.keys(THEME_ALIASES)]

function presetFor(value) {
  if (THEMES[value]) return THEMES[value]
  const canonical = THEME_ALIASES[value]
  return canonical ? THEMES[canonical] : null
}

export function isKnownTheme(value) {
  return typeof value === 'string' && !!presetFor(value)
}

export function isLightTheme(theme) {
  return theme?.mode === 'light'
}

export function resolveTheme(value) {
  if (!value) return { ...THEMES['deep-space'], chrome: 'classic' }
  if (typeof value === 'string') {
    const preset = presetFor(value)
    if (!preset) throw new Error(`未知主题 "${value}"，可选：${THEME_ID_ALIASES.join(', ')}`)
    return { ...preset, chrome: 'classic' }
  }
  if (typeof value === 'object') {
    const base = presetFor(value.preset) || THEMES['deep-space']
    // 未显式指定 preset/mode 时，按 bg 亮度推断深浅，避免自定义浅底套上深色语义色
    const inferred = !value.preset && !value.mode && value.bg ? (isLightColor(value.bg) ? 'light' : 'dark') : null
    const mode = value.mode === 'light' || value.mode === 'dark' ? value.mode : (inferred || base.mode)
    const chrome = CHROME_MODES.includes(value.chrome) ? value.chrome : 'classic'
    const resolved = { ...base, ...value, id: value.id || base.id, label: value.label || base.label, mode, chrome }
    // 只改背景、没写语义色时，继承来的默认色可能和新底色不匹配
    const defaults = mode === 'light' ? LIGHT_SEMANTICS : DARK_SEMANTICS
    for (const key of Object.keys(DARK_SEMANTICS)) {
      if (!(key in value)) resolved[key] = defaults[key]
    }
    return resolved
  }
  throw new Error('theme 必须是主题 id 或对象')
}

export function themeCssVars(t) {
  const light = t.mode === 'light'
  const art = THEME_ART[t.id] || THEME_ART['deep-space']
  const vars = {
    '--bg': t.bg,
    '--bg-2': t.bg2,
    '--glow': t.glow,
    '--grid': t.grid,
    '--panel': t.panel,
    '--panel-2': t.panel2,
    '--border': t.border,
    '--accent': t.accent,
    '--accent-2': t.accent2,
    '--text': t.text,
    '--text-2': t.text2,
    '--muted': t.muted,
    '--ok': t.ok || DARK_SEMANTICS.ok,
    '--bad': t.bad || DARK_SEMANTICS.bad,
    '--warn': t.warn || DARK_SEMANTICS.warn,
    '--bad-soft': withAlpha(t.bad || DARK_SEMANTICS.bad, 0.08),
    '--bad-glow': withAlpha(t.bad || DARK_SEMANTICS.bad, 0.7),
    // 强调色渐变上的文字色：亮强调色配深字，深强调色配白字
    '--on-accent': onAccentColor(t.accent),
    '--font': t.font,
    '--font-serif': FONT_SERIF,
    '--font-num': FONT_NUM,
    '--font-display': FONT_DISPLAY,
    '--font-title': art.titleFont === 'serif' ? FONT_SERIF : FONT_DISPLAY,
    '--panel-radius': `${art.radius}px`,
    '--panel-blur': `${art.blur}px`,
    '--panel-sheen': art.panelSheen,
    '--panel-glow-opacity': art.panelGlow,
    '--title-size': `${art.titleSize}px`,
    '--title-spacing': `${art.titleSpacing}px`,
    '--kpi-value-size': `${art.kpiSize}px`,
    '--art-id': art.art,
    // 焦点环统一用金色；浅底换成压深的同色相，保证可见
    '--focus': light ? '#8a5a00' : '#f5cf6b',
  }
  ;(t.colors || []).forEach((color, i) => {
    vars[`--c${i + 1}`] = color
  })
  return Object.entries(vars).map(([k, v]) => `${k}:${v};`).join('')
}

/** 强调色上的可读文字色，供 CSS 变量与图表内标签共用 */
export function onAccentColor(color) {
  return isLightColor(color) ? '#06131f' : '#ffffff'
}

/** 按比例混合两色（t=0 取 a，t=1 取 b），用于浅色主题从主色派生色阶 */
export function mixColor(a, b, t) {
  const ca = parseColor(a)
  const cb = parseColor(b)
  if (!ca || !cb) return a
  const mix = key => Math.round(ca[key] + (cb[key] - ca[key]) * t)
  const alpha = Math.round((ca.a + (cb.a - ca.a) * t) * 1000) / 1000
  const rgb = `${mix('r')},${mix('g')},${mix('b')}`
  return alpha >= 1 ? `rgb(${rgb})` : `rgba(${rgb},${alpha})`
}

/** hex / rgb / rgba / 具名色统一转成带透明度的 rgba，供图表和边框使用 */
export function withAlpha(color, alpha) {
  if (!color) return `rgba(255,255,255,${alpha})`
  const parsed = parseColor(color)
  if (!parsed) return color
  return `rgba(${parsed.r},${parsed.g},${parsed.b},${alpha})`
}
