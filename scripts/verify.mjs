#!/usr/bin/env node
/**
 * 一条命令走完交付前检查：结构校验 → 数据审计 → 渲染 → 截图。
 *
 * 用法：
 *   node scripts/verify.mjs screen.json --data data.json --out dist
 *   node scripts/verify.mjs screen.json --screenshot
 *   node scripts/verify.mjs screen.json --screenshot shot.png --no-demo
 *
 * 退出码：0 = 可以交付；1 = 有错误或审计失败；2 = 参数/文件问题。
 */

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { loadAuditConfig } from './lib/audit-config.mjs'
import { applyWidgetPatches, prepareDoc } from './lib/bindings.mjs'
import { resolveLayout } from './lib/layout.mjs'
import { checkRects, validateSpec } from './lib/validate.mjs'
import { renderHtml } from './render.mjs'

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

function usage() {
  console.log(`screen-gen verify — 交付前一次跑完检查

用法:
  node scripts/verify.mjs <screen.json> [选项]

选项:
  --data <file>          数据 JSON（datasets / records / 组件补丁）
  --out <dir>            输出目录（默认 ./dist）
  --audit-source <file>  原始数据文件（也可写在 spec.audit.source）
  --audit-allow <a,b>    审计白名单（也可写在 spec.audit.allow）
  --no-demo              不补演示数据
  --screenshot [file]    用本机 Chrome 截图（默认 <out>/screen.png）
  --force                忽略校验错误强行渲染（不建议）
  --json                 JSON 输出
  -h, --help             显示帮助
`)
}

function parseArgs(argv) {
  const opts = {
    input: null,
    dataFile: null,
    outDir: 'dist',
    auditSourceFile: null,
    auditAllow: [],
    demo: true,
    screenshot: null,
    json: false,
    force: false,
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
      case '--out': opts.outDir = value('--out'); break
      case '--audit-source': opts.auditSourceFile = value('--audit-source'); break
      case '--audit-allow':
        opts.auditAllow = value('--audit-allow').split(',').map(Number).filter(Number.isFinite)
        break
      case '--no-demo': opts.demo = false; break
      case '--force': opts.force = true; break
      case '--screenshot': {
        const next = argv[i + 1]
        opts.screenshot = next && !next.startsWith('-') ? argv[++i] : ''
        break
      }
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

function findChrome() {
  for (const candidate of CHROME_CANDIDATES) {
    if (candidate.includes(path.sep) && fs.existsSync(candidate)) return candidate
  }
  for (const name of ['google-chrome', 'chromium', 'chromium-browser', 'msedge']) {
    try {
      const found = execFileSync('which', [name], { encoding: 'utf8' }).trim()
      if (found) return found
    }
    catch {
      // 没装就换下一个
    }
  }
  return null
}

function takeScreenshot(htmlPath, target) {
  const chrome = findChrome()
  if (!chrome) {
    return { ok: false, error: '没有找到 Chrome/Chromium，可用 CHROME_PATH 指定可执行文件' }
  }
  fs.mkdirSync(path.dirname(target), { recursive: true })
  const url = pathToFileURL(htmlPath).href
  try {
    execFileSync(chrome, [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--no-sandbox',
      '--force-device-scale-factor=1',
      '--window-size=1920,1080',
      '--virtual-time-budget=5000',
      `--screenshot=${target}`,
      url,
    ], { timeout: 90_000, stdio: 'ignore' })
  }
  catch (e) {
    return { ok: false, error: `截图失败：${e.message}` }
  }
  if (!fs.existsSync(target)) return { ok: false, error: '截图命令结束但没有生成文件' }
  return { ok: true, file: target, bytes: fs.statSync(target).size }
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
  if (!fs.existsSync(path.resolve(opts.input))) {
    console.error(`找不到 spec：${path.resolve(opts.input)}`)
    process.exit(2)
  }

  const specPath = path.resolve(opts.input)
  let spec
  let data = null
  let auditSettings
  try {
    spec = readJson(specPath, 'spec')
    if (opts.dataFile) data = readJson(opts.dataFile, 'data')
    auditSettings = loadAuditConfig(spec, specPath, {
      sourceFile: opts.auditSourceFile,
      allow: opts.auditAllow,
    })
  }
  catch (e) {
    console.error(e.message)
    process.exit(2)
  }

  // 1. 结构与数据：先打 --data 组件补丁再校验，否则补丁修复的问题仍会报错
  const prepared = prepareDoc(spec, data)
  if (data) {
    const patched = applyWidgetPatches(prepared.doc, data)
    for (const { id, field } of patched.unknownFields) {
      prepared.errors.push(`data.${id}.${field}: 未知字段（会被忽略）`)
    }
    for (const { id, field } of patched.forbiddenFields || []) {
      prepared.errors.push(`data.${id}.${field}: 不能在 --data 中改写 bind，请覆盖 datasets`)
    }
  }
  const validation = validateSpec(prepared.doc, { resolve: false })
  const errors = [...prepared.errors, ...validation.errors]
  const warnings = [...prepared.warnings, ...validation.warnings]

  let rectIssues = []
  try {
    rectIssues = checkRects(resolveLayout(prepared.doc.layout))
  }
  catch (e) {
    errors.push(`布局求解失败：${e.message}`)
  }

  const outDir = path.resolve(opts.outDir)
  const htmlPath = path.join(outDir, 'index.html')
  const screenshotTarget = opts.screenshot === null
    ? null
    : path.resolve(opts.screenshot || path.join(outDir, 'screen.png'))

  let renderResult = null
  let audit = null
  if (!errors.length || opts.force) {
    try {
      const result = renderHtml(spec, {
        data,
        demo: opts.demo,
        auditSource: auditSettings.sourceText,
        auditAllow: auditSettings.allow,
        force: opts.force,
      })
      audit = result.audit
      fs.mkdirSync(outDir, { recursive: true })
      fs.writeFileSync(htmlPath, result.html, 'utf8')
      fs.writeFileSync(path.join(outDir, 'screen.json'), JSON.stringify(result.doc, null, 2), 'utf8')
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
    screenshot = takeScreenshot(htmlPath, screenshotTarget)
    if (!screenshot.ok && !errors.length) warnings.push(screenshot.error)
  }

  const ok = errors.length === 0
  const result = {
    ok,
    errors,
    warnings,
    rectIssues,
    audit: audit
      ? {
          sourceCount: audit.sourceCount,
          checked: audit.checked,
          missing: audit.missing.length,
          derived: audit.derived.length,
          sums: audit.sums.length,
        }
      : null,
    derives: prepared.derived?.names || [],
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
    if (errors.length) {
      console.log(`\n✗ 检查未通过（${errors.length} 个错误）`)
      errors.forEach(e => console.log(`  - ${e}`))
    }
    else {
      console.log(`\n✓ 结构校验通过（${warnings.length} 个警告）`)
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
    console.log(ok ? '\n结果：可以交付\n' : '\n结果：需要修复\n')
  }

  process.exit(ok ? 0 : 1)
}

main()
