#!/usr/bin/env node
/**
 * 100 需求验证台账 CLI。
 *
 *   node scripts/bench.mjs init [--target 100]
 *   node scripts/bench.mjs add --id R001 --title "园区能源流向" --industry 能源 \
 *        [--tags 能源,流向] [--requirement prd.md]
 *   node scripts/bench.mjs start --id R001
 *   node scripts/bench.mjs finish --id R001 --spec screen.json --dist dist \
 *        [--screenshot screen.png] [--render-ms 1200] [--profile default]
 *   node scripts/bench.mjs score --id R001 [--profile default]
 *   node scripts/bench.mjs build
 *   node scripts/bench.mjs list
 *
 * 全局：--root <dir>（默认 benchmarks/）
 */

import { spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  addRequirement,
  benchPaths,
  collectEntries,
  findRequirement,
  gitCommit,
  latestSessionFile,
  loadBench,
  projectDir,
  readJson,
  requireRequirement,
  saveBench,
  summarizeBench,
  summarizePatterns,
  usageFromMeta,
} from './lib/bench-store.mjs'
import { renderBenchSite } from './lib/bench-site.mjs'
import { DSL_VERSION } from './lib/schema.mjs'
import { resolveRequest, sendFile } from './lib/static.mjs'
import { takeScreenshot } from './verify.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DEFAULT_BENCH_ROOT = path.join(ROOT, 'benchmarks')
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))

function usage() {
  console.log(`screen-gen benchmark —— 需求 → 大屏 → 评分 验证台账

用法:
  bench init [--target 100]
  bench add --id R001 --title "标题" [--industry 行业] [--tags a,b] [--patterns H2,L1,K1,S9] [--requirement prd.md]
  bench start --id R001 [--model 模型名]
  bench finish --id R001 --spec screen.json --dist dist
       [--screenshot screen.png] [--render-ms 1200] [--profile default]
       [--tokens-total 12345] [--no-score] [--no-build]
  bench score --id R001 [--profile default]
  bench tag --id R001 --patterns H2,L1,K1,S9
  bench seal --id R001      # 记录产物 sha256 + skill 版本/提交
  bench verify --id R001    # 复核产物快照是否被改动
  bench build
  bench serve [--port 8080] [--open]   # HTTP 预览，解决 file:// 下 iframe 空白
  bench list

全局选项:
  --root <dir>   台账目录（默认 benchmarks/）
  --json         以 JSON 输出
`)
}

function parse(argv) {
  const opts = { root: DEFAULT_BENCH_ROOT, json: false, _: [] }
  const rest = []
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--root') {
      opts.root = path.resolve(argv[++i] || '')
      continue
    }
    if (arg === '--json') {
      opts.json = true
      continue
    }
    rest.push(arg)
  }
  opts.command = rest[0]
  for (let i = 1; i < rest.length; i += 1) {
    const arg = rest[i]
    if (!arg.startsWith('--')) {
      opts._.push(arg)
      continue
    }
    const key = arg.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase())
    if (['noScore', 'noBuild', 'force'].includes(key)) {
      opts[key] = true
      continue
    }
    const value = rest[i + 1]
    if (value === undefined || value.startsWith('--')) {
      opts[key] = true
      continue
    }
    opts[key] = value
    i += 1
  }
  return opts
}

function log(opts, payload, text) {
  if (opts.json) console.log(JSON.stringify(payload, null, 2))
  else console.log(text)
}

function copyFile(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true })
  fs.copyFileSync(from, to)
}

function copyDir(from, to) {
  fs.rmSync(to, { recursive: true, force: true })
  fs.cpSync(from, to, { recursive: true })
}

function makeThumb(screenshot, target) {
  fs.mkdirSync(path.dirname(target), { recursive: true })
  const result = spawnSync('sips', ['-Z', '640', screenshot, '--out', target], { encoding: 'utf8' })
  if (result.status !== 0 || !fs.existsSync(target)) {
    fs.copyFileSync(screenshot, target)
  }
}

function pythonBin() {
  const candidates = [process.env.BENCH_PYTHON, 'python3.10', 'python3'].filter(Boolean)
  for (const candidate of candidates) {
    const probe = spawnSync(candidate, ['-c', 'import numpy, PIL'], { encoding: 'utf8' })
    if (probe.status === 0) return candidate
  }
  return null
}

function scoreDir(dir) {
  const target = path.join(dir, 'score')
  fs.mkdirSync(target, { recursive: true })
  return target
}

function sha256File(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
}

/** 把当前 skill 产物固化成可复核的快照：相对路径 + 字节数 + sha256。 */
function sealArtifacts(dir, skillOverride = {}) {
  const files = {
    html: 'dist/index.html',
    screenshot: 'screenshot.png',
    thumb: 'thumb.png',
    spec: 'screen.json',
    requirement: 'requirement.md',
    gate: 'score/gate.json',
    report: 'score/report.md',
  }
  const artifacts = {}
  for (const [key, rel] of Object.entries(files)) {
    const file = path.join(dir, rel)
    if (!fs.existsSync(file)) continue
    artifacts[key] = {
      path: rel,
      bytes: fs.statSync(file).size,
      sha256: sha256File(file),
    }
  }
  return {
    artifacts,
    skill: {
      version: skillOverride.version || PKG.version,
      dslVersion: DSL_VERSION,
      commit: skillOverride.commit || gitCommit(),
    },
    sealedAt: new Date().toISOString(),
  }
}

function runOrThrow(command, args, label) {
  const result = spawnSync(command, args, { encoding: 'utf8' })
  if (result.status !== 0) {
    const detail = [result.stdout, result.stderr].filter(Boolean).join('\n').trim()
    throw new Error(`${label}失败${detail ? `：${detail.slice(0, 1200)}` : ''}`)
  }
  return result.stdout
}

/**
 * 调 screen-score：screen.json → score/result.json → evidence → gate → report.md
 */
export function scoreProject(root, item, options = {}) {
  const dir = projectDir(root, item.id)
  const spec = path.join(dir, 'screen.json')
  if (!fs.existsSync(spec)) throw new Error(`缺少 ${spec}，先运行 bench finish 导入产物`)
  const requirement = path.join(dir, 'requirement.md')
  const outDir = scoreDir(dir)
  const resultJson = path.join(outDir, 'result.json')
  const evidence = path.join(outDir, 'evidence.json')
  const gateFile = path.join(outDir, 'gate.json')
  const report = path.join(outDir, 'report.md')
  const screenshot = options.screenshot && fs.existsSync(options.screenshot)
    ? options.screenshot
    : path.join(dir, 'screenshot.png')
  const scoreSkill = process.env.SCREEN_SCORE_DIR
    || path.join(process.env.HOME || '', '.claude', 'skills', 'screen-score')
  const extract = path.join(scoreSkill, 'scripts', 'extract_evidence.py')
  const gate = path.join(scoreSkill, 'scripts', 'generation_gate.py')
  if (!fs.existsSync(extract)) throw new Error(`找不到 screen-score：${scoreSkill}`)
  const python = pythonBin()
  if (!python) throw new Error('找不到带 numpy/Pillow 的 python；设置 BENCH_PYTHON=python3.10')

  runOrThrow(process.execPath, [
    path.join(ROOT, 'scripts', 'score-result.mjs'), spec, '--out', resultJson,
  ], 'score-result')
  runOrThrow(python, [
    extract, '--result', resultJson, '--requirements', requirement, '--out', evidence,
  ], 'extract_evidence')
  const gateArgs = [
    gate, '--result', resultJson, '--evidence', evidence,
    '--requirements', requirement,
    '--profile', options.profile || 'default', '--out', gateFile,
  ]
  if (fs.existsSync(screenshot)) gateArgs.push('--screenshot', screenshot)
  runOrThrow(python, gateArgs, 'generation_gate')
  const data = readJson(gateFile)
  if (!data) throw new Error('generation_gate 没有产出 gate.json')

  const lines = [
    `# ${item.id} ${item.title} · 自动评分`,
    '',
    `- 总分：**${data.score ?? '—'}**（${data.grade || '—'}）`,
    `- 结论：${data.decision || '—'}`,
    `- 口径：${data.scoreKind || 'provisional'} · profile ${data.profile || options.profile || 'default'}`,
    `- 阻断码：${(data.blockingCodes || []).join('、') || '无'}`,
    '',
    '## 评分理由',
    '',
    ...(data.reasons || []).map(line => `- ${line}`),
    '',
    '## 修复建议',
    '',
    ...(data.repairInstructions || []).map(line => `- \`${line.code || ''}\` ${line.action || ''}${line.target ? `（${line.target}）` : ''}`),
    '',
  ]
  fs.writeFileSync(report, `${lines.join('\n')}\n`, 'utf8')
  return { ...data, files: { result: resultJson, evidence, gate: gateFile, report } }
}

function importScreenshot(root, item, opts, meta) {
  const dir = projectDir(root, item.id)
  const target = path.join(dir, 'screenshot.png')
  const thumb = path.join(dir, 'thumb.png')
  if (opts.screenshot) {
    const source = path.resolve(opts.screenshot)
    if (!fs.existsSync(source)) throw new Error(`截图不存在：${source}`)
    copyFile(source, target)
  }
  else if (!fs.existsSync(target)) {
    const distIndex = path.join(dir, 'dist', 'index.html')
    if (fs.existsSync(distIndex)) {
      const shot = takeScreenshot(distIndex, target)
      if (!shot.ok) meta.warnings = [...(meta.warnings || []), shot.error]
    }
  }
  if (fs.existsSync(target)) makeThumb(target, thumb)
  return { screenshot: fs.existsSync(target) ? target : null, thumb: fs.existsSync(thumb) ? thumb : null }
}

function doInit(opts) {
  const root = opts.root
  fs.mkdirSync(root, { recursive: true })
  const existing = fs.existsSync(benchPaths(root).manifest)
  const bench = loadBench(root)
  if (opts.target) bench.target = Number(opts.target)
  if (!existing) bench.createdAt = new Date().toISOString()
  saveBench(root, bench)
  log(opts, { ok: true, root, bench }, `✓ 台账已就绪：${path.relative(process.cwd(), root)}（目标 ${bench.target} 条）`)
}

function doAdd(opts) {
  const root = opts.root
  const bench = loadBench(root)
  const id = opts.id || opts._[0]
  const title = opts.title || opts._[1]
  if (!id || !title) throw new Error('用法：bench add --id R001 --title "标题" --requirement prd.md')
  const tags = opts.tags ? String(opts.tags).split(',').map(tag => tag.trim()).filter(Boolean) : []
  const patterns = opts.patterns ? String(opts.patterns).split(',').map(item => item.trim()).filter(Boolean) : []
  const item = addRequirement(bench, { id, title, industry: opts.industry, tags, patterns })
  const dir = projectDir(root, item.id)
  fs.mkdirSync(dir, { recursive: true })
  let text
  if (opts.requirement) {
    text = fs.readFileSync(path.resolve(opts.requirement), 'utf8')
  }
  else if (opts.prompt) {
    text = String(opts.prompt)
  }
  else {
    text = `# ${title}\n\n（待补充原始需求）\n`
  }
  fs.writeFileSync(path.join(dir, 'requirement.md'), text, 'utf8')
  saveBench(root, bench)
  if (!opts.noBuild) doBuild({ ...opts, json: false, quiet: true })
  log(opts, { ok: true, requirement: item, dir }, `✓ 已登记 ${item.id}：${item.title}`)
}

function doStart(opts) {
  const root = opts.root
  const bench = loadBench(root)
  const item = requireRequirement(bench, opts.id || opts._[0])
  const dir = projectDir(root, item.id)
  fs.mkdirSync(dir, { recursive: true })
  const session = latestSessionFile(process.cwd())
  const offset = session ? fs.statSync(session).size : 0
  const startedAt = new Date().toISOString()
  const previous = readJson(path.join(dir, 'meta.json')) || {}
  const meta = {
    ...previous,
    id: item.id,
    title: item.title,
    startedAt,
    finishedAt: null,
    durationMs: null,
    startSession: session,
    startOffset: offset,
    model: opts.model || previous.model || '',
    commit: gitCommit(),
    tokens: null,
    patterns: item.patterns || previous.patterns || [],
    sample: false,
    warnings: [],
  }
  fs.writeFileSync(path.join(dir, 'meta.json'), `${JSON.stringify(meta, null, 2)}\n`, 'utf8')
  item.status = 'running'
  item.startedAt = startedAt
  saveBench(root, bench)
  log(opts, {
    ok: true, id: item.id, startedAt, session, offset,
  }, `▶ ${item.id} 开始计时\n  startedAt：${startedAt}\n  session：${session ? path.basename(session) : '未找到'}\n  offset：${offset}`)
}

function doFinish(opts) {
  const root = opts.root
  const bench = loadBench(root)
  const item = requireRequirement(bench, opts.id || opts._[0])
  const dir = projectDir(root, item.id)
  fs.mkdirSync(dir, { recursive: true })
  if (!opts.spec) throw new Error('缺少 --spec screen.json')
  const spec = path.resolve(opts.spec)
  if (!fs.existsSync(spec)) throw new Error(`spec 不存在：${spec}`)
  copyFile(spec, path.join(dir, 'screen.json'))
  if (opts.dist) {
    const dist = path.resolve(opts.dist)
    if (!fs.existsSync(dist)) throw new Error(`产物目录不存在：${dist}`)
    copyDir(dist, path.join(dir, 'dist'))
  }
  const metaFile = path.join(dir, 'meta.json')
  const meta = readJson(metaFile) || {}
  const finishedAt = new Date().toISOString()
  const startedAt = meta.startedAt || finishedAt
  const usage = usageFromMeta(meta, finishedAt)
  let tokens = usage
  if (opts.tokensTotal) {
    tokens = { input: 0, output: 0, cacheRead: 0, cacheCreate: 0, total: Number(opts.tokensTotal), turns: 0, models: usage?.models || [] }
  }
  const screenshotInfo = importScreenshot(root, item, opts, meta)
  const nextMeta = {
    ...meta,
    id: item.id,
    title: item.title,
    startedAt,
    finishedAt,
    durationMs: Math.max(0, Date.parse(finishedAt) - Date.parse(startedAt)),
    renderMs: opts.renderMs !== undefined ? Number(opts.renderMs) : (meta.renderMs ?? null),
    profile: opts.profile || meta.profile || bench.profile || 'default',
    patterns: item.patterns || meta.patterns || [],
    model: opts.model || meta.model || (tokens?.models || []).join(', ') || '',
    commit: meta.commit || gitCommit(),
    tokens,
    screenshot: screenshotInfo.screenshot ? 'screenshot.png' : null,
    thumb: screenshotInfo.thumb ? 'thumb.png' : null,
    sample: false,
  }
  fs.writeFileSync(metaFile, `${JSON.stringify(nextMeta, null, 2)}\n`, 'utf8')

  let score = null
  if (!opts.noScore) {
    try {
      score = scoreProject(root, item, { screenshot: screenshotInfo.screenshot, profile: nextMeta.profile })
    }
    catch (e) {
      nextMeta.warnings = [...(nextMeta.warnings || []), e.message]
      fs.writeFileSync(metaFile, `${JSON.stringify(nextMeta, null, 2)}\n`, 'utf8')
      console.error(`⚠ 评分失败（产物已入账）：${e.message}`)
    }
  }
  // 生成当时的 skill 产物快照：后续重渲染不会覆盖这份历史证据
  const sealed = sealArtifacts(dir, { commit: nextMeta.commit })
  nextMeta.artifacts = sealed.artifacts
  nextMeta.skill = sealed.skill
  nextMeta.sealedAt = sealed.sealedAt
  fs.writeFileSync(metaFile, `${JSON.stringify(nextMeta, null, 2)}\n`, 'utf8')
  item.status = 'done'
  item.completedAt = finishedAt
  item.summary = {
    score: score?.score ?? null,
    grade: score?.grade ?? '',
    decision: score?.decision ?? '',
    blockingCodes: score?.blockingCodes ?? [],
    durationMs: nextMeta.durationMs,
    tokens: tokens?.total ?? null,
    sample: false,
    patterns: item.patterns || meta.patterns || [],
  }
  saveBench(root, bench)
  if (!opts.noBuild) doBuild({ ...opts, json: false, quiet: true })
  log(opts, {
    ok: true,
    id: item.id,
    durationMs: item.summary.durationMs,
    tokens: item.summary.tokens,
    score: item.summary.score,
    grade: item.summary.grade,
    decision: item.summary.decision,
    meta: nextMeta,
  }, `✓ ${item.id} 已入账：${item.title}\n  耗时：${(item.summary.durationMs / 1000).toFixed(1)}s · token：${item.summary.tokens ?? '—'}${score ? ` · 评分 ${score.score}（${score.grade}）` : ''}`)
}

function doScore(opts) {
  const root = opts.root
  const bench = loadBench(root)
  const item = requireRequirement(bench, opts.id || opts._[0])
  const score = scoreProject(root, item, { profile: opts.profile || bench.profile })
  item.summary = {
    ...(item.summary || {}),
    score: score.score,
    grade: score.grade,
    decision: score.decision,
    blockingCodes: score.blockingCodes || [],
  }
  saveBench(root, bench)
  if (!opts.noBuild) doBuild({ ...opts, json: false, quiet: true })
  log(opts, { ok: true, id: item.id, score }, `✓ ${item.id} 评分：${score.score}（${score.grade}）· ${score.decision || '—'}`)
}

function doTag(opts) {
  const root = opts.root
  const bench = loadBench(root)
  const item = requireRequirement(bench, opts.id || opts._[0])
  if (!opts.patterns) throw new Error('用法：bench tag --id R001 --patterns H2,L1,K1,S9')
  item.patterns = String(opts.patterns).split(',').map(value => value.trim()).filter(Boolean)
  const metaFile = path.join(projectDir(root, item.id), 'meta.json')
  const meta = readJson(metaFile)
  if (meta) {
    meta.patterns = item.patterns
    fs.writeFileSync(metaFile, `${JSON.stringify(meta, null, 2)}\n`, 'utf8')
  }
  saveBench(root, bench)
  if (!opts.noBuild) doBuild({ ...opts, json: false, quiet: true })
  log(opts, { ok: true, id: item.id, patterns: item.patterns }, `✓ ${item.id} 模式：${item.patterns.join(' / ')}`)
}

function doSeal(opts) {
  const root = opts.root
  const bench = loadBench(root)
  const item = requireRequirement(bench, opts.id || opts._[0])
  const dir = projectDir(root, item.id)
  const metaFile = path.join(dir, 'meta.json')
  const meta = readJson(metaFile)
  if (!meta) throw new Error(`缺少 ${metaFile}，先运行 bench finish`)
  const sealed = sealArtifacts(dir, { version: opts.version, commit: opts.commit || meta.commit })
  const next = { ...meta, artifacts: sealed.artifacts, skill: sealed.skill, sealedAt: sealed.sealedAt }
  fs.writeFileSync(metaFile, `${JSON.stringify(next, null, 2)}\n`, 'utf8')
  if (!opts.noBuild) doBuild({ ...opts, json: false, quiet: true })
  log(opts, { ok: true, id: item.id, artifacts: sealed.artifacts, skill: sealed.skill }, `✓ ${item.id} 产物已固化：${Object.keys(sealed.artifacts).length} 个文件 · skill ${sealed.skill.version} @ ${sealed.skill.commit || '未提交'}`)
}

function doVerify(opts) {
  const root = opts.root
  const bench = loadBench(root)
  const item = requireRequirement(bench, opts.id || opts._[0])
  const dir = projectDir(root, item.id)
  const meta = readJson(path.join(dir, 'meta.json')) || {}
  if (!meta.artifacts || !Object.keys(meta.artifacts).length) {
    throw new Error(`${item.id} 还没有产物快照，先运行 bench seal --id ${item.id}`)
  }
  const rows = []
  for (const [key, artifact] of Object.entries(meta.artifacts)) {
    const file = path.join(dir, artifact.path)
    if (!fs.existsSync(file)) {
      rows.push({ key, path: artifact.path, ok: false, issue: '文件缺失' })
      continue
    }
    const bytes = fs.statSync(file).size
    const sha256 = sha256File(file)
    rows.push({
      key,
      path: artifact.path,
      ok: bytes === artifact.bytes && sha256 === artifact.sha256,
      bytes,
      sha256,
      expectedBytes: artifact.bytes,
      expectedSha256: artifact.sha256,
    })
  }
  const ok = rows.every(row => row.ok)
  if (opts.json) {
    console.log(JSON.stringify({ ok, id: item.id, skill: meta.skill, artifacts: rows }, null, 2))
  }
  else {
    console.log(`${ok ? '✓' : '✗'} ${item.id} 产物快照${ok ? '一致' : '不一致'}（skill ${meta.skill?.version || '?'} @ ${meta.skill?.commit || '?'}）`)
    for (const row of rows) {
      console.log(`  ${row.ok ? '✓' : '✗'} ${row.path}${row.ok ? '' : `（${row.issue || '哈希/字节不一致'}）`}`)
    }
  }
  if (!ok) process.exit(1)
}

function doBuild(opts) {
  const root = opts.root
  if (!fs.existsSync(benchPaths(root).manifest)) {
    const bench = loadBench(root)
    saveBench(root, bench)
  }
  const bench = loadBench(root)
  const entries = collectEntries(root, bench)
  const summary = summarizeBench(bench)
  const patterns = summarizePatterns(entries)
  const html = renderBenchSite({ root, bench, entries, summary, patterns })
  fs.mkdirSync(root, { recursive: true })
  fs.writeFileSync(benchPaths(root).site, html, 'utf8')
  if (opts.quiet) return
  if (opts.json) {
    console.log(JSON.stringify({
      ok: true,
      site: benchPaths(root).site,
      summary,
      entries: entries.length,
    }, null, 2))
  }
  else {
    console.log(`✓ 已生成验证页：${path.relative(process.cwd(), benchPaths(root).site)}（${summary.done}/${summary.target}，${entries.length} 条）`)
  }
}

function doServe(opts) {
  const root = opts.root
  if (!fs.existsSync(path.join(root, 'index.html'))) {
    throw new Error(`缺少 ${path.join(root, 'index.html')}，先运行 bench build`)
  }
  const port = Number(opts.port) || 8080
  const server = http.createServer((req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)
    const target = resolveRequest(root, url.pathname)
    if (target.status) {
      res.statusCode = target.status
      res.end(target.message)
      return
    }
    sendFile(res, target.filePath)
  })
  server.listen(port, '127.0.0.1', () => {
    const url = `http://127.0.0.1:${port}/`
    console.log(`✓ 台账预览：${url}`)
    console.log(`  目录：${root}`)
    console.log('  交互成片通过 HTTP 加载，不再受 file:// iframe 限制。Ctrl+C 退出。')
    if (opts.open && process.platform === 'darwin') spawnSync('open', [url], { stdio: 'ignore' })
  })
}

function doList(opts) {
  const root = opts.root
  const bench = loadBench(root)
  const summary = summarizeBench(bench)
  if (opts.json) {
    console.log(JSON.stringify({ summary, requirements: bench.requirements }, null, 2))
    return
  }
  console.log(`\n${bench.title} · ${summary.done}/${summary.target}`)
  console.log(`  平均分 ${summary.avgScore ?? '—'} · 可用率 ${summary.passRate ?? '—'}% · 平均耗时 ${summary.avgDurationMs ?? '—'}ms · 平均 token ${summary.avgTokens ?? '—'}`)
  for (const item of bench.requirements) {
    const score = item.summary?.score ?? '—'
    const tokens = item.summary?.tokens ?? '—'
    console.log(`  ${item.status === 'done' ? '✓' : item.status === 'running' ? '▶' : '·'} ${item.id}  ${item.title}  ${score}  ${tokens} token`)
  }
  console.log('')
}

function main() {
  let opts
  try {
    opts = parse(process.argv.slice(2))
  }
  catch (e) {
    console.error(e.message)
    usage()
    process.exit(2)
  }
  if (!opts.command || ['-h', '--help', 'help'].includes(opts.command)) {
    usage()
    process.exit(0)
  }
  try {
    switch (opts.command) {
      case 'init': doInit(opts); break
      case 'add': doAdd(opts); break
      case 'start': doStart(opts); break
      case 'finish': doFinish(opts); break
      case 'score': doScore(opts); break
      case 'tag': doTag(opts); break
      case 'seal': doSeal(opts); break
      case 'verify': doVerify(opts); break
      case 'build': doBuild(opts); break
      case 'serve': doServe(opts); break
      case 'list':
      case 'status': doList(opts); break
      default:
        console.error(`未知命令：${opts.command}`)
        usage()
        process.exit(2)
    }
  }
  catch (e) {
    if (opts.json) console.log(JSON.stringify({ ok: false, error: e.message }, null, 2))
    else console.error(`✗ ${e.message}`)
    process.exit(1)
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
