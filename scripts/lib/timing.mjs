/**
 * 轻量阶段计时（D1）。
 *
 * 只用于 CLI 的 --timing / --json 输出，不进入产物；
 * 关闭时所有方法都是空操作，避免影响正常渲染路径。
 */

import { performance } from 'node:perf_hooks'

export function createTiming(enabled = false) {
  if (!enabled) {
    const noop = () => {}
    return {
      enabled: false,
      add: noop,
      snapshot: () => null,
      finish: () => null,
    }
  }

  const start = performance.now()
  let last = start
  const phases = []

  const add = name => {
    const now = performance.now()
    phases.push({ phase: name, ms: Math.round((now - last) * 10) / 10 })
    last = now
  }

  const snapshot = () => ({
    totalMs: Math.round((performance.now() - start) * 10) / 10,
    phases: phases.map(item => ({ ...item })),
  })

  const finish = () => {
    const result = snapshot()
    last = performance.now()
    return result
  }

  return { enabled: true, add, snapshot, finish }
}

/** 统一拿外部传入的收集器，没有就按开关新建（renderHtml 直接调用时）。 */
export function timingFrom(value) {
  if (value && typeof value.add === 'function') return value
  return createTiming(value === true)
}
