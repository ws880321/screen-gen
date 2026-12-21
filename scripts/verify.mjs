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
  const screenshotTarget = opts.screenshot === null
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

  const ok = errors.length === 0 && requirementsPass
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
        }
      : null,
    screenshot,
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
