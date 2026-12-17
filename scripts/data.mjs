#!/usr/bin/env node
/**
 * 把任意格式的原始数据整理成 records JSON，供 render --data 使用。
 *
 * 用法：
 *   node scripts/data.mjs raw.csv --out data.json
 *   node scripts/data.mjs notes.md --table 1 --out data.json
 *   node scripts/data.mjs source-records.txt            # 直接打印 JSON
  node scripts/data.mjs inspect raw.csv --out profile.json
  node scripts/data.mjs contract raw.csv --contract contract.json
  node scripts/data.mjs diff old.json new.json --key id
 *
 * 输出结构：{ records: [...], format, source, count, fields }
 * 顶层字段都是标量/数组，不会污染 --data 的组件补丁解析。
 */

import fs from 'node:fs'
import path from 'node:path'
import { expandRecords, ingestFile, listFields } from './lib/ingest.mjs'
import { checkContract, diffRecords, profileRecords } from './lib/data-profile.mjs'

function usage() {
  console.log(`screen-gen data — 原始数据转 records

用法:
  node scripts/data.mjs <file> [选项]

选项:
  --format <f>       强制格式：json / jsonl / csv / tsv / markdown / xlsx
  --table <n>        Markdown 多表格时用第 n 个（从 0 开始）
  --delimiter <c>    自定义分隔符（支持 \\t）
  --question-field <name>  问答文本里的问题字段名（默认「问题」）
  --expand <field>   把该字段里的 JSON 对象/数组展开成多条记录
  --out <file>       写入文件（默认打印到标准输出）
  --compact          单行 JSON 输出
  -h, --help         显示帮助
`)
}

function parseArgs(argv) {
  const opts = { input: null, format: null, table: null, delimiter: null, questionField: null, expand: null, out: null, compact: false }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    switch (arg) {
      case '--format': opts.format = argv[++i]; break
      case '--table': opts.table = Number(argv[++i]); break
      case '--delimiter': opts.delimiter = String(argv[++i] ?? '').replace(/\\t/g, '\t'); break
      case '--question-field': opts.questionField = argv[++i]; break
      case '--expand': opts.expand = argv[++i]; break
      case '--out': opts.out = argv[++i]; break
      case '--compact': opts.compact = true; break
      case '-h':
      case '--help': usage(); process.exit(0); break
      default:
        if (arg.startsWith('-')) {
          console.error(`未知选项：${arg}`)
          usage()
          process.exit(2)
        }
        opts.input = arg
    }
  }
  return opts
}

function loadRecordsFile(file) {
  const abs = path.resolve(file)
  const text = fs.readFileSync(abs, 'utf8')
  try {
    const parsed = JSON.parse(text)
    if (Array.isArray(parsed)) return { records: parsed, source: path.relative(process.cwd(), abs) }
    if (Array.isArray(parsed?.records)) return { records: parsed.records, source: path.relative(process.cwd(), abs) }
    if (Array.isArray(parsed?.datasets?.records)) return { records: parsed.datasets.records, source: path.relative(process.cwd(), abs) }
  }
  catch { /* 非 JSON，交给 ingest */ }
  const ingested = ingestFile(abs)
  return { records: ingested.records, source: path.relative(process.cwd(), abs) }
}

function profileMarkdown(profile, source) {
  const lines = [`# 数据体检报告`, '', `- 文件：${source}`, `- 记录数：${profile.count}`, `- 健康分：${profile.health} / 100`, `- 重复行：${profile.duplicateRows}（${profile.duplicates} 组）`, `- 主键候选：${profile.primaryKeyCandidates.join(', ') || '—'}`, '']
  lines.push('| 字段 | 类型 | 非空 | 空值率 | 唯一值 | 范围 / 样例 |')
  lines.push('| --- | --- | --- | --- | --- | --- |')
  for (const field of profile.fields) {
    const range = field.numeric ? `${field.numeric.min} ~ ${field.numeric.max}` : field.dateRange ? `${field.dateRange.min} ~ ${field.dateRange.max}` : field.samples.slice(0, 3).join(' / ')
    lines.push(`| ${field.field} | ${field.type} | ${field.nonNull} | ${(field.nullRate * 100).toFixed(0)}% | ${field.distinct} | ${range} |`)
  }
  if (profile.warnings.length) lines.push('', '## 提示', '', ...profile.warnings.map(w => `- ${w}`))
  return `${lines.join('\n')}\n`
}

function runSubcommand(argv) {
  const sub = argv[0]
  const rest = argv.slice(1)
  if (sub === 'inspect') {
    const opts = { input: null, out: null, md: null, format: 'json' }
    for (let i = 0; i < rest.length; i += 1) {
      const arg = rest[i]
      if (arg === '--out') opts.out = rest[++i]
      else if (arg === '--md') opts.md = rest[++i]
      else if (arg === '--json') opts.format = 'json'
      else if (arg === '--markdown') opts.format = 'markdown'
      else if (!opts.input) opts.input = arg
      else { console.error(`未知参数：${arg}`); process.exit(2) }
    }
    if (!opts.input) { console.error('用法：screen-gen data inspect <file> [--out profile.json] [--md profile.md] [--json|--markdown]'); process.exit(2) }
    const { records, source } = loadRecordsFile(opts.input)
    const profile = { source, ...profileRecords(records) }
    if (opts.out) {
      const target = path.resolve(opts.out)
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.writeFileSync(target, `${JSON.stringify(profile, null, 2)}\n`)
      console.log(`✓ 体检报告：${path.relative(process.cwd(), target)}（${profile.count} 行，健康分 ${profile.health}）`)
    }
    if (opts.md) {
      const target = path.resolve(opts.md)
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.writeFileSync(target, profileMarkdown(profile, source))
      console.log(`✓ Markdown：${path.relative(process.cwd(), target)}`)
    }
    if (!opts.out && !opts.md) {
      process.stdout.write(opts.format === 'markdown' ? profileMarkdown(profile, source) : `${JSON.stringify(profile, null, 2)}\n`)
    }
    return
  }
  if (sub === 'contract') {
    const opts = { input: null, contract: null, json: false, out: null }
    for (let i = 0; i < rest.length; i += 1) {
      const arg = rest[i]
      if (arg === '--contract') opts.contract = rest[++i]
      else if (arg === '--out') opts.out = rest[++i]
      else if (arg === '--json') opts.json = true
      else if (!opts.input) opts.input = arg
      else { console.error(`未知参数：${arg}`); process.exit(2) }
    }
    if (!opts.input || !opts.contract) { console.error('用法：screen-gen data contract <file> --contract <contract.json> [--json]'); process.exit(2) }
    const { records, source } = loadRecordsFile(opts.input)
    const contract = JSON.parse(fs.readFileSync(path.resolve(opts.contract), 'utf8'))
    const result = { source, contract: path.relative(process.cwd(), path.resolve(opts.contract)), ...checkContract(records, contract) }
    const text = `${JSON.stringify(result, null, 2)}\n`
    if (opts.out) {
      const target = path.resolve(opts.out)
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.writeFileSync(target, text)
    }
    if (opts.json || opts.out) process.stdout.write(text)
    else {
      console.log(`数据契约：${result.ok ? '通过' : '不通过'}（健康分 ${result.score}，校验 ${result.checkedRows} 行 / ${result.checkedFields} 字段）`)
      for (const error of result.errors) console.log(`  ✗ ${error}`)
      for (const warning of result.warnings) console.log(`  ⚠ ${warning}`)
    }
    process.exit(result.ok ? 0 : 1)
  }
  if (sub === 'diff') {
    let oldFile = null
    let newFile = null
    let key = null
    let out = null
    for (let i = 0; i < rest.length; i += 1) {
      const arg = rest[i]
      if (arg === '--key') key = rest[++i]
      else if (arg === '--out') out = rest[++i]
      else if (arg.startsWith('-')) { console.error(`未知参数：${arg}`); process.exit(2) }
      else if (!oldFile) oldFile = arg
      else if (!newFile) newFile = arg
      else { console.error(`多余参数：${arg}`); process.exit(2) }
    }
    if (!oldFile || !newFile) { console.error('用法：screen-gen data diff <old> <new> [--key <字段>] [--out diff.json]'); process.exit(2) }
    const oldData = loadRecordsFile(oldFile)
    const newData = loadRecordsFile(newFile)
    let useKey = key
    if (!useKey) {
      for (const candidate of ['id', 'ID', 'key', 'code', '编号', 'name']) {
        const okOld = oldData.records.length && new Set(oldData.records.map(r => r?.[candidate])).size === oldData.records.length
        const okNew = newData.records.length && new Set(newData.records.map(r => r?.[candidate])).size === newData.records.length
        if (okOld && okNew) { useKey = candidate; break }
      }
    }
    const result = { old: oldData.source, new: newData.source, ...diffRecords(oldData.records, newData.records, { key: useKey }) }
    const text = `${JSON.stringify(result, null, 2)}\n`
    if (out) {
      const target = path.resolve(out)
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.writeFileSync(target, text)
    }
    process.stdout.write(text)
    return
  }
  return false
}

function main() {
  const argv = process.argv.slice(2)
  if (argv[0] && ['inspect', 'contract', 'diff'].includes(argv[0])) {
    runSubcommand(argv)
    return
  }
  const opts = parseArgs(argv)
  if (!opts.input) {
    usage()
    process.exit(2)
  }
  const file = path.resolve(opts.input)
  if (!fs.existsSync(file)) {
    console.error(`找不到文件：${file}`)
    process.exit(2)
  }

  let result
  let expanded = null
  try {
    result = ingestFile(file, {
      format: opts.format || undefined,
      table: Number.isFinite(opts.table) ? opts.table : undefined,
      delimiter: opts.delimiter || undefined,
      questionField: opts.questionField || undefined,
    })
    if (opts.expand) {
      expanded = expandRecords(result.records, opts.expand)
      result = { ...result, records: expanded.records, warnings: [...result.warnings, ...expanded.warnings] }
    }
  }
  catch (e) {
    console.error(`读取失败：${e.message}`)
    process.exit(1)
  }

  const fields = listFields(result.records)
  const output = {
    records: result.records,
    ...(result.datasets ? { datasets: result.datasets } : {}),
    format: result.format,
    source: path.relative(process.cwd(), file),
    count: result.records.length,
    fields,
  }
  const text = opts.compact ? JSON.stringify(output) : JSON.stringify(output, null, 2)

  if (opts.out) {
    const target = path.resolve(opts.out)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, `${text}\n`, 'utf8')
    console.log(`✓ 已写入 ${path.relative(process.cwd(), target)}`)
    console.log(`  格式：${result.format} · 记录：${result.records.length} · 字段：${fields.join(', ')}`)
    if (expanded) console.log(`  展开：${opts.expand} → ${expanded.expanded} 条${expanded.skipped ? `（跳过空行 ${expanded.skipped}）` : ''}`)
    for (const warning of result.warnings) console.warn(`  ⚠ ${warning}`)
    if (fields.length > 12) console.warn('  ⚠ 字段较多，建议在 derive 里用 select 只保留需要的列')
  }
  else {
    process.stdout.write(`${text}\n`)
    for (const warning of result.warnings) console.error(`⚠ ${warning}`)
  }
}

main()
