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
 *   node scripts/render.mjs screen.json --out dist --assets shared  # 资源放 assets/，多屏共用
 *   node scripts/render.mjs screen.json --out dist --vue        # 额外产出 Screen.vue
 *   node scripts/render.mjs screen.json --out dist --no-demo    # 缺数据时报错而不是补演示数据
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { auditDoc } from './lib/audit.mjs'
import { loadAuditConfig } from './lib/audit-config.mjs'
import { applyWidgetPatches, prepareDoc, widgetPatchMap } from './lib/bindings.mjs'
import { findMissingData, hasWidgetData } from './lib/data.mjs'
import { fillDemo } from './lib/demo.mjs'
import { assignIds, flattenWidgets, resolveLayout } from './lib/layout.mjs'
import { SCREEN_CSS } from './lib/styles.mjs'
import { resolveTheme, themeCssVars } from './lib/themes.mjs'
import { checkRects, validateSpec } from './lib/validate.mjs'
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
  const { hasData = false, applied = 0, total = 0, demo = true, strict = false, bound = 0 } = stats
  const source = bound > 0 ? '数据文件 + 数据集' : '本地 JSON'
  let left = spec.footer
  if (!left) {
    if (hasData && applied > 0 && applied >= total) left = strict ? '数据来源：真实数据' : `数据来源：${source}`
    else if (hasData && applied > 0) left = `数据来源：${source}（${applied}/${total} 个组件），其余为演示数据`
    else if (hasData) left = demo ? '未匹配到数据，当前为演示数据' : '未提供数据'
    else if (bound > 0) {
      left = bound >= total
        ? '数据来源：数据集'
        : `数据来源：数据集（${bound}/${total} 个组件），其余为演示数据`
    }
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
    assetBase = 'assets',
    force = false,
    requireData = false,
    allowHtml = false,
    auditSource = null,
    auditAllow = [],
  } = options

  // 先合并 --data.datasets、解析 bind、打组件补丁，再做校验：
  // 校验看到的是最终要渲染的字段，补丁修复的问题不会继续报错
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
  if (prepared.errors.length) {
    validation.errors.unshift(...prepared.errors)
    validation.bindingErrors = prepared.errors
  }
  if (prepared.warnings.length) validation.warnings.unshift(...prepared.warnings)
  if (validation.errors.length && !force) {
    const err = new Error(`spec 校验失败：\n- ${validation.errors.join('\n- ')}`)
    err.code = prepared.errors.length ? 'E_BINDING' : 'E_VALIDATE'
    err.validation = validation
    throw err
  }

  const doc = prepared.doc
  assignIds(doc)
  const boundIds = new Set(prepared.bound.map(w => w.id).filter(Boolean))
  // 记录哪些组件本来就有数据（用于审计时排除自动补的演示数据）
  const presetDataIds = new Set(flattenWidgets(doc.layout).filter(hasWidgetData).map(w => w.id))
  // 审计只看用户数据，不含自动补的演示字段（spark/delta 等）
  const auditBase = auditSource ? applyWidgetPatches(JSON.parse(JSON.stringify(doc)), data).doc : null
  // requireData 与 demo 互斥：只允许真实数据，缺就报错
  const filled = demo && !requireData ? fillDemo(doc) : JSON.parse(JSON.stringify(doc))
  const mergeResult = applyWidgetPatches(filled, data)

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
    // derive 算出来的值一定不在原始文本里；它们由 records 推导得出，自动放行
    const allow = [...auditAllow, ...(prepared.derived?.numbers || [])]
    audit = auditDoc(auditBase, auditSource, { allow, only })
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
  const externalAssets = []
  const patchedIds = new Set(mergeResult.appliedIds)
  const sourcedIds = new Set([...boundIds, ...patchedIds])
  const footerStats = {
    hasData: patchedIds.size > 0 || requireData,
    applied: requireData ? totalWidgets : sourcedIds.size,
    total: totalWidgets,
    demo: requireData ? false : demo,
    strict: requireData,
    bound: boundIds.size,
  }

  let echartsTag = ''
  if (charts.length) {
    if (assetMode === 'inline') {
      const code = readAsset('echarts.min.js').replace(/<\/script/gi, '<\\/script')
      echartsTag = `<script>${code}</script>`
    }
    else if (assetMode === 'shared') {
      echartsTag = `<script src="${assetBase}/echarts.min.js"></script>`
      externalAssets.push({ path: 'assets/echarts.min.js', source: 'echarts.min.js' })
    }
    else {
      echartsTag = `<script src="${ECHARTS_CDN}"></script>`
    }
  }

  // 内联/CDN 模式地图数据仍内联；shared 模式走 assets/china.js，避免每个屏幕各存一份
  let geoTag = ''
  if (hasMap) {
    if (assetMode === 'shared') {
      geoTag = `<script src="${assetBase}/china.js"></script>`
      externalAssets.push({
        path: 'assets/china.js',
        content: `window.__CHINA_GEO__=${readAsset('china.json').replace(/<\/script/gi, '<\\/script')};`,
      })
    }
    else {
      geoTag = `<script>window.__CHINA_GEO__=${readAsset('china.json').replace(/<\/script/gi, '<\\/script')};</script>`
    }
  }

  // shared 模式要允许加载同目录脚本（file:// 下 'self' 可能不匹配，补 file:）
  const scriptSrc = assetMode === 'cdn'
    ? `'unsafe-inline' ${ECHARTS_CDN}`
    : assetMode === 'shared' ? `'self' file: 'unsafe-inline'` : `'unsafe-inline'`

  const chartsTag = `<script>window.__SCREEN_CHARTS__=${safeJson(charts)};</script>`

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<meta name="generator" content="screen-gen"/>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data: file: blob: https: http:; style-src 'unsafe-inline'; script-src ${scriptSrc}; font-src data:; connect-src 'none'"/>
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
    forbiddenDataFields: mergeResult.forbiddenFields,
    bindings: { applied: prepared.applied.length, widgets: boundIds.size },
    derives: prepared.derived,
    audit,
    hasMap,
    externalAssets,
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
  --name <file>       HTML 文件名，须在 --out 内的相对路径（默认 index.html）
  --data <file>       组件数据 JSON（按组件 id 覆盖）
  --cdn               ECharts 走 CDN（默认内联，可离线）
  --assets <mode>     inline（默认）/ cdn / shared；shared 把 ECharts 与地图
                      放到 <out>/assets，多个屏幕可共用同一份资源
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
      case '--assets': {
        const mode = argv[++i]
        if (!['inline', 'cdn', 'shared'].includes(mode)) {
          console.error(`--assets 只支持 inline / cdn / shared，收到 "${mode ?? ''}"`)
          process.exit(2)
        }
        opts.assetMode = mode
        break
      }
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

/** --json 里去掉校验产物附带的完整 spec，避免响应体积随 datasets 膨胀 */
function publicValidation(validation) {
  if (!validation || typeof validation !== 'object') return validation
  const { resolved, ...rest } = validation
  return rest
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

  // spec.audit 提供默认的溯源配置，CLI 参数优先
  let auditSettings
  try {
    auditSettings = loadAuditConfig(spec, specPath, {
      sourceFile: opts.auditSourceFile,
      allow: opts.auditAllow,
    })
  }
  catch (e) {
    console.error(e.message)
    process.exit(2)
  }
  const auditSource = auditSettings.sourceText
  const auditAllow = auditSettings.allow

  // --vue 产物自包含，没有 HTML 外部脚本可引；用 shared 会写出引用不存在文件的 HTML
  if (opts.vue && opts.assetMode === 'shared') {
    if (!opts.json) console.error('提示：--vue 产物自包含，--assets shared 不适用，已改用内联资源')
    opts.assetMode = 'inline'
  }

  // --name 只能落在 --out 内部：统一分隔符后解析一次，路径与资源引用共用同一个值
  const outDir = path.resolve(opts.outDir)
  const name = String(opts.name).replace(/\\/g, '/')
  const htmlPath = path.resolve(outDir, name)
  const nameRel = path.relative(outDir, htmlPath)
  if (!nameRel || nameRel.startsWith('..') || path.isAbsolute(nameRel)) {
    console.error(`--name 必须是 --out 内的相对路径，收到 "${opts.name}"`)
    process.exit(2)
  }
  // shared 资源固定在 <out>/assets，引用路径要相对 HTML 所在目录
  const nameDir = path.posix.dirname(nameRel.split(path.sep).join('/'))
  // HTML 就在 assets/ 目录里时，相对路径是 "."（同级），不是 "assets"
  const assetBase = nameDir === '.' ? 'assets' : path.posix.relative(nameDir, 'assets') || '.'

  const renderOptions = {
    data,
    demo: opts.demo,
    assetMode: opts.assetMode,
    assetBase,
    force: opts.force,
    requireData: opts.requireData,
    allowHtml: opts.allowHtml,
    auditSource,
    auditAllow,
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
          validation: publicValidation(e.validation),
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

  fs.mkdirSync(path.dirname(htmlPath), { recursive: true })
  fs.writeFileSync(htmlPath, result.html, 'utf8')
  fs.writeFileSync(path.join(outDir, 'screen.json'), JSON.stringify(result.doc, null, 2), 'utf8')

  const outputs = [htmlPath]

  // shared：ECharts 与地图写进 <out>/assets，多个屏幕用同一个 --out 即可复用
  if (!opts.vue && result.externalAssets?.length) {
    for (const asset of result.externalAssets) {
      const target = path.join(outDir, asset.path)
      fs.mkdirSync(path.dirname(target), { recursive: true })
      const content = asset.content ?? readAsset(asset.source)
      // 内容一致就不重写，避免共用目录时反复改 mtime
      if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== content) {
        fs.writeFileSync(target, content, 'utf8')
      }
      outputs.push(target)
    }
  }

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
      assetMode: opts.assetMode,
      externalAssets: (result.externalAssets || []).map(a => path.relative(process.cwd(), path.join(outDir, a.path))),
      htmlBytes: size,
      applied: result.applied,
      totalWidgets: result.totalWidgets,
      unknownDataIds: result.unknownDataIds,
      unknownDataFields: result.unknownDataFields,
      forbiddenDataFields: result.forbiddenDataFields,
      bindings: result.bindings,
      derives: result.derives?.names || [],
      validation: publicValidation(result.validation),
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
  if (result.externalAssets?.length) {
    const list = result.externalAssets
      .map(a => {
        const file = path.join(outDir, a.path)
        const kb = fs.existsSync(file) ? `${(fs.statSync(file).size / 1024).toFixed(0)} KB` : '缺失'
        return `${a.path}（${kb}）`
      })
      .join('  ')
    console.log(`  共享资源：${list}`)
  }
  if (result.derives?.names?.length) console.log(`  派生数据集：${result.derives.names.join(', ')}`)
  if (result.bindings?.widgets) console.log(`  数据集绑定：${result.bindings.widgets} 个组件 / ${result.bindings.applied} 个字段`)
  if (result.applied) console.log(`  数据覆盖：${result.applied} 个组件`)
  if (result.applied > 0 && result.applied < result.totalWidgets) {
    console.warn(`  ⚠ 其余 ${result.totalWidgets - result.applied} 个组件仍使用演示数据`)
  }
  if (result.unknownDataIds.length) console.warn(`  ⚠ data 中未匹配的组件 id：${result.unknownDataIds.join(', ')}`)
  if (result.unknownDataFields.length) {
    console.warn(`  ⚠ data 中包含未知字段（会被忽略）：${result.unknownDataFields.map(f => `${f.id}.${f.field}`).join(', ')}`)
  }
  if (result.forbiddenDataFields.length) {
    console.warn(`  ⚠ data 中不能改写 bind（请直接覆盖 datasets）：${result.forbiddenDataFields.map(f => `${f.id}.${f.field}`).join(', ')}`)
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
