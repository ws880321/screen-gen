/**
 * spec 级补丁（B3）。
 *
 * patch.json:
 * {
 *   "$set":   { "title": "新标题", "widgets.kpi-1.value": 42 },
 *   "$unset": ["hud.left"],
 *   "$merge": { "layout.children[0].children": [{ "id": "k1", "value": 9 }] }
 * }
 *
 * 与 --data 的区别：--data 只改数据；--patch 可以改结构、标题、主题、kind 等。
 * 优先级最高：inline → bind → datasets → --data → --patch。
 */

import { getValue, setValue, unsetValue } from './edit-path.mjs'

const PATCH_KEYS = new Set(['$set', '$unset', '$merge', 'description'])

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function mergeObjects(base, extra) {
  const out = { ...base }
  for (const [key, value] of Object.entries(extra)) {
    if (isPlainObject(value) && isPlainObject(out[key])) out[key] = mergeObjects(out[key], value)
    else out[key] = value
  }
  return out
}

export function validatePatch(patch) {
  const errors = []
  if (!isPlainObject(patch)) return ['patch.json 必须是对象']
  for (const key of Object.keys(patch)) {
    if (!PATCH_KEYS.has(key)) errors.push(`patch.json 不支持的字段 "${key}"（可用：$set, $unset, $merge）`)
  }
  if (patch.$set !== undefined && !isPlainObject(patch.$set)) errors.push('$set 必须是 { 路径: 值 } 对象')
  if (patch.$unset !== undefined && (!Array.isArray(patch.$unset) || patch.$unset.some(item => typeof item !== 'string'))) {
    errors.push('$unset 必须是路径字符串数组')
  }
  if (patch.$merge !== undefined && !isPlainObject(patch.$merge)) errors.push('$merge 必须是 { 路径: 数组 } 对象')
  if (isPlainObject(patch.$merge)) {
    for (const [expr, list] of Object.entries(patch.$merge)) {
      if (!Array.isArray(list)) errors.push(`$merge.${expr} 必须是数组（数组按 id 合并）`)
    }
  }
  return errors
}

/**
 * 返回新 doc；不修改传入对象。
 * @returns {{doc:object, errors:string[], applied:number}}
 */
export function applySpecPatch(doc, patch, options = {}) {
  const errors = validatePatch(patch)
  if (errors.length) return { doc, errors, applied: 0 }
  const updated = JSON.parse(JSON.stringify(doc))
  let applied = 0

  for (const expr of patch.$unset || []) {
    const result = unsetValue(updated, expr)
    if (result.error) {
      // 渲染时会在演示数据前后各应用一次；第二次允许字段已经不存在
      if (!(options.ignoreUnsetMissing && result.error.includes('不存在'))) {
        errors.push(`$unset ${expr}: ${result.error}`)
      }
    }
    else applied += 1
  }

  for (const [expr, value] of Object.entries(patch.$set || {})) {
    const result = setValue(updated, expr, JSON.parse(JSON.stringify(value)))
    if (result.error) errors.push(`$set ${expr}: ${result.error}`)
    else applied += 1
  }

  for (const [expr, list] of Object.entries(patch.$merge || {})) {
    const found = getValue(updated, expr)
    if (found.error) {
      errors.push(`$merge ${expr}: ${found.error}`)
      continue
    }
    if (!Array.isArray(found.value)) {
      errors.push(`$merge ${expr}: 目标不是数组`)
      continue
    }
    for (const item of list) {
      if (!isPlainObject(item) || typeof item.id !== 'string' || !item.id) {
        errors.push(`$merge ${expr}: 每项必须是带字符串 id 的对象`)
        continue
      }
      const index = found.value.findIndex(existing => existing?.id === item.id)
      if (index < 0) {
        found.value.push(JSON.parse(JSON.stringify(item)))
      }
      else {
        found.value[index] = mergeObjects(found.value[index], item)
      }
      applied += 1
    }
  }

  return { doc: updated, errors, applied }
}

export function loadPatch(text) {
  let patch
  try {
    patch = JSON.parse(text)
  }
  catch (e) {
    return { error: `patch.json 解析失败：${e.message}` }
  }
  const errors = validatePatch(patch)
  return errors.length ? { error: errors.join('；') } : { patch }
}
