/** 声明式图形模板渲染（art / custom 共用）：{{path}}、{{#each path}}...{{/each}}、{{#if path}}...{{/if}} */

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function lookup(scope, path) {
  const raw = String(path ?? '').trim()
  if (!raw) return undefined
  if (raw === 'this' || raw === '.') return scope
  if (raw === '@index') return scope && typeof scope === 'object' ? scope.__index : undefined
  if (raw === '@first') return scope && typeof scope === 'object' ? scope.__first : undefined
  if (raw === '@last') return scope && typeof scope === 'object' ? scope.__last : undefined
  const parts = []
  const re = /([^.[\]]+)|\[(\d+)\]/g
  let m
  while ((m = re.exec(raw))) parts.push(m[1] !== undefined ? m[1] : Number(m[2]))
  let cur = scope
  for (const key of parts) {
    if (cur == null) return undefined
    if (typeof cur !== 'object' || !Object.prototype.hasOwnProperty.call(cur, key)) return undefined
    cur = cur[key]
  }
  return cur
}

function scopesFor(node, extra = null) {
  const base = node && typeof node === 'object' ? node : {}
  const vars = base.vars && typeof base.vars === 'object' && !Array.isArray(base.vars) ? base.vars : {}
  const data = base.data && typeof base.data === 'object' && !Array.isArray(base.data) ? base.data : {}
  return extra ? { ...base, ...vars, ...data, ...extra } : { ...base, ...vars, ...data }
}

function truthy(value) {
  if (Array.isArray(value)) return value.length > 0
  if (value === null || value === undefined || value === false || value === '' || value === 0) return false
  return true
}

function formatValue(value) {
  if (value === null || value === undefined) return ''
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : String(Math.round(value * 1000) / 1000)
  if (typeof value === 'object') return esc(JSON.stringify(value))
  return esc(String(value))
}

export function renderArtTemplate(template, node) {
  let out = String(template ?? '')
  if (!out) return ''
  // 条件块（不支持嵌套，够用且安全）
  out = out.replace(/\{\{#if\s+([^}]+)\}\}([\s\S]*?)\{\{\/if\}\}/g, (_m, path, inner) => (
    truthy(lookup(scopesFor(node), path)) ? inner : ''
  ))
  // 列表块
  out = out.replace(/\{\{#each\s+([^}]+)\}\}([\s\S]*?)\{\{\/each\}\}/g, (_m, path, inner) => {
    const list = lookup(scopesFor(node), path)
    if (!Array.isArray(list)) return ''
    return list.map((item, index) => {
      const extra = item && typeof item === 'object' && !Array.isArray(item)
        ? { ...item, this: item, __index: index, __first: index === 0, __last: index === list.length - 1 }
        : { this: item, __index: index, __first: index === 0, __last: index === list.length - 1 }
      const body = inner.replace(/\{\{\s*([^#\/}][^}]*)\s*\}\}/g, (_x, expr) => formatValue(lookup(scopesFor(node, extra), expr)))
      return body
    }).join('')
  })
  // 普通占位符
  out = out.replace(/\{\{\s*([^#\/}][^}]*)\s*\}\}/g, (_m, expr) => formatValue(lookup(scopesFor(node), expr)))
  return out
}
