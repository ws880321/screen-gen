/**
 * Design Token 内核（第一阶段：中性透明度 / 页面底色 / 语义尺度）。
 *
 * 设计原则：
 * - 组件与样式只消费 var(--token)，不直接写颜色/间距/时长字面量；
 * - 中性透明度（white/ink/black alpha）按 alpha×1000 归一为 token 名
 *   （例如 rgba(255,255,255,.035) → --white-035，.1 与 .10 共用 --white-100）；
 * - 主题色（bg/accent/panel 等）仍由主题对象注入，后续阶段并入同一 token 体系；
 * - 本文件只产生 CSS 变量声明，不依赖主题/组件，可被 styles / 未来样式模块共同引用。
 */

/** 基础颜色与非透明度 token（深/浅模式共用；浅色模式差异走 body[data-mode="light"] 覆盖） */
export const BASE_TOKENS = {
  '--white': '#fff',
  '--black': '#000',
  '--page-bg': '#02060e',
  '--page-bg-2': '#071223',
  '--page-bg-light': '#dbe6f3',
  '--ink-900': '#0f172a',
  // 动态透明度 scrim 基色通道（供 rgba(var(--scrim-rgb), alpha) 组合）
  '--scrim-rgb': '3,8,18',
}

/** 中性透明度 token 阶梯 */
export const NEUTRAL_TOKENS = {
  // white: rgba(255,255,255, alpha) 中性透明度阶梯
  '--white-000': 'rgba(255,255,255,0)',
  '--white-012': 'rgba(255,255,255,.012)',
  '--white-015': 'rgba(255,255,255,.015)',
  '--white-018': 'rgba(255,255,255,.018)',
  '--white-020': 'rgba(255,255,255,.02)',
  '--white-022': 'rgba(255,255,255,.022)',
  '--white-030': 'rgba(255,255,255,.03)',
  '--white-035': 'rgba(255,255,255,.035)',
  '--white-040': 'rgba(255,255,255,.04)',
  '--white-045': 'rgba(255,255,255,.045)',
  '--white-050': 'rgba(255,255,255,.05)',
  '--white-055': 'rgba(255,255,255,.055)',
  '--white-060': 'rgba(255,255,255,.06)',
  '--white-070': 'rgba(255,255,255,.07)',
  '--white-075': 'rgba(255,255,255,.075)',
  '--white-080': 'rgba(255,255,255,.08)',
  '--white-090': 'rgba(255,255,255,.09)',
  '--white-100': 'rgba(255,255,255,.1)',
  '--white-120': 'rgba(255,255,255,.12)',
  '--white-140': 'rgba(255,255,255,.14)',
  '--white-160': 'rgba(255,255,255,.16)',
  '--white-180': 'rgba(255,255,255,.18)',
  '--white-220': 'rgba(255,255,255,.22)',
  '--white-240': 'rgba(255,255,255,.24)',
  '--white-320': 'rgba(255,255,255,.32)',
  '--white-350': 'rgba(255,255,255,.35)',
  '--white-500': 'rgba(255,255,255,.5)',
  '--white-550': 'rgba(255,255,255,.55)',
  '--white-600': 'rgba(255,255,255,.6)',
  '--white-680': 'rgba(255,255,255,.68)',
  '--white-700': 'rgba(255,255,255,.7)',
  '--white-740': 'rgba(255,255,255,.74)',
  '--white-750': 'rgba(255,255,255,.75)',
  '--white-780': 'rgba(255,255,255,.78)',
  '--white-840': 'rgba(255,255,255,.84)',
  '--white-850': 'rgba(255,255,255,.85)',
  '--white-860': 'rgba(255,255,255,.86)',
  '--white-900': 'rgba(255,255,255,.9)',
  '--white-920': 'rgba(255,255,255,.92)',
  '--white-950': 'rgba(255,255,255,.95)',
  '--white-960': 'rgba(255,255,255,.96)',
  // ink: rgba(15,23,42, alpha) 中性透明度阶梯
  '--ink-020': 'rgba(15,23,42,.02)',
  '--ink-022': 'rgba(15,23,42,.022)',
  '--ink-030': 'rgba(15,23,42,.03)',
  '--ink-040': 'rgba(15,23,42,.04)',
  '--ink-050': 'rgba(15,23,42,.05)',
  '--ink-060': 'rgba(15,23,42,.06)',
  '--ink-070': 'rgba(15,23,42,.07)',
  '--ink-080': 'rgba(15,23,42,.08)',
  '--ink-090': 'rgba(15,23,42,.09)',
  '--ink-120': 'rgba(15,23,42,.12)',
  '--ink-140': 'rgba(15,23,42,.14)',
  '--ink-160': 'rgba(15,23,42,.16)',
  '--ink-180': 'rgba(15,23,42,.18)',
  '--ink-220': 'rgba(15,23,42,.22)',
  '--ink-280': 'rgba(15,23,42,.28)',
  '--ink-300': 'rgba(15,23,42,.3)',
  '--ink-320': 'rgba(15,23,42,.32)',
  '--ink-340': 'rgba(15,23,42,.34)',
  '--ink-450': 'rgba(15,23,42,.45)',
  '--ink-620': 'rgba(15,23,42,.62)',
  // black: rgba(0,0,0, alpha) 中性透明度阶梯
  '--black-120': 'rgba(0,0,0,.12)',
  '--black-160': 'rgba(0,0,0,.16)',
  '--black-180': 'rgba(0,0,0,.18)',
  '--black-200': 'rgba(0,0,0,.2)',
  '--black-280': 'rgba(0,0,0,.28)',
  '--black-350': 'rgba(0,0,0,.35)',
  '--black-380': 'rgba(0,0,0,.38)',
  '--black-400': 'rgba(0,0,0,.4)',
  '--black-420': 'rgba(0,0,0,.42)',
  '--black-500': 'rgba(0,0,0,.5)',
  '--black-550': 'rgba(0,0,0,.55)',
  '--black-580': 'rgba(0,0,0,.58)',
  '--black-600': 'rgba(0,0,0,.6)',
  '--black-620': 'rgba(0,0,0,.62)',
  '--black-650': 'rgba(0,0,0,.65)',
  '--black-660': 'rgba(0,0,0,.66)',
  '--black-700': 'rgba(0,0,0,.7)',
  '--black-720': 'rgba(0,0,0,.72)',
  '--black-780': 'rgba(0,0,0,.78)',
  '--black-800': 'rgba(0,0,0,.8)',
  '--black-850': 'rgba(0,0,0,.85)',
}

/**
 * 语义尺度 token（设计语言基线）：
 * 8px 空间网格、圆角梯度、字体阶梯与动效时长/缓动。
 * 新组件与新样式必须引用这些 token；旧样式在后续迁移中逐步替换。
 */
export const SCALE_TOKENS = {
  // 空间（8px 基线）
  '--space-1': '4px',
  '--space-2': '8px',
  '--space-3': '12px',
  '--space-4': '16px',
  '--space-5': '24px',
  '--space-6': '32px',
  '--space-7': '48px',
  // 圆角
  '--radius-xs': '4px',
  '--radius-sm': '6px',
  '--radius-md': '8px',
  '--radius-lg': '12px',
  '--radius-xl': '16px',
  '--radius-pill': '999px',
  // 字号阶梯（与既有 11/12/13/15/18px 主屏字号对齐）
  '--text-xs': '11px',
  '--text-sm': '12px',
  '--text-md': '13px',
  '--text-lg': '15px',
  '--text-xl': '18px',
  '--text-2xl': '24px',
  // 动效
  '--duration-fast': '.18s',
  '--duration-normal': '.25s',
  '--duration-slow': '.55s',
  '--ease-standard': 'cubic-bezier(.2,0,.2,1)',
  '--ease-out-expo': 'cubic-bezier(.16,1,.3,1)',
  // 层级
  '--z-base': '0',
  '--z-overlay': '20',
  '--z-popover': '60',
  '--z-toast': '80',
  '--z-badge': '2147483647',
}

/** SURFACE_TOKENS */
export const SURFACE_TOKENS = {
  '--fx-star-dot': 'rgba(165,230,255,.5)',
  '--fx-scan-lines': 'rgba(160,220,255,.022)',
  '--fx-scan-beam': 'rgba(120,215,255,.13)',
  '--panel-inset-glow-08': 'rgba(170,230,255,.08)',
  '--panel-inset-glow-12': 'rgba(170,230,255,.12)',
  '--panel-inset-glow-16': 'rgba(190,240,255,.16)',
  '--panel-inset-glow-04': 'rgba(170,230,255,.04)',
  '--light-hover-glow-16': 'rgba(37,99,235,.16)',
  '--light-title-glow-07': 'rgba(37,99,235,.07)',
  '--overlay-drawer-mask': 'rgba(2,6,14,.58)',
  '--panel-inset-glow-16-2': 'rgba(170,230,255,.16)',
  '--panel-sheen-glow-06': 'rgba(140,220,255,.06)',
  '--panel-sheen-glow-14': 'rgba(140,220,255,.14)',
  '--chip-scrim-dark': 'rgba(6,16,30,.55)',
  '--industrial-accent': '#f5b544',
  '--ui-on-accent-dark': '#04101e',
  '--globe-label-light': '#0c1a2b',
  '--shell-nav-surface': 'rgba(170,230,255,.06)',
  '--overlay-widget-scrim': 'rgba(2,6,15,.55)',
  '--overlay-widget-scrim-2': 'rgba(244,247,252,.62)',
  '--scene-sandbox-light': '#e2e8f0',
}

/** STATUS_TOKENS */
export const STATUS_TOKENS = {
  '--status-good-light': '#059669',
  '--status-bad-light': '#dc2626',
  '--status-warn-light': '#d97706',
  '--flow-state-pending': '#64748b',
}

/** MEDIA_HERO_TOKENS */
export const MEDIA_HERO_TOKENS = {
  '--media-thumb-bg': '#071326',
  '--media-tile-bg': '#06101c',
  '--media-overlay': 'rgba(2,6,16,.42)',
  '--media-thumb-bg-2': '#e6edf6',
  '--media-overlay-2': 'rgba(3,8,18,.28)',
  '--media-overlay-3': 'rgba(3,8,18,.66)',
  '--media-overlay-5': 'rgba(3,8,18,.24)',
  '--media-overlay-6': 'rgba(3,8,18,.22)',
  '--hero-overlay': 'rgba(8,18,32,.86)',
  '--hero-overlay-2': 'rgba(5,11,22,.72)',
  '--hero-overlay-3': '#f4f8ff',
  '--hero-overlay-4': 'rgba(8,18,32,.88)',
  '--hero-overlay-5': 'rgba(6,13,24,.86)',
  '--hero-overlay-6': 'rgba(244,248,255,.72)',
  '--hero-overlay-7': 'rgba(6,13,24,.78)',
  '--hero-overlay-8': 'rgba(244,248,255,.82)',
  '--hero-overlay-9': 'rgba(244,248,255,.76)',
  '--hero-overlay-10': 'rgba(244,248,255,.6)',
}

/** THEME_ART_TOKENS */
export const THEME_ART_TOKENS = {
  '--theme-deep-space-canvas': 'rgba(79,216,255,.18)',
  '--theme-deep-space-canvas-2': 'rgba(155,140,255,.12)',
  '--theme-deep-space-canvas-3': '#02060f',
  '--theme-deep-space-canvas-4': '#07172c',
  '--theme-deep-space-pattern': 'rgba(185,238,255,.45)',
  '--theme-gov-steady-canvas': 'rgba(230,193,90,.14)',
  '--theme-gov-steady-canvas-2': 'rgba(127,178,255,.08)',
  '--theme-gov-steady-canvas-3': '#04081a',
  '--theme-gov-steady-canvas-4': '#0a1834',
  '--theme-gov-steady-title': '#f5e4ae',
  '--theme-gov-steady-title-2': 'rgba(230,193,90,.16)',
  '--theme-light-business-title': '#123055',
  '--theme-light-business-title-2': 'rgba(37,99,235,.08)',
  '--theme-light-business-canvas': 'rgba(37,99,235,.10)',
  '--theme-light-business-canvas-2': '#eef3f9',
  '--theme-light-business-canvas-3': '#f8fbff',
  '--theme-light-business-canvas-4': '#e9f0f8',
  '--theme-light-business-pattern': 'rgba(37,99,235,.055)',
  '--theme-industrial-energy-canvas': 'rgba(245,181,68,.15)',
  '--theme-industrial-energy-canvas-2': '#0b0903',
  '--theme-industrial-energy-canvas-3': '#221708',
  '--theme-industrial-energy-canvas-4': '#090702',
  '--theme-industrial-energy-pattern': 'rgba(245,181,68,.022)',
  '--theme-carbon-green-energy-canvas': 'rgba(61,220,151,.16)',
  '--theme-carbon-green-energy-canvas-2': 'rgba(45,212,191,.10)',
  '--theme-carbon-green-energy-canvas-3': '#03110d',
  '--theme-carbon-green-energy-canvas-4': '#06231b',
  '--theme-carbon-green-energy-pattern': 'rgba(61,220,151,.03)',
  '--theme-red-black-canvas': 'rgba(255,64,82,.20)',
  '--theme-red-black-canvas-2': '#070203',
  '--theme-red-black-canvas-3': '#190508',
  '--theme-red-black-canvas-4': '#050102',
  '--theme-red-black-pattern': 'rgba(255,64,82,.03)',
  '--theme-violet-canvas': 'rgba(183,140,255,.20)',
  '--theme-violet-canvas-2': 'rgba(255,122,217,.12)',
  '--theme-violet-canvas-3': '#080513',
  '--theme-violet-canvas-4': '#14092a',
  '--theme-violet-canvas-5': '#070312',
  '--theme-violet-pattern': 'rgba(255,122,217,.06)',
}

/** HEADER_ART_TOKENS */
export const HEADER_ART_TOKENS = {
  '--header-metal': '#f1d58a',
  '--header-metal-2': '#fff8dc',
  '--header-metal-3': '#b8862f',
  '--header-metal-4': '#fff1c2',
  '--header-twin-overlay': 'rgba(10,18,28,.62)',
  '--header-twin-overlay-2': 'rgba(10,18,28,.34)',
  '--header-twin-overlay-3': 'rgba(10,18,28,.6)',
}

/** MAP_SKIN_TOKENS */
export const MAP_SKIN_TOKENS = {
  '--skin-neon-ground': 'rgba(56,189,248,.30)',
  '--skin-neon-ground-2': 'rgba(125,211,252,.08)',
  '--skin-terrain-ground': 'rgba(134,239,172,.10)',
  '--skin-terrain-ground-2': 'rgba(52,211,153,.26)',
  '--skin-terrain-cloud': 'rgba(220,252,231,.10)',
  '--skin-glass-side': 'rgba(56,189,248,.16)',
  '--skin-glass-ground': 'rgba(56,189,248,.20)',
  '--skin-light-side': 'rgba(59,130,246,.10)',
  '--skin-light-ground': 'rgba(59,130,246,.18)',
  '--skin-light-ground-2': 'rgba(59,130,246,.06)',
  '--skin-paper-side': 'rgba(146,64,14,.12)',
  '--skin-paper-ground': 'rgba(120,53,15,.06)',
  '--skin-paper-ground-2': 'rgba(161,98,7,.16)',
  '--skin-industrial-top': 'rgba(245,181,68,.22)',
  '--skin-industrial-side': 'rgba(245,181,68,.14)',
  '--skin-industrial-ground': 'rgba(245,181,68,.09)',
  '--skin-hologram-top': 'rgba(34,211,238,.16)',
  '--skin-alert-top': 'rgba(255,77,94,.20)',
  '--skin-alert-side': 'rgba(255,77,94,.14)',
  '--skin-alert-ground': 'rgba(255,77,94,.30)',
  '--skin-dots-side': 'rgba(76,111,168,.12)',
  '--skin-dots-ground': 'rgba(91,111,214,.22)',
  '--skin-dots-ground-2': 'rgba(139,124,246,.20)',
  '--skin-dots-cloud': 'rgba(139,124,246,.08)',
  '--skin-dots-cloud-2': 'rgba(91,111,214,.07)',
  '--skin-sandbox-top': 'rgba(95,212,255,.18)',
  '--skin-sandbox-side': 'rgba(95,212,255,.10)',
  '--skin-sandbox-ground': 'rgba(95,212,255,.08)',
  '--skin-sandbox-ground-2': 'rgba(56,189,248,.26)',
  '--skin-neon-grid-top': 'rgba(34,211,238,.18)',
  '--skin-neon-grid-side': 'rgba(168,85,247,.16)',
  '--skin-neon-grid-ground': 'rgba(34,211,238,.14)',
  '--skin-neon-grid-ground-2': 'rgba(168,85,247,.14)',
  '--skin-neon-grid-ground-3': 'rgba(168,85,247,.28)',
}

export const COLOR_TOKENS = { ...BASE_TOKENS, ...NEUTRAL_TOKENS, ...SURFACE_TOKENS, ...STATUS_TOKENS, ...MEDIA_HERO_TOKENS, ...THEME_ART_TOKENS, ...HEADER_ART_TOKENS, ...MAP_SKIN_TOKENS }
export const ALL_TOKENS = { ...BASE_TOKENS, ...NEUTRAL_TOKENS, ...SURFACE_TOKENS, ...STATUS_TOKENS, ...MEDIA_HERO_TOKENS, ...THEME_ART_TOKENS, ...HEADER_ART_TOKENS, ...MAP_SKIN_TOKENS, ...SCALE_TOKENS }

/** 生成注入到 :root 的 token 声明（minifyCss 会进一步压缩） */
export function designTokenCss() {
  const decls = Object.entries(ALL_TOKENS).map(([key, value]) => `${key}:${value}`).join(';')
  return `:root{${decls}}\n`
}

/** 仅生成被给定 CSS 文本实际引用的 token 声明（减少每页内联体积） */
export function tokensCssFor(...cssParts) {
  const text = cssParts.filter(Boolean).join('')
  const used = new Set([...text.matchAll(/var\(--([a-zA-Z0-9_-]+)/g)].map(m => m[1]))
  const entries = Object.entries(ALL_TOKENS).filter(([key]) => used.has(key.slice(2)))
  return `:root{${entries.map(([key, value]) => `${key}:${value}`).join(';')}}`
}

/** alpha 数值 → token 后缀（与 NEUTRAL_TOKENS 命名规则一致） */
export function alphaTokenKey(alpha) {
  const num = Number(alpha)
  if (!Number.isFinite(num)) return null
  return String(Math.round(num * 1000)).padStart(3, '0')
}

/** 给定 rgba(255,255,255,.035) 这类字面量，返回对应 token 变量名；不认识返回 null */
export function literalToToken(literal) {
  const match = String(literal).match(/^rgba\((255,255,255|15,23,42|0,0,0),\s*([0-9.]+)\)$/)
  if (!match) return null
  const prefix = match[1] === '255,255,255' ? 'white' : match[1] === '15,23,42' ? 'ink' : 'black'
  const key = alphaTokenKey(match[2])
  const name = `--${prefix}-${key}`
  return Object.prototype.hasOwnProperty.call(NEUTRAL_TOKENS, name) ? name : null
}

export const RAW_COLOR_BUDGET = 0
export const NEUTRAL_FAMILIES = ['rgba(255,255,255,', 'rgba(15,23,42,', 'rgba(0,0,0,']

/** 审计样式源码中的颜色字面量：返回剩余数量 / 唯一值 / token 引用数 */
export function auditColorLiterals(cssSource) {
  const text = String(cssSource ?? '')
  const all = [...text.matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g)].map(m => m[0]).filter(item => !item.includes('var(') && !item.includes('calc('))
  const neutral = all.filter(item => NEUTRAL_FAMILIES.some(prefix => item.startsWith(prefix)))
  const varRefs = [...text.matchAll(/var\(--[a-z0-9-]+\)/g)].map(m => m[0])
  return {
    rawLiterals: all.length,
    rawUnique: new Set(all).size,
    neutralRaw: neutral.length,
    neutralSamples: [...new Set(neutral)].slice(0, 10),
    varRefs: varRefs.length,
    uniqueVarRefs: new Set(varRefs).size,
    tokenDefinitions: Object.keys(ALL_TOKENS).length,
  }
}
