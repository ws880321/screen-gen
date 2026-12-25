#!/usr/bin/env node
/**
 * 需求拆解：把带编号的需求文档拆成「一页一个小节」的计划 + 需求清单草稿。
 *
 *   screen-gen plan <需求.md> [详设.md ...] [--out <dir>] [--page-level N] [--design-doc] [--json]
 *
 * 只做结构化提取，不猜业务字段：生成的 requirements-map 里 checks 为空，
 * 门禁会把这些条目判为未覆盖，强制人工补齐后再写 screen.json。
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { lintRequirements } from './lib/requirements.mjs'
import { evaluateSourceCoverage, formatSourceCoverageMarkdown } from './lib/prd-source.mjs'
import { buildPrdIntake, buildScaffoldSpec, suggestChecksForText } from './lib/prd-intake.mjs'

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

/** 拆分 Markdown 表格的一行；去掉首尾竖线。 */
function splitRow(line) {
  return String(line).trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim())
}

/** 提取文档里的全部 Markdown 表格（保留最近的一级/二级标题作为分区名）。 */
export function parseMarkdownTables(text) {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n')
  const tables = []
  let section = ''
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    if (/^#{1,3}\s+/.test(line)) {
      section = cleanLabel(line.replace(/^#{1,3}\s+/, ''))
      continue
    }
    if (!/^\s*\|/.test(line) || i + 1 >= lines.length) continue
    if (!/^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(lines[i + 1]) || !/-/.test(lines[i + 1])) continue
    const header = splitRow(line)
    const rows = []
    let j = i + 2
    for (; j < lines.length && /^\s*\|/.test(lines[j]); j += 1) {
      if (/^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(lines[j])) continue
      rows.push(splitRow(lines[j]))
    }
    if (header.length && rows.length) tables.push({ section, header, rows })
    i = j - 1
  }
  return tables
}

const COMPONENT_TYPES = {
  指标卡: ['kpi'],
  指标: ['kpi'],
  地图: ['map'],
  表格: ['table'],
  柱状图: ['chart'],
  折线图: ['chart'],
  面积图: ['chart'],
  条形图: ['chart'],
  饼图: ['chart'],
  环形图: ['chart'],
  词云: ['chart'],
  仪表: ['chart'],
  排行: ['rank'],
  列表: ['list'],
  时间轴: ['timeline'],
  状态: ['status'],
  进度: ['progress'],
}

function componentTypes(typeText) {
  const text = String(typeText || '')
  for (const [key, types] of Object.entries(COMPONENT_TYPES)) {
    if (text.includes(key)) return types
  }
  return []
}

/**
 * 设计文档模式：读取「展示内容清单 + 组件与图表清单」两张表，
 * 自动把 FR/F 编号映射到组件检查，生成可被门禁消费的需求清单。
 * 找不到 FR 表时返回 null，由调用方回退到编号小节拆解。
 */
export function buildDesignDocPlan(text, options = {}) {
  const tables = parseMarkdownTables(text)
  const fr = tables.find(table => /^编号$/.test(table.header[0] || '')
    && /展示项|功能点|需求/.test(table.header.slice(1).join(' ')))
  if (!fr) return null
  const comp = tables.find(table => /组件ID/.test(table.header[0] || '')
    && table.header.some(cell => /绑定需求|需求编号|对应需求/.test(cell)))
  const page = tables.find(table => /页面ID/.test(table.header[0] || ''))
  const pageName = page?.rows?.[0]?.[1] || options.title || '设计文档'
  const reqCol = fr.header.findIndex((cell, index) => index > 0 && /展示项|功能点|需求/.test(cell))
  const metricCol = fr.header.findIndex(cell => /指标|口径|维度/.test(cell))
  const bindCol = comp ? comp.header.findIndex(cell => /绑定需求|需求编号|对应需求/.test(cell)) : -1
  const byFr = new Map()
  if (comp && bindCol >= 0) {
    for (const row of comp.rows) {
      const name = row[1] || ''
      const types = componentTypes(row[2] || '')
      if (!types.length) continue
      for (const id of String(row[bindCol] || '').match(/(?:FR|F)-\d+/g) || []) {
        if (!byFr.has(id)) byFr.set(id, [])
        byFr.get(id).push({ name, types })
      }
    }
  }
  const requirements = []
  for (const row of fr.rows) {
    const rawId = String(row[0] || '')
    const id = rawId.match(/^(?:FR|F)-\d+/)?.[0] || rawId
    if (!id) continue
    const name = reqCol >= 0 ? row[reqCol] : row[1]
    const metric = metricCol >= 0 ? row[metricCol] : ''
    const items = byFr.get(id) || []
    const checks = []
    const seen = new Set()
    for (const item of items) {
      const key = item.types.join(',')
      if (seen.has(key)) continue
      seen.add(key)
      checks.push({ type: 'component', types: item.types, min: 1 })
    }
    requirements.push({
      id,
      section: pageName,
      text: [name, metric].filter(Boolean).join('：').slice(0, 500),
      must: true,
      checks,
      repair: checks.length ? '' : '补对应组件（组件表未绑定该需求编号）',
    })
  }
  if (!requirements.length) return null
  const title = options.title || (String(text).match(/^#\s+(.+)$/m)?.[1] || '').trim() || pageName
  return {
    id: options.id || 'requirements',
    title,
    source: options.source || '',
    pageLevel: null,
    levels: [],
    pages: [{ id: page?.rows?.[0]?.[0] || 'P-01', label: pageName, modules: [] }],
    requirements,
    warnings: requirements.filter(item => !item.checks.length).length
      ? ['部分 FR 在组件表的“绑定需求”列里找不到对应组件，已标 repair']
      : [],
  }
}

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
    inventory: buildPageInventory({ pages }),
    warnings: requirements.some(req => !req.checks.length)
      ? ['checks 为空的需求在门禁中会被判为未覆盖，请按页面内容补齐 component / field / state 检查项']
      : [],
  }
}

/** 页面结构清单：每页核心指标 / 主视觉 / 辅助组件 / 数据交互，供生成前确认 */
export function buildPageInventory(plan) {
  const pages = Array.isArray(plan?.pages) ? plan.pages : []
  return pages.map(page => {
    const labels = (page.modules || []).map(m => `${m.id} ${m.label}`)
    if (!labels.length) labels.push(`${page.id} ${page.label}`)
    const kpis = []
    const main = []
    const support = []
    const notes = []
    for (const label of labels) {
      const text = String(label).replace(/^\S+\s+/, '')
      if (/地图|沙盘|主视图|空间分布|地球|3D|中央|拓扑/.test(text)) main.push(label)
      else if (/指标|KPI|概览|总览|态势|核心|数据卡/.test(text)) kpis.push(label)
      else if (/交互|验收|口径|数据|权限|范围|背景|目标|规则|刷新|异常|待确认|功能点|非功能/.test(text)) notes.push(label)
      else support.push(label)
    }
    return {
      id: page.id,
      label: page.label,
      kpis,
      main,
      support,
      notes,
      sourceModules: labels,
    }
  })
}

function inventoryCell(list) {
  return list && list.length ? list.join('、').replace(/\|/g, '/') : '—'
}

export function formatPageInventory(inventory) {
  const list = Array.isArray(inventory) ? inventory : []
  if (!list.length) return []
  const lines = [
    '## 页面结构清单（生成前确认）',
    '',
    '| 页面 | 核心指标 | 主视觉 | 辅助组件 | 数据/交互 |',
    '|---|---|---|---|---|',
  ]
  for (const item of list) {
    lines.push(`| ${item.id} ${item.label} | ${inventoryCell(item.kpis)} | ${inventoryCell(item.main)} | ${inventoryCell(item.support)} | ${inventoryCell(item.notes)} |`)
  }
  lines.push('', '> 先确认页面数量、页面名称、每页核心指标、主视觉与辅助组件，再写 `screen.json`；缺项请补充或调整页面拆解。', '')
  return lines
}

export function formatPlan(plan) {
  const lines = [`# ${plan.title} · 页面拆解`, '']
  const inventory = Array.isArray(plan.inventory) ? plan.inventory : buildPageInventory(plan)
  const invLines = formatPageInventory(inventory)
  if (invLines.length) lines.push(...invLines, '---', '')
  lines.push(`共识别 ${plan.pages.length} 个页面（页面层级 ${plan.pageLevel ?? '-'}）：`, '')
  plan.pages.forEach((page, i) => {
    const requirementCount = (plan.requirements || []).filter(req => req.section === page.label).length
    const count = page.modules.length || requirementCount || 1
    lines.push(`## ${i + 1}. ${page.id} ${page.label}（${count} 个模块）`)
    if (!page.modules.length) {
      const items = (plan.requirements || []).filter(req => req.section === page.label)
      if (items.length) {
        for (const item of items) {
          const check = item.checks?.length ? `（${item.checks.length} 项自动检查）` : '（待补 checks）'
          lines.push(`- [ ] ${item.id} ${item.text.slice(0, 80)}${check}`)
        }
      }
      else lines.push(`- [ ] ${page.id} ${page.label}`)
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
  const args = { file: null, files: [], out: null, pageLevel: null, json: false, designDoc: false, strict: false, requirementsFile: null, scaffold: false, clean: false }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--out') args.out = argv[++i]
    else if (arg === '--page-level') args.pageLevel = Number(argv[++i])
    else if (arg === '--json') args.json = true
    else if (arg === '--design-doc') args.designDoc = true
    else if (arg === '--strict') args.strict = true
    else if (arg === '--scaffold') args.scaffold = true
    else if (arg === '--clean') args.clean = true
    else if (arg === '--requirements') args.requirementsFile = argv[++i]
    else if (!arg.startsWith('-')) args.files.push(arg)
  }
  args.file = args.files[0] || null
  return args
}

function writeStrictArtifacts(outDir, { requirementsSpec, coverage, gaps, intake = null }) {
  fs.mkdirSync(outDir, { recursive: true })
  const reqPath = path.join(outDir, 'requirements.json')
  const coveragePath = path.join(outDir, 'coverage.md')
  const assumptionsPath = path.join(outDir, 'assumptions.md')
  const questionsPath = path.join(outDir, 'open-questions.md')
  fs.writeFileSync(reqPath, `${JSON.stringify(requirementsSpec, null, 2)}\n`)
  fs.writeFileSync(coveragePath, formatSourceCoverageMarkdown(coverage))
  fs.writeFileSync(assumptionsPath, [
    '# 默认假设', '',
    '- 大屏基准比例 1920×1080（16:9），一页一个状态页签 option。',
    '- 用户未提供真实数据时使用演示 mock 数据，并在 dataStatus / footer 标注。',
    '- 未在 requirements 中映射、且未在 outOfScope 说明的源 PRD 叶子章节视为缺口。',
    '- 需求检查项必须是可机检类型；manual 只用于人工确认，不计入 full。',
    '',
  ].join('\n'))
  const lines = ['# 待确认问题 / 缺口', '']
  if (!gaps.length) lines.push('- 无（章节覆盖完整，所有 must 需求都具备机检项）')
  else for (const gap of gaps) lines.push(`- ${gap}`)
  const coverageWarnings = coverage?.warnings || []
  if (coverageWarnings.length) {
    lines.push('', '## 需求清单告警', '')
    for (const warning of coverageWarnings) lines.push(`- ${warning}`)
  }
  if (intake?.openQuestions?.length) {
    lines.push('', '## PRD 自动抽取提示', '')
    for (const item of intake.openQuestions) lines.push(`- ${item}`)
    if (intake.formulas?.length) {
      lines.push('', '### 识别到的公式 / 勾稽规则', '')
      for (const formula of intake.formulas.slice(0, 12)) {
        const meta = [formula.kind ? `kind=${formula.kind}` : '', formula.operands?.length ? `operands=${formula.operands.join(' | ')}` : '', formula.scale ? `scale=×${formula.scale}` : '']
          .filter(Boolean).join('，')
        lines.push(`- ${formula.text}${formula.section ? `（${formula.section}）` : ''}${meta ? ` · ${meta}` : ''}`)
      }
    }
    if (intake.interactions?.length) {
      lines.push('', '### 识别到的交互规则', '')
      for (const item of intake.interactions.slice(0, 12)) lines.push(`- ${item}`)
    }
  }
  lines.push('')
  fs.writeFileSync(questionsPath, lines.join('\n'))
  return { reqPath, coveragePath, assumptionsPath, questionsPath }
}

function strictGaps(requirementsSpec, coverage) {
  const gaps = []
  for (const miss of coverage?.missingSections || []) {
    gaps.push(`源 PRD 章节未覆盖：${miss.id} ${miss.title}`)
  }
  for (const item of coverage?.unknownRefs || []) {
    gaps.push(`需求 ${item.id}: source.section「${item.ref}」在 PRD 中不存在`)
  }
  for (const req of requirementsSpec?.requirements || []) {
    if (!req || req.must === false) continue
    const label = req.id || req.text || '(未命名需求)'
    const checks = Array.isArray(req.checks) ? req.checks.filter(Boolean) : []
    if (!checks.length) gaps.push(`需求 ${label}: checks 为空`)
    else if (checks.every(check => (check.type || 'text') === 'manual')) {
      gaps.push(`需求 ${label}: 只有 manual 检查，不算完全覆盖`)
    }
  }
  for (const warning of lintRequirements(requirementsSpec?.requirements || [])) {
    gaps.push(`需求清单告警：${warning}`)
  }
  return [...new Set(gaps)]
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  if (!args.file) {
    console.error('用法：screen-gen plan <需求.md> [详设.md ...] [--out <dir>] [--page-level N] [--design-doc] [--strict] [--scaffold] [--clean] [--requirements <requirements.json>] [--json]')
    process.exit(2)
  }
  let text
  try {
    text = args.files.map(file => fs.readFileSync(file, 'utf8')).join('\n\n')
  }
  catch (e) {
    console.error(`需求文件读取失败：${e.message}`)
    process.exit(1)
  }
  let plan = null
  const id = path.basename(args.file).replace(/\.[^.]+$/, '')
  if (args.designDoc) {
    plan = buildDesignDocPlan(text, { id, source: args.file })
    if (!plan) {
      console.error('没有识别到 FR/F 需求表；需要「编号 / 展示项」表头和「绑定需求」列。')
      process.exit(1)
    }
  }
  else {
    try {
      plan = buildPlan(text, { id, source: args.file, pageLevel: args.pageLevel })
    }
    catch (e) {
      plan = null
    }
    // 设计文档通常没有编号小节但有 FR 表，自动回退到表驱动拆解
    if (!plan || !plan.pages.length || !plan.requirements.length) {
      plan = buildDesignDocPlan(text, { id, source: args.file }) || plan
    }
  }
  if (!plan) {
    if (!args.strict && !args.requirementsFile && !args.scaffold) {
      console.error('没有识别到需求内容。请提供编号小节或 FR/F 需求表。')
      process.exit(1)
    }
    plan = { id, title: id, source: args.file, pageLevel: null, levels: [], pages: [], requirements: [], warnings: [] }
  }
  if (!plan.pages.length && !args.strict && !args.requirementsFile && !args.scaffold) {
    console.error('没有识别到带编号的小节（例如 "4.1 综合态势"）。请确认文档编号格式，或用 --page-level 指定层级；无编号 PRD 可用 --strict 按 Markdown 标题生成章节覆盖草稿。')
    process.exit(1)
  }
  if (!plan.inventory) plan.inventory = buildPageInventory(plan)
  const strictMode = args.strict || !!args.requirementsFile
  let intake = null
  if (strictMode || args.scaffold) {
    intake = buildPrdIntake(text, { id, title: plan.title, source: args.file })
  }
  let requirementsSpec = null
  let coverage = null
  let gaps = []
  let scaffoldSpec = null
  if (strictMode) {
    if (args.requirementsFile) {
      try {
        requirementsSpec = JSON.parse(fs.readFileSync(path.resolve(args.requirementsFile), 'utf8'))
      }
      catch (e) {
        console.error(`需求清单读取失败：${e.message}`)
        process.exit(2)
      }
    }
    else {
      const sourceBase = path.basename(args.file)
      const suggestedOut = (intake?.suggestedOutOfScope || []).filter(item => item.confidence === 'high')
      const suggestedMap = new Map(suggestedOut.map(item => [String(item.section), item]))
      const rawDraft = intake?.requirements?.length
        ? intake.requirements
        : (plan.requirements || []).map(req => ({
          ...req,
          source: { file: sourceBase, section: req.id || String(req.section || '').split(/\s+/)[0] || '', quote: req.text || '' },
          checks: suggestChecksForText(req.text || ''),
        }))
      // 平台/后端/管控章节默认不进展示需求，改为 outOfScope（可在 requirements.json 中人工改回）
      const draft = rawDraft.filter(req => {
        const id = String(req?.id || '')
        const section = String(req?.source?.section || id)
        return !suggestedMap.has(id) && !suggestedMap.has(section)
      })
      requirementsSpec = {
        version: '1.0',
        id: plan.id || path.basename(args.file).replace(/\.[^.]+$/, ''),
        title: plan.title || '',
        source: { file: sourceBase },
        requirements: draft,
        outOfScope: suggestedOut.map(item => ({ section: item.section, reason: item.reason })),
        dataRules: [],
      }
      // 源章节里 intake/plan 没拆出来的章节也显式进入清单，避免静默漏章
      const preCoverage = evaluateSourceCoverage(requirementsSpec, text, { sourceFile: args.file })
      for (const miss of preCoverage.missingSections || []) {
        if (suggestedMap.has(String(miss.id))) continue
        requirementsSpec.requirements.push({
          id: miss.id,
          section: `${miss.id} ${miss.title}`,
          text: miss.title,
          must: true,
          source: { file: path.basename(args.file), section: miss.id, quote: miss.raw || miss.title },
          checks: suggestChecksForText(`${miss.id} ${miss.title}`, { pages: intake?.pages || [] }),
          repair: '补齐该章节对应的验收检查项（component / field / state / layout / interaction / series / columns / rule）',
        })
      }
    }
    coverage = evaluateSourceCoverage(requirementsSpec, text, { sourceFile: args.file })
    gaps = strictGaps(requirementsSpec, coverage)
  }
  if (args.scaffold) {
    scaffoldSpec = buildScaffoldSpec(intake || buildPrdIntake(text, { id, title: plan.title, source: args.file }), { title: plan.title, clean: args.clean })
  }

  if (args.json) {
    const payload = strictMode
      ? { plan, requirements: requirementsSpec, sourceCoverage: coverage, gaps, pass: gaps.length === 0, ...(intake ? { intake } : {}), ...(scaffoldSpec ? { scaffold: scaffoldSpec } : {}) }
      : (args.scaffold ? { plan, intake, scaffold: scaffoldSpec } : plan)
    console.log(JSON.stringify(payload, null, 2))
  }
  else {
    console.log(formatPlan(plan))
    if (intake) {
      console.log('')
      console.log(`· PRD 抽取：章节 ${intake.targets.length} · 页面 ${intake.pages.length} · 表格 ${intake.tables.length} · 指标 ${intake.metrics.length} · 公式 ${intake.formulas.length} · 交互 ${intake.interactions.length} · 模块 ${intake.modules.length}${intake.listItems?.length ? ` · 列表项 ${intake.listItems.length}` : ''}${intake.suggestedOutOfScope?.length ? ` · 建议 outOfScope ${intake.suggestedOutOfScope.length}` : ''}`)
    }
    if (scaffoldSpec) {
      const extraAxes = Object.entries(scaffoldSpec.state?.axes || {}).filter(([name]) => name !== 'page')
      const axisNote = extraAxes.length
        ? ` · 筛选轴 ${extraAxes.map(([, axis]) => `${axis.label}(${axis.options?.length || 0})`).join(' / ')}`
        : ''
      console.log(`· 草稿布局：${scaffoldSpec.layout?.type || '-'} · 页面轴 ${scaffoldSpec.state?.axes?.page?.options?.length || 1} 页${axisNote}${args.clean ? ' · 已清理演示数据（--clean）' : ''}`)
    }
    if (strictMode) {
      console.log('')
      console.log(`${coverage.pass ? '✓' : '✗'} 源 PRD 章节覆盖：${coverage.covered}/${coverage.total}`
        + `${coverage.outOfScope ? `（排除 ${coverage.outOfScope}）` : ''}${coverage.missing ? ` · 缺口 ${coverage.missing}` : ''}`)
      if (gaps.length) {
        console.log(`✗ 需求门禁草稿存在 ${gaps.length} 个缺口：`)
        for (const gap of gaps) console.log(`  - ${gap}`)
      }
      else {
        console.log('✓ 需求清单章节覆盖完整，所有 must 需求均有可机检项')
      }
    }
  }
  if (args.out) {
    const outDir = path.resolve(args.out)
    const { planPath, reqPath } = writePlan(plan, outDir)
    if (!args.json) {
      console.log('')
      console.log(`✓ 页面计划：${planPath}`)
      if (args.requirementsFile) console.log(`✓ 需求清单：${path.resolve(args.requirementsFile)}（已按源 PRD 校验）`)
      else console.log(`✓ 需求清单草稿：${reqPath}（checks 需人工补齐）`)
    }
    if (strictMode) {
      const extra = writeStrictArtifacts(outDir, { requirementsSpec, coverage, gaps, intake })
      if (!args.json) {
        console.log(`✓ 需求清单：${extra.reqPath}`)
        console.log(`✓ 章节覆盖：${extra.coveragePath}`)
        console.log(`✓ 默认假设：${extra.assumptionsPath}`)
        console.log(`✓ 待确认问题：${extra.questionsPath}`)
      }
    }
    if (intake) {
      const intakePath = path.join(outDir, 'intake.json')
      fs.writeFileSync(intakePath, `${JSON.stringify({
        title: intake.title,
        source: intake.source,
        pages: intake.pages,
        stateAxes: intake.stateAxes || [],
        filterHints: intake.filterHints || [],
        listItems: intake.listItems || [],
        suggestedOutOfScope: intake.suggestedOutOfScope || [],
        metrics: intake.metrics,
        formulas: intake.formulas,
        interactions: intake.interactions,
        dataSources: intake.dataSources,
        modules: intake.modules.map(m => ({ id: m.id, title: m.title, sourceSection: m.sourceSection, group: m.group })),
        openQuestions: intake.openQuestions,
      }, null, 2)}\n`)
      if (!args.json) console.log(`✓ 需求抽取：${intakePath}`)
    }
    if (scaffoldSpec) {
      const scaffoldPath = path.join(outDir, 'screen.draft.json')
      fs.writeFileSync(scaffoldPath, `${JSON.stringify(scaffoldSpec, null, 2)}\n`)
      if (!args.json) console.log(`✓ 屏幕草稿：${scaffoldPath}`)
    }
  }
  if (args.strict && gaps.length) process.exit(1)
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
