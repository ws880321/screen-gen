#!/usr/bin/env node
/**
 * screen-gen synth — 根据 screen.json 的 bind 路径生成确定性演示数据集（data.json）。
 *
 * 用法：screen-gen synth <screen.json> [--out data.json] [--json] [--no-vary]
 * 逻辑：去掉 bind 后复用各组件注册表的 demo 生成器得到演示字段，再按 bind 路径
 * （含 {轴名} 占位符，按 state 轴选项展开）写回嵌套 datasets。
 * 已存在的 datasets 与 derive 生成的数据集不会被覆盖。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { fillDemo } from './lib/demo.mjs'

const DATA_KEYS = ['items', 'rows', 'categories', 'series', 'regions', 'points', 'pulse', 'links', 'heatmap', 'callout', 'nodes', 'hierarchy', 'indicators', 'targets', 'value', 'values']

function parseArgs(argv) {
  const out = { input: null, outFile: null, json: false, vary: true }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--out') out.outFile = argv[++i]
    else if (arg.startsWith('--out=')) out.outFile = arg.slice(6)
    else if (arg === '--json') out.json = true
    else if (arg === '--no-vary') out.vary = false
    else if (arg === '-h' || arg === '--help') out.help = true
    else if (!arg.startsWith('-')) out.input = arg
  }
  return out
}

function deepClone(value) {
  return JSON.parse(JSON.stringify(value))
}

function stripBind(node) {
  if (!node || typeof node !== 'object') return
  if (Array.isArray(node)) { node.forEach(stripBind); return }
  if (Object.prototype.hasOwnProperty.call(node, 'bind')) delete node.bind
  if (Array.isArray(node.localState?.options)) {
    for (const option of node.localState.options) {
      if (option?.widget) stripBind(option.widget)
    }
  }
  if (node.type === 'stage') { stripBind(node.base); for (const item of node.overlay || []) stripBind(item); return }
  if (node.type === 'orbit') { stripBind(node.center); for (const item of node.ring || []) stripBind(item); return }
  if (node.type === 'hero-rails') {
    for (const key of ['top', 'left', 'right', 'bottom']) for (const item of node[key] || []) stripBind(item)
    stripBind(node.hero)
    return
  }
  for (const child of node.children || []) stripBind(child)
}

function walkWidgets(node, visit) {
  if (!node || typeof node !== 'object') return
  if (Array.isArray(node)) { node.forEach(item => walkWidgets(item, visit)); return }
  if (node.type && !['row', 'col', 'grid', 'orbit', 'stage', 'rail', 'hero-rails', 'layers'].includes(node.type)) {
    visit(node)
  }
  if (node.type === 'stage') { walkWidgets(node.base, visit); for (const item of node.overlay || []) walkWidgets(item, visit); return }
  if (node.type === 'orbit') { walkWidgets(node.center, visit); for (const item of node.ring || []) walkWidgets(item, visit); return }
  if (node.type === 'hero-rails') {
    for (const key of ['top', 'left', 'right', 'bottom']) for (const item of node[key] || []) walkWidgets(item, visit)
    walkWidgets(node.hero, visit)
    return
  }
  if (Array.isArray(node.localState?.options)) {
    for (const option of node.localState.options) if (option?.widget) walkWidgets(option.widget, visit)
  }
  for (const child of node.children || []) walkWidgets(child, visit)
  for (const item of node.items && Array.isArray(node.items) && node.items[0]?.type ? node.items : []) walkWidgets(item, visit)
}

function widgetDataFromDemo(demoWidget) {
  const out = {}
  for (const key of DATA_KEYS) {
    if (demoWidget && demoWidget[key] !== undefined) out[key] = deepClone(demoWidget[key])
  }
  return out
}

function scaleNumbers(value, factor) {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.round(value * factor * 100) / 100
  if (Array.isArray(value)) return value.map(item => scaleNumbers(item, factor))
  if (value && typeof value === 'object') {
    const out = {}
    for (const [key, item] of Object.entries(value)) out[key] = scaleNumbers(item, factor)
    return out
  }
  return value
}

function setByPath(root, dottedPath, value) {
  const parts = String(dottedPath).replace(/^datasets\./, '').split('.').filter(Boolean)
  if (!parts.length) return false
  let cur = root
  for (let i = 0; i < parts.length - 1; i += 1) {
    const key = parts[i]
    if (key === '__proto__' || key === 'prototype' || key === 'constructor') return false
    if (!cur[key] || typeof cur[key] !== 'object' || Array.isArray(cur[key])) cur[key] = {}
    cur = cur[key]
  }
  const last = parts[parts.length - 1]
  if (last === '__proto__' || last === 'prototype' || last === 'constructor') return false
  cur[last] = value
  return true
}

function expandPath(template, axes) {
  const names = [...String(template).matchAll(/\{([^{}]+)\}/g)].map(m => m[1])
  if (!names.length) return [{ path: template, combo: [] }]
  const lists = names.map(name => {
    const cfg = axes?.[name]
    if (!cfg) return [String(name)]
    const options = Array.isArray(cfg.options) ? cfg.options : []
    const values = options.map(option => option && typeof option === 'object' ? String(option.value) : String(option))
    if (values.length) return values
    return [cfg.default !== undefined ? String(cfg.default) : '']
  })
  let out = [{ path: template, combo: [] }]
  names.forEach((name, i) => {
    const next = []
    for (const item of out) {
      for (const value of lists[i]) {
        next.push({ path: item.path.replace(new RegExp('\\{' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\}', 'g'), value), combo: [...item.combo, value] })
      }
    }
    out = next
  })
  return out
}

export function synthDatasets(spec, options = {}) {
  const axes = spec?.state?.axes || {}
  const derivedNames = new Set(Object.keys(spec?.derive || {}))
  const datasets = deepClone(spec?.datasets || {})
  const warnings = []
  const skipped = []
  const stripped = deepClone(spec)
  stripBind(stripped)
  const filled = fillDemo(stripped)
  const pairs = []
  const collect = (orig, demo) => {
    if (!orig || typeof orig !== 'object' || !demo || typeof demo !== 'object') return
    if (orig.type && !['row', 'col', 'grid', 'orbit', 'stage', 'rail', 'hero-rails', 'layers'].includes(orig.type)) {
      pairs.push([orig, demo])
    }
    if (orig.type === 'stage') { collect(orig.base, demo.base); (orig.overlay || []).forEach((item, i) => collect(item, demo.overlay?.[i])); return }
    if (orig.type === 'orbit') { collect(orig.center, demo.center); (orig.ring || []).forEach((item, i) => collect(item, demo.ring?.[i])); return }
    if (orig.type === 'hero-rails') {
      for (const key of ['top', 'left', 'right', 'bottom']) (orig[key] || []).forEach((item, i) => collect(item, demo[key]?.[i]))
      collect(orig.hero, demo.hero)
    }
    ;(orig.children || []).forEach((child, i) => collect(child, demo.children?.[i]))
    if (Array.isArray(orig.localState?.options)) {
      orig.localState.options.forEach((option, i) => {
        if (option?.widget) collect(option.widget, demo.localState?.options?.[i]?.widget)
      })
    }
  }
  collect(spec.layout, filled.layout)
  // state option layouts
  for (const [axisName, cfg] of Object.entries(axes)) {
    for (const [optIndex, option] of (cfg?.options || []).entries()) {
      if (!option || typeof option !== 'object' || !option.layout) continue
      const demoOption = filled.state?.axes?.[axisName]?.options?.[optIndex]
      collect(option.layout, demoOption?.layout)
    }
  }
  let fields = 0
  for (const [orig, demo] of pairs) {
    if (!orig.bind) continue
    const data = widgetDataFromDemo(demo)
    if (typeof orig.bind === 'string') {
      if (!Object.keys(data).length) { skipped.push(`${orig.id || orig.type}: 无法从演示模板提取整块数据`); continue }
      for (const { path: expanded, combo } of expandPath(orig.bind, axes)) {
        const rootName = expanded.split('.')[0]
        if (derivedNames.has(rootName)) { skipped.push(`${orig.id || orig.type}: ${expanded} 由 derive 生成`); continue }
        const factor = options.vary === false || !combo.length ? 1 : 0.82 + ((combo.join('|').length * 37 + (orig.id || '').length * 11) % 37) / 100
        setByPath(datasets, expanded, scaleNumbers(data, factor))
        fields += 1
      }
    }
    else if (orig.bind && typeof orig.bind === 'object') {
      for (const [field, template] of Object.entries(orig.bind)) {
        const value = data[field] !== undefined ? data[field] : demo[field]
        if (value === undefined) {
          if (typeof template === 'string') {
            const rootName = template.split('.')[0]
            if (!derivedNames.has(rootName)) warnings.push(`${orig.id || orig.type}: bind.${field} 无演示字段可生成（${template}）`)
          }
          continue
        }
        if (typeof template !== 'string') continue
        for (const { path: expanded, combo } of expandPath(template, axes)) {
          const rootName = expanded.split('.')[0]
          if (derivedNames.has(rootName)) { skipped.push(`${orig.id || orig.type}: ${expanded} 由 derive 生成`); continue }
          const factor = options.vary === false || !combo.length ? 1 : 0.82 + ((combo.join('|').length * 37 + field.length * 7) % 37) / 100
          setByPath(datasets, expanded, scaleNumbers(value, factor))
          fields += 1
        }
      }
    }
  }
  return { datasets, fields, skipped, warnings }
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help || !args.input) {
    console.log('用法：screen-gen synth <screen.json> [--out data.json] [--no-vary] [--json]')
    process.exit(args.help ? 0 : 2)
  }
  let spec
  try { spec = JSON.parse(fs.readFileSync(path.resolve(args.input), 'utf8')) }
  catch (e) { console.error(`spec 读取失败：${e.message}`); process.exit(2) }
  const result = synthDatasets(spec, { vary: args.vary })
  const target = path.resolve(args.outFile || path.join(path.dirname(path.resolve(args.input)), 'data.json'))
  fs.writeFileSync(target, `${JSON.stringify({ datasets: result.datasets }, null, 2)}\n`, 'utf8')
  const summary = {
    ok: true,
    input: path.relative(process.cwd(), path.resolve(args.input)) || args.input,
    out: path.relative(process.cwd(), target) || path.basename(target),
    datasets: Object.keys(result.datasets).length,
    fields: result.fields,
    skipped: result.skipped,
    warnings: result.warnings,
  }
  if (args.json) console.log(JSON.stringify(summary, null, 2))
  else {
    console.log(`✓ 演示数据集：${summary.out}（${summary.datasets} 个数据集 · ${summary.fields} 个绑定字段）`)
    if (result.skipped.length) console.log(`ℹ 跳过 ${result.skipped.length} 条由 derive / 模板生成的数据路径`)
    for (const warning of result.warnings) console.log(`⚠ ${warning}`)
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
