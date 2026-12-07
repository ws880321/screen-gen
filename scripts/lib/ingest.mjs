/**
 * 通用数据读取：把用户手上的各种格式统一成 records 数组。
 *
 * 支持（按内容自动识别，不依赖扩展名）：
 *   - JSON：数组 / { records|rows|data|items|list: [...] } / 列式对象
 *   - JSON Lines：每行一个对象
 *   - CSV / TSV / 分号 / 竖线分隔（带引号转义）
 *   - Markdown 表格
 *   - 问答文本：`问题：xxx` 后面的 JSONL / Markdown 表格 / CSV 都会被收下，
 *     每条记录带一个 `问题` 字段，derive 可以按问题筛选
 *   - .xlsx：调用系统 unzip 读取第一个工作表（可选，没有 unzip 时给提示）
 *
 * 输出的记录保持“原样”：不猜测日期、不把 "007" 变成 7。
 * 数值解析交给 derive / audit 共用的 parseNumber。
 */

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const QUESTION_RE = /^\s*(?:问题|提问|Q)\s*[:：]\s*(.+?)\s*$/
const ANSWER_RE = /^\s*(?:回答|答案|A)\s*[:：]/
const EMPTY_VALUES = new Set(['', '-', '--', '—', 'N/A', 'n/a', 'NA', 'null', 'NULL'])
const NUMERIC_RE = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/

function stripBom(text) {
  return text.charCodeAt(0) === 0xFEFF ? text.slice(1) : text
}

function cellValue(raw) {
  const text = String(raw ?? '').trim()
  if (EMPTY_VALUES.has(text)) return null
  // 保留 "007" 这类编号；其余纯数字转成 number，便于直接读取
  if (NUMERIC_RE.test(text) && String(Number(text)) === text) return Number(text)
  return text
}

function dedupeKeys(header) {
  const seen = new Map()
  return header.map((name, index) => {
    const base = String(name ?? '').trim() || `列${index + 1}`
    const count = seen.get(base) || 0
    seen.set(base, count + 1)
    return count ? `${base}_${count + 1}` : base
  })
}

const LNG_KEYS = new Set(['lng', 'lon', 'long', 'longitude', '经度'])
const LAT_KEYS = new Set(['lat', 'latitude', '纬度'])

/** 表头含经度/纬度时补一列标准化 lng/lat，方便后续地图直接读取。 */
function addGeoFields(records) {
  if (!records.length) return records
  const first = records[0] || {}
  const lngKey = Object.keys(first).find(key => LNG_KEYS.has(String(key).trim().toLowerCase()))
  const latKey = Object.keys(first).find(key => LAT_KEYS.has(String(key).trim().toLowerCase()))
  if (!lngKey || !latKey) return records
  for (const record of records) {
    if (record.lng === undefined && record[lngKey] !== null && record[lngKey] !== '') record.lng = Number(record[lngKey])
    if (record.lat === undefined && record[latKey] !== null && record[latKey] !== '') record.lat = Number(record[latKey])
  }
  return records
}

function tableToRecords(header, rows) {
  const keys = dedupeKeys(header)
  const records = rows.map((cells) => {
    const record = {}
    for (let i = 0; i < Math.max(keys.length, cells.length); i += 1) {
      const key = keys[i] ?? `列${i + 1}`
      record[key] = cellValue(cells[i])
    }
    return record
  })
  return addGeoFields(records)
}

function ringCentroid(ring) {
  const points = (ring || []).filter(point => Array.isArray(point) && point.length >= 2)
  if (!points.length) return null
  const sum = points.reduce((acc, point) => [acc[0] + Number(point[0]), acc[1] + Number(point[1])], [0, 0])
  return [sum[0] / points.length, sum[1] / points.length]
}

function geoFeatureRecord(feature) {
  if (!feature || typeof feature !== 'object') return null
  const properties = feature.properties && typeof feature.properties === 'object' ? feature.properties : {}
  const record = { ...properties }
  const name = properties.name || properties.NAME || properties.名称 || properties.label
  if (name && record.name === undefined) record.name = name
  const geometry = feature.geometry
  if (geometry && typeof geometry === 'object') {
    let point = null
    if (geometry.type === 'Point') point = geometry.coordinates
    else if (geometry.type === 'MultiPoint') point = geometry.coordinates?.[0]
    else if (geometry.type === 'Polygon') point = ringCentroid(geometry.coordinates?.[0])
    else if (geometry.type === 'MultiPolygon') point = ringCentroid(geometry.coordinates?.[0]?.[0])
    if (Array.isArray(point) && point.length >= 2) {
      if (record.lng === undefined) record.lng = Number(point[0])
      if (record.lat === undefined) record.lat = Number(point[1])
    }
    if (record.geometry === undefined) record.geometry = geometry.type
  }
  return record
}

/* ---------------- 分隔符文本 ---------------- */

function splitDelimited(text, delimiter) {
  const rows = []
  let row = []
  let field = ''
  let quoted = false
  let i = 0
  while (i < text.length) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue }
        quoted = false
        i += 1
        continue
      }
      field += ch
      i += 1
      continue
    }
    // 只有字段开头的引号才进入引号模式；字段中间的 " 按字面量处理
    // （真实导出里常见 5"、昵称里的引号，不能让它们吞掉后面的行）
    if (ch === '"' && field === '') { quoted = true; i += 1; continue }
    if (ch === delimiter) { row.push(field); field = ''; i += 1; continue }
    if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i += 1; continue }
    if (ch === '\r') { i += 1; continue }
    field += ch
    i += 1
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row) }
  return rows.filter(cells => cells.some(cell => String(cell).trim() !== ''))
}

function detectDelimiter(text) {
  const firstLine = text.split(/\r?\n/).find(line => line.trim() !== '') || ''
  const candidates = [',', '\t', ';', '|']
  const counts = candidates.map((delimiter) => {
    let count = 0
    let quoted = false
    for (const ch of firstLine) {
      if (ch === '"') quoted = !quoted
      else if (!quoted && ch === delimiter) count += 1
    }
    return { delimiter, count }
  })
  counts.sort((a, b) => b.count - a.count)
  return counts[0].count > 0 ? counts[0].delimiter : null
}

function parseDelimited(text, delimiter) {
  const rows = splitDelimited(text, delimiter)
  if (rows.length < 2) return null
  const header = rows[0]
  return tableToRecords(header, rows.slice(1))
}

/* ---------------- Markdown ---------------- */

function splitPipe(line) {
  let text = line.trim()
  if (text.startsWith('|')) text = text.slice(1)
  if (text.endsWith('|') && !text.endsWith('\\|')) text = text.slice(0, -1)
  const cells = []
  let current = ''
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '\\' && text[i + 1] === '|') { current += '|'; i += 1; continue }
    if (text[i] === '|') { cells.push(current.trim()); current = ''; continue }
    current += text[i]
  }
  cells.push(current.trim())
  return cells
}

/**
 * Markdown 表格分隔行：`--- | ---`、`| :--- | ---: |`、`| --- |`。
 * 逐格校验，不用带重叠量词的整行正则（长虚线会指数回溯）。
 */
function isSeparatorLine(line) {
  const text = String(line || '').trim()
  if (!text.includes('-') || !/^[|\s:-]+$/.test(text)) return false
  const cells = text.replace(/^\|/, '').replace(/\|$/, '').split('|')
  return cells.length > 0 && cells.every(cell => /^\s*:?-+:?\s*$/.test(cell))
}

export function parseMarkdownTables(text) {
  const lines = text.split(/\r?\n/)
  const tables = []
  let i = 0
  while (i < lines.length) {
    const headerLine = lines[i]
    const separator = lines[i + 1]
    // 表头可以带首尾竖线，也可以写成「团队 | 出勤」
    if (headerLine.includes('|') && separator && isSeparatorLine(separator)) {
      const header = splitPipe(headerLine)
      const rows = []
      i += 2
      while (i < lines.length && lines[i].includes('|') && !isSeparatorLine(lines[i])) {
        rows.push(splitPipe(lines[i]))
        i += 1
      }
      if (rows.length) tables.push({ header, rows })
      continue
    }
    i += 1
  }
  return tables
}

/* ---------------- JSON ---------------- */

/** { tables: { name: { type, columns, rows } } } → [[name, table]]，便于逐表导出。 */
function tableEntriesFromJson(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
  const tables = parsed.tables
  if (!tables || typeof tables !== 'object' || Array.isArray(tables)) return null
  const entries = Object.entries(tables).filter(([, table]) => table && Array.isArray(table.rows))
  return entries.length ? entries : null
}

/** 维度表按 <X>ID → <X>名称 建立查找表，事实行可因此带上可读名称。 */
function dimensionLookups(entries) {
  const lookups = []
  for (const [, table] of entries) {
    const rows = table.rows ?? []
    if (!rows.length) continue
    const columns = Array.isArray(table.columns) && table.columns.length
      ? table.columns
      : Object.keys(rows[0] ?? {})
    const keyColumn = columns.find(name => /ID$/i.test(String(name)))
    const labelColumn = columns.find(name => /(名称|名字)$/.test(String(name)) || /^name$/i.test(String(name)))
    if (!keyColumn || !labelColumn)
      continue
    const map = new Map()
    for (const row of rows) {
      const key = row?.[keyColumn]
      const label = row?.[labelColumn]
      if (key !== undefined && key !== null && label !== undefined && label !== null)
        map.set(String(key), label)
    }
    if (map.size) lookups.push({ keyColumn, labelColumn, map })
  }
  return lookups
}

function enrichRows(rows, entries) {
  const lookups = dimensionLookups(entries)
  if (!lookups.length) return rows
  return rows.map((row) => {
    if (!row || typeof row !== 'object') return row
    let out = row
    for (const { keyColumn, labelColumn, map } of lookups) {
      if (out[labelColumn] !== undefined && out[labelColumn] !== null) continue
      const label = map.get(String(out[keyColumn]))
      if (label === undefined) continue
      if (out === row) out = { ...row }
      out[labelColumn] = label
    }
    return out
  })
}

/** 一份文件包含多张表时，事实表行合并为 records，全部表同时放进 datasets。 */
function tablesToRecords(entries) {
  const factRows = entries.filter(([, table]) => table.type === 'fact').flatMap(([, table]) => table.rows)
  const rows = factRows.length ? factRows : entries.flatMap(([, table]) => table.rows)
  return enrichRows(rows, entries)
}

function datasetsFromJson(parsed) {
  const entries = tableEntriesFromJson(parsed)
  if (!entries) return undefined
  return Object.fromEntries(entries.map(([name, table]) => [name, table.rows]))
}

function recordsFromJson(parsed) {
  if (parsed && typeof parsed === 'object' && parsed.type === 'FeatureCollection' && Array.isArray(parsed.features)) {
    return parsed.features.map(geoFeatureRecord).filter(Boolean)
  }
  if (parsed && typeof parsed === 'object' && parsed.type === 'Feature') {
    const record = geoFeatureRecord(parsed)
    return record ? [record] : []
  }
  if (Array.isArray(parsed)) {
    return parsed.map((item) => {
      if (item && typeof item === 'object' && !Array.isArray(item)) return item
      if (Array.isArray(item)) return { value: item }
      return { value: item }
    })
  }
  if (parsed && typeof parsed === 'object') {
    const tableEntries = tableEntriesFromJson(parsed)
    if (tableEntries) return tablesToRecords(tableEntries)
    for (const key of ['records', 'rows', 'data', 'items', 'list', 'results']) {
      if (Array.isArray(parsed[key])) return recordsFromJson(parsed[key])
    }
    const values = Object.values(parsed)
    if (values.length && values.every(Array.isArray)) {
      // 列式对象：{ team: [...], value: [...] } → 按行合并
      const length = Math.max(...values.map(v => v.length))
      return Array.from({ length }, (_, index) => {
        const record = {}
        for (const [key, list] of Object.entries(parsed)) record[key] = list[index] ?? null
        return record
      })
    }
    return [parsed]
  }
  return []
}

function parseJsonLines(text) {
  const records = []
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed) continue
    if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null
    let parsed
    try {
      parsed = JSON.parse(trimmed.replace(/,\s*$/, ''))
    }
    catch {
      return null
    }
    if (Array.isArray(parsed)) records.push(...recordsFromJson(parsed))
    else if (parsed && typeof parsed === 'object') records.push(parsed)
  }
  return records.length ? records : null
}

/* ---------------- 通用文本块 ---------------- */

/**
 * 从一段文本里取记录，按 json → jsonl → markdown → csv 的顺序尝试。
 * @returns {{records: object[], format: string} | null}
 */
export function parseBlock(text, options = {}) {
  const content = stripBom(String(text ?? '')).trim()
  if (!content) return null

  if (content.startsWith('{') || content.startsWith('[')) {
    try {
      const parsed = JSON.parse(content)
      const datasets = datasetsFromJson(parsed)
      return { records: recordsFromJson(parsed), format: 'json', ...(datasets ? { datasets } : {}) }
    }
    catch {
      const records = parseJsonLines(content)
      if (records) return { records, format: 'jsonl' }
    }
  }

  const tables = parseMarkdownTables(content)
  if (tables.length) {
    const index = Number.isFinite(options.table) ? Math.max(0, Math.floor(options.table)) : 0
    const table = tables[Math.min(index, tables.length - 1)]
    return { records: tableToRecords(table.header, table.rows), format: 'markdown', tables: tables.length }
  }

  const delimiter = options.delimiter || detectDelimiter(content)
  if (delimiter) {
    const rows = parseDelimited(content, delimiter)
    if (rows) {
      const format = delimiter === '\t' ? 'tsv' : delimiter === ',' ? 'csv' : 'dsv'
      return { records: rows, format }
    }
  }
  return null
}

/* ---------------- 问答文本 ---------------- */

function splitQaBlocks(text) {
  const lines = text.split(/\r?\n/)
  const blocks = []
  let current = null
  for (const line of lines) {
    const match = line.match(QUESTION_RE)
    if (match) {
      current = { question: match[1], lines: [] }
      blocks.push(current)
      continue
    }
    if (ANSWER_RE.test(line)) continue
    if (current) current.lines.push(line)
  }
  return blocks
}

function ingestQa(text, options, warnings) {
  const blocks = splitQaBlocks(text)
  if (!blocks.length) return null
  const questionField = options.questionField || '问题'
  const records = []
  const formats = new Set()
  for (const block of blocks) {
    const parsed = parseBlock(block.lines.join('\n'), options)
    if (!parsed || !parsed.records.length) continue
    formats.add(parsed.format)
    for (const record of parsed.records) {
      if (record && typeof record === 'object') {
        if (!(questionField in record)) record[questionField] = block.question
        records.push(record)
      }
    }
  }
  if (!records.length) return null
  if (blocks.length > 1) {
    warnings.push(`问答文本包含 ${blocks.length} 段，已合并 ${records.length} 条记录并加上「${questionField}」字段`)
  }
  return { records, format: `qa+${[...formats].join('/')}`, questions: blocks.map(b => b.question) }
}

/* ---------------- xlsx（可选，依赖系统 unzip） ---------------- */

function unzipEntry(file, entry) {
  return execFileSync('unzip', ['-p', file, entry], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
}

function xmlUnescape(value) {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&amp;/g, '&')
}

function columnIndex(ref) {
  const letters = (ref.match(/^[A-Z]+/i) || [''])[0].toUpperCase()
  let index = 0
  for (const ch of letters) index = index * 26 + (ch.charCodeAt(0) - 64)
  return index - 1
}

function parseSheetXml(xml, shared) {
  const rows = []
  for (const match of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells = []
    for (const cell of match[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
      const attrs = cell[1]
      const ref = (attrs.match(/\br="([A-Z]+\d+)"/i) || [])[1]
      const type = (attrs.match(/\bt="([^"]+)"/) || [])[1]
      let value = null
      if (type === 'inlineStr') {
        const text = [...cell[2].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(m => m[1]).join('')
        value = xmlUnescape(text)
      }
      else {
        const raw = (cell[2].match(/<v[^>]*>([\s\S]*?)<\/v>/) || [])[1]
        if (raw !== undefined) {
          value = type === 's' ? shared[Number(raw)] ?? null : xmlUnescape(raw)
          if (type === 'b') value = value === '1'
        }
      }
      const index = ref ? columnIndex(ref) : cells.length
      while (cells.length < index) cells.push(null)
      cells[index] = value
    }
    if (cells.some(cell => cell !== null && cell !== '')) rows.push(cells)
  }
  return rows
}

export function readXlsx(file) {
  try {
    const entries = execFileSync('unzip', ['-Z1', file], { encoding: 'utf8' })
      .split(/\r?\n/)
      .filter(Boolean)
    const sharedEntry = entries.find(name => /^xl\/sharedStrings\.xml$/.test(name))
    const sheetEntry = entries.filter(name => /^xl\/worksheets\/sheet\d+\.xml$/.test(name)).sort()[0]
    if (!sheetEntry) throw new Error('没有工作表')
    const shared = []
    if (sharedEntry) {
      const xml = unzipEntry(file, sharedEntry)
      for (const match of xml.matchAll(/<si[^>]*>([\s\S]*?)<\/si>/g)) {
        const text = [...match[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(m => m[1]).join('')
        shared.push(xmlUnescape(text))
      }
    }
    const rows = parseSheetXml(unzipEntry(file, sheetEntry), shared)
    if (rows.length < 2) throw new Error('工作表至少需要表头和一行数据')
    return tableToRecords(rows[0], rows.slice(1))
  }
  catch (e) {
    if (e.code === 'ENOENT') {
      throw new Error('读取 xlsx 需要系统 unzip 命令；也可以先另存为 CSV')
    }
    throw new Error(`xlsx 解析失败：${e.message}`)
  }
}

/* ---------------- 入口 ---------------- */

function byExtension(file) {
  const ext = path.extname(file).toLowerCase()
  if (ext === '.json') return 'json'
  if (ext === '.jsonl' || ext === '.ndjson') return 'jsonl'
  if (ext === '.csv') return 'csv'
  if (ext === '.tsv' || ext === '.tab') return 'tsv'
  if (ext === '.md' || ext === '.markdown') return 'markdown'
  if (ext === '.xlsx') return 'xlsx'
  return null
}

/**
 * @param {string} text
 * @param {{format?:string, table?:number, questionField?:string, delimiter?:string}} [options]
 * @returns {{records:object[], format:string, warnings:string[]}}
 */
export function ingestText(text, options = {}) {
  const warnings = []
  const input = stripBom(String(text ?? ''))
  if (!input.trim()) throw new Error('数据为空')

  const format = options.format || null
  if (format === 'xlsx') throw new Error('xlsx 是二进制格式，请用 ingestFile()')
  if (format === 'json' || format === 'jsonl') {
    const parsed = format === 'json'
      ? (() => {
          try {
            const value = JSON.parse(input)
            const datasets = datasetsFromJson(value)
            return { records: recordsFromJson(value), format: 'json', ...(datasets ? { datasets } : {}) }
          }
          catch (e) { throw new Error(`JSON 解析失败：${e.message}`) }
        })()
      : (() => {
          const records = parseJsonLines(input)
          if (!records) throw new Error('JSONL 解析失败：每行必须是完整 JSON 对象')
          return { records, format: 'jsonl' }
        })()
    return { records: parsed.records, format: parsed.format, warnings, ...(parsed.datasets ? { datasets: parsed.datasets } : {}) }
  }
  if (format === 'markdown' || format === 'md') {
    const tables = parseMarkdownTables(input)
    if (!tables.length) throw new Error('没有找到 Markdown 表格（需要表头 + |---| 分隔行）')
    const index = Number.isFinite(options.table) ? Math.max(0, Math.floor(options.table)) : 0
    if (tables.length > 1) warnings.push(`检测到 ${tables.length} 个表格，使用第 ${index + 1} 个（可用 --table 切换）`)
    const table = tables[Math.min(index, tables.length - 1)]
    return { records: tableToRecords(table.header, table.rows), format: 'markdown', warnings }
  }
  if (format === 'csv' || format === 'tsv' || format === 'dsv') {
    const delimiter = options.delimiter || (format === 'tsv' ? '\t' : ',')
    const rows = parseDelimited(input, delimiter)
    if (!rows) throw new Error('CSV 至少需要表头和一行数据')
    return { records: rows, format, warnings }
  }

  // 自动识别：先看问答文本，再交给通用块解析
  const blocks = splitQaBlocks(input)
  if (blocks.length) {
    const qa = ingestQa(input, options, warnings)
    if (qa) return { records: qa.records, format: qa.format, warnings, questions: qa.questions }
    throw new Error('识别到问答文本，但每个问答段里都没有找到 JSON / 表格 / CSV 数据')
  }
  const parsed = parseBlock(input, options)
  if (!parsed) throw new Error('无法识别数据格式（支持 JSON / JSONL / CSV / TSV / Markdown 表格 / 问答文本 / xlsx）')
  if (parsed.tables > 1) warnings.push(`检测到 ${parsed.tables} 个表格，使用第 1 个（可用 --table 切换）`)
  return { records: parsed.records, format: parsed.format, warnings, ...(parsed.datasets ? { datasets: parsed.datasets } : {}) }
}

/** @returns {{records:object[], format:string, warnings:string[], file:string}} */
export function ingestFile(file, options = {}) {
  const target = path.resolve(file)
  const kind = options.format || byExtension(target)
  if (kind === 'xlsx') {
    return { records: readXlsx(target), format: 'xlsx', warnings: [], file: target }
  }
  const text = fs.readFileSync(target, 'utf8')
  // 扩展名只是提示：聊天记录常存成 .md，里面的「问题：」应优先于扩展名识别
  const resolved = options.format || (kind === 'markdown' && splitQaBlocks(text).length ? null : kind)
  return { ...ingestText(text, { ...options, format: resolved }), file: target }
}

/**
 * 把某一列里的 JSON 对象 / 对象数组展开成多条记录。
 *
 * 常见于问答表或 xlsx：一行是「问题 + 一坨 JSON 字符串」，真正的明细在里面。
 * 同一行的其它字段会复制到每条展开后的记录；同名字段以内层为准；空单元格跳过。
 * 解析失败直接报错并带行号，不静默丢数据。
 * @returns {{records: object[], expanded: number, skipped: number, warnings: string[]}}
 */
export function expandRecords(records, field) {
  const name = String(field || '').trim()
  if (!name) throw new Error('expand 需要指定字段名')
  const warnings = []
  if (!records.some(record => record && typeof record === 'object' && Object.prototype.hasOwnProperty.call(record, name))) {
    const known = listFields(records)
    throw new Error(`记录里没有字段「${name}」，可用字段：${known.join(', ') || '(无)'}`)
  }
  const out = []
  let skipped = 0
  records.forEach((record, index) => {
    if (!record || typeof record !== 'object') {
      skipped += 1
      return
    }
    let value = record[name]
    if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) {
      skipped += 1
      return
    }
    if (typeof value === 'string') {
      const text = value.trim()
      try {
        value = JSON.parse(text)
      }
      catch {
        throw new Error(`第 ${index + 1} 条记录的「${name}」不是合法 JSON：${text.slice(0, 60)}${text.length > 60 ? '…' : ''}`)
      }
    }
    const items = Array.isArray(value) ? value : [value]
    if (!items.length) {
      skipped += 1
      return
    }
    const siblings = { ...record }
    delete siblings[name]
    for (const item of items) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new Error(`第 ${index + 1} 条记录的「${name}」包含非对象元素，expand 只支持对象或对象数组`)
      }
      out.push({ ...siblings, ...item })
    }
  })
  if (!out.length) throw new Error(`「${name}」没有可展开的对象，检查字段名或数据内容`)
  if (skipped) warnings.push(`「${name}」有 ${skipped} 行为空，已跳过`)
  return { records: out, expanded: out.length, skipped, warnings }
}

/** 记录里出现过的字段（保持首次出现顺序） */
export function listFields(records) {
  const fields = []
  const seen = new Set()
  for (const record of records) {
    if (!record || typeof record !== 'object') continue
    for (const key of Object.keys(record)) {
      if (seen.has(key)) continue
      seen.add(key)
      fields.push(key)
    }
  }
  return fields
}
