/**
 * 审计取样：把组件里的数值抽成统一的 { widget, path, value, kind } 记录。
 */

import { parseNumber } from './numbers.mjs'

export function numberItem(widget, path, value, kind = 'data') {
  const n = parseNumber(value)
  if (n === null) return null
  return {
    widget,
    path,
    value: n,
    kind,
    display: typeof value === 'string' ? value.trim() : undefined,
  }
}

/** 展开一维/二维数值数组（series.data / spark）。 */
export function walkNumbers(widget, path, data, kind, out) {
  if (!Array.isArray(data)) return
  data.forEach((value, i) => {
    if (Array.isArray(value)) {
      value.forEach((x, j) => {
        const item = numberItem(widget, `${path}[${i}][${j}]`, x, kind)
        if (item) out.push(item)
      })
    }
    else {
      const item = numberItem(widget, `${path}[${i}]`, value, kind)
      if (item) out.push(item)
    }
  })
}
