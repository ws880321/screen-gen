/**
 * 效果档位：把「炫酷程度」收敛成一个枚举，而不是散落在 CSS/图表里的魔法数。
 *
 * 主题只负责配色，fx 负责动效强度与开销：
 *   off      关掉所有装饰动效（截图、低端设备、严肃汇报）
 *   calm     极慢的呼吸与弱辉光（浅色/政务默认）
 *   standard 平衡档（浅色以外的兜底）
 *   intense  当前的驾驶舱强度（深色科技主题默认）
 *
 * 具体数值由 styles.mjs 的 --fx-* token 和 chart.mjs 的发光倍数消费。
 */

import { resolveTheme } from './themes.mjs'

export const FX_LEVELS = ['off', 'calm', 'standard', 'intense']

export const FX_LABELS = {
  off: '关闭',
  calm: '克制',
  standard: '标准',
  intense: '强烈',
}

/** 主题默认档位；浅色主题统一降到 calm，避免会议室投屏晃眼 */
export const FX_DEFAULTS = {
  'deep-space': 'intense',
  'industrial-energy': 'intense',
  'carbon-green-energy': 'standard',
  'red-black': 'intense',
  'violet': 'intense',
  'gov-steady': 'calm',
  'light-business': 'calm',
  'light-ocean': 'calm',
  'light-paper': 'calm',
  'light-industrial': 'calm',
  'deep-sea-cyan': 'intense',
  'graphite-green': 'standard',
  'deep-blue-gold': 'intense',
  'indigo-orange': 'intense',
  'teal-violet': 'intense',
  'navy-cyan': 'intense',
  'light-bi': 'calm',
}

export function resolveFx(doc, theme) {
  if (doc && FX_LEVELS.includes(doc.fx)) return doc.fx
  if (theme?.mode === 'light') return 'calm'
  return FX_DEFAULTS[theme?.id] || 'standard'
}

/** 解析主题并挂上 fx，渲染器只需要这一个入口；图表也靠 theme.fx 控制发光强度 */
export function resolveDocTheme(doc) {
  const theme = resolveTheme(doc?.theme)
  return { ...theme, fx: resolveFx(doc, theme) }
}

/** 图表发光倍数：0 完全不发光，1 保持当前强度 */
export function fxGlowScale(fx) {
  if (fx === 'off') return 0
  if (fx === 'calm') return 0.45
  if (fx === 'standard') return 0.7
  return 1
}

export function fxCarouselMs(fx) {
  if (fx === 'off' || fx === 'calm') return 0
  if (fx === 'standard') return 3600
  return 2600
}

/** 内联给运行时的开关，避免运行时再去解析主题 */
export function fxConfig(fx) {
  return {
    level: FX_LEVELS.includes(fx) ? fx : 'standard',
    carouselMs: fxCarouselMs(fx),
    countUp: fx !== 'off',
  }
}
