/**
 * 结构化 diff（B2）。
 *
 * 忽略键序与缩进；对象按并集比较，数组能按 id 匹配时按 id 匹配，
 * 否则按下标。输出 { op, path, from?, to? }，供人读摘要与 --json 共用。
 */

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function deepEqual(a, b) {
  if (a === b) return true
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
    return a.every((item, i) => deepEqual(item, b[i]))
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)])
    for (const key of keys) {
      if (!deepEqual(a[key], b[key])) return false
    }
    return true
  }
  return false
}

function join(path, key) {
  return path ? `${path}.${key}` : key
}

/** 数组里是否有稳定的 id 可用于配对。 */
function idMap(list) {
  if (!Array.isArray(list) || !list.length) return null
  const map = new Map()
  for (const item of list) {
    if (!isPlainObject(item) || typeof item.id !== 'string' || !item.id) return null
    if (map.has(item.id)) return null
    map.set(item.id, item)
  }
  return map
}

function diffArray(a, b, path, out) {
  const left = idMap(a)
  const right = idMap(b)
  if (left && right && (left.size > 1 || right.size > 1)) {
    const ids = [...new Set([...left.keys(), ...right.keys()])]
    for (const id of ids) {
      const at = `${path}[${id}]`
      if (!left.has(id)) out.push({ op: 'add', path: at, to: right.get(id) })
      else if (!right.has(id)) out.push({ op: 'remove', path: at, from: left.get(id) })
      else diffValue(left.get(id), right.get(id), at, out)
    }
    return
  }
  const length = Math.max(a.length, b.length)
  for (let i = 0; i < length; i += 1) {
    const at = `${path}[${i}]`
    if (i >= a.length) out.push({ op: 'add', path: at, to: b[i] })
    else if (i >= b.length) out.push({ op: 'remove', path: at, from: a[i] })
    else diffValue(a[i], b[i], at, out)
  }
}

function diffValue(a, b, path, out) {
  if (deepEqual(a, b)) return
  if (isPlainObject(a) && isPlainObject(b)) {
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()
    for (const key of keys) {
      const at = join(path, key)
      if (!(key in a)) out.push({ op: 'add', path: at, to: b[key] })
      else if (!(key in b)) out.push({ op: 'remove', path: at, from: a[key] })
      else diffValue(a[key], b[key], at, out)
    }
    return
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    diffArray(a, b, path, out)
    return
  }
  out.push({ op: 'set', path: path || '$', from: a, to: b })
}

export function structuralDiff(a, b) {
  const changes = []
  diffValue(a, b, '', changes)
  return changes
}

function short(value) {
  if (value === undefined) return '（缺失）'
  const text = JSON.stringify(value)
  return text === undefined ? String(value) : text
}

export function formatDiff(changes) {
  if (!changes.length) return '无差异'
  const lines = []
  for (const change of changes) {
    const mark = change.op === 'add' ? '+' : change.op === 'remove' ? '-' : '~'
    lines.push(`${mark} ${change.path}`)
    if (change.op === 'remove') lines.push(`  - ${short(change.from)}`)
    else if (change.op === 'add') lines.push(`  + ${short(change.to)}`)
    else {
      lines.push(`  - ${short(change.from)}`)
      lines.push(`  + ${short(change.to)}`)
    }
  }
  const counts = changes.reduce((acc, change) => {
    acc[change.op] += 1
    return acc
  }, { add: 0, remove: 0, set: 0 })
  lines.push('')
  lines.push(`共 ${changes.length} 处变化（修改 ${counts.set} · 新增 ${counts.add} · 删除 ${counts.remove}）`)
  return lines.join('\n')
}
