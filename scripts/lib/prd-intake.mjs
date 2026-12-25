/**
 * PRD 需求抽取（intake）与通用大屏草稿生成（scaffold）。
 *
 * 目标：对没有固定 FR 表的自然语言 PRD，也能稳定抽出：
 *   - 叶子编号章节 / 页面清单 / 表格（FR、指标口径、交互、验收）
 *   - 指标口径与公式、交互规则、数据来源、模块清单
 *   - 带「建议检查项」的 requirements 草稿（仍是草稿，需按 verify --source-prd 验收）
 *   - screen.draft.json：按模块关键词生成的结构合法屏幕草稿（布局/组件/页面轴）
 * 不猜业务数值；草稿只提供结构与演示数据，后续必须补数据/口径/交互并过门禁。
 */

import { extractPrdSections, coverageTargetSections } from './prd-source.mjs'
import { linkScaffoldProvince, scaffoldProvinceOptionCount, shouldScaffoldProvinceDrill } from './scaffold-link.mjs'

function clean(text) {
  return String(text ?? '').replace(/\*\*?/g, '').replace(/`/g, '').replace(/\s+/g, ' ').trim()
}

function splitRow(line) {
  return String(line).trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => clean(cell))
}

export function parseIntakeTables(text) {
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n')
  const tables = []
  let section = ''
  let inFence = false
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    if (/^\s*(```|~~~)/.test(line)) { inFence = !inFence; continue }
    if (inFence) continue
    if (/^#{1,4}\s+/.test(line)) { section = clean(line.replace(/^#{1,4}\s+/, '')); continue }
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

function classifyTable(table) {
  const h = table.header
  const joined = h.join(' ')
  if (/编号|ID/i.test(h[0] || '') && /展示项|功能点|需求/.test(joined)) return 'fr'
  if (/组件/i.test(joined) && /绑定需求|需求编号|对应需求/.test(joined)) return 'component'
  if (/指标|名称/.test(joined) && /公式|口径|单位|定义/.test(joined)) return 'metric'
  if (/触发|交互|动作|响应/.test(joined)) return 'interaction'
  if (/验收|检查项|判定/.test(joined)) return 'acceptance'
  return 'other'
}

function sectionContentWithChildren(section, sectionsById) {
  if (!section) return ''
  const own = sectionsById.get(section.index) || section
  const parts = [own.raw || section.raw, own.content || '']
  const stack = [...(own.children || [])]
  while (stack.length) {
    const child = sectionsById.get(stack.shift())
    if (!child) continue
    if (child.content) parts.push(child.content)
    stack.push(...(child.children || []))
  }
  return parts.filter(Boolean).join('\n').trim()
}

function collectLines(text) {
  const out = []
  let inFence = false
  for (const raw of String(text ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    if (/^\s*(```|~~~)/.test(raw)) { inFence = !inFence; continue }
    if (inFence) continue
    const line = raw.trim()
    if (!line || line.startsWith('|') || /^#{1,6}\s+/.test(line)) continue
    out.push(line)
  }
  return out
}

function metricTables(tables) {
  const metrics = []
  for (const table of tables) {
    if (classifyTable(table) !== 'metric') continue
    const header = table.header
    const nameIdx = header.findIndex(h => /名称/.test(h))
    const fallbackNameIdx = header.findIndex(h => /指标/.test(h))
    const nameCol = nameIdx >= 0 ? nameIdx : fallbackNameIdx
    const unitIdx = header.findIndex(h => /单位/.test(h))
    const formulaIdx = header.findIndex(h => /公式|定义|口径/.test(h))
    if (nameCol < 0) continue
    for (const row of table.rows) {
      const name = row[nameCol]
      if (!name || name.length > 24) continue
      metrics.push({
        name,
        unit: unitIdx >= 0 ? row[unitIdx] || '' : '',
        formula: formulaIdx >= 0 ? row[formulaIdx] || '' : '',
        section: table.section,
      })
    }
  }
  // 去重
  const seen = new Set()
  return metrics.filter(item => {
    const key = item.name + '|' + item.formula
    if (seen.has(key)) return false
    seen.add(key)
    return true
  }).slice(0, 40)
}

/** 规范化公式文本：去 markdown 装饰、LaTeX 命令与全角运算符，保留可读中文表达式 */
export function normalizeFormulaText(text) {
  let t = clean(text)
  t = t.replace(/^[-*•]\s*/, '').replace(/^\d{1,2}[.、．)]\s*/, '')
  t = t.replace(/\\text\{([^{}]*)\}/g, '$1')
  t = t.replace(/\\div/g, '÷').replace(/\\times/g, '×')
  t = t.replace(/\\%/g, '%').replace(/\\sum\s*/g, '')
  t = t.replace(/\\leq?\b/g, '≤').replace(/\\geq?\b/g, '≥')
  t = t.replace(/[＋]/g, '+').replace(/[−–—]/g, '-').replace(/[＝]/g, '=')
  t = t.replace(/[／]/g, '/').replace(/[％]/g, '%').replace(/\$/g, '')
  t = t.replace(/^(?:满足|遵循|符合)?(?:等式|恒等式|公式)[：:]\s*/, '')
  t = t.replace(/^[-*•]\s*/, '')
  t = t.replace(/\s+/g, ' ').trim()
  t = t.replace(/[。；;：:]+$/g, '').trim()
  return t
}

const FORMULA_UNIT_RE = /[（(](?:%|％|万元|亿元|元|吨|万吨|件|人次|人|户|亩|项|条|台|辆|度|千瓦时|kWh|MWh|GWh|Token|tokens|个|天|小时|分|秒|倍)[）)]\s*$/
function stripFormulaUnit(value) {
  let out = String(value || '').trim()
  for (let i = 0; i < 2; i += 1) out = out.replace(FORMULA_UNIT_RE, '').trim()
  return out
}

function findFormulaEq(text) {
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] !== '=') continue
    const prev = text[i - 1] || ''
    const next = text[i + 1] || ''
    if (prev === '<' || prev === '>' || prev === '!' || next === '=') continue
    return i
  }
  return -1
}

function looksLikeFormula(text) {
  const t = normalizeFormulaText(text)
  if (t.length < 6 || t.length > 220) return false
  if (!/[一-龥A-Za-z]/.test(t)) return false
  const eqAt = findFormulaEq(t)
  if (eqAt > 0) {
    const lhs = t.slice(0, eqAt).trim()
    const rhs = t.slice(eqAt + 1).trim()
    if (lhs.length >= 2 && rhs.length >= 2) return true
  }
  if (/(?:之和|守恒|恒等式|满足等式)[^。；;]*?(?:等于|为|=)/.test(t)) return true
  if (/(?:占比)?合计\s*(?:为|等于|=)?\s*\d+(?:\.\d+)?\s*%/.test(t)) return true
  if (/(?:不超过|不高于|不低于|不少于|≥|≤|>=|<=)\s*\d+(?:\.\d+)?\s*(?:%|亿元|万元|元|天|次|户|人|台|辆|件|条|项|吨|度)/.test(t)) return true
  return false
}

function mapFormulaOp(raw) {
  const s = String(raw || '')
  if (/^(<=|≤|不超过|不高于|至多)$/.test(s)) return '<='
  if (/^(>=|≥|不低于|不少于|至少)$/.test(s)) return '>='
  return s
}

function splitOperands(expr) {
  return String(expr || '')
    .split(/\s*(?:[+＋]|÷|\/|−|-)\s*/)
    .map(item => item.replace(/^(?:其中|该|各)\s*/, '').replace(/\s*(?:之和|的总和|合计|等)$/, '').trim())
    .filter(item => item.length >= 1 && item.length <= 36)
}

function extractFormulaOperands(kind, lhs, rhs, normalized) {
  if (kind === 'ratio') {
    const core = stripFormulaUnit(rhs)
      .replace(/[×*]\s*\d+(?:\.\d+)?\s*%?/g, ' ')
      .replace(/[（(][^（）()]*[）)]/g, ' ')
      .trim()
    return splitOperands(core).slice(0, 4)
  }
  if (kind === 'sum') {
    let lhsText = lhs.replace(/\s*(?:之和|之和严格|的总和|合计)\s*$/, '').trim()
    let parts = []
    if (/[+＋]/.test(lhsText)) parts = splitOperands(lhsText)
    else if (/[+＋]/.test(stripFormulaUnit(rhs))) parts = splitOperands(stripFormulaUnit(rhs))
    else if (/(?:之和|守恒|恒等式|满足等式)/.test(normalized)) {
      // 长句取最后一个分句作为操作数，避免把前文条件（统计周期等）当操作数
      const clauses = lhsText.split(/[，,；;]/).map(item => item.trim()).filter(Boolean)
      if (clauses.length > 1) lhsText = clauses[clauses.length - 1]
      if (/[与和及、]/.test(lhsText)) parts = lhsText.split(/\s*(?:[与和及、])\s*/).map(item => item.trim()).filter(Boolean)
    }
    return parts.map(item => item.trim()).filter(item => item.length >= 1 && item.length <= 36).slice(0, 6)
  }
  if (kind === 'difference') return splitOperands(stripFormulaUnit(rhs)).slice(0, 4)
  if (kind === 'threshold') return [lhs.trim(), rhs.trim()].filter(Boolean).slice(0, 2)
  return []
}

/** 把一条公式/勾稽文本解析成结构化规则：kind / op / lhs / rhs / operands / scale */
export function parseFormulaRule(text) {
  const normalized = normalizeFormulaText(text)
  if (!normalized) return null
  let kind = 'equation'
  let op = ''
  let lhs = ''
  let rhs = ''
  const ineq = normalized.match(/^(.{2,80}?)\s*(<=|>=|≤|≥|不超过|不高于|不低于|不少于|至少|至多)\s*([^，,；;]+?)(?:[，,；;].*)?$/)
  if (ineq) {
    lhs = ineq[1].trim()
    op = mapFormulaOp(ineq[2])
    rhs = stripFormulaUnit(ineq[3].trim())
    kind = 'threshold'
  }
  else {
    const at = findFormulaEq(normalized)
    if (at > 0) {
      lhs = normalized.slice(0, at).trim()
      const rawRhs = normalized.slice(at + 1).trim()
      const firstClause = rawRhs.split(/[，,；;]/)[0].trim()
      rhs = stripFormulaUnit(firstClause || rawRhs)
      op = '='
      if (/[÷/]/.test(rhs)) kind = 'ratio'
      else if (/[+＋]/.test(rhs)) kind = 'sum'
      else if (/[+＋]/.test(lhs)) kind = 'sum'
      else if (/[-−]/.test(rhs.replace(/^\s*-/, ''))) kind = 'difference'
      else if (/^100\s*%$/.test(rhs) && /(?:之和|合计|占比)/.test(lhs)) kind = 'share-total'
      else if (/之和/.test(lhs) || (/(?:守恒|恒等式|满足等式)/.test(normalized) && /之和|相加|与/.test(lhs))) kind = 'sum'
    }
    else {
      const share = normalized.match(/(?:占比)?合计\s*(?:为|等于|=)?\s*(\d+(?:\.\d+)?)\s*%/)
      if (share) {
        kind = 'share-total'
        op = '='
        lhs = '占比合计'
        rhs = `${share[1]}%`
      }
      else {
        const sumEq = normalized.match(/^(.{2,120}?)(?:之和)?(?:严格)?(?:等于|为|=)\s*([^，,；;]+)/)
        if (sumEq) {
          lhs = sumEq[1].trim()
          rhs = stripFormulaUnit(sumEq[2].trim())
          op = '='
          kind = 'sum'
        }
      }
    }
  }
  if (!op) return null
  const operands = extractFormulaOperands(kind, lhs, rhs, normalized)
  const scale = /[×*]\s*100\s*%?/.test(normalized) ? 100 : undefined
  return {
    kind,
    op,
    lhs: lhs.trim(),
    rhs: rhs.trim(),
    operands,
    ...(scale ? { scale } : {}),
    expression: normalized,
  }
}

function extractFormulas(text, tables) {
  const out = []
  const seen = new Set()
  const push = (section, line, extra = {}) => {
    const t = normalizeFormulaText(line)
    if (!t || !looksLikeFormula(t)) return
    // 排除接口/性能/轮询等工程 SLA 阈值，避免混进业务公式口径
    if (/(?:轮询|刷新成功|响应|帧率|首屏|启动|加载|内存|进程|稳定性|实时性)/.test(t) && !/[^<>!]=[^=]/.test(t)) return
    const key = t.replace(/\s+/g, '')
    if (seen.has(key)) return
    seen.add(key)
    const parsed = parseFormulaRule(t)
    if (!parsed) return
    out.push({ section, text: t, ...extra, ...parsed })
  }
  for (const metric of metricTables(tables)) {
    if (metric.formula) push(metric.section, `${metric.name} = ${metric.formula}${metric.unit ? `（${metric.unit}）` : ''}`)
  }
  // 所有表格单元格（如 FR 表的业务口径列）都可能藏有公式/勾稽/阈值规则
  for (const table of tables) {
    if (classifyTable(table) === 'metric') continue
    for (const row of table.rows) {
      const rowKey = clean(row[0] || '').slice(0, 32)
      for (const cell of row) {
        if (!cell || cell.length > 220) continue
        push(table.section || rowKey, cell, rowKey ? { row: rowKey } : {})
      }
    }
  }
  for (const line of collectLines(text)) {
    push('', line)
  }
  return out.slice(0, 30)
}

function extractInteractions(text) {
  const seen = new Set()
  const out = []
  for (const line of collectLines(text)) {
    if (!/(点击|切换|悬停|下钻|联动|筛选|返回|展开|选中|轮询|刷新)/.test(line)) continue
    if (line.length < 4 || line.length > 180) continue
    if (!/[一-龥]/.test(line)) continue
    const t = clean(line).replace(/^[-*•]\s*/, '')
    if (seen.has(t)) continue
    seen.add(t)
    out.push(t)
  }
  return out.slice(0, 40)
}

function extractDataSources(text) {
  const seen = new Set()
  const out = []
  for (const line of collectLines(text)) {
    if (!/(数据来源|接口|平台|网关|日志|埋点|经分|cBSS|API)/i.test(line)) continue
    if (line.length < 4 || line.length > 180) continue
    const t = clean(line).replace(/^[-*•]\s*/, '')
    if (seen.has(t)) continue
    seen.add(t)
    out.push(t)
  }
  return out.slice(0, 20)
}

function extractPages(text) {
  const pages = []
  const seen = new Set()
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n')
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const m = line.match(/^\s*(?:#{1,6}\s*)?(?:(\d+)\s*[.、]\s*)?页面\s*[一二三四五六七八九十\d]+\s*[：:]\s*([^（(\n]+)/)
    if (!m) continue
    const prefix = m[1] || null
    const name = clean(m[2]).replace(/[。；;，,]+$/, '')
    if (!name || name.length > 24) continue
    const key = `${prefix || ''}|${name}`
    if (seen.has(key)) continue
    seen.add(key)
    pages.push({ value: `p${pages.length + 1}`, label: name, prefix, line: i })
  }
  return pages
}

function extractFrModules(tables) {
  const table = tables.find(t => classifyTable(t) === 'fr')
  if (!table) return []
  const header = table.header
  const idCol = 0
  const titleCol = header.findIndex((h, i) => i > 0 && /功能点|展示项|名称|需求/.test(h))
  if (titleCol < 0) return []
  const descCols = header.map((h, i) => i).filter(i => i !== idCol && i !== titleCol && !/优先级|角色/.test(header[i] || ''))
  return table.rows.map(row => {
    const id = clean(row[idCol])
    const title = clean(row[titleCol])
    const desc = descCols.map(i => row[i]).filter(Boolean).join('；')
    return { id, title, desc, sourceSection: table.section || '' }
  }).filter(m => m.title)
}

function detectGroup(text) {
  const t = String(text || '')
  if (/左(?:侧|栏|边|上|下|轨)/.test(t)) return 'left'
  if (/右(?:侧|栏|边|上|下|轨)/.test(t)) return 'right'
  if (/底(?:部|栏|方)/.test(t)) return 'bottom'
  if (/顶(?:部|栏)/.test(t)) return 'top'
  if (/中(?:央|间|栏|区)/.test(t)) return 'center'
  return ''
}

function extractModules(text, sections, targets, tables, pages) {
  const byIndex = new Map(sections.map(s => [s.index, s]))
  const frModules = extractFrModules(tables)
  if (frModules.length) {
    return frModules.map(m => ({
      ...m,
      kind: 'fr',
      group: detectGroup(`${m.title} ${m.desc}`.slice(0, 300)),
    }))
  }
  const modules = []
  const seen = new Set()
  const widgetHint = /(地图|KPI|指标|排行|排名|列表|告警|表格|明细|清单|趋势|折线|柱状|柱图|环图|饼图|占比|构成|进度|仪表|时间轴|状态墙|状态栏|流程|链路|卡片)/
  for (const target of targets) {
    const full = sectionContentWithChildren(target, byIndex)
    const sectionText = `${target.title}\n${full}`
    const lines = String(full || '').split('\n')
    const bullets = []
    for (const line of lines) {
      const m = line.match(/^\s*(?:\d+[.、]|[-*•])\s+(.+)$/)
      if (m && m[1].trim().length >= 4) bullets.push(clean(m[1]))
    }
    const headingHasWidget = widgetHint.test(target.title)
    const contextOnly = /(背景|目标|范围|口径|验收|说明|术语|非功能|概述|页面定位|布局|视觉|交互|数据来源|质量校验|总体要求|限制|差异|原则|问题|建议|尺寸|性能|稳定性|权限|安全|审计|部署|接口|规范|约束|风险|附录|版本|版权|目录)/.test(target.title)
    if (headingHasWidget) {
      const key = target.id || target.title
      if (!seen.has(key)) {
        seen.add(key)
        modules.push({ id: target.id, title: target.title, desc: full || target.title, sourceSection: target.id, kind: 'section', group: detectGroup(sectionText) })
      }
      continue
    }
    if (contextOnly) continue
    for (const item of bullets) {
      if (!widgetHint.test(item)) continue
      const key = `${target.id}|${item.slice(0, 40)}`
      if (seen.has(key)) continue
      seen.add(key)
      modules.push({ id: target.id, title: item.slice(0, 24), desc: item, sourceSection: target.id, kind: 'bullet', group: detectGroup(item) })
    }
  }
  if (!modules.length) {
    return targets.map(target => ({
      id: target.id,
      title: target.title,
      desc: sectionContentWithChildren(target, byIndex) || target.title,
      sourceSection: target.id,
      kind: 'section',
      group: detectGroup(`${target.title} ${sectionContentWithChildren(target, byIndex)}`.slice(0, 300)),
    }))
  }
  return modules
}

function parseKpiCount(text) {
  const textStr = String(text || '')
  const m = textStr.match(/(\d{1,2})\s*(?:大|个)?\s*(?:核心)?\s*(?:KPI|指标卡)/i)
    || textStr.match(/(\d{1,2})\s*(?:张|个)\s*(?:指标)?\s*卡片/)
  return m ? Number(m[1]) : 0
}

function parseKpiLabels(text, count, intakeMetrics) {
  const t = String(text || '')
  const after = t.match(/(?:KPI|指标卡)\s*(?:指标)?\s*[：:]\s*([^。\n]+)/i)
  if (after) {
    const labels = after[1].split(/[、,，]/).map(s => clean(s).replace(/^(?:包含|包括|分别为)/, '')).filter(s => s && s.length <= 14)
    if (labels.length >= 1) return labels.slice(0, count)
  }
  const metricNames = (intakeMetrics || []).map(m => m.name).filter(Boolean).slice(0, count)
  const out = []
  for (let i = 0; i < count; i += 1) out.push(metricNames[i] || `指标 ${i + 1}`)
  return out
}

function cleanModuleTitle(text) {
  return clean(text)
    .replace(/^[0-9]+(?:\.[0-9]+)*[.、\s]*/, '')
    .replace(/（(?:精确|已确认需求|精确需求)）/g, '')
    .trim()
}

function extractMetricLabels(text, limit = 6) {
  const m = String(text || '').match(/(?:展示指标|核心指标|关键指标|指标)[：:]\s*([^。\n]+)/)
  if (!m) return []
  const parts = m[1].split(/[、；;]/)
  const labels = []
  for (const part of parts) {
    const s = clean(part)
    const pm = s.match(/（([^）]+)）|\(([^)]+)\)/)
    let label = pm ? (pm[1] || pm[2]).split(/[，,]/)[0] : s.split(/[（(：:]/)[0]
    label = clean(label).replace(/^(?:展示|包含|包括)/, '').trim()
    if (!label || label.length > 12) continue
    if (/^[A-Za-z_]+$/.test(label)) continue
    if (!labels.includes(label)) labels.push(label)
    if (labels.length >= limit) break
  }
  return labels
}

function kpiUnitOf(label, text) {
  const s = `${label} ${text || ''}`
  if (/%|率|占比/.test(label)) return '%'
  if (/分钟|时长|时间/.test(label) && /分钟/.test(s)) return '分钟'
  if (/产量|吨/.test(s) && /产量|吨/.test(label)) return '吨'
  if (/亩/.test(s) && /面积/.test(label)) return '亩'
  if (/万元/.test(s) && /产值|资金|价格/.test(label)) return '万元'
  if (/台/.test(s) && /农机|设备/.test(label)) return '台'
  return '个'
}

function makeKpiWidget(label, idx, text) {
  const unit = kpiUnitOf(label, text)
  return {
    type: 'kpi',
    title: clean(label).slice(0, 12) || `指标 ${idx + 1}`,
    value: unit === '%' ? Math.min(97, 62 + idx * 7) : 100 + idx * 17,
    unit,
    delta: Number(((idx % 2 ? -1 : 1) * (1.6 + idx * 0.8)).toFixed(1)),
    deltaLabel: '较上期',
  }
}

function widgetTitleFromClause(clause, fallback) {
  let t = clean(clause).replace(/（[^）]*）/g, '').replace(/\([^)]*\)/g, '')
  if (/[：:]/.test(t)) {
    const idx = t.search(/[：:]/)
    const before = t.slice(0, idx).replace(/^(?:顶部|底部|左侧|右侧|左栏|右栏|中间|中心|中央|左上|左下|右上|右下)\s*/, '').trim()
    const after = t.slice(idx + 1).trim()
    t = after || before
  }
  t = t.replace(/^(?:顶部|底部|左侧|右侧|左栏|右栏|中间|中心|中央|左上|左下|右上|右下)\s*[：:、,，]?\s*/, '')
  t = t.split(/[，,。；;]/)[0].trim()
  t = t.replace(/(?:区域|模块|面板|卡片|部分|数据)\s*$/, '')
  if (/^(?:KPI|指标卡)/i.test(t)) return fallback
  if (t.length > 14) t = t.slice(0, 14)
  return t || fallback
}

function chartFromKind(title, kind) {
  if (kind === 'line' || kind === 'bar') {
    return {
      type: 'chart', title: title.slice(0, 16), kind,
      categories: ['第1期', '第2期', '第3期', '第4期', '第5期', '第6期'],
      series: [{ name: title.slice(0, 8), data: [32, 48, 41, 62, 58, 71] }],
    }
  }
  if (kind === 'pie') {
    return {
      type: 'chart', title: title.slice(0, 16), kind: 'pie',
      items: [{ name: '类别 A', value: 42 }, { name: '类别 B', value: 28 }, { name: '类别 C', value: 18 }, { name: '类别 D', value: 12 }],
    }
  }
  return { type: 'chart', title: title.slice(0, 16), kind: 'gauge', value: 72, unit: '%', max: 100 }
}

function detectChartKinds(text) {
  const t = String(text || '')
  const out = []
  if (/(折线|曲线|趋势|走势)/.test(t)) out.push('line')
  if (/(柱状|柱图|柱形|条形|横条|对比)/.test(t)) out.push('bar')
  if (/(环图|饼图|环形|构成|结构图|结构占比)/.test(t)) out.push('pie')
  if (/(仪表|达成)/.test(t)) out.push('gauge')
  return [...new Set(out)]
}

function baseMapWidget(title, text) {
  return {
    type: 'map',
    title: clean(title || '区域分布地图').replace(/^(?:中央|中间|全屏|3D\s*)/g, '').slice(0, 14) || '区域分布地图',
    map3d: /3D|全屏|孪生|区县|铺底|底图/.test(String(text || '')) ? 'extrude' : undefined,
    regions: [
      { name: '广东', value: 86 }, { name: '江苏', value: 72 }, { name: '浙江', value: 64 },
      { name: '山东', value: 58 }, { name: '四川', value: 51 }, { name: '福建', value: 44 },
    ],
  }
}

function inferStructuredModule(module, intake, nextId) {
  const baseTitle = cleanModuleTitle(module.title)
  const title = baseTitle.replace(/^(?:左侧|右侧|底部|顶部|中央|中间|全屏|3D)+\s*/, '') || baseTitle
  const full = `${baseTitle}\n${module.desc || ''}`
  const group = module.group || detectGroup(full) || 'center'
  const widgets = []
  const seen = new Set()
  const push = (w) => {
    const key = `${w.type}|${w.kind || ''}|${w.title || ''}`
    if (seen.has(key)) return
    seen.add(key)
    widgets.push({ ...w, id: nextId(), group })
  }
  const t = baseTitle
  if (/地图/.test(t)) {
    push(baseMapWidget(t, full))
    return widgets
  }
  if (/指标卡|核心指标|KPI/i.test(t)) {
    const bulletLabels = [...String(module.desc || '').matchAll(/^\s*[•\-*]\s*([^：:\n]{2,12})/gm)]
      .map(m => clean(m[1])).filter(s => s && !/^(?:数据|口径|展示)/.test(s))
    const metricLabels = extractMetricLabels(full, 6)
    const countMatch = full.match(/(\d{1,2})\s*张\s*(?:指标)?\s*卡片/) || full.match(/(\d{1,2})\s*(?:大|个)?\s*(?:核心)?\s*(?:KPI|指标卡)/i)
    const count = Math.max(1, Math.min(6, Number(countMatch?.[1]) || bulletLabels.length || metricLabels.length || 3))
    const labels = bulletLabels.length ? bulletLabels : (metricLabels.length ? metricLabels : parseKpiLabels(full, count, intake.metrics))
    for (let i = 0; i < count; i += 1) push(makeKpiWidget(labels[i] || `${title} ${i + 1}`.slice(0, 12), i, full))
    return widgets
  }
  if (/排行.*告警|告警.*排行/.test(t)) {
    const rankWord = t.includes('区级') ? '区级排行' : t.includes('行业') ? '行业排行' : '区域排行'
    push({ type: 'rank', title: rankWord, items: [{ name: '对象 A', value: 96 }, { name: '对象 B', value: 82 }, { name: '对象 C', value: 68 }, { name: '对象 D', value: 54 }] })
    push({ type: 'list', title: '实时告警', items: [{ level: 'major', time: '09:10', text: '事件 A 超过阈值' }, { level: 'info', time: '09:20', text: '事件 B 已处理' }] })
    return widgets
  }
  if (/图表卡片|图表/.test(t)) {
    const kinds = detectChartKinds(full)
    const cardCount = Number((full.match(/(\d{1,2})\s*张\s*(?:图表)?\s*卡片/) || [])[1]) || 4
    const useKinds = (kinds.length ? kinds : ['line', 'bar', 'pie', 'gauge']).slice(0, Math.min(4, Math.max(1, cardCount)))
    const bulletLabels = [...String(module.desc || '').matchAll(/^\s*[•\-*]\s*([^：:\n]{2,12})/gm)]
      .map(m => clean(m[1])).filter(Boolean)
    useKinds.forEach((kind, i) => {
      const label = bulletLabels[i] || `${title}${i + 1}`
      push(chartFromKind(label, kind))
    })
    return widgets
  }
  if (/状态栏|运行状态|状态墙/.test(t)) {
    push({
      type: 'status', title, columns: 2,
      items: [{ name: '节点 A', status: 'online', detail: '运行正常' }, { name: '节点 B', status: 'warning', detail: '需关注' }],
    })
    return widgets
  }
  if (/明细|表格|清单|台账/.test(t)) {
    push({
      type: 'table', title: `${title}明细`, columns: [{ key: 'name', label: '对象' }, { key: 'value', label: '数值', align: 'right' }, { key: 'status', label: '状态' }],
      rows: [{ name: '对象 A', value: 128, status: '正常' }, { name: '对象 B', value: 86, status: '告警' }, { name: '对象 C', value: 42, status: '正常' }],
    })
    if (/进度条|进度|水位|完成率/.test(full)) {
      push({
        type: 'progress', title: `${title}进度`,
        items: [{ name: '项目 A', value: 82, max: 100, unit: '%' }, { name: '项目 B', value: 64, max: 100, unit: '%' }, { name: '项目 C', value: 48, max: 100, unit: '%' }],
      })
    }
    return widgets
  }
  if (/趋势|走势/.test(t)) {
    push(chartFromKind(title, 'line'))
    return widgets
  }
  return null
}

function inferFrModule(module, intake, nextId) {
  const baseTitle = cleanModuleTitle(module.title)
  const full = `${baseTitle}\n${module.desc || ''}`
  const group = module.group || detectGroup(full) || 'center'
  const widgets = []
  const seen = new Set()
  const push = (w) => {
    const key = `${w.type}|${w.kind || ''}|${w.title || ''}`
    if (seen.has(key)) return
    seen.add(key)
    widgets.push({ ...w, id: nextId(), group })
  }
  const labels = extractMetricLabels(full, 6)
  if (/指标卡|KPI|核心指标/.test(baseTitle)) {
    const n = Math.max(1, Math.min(5, labels.length || parseKpiCount(full) || 3))
    for (let i = 0; i < n; i += 1) push(makeKpiWidget(labels[i] || `${baseTitle} ${i + 1}`.slice(0, 12), i, full))
  }
  if (/地图/.test(baseTitle) || /地图区县|分布地图|区县区块/.test(full.slice(0, 250))) {
    const mapTitle = baseTitle.includes('地图') ? baseTitle.replace(/指标卡.*?与/, '').slice(0, 14) : `${baseTitle.slice(0, 8)}分布地图`
    push(baseMapWidget(mapTitle || '区域分布地图', full))
  }
  if (/明细面板/.test(baseTitle)) {
    const panelTitle = baseTitle.replace(/（[^）]*）/g, '').slice(0, 12)
    push({
      type: 'metrics', title: panelTitle.slice(0, 14), columns: 3,
      items: (labels.length ? labels : ['指标 A', '指标 B', '指标 C']).slice(0, 4).map((label, i) => ({ label, value: 120 - i * 18, unit: kpiUnitOf(label, full), delta: 2.1 - i * 0.4 })),
    })
    push({
      type: 'table', title: `${panelTitle.slice(0, 10)}明细`,
      columns: [{ key: 'name', label: '对象' }, { key: 'value', label: '数值', align: 'right' }, { key: 'share', label: '占比', align: 'right' }],
      rows: [{ name: '对象 A', value: 128, share: '42%' }, { name: '对象 B', value: 86, share: '28%' }, { name: '对象 C', value: 64, share: '21%' }],
    })
  }
  if (/趋势图|趋势|走势/.test(baseTitle)) push(chartFromKind(baseTitle.replace(/趋势图|趋势/g, '趋势').slice(0, 12), 'line'))
  if (/预警/.test(baseTitle)) {
    push({
      type: 'list', title: '未来七天预警清单',
      items: [{ level: 'critical', time: '第 1 天', text: '霜冻高风险 · 涉及重点作物' }, { level: 'major', time: '第 3 天', text: '高温中风险 · 关注区县' }, { level: 'info', time: '第 5 天', text: '气象条件平稳' }],
    })
    push(chartFromKind('未来七天风险趋势', 'bar'))
  }
  if (/看板/.test(baseTitle)) {
    if (/农机|作业/.test(baseTitle + full)) {
      push({
        type: 'metrics', title: '当日农机作业', columns: 3,
        items: [{ label: '计划作业面积', value: 32600, unit: '亩' }, { label: '实际作业面积', value: 28100, unit: '亩' }, { label: '完成率', value: 86.2, unit: '%' }],
      })
      push({ type: 'rank', title: '区县完成率排行', items: [{ name: '区县 A', value: 94 }, { name: '区县 B', value: 86 }, { name: '区县 C', value: 72 }, { name: '区县 D', value: 61 }] })
    }
    else if (/督办|项目/.test(baseTitle + full)) {
      push({
        type: 'progress', title: '资金到位率',
        items: [{ name: '主管部门 A', value: 82, max: 100, unit: '%' }, { name: '主管部门 B', value: 64, max: 100, unit: '%' }, { name: '主管部门 C', value: 48, max: 100, unit: '%' }],
      })
      push(chartFromKind('主管部门资金对比', 'bar'))
      push({
        type: 'table', title: '滞后项目清单',
        columns: [{ key: 'name', label: '项目' }, { key: 'progress', label: '进度差', align: 'right' }, { key: 'status', label: '状态' }],
        rows: [{ name: '项目 A', progress: '-18pt', status: '滞后' }, { name: '项目 B', progress: '-9pt', status: '跟踪' }],
      })
    }
    else push({ type: 'metrics', title: baseTitle.slice(0, 12), columns: 3, items: [{ label: '指标 A', value: 128, unit: '项' }, { label: '指标 B', value: 86, unit: '项' }, { label: '指标 C', value: 64, unit: '项' }] })
  }
  if (!widgets.length) {
    return null
  }
  return widgets
}

function inferClauseModule(module, intake, nextId) {
  const fullText = `${module.title}\n${module.desc || ''}`
  const baseTitle = cleanModuleTitle(module.title) || '模块'
  const group = module.group || detectGroup(fullText) || 'center'
  const widgets = []
  const seen = new Set()
  const push = (w) => {
    const key = `${w.type}|${w.kind || ''}|${w.title || ''}`
    if (seen.has(key)) return
    seen.add(key)
    widgets.push({ ...w, id: nextId(), group })
  }
  const kpiCount = parseKpiCount(fullText)
  if (kpiCount) {
    const labels = parseKpiLabels(fullText, Math.min(8, kpiCount), intake.metrics)
    const n = Math.max(1, Math.min(8, kpiCount, labels.length || kpiCount))
    for (let i = 0; i < n; i += 1) push(makeKpiWidget(labels[i] || `${baseTitle} ${i + 1}`.slice(0, 12), i, fullText))
  }
  const clauses = String(module.desc || module.title || '')
    .split(/[；;]/)
    .map(s => clean(s))
    .filter(Boolean)
  const sources = clauses.length ? clauses : [fullText]
  let mapAdded = false
  for (const clause of sources) {
    if (!clause) continue
    const clauseTitle = widgetTitleFromClause(clause, baseTitle)
    const isPureKpi = (kpiCount > 0 && /KPI|指标卡/i.test(clause))
      || /^KPI|^指标卡/i.test(clauseTitle)
      || /^\d+\s*(?:个|大)?\s*(?:核心)?\s*(?:KPI|指标卡)/i.test(clauseTitle)
    if (/地图|GIS/.test(clause)) {
      if (!mapAdded) {
        mapAdded = true
        push(baseMapWidget(clauseTitle || `${baseTitle}地图`, clause))
      }
    }
    if (!isPureKpi && !/地图|GIS/.test(clause)) {
      const kinds = detectChartKinds(clause)
      for (const kind of kinds) {
        const suffix = kind === 'line' ? '趋势' : kind === 'bar' ? '对比' : kind === 'pie' ? '构成' : '仪表'
        const title = clauseTitle.includes(suffix) ? clauseTitle : `${clauseTitle}${suffix}`
        push(chartFromKind(title, kind))
      }
      if (/(进度条|进度|水位|完成率)/.test(clause) && !/进度条.*排行/.test(clause)) {
        push({
          type: 'progress', title: clauseTitle.includes('进度') || clauseTitle.includes('水位') ? clauseTitle : `${clauseTitle}进度`,
          items: [{ name: '资源 A', value: 82, max: 100, unit: '%' }, { name: '资源 B', value: 64, max: 100, unit: '%' }, { name: '资源 C', value: 48, max: 100, unit: '%' }],
        })
      }
      if (/(排行|排名|TOP|榜)/i.test(clause)) {
        const title = /排行|排名|TOP|榜/i.test(clauseTitle) ? clauseTitle : `${clauseTitle}排行`
        push({ type: 'rank', title, items: [{ name: '对象 A', value: 96 }, { name: '对象 B', value: 82 }, { name: '对象 C', value: 68 }, { name: '对象 D', value: 54 }] })
      }
      if (/(列表|告警)/.test(clause) && !/排行列表/.test(clause)) {
        const title = /列表|告警/.test(clauseTitle) ? clauseTitle : `${clauseTitle}列表`
        push({ type: 'list', title, items: [{ level: 'major', time: '09:10', text: '事件 A 超过阈值' }, { level: 'info', time: '09:20', text: '事件 B 已处理' }] })
      }
      if (/(状态墙|状态栏|运行状态|设备状态)/.test(clause)) {
        push({ type: 'status', title: clauseTitle.includes('状态') ? clauseTitle : `${clauseTitle}状态`, columns: 2, items: [{ name: '节点 A', status: 'online', detail: '运行正常' }, { name: '节点 B', status: 'warning', detail: '需关注' }] })
      }
      if (/(时间轴|时间线|事件轴|里程碑)/.test(clause)) {
        push({ type: 'timeline', title: clauseTitle.includes('时间') ? clauseTitle : `${clauseTitle}时间轴`, items: [{ time: '09:00', text: '任务下发', status: 'done' }, { time: '10:00', text: '执行中', status: 'active' }, { time: '11:00', text: '待归档', status: 'pending' }] })
      }
      if (/(流程|链路)/.test(clause) && !/流程.*列表/.test(clause)) {
        push({ type: 'flow', title: clauseTitle.includes('流程') || clauseTitle.includes('链路') ? clauseTitle : `${clauseTitle}流程`, items: [{ name: '环节一', status: 'done', value: 20 }, { name: '环节二', status: 'active', value: 36 }, { name: '环节三', status: 'pending', value: 18 }] })
      }
      if (/(表格|明细|清单|台账|表$)/.test(clause) && !/趋势表/.test(clause)) {
        const title = /表|明细|清单|台账/.test(clauseTitle) ? clauseTitle : `${clauseTitle}明细`
        push({
          type: 'table', title, columns: [{ key: 'name', label: '对象' }, { key: 'value', label: '数值', align: 'right' }, { key: 'status', label: '状态' }],
          rows: [{ name: '对象 A', value: 128, status: '正常' }, { name: '对象 B', value: 86, status: '告警' }, { name: '对象 C', value: 42, status: '正常' }],
        })
      }
      if (/(指标组|指标格)/.test(clause)) {
        push({ type: 'metrics', title: clauseTitle.includes('指标') ? clauseTitle : `${clauseTitle}指标`, columns: 3, items: [{ label: '指标 A', value: 128, unit: '项' }, { label: '指标 B', value: 86, unit: '项' }, { label: '指标 C', value: 64, unit: '项' }] })
      }
    }
  }
  return widgets
}

function inferWidgetsFromModule(module, intake, nextId) {
  if (module.kind === 'fr') {
    const specialized = inferFrModule(module, intake, nextId)
    if (specialized && specialized.length) return specialized
  }
  if (module.kind === 'section') {
    const structured = inferStructuredModule(module, intake, nextId)
    if (structured !== null) return structured
  }
  return inferClauseModule(module, intake, nextId)
}

function rowNode(children, weight, gap = 12) {
  const list = children.filter(Boolean)
  if (!list.length) return null
  return { type: 'row', gap, ...(weight ? { weight } : {}), children: list }
}
function colNode(children, weight, gap = 12) {
  const list = children.filter(Boolean)
  if (!list.length) return null
  return { type: 'col', gap, ...(weight ? { weight } : {}), children: list }
}
function bottomRows(widgets, weight = 0.7) {
  const list = widgets.slice()
  if (!list.length) return null
  if (list.length <= 6) return rowNode(list, weight)
  const chunks = []
  for (let i = 0; i < list.length; i += 4) chunks.push(rowNode(list.slice(i, i + 4), 1))
  return { type: 'col', gap: 10, weight, children: chunks }
}

function buildColLayout(widgets, options = {}) {
  const kpis = widgets.filter(w => w.type === 'kpi').slice(0, 10)
  const rest = widgets.filter(w => w.type === 'kpi' ? false : true)
  const topKpis = kpis.map(w => ({ ...w }))
  const byGroup = { left: [], right: [], bottom: [], top: [], center: [] }
  for (const w of rest) {
    const g = ['left', 'right', 'bottom', 'top', 'center'].includes(w.group) ? w.group : 'center'
    byGroup[g].push(w)
  }
  const hasExplicit = byGroup.left.length || byGroup.right.length || byGroup.bottom.length || byGroup.top.length
  const strip = w => { const c = { ...w }; delete c.group; return c }
  const topNonKpi = byGroup.top.splice(0)
  if (topNonKpi.length) {
    for (const w of topNonKpi) {
      if (topKpis.length < 10) topKpis.push(strip(w))
      else byGroup.bottom.push(w)
    }
  }
  let hero = null
  for (const type of ['map', 'globe', 'scene', 'flow']) {
    const idx = byGroup.center.findIndex(w => w.type === type)
    if (idx >= 0) { hero = byGroup.center.splice(idx, 1)[0]; break }
  }
  if (!hero) {
    const idx = byGroup.center.findIndex(w => w.type === 'chart' || w.type === 'table')
    if (idx >= 0) hero = byGroup.center.splice(idx, 1)[0]
  }
  let left = byGroup.left.slice()
  let right = byGroup.right.slice()
  let bottom = byGroup.bottom.slice()
  let centerRest = byGroup.center.slice()
  if (!hasExplicit) {
    // 没有显式左右底分组：均匀分配到左右栏和底部
    const pool = [...left, ...centerRest, ...right].map(w => ({ ...w }))
    left = []; right = []; centerRest = []
    if (hero) pool.splice(pool.indexOf(hero), 1)
    const half = Math.ceil(pool.length / 2)
    left = pool.slice(0, Math.min(4, half))
    right = pool.slice(left.length, Math.min(8, pool.length))
    bottom = bottom.concat(pool.slice(8))
  }
  else {
    if (centerRest.length) {
      if (!hero && centerRest.length) hero = centerRest.shift()
      bottom = bottom.concat(centerRest)
    }
  }
  const top = topKpis.length ? rowNode(topKpis.map(strip), 0.46) : null
  let main = null
  if (hero) {
    const heroNode = { ...strip(hero), weight: ['map', 'globe', 'scene'].includes(hero.type) ? 2.05 : 1.8 }
    const cols = []
    if (left.length) cols.push(colNode(left.slice(0, 6).map(strip), 0.88))
    cols.push(heroNode)
    if (right.length) cols.push(colNode(right.slice(0, 6).map(strip), 0.88))
    const overflow = [...left.slice(6), ...right.slice(6)]
    bottom = overflow.concat(bottom)
    main = rowNode(cols, 1.95)
  }
  else if (left.length || right.length || bottom.length) {
    const cols = []
    if (left.length) cols.push(colNode(left.slice(0, 6).map(strip), 1))
    if (right.length) cols.push(colNode(right.slice(0, 6).map(strip), 1))
    if (cols.length) main = rowNode(cols, 1.8)
    const overflow = [...left.slice(6), ...right.slice(6)]
    bottom = overflow.concat(bottom)
  }
  const bottomNode = bottom.length ? bottomRows(bottom.map(strip), 0.7) : null
  const children = [top, main, bottomNode].filter(Boolean)
  if (!children.length) return null
  return { type: 'col', gap: 14, children }
}

function buildStageLayout(widgets, groupsHint) {
  const mapIdx = widgets.findIndex(w => w.type === 'map')
  if (mapIdx < 0) return null
  const base = { ...widgets[mapIdx], panel: 'none', bleed: true, mapHero: true }
  delete base.group
  const others = widgets.filter((_, i) => i !== mapIdx)
  const buckets = { left: [], right: [], bottom: [], top: [], center: [] }
  for (const w of others) {
    const g = ['left', 'right', 'bottom', 'top', 'center'].includes(w.group) ? w.group : 'center'
    buckets[g].push(w)
  }
  const strip = w => { const c = { ...w }; delete c.group; return c }
  const hasSides = buckets.left.length || buckets.right.length
  if (!hasSides) {
    // 无显式左右分组：按 KPI/其余均匀放入左右轨与底部
    const pool = [...buckets.top, ...buckets.center, ...buckets.bottom]
    buckets.top = []; buckets.center = []; buckets.bottom = []
    const kpis = pool.filter(w => w.type === 'kpi')
    const others2 = pool.filter(w => w.type !== 'kpi')
    if (kpis.length && !groupsHint?.hasLeftKpis) buckets.top = kpis.slice(0, 6)
    else others2.unshift(...kpis)
    const rest = pool.filter(w => !buckets.top.includes(w))
    const half = Math.ceil(rest.length / 2)
    buckets.left = rest.slice(0, half)
    buckets.right = rest.slice(half, half + Math.max(4, Math.ceil(rest.length / 2)))
    buckets.bottom = rest.slice(buckets.left.length + buckets.right.length)
  }
  const overlay = []
  if (buckets.top.length) overlay.push({ type: 'row', gap: 10, rect: { x: 368, y: 104, w: 1184, h: 104 }, children: buckets.top.slice(0, 6).map(strip) })
  const leftList = buckets.left.slice(0, 6)
  const rightList = buckets.right.slice(0, 6)
  const overflow = [...buckets.left.slice(6), ...buckets.right.slice(6)]
  if (leftList.length) overlay.push({ type: 'col', gap: 10, rect: { x: 24, y: 104, w: 330, h: 938 }, children: leftList.map(strip) })
  if (rightList.length) overlay.push({ type: 'col', gap: 10, rect: { x: 1566, y: 104, w: 330, h: 938 }, children: rightList.map(strip) })
  const bottom = [...overflow, ...buckets.bottom, ...buckets.center].slice(0, 6)
  if (bottom.length) overlay.push({ type: 'row', gap: 10, rect: { x: 368, y: 832, w: 1184, h: 210 }, children: bottom.map(strip) })
  return { type: 'stage', base, overlay }
}

function buildLayoutForPage(widgets, pageText) {
  const stageHint = /全屏.{0,8}地图|3D\s*区县地图|地图.{0,8}(?:底图|铺底|背景|全屏)|地图为底图|地图铺满/.test(String(pageText || ''))
  if (stageHint && widgets.some(w => w.type === 'map')) {
    const layout = buildStageLayout(widgets, { hasLeftKpis: widgets.some(w => w.type === 'kpi' && w.group === 'left') })
    if (layout) return layout
  }
  return buildColLayout(widgets)
}

function cleanTitleForWeb(text) {
  return clean(text).replace(/[|｜]/g, ' ').slice(0, 24) || '数据大屏'
}

function pickTheme(text) {
  const t = String(text || '')
  if (/农业|作物|农田|乡村|冷链|食品/.test(t)) return 'carbon-green-energy'
  if (/消防|应急|救援|危化|安全|告警指挥/.test(t)) return 'red-black'
  if (/政务|政府|会议|物业|文旅|医院|学校/.test(t)) return 'gov-steady'
  if (/能源|碳|电力|风电|光伏|储能/.test(t)) return 'industrial-energy'
  return 'deep-space'
}

const AXIS_DEFS = [
  { name: 'time', label: '时间范围', re: /时间范围|时间维度|时间周期|时间筛选|时段|周期|时间|年度|季度|月度|日度/ },
  { name: 'crop', label: '作物', re: /作物/ },
  { name: 'region', label: '区县', re: /区县|区域|地区|城市/ },
  { name: 'province', label: '省分', re: /省分|省份/ },
  { name: 'project', label: '项目', re: /项目/ },
  { name: 'energy', label: '能源品种', re: /能源品种|品种|能源/ },
  { name: 'platform', label: '平台', re: /系统|平台/ },
  { name: 'dept', label: '主管部门', re: /部门|主管/ },
  { name: 'channel', label: '渠道', re: /渠道/ },
]

function axisDefFor(label) {
  const text = clean(label)
  if (!text || text.length > 16) return null
  return AXIS_DEFS.find(def => def.re.test(text)) || null
}

function parseAxisOptions(raw) {
  let text = clean(raw)
  text = text.replace(/[（(][^）)]*[）)]/g, '').trim()
  text = text.replace(/^(?:仅含|仅包括|包括|包含|支持|可选|为|：|:)\s*/, '').trim()
  text = text.replace(/[一二三四五六七八九十\d]+\s*(?:档|类|项|种|个)$/, '').trim()
  if (!/[、,，/／|]/.test(text)) return []
  const tokens = text
    .split(/\s*[、,，/／|]\s*/)
    .map(clean)
    .map(item => item.replace(/^["'「『]|["'」』]$/g, '').replace(/(?:等|档|类|项)$/, '').trim())
    .filter(item => item.length >= 1 && item.length <= 10)
    .filter(item => !/(?:后|的|与|和|或|等$|及$|所有|卡片|面板|指标|切换|选择|刷新|更新|联动)/.test(item))
  const unique = [...new Set(tokens)]
  return unique.length >= 2 && unique.length <= 15 ? unique : []
}

function isAxisNameList(tokens) {
  const axisNames = new Set(AXIS_DEFS.flatMap(def => def.label.split('|')).concat(['作物', '区县', '区域', '地区', '省分', '省份', '项目', '能源品种', '品种', '系统', '平台', '部门', '渠道', '时间', '时间范围', '时间维度']))
  if (!tokens.length) return false
  return tokens.every(token => [...axisNames].some(name => token === name || token.startsWith(name) || token.endsWith(name)))
}

/**
 * 从 PRD 文本里抽取显式列出的筛选/时间轴（带枚举选项）。
 * 只识别原文明确写出的选项，不猜测业务枚举；未列选项的筛选维度记入 hints 供人工补全。
 */
export function extractStateAxes(text) {
  const raw = String(text ?? '')
  const axes = []
  const hints = []
  const addAxis = (label, optionText) => {
    const def = axisDefFor(label)
    if (!def) return
    const options = parseAxisOptions(optionText)
    if (options.length < 2) return
    const existing = axes.find(item => item.name === def.name)
    if (existing) {
      const merged = [...new Set([...existing.options.map(o => o.value), ...options])]
      if (merged.length <= 15) {
        existing.options = merged.map(value => ({ value, label: value }))
        existing.default = existing.options[0].value
      }
      return
    }
    axes.push({
      name: def.name,
      label: def.label,
      control: 'segment',
      default: options[0],
      options: options.map(value => ({ value, label: value })),
    })
  }
  const addHint = (label) => {
    for (const part of clean(label).split(/[与和、/／]/).map(item => item.trim()).filter(Boolean)) {
      const def = axisDefFor(part)
      if (!def) continue
      if (axes.some(item => item.name === def.name)) continue
      if (!hints.some(item => item.name === def.name)) {
        hints.push({ name: def.name, label: def.label, source: part })
      }
    }
  }
  const lines = raw.replace(/\r\n?/g, '\n').split('\n')
  let prevLine = ''
  for (const line of lines) {
    if (!line.trim() || /^\s*\|/.test(line)) continue
    // 1) 按时间（白天/夜间）切换 / 切换时间范围（今日/本月/本季/本年）
    for (const m of line.matchAll(/(?:按|支持|提供|选择|切换|默认)\s*([一-龥A-Za-z]{1,10})\s*[（(]([^）)]{2,80})[）)]/g)) {
      const label = m[1]
      if (!axisDefFor(label)) continue
      if (/(?:明细|分布|占比|趋势|排名|排行|统计|情况|列表|面板|视图|指标)/.test(label)) continue
      addAxis(label, m[2])
    }
    // 2) 时间范围仅含今日/本月/本季/本年；时间范围：今日/本月/
    for (const m of line.matchAll(/([一-龥A-Za-z]{1,8}(?:范围|维度|周期|筛选))\s*(?:仅含|仅包括|包括|包含|可选|支持|为|：|:)\s*([^\n。；;，,（(]{2,40})/g)) {
      addAxis(m[1], m[2])
    }
    // 3) 支持切换年度、季度、月度（选项不带括注）
    for (const m of line.matchAll(/(?:支持)?(?:切换|选择)\s*([一-龥A-Za-z0-9]{1,6}(?:\s*[、/／|]\s*[一-龥A-Za-z0-9]{1,6}){1,11})/g)) {
      const tokens = m[1].split(/\s*[、,，/／|]\s*/).map(clean).filter(Boolean)
      if (isAxisNameList(tokens)) {
        for (const token of tokens) addHint(token)
        continue
      }
      const before = line.slice(0, m.index)
      let label = ''
      for (const def of AXIS_DEFS) {
        const hit = before.match(new RegExp(def.re.source, 'g'))
        if (hit) label = hit[hit.length - 1]
      }
      if (!label) {
        const context = `${prevLine} ${before}`
        let bestIndex = -1
        for (const def of AXIS_DEFS) {
          const hit = context.match(new RegExp(def.re.source, 'g'))
          if (hit && context.search(def.re) > bestIndex) {
            bestIndex = context.search(def.re)
            label = hit[hit.length - 1]
          }
        }
      }
      if (!label && tokens.every(token => /^(?:年度|季度|月度|日度|周度|年度|今日|本月|本季|本年|月|季|年|日)$/.test(token))) label = '时间'
      if (!label) continue
      addAxis(label, tokens.join('/'))
    }
    // 4) 轴名（枚举值列表）严格形式
    for (const m of line.matchAll(/([一-龥A-Za-z]{1,8})\s*[（(]([^）)]{2,80})[）)]/g)) {
      const label = m[1]
      if (!/^(?:按|全部|选择)?(?:作物|区县|区域|地区|省分|省份|项目|能源品种|品种|系统|平台|部门|渠道|时间范围|时间段|周期)(?:类型|筛选)?$/.test(label)) continue
      addAxis(label, m[2])
    }
    // 5) 只有筛选维度、没有枚举选项：记为 hints 并写进 openQuestions
    for (const m of line.matchAll(/([一-龥A-Za-z]{1,6}(?:作物|区县|区域|地区|省分|省份|项目|能源品种|品种|系统|平台|部门|渠道|时间范围|时间维度))\s*(?:与\s*([一-龥A-Za-z]{1,6}))?\s*(?:筛选|切换|联动)/g)) {
      addHint(m[1])
      if (m[2]) addHint(m[2])
    }
    prevLine = line
  }
  return { axes, hints: hints.filter(h => !axes.some(a => a.name === h.name)) }
}

export function suggestChecksForText(text, intake = {}) {
  const t = String(text || '')
  const checks = []
  const seen = new Set()
  const add = (check) => {
    const key = JSON.stringify(check)
    if (seen.has(key)) return
    seen.add(key)
    checks.push(check)
  }
  const kpiCount = parseKpiCount(t)
  if (kpiCount > 0) add({ type: 'component', types: ['kpi'], min: Math.min(10, kpiCount) })
  else if (/KPI|指标卡/i.test(t)) add({ type: 'component', types: ['kpi'], min: 1 })
  if (/地图|GIS/.test(t)) add({ type: 'component', types: ['map'], min: 1 })
  if (/下钻|穿透|点击.{0,8}(?:省份|省分|地市|区域|地图)|返回全国/.test(t)) {
    add({ type: 'interaction', feature: 'drill' })
    if (/(?:全屏|所有|全部).{0,10}(?:指标|业务|数据).{0,10}(?:联动|更新|收敛|变化)|(?:下钻|切换).{0,12}(?:全屏|所有|全部).{0,8}(?:联动|更新|收敛)/.test(t)) {
      add({ type: 'interaction', feature: 'drill', linkAll: true })
    }
  }
  if (/筛选|联动过滤/.test(t)) add({ type: 'interaction', feature: 'drill' })
  if (/(趋势|走势|折线|曲线)/.test(t)) add({ type: 'component', types: ['chart'], kinds: ['line', 'area', 'combo'], min: 1 })
  if (/(柱状|柱图|柱形|条形|横条|对比)/.test(t)) add({ type: 'component', types: ['chart'], kinds: ['bar', 'horizontalBar', 'stackedBar', 'combo'], min: 1 })
  if (/(环图|饼图|环形|构成|占比)/.test(t)) add({ type: 'component', types: ['chart'], kinds: ['pie', 'donut', 'ring', 'treemap', 'sunburst'], min: 1 })
  if (/(仪表|达成)/.test(t)) add({ type: 'component', types: ['chart'], kinds: ['gauge', 'ring'], min: 1 })
  if (/(排行|排名|TOP)/i.test(t)) add({ type: 'component', types: ['rank', 'table', 'progress'], min: 1 })
  if (/(表格|明细|清单|台账)/.test(t)) add({ type: 'component', types: ['table'], min: 1 })
  if (/(列表|告警|通知)/.test(t)) add({ type: 'component', types: ['list', 'status'], min: 1 })
  if (/(状态墙|状态栏|运行状态|设备状态)/.test(t)) add({ type: 'component', types: ['status'], min: 1 })
  if (/(时间轴|时间线|事件轴|里程碑)/.test(t)) add({ type: 'component', types: ['timeline'], min: 1 })
  if (/(流程|链路)/.test(t)) add({ type: 'component', types: ['flow'], min: 1 })
  if (/(指标组|指标格)/.test(t)) add({ type: 'component', types: ['metrics'], min: 1 })
  if (/(进度条|进度|水位|完成率)/.test(t)) add({ type: 'component', types: ['progress'], min: 1 })
  if (/(页面|页签|导航).{0,8}(?:切换|标签)|四个一级导航|两页|多页/.test(t) && intake.pages?.length >= 2) {
    add({ type: 'state', axis: 'page', values: intake.pages.map(p => p.value), mode: 'all' })
  }
  for (const axis of intake.stateAxes || []) {
    const mentioned = new RegExp(axis.label).test(t) || axis.options.some(option => t.includes(String(option.value)))
    if (mentioned && /(筛选|切换|联动|收敛|范围|选择|点击)/.test(t)) {
      add({ type: 'state', axis: axis.name, values: axis.options.map(option => String(option.value)), mode: 'all' })
    }
  }
  return checks
}

/** 抽取叶子章节下的编号/项目符号列表项，作为候选功能点需求 */
export function extractSectionListItems(text, targets, sections) {
  const byIndex = new Map((sections || []).map(item => [item.index, item]))
  const items = []
  for (const target of targets || []) {
    const own = byIndex.get(target.index) || target
    const lines = String(own?.content || '').replace(/\r\n?/g, '\n').split('\n')
    let n = 0
    for (const line of lines) {
      if (/^\s*\|/.test(line)) continue
      const match = line.match(/^\s*(?:(\d{1,2})[.、．)]|[-*•])\s+(.+)$/)
      if (!match) continue
      const textValue = clean(match[2])
      if (textValue.length < 6) continue
      if (/^(例如|如|注|说明|备注|参见|见)/.test(textValue)) continue
      n += 1
      items.push({
        id: `${target.id}-${n}`,
        section: target.id,
        text: textValue.slice(0, 240),
        source: { section: target.id, quote: textValue.slice(0, 180) },
      })
      if (n >= 8) break
    }
  }
  return items
}

const OUT_OF_SCOPE_TITLE_RULES = [
  [/平台能力|总体原则|数据集配置|图表配置|看板配置|模板与视图|画布与页面设计|图层与组件编排|工程化辅助|共享管控/, '平台配置/编辑器/管控能力，不属于单屏离线产物'],
  [/权限管控|数据安全|动态脱敏|页面水印|审计追溯/, '权限、安全、脱敏与审计属于门户/安全平台能力'],
  [/告警与消息|数据异常告警|指标告警|看板更新通知|看板运营统计/, '告警推送与运营统计属于智能应用/数据运营系统能力'],
  [/非功能|运行保障|性能要求|环境适配|能力复用约束/, '运行保障、实时接口与国产化环境属于平台侧能力，离线产物只保留静态展示'],
  [/与其他系统的关系/, '系统集成关系说明，不在单屏产物内实现'],
  [/建设优先级/, '项目实施排期建议，不影响单屏交付范围'],
  [/服务对象与使用场景|业务背景|大屏建设定位/, '背景/定位/场景说明属于产品上下文，不是页面组件需求'],
  [/预测分析模型支撑|模型建设目标|建模范式|建模全流程/, '模型训练与后端建模流程属于平台后端，屏幕只承载预测结果展示'],
]

/** 识别 PRD 中偏平台/后端/管控的叶子章节，给出 outOfScope 建议（仅建议，不直接删除） */
export function suggestOutOfScopeSections(targets, sections) {
  const byIndex = new Map((sections || []).map(item => [item.index, item]))
  const out = []
  for (const target of targets || []) {
    const own = byIndex.get(target.index) || target
    const title = String(target.title || '').trim()
    const content = String(own?.content || '')
    for (const [re, reason] of OUT_OF_SCOPE_TITLE_RULES) {
      if (re.test(title)) {
        out.push({ section: target.id, title, reason, confidence: 'high' })
        break
      }
    }
    // 标题不含平台关键词但正文大段是接口/权限/编辑器描述时给中等置信提示
    if (!out.some(item => item.section === target.id)) {
      const techSignals = (content.match(/接口|API|REST|权限|审计|水印|脱敏|图层|编辑器|数据库|表结构|导入导出|分页|状态码/g) || []).length
      if (techSignals >= 4 && content.length > 120) {
        out.push({ section: target.id, title, reason: '正文以接口/权限/编辑器等技术契约为主，请确认是否属于单屏展示范围', confidence: 'medium' })
      }
    }
  }
  return out
}

export function buildPrdIntake(text, options = {}) {
  const raw = String(text ?? '')
  const sections = extractPrdSections(raw)
  const targets = coverageTargetSections(sections)
  const tables = parseIntakeTables(raw)
  const metrics = metricTables(tables)
  const formulas = extractFormulas(raw, tables)
  const interactions = extractInteractions(raw)
  const dataSources = extractDataSources(raw)
  const pages = extractPages(raw)
  const stateExtract = extractStateAxes(raw)
  const stateAxes = stateExtract.axes
  const filterHints = stateExtract.hints
  const frModules = extractFrModules(tables)
  const modules = extractModules(raw, sections, targets, tables, pages)
  const byIndex = new Map(sections.map(s => [s.index, s]))
  const listItems = extractSectionListItems(raw, targets, sections)
  const suggestedOutOfScope = suggestOutOfScopeSections(targets, sections)
  const title = options.title || clean(raw.match(/^#\s+(.+)$/m)?.[1] || '') || '数据大屏'
  const sourceName = options.source || ''
  const requirements = targets.map(target => {
    const full = sectionContentWithChildren(target, byIndex)
    const quote = clean(full.split('\n').slice(0, 3).join(' ')).slice(0, 180) || target.title
    const reqText = `${target.title}${full ? '：' + clean(full).slice(0, 180) : ''}`
    const checks = suggestChecksForText(`${target.title}\n${full}`, { pages, stateAxes })
    return {
      id: target.id,
      section: `${target.id} ${target.title}`,
      text: reqText.slice(0, 500),
      must: true,
      source: { file: sourceName, section: target.id, quote },
      checks,
      suggested: checks.length > 0,
      repair: checks.length ? '核对建议检查项是否完整覆盖原文' : '本节缺少可机检检查项，请补充 component / state / rule 等检查',
    }
  })
  // 叶子章节下的编号/项目符号列表项也作为候选需求（方便长 PRD 的功能点映射）
  const outOfScopeIds = new Set(suggestedOutOfScope.filter(item => item.confidence === 'high').map(item => String(item.section)))
  for (const item of listItems) {
    if (outOfScopeIds.has(String(item.section))) continue
    const checks = suggestChecksForText(item.text, { pages, stateAxes })
    requirements.push({
      id: item.id,
      section: `${item.section} · 列表项 ${item.id.split('-').pop()}`,
      text: item.text,
      must: true,
      source: { file: sourceName, section: item.section, quote: item.source.quote },
      checks,
      suggested: checks.length > 0,
      repair: checks.length ? '核对建议检查项是否完整覆盖原文' : '本节缺少可机检检查项，请补充 component / state / rule 等检查',
      fromListItem: true,
    })
  }
  const formulaHints = formulas.map(item => item.text)
  const openQuestions = []
  for (const req of requirements) {
    if (!req.checks?.length) openQuestions.push(`章节 ${req.id} 尚未生成可机检检查项，请手工补充：${req.text.slice(0, 80)}`)
  }
  if (formulaHints.length) {
    const kindCounts = {}
    for (const formula of formulas) {
      const kind = formula.kind || 'equation'
      kindCounts[kind] = (kindCounts[kind] || 0) + 1
    }
    const kindText = Object.entries(kindCounts).map(([kind, n]) => `${kind} ${n}`).join(' / ')
    openQuestions.push(`识别到 ${formulaHints.length} 条公式/勾稽规则（${kindText}），已结构化到 formulas（kind / operands），需绑定字段后转成 dataRules 并在 requirements 中增加 rule / relation 检查`)
  }
  if (interactions.length) openQuestions.push(`识别到 ${interactions.length} 条交互规则，需确认已映射到 state / interaction / 面板控件`)
  if (pages.length >= 2) openQuestions.push(`识别到 ${pages.length} 个页面：${pages.map(p => p.label).join(' / ')}，请确认是否使用 state.axes.page 分页`)
  if (stateAxes.length) openQuestions.push(`识别到筛选轴：${stateAxes.map(a => `${a.label}（${a.options.map(o => o.label).join('/')}）`).join('、')}，请核对默认值与联动范围`)
  if (filterHints.length) openQuestions.push(`识别到筛选维度：${filterHints.map(h => h.label).join('、')}，PRD 未列出完整枚举选项，请补充 options`)
  if (listItems.length) openQuestions.push(`识别到 ${listItems.length} 条编号/列表功能点（已生成候选子需求，如：${listItems.slice(0, 3).map(i => i.id).join('、')}），请核对是否都需要独立验收`)
  if (suggestedOutOfScope.length) openQuestions.push(`建议 outOfScope 章节：${suggestedOutOfScope.map(s => `${s.section}（${s.reason}）`).join('；')}`)
  for (const warning of []) openQuestions.push(warning)
  return {
    version: '1.0',
    id: options.id || 'intake',
    title,
    source: sourceName,
    sections,
    targets,
    tables: tables.map(t => ({ ...t, kind: classifyTable(t) })),
    frRows: frModules,
    pages,
    stateAxes,
    filterHints,
    listItems,
    suggestedOutOfScope,
    metrics,
    formulas,
    interactions,
    dataSources,
    modules,
    requirements,
    openQuestions,
  }
}

/** 清空 scaffold 中的模板演示数据/占位文案，输出「干净草稿」供接入真实或 mock 数据 */
export function cleanScaffoldSpec(spec) {
  const out = JSON.parse(JSON.stringify(spec || {}))
  const cleanWidget = (w) => {
    if (!w || typeof w !== 'object') return
    if (w.bind !== undefined) delete w.bind
    if (w.localState && Array.isArray(w.localState.options)) {
      for (const opt of w.localState.options) {
        if (opt && opt.widget && typeof opt.widget === 'object' && opt.widget.bind !== undefined) delete opt.widget.bind
      }
    }
    const id = w.id || w.type || '组件'
    const clear = (keys) => { for (const key of keys) delete w[key] }
    switch (w.type) {
      case 'kpi':
        w.value = null
        clear(['delta', 'deltaLabel', 'spark', 'trend'])
        w.emptyHint = '待接入数据与口径'
        w.hint = w.hint && /待补齐/.test(w.hint) ? w.hint : '待接入数据与口径'
        break
      case 'metrics':
        w.items = []
        w.emptyHint = '待接入数据'
        break
      case 'chart':
        clear(['categories', 'series', 'items', 'nodes', 'links', 'indicators', 'hierarchy', 'value', 'markPoint', 'markLine'])
        w.emptyHint = '待接入数据'
        break
      case 'map':
        clear(['regions', 'points', 'pulse', 'links', 'heatmap', 'callout', 'bars'])
        w.emptyHint = '待接入数据'
        break
      case 'rank':
      case 'progress':
      case 'list':
      case 'status':
      case 'flow':
      case 'timeline':
      case 'selector':
      case 'ticker':
      case 'dock':
      case 'insight':
        clear(['items', 'groups', 'rows'])
        w.emptyText = w.emptyText || '待接入数据'
        w.emptyHint = '待接入数据'
        break
      case 'table':
        w.rows = []
        w.emptyText = w.emptyText || '待接入数据'
        w.emptyHint = '待接入数据'
        break
      case 'text':
        w.content = '待补充页面内容'
        break
      default:
        break
    }
    if (w.title && /^(指标|图表卡片|区域排行|状态栏|模块)\s*\d+$/.test(String(w.title))) {
      w.title = `待补充${w.type === 'chart' ? '图表' : '模块'} ${String(id).replace(/^[a-z-]+/, '') || ''}`.trim()
    }
  }
  const walk = (node) => {
    if (!node || typeof node !== 'object') return
    if (node.type === 'stage') {
      walk(node.base)
      for (const item of node.overlay || []) walk(item)
      return
    }
    if (node.type === 'orbit') {
      walk(node.center)
      for (const item of node.ring || []) walk(item)
      return
    }
    if (Array.isArray(node.children)) {
      for (const child of node.children) walk(child)
      if (Array.isArray(node.rows)) for (const row of node.rows) if (Array.isArray(row)) row.forEach(walk)
    }
    if (node.type && !CONTAINER_TYPES.has(node.type)) cleanWidget(node)
  }
  const CONTAINER_TYPES = new Set(['row', 'col', 'grid', 'orbit', 'stage', 'hero-rails', 'rail'])
  if (out.layout) walk(out.layout)
  for (const cfg of Object.values(out.state?.axes || {})) {
    for (const option of cfg?.options || []) {
      if (option && typeof option === 'object' && option.layout) walk(option.layout)
    }
  }
  for (const scene of out.state?.scenes || []) if (scene?.layout) walk(scene.layout)
  clearData(out)
  out.subtitle = 'PRD SCAFFOLD · CLEAN（已清理演示数据，待接入真实/mock 数据）'
  out.footer = '草稿（已清理演示数据）：按 PRD 接入真实或 mock 数据，并补齐口径与交互后运行 check/verify'
  out.footerRight = 'SCREEN-GEN · PRD SCAFFOLD (CLEAN)'
  if (out.dataStatus) {
    out.dataStatus = { asOf: out.dataStatus.asOf || '', versionLabel: '待接入数据 · 待确认口径', sources: [] }
  }
  return out
}
function clearData(out) {
  delete out.datasets
  delete out.derive
  delete out.live
  delete out.audit
  delete out.filters
  delete out.director
}

export function buildScaffoldSpec(intake, options = {}) {
  let seq = 0
  const nextId = () => `w-${(seq += 1)}`
  const pages = intake.pages?.length >= 2 ? intake.pages : []
  const allPageText = String(intake.sections?.map(s => s.raw + '\n' + s.content).join('\n') || '')
  const defaultTheme = options.theme || pickTheme(allPageText || intake.title)
  const targetById = new Map((intake.targets || []).map(t => [t.id, t]))
  const buildPage = (page) => {
    let modules = []
    if (page && page.prefix) {
      modules = (intake.modules || []).filter(m => String(m.sourceSection || '').startsWith(`${page.prefix}.`))
      if (!modules.length) {
        modules = (intake.targets || [])
          .filter(t => String(t.id || '').startsWith(`${page.prefix}.`))
          .map(t => ({ id: t.id, title: t.title, desc: '', sourceSection: t.id, group: detectGroup(t.title) }))
      }
    }
    if (!modules.length) modules = intake.modules || []
    if (!modules.length) {
      modules = (intake.targets || []).map(t => ({ id: t.id, title: t.title, desc: '', sourceSection: t.id }))
    }
    if (!modules.length) modules = [{ id: 'main', title: intake.title || '总览', desc: intake.title, group: 'center' }]
    const widgets = []
    for (const module of modules) {
      const inferred = inferWidgetsFromModule(module, intake, nextId)
      widgets.push(...inferred)
    }
    // 每页最多保留 1 个地图，避免 PRD 中“地图点位/地图变形”等描述段落堆叠多个地图组件
    let mapSeen = false
    for (let i = widgets.length - 1; i >= 0; i -= 1) {
      if (widgets[i].type !== 'map') continue
      if (mapSeen) widgets.splice(i, 1)
      else mapSeen = true
    }
    const maxWidgets = Number.isFinite(Number(options.maxWidgets)) ? Number(options.maxWidgets) : 16
    if (widgets.length > maxWidgets) widgets.length = maxWidgets
    if (!widgets.length) {
      // 保底：至少生成一个模块（列表/文本），避免空白页
      widgets.push({
        type: 'list', id: nextId(), group: 'center',
        title: clean(modules[0].title || '模块').slice(0, 14) || '模块',
        items: [{ level: 'info', time: '09:00', text: 'PRD 草稿：请按需求补充组件' }],
      })
    }
    const pageText = modules.map(m => `${m.title}\n${m.desc || ''}`).join('\n')
    return { widgets, layout: buildLayoutForPage(widgets, pageText) || buildColLayout(widgets) }
  }
  let baseLayout
  let state
  const stateAxes = {}
  const builtLayouts = []
  if (pages.length) {
    const built = pages.map(p => ({ page: p, ...buildPage(p) }))
    baseLayout = built[0].layout
    for (const item of built) builtLayouts.push(item.layout)
    stateAxes.page = {
      control: 'segment', label: '页面', default: pages[0].value, nav: 'center',
      options: built.map((item, i) => ({
        value: item.page.value,
        label: item.page.label,
        ...(i > 0 ? { layout: item.layout } : {}),
      })),
    }
  }
  else {
    const built = buildPage(null)
    baseLayout = built.layout
    builtLayouts.push(built.layout)
  }
  // PRD 提到省分/省份且有地图时，自动接入省分下钻联动（derive scope + {province} 绑定）
  const provinceDrill = !options.clean && shouldScaffoldProvinceDrill(intake, builtLayouts)
  const provinceOptionCount = provinceDrill ? scaffoldProvinceOptionCount(intake) : 0
  const explicitProvinceAxis = (intake.stateAxes || []).find(axis => axis && axis.name === 'province')
  // 合入 PRD 显式筛选轴；组合数受预算约束（普通 64，带省分下钻 128），避免草稿一生成就超出状态预算
  const maxCombos = Number.isFinite(Number(options.maxStateCombos))
    ? Number(options.maxStateCombos)
    : (provinceDrill ? 128 : 64)
  let comboCount = pages.length ? pages.length : 1
  const skippedAxes = []
  let provinceLinked = false
  if (provinceDrill && provinceOptionCount > 0 && comboCount * provinceOptionCount <= maxCombos) {
    // 占位轴，随后由 linkScaffoldProvince 按省份索引重写 options 与数据绑定
    stateAxes.province = {
      control: 'drill',
      label: explicitProvinceAxis?.label && explicitProvinceAxis.label !== '省分' ? explicitProvinceAxis.label : '空间',
      default: '全国',
      backLabel: '返回全国',
      options: [{ value: '全国', label: '全国' }],
    }
    comboCount *= provinceOptionCount
    provinceLinked = true
  }
  else if (provinceDrill) {
    skippedAxes.push('空间（省分下钻）')
  }
  for (const axis of intake.stateAxes || []) {
    if (provinceLinked && axis.name === 'province') continue
    const optionsList = Array.isArray(axis.options) ? axis.options.filter(option => option && option.value !== undefined) : []
    if (optionsList.length < 2) continue
    if (comboCount * optionsList.length > maxCombos) {
      skippedAxes.push(axis.label || axis.name)
      continue
    }
    stateAxes[axis.name] = {
      control: axis.control || 'segment',
      label: axis.label || axis.name,
      default: axis.default !== undefined ? axis.default : optionsList[0].value,
      options: optionsList.map(option => ({ ...option })),
    }
    comboCount *= optionsList.length
  }
  if (Object.keys(stateAxes).length) state = { axes: stateAxes }
  const footerNote = skippedAxes.length ? `；筛选轴 ${skippedAxes.join('/')} 超出状态组合预算未展开` : ''
  const spec = {
    version: '1.0',
    title: cleanTitleForWeb(options.title || intake.title),
    subtitle: 'PRD SCAFFOLD · 自动生成草稿（待补数据与验收）',
    theme: defaultTheme,
    dataStatus: { asOf: '2026-12-16 09:30:00', versionLabel: 'PRD 草稿 · 模拟数据' },
    footer: `草稿：由 PRD 自动生成，需按 requirements 门禁补齐数据、交互与验收${footerNote}`,
    footerRight: 'SCREEN-GEN · PRD SCAFFOLD',
    ...(state ? { state } : {}),
    layout: baseLayout,
  }
  if (options.clean) return cleanScaffoldSpec(spec)
  if (provinceLinked) {
    // 传递显式省分选项（若有），再由 linkScaffoldProvince 生成完整选项 + 数据/绑定
    if (explicitProvinceAxis?.options?.length) spec.state.axes.province.options = explicitProvinceAxis.options.map(o => ({ ...o }))
    linkScaffoldProvince(spec, { useExistingOptions: true })
  }
  return spec
}
