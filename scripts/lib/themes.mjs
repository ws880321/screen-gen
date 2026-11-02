/**
 * 大屏主题预设。
 *
 * 每个主题只描述颜色与字体，具体排版由 scripts/lib/styles.mjs 用 CSS 变量消费。
 * 新增主题时保证 colors 至少 5 个，图表按顺序取色。
 */

const FONT = '"HarmonyOS Sans SC", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif'

function theme(id, label, colors) {
  return { id, label, font: FONT, ...colors }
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
    muted: '#6b86a3',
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
    muted: '#a06b76',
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
    muted: '#8471a6',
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
    muted: '#9c8448',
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
    muted: '#5b93a3',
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
    muted: '#718096',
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
    muted: '#6f82a8',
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
    accent2: '#0ea5e9',
    text: '#0f172a',
    text2: '#475569',
    muted: '#94a3b8',
    colors: ['#2563eb', '#0ea5e9', '#14b8a6', '#f59e0b', '#ef4444', '#8b5cf6'],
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
    return { ...base, ...value, id: value.id || base.id, label: value.label || base.label }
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
    '--font': t.font,
  }
  ;(t.colors || []).forEach((color, i) => {
    vars[`--c${i + 1}`] = color
  })
  return Object.entries(vars).map(([k, v]) => `${k}:${v};`).join('')
}

/** hex / rgb / rgba 统一转成带透明度的 rgba，供图表和边框使用 */
export function withAlpha(color, alpha) {
  if (!color) return `rgba(255,255,255,${alpha})`
  const value = String(color).trim()
  if (value.startsWith('#')) {
    const hex = value.slice(1)
    const full = hex.length === 3 ? hex.split('').map(c => c + c).join('') : hex
    const n = Number.parseInt(full.slice(0, 6), 16)
    const r = (n >> 16) & 255
    const g = (n >> 8) & 255
    const b = n & 255
    return `rgba(${r},${g},${b},${alpha})`
  }
  const m = value.match(/rgba?\(([^)]+)\)/)
  if (m) {
    const [r, g, b] = m[1].split(',').map(v => v.trim())
    return `rgba(${r},${g},${b},${alpha})`
  }
  return value
}
