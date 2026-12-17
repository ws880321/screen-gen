#!/usr/bin/env node
/**
 * 按路径或意图修改 screen.json（B1 + v8 Phase 1-2）。
 *
 * 路径修改：
 *   node scripts/edit.mjs screen.json --set widgets.kpi-1.value=42 --unset hud.right
 * 意图操作：
 *   node scripts/edit.mjs screen.json --op restyle --stylePack hologram-command --header-style wing
 *   node scripts/edit.mjs screen.json --op set-copy --title 新标题 --footer 口径说明
 *   node scripts/edit.mjs screen.json --op rebind --widget map --bind '{"regions":"areas.广东"}'
 *   node scripts/edit.mjs screen.json --op add-widget --widget '{"type":"kpi","id":"k9","value":1}'
 *   node scripts/edit.mjs screen.json --op toggle-interaction --widget chart-1 --feature linkGroup
 *   node scripts/edit.mjs screen.json --op brand --name 星河能源 --primary "#22d3ee"
 * 分析与历史：
 *   --plan / --explain   输出字段变更 + 受影响组件 + 校验诊断
 *   --undo / --redo      回退/重做上一次写入（历史保存在 <spec>.edit-history.json）
 *   --history            查看可撤销/重做步数
 *   --dry-run            只输出变更，不写文件
 */

import fs from 'node:fs'
import path from 'node:path'
import { formatJson } from './lib/canonical.mjs'
import { structuredErrors } from './lib/errors.mjs'
import { parseEditValue, setValue, unsetValue } from './lib/edit-path.mjs'
import { EDIT_OPS, applyIntentOps, explainEdit } from './lib/edit-ops.mjs'
import { suggestFromValidation } from './lib/edit-suggest.mjs'
import { listSnippets } from './lib/snippets.mjs'
import { formatDiff, structuralDiff } from './lib/structural-diff.mjs'
import { validateSpec } from './lib/validate.mjs'

const HISTORY_VERSION = 1
const HISTORY_MAX = 20

function usage() {
  console.log(`screen-gen edit — 修改 screen.json

用法:
  screen-gen edit <screen.json> --set <path>=<value> [--set ...] [--unset <path> ...]
  screen-gen edit <screen.json> --op <name> [参数...] [--op <name> ...]

路径:
  layout.children[0].title
  widgets.<id>.<field>        按组件 id 定位，不依赖数组下标
  state.axes.<axis>.default

意图操作（--op）:
  restyle              --stylePack <id> --theme <id|json> --header-style <style> --surface <solid|translucent|glass>
                       --map-skin <id> --panel-frame <id> --chrome classic|hud --fx <level> --decor <id> --motion <preset>
  relayout             --layout auto|<json> --scene <id>
  set-copy             --title --subtitle --footer --footer-right --hud-left --hud-right --hud-location
                       [--widget <id> --widget-title <text>]
  rebind               --widget <id> --bind <path|json> [--unbind]
  add-widget           --snippet <name> [--widget <覆盖字段json>] [--parent <containerId>] 或 --widget <完整json>
  replace-widget       --id <id> --widget <json>
  remove-widget        --id <id>
  toggle-interaction   --widget <id>[,id] --feature linkGroup|rowClick|export|sortable|drill|rowDrill|roam
                       [--enable|--disable] [--value <axis|group>]
  brand                --name --name-en --logo --mode --font --primary --secondary --success --warning --danger
                       --background --surface --text --muted ...（颜色别名同 brandKit.colors）

其它选项:
  --dry-run    只输出变更，不写文件
  --plan / --explain  输出影响分析（字段 diff + 受影响组件 + 校验/警告）
  --suggest    校验失败时输出可执行的修复命令建议
  --undo / --redo     撤销 / 重做上一次写入
  --history    查看历史栈状态
  --list-snippets  列出可插入的组件片段
  --force      校验有 error 时仍写入（不建议）
  --json       机读输出
  -h, --help   显示帮助
`)
}

const BOOLEAN_FLAGS = new Set(['dryRun', 'force', 'json', 'plan', 'explain', 'help', 'undo', 'redo', 'history', 'unbind', 'enable', 'suggest', 'listSnippets'])
const FLAG_MAP = {
  '--style-pack': 'stylePack', '--stylePack': 'stylePack',
  '--theme': 'theme',
  '--header-style': 'headerStyle', '--headerStyle': 'headerStyle',
  '--surface': 'surface',
  '--map-skin': 'mapSkin', '--mapSkin': 'mapSkin',
  '--panel-frame': 'panelFrame', '--panelFrame': 'panelFrame',
  '--chrome': 'chrome',
  '--fx': 'fx',
  '--decor': 'decor',
  '--motion': 'motion',
  '--layout': 'layout',
  '--scene': 'scene',
  '--title': 'title',
  '--subtitle': 'subtitle',
  '--footer': 'footer',
  '--footer-right': 'footerRight', '--footerRight': 'footerRight',
  '--hud-left': 'hudLeft', '--hudLeft': 'hudLeft',
  '--hud-right': 'hudRight', '--hudRight': 'hudRight',
  '--hud-location': 'hudLocation', '--hudLocation': 'hudLocation',
  '--widget-title': 'widgetTitle', '--widgetTitle': 'widgetTitle',
  '--widget-title-en': 'widgetTitleEn', '--widgetTitleEn': 'widgetTitleEn',
  '--widget': 'widgetArg',
  '--widgets': 'widgetsArg',
  '--id': 'id',
  '--parent': 'parent',
  '--bind': 'bind',
  '--snippet': 'snippet',
  '--feature': 'feature',
  '--value': 'value',
  '--name': 'name',
  '--name-en': 'nameEn', '--nameEn': 'nameEn',
  '--logo': 'logo',
  '--mode': 'mode',
  '--font': 'font',
  '--primary': 'primary',
  '--secondary': 'secondary',
  '--success': 'success',
  '--warning': 'warning',
  '--danger': 'danger',
  '--background': 'background',
  '--surface': 'surface',
}

function parseArgs(argv) {
  const opts = { input: null, sets: [], unsets: [], ops: [], dryRun: false, force: false, json: false, plan: false, explain: false, suggest: false, undo: false, redo: false, history: false, listSnippets: false, help: false }
  let current = null
  const needValue = (flag, i) => {
    if (i + 1 >= argv.length) {
      console.error(`选项 ${flag} 需要一个值`)
      process.exit(2)
    }
    return argv[i + 1]
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--set') { opts.sets.push(needValue(arg, i)); i += 1; continue }
    if (arg === '--unset') { opts.unsets.push(needValue(arg, i)); i += 1; continue }
    if (arg === '--op') {
      const name = needValue(arg, i)
      i += 1
      if (!EDIT_OPS.includes(name)) {
        console.error(`未知操作 "${name}"（可用：${EDIT_OPS.join(' / ')}）`)
        process.exit(2)
      }
      current = { name, params: {} }
      opts.ops.push(current)
      continue
    }
    if (arg === '--dry-run') { opts.dryRun = true; continue }
    if (arg === '--force') { opts.force = true; continue }
    if (arg === '--json') { opts.json = true; continue }
    if (arg === '--plan') { opts.plan = true; opts.explain = true; continue }
    if (arg === '--explain') { opts.explain = true; continue }
    if (arg === '--suggest') { opts.suggest = true; continue }
    if (arg === '--list-snippets') { opts.listSnippets = true; continue }
    if (arg === '--undo') { opts.undo = true; continue }
    if (arg === '--redo') { opts.redo = true; continue }
    if (arg === '--history') { opts.history = true; continue }
    if (arg === '-h' || arg === '--help') { opts.help = true; continue }
    if (arg === '--unbind') {
      if (!current) { console.error('--unbind 需要用在一个 --op 操作之后（如 --op rebind）'); process.exit(2) }
      current.params.unbind = true
      continue
    }
    if (arg === '--enable') { if (current) current.params.enable = true; continue }
    if (arg === '--disable') { if (current) current.params.enable = false; continue }
    if (arg.startsWith('--')) {
      const key = FLAG_MAP[arg]
      if (!key) {
        console.error(`未知选项：${arg}`)
        usage()
        process.exit(2)
      }
      const raw = needValue(arg, i)
      i += 1
      if (!current) {
        console.error(`${arg} 需要用在一个 --op 操作之后`)
        process.exit(2)
      }
      const params = current.params
      if (key === 'widgetArg') {
        if (current.name === 'add-widget' || current.name === 'replace-widget') {
          let value
          try { value = JSON.parse(raw) }
          catch (e) { console.error(`--widget 需要 JSON 对象：${e.message}`); process.exit(2) }
          params.widget = value
        }
        else if (current.name === 'toggle-interaction') {
          params.widgetIds = String(raw).split(',').map(s => s.trim()).filter(Boolean)
          params.widgetId = params.widgetIds[0]
        }
        else params.widgetId = raw
      }
      else if (key === 'widgetsArg') {
        params.widgetIds = String(raw).split(',').map(s => s.trim()).filter(Boolean)
        params.widgetId = params.widgetIds[0]
      }
      else if (current.name === 'set-copy' && key === 'title') params.title = raw
      else if (key === 'bind') params.bind = parseEditValue(raw)
      else if (key === 'layout') params.layout = parseEditValue(raw)
      else if (key === 'motion') params.motion = parseEditValue(raw)
      else if (key === 'theme') params.theme = parseEditValue(raw)
      else params[key] = raw
      continue
    }
    if (!opts.input) opts.input = arg
    else {
      console.error(`只能指定一个输入文件，收到 "${opts.input}" 和 "${arg}"`)
      process.exit(2)
    }
  }
  return opts
}

function fail(message, opts) {
  if (opts.json) console.log(JSON.stringify({ ok: false, error: { code: 'E_EDIT', message } }, null, 2))
  else console.error(`✗ ${message}`)
  process.exit(1)
}

function historyPath(file) {
  return `${file}.edit-history.json`
}

function loadHistory(file) {
  const hp = historyPath(file)
  if (!fs.existsSync(hp)) return { version: HISTORY_VERSION, undo: [], redo: [] }
  try {
    const parsed = JSON.parse(fs.readFileSync(hp, 'utf8'))
    return {
      version: HISTORY_VERSION,
      undo: Array.isArray(parsed.undo) ? parsed.undo : [],
      redo: Array.isArray(parsed.redo) ? parsed.redo : [],
    }
  }
  catch {
    return { version: HISTORY_VERSION, undo: [], redo: [] }
  }
}

function saveHistory(file, history) {
  const data = {
    version: HISTORY_VERSION,
    undo: history.undo.slice(-HISTORY_MAX),
    redo: history.redo.slice(-HISTORY_MAX),
  }
  fs.writeFileSync(historyPath(file), `${JSON.stringify(data, null, 2)}\n`, 'utf8')
}

function atomicWrite(file, text) {
  const tmp = `${file}.tmp-${process.pid}`
  fs.writeFileSync(tmp, text, 'utf8')
  fs.renameSync(tmp, file)
}

function handleHistoryCommand(opts, inputPath) {
  const current = fs.readFileSync(inputPath, 'utf8')
  const history = loadHistory(inputPath)
  if (opts.history) {
    const payload = {
      ok: true,
      file: path.relative(process.cwd(), inputPath),
      undo: history.undo.length,
      redo: history.redo.length,
      lastEditAt: history.undo.length ? history.undo[history.undo.length - 1].at : null,
    }
    if (opts.json) console.log(JSON.stringify(payload, null, 2))
    else console.log(`历史：可撤销 ${payload.undo} 步 · 可重做 ${payload.redo} 步${payload.lastEditAt ? ` · 最近修改 ${payload.lastEditAt}` : ''}`)
    return
  }
  const direction = opts.undo ? 'undo' : 'redo'
  const from = direction === 'undo' ? history.undo : history.redo
  const to = direction === 'undo' ? history.redo : history.undo
  if (!from.length) fail(`没有可${direction === 'undo' ? '撤销' : '重做'}的历史记录`, opts)
  const entry = from.pop()
  to.push({ at: new Date().toISOString(), text: current })
  if (opts.dryRun) {
    if (opts.json) console.log(JSON.stringify({ ok: true, dryRun: true, action: direction }, null, 2))
    else console.log(`（--dry-run）将${direction === 'undo' ? '撤销' : '重做'}到 ${entry.at}`)
    return
  }
  const backup = `${inputPath}.bak`
  fs.writeFileSync(backup, current, 'utf8')
  atomicWrite(inputPath, entry.text)
  saveHistory(inputPath, history)
  const payload = {
    ok: true,
    file: path.relative(process.cwd(), inputPath),
    action: direction,
    restoredAt: entry.at,
    backup: path.relative(process.cwd(), backup),
    undo: history.undo.length,
    redo: history.redo.length,
  }
  if (opts.json) console.log(JSON.stringify(payload, null, 2))
  else console.log(`✓ 已${direction === 'undo' ? '撤销' : '重做'} ${payload.file}（可撤销 ${payload.undo} · 可重做 ${payload.redo}）`)
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) { usage(); return }
  if (opts.listSnippets) {
    const snippets = listSnippets()
    if (opts.json) console.log(JSON.stringify({ ok: true, snippets }, null, 2))
    else snippets.forEach(item => console.log(`  ${item.name.padEnd(18)} ${item.type.padEnd(8)} ${item.title}`))
    return
  }
  if (!opts.input) {
    usage()
    process.exit(2)
  }
  const inputPath = path.resolve(opts.input)
  let originalText
  let original
  try {
    originalText = fs.readFileSync(inputPath, 'utf8')
    original = JSON.parse(originalText)
  }
  catch (e) {
    fail(`读取失败：${e.message}`, opts)
  }

  if (opts.undo || opts.redo || opts.history) {
    handleHistoryCommand(opts, inputPath)
    return
  }

  if (!opts.sets.length && !opts.unsets.length && !opts.ops.length) {
    fail('至少需要一个 --set / --unset 或 --op 操作', opts)
  }

  const updated = JSON.parse(JSON.stringify(original))
  for (const expr of opts.unsets) {
    const result = unsetValue(updated, expr)
    if (result.error) fail(`--unset ${expr} 失败：${result.error}`, opts)
  }
  for (const assignment of opts.sets) {
    const index = String(assignment).indexOf('=')
    if (index <= 0) fail(`--set 需要 <path>=<value>，收到 "${assignment}"`, opts)
    const expr = assignment.slice(0, index)
    const value = parseEditValue(assignment.slice(index + 1))
    const result = setValue(updated, expr, value)
    if (result.error) fail(`--set ${expr} 失败：${result.error}`, opts)
  }
  const context = {}
  if (opts.ops.length) {
    const intentResult = applyIntentOps(updated, opts.ops, context)
    if (intentResult.errors.length) fail(intentResult.errors.join('\n'), opts)
  }

  const changes = structuralDiff(original, updated)
  // validateSpec 会就地展开 auto layout，校验用副本，避免把展开后的布局写回文件
  const validation = validateSpec(JSON.parse(JSON.stringify(updated)))
  const blocking = validation.errors.length > 0 && !opts.force
  const explanation = opts.explain || opts.plan ? explainEdit(original, updated, validation, changes) : null
  const suggestions = validation.errors.length ? suggestFromValidation(validation.errors, updated, { file: path.relative(process.cwd(), inputPath) || opts.input }) : []

  if (blocking) {
    const details = structuredErrors(validation.errors)
    if (opts.json) {
      console.log(JSON.stringify({
        ok: false,
        error: { code: 'E_VALIDATE', message: '修改后的 spec 校验失败' },
        errors: details,
        changes,
        ...(suggestions.length ? { suggestions } : {}),
        ...(explanation ? { plan: explanation } : {}),
      }, null, 2))
    }
    else {
      console.error('✗ 修改后的 spec 校验失败：')
      details.forEach(item => console.error(`  - ${item.code} ${item.path ? `${item.path}: ` : ''}${item.message}`))
      if (suggestions.length && (opts.suggest || opts.explain || opts.plan)) {
        console.error('\n修复建议：')
        suggestions.forEach((item, index) => console.error(`  ${index + 1}. ${item.reason}\n     ${item.command}`))
      }
    }
    process.exit(1)
  }

  if (!changes.length) {
    if (opts.json) console.log(JSON.stringify({ ok: true, changed: false, changes: [] }, null, 2))
    else console.log('✓ 无变化')
    return
  }

  const summary = () => {
    if (!explanation) return
    console.log('\n影响分析：')
    if (explanation.addedWidgets.length) console.log(`  新增组件：${explanation.addedWidgets.join(', ')}`)
    if (explanation.removedWidgets.length) console.log(`  删除组件：${explanation.removedWidgets.join(', ')}`)
    if (explanation.touchedWidgets.length) console.log(`  修改组件：${explanation.touchedWidgets.join(', ')}`)
    if (explanation.errors.length) console.log(`  校验错误 ${explanation.errors.length} 个`)
    if (explanation.warnings.length) console.log(`  警告 ${explanation.warnings.length} 个：${explanation.warnings.slice(0, 3).join('；')}`)
  }

  if (!opts.dryRun) {
    const backup = `${inputPath}.bak`
    fs.writeFileSync(backup, originalText, 'utf8')
    const text = formatJson(updated)
    atomicWrite(inputPath, text)
    const history = loadHistory(inputPath)
    history.undo.push({ at: new Date().toISOString(), text: originalText })
    history.redo = []
    saveHistory(inputPath, history)
    if (opts.json) {
      const payload = {
        ok: true,
        changed: true,
        file: path.relative(process.cwd(), inputPath),
        backup: path.relative(process.cwd(), backup),
        changes,
        warnings: validation.warnings,
        ...(explanation ? { plan: explanation } : {}),
      }
      console.log(JSON.stringify(payload, null, 2))
    }
    else {
      console.log(formatDiff(changes))
      summary()
      console.log(`\n✓ 已写入 ${path.relative(process.cwd(), inputPath)}，备份 ${path.relative(process.cwd(), backup)}`)
      if (validation.warnings.length) console.log(`⚠ ${validation.warnings.length} 个警告，可用 check 查看`)
    }
    return
  }

  if (opts.json) {
    console.log(JSON.stringify({ ok: true, changed: true, dryRun: true, changes, ...(explanation ? { plan: explanation } : {}) }, null, 2))
  }
  else {
    console.log(formatDiff(changes))
    summary()
    console.log('\n（--dry-run，未写入）')
  }
}

main()
