/**
 * Brand Kit 与可选字体子集（v8）。
 *
 * brandKit 只做「填空式」覆盖：把品牌色、品牌名/Logo、字体栈映射到既有字段，
 * 显式写的 theme / header 字段始终优先，不改变渲染器架构。
 * fonts 支持本地/ data URI 的 @font-face 声明，离线可用；建议只放子集化后的
 * 拉丁/数字 woff2（体积可控），并在 license 字段注明 OFL / MIT 等授权。
 */

import fs from 'node:fs'
import path from 'node:path'

export const FONT = '"HarmonyOS Sans SC", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif'
export const FONT_SERIF = '"Songti SC", "Noto Serif SC", "STSong", "SimSun", serif'
export const FONT_NUM = '"DIN Alternate", "Barlow Condensed", "Roboto Condensed", ui-monospace, monospace'
export const FONT_NUM_EDITORIAL = '"Baskerville", "Iowan Old Style", "Songti SC", "STSong", serif'
export const FONT_NUM_MONO = '"SF Mono", "JetBrains Mono", "Cascadia Mono", ui-monospace, monospace'
export const FONT_DISPLAY = '"DIN Alternate", "Avenir Next Condensed", "Bahnschrift", "HarmonyOS Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'

/** 字体预设：全部走本地字体栈，离线可用；配合 fonts[] 可挂子集文件 */
export const BRAND_FONT_PRESETS = {
  modern: {
    label: '现代无衬线',
    body: FONT,
    heading: FONT_DISPLAY,
    display: FONT_DISPLAY,
    num: FONT_NUM,
  },
  editorial: {
    label: '编辑衬线',
    body: FONT,
    heading: FONT_SERIF,
    display: FONT_SERIF,
    num: FONT_NUM_EDITORIAL,
  },
  industrial: {
    label: '工业窄体',
    body: FONT,
    heading: FONT_DISPLAY,
    display: FONT_DISPLAY,
    num: FONT_NUM_MONO,
  },
  hud: {
    label: 'HUD 等宽数字',
    body: FONT,
    heading: FONT_DISPLAY,
    display: FONT_DISPLAY,
    num: '"JetBrains Mono", "SF Mono", "Cascadia Mono", ui-monospace, monospace',
  },
  humanist: {
    label: '人文无衬线',
    body: '"Inter", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
    heading: '"Inter", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
    display: '"Inter", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
    num: '"IBM Plex Mono", "SF Mono", ui-monospace, monospace',
  },
}

export const BRAND_COLOR_MAP = {
  primary: 'accent',
  secondary: 'accent2',
  accent: 'accent',
  accent2: 'accent2',
  success: 'ok',
  ok: 'ok',
  danger: 'bad',
  bad: 'bad',
  warning: 'warn',
  warn: 'warn',
  background: 'bg',
  surface: 'panel',
  surface2: 'panel2',
  bg: 'bg',
  bg2: 'bg2',
  panel: 'panel',
  panel2: 'panel2',
  border: 'border',
  text: 'text',
  text2: 'text2',
  muted: 'muted',
  grid: 'grid',
  glow: 'glow',
  info: 'info',
  neutral: 'neutral',
}

export const FONT_LICENSE_HINT = 'OFL-1.1 / MIT / Apache-2.0 等开源授权；分发产物时请保留授权文件'

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function cleanCssValue(value) {
  return String(value || '').replace(/[;{}<>\r\n]/g, ' ').trim()
}

function cleanFamily(value) {
  return String(value || '').replace(/["\;{}<>\r\n]/g, '').trim()
}

/**
 * 把 brandKit 映射到现有字段（只填空缺，不覆盖显式配置）。
 * @returns {{applied:boolean, colors:string[], fonts:string[]}}
 */
export function applyBrandKit(spec) {
  const info = { applied: false, colors: [], header: [] }
  const kit = spec?.brandKit
  if (!isPlainObject(kit)) return info
  info.applied = true

  // 品牌色 → theme 字段
  if (isPlainObject(kit.colors)) {
    const mapped = {}
    for (const [key, value] of Object.entries(kit.colors)) {
      if (typeof value !== 'string' || !value.trim()) continue
      const target = BRAND_COLOR_MAP[key]
      if (target && mapped[target] === undefined) mapped[target] = value.trim()
    }
    if (Object.keys(mapped).length) {
      if (spec.theme === undefined || spec.theme === null) spec.theme = {}
      if (typeof spec.theme === 'string') spec.theme = { preset: spec.theme }
      if (isPlainObject(spec.theme)) {
        for (const [key, value] of Object.entries(mapped)) {
          if (spec.theme[key] === undefined) {
            spec.theme[key] = value
            info.colors.push(key)
          }
        }
        if (kit.mode === 'dark' || kit.mode === 'light') {
          if (spec.theme.mode === undefined && spec.theme.preset === undefined) spec.theme.mode = kit.mode
        }
      }
    }
  }

  // 品牌名/Logo → header
  const name = typeof kit.name === 'string' ? kit.name.trim() : ''
  const nameEn = typeof kit.nameEn === 'string' ? kit.nameEn.trim() : ''
  const logo = typeof kit.logo === 'string' ? kit.logo.trim() : ''
  if (name || nameEn || logo) {
    if (!isPlainObject(spec.header)) spec.header = {}
    if (name && spec.header.brand === undefined) { spec.header.brand = name; info.header.push('brand') }
    if (nameEn && spec.header.titleEn === undefined) { spec.header.titleEn = nameEn; info.header.push('titleEn') }
    if (logo && spec.header.logo === undefined) { spec.header.logo = logo }
  }

  return info
}

/** brandKit.font 解析成 CSS 变量片段 */
export function brandKitCssVars(kit) {
  if (!isPlainObject(kit) || !kit.font) return ''
  const font = kit.font
  const vars = {}
  if (typeof font === 'string') {
    const preset = BRAND_FONT_PRESETS[font]
    if (!preset) return ''
    vars['--font'] = cleanCssValue(preset.body)
    vars['--font-body'] = cleanCssValue(preset.body)
    vars['--font-title'] = cleanCssValue(preset.heading)
    vars['--font-panel-title'] = cleanCssValue(preset.heading)
    vars['--font-display'] = cleanCssValue(preset.display)
    vars['--font-num'] = cleanCssValue(preset.num)
  }
  else if (isPlainObject(font)) {
    if (typeof font.body === 'string' && font.body.trim()) {
      vars['--font'] = cleanCssValue(font.body)
      vars['--font-body'] = cleanCssValue(font.body)
    }
    if (typeof font.heading === 'string' && font.heading.trim()) {
      vars['--font-title'] = cleanCssValue(font.heading)
      vars['--font-panel-title'] = cleanCssValue(font.heading)
    }
    if (typeof font.display === 'string' && font.display.trim()) vars['--font-display'] = cleanCssValue(font.display)
    if (typeof font.numeric === 'string' && font.numeric.trim()) vars['--font-num'] = cleanCssValue(font.numeric)
  }
  return Object.entries(vars).map(([k, v]) => `${k}:${v};`).join('')
}

function mimeOfFont(file) {
  const ext = path.extname(file).toLowerCase()
  if (ext === '.woff2') return 'font/woff2'
  if (ext === '.woff') return 'font/woff'
  if (ext === '.otf') return 'font/otf'
  return 'font/ttf'
}

/**
 * 读取 fonts[] 并生成 @font-face CSS；离线自包含：本地文件转 data URI 内联。
 * src 支持 data: URI 或相对路径（相对当前工作目录）；远程 URL 会被跳过。
 */
export function fontFacesCss(fonts, options = {}) {
  if (!Array.isArray(fonts) || !fonts.length) return ''
  const baseDir = options.baseDir || process.cwd()
  const rules = []
  for (const entry of fonts) {
    if (!isPlainObject(entry)) continue
    const family = cleanFamily(entry.family)
    const src = typeof entry.src === 'string' ? entry.src.trim() : ''
    if (!family || !src) continue
    let url = ''
    let mime = 'font/ttf'
    if (/^data:/i.test(src)) {
      url = src
      const match = /^data:([^;,]+)/i.exec(src)
      if (match) mime = match[1].toLowerCase()
    }
    else if (/^https?:/i.test(src)) continue
    else {
      try {
        const file = path.resolve(baseDir, src)
        if (!fs.existsSync(file)) continue
        const data = fs.readFileSync(file)
        mime = mimeOfFont(file)
        url = `data:${mime};base64,${data.toString('base64')}`
      }
      catch { continue }
    }
    const format = mime.endsWith('woff2') ? 'woff2' : mime.endsWith('woff') ? 'woff' : mime.endsWith('otf') ? 'opentype' : 'truetype'
    const weight = entry.weight === undefined ? '400' : cleanCssValue(entry.weight)
    const style = ['normal', 'italic', 'oblique'].includes(entry.style) ? entry.style : 'normal'
    const range = entry.unicodeRange ? `;unicode-range:${cleanCssValue(entry.unicodeRange)}` : ''
    rules.push(`@font-face{font-family:"${family.replace(/"/g, '')}";src:url("${url}") format("${format}");font-weight:${weight};font-style:${style};font-display:swap${range}}`)
  }
  return rules.join('')
}

/** 产物 head 里的字体授权清单 meta（离线溯源） */
export function fontLicenseMeta(fonts) {
  if (!Array.isArray(fonts) || !fonts.length) return ''
  const items = fonts
    .filter(entry => isPlainObject(entry) && entry.family)
    .map(entry => `${cleanFamily(entry.family)}${entry.license ? ` (${cleanCssValue(entry.license)})` : ''}`)
  if (!items.length) return ''
  const content = items.join(', ').replace(/"/g, '&quot;')
  return `<meta name="screen-fonts" content="${content}"/>`
}

export function isKnownBrandFont(value) {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(BRAND_FONT_PRESETS, value)
}
