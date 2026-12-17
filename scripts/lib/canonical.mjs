/**
 * 规范化 JSON 输出（A4）。
 *
 * fmt / diff / edit / 缓存都依赖同一套键序：先按语义优先级，
 * 未知键再按字典序。数组顺序保持不变。
 */

// 越靠前越先输出；未列出的键按字典序排在后面。
const KEY_ORDER = [
  // 顶层
  'version', 'title', 'subtitle', 'titleStyle', 'brandKit', 'fonts', 'theme', 'fx', 'themePanel', 'interaction',
  'size', 'hud', 'footer', 'footerRight', 'motion', 'datasets', 'derive',
  'state', 'audit', 'layout', 'widgets',
  // 布局与组件
  'type', 'id', 'label', 'value', 'unit', 'delta', 'deltaUnit', 'deltaLabel',
  'deltaGood', 'deltaTone', 'tone', 'spark', 'hint', 'countUp', 'variant', 'tabs',
  'icon', 'trend', 'chip', 'chipTone', 'weight', 'bare', 'chrome', 'hidden',
  'gap', 'columns', 'rows', 'areas', 'startAngle', 'center', 'ring', 'children',
  'bind', 'kind', 'categories', 'series', 'axisName', 'items', 'total',
  'indicators', 'legend', 'smooth', 'min', 'max', 'xName', 'yName', 'half',
  'percent', 'stateAxis', 'points', 'pulse', 'links', 'regions', 'labels',
  'zoom', 'labelTop', 'tooltip', 'drill', 'scope', 'province', 'scroll',
  'pageSize', 'groupBy', 'export', 'rowClick', 'sort', 'highlight', 'direction',
  'content', 'align', 'html', 'svg', 'src', 'fit', 'color',
  // 主题 / HUD / 面板
  'preset', 'mode', 'bg', 'bg2', 'glow', 'grid', 'panel', 'panel2', 'border',
  'accent', 'accent2', 'text', 'text2', 'muted', 'ok', 'bad', 'warn', 'font',
  'colors', 'left', 'location', 'right', 'date', 'weather', 'city', 'temp',
  'enabled', 'shortcut',
  // 状态
  'axes', 'scenes', 'control', 'default', 'backLabel', 'options', 'when',
  'focus',
  // 派生与数据
  'source', 'filter', 'sum', 'count', 'avg', 'distinct', 'compute', 'select',
  'pluck', 'limit', 'shape', 'category', 'key', 'parent', 'national', 'scale',
  'carry', 'shareBy', 'round',
  // 条目 / 连线 / 表格
  'name', 'data', 'time', 'status', 'level', 'detail', 'from', 'to', 'fields',
  'field', 'op', 'width', 'dir', 'axis', 'stack',
]

const PRIORITY = new Map()
KEY_ORDER.forEach((key, index) => {
  if (!PRIORITY.has(key)) PRIORITY.set(key, index)
})

function compareKeys(a, b) {
  const pa = PRIORITY.has(a) ? PRIORITY.get(a) : Infinity
  const pb = PRIORITY.has(b) ? PRIORITY.get(b) : Infinity
  if (pa !== pb) return pa - pb
  return a < b ? -1 : a > b ? 1 : 0
}

// 这些键下的对象顺序有语义（轴顺序、derive 依赖、数据集顺序、状态覆盖 id），
// 不能按字典序重排，否则格式化和渲染结果会变。
const PRESERVE_ORDER_KEYS = new Set(['datasets', 'derive', 'axes', 'widgets'])

export function canonicalize(value, options = {}) {
  const preserveOrder = !!options.preserveOrder
  if (Array.isArray(value)) {
    return value.map(item => canonicalize(item, { preserveOrder }))
  }
  if (value && typeof value === 'object') {
    const keys = preserveOrder ? Object.keys(value) : Object.keys(value).sort(compareKeys)
    const out = {}
    for (const key of keys) {
      out[key] = canonicalize(value[key], {
        preserveOrder: preserveOrder || PRESERVE_ORDER_KEYS.has(key),
      })
    }
    return out
  }
  return value
}

export function formatJson(value) {
  return `${JSON.stringify(canonicalize(value), null, 2)}\n`
}

/** 比较两个 JSON 文本在规范化后是否相同（忽略键序/缩进）。 */
export function isCanonicalText(text) {
  try {
    return formatJson(JSON.parse(text)) === text
  }
  catch {
    return false
  }
}
