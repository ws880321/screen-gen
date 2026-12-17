/**
 * 数据体检 / 契约校验 / 数据 diff（v8 Phase 1-2）。
 * 只依赖记录数组，零外部依赖。
 */

import { parseNumber } from './numbers.mjs'

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function strictNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string') return null
  const text = value.trim().replace(/,/g, '')
  if (!/^-?\d+(?:\.\d+)?$/.test(text)) return null
  return Number(text)
}

function parseDate(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (value >= 1e12) return new Date(value)
    if (value >= 1e9) return new Date(value * 1000)
    if (value >= 20000 && value < 80000) return new Date(Date.UTC(1899, 11, 30) + Math.round(value) * 86400000)
    return null
  }
  const text = String(value ?? '').trim()
  if (!text) return null
  if (!/^\d{4}[-/.]\d{1,2}(?:[-/.]\d{1,2})?|\d{4}年\d{1,2}月|\d{4}\d{2}\d{2}/.test(text)) return null
  const t = Date.parse(text.replace(/[年月]/g, '-').replace(/日/g, '').replace(/\//g, '-'))
  return Number.isNaN(t) ? null : new Date(t)
}

function valuesOf(records, field) {
  return records.map(row => (row && Object.prototype.hasOwnProperty.call(row, field) ? row[field] : undefined))
}

function isBlank(value) {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '')
}

function inferFieldProfile(records, field) {
  const values = valuesOf(records, field)
  let nonNull = 0
  let numeric = 0
  let dates = 0
  let booleans = 0
  const distinct = new Set()
  for (const value of values) {
    if (isBlank(value)) continue
    nonNull += 1
    if (strictNumber(value) != null) numeric += 1
    if (typeof value === 'boolean' || /^(true|false)$/i.test(String(value).trim())) booleans += 1
    if (parseDate(value)) dates += 1
    distinct.add(String(value))
  }
  let type = 'string'
  if (nonNull === 0) type = 'empty'
  else if (numeric === nonNull) type = 'number'
  else if (dates === nonNull) type = 'date'
  else if (booleans === nonNull) type = 'boolean'
  else if (numeric > 0 || dates > 0) type = 'mixed'
  const profile = {
    field,
    type,
    nonNull,
    nullCount: values.length - nonNull,
    nullRate: values.length ? Number(((values.length - nonNull) / values.length).toFixed(3)) : 0,
    distinct: distinct.size,
    samples: [...new Set(values.filter(v => !isBlank(v)).map(v => String(v)))].slice(0, 5),
  }
  if (type === 'number' || (type === 'mixed' && numeric > 0)) {
    const nums = values.map(strictNumber).filter(n => n != null)
    if (nums.length) {
      const sum = nums.reduce((a, b) => a + b, 0)
      profile.numeric = {
        min: Math.min(...nums) === -Infinity ? null : Number(Math.min(...nums).toFixed(6)),
        max: Math.max(...nums) === -Infinity ? null : Number(Math.max(...nums).toFixed(6)),
        mean: Number((sum / nums.length).toFixed(6)),
        sum: Number(sum.toFixed(6)),
        count: nums.length,
      }
    }
  }
  if (type === 'date' || (type === 'mixed' && dates > 0)) {
    const ds = values.map(parseDate).filter(Boolean).map(d => d.toISOString())
    if (ds.length) {
      ds.sort()
      profile.dateRange = { min: ds[0], max: ds[ds.length - 1] }
    }
  }
  return profile
}

/** 数据体检：字段类型/空值/重复/主键候选 + 健康分 */
export function profileRecords(records) {
  const rows = Array.isArray(records) ? records : []
  const warnings = []
  if (!rows.length) {
    return { count: 0, fields: [], duplicates: 0, duplicateRows: 0, primaryKeyCandidates: [], warnings: ['records 为空'], health: 0 }
  }
  const fields = []
  const keys = new Set()
  for (const row of rows) {
    if (!isPlainObject(row)) continue
    for (const key of Object.keys(row)) keys.add(key)
  }
  for (const field of keys) fields.push(inferFieldProfile(rows, field))

  const seen = new Map()
  let duplicateRows = 0
  for (const row of rows) {
    let signature = ''
    try { signature = JSON.stringify(row) } catch { signature = String(row) }
    const count = (seen.get(signature) || 0) + 1
    seen.set(signature, count)
    if (count > 1) duplicateRows += 1
  }
  const duplicates = [...seen.values()].filter(count => count > 1).length

  const primaryKeyCandidates = fields
    .filter(field => field.nonNull === rows.length && field.distinct === rows.length)
    .sort((a, b) => {
      const score = f => (/(?:^id$|_id$|^编号|^代码|^key$|^sku|^name$)/i.test(f.field) ? 0 : 1)
      return score(a) - score(b)
    })
    .map(field => field.field)

  let health = 100
  for (const field of fields) {
    if (field.type === 'empty') { warnings.push(`字段 "${field.field}" 全部为空`); health -= 15 }
    else if (field.type === 'mixed') { warnings.push(`字段 "${field.field}" 类型混杂（数值/日期/文本混合）`); health -= 8 }
    else if (field.nullRate >= 0.5) { warnings.push(`字段 "${field.field}" 空值率 ${(field.nullRate * 100).toFixed(0)}%`); health -= 10 }
    else if (field.nullRate >= 0.2) { warnings.push(`字段 "${field.field}" 空值率 ${(field.nullRate * 100).toFixed(0)}%`); health -= 4 }
  }
  if (duplicateRows > 0) { warnings.push(`完全重复行 ${duplicateRows} 条（${duplicates} 组）`); health -= Math.min(20, duplicateRows) }
  if (!fields.some(field => field.type === 'number')) { warnings.push('没有识别到数值字段'); health -= 5 }
  return {
    count: rows.length,
    fields,
    duplicates,
    duplicateRows,
    primaryKeyCandidates,
    warnings,
    health: Math.max(0, Math.round(health)),
  }
}

function matchesContractType(value, type) {
  if (type === 'number') return strictNumber(value) != null
  if (type === 'integer') { const n = strictNumber(value); return n != null && Number.isInteger(n) }
  if (type === 'boolean') return typeof value === 'boolean' || /^(true|false)$/i.test(String(value).trim())
  if (type === 'date') return parseDate(value) != null
  if (type === 'string') return typeof value === 'string'
  return true
}

/**
 * 数据契约校验。
 * contract:
 * {
 *   minRows?: number,
 *   fields: { 字段名: { type?: 'number'|'integer'|'string'|'date'|'boolean', required?: boolean, min?: number, max?: number, enum?: [], nullable?: boolean } },
 *   unique?: ['id'], allowExtra?: boolean
 * }
 */
export function checkContract(records, contract = {}) {
  const errors = []
  const warnings = []
  const rows = Array.isArray(records) ? records : []
  if (!isPlainObject(contract)) return { ok: false, errors: ['contract 必须是对象'], warnings, score: 0, checkedRows: rows.length }
  if (Number.isFinite(contract.minRows) && rows.length < contract.minRows) {
    errors.push(`数据行数 ${rows.length} 少于契约要求 ${contract.minRows}`)
  }
  if (Number.isFinite(contract.maxRows) && rows.length > contract.maxRows) {
    warnings.push(`数据行数 ${rows.length} 超过契约上限 ${contract.maxRows}`)
  }
  const fields = isPlainObject(contract.fields) ? contract.fields : {}
  for (const [field, rule] of Object.entries(fields)) {
    if (!isPlainObject(rule)) { errors.push(`contract.fields.${field} 必须是对象`); continue }
    const values = valuesOf(rows, field)
    const blanks = values.filter(isBlank).length
    if (rule.required && blanks > 0) errors.push(`必填字段 "${field}" 缺少 ${blanks} 行`)
    if (rule.type) {
      const bad = values.filter((v, index) => {
        if (isBlank(v)) return rule.nullable === true ? false : rule.required === true
        return !matchesContractType(v, rule.type)
      }).length
      if (bad > 0) errors.push(`字段 "${field}" 期望 ${rule.type}，有 ${bad} 行不匹配`)
    }
    if (Number.isFinite(rule.min) || Number.isFinite(rule.max)) {
      const nums = values.map(strictNumber).filter(n => n != null)
      const low = nums.filter(n => Number.isFinite(rule.min) && n < rule.min).length
      const high = nums.filter(n => Number.isFinite(rule.max) && n > rule.max).length
      if (low) errors.push(`字段 "${field}" 有 ${low} 行低于最小值 ${rule.min}`)
      if (high) errors.push(`字段 "${field}" 有 ${high} 行高于最大值 ${rule.max}`)
    }
    if (Array.isArray(rule.enum) && rule.enum.length) {
      const allowed = new Set(rule.enum.map(String))
      const bad = values.filter(v => !isBlank(v) && !allowed.has(String(v))).length
      if (bad) errors.push(`字段 "${field}" 有 ${bad} 行不在枚举范围内`)
    }
  }
  if (!contract.allowExtra) {
    const known = new Set(Object.keys(fields))
    if (known.size) {
      const extras = new Set()
      for (const row of rows) for (const key of Object.keys(row || {})) if (!known.has(key)) extras.add(key)
      if (extras.size) warnings.push(`存在契约外字段：${[...extras].join(', ')}`)
    }
  }
  const uniqueFields = Array.isArray(contract.unique) ? contract.unique : contract.unique ? [contract.unique] : []
  for (const field of uniqueFields) {
    const seen = new Map()
    let dup = 0
    for (const row of rows) {
      const value = row?.[field]
      if (isBlank(value)) continue
      const key = String(value)
      const count = (seen.get(key) || 0) + 1
      seen.set(key, count)
      if (count === 2) dup += 1
    }
    if (dup) errors.push(`字段 "${field}" 需要唯一，有 ${dup} 个重复值`)
  }
  const totalChecks = Math.max(1, Object.keys(fields).length * 2 + uniqueFields.length + 2)
  const penalty = Math.min(totalChecks, errors.length * 2 + warnings.length * 0.5)
  const score = Math.round((1 - penalty / totalChecks) * 100)
  return { ok: errors.length === 0, errors, warnings, score: Math.max(0, score), checkedRows: rows.length, checkedFields: Object.keys(fields).length }
}

function rowSignature(row) {
  try { return JSON.stringify(row) } catch { return String(row) }
}

/** 数据 diff：按 key 做行级增删改；无 key 时整行比较并给字段级变化统计 */
export function diffRecords(oldRecords, newRecords, options = {}) {
  const before = Array.isArray(oldRecords) ? oldRecords : []
  const after = Array.isArray(newRecords) ? newRecords : []
  const keyField = options.key || null
  if (!keyField) {
    const beforeSet = new Map()
    for (const row of before) beforeSet.set(rowSignature(row), (beforeSet.get(rowSignature(row)) || 0) + 1)
    for (const row of after) {
      const sig = rowSignature(row)
      const count = beforeSet.get(sig) || 0
      if (count > 0) beforeSet.set(sig, count - 1)
    }
    let removed = 0
    for (const count of beforeSet.values()) removed += count
    let added = 0
    const matched = new Set()
    // 用计数法算 added：after 多出来的行
    const beforeCounts = new Map()
    for (const row of before) { const s = rowSignature(row); beforeCounts.set(s, (beforeCounts.get(s) || 0) + 1) }
    for (const row of after) {
      const s = rowSignature(row)
      const remain = beforeCounts.get(s) || 0
      if (remain > 0) beforeCounts.set(s, remain - 1)
      else added += 1
    }
    return {
      mode: 'row',
      key: null,
      before: before.length,
      after: after.length,
      added,
      removed,
      changed: 0,
      changedRows: [],
      schemaChanges: schemaDiff(before, after),
      warnings: ['未指定 --key，按整行比较；仅能统计完全相同的重复行增删'],
    }
  }
  const beforeMap = new Map()
  const afterMap = new Map()
  for (const row of before) {
    const key = row?.[keyField]
    if (!isBlank(key)) beforeMap.set(String(key), row)
  }
  for (const row of after) {
    const key = row?.[keyField]
    if (!isBlank(key)) afterMap.set(String(key), row)
  }
  const addedKeys = []
  const removedKeys = []
  const changed = []
  for (const [key, row] of afterMap) {
    if (!beforeMap.has(key)) { addedKeys.push(key); continue }
    const oldRow = beforeMap.get(key)
    const fields = new Set([...Object.keys(oldRow || {}), ...Object.keys(row || {})])
    const changes = {}
    for (const field of fields) {
      if (rowSignature(oldRow?.[field]) !== rowSignature(row?.[field])) changes[field] = { before: oldRow?.[field], after: row?.[field] }
    }
    if (Object.keys(changes).length) changed.push({ key, changes })
  }
  for (const key of beforeMap.keys()) if (!afterMap.has(key)) removedKeys.push(key)
  return {
    mode: 'key',
    key: keyField,
    before: beforeMap.size,
    after: afterMap.size,
    added: addedKeys.length,
    removed: removedKeys.length,
    changed: changed.length,
    addedKeys: addedKeys.slice(0, 50),
    removedKeys: removedKeys.slice(0, 50),
    changedRows: changed.slice(0, 50),
    schemaChanges: schemaDiff(before, after),
  }
}

function schemaDiff(before, after) {
  const fieldsBefore = new Set()
  const fieldsAfter = new Set()
  for (const row of before) for (const key of Object.keys(row || {})) fieldsBefore.add(key)
  for (const row of after) for (const key of Object.keys(row || {})) fieldsAfter.add(key)
  const added = [...fieldsAfter].filter(key => !fieldsBefore.has(key))
  const removed = [...fieldsBefore].filter(key => !fieldsAfter.has(key))
  return { addedFields: added, removedFields: removed }
}
