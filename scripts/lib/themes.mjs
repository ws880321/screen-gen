/**
 * 大屏主题预设（skill 自持，与平台解耦）。
 *
 * 5 套调色板，每套只描述颜色与字体，具体排版由 scripts/lib/styles.mjs
 * 消费 CSS 变量。旧主题 id 作为别名解析，产物一律写新 id。
 */

import { blend, isLightColor, parseColor } from './a11y.mjs'

const FONT = '"HarmonyOS Sans SC", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif'

/** 标题用宋体，和正文黑体拉开层次；系统缺字时按序回退 */
export const FONT_SERIF = '"Songti SC", "Noto Serif SC", "STSong", "SimSun", serif'
/** 数字用窄体等宽，指标行更紧凑、对齐更稳 */
export const FONT_NUM = '"DIN Alternate", "Barlow Condensed", "Roboto Condensed", ui-monospace, monospace'
/** 编辑/纸感主题的衬线数字：与宋体标题成套，适合汇报、文化、政务类大屏 */
export const FONT_NUM_EDITORIAL = '"Baskerville", "Iowan Old Style", "Songti SC", "STSong", serif'
/** 极简主题的等宽数字：机械感更强 */
export const FONT_NUM_MONO = '"SF Mono", "JetBrains Mono", "Cascadia Mono", ui-monospace, monospace'
/** 展示字体：拉丁用窄体，中文回落到系统黑体；离线可用，不依赖网络字体 */
export const FONT_DISPLAY = '"DIN Alternate", "Avenir Next Condensed", "Bahnschrift", "HarmonyOS Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif' 
/** 瑞士国际主义/极简主题：Helvetica 系无衬线，离线回退到系统黑体 */
export const FONT_SWISS = '"Helvetica Neue", Helvetica, Arial, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif'

/** 每套主题的艺术指导：圆角、模糊、标题字体、面板装饰强度，而不是只换色 */
export const THEME_ART = {
  'deep-space': { art: 'space', material: 'glass', numFont: 'display', radius: 10, blur: 16, titleFont: 'display', titleSize: 42, titleSpacing: 5, panelSheen: .14, panelGlow: .22, kpiSize: 40 },
  'deep-sea-cyan': { art: 'ocean', material: 'glass', numFont: 'display', radius: 8, blur: 14, titleFont: 'display', titleSize: 42, titleSpacing: 5, panelSheen: .12, panelGlow: .20, kpiSize: 40 },
  'gov-steady': { art: 'paper', material: 'glass', numFont: 'editorial', radius: 4, blur: 5, titleFont: 'serif', titleSize: 40, titleSpacing: 7, panelSheen: .06, panelGlow: .15, kpiSize: 38 },
  'light-business': { art: 'print', material: 'paper', numFont: 'editorial', radius: 8, blur: 3, titleFont: 'serif', titleSize: 40, titleSpacing: 6, panelSheen: .05, panelGlow: .10, kpiSize: 38 },
  'industrial-energy': { art: 'industrial', material: 'metal', numFont: 'display', radius: 6, blur: 10, titleFont: 'display', titleSize: 42, titleSpacing: 4, panelSheen: .10, panelGlow: .18, kpiSize: 40 },
  'carbon-green-energy': { art: 'organic', material: 'organic', numFont: 'display', radius: 16, blur: 14, titleFont: 'display', titleSize: 42, titleSpacing: 4, panelSheen: .10, panelGlow: .18, kpiSize: 40 },
  'red-black': { art: 'emergency', material: 'metal', numFont: 'display', radius: 2, blur: 8, titleFont: 'display', titleSize: 42, titleSpacing: 4, panelSheen: .12, panelGlow: .20, kpiSize: 40 },
  'violet': { art: 'violet', material: 'glass', numFont: 'display', radius: 14, blur: 18, titleFont: 'display', titleSize: 42, titleSpacing: 5, panelSheen: .14, panelGlow: .22, kpiSize: 40 },
  'graphite-green': { art: 'minimal', material: 'minimal', numFont: 'mono', radius: 2, blur: 4, titleFont: 'display', titleSize: 40, titleSpacing: 4, panelSheen: .04, panelGlow: .10, kpiSize: 40 },
  'deep-blue-gold': { art: 'banner', material: 'metal', numFont: 'display', radius: 6, blur: 12, titleFont: 'display', titleSize: 42, titleSpacing: 6, panelSheen: .10, panelGlow: .18, kpiSize: 40 },
  'light-ocean': { art: 'print', material: 'glass', numFont: 'display', radius: 10, blur: 4, titleFont: 'display', titleSize: 40, titleSpacing: 5, panelSheen: .06, panelGlow: .08, kpiSize: 38 },
  'light-paper': { art: 'print', material: 'paper', numFont: 'editorial', radius: 4, blur: 2, titleFont: 'serif', titleSize: 40, titleSpacing: 6, panelSheen: .04, panelGlow: .06, kpiSize: 38 },
  'light-industrial': { art: 'industrial', material: 'minimal', numFont: 'display', radius: 4, blur: 2, titleFont: 'display', titleSize: 40, titleSpacing: 4, panelSheen: .04, panelGlow: .06, kpiSize: 38 },
  'indigo-orange': { art: 'violet', material: 'glass', numFont: 'display', radius: 12, blur: 16, titleFont: 'display', titleSize: 42, titleSpacing: 5, panelSheen: .12, panelGlow: .20, kpiSize: 40 },
  'teal-violet': { art: 'ocean', material: 'glass', numFont: 'display', radius: 10, blur: 14, titleFont: 'display', titleSize: 42, titleSpacing: 5, panelSheen: .12, panelGlow: .18, kpiSize: 40 },
  'navy-cyan': { art: 'space', material: 'glass', numFont: 'display', radius: 8, blur: 14, titleFont: 'display', titleSize: 42, titleSpacing: 5, panelSheen: .12, panelGlow: .20, kpiSize: 40 },
  'light-bi': { art: 'print', material: 'paper', numFont: 'display', radius: 8, blur: 3, titleFont: 'display', titleSize: 40, titleSpacing: 5, panelSheen: .05, panelGlow: .08, kpiSize: 38 },
  'editorial-ink': { art: 'print', material: 'paper', numFont: 'editorial', radius: 2, blur: 1, titleFont: 'serif', titleSize: 44, titleSpacing: 2, panelSheen: .02, panelGlow: .04, kpiSize: 38 },
  'swiss-grid': { art: 'swiss', material: 'minimal', numFont: 'display', radius: 0, blur: 0, titleFont: 'display', titleSize: 40, titleSpacing: 0, panelSheen: 0, panelGlow: 0, kpiSize: 44 },
  'ink-wash': { art: 'ink', material: 'paper', numFont: 'editorial', radius: 1, blur: 0, titleFont: 'serif', titleSize: 44, titleSpacing: 3, panelSheen: .02, panelGlow: .04, kpiSize: 38 },
  'dark-luxury': { art: 'luxury', material: 'metal', numFont: 'editorial', radius: 3, blur: 8, titleFont: 'serif', titleSize: 44, titleSpacing: 6, panelSheen: .08, panelGlow: .12, kpiSize: 42 },
  'blueprint': { art: 'blueprint', material: 'minimal', numFont: 'mono', radius: 0, blur: 0, titleFont: 'display', titleSize: 38, titleSpacing: 2, panelSheen: .02, panelGlow: .04, kpiSize: 38 },
}

/** 地图皮肤 / 标题栏风格 / 面板框：主题 2.0 的成套视觉 token */
export const MAP_SKINS = ['neon', 'terrain', 'glass', 'light', 'paper', 'industrial', 'hologram', 'alert', 'dots', 'sandbox', 'neon-grid']
export const TITLE_BAR_STYLES = ['banner-wing', 'bevel-ribbon', 'line-glow', 'metal', 'light-clean', 'twin-overlay', 'wing', 'hud-frame', 'chevron']
export const SURFACE_LEVELS = ['solid', 'translucent', 'glass']
export const PANEL_FRAMES = ['glass', 'hud', 'minimal', 'print', 'industrial']
export const THEME_FAMILIES = ['dark-command', 'light-editorial', 'digital-twin']
export const MOTION_LEVELS = ['calm', 'standard', 'intense']

// 语义色：涨跌、异常、警告。深色底用亮色，浅色底用压深的同色相。
const DARK_SEMANTICS = { ok: '#34e5b0', bad: '#ff7a86', warn: '#ffc14d' }
const LIGHT_SEMANTICS = { ok: '#047857', bad: '#dc2626', warn: '#b45309' }

function pack(id, label, mode, colors, meta = {}) {
  const base = {
    id,
    label,
    mode,
    font: FONT,
    ...(mode === 'light' ? LIGHT_SEMANTICS : DARK_SEMANTICS),
    ...colors,
  }
  return {
    ...base,
    family: meta.family || (mode === 'light' ? 'light-editorial' : 'dark-command'),
    mapSkin: meta.mapSkin || (mode === 'light' ? 'light' : 'neon'),
    titleBar: meta.titleBar || (mode === 'light' ? 'light-clean' : 'line-glow'),
    panelFrame: meta.panelFrame || (mode === 'light' ? 'print' : 'glass'),
    motion: meta.motion || (mode === 'light' ? 'calm' : 'standard'),
    info: meta.info || base.accent2,
    neutral: meta.neutral || base.text2,
    iconColors: {
      primary: base.accent,
      secondary: base.accent2,
      warn: base.warn,
      muted: base.muted,
      ...(meta.iconColors || {}),
    },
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
    colors: [
      '#4fd8ff', '#9b8cff', '#3cf2c8', '#ffb45c', '#84a6f5',
      '#ff7a9c', '#8a69ef', '#e97db5', '#a3e635', '#d0ab16',
    ],
  }, { family: 'dark-command', mapSkin: 'neon', titleBar: 'line-glow', panelFrame: 'glass', motion: 'intense' }),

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
    colors: [
      '#00aeff', '#00f6ff', '#00db8d', '#ffbb00', '#ff7676',
      '#5c8cff', '#4c72e7', '#ff8fd0', '#a3e635', '#fde68a',
    ],
  }, { family: 'dark-command', mapSkin: 'hologram', titleBar: 'bevel-ribbon', panelFrame: 'hud', motion: 'intense' }),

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
    colors: [
      '#e6c15a', '#7fb2ff', '#5fd0c0', '#f0a35e', '#d98aa8',
      '#9b8cff', '#6ee7ff', '#a3e635', '#f58095', '#c9b8ff',
    ],
  }, { family: 'dark-command', mapSkin: 'industrial', titleBar: 'banner-wing', panelFrame: 'hud', motion: 'calm' }),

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
    colors: [
      '#2563eb', '#0369a1', '#058076', '#b45309', '#f23939',
      '#5810c8', '#299551', '#be185d', '#576981', '#92400e',
    ],
  }, { family: 'light-editorial', mapSkin: 'light', titleBar: 'light-clean', panelFrame: 'print', motion: 'calm' }),

  'light-ocean': pack('light-ocean', '浅海蓝', 'light', {
    bg: '#f2f8fd',
    bg2: '#ffffff',
    glow: 'rgba(14, 116, 144, 0.10)',
    grid: 'rgba(14, 116, 144, 0.05)',
    panel: 'rgba(255, 255, 255, 0.94)',
    panel2: 'rgba(240, 249, 255, 0.78)',
    border: 'rgba(2, 132, 199, 0.22)',
    accent: '#0369a1',
    accent2: '#0e7490',
    text: '#0c1a2b',
    text2: '#3b556b',
    muted: '#526b80',
    colors: [
      '#0369a1', '#2189a6', '#035952', '#b45309', '#be123c',
      '#5b21b6', '#1d4ed8', '#299551', '#9d174d', '#475569',
    ],
  }, { family: 'light-editorial', mapSkin: 'glass', titleBar: 'light-clean', panelFrame: 'glass', motion: 'calm' }),

  'light-paper': pack('light-paper', '纸感编辑', 'light', {
    bg: '#f5f1e8',
    bg2: '#fffefb',
    glow: 'rgba(146, 64, 14, 0.08)',
    grid: 'rgba(120, 53, 15, 0.05)',
    panel: 'rgba(255, 253, 247, 0.94)',
    panel2: 'rgba(248, 245, 240, 0.78)',
    border: 'rgba(120, 53, 15, 0.20)',
    accent: '#92400e',
    accent2: '#1e40af',
    text: '#1c1917',
    text2: '#57534e',
    muted: '#6b6257',
    colors: [
      '#92400e', '#1e40af', '#0f766e', '#c90c3b', '#6d28d9',
      '#a16207', '#166534', '#9d174d', '#475569', '#71321d',
    ],
  }, { family: 'light-editorial', mapSkin: 'paper', titleBar: 'light-clean', panelFrame: 'print', motion: 'calm' }),

  'light-industrial': pack('light-industrial', '浅灰工业', 'light', {
    bg: '#f0f2f5',
    bg2: '#ffffff',
    glow: 'rgba(71, 85, 105, 0.10)',
    grid: 'rgba(71, 85, 105, 0.05)',
    panel: 'rgba(255, 255, 255, 0.94)',
    panel2: 'rgba(243, 245, 248, 0.78)',
    border: 'rgba(71, 85, 105, 0.22)',
    accent: '#334155',
    accent2: '#b45309',
    text: '#111827',
    text2: '#475569',
    muted: '#5b6472',
    colors: [
      '#334155', '#b45309', '#0369a1', '#15803d', '#b91c1c',
      '#6d28d9', '#218d85', '#7f2304', '#9152fd', '#093ac3',
    ],
  }, { family: 'light-editorial', mapSkin: 'light', titleBar: 'light-clean', panelFrame: 'print', motion: 'calm' }),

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
    colors: [
      '#f5b544', '#ee8b2b', '#7bd389', '#4fd8ff', '#f472b6',
      '#c09bff', '#ef4444', '#94e3f4', '#facc15', '#b7f84b',
    ],
  }, { family: 'dark-command', mapSkin: 'industrial', titleBar: 'metal', panelFrame: 'hud', motion: 'intense' }),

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
    colors: [
      '#3ddc97', '#40c1b1', '#78e1ff', '#a3e635', '#f2bd5a',
      '#ff7a9c', '#00a5be', '#e97dd0', '#d0ab16', '#76b0f1',
    ],
  }, { family: 'dark-command', mapSkin: 'terrain', titleBar: 'line-glow', panelFrame: 'glass', motion: 'standard' }),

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
    colors: [
      '#ff4d5e', '#ffb347', '#ff8fa3', '#f5d76e', '#ff7a45',
      '#ffd8dd', '#f472b6', '#e8c127', '#b7f84b', '#d06916',
    ],
  }, { family: 'dark-command', mapSkin: 'alert', titleBar: 'bevel-ribbon', panelFrame: 'hud', motion: 'intense' }),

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
    colors: [
      '#b78cff', '#ff7ad9', '#6ee7ff', '#ffd479', '#ff9f6e',
      '#8ef0a0', '#84bbff', '#34d399', '#fb7185', '#b560ea',
    ],
  }, { family: 'dark-command', mapSkin: 'neon', titleBar: 'banner-wing', panelFrame: 'glass', motion: 'intense' }),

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
    colors: [
      '#00ff99', '#00bbff', '#ff8800', '#a4aab4', '#ffffff',
      '#5ee0b0', '#a3e1ff', '#facc15', '#fb7185', '#a284fc',
    ],
  }, { family: 'dark-command', mapSkin: 'hologram', titleBar: 'line-glow', panelFrame: 'minimal', motion: 'standard' }),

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
    colors: [
      '#e6c15a', '#4fd8ff', '#3cf2c8', '#ee8b2b', '#9b8cff',
      '#ff7a9c', '#2fc7b0', '#a3e635', '#ffdd8f', '#d760ea',
    ],
  }, { family: 'dark-command', mapSkin: 'industrial', titleBar: 'metal', panelFrame: 'hud', motion: 'intense' }),

  'indigo-orange': pack('indigo-orange', '蓝紫橙光', 'dark', {
    bg: '#0c1738',
    bg2: '#1c2951',
    glow: 'rgba(139, 156, 255, 0.20)',
    grid: 'rgba(139, 156, 255, 0.05)',
    panel: 'rgba(19, 32, 62, 0.72)',
    panel2: 'rgba(28, 50, 96, 0.56)',
    border: 'rgba(136, 156, 211, 0.26)',
    accent: '#8b9cff',
    accent2: '#fb923c',
    text: '#eef3ff',
    text2: '#a9b8dd',
    muted: '#9aa9cc',
    colors: [
      '#8b9cff', '#fb923c', '#4fd8ff', '#fcb3ff', '#3cf2c8',
      '#f472b6', '#ffd166', '#6ca6ee', '#a3e635', '#f97316',
    ],
  }, { family: 'digital-twin', mapSkin: 'sandbox', titleBar: 'wing', panelFrame: 'hud', motion: 'intense' }),

  'teal-violet': pack('teal-violet', '蓝绿淡紫', 'dark', {
    bg: '#1c2951',
    bg2: '#1c3260',
    glow: 'rgba(179, 157, 219, 0.16)',
    grid: 'rgba(106, 149, 154, 0.05)',
    panel: 'rgba(28, 50, 96, 0.72)',
    panel2: 'rgba(12, 23, 56, 0.62)',
    border: 'rgba(106, 149, 154, 0.32)',
    accent: '#6a959a',
    accent2: '#b39ddb',
    text: '#eef4ff',
    text2: '#a9c2d8',
    muted: '#95abc6',
    colors: [
      '#6a959a', '#b39ddb', '#5eead4', '#fbbf24', '#818cf8',
      '#f472b6', '#38bdf8', '#b7f84b', '#fb923c', '#e2e8f0',
    ],
  }, { family: 'digital-twin', mapSkin: 'neon-grid', titleBar: 'line-glow', panelFrame: 'glass', motion: 'intense' }),

  'navy-cyan': pack('navy-cyan', '暗蓝青紫', 'dark', {
    bg: '#192949',
    bg2: '#132648',
    glow: 'rgba(90, 200, 232, 0.18)',
    grid: 'rgba(90, 200, 232, 0.045)',
    panel: 'rgba(19, 38, 72, 0.74)',
    panel2: 'rgba(13, 27, 52, 0.62)',
    border: 'rgba(83, 125, 151, 0.34)',
    accent: '#5ac8e8',
    accent2: '#8b7cf6',
    text: '#e8f4ff',
    text2: '#9db6cc',
    muted: '#8aa2ba',
    colors: [
      '#5ac8e8', '#8b7cf6', '#34d399', '#fbbf24', '#f472b6',
      '#60a5fa', '#3febd5', '#b7f84b', '#fb923c', '#e2e8f0',
    ],
  }, { family: 'dark-command', mapSkin: 'neon-grid', titleBar: 'chevron', panelFrame: 'glass', motion: 'intense' }),

  'light-bi': pack('light-bi', '浅色 BI', 'light', {
    bg: '#f6f8fc',
    bg2: '#eef2f9',
    glow: 'rgba(79, 70, 229, 0.10)',
    grid: 'rgba(15, 23, 42, 0.045)',
    panel: 'rgba(255, 255, 255, 0.94)',
    panel2: 'rgba(248, 250, 252, 0.92)',
    border: 'rgba(15, 23, 42, 0.12)',
    accent: '#4f46e5',
    accent2: '#0369a1',
    text: '#0f172a',
    text2: '#475569',
    muted: '#64748b',
    colors: [
      '#4f46e5', '#0369a1', '#035952', '#b45309', '#be185d',
      '#2a10c8', '#299551', '#b91c1c', '#1d39bc', '#2189a6',
    ],
  }, { family: 'light-editorial', mapSkin: 'dots', titleBar: 'chevron', panelFrame: 'print', motion: 'calm' }),

  'editorial-ink': pack('editorial-ink', '墨韵编辑', 'light', {
    bg: '#f4efe4',
    bg2: '#fbf8f1',
    glow: 'rgba(130, 48, 36, 0.08)',
    grid: 'rgba(120, 53, 15, 0.05)',
    panel: 'rgba(255, 252, 246, 0.95)',
    panel2: 'rgba(252, 248, 241, 0.90)',
    border: 'rgba(120, 53, 15, 0.20)',
    accent: '#9b2c2c',
    accent2: '#1f5c55',
    text: '#221b15',
    text2: '#55493c',
    muted: '#6d5f4e',
    ok: '#047857',
    bad: '#b91c1c',
    warn: '#9a4708',
    fontDisplay: FONT_SERIF,
    fontSerif: FONT_SERIF,
    fontNum: FONT_NUM_EDITORIAL,
    colors: [
      '#9b2c2c', '#1f5c55', '#b45309', '#3b5b92', '#7c3a6b',
      '#434f23', '#8e4719', '#207a74', '#574fa0', '#977c4a',
    ],
  }, { family: 'light-editorial', mapSkin: 'paper', titleBar: 'light-clean', panelFrame: 'print', motion: 'calm' }),

  'swiss-grid': pack('swiss-grid', '瑞士网格', 'light', {
    bg: '#f2f2ef',
    bg2: '#ffffff',
    glow: 'rgba(217, 45, 32, 0.06)',
    grid: 'rgba(17, 17, 17, 0.04)',
    panel: 'rgba(255, 255, 255, 0.96)',
    panel2: 'rgba(252, 252, 250, 0.92)',
    border: 'rgba(17, 17, 17, 0.16)',
    accent: '#d92d20',
    accent2: '#111111',
    text: '#111111',
    text2: '#3f3f46',
    muted: '#5f6068',
    ok: '#047857',
    bad: '#b91c1c',
    warn: '#9a4708',
    font: FONT_SWISS,
    fontDisplay: FONT_SWISS,
    colors: [
      '#d92d20', '#111111', '#2563eb', '#0f766e', '#db650b',
      '#5810c8', '#475569', '#299551', '#a70649', '#137fba',
    ],
  }, { family: 'light-editorial', mapSkin: 'light', titleBar: 'light-clean', panelFrame: 'minimal', motion: 'calm' }),

  'ink-wash': pack('ink-wash', '东方水墨', 'light', {
    bg: '#ede8dd',
    bg2: '#f8f5ee',
    glow: 'rgba(163, 59, 46, 0.08)',
    grid: 'rgba(27, 26, 23, 0.04)',
    panel: 'rgba(255, 253, 248, 0.94)',
    panel2: 'rgba(252, 250, 245, 0.92)',
    border: 'rgba(27, 26, 23, 0.16)',
    accent: '#a33b2e',
    accent2: '#2f5d55',
    text: '#1b1a17',
    text2: '#4a463e',
    muted: '#6a6458',
    ok: '#047857',
    bad: '#b91c1c',
    warn: '#9a4708',
    fontDisplay: FONT_SERIF,
    fontSerif: FONT_SERIF,
    fontNum: FONT_NUM_EDITORIAL,
    colors: [
      '#a33b2e', '#2f5d55', '#bd5200', '#3b5b92', '#7c3a6b',
      '#47581a', '#753409', '#207a74', '#574fa0', '#977c4a',
    ],
  }, { family: 'light-editorial', mapSkin: 'paper', titleBar: 'light-clean', panelFrame: 'minimal', motion: 'calm' }),

  'dark-luxury': pack('dark-luxury', '深色奢华', 'dark', {
    bg: '#08080a',
    bg2: '#141216',
    glow: 'rgba(212, 175, 55, 0.14)',
    grid: 'rgba(212, 175, 55, 0.045)',
    panel: 'rgba(18, 16, 20, 0.84)',
    panel2: 'rgba(10, 9, 12, 0.72)',
    border: 'rgba(212, 175, 55, 0.24)',
    accent: '#d4af37',
    accent2: '#bd9559',
    text: '#f5f0e6',
    text2: '#b9b0a0',
    muted: '#8c8374',
    fontDisplay: FONT_SERIF,
    fontSerif: FONT_SERIF,
    fontNum: FONT_NUM_EDITORIAL,
    colors: [
      '#d4af37', '#bd9559', '#7dd3fc', '#34d399', '#fb7185',
      '#a78bfa', '#ec934b', '#e2e8f0', '#f472b6', '#60f195',
    ],
  }, { family: 'dark-command', mapSkin: 'industrial', titleBar: 'metal', panelFrame: 'minimal', motion: 'calm' }),

  'blueprint': pack('blueprint', '技术蓝图', 'dark', {
    bg: '#06182b',
    bg2: '#0b2740',
    glow: 'rgba(125, 211, 252, 0.16)',
    grid: 'rgba(125, 211, 252, 0.05)',
    panel: 'rgba(9, 33, 55, 0.96)',
    panel2: 'rgba(7, 24, 42, 0.90)',
    border: 'rgba(125, 211, 252, 0.26)',
    accent: '#7dd3fc',
    accent2: '#bae6fd',
    text: '#f2fbff',
    text2: '#ffffff',
    muted: '#e6f4ff',
    fontNum: FONT_NUM_MONO,
    colors: [
      '#7dd3fc', '#bae6fd', '#fbbf24', '#34d399', '#fb7185',
      '#a78bfa', '#fb923c', '#e2e8f0', '#f472b6', '#60f195',
    ],
  }, { family: 'dark-command', mapSkin: 'neon', titleBar: 'line-glow', panelFrame: 'glass', motion: 'calm' }),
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

/** 主题对应的艺术指导与图表皮肤 */
export function themeArt(t) {
  return THEME_ART[t?.id] || THEME_ART['deep-space']
}

export function chartSkinFor(t) {
  const art = themeArt(t)
  const name = art?.art
  if (name === 'paper' || name === 'print') return 'editorial'
  if (name === 'industrial' || name === 'emergency' || name === 'banner') return 'industrial'
  if (name === 'organic') return 'organic'
  if (name === 'minimal' || name === 'swiss') return 'minimal'
  if (name === 'ink' || name === 'luxury') return 'editorial'
  if (name === 'blueprint') return 'industrial'
  return 'tech'
}

/**
 * 透明度体系（surface alpha ladder）：solid | translucent | glass。
 * 统一驱动 panel / panel2 / border / grid / glow 的 alpha 阶梯，避免各块手写 rgba。
 * 浅色主题面板 alpha 更高（≥0.9），防止网格与阴影污染文字。
 */
const SURFACE_LADDER = {
  dark: {
    solid: { panel: 0.94, panel2: 0.88, border: 0.35, grid: 0.07, glow: 0.12 },
    translucent: { panel: 0.68, panel2: 0.52, border: 0.28, grid: 0.05, glow: 0.20 },
    glass: { panel: 0.55, panel2: 0.40, border: 0.24, grid: 0.045, glow: 0.24 },
  },
  light: {
    solid: { panel: 0.97, panel2: 0.93, border: 0.32, grid: 0.06, glow: 0.08 },
    translucent: { panel: 0.93, panel2: 0.88, border: 0.28, grid: 0.055, glow: 0.10 },
    glass: { panel: 0.90, panel2: 0.84, border: 0.24, grid: 0.05, glow: 0.12 },
  },
}

function tintAlpha(color, alpha) {
  const parsed = parseColor(color)
  if (!parsed) return color
  return `rgba(${parsed.r}, ${parsed.g}, ${parsed.b}, ${alpha})`
}

export function applySurfaceLadder(theme, level) {
  const ladder = SURFACE_LADDER[theme?.mode === 'light' ? 'light' : 'dark']?.[level]
  if (!ladder) return theme
  if (theme.panel) theme.panel = tintAlpha(theme.panel, ladder.panel)
  if (theme.panel2) theme.panel2 = tintAlpha(theme.panel2, ladder.panel2)
  if (theme.border) theme.border = tintAlpha(theme.border, ladder.border)
  if (theme.grid) theme.grid = tintAlpha(theme.grid, ladder.grid)
  if (theme.glow) theme.glow = tintAlpha(theme.glow, ladder.glow)
  return theme
}

export function resolveTheme(value) {
  if (!value) return { ...THEMES['deep-space'], chrome: 'classic' }
  if (typeof value === 'string') {
    const preset = presetFor(value)
    if (!preset) throw new Error(`未知主题 "${value}"，可选：${THEME_ID_ALIASES.join(', ')}`)
    const art = themeArt(preset)
    return { ...preset, chrome: 'classic', art, chartSkin: chartSkinFor(preset) }
  }
  if (typeof value === 'object') {
    const base = presetFor(value.preset) || THEMES['deep-space']
    // 未显式指定 preset/mode 时，按 bg 亮度推断深浅，避免自定义浅底套上深色语义色
    const inferred = !value.preset && !value.mode && value.bg ? (isLightColor(value.bg) ? 'light' : 'dark') : null
    const mode = value.mode === 'light' || value.mode === 'dark' ? value.mode : (inferred || base.mode)
    const chrome = CHROME_MODES.includes(value.chrome) ? value.chrome : 'classic'
    const surface = SURFACE_LEVELS.includes(value.surface) ? value.surface : null
    const resolved = {
      ...base,
      ...value,
      id: value.id || base.id,
      label: value.label || base.label,
      mode,
      chrome,
      family: value.family || base.family || (mode === 'light' ? 'light-editorial' : 'dark-command'),
      mapSkin: value.mapSkin || (mode === 'light' ? 'light' : base.mapSkin || 'neon'),
      titleBar: value.titleBar || (mode === 'light' ? 'light-clean' : base.titleBar || 'line-glow'),
      panelFrame: value.panelFrame || (mode === 'light' ? 'print' : base.panelFrame || 'glass'),
      motion: value.motion || (mode === 'light' ? 'calm' : base.motion || 'standard'),
      ...(surface ? { surface } : {}),
    }
    if (surface) applySurfaceLadder(resolved, surface)
    resolved.art = themeArt(base)
    resolved.chartSkin = value.chartSkin || chartSkinFor(base)
    resolved.info = value.info || base.info || resolved.accent2
    resolved.neutral = value.neutral || base.neutral || resolved.text2
    resolved.iconColors = {
      primary: resolved.accent,
      secondary: resolved.accent2,
      warn: resolved.warn,
      muted: resolved.muted,
      ...(base.iconColors || {}),
      ...(value.iconColors || {}),
    }
    // 只改背景、没写语义色时，继承来的默认色可能和新底色不匹配
    const defaults = mode === 'light' ? LIGHT_SEMANTICS : DARK_SEMANTICS
    for (const key of Object.keys(DARK_SEMANTICS)) {
      if (!(key in value)) resolved[key] = defaults[key]
    }
    return resolved
  }
  throw new Error('theme 必须是主题 id 或对象')
}

const GRAIN_IMAGE = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.86' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.55'/%3E%3C/svg%3E")`

const MATERIAL_GRAIN = { glass: 0.026, metal: 0.04, paper: 0.05, organic: 0.04, minimal: 0.018 }

export function themeMaterial(t) {
  const art = t?.art || THEME_ART[t?.id] || THEME_ART['deep-space']
  if (art.material) return art.material
  return t?.mode === 'light' ? 'paper' : 'glass'
}

export function themeCssVars(t) {
  const light = t.mode === 'light'
  const art = t.art || THEME_ART[t.id] || THEME_ART['deep-space']
  const material = themeMaterial(t)
  const numFont = art.numFont === 'editorial' ? FONT_NUM_EDITORIAL : art.numFont === 'mono' ? FONT_NUM_MONO : FONT_NUM
  const vars = {
    '--bg': t.bg,
    '--bg-2': t.bg2,
    '--glow': t.glow,
    '--grid': t.grid,
    '--panel': t.panel,
    '--panel-2': t.panel2,
    '--panel-solid': (() => { const solid = blend(t.panel, t.bg); return solid ? `rgb(${solid.r},${solid.g},${solid.b})` : t.panel })(),
    '--border': t.border,
    '--accent': t.accent,
    '--accent-2': t.accent2,
    '--text': t.text,
    '--text-2': t.text2,
    '--muted': t.muted,
    '--ok': t.ok || DARK_SEMANTICS.ok,
    '--bad': t.bad || DARK_SEMANTICS.bad,
    '--warn': t.warn || DARK_SEMANTICS.warn,
    '--info': t.info || t.accent2 || '#4fd8ff',
    '--neutral': t.neutral || t.text2 || '#93aecb',
    '--bad-soft': withAlpha(t.bad || DARK_SEMANTICS.bad, 0.08),
    '--bad-glow': withAlpha(t.bad || DARK_SEMANTICS.bad, 0.7),
    '--map-skin': t.mapSkin || 'neon',
    '--title-bar-style': t.titleBar || 'line-glow',
    '--panel-frame': t.panelFrame || 'glass',
    '--motion-level': t.motion || (light ? 'calm' : 'standard'),
    '--icon-primary': t.iconColors?.primary || t.accent,
    '--icon-secondary': t.iconColors?.secondary || t.accent2,
    '--icon-warn': t.iconColors?.warn || t.warn || DARK_SEMANTICS.warn,
    '--icon-muted': t.iconColors?.muted || t.muted,
    // 强调色渐变上的文字色：亮强调色配深字，深强调色配白字
    '--on-accent': onAccentColor(t.accent),
    '--font': t.fontBody || t.font,
    '--font-body': t.fontBody || t.font,
    '--font-serif': t.fontSerif || FONT_SERIF,
    '--font-num': t.fontNum || numFont,
    '--font-display': t.fontDisplay || FONT_DISPLAY,
    '--font-title': art.titleFont === 'serif' ? (t.fontSerif || FONT_SERIF) : (t.fontDisplay || FONT_DISPLAY),
    '--font-panel-title': art.titleFont === 'serif' ? (t.fontSerif || FONT_SERIF) : (t.fontDisplay || FONT_DISPLAY),
    '--num-spacing': art.numFont === 'editorial' ? '.3px' : (art.numFont === 'mono' ? '0px' : '.2px'),
    '--material': material,
    '--grain-image': GRAIN_IMAGE,
    '--grain-opacity': String(light ? Math.min(0.075, (MATERIAL_GRAIN[material] || 0.03) * 1.15) : (MATERIAL_GRAIN[material] || 0.03)),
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
  if (t.surface) vars['--surface-level'] = t.surface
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
