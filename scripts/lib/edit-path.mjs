/**
 * edit / patch 的路径解析（B1）。
 *
 * 支持两种写法：
 *   - 普通 JSON 路径：layout.children[0].title、state.axes.period.default
 *   - 按组件 id：widgets.<id>.<field>（不依赖数组下标，自动在布局树里找）
 *
 * 所有写入都拒绝 __proto__ / prototype / constructor。
 */

import { parsePath } from './bindings.mjs'
import { flattenWidgets } from './layout.mjs'

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

/** 找出 doc 中 id 匹配的组件：布局树 + 顶层 widgets 池。 */
export function findWidgetById(doc, id) {
  for (const widget of flattenWidgets(doc?.layout)) {
    if (widget?.id === id) return widget
  }
  if (Array.isArray(doc?.widgets)) {
    return doc.widgets.find(widget => widget?.id === id) || null
  }
  return null
}

/**
 * 把表达式解析成 { root, parts }。widgets.<id> 会切换 root 到组件对象。
 * @returns {{root:object, parts:Array, widget?:object}|{error:string}}
 */
export function locate(doc, expr) {
  const parsed = parsePath(expr)
  if (parsed.error) return { error: parsed.error }
  let parts = parsed.parts
  if (parts[0] === 'widgets' && typeof parts[1] === 'string') {
    const widget = findWidgetById(doc, parts[1])
    if (widget) {
      parts = parts.slice(2)
      if (!parts.length) return { error: `路径 "${expr}" 需要继续写到组件字段，例如 widgets.${widget.id}.value` }
      return { root: widget, parts, widget }
    }
  }
  return { root: doc, parts }
}

function nodeAt(root, parts) {
  let value = root
  for (let i = 0; i < parts.length; i += 1) {
    const key = parts[i]
    if (typeof key === 'number') {
      if (!Array.isArray(value) || key >= value.length) return { error: `下标 [${key}] 越界或不是数组` }
      value = value[key]
      continue
    }
    if (!isPlainObject(value) || !Object.prototype.hasOwnProperty.call(value, key)) {
      return { error: `路径在 "${parts.slice(0, i + 1).join('.')}" 处不存在` }
    }
    value = value[key]
  }
  return { value }
}

export function getValue(doc, expr) {
  const located = locate(doc, expr)
  if (located.error) return located
  const found = nodeAt(located.root, located.parts)
  if (found.error) return found
  return { value: found.value, exists: true }
}

/** 走到父节点；缺失的字符串键按下一段类型补成对象或数组。 */
function ensureParent(root, parts) {
  let value = root
  for (let i = 0; i < parts.length; i += 1) {
    const key = parts[i]
    const next = parts[i + 1]
    if (typeof key === 'number') {
      if (!Array.isArray(value) || key >= value.length) return { error: `下标 [${key}] 越界或不是数组` }
      value = value[key]
      continue
    }
    if (!isPlainObject(value)) return { error: '父节点不是对象，无法写入字段' }
    if (!Object.prototype.hasOwnProperty.call(value, key)) {
      value[key] = typeof next === 'number' ? [] : {}
    }
    value = value[key]
  }
  return { value }
}

export function setValue(doc, expr, value) {
  const located = locate(doc, expr)
  if (located.error) return located
  const { root, parts } = located
  const last = parts[parts.length - 1]
  const parentResult = ensureParent(root, parts.slice(0, -1))
  if (parentResult.error) return parentResult
  const parent = parentResult.value
  if (typeof last === 'number') {
    if (!Array.isArray(parent) || last > parent.length) {
      return { error: `下标 [${last}] 越界或不是数组` }
    }
    parent[last] = value
    return { ok: true }
  }
  if (!isPlainObject(parent)) return { error: '父节点不是对象，无法写入字段' }
  parent[last] = value
  return { ok: true }
}

export function unsetValue(doc, expr) {
  const located = locate(doc, expr)
  if (located.error) return located
  const { root, parts } = located
  const last = parts[parts.length - 1]
  const parentResult = nodeAt(root, parts.slice(0, -1))
  if (parentResult.error) return parentResult
  const parent = parentResult.value
  if (typeof last === 'number') {
    if (!Array.isArray(parent) || last >= parent.length) return { error: `下标 [${last}] 越界或不是数组` }
    parent.splice(last, 1)
    return { ok: true }
  }
  if (!isPlainObject(parent) || !Object.prototype.hasOwnProperty.call(parent, last)) {
    return { error: `字段 "${last}" 不存在` }
  }
  delete parent[last]
  return { ok: true }
}

/** 把命令行值解析成 JSON；不是合法 JSON 时按字符串处理。 */
export function parseEditValue(raw) {
  const text = String(raw)
  try {
    return JSON.parse(text)
  }
  catch {
    return text
  }
}
