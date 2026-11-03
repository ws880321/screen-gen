/**
 * 大屏主题预设。
 *
 * 每个主题只描述颜色与字体，具体排版由 scripts/lib/styles.mjs 用 CSS 变量消费。
 * 新增主题时保证 colors 至少 5 个，图表按顺序取色。
 */

import { isLightColor, parseColor } from './a11y.mjs'

const FONT = '"HarmonyOS Sans SC", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif'

// 语义色：涨跌、异常、警告。深色底用亮色，浅色底用压深的同色相。
const DARK_SEMANTICS = { ok: '#34d399', bad: '#f87171', warn: '#fbbf24' }
const LIGHT_SEMANTICS = { ok: '#047857', bad: '#dc2626', warn: '#b45309' }

function theme(id, label, colors) {
  return {
    id,
    label,
    font: FONT,
    ...DARK_SEMANTICS,
    ...colors,
  }
}

export const THEMES = {
  'tech-blue': theme('tech-blue', '科技蓝', {
    bg: '#050a18',
    bg2: '#081a33',
    glow: 'rgba(56, 189, 248, 0.20)',
    grid: 'rgba(56, 189, 248, 0.055)',
    panel: 'rgba(8, 26, 50, 0.74)',
    panel2: 'rgba(9, 31, 60, 0.55)',
    border: 'rgba(56, 189, 248, 0.30)',
    accent: '#38bdf8',
    accent2: '#22d3ee',
    text: '#e8f6ff',
    text2: '#9fb9d4',
    muted: '#7a94b0',
    colors: ['#38bdf8', '#22d3ee', '#6366f1', '#a855f7', '#f59e0b', '#34d399'],
  }),

  'emerald': theme('emerald', '翡翠绿', {
    bg: '#03110d',
    bg2: '#06251d',
    glow: 'rgba(52, 211, 153, 0.20)',
    grid: 'rgba(52, 211, 153, 0.05)',
    panel: 'rgba(6, 33, 26, 0.76)',
    panel2: 'rgba(8, 42, 33, 0.55)',
    border: 'rgba(52, 211, 153, 0.30)',
    accent: '#34d399',
    accent2: '#2dd4bf',
    text: '#e6fff7',
    text2: '#95c9b8',
    muted: '#619c89',
    colors: ['#34d399', '#2dd4bf', '#38bdf8', '#a3e635', '#fbbf24', '#f472b6'],
  }),

  'crimson': theme('crimson', '告警红', {
    bg: '#120306',
    bg2: '#2a0710',
    glow: 'rgba(248, 113, 113, 0.20)',
    grid: 'rgba(248, 113, 113, 0.055)',
    panel: 'rgba(43, 9, 18, 0.76)',
    panel2: 'rgba(58, 12, 24, 0.55)',
    border: 'rgba(248, 113, 113, 0.32)',
    accent: '#f87171',
    accent2: '#fb923c',
    text: '#fff1f2',
    text2: '#d8a3ad',
    muted: '#ad7681',
    colors: ['#f87171', '#fb923c', '#fbbf24', '#f472b6', '#a78bfa', '#38bdf8'],
  }),

  'violet': theme('violet', '星云紫', {
    bg: '#0a0618',
    bg2: '#1b0f3a',
    glow: 'rgba(168, 85, 247, 0.22)',
    grid: 'rgba(168, 85, 247, 0.055)',
    panel: 'rgba(28, 16, 58, 0.76)',
    panel2: 'rgba(38, 22, 78, 0.55)',
    border: 'rgba(168, 85, 247, 0.32)',
    accent: '#a855f7',
    accent2: '#818cf8',
    text: '#f5f0ff',
    text2: '#b9a8d8',
    muted: '#8f7bb3',
    colors: ['#a855f7', '#818cf8', '#22d3ee', '#f472b6', '#fbbf24', '#34d399'],
  }),

  'amber': theme('amber', '琥珀金', {
    bg: '#0d0902',
    bg2: '#241804',
    glow: 'rgba(251, 191, 36, 0.18)',
    grid: 'rgba(251, 191, 36, 0.05)',
    panel: 'rgba(40, 27, 6, 0.76)',
    panel2: 'rgba(55, 38, 9, 0.55)',
    border: 'rgba(251, 191, 36, 0.30)',
    accent: '#fbbf24',
    accent2: '#f59e0b',
    text: '#fff8e6',
    text2: '#d4b877',
    muted: '#a68d4e',
    colors: ['#fbbf24', '#f59e0b', '#f97316', '#84cc16', '#38bdf8', '#f472b6'],
  }),

  'ocean': theme('ocean', '深海青', {
    bg: '#020e14',
    bg2: '#04212e',
    glow: 'rgba(34, 211, 238, 0.20)',
    grid: 'rgba(34, 211, 238, 0.05)',
    panel: 'rgba(5, 34, 46, 0.76)',
    panel2: 'rgba(7, 45, 60, 0.55)',
    border: 'rgba(34, 211, 238, 0.30)',
    accent: '#22d3ee',
    accent2: '#0ea5e9',
    text: '#e6fbff',
    text2: '#8fc4d4',
    muted: '#639aa9',
    colors: ['#22d3ee', '#0ea5e9', '#38bdf8', '#2dd4bf', '#a3e635', '#fbbf24'],
  }),

  'graphite': theme('graphite', '石墨灰', {
    bg: '#0a0c10',
    bg2: '#171c24',
    glow: 'rgba(148, 163, 184, 0.16)',
    grid: 'rgba(148, 163, 184, 0.05)',
    panel: 'rgba(23, 28, 36, 0.80)',
    panel2: 'rgba(31, 38, 48, 0.55)',
    border: 'rgba(148, 163, 184, 0.28)',
    accent: '#94a3b8',
    accent2: '#cbd5e1',
    text: '#f1f5f9',
    text2: '#a8b6c8',
    muted: '#7b8a9f',
    colors: ['#94a3b8', '#38bdf8', '#34d399', '#fbbf24', '#f472b6', '#a78bfa'],
  }),

  'navy-gold': theme('navy-gold', '藏蓝金', {
    bg: '#040b1c',
    bg2: '#0a1b3d',
    glow: 'rgba(212, 175, 55, 0.16)',
    grid: 'rgba(212, 175, 55, 0.045)',
    panel: 'rgba(10, 26, 56, 0.80)',
    panel2: 'rgba(14, 34, 72, 0.55)',
    border: 'rgba(212, 175, 55, 0.30)',
    accent: '#d4af37',
    accent2: '#38bdf8',
    text: '#f4f7ff',
    text2: '#a8b8d8',
    muted: '#788cb4',
    colors: ['#d4af37', '#38bdf8', '#22d3ee', '#f472b6', '#34d399', '#a78bfa'],
  }),

  'light': theme('light', '浅色商务', {
    bg: '#eef3f9',
    bg2: '#ffffff',
    glow: 'rgba(37, 99, 235, 0.10)',
    grid: 'rgba(37, 99, 235, 0.05)',
    panel: 'rgba(255, 255, 255, 0.90)',
    panel2: 'rgba(244, 248, 253, 0.70)',
    border: 'rgba(37, 99, 235, 0.22)',
    accent: '#2563eb',
    accent2: '#0369a1',
    text: '#0f172a',
    text2: '#475569',
    muted: '#64748b',
    // 浅底上的语义色需要更深，才能达到 4.5:1
    ok: '#047857',
    bad: '#dc2626',
    warn: '#b45309',
    // 图表系列色同样要压深，否则白底上的细线/小色块看不清
    colors: ['#2563eb', '#0369a1', '#0f766e', '#b45309', '#dc2626', '#6d28d9'],
  }),
}

export const THEME_IDS = Object.keys(THEMES)

export function resolveTheme(value) {
  if (!value) return THEMES['tech-blue']
  if (typeof value === 'string') {
    const preset = THEMES[value]
    if (!preset) throw new Error(`未知主题 "${value}"，可选：${THEME_IDS.join(', ')}`)
    return preset
  }
  if (typeof value === 'object') {
    const base = THEMES[value.preset] || THEMES['tech-blue']
    const resolved = { ...base, ...value, id: value.id || base.id, label: value.label || base.label }
    // 只改背景、没写语义色时，继承来的默认色可能和新底色不匹配
    //（深底的亮绿/红/黄放到白底只有 1.5–2.6:1），按最终底色重新挑一组
    const defaults = isLightColor(resolved.bg || resolved.bg2) ? LIGHT_SEMANTICS : DARK_SEMANTICS
    for (const key of Object.keys(DARK_SEMANTICS)) {
      if (!(key in value)) resolved[key] = defaults[key]
    }
    return resolved
  }
  throw new Error('theme 必须是主题 id 或对象')
}

export function themeCssVars(t) {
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
    '--font': t.font,
  }
  ;(t.colors || []).forEach((color, i) => {
    vars[`--c${i + 1}`] = color
  })
  return Object.entries(vars).map(([k, v]) => `${k}:${v};`).join('')
}

/** hex / rgb / rgba / 具名色统一转成带透明度的 rgba，供图表和边框使用 */
export function withAlpha(color, alpha) {
  if (!color) return `rgba(255,255,255,${alpha})`
  const parsed = parseColor(color)
  if (!parsed) return color
  return `rgba(${parsed.r},${parsed.g},${parsed.b},${alpha})`
}
