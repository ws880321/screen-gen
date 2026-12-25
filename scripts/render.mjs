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

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { auditDoc } from './lib/audit.mjs'
import { loadAuditConfig } from './lib/audit-config.mjs'
import { tokensCssFor } from './lib/tokens.mjs'
import { structuredErrors } from './lib/errors.mjs'
import { applySpecPatch, loadPatch } from './lib/spec-patch.mjs'
import { applyWidgetPatches, prepareDoc, widgetPatchMap } from './lib/bindings.mjs'
import { findMissingData, hasWidgetData } from './lib/data.mjs'
import { fillDemo } from './lib/demo.mjs'
import { STAGE, applyLayoutProfile, assignIds, flattenWidgets, frameForDoc, resolveDocLayout, resolveLayout, resolveStage, stageCssVars } from './lib/layout.mjs'
import { normalizeHeaderTabs, resolveHeaderLayout, resolveHeaderStyle } from './lib/header.mjs'
import { clientLiveTag } from './lib/client-live.mjs'
import { expandAutoLayout, RECIPE_IDS } from './lib/layout-advisor.mjs'
import { fullCityName, hasProvinceGeo, isCityOf, mapNameFor, provinceEntry, provinceFeatures } from './lib/geo-index.mjs'
import { inferMapScope } from './lib/map-scope.mjs'
import { COUNTUP_FN, MAP_TOOLTIP_FN, RUNTIME_FN, runtimeFn } from './lib/runtime.mjs'
import { THREE_RUNTIME_FN } from './lib/three-runtime.mjs'
import { evaluateRequirements, formatRequirementsGate, loadRequirements } from './lib/requirements.mjs'
import { analyzeState, featuresBBox, focusForFeature, focusForRegion, stateFocus } from './lib/state.mjs'

import { buildStateDocs, orderedCombos } from './lib/state-prepare.mjs'
import { normalizeI18nConfig, injectLocaleAxis, resolveI18nDoc, i18nHiddenAxes } from './lib/i18n.mjs'
import { fxConfig, FX_LABELS, resolveDocTheme } from './lib/effects.mjs'
import { SCREEN_CSS, STATE_CSS, EXTRA_WIDGET_CSS, HEADER_STYLE_CSS, HEADER_VARIANT_CSS, PANEL_DECOR_CSS, MAP_SKIN_VARIANT_CSS, LINK_DIM_CSS, STAGE_PANEL_CSS, SCENE_SANDBOX_CSS, GLOBE_FX_CSS, LIGHT_CSS, IMAGE_HERO_CSS, SHELL_CSS, INSIGHT_CSS, SURFACE_CSS, ATMOSPHERE_CSS, ART_DIRECTION_CSS, BEZEL_RING_CSS, THEME_CANVAS_CSS, THEME_CANVAS_COMMON_CSS } from './lib/styles.mjs'
import { resolveTheme, themeCssVars, themeMaterial, TITLE_BAR_STYLES } from './lib/themes.mjs'
import { checkRects, validateSpec } from './lib/validate.mjs'
import { RenderCache, renderWithCache } from './lib/cache.mjs'
import { resolveMediaAssets } from './lib/media.mjs'
import { applyPacks, sceneRecipes } from './lib/packs.mjs'
import { applyImmersion } from './lib/immersion.mjs'
import { applyBrandKit, brandKitCssVars, fontFacesCss, fontLicenseMeta } from './lib/brand-kit.mjs'
import { interactionTag } from './lib/interaction-runtime.mjs'
import { resolveDirector } from './lib/director.mjs'
import { TOUR_CSS } from './lib/styles.mjs'
import { buildViewSpecs, injectViewNav, renderViewIndex } from './lib/split-views.mjs'
import { createTiming, timingFrom } from './lib/timing.mjs'
import { renderWidget } from './lib/widgets.mjs'
import { safeImageUrl } from './lib/sanitize.mjs'
import { iconSvg } from './lib/icons.mjs'
import { buildMotionHtml, motionHtmlName } from './lib/motion.mjs'
import { resolveShell, shellRects } from './lib/shell.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '..')
const ASSETS = path.join(ROOT, 'assets')

const ECHARTS_CDN = 'https://cdn.jsdelivr.net/npm/echarts@5.6.0/dist/echarts.min.js'

let chinaFeaturesCache = null
function chinaFeatures() {
  if (!chinaFeaturesCache) {
    const geo = JSON.parse(fs.readFileSync(path.join(ASSETS, 'china.json'), 'utf8'))
    chinaFeaturesCache = Array.isArray(geo.features) ? geo.features : []
  }
  return chinaFeaturesCache
}

/**
 * spec 实际会下钻到的省份（有市级 drill 轴时才需要地市边界）。
 * 只收录这些省，内联模式不会把 33 份边界全塞进 HTML。
 */
function referencedProvinces(state, built = []) {
  if (!state?.present) return []
  const names = []
  const add = name => {
    const entry = provinceEntry(name)
    if (entry && !names.includes(entry.name)) names.push(entry.name)
  }
  // 有 city 子轴：按根轴选项收录（省市级联下钻的白名单）
  for (const axis of state.axes) {
    if (axis.control !== 'drill' || axis.parent) continue
    if (!state.axes.some(child => child.parent === axis.name)) continue
    for (const option of axis.options) {
      if (axis.allKey !== null && String(option.value) === String(axis.allKey)) continue
      add(option.value)
    }
  }
  // 只有根 drill 轴（没有城市子轴）：进入任意省份都会切省图，
  // 轴上的每个省份都要收录，否则内联模式下点进去会缺底图。
  for (const item of built) {
    for (const node of flattenWidgets(item.doc.layout)) {
      if (node.type !== 'map' || !node.drill) continue
      const axis = state.axisByName?.get(node.drill)
      if (!axis || axis.parent) continue
      if (state.axes.some(child => child.parent === axis.name)) continue
      for (const option of axis.options) {
        if (axis.allKey !== null && String(option.value) === String(axis.allKey)) continue
        add(option.value)
      }
    }
  }
  // 非下钻地图按数据自动切省图时，也要把省界带上
  for (const item of built) collectAutoProvinces(item.doc, names)
  return names
}

const provinceGeoCache = new Map()
function provinceGeoJson(province) {
  const entry = provinceEntry(province)
  if (!entry) return null
  if (!provinceGeoCache.has(entry.adcode)) {
    provinceGeoCache.set(
      entry.adcode,
      JSON.parse(fs.readFileSync(path.join(ASSETS, 'provinces', `${entry.adcode}.json`), 'utf8')),
    )
  }
  return provinceGeoCache.get(entry.adcode)
}

/**
 * G4：本地瓦片底图。只有 --assets shared 才启用；
 * 单文件 / Vue / 缺目录 / 下钻视图一律降级回 vector 并给出警告。
 */
function applyTileBasemaps(doc, options = {}) {
  const sources = new Map()
  const warnings = options.warnings || []
  for (const node of flattenWidgets(doc?.layout)) {
    if (!node || node.type !== 'map' || node.basemap !== 'tiles') continue
    const label = node.id || 'map'
    if (!options.tilesEnabled) {
      node.basemap = 'vector'
      warnings.push(`${label}: basemap "tiles" 需要外部资源模式（render 用 --assets shared；deliver 默认已开），已按 vector 渲染`)
      continue
    }
    if (node.drill || node.scope === 'province') {
      node.basemap = 'vector'
      warnings.push(`${label}: 瓦片底图仅支持全国视图，已按 vector 渲染`)
      continue
    }
    if (!node.tiles) {
      node.basemap = 'vector'
      warnings.push(`${label}: basemap "tiles" 缺少 tiles 目录，已按 vector 渲染`)
      continue
    }
    const from = path.resolve(options.baseDir || process.cwd(), node.tiles)
    let isDir = false
    try {
      isDir = fs.statSync(from).isDirectory()
    }
    catch {
      isDir = false
    }
    if (!isDir) {
      node.basemap = 'vector'
      warnings.push(`${label}: 瓦片目录不存在 ${node.tiles}，已按 vector 渲染`)
      continue
    }
    sources.set(from, { from, node: label })
  }
  return [...sources.values()]
}

/** 非下钻地图按数据自动切省图时，需要把对应省份边界一起内联 */
function collectAutoProvinces(doc, out = []) {
  if (!doc?.layout) return out
  const hudLocation = doc.hud?.location
  for (const node of flattenWidgets(doc.layout)) {
    if (node.type !== 'map') continue
    // 下钻地图只有显式 scope:"province" / province 才固定省图；普通省下钻仍从全国图开始
    const explicitProvince = node.scope === 'province' || !!node.province
    if (node.drill && !explicitProvince) continue
    const info = inferMapScope(node, { hudLocation })
    if (info.scope !== 'province') continue
    const entry = provinceEntry(info.province)
    if (entry && !out.includes(entry.name)) out.push(entry.name)
  }
  return out
}

// D2：资源与转义结果在进程内缓存，避免每次渲染重读 1MB ECharts / 569KB 中国地图
const assetCache = new Map()
const scriptCache = new Map()

export function readAsset(name) {
  if (!assetCache.has(name)) assetCache.set(name, fs.readFileSync(path.join(ASSETS, name), 'utf8'))
  return assetCache.get(name)
}

/** 内联 <script> 前转义 </script>；同一资源只处理一次。 */
function inlineScript(name) {
  if (!scriptCache.has(name)) {
    scriptCache.set(name, readAsset(name).replace(/<\/script/gi, '<\\/script'))
  }
  return scriptCache.get(name)
}

function safeJson(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c')
}

const THREE_VENDOR = [
  { path: 'assets/vendor/three.min.js', source: 'vendor/three.min.js' },
  { path: 'assets/vendor/three-map-3d/index.global.min.js', source: 'vendor/three-map-3d/index.global.min.js' },
]

/** engine:"three" 的 vendor 脚本：inline 内联 / shared 落盘，cdn 明确拒绝。 */
function threeScripts(hasThree, assetMode, assetBase, externalAssets, inline) {
  if (!hasThree) return ''
  if (assetMode === 'cdn') {
    throw new Error('engine "three" 不支持 --assets cdn：three 没有随包 CDN；请使用 inline（单文件）或 shared')
  }
  const runtime = `<script>${THREE_RUNTIME_FN}</script>`
  if (assetMode === 'shared') {
    for (const item of THREE_VENDOR) externalAssets.push({ ...item })
    return THREE_VENDOR.map(item => `<script src="${assetBase}/${item.source}"></script>`).join('') + runtime + '\n'
  }
  return THREE_VENDOR.map(item => `<script>${inline(item.source)}</script>`).join('') + runtime + '\n'
}

const THREE_INLINE_BUDGET = 5 * 1024 * 1024

/** three 单文件超过 5 MB 时明确报错，避免交付一个体积失控的 HTML。 */
function assertThreeBudget(html, hasThree, assetMode) {
  if (!hasThree || assetMode !== 'inline') return
  const bytes = Buffer.byteLength(html, 'utf8')
  if (bytes > THREE_INLINE_BUDGET) {
    throw new Error(`engine "three" 内联单文件 ${(bytes / 1048576).toFixed(2)} MB，超过 5 MB 预算；请改用 --assets shared`)
  }
}

/** 自定义 GeoJSON：从 assets/geo/<name>.json 读取，和内置省图一样内联。 */
function customGeoKeys(widgets) {
  const keys = new Set()
  for (const node of widgets || []) {
    if (node && node.type === 'map' && typeof node.geo === 'string' && node.geo) keys.add(node.geo)
  }
  return [...keys]
}

function customGeoTag(keys) {
  if (!keys || !keys.length) return ''
  const maps = {}
  for (const key of keys) {
    maps[key] = JSON.parse(readAsset(`geo/${key}.json`))
  }
  return `<script>window.__GEO_CUSTOM__=${safeJson(maps)};</script>`
}

/** 没有 ECharts 时不要把自定义底图写进 __GEO_CUSTOM__，否则运行时会尝试 registerMap。 */
function threeCustomGeoTag(keys) {
  if (!keys || !keys.length) return ''
  const maps = {}
  for (const key of keys) {
    maps[key] = JSON.parse(readAsset(`geo/${key}.json`))
  }
  return `<script>window.__THREE_GEO_CUSTOM__=${safeJson(maps)};</script>`
}

const customFeatureCache = new Map()
function customGeoFeatures(name) {
  if (!name) return []
  if (!customFeatureCache.has(name)) {
    try {
      customFeatureCache.set(name, JSON.parse(readAsset(`geo/${name}.json`)).features || [])
    }
    catch {
      customFeatureCache.set(name, [])
    }
  }
  return customFeatureCache.get(name)
}

function stateAxesOf(doc) {
  const raw = doc?.state?.axes
  if (!raw) return []
  const list = Array.isArray(raw) ? raw : Object.entries(raw).map(([name, axis]) => ({ name, ...axis }))
  return list.filter(axis => axis && (axis.control || 'segment') === 'segment')
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/* ---------------- 骨架 ---------------- */

function renderStateSlots(state, hiddenAxes = [], model = null) {
  const buttonHtml = (axis, option) => {
    const active = String(option.value) === String(axis.default)
    const hint = option.hint ? ` title="${escapeHtml(option.hint)}"` : ''
    const icon = option.icon ? `<span class="seg-icon">${iconSvg(option.icon)}</span>` : ''
    return `<button type="button" class="seg-btn${active ? ' is-active' : ''}"`
      + ` data-axis="${escapeHtml(axis.name)}" data-value="${escapeHtml(option.value)}"`
      + ` aria-pressed="${active}"${hint}>${icon}<span>${escapeHtml(option.label)}</span></button>`
  }
  const groupHtml = (axis, list = axis.options, styleOverride = null, limit = 0) => {
    const style = axis.tabsStyle || styleOverride || model?.style
    const cls = ['seg', style === 'bevel' && 'is-bevel', style === 'underline' && 'is-underline', style === 'chip' && 'is-chip'].filter(Boolean).join(' ')
    const render = options => `<div class="${cls}" role="group" aria-label="${escapeHtml(axis.label)}">`
      + options.map(option => buttonHtml(axis, option)).join('')
      + '</div>'
    const overflow = model?.tabs?.overflow || 'more'
    if (limit > 0 && overflow !== 'none' && list.length > limit) {
      const visible = list.slice(0, Math.max(1, limit - 1))
      const rest = list.slice(visible.length)
      return `<span class="seg-wrap">${render(visible)}`
        + `<details class="seg-more is-${style}"><summary>更多</summary>`
        + `<div class="seg-more-menu">${render(rest)}</div></details></span>`
    }
    return render(list)
  }
  const limit = model?.tabs?.max || 0
  const visible = state.axes.filter(axis => axis.control === 'segment' && !hiddenAxes.includes(axis.name))
  const byName = name => visible.find(axis => axis.name === name)
  const pick = names => (names || []).map(byName).filter(Boolean)
  // model 已显式给出各槽位（含空数组）时严格按槽位渲染，避免主筛选轴同时落到 filters 槽位重复一遍
  const primaryAxes = model?.primary
    ? pick((model.primary.axes || []).map(axis => axis.name))
    : visible.filter(axis => axis.nav === 'center')
  const secondaryAxes = model?.secondary
    ? pick((model.secondary.axes || []).map(axis => axis.name))
    : visible.filter(axis => axis.nav === 'right')
  const filterAxes = model?.filters
    ? pick((model.filters.axes || []).map(axis => axis.name))
    : visible.filter(axis => !axis.nav)
  const bottomAxes = model?.bottom
    ? pick((model.bottom.axes || []).map(axis => axis.name))
    : visible.filter(axis => axis.nav === 'bottom')
  const style = model?.style || 'pill'

  const filterGroups = filterAxes.map(axis => groupHtml(axis, axis.options, style, model?.filters?.folded ? 0 : limit)).join('')
  const foldLabel = filterAxes.length === 1 ? (filterAxes[0].label || '筛选') : '筛选'
  const filters = model?.filters?.folded && filterGroups
    ? `<details class="seg-more is-filter"><summary>${escapeHtml(foldLabel)}</summary><div class="seg-more-menu">${filterGroups}</div></details>`
    : filterGroups
  const secondary = secondaryAxes.map(axis => groupHtml(axis, axis.options, style, limit)).join('')
  const bottom = bottomAxes.map(axis => groupHtml(axis, axis.options, style, limit)).join('')

  let primary = ''
  let splitLeft = ''
  let splitRight = ''
  if (model?.position === 'split' && primaryAxes.length) {
    splitLeft = primaryAxes.map(axis => {
      const cut = Math.ceil((axis.options || []).length / 2)
      return groupHtml(axis, (axis.options || []).slice(0, cut), style, limit)
    }).join('')
    splitRight = primaryAxes.map(axis => {
      const cut = Math.ceil((axis.options || []).length / 2)
      return groupHtml(axis, (axis.options || []).slice(cut), style, limit)
    }).join('')
  }
  else {
    primary = primaryAxes.map(axis => groupHtml(axis, axis.options, style, limit)).join('')
  }
  return { primary, splitLeft, splitRight, secondary, filters, bottom }
}

function headerTabsBottom(doc) {
  const tabs = normalizeHeaderTabs(doc?.header || {})
  return tabs.position === 'bottom-bar' || tabs.legacy === 'bottom'
}

/** 底部导航：底部导航带要隐藏页脚，避免两行文字叠在一起 */
function stageHasBottomNav(doc, state) {
  const axes = state?.axes || Object.entries(doc?.state?.axes || {}).map(([name, axis]) => ({ name, ...axis }))
  return axes.some(axis => (axis.control || 'segment') === 'segment'
    && (axis.nav === 'bottom' || (headerTabsBottom(doc) && axis.nav === 'center')))
}

function stageNavClass(doc, state) {
  return stageHasBottomNav(doc, state) ? ' has-bottom-nav' : ''
}

/** 天气默认值：不联网，显示演示值，页脚会标注 */
function weatherOf(spec) {
  const hud = spec.hud || {}
  if (hud.weather === false) return null
  const custom = hud.weather && typeof hud.weather === 'object' ? hud.weather : {}
  const demo = Object.keys(custom).length === 0
  const location = hud.location ? String(hud.location) : ''
  const city = custom.city || (location ? location.split(/[·・/|]/).pop().trim() : '本地')
  return {
    city: city || '本地',
    text: custom.text || '多云',
    temp: custom.temp != null && custom.temp !== '' ? String(custom.temp) : '22℃',
    demo,
  }
}

function themeOfOption(option, baseTheme) {
  if (option.theme === undefined) return baseTheme
  try { return resolveTheme(option.theme) }
  catch { return baseTheme }
}

function renderThemePanel(spec, state, baseDoc, baseTheme) {
  const panel = spec.themePanel
  if (!panel || panel.enabled === false) return ''
  const axisName = panel.axis || 'skin'
  const axis = state.axes.find(item => item.name === axisName)
  if (!axis) return ''
  const active = String(state.defaults?.[axisName] ?? axis.default)
  const shortcuts = panel.shortcut || 'Shift+T'
  const swatches = axis.options.map((option) => {
    const theme = themeOfOption(option, baseTheme)
    const on = String(option.value) === active
    const meta = [theme.mode === 'light' ? '浅色' : '深色', option.fx ? FX_LABELS[option.fx] : '']
      .filter(Boolean)
      .join(' · ')
    const style = `--sw-bg:${escapeHtml(theme.bg)};--sw-panel:${escapeHtml(theme.panel)};`
      + `--sw-accent:${escapeHtml(theme.accent)};--sw-accent-2:${escapeHtml(theme.accent2)}`
    return `<button type="button" class="skin-swatch${on ? ' is-active' : ''}"`
      + ` data-axis="${escapeHtml(axisName)}" data-value="${escapeHtml(option.value)}"`
      + ` aria-pressed="${on}">`
      + `<span class="skin-chip" style="${style}"></span>`
      + `<span class="skin-text"><b class="skin-name">${escapeHtml(option.label)}</b>`
      + `<span class="skin-meta">${escapeHtml(meta)}</span></span>`
      + '</button>'
  }).join('')
  const title = panel.title || axis.label || '主题与风格'
  const hint = panel.hint || `${shortcuts} 呼出 · Esc 关闭`
  return `<div class="skin-backdrop" id="skin-backdrop" hidden></div>`
    + `<div class="skin-panel" id="skin-panel" role="dialog" aria-modal="false"`
    + ` aria-label="${escapeHtml(title)}" data-shortcut="${escapeHtml(shortcuts)}" hidden>`
    + `<div class="skin-head"><b>${escapeHtml(title)}</b>`
    + `<button type="button" class="skin-close" data-skin-close aria-label="关闭">×</button></div>`
    + `<div class="skin-grid">${swatches}</div>`
    + `<div class="skin-foot">${escapeHtml(hint)}</div>`
    + '</div>'
}

function renderHeader(spec, state = null, hiddenAxes = []) {
  const hud = spec.hud || {}
  const left = hud.left !== undefined ? hud.left : '实时监控'
  const date = hud.date === false
    ? ''
    : '<time class="hud-date" id="hud-date">----</time><span class="sep"></span>'
  const location = `<span class="sep" id="hud-location-sep"${hud.location ? '' : ' hidden'}></span>`
    + `<span id="hud-location">${escapeHtml(hud.location || '')}</span>`
  const right = hud.right ? `<span id="hud-right">${escapeHtml(hud.right)}</span><span class="sep"></span>` : ''
  const i18nCfg = normalizeI18nConfig(spec)
  const i18nSwitch = i18nCfg && i18nCfg.locales.length > 1
    ? '<span class="seg is-chip i18n-switch" role="group" aria-label="Language">'
      + i18nCfg.locales.map(code => `<button type="button" class="seg-btn i18n-btn${code === i18nCfg.defaultLocale ? ' is-active' : ''}" data-axis="${escapeHtml(i18nCfg.axis)}" data-value="${escapeHtml(code)}" aria-pressed="${code === i18nCfg.defaultLocale ? 'true' : 'false'}"><span>${escapeHtml(i18nCfg.labels[code] || code)}</span></button>`).join('')
      + '</span><span class="sep"></span>'
    : ''
  const weather = weatherOf(spec)
  const weatherHtml = weather
    ? `<span class="hud-weather" id="hud-weather"${weather.demo ? ' title="天气为演示值，可用 hud.weather 覆盖"' : ''}>`
      + `${escapeHtml(weather.city)}<span class="sep"></span>${escapeHtml(weather.text)}<span class="sep"></span>`
      + `<b>${escapeHtml(weather.temp)}</b></span><span class="sep"></span>`
    : ''
  const subtitle = `<p id="screen-subtitle"${spec.subtitle ? '' : ' hidden'}>${escapeHtml(spec.subtitle || '')}</p>`
  const backLabel = state?.drillAxis ? state.drillAxis.backLabel : ''
  const scope = state?.drillAxis
    ? `<span class="scope-chip" id="scope-chip" hidden><b id="scope-label"></b></span>`
      + `<button type="button" class="state-back" id="state-back" hidden>${escapeHtml(backLabel)}</button>`
    : ''
  const headerLayout = spec.header && spec.header.layout === 'left' ? ' is-left' : ''
  const tabsConfig = normalizeHeaderTabs(spec.header || {})
  const tabsInline = tabsConfig.legacy === 'inline' ? 'is-tabs-inline' : ''
  const tabsAuto = ''
  const compact = spec.header && spec.header.compact ? 'is-compact' : ''
  // 左标题头部没有头部左侧余量，meta split 会压到标题，只在中置标题时启用
  const metaSplit = spec.header && spec.header.meta === 'split' && !headerLayout
  const clockOff = spec.header && spec.header.clock === false
  const chips = Array.isArray(spec.header?.chips) ? spec.header.chips.filter(item => item && item.label).slice(0, 4) : []
  const chipsHtml = chips.map(item => {
    const tone = ['ok', 'warn', 'bad'].includes(item.tone) ? item.tone : 'accent'
    return `<span class="hud-chip is-${tone}">${escapeHtml(item.label)}</span>`
  }).join('')
  const actions = Array.isArray(spec.header?.actions) ? spec.header.actions : []
  const actionHtml = actions.includes('home')
    ? `<a class="hud-action" href="#" aria-label="返回首页" title="返回首页">${iconSvg('home', 'hud-action-icon')}</a>`
    : ''
  const clockHtml = clockOff ? '' : '<b id="clock">--:--:--</b>'
  // 2925 风格：天气在左、日期在右、标题居中
  const leftHud = metaSplit
    ? `${weatherHtml}<span id="hud-left">${escapeHtml(left)}</span>${location}`
    : `${date}<span id="hud-left">${escapeHtml(left)}</span>${location}`
  const rightHud = metaSplit
    ? `${scope}${actionHtml}${chipsHtml}${i18nSwitch}${right}${date}${clockHtml}`
    : `${scope}${actionHtml}${chipsHtml}${i18nSwitch}${weatherHtml}${right}${clockHtml}`
  const titleStyle = spec.header && spec.header.titleMaxWidth
    ? ` style="max-width:${Math.max(200, Math.min(900, Number(spec.header.titleMaxWidth)))}px"`
    : ''
  const titleLen = [...String(spec.title || '')].length
  const titleClass = titleLen > 16 ? ' class="is-long"' : ''
  const headerCfg = spec.header && typeof spec.header === 'object' ? spec.header : {}
  const brandLabel = typeof headerCfg.brand === 'string' ? headerCfg.brand.trim() : ''
  const logoUrl = typeof headerCfg.logo === 'string' && headerCfg.logo.trim() ? safeImageUrl(headerCfg.logo.trim()) : ''
  const brandHtml = brandLabel || logoUrl
    ? `<span class="header-brand">${logoUrl ? `<img src="${escapeHtml(logoUrl)}" alt="" aria-hidden="true"/>` : ''}<span>${escapeHtml(brandLabel)}</span></span>`
    : ''
  const rawTitleEn = typeof headerCfg.titleEn === 'string' ? headerCfg.titleEn.trim() : ''
  const subtitleText = typeof spec.subtitle === 'string' ? spec.subtitle.trim() : ''
  // 标题英文小字与副标题重复时只保留副标题，避免头部叠两行同样英文
  const titleEn = rawTitleEn && rawTitleEn.toLowerCase() !== subtitleText.toLowerCase()
    ? `<small class="title-en">${escapeHtml(rawTitleEn)}</small>`
    : ''

  const stage = resolveStage(spec)
  const shellConfig = resolveShell(spec)
  const effectiveHidden = shellConfig.nav === 'left' ? [...new Set([...hiddenAxes, 'page'])] : hiddenAxes
  const model = resolveHeaderLayout(spec, state, effectiveHidden, { stage })
  const slots = state
    ? renderStateSlots(state, effectiveHidden, model)
    : { primary: '', splitLeft: '', splitRight: '', secondary: '', filters: '', bottom: '' }
  const crumb = Array.isArray(spec.breadcrumb) ? spec.breadcrumb.filter(Boolean).join(' / ') : (spec.breadcrumb || '')
  const crumbHtml = `<div class="header-breadcrumb" id="header-breadcrumb"${crumb ? '' : ' hidden'}>${escapeHtml(crumb)}</div>`
  const primaryHtml = model.position === 'none'
    ? ''
    : model.position === 'split'
      ? (slots.splitLeft ? `<div class="state-nav is-split-left" id="state-nav-center">${slots.splitLeft}</div>` : '')
        + (slots.splitRight ? `<div class="state-nav is-split-right">${slots.splitRight}</div>` : '')
      : (slots.primary ? `<div class="state-nav is-center" id="state-nav-center">${slots.primary}</div>` : '')
  const filterHtml = slots.filters
    ? `<div class="header-slot slot-tabs-filters"><div class="state-controls" id="state-controls">${slots.filters}</div></div>`
    : ''
  const secondaryHtml = slots.secondary
    ? `<div class="header-slot slot-tabs-secondary"><div class="state-nav" id="state-nav">${slots.secondary}</div></div>`
    : ''
  const primarySlot = primaryHtml
    ? `<div class="header-slot slot-tabs-primary">${primaryHtml}</div>`
    : ''
  const bottomHtml = slots.bottom
    ? `<div class="header-slot slot-tabs-bottom"><div class="state-nav is-bottom" id="state-nav-bottom">${slots.bottom}</div></div>`
    : ''
  const headerClasses = ['screen-header', state ? 'has-state' : '', ...model.classes, tabsInline, tabsAuto, compact]
    .filter(Boolean)
    .join(' ')
  return `<header class="${headerClasses}" data-header-layout="${headerLayout ? 'left' : 'center'}"`
    + ` data-header-style="${escapeHtml(model.titleBarStyle)}"`
    + ` data-tabs-pos="${model.position}" data-tabs-style="${model.style}" style="${model.styleVars}">`
    + `<div class="hud hud-left header-slot slot-left-meta">${leftHud}</div>`
    + `<div class="title-wrap header-slot slot-title"${titleStyle}>${crumbHtml}<div class="title-heading">${brandHtml}<h1 id="screen-title"${titleClass}>${escapeHtml(spec.title)}</h1>${titleEn}</div>${subtitle}</div>`
    + `<div class="hud hud-right header-slot slot-actions">${rightHud}</div>`
    + filterHtml
    + secondaryHtml
    + primarySlot
    + bottomHtml
    + '</header>'
}

function hasStageLayout(node) {
  if (!node || typeof node !== 'object') return false
  if (node.type === 'stage') return true
  for (const key of ['children', 'base', 'overlay', 'top', 'left', 'right', 'bottom', 'ring', 'center', 'rail']) {
    const value = node[key]
    if (Array.isArray(value)) {
      if (value.some(hasStageLayout)) return true
    }
    else if (value && typeof value === 'object' && hasStageLayout(value)) return true
  }
  return false
}

function extraScreenCss(docs = []) {
  let light = false
  let shell = false
  let insight = false
  let imageOverlay = false
  let headerStyle = false
  let headerVariant = false
  let panelDecor = false
  let mapSkinVariant = false
  let linkDim = false
  let stageLayout = false
  let sceneSandbox = false
  let globeFx = false
  let stateCss = false
  let extraWidgetCss = false
  let bezelRingCss = false
  let tourCss = false
  let surfaceCss = false
  let atmosphereCss = false
  let artDirectionCss = false
  const themeIds = new Set()
  const ART_DIRECTION_THEMES = ['editorial-ink', 'swiss-grid', 'ink-wash', 'dark-luxury', 'blueprint']
  const HEADER_VARIANT_STYLES = ['wing', 'hud-frame', 'chevron']
  const MAP_SKIN_VARIANT_IDS = ['dots', 'sandbox', 'neon-grid']
  for (const doc of docs) {
    if (!doc) continue
    try {
      const docTheme = resolveDocTheme(doc)
      themeIds.add(docTheme.id)
      if (docTheme.mode === 'light') light = true
      if (ART_DIRECTION_THEMES.includes(docTheme.id)) artDirectionCss = true
      if (MAP_SKIN_VARIANT_IDS.includes(docTheme.mapSkin)) mapSkinVariant = true
    } catch { /* ignore */ }
    try {
      const style = resolveHeaderStyle(doc)
      if (style !== 'classic') headerStyle = true
      if (HEADER_VARIANT_STYLES.includes(style)) headerVariant = true
    } catch { /* ignore */ }
    if (doc.director) tourCss = true
    if (doc.atmosphere && ['beam', 'vignette', 'grid', 'aurora', 'editorial'].includes(doc.atmosphere.preset)) atmosphereCss = true
    if (doc.decor === 'bezel') bezelRingCss = true
    if (!stateCss || !extraWidgetCss) {
      const axes = doc.state?.axes
      const hasAxes = Array.isArray(axes) ? axes.length > 0 : !!(axes && typeof axes === 'object' && Object.keys(axes).length)
      if (!stateCss) {
        if (hasAxes || doc.themePanel?.enabled) stateCss = true
        else {
          try {
            stateCss = flattenWidgets(doc.layout).some(node => (
              (Array.isArray(node?.panelTabs) && node.panelTabs.length > 0)
              || (node?.panelControl && node.panelControl.axis)
              || (node?.type === 'hero' && Array.isArray(node.tabs) && node.tabs.length > 0)
            ))
          } catch { /* ignore */ }
        }
      }
      if (!extraWidgetCss) {
        try {
          extraWidgetCss = flattenWidgets(doc.layout).some(node => node && ['globe', 'media', 'dock', 'hero', 'scene', 'figure'].includes(node.type))
        } catch { /* ignore */ }
      }
    }
    if (!shell) {
      const cfg = resolveShell(doc)
      if (cfg.nav === 'left' || cfg.bottom) shell = true
    }
    try { if (hasStageLayout(doc.layout)) stageLayout = true } catch { /* ignore */ }
    for (const widget of flattenWidgets(doc.layout)) {
      if (!widget) continue
      if (widget.surface || widget.type === 'art') surfaceCss = true
      if (widget.decor === 'wing-frame') panelDecor = true
      if (MAP_SKIN_VARIANT_IDS.includes(widget.mapSkin)) mapSkinVariant = true
      if (widget.type === 'map' || widget.linkGroup) linkDim = true
      if (widget.type === 'map' && widget.ring) bezelRingCss = true
      if (widget.type === 'scene' && (widget.preset || widget.camera !== undefined)) sceneSandbox = true
      if (widget.type === 'globe' && widget.beams !== false) globeFx = true
      if (widget.type === 'insight') insight = true
      if (widget.type === 'image' && ((widget.scrim && widget.scrim !== 'none') || (Array.isArray(widget.overlays) && widget.overlays.length))) {
        imageOverlay = true
      }
    }
  }
  return `${light ? LIGHT_CSS : ''}${stateCss ? STATE_CSS : ''}${extraWidgetCss ? EXTRA_WIDGET_CSS : ''}${shell ? SHELL_CSS : ''}${insight ? INSIGHT_CSS : ''}${imageOverlay ? IMAGE_HERO_CSS : ''}${headerStyle ? HEADER_STYLE_CSS : ''}${headerVariant ? HEADER_VARIANT_CSS : ''}${panelDecor ? PANEL_DECOR_CSS : ''}${mapSkinVariant ? MAP_SKIN_VARIANT_CSS : ''}${linkDim ? LINK_DIM_CSS : ''}${stageLayout ? STAGE_PANEL_CSS : ''}${sceneSandbox ? SCENE_SANDBOX_CSS : ''}${globeFx ? GLOBE_FX_CSS : ''}${tourCss ? TOUR_CSS : ''}${surfaceCss ? SURFACE_CSS : ''}${atmosphereCss ? ATMOSPHERE_CSS : ''}${artDirectionCss ? ART_DIRECTION_CSS : ''}${bezelRingCss ? BEZEL_RING_CSS : ''}${THEME_CANVAS_COMMON_CSS}${[...themeIds].map(id => THEME_CANVAS_CSS[id] || '').join('')}`
}

function shellNavModel(doc, state = null) {
  const axes = state?.axes?.length
    ? state.axes
    : Object.entries(doc?.state?.axes || {}).map(([name, axis]) => ({ name, ...axis }))
  const axis = axes.find(item => item && item.name === 'page' && (item.control || 'segment') === 'segment')
  if (!axis) return null
  const options = (Array.isArray(axis.options) ? axis.options : []).map(option => (
    option && typeof option === 'object' ? option : { value: option, label: String(option) }
  ))
  const active = state?.defaults?.page ?? axis.default ?? options[0]?.value
  return { name: 'page', label: axis.label || '页面', options, active }
}

/** 多页 Shell：左侧固定导航 + 底部 ticker/口径栏；只渲染外框，页面内容仍由 state.axes.page 切换 */
function renderShell(doc, state = null) {
  const shell = resolveShell(doc)
  if (shell.nav !== 'left' && !shell.bottom) return ''
  const stage = resolveStage(doc)
  const frame = frameForDoc(doc, state, stage)
  const rects = shellRects(doc, frame)
  let navHtml = ''
  if (rects.nav) {
    const axis = shellNavModel(doc, state)
    if (axis) {
      const buttons = axis.options.map((option, index) => {
        const active = String(option.value) === String(axis.active)
        const icon = option.icon ? iconSvg(option.icon) : ''
        return `<button type="button" class="shell-nav-btn${active ? ' is-active' : ''}" data-axis="${escapeHtml(axis.name)}" data-value="${escapeHtml(option.value)}" aria-pressed="${active}">`
          + `${icon}<span>${escapeHtml(option.label ?? option.value)}</span><em>${String(index + 1).padStart(2, '0')}</em></button>`
      }).join('')
      navHtml = `<nav class="screen-shell-nav" aria-label="${escapeHtml(axis.label)}" style="left:${rects.nav.x}px;top:${rects.nav.y}px;width:${rects.nav.w}px;height:${rects.nav.h}px">`
        + `<div class="shell-nav-head">${escapeHtml(axis.label)}</div>${buttons}</nav>`
    }
  }
  let bottomHtml = ''
  if (rects.bottom && shell.bottom) {
    const bottom = shell.bottom
    const rows = bottom.items.map(item => {
      const tone = ['accent', 'ok', 'warn', 'bad', 'info'].includes(item.tone) ? ` is-${item.tone}` : ''
      return `<span class="shell-bottom-item${tone}">${item.time ? `<time>${escapeHtml(item.time)}</time>` : ''}<b>${escapeHtml(item.text)}</b></span>`
    }).join('')
    const ticker = rows
      ? `<div class="shell-bottom-ticker"><div class="shell-bottom-track" style="--shell-speed:${Math.max(18, bottom.items.length * 7)}s">${rows}${rows}</div></div>`
      : '<span class="shell-bottom-spacer"></span>'
    bottomHtml = `<div class="screen-shell-bottom" style="left:${rects.bottom.x}px;top:${rects.bottom.y}px;width:${rects.bottom.w}px;height:${rects.bottom.h}px">`
      + (bottom.left ? `<span class="shell-bottom-left">${escapeHtml(bottom.left)}</span>` : '')
      + ticker
      + (bottom.right ? `<span class="shell-bottom-right">${escapeHtml(bottom.right)}</span>` : '')
      + '</div>'
  }
  return navHtml + bottomHtml
}

function footerText(spec, stats = {}) {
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
  if (!spec.footer && weatherOf(spec)?.demo) left += ' · 天气为演示值'
  return left
}

function footerRightText(spec) {
  const stage = resolveStage(spec)
  return spec.footerRight || `SCREEN-GEN · ${stage.outputWidth}×${stage.outputHeight}`
}

function stageTitleAttr(doc) {
  let attrs = doc.titleStyle && !['tick', ...TITLE_BAR_STYLES].includes(doc.titleStyle)
    ? ` data-title-style="${escapeHtml(doc.titleStyle)}"`
    : ''
  if (doc.density === 'compact') attrs += ' data-density="compact"'
  if (doc.decor && doc.decor !== 'auto') attrs += ` data-decor="${escapeHtml(doc.decor)}"`
  return attrs
}

function dataStatusText(spec) {
  const meta = spec?.dataStatus
  if (!meta) return ''
  const parts = []
  if (meta.asOf) parts.push(`数据截至 ${meta.asOf}`)
  if (meta.versionLabel || meta.version) parts.push(meta.versionLabel || meta.version)
  return parts.join(' · ')
}

function dataStatusTitle(spec) {
  const sources = spec?.dataStatus?.sources
  if (!Array.isArray(sources) || !sources.length) return ''
  return '来源：' + sources.map(source => `${source.name}${source.latency ? `（${source.latency}）` : ''}`).join(' · ')
}

/** 状态轴/场景可能供给 dataStatus；有的话必须先渲染一个空胶囊给运行时更新。 */
function stateSuppliesDataStatus(spec) {
  const owns = node => !!node && typeof node === 'object' && !Array.isArray(node) && node.dataStatus !== undefined
  for (const axis of Object.values(spec?.state?.axes || {})) {
    if ((axis?.options || []).some(owns)) return true
  }
  return (spec?.state?.scenes || []).some(owns)
}

function renderDataStatus(spec) {
  const text = dataStatusText(spec)
  const title = dataStatusTitle(spec)
  if (!text && !stateSuppliesDataStatus(spec)) return ''
  return `<span class="data-status" id="data-status"${text ? '' : ' hidden'}${title ? ` title="${escapeHtml(title)}"` : ''}>${escapeHtml(text)}</span>`
}

function renderFooter(spec, stats = {}) {
  return `<footer class="screen-footer">${renderDataStatus(spec)}<span id="footer-left">${escapeHtml(footerText(spec, stats))}</span>`
    + `<span id="footer-right">${escapeHtml(footerRightText(spec))}</span></footer>`
}

/** 行点击详情抽屉的壳；内容由 runtime 按表格行数据填充。 */
function renderDrawer() {
  return `<div class="screen-drawer" id="screen-drawer" hidden>`
    + '<div class="drawer-mask" data-drawer-close></div>'
    + '<aside class="drawer-panel" role="dialog" aria-modal="true" aria-labelledby="drawer-title">'
    + '<header class="drawer-head"><h2 id="drawer-title">详情</h2>'
    + '<button type="button" class="drawer-close" data-drawer-close aria-label="关闭">&#215;</button></header>'
    + '<div class="drawer-body" id="drawer-body"></div>'
    + '</aside></div>'
}

/** 显式 hero 组件优先；否则取面积最大的有标题面板作为视觉锚点，启用角标呼吸。 */
function pickHeroId(resolved) {
  let best = null
  for (const { node, rect } of resolved || []) {
    if (!node || node.hidden) continue
    if (node.type === 'hero' && node.id) return node.id
    const area = (rect.w || 0) * (rect.h || 0)
    if (!best || area > best.area) best = { id: node.id, area }
  }
  return best ? best.id : null
}

/** 环绕连接线：用与舞台同坐标系的 SVG，线在面板下方 */
function renderOrbitLinks(connectors, stage = STAGE) {
  if (!Array.isArray(connectors) || !connectors.length) return ''
  const lines = connectors
    .map(([x1, y1, x2, y2]) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"></line>`)
    .join('')
  return `<svg class="orbit-links" id="orbit-links" viewBox="0 0 ${stage.width} ${stage.height}" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>`
}

function stageNotes(validation, resolved) {
  for (const note of resolved?.notes || []) {
    if (!validation.warnings.includes(note)) validation.warnings.push(note)
  }
}

/** stage 底图组件的 id：图片/视频底图需要自动铺满（bleed） */
function stageBaseIdOf(doc) {
  return doc?.layout?.type === 'stage' ? (doc.layout.base?.id || null) : null
}

/** 主视觉浮层：地图底图之外的 globe / hero，也按安全区收边 */
function isStageHero(node) {
  return !!node && (node.type === 'globe' || node.type === 'hero')
}

/** 浮层子树里是否含主视觉；含主视觉的浮层不参与安全区扣减 */
function containsStageHero(item) {
  return flattenWidgets(item).some(isStageHero)
}

function collectOverlayRects(node, out = []) {
  if (!node || typeof node !== 'object') return out
  if (node.rect && Number.isFinite(Number(node.rect.w))) {
    out.push({
      x: Number(node.rect.x),
      y: Number(node.rect.y),
      w: Number(node.rect.w),
      h: Number(node.rect.h),
    })
  }
  for (const key of ['children', 'overlay', 'top', 'left', 'right', 'bottom', 'ring']) {
    const list = node[key]
    if (Array.isArray(list)) list.forEach(child => collectOverlayRects(child, out))
  }
  return out
}

function safeLength(value, total) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim().endsWith('%')) {
    return (Number.parseFloat(value) / 100) * total
  }
  return Number(value)
}

/**
 * stage 安全区：侧栏和上下横带占掉的区域不再给地图/主视觉使用。
 * 静态渲染和 stateful 多页面渲染共用这一份计算，避免两条路径行为不一致。
 */
export function stageSafeRect(doc, resolved) {
  if (doc?.layout?.type === 'cockpit') doc = applyLayoutProfile(doc)
  if (doc?.layout?.type !== 'stage' || !Array.isArray(doc.layout.overlay)) return null
  const stage = resolveStage(doc)
  const body = frameForDoc(doc, null, stage).body
  const overlays = []
  for (const item of doc.layout.overlay) {
    if (!item || containsStageHero(item)) continue
    collectOverlayRects(item, overlays)
  }
  let left = body.x
  let right = body.x + body.w
  let top = body.y
  let bottom = body.y + body.h
  const centerX = body.x + body.w / 2
  const unionHeight = (rects) => {
    const spans = rects.map(r => [r.y, r.y + r.h]).sort((a, b) => a[0] - b[0])
    let total = 0
    let cur = null
    for (const [a, b] of spans) {
      if (!cur) { cur = [a, b]; continue }
      if (a <= cur[1]) cur[1] = Math.max(cur[1], b)
      else { total += cur[1] - cur[0]; cur = [a, b] }
    }
    if (cur) total += cur[1] - cur[0]
    return total
  }
  // 1) 侧栏列：多个浮层同 x/同宽纵向堆叠（总高度覆盖 ≥38% 内容区）时保留整列
  const clusters = []
  for (const r of overlays) {
    const onLeft = r.x + r.w <= centerX - body.w * 0.08
    const onRight = r.x >= centerX + body.w * 0.08
    if (!onLeft && !onRight) continue
    const side = onLeft ? 'left' : 'right'
    let cluster = clusters.find(c => c.side === side && Math.abs(c.x - r.x) <= 36 && Math.abs(c.w - r.w) <= 80)
    if (!cluster) {
      cluster = { side, x: r.x, w: r.w, rects: [] }
      clusters.push(cluster)
    }
    cluster.rects.push(r)
  }
  for (const cluster of clusters) {
    if (unionHeight(cluster.rects) < body.h * 0.38) continue
    if (cluster.side === 'left') left = Math.max(left, Math.max(...cluster.rects.map(r => r.x + r.w)))
    else right = Math.min(right, Math.min(...cluster.rects.map(r => r.x)))
  }
  // 2) 顶部/底部横带：多个浮层形成连续的一行（并集宽度 ≥30% 且连续度 ≥50%、横跨中线）时保留横带；
  //    左右下角各有一个浮层但中间断开时，不应误判成整条底部横带而把地图压小
  const unionWidth = (rects) => {
    const spans = rects.map(r => [r.x, r.x + r.w]).sort((a, b) => a[0] - b[0])
    let total = 0
    let cur = null
    for (const [a, b] of spans) {
      if (!cur) { cur = [a, b]; continue }
      if (a <= cur[1]) cur[1] = Math.max(cur[1], b)
      else { total += cur[1] - cur[0]; cur = [a, b] }
    }
    if (cur) total += cur[1] - cur[0]
    return total
  }
  const bandRow = (rects) => {
    if (!rects.length) return false
    const minX = Math.min(...rects.map(r => r.x))
    const maxX = Math.max(...rects.map(r => r.x + r.w))
    const covered = unionWidth(rects)
    const span = maxX - minX
    return span > 0 && covered >= body.w * 0.3 && minX < centerX && maxX > centerX && covered / span >= 0.5
  }
  // 只把位于中央区（中线 ±35% 内容区）且矮条状的模块（KPI/快捷导航等，高度 ≤32%）当横带，
  // 避免左右侧栏的面板误入顶部/底部横带而把地图压小
  const inCenterBand = (r) => {
    const cx = r.x + r.w / 2
    return cx >= centerX - body.w * 0.35 && cx <= centerX + body.w * 0.35 && r.h <= body.h * 0.32
  }
  const topRects = overlays.filter(r => inCenterBand(r) && r.y + r.h <= body.y + body.h * 0.32 && r.y < body.y + body.h * 0.2)
  if (bandRow(topRects)) top = Math.max(top, Math.max(...topRects.map(r => r.y + r.h)))
  const bottomRects = overlays.filter(r => inCenterBand(r) && r.y >= body.y + body.h * 0.68)
  if (bandRow(bottomRects)) bottom = Math.min(bottom, Math.min(...bottomRects.map(r => r.y)))
  if (right - left < 120 || bottom - top < 120) return null
  return {
    x: left + 8,
    y: top + 8,
    w: Math.max(120, right - left - 16),
    h: Math.max(120, bottom - top - 16),
  }
}

function fitRectInto(rect, safe) {
  const inside = rect.x >= safe.x - 0.5 && rect.y >= safe.y - 0.5
    && rect.x + rect.w <= safe.x + safe.w + 0.5 && rect.y + rect.h <= safe.y + safe.h + 0.5
  if (inside) return rect
  const scale = Math.min(1, safe.w / rect.w, safe.h / rect.h)
  const w = rect.w * scale
  const h = rect.h * scale
  let x = rect.x + (rect.w - w) / 2
  let y = rect.y + (rect.h - h) / 2
  x = Math.max(safe.x, Math.min(x, safe.x + safe.w - w))
  y = Math.max(safe.y, Math.min(y, safe.y + safe.h - h))
  return { x, y, w, h }
}

/**
 * 把安全区落到具体节点上：
 * - map 底图 → safeRect，ECharts 用它决定 layoutCenter/layoutSize
 * - globe / hero 浮层 → 收进安全区，避免被侧栏或底部横带盖住
 */
export function applyStageSafeArea(doc, resolved) {
  if (!doc || doc.layout?.type !== 'stage' || !Array.isArray(resolved)) return
  if (doc.layout.safeArea === false) return
  const stage = resolveStage(doc)
  const explicit = doc.layout.safeArea && typeof doc.layout.safeArea === 'object'
    ? {
      x: safeLength(doc.layout.safeArea.x, stage.width),
      y: safeLength(doc.layout.safeArea.y, stage.height),
      w: safeLength(doc.layout.safeArea.w, stage.width),
      h: safeLength(doc.layout.safeArea.h, stage.height),
    }
    : null
  const safe = explicit && [explicit.x, explicit.y, explicit.w, explicit.h].every(Number.isFinite) && explicit.w > 0 && explicit.h > 0
    ? explicit
    : stageSafeRect(doc, resolved)
  if (!safe) return
  const base = doc.layout.base
  if (base?.type === 'map') {
    const baseEntry = resolved.find(({ node }) => node.id === base.id)
    const baseNode = baseEntry?.node
    if (baseNode) {
      // ECharts 的 layoutCenter / layoutSize 以地图组件自身盒子为坐标系，
      // safe 是舞台屏幕坐标，必须先换算到组件局部坐标，否则地图会整体下移/偏右。
      const box = baseEntry.rect || { x: 0, y: 0, w: stage.width, h: stage.height }
      baseNode.safeRect = {
        x: safe.x - box.x,
        y: safe.y - box.y,
        w: safe.w,
        h: safe.h,
        boxW: box.w,
        boxH: box.h,
      }
    }
  }
  // 显式 safeArea 只约束地图；自动安全区才顺带收边 globe / hero 浮层
  if (explicit) return
  for (const item of doc.layout.overlay || []) {
    if (!isStageHero(item)) continue
    const entry = resolved.find(({ node }) => node === item || (item.id && node.id === item.id))
    if (entry) entry.rect = fitRectInto(entry.rect, safe)
  }
}

function renderStageBody(doc, options = {}) {
  const theme = resolveDocTheme(doc)
  const stage = resolveStage(doc)
  const resolved = resolveLayout(doc.layout, frameForDoc(doc, null, stage).body, stage)
  applyStageSafeArea(doc, resolved)
  const ctx = {
    theme,
    stateAxes: stateAxesOf(doc),
    charts: [],
    seq: 0,
    allowHtml: !!options.allowHtml,
    motion: doc.motion,
    heroId: pickHeroId(resolved),
    stageBaseId: stageBaseIdOf(doc),
    hudLocation: doc.hud?.location,
    assetMode: options.assetMode,
    tilesEnabled: options.tilesEnabled,
    tileBase: options.assetBase,
    focusFeature: (features, value, explicit, opts) => focusForFeature(features, value, explicit, opts),
    chinaFeatures: () => chinaFeatures(),
    featuresBBox,
    customFeatures: customGeoFeatures,
  }
  const cache = options.cache || null
  const widgets = resolved
    .map(({ node, rect }) => renderWithCache(cache, node, rect, ctx, renderWidget))
    .join('\n')
  return { html: widgets, charts: ctx.charts, resolved, theme, stage, links: renderOrbitLinks(resolved.connectors, stage) }
}

/* ---------------- 状态矩阵辅助 ---------------- */

function jsonClone(value) {
  return JSON.parse(JSON.stringify(value))
}

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b)
}

/** ECharts 配置会以 JSON 内联，函数/undefined 会丢失；先归一化再比较 */
function normalizeChartEntry(entry) {
  const out = { el: entry.el, option: jsonClone(entry.option) }
  if (entry.drill) out.drill = entry.drill
  if (entry.stateAxis) out.stateAxis = entry.stateAxis
  return out
}

/** 生成「base → next」的 setOption 补丁；数组整体替换，删除写成 { p, d: 1 } */
function diffOption(base, next, ops = [], prefix = []) {
  const bothObjects = !!base && !!next
    && typeof base === 'object' && typeof next === 'object'
    && !Array.isArray(base) && !Array.isArray(next)
  if (!bothObjects) {
    if (!deepEqual(base, next)) ops.push({ p: prefix, v: next })
    return ops
  }
  const keys = new Set([...Object.keys(base), ...Object.keys(next)])
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(next, key)) ops.push({ p: [...prefix, key], d: 1 })
    else if (!Object.prototype.hasOwnProperty.call(base, key)) ops.push({ p: [...prefix, key], v: next[key] })
    else diffOption(base[key], next[key], ops, [...prefix, key])
  }
  return ops
}

function diffChartOption(base, next) {
  if (!base || !next || typeof base !== 'object' || typeof next !== 'object') return []
  return diffOption(base, next)
}

function docSummary(doc, footerStats) {
  return {
    title: doc.title,
    subtitle: doc.subtitle,
    hud: doc.hud || {},
    footer: doc.footer || footerText(doc, footerStats),
    footerRight: doc.footerRight || footerRightText(doc),
    breadcrumb: doc.breadcrumb || '',
    dataStatus: doc.dataStatus || null,
  }
}

/**
 * 只发送与基线不同的字段；hud 是逐键合并的，删掉的键要显式写成空串，
 * 否则运行时会保留基线里的旧值。
 */
function diffSummary(base, next) {
  const out = {}
  for (const key of ['title', 'subtitle', 'footer', 'footerRight', 'breadcrumb']) {
    if (!deepEqual(base[key], next[key])) out[key] = next[key] || ''
  }
  // dataStatus 整块覆盖；状态没有口径时写 null，运行时会隐藏胶囊
  if (!deepEqual(base.dataStatus, next.dataStatus)) out.dataStatus = next.dataStatus || null
  if (!deepEqual(base.hud, next.hud)) {
    const hud = { ...next.hud }
    for (const key of Object.keys(base.hud || {})) {
      if (!Object.prototype.hasOwnProperty.call(hud, key)) hud[key] = ''
    }
    out.hud = hud
  }
  return out
}

/* ---------------- HTML ---------------- */

export function renderHtml(spec, options = {}) {
  const timing = timingFrom(options.timing)
  const renderOptions = timing.enabled ? { ...options, timing } : options
  let work = jsonClone(spec)
  applyPacks(work)
  applyBrandKit(work)
  applyImmersion(work)
  work = applyLayoutProfile(work)
  const i18nConfig = normalizeI18nConfig(work)
  if (i18nConfig) injectLocaleAxis(work, i18nConfig)
  const layoutPlan = expandAutoLayout(work, { layoutRecipe: options.layoutRecipe, preferredRecipes: sceneRecipes(work) })
  timing.add('layout-plan')
  assignIds(work)
  timing.add('assign-ids')
  const state = analyzeState(work)
  timing.add('state-analyze')
  const result = state.present && state.axes.length && state.combos.length
    ? renderStatefulHtml(work, renderOptions, state)
    : renderStaticHtml(work, renderOptions)
  if (layoutPlan) result.layoutPlan = layoutPlan
  result.timings = timing.snapshot()
  return result
}

/** 统一入口：内置渲染器（单文件离线 HTML）。 */
export function renderScreen(spec, options = {}) {
  return renderHtml(spec, options)
}

function compressInlineGeo(chinaJson, provinceGeo, threshold) {
  const limit = Number.isFinite(Number(threshold)) ? Number(threshold) : 1500000
  if (!(limit > 0)) return null
  const provincesPart = provinceGeo
    ? `,"provinces":${JSON.stringify(provinceGeo).replace(/</g, '\\u003c')}`
    : ''
  const raw = `{"china":${chinaJson}${provincesPart}}`
  if (raw.length < limit) return null
  const gz = gzipSync(Buffer.from(raw, 'utf8'), { level: 9 })
  return {
    enc: 'gzip+b64',
    bytes: Buffer.byteLength(raw),
    data: gz.toString('base64'),
  }
}

function geoLoaderScript(callExpression) {
  return `<script>
(function () {
  var boot = function () { ${callExpression} };
  var gz = window.__SCREEN_GEO_GZ__;
  if (!gz || !gz.data) { boot(); return; }
  if (typeof DecompressionStream === 'undefined' || typeof atob === 'undefined' || typeof Blob === 'undefined' || typeof Response === 'undefined') {
    console.error('[screen-gen] 当前浏览器不支持 DecompressionStream，无法加载压缩的地图资源');
    boot();
    return;
  }
  try {
    var bin = atob(gz.data);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text().then(function (text) {
      var geo = JSON.parse(text);
      window.__CHINA_GEO__ = geo.china;
      if (geo.provinces) {
        window.__GEO_PROVINCES__ = window.__GEO_PROVINCES__ || {};
        for (var key in geo.provinces) window.__GEO_PROVINCES__[key] = geo.provinces[key];
      }
      window.__SCREEN_GEO__ = { loaded: true, bytes: gz.bytes || 0 };
      boot();
    }, function (err) {
      console.error('[screen-gen] 地图资源解压失败', err);
      boot();
    });
  } catch (err) {
    console.error('[screen-gen] 地图资源解码失败', err);
    boot();
  }
})();
</script>`
}

function atmosphereOf(doc) {
  const a = doc?.atmosphere
  if (!a || typeof a !== 'object' || !['beam', 'vignette', 'grid', 'aurora', 'editorial'].includes(a.preset)) return null
  const intensity = Number.isFinite(Number(a.intensity)) ? Math.max(0, Math.min(2, Number(a.intensity))) : 0.85
  return { preset: a.preset, intensity }
}

function atmosphereAttrs(doc) {
  const atmo = atmosphereOf(doc)
  return atmo ? ` data-atmosphere="${atmo.preset}" style="--atmo-intensity:${atmo.intensity}"` : ''
}

function renderStaticHtml(spec, options = {}) {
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
    timing = null,
    specPatch = null,
    cache = null,
    baseDir = null,
    tilesEnabled = false,
    geoCompressThreshold = 1500000,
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
  // --patch 在 --data 之后、校验之前应用：补丁可以修复结构错误
  let patchErrors = []
  if (specPatch) {
    const patched = applySpecPatch(prepared.doc, specPatch)
    prepared.doc = patched.doc
    patchErrors = patched.errors
  }
  timing?.add('prepare')
  if (patchErrors.length) {
    const err = new Error(`spec 补丁失败：\n- ${patchErrors.join('\n- ')}`)
    err.code = 'E_PATCH'
    throw err
  }
  const staticI18n = normalizeI18nConfig(prepared.doc)
  if (staticI18n) resolveI18nDoc(prepared.doc, staticI18n, staticI18n.defaultLocale)
  const validation = validateSpec(prepared.doc, { resolve: false })
  if (prepared.errors.length) {
    validation.errors.unshift(...prepared.errors)
    validation.bindingErrors = prepared.errors
  }
  if (prepared.warnings.length) validation.warnings.unshift(...prepared.warnings)
  timing?.add('validate')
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
  timing?.add('demo')

  // 演示数据只补空值；再应用一次补丁保证 --patch 优先级最高（第二次忽略已删除字段）
  if (specPatch) {
    const patched = applySpecPatch(mergeResult.doc, specPatch, { ignoreUnsetMissing: true })
    mergeResult.doc = patched.doc
    if (patched.errors.length) {
      const err = new Error(`spec 补丁失败：\n- ${patched.errors.join('\n- ')}`)
      err.code = 'E_PATCH'
      throw err
    }
    timing?.add('patch')
  }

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

  timing?.add('audit')
  // 本地图片/视频：改写成 assets/media 引用，实际文件由 CLI 落盘
  const media = resolveMediaAssets(mergeResult.doc, { baseDir, assetMode, assetBase })
  if (media.warnings.length) validation.warnings.push(...media.warnings)
  const tileSources = applyTileBasemaps(mergeResult.doc, {
    tilesEnabled,
    baseDir,
    warnings: validation.warnings,
  })
  const { html: widgetsHtml, charts, resolved, theme, stage, links: orbitLinks } = renderStageBody(mergeResult.doc, {
    allowHtml,
    cache,
    assetMode,
    assetBase,
    tilesEnabled,
  })
  const rectIssues = checkRects(resolved, { spec: mergeResult.doc })
  stageNotes(validation, resolved)
  timing?.add('render')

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
      const code = inlineScript('echarts.min.js')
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

  const hasThree = widgetList.some(w => w.type === 'map' && w.engine === 'three')
  const threeTag = threeScripts(hasThree, assetMode, assetBase, externalAssets, inlineScript)

  // 内联/CDN 模式地图数据仍内联；shared 模式走 assets/china.js，避免每个屏幕各存一份
  const autoProvinces = hasMap ? collectAutoProvinces(mergeResult.doc, []) : []
  let provinceGeo = null
  let geoTag = ''
  let geoCompressed = false
  if (hasMap) {
    if (assetMode === 'shared') {
      geoTag = `<script src="${assetBase}/china.js"></script>`
      externalAssets.push({
        path: 'assets/china.js',
        content: `window.__CHINA_GEO__=${inlineScript('china.json')};`,
      })
      for (const province of autoProvinces) {
        const entry = provinceEntry(province)
        const json = inlineScript(`provinces/${entry.adcode}.json`)
        geoTag += `<script src="${assetBase}/province-${entry.adcode}.js"></script>`
        externalAssets.push({
          path: `assets/province-${entry.adcode}.js`,
          content: `window.__GEO_PROVINCES__=window.__GEO_PROVINCES__||{};`
            + `window.__GEO_PROVINCES__[${JSON.stringify(entry.adcode)}]=${json};`,
        })
      }
    }
    else {
      const chinaJson = inlineScript('china.json')
      if (autoProvinces.length) {
        provinceGeo = {}
        for (const province of autoProvinces) {
          const entry = provinceEntry(province)
          provinceGeo[entry.adcode] = provinceGeoJson(province)
        }
      }
      const compressed = !hasThree ? compressInlineGeo(chinaJson, provinceGeo, geoCompressThreshold) : null
      if (compressed) {
        geoTag = `<script>window.__SCREEN_GEO_GZ__=${safeJson(compressed)};</script>`
        geoCompressed = true
      }
      else {
        let inline = `window.__CHINA_GEO__=${chinaJson};`
        if (provinceGeo) inline += `window.__GEO_PROVINCES__=${JSON.stringify(provinceGeo).replace(/</g, '\\u003c')};`
        geoTag = `<script>${inline}</script>`
      }
    }
  }
  const customKeys = customGeoKeys(widgetList)
  if (customKeys.length) {
    // 有 ECharts 时沿用 __GEO_CUSTOM__；纯 three 页面改用独立全局，避免触发 registerMap
    geoTag += charts.length || !hasThree ? customGeoTag(customKeys) : threeCustomGeoTag(customKeys)
  }

  // shared 模式要允许加载同目录脚本（file:// 下 'self' 可能不匹配，补 file:）
  const scriptSrc = assetMode === 'cdn'
    ? `'unsafe-inline' ${ECHARTS_CDN}`
    : assetMode === 'shared' ? `'self' file: 'unsafe-inline'` : `'unsafe-inline'`

  const chartsTag = `<script>window.__SCREEN_CHARTS__=${safeJson(charts)};</script>`
  const staticDirector = resolveDirector(mergeResult.doc, null)
  const directorTag = staticDirector ? `<script>window.__SCREEN_DIRECTOR__=${safeJson(staticDirector)};</script>` : ''
  const stageTag = `<script>window.__SCREEN_STAGE__=${safeJson({ width: stage.width, height: stage.height, outputWidth: stage.outputWidth, outputHeight: stage.outputHeight, scale: stage.scale })};</script>`
  const fxTag = `<script>window.__SCREEN_FX__=${safeJson(fxConfig(theme.fx))};</script>`
  // client live 模式需要同源 fetch；普通离线产物保持 connect-src 'none'
  const clientLive = spec.live?.mode === 'client'
  const connectSrc = clientLive ? "'self'" : "'none'"
  timing?.add('assets')

  const extraCss = extraScreenCss([mergeResult.doc])
  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<meta name="generator" content="screen-gen"/>
${fontLicenseMeta(spec.fonts)}<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data: file: blob: https: http:; style-src 'unsafe-inline'; script-src ${scriptSrc}; font-src data:; connect-src ${connectSrc}"/>
<title>${escapeHtml(mergeResult.doc.title || '数据大屏')}</title>
<style>
${fontFacesCss(spec.fonts, { baseDir: baseDir || process.cwd() })}:root{${themeCssVars(theme)}${stageCssVars(stage)}${brandKitCssVars(spec.brandKit)}}
${tokensCssFor(SCREEN_CSS, extraCss)}${SCREEN_CSS}${extraCss}
</style>
</head>
<body data-theme="${theme.id}" data-mode="${theme.mode}">
<div id="viewport"><div id="stage" role="region" aria-label="${escapeHtml(mergeResult.doc.title || '数据大屏')}"${stageTitleAttr(mergeResult.doc)} data-fx="${theme.fx}" data-material="${themeMaterial(theme)}" data-art="${escapeHtml(theme.art?.art || 'tech')}" data-chart-skin="${escapeHtml(theme.chartSkin || 'tech')}" data-layout="${escapeHtml(mergeResult.doc.layout?.type || 'col')}" data-chrome="${theme.chrome || 'classic'}" data-panel-frame="${escapeHtml(theme.panelFrame || 'glass')}" data-map-skin="${escapeHtml(theme.mapSkin || 'neon')}"${stageNavClass(mergeResult.doc, null)}${atmosphereAttrs(mergeResult.doc)}>
${renderHeader(mergeResult.doc)}
<div class="header-band"></div>
${renderShell(mergeResult.doc, null)}
<div class="stage-fx" aria-hidden="true"><i class="fx-orb a"></i><i class="fx-orb b"></i></div><i class="stage-grain" aria-hidden="true"></i>
<div class="stage-frame" aria-hidden="true"><i class="corner tl"></i><i class="corner tr"></i><i class="corner bl"></i><i class="corner br"></i><i class="rail l"></i><i class="rail r"></i></div>
${orbitLinks}
${widgetsHtml}
${stageHasBottomNav(mergeResult.doc, null) ? '' : renderFooter(mergeResult.doc, footerStats)}
${renderDrawer()}
</div></div>
${threeTag}${echartsTag}
${geoTag}
${chartsTag}
${directorTag}
${stageTag}
${fxTag}
${geoCompressed
    ? `<script>${runtimeFn(!!staticDirector, false)}</script>${geoLoaderScript('bootScreen();')}`
    : `<script>${runtimeFn(!!staticDirector, false)}
;bootScreen();</script>`}
${interactionTag(spec)}${clientLive ? clientLiveTag(spec) : ''}
</body>
</html>
`

  timing?.add('assemble')
  assertThreeBudget(html, hasThree, assetMode)

  return {
    html,
    doc: mergeResult.doc,
    charts,
    theme,
    stage,
    validation,
    rectIssues,
    extraCss,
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
    hasThree,
    provinceGeo,
    externalAssets,
    tileSources,
    mediaAssets: media.assets,
    mediaMissing: media.missing,
    licenseMissing: media.licenseMissing || [],
  }
}

/**
 * 有 state 的大屏：构建期把所有轴组合都渲染成组件 HTML + 图表补丁，
 * 运行时只按状态键替换变化的组件并 setOption。
 */
function renderStatefulHtml(spec, options, state) {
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
    timing = null,
    specPatch = null,
    cache = null,
    baseDir = null,
    tilesEnabled = false,
    geoCompressThreshold = 1500000,
  } = options

  if (state.errors.length && !force) {
    const err = new Error(`state 校验失败：\n- ${state.errors.join('\n- ')}`)
    err.code = 'E_STATE'
    err.validation = { errors: state.errors, warnings: state.warnings, infos: [] }
    throw err
  }

  const { defaultKey } = orderedCombos(state)
  const built = buildStateDocs(spec, state, data, { demo: demo && !requireData, specPatch })
  const base = built[0]

  // G4：逐状态处理瓦片底图；同一目录只登记一次
  const tileSources = []
  const tileSourceSeen = new Set()
  const tileWarnings = new Set()
  for (const item of built) {
    const lines = []
    const sources = applyTileBasemaps(item.doc, { tilesEnabled, baseDir, warnings: lines })
    for (const line of lines) tileWarnings.add(line)
    for (const source of sources) {
      if (tileSourceSeen.has(source.from)) continue
      tileSourceSeen.add(source.from)
      tileSources.push(source)
    }
  }
  timing?.add('state-expand')

  // 本地媒体：每个状态 doc 都要改写，同一文件只登记一次
  const mediaAssets = []
  const mediaSeen = new Set()
  const mediaWarnings = new Set()
  const mediaMissing = []
  const licenseMissing = new Set()
  for (const item of built) {
    const media = resolveMediaAssets(item.doc, { baseDir, assetMode, assetBase })
    for (const line of media.warnings) mediaWarnings.add(line)
    for (const missing of media.missing) mediaMissing.push(missing)
    for (const value of media.licenseMissing || []) licenseMissing.add(value)
    for (const asset of media.assets) {
      if (mediaSeen.has(asset.path)) continue
      mediaSeen.add(asset.path)
      mediaAssets.push(asset)
    }
  }

  // 页脚、审计、绑定统计都按默认状态计算
  const totalWidgets = flattenWidgets(base.doc.layout).length
  const boundIds = new Set(base.prepared.bound.map(w => w.id).filter(Boolean))
  const patchedIds = new Set(base.patch.appliedIds)
  const sourcedIds = new Set([...boundIds, ...patchedIds])
  const footerStats = {
    hasData: patchedIds.size > 0 || requireData,
    applied: requireData ? totalWidgets : sourcedIds.size,
    total: totalWidgets,
    demo: requireData ? false : demo,
    strict: requireData,
    bound: boundIds.size,
  }

  if (requireData) {
    // 组件可能只在部分状态可见；逐个状态检查，按 id 合并
    const missingById = new Map()
    for (const item of built) {
      for (const widget of findMissingData(item.doc)) {
        if (!missingById.has(widget.id)) missingById.set(widget.id, widget)
      }
    }
    const missing = [...missingById.values()]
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
    let auditBase = applyWidgetPatches(jsonClone(base.prepared.doc), data).doc
    if (specPatch) auditBase = applySpecPatch(auditBase, specPatch).doc
    const presetDataIds = new Set(flattenWidgets(auditBase.layout).filter(hasWidgetData).map(w => w.id))
    const allow = [...auditAllow, ...(base.prepared.derived?.numbers || [])]
    audit = auditDoc(auditBase, auditSource, { allow, only: presetDataIds })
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

  const errors = []
  const warnings = [...state.warnings, ...tileWarnings, ...mediaWarnings]
  const infos = []
  const bindingErrors = []
  const seenErrors = new Set()
  const seenWarnings = new Set(warnings)
  const seenInfos = new Set()
  const add = (list, seen, value) => {
    if (seen.has(value)) return
    seen.add(value)
    list.push(value)
  }

  const widgetIds = flattenWidgets(base.doc.layout).map(w => w.id)
  const pool = []
  const poolIndex = new Map()
  const indexOfHtml = html => {
    let idx = poolIndex.get(html)
    if (idx === undefined) {
      idx = pool.length
      pool.push(html)
      poolIndex.set(html, idx)
    }
    return idx
  }

  const baseWidgets = {}
  const baseTheme = resolveDocTheme(base.doc)
  const baseStage = resolveStage(base.doc)
  const baseSummary = docSummary(base.doc, footerStats)
  const states = {}
  const stateCharts = new Map()
  const chartOrder = []
  const baseChartOption = {}
  const chartDrill = {}
  const chartStateAxis = {}
  const seenCharts = new Set()
  const rectIssues = []
  const seenRectIssues = new Set()
  let baseValidation = null
  let baseStateIds = null
  let baseConnectors = []
  let baseThree = {}

  for (const item of built) {
    // checkState 已单独做过，这里只校验这一份具体 doc；axisByName 供 hero.tabs 校验轴
    const validation = validateSpec(item.doc, { resolve: false, checkState: false, axisByName: state.axisByName })
    if (!baseValidation) baseValidation = validation
    // 绑定失败的组件已经报过 E_BINDING，不再补「将使用演示数据」之类的提示
    const failedLabels = new Set(
      item.prepared.errors.map(line => line.slice(0, line.indexOf(':'))).filter(Boolean),
    )
    const relevant = line => !failedLabels.has(line.slice(0, line.indexOf(':')))
    for (const line of item.prepared.errors) add(bindingErrors, seenErrors, line)
    for (const line of item.patchErrors) add(errors, seenErrors, line)
    for (const line of validation.errors.filter(relevant)) add(errors, seenErrors, line)
    for (const line of validation.warnings.filter(relevant)) add(warnings, seenWarnings, line)
    for (const line of validation.infos) add(infos, seenInfos, line)

    let resolved = null
    try {
      resolved = resolveLayout(item.doc.layout, frameForDoc(item.doc, null, baseStage).body, baseStage)
      applyStageSafeArea(item.doc, resolved)
      for (const note of resolved.notes || []) add(warnings, seenWarnings, note)
      for (const issue of checkRects(resolved, { spec: item.doc })) {
        const key = `${issue.id}:${issue.type}:${issue.level}:${issue.message}`
        if (seenRectIssues.has(key)) continue
        seenRectIssues.add(key)
        rectIssues.push(issue)
      }
    }
    catch (e) {
      add(errors, seenErrors, `布局求解失败：${e.message}`)
    }
    const connectors = (resolved && resolved.connectors) || []
    if (item.key === defaultKey) baseConnectors = connectors

    let theme = baseTheme
    try {
      theme = resolveDocTheme(item.doc)
    }
    catch {
      // 主题错误已在 analyzeState / validateSpec 报过，--force 时退回基线主题
    }

    const nodeById = new Map()
    const rectById = new Map()
    for (const { node, rect } of resolved || []) {
      nodeById.set(node.id, node)
      rectById.set(node.id, rect)
    }
    // 状态可以整块换布局：组件集合与顺序按当前 doc 计算，不能沿用主布局的 id 列表
    const stateIds = resolved ? resolved.map(({ node }) => node.id) : widgetIds
    if (!baseStateIds) baseStateIds = stateIds
    const ctx = {
      theme,
      stateAxes: stateAxesOf(item.doc),
      charts: [],
      threeMaps: [],
      seq: 0,
      allowHtml,
      motion: item.doc.motion,
      heroId: pickHeroId(resolved),
      stageBaseId: stageBaseIdOf(item.doc),
      assetMode,
      tilesEnabled,
      tileBase: assetBase,
      axisByName: state.axisByName,
      stateValues: item.values,
      stateFocus: stateFocus(state, item.values),
      focusFor: (value, explicit) => focusForRegion(chinaFeatures(), value, explicit),
      focusFeature: (features, value, explicit, options) => focusForFeature(features, value, explicit, options),
      chinaFeatures: () => chinaFeatures(),
      featuresBBox,
      customFeatures: customGeoFeatures,
      provinceFeatures,
      hasProvinceGeo,
      mapNameFor,
      fullCityName,
      isCityOf,
      childDrillOf: axisName => (state.drillAxes || []).find(a => a.parent === axisName) || null,
      hudLocation: item.doc.hud?.location,
    }
    const htmlById = {}
    for (const id of stateIds) {
      const node = nodeById.get(id)
      const rect = rectById.get(id)
      htmlById[id] = node && rect ? renderWithCache(cache, node, rect, ctx, renderWidget) : ''
    }

    const widgets = {}
    for (const id of stateIds) {
      widgets[id] = indexOfHtml(htmlById[id])
      if (item.key === defaultKey) baseWidgets[id] = widgets[id]
    }
    // 布局是否与默认状态一致按「解析后的组件顺序」判断：
    // 命名网格的遍历顺序可能与声明顺序不同，不能直接拿 widgetIds 比
    const layoutDiffers = stateIds.length !== baseStateIds.length
      || stateIds.some((id, i) => id !== baseStateIds[i])
    const changed = {}
    if (!layoutDiffers) {
      for (const id of stateIds) {
        if (widgets[id] !== baseWidgets[id]) changed[id] = widgets[id]
      }
    }

    const charts = new Map()
    for (const entry of ctx.charts) {
      const normalized = normalizeChartEntry(entry)
      charts.set(normalized.el, normalized)
      if (!seenCharts.has(normalized.el)) {
        seenCharts.add(normalized.el)
        chartOrder.push(normalized.el)
        baseChartOption[normalized.el] = normalized.option
        if (normalized.drill) chartDrill[normalized.el] = normalized.drill
        if (normalized.stateAxis) chartStateAxis[normalized.el] = normalized.stateAxis
      }
    }
    stateCharts.set(item.key, charts)

    const threeData = {}
    for (const entry of ctx.threeMaps || []) threeData[entry.el] = entry.data
    const hasThreeData = Object.keys(threeData).length > 0
    if (item.key === defaultKey) baseThree = threeData

    const stateEntry = {}
    if (hasThreeData) stateEntry.three = threeData
    const docDiff = diffSummary(baseSummary, docSummary(item.doc, footerStats))
    if (Object.keys(docDiff).length) stateEntry.doc = docDiff
    if (!deepEqual(theme, baseTheme)) {
      stateEntry.theme = {
        vars: themeCssVars(theme),
        id: theme.id,
        mode: theme.mode,
        light: theme.mode === 'light',
        fx: theme.fx,
        chrome: theme.chrome,
      }
    }
    // 整块换布局时组件集合不同，运行时按 ids 重建整块容器，不能走逐组件 diff
    if (layoutDiffers) {
      stateEntry.ids = stateIds
      stateEntry.widgets = widgets
    }
    else if (Object.keys(changed).length) stateEntry.widgets = changed
    // 环绕连接线跟布局走：只发与基线不同的那份，运行时按状态重画
    if (!deepEqual(connectors, baseConnectors)) stateEntry.connectors = connectors
    states[item.key] = stateEntry
  }

  // 图表补丁要在所有状态都跑完后算：某个图只在非默认状态出现时，基线取自它第一次出现的那份
  for (const item of built) {
    const ops = {}
    for (const [el, entry] of stateCharts.get(item.key) || []) {
      const list = diffChartOption(baseChartOption[el], entry.option)
      if (list.length) ops[el] = list
    }
    if (Object.keys(ops).length) states[item.key].charts = ops
  }
  // 大状态屏：平台/周期等维度相同的图表补丁会跨省份状态重复，抽成共享池避免 payload 线性膨胀
  let chartPool = null
  if (Object.keys(states).length > 32) {
    const poolOps = []
    const poolIndex = new Map()
    for (const key of Object.keys(states)) {
      const charts = states[key].charts
      if (!charts) continue
      for (const el of Object.keys(charts)) {
        const ops = charts[el]
        if (!Array.isArray(ops)) continue
        const sig = JSON.stringify(ops)
        let idx = poolIndex.get(sig)
        if (idx === undefined) {
          idx = poolOps.length
          poolOps.push(ops)
          poolIndex.set(sig, idx)
        }
        charts[el] = `@${idx}`
      }
    }
    if (poolOps.length) chartPool = poolOps
  }

  // 大状态屏按需加载：状态条目、图表补丁池与非基线组件池压缩成单个 gzip 块，
  // 首屏只内联默认状态，切到其他状态时由运行时按需解压（>32 状态自动启用，小屏字节不变）
  let lazyState = null
  let payloadStates = states
  let payloadWidgetPool = pool
  let payloadStateKeys = null
  if (Object.keys(states).length > 32) {
    const basePoolIndices = new Set(Object.values(baseWidgets))
    const extraWidgets = {}
    pool.forEach((html, index) => {
      if (!basePoolIndices.has(index)) extraWidgets[index] = html
    })
    const extraStates = {}
    for (const key of Object.keys(states)) {
      if (key !== defaultKey) extraStates[key] = states[key]
    }
    const lazyBlob = { states: extraStates, chartPool: chartPool || null, widgetPool: extraWidgets }
    const raw = JSON.stringify(lazyBlob)
    const gz = gzipSync(Buffer.from(raw, 'utf8'), { level: 9 })
    lazyState = {
      v: 1,
      enc: 'gzip+b64',
      count: Object.keys(states).length,
      bytes: Buffer.byteLength(raw),
      data: gz.toString('base64'),
    }
    payloadStates = { [defaultKey]: states[defaultKey] || {} }
    payloadWidgetPool = pool.map((html, index) => (basePoolIndices.has(index) ? html : null))
    payloadStateKeys = Object.keys(states)
  }
  timing?.add('render-states')
  if (bindingErrors.length) errors.unshift(...bindingErrors)
  if (errors.length && !force) {
    const err = new Error(`spec 校验失败：\n- ${errors.join('\n- ')}`)
    err.code = bindingErrors.length ? 'E_BINDING' : 'E_VALIDATE'
    err.validation = { errors, warnings, infos, bindingErrors }
    throw err
  }

  const chartEntries = chartOrder.map(el => {
    const entry = { el, option: baseChartOption[el] }
    if (chartDrill[el]) entry.drill = chartDrill[el]
    if (chartStateAxis[el]) entry.stateAxis = chartStateAxis[el]
    return entry
  })

  const hasMap = built.some(item => flattenWidgets(item.doc.layout).some(w => w.type === 'map'))
  const externalAssets = []
  const provinceMaps = hasMap ? referencedProvinces(state, built) : []
  const panelConfig = spec.themePanel && spec.themePanel.enabled !== false
    && state.axes.some(axis => axis.name === (spec.themePanel.axis || 'skin'))
    ? {
        axis: spec.themePanel.axis || 'skin',
        shortcut: spec.themePanel.shortcut || 'Shift+T',
        panelId: 'skin-panel',
        backdropId: 'skin-backdrop',
      }
    : null

  const baseI18n = normalizeI18nConfig(base.doc)
  const payload = {
    axes: state.axes.map(axis => ({
      name: axis.name,
      label: axis.label,
      control: axis.control,
      default: axis.default,
      backLabel: axis.backLabel,
      depth: axis.depth || 0,
      parent: axis.parent || null,
      allKey: axis.allKey === undefined ? null : axis.allKey,
      resetDrill: axis.resetDrill !== false,
      appliesTo: axis.appliesTo || null,
      values: axis.options.map(option => option.value),
      labels: Object.fromEntries(axis.options.map(option => [String(option.value), option.label])),
      // 图表点击给的是类目名（label），需要反查到轴取值
      labelToValue: Object.fromEntries(axis.options.map(option => [String(option.label), option.value])),
      fulls: Object.fromEntries(axis.options.filter(option => option.full).map(option => [String(option.full), option.value])),
      optionsByParent: axis.optionsByParent
        ? Object.fromEntries([...axis.optionsByParent.entries()].map(([key, list]) => [key, list.map(option => option.value)]))
        : null,
    })),
    defaults: state.defaults,
    base: defaultKey,
    ...(baseI18n ? { i18n: { axis: baseI18n.axis, locales: baseI18n.locales, default: baseI18n.defaultLocale } } : {}),
    doc: baseSummary,
    theme: {
      vars: themeCssVars(baseTheme),
      id: baseTheme.id,
      mode: baseTheme.mode,
      light: baseTheme.mode === 'light',
      fx: baseTheme.fx,
      chrome: baseTheme.chrome,
    },
    skin: panelConfig,
    fxConfig: fxConfig(baseTheme.fx),
    geo: {
      mode: assetMode === 'shared' ? 'shared' : 'inline',
      assetBase,
      maps: provinceMaps.map(province => provinceEntry(province)?.adcode).filter(Boolean),
    },
    widgetIds,
    widgetPool: payloadWidgetPool,
    baseWidgets,
    baseConnectors,
    states: payloadStates,
    ...(chartPool && !lazyState ? { chartPool } : {}),
    ...(lazyState ? { stateKeys: payloadStateKeys, lazyState } : {}),
    stage: baseStage,
  }
  // 只有真的存在 three 地图时才追加，避免改变普通有状态屏的字节与黄金哈希
  if (Object.keys(baseThree).length) payload.threeBase = baseThree
  const directorPayload = resolveDirector(spec, state, { hasKey: key => Object.prototype.hasOwnProperty.call(states, key) })
  if (directorPayload) payload.director = directorPayload

  // 供工具/测试/Vue 使用完整逻辑状态；HTML 内联仍是按需加载的紧凑 payload
  const fullStateData = lazyState
    ? {
        ...payload,
        widgetPool: pool,
        states,
        ...(chartPool ? { chartPool } : {}),
      }
    : payload
  if (lazyState) {
    delete fullStateData.lazyState
    delete fullStateData.stateKeys
  }

  const widgetsHtml = widgetIds.map(id => pool[baseWidgets[id]]).join('\n')
  const hasConnectors = baseConnectors.length > 0
    || Object.values(states).some(entry => entry.connectors && entry.connectors.length)
  const orbitLinks = hasConnectors ? renderOrbitLinks(baseConnectors, baseStage) : ''
  const themePanelHtml = panelConfig ? renderThemePanel(spec, state, base.doc, baseTheme) : ''
  const headerHtml = renderHeader(base.doc, state, [...(panelConfig ? [panelConfig.axis] : []), ...i18nHiddenAxes(baseI18n)])
  const shellHtml = renderShell(base.doc, state)
  const extraCss = extraScreenCss(built.map(item => item.doc))
  const footerHtml = renderFooter(base.doc, footerStats)

  let echartsTag = ''
  if (chartEntries.length) {
    if (assetMode === 'inline') {
      const code = inlineScript('echarts.min.js')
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
  const hasThree = built.some(item => flattenWidgets(item.doc.layout).some(w => w.type === 'map' && w.engine === 'three'))
  const threeTag = threeScripts(hasThree, assetMode, assetBase, externalAssets, inlineScript)

  let geoTag = ''
  let provinceGeo = null
  let geoCompressed = false
  if (hasMap) {
    const chinaJson = inlineScript('china.json')
    if (assetMode === 'shared') {
      geoTag = `<script src="${assetBase}/china.js"></script>`
      externalAssets.push({ path: 'assets/china.js', content: `window.__CHINA_GEO__=${chinaJson};` })
      for (const province of provinceMaps) {
        const entry = provinceEntry(province)
        const json = inlineScript(`provinces/${entry.adcode}.json`)
        geoTag += `<script src="${assetBase}/province-${entry.adcode}.js"></script>`
        externalAssets.push({
          path: `assets/province-${entry.adcode}.js`,
          content: `window.__GEO_PROVINCES__=window.__GEO_PROVINCES__||{};`
            + `window.__GEO_PROVINCES__[${JSON.stringify(entry.adcode)}]=${json};`,
        })
      }
    }
    else {
      let maps = null
      if (provinceMaps.length) {
        maps = {}
        for (const province of provinceMaps) {
          const entry = provinceEntry(province)
          maps[entry.adcode] = provinceGeoJson(province)
        }
        provinceGeo = maps
      }
      const compressed = !hasThree ? compressInlineGeo(chinaJson, maps, geoCompressThreshold) : null
      if (compressed) {
        geoTag = `<script>window.__SCREEN_GEO_GZ__=${safeJson(compressed)};</script>`
        geoCompressed = true
      }
      else {
        let inline = `window.__CHINA_GEO__=${chinaJson};`
        if (maps) inline += `window.__GEO_PROVINCES__=${JSON.stringify(maps).replace(/</g, '\\u003c')};`
        geoTag = `<script>${inline}</script>`
      }
    }
  }
  const customKeys = customGeoKeys(built.flatMap(item => flattenWidgets(item.doc.layout)))
  if (customKeys.length) {
    geoTag += chartEntries.length || !hasThree ? customGeoTag(customKeys) : threeCustomGeoTag(customKeys)
  }

  const scriptSrc = assetMode === 'cdn'
    ? `'unsafe-inline' ${ECHARTS_CDN}`
    : assetMode === 'shared' ? `'self' file: 'unsafe-inline'` : `'unsafe-inline'`
  const clientLive = spec.live?.mode === 'client'
  const connectSrc = clientLive ? "'self'" : "'none'"

  const chartsTag = `<script>window.__SCREEN_CHARTS__=${safeJson(chartEntries)};</script>`
  const stateTag = `<script>window.__SCREEN_STATE__=${safeJson(payload)};</script>`
  const stageTag = `<script>window.__SCREEN_STAGE__=${safeJson({ width: baseStage.width, height: baseStage.height, outputWidth: baseStage.outputWidth, outputHeight: baseStage.outputHeight, scale: baseStage.scale })};</script>`
  const fxTag = `<script>window.__SCREEN_FX__=${safeJson(fxConfig(baseTheme.fx))};</script>`
  timing?.add('assets')

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<meta name="generator" content="screen-gen"/>
${fontLicenseMeta(spec.fonts)}<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data: file: blob: https: http:; style-src 'unsafe-inline'; script-src ${scriptSrc}; font-src data:; connect-src ${connectSrc}"/>
<title>${escapeHtml(base.doc.title || '数据大屏')}</title>
<style>
${fontFacesCss(spec.fonts, { baseDir: baseDir || process.cwd() })}:root{${themeCssVars(baseTheme)}${stageCssVars(baseStage)}${brandKitCssVars(spec.brandKit)}}
${tokensCssFor(SCREEN_CSS, extraCss)}${SCREEN_CSS}${extraCss}
</style>
</head>
<body data-theme="${baseTheme.id}" data-mode="${baseTheme.mode}">
<div id="viewport"><div id="stage" role="region" aria-label="${escapeHtml(base.doc.title || '数据大屏')}"${stageTitleAttr(base.doc)} data-fx="${baseTheme.fx}" data-material="${themeMaterial(baseTheme)}" data-art="${escapeHtml(baseTheme.art?.art || 'tech')}" data-chart-skin="${escapeHtml(baseTheme.chartSkin || 'tech')}" data-layout="${escapeHtml(base.doc.layout?.type || 'col')}" data-chrome="${baseTheme.chrome || 'classic'}"${stageNavClass(base.doc, state)}${atmosphereAttrs(base.doc)}>
${headerHtml}
<div class="header-band"></div>
${shellHtml}
<div class="stage-fx" aria-hidden="true"><i class="fx-orb a"></i><i class="fx-orb b"></i></div><i class="stage-grain" aria-hidden="true"></i>
<div class="stage-frame" aria-hidden="true"><i class="corner tl"></i><i class="corner tr"></i><i class="corner bl"></i><i class="corner br"></i><i class="rail l"></i><i class="rail r"></i></div>
${orbitLinks}
<div class="screen-widgets" id="screen-widgets">
${widgetsHtml}
</div>
${stageHasBottomNav(base.doc, state) ? '' : footerHtml}
${themePanelHtml}
${renderDrawer()}
</div></div>
${threeTag}${echartsTag}
${geoTag}
${chartsTag}
${stateTag}
${stageTag}
${fxTag}
${geoCompressed
    ? `<script>${runtimeFn(!!payload.director, !!payload.lazyState)}</script>${geoLoaderScript('bootScreen({ payload: window.__SCREEN_STATE__, echarts: window.echarts });')}`
    : `<script>${runtimeFn(!!payload.director, !!payload.lazyState)}
;bootScreen({ payload: window.__SCREEN_STATE__, echarts: window.echarts });</script>`}
${interactionTag(spec)}${clientLive ? clientLiveTag(spec) : ''}
</body>
</html>
`

  const validation = {
    errors,
    warnings,
    infos,
    bindingErrors,
    applied: base.prepared.applied,
    resolved: base.doc,
    theme: baseValidation?.theme || { id: baseTheme.id, label: baseTheme.label },
  }

  timing?.add('assemble')
  assertThreeBudget(html, hasThree, assetMode)

  return {
    html,
    doc: base.doc,
    charts: chartEntries,
    theme: baseTheme,
    stage: baseStage,
    validation,
    rectIssues,
    extraCss,
    applied: base.patch.applied,
    totalWidgets,
    footerStats,
    strict: requireData,
    unknownDataIds: [...new Set(built.flatMap(item => item.patch.unknown))],
    unknownDataFields: base.patch.unknownFields,
    forbiddenDataFields: base.patch.forbiddenFields,
    bindings: { applied: base.prepared.applied.length, widgets: boundIds.size },
    derives: base.prepared.derived,
    audit,
    hasMap,
    hasThree,
    externalAssets,
    provinceGeo,
    tileSources,
    mediaAssets,
    mediaMissing,
    licenseMissing: [...licenseMissing],
    stateData: fullStateData,
    headerHtml,
    shellHtml,
    baseWidgetsHtml: widgetsHtml,
    baseConnectors,
    footerHtml,
  }
}

/* ---------------- Vue ---------------- */

export function renderVue(spec, options = {}) {
  const result = renderHtml(spec, options)
  if (result.hasThree) {
    throw new Error('engine "three" 暂不支持 --vue 产物：请用默认 HTML 输出，或先把 engine 改回 echarts')
  }
  if (result.stateData) return renderStatefulVue(result)
  const { doc, charts, theme, hasMap, provinceGeo, stage } = result
  const template = `<template>
  <div id="viewport"><div id="stage" role="region" aria-label="${escapeHtml(doc.title || '数据大屏')}"${stageTitleAttr(doc)} data-fx="${theme.fx}" data-material="${themeMaterial(theme)}" data-art="${escapeHtml(theme.art?.art || 'tech')}" data-chart-skin="${escapeHtml(theme.chartSkin || 'tech')}" data-layout="${escapeHtml(doc.layout?.type || 'col')}" data-chrome="${theme.chrome || 'classic'}"${stageNavClass(doc, null)}>
${renderHeader(doc)}
<div class="header-band"></div>
${renderShell(doc, null)}
<div class="stage-fx" aria-hidden="true"><i class="fx-orb a"></i><i class="fx-orb b"></i></div><i class="stage-grain" aria-hidden="true"></i>
<div class="stage-frame" aria-hidden="true"><i class="corner tl"></i><i class="corner tr"></i><i class="corner bl"></i><i class="corner br"></i><i class="rail l"></i><i class="rail r"></i></div>
${renderStageHtmlOnly(doc, theme, { allowHtml: options.allowHtml })}
${stageHasBottomNav(doc, null) ? '' : renderFooter(doc, result.footerStats)}
${renderDrawer()}
  </div></div>
</template>`

  const chartJson = safeJson(charts)
  const script = `<script setup>
import { onBeforeUnmount, onMounted } from 'vue'
import * as echarts from 'echarts'
${hasMap ? 'import chinaGeo from \'./china.json\'' : ''}

${COUNTUP_FN}
${MAP_TOOLTIP_FN}

const charts = ${chartJson}
const PROVINCE_MAPS = ${safeJson(provinceGeo || {})}
let instances = []
let onResize = null
let clockTimer = null

onMounted(() => {
  window.__SCREEN_ERRORS__ = []
  window.__SCREEN_STAGE__ = ${safeJson({ width: stage.width, height: stage.height, outputWidth: stage.outputWidth, outputHeight: stage.outputHeight, scale: stage.scale })}
  window.__SCREEN_FX__ = ${safeJson(fxConfig(theme.fx))}
${hasMap ? '  echarts.registerMap(\'china\', chinaGeo)' : ''}
  for (const adcode of Object.keys(PROVINCE_MAPS)) {
    try { echarts.registerMap('prov-' + adcode, PROVINCE_MAPS[adcode]) }
    catch (err) { console.error('[screen-gen] 地市地图注册失败', adcode, err) }
  }
  for (const item of charts) {
    try {
      const el = document.getElementById(item.el)
      if (!el) throw new Error('找不到图表容器 ' + item.el)
      // 与 HTML 运行时一致：按 stage.scale 放大像素比，2K/4K 图表不发虚
      const dpr = Math.min(3, Math.max(window.devicePixelRatio || 1, (window.__SCREEN_STAGE__.scale || 1) * (window.devicePixelRatio || 1)))
      const chart = echarts.init(el, null, { renderer: 'canvas', devicePixelRatio: dpr })
      chart.setOption(installMapTooltip(item.option))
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
  const stageEl = document.getElementById('stage')
  onResize = () => {
    if (!stageEl) return
    // 设计尺寸可能不是 1920×1080（stage.design），按实际盒子宽度缩放
    const w = stageEl.offsetWidth || ${stage.width}
    const h = stageEl.offsetHeight || ${stage.height}
    stageEl.style.transform = 'scale(' + Math.min(window.innerWidth / w, window.innerHeight / h) + ')'
  }
  onResize()
  window.addEventListener('resize', onResize)
  animateCounts(stageEl)

  const clock = document.getElementById('clock')
  const dateEl = document.getElementById('hud-date')
  const weekdays = ['日', '一', '二', '三', '四', '五', '六']
  const pad = n => (n < 10 ? '0' + n : String(n))
  const tick = () => {
    const d = new Date()
    if (clock) clock.textContent = pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds())
    if (dateEl) dateEl.textContent = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' 周' + weekdays[d.getDay()]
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
${fontFacesCss(doc.fonts)}:root{${themeCssVars(theme)}${stageCssVars(stage)}${brandKitCssVars(doc.brandKit)}}
${tokensCssFor(SCREEN_CSS, result.extraCss)}${SCREEN_CSS}${result.extraCss || ''}
</style>`

  return { ...result, vue: `${template}\n\n${script}\n\n${style}\n` }
}

/** 有 state 的 Vue 产物：模板放默认状态，运行时接管状态切换 */
function renderStatefulVue(result) {
  const { doc, theme, hasMap, stage } = result
  const template = `<template>
  <div id="viewport"><div id="stage" role="region" aria-label="${escapeHtml(doc.title || '数据大屏')}"${stageTitleAttr(doc)} data-fx="${theme.fx}" data-material="${themeMaterial(theme)}" data-art="${escapeHtml(theme.art?.art || 'tech')}" data-chart-skin="${escapeHtml(theme.chartSkin || 'tech')}" data-layout="${escapeHtml(doc.layout?.type || 'col')}" data-chrome="${theme.chrome || 'classic'}"${stageNavClass(doc, null)}>
${result.headerHtml}
<div class="header-band"></div>
${result.shellHtml || ''}
<div class="stage-fx" aria-hidden="true"><i class="fx-orb a"></i><i class="fx-orb b"></i></div><i class="stage-grain" aria-hidden="true"></i>
<div class="stage-frame" aria-hidden="true"><i class="corner tl"></i><i class="corner tr"></i><i class="corner bl"></i><i class="corner br"></i><i class="rail l"></i><i class="rail r"></i></div>
${renderOrbitLinks(result.baseConnectors, result.stage)}
<div class="screen-widgets" id="screen-widgets">
${result.baseWidgetsHtml}
</div>
${stageHasBottomNav(doc, null) ? '' : result.footerHtml}
${renderDrawer()}
  </div></div>
</template>`

  const script = `<script setup>
import { onBeforeUnmount, onMounted } from 'vue'
import * as echarts from 'echarts'
${hasMap ? 'import chinaGeo from \'./china.json\'' : ''}

const payload = ${safeJson(result.stateData)}
const charts = ${safeJson(result.charts)}
let cleanup = null

${runtimeFn(false, false)}

onMounted(() => {
  window.__SCREEN_ERRORS__ = []
  window.__SCREEN_CHARTS__ = charts
  window.__SCREEN_STAGE__ = ${safeJson({ width: stage.width, height: stage.height, outputWidth: stage.outputWidth, outputHeight: stage.outputHeight, scale: stage.scale })}
  window.__SCREEN_FX__ = ${safeJson(fxConfig(theme.fx))}
${hasMap ? '  window.__CHINA_GEO__ = chinaGeo' : ''}
${result.provinceGeo ? `  window.__GEO_PROVINCES__ = ${safeJson(result.provinceGeo)}` : ''}
  cleanup = bootScreen({ payload, echarts })
})

onBeforeUnmount(() => {
  if (cleanup) cleanup()
  cleanup = null
})
</script>`

  const style = `<style>
${fontFacesCss(doc.fonts)}:root{${themeCssVars(theme)}${stageCssVars(stage)}${brandKitCssVars(doc.brandKit)}}
${tokensCssFor(SCREEN_CSS, result.extraCss)}${SCREEN_CSS}${result.extraCss || ''}
</style>`

  return { ...result, vue: `${template}\n\n${script}\n\n${style}\n` }
}

function renderStageHtmlOnly(doc, theme, options = {}) {
  const stage = resolveStage(doc)
  const resolved = resolveLayout(doc.layout, frameForDoc(doc, null, stage).body, stage)
  const ctx = {
    theme,
    stateAxes: stateAxesOf(doc),
    charts: [],
    seq: 0,
    allowHtml: !!options.allowHtml,
    motion: doc.motion,
    heroId: pickHeroId(resolved),
    stageBaseId: stageBaseIdOf(doc),
    hudLocation: doc.hud?.location,
    customFeatures: customGeoFeatures,
    focusFeature: (features, value, explicit, opts) => focusForFeature(features, value, explicit, opts),
    chinaFeatures: () => chinaFeatures(),
    featuresBBox,
  }
  const links = renderOrbitLinks(resolved.connectors, stage)
  const widgets = resolved.map(({ node, rect }) => renderWidget(node, rect, ctx)).join('\n')
  return links ? `${links}\n${widgets}` : widgets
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
  --patch <file>      spec 补丁（$set / $unset / 数组按 id 合并），优先级最高
  --cdn               ECharts 走 CDN（默认内联，可离线）
  --assets <mode>     inline（默认）/ cdn / shared；shared 把 ECharts 与地图
                      放到 <out>/assets，多个屏幕可共用同一份资源
  --no-demo           不补演示数据（缺数据的组件显示「暂无数据」）
  --require-data      只允许真实数据，缺数据的组件直接报错
  --layout <id>       强制自动布局配方（${RECIPE_IDS.join(' | ')}），用于调试对比
  --split-views       分视图构建：每个「选项带 layout」的视图轴单独产出
                      view-*.html + 入口 index.html，避免状态组合数相乘
  --view-axis <name>  指定分视图使用的 state 轴（默认第一个带 layout 的轴）
  --requirements <file>  需求门禁：需求清单每条 must 必须完全覆盖，否则拒绝渲染
  --audit-source <file>  渲染前核对数字是否来自原始数据，对不上直接失败
  --audit-allow <a,b>    审计时明确允许的派生值
  --allow-html        跳过 custom 组件的 HTML/SVG 净化（仅限可信内容）
  --timing            输出各阶段耗时（--json 时并入 timings）
  --no-cache          关闭增量渲染缓存（默认 .screen-cache）
  --cache-dir <dir>   指定缓存目录
  --watch, -w         监听 spec / data / patch 变更并重渲染
  --json              以 JSON 输出结果（便于智能体解析）
  --vue               额外产出 Screen.vue
  --motion            额外产出动画版 <name>.motion.html（默认 index.motion.html）；
                      自动播放一次、无控制条，?still / reduced-motion 直接到终态
  --reel              额外产出自动巡演版 <name>.reel.html（默认 index.reel.html）；
                      需 spec.director 配置，?still / reduced-motion 自动关闭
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
    patchFile: null,
    assetMode: 'inline',
    demo: true,
    vue: false,
    force: false,
    requireData: false,
    allowHtml: false,
    auditSourceFile: null,
    auditAllow: [],
    requirementsFile: null,
    layoutRecipe: null,
    timing: false,
    noCache: false,
    cacheDir: null,
    watch: false,
    json: false,
    splitViews: false,
    viewAxis: null,
    motion: false,
    reel: false,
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
      case '--patch':
        opts.patchFile = argv[++i]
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
      case '--requirements':
        opts.requirementsFile = argv[++i]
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
      case '--layout': {
        const id = argv[++i]
        if (!RECIPE_IDS.includes(id)) {
          console.error(`--layout 只支持 ${RECIPE_IDS.join(' / ')}，收到 "${id ?? ''}"`)
          process.exit(2)
        }
        opts.layoutRecipe = id
        break
      }
      case '--timing':
        opts.timing = true
        break
      case '--no-cache':
        opts.noCache = true
        break
      case '--cache-dir':
        opts.cacheDir = argv[++i]
        break
      case '--split-views':
        opts.splitViews = true
        break
      case '--view-axis':
        opts.viewAxis = argv[++i]
        break
      case '--watch':
      case '-w':
        opts.watch = true
        break
      case '--json':
        opts.json = true
        break
      case '--vue':
        opts.vue = true
        break
      case '--motion':
        opts.motion = true
        break
      case '--reel':
        opts.reel = true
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
  if (Array.isArray(rest.errors)) rest.errors = structuredErrors(rest.errors)
  return rest
}

function main() {
  const argv = process.argv.slice(2)
  // --watch 交给 watch.mjs：它负责监听与重渲染，标准渲染路径不变
  if (argv.includes('--watch') || argv.includes('-w')) {
    const args = argv.filter(arg => arg !== '--watch' && arg !== '-w')
    const result = spawnSync(process.execPath, [path.join(HERE, 'watch.mjs'), ...args], { stdio: 'inherit' })
    process.exit(result.status ?? 1)
  }
  const opts = parseArgs(argv)
  if (!opts.input) {
    usage()
    process.exit(2)
  }
  if (opts.motion && opts.vue) {
    console.error('--motion 只支持 HTML 产物，不能和 --vue 同时使用')
    process.exit(2)
  }
  if (opts.reel && opts.vue) {
    console.error('--reel 只支持 HTML 产物，不能和 --vue 同时使用')
    process.exit(2)
  }
  if (opts.motion && opts.splitViews) {
    console.error('--motion 暂不支持 --split-views：请对单个视图分别渲染动画版')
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

  if (opts.vue && spec.live?.mode === 'client') {
    console.warn('提示：client live 模式只支持 HTML 产物；Screen.vue 需要自行接数据')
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

  let specPatch = null
  if (opts.patchFile) {
    let text
    try {
      text = fs.readFileSync(path.resolve(opts.patchFile), 'utf8')
    }
    catch (e) {
      console.error(`patch 读取失败：${e.message}`)
      process.exit(2)
    }
    const loaded = loadPatch(text)
    if (loaded.error) {
      console.error(loaded.error)
      process.exit(2)
    }
    specPatch = loaded.patch
  }

  // 需求门禁（R1）：每条 must 需求必须完全覆盖，不通过默认拒绝渲染
  let requirements = null
  if (opts.requirementsFile) {
    try {
      const gateSpec = specPatch ? applySpecPatch(spec, specPatch).doc : spec
      requirements = evaluateRequirements(gateSpec, loadRequirements(path.resolve(opts.requirementsFile)), { data })
    }
    catch (e) {
      console.error(e.message)
      process.exit(2)
    }
    if (!requirements.pass && !opts.force) {
      const message = `需求门禁未通过（R1 完全覆盖）：must ${requirements.blocking.length} 条未覆盖（${requirements.blocking.join('、') || '清单为空'}）`
      if (opts.json) {
        console.log(JSON.stringify({
          ok: false,
          error: { code: 'E_REQUIREMENTS', message, requirements },
        }, null, 2))
      }
      else {
        console.error(`\n✗ ${message}\n${formatRequirementsGate(requirements)}\n`)
        console.error('如确需先看画面，可加 --force 跳过门禁。\n')
      }
      process.exit(1)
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

  const timing = createTiming(opts.timing)
  const cache = opts.noCache ? null : new RenderCache(path.resolve(opts.cacheDir || '.screen-cache'))
  const renderOptions = {
    data,
    specPatch,
    demo: opts.demo,
    baseDir: path.dirname(specPath),
    tilesEnabled: opts.assetMode === 'shared',
    timing,
    cache,
    assetMode: opts.assetMode,
    assetBase,
    force: opts.force,
    requireData: opts.requireData,
    allowHtml: opts.allowHtml,
    auditSource,
    auditAllow,
    layoutRecipe: opts.layoutRecipe,
  }

  // F 方案 B：分视图构建。每个视图单独渲染，状态组合只按其余数据轴展开。
  if (opts.splitViews) {
    if (opts.vue) {
      console.error('--split-views 只支持 HTML 产物，不能和 --vue 同时使用')
      process.exit(2)
    }
    // --patch 先应用一次：视图轴的 layout / 选项可能在补丁里；之后各视图不再重复打补丁
    const patchedSpec = specPatch ? applySpecPatch(spec, specPatch) : { doc: spec, errors: [] }
    if (patchedSpec.errors.length) {
      console.error(`spec 补丁失败：\n- ${patchedSpec.errors.join('\n- ')}`)
      process.exit(1)
    }
    let plan
    try {
      plan = buildViewSpecs(patchedSpec.doc, opts.viewAxis)
    }
    catch (e) {
      console.error(`\n✗ ${e.message}\n`)
      process.exit(1)
    }
    const splitOptions = { ...renderOptions, specPatch: null }
    const outputs = []
    const viewReports = []
    const written = new Set()
    const writeAsset = (result) => {
      for (const asset of result.externalAssets || []) {
        if (written.has(asset.path)) continue
        written.add(asset.path)
        const target = path.join(outDir, asset.path)
        fs.mkdirSync(path.dirname(target), { recursive: true })
        const content = asset.content ?? (asset.absolute ? fs.readFileSync(asset.source, 'utf8') : readAsset(asset.source))
        fs.writeFileSync(target, content, 'utf8')
        outputs.push(target)
      }
      for (const asset of result.mediaAssets || []) {
        if (written.has(asset.path)) continue
        written.add(asset.path)
        const target = path.join(outDir, asset.path)
        fs.mkdirSync(path.dirname(target), { recursive: true })
        fs.copyFileSync(asset.from, target)
        outputs.push(target)
      }
      for (const source of result.tileSources || []) {
        const key = `tiles:${source.from}`
        if (written.has(key)) continue
        written.add(key)
        const target = path.join(outDir, 'assets', 'tiles')
        fs.cpSync(source.from, target, { recursive: true })
        outputs.push(target)
      }
    }
    for (const view of plan.views) {
      let viewResult
      try {
        viewResult = renderScreen(view.spec, splitOptions)
      }
      catch (e) {
        console.error(`\n✗ 视图「${view.label}」渲染失败：${e.message}\n`)
        process.exit(1)
      }
      const rel = nameDir === '.' ? view.file : `${nameDir}/${view.file}`
      const target = path.join(outDir, rel)
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.writeFileSync(target, injectViewNav(viewResult.html, plan, view.value), 'utf8')
      const jsonTarget = target.replace(/\.html$/, '.json')
      fs.writeFileSync(jsonTarget, JSON.stringify(viewResult.doc, null, 2), 'utf8')
      outputs.push(target, jsonTarget)
      writeAsset(viewResult)
      viewReports.push({
        label: view.label,
        value: view.value,
        file: rel,
        widgets: viewResult.totalWidgets,
        charts: viewResult.charts.length,
        stateCombos: viewResult.stateData ? Object.keys(viewResult.stateData.states).length : 0,
      })
    }
    fs.writeFileSync(htmlPath, renderViewIndex(plan, {
      title: spec.title ? `${spec.title} · 视图` : '视图入口',
    }), 'utf8')
    outputs.unshift(htmlPath)
    timing?.add('write')
    const timings = timing?.finish()

    if (opts.json) {
      console.log(JSON.stringify({
        ok: true,
        splitViews: { axis: plan.axis, views: viewReports },
        outputs: outputs.map(p => path.relative(process.cwd(), p)),
        ...(requirements ? { requirements } : {}),
        ...(timings ? { timings } : {}),
      }, null, 2))
      return
    }
    console.log(`\n✓ 已分视图生成 ${viewReports.length} 个页面 + 入口 ${path.relative(process.cwd(), htmlPath)}`)
    console.log(`  视图轴：${plan.axis.name}（${plan.axis.label}）`)
    for (const report of viewReports) {
      console.log(`  - ${report.label}：${report.file} · 组件 ${report.widgets} 个${report.stateCombos ? ` · 状态 ${report.stateCombos} 个` : ''}`)
    }
    if (requirements) console.log(`  ${formatRequirementsGate(requirements)}`)
    if (timings) console.log(`  耗时：${timings.totalMs}ms`)
    console.log('')
    return
  }

  let result
  try {
    result = opts.vue
      ? renderVue(spec, renderOptions)
      : renderScreen(spec, renderOptions)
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

  // --motion：另写一份动画版，index.html 保持逐字节不变
  let motionOutput = null
  let motionBytes = 0
  if (opts.motion) {
    const motionRel = motionHtmlName(nameRel.split(path.sep).join('/'))
    const motionPath = path.resolve(outDir, motionRel)
    const motion = buildMotionHtml(result.html, { doc: result.doc })
    fs.mkdirSync(path.dirname(motionPath), { recursive: true })
    fs.writeFileSync(motionPath, motion.html, 'utf8')
    outputs.push(motionPath)
    motionOutput = path.relative(process.cwd(), motionPath)
    motionBytes = Buffer.byteLength(motion.html, 'utf8')
  }

  // --reel：另写一份自动巡演版，注入自动开始标记；index.html 保持不变
  let reelOutput = null
  let reelBytes = 0
  if (opts.reel) {
    const reelRel = nameRel.endsWith('.html') ? nameRel.replace(/\.html$/, '.reel.html') : `${nameRel}.reel.html`
    const reelPath = path.resolve(outDir, reelRel)
    const reelHtml = result.html.replace(/<head([^>]*)>/i, '<head$1><script>window.__SCREEN_TOUR_AUTO__=true;</script>')
    fs.mkdirSync(path.dirname(reelPath), { recursive: true })
    fs.writeFileSync(reelPath, reelHtml, 'utf8')
    outputs.push(reelPath)
    reelOutput = path.relative(process.cwd(), reelPath)
    reelBytes = Buffer.byteLength(reelHtml, 'utf8')
  }

  // shared：ECharts 与地图写进 <out>/assets，多个屏幕用同一个 --out 即可复用
  if (!opts.vue && result.externalAssets?.length) {
    for (const asset of result.externalAssets) {
      const target = path.join(outDir, asset.path)
      fs.mkdirSync(path.dirname(target), { recursive: true })
      const content = asset.content
        ?? (asset.absolute ? fs.readFileSync(asset.source, 'utf8') : readAsset(asset.source))
      // 内容一致就不重写，避免共用目录时反复改 mtime
      if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== content) {
        fs.writeFileSync(target, content, 'utf8')
      }
      outputs.push(target)
    }
  }

  // 本地图片/视频：复制到 <out>/assets/media，HTML 已改写成相对引用
  if (result.mediaAssets?.length) {
    for (const asset of result.mediaAssets) {
      const target = path.join(outDir, asset.path)
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.copyFileSync(asset.from, target)
      outputs.push(target)
    }
  }

  // G4：本地瓦片只在 shared 模式落地，整目录复制到 <out>/assets/tiles
  if (!opts.vue && result.tileSources?.length) {
    const target = path.join(outDir, 'assets', 'tiles')
    fs.cpSync(result.tileSources[0].from, target, { recursive: true })
    outputs.push(target)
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
  timing.add('write')
  const timings = timing.finish()
  result.timings = timings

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
      media: (result.mediaAssets || []).map(a => path.relative(process.cwd(), path.join(outDir, a.path))),
      tiles: result.tileSources?.length ? path.relative(process.cwd(), path.join(outDir, 'assets', 'tiles')) : null,
      htmlBytes: size,
      ...(motionOutput ? { motion: motionOutput, motionBytes } : {}),
      applied: result.applied,
      totalWidgets: result.totalWidgets,
      unknownDataIds: result.unknownDataIds,
      unknownDataFields: result.unknownDataFields,
      forbiddenDataFields: result.forbiddenDataFields,
      bindings: result.bindings,
      derives: result.derives?.names || [],
      validation: publicValidation(result.validation),
      rectIssues: result.rectIssues,
      layoutRecipe: result.layoutPlan?.recipe || null,
      layoutPlan: result.layoutPlan || null,
      audit: result.audit,
      ...(cache ? { cache: cache.stats() } : {}),
      ...(timings ? { timings } : {}),
      ...(requirements ? { requirements } : {}),
    }, null, 2))
    return
  }

  console.log(`\n✓ 已生成 ${outputs.map(p => path.relative(process.cwd(), p)).join('  ')}`)
  console.log(`  标题：${result.doc.title}`)
  console.log(`  主题：${result.theme.label}（${result.theme.id}）`)
  if (result.layoutPlan) console.log(`  ${result.layoutPlan.info}`)
  if (requirements) console.log(`  ${formatRequirementsGate(requirements)}`)
  console.log(`  组件：${flattenWidgets(result.doc.layout).length} 个 · 图表 ${result.charts.length} 个`)
  console.log(`  HTML：${(size / 1024).toFixed(0)} KB${result.hasMap ? '（含中国地图）' : ''}`)
  if (motionOutput) console.log(`  动画版：${motionOutput}（${(motionBytes / 1024).toFixed(0)} KB，自动播放一次）`)
  if (result.tileSources?.length) console.log(`  瓦片底图：${path.relative(process.cwd(), path.join(outDir, 'assets', 'tiles'))}`)
  if (result.mediaAssets?.length) {
    const total = result.mediaAssets.reduce((sum, item) => sum + item.bytes, 0)
    console.log(`  本地媒体：${result.mediaAssets.length} 个 · ${(total / 1024).toFixed(0)} KB（assets/media）`)
  }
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
  if (timings) {
    console.log(`  耗时：${timings.totalMs}ms（${timings.phases.map(p => `${p.phase} ${p.ms}ms`).join(' · ')}）`)
  }
  if (cache) console.log(`  缓存：命中 ${cache.hits} · 写入 ${cache.misses}`)
  console.log('')
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
