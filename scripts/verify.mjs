#!/usr/bin/env node
/**
 * 一条命令走完交付前检查：结构校验 → 数据审计 → 渲染 → 截图。
 *
 * 用法：
 *   node scripts/verify.mjs screen.json --data data.json --out dist
 *   node scripts/verify.mjs screen.json --requirements requirements.json --out dist
 *   node scripts/verify.mjs screen.json --screenshot
 *   node scripts/verify.mjs screen.json --screenshot shot.png --no-demo
 *
 * 退出码：0 = 可以交付；1 = 有错误或审计失败；2 = 参数/文件问题。
 */

import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { loadAuditConfig } from './lib/audit-config.mjs'
import { structuredErrors } from './lib/errors.mjs'
import { applySpecPatch, loadPatch } from './lib/spec-patch.mjs'
import { RECIPE_IDS } from './lib/layout-advisor.mjs'
import {
  evaluateRequirements,
  formatRequirementsGate,
  loadRequirements,
  writeRequirementsArtifacts,
} from './lib/requirements.mjs'
import { prepareForCheck } from './lib/state-prepare.mjs'
import { createTiming } from './lib/timing.mjs'
import { renderScreen } from './render.mjs'
import { flattenWidgets } from './lib/layout.mjs'
import { buildMotionHtml, motionHtmlName, resolveMotionConfig } from './lib/motion.mjs'
import { evaluateVisualDelivery } from './lib/delivery-gate.mjs'

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
].filter(Boolean)

/**
 * Playwright 自带的 headless shell 是原生架构，截图比走 Rosetta 的系统 Chrome 快一个数量级。
 * 本机装了 Playwright 浏览器缓存时优先用它；没有就照旧用系统 Chrome。
 */
function playwrightShells() {
  const home = process.env.HOME || process.env.USERPROFILE || ''
  const roots = [
    path.join(home, 'Library', 'Caches', 'ms-playwright'),
    path.join(home, '.cache', 'ms-playwright'),
  ]
  const rels = [
    'chrome-headless-shell-mac-arm64/chrome-headless-shell',
    'chrome-headless-shell-mac-x64/chrome-headless-shell',
    'chrome-headless-shell-linux64/chrome-headless-shell',
    'chrome-headless-shell-win64/chrome-headless-shell.exe',
  ]
  const found = []
  for (const base of roots) {
    let entries
    try { entries = fs.readdirSync(base) }
    catch { continue }
    // 目录名带构建号（chromium_headless_shell-1248），降序让新版本先试
    entries = entries.filter(name => name.startsWith('chromium_headless_shell-')).sort().reverse()
    for (const name of entries) {
      for (const rel of rels) {
        const full = path.join(base, name, rel)
        if (fs.existsSync(full)) found.push(full)
      }
    }
  }
  return found
}

function usage() {
  console.log(`screen-gen verify — 交付前一次跑完检查

用法:
  node scripts/verify.mjs <screen.json> [选项]

选项:
  --data <file>          数据 JSON（datasets / records / 组件补丁）
  --patch <file>         spec 补丁（$set / $unset / 数组按 id 合并），优先级最高
  --out <dir>            输出目录（默认 ./dist）
  --requirements <file>  需求门禁：需求清单每条 must 必须完全覆盖，否则拒绝交付
  --source-prd <file>    源 PRD 章节覆盖：校验每个叶子编号章节都被需求清单映射
  --requirements-out <file>  覆盖度产物 coverage.json（兼容 screen-score）
  --requirements-md <file>   覆盖度报告 report.md
  --audit-source <file>  原始数据文件（也可写在 spec.audit.source）
  --audit-allow <a,b>    审计白名单（也可写在 spec.audit.allow）
  --no-demo              不补演示数据
  --layout <id>          强制自动布局配方（${RECIPE_IDS.join(' | ')}）
  --screenshot [file]    用本机 Chrome 截图（默认 <out>/screen.png）
  --motion               额外产出并校验画笔动画版 index.motion.html
  --rendered             用 Chrome 打开产物，校验真实可见文本/滚动/console 错误（需 Chrome）
  --interaction          用 Chrome 点击顶栏状态选项，校验 hash / 选中态 / 渲染面 / console（需 Chrome）
  --probe                对截图跑视觉探针（自动截图），P0 项阻断交付
  --force                忽略校验错误强行渲染（不建议）
  --timing               输出各阶段耗时
  --json                 JSON 输出
  -h, --help             显示帮助
`)
}

function parseArgs(argv) {
  const opts = {
    input: null,
    dataFile: null,
    patchFile: null,
    outDir: 'dist',
    requirementsFile: null,
    sourcePrdFile: null,
    requirementsOut: null,
    requirementsMd: null,
    auditSourceFile: null,
    auditAllow: [],
    demo: true,
    layoutRecipe: null,
    screenshot: null,
    pages: false,
    motion: false,
    rendered: false,
    interaction: false,
    probe: false,
    json: false,
    force: false,
    timing: false,
  }
  let i = 0
  const value = (flag) => {
    const next = argv[++i]
    if (next === undefined) throw new Error(`选项 ${flag} 缺少值`)
    return next
  }
  for (; i < argv.length; i += 1) {
    const arg = argv[i]
    switch (arg) {
      case '--data': opts.dataFile = value('--data'); break
      case '--patch': opts.patchFile = value('--patch'); break
      case '--out': opts.outDir = value('--out'); break
      case '--requirements': opts.requirementsFile = value('--requirements'); break
      case '--source-prd': opts.sourcePrdFile = value('--source-prd'); break
      case '--requirements-out': opts.requirementsOut = value('--requirements-out'); break
      case '--requirements-md': opts.requirementsMd = value('--requirements-md'); break
      case '--audit-source': opts.auditSourceFile = value('--audit-source'); break
      case '--audit-allow':
        opts.auditAllow = value('--audit-allow').split(',').map(Number).filter(Number.isFinite)
        break
      case '--no-demo': opts.demo = false; break
      case '--force': opts.force = true; break
      case '--layout': {
        const id = value('--layout')
        if (!RECIPE_IDS.includes(id)) {
          console.error(`--layout 只支持 ${RECIPE_IDS.join(' / ')}，收到 "${id}"`)
          process.exit(2)
        }
        opts.layoutRecipe = id
        break
      }
      case '--screenshot': {
        const next = argv[i + 1]
        opts.screenshot = next && !next.startsWith('-') ? argv[++i] : ''
        break
      }
      case '--pages': opts.pages = true; break
      case '--motion': opts.motion = true; break
      case '--rendered': opts.rendered = true; break
      case '--interaction': opts.interaction = true; break
      case '--probe': opts.probe = true; break
      case '--timing': opts.timing = true; break
      case '--json': opts.json = true; break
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

export function findChromes() {
  const list = []
  const add = candidate => {
    if (candidate && !list.includes(candidate)) list.push(candidate)
  }
  add(process.env.CHROME_PATH)
  for (const shell of playwrightShells()) add(shell)
  for (const candidate of CHROME_CANDIDATES) {
    if (candidate.includes(path.sep) && fs.existsSync(candidate)) add(candidate)
  }
  for (const name of ['google-chrome', 'chromium', 'chromium-browser', 'msedge']) {
    try {
      const found = execFileSync('which', [name], { encoding: 'utf8' }).trim()
      if (found) add(found)
    }
    catch {
      // 没装就换下一个
    }
  }
  return list
}

const CDP_RUNNER = path.join(path.dirname(fileURLToPath(import.meta.url)), 'lib', 'cdp-shot.mjs')

function tryCdpScreenshot(chrome, htmlPath, target, width, height, hash = '', options = {}) {
  const config = {
    chrome,
    htmlPath,
    target,
    width,
    height,
    hash,
    waitMs: Number.isFinite(Number(options.waitMs))
      ? Number(options.waitMs)
      : (Number(process.env.SCREEN_SHOT_WAIT_MS) || 300),
  }
  const res = spawnSync(process.execPath, [CDP_RUNNER], {
    input: JSON.stringify(config),
    encoding: 'utf8',
    timeout: 60_000,
  })
  let parsed = null
  try { parsed = JSON.parse(String(res.stdout || '').trim() || '{}') } catch { /* ignore */ }
  if (res.status === 0 && parsed?.ok && fs.existsSync(target)) {
    return {
      ok: true,
      file: target,
      bytes: fs.statSync(target).size,
      chrome,
      method: 'cdp',
      consoleErrors: Array.isArray(parsed.consoleErrors) ? parsed.consoleErrors : [],
    }
  }
  const err = parsed?.error || (res.error ? res.error.message : (String(res.stderr || '').trim() || 'CDP 截图未生成文件'))
  return { ok: false, error: err }
}

export function takeScreenshot(htmlPath, target, size = null, hash = '', options = {}) {
  const width = Number(size?.outputWidth) || Number(size?.width) || 1920
  const height = Number(size?.outputHeight) || Number(size?.height) || 1080
  const chromes = findChromes()
  if (!chromes.length) {
    return { ok: false, error: '没有找到 Chrome/Chromium，可用 CHROME_PATH 指定可执行文件' }
  }
  fs.mkdirSync(path.dirname(target), { recursive: true })
  let lastError = null
  // 1) 首选 CDP（--remote-debugging-pipe）：等加载/字体/动画稳定再截图，并收集 console 报错
  for (const chrome of chromes) {
    const cdp = tryCdpScreenshot(chrome, htmlPath, target, width, height, hash, options)
    if (cdp.ok) return cdp
    lastError = new Error(cdp.error || 'CDP 截图失败')
  }
  // 2) CDP 不可用（旧版 Chrome / pipe 受限）时退回 --screenshot + virtual-time
  // ?still 关闭进场/滚动等装饰动效，避免无头浏览器在动画中途截图（虚化/空面板）
  const url = pathToFileURL(htmlPath).href + '?still' + (hash ? `#${hash}` : '')
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-sandbox',
    '--run-all-compositor-stages-before-draw',
    '--disable-background-timer-throttling',
    '--force-device-scale-factor=1',
    `--window-size=${width},${height}`,
    '--virtual-time-budget=6000',
    `--screenshot=${target}`,
    url,
  ]
  // 系统 Chrome 在 Rosetta 下经常起不来（allocator 报错），逐个换可执行文件重试
  for (const chrome of chromes) {
    fs.rmSync(target, { force: true })
    try {
      execFileSync(chrome, args, { timeout: 90_000, stdio: 'ignore' })
    }
    catch (e) {
      lastError = e
      continue
    }
    if (!fs.existsSync(target)) {
      lastError = new Error('截图命令结束但没有生成文件')
      continue
    }
    return { ok: true, file: target, bytes: fs.statSync(target).size, chrome, method: 'cli', consoleErrors: [] }
  }
  return { ok: false, error: `截图失败：${lastError ? lastError.message : '未知错误'}` }
}

function readJson(file, label) {
  try {
    return JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'))
  }
  catch (e) {
    throw new Error(`${label} 读取失败：${e.message}`)
  }
}

function main() {
  let opts
  try {
    opts = parseArgs(process.argv.slice(2))
  }
  catch (e) {
    console.error(e.message)
    usage()
    process.exit(2)
  }
  if (!opts.input) {
    usage()
    process.exit(2)
  }
  if ((opts.requirementsOut || opts.requirementsMd) && !opts.requirementsFile) {
    console.error('--requirements-out / --requirements-md 需要同时提供 --requirements')
    process.exit(2)
  }
  if (opts.sourcePrdFile && !opts.requirementsFile) {
    console.error('--source-prd 需要同时提供 --requirements')
    process.exit(2)
  }
  if (!fs.existsSync(path.resolve(opts.input))) {
    console.error(`找不到 spec：${path.resolve(opts.input)}`)
    process.exit(2)
  }

  const specPath = path.resolve(opts.input)
  let spec
  let data = null
  let specPatch = null
  let auditSettings
  try {
    spec = readJson(specPath, 'spec')
    if (opts.dataFile) data = readJson(opts.dataFile, 'data')
    if (opts.patchFile) {
      const loaded = loadPatch(fs.readFileSync(path.resolve(opts.patchFile), 'utf8'))
      if (loaded.error) throw new Error(loaded.error)
      specPatch = loaded.patch
    }
    auditSettings = loadAuditConfig(spec, specPath, {
      sourceFile: opts.auditSourceFile,
      allow: opts.auditAllow,
    })
  }
  catch (e) {
    console.error(e.message)
    process.exit(2)
  }

  // 0. 需求门禁（R1）：每条 must 需求必须完全覆盖，不通过默认不渲染
  let requirements = null
  if (opts.requirementsFile) {
    try {
      const gateSpec = specPatch ? applySpecPatch(spec, specPatch).doc : spec
      let sourceText = null
      if (opts.sourcePrdFile) sourceText = fs.readFileSync(path.resolve(opts.sourcePrdFile), 'utf8')
      requirements = evaluateRequirements(gateSpec, loadRequirements(path.resolve(opts.requirementsFile)), { data, sourceText, sourceFile: opts.sourcePrdFile || '' })
    }
    catch (e) {
      console.error(e.message)
      process.exit(2)
    }
    // 门禁失败也落盘产物，方便按 must 缺口逐条修复
    if (opts.requirementsOut || opts.requirementsMd) {
      try {
        writeRequirementsArtifacts(requirements, { out: opts.requirementsOut, md: opts.requirementsMd })
      }
      catch (e) {
        console.error(`需求门禁产物写入失败：${e.message}`)
        process.exit(2)
      }
    }
  }

  // 1. 结构与数据：有状态时逐组合校验（含 --data 补丁），否则退回单文档
  const checked = prepareForCheck(spec, data, { demo: opts.demo, layoutRecipe: opts.layoutRecipe, specPatch })
  const { errors, warnings, rectIssues, derived } = checked
  const requirementsPass = !requirements || requirements.pass

  const outDir = path.resolve(opts.outDir)
  const htmlPath = path.join(outDir, 'index.html')
  const screenshotTarget = opts.screenshot === null && !opts.probe
    ? null
    : path.resolve(opts.screenshot || path.join(outDir, 'screen.png'))

  let renderResult = null
  let audit = null
  const timing = createTiming(opts.timing)
  if ((!errors.length && requirementsPass) || opts.force) {
    try {
      const result = renderScreen(spec, {
        data,
        specPatch,
        timing,
        demo: opts.demo,
        baseDir: path.dirname(specPath),
        auditSource: auditSettings.sourceText,
        auditAllow: auditSettings.allow,
        force: opts.force,
        layoutRecipe: opts.layoutRecipe,
      })
      audit = result.audit
      fs.mkdirSync(outDir, { recursive: true })
      fs.writeFileSync(htmlPath, result.html, 'utf8')
      fs.writeFileSync(path.join(outDir, 'screen.json'), JSON.stringify(result.doc, null, 2), 'utf8')
      for (const asset of result.mediaAssets || []) {
        const target = path.join(outDir, asset.path)
        fs.mkdirSync(path.dirname(target), { recursive: true })
        fs.copyFileSync(asset.from, target)
      }
      timing.add('write')
      // 写盘成功后才标记产物，避免写失败后 statSync 再抛一次
      renderResult = result
    }
    catch (e) {
      errors.push(e.message)
      if (e.audit) audit = e.audit
    }
  }

  let screenshot = null
  if (screenshotTarget && renderResult) {
    screenshot = takeScreenshot(htmlPath, screenshotTarget, renderResult.stage)
    if (!screenshot.ok && !errors.length) warnings.push(screenshot.error)
    if (screenshot.ok && Array.isArray(screenshot.consoleErrors) && screenshot.consoleErrors.length) {
      warnings.push(`页面控制台报错 ${screenshot.consoleErrors.length} 条：${screenshot.consoleErrors.slice(0, 3).join('；')}`)
    }
    const pageAxis = spec.state?.axes?.page
    if (opts.pages && pageAxis?.options?.length > 1) {
      const parsed = path.parse(screenshotTarget)
      for (const option of pageAxis.options) {
        const file = path.join(parsed.dir, `${parsed.name}-${option.value}${parsed.ext || '.png'}`)
        const shot = takeScreenshot(htmlPath, file, renderResult.stage, `${encodeURIComponent('page')}=${encodeURIComponent(option.value)}`)
        if (shot.ok) console.log(`✓ 页面截图 ${path.relative(process.cwd(), file)}`)
        else warnings.push(`页面截图失败（${option.label || option.value}）：${shot.error}`)
      }
    }
  }

  // --probe：对截图跑视觉探针，P0 项阻断交付（复用交付门禁的版式语境校准）
  let probeResult = null
  if (opts.probe && renderResult) {
    if (!screenshot?.ok) {
      const reason = screenshot?.error || '截图未生成'
      probeResult = { ok: false, error: reason, p0: [], detectedChecks: [], candidateCodes: [], calibration: null, styleScore: null }
      errors.push(`视觉探针需要先成功截图：${reason}`)
    }
    else {
      const visual = evaluateVisualDelivery(screenshot.file, { doc: renderResult.doc || spec })
      const probe = visual.probe
      probeResult = {
        ok: !probe.p0.length,
        p0: probe.p0,
        detectedChecks: probe.summary?.detectedChecks || [],
        candidateCodes: probe.candidateCodes || [],
        calibration: probe.calibration || null,
        styleScore: visual.styleEval?.score ?? null,
      }
      if (!probeResult.ok) {
        warnings.push(`视觉探针发现 ${probe.p0.length} 个 P0 项：${probe.p0.map(item => item.code).join(', ')}`)
      }
    }
  }

  // --motion：产出并静态校验画笔动画版（不替代人工视觉验收，但拦截配置/注入缺失）
  let motionResult = null
  if (opts.motion && renderResult) {
    try {
      const motionDoc = renderResult.doc || spec
      const cfg = resolveMotionConfig(motionDoc)
      const motion = buildMotionHtml(renderResult.html, { doc: motionDoc })
      const motionPath = path.join(outDir, motionHtmlName('index.html'))
      fs.writeFileSync(motionPath, motion.html, 'utf8')
      const issues = []
      if (!motion.html.includes('window.__SCREEN_MOTION__')) issues.push('缺少动画配置 __SCREEN_MOTION__')
      if (!motion.html.includes('class="motion-armed"')) issues.push('缺少 motion-armed 启动标记')
      if (!/prefers-reduced-motion/.test(motion.html)) issues.push('缺少 prefers-reduced-motion 降级')
      if (cfg.pen && cfg.penStyle !== 'none' && !motion.html.includes('motion-pen')) issues.push('缺少画笔光标层 motion-pen')
      if (motionDoc.motion && motionDoc.motion.preset === 'brush' && cfg.preset !== 'brush') issues.push(`preset 期望 brush，实际 ${cfg.preset}`)
      motionResult = {
        file: path.relative(process.cwd(), motionPath),
        bytes: Buffer.byteLength(motion.html, 'utf8'),
        preset: cfg.preset,
        penStyle: cfg.penStyle,
        ok: issues.length === 0,
        issues,
      }
      if (issues.length) warnings.push(`动画版校验：${issues.join('；')}`)
    }
    catch (e) {
      motionResult = { file: null, bytes: 0, ok: false, issues: [e.message] }
      errors.push(`动画版生成失败：${e.message}`)
    }
  }
  // --rendered：CDP 打开产物，校验真实可见文本 / 滚动 / console 错误
  let renderedResult = null
  if (opts.rendered && renderResult) {
    const chromes = findChromes()
    if (!chromes.length) {
      renderedResult = { ok: false, error: '没有找到 Chrome/Chromium，可用 CHROME_PATH 指定', checks: [], consoleErrors: [] }
      errors.push('渲染态校验需要 Chrome/Chromium（--rendered）')
    }
    else {
      const runner = path.join(path.dirname(fileURLToPath(import.meta.url)), 'lib', 'cdp-render-check.mjs')
      const stageSize = renderResult.stage || {}
      const res = spawnSync(process.execPath, [runner], {
        input: JSON.stringify({
          chrome: chromes[0],
          htmlPath,
          width: Number(stageSize.outputWidth) || 1920,
          height: Number(stageSize.outputHeight) || 1080,
          waitMs: Number(process.env.SCREEN_RENDERED_WAIT_MS) || 500,
        }),
        encoding: 'utf8',
        timeout: 60_000,
      })
      let parsed = null
      try { parsed = JSON.parse(String(res.stdout || '').trim() || '{}') } catch { /* ignore */ }
      if (!parsed?.ok) {
        renderedResult = { ok: false, error: parsed?.error || String(res.stderr || '').trim() || 'CDP 渲染态检查失败', checks: [], consoleErrors: [] }
        errors.push(`渲染态检查失败：${renderedResult.error}`)
      }
      else {
        const text = String(parsed.visibleText || '')
        const compactText = text.replace(/\s+/g, '')
        const norm = value => String(value ?? '').replace(/\s+/g, ' ').trim()
        const checks = []
        let scopedSkipped = 0
        if (opts.requirementsFile) {
          let reqSpec = null
          try { reqSpec = loadRequirements(path.resolve(opts.requirementsFile)) } catch { reqSpec = null }
          for (const req of reqSpec?.requirements || []) {
            for (const [checkIndex, check] of (req?.checks || []).entries()) {
              if ((check?.type || 'text') !== 'visibleText') continue
              if (check.page !== undefined || check.when !== undefined || check.state !== undefined) { scopedSkipped += 1; continue }
              const terms = (check.terms || check.keywords || []).map(String)
              if (!terms.length) continue
              const hits = terms.filter(term => {
                const nt = norm(term)
                return text.includes(nt) || compactText.includes(nt.replace(/\s+/g, ''))
              })
              const mode = check.mode || 'all'
              const pass = mode === 'any' ? hits.length > 0 : hits.length === terms.length
              checks.push({
                requirementId: req.id || '',
                checkIndex,
                mode,
                pass,
                hits,
                missing: terms.filter(term => !hits.includes(term)),
                widgetId: check.widgetId || null,
              })
            }
          }
        }
        const expectedCanvases = (Array.isArray(spec?.layout?.children) ? flattenWidgets(spec.layout) : [])
          .filter(widget => ['chart', 'map'].includes(widget?.type)).length
        const overflow = parsed.scroll?.horizontalOverflow || parsed.scroll?.verticalOverflow
        const canvasIssue = expectedCanvases > 0 && Number(parsed.canvasCount) === 0
        const failedChecks = checks.filter(item => !item.pass)
        renderedResult = {
          ok: failedChecks.length === 0 && !overflow && !canvasIssue && (parsed.consoleErrors || []).length === 0,
          chrome: chromes[0],
          textLength: parsed.textLength || 0,
          canvasCount: parsed.canvasCount || 0,
          expectedCanvases,
          scroll: parsed.scroll || null,
          consoleErrors: parsed.consoleErrors || [],
          checks,
          scopedSkipped,
          issues: [
            ...failedChecks.map(item => `需求 ${item.requirementId} visibleText 未出现在渲染 DOM：${item.missing.join('、')}`),
            ...(overflow ? ['页面出现滚动溢出'] : []),
            ...(canvasIssue ? [`存在 chart/map 组件但渲染后没有 canvas（期望 ${expectedCanvases}）`] : []),
            ...((parsed.consoleErrors || []).map(err => `console 错误：${err}`)),
          ],
        }
        if (!renderedResult.ok) warnings.push(`渲染态校验未通过：${renderedResult.issues.join('；')}`)
      }
    }
  }
  // --interaction：CDP 点击顶栏 segment 状态选项做交互冒烟
  let interactionResult = null
  if (opts.interaction && renderResult) {
    const chromes = findChromes()
    if (!chromes.length) {
      interactionResult = { ok: false, error: '没有找到 Chrome/Chromium，可用 CHROME_PATH 指定', steps: [], consoleErrors: [] }
      errors.push('交互冒烟校验需要 Chrome/Chromium（--interaction）')
    }
    else {
      const runner = path.join(path.dirname(fileURLToPath(import.meta.url)), 'lib', 'cdp-interact-check.mjs')
      const stageSize = renderResult.stage || {}
      const res = spawnSync(process.execPath, [runner], {
        input: JSON.stringify({
          chrome: chromes[0], htmlPath,
          width: Number(stageSize.outputWidth) || 1920,
          height: Number(stageSize.outputHeight) || 1080,
          waitMs: Number(process.env.SCREEN_INTERACTION_WAIT_MS) || 400,
        }),
        encoding: 'utf8', timeout: 90_000,
      })
      let parsed = null
      try { parsed = JSON.parse(String(res.stdout || '').trim() || '{}') } catch { /* ignore */ }
      if (!parsed?.ok) {
        interactionResult = { ok: false, error: parsed?.error || String(res.stderr || '').trim() || 'CDP 交互检查失败', steps: [], consoleErrors: [] }
        errors.push(`交互冒烟检查失败：${interactionResult.error}`)
      }
      else {
        const steps = Array.isArray(parsed.steps) ? parsed.steps : []
        const failed = steps.filter(step => !step.pass)
        const localStates = Array.isArray(parsed.localStates) ? parsed.localStates : []
        const failedLocal = localStates.filter(step => !step.pass)
        const consoleErrors = parsed.consoleErrors || []
        const issues = [
          ...failed.map(step => `轴 ${step.axis}=${step.value} 点击后状态未同步（hashOk=${step.hashOk}, activeOk=${step.activeOk}, widgets=${step.visibleWidgets}）`),
          ...failedLocal.map(step => `localState ${step.widgetId || ''}=${step.value} 切换/返回失败（active=${step.active}, paneOk=${step.paneOk}, backWorked=${step.backWorked}）`),
          ...consoleErrors.map(err => `console 错误：${err}`),
        ]
        interactionResult = {
          ok: failed.length === 0 && failedLocal.length === 0 && consoleErrors.length === 0,
          axes: parsed.axes || [],
          steps,
          localStates,
          consoleErrors,
          issues,
        }
        if (!interactionResult.ok) warnings.push(`交互冒烟未通过：${issues.join('；')}`)
      }
    }
  }
  const ok = errors.length === 0 && requirementsPass && (!probeResult || probeResult.ok) && (!motionResult || motionResult.ok) && (!renderedResult || renderedResult.ok) && (!interactionResult || interactionResult.ok)
  const timings = timing.enabled ? timing.finish() : null
  const result = {
    ok,
    errors: structuredErrors(errors),
    warnings,
    rectIssues,
    layoutRecipe: checked.autoLayout?.recipe || null,
    layoutPlan: checked.autoLayout || null,
    ...(requirements ? { requirements } : {}),
    ...(timings ? { timings } : {}),
    audit: audit
      ? {
          sourceCount: audit.sourceCount,
          checked: audit.checked,
          missing: audit.missing.length,
          derived: audit.derived.length,
          sums: audit.sums.length,
        }
      : null,
    derives: derived,
    outputs: renderResult
      ? {
          html: path.relative(process.cwd(), htmlPath),
          bytes: fs.statSync(htmlPath).size,
          screenshot: screenshot?.ok ? path.relative(process.cwd(), screenshot.file) : null,
          ...(motionResult ? { motion: motionResult.file, motionBytes: motionResult.bytes } : {}),
        }
      : null,
    screenshot,
    ...(motionResult ? { motion: motionResult } : {}),
    ...(probeResult ? { probe: probeResult } : {}),
    ...(renderedResult ? { rendered: renderedResult } : {}),
    ...(interactionResult ? { interaction: interactionResult } : {}),
  }

  if (opts.json) {
    console.log(JSON.stringify(result, null, 2))
  }
  else {
    console.log('')
    if (requirements) {
      console.log(formatRequirementsGate(requirements))
      if (!requirements.pass) console.log('（如确需先看画面，可加 --force 跳过门禁）')
    }
    if (errors.length) {
      console.log(`✗ 检查未通过（${errors.length} 个错误）`)
      errors.forEach(e => console.log(`  - ${e}`))
    }
    else if (requirementsPass) {
      console.log(`✓ 结构校验通过（${warnings.length} 个警告）`)
    }
    if (audit) {
      if (audit.missing.length || audit.sums.length) {
        console.log(`✗ 数据审计未通过：${audit.missing.length} 个数值不在原始数据，${audit.sums.length} 个合计不符`)
        for (const item of audit.missing) console.log(`  - ${item.widget} ${item.path} = ${item.display ?? item.value}`)
        for (const item of audit.sums) console.log(`  - ${item.widget} ${item.path} = ${item.value}，应为 ${item.expected}`)
      }
      else {
        console.log(`✓ 数据审计通过（${audit.checked} 个数值可溯源，${audit.derived.length} 个派生值）`)
      }
    }
    if (renderResult) {
      const kb = (result.outputs.bytes / 1024).toFixed(0)
      console.log(`✓ 已生成 ${result.outputs.html}（${kb} KB）`)
    }
    if (screenshot?.ok) console.log(`✓ 截图 ${path.relative(process.cwd(), screenshot.file)}`)
    if (motionResult?.ok) console.log(`✓ 画笔动画版 ${motionResult.file}（${(motionResult.bytes / 1024).toFixed(0)} KB · ${motionResult.preset}/${motionResult.penStyle}）`)
    else if (motionResult && !motionResult.ok) console.log(`⚠ 动画版校验未通过：${motionResult.issues.join('；')}`)
    if (probeResult?.ok) console.log(`✓ 视觉探针通过（0 P0 · 检测项 ${probeResult.detectedChecks.length ? probeResult.detectedChecks.join('/') : '无'}${probeResult.styleScore != null ? ` · 正向视觉得分 ${probeResult.styleScore}` : ''}）`)
    else if (probeResult && !probeResult.ok) console.log(`⚠ 视觉探针未通过：${probeResult.error || probeResult.p0.map(item => `${item.code} ${item.reason}`).join('；')}`)
    if (renderedResult?.ok) console.log(`✓ 渲染态校验通过（可见文本 ${renderedResult.textLength} 字 · canvas ${renderedResult.canvasCount} · visibleText ${renderedResult.checks.length} 条）`)
    else if (renderedResult && !renderedResult.ok) console.log(`⚠ 渲染态校验未通过：${(renderedResult.issues || [renderedResult.error]).join('；')}`)
    if (interactionResult?.ok) console.log(`✓ 交互冒烟通过（${interactionResult.axes.length} 个状态轴 · ${interactionResult.steps.length} 步状态点击 · ${interactionResult.localStates.length} 步 localState）`)
    else if (interactionResult && !interactionResult.ok) console.log(`⚠ 交互冒烟未通过：${(interactionResult.issues || [interactionResult.error]).join('；')}`)
    else if (screenshot && !screenshot.ok) console.log(`⚠ ${screenshot.error}`)
    if (rectIssues.length) {
      console.log(`⚠ 尺寸提示 ${rectIssues.length}：`)
      rectIssues.forEach(i => console.log(`  - ${i.id}: ${i.message}`))
    }
    if (warnings.length) {
      console.log(`⚠ 警告 ${warnings.length}：`)
      warnings.forEach(w => console.log(`  - ${w}`))
    }
    if (timings) {
      console.log(`耗时：${timings.totalMs}ms（${timings.phases.map(p => `${p.phase} ${p.ms}ms`).join(' · ')}）`)
    }
    console.log(ok ? '\n结果：可以交付\n' : '\n结果：需要修复\n')
  }

  process.exit(ok ? 0 : 1)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
