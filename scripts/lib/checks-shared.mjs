/**
 * 组件数据校验的共享断言。
 */

import { isNumericLike } from './numbers.mjs'

export function checkNumericList(values, label, field, err, warn) {
  values.forEach((value, i) => {
    if (value === null || value === undefined) return
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) err(`${label}: ${field}[${i}] 不是有效数字`)
      return
    }
    if (typeof value === 'string' && isNumericLike(value)) {
      warn(`${label}: ${field}[${i}] 是字符串 "${value}"，图表请改用 number`)
      return
    }
    err(`${label}: ${field}[${i}] 必须是数字（当前 ${JSON.stringify(value)}）`)
  })
}
