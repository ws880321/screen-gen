#!/usr/bin/env node
/**
 * 反馈闭环台账：校验 feedback.jsonl 的每条文字反馈都落到 issue，
 * 且每个 issue 都有 复现 / 根因 / 修复 commit / 回归测试。
 *
 * 用法：
 *   node scripts/feedback-ledger.mjs check [--ledger fixtures/feedback-ledger.json]
 *     [--feedback v8-114/feedback.jsonl] [--json]
 */

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const STATUSES = ['fixed', 'in_progress', 'known', 'deferred']

export function entryText(entry) {
  const parts = []
  for (const tag of Array.isArray(entry?.tags) ? entry.tags : []) parts.push(String(tag || ''))
  if (entry?.evaluation) parts.push(String(entry.evaluation))
  if (entry?.question) parts.push(String(entry.question))
  return parts.join(' ').trim()
}

function compileSignals(issue) {
  return (Array.isArray(issue?.signals) ? issue.signals : []).map(pattern => {
    try { return new RegExp(pattern, 'i') }
    catch (e) { throw new Error(`issue ${issue?.id} 的正则无效：${pattern}（${e.message}）`) }
  })
}

function matchEntry(entry, compiled) {
  const text = entryText(entry)
  if (!text) return []
  return compiled.filter(({ issue, regexps }) => regexps.some(re => re.test(text))).map(({ issue }) => issue.id)
}

export function summarizeLedger(ledger, entries = []) {
  const issues = Array.isArray(ledger?.issues) ? ledger.issues : []
  const compiled = issues.map(issue => ({ issue, regexps: compileSignals(issue) }))
  const perIssue = new Map(issues.map(issue => [issue.id, { count: 0, cases: new Set() }]))
  let textEntries = 0
  let matchedEntries = 0
  let ratingOnlyFeedback = 0
  const ratingOnlyCases = []
  const unmatched = []
  for (const entry of entries) {
    const text = entryText(entry)
    if (!text) {
      // 无文字反馈（只有评分/无评价）：不要求落到 issue，但必须在总账中显式计数
      ratingOnlyFeedback += 1
      if (entry.id) ratingOnlyCases.push(String(entry.id))
      continue
    }
    textEntries += 1
    const ids = matchEntry(entry, compiled)
    if (!ids.length) {
      unmatched.push({ id: entry.id || '', at: entry.at || '', text })
      continue
    }
    matchedEntries += 1
    for (const id of ids) {
      const slot = perIssue.get(id)
      if (!slot) continue
      slot.count += 1
      if (entry.id) slot.cases.add(String(entry.id))
    }
  }
  const rows = compiled.map(({ issue }) => {
    const slot = perIssue.get(issue.id)
    return {
      id: issue.id || '',
      title: issue.title || '',
      category: issue.category || '',
      status: issue.status || '',
      rootCause: issue.rootCause || '',
      repro: issue.repro || '',
      fix: {
        commit: issue.fix?.commit || '',
        files: Array.isArray(issue.fix?.files) ? issue.fix.files : [],
        summary: issue.fix?.summary || '',
      },
      tests: Array.isArray(issue.tests) ? issue.tests : [],
      antiPattern: issue.antiPattern || '',
      feedbackCount: slot?.count || 0,
      feedbackCases: [...(slot?.cases || [])].sort(),
    }
  })
  const totalFeedback = entries.length
  const disposedFeedback = matchedEntries + ratingOnlyFeedback
  return {
    total: rows.length,
    fixed: rows.filter(r => r.status === 'fixed').length,
    open: rows.filter(r => r.status !== 'fixed').length,
    totalFeedback,
    textFeedback: textEntries,
    matchedFeedback: matchedEntries,
    ratingOnlyFeedback,
    ratingOnlyCases: ratingOnlyCases.sort(),
    disposedFeedback,
    dispositionRate: totalFeedback ? Math.round((disposedFeedback / totalFeedback) * 1000) / 1000 : 1,
    coverageRate: textEntries ? Math.round((matchedEntries / textEntries) * 1000) / 1000 : 1,
    unmatchedFeedback: unmatched,
    issues: rows,
  }
}

function checkCommit(root, commit) {
  const res = spawnSync('git', ['-C', root, 'cat-file', '-e', `${commit}^{commit}`], { encoding: 'utf8' })
  if (res.error?.code === 'ENOENT') return { ok: true, skipped: '未找到 git，跳过 commit 校验' }
  return { ok: res.status === 0, error: res.stderr?.trim() || `commit 不存在：${commit}` }
}

function checkTest(root, testRef) {
  if (!testRef || typeof testRef !== 'object') return `测试引用格式错误：${JSON.stringify(testRef)}`
  const file = path.join(root, String(testRef.file || ''))
  if (!testRef.file || !fs.existsSync(file)) return `测试文件不存在：${testRef.file}`
  if (!testRef.name) return `测试缺少 name：${testRef.file}`
  const content = fs.readFileSync(file, 'utf8')
  if (!content.includes(`'${testRef.name}'`) && !content.includes(`"${testRef.name}"`) && !content.includes(`\`${testRef.name}\``)) {
    return `测试用例不存在：${testRef.file} :: ${testRef.name}`
  }
  return null
}

export function checkLedger({ root = ROOT, ledgerFile = path.join(root, 'fixtures', 'feedback-ledger.json'), feedbackFile = path.join(root, 'v8-114', 'feedback.jsonl'), entries = null } = {}) {
  const errors = []
  const warnings = []
  if (!fs.existsSync(ledgerFile)) return { ok: false, error: `台账不存在：${ledgerFile}`, errors: [`台账不存在：${ledgerFile}`], warnings }
  let ledger
  try { ledger = JSON.parse(fs.readFileSync(ledgerFile, 'utf8')) }
  catch (e) { return { ok: false, error: `台账 JSON 解析失败：${e.message}`, errors: [e.message], warnings } }
  if (ledger.version !== '1.0') errors.push(`台账 version 必须是 "1.0"，当前 ${JSON.stringify(ledger.version)}`)
  const issues = Array.isArray(ledger.issues) ? ledger.issues : []
  if (!issues.length) errors.push('台账没有 issue')
  const ids = new Set()
  for (const issue of issues) {
    const id = issue?.id || '(无 id)'
    if (!/^FB-\d+$/.test(String(issue?.id || ''))) errors.push(`${id}: id 需形如 FB-001`)
    if (ids.has(issue?.id)) errors.push(`${id}: id 重复`)
    ids.add(issue?.id)
    if (!issue?.title) errors.push(`${id}: 缺少 title`)
    if (!issue?.category) errors.push(`${id}: 缺少 category`)
    if (!STATUSES.includes(issue?.status)) errors.push(`${id}: status 只能是 ${STATUSES.join(' / ')}`)
    if (!issue?.rootCause) errors.push(`${id}: 缺少 rootCause`)
    if (!issue?.repro) errors.push(`${id}: 缺少 repro（最小复现）`)
    if (!Array.isArray(issue?.signals) || !issue.signals.length) errors.push(`${id}: 缺少 signals 匹配规则`)
    else {
      for (const pattern of issue.signals) {
        try { new RegExp(pattern) } catch (e) { errors.push(`${id}: signals 正则无效 ${pattern}（${e.message}）`) }
      }
    }
    if (!issue?.fix?.summary) errors.push(`${id}: 缺少 fix.summary`)
    if (issue?.status === 'fixed') {
      if (!issue?.fix?.commit) errors.push(`${id}: fixed 必须记录 fix.commit`)
      else {
        const commit = checkCommit(root, String(issue.fix.commit))
        if (!commit.ok) errors.push(`${id}: fix.commit 无效（${commit.error}）`)
        if (commit.skipped) warnings.push(`${id}: ${commit.skipped}`)
      }
    }
    if (!Array.isArray(issue?.tests) || !issue.tests.length) errors.push(`${id}: 至少需要一条回归测试引用`)
    else {
      for (const testRef of issue.tests) {
        const problem = checkTest(root, testRef)
        if (problem) errors.push(`${id}: ${problem}`)
      }
    }
    if (issue?.antiPattern && !String(issue.antiPattern).trim()) errors.push(`${id}: antiPattern 不能为空字符串`)
  }
  let feedbackEntries = entries
  if (!feedbackEntries) {
    if (fs.existsSync(feedbackFile)) {
      feedbackEntries = fs.readFileSync(feedbackFile, 'utf8').split(/\r?\n/).filter(Boolean).map(line => {
        try { return JSON.parse(line) } catch { return null }
      }).filter(Boolean)
    }
    else {
      feedbackEntries = []
      warnings.push(`未找到反馈文件 ${path.relative(root, feedbackFile)}，跳过反馈覆盖检查`)
    }
  }
  let summary
  try { summary = summarizeLedger(ledger, feedbackEntries) }
  catch (e) { return { ok: false, errors: [...errors, e.message], warnings } }
  if (feedbackEntries.length) {
    for (const item of summary.unmatchedFeedback) {
      errors.push(`反馈未登记到台账：${item.id || '(无案例)'} · ${item.text.slice(0, 60)}`)
    }
  }
  for (const issue of summary.issues) {
    if (!issue.feedbackCount && feedbackEntries.length) warnings.push(`${issue.id}: 没有命中任何反馈原文（确认 signals 是否仍匹配）`)
  }
  return {
    ok: errors.length === 0,
    ledger: path.relative(root, ledgerFile).split(path.sep).join('/'),
    feedback: path.relative(root, feedbackFile).split(path.sep).join('/'),
    errors,
    warnings,
    summary,
  }
}

function parseArgs(argv) {
  const opts = { cmd: argv[0] || 'check', ledger: null, feedback: null, json: false }
  for (let i = 1; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--ledger') opts.ledger = path.resolve(argv[++i])
    else if (arg === '--feedback') opts.feedback = path.resolve(argv[++i])
    else if (arg === '--json') opts.json = true
  }
  return opts
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.cmd !== 'check') {
    console.error('用法：node scripts/feedback-ledger.mjs check [--ledger <file>] [--feedback <file>] [--json]')
    process.exit(2)
  }
  const res = checkLedger({
    ledgerFile: opts.ledger || path.join(ROOT, 'fixtures', 'feedback-ledger.json'),
    feedbackFile: opts.feedback || path.join(ROOT, 'v8-114', 'feedback.jsonl'),
  })
  if (opts.json) console.log(JSON.stringify(res, null, 2))
  else {
    if (res.summary) {
      const s = res.summary
      console.log(`${res.ok ? '✓' : '✗'} 反馈台账：${s.total} 个 issue（已修复 ${s.fixed} / 未关闭 ${s.open}）· 文字反馈覆盖 ${s.matchedFeedback}/${s.textFeedback}（${Math.round(s.coverageRate * 100)}%）· 全部反馈 ${s.disposedFeedback}/${s.totalFeedback} 已处置（无文字评分 ${s.ratingOnlyFeedback} 条）`)
      for (const issue of s.issues) {
        console.log(`  ${issue.status === 'fixed' ? '✓' : '·'} ${issue.id} ${issue.title} · 命中 ${issue.feedbackCount} 条 · 修复 ${issue.fix.commit || '—'}`)
      }
    }
    for (const warning of res.warnings || []) console.log(`  ⚠ ${warning}`)
    for (const error of res.errors || []) console.log(`  ✗ ${error}`)
  }
  process.exit(res.ok ? 0 : 1)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
