/**
 * Director / Storyboard：把已有 state 轴与组件高亮编译成可巡演的时间线。
 *
 * 不引入第二套运行时：每个 beat 编译成 { key, values, caption, highlight, dwell }，
 * 浏览器端 runtime 只负责按节拍调用已有的 applyState 与高亮目标组件。
 * static / ?still / prefers-reduced-motion 下不自动播放。
 */

import { stateKey } from './state.mjs'

const MAX_BEATS = 24
const MIN_DWELL = 800
const MAX_DWELL = 30000
const DEFAULT_DWELL = 3600

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function intValue(value, fallback) {
  const n = Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.max(MIN_DWELL, Math.min(MAX_DWELL, Math.round(n)))
}

function axisLabelOf(axis, value) {
  const option = (axis.options || []).find(item => String(item.value) === String(value))
  return option?.label ?? option?.value ?? value
}

function captionForValues(axes, statePatch) {
  const parts = []
  for (const axis of axes) {
    if (!Object.prototype.hasOwnProperty.call(statePatch, axis.name)) continue
    parts.push(`${axis.label || axis.name} · ${axisLabelOf(axis, statePatch[axis.name])}`)
  }
  return parts.join(' / ')
}

function optionValid(axis, value) {
  return (axis.options || []).some(option => String(option.value) === String(value))
}

function resolveStateBeat(beat, axes, defaults, hasKey) {
  const patch = isPlainObject(beat.state) ? beat.state : {}
  const values = { ...defaults }
  for (const axis of axes) {
    if (!Object.prototype.hasOwnProperty.call(patch, axis.name)) continue
    const value = patch[axis.name]
    if (!optionValid(axis, value)) return null
    values[axis.name] = value
  }
  const names = axes.map(axis => axis.name)
  const key = stateKey(names, values)
  if (!hasKey(key)) return null
  return {
    key,
    values,
    caption: beat.caption || beat.title || captionForValues(axes, patch),
    highlight: beat.highlight || beat.focus || '',
    dwell: beat.dwell,
  }
}

function pickPrimaryAxis(axes) {
  const usable = axes.filter(axis => (axis.control || 'segment') === 'segment' && (axis.options || []).length > 1)
  if (!usable.length) return null
  return usable.slice().sort((a, b) => {
    const score = axis => (axis.nav === 'center' ? 4 : 0) + (axis.name === 'page' ? 3 : 0) + (axis.name === 'period' ? 1 : 0)
    return score(b) - score(a)
  })[0]
}

/**
 * @param {object} spec screen.json
 * @param {object|null} state analyzeState 结果（静态屏传 null）
 * @param {{ hasKey?: (key:string)=>boolean }} options
 */
export function resolveDirector(spec, state, options = {}) {
  const raw = spec?.director
  if (!isPlainObject(raw) || raw.enabled === false) return null
  const defaultDwell = intValue(raw.dwell, DEFAULT_DWELL)
  const hasKeyFn = typeof options.hasKey === 'function' ? options.hasKey : null
  const axes = Array.isArray(state?.axes) ? state.axes : []
  const stateful = !!(state && axes.length && isPlainObject(state.defaults))
  const rawBeats = Array.isArray(raw.beats) ? raw.beats.filter(isPlainObject).slice(0, MAX_BEATS) : []
  const beats = []

  if (rawBeats.length) {
    for (const beat of rawBeats) {
      const dwell = intValue(beat.dwell, defaultDwell)
      if (stateful) {
        if (!hasKeyFn) continue
        const resolved = resolveStateBeat(beat, axes, state.defaults, hasKeyFn)
        if (!resolved) continue
        beats.push({ ...resolved, dwell: resolved.dwell === undefined ? dwell : intValue(resolved.dwell, dwell) })
      }
      else {
        const caption = beat.caption || beat.title || ''
        const highlight = beat.highlight || beat.focus || ''
        if (!caption && !highlight) continue
        beats.push({ caption, highlight, dwell })
      }
    }
  }
  else if (raw.auto !== false && stateful && hasKeyFn) {
    const axis = pickPrimaryAxis(axes)
    if (axis) {
      const values = { ...state.defaults }
      const names = axes.map(item => item.name)
      for (const option of (axis.options || []).slice(0, 12)) {
        const next = { ...values, [axis.name]: option.value }
        // 带 parent 的子轴只保留在默认父级下的合法组合
        let valid = true
        for (const item of axes) {
          if (item !== axis && !optionValid(item, next[item.name])) { valid = false; break }
        }
        if (!valid) continue
        const key = stateKey(names, next)
        if (!hasKeyFn(key)) continue
        beats.push({
          key,
          values: next,
          caption: option.hint || `${axis.label || axis.name} · ${option.label || option.value}`,
          highlight: raw.highlight || '',
          dwell: defaultDwell,
        })
      }
    }
  }

  if (!beats.length) return null
  return {
    autoStart: raw.autoStart === true,
    loop: raw.loop !== false,
    dwell: defaultDwell,
    beats,
  }
}
