#!/usr/bin/env node
/**
 * 需求拆解：把带编号的需求文档拆成「一页一个小节」的计划 + 需求清单草稿。
 *
 *   screen-gen plan <需求.md> [--out <dir>] [--page-level N] [--json]
 *
 * 只做结构化提取，不猜业务字段：生成的 requirements-map 里 checks 为空，
 * 门禁会把这些条目判为未覆盖，强制人工补齐后再写 screen.json。
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HEADING_RE = /^\s*(?:#{1,6}\s*)?\*{0,2}\s*(\d{1,2}(?:[.．]\d{1,2})+)\s*[、.．:：]?\s*\*{0,2}\s*(.+?)\s*$/
const CJK_RE = /[一-龥]/

function cleanLabel(text) {
  return String(text).replace(/\*+/g, '').replace(/\s+/g, ' ').trim()
}

function isHeadingLine(line) {
  const match = HEADING_RE.exec(line)
  if (!match) return null
  const id = match[1].replace(/．/g, '.')
  const label = cleanLabel(match[2])
  if (!label || label.length > 80) return null
  // 数字后面直接跟 % / 元 / 倍等是正文数字，不是小节标题
  if (/^[%％元万亿倍人天吨度]/.test(label)) return null
  if (!CJK_RE.test(label) && !/[A-Za-z]/.test(label)) return null
  return { id, label, level: id.split('.').length }
}

function compareIds(a, b) {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const d = (pa[i] || 0) - (pb[i] || 0)
    if (d) return d
  }
  return 0
}

/**
 * @param {string} text 需求原文（Markdown / 纯文本）
 * @param {{ pageLevel?: number, title?: string, id?: string, source?: string }} [options]
 */
export function buildPlan(text, options = {}) {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n')
  const headings = []
  const seen = new Set()
  let title = options.title || ''
  for (const line of lines) {
    const heading = isHeadingLine(line)
    if (heading) {
      if (seen.has(heading.id)) continue
      seen.add(heading.id)
      headings.push(heading)
      continue
    }
    if (!title) {
      const plain = line.replace(/^#+\s*/, '').trim()
      if (plain && !HEADING_RE.test(line)) title = cleanLabel(plain)
    }
  }
  headings.sort((a, b) => compareIds(a.id, b.id))

  const levels = [...new Set(headings.map(h => h.level))].sort((a, b) => a - b)
  let pageLevel = options.pageLevel
  if (pageLevel == null) pageLevel = levels[0] ?? null
  if (pageLevel != null && !levels.includes(pageLevel)) {
    throw new Error(`文档里没有 ${pageLevel} 级编号小节，可用级别：${levels.join(', ') || '无'}`)
  }

  const pages = []
  if (pageLevel != null) {
    const pageHeadings = headings.filter(h => h.level === pageLevel)
    for (const page of pageHeadings) {
      const prefix = `${page.id}.`
      let modules = headings.filter(h => h.id.startsWith(prefix) && h.level === pageLevel + 1)
      if (!modules.length) modules = headings.filter(h => h.id.startsWith(prefix))
      pages.push({ ...page, modules })
    }
    // 页面级小节还有更深层级但直接子级缺失时，按前缀归属到最近的页面
    const assigned = new Set(pages.flatMap(page => [page.id, ...page.modules.map(m => m.id)]))
    for (const heading of headings) {
      if (assigned.has(heading.id)) continue
      const parent = [...pages].reverse().find(page => compareIds(heading.id, page.id) > 0)
      if (parent) {
        parent.modules.push(heading)
        assigned.add(heading.id)
      }
    }
  }

  const requirements = []
  for (const page of pages) {
    const section = `${page.id} ${page.label}`
    const items = page.modules.length ? page.modules : [page]
    for (const item of items) {
      requirements.push({
        id: item.id,
        section,
        text: item.label,
        must: true,
        checks: [],
        repair: '',
      })
    }
  }

  return {
    id: options.id || 'requirements',
    title: title || options.id || '需求拆解',
    source: options.source || '',
    pageLevel,
    levels,
    pages: pages.map(page => ({
      id: page.id,
      label: page.label,
      modules: page.modules.map(module => ({ id: module.id, label: module.label })),
    })),
    requirements,
    warnings: requirements.some(req => !req.checks.length)
      ? ['checks 为空的需求在门禁中会被判为未覆盖，请按页面内容补齐 component / field / state 检查项']
      : [],
  }
}

export function formatPlan(plan) {
  const lines = [`# ${plan.title} · 页面拆解`, '']
  lines.push(`共识别 ${plan.pages.length} 个页面（页面层级 ${plan.pageLevel ?? '-'}）：`, '')
  plan.pages.forEach((page, i) => {
    lines.push(`## ${i + 1}. ${page.id} ${page.label}（${page.modules.length || 1} 个模块）`)
    if (!page.modules.length) {
      lines.push(`- [ ] ${page.id} ${page.label}`)
    }
    for (const module of page.modules) lines.push(`- [ ] ${module.id} ${module.label}`)
    lines.push('')
  })
  lines.push('> 规则：一个一级小节 = 一页。确认后为每页写一个 `state.axes.page` option（用 `layout` 覆盖），')
  lines.push('> 再用 `screen-gen check screen.json --requirements <生成的清单>` 逐条校验 must 是否完全覆盖。')
  if (plan.warnings.length) {
    lines.push('', '> 注意：')
    for (const warning of plan.warnings) lines.push(`> - ${warning}`)
  }
  return lines.join('\n')
}

export function writePlan(plan, outDir) {
  fs.mkdirSync(outDir, { recursive: true })
  const planPath = path.join(outDir, 'plan.md')
  const reqPath = path.join(outDir, 'requirements-map.json')
  fs.writeFileSync(planPath, `${formatPlan(plan)}\n`)
  const { warnings, pageLevel, levels, pages, ...payload } = plan
  fs.writeFileSync(reqPath, `${JSON.stringify(payload, null, 2)}\n`)
  return { planPath, reqPath }
}

function parseArgs(argv) {
  const args = { file: null, out: null, pageLevel: null, json: false }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--out') args.out = argv[++i]
    else if (arg === '--page-level') args.pageLevel = Number(argv[++i])
    else if (arg === '--json') args.json = true
    else if (!arg.startsWith('-')) args.file = arg
  }
  return args
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  if (!args.file) {
    console.error('用法：screen-gen plan <需求.md> [--out <dir>] [--page-level N] [--json]')
    process.exit(2)
  }
  let text
  try {
    text = fs.readFileSync(args.file, 'utf8')
  }
  catch (e) {
    console.error(`需求文件读取失败：${e.message}`)
    process.exit(1)
  }
  let plan
  try {
    plan = buildPlan(text, {
      id: path.basename(args.file).replace(/\.[^.]+$/, ''),
      source: args.file,
      pageLevel: args.pageLevel,
    })
  }
  catch (e) {
    console.error(e.message)
    process.exit(1)
  }
  if (!plan.pages.length) {
    console.error('没有识别到带编号的小节（例如 "4.1 综合态势"）。请确认文档编号格式，或用 --page-level 指定层级。')
    process.exit(1)
  }
  if (args.json) {
    console.log(JSON.stringify(plan, null, 2))
  }
  else {
    console.log(formatPlan(plan))
  }
  if (args.out) {
    const { planPath, reqPath } = writePlan(plan, path.resolve(args.out))
    if (!args.json) {
      console.log('')
      console.log(`✓ 页面计划：${planPath}`)
      console.log(`✓ 需求清单草稿：${reqPath}（checks 需人工补齐）`)
    }
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
