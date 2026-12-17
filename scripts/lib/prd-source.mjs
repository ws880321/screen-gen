/**
 * PRD 章节抽取与「源文档 → 需求清单」覆盖校验。
 *
 * 只做确定性结构解析：Markdown 标题（支持 3.1 这类点分编号与 一、二、 中文编号），
 * 忽略代码块内标题；以「最深层可编号内容小节」作为章节覆盖目标。
 * 不猜业务：章节是否覆盖只由 requirements.json 的 source.section 决定。
 */

function cleanHeading(text) {
  return String(text || '')
    .replace(/\*\*?/g, '')
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function normalize(text) {
  return String(text ?? '').normalize('NFKC').replace(/\s+/g, '').replace(/[：:，,。;；、]/g, '').toLowerCase()
}

function stripMdHeading(text) {
  return String(text || '').replace(/^\s*#{1,6}\s+/, '').replace(/\s+#+\s*$/, '').trim()
}

function parseHeading(raw) {
  const cleaned = cleanHeading(stripMdHeading(raw))
  const dotted = cleaned.match(/^(\d+(?:[.．]\d+)+)\s*[、.．:：]?\s*(.*)$/)
  if (dotted) {
    const id = dotted[1].replace(/．/g, '.')
    return { id, title: dotted[2].trim() || id, kind: 'dotted', explicit: true }
  }
  const chinese = cleaned.match(/^([一二三四五六七八九十百]+)\s*[、.．:：]\s*(.*)$/)
  if (chinese) {
    return { id: chinese[1], title: chinese[2].trim() || cleaned, kind: 'chinese', explicit: true }
  }
  const single = cleaned.match(/^(\d{1,2})\s*[、.．:：]\s*(.+)$/)
  if (single) {
    return { id: single[1], title: single[2].trim(), kind: 'single', explicit: true }
  }
  return { id: null, title: cleaned, kind: 'plain', explicit: false }
}

/** 抽取 Markdown 标题树；返回扁平列表（含 parent / children 索引）。 */
export function extractPrdSections(text) {
  const rawLines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n')
  const headings = []
  let inFence = false
  let fenceMark = ''
  let order = 0
  let lineNo = -1
  for (const line of rawLines) {
    lineNo += 1
    const fence = line.match(/^\s*(```+|~~~+)/)
    if (fence) {
      if (!inFence) { inFence = true; fenceMark = fence[1][0] }
      else if (fence[1][0] === fenceMark) { inFence = false; fenceMark = '' }
      continue
    }
    if (inFence) continue
    const heading = line.match(/^(#{1,6})\s+(.+?)\s*$/)
    if (heading) {
      const level = heading[1].length
      // 行首 `#` 后要跟空格；`#标题` 不算
      const parsed = parseHeading(heading[2])
      const node = {
        index: order,
        level,
        raw: cleanHeading(heading[2]),
        title: parsed.title,
        id: parsed.id,
        kind: parsed.kind,
        explicit: parsed.explicit,
        line: lineNo,
        content: '',
        parent: null,
        children: [],
      }
      order += 1
      headings.push(node)
      continue
    }
    // 纯文本编号小节（如导出的 PRD 文本 `1.1 建设背景与目标`）；排除目录行（带 tab + 页码）
    if (/\t/.test(line)) continue
    if (/\s{2,}\d+\s*$/.test(line)) continue
    const plain = line.match(/^(\d+(?:[.．]\d+)+)\s+(\S.{1,58})$/)
    if (!plain) continue
    const titleText = plain[2].trim()
    if (/[。；;]/.test(titleText) || /^[%％元万亿倍人天吨度]/.test(titleText)) continue
    const id = plain[1].replace(/．/g, '.')
    const node = {
      index: order,
      level: id.split('.').length,
      raw: `${id} ${titleText}`,
      title: titleText,
      id,
      kind: 'dotted',
      explicit: true,
      line: lineNo,
      content: '',
      parent: null,
      children: [],
    }
    order += 1
    headings.push(node)
  }
  // 按原始行填充每个标题到下一个标题之间的正文（用于 intake 抽公式/交互/模块）
  const lineSet = new Map(headings.map(h => [h.line, h]))
  let current = null
  for (let idx = 0; idx < rawLines.length; idx += 1) {
    const h = lineSet.get(idx)
    if (h) { current = h; continue }
    if (current) current.content += `${rawLines[idx]}\n`
  }
  for (const h of headings) {
    h.content = h.content.replace(/\n{3,}/g, '\n\n').trim()
  }
  // 构建父子关系
  const stack = []
  for (const node of headings) {
    while (stack.length && stack[stack.length - 1].level >= node.level) stack.pop()
    if (stack.length) {
      node.parent = stack[stack.length - 1].index
      stack[stack.length - 1].children.push(node.index)
    }
    stack.push(node)
  }
  return headings
}

function isCandidate(section, byIndex) {
  if (!section || section.level <= 1) return false
  if (section.kind === 'dotted') return true
  if (section.kind === 'chinese') return true
  if (section.kind === 'single') {
    // 顶层 `## 1. 概述` 可作为章节；`#### 1. 统计周期联动` 这种挂在 2.2 下的列举标题不作为覆盖目标
    let p = section.parent
    while (p !== null && p !== undefined) {
      const parent = byIndex.get(p)
      if (!parent) break
      if (parent.kind === 'dotted' || parent.kind === 'chinese') return false
      p = parent.parent
    }
    return true
  }
  return false
}

/** 覆盖目标 = 没有候选后代的“叶子编号章节”。 */
export function coverageTargetSections(sections) {
  const byIndex = new Map((sections || []).map(s => [s.index, s]))
  const candidates = new Set()
  for (const section of sections || []) {
    if (isCandidate(section, byIndex)) candidates.add(section.index)
  }
  const hasCandidateDescendant = index => {
    const stack = [...(byIndex.get(index)?.children || [])]
    while (stack.length) {
      const child = byIndex.get(stack.pop())
      if (!child) continue
      if (candidates.has(child.index)) return true
      stack.push(...child.children)
    }
    return false
  }
  const numbered = [...candidates]
    .map(index => byIndex.get(index))
    .filter(section => !hasCandidateDescendant(section.index))
  if (numbered.length) {
    return numbered.map(section => ({
      id: section.id,
      title: section.title,
      raw: section.raw,
      level: section.level,
      kind: section.kind,
      index: section.index,
      parent: section.parent,
    }))
  }
  // 没有编号小节的短 PRD：用 Markdown 二级/三级标题作为覆盖目标（如 ## 必须表达 / ## 视觉与交互）
  const plainHeads = (sections || []).filter(section => section.kind === 'plain' && section.level >= 2 && section.level <= 3)
  const hasChildHeading = section => {
    const stack = [...(section.children || [])]
    while (stack.length) {
      const child = byIndex.get(stack.pop())
      if (!child) continue
      if (child.kind === 'plain' && child.level <= 3) return true
      stack.push(...child.children)
    }
    return false
  }
  return plainHeads
    .filter(section => !hasChildHeading(section))
    .map(section => ({
      id: section.raw || section.title,
      title: section.title,
      raw: section.raw,
      level: section.level,
      kind: 'plain',
      index: section.index,
      parent: section.parent,
    }))
}

function refText(ref) {
  if (ref === null || ref === undefined) return ''
  if (typeof ref === 'object') return String(ref.section ?? ref.id ?? ref.title ?? '')
  return String(ref)
}

/** 需求引用的源章节：优先 source.section，其次 sourceSection，再其次 section。 */
export function requirementSourceRef(req) {
  if (!req || typeof req !== 'object') return ''
  if (req.source && typeof req.source === 'object') {
    const raw = req.source.section ?? req.source.sectionId ?? req.source.id
    if (raw !== undefined && raw !== null && String(raw).trim()) return String(raw).trim()
  }
  if (req.sourceSection !== undefined && req.sourceSection !== null && String(req.sourceSection).trim()) {
    return String(req.sourceSection).trim()
  }
  if (req.section !== undefined && req.section !== null && String(req.section).trim()) {
    return String(req.section).trim()
  }
  return ''
}

function matchSection(section, normRef) {
  if (!normRef) return 0
  const idNorm = normalize(section.id)
  const titleNorm = normalize(section.title)
  const rawNorm = normalize(section.raw)
  if (idNorm && normRef === idNorm) return 100
  if (titleNorm && normRef === titleNorm) return 90
  if (rawNorm && normRef === rawNorm) return 90
  if (idNorm && normRef.startsWith(idNorm)) {
    const rest = normRef.slice(idNorm.length)
    // 防止 "3.1" 命中 "3.10"；id 后应是非数字边界（normalize 已去空格）
    if (!/^\d/.test(rest)) {
      if (!rest) return 100
      if (titleNorm && (rest.includes(titleNorm) || titleNorm.includes(rest))) return 85
      // 中文编号/点分编号后跟标题文本，或需求原句以章节号开头
      if (rest.length >= 1 && /[一-龥a-z【（(]/.test(rest)) return 70
    }
  }
  if (titleNorm && titleNorm.length >= 2 && (normRef.includes(titleNorm) || titleNorm.includes(normRef))) return 60
  if (rawNorm && rawNorm.length >= 2 && (normRef.includes(rawNorm) || rawNorm.includes(normRef))) return 55
  return 0
}

/** 把需求里的 source 引用解析为 sections 中的章节（返回分数最高的）。 */
export function resolveSectionRef(ref, sections) {
  const normRef = normalize(refText(ref))
  if (!normRef) return null
  let best = null
  let bestScore = 0
  for (const section of sections || []) {
    const score = matchSection(section, normRef)
    if (score > bestScore) { best = section; bestScore = score }
  }
  return best
}

function isAncestor(ancestor, section, byIndex) {
  if (!ancestor || !section) return false
  let p = section.parent
  while (p !== null && p !== undefined) {
    if (p === ancestor.index) return true
    const parent = byIndex?.get(p)
    p = parent ? parent.parent : null
  }
  return false
}

/**
 * 校验需求清单是否覆盖源 PRD 的所有叶子编号章节。
 * @param {object} requirementsSpec requirements.json 内容
 * @param {string} sourceText PRD 原文
 */
export function evaluateSourceCoverage(requirementsSpec, sourceText, { sourceFile = '' } = {}) {
  const sections = extractPrdSections(sourceText)
  const byIndex = new Map(sections.map(s => [s.index, s]))
  const targets = coverageTargetSections(sections)
  const requirements = Array.isArray(requirementsSpec?.requirements) ? requirementsSpec.requirements : []
  const outOfScopeRaw = Array.isArray(requirementsSpec?.outOfScope) ? requirementsSpec.outOfScope : []
  const outOfScope = outOfScopeRaw.map(item => {
    if (typeof item === 'string') return { section: item, reason: '' }
    return { section: String(item?.section ?? item?.id ?? ''), reason: String(item?.reason ?? '') }
  }).filter(item => item.section)

  const coverageRows = []
  const missing = []
  let coveredCount = 0
  let excludedCount = 0
  for (const target of targets) {
    const targetSection = byIndex.get(target.index) || target
    const coveredBy = []
    for (const req of requirements) {
      if (!req || typeof req !== 'object') continue
      if (req.must === false) continue
      const ref = requirementSourceRef(req)
      if (!ref) continue
      const resolved = resolveSectionRef(ref, sections)
      if (!resolved) continue
      // 需求指向目标本身、目标的祖先（章节包含关系），都算覆盖
      if (resolved.index === target.index || isAncestor(resolved, targetSection, byIndex)) {
        coveredBy.push(req.id || req.text || '(未命名需求)')
      }
    }
    const excludedBy = outOfScope.find(item => {
      const resolved = resolveSectionRef(item.section, sections)
      return resolved && (resolved.index === target.index || isAncestor(resolved, targetSection, byIndex))
    })
    let status = 'missing'
    if (coveredBy.length) { status = 'covered'; coveredCount += 1 }
    else if (excludedBy) { status = 'outOfScope'; excludedCount += 1 }
    else missing.push({ id: target.id, title: target.title, raw: target.raw })
    coverageRows.push({
      id: target.id,
      title: target.title,
      raw: target.raw,
      status,
      coveredBy,
      ...(excludedBy ? { reason: excludedBy.reason || '显式排除' } : {}),
    })
  }

  const warnings = []
  const requirementsWithoutSource = []
  const unknownRefs = []
  requirements.forEach(req => {
    if (!req || typeof req !== 'object') return
    const ref = requirementSourceRef(req)
    if (!ref) requirementsWithoutSource.push(req.id || req.text || '(未命名需求)')
    else if (!resolveSectionRef(ref, sections)) unknownRefs.push({ id: req.id || '', ref })
  })
  requirementsWithoutSource.forEach(id => warnings.push(`需求 ${id}: 未标注来源章节（source.section）`))
  unknownRefs.forEach(item => warnings.push(`需求 ${item.id}: 来源章节「${item.ref}」在源 PRD 中找不到`))

  const total = coverageRows.length
  return {
    sourceFile,
    pass: total > 0 && missing.length === 0,
    total,
    covered: coveredCount,
    outOfScope: excludedCount,
    missing: missing.length,
    coverageRate: total ? Number((coveredCount / total).toFixed(4)) : 0,
    blocking: missing.map(item => item.id),
    sections: coverageRows,
    missingSections: missing,
    allSections: sections.map(s => ({ id: s.id, title: s.title, raw: s.raw, level: s.level, kind: s.kind, parent: s.parent })),
    requirementsWithoutSource,
    unknownRefs,
    warnings,
  }
}

export function formatSourceCoverageMarkdown(coverage) {
  if (!coverage) return ''
  const lines = [
    '# 源 PRD 章节覆盖',
    '',
    `- 源文件：${coverage.sourceFile || '-'}`,
    `- 判定：**${coverage.pass ? '通过' : '未通过'}**`,
    `- 叶子编号章节：${coverage.total} · 已覆盖 ${coverage.covered} · 显式排除 ${coverage.outOfScope} · 缺口 ${coverage.missing}`,
    `- 覆盖率：${(coverage.coverageRate * 100).toFixed(1)}%`,
    '',
    '| 章节 | 标题 | 状态 | 覆盖需求 | 说明 |',
    '|---|---|---|---|---|',
  ]
  for (const row of coverage.sections || []) {
    const statusText = row.status === 'covered' ? '已覆盖' : row.status === 'outOfScope' ? '排除' : '缺口'
    lines.push(`| ${row.id} | ${row.title.replace(/\|/g, '/')} | ${statusText} | ${row.coveredBy.join(', ') || '-'} | ${(row.reason || '').replace(/\|/g, '/')} |`)
  }
  if (coverage.warnings?.length) {
    lines.push('', '## 告警', '')
    for (const warning of coverage.warnings) lines.push(`- ${warning}`)
  }
  return lines.join('\n') + '\n'
}
