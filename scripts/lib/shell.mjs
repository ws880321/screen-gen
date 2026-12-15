/**
 * 多页 Shell：固定顶栏之外的左侧导航 + 底部信息栏。
 * 页面切换仍由 state.axes.page 的 layout/subtitle/breadcrumb 驱动，Shell 只固定外框。
 */

export const SHELL_NAV_DEFAULT_WIDTH = 156
export const SHELL_NAV_MIN_WIDTH = 110
export const SHELL_NAV_MAX_WIDTH = 260
export const SHELL_BOTTOM_DEFAULT_HEIGHT = 38
export const SHELL_BOTTOM_GAP = 10

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

export function resolveShell(spec) {
  const raw = spec?.shell && typeof spec.shell === 'object' && !Array.isArray(spec.shell) ? spec.shell : {}
  const nav = raw.nav === 'left' ? 'left' : 'none'
  const width = clamp(Number(raw.width) || SHELL_NAV_DEFAULT_WIDTH, SHELL_NAV_MIN_WIDTH, SHELL_NAV_MAX_WIDTH)
  let bottom = null
  if (raw.bottom === true || (raw.bottom && typeof raw.bottom === 'object' && !Array.isArray(raw.bottom))) {
    const cfg = raw.bottom === true ? {} : raw.bottom
    const items = Array.isArray(cfg.items)
      ? cfg.items.filter(item => item && typeof item.text === 'string' && item.text.trim()).slice(0, 24).map(item => ({
        time: item.time ? String(item.time) : '',
        text: item.text.trim(),
        tone: ['accent', 'ok', 'warn', 'bad', 'info'].includes(item.tone) ? item.tone : 'info',
      }))
      : []
    bottom = {
      height: clamp(Number(cfg.height) || SHELL_BOTTOM_DEFAULT_HEIGHT, 28, 64),
      left: typeof cfg.left === 'string' ? cfg.left : '',
      right: typeof cfg.right === 'string' ? cfg.right : '',
      items,
    }
  }
  return {
    nav,
    width,
    navGap: nav === 'left' ? 14 : 0,
    bottom,
  }
}

/** 内容区需要让出的左侧/底部空间（供 layout.frameForDoc 统一消费） */
export function shellOffsets(spec) {
  const shell = resolveShell(spec)
  return {
    left: shell.nav === 'left' ? shell.width + shell.navGap : 0,
    bottom: shell.bottom ? shell.bottom.height + SHELL_BOTTOM_GAP : 0,
  }
}

/** 根据 frame 计算导航/底栏的屏幕矩形 */
export function shellRects(spec, frame) {
  const shell = resolveShell(spec)
  const nav = shell.nav === 'left'
    ? { x: frame.padding, y: frame.body.y, w: shell.width, h: frame.body.h }
    : null
  const bottom = shell.bottom
    ? {
        x: frame.padding,
        y: frame.body.y + frame.body.h + SHELL_BOTTOM_GAP,
        w: frame.footer.w,
        h: shell.bottom.height,
      }
    : null
  return { shell, nav, bottom }
}
