#!/usr/bin/env node
/**
 * screen-gen 渲染器
 *
 * 输入：screen.json（结构 + 可选数据）
 * 输出：可直接双击打开的 index.html（默认离线内联 ECharts + 中国地图）
 *
 * 用法：
 *   node scripts/render.mjs screen.json --out dist
 *   node scripts/render.mjs screen.json --out dist --data data.json
 *   node scripts/render.mjs screen.json --out dist --cdn        # 走 CDN，产物体积小但需要联网
 *   node scripts/render.mjs screen.json --out dist --vue        # 额外产出 Screen.vue
 *   node scripts/render.mjs screen.json --out dist --no-demo    # 缺数据时报错而不是补演示数据
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { auditDoc } from './lib/audit.mjs'
import { findMissingData, hasWidgetData } from './lib/data.mjs'
import { fillDemo } from './lib/demo.mjs'
import { assignIds, flattenWidgets, resolveLayout } from './lib/layout.mjs'
import { SCREEN_CSS } from './lib/styles.mjs'
import { resolveTheme, themeCssVars } from './lib/themes.mjs'
import { checkRects, isKnownWidgetField, validateSpec } from './lib/validate.mjs'
import { renderWidget } from './lib/widgets.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '..')
const ASSETS = path.join(ROOT, 'assets')

const ECHARTS_CDN = 'https://cdn.jsdelivr.net/npm/echarts@5.6.0/dist/echarts.min.js'

const RUNTIME = `
(function () {
  var charts = window.__SCREEN_CHARTS__ || [];
  window.__SCREEN_ERRORS__ = [];
  function fail(item, err) {
    var message = String(err && err.message ? err.message : err);
    window.__SCREEN_ERRORS__.push({ el: item.el, message: message });
    console.error('[screen-gen] 图表渲染失败', item.el, err);
    var el = document.getElementById(item.el);
    if (el) {
      el.innerHTML = '<div class="chart-error">图表渲染失败<br/><small>' + message + '</small></div>';
    }
  }
  window.addEventListener('error', function (event) {
    window.__SCREEN_ERRORS__.push({ message: String(event.message || 'unknown error') });
  });
  if (window.echarts && window.__CHINA_GEO__) {
    try { echarts.registerMap('china', window.__CHINA_GEO__); }
    catch (err) { console.error('[screen-gen] 地图注册失败', err); }
  }
  charts.forEach(function (item) {
    try {
      var el = document.getElementById(item.el);
      if (!el) throw new Error('找不到图表容器 ' + item.el);
      if (!window.echarts) throw new Error('ECharts 未加载');
      var chart = echarts.init(el, null, { renderer: 'canvas' });
      chart.setOption(item.option);
    }
    catch (err) { fail(item, err); }
  });

  var stage = document.getElementById('stage');
  function fit() {
    if (!stage) return;
    var scale = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    stage.style.transform = 'scale(' + scale + ')';
  }
  window.addEventListener('resize', fit);
  fit();

  var clock = document.getElementById('clock');
  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function tick() {
    if (!clock) return;
    var d = new Date();
    clock.textContent = pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }
  tick();
  setInterval(tick, 1000);

  document.addEventListener('dblclick', function () {
    var el = document.documentElement;
    if (!document.fullscreenElement) {
      if (el.requestFullscreen) el.requestFullscreen();
    }
    else if (document.exitFullscreen) {
      document.exitFullscreen();
    }
  });
})();
`

export function readAsset(name) {
  return fs.readFileSync(path.join(ASSETS, name), 'utf8')
}

function safeJson(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c')
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/* ---------------- 数据 ---------------- */

function applyData(doc, data) {
  if (!data || typeof data !== 'object') {
    return { doc, applied: 0, appliedIds: [], unknown: [], unknownFields: [] }
  }
  const map = data.widgets || data.data || data
  const widgets = flattenWidgets(doc.layout)
  const byId = new Map(widgets.map(w => [w.id, w]))
  const unknown = []
  const unknownFields = []
  const appliedIds = []
  let applied = 0
  for (const [id, patch] of Object.entries(map)) {
    if (id === 'widgets' || id === 'data') continue
    const widget = byId.get(id)
    if (!widget) {
      unknown.push(id)
      continue
    }
    if (patch && typeof patch === 'object') {
      for (const field of Object.keys(patch)) {
        if (!isKnownWidgetField(field)) unknownFields.push({ id, field })
      }
      Object.assign(widget, patch)
      appliedIds.push(id)
      applied += 1
    }
  }
  return { doc, applied, appliedIds, unknown, unknownFields }
}

/* ---------------- 骨架 ---------------- */

function renderHeader(spec) {
  const hud = spec.hud || {}
  const left = hud.left !== undefined ? hud.left : '实时监控'
  const location = hud.location ? `<span class="sep"></span><span>${escapeHtml(hud.location)}</span>` : ''
  const rightExtra = hud.right ? `${escapeHtml(hud.right)}<span class="sep"></span>` : ''
  const subtitle = spec.subtitle ? `<p>${escapeHtml(spec.subtitle)}</p>` : ''
  return `<header class="screen-header">`
    + `<div class="hud hud-left"><span class="dot"></span><span>${escapeHtml(left)}</span>${location}</div>`
    + `<div class="title-wrap"><h1>${escapeHtml(spec.title)}</h1>${subtitle}</div>`
    + `<div class="hud hud-right">${rightExtra}<b id="clock">--:--:--</b></div>`
    + '</header>'
}

function renderFooter(spec, stats = {}) {
  const { hasData = false, applied = 0, total = 0, demo = true, strict = false } = stats
  let left = spec.footer
  if (!left) {
    if (hasData && applied > 0 && applied >= total) left = strict ? '数据来源：真实数据' : '数据来源：本地 JSON'
    else if (hasData && applied > 0) left = `数据来源：本地 JSON（${applied}/${total} 个组件），其余为演示数据`
    else if (hasData) left = demo ? '未匹配到数据，当前为演示数据' : '未提供数据'
    else if (demo) left = '演示数据 · 用 --data 替换为真实数据'
    else left = '未提供数据'
  }
  const right = spec.footerRight || 'SCREEN-GEN · 1920×1080'
  return `<footer class="screen-footer"><span>${escapeHtml(left)}</span><span>${escapeHtml(right)}</span></footer>`
}

function renderStageBody(doc, options = {}) {
  const theme = resolveTheme(doc.theme)
  const resolved = resolveLayout(doc.layout)
  const ctx = { theme, charts: [], seq: 0, allowHtml: !!options.allowHtml }
  const widgets = resolved
    .map(({ node, rect }) => renderWidget(node, rect, ctx))
    .join('\n')
  return { html: widgets, charts: ctx.charts, resolved, theme }
}

/* ---------------- HTML ---------------- */

export function renderHtml(spec, options = {}) {
  const {
    data = null,
    demo = true,
    assetMode = 'inline',
    force = false,
    requireData = false,
    allowHtml = false,
    auditSource = null,
    auditAllow = [],
  } = options

  const doc = JSON.parse(JSON.stringify(spec))
  const validation = validateSpec(doc)
  if (validation.errors.length && !force) {
    const err = new Error(`spec 校验失败：\n- ${validation.errors.join('\n- ')}`)
    err.code = 'E_VALIDATE'
    err.validation = validation
    throw err
  }

  assignIds(doc)
  // 记录哪些组件本来就有数据（用于审计时排除自动补的演示数据）
  const presetDataIds = new Set(flattenWidgets(doc.layout).filter(hasWidgetData).map(w => w.id))
  // 审计只看用户数据，不含自动补的演示字段（spark/delta 等）
  const auditBase = auditSource ? applyData(JSON.parse(JSON.stringify(doc)), data).doc : null
  // requireData 与 demo 互斥：只允许真实数据，缺就报错
  const filled = demo && !requireData ? fillDemo(doc) : JSON.parse(JSON.stringify(doc))
  const mergeResult = applyData(filled, data)

  if (requireData) {
    const missing = findMissingData(mergeResult.doc)
    if (missing.length) {
      const list = missing
        .map(w => `- ${w.id}（${w.type}${w.title ? ` · ${w.title}` : ''}）`)
        .join('\n')
      const err = new Error(`以下组件没有真实数据：\n${list}\n\n请补全数据，或从 screen.json 中删掉这些组件（--require-data 不会生成演示数据）`)
      err.code = 'E_MISSING_DATA'
      err.missingData = missing
      throw err
    }
  }

  let audit = null
  if (auditSource) {
    const only = new Set([...presetDataIds, ...mergeResult.appliedIds])
    audit = auditDoc(auditBase, auditSource, { allow: auditAllow, only })
    if (audit.missing.length || audit.sums.length) {
      const lines = []
      for (const item of audit.missing) lines.push(`- ${item.widget} ${item.path} = ${item.display ?? item.value} 不在原始数据中`)
      for (const item of audit.sums) lines.push(`- ${item.widget} ${item.path} = ${item.value}，应为 ${item.expected}`)
      const err = new Error(`数据审计未通过：\n${lines.join('\n')}`)
      err.code = 'E_AUDIT'
      err.audit = audit
      throw err
    }
  }

  const { html: widgetsHtml, charts, resolved, theme } = renderStageBody(mergeResult.doc, { allowHtml })
  const rectIssues = checkRects(resolved)

  const widgetList = flattenWidgets(mergeResult.doc.layout)
  const totalWidgets = widgetList.length
  const hasMap = widgetList.some(w => w.type === 'map')
  const inlineAssets = assetMode !== 'cdn'
  const footerStats = {
    hasData: !!data || requireData,
    applied: requireData ? totalWidgets : mergeResult.applied,
    total: totalWidgets,
    demo: requireData ? false : demo,
    strict: requireData,
  }

  let echartsTag = ''
  if (charts.length) {
    if (inlineAssets) {
      const code = readAsset('echarts.min.js').replace(/<\/script/gi, '<\\/script')
      echartsTag = `<script>${code}</script>`
    }
    else {
      echartsTag = `<script src="${ECHARTS_CDN}"></script>`
    }
  }

  // 地图数据始终内联：CDN 模式只是让 ECharts 走网络，GeoJSON 仍需本地可用
  const geoTag = hasMap
    ? `<script>window.__CHINA_GEO__=${readAsset('china.json').replace(/<\/script/gi, '<\\/script')};</script>`
    : ''

  const chartsTag = `<script>window.__SCREEN_CHARTS__=${safeJson(charts)};</script>`

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<meta name="generator" content="screen-gen"/>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data: file: blob: https: http:; style-src 'unsafe-inline'; script-src 'unsafe-inline'${assetMode === 'cdn' ? ` ${ECHARTS_CDN}` : ''}; font-src data:; connect-src 'none'"/>
<title>${escapeHtml(mergeResult.doc.title || '数据大屏')}</title>
<style>
:root{${themeCssVars(theme)}}
${SCREEN_CSS}
</style>
</head>
<body data-theme="${theme.id === 'light' ? 'light' : 'dark'}">
<div id="viewport"><div id="stage" role="region" aria-label="${escapeHtml(mergeResult.doc.title || '数据大屏')}">
${renderHeader(mergeResult.doc)}
<div class="header-band"></div>
${widgetsHtml}
${renderFooter(mergeResult.doc, footerStats)}
</div></div>
${echartsTag}
${geoTag}
${chartsTag}
<script>${RUNTIME}</script>
</body>
</html>
`

  return {
    html,
    doc: mergeResult.doc,
    charts,
    theme,
    validation,
    rectIssues,
    applied: mergeResult.applied,
    totalWidgets,
    footerStats,
    strict: requireData,
    unknownDataIds: mergeResult.unknown,
    unknownDataFields: mergeResult.unknownFields,
    audit,
    hasMap,
  }
}

/* ---------------- Vue ---------------- */

export function renderVue(spec, options = {}) {
  const result = renderHtml(spec, options)
  const { doc, charts, theme, hasMap } = result
  const template = `<template>
  <div id="viewport"><div id="stage" role="region" aria-label="${escapeHtml(doc.title || '数据大屏')}">
${renderHeader(doc)}
<div class="header-band"></div>
${renderStageHtmlOnly(doc, theme, { allowHtml: options.allowHtml })}
${renderFooter(doc, result.footerStats)}
  </div></div>
</template>`

  const chartJson = safeJson(charts)
  const script = `<script setup>
import { onBeforeUnmount, onMounted } from 'vue'
import * as echarts from 'echarts'
${hasMap ? 'import chinaGeo from \'./china.json\'' : ''}

const charts = ${chartJson}
let instances = []
let onResize = null
let clockTimer = null

onMounted(() => {
  window.__SCREEN_ERRORS__ = []
${hasMap ? '  echarts.registerMap(\'china\', chinaGeo)' : ''}
  for (const item of charts) {
    try {
      const el = document.getElementById(item.el)
      if (!el) throw new Error('找不到图表容器 ' + item.el)
      const chart = echarts.init(el, null, { renderer: 'canvas' })
      chart.setOption(item.option)
      instances.push(chart)
    }
    catch (err) {
      const message = String(err && err.message ? err.message : err)
      window.__SCREEN_ERRORS__.push({ el: item.el, message })
      console.error('[screen-gen] 图表渲染失败', item.el, err)
      const el = document.getElementById(item.el)
      if (el) el.innerHTML = '<div class="chart-error">图表渲染失败<br/><small>' + message + '</small></div>'
    }
  }
  const stage = document.getElementById('stage')
  onResize = () => {
    if (stage) stage.style.transform = 'scale(' + Math.min(window.innerWidth / 1920, window.innerHeight / 1080) + ')'
  }
  onResize()
  window.addEventListener('resize', onResize)

  const clock = document.getElementById('clock')
  const pad = n => (n < 10 ? '0' + n : String(n))
  const tick = () => {
    if (!clock) return
    const d = new Date()
    clock.textContent = pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds())
  }
  tick()
  clockTimer = setInterval(tick, 1000)
})

onBeforeUnmount(() => {
  if (onResize) window.removeEventListener('resize', onResize)
  if (clockTimer) clearInterval(clockTimer)
  instances.forEach(chart => chart.dispose())
  instances = []
})
</script>`

  const style = `<style>
:root{${themeCssVars(theme)}}
${SCREEN_CSS}
</style>`

  return { ...result, vue: `${template}\n\n${script}\n\n${style}\n` }
}

function renderStageHtmlOnly(doc, theme, options = {}) {
  const resolved = resolveLayout(doc.layout)
  const ctx = { theme, charts: [], seq: 0, allowHtml: !!options.allowHtml }
  return resolved.map(({ node, rect }) => renderWidget(node, rect, ctx)).join('\n')
}

/* ---------------- CLI ---------------- */

function usage() {
  console.log(`screen-gen renderer

用法:
  node scripts/render.mjs <screen.json> [选项]

选项:
  -o, --out <dir>     输出目录（默认 ./dist）
  --name <file>       HTML 文件名（默认 index.html）
  --data <file>       组件数据 JSON（按组件 id 覆盖）
  --cdn               ECharts 走 CDN（默认内联，可离线）
  --no-demo           不补演示数据（缺数据的组件显示「暂无数据」）
  --require-data      只允许真实数据，缺数据的组件直接报错
  --audit-source <file>  渲染前核对数字是否来自原始数据，对不上直接失败
  --audit-allow <a,b>    审计时明确允许的派生值
  --allow-html        跳过 custom 组件的 HTML/SVG 净化（仅限可信内容）
  --json              以 JSON 输出结果（便于智能体解析）
  --vue               额外产出 Screen.vue
  --force             忽略 spec 校验错误强行渲染
  -h, --help          显示帮助
`)
}

function parseArgs(argv) {
  const opts = {
    input: null,
    outDir: 'dist',
    name: 'index.html',
    dataFile: null,
    assetMode: 'inline',
    demo: true,
    vue: false,
    force: false,
    requireData: false,
    allowHtml: false,
    auditSourceFile: null,
    auditAllow: [],
    json: false,
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    switch (arg) {
      case '-o':
      case '--out':
        opts.outDir = argv[++i]
        break
      case '--name':
        opts.name = argv[++i]
        break
      case '--data':
        opts.dataFile = argv[++i]
        break
      case '--cdn':
        opts.assetMode = 'cdn'
        break
      case '--no-demo':
        opts.demo = false
        break
      case '--require-data':
        opts.requireData = true
        break
      case '--audit-source':
        opts.auditSourceFile = argv[++i]
        break
      case '--audit-allow':
        opts.auditAllow = String(argv[++i] || '').split(',').map(Number).filter(Number.isFinite)
        break
      case '--allow-html':
        opts.allowHtml = true
        break
      case '--json':
        opts.json = true
        break
      case '--vue':
        opts.vue = true
        break
      case '--force':
        opts.force = true
        break
      case '-h':
      case '--help':
        usage()
        process.exit(0)
        break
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

function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (!opts.input) {
    usage()
    process.exit(2)
  }

  const specPath = path.resolve(opts.input)
  if (!fs.existsSync(specPath)) {
    console.error(`找不到 spec：${specPath}`)
    process.exit(2)
  }

  let spec
  try {
    spec = JSON.parse(fs.readFileSync(specPath, 'utf8'))
  }
  catch (e) {
    console.error(`spec JSON 解析失败：${e.message}`)
    process.exit(2)
  }

  let data = null
  if (opts.dataFile) {
    const dataPath = path.resolve(opts.dataFile)
    try {
      data = JSON.parse(fs.readFileSync(dataPath, 'utf8'))
    }
    catch (e) {
      console.error(`data JSON 读取失败：${e.message}`)
      process.exit(2)
    }
  }

  let auditSource = null
  if (opts.auditSourceFile) {
    const sourcePath = path.resolve(opts.auditSourceFile)
    try {
      auditSource = fs.readFileSync(sourcePath, 'utf8')
    }
    catch (e) {
      console.error(`原始数据读取失败：${e.message}`)
      process.exit(2)
    }
  }

  const renderOptions = {
    data,
    demo: opts.demo,
    assetMode: opts.assetMode,
    force: opts.force,
    requireData: opts.requireData,
    allowHtml: opts.allowHtml,
    auditSource,
    auditAllow: opts.auditAllow,
  }

  let result
  try {
    result = opts.vue ? renderVue(spec, renderOptions) : renderHtml(spec, renderOptions)
  }
  catch (e) {
    if (opts.json) {
      console.log(JSON.stringify({
        ok: false,
        error: {
          code: e.code || 'E_RENDER',
          message: e.message,
          validation: e.validation,
          missingData: e.missingData,
          audit: e.audit,
        },
      }, null, 2))
    }
    else {
      console.error(`\n✗ ${e.message}\n`)
      if (e.validation?.warnings?.length) {
        console.error(`警告：\n- ${e.validation.warnings.join('\n- ')}`)
      }
      if (e.audit?.derived?.length) {
        console.error(`提示：以下派生值未在原始数据中，确认算法后交付：\n- ${e.audit.derived.map(item => `${item.widget} ${item.path} = ${item.display ?? item.value}`).join('\n- ')}`)
      }
    }
    process.exit(1)
  }

  const outDir = path.resolve(opts.outDir)
  fs.mkdirSync(outDir, { recursive: true })

  const htmlPath = path.join(outDir, opts.name)
  fs.writeFileSync(htmlPath, result.html, 'utf8')
  fs.writeFileSync(path.join(outDir, 'screen.json'), JSON.stringify(result.doc, null, 2), 'utf8')

  const outputs = [htmlPath]

  if (opts.vue) {
    const vuePath = path.join(outDir, 'Screen.vue')
    fs.writeFileSync(vuePath, result.vue, 'utf8')
    outputs.push(vuePath)
    if (result.hasMap) {
      const mapPath = path.join(outDir, 'china.json')
      fs.writeFileSync(mapPath, readAsset('china.json'), 'utf8')
      outputs.push(mapPath)
    }
  }

  const size = fs.statSync(htmlPath).size

  if (opts.json) {
    console.log(JSON.stringify({
      ok: true,
      outputs: outputs.map(p => path.relative(process.cwd(), p)),
      title: result.doc.title,
      theme: result.theme.id,
      widgets: flattenWidgets(result.doc.layout).length,
      charts: result.charts.length,
      htmlBytes: size,
      applied: result.applied,
      totalWidgets: result.totalWidgets,
      unknownDataIds: result.unknownDataIds,
      unknownDataFields: result.unknownDataFields,
      validation: result.validation,
      rectIssues: result.rectIssues,
      audit: result.audit,
    }, null, 2))
    return
  }

  console.log(`\n✓ 已生成 ${outputs.map(p => path.relative(process.cwd(), p)).join('  ')}`)
  console.log(`  标题：${result.doc.title}`)
  console.log(`  主题：${result.theme.label}（${result.theme.id}）`)
  console.log(`  组件：${flattenWidgets(result.doc.layout).length} 个 · 图表 ${result.charts.length} 个`)
  console.log(`  HTML：${(size / 1024).toFixed(0)} KB${result.hasMap ? '（含中国地图）' : ''}`)
  if (result.applied) console.log(`  数据覆盖：${result.applied} 个组件`)
  if (result.applied > 0 && result.applied < result.totalWidgets) {
    console.warn(`  ⚠ 其余 ${result.totalWidgets - result.applied} 个组件仍使用演示数据`)
  }
  if (result.unknownDataIds.length) console.warn(`  ⚠ data 中未匹配的组件 id：${result.unknownDataIds.join(', ')}`)
  if (result.unknownDataFields.length) {
    console.warn(`  ⚠ data 中包含未知字段（会被忽略）：${result.unknownDataFields.map(f => `${f.id}.${f.field}`).join(', ')}`)
  }
  if (result.audit) {
    console.log('  ✓ 数据审计通过：所有数值可溯源')
    if (result.audit.derived.length) {
      console.warn(`  ⚠ ${result.audit.derived.length} 个派生值未在原始数据中：${result.audit.derived.map(item => `${item.widget} ${item.path}`).join(', ')}`)
    }
  }
  if (result.validation.warnings.length) {
    console.warn(`  ⚠ 警告：\n    - ${result.validation.warnings.join('\n    - ')}`)
  }
  if (result.rectIssues.length) {
    console.warn(`  ⚠ 尺寸：\n    - ${result.rectIssues.map(i => `${i.id}: ${i.message}`).join('\n    - ')}`)
  }
  console.log('')
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
