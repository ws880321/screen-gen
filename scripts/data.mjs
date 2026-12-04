#!/usr/bin/env node
/**
 * 把任意格式的原始数据整理成 records JSON，供 render --data 使用。
 *
 * 用法：
 *   node scripts/data.mjs raw.csv --out data.json
 *   node scripts/data.mjs notes.md --table 1 --out data.json
 *   node scripts/data.mjs source-records.txt            # 直接打印 JSON
 *
 * 输出结构：{ records: [...], format, source, count, fields }
 * 顶层字段都是标量/数组，不会污染 --data 的组件补丁解析。
 */

import fs from 'node:fs'
import path from 'node:path'
import { expandRecords, ingestFile, listFields } from './lib/ingest.mjs'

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

function main() {
  const opts = parseArgs(process.argv.slice(2))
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
