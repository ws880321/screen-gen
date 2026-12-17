/**
 * 地图皮肤（mapSkin）：同一套地理边界切换材质/色阶/侧壁/地面氛围。
 * 所有皮肤都是程序化配色与 CSS 渐变，不依赖外部贴图。
 */

import { MAP_SKINS } from './themes.mjs'

export { MAP_SKINS }

export const MAP_SKIN_DEFS = {
  neon: {
    label: '深色霓虹',
    light: false,
    base: '#0a1a30',
    border: '#7dd3fc',
    glow: '#38bdf8',
    range: ['#08172b', '#10345c', '#1e6fa8', '#38bdf8', '#d6f8ff'],
    sideTop: '#12365f',
    sideBottom: '#02060f',
    threeColors: ['#0b2a4d', '#1e6fa8', '#38bdf8', '#a5f3fc', '#fbbf24'],
    threeMaterial: 'metal',
    threeBorder: '#7dd3fc',
    threeHover: '#38bdf8',
  },
  terrain: {
    label: '程序化地形',
    light: false,
    base: '#143626',
    border: '#86efac',
    glow: '#34d399',
    range: ['#0f2a1f', '#1d5c3a', '#3f8f4a', '#a3c95a', '#e8dc8a'],
    sideTop: '#1b4a30',
    sideBottom: '#040b08',
    threeColors: ['#163a27', '#2f6b3d', '#7da33f', '#d8c97a', '#f5ecd0'],
    threeMaterial: 'standard',
    threeBorder: '#86efac',
    threeHover: '#34d399',
  },
  glass: {
    label: '浅色玻璃',
    light: true,
    base: '#dbeafe',
    border: '#1d4ed8',
    glow: '#60a5fa',
    range: ['#eaf4ff', '#b6d6fa', '#5f9fe6', '#2563eb', '#c2410c'],
    sideTop: '#bfe1f8',
    sideBottom: '#f8fcff',
    threeColors: ['#dbeeff', '#9ed6f6', '#5eb8ec', '#2b8ad0', '#0b4a7a'],
    threeMaterial: 'chrome',
    threeBorder: '#38bdf8',
    threeHover: '#7dd3fc',
  },
  light: {
    label: '浅色挤出',
    light: true,
    base: '#dce9fa',
    border: '#2563eb',
    glow: '#60a5fa',
    range: ['#e8f1fc', '#b0cdf2', '#5f95e0', '#2563eb', '#b45309'],
    sideTop: '#b6d1f1',
    sideBottom: '#f7fbff',
    threeColors: ['#e4eefb', '#b7d1f3', '#7ea9e8', '#3b82f6', '#b45309'],
    threeMaterial: 'standard',
    threeBorder: '#60a5fa',
    threeHover: '#93c5fd',
  },
  paper: {
    label: '纸感编辑',
    light: true,
    base: '#f3ecdf',
    border: '#a16207',
    glow: '#d6c8ae',
    range: ['#efe7d9', '#dfd1ba', '#c7ad7d', '#a16207', '#7c2d12'],
    sideTop: '#d2c1a3',
    sideBottom: '#fbf7ef',
    threeColors: ['#efe6d5', '#d9c8a8', '#bfa06c', '#96601a', '#5c2a12'],
    threeMaterial: 'standard',
    threeBorder: '#a16207',
    threeHover: '#d97706',
  },
  industrial: {
    label: '工业金',
    light: false,
    base: '#2d2111',
    border: '#f5b544',
    glow: '#f5b544',
    range: ['#2a1f10', '#5d4317', '#b47c22', '#f5b544', '#ffe7a8'],
    sideTop: '#543b15',
    sideBottom: '#070401',
    threeColors: ['#3a2a12', '#7c5718', '#b8862f', '#f5b544', '#fff0bf'],
    threeMaterial: 'metal',
    threeBorder: '#f5b544',
    threeHover: '#ffd166',
  },
  hologram: {
    label: '全息线框',
    light: false,
    base: '#06111c',
    border: '#38bdf8',
    glow: '#22d3ee',
    range: ['#071a2a', '#0b344c', '#0e5f7a', '#1c94b3', '#7dd3e8'],
    sideTop: '#0a3348',
    sideBottom: '#010609',
    threeColors: ['#062033', '#0b4b67', '#0f8aa8', '#22d3ee', '#e0fdff'],
    threeMaterial: 'chrome',
    threeBorder: '#22d3ee',
    threeHover: '#00f6ff',
  },
  alert: {
    label: '红橙告警',
    light: false,
    base: '#2b0c0e',
    border: '#ff6b6b',
    glow: '#ff4d5e',
    range: ['#2b0c0e', '#6f1418', '#c92a2a', '#ff6b3d', '#ffe066'],
    sideTop: '#64161a',
    sideBottom: '#090101',
    threeColors: ['#3b0d10', '#8f1d21', '#e03a3a', '#ff8a4c', '#ffe066'],
    threeMaterial: 'gloss',
    threeBorder: '#ff6b6b',
    threeHover: '#ff4d5e',
  },
  dots: {
    label: '浅色点阵',
    light: true,
    base: '#f3f6fc',
    border: '#4c6fa8',
    glow: '#8b7cf6',
    range: ['#eef3fc', '#c9d8f5', '#8ea6e8', '#5b6fd6', '#8b5cf6'],
    sideTop: '#dbe5f7',
    sideBottom: '#fbfdff',
    threeColors: ['#eef3fc', '#c3d4f3', '#8ea6e8', '#5b6fd6', '#8b5cf6'],
    threeMaterial: 'chrome',
    threeBorder: '#6f83d9',
    threeHover: '#8b5cf6',
  },
  sandbox: {
    label: '斜视沙盘',
    light: false,
    base: '#0c1738',
    border: '#5fd4ff',
    glow: '#38bdf8',
    range: ['#0c1738', '#14336a', '#1d5fa8', '#38a8e8', '#c7f2ff'],
    sideTop: '#16305c',
    sideBottom: '#040916',
    threeColors: ['#0c1738', '#173a78', '#2468b8', '#4fc3f7', '#e6fbff'],
    threeMaterial: 'metal',
    threeBorder: '#5fd4ff',
    threeHover: '#7dd3fc',
  },
  'neon-grid': {
    label: '霓虹路网',
    light: false,
    base: '#081126',
    border: '#22d3ee',
    glow: '#a855f7',
    range: ['#081126', '#101f4d', '#1b3d8a', '#22d3ee', '#f0abfc'],
    sideTop: '#12214a',
    sideBottom: '#03050d',
    threeColors: ['#081126', '#122a5c', '#1f4fa6', '#22d3ee', '#e879f9'],
    threeMaterial: 'gloss',
    threeBorder: '#22d3ee',
    threeHover: '#e879f9',
  },
}

export function isKnownMapSkin(id) {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(MAP_SKIN_DEFS, id)
}

/** 组件显式 mapSkin 优先，其次主题 mapSkin，最后按深浅兜底 */
export function resolveMapSkin(node, theme) {
  const candidates = [node?.mapSkin, theme?.mapSkin]
  for (const id of candidates) {
    if (isKnownMapSkin(id)) return { id, ...MAP_SKIN_DEFS[id] }
  }
  const fallback = theme?.mode === 'light' ? 'light' : 'neon'
  return { id: fallback, ...MAP_SKIN_DEFS[fallback] }
}
