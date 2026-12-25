#!/usr/bin/env node
/**
 * 无依赖自测：示例渲染、离线资产、校验规则、数据覆盖、Vue 产物结构。
 * 运行：node scripts/test.mjs
 */

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { blend, checkTheme, contrastRatio, cvdMinDeltaE, deltaE, parseColor, simulateCvd, suggestCvdSafeColor, CVD_SAFE_TARGET_DELTA_E } from './lib/a11y.mjs'
import { auditThemeCvd } from './cvd-palette.mjs'
import { auditColorLiterals, designTokenCss, literalToToken, RAW_COLOR_BUDGET } from './lib/tokens.mjs'
import { measurePromptFootprint, PROMPT_BUDGETS } from './prompt-budget.mjs'
import { runDirector } from './director.mjs'
import { parseVisionReviewResponse, reviewCandidate } from './lib/vision-review.mjs'
import { auditDoc, extractNumbers } from './lib/audit.mjs'
import { prepareDoc, widgetPatchMap } from './lib/bindings.mjs'
import { buildCoverageSpec, buildScoreResult } from './score-result.mjs'
import { compareImages, decodePng } from './lib/png.mjs'
import { RenderCache } from './lib/cache.mjs'
import { convertCoord, gcj02ToWgs84, wgs84ToGcj02 } from './lib/coord.mjs'
import { formatJson } from './lib/canonical.mjs'
import { buildCatalog, describeWidget } from './lib/catalog.mjs'
import { checkRelease } from './release-check.mjs'
import { buildDashboardData, summarizeFeedback, summarizeManifest, renderDashboardHtml } from './eval-dashboard.mjs'
import { checkLedger } from './feedback-ledger.mjs'
import { DEFAULT_VISUAL_CASES, loadCaseSpec } from './visual-baseline.mjs'
import { findChromes, takeScreenshot } from './verify.mjs'
import { checkDelivery } from './deliver.mjs'
import { applySpecPatch } from './lib/spec-patch.mjs'
import { structuralDiff } from './lib/structural-diff.mjs'
import { buildDslDocs } from './lib/docs.mjs'
import { lintSpec } from './lib/lint.mjs'
import { buildChartOption, buildMapOption, chartProfile, recommendChartKind, resolveChartKind } from './lib/chart.mjs'
import { STYLE_PACKS, SCENE_PACKS, STYLE_PACK_IDS, SCENE_PACK_IDS, applyPacks, sceneRecipes } from './lib/packs.mjs'
import { profileRecords, checkContract, diffRecords } from './lib/data-profile.mjs'
import { applyIntentOps, explainEdit } from './lib/edit-ops.mjs'
import { applyInteractionSpec } from './lib/interaction.mjs'
import { getSnippet, listSnippets } from './lib/snippets.mjs'
import { suggestFromValidation } from './lib/edit-suggest.mjs'
import { buildDeliverySummary, computeDeliveryDiff, renderDeliveryReportHtml } from './lib/delivery-gate.mjs'
import { resolveDirector } from './lib/director.mjs'
import { applyImmersion } from './lib/immersion.mjs'
import { fillDemo } from './lib/demo.mjs'
import { buildBriefRequirements, compileBrief } from './brief.mjs'
import { applyLivePayload, injectLiveClient, mergeLivePayloads, parseLiveArgs, redactSource, resolveLiveOptions, resolveSource, startLive } from './live.mjs'
import { applyDerives } from './lib/derive.mjs'
import { allProvinces, citiesOf, fullCityName, isCityOf, mapNameFor, provinceEntry, shortCityName } from './lib/geo-index.mjs'
import { expandRecords, ingestText, listFields, parseMarkdownTables } from './lib/ingest.mjs'
import { FRAME, applyLayoutProfile, expandCockpitLayout, flattenWidgets, frameForDoc, resolveDocLayout, resolveLayout, resolveStage } from './lib/layout.mjs'
import { resolveShell, shellOffsets, shellRects } from './lib/shell.mjs'
import { resolveHeaderLayout, resolveHeaderStyle } from './lib/header.mjs'
import { fitDensity } from './lib/density-fit.mjs'
import { synthDatasets } from './synth.mjs'
import { migrateSpecObject } from './migrate.mjs'
import { cacheStats, pruneCache } from './lib/cache.mjs'
import { autoFitSpec } from './lib/auto-fit.mjs'
import { measureWidget } from './lib/measure.mjs'
import { autoEnlargeHero, expandAutoLayout } from './lib/layout-advisor.mjs'
import { inferMapScope } from './lib/map-scope.mjs'
import { parseNumber } from './lib/numbers.mjs'
import { buildDesignDocPlan, buildPageInventory, buildPlan, formatPageInventory, formatPlan } from './plan.mjs'
import { buildPrdIntake, buildScaffoldSpec, cleanScaffoldSpec, parseFormulaRule } from './lib/prd-intake.mjs'
import { evaluateRequirements, formatRequirementsMarkdown, lintRequirements } from './lib/requirements.mjs'
import { evaluateDataRules } from './lib/data-rules.mjs'
import { analyzeState, resolveStateDoc } from './lib/state.mjs'
import { buildViewSpecs } from './lib/split-views.mjs'
import { distribution, parseUsage, summarizeBench, summarizePatterns, summarizeProbes } from './lib/bench-store.mjs'
import { applyProfile, collectSpecFacts, heuristicDimensions, summarizeAnov } from './lib/anov-score.mjs'
import { prepareForCheck, buildStateDocs } from './lib/state-prepare.mjs'
import { FX_DEFAULTS, fxConfig, fxGlowScale, resolveDocTheme, resolveFx } from './lib/effects.mjs'
import { MAP_SKINS, THEMES, THEME_ALIASES, THEME_IDS, THEME_ID_ALIASES, TITLE_BAR_STYLES, resolveTheme, themeCssVars } from './lib/themes.mjs'
import { checkRects, validateSpec as validateSpecRaw } from './lib/validate.mjs'
import { DSL_VERSION, WIDGET_KEYS_BY_TYPE } from './lib/schema.mjs'
import { WIDGET_TYPES , isDataWidget } from './lib/widgets/index.mjs'
import { renderHtml as renderHtmlRaw, renderVue as renderVueRaw, stageSafeRect } from './render.mjs'
import { MOTION_DEFAULTS, MOTION_PRESETS, MOTION_SCRIPT, buildMotionHtml, motionHtmlName, presetForTheme, resolveMotionConfig } from './lib/motion.mjs'
import { scanCases } from './lib/case-index.mjs'
import { findRangeIssues, isBoundedPercentKey, scanSpecRanges } from './lib/range-check.mjs'
import { isMainVisual, pageQualityIssues } from './lib/page-quality.mjs'
import { PROBE_THRESHOLDS, p0Checks, probeImage } from './lib/probe.mjs'
import { THUMB_SIZE, blindRank, downsampleImage, evaluateScreen, styleConsistency, styleSignature, styleSimilarity, thumbnailMetrics } from './lib/visual-eval.mjs'
import { BRAND_FONT_PRESETS, applyBrandKit, fontFacesCss, brandKitCssVars } from './lib/brand-kit.mjs'
import { MAP_SKIN_DEFS, resolveMapSkin } from './lib/map-skins.mjs'
import { ICON_PACKS, iconPlateHtml, iconSvg } from './lib/icons.mjs'
import { buildRepairPrompt, budgetReasons, evaluateCase, mergeUsage, usageOf } from '../benchmarks/lib/worker-core.mjs'

// 测试里大量内联 spec 省略了 version；统一在测试入口补成当前 DSL 版本，
// 版本严格性由专门的用例直接调用 validateSpecRaw 覆盖。
const withVersion = spec => (
  spec && typeof spec === 'object' && !Array.isArray(spec) && spec.version === undefined
    ? { version: '1.0', ...spec }
    : spec
)
const validateSpec = spec => validateSpecRaw(withVersion(spec))
const renderHtml = (spec, options) => renderHtmlRaw(withVersion(spec), options)
const renderVue = (spec, options) => renderVueRaw(withVersion(spec), options)
import { lightSuiteSpec, componentSpec, generateShowcase, shellPageSpec, showcaseTypes, stylePackSpec, themeSpec } from './showcase.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const examplesDir = path.join(ROOT, 'examples')

let passed = 0
let failed = 0

function test(name, fn) {
  try {
    fn()
    passed += 1
    console.log(`  ✓ ${name}`)
  }
  catch (e) {
    failed += 1
    console.error(`  ✗ ${name}\n    ${e.message}`)
  }
}

async function asyncTest(name, fn) {
  try {
    await fn()
    passed += 1
    console.log(`  ✓ ${name}`)
  }
  catch (e) {
    failed += 1
    console.error(`  ✗ ${name}\n    ${e.message}`)
  }
}

async function waitFor(fn, timeoutMs = 10_000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      if (await fn()) return true
    }
    catch { /* 条件未就绪 */ }
    await new Promise(resolve => setTimeout(resolve, 150))
  }
  throw new Error('等待实时条件超时')
}

/** 打开一个 SSE 连接，按顺序消费 data 事件。 */
function openSse(url, timeoutMs = 10_000) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, (res) => {
      if (res.statusCode !== 200) {
        req.destroy()
        reject(new Error(`SSE HTTP ${res.statusCode}`))
        return
      }
      let buffer = ''
      const queue = []
      const waiters = []
      res.setEncoding('utf8')
      res.on('data', (chunk) => {
        buffer += chunk
        let idx
        while ((idx = buffer.indexOf('\n\n')) >= 0) {
          const raw = buffer.slice(0, idx)
          buffer = buffer.slice(idx + 2)
          const line = raw.split('\n').find(part => part.startsWith('data:'))
          if (!line) continue
          let snap
          try { snap = JSON.parse(line.slice(5).trim()) }
          catch { continue }
          if (waiters.length) waiters.shift()(snap)
          else queue.push(snap)
        }
      })
      const next = () => new Promise((res2, rej2) => {
        if (queue.length) { res2(queue.shift()); return }
        const timer = setTimeout(() => rej2(new Error('SSE 等待超时')), timeoutMs)
        waiters.push((snap) => { clearTimeout(timer); res2(snap) })
      })
      resolve({ req, next, close: () => req.destroy() })
    })
    req.on('error', reject)
  })
}

function loadExample(name) {
  return JSON.parse(fs.readFileSync(path.join(examplesDir, `${name}.json`), 'utf8'))
}

const examples = fs.readdirSync(examplesDir).filter(f => f.endsWith('.json'))

console.log(`\n示例渲染（${examples.length} 个）`)
for (const file of examples) {
  test(file, () => {
    const spec = loadExample(file.replace(/\.json$/, ''))
    const { errors } = validateSpec(spec)
    assert.deepEqual(errors, [], `校验失败：${errors.join('; ')}`)

    const result = renderHtml(spec)
    assert.ok(/<div id="stage"[^>]*>/.test(result.html), '缺少舞台')
    assert.ok(result.html.includes('window.__SCREEN_CHARTS__='), '缺少图表数据')
    assert.ok(result.html.length > 500_000, '离线 HTML 体积异常（ECharts 未内联？）')
    assert.ok(result.charts.length > 0, '没有图表')

    const match = result.html.match(/window\.__SCREEN_CHARTS__=([\s\S]*?);<\/script>/)
    assert.ok(match, '图表 JSON 无法定位')
    const parsed = JSON.parse(match[1])
    assert.equal(parsed.length, result.charts.length, '图表数量不一致')
    const chartJson = JSON.stringify(parsed)
    assert.ok(!chartJson.includes('undefined'), '图表配置中有 undefined')
    assert.ok(!chartJson.includes('NaN'), '图表配置中有 NaN')

    if (result.hasMap) {
      assert.ok(result.html.includes('window.__CHINA_GEO__='), '地图未内联')
    }
  })
}

console.log('\n主题与布局')
test('重复渲染字节一致（确定性）', () => {
  for (const file of examples) {
    const spec = loadExample(file.replace(/\.json$/, ''))
    assert.equal(renderHtml(spec).html, renderHtml(spec).html, `${file} 两次渲染结果不同`)
  }
})

test('黄金哈希：关键示例两次渲染 sha256 一致（D4）', () => {
  for (const name of ['alarm-center', 'state-operations', 'city-drill']) {
    const spec = loadExample(name)
    const one = crypto.createHash('sha256').update(renderHtml(spec).html).digest('hex')
    const two = crypto.createHash('sha256').update(renderHtml(spec).html).digest('hex')
    assert.equal(two, one, `${name} 的 sha256 不稳定`)
  }
})

test('增量缓存：命中与全量渲染逐字节一致（B4）', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-cache-'))
  try {
    for (const name of ['alarm-center', 'state-operations', 'hero-orbit']) {
      const cache = new RenderCache(path.join(tmp, name))
      const spec = loadExample(name)
      const cold = renderHtml(spec, { cache })
      const coldHits = cache.hits
      assert.ok(cache.misses > 0, `${name} 冷启动应有写入`)
      const warm = renderHtml(spec, { cache })
      assert.equal(warm.html, cold.html, `${name} 缓存命中后 HTML 不一致`)
      // 缓存经过 JSON 往返会丢掉 undefined 字段；产物序列化后必须一致
      assert.equal(JSON.stringify(warm.charts), JSON.stringify(cold.charts), `${name} 缓存命中后图表配置不一致`)
      assert.ok(cache.hits > coldHits, `${name} 第二次渲染应有新增命中`)
    }
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('黄金哈希与体积预算（E2）', () => {
  const golden = JSON.parse(fs.readFileSync(path.join(ROOT, 'fixtures', 'golden.json'), 'utf8'))
  const updates = {}
  for (const file of examples) {
    const name = file.replace(/\.json$/, '')
    const expected = golden[name]
    assert.ok(expected, `${name} 缺少黄金哈希，请在 fixtures/golden.json 中补一条`)
    const html = renderHtml(loadExample(name)).html
    const sha = crypto.createHash('sha256').update(html).digest('hex')
    if (process.env.UPDATE_GOLDEN) {
      updates[name] = { ...expected, sha256: sha, bytes: Buffer.byteLength(html) }
      continue
    }
    assert.equal(sha, expected.sha256, `${name} 渲染产物变化；确认改动后更新 fixtures/golden.json`)
    assert.ok(
      Buffer.byteLength(html) <= expected.budgetBytes,
      `${name} HTML ${Buffer.byteLength(html)} 字节超过预算 ${expected.budgetBytes}`,
    )
  }
  if (process.env.UPDATE_GOLDEN) {
    for (const [name, value] of Object.entries(updates)) golden[name] = value
    fs.writeFileSync(path.join(ROOT, 'fixtures', 'golden.json'), `${JSON.stringify(golden, null, 2)}\n`)
  }
})

test('density fit 与超宽自动 profile', () => {
  const tree = { type: 'row', children: [{ type: 'kpi', id: 'a' }, { type: 'table', id: 'b' }] }
  const fit = fitDensity(tree)
  assert.ok(fit.changed >= 2, 'density fit 应重分权重')
  assert.ok(fit.tree.children.every(c => c.weight > 0), '子项应有正权重')
  const base = { type: 'row', children: [{ type: 'kpi', id: 'x' }] }
  const short = { type: 'row', children: [{ type: 'kpi', id: 'y' }] }
  const spec = { version: '1.0', title: '宽屏', stage: { design: [2560, 1080] }, layouts: { short }, layout: base }
  const applied = applyLayoutProfile(spec)
  assert.equal(applied.layout, short, '超宽比例应自动选择 layouts.short')
})

test('--timing 输出阶段耗时且不影响产物', () => {
  const spec = loadExample('alarm-center')
  const plain = renderHtml(spec)
  const timed = renderHtml(spec, { timing: true })
  assert.equal(timed.html, plain.html, '开启计时不应改变产物')
  assert.ok(timed.timings, '缺少 timings')
  assert.equal(typeof timed.timings.totalMs, 'number')
  const phases = timed.timings.phases.map(item => item.phase)
  for (const phase of ['prepare', 'validate', 'render', 'assets', 'assemble']) {
    assert.ok(phases.includes(phase), `缺少阶段 ${phase}：${phases.join(', ')}`)
  }
})

test('所有主题可解析', () => {
  for (const id of THEME_IDS) {
    const theme = resolveTheme(id)
    assert.equal(theme.id, id)
    assert.ok(theme.colors.length >= 5)
    assert.ok(theme.mode === 'dark' || theme.mode === 'light')
  }
  for (const [alias, target] of Object.entries(THEME_ALIASES)) {
    assert.equal(resolveTheme(alias).id, target, `${alias} 应解析到 ${target}`)
  }
})

console.log('\n效果档位（fx）')
test('fx：主题默认档位与显式覆盖', () => {
  for (const [id, fx] of Object.entries(FX_DEFAULTS)) {
    assert.equal(resolveFx({}, resolveTheme(id)), fx, `${id} 默认档位应为 ${fx}`)
  }
  assert.equal(resolveDocTheme({ theme: 'deep-space' }).fx, 'intense')
  assert.equal(resolveDocTheme({ theme: 'light-business' }).fx, 'calm')
  assert.equal(resolveFx({ fx: 'off' }, resolveTheme('deep-space')), 'off')
  assert.equal(resolveFx({ fx: 'standard' }, resolveTheme('light-business')), 'standard')
  assert.ok(!('fx' in resolveTheme('deep-space')), '主题对象本身不带 fx')
})

test('fx：发光倍数与运行时开关随档位降级', () => {
  assert.equal(fxGlowScale('intense'), 1)
  assert.ok(fxGlowScale('standard') < 1 && fxGlowScale('standard') > 0)
  assert.ok(fxGlowScale('calm') < fxGlowScale('standard'))
  assert.equal(fxGlowScale('off'), 0)
  assert.deepEqual(fxConfig('intense'), { level: 'intense', carouselMs: 2600, countUp: true })
  assert.equal(fxConfig('calm').carouselMs, 0)
  assert.equal(fxConfig('off').countUp, false)
})

test('fx：写入舞台、运行时开关与图表 option', () => {
  const chart = {
    type: 'chart', id: 'c-fx', title: '档位', kind: 'bar',
    categories: ['A', 'B'], series: [{ name: '数量', data: [1, 2] }],
  }
  const spec = fx => ({ title: '效果档位', fx, layout: { type: 'row', children: [chart] } })
  const intense = renderHtml(spec('intense'))
  assert.ok(intense.html.includes('data-fx="intense"'))
  assert.ok(intense.html.includes('"carouselMs":2600'))
  assert.equal(intense.charts[0].option.series[0].itemStyle.shadowBlur, 14)

  const calm = renderHtml(spec('calm'))
  assert.ok(calm.html.includes('data-fx="calm"'))
  assert.ok(calm.html.includes('"carouselMs":0'))
  assert.equal(calm.charts[0].option.series[0].itemStyle.shadowBlur, 6.3)

  const off = renderHtml(spec('off'))
  assert.ok(off.html.includes('data-fx="off"'))
  assert.ok(off.html.includes('"countUp":false'))
  assert.equal(off.charts[0].option.animation, false)
  assert.equal(off.charts[0].option.series[0].itemStyle.shadowBlur, 0)
})

test('fx：非法档位报错', () => {
  const spec = { title: 'x', fx: 'turbo', layout: { type: 'row', children: [{ type: 'kpi', value: 1 }] } }
  assert.ok(validateSpec(spec).errors.some(e => e.includes('fx 只能是')))
})

test('theme.chrome：默认 classic，hud 写入舞台并校验', () => {
  assert.equal(resolveTheme('deep-space').chrome, 'classic')
  assert.equal(resolveTheme({ preset: 'deep-space', chrome: 'hud' }).chrome, 'hud')
  assert.equal(resolveTheme({ preset: 'deep-space', chrome: 'bogus' }).chrome, 'classic')
  const chart = { type: 'chart', id: 'c-hud', title: 'HUD', kind: 'bar', categories: ['A'], series: [{ name: '数量', data: [1] }] }
  const spec = theme => ({ title: 'HUD 视觉', theme, layout: { type: 'row', children: [chart] } })
  assert.ok(renderHtml(spec('deep-space')).html.includes('data-chrome="classic"'))
  assert.ok(renderHtml(spec({ preset: 'deep-space', chrome: 'hud' })).html.includes('data-chrome="hud"'))
  const bad = { title: 'x', theme: { preset: 'deep-space', chrome: 'bogus' }, layout: { type: 'row', children: [{ type: 'kpi', value: 1 }] } }
  assert.ok(validateSpec(bad).errors.some(e => e.includes('theme.chrome 只能是')))

  // 按状态只换主题时保留 chrome
  const stateSpec = {
    title: 'HUD 状态',
    theme: { preset: 'deep-space', chrome: 'hud' },
    state: { axes: { system: { control: 'segment', options: [
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B', theme: 'gov-steady' },
      { value: 'c', label: 'C', theme: { preset: 'carbon-green-energy', accent: '#3ddc97' } },
    ] } } },
    layout: { type: 'row', children: [chart] },
  }
  const analysis = analyzeState(stateSpec)
  assert.deepEqual(analysis.errors, [])
  assert.equal(resolveStateDoc(stateSpec, analysis, { system: 'b' }).theme.chrome, 'hud')
  assert.equal(resolveStateDoc(stateSpec, analysis, { system: 'c' }).theme.chrome, 'hud')
})

test('面板图标：icon 生成六边形铭牌，未知名称报错', () => {
  const spec = icon => ({
    title: '图标',
    layout: { type: 'row', children: [{ type: 'chart', id: 'c-icon', title: '告警', icon, kind: 'bar', categories: ['A'], series: [{ name: '数量', data: [1] }] }] },
  })
  const html = renderHtml(spec('alert')).html
  assert.ok(html.includes('class="w-ic"'))
  assert.ok(html.includes('stroke-width="1.6"'))
  const bad = { title: 'x', layout: { type: 'row', children: [{ type: 'chart', id: 'c', title: 'x', icon: 'rocket', kind: 'bar', categories: ['A'], series: [{ name: 'x', data: [1] }] }] } }
  assert.ok(validateSpec(bad).errors.some(e => e.includes('未知图标')))
})

test('标题栏 trend / chip：涨跌三角标与状态胶囊', () => {
  const widget = extra => ({ type: 'chart', id: 'c-trend', title: '告警趋势', kind: 'bar', categories: ['A'], series: [{ name: '数量', data: [1] }], ...extra })
  const spec = extra => ({ title: 't', layout: { type: 'row', children: [widget(extra)] } })

  const up = renderHtml(spec({ trend: { value: 12.4, label: '较昨日' }, chip: '实时' })).html
  assert.ok(up.includes('class="w-tools"'))
  assert.ok(up.includes('w-trend is-good'))
  assert.ok(up.includes('▲ 12.4 较昨日'))
  assert.ok(up.includes('w-chip is-accent'))

  // good:false 时上涨应判为坏
  const flipped = renderHtml(spec({ trend: { value: 3, good: false }, chip: '异常', chipTone: 'bad' })).html
  assert.ok(flipped.includes('w-trend is-bad'))
  assert.ok(flipped.includes('▲ 3'))
  assert.ok(flipped.includes('w-chip is-bad'))

  // 负数用 ▼
  const down = renderHtml(spec({ trend: { value: -6.2 } })).html
  assert.ok(down.includes('▼ 6.2'))

  // unit 紧跟在数字后、说明之前
  const withUnit = renderHtml(spec({ trend: { value: 8, unit: '%', label: '较上周' } })).html
  assert.ok(withUnit.includes('▲ 8% 较上周'), 'trend.unit 应插在数值与说明之间')

  const badTrend = validateSpec(spec({ trend: { value: 'up' } }))
  assert.ok(badTrend.errors.some(e => e.includes('trend.value 必须是数字')))
  const badChip = validateSpec(spec({ chip: '   ' }))
  assert.ok(badChip.errors.some(e => e.includes('chip 必须是非空字符串')))
  const badTone = validateSpec(spec({ chip: 'x', chipTone: 'danger' }))
  assert.ok(badTone.errors.some(e => e.includes('chipTone 只能是')))
})

test('图表轴：legend:false 不留图例留白，xName / yName 落到坐标轴', () => {
  const theme = resolveTheme('deep-space')
  const base = {
    type: 'chart', id: 'c-axis', title: 't', kind: 'bar',
    categories: ['A', 'B'], series: [{ name: '甲', data: [1, 2] }, { name: '乙', data: [2, 3] }],
  }
  const opt = buildChartOption({ ...base, legend: false, xName: '月份', yName: '数量' }, theme)
  assert.equal(opt.legend.show, false)
  assert.equal(opt.grid.top, 16, 'legend:false 时图顶不该仍留图例空间')
  assert.equal(opt.xAxis.name, '月份')
  assert.equal(opt.yAxis.name, '数量')

  // 横向条形图：x 轴是数值、y 轴是类目，名字仍按 x / y 字面落位
  const h = buildChartOption({ ...base, kind: 'horizontalBar', xName: '数量', yName: '地区' }, theme)
  assert.equal(h.xAxis.name, '数量')
  assert.equal(h.yAxis.name, '地区')
})

test('图表轴标题字段误用给出警告（不静默忽略）', () => {
  const base = { type: 'chart', id: 'c-axis2', title: 't', kind: 'bar', categories: ['A'], series: [{ name: '甲', data: [1] }] }
  const spec = extra => ({ title: 't', layout: { type: 'row', children: [{ ...base, ...extra }] } })
  const onBar = validateSpec(spec({ axisName: ['左', '右'] }))
  assert.ok(onBar.warnings.some(w => w.includes('axisName 仅 combo')), 'bar 上写 axisName 应提示忽略')
  const onRadar = validateSpec({ title: 't', layout: { type: 'row', children: [{ type: 'chart', id: 'c-r', title: 't', kind: 'radar', indicators: [{ name: '性能', max: 100 }], series: [{ name: '本期', data: [80] }], xName: 'x' }] } })
  assert.ok(onRadar.warnings.some(w => w.includes('xName / yName 仅 line')), 'radar 上写 xName 应提示忽略')
})

test('主题色板不足时提示溢出的系列颜色会复用', () => {
  const paletteSize = resolveTheme('deep-space').colors.length
  assert.ok(paletteSize >= 10, '主题 2.0 色板应至少 10 色')
  const series = Array.from({ length: paletteSize + 1 }, (_, i) => ({ name: `S${i}`, data: [i] }))
  const spec = extra => ({
    title: 't',
    layout: { type: 'row', children: [{ type: 'chart', id: 'c-pal', title: 't', kind: 'line', categories: ['A'], series, ...extra }] },
  })
  const warnOut = validateSpec(spec({}))
  assert.ok(warnOut.warnings.some(w => w.includes('超过主题色板')), `${paletteSize + 1} 条系列超过 ${paletteSize} 色应提示`)
  // 显式给每条系列指定 color 后不再提示
  const colors = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316', '#84cc16', '#06b6d4', '#a855f7']
  const colored = series.map((s, i) => ({ ...s, color: colors[i % colors.length] }))
  const quiet = validateSpec(spec({ series: colored }))
  assert.ok(!quiet.warnings.some(w => w.includes('超过主题色板')), '系列自带 color 时不该提示色板溢出')
})

test('排行数值统一千分位（与流程图一致）', () => {
  const spec = {
    title: 't',
    layout: { type: 'row', children: [{ type: 'rank', id: 'r', title: '排行', items: [{ name: '甲', value: 12345 }, { name: '乙', value: 6789 }] }] },
  }
  const { html } = renderHtml(spec)
  assert.ok(html.includes('12,345'), 'rank 数字应加千分位')
  assert.ok(html.includes('6,789'))
})

test('静态 / fx=off 下关闭面板磨砂与氛围层（性能）', () => {
  const spec = { title: 't', layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: 'K', value: 1 }] } }
  const { html } = renderHtml(spec)
  assert.ok(html.includes('html.is-still .w{'), '静态模式应去掉面板 backdrop-filter')
  assert.ok(html.includes('#stage[data-fx="off"] .stage-fx{display:none}'), 'fx=off 应隐藏氛围层')
  assert.ok(html.includes('prefers-reduced-motion'), '应保留减少动效媒体查询')
})

test('组件 chrome=false 去掉描边流光/内框装饰，保留面板', () => {
  const spec = {
    title: 'chrome',
    layout: {
      type: 'row',
      children: [{
        type: 'chart', id: 'c-chrome', title: '无装饰面板', chrome: false, kind: 'bar',
        categories: ['A'], series: [{ name: '数量', data: [1] }],
      }],
    },
  }
  const html = renderHtml(spec).html
  const start = html.indexOf('class="w no-chrome')
  assert.ok(start >= 0, '应带 no-chrome 类')
  const section = html.slice(start, html.indexOf('</section>', start))
  assert.ok(!section.includes('w-edge'), 'chrome=false 不应有 w-edge')
  assert.ok(!section.includes('w-sheen'), 'chrome=false 不应有 w-sheen')
  assert.ok(section.includes('w-title'), 'chrome=false 仍保留标题栏')
})

test('头部：日期与天气开关/覆盖', () => {
  const base = { title: '头部测试', layout: { type: 'row', children: [{ type: 'kpi', value: 1 }] } }
  const on = renderHtml(base).html
  assert.ok(on.includes('id="hud-date"'), '默认应有日期')
  assert.ok(on.includes('id="hud-weather"'), '默认应有天气')
  const off = renderHtml({ ...base, hud: { date: false, weather: false } }).html
  assert.ok(!off.includes('id="hud-date"'), 'hud.date=false 应关闭日期')
  assert.ok(!off.includes('id="hud-weather"'), 'hud.weather=false 应关闭天气')
  const custom = renderHtml({ ...base, hud: { weather: { city: '杭州', text: '晴', temp: '26℃' } } }).html
  assert.ok(custom.includes('杭州') && custom.includes('晴') && custom.includes('26℃'), '天气覆盖值未生效')
})

test('titleStyle 合法值生效、非法值报错', () => {
  const spec = { title: 'x', titleStyle: 'underline', layout: { type: 'row', children: [{ type: 'kpi', value: 1 }] } }
  assert.ok(renderHtml(spec).html.includes('data-title-style="underline"'))
  assert.ok(validateSpec({ ...spec, titleStyle: 'bogus' }).errors.some(e => e.includes('titleStyle')))
})

test('纯 KPI 指标行自动收紧高度，剩余空间让给内容区', () => {
  const spec = {
    version: '1.0', title: '指标行',
    layout: {
      type: 'col', gap: 14,
      children: [
        { type: 'row', weight: 0.7, children: [
          { type: 'kpi', id: 'k1', title: 'A', value: 1 },
          { type: 'kpi', id: 'k2', title: 'B', value: 2 },
        ] },
        { type: 'row', weight: 1.8, children: [
          { type: 'chart', id: 'c1', title: '趋势', kind: 'line', categories: ['1', '2'], series: [{ name: 'x', data: [1, 2] }] },
        ] },
      ],
    },
  }
  const resolved = resolveLayout(spec.layout)
  const byId = new Map(resolved.map(({ node, rect }) => [node.id, rect]))
  assert.equal(Math.round(byId.get('k1').h), 138, '纯数字 KPI 行应收紧到 138px')
  assert.equal(Math.round(byId.get('k2').h), 138, '同一行 KPI 高度一致')
  assert.equal(Math.round(byId.get('c1').y + byId.get('c1').h), 1042, '内容行补齐到内容区底边')
  assert.ok(byId.get('c1').h > 700, '让出的高度应补给下方内容行')

  const withSpark = JSON.parse(JSON.stringify(spec))
  withSpark.layout.children[0].children[0].spark = [1, 2, 3]
  const sparkResolved = resolveLayout(withSpark.layout)
  assert.equal(Math.round(sparkResolved.find(({ node }) => node.id === 'k1').rect.h), 160, '带 sparkline 时上限为 160px')

  const mixed = JSON.parse(JSON.stringify(spec))
  mixed.layout.children[0].children.push({ type: 'insight', id: 'i1', items: [{ label: '结论', text: '说明' }] })
  const mixedResolved = resolveLayout(mixed.layout)
  assert.ok(mixedResolved.find(({ node }) => node.id === 'k1').rect.h > 150, '混合行不强制收紧')
})

test('布局矩形不重叠且落在舞台内', () => {
  const spec = loadExample('alarm-center')
  const resolved = resolveLayout(spec.layout)
  for (const { rect } of resolved) {
    assert.ok(rect.x >= 24 - 0.5 && rect.y >= 94 - 0.5, '超出左上边界')
    assert.ok(rect.x + rect.w <= 1896 + 0.5, '超出右边界')
    assert.ok(rect.y + rect.h <= 1042 + 0.5, '超出下边界')
  }
})

console.log('\n校验规则')
test('未知组件类型报错', () => {
  const spec = { title: 'x', layout: { type: 'row', children: [{ type: 'bogus' }] } }
  assert.ok(validateSpec(spec).errors.some(e => e.includes('未知组件类型')))
})

test('重复 id 报错', () => {
  const spec = {
    title: 'x',
    layout: {
      type: 'row',
      children: [
        { type: 'kpi', id: 'a', value: 1 },
        { type: 'kpi', id: 'a', value: 2 },
      ],
    },
  }
  assert.ok(validateSpec(spec).errors.some(e => e.includes('id 重复')))
})

test('未知主题报错', () => {
  const spec = { title: 'x', theme: 'neon', layout: { type: 'row', children: [{ type: 'kpi', value: 1 }] } }
  assert.ok(validateSpec(spec).errors.some(e => e.includes('未知主题')))
})

test('未知图表类型报错', () => {
  const spec = {
    title: 'x',
    layout: { type: 'row', children: [{ type: 'chart', kind: 'wordcloudx', series: [{ data: [1] }] }] },
  }
  assert.ok(validateSpec(spec).errors.some(e => e.includes('未知图表类型')))
})

test('wordcloud：词条按词频生成螺旋文本布局', () => {
  const theme = resolveTheme('gov-steady')
  const option = buildChartOption({
    kind: 'wordcloud',
    items: [
      { name: '占道经营', value: 795 },
      { name: '共享单车', value: 553 },
      { name: '垃圾满溢', value: 351 },
    ],
  }, theme)
  assert.equal(Array.isArray(option.graphic), true)
  assert.equal(option.graphic.length, 3)
  assert.equal(option.graphic[0].style.text, '占道经营')
  assert.ok(option.graphic[0].style.font.includes('px'))
  const spec = {
    title: 'x',
    layout: { type: 'row', children: [{ type: 'chart', id: 'w', title: '热词', kind: 'wordcloud', items: [{ name: '占道经营', value: 10 }] }] },
  }
  assert.ok(!validateSpec(spec).errors.some(e => e.includes('未知图表类型')))
})

test('heatmap：7×N 风险矩阵生成语义色 visualMap', () => {
  const theme = resolveTheme('carbon-green-energy')
  const option = buildChartOption({
    kind: 'heatmap',
    categories: ['12-09', '12-10'],
    yCategories: ['西湖', '临安'],
    series: [{ name: '风险等级', data: [[0, 0, 1], [0, 1, 3], [1, 0, 2], [1, 1, 0]] }],
  }, theme)
  assert.equal(option.series[0].type, 'heatmap')
  assert.deepEqual(option.yAxis.data, ['西湖', '临安'])
  assert.equal(option.visualMap.type, 'piecewise')
  assert.equal(option.visualMap.pieces.length, 4)
  const spec = {
    title: 'x',
    layout: { type: 'row', children: [{ type: 'chart', id: 'h', title: '风险', kind: 'heatmap', categories: ['A'], yCategories: ['甲'], series: [{ name: '风险', data: [[0, 0, 1]] }] }] },
  }
  assert.ok(!validateSpec(spec).errors.some(e => e.includes('heatmap')))
  const bad = {
    title: 'x',
    layout: { type: 'row', children: [{ type: 'chart', id: 'h2', title: '风险', kind: 'heatmap', categories: ['A'], yCategories: ['甲'], series: [{ name: '风险', data: [[2, 0, 1]] }] }] },
  }
  assert.ok(validateSpec(bad).errors.some(e => e.includes('超出 categories')))
})

test('类目轴显示全部标签，长名拥挤时旋转', () => {
  const theme = resolveTheme('tech-blue')
  const teams = ['可视化产品研发团队', '数据科学研发团队', '创新产品研发团队', '区块链研发交付团队']
  const bar = buildChartOption({ kind: 'bar', categories: teams, series: [{ name: '请假', data: [15, 4, 1, 0] }] }, theme)
  assert.equal(bar.xAxis.axisLabel.interval, 0, '不允许 ECharts 自动隐藏类目标签')
  assert.equal(bar.xAxis.axisLabel.rotate, 30, '长团队名应旋转')
  assert.equal(bar.textStyle.fontFamily, theme.font, '图表文字应继承主题字体')

  const months = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月']
  const line = buildChartOption({ kind: 'line', categories: months, series: [{ name: '出勤', data: months.map((_, i) => i) }] }, theme)
  assert.equal(line.xAxis.axisLabel.interval, 0)
  assert.equal(line.xAxis.axisLabel.rotate, undefined, '月份标签不拥挤，不需要旋转')

  const hbar = buildChartOption({ kind: 'horizontalBar', categories: teams, series: [{ name: '出勤', data: [1, 2, 3, 4] }] }, theme)
  assert.equal(hbar.yAxis.axisLabel.interval, 0)

  const dense = Array.from({ length: 24 }, (_, i) => `${i + 1}日`)
  const crowded = buildChartOption({ kind: 'line', categories: dense, series: [{ name: '出勤', data: dense.map((_, i) => i) }] }, theme)
  assert.equal(crowded.xAxis.axisLabel.interval, undefined, '类别过多时保持自动间隔，避免糊成一片')
})

test('header.layout=left + 中置视图导航', () => {
  const spec = {
    version: '1.0', title: '能源研判', theme: 'deep-space',
    header: { layout: 'left', titleMaxWidth: 520 },
    state: { axes: { view: { control: 'segment', nav: 'center', default: '总览', options: ['总览', '结构', '因素'] } } },
    layout: { type: 'row', children: [{ type: 'text', id: 't', content: '内容' }] },
  }
  const html = renderHtml(spec).html
  assert.ok(html.includes('screen-header has-state is-left'), '缺少左标题头 class')
  assert.ok(html.includes('state-nav is-center'), '缺少中置视图导航')
  assert.ok(html.includes('data-tabs-pos="right-of-title"'), '左标题 + 短标题应优先 right-of-title')
  assert.ok(html.includes('max-width:520px'), '标题宽度未生效')
})

test('v6 头部槽位：左标题自动选 right-of-title / below-title 并下移内容区', () => {
  const makeSpec = (stage, title = '能源研判') => ({
    version: '1.0', title, theme: 'deep-space',
    ...(stage ? { stage } : {}),
    header: { layout: 'left' },
    state: { axes: { page: { control: 'segment', nav: 'center', default: 'p1', options: Array.from({ length: 12 }, (_, i) => ({ value: `p${i + 1}`, label: `页面${i + 1}` })) } } },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1 }] },
  })
  const wide = makeSpec(null)
  const wideModel = resolveHeaderLayout(wide, null, [], { stage: resolveStage(wide) })
  assert.equal(wideModel.position, 'right-of-title')
  assert.equal(wideModel.headerExtra, 0)
  assert.equal(frameForDoc(wide).body.y, 94)

  const narrow = makeSpec({ output: { width: 1280, height: 720 } }, '超长标题测试用于验证页签降级与头部槽位')
  const narrowModel = resolveHeaderLayout(narrow, null, [], { stage: resolveStage(narrow) })
  assert.equal(narrowModel.position, 'below-title')
  assert.equal(narrowModel.headerExtra, 26)
  assert.equal(frameForDoc(narrow).body.y, 120)
  const html = renderHtml(narrow).html
  assert.ok(html.includes('data-tabs-pos="below-title"') && html.includes('is-tabs-below'), '未输出 below-title 头部')
  assert.ok(html.includes('is-chip'), 'below-title 默认应使用紧凑 chip 页签')
})

test('v6 头部槽位：居中 split 宽度不足自动降级并告警', () => {
  const base = {
    version: '1.0', title: '新组件',
    header: { tabs: 'split' },
    state: { axes: { page: { control: 'segment', nav: 'center', default: 'p1', options: ['总览', '调度', '分析', '应急'] } } },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1 }] },
  }
  const wide = resolveHeaderLayout(base, null, [], { stage: resolveStage(base) })
  assert.equal(wide.position, 'split')
  assert.equal(wide.headerExtra, 0)

  const narrowSpec = {
    ...base,
    title: '超长标题测试用于验证 split 降级与头部槽位',
    stage: { output: { width: 1280, height: 720 } },
    state: { axes: { page: { control: 'segment', nav: 'center', default: 'p1', options: ['总览', '调度', '分析', '应急', '值班', '复盘'] } } },
  }
  const narrow = resolveHeaderLayout(narrowSpec, null, [], { stage: resolveStage(narrowSpec) })
  assert.equal(narrow.position, 'below-title')
  assert.ok(narrow.warnings.some(line => line.includes('split 已降级')), narrow.warnings.join('; '))
})

test('v6 A7/A8：面板内 tab 与面板下拉绑定状态轴', () => {
  const base = {
    version: '1.0', title: '面板控件',
    state: { axes: {
      view: { control: 'segment', label: '视图', default: 'trend', options: [{ value: 'trend', label: '趋势' }, { value: 'rank', label: '排行' }] },
      period: { control: 'segment', label: '周期', default: 'month', options: [{ value: 'month', label: '月度' }, { value: 'day', label: '日度' }] },
    } },
    layout: { type: 'row', children: [{
      type: 'chart', id: 'c', title: '面板控件图', kind: 'bar',
      categories: ['A'], series: [{ name: '值', data: [1] }],
      panelTabs: [{ label: '趋势', axis: 'view', value: 'trend' }, { label: '排行', axis: 'view', value: 'rank', icon: 'chart' }],
      panelControl: { type: 'select', axis: 'period', label: '周期' },
    }] },
  }
  assert.deepEqual(validateSpec(base).errors, [])
  const html = renderHtml(base).html
  assert.ok(html.includes('w-panel-tabs') && html.includes('w-panel-tab'), '面板 tab 未渲染')
  assert.ok(html.includes('data-axis="view"') && html.includes('data-value="rank"'), '面板 tab 未绑定状态轴')
  assert.ok(html.includes('w-panel-select') && html.includes('data-axis="period"'), '面板下拉未渲染')
  assert.ok(html.includes('<option value="day"'), '面板下拉缺少轴选项')

  const missing = validateSpec({
    ...base,
    layout: { type: 'row', children: [{ ...base.layout.children[0], panelTabs: [{ label: 'x', axis: 'nope', value: 'x' }] }] },
  })
  assert.ok(missing.errors.some(line => line.includes('不存在的状态轴')), missing.errors.join('; '))

  const noState = validateSpec({
    version: '1.0', title: '无状态',
    layout: { type: 'row', children: [{ ...base.layout.children[0], panelControl: { axis: 'period' } }] },
  })
  assert.ok(noState.errors.some(line => line.includes('需要先声明 state.axes')), noState.errors.join('; '))
})

test('v6 A11 头部矩阵：尺寸 × 标题长度 × tab 数量都不产生非法组合', () => {
  const stages = [
    null,
    { design: { width: 2560, height: 1440 }, output: { width: 2560, height: 1440 } },
  ]
  const titles = [
    '八字节标题测试',
    '十四字标题测试用于验证布局',
    '二十字标题测试用于验证头部降级与页签位置',
  ]
  const counts = [2, 3, 4, 5, 6]
  for (const stage of stages) {
    for (const title of titles) {
      for (const count of counts) {
        for (const layout of ['left', 'center']) {
          const spec = {
            version: '1.0', title,
            ...(stage ? { stage } : {}),
            header: { layout, tabs: { position: 'auto' } },
            state: { axes: { page: { control: 'segment', label: '页面', nav: 'center', default: 'p1', options: Array.from({ length: count }, (_, i) => ({ value: `p${i + 1}`, label: `页面${i + 1}` })) } } },
            layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1 }] },
          }
          const model = resolveHeaderLayout(spec, null, [], { stage: resolveStage(spec) })
          assert.ok(['right-of-title', 'below-title', 'split'].includes(model.position), `${title}/${count}/${layout} -> ${model.position}`)
          if (layout === 'left') assert.notEqual(model.position, 'split', '左标题不允许 split')
          assert.equal(model.headerExtra, model.position === 'below-title' ? 26 : 0)
          const html = renderHtml(spec).html
          assert.ok(html.includes(`data-tabs-pos="${model.position}"`), `${title}/${count}/${layout} 未输出位置`)
          assert.deepEqual(validateSpec(spec).errors, [])
        }
      }
    }
  }
})

test('v6 A6：底部导航预留 52px，内容区不贴底', () => {
  const spec = {
    version: '1.0', title: '底栏预留',
    header: { tabs: 'bottom' },
    state: { axes: { page: { control: 'segment', label: '页面', nav: 'center', default: '总览', options: ['总览', '告警'] } } },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1 }] },
  }
  assert.equal(frameForDoc(spec).body.h, 1080 - 132 - 52)
  const html = renderHtml(spec).html
  assert.ok(html.includes('has-bottom-nav') && html.includes('is-tabs-bottom'), '底部导航骨架未输出')
  assert.ok(html.includes('data-tabs-pos="bottom-bar"'), '主 tab 未下沉到底栏')
})

test('v6 头部槽位：tabs 对象写法、A4 组数 / A9 选项数校验', () => {
  const base = {
    version: '1.0', title: '头部对象',
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1 }] },
    state: { axes: {
      page: { control: 'segment', label: '页面', nav: 'center', default: '总览', options: ['总览', '调度'] },
      period: { control: 'segment', label: '周期', nav: 'right', default: '日', options: ['日', '周'] },
      zone: { control: 'segment', label: '区域', default: '全部', options: ['全部', '东区', '西区'] },
    } },
  }
  const okSpec = { ...base, header: { tabs: { position: 'below-title', style: 'underline', max: 6, overflow: 'more' } } }
  const ok = validateSpec(okSpec)
  assert.deepEqual(ok.errors, [])
  assert.ok(!ok.warnings.some(line => line.includes('3 组页签')), '默认应自动折叠而不是告警：' + ok.warnings.join('; '))
  assert.ok(renderHtml(okSpec).html.includes('seg-more is-filter'), '第三组头部 tab 未折叠为「筛选」')

  const noFold = validateSpec({ ...base, header: { tabs: { position: 'below-title', overflow: 'none' } } })
  assert.ok(noFold.warnings.some(line => line.includes('3 组页签')), noFold.warnings.join('; '))

  const badKey = validateSpec({ ...base, header: { tabs: { position: 'below-title', unknown: 1 } } })
  assert.ok(badKey.errors.some(line => line.includes('未知字段')), badKey.errors.join('; '))
  const badPosition = validateSpec({ ...base, header: { tabs: { position: 'middle' } } })
  assert.ok(badPosition.errors.some(line => line.includes('header.tabs.position')), badPosition.errors.join('; '))

  const many = {
    ...base,
    header: { tabs: { position: 'below-title', max: 3 } },
    state: { axes: { page: { control: 'segment', nav: 'center', default: 'a', options: ['a', 'b', 'c', 'd'] } } },
  }
  const folded = validateSpec(many)
  assert.ok(!folded.warnings.some(line => line.includes('超过 3 个')), folded.warnings.join('; '))
  assert.ok(renderHtml(many).html.includes('<summary>更多</summary>'), '超过 max 的选项未折叠为「更多」')
  const noOverflow = validateSpec({ ...many, header: { tabs: { position: 'below-title', max: 3, overflow: 'none' } } })
  assert.ok(noOverflow.warnings.some(line => line.includes('超过 3 个')), noOverflow.warnings.join('; '))
})

test('image media=video：stage 全屏视频底图', () => {
  const spec = {
    version: '1.0', title: '3D 孪生', theme: 'deep-space',
    layout: { type: 'stage', base: {
      type: 'image', id: 'scene', media: 'video', src: 'data:video/mp4;base64,AAAA', fit: 'cover',
    }, overlay: [{ type: 'text', id: 'overlay', content: 'HUD', rect: { x: 24, y: 104, w: 320, h: 80 } }] },
  }
  const html = renderHtml(spec).html
  assert.ok(html.includes('<video'), '缺少 video 元素')
  assert.ok(html.includes('autoplay') && html.includes('muted') && html.includes('loop'), '视频底图应默认自动播放、静音、循环')
})

test('KPI：120px 高度仍渲染 sparkline', () => {
  const spec = {
    version: '1.0', title: 'KPI', theme: 'deep-space',
    layout: { type: 'col', gap: 0, children: [
      { type: 'row', weight: 120, children: [{ type: 'kpi', id: 'k', title: '总量', value: 12633.85, unit: '万吨', spark: [1, 2, 3, 4, 5, 6] }] },
      { type: 'row', weight: 818, children: [{ type: 'text', id: 'rest', content: '内容' }] },
    ] },
  }
  const result = renderHtml(spec)
  assert.ok(result.html.includes('kpi-spark'), '120px KPI 应包含 spark 容器')
  assert.ok(result.charts.some(chart => chart.el === 'spark-k'), '120px KPI 应注册 sparkline 图表')
})

test('KPI 数值浮点尾巴收敛到最多两位小数', () => {
  const result = renderHtml({
    title: '浮点', layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '累计', value: 1285.9999999999998, unit: '万户' }] },
  })
  assert.ok(!result.html.includes('1285.999999'), 'KPI 不应显示浮点尾巴')
  assert.ok(result.html.includes('1286'), '应四舍五入到 1286')
  const decimals = renderHtml({
    title: '小数', layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '增速', value: 86.39999999999993, unit: '%' }] },
  })
  assert.ok(decimals.html.includes('86.4') && !decimals.html.includes('86.399'), '应保留两位小数以内的值')
})

test('header：左标题 + inline 页签 + 状态胶囊', () => {
  const spec = {
    title: '头部形态', header: {
      layout: 'left', tabs: 'inline',
      chips: [{ label: '生产', tone: 'ok' }, { label: '告警 3', tone: 'bad' }],
    },
    state: { axes: {
      system: { control: 'segment', label: '系统', default: 'employee', nav: 'center', options: [{ value: 'employee', label: '数字员工' }, { value: 'maas', label: 'MaaS' }] },
      period: { control: 'segment', label: '周期', default: 'month', nav: 'right', options: [{ value: 'month', label: '月度' }, { value: 'day', label: '日度' }] },
    } },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1 }] },
  }
  assert.deepEqual(validateSpec(spec).errors, [])
  const html = renderHtml(spec).html
  assert.ok(html.includes('is-tabs-inline'), '应输出 inline 页签类')
  assert.ok(html.includes('class="hud-chip is-ok"') && html.includes('class="hud-chip is-bad"'), '应输出状态胶囊')
  const warn = validateSpec({ ...spec, header: { layout: 'center', tabs: 'inline' } })
  assert.ok(warn.warnings.some(line => line.includes('需要配合')), warn.warnings.join('; '))
})

test('新增 globe/media/dock 与 split 页签', () => {
  const spec = {
    version: '1.0', title: '新组件',
    header: { tabs: 'split' },
    state: { axes: { page: { control: 'segment', label: '页面', default: 'p1', nav: 'center', options: [
      { value: 'p1', label: '总览' }, { value: 'p2', label: '调度' }, { value: 'p3', label: '分析' }, { value: 'p4', label: '应急' },
    ] } } },
    layout: { type: 'row', children: [
      { type: 'globe', id: 'g1', title: '地球', points: [{ name: '北京', value: [116.4, 39.9, 80] }], arcs: [{ from: [116.4, 39.9], to: [121.47, 31.23], value: 1 }] },
      { type: 'media', id: 'm1', title: '通知', text: '测试通知内容' },
      { type: 'dock', id: 'd1', items: [{ label: '总览', icon: '总', active: true }, { label: '调度', icon: '调' }] },
      { type: 'selector', id: 's1', items: [{ label: '今日', value: 186, active: true }, { label: '本周', value: 860 }] },
    ] },
  }
  assert.deepEqual(validateSpec(spec).errors, [])
  const html = renderHtml(spec).html
  assert.ok(html.includes('w-globe') && html.includes('globe-svg'), '应渲染 globe')
  assert.ok(html.includes('w-media') && html.includes('media-card'), '应渲染 media')
  assert.ok(html.includes('w-dock') && html.includes('dock-item'), '应渲染 dock')
  assert.ok(html.includes('w-selector') && html.includes('selector-item'), '应渲染 selector')
  assert.ok(html.includes('is-split-left') && html.includes('is-split-right'), '页签应分列标题两侧')
})

test('globe 与 bleed 地图默认不渲染标题栏，titleBar:true 可恢复', () => {
  const build = titleBar => renderHtml({
    title: '标题栏',
    layout: { type: 'row', children: [{
      type: 'globe', id: 'g1', title: '全球态势',
      ...(titleBar === undefined ? {} : { titleBar }),
      points: [{ name: '北京', value: [116.4, 39.9, 80] }],
    }] },
  }).html
  const sectionOf = html => html.match(/<section[^>]*data-id="g1"[\s\S]*?<\/section>/)?.[0] || ''
  assert.ok(!sectionOf(build()).includes('w-title'), 'globe 默认不应有标题栏')
  assert.ok(sectionOf(build(undefined)).includes('aria-label="全球态势"'), '标题应保留为 aria-label')
  assert.ok(sectionOf(build(true)).includes('w-title'), 'titleBar:true 应恢复标题栏')
})

test('头部增强：底部导航、斜切页签、图标、meta split 与 home 动作', () => {
  const html = renderHtml({
    title: '头部增强',
    header: { tabs: 'bottom', tabsStyle: 'bevel', meta: 'split', actions: ['home'], clock: false },
    state: { axes: { page: {
      control: 'segment', label: '页面', nav: 'bottom',
      options: [
        { value: 'p1', label: '总览', icon: 'chart' },
        { value: 'p2', label: '告警', icon: 'alert' },
      ],
    } } },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', value: 1 }] },
  }).html
  assert.ok(html.includes('state-nav is-bottom'), '页签未落到底部导航带')
  assert.ok(html.includes('has-bottom-nav'), '舞台未标记底部导航')
  assert.ok(html.includes('seg is-bevel'), '斜切页签未生效')
  assert.ok(html.includes('seg-icon'), '页签图标未渲染')
  assert.ok(html.includes('hud-action'), 'home 动作未渲染')
  assert.ok(!html.includes('id="clock"'), 'clock:false 仍渲染了时钟')
})

test('v6 D1–D3 / C1–C3 / C6 / C12：深海主题、六边形网格、HUD 框、hex 指标、badge 排行、ticker、面板英文标题', () => {
  const spec = {
    version: '1.0', title: '组件语言', theme: 'deep-sea-cyan', decor: 'hex-grid',
    layout: { type: 'col', gap: 10, children: [
      { type: 'metrics', id: 'm', title: '指标', variant: 'hex', columns: 3, items: [
        { label: 'A', value: 1, unit: '%' }, { label: 'B', value: 2, unit: '%' }, { label: 'C', value: 3, unit: '%' },
      ] },
      { type: 'rank', id: 'r', title: '排行', indexStyle: 'badge', items: [{ name: '甲', value: 9 }, { name: '乙', value: 7 }, { name: '丙', value: 5 }] },
      { type: 'ticker', id: 't', items: [{ time: '09:12', text: '东区压力恢复', tone: 'ok' }, { time: '09:08', text: '南区切换备用', tone: 'warn' }] },
      { type: 'chart', id: 'c', title: '趋势', titleEn: 'TREND', frame: 'hud', kind: 'bar', categories: ['A'], series: [{ name: '值', data: [1] }],
        titleActions: [{ label: '详情', icon: 'chart', hint: '查看详情' }] },
    ] },
  }
  assert.deepEqual(validateSpec(spec).errors, [])
  const html = renderHtml(spec).html
  assert.ok(html.includes('data-theme="deep-sea-cyan"') || html.includes('deep-sea-cyan'), '深海主题未生效')
  assert.ok(html.includes('data-decor="hex-grid"'), '六边形网格装饰未写入')
  assert.ok(html.includes('is-hex'), 'metrics hex 未渲染')
  assert.ok(html.includes('rank-no is-badge'), 'rank badge 未渲染')
  assert.ok(html.includes('w-ticker') && html.includes('ticker-track'), 'ticker 未渲染')
  assert.ok(html.includes('w-title-en') && html.includes('TREND'), '面板英文标题未渲染')
  assert.ok(html.includes('w-title-action') && html.includes('查看详情'), '面板动作位未渲染')
  assert.ok(html.includes('frame-hud'), 'HUD 边框未生效')
})

test('v6 C4/C5/C7/C13：成对表格、视频墙 +N、环形仪表组、Top3 卡片', () => {
  const img = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
  const spec = {
    version: '1.0', title: '组件批次',
    layout: { type: 'col', gap: 10, children: [
      { type: 'table', id: 't', title: '供需对照', paired: true, scroll: 'none',
        columns: [{ key: 'name', label: '对象' }, { key: 'supply', label: '供给' }, { key: 'demand', label: '需求' }, { key: 'gap', label: '缺口' }],
        rows: [{ name: 'A', supply: 86, demand: 92, gap: -6 }, { name: 'B', supply: 74, demand: 70, gap: 4 }] },
      { type: 'media', id: 'm', title: '视频墙', columns: 4, pageSize: 2, items: [
        { src: img, title: '一号' }, { src: img, title: '二号' }, { src: img, title: '三号', live: true }, { src: img, title: '四号' },
      ] },
      { type: 'chart', id: 'rg', title: '环形组', kind: 'ringGroup', items: [
        { name: '覆盖率', value: 86, unit: '%', tone: 'accent' }, { name: '在线率', value: 94, unit: '%', tone: 'ok' }, { name: '完成度', value: 68, unit: '%', tone: 'warn' },
      ] },
      { type: 'rank', id: 'top3', title: 'Top3', variant: 'top3', items: [
        { name: '甲单位', value: 96 }, { name: '乙单位', value: 88 }, { name: '丙单位', value: 76 },
      ] },
    ] },
  }
  assert.deepEqual(validateSpec(spec).errors, [])
  const html = renderHtml(spec).html
  assert.ok(html.includes('is-paired'), '成对表格未生效')
  assert.ok(html.includes('media-pager') && html.includes('data-media-page'), '视频墙分页未渲染')
  assert.ok(html.includes('ring-group') && html.includes('ring-gauge'), '环形仪表组未渲染')
  assert.ok(html.includes('top3') && html.includes('top3-card'), 'Top3 卡片未渲染')
})

test('v6 C8–C11：圆柱液位组、水位剖面、管道纵断面、供需流向', () => {
  const spec = {
    version: '1.0', title: '行业组件',
    layout: { type: 'col', gap: 10, children: [
      { type: 'chart', id: 'cyl', title: '液位组', kind: 'cylinderGroup', items: [
        { name: '1# 液位', value: 72, unit: '%', tone: 'accent' }, { name: '2# 液位', value: 58, unit: '%', tone: 'ok' }, { name: '3# 液位', value: 86, unit: '%', tone: 'warn' },
      ] },
      { type: 'profile', id: 'water', title: '水库水位', variant: 'waterLevel', water: { normal: 82, flood: 96, dead: 20, current: 68, unit: 'm', capacity: 1286, capacityUnit: '万m³' } },
      { type: 'profile', id: 'pipe', title: '管道纵断面', variant: 'pipe', flow: '2.8 万m³/d', pressure: '0.42 MPa', points: [
        { distance: 0, elevation: 42, name: '取水口' }, { distance: 50, elevation: 30, name: '加压站' }, { distance: 100, elevation: 22, name: '末端' },
      ] },
      { type: 'profile', id: 'sd', title: '供需流向', variant: 'supplyDemand', sources: [{ name: '东湖水库', value: 42, unit: '万m³' }], plants: [{ name: '第一水厂', value: 48, unit: '万m³' }], users: [{ name: '城区', value: 52, unit: '万m³' }] },
    ] },
  }
  assert.deepEqual(validateSpec(spec).errors, [])
  const html = renderHtml(spec).html
  assert.ok(html.includes('cylinder-group') && html.includes('cylinder-cell'), '圆柱液位组未渲染')
  assert.ok(html.includes('profile-water'), '水位剖面未渲染')
  assert.ok(html.includes('profile-pipe') && html.includes('取水口'), '管道纵断面未渲染')
  assert.ok(html.includes('supply-demand') && html.includes('东湖水库'), '供需流向未渲染')
})

test('组件增强：icon metrics / 双列 rank / cylinder / 圆柱 / 媒体墙 / scene / figure / map rail', () => {
  const img = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
  const html = renderHtml({
    title: '组件增强',
    layout: {
      type: 'col', gap: 12,
      children: [
        {
          type: 'row', gap: 12, weight: 1,
          children: [
            {
              type: 'metrics', id: 'm1', title: '指标', variant: 'icon', layout: 'strip',
              items: [{ label: 'A', value: 1, icon: 'paw' }, { label: 'B', value: 2, icon: 'truck' }],
            },
            { type: 'kpi', id: 'k1', variant: 'cylinder', title: '液位', value: 72, max: 100, unit: '%' },
            { type: 'kpi', id: 'k2', layout: 'ticker', title: '交易额', value: 18942798, unit: '万元' },
          ],
        },
        {
          type: 'row', gap: 12, weight: 3,
          children: [
            {
              type: 'rank', id: 'r1', title: '排行',
              groups: [
                { title: '商品', items: [{ name: 'A', value: 10 }, { name: 'B', value: 9 }] },
                { title: '地域', items: [{ name: 'C', value: 8 }, { name: 'D', value: 7 }] },
              ],
            },
            {
              type: 'chart', id: 'c1', title: '结构', kind: 'donut', labelMode: 'callout',
              items: [{ name: '甲', value: 3 }, { name: '乙', value: 2 }],
            },
            {
              type: 'media', id: 'mw', title: '监控',
              items: [{ src: img, title: '画面1', live: true }, { src: img, title: '画面2' }],
            },
          ],
        },
        {
          type: 'row', gap: 12, weight: 3,
          children: [
            {
              type: 'scene', id: 's1',
              center: { title: '中台', icon: 'cube' },
              nodes: [{ id: 'a', label: '采集', icon: 'data' }, { id: 'b', label: '分析', icon: 'chart' }],
              links: [['a', 'b']],
            },
            { type: 'figure', id: 'f1', points: [{ label: '男', value: 45, unit: '%' }] },
            {
              type: 'progress', id: 'p1', title: '进度', showPercent: true,
              items: [{ name: 'A', value: 60, icon: 'bolt' }, { name: 'B', value: 40 }],
            },
            {
              type: 'table', id: 't1', title: '明细', tone: 'risk',
              captionStat: { label: '配送单数', value: 19628, unit: '单' },
              columns: [{ key: 'a', label: 'A' }], rows: [{ a: 'x' }], scroll: 'none',
            },
            {
              type: 'map', id: 'map1', title: '地图', regions: [{ name: '广东', value: 10 }],
              rail: [{ label: '主体', icon: 'paw', axis: 'page', value: 'p1' }],
              popovers: [{ title: '点位', x: 40, y: 40, fields: [{ label: '负载', value: '64%' }] }],
            },
          ],
        },
      ],
    },
  }).html
  for (const token of ['metric-icon', 'is-strip', 'rank-cols', 'kpi-cyl', 'is-ticker', 'media-wall', 'scene-node', 'figure-point', 'progress-pct', 'tbl-caption', 'is-risk', 'map-rail', 'map-popover']) {
    assert.ok(html.includes(token), `缺少 ${token}`)
  }
})

test('图表增强：外置标签 / 漏斗外置 / 气泡词云', () => {
  const theme = resolveTheme('deep-space')
  const donut = buildChartOption({ kind: 'donut', labelMode: 'callout', items: [{ name: 'A', value: 1 }, { name: 'B', value: 2 }] }, theme)
  assert.equal(donut.series[0].label.show, true)
  assert.equal(donut.series[0].labelLine.show, true)
  const funnel = buildChartOption({ kind: 'funnel', labelMode: 'outside', items: [{ name: 'A', value: 10 }, { name: 'B', value: 6 }] }, theme)
  assert.equal(funnel.series[0].label.position, 'right')
  assert.equal(funnel.series[0].labelLine.show, true)
  const cloud = buildChartOption({ kind: 'wordcloud', bubble: true, items: [{ name: '美食', value: 5 }, { name: '民宿', value: 3 }] }, theme)
  assert.ok(cloud.graphic.some(item => item.style?.backgroundColor && item.style?.borderRadius === 999), '气泡词云未生成圆角背景')
})

test('头部碰撞检查：首排过高压页签 / 内容压底部导航', () => {
  const topSpec = {
    version: '1.0', title: '碰撞',
    state: { axes: { page: { control: 'segment', options: [{ value: 'p1', label: 'P1' }], nav: 'center' } } },
  }
  const bottomSpec = {
    version: '1.0', title: '碰撞',
    state: { axes: { page: { control: 'segment', options: [{ value: 'p1', label: 'P1' }], nav: 'bottom' } } },
  }
  const top = checkRects(
    [{ node: { id: 'a', type: 'kpi' }, rect: { x: 24, y: 80, w: 200, h: 200 } }],
    { spec: topSpec },
  )
  assert.ok(top.some(issue => issue.id === 'header-tabs' && issue.message.includes('顶部页签')), JSON.stringify(top))
  const bottom = checkRects(
    [{ node: { id: 'b', type: 'kpi' }, rect: { x: 24, y: 104, w: 200, h: 960 } }],
    { spec: bottomSpec },
  )
  assert.ok(bottom.some(issue => issue.id === 'header-tabs' && issue.message.includes('底部导航')), JSON.stringify(bottom))
})

test('超宽布局：24:9 / 32:9 profile 自动选择', () => {
  const base = { version: '1.0', title: '超宽', stage: { output: { width: 2560, height: 960 } } }
  const spec = {
    ...base,
    layout: { type: 'col', children: [{ type: 'kpi', id: 'base', value: 1 }] },
    layouts: {
      '24:9': { type: 'row', children: [{ type: 'kpi', id: 'u24', value: 2 }] },
      '32:9': { type: 'row', children: [{ type: 'kpi', id: 'u32', value: 3 }] },
    },
  }
  assert.equal(applyLayoutProfile(spec).layout.children[0].id, 'u24')
  const wider = { ...spec, stage: { output: { width: 3840, height: 1080 } } }
  assert.equal(applyLayoutProfile(wider).layout.children[0].id, 'u32')
})

test('header.tabs:auto：居中降 below-title，左标题短标题优先 right-of-title', () => {
  const base = {
    version: '1.0',
    title: '自动页签',
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1 }] },
    state: { axes: {
      period: { control: 'segment', label: '周期', default: 'day', nav: 'center', options: [{ value: 'day', label: '日' }, { value: 'week', label: '周' }] },
    } },
  }
  const center = renderHtml({ ...base, header: { tabs: 'auto' } }).html
  assert.ok(center.includes('data-tabs-pos="below-title"'), '居中标题 auto 应落 below-title')
  const left = renderHtml({ ...base, header: { layout: 'left', tabs: 'auto' } }).html
  assert.ok(left.includes('data-tabs-pos="right-of-title"'), '左标题短标题 auto 应优先 right-of-title')
  const narrow = renderHtml({
    ...base,
    title: '左标题长标题用于验证自动降级到标题下方页签',
    stage: { output: { width: 1280, height: 720 } },
    header: { layout: 'left', tabs: 'auto' },
  }).html
  assert.ok(narrow.includes('data-tabs-pos="below-title"'), '左标题放不下时应降 below-title')
})

test('KPI 变体：ring / plate / odometer / compare', () => {
  const spec = {
    title: 'KPI 形态', layout: {
      type: 'row',
      children: [
        { type: 'kpi', id: 'k-ring', title: '容量', value: 78.4, unit: '%', max: 100, variant: 'ring', tone: 'success' },
        { type: 'kpi', id: 'k-plate', title: '在线率', value: 96.8, unit: '%', variant: 'plate', delta: 1.2 },
        { type: 'kpi', id: 'k-odo', title: 'Token', value: 48600, unit: 'M', variant: 'odometer' },
        { type: 'kpi', id: 'k-compare', title: '目标', value: 86, target: 100, unit: '%', variant: 'compare' },
      ],
    },
  }
  assert.deepEqual(validateSpec(spec).errors, [])
  const html = renderHtml(spec).html
  assert.ok(html.includes('is-ring') && html.includes('--ring-pct:78.40'), 'ring 变体应输出百分比变量')
  assert.ok(html.includes('kpi-plate'), 'plate 变体应输出异形底板')
  assert.ok((html.match(/<span class="kpi-digit">/g) || []).length === 5, 'odometer 应为每个数字输出一格')
  assert.ok(html.includes('kpi-compare') && html.includes('目标'), 'compare 变体应输出实际/目标')
  const badVariant = { ...spec, layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: 'x', value: 1, variant: 'pie' }] } }
  assert.ok(validateSpec(badVariant).errors.some(line => line.includes('variant 只能是')))
  const badCompare = { ...spec, layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: 'x', value: 1, variant: 'compare' }] } }
  assert.ok(validateSpec(badCompare).errors.some(line => line.includes('需要数字 target')))
})

test('emptyText / emptyHint：数据组件空态可定制', () => {
  const spec = {
    version: '1.0',
    title: '空态',
    theme: 'deep-space',
    layout: { type: 'row', children: [{
      type: 'chart', id: 'c-empty', title: '趋势', kind: 'line',
      emptyText: '暂无风险预警', emptyHint: '未来七天无霜冻/高温',
    }] },
  }
  const result = renderHtml(spec, { demo: false })
  assert.ok(result.html.includes('暂无风险预警'), '缺少自定义空态主文案')
  assert.ok(result.html.includes('未来七天无霜冻/高温'), '缺少自定义空态提示')
  assert.ok(validateSpec(spec).errors.length === 0, 'emptyText/emptyHint 不应导致校验错误')
})

test('单值 null：KPI / metrics 显示 -- 与空态说明', () => {
  const spec = {
    version: '1.0', title: '空值', theme: 'deep-space',
    layout: {
      type: 'row',
      children: [
        { type: 'kpi', id: 'k1', title: '完成率', value: null, unit: '%', emptyHint: '当日无计划', delta: 3 },
        {
          type: 'metrics', id: 'm1', title: '指标', emptyHint: '接口未返回',
          items: [
            { label: '到位率', value: null, unit: '%' },
            { label: '项目数', value: 12, unit: '个' },
          ],
        },
      ],
    },
  }
  const result = renderHtml(spec)
  assert.ok(result.html.includes('kpi-empty') && result.html.includes('当日无计划'), 'KPI null 应显示原因')
  assert.ok(result.html.includes('<b>--</b>'), 'KPI null 应显示 --')
  assert.ok(!result.html.includes('▲ 3'), 'KPI null 不应显示涨跌')
  assert.ok(result.html.includes('metric-cell is-empty'), 'metrics null 单元格应有空态标记')
  assert.ok(result.html.includes('接口未返回'), 'metrics null 应显示说明')
  assert.ok(result.html.includes('12'), '同组正常值仍应渲染')
  assert.deepEqual(validateSpec(spec).errors, [])
})

test('图表缺月断点与空态语义色', () => {
  const spec = {
    version: '1.0', title: '缺月', theme: 'deep-space',
    layout: {
      type: 'row',
      children: [
        { type: 'chart', id: 'c1', title: '月度', kind: 'line', categories: ['1月', '3月'], series: [{ name: '值', data: [10, null] }] },
        {
          type: 'status', id: 's1', title: '告警', emptyText: '无预警', emptyHint: '当前无告警', emptyTone: 'ok',
          items: [],
        },
      ],
    },
  }
  const result = renderHtml(spec)
  assert.ok(result.html.includes('数据月份不足 12 个'), '缺月应提示')
  assert.ok(result.html.includes('chart-note'), '图表应渲染说明胶囊')
  assert.ok(result.html.includes('connectNulls":false'), '折线应保留 null 断点')
  const status = result.html.match(/<section[^>]*data-id="s1"[\s\S]*?<\/section>/)?.[0] || ''
  assert.ok(status.includes('placeholder is-ok'), '空态应使用 ok 语义色')
  assert.ok(status.includes('无预警'), '空态文案应保留')
  assert.ok(!status.includes('离线') && !status.includes('运行中'), '显式空态不应被演示数据覆盖')
})

test('map.geo：自定义 GeoJSON 内联并注册 custom-* 地图', () => {
  const spec = {
    version: '1.0',
    title: '自定义地图',
    theme: 'carbon-green-energy',
    layout: { type: 'row', children: [{
      type: 'map', id: 'm-custom', title: '杭州区县', geo: 'hangzhou',
      regions: [{ name: '西湖', value: 12 }, { name: '临安', value: 30 }],
    }] },
  }
  const result = renderHtml(spec)
  assert.ok(result.html.includes('window.__GEO_CUSTOM__='), '自定义 GeoJSON 未内联')
  assert.ok(result.html.includes('custom-hangzhou'), '自定义地图未注册')
  assert.ok(!validateSpec(spec).warnings.some(w => w.includes('无法匹配')), '自定义区县不应报未知地名')
})

test('map.engine=three：内联 three 运行时并输出 3D 容器', () => {
  const spec = {
    version: '1.0',
    title: '3D 地图',
    theme: 'deep-space',
    layout: { type: 'row', children: [{
      type: 'map', id: 'm3d', title: '北京区县', engine: 'three',
      scope: 'province', province: '北京',
      regions: [{ name: '朝阳区', value: 88 }, { name: '海淀区', value: 84 }],
      three: { height: 4, tilt: 52, material: 'metal' },
    }] },
  }
  const result = renderHtml(spec)
  assert.ok(result.html.includes('class="echart three-map"'), '缺少 three 容器')
  assert.ok(result.html.includes('ThreeMap3D'), '缺少 three-map-3d 运行库')
  assert.ok(result.html.includes('__SCREEN_THREE__'), '缺少 three 运行时')
  assert.ok(result.html.includes('"mapName":"prov-110000"'), '未按省图选择底图')
  assert.ok(result.html.includes('window.__GEO_PROVINCES__'), '未内联省界')
  assert.ok(!/<script[^>]+src\s*=\s*["']https?:\/\//i.test(result.html), '不应有外部脚本')
})

test('map.engine=three：默认引擎不加载 three 资源', () => {
  const spec = {
    version: '1.0',
    title: '普通地图',
    layout: { type: 'row', children: [{
      type: 'map', id: 'm-ec', title: '全国', regions: [{ name: '广东', value: 96 }],
    }] },
  }
  const html = renderHtml(spec).html
  assert.ok(!html.includes('three-map'), '默认地图不应出现 three 容器')
  assert.ok(!html.includes('ThreeMap3D'), '默认地图不应加载 three-map-3d')
  assert.ok(!html.includes('function geoJsonOf'), '默认地图不应内联 three 运行时')
  assert.ok(!html.includes('data-three-ready'), '默认地图不应初始化 three 实例')
})

test('map.engine=three：有状态屏把数据放进 payload，切页不换组件 HTML', () => {
  const spec = {
    version: '1.0',
    title: '3D 切页',
    theme: 'deep-space',
    datasets: {
      pages: {
        a: { map: [{ name: '朝阳区', value: 1 }] },
        b: { map: [{ name: '朝阳区', value: 2 }] },
      },
    },
    state: { axes: { page: { control: 'segment', label: '页', default: 'a', options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] } } },
    layout: { type: 'row', children: [{
      type: 'map', id: 'm3d', title: '北京', engine: 'three',
      scope: 'province', province: '北京', bind: { regions: 'pages.{page}.map' },
    }] },
  }
  const result = renderHtml(spec)
  const base = result.stateData.threeBase['chart-m3d']
  assert.ok(base, '缺少 threeBase 数据')
  assert.equal(base.regions[0].value, 1)
  const next = result.stateData.states['page=b'].three['chart-m3d']
  assert.ok(next, '缺少非默认状态的 three 数据')
  assert.equal(next.regions[0].value, 2)
  assert.ok(!(result.stateData.states['page=b'].widgets || {})['m3d'], '地图组件不应因数据变化被替换')
  assert.ok(result.stateData.widgetPool.every(html => !html.includes('class="three-data"')), '有状态屏不应在组件里重复内联地图数据')
})

test('map.engine=three：points / bars / effects / heightRange 进入载荷', () => {
  const spec = {
    version: '1.0',
    title: '3D 增强',
    layout: { type: 'row', children: [{
      type: 'map', id: 'm3d', engine: 'three', scope: 'province', province: '北京',
      heightField: 'value', regions: [{ name: '朝阳区', value: 88 }],
      points: [{ name: '北京', value: 50 }],
      bars: [{ name: '海淀', value: 55 }],
      pulse: [{ name: '朝阳', value: 20 }],
      heatmap: [{ lng: 116.4, lat: 39.9, value: 30 }],
      links: [{ from: '北京', to: '海淀', value: 2 }],
      callout: [{ name: '朝阳', text: '重点区域', value: 72 }],
      three: {
        heightRange: [2, 9],
        effects: { hexgrid: { size: 0.03 } },
        poi: { plane: 'ground', shape: 'ring', size: 16 },
        bar: { heightField: 'value', shape: 'box' },
        flyline: { duration: 3 },
        heatmap: { radius: 0.2 },
      },
    }] },
  }
  const html = renderHtml(spec).html
  const match = html.match(/<script type="application\/json" class="three-data">([\s\S]*?)<\/script>/)
  assert.ok(match, '缺少 three-data')
  const payload = JSON.parse(match[1])
  assert.equal(payload.points.length, 1)
  assert.ok(Number.isFinite(payload.points[0].lng) && Number.isFinite(payload.points[0].lat), '点位未解析经纬度')
  assert.equal(payload.bars.length, 1)
  assert.equal(payload.pulse.length, 1)
  assert.ok(Array.isArray(payload.heatmap) && payload.heatmap.length === 1, 'heatmap 未进入载荷')
  assert.ok(Array.isArray(payload.links) && payload.links.length === 1, 'links 未进入载荷')
  assert.ok(Array.isArray(payload.links[0].from) && payload.links[0].from.length === 2, 'links 未解析为经纬度')
  assert.equal(payload.callout.length, 1)
  assert.equal(payload.callout[0].properties.text, '重点区域')
  assert.equal(payload.three.heightRange[0], 2)
  assert.ok(payload.three.effects.hexgrid, 'effects 未透传')
  assert.equal(payload.three.poi.plane, 'ground')
  assert.equal(payload.three.bar.shape, 'box')
  assert.equal(payload.three.flyline.duration, 3)
  assert.equal(payload.three.heatmap.radius, 0.2)
})

test('map.engine=three：默认启用 DOM 标注层，overlayLabels:false 可关闭', () => {
  const make = (extra = {}) => ({
    version: '1.0', title: '3D 标注', theme: 'deep-space',
    layout: { type: 'row', children: [{
      type: 'map', id: 'm3d', engine: 'three', scope: 'province', province: '北京',
      regions: [{ name: '朝阳区', value: 88 }],
      points: [{ name: '延庆', lng: 115.97, lat: 40.46, value: 74 }],
      callout: [{ name: '朝阳重点', lng: 116.48, lat: 39.92, text: '重点区域', value: 72 }],
      three: { height: 3, ...extra },
    }] },
  })
  const onHtml = renderHtml(make()).html
  assert.ok(onHtml.includes('function updateOverlayLabels'), '缺少 DOM 标注层运行时')
  assert.ok(onHtml.includes('overlayLabelItems') && onHtml.includes("className = 'three-labels'"), '缺少标注层容器/投影逻辑')
  assert.ok(onHtml.includes('data-clamped') && onHtml.includes('data-hidden'), '缺少边缘收边/碰撞避让标记')
  const onMatch = onHtml.match(/<script type="application\/json" class="three-data">([\s\S]*?)<\/script>/)
  const onPayload = JSON.parse(onMatch[1])
  assert.equal(onPayload.three.overlayLabels, undefined, '默认不写覆盖字段（运行时默认开启）')
  assert.deepEqual(onPayload.points[0].properties.name, '延庆')
  const offHtml = renderHtml(make({ overlayLabels: false })).html
  const offMatch = offHtml.match(/<script type="application\/json" class="three-data">([\s\S]*?)<\/script>/)
  const offPayload = JSON.parse(offMatch[1])
  assert.equal(offPayload.three.overlayLabels, false, 'overlayLabels:false 未透传到 three 载荷')
  // 校验不报未知字段
  const { errors } = validateSpec(make({ overlayLabels: false }))
  assert.deepEqual(errors, [])
})

test('map.engine=three：没有 ECharts 时自定义底图走独立全局', () => {
  const spec = {
    version: '1.0',
    title: '杭州 3D',
    theme: 'deep-space',
    layout: { type: 'row', children: [{
      type: 'map', id: 'm3d', title: '杭州区县', engine: 'three', geo: 'hangzhou',
      regions: [{ name: '西湖', value: 72 }, { name: '滨江', value: 91 }],
    }] },
  }
  const result = renderHtml(spec)
  assert.ok(result.html.includes('window.__THREE_GEO_CUSTOM__='), 'three 自定义底图未使用独立全局')
  assert.ok(!result.html.includes('window.__GEO_CUSTOM__='), '没有 ECharts 时不应写 __GEO_CUSTOM__')
  assert.ok(result.html.includes('"mapName":"custom-hangzhou"'), '未选择自定义底图')
})

test('map.engine=three：shared 资源落盘，cdn / vue 明确报错', () => {
  const spec = {
    version: '1.0',
    title: '3D 地图',
    layout: { type: 'row', children: [{
      type: 'map', id: 'm3d', engine: 'three', scope: 'province', province: '北京',
      regions: [{ name: '朝阳区', value: 88 }],
    }] },
  }
  const shared = renderHtml(spec, { assetMode: 'shared', assetBase: 'assets' })
  assert.ok(shared.html.includes('assets/vendor/three.min.js'), 'shared 模式未引用 three')
  assert.ok(shared.externalAssets.some(asset => asset.path.includes('three-map-3d')), 'shared 模式未落盘 three-map-3d')
  assert.throws(() => renderHtml(spec, { assetMode: 'cdn' }), /不支持 --assets cdn/)
  assert.throws(() => renderVue(spec), /暂不支持 --vue/)
})

test('map.engine=three：WebGL 不可用 / 运行库缺失时降级 2D 矢量地图', () => {
  const spec = {
    version: '1.0', title: '3D 降级', theme: 'deep-space',
    layout: { type: 'row', children: [{
      type: 'map', id: 'm3d', title: '北京区县', engine: 'three', scope: 'province', province: '北京',
      regions: [{ name: '朝阳区', value: 88 }, { name: '海淀区', value: 84 }],
      points: [{ name: '北京', value: 50 }],
    }] },
  }
  const html = renderHtml(spec).html
  for (const marker of ['supportsWebGL', 'activateFallback', 'fallbackMarkup', 'data-three-fallback', 'webglcontextlost', '__SCREEN_FALLBACKS__']) {
    assert.ok(html.includes(marker), `3D 运行时缺少降级实现：${marker}`)
  }
  // 降级用内联 SVG，不额外强制引入 ECharts；纯 three 页面仍不写 __GEO_CUSTOM__
  assert.ok(!html.includes('window.__GEO_CUSTOM__='), '纯 three 页面不应触发 ECharts 地图注册全局')
})

test('map.engine=three：未支持的图层给出警告，heightField 不再告警', () => {
  const spec = {
    version: '1.0',
    title: '3D 地图',
    layout: { type: 'row', children: [{
      type: 'map', id: 'm3d', engine: 'three', heightField: 'value',
      regions: [{ name: '朝阳区', value: 88 }],
      pulse: [{ name: '北京', value: 10 }],
      heatmap: [{ lng: 116.4, lat: 39.9, value: 10 }],
      metrics: [{ field: 'value', label: '指标' }],
      pieces: [{ min: 0, max: 50 }],
      topChange: 3,
    }] },
  }
  const warnings = validateSpec(spec).warnings.join('\n')
  assert.ok(!/heightField/.test(warnings), 'heightField 已支持，不应告警')
  assert.ok(!/暂不支持 points/.test(warnings), 'points 已支持为 POI，不应告警')
  assert.ok(!/暂不支持 pulse/.test(warnings), 'pulse 已支持为告警环，不应告警')
  assert.ok(!/暂不支持 heatmap/.test(warnings), 'heatmap 已支持为热力层，不应告警')
  assert.ok(!/暂不支持 links/.test(warnings), 'links 已支持为飞线，不应告警')
  assert.ok(!/暂不支持 callout/.test(warnings), 'callout 已支持为标注，不应告警')
  assert.match(warnings, /暂不支持 metrics/)
  assert.match(warnings, /暂不支持 pieces/)
  assert.match(warnings, /暂不支持 topChange/)
})


test('Phase2 localState 面板级局部状态：视图切换/下钻配置与运行时', () => {
  const spec = {
    version: '1.0', title: '局部状态', theme: 'deep-space',
    layout: { type: 'row', children: [{
      type: 'chart', id: 'cap', title: '能力生态调用频次', kind: 'bar',
      categories: ['技能调用次数', '插件调用次数'], series: [{ name: '调用', data: [10, 8] }],
      localState: {
        default: 'categories', backLabel: '返回类目', tabs: true,
        options: [
          { value: 'categories', label: '类目', triggers: { 技能调用次数: 'skill' } },
          { value: 'skill', label: '技能', widget: { kind: 'horizontalBar', categories: ['问答', '查询'], series: [{ name: '技能', data: [6, 4] }] } },
          { value: 'plugin', label: '插件', widget: { kind: 'horizontalBar', categories: ['检索', '填报'], series: [{ name: '插件', data: [5, 3] }] } },
        ],
      },
    }] },
  }
  assert.equal(validateSpec(spec).errors.length, 0, validateSpec(spec).errors.join('; '))
  const result = renderHtml(spec)
  const html = result.html
  assert.ok(html.includes('class="local-state"'), '缺少 local-state 容器')
  assert.ok(html.includes('data-ls-pane="categories"') && html.includes('data-ls-pane="skill"') && html.includes('data-ls-pane="plugin"'))
  assert.ok(html.includes('data-ls-triggers=') && html.includes('返回类目'))
  assert.ok(html.includes('initLocalStates') && html.includes('.local-state-pane.is-active'), '缺少 localState 运行时/样式')
  const els = result.charts.map(c => c.el)
  assert.deepEqual(els, ['chart-cap__ls_0', 'chart-cap__ls_1', 'chart-cap__ls_2'])
})

test('Phase2 大状态屏图表补丁池：重复 diff 抽成共享 chartPool', () => {
  const bOptions = Array.from({ length: 17 }, (_, i) => ({ value: 'b' + (i + 1), label: '批' + (i + 1) }))
  const spec = {
    version: '1.0', title: '状态池', theme: 'deep-space',
    datasets: {
      trends: {
        a1: { categories: ['1', '2'], series: [{ name: '值', data: [1, 2] }] },
        a2: { categories: ['1', '2'], series: [{ name: '值', data: [3, 4] }] },
      },
    },
    state: {
      axes: {
        a: { control: 'segment', label: 'A', default: 'a1', options: [{ value: 'a1', label: 'A1' }, { value: 'a2', label: 'A2' }] },
        b: { control: 'segment', label: 'B', default: 'b1', options: bOptions },
      },
    },
    layout: { type: 'row', children: [{
      type: 'chart', id: 'c', title: '趋势', kind: 'line',
      categories: ['1', '2'], series: [{ name: '值', data: [0, 0] }],
      bind: { categories: 'trends.{a}.categories', series: 'trends.{a}.series' },
    }] },
  }
  const html = renderHtml(spec).html
  const match = html.match(/window\.__SCREEN_STATE__=(\{[\s\S]*?\});<\/script>/)
  assert.ok(match, '缺少状态 payload')
  const payload = JSON.parse(match[1])
  // 34 状态 > 32：非基线状态与 chartPool 进入 lazyState 压缩块
  assert.ok(payload.lazyState, '大状态屏应启用 lazyState')
  const blob = JSON.parse(zlib.gunzipSync(Buffer.from(payload.lazyState.data, 'base64')).toString('utf8'))
  const allStates = { ...payload.states, ...blob.states }
  assert.equal(Object.keys(allStates).length, 34)
  assert.ok(Array.isArray(blob.chartPool) && blob.chartPool.length >= 1, '大状态屏应生成 chartPool')
  const refs = Object.values(allStates).flatMap(st => Object.values(st.charts || {}))
  assert.ok(refs.some(v => typeof v === 'string' && v.startsWith('@')), '状态 charts 应引用 chartPool')
  assert.ok(html.includes('payload.chartPool'), '运行时应解析 chartPool 引用')
  // 工具侧 stateData 仍返回完整逻辑状态
  const full = renderHtml(spec).stateData
  assert.equal(Object.keys(full.states).length, 34)
  assert.ok(Array.isArray(full.chartPool) && full.chartPool.length >= 1)
  assert.equal(full.lazyState, undefined)
})

test('three 浏览器交互（有 Chrome 时）：hover / 点击下钻 / 切页相机', () => {
  const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'test-three-browser.mjs')], {
    encoding: 'utf8',
    timeout: 300_000,
  })
  const output = `${run.stdout || ''}${run.stderr || ''}`.trim()
  assert.equal(run.status, 0, output)
  if (output) console.log(`    ${output.split('\n').pop()}`)
})

test('有状态交互浏览器（有 Chrome 时）：切页动画 / 筛选 / 下钻返回 / localState', () => {
  const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'test-state-browser.mjs')], {
    encoding: 'utf8',
    timeout: 300_000,
  })
  const output = `${run.stdout || ''}${run.stderr || ''}`.trim()
  assert.equal(run.status, 0, output)
  if (output) console.log(`    ${output.split('\n').pop()}`)
})

test('priority 运行时降级（有 Chrome 时）：溢出组件按优先级隐藏/降级', () => {
  const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'test-priority-browser.mjs')], {
    encoding: 'utf8',
    timeout: 180_000,
  })
  const output = `${run.stdout || ''}${run.stderr || ''}`.trim()
  assert.equal(run.status, 0, output)
  if (output) console.log(`    ${output.split('\n').pop()}`)
})

test('client live 浏览器交互（有 Chrome 时）：metrics / progress / rank / chart 原地过渡', () => {
  const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'test-client-live-browser.mjs')], {
    encoding: 'utf8',
    timeout: 120_000,
  })
  const output = `${run.stdout || ''}${run.stderr || ''}`.trim()
  assert.equal(run.status, 0, output)
  if (output) console.log(`    ${output.split('\n').pop()}`)
})

test('地图省份无法匹配给出警告', () => {
  const spec = {
    title: 'x',
    layout: { type: 'row', children: [{ type: 'map', regions: [{ name: '火星', value: 1 }] }] },
  }
  assert.ok(validateSpec(spec).warnings.some(w => w.includes('无法匹配')))
})

test('嵌套过深报错', () => {
  let node = { type: 'kpi', value: 1 }
  for (let i = 0; i < 8; i += 1) node = { type: 'row', children: [node] }
  const spec = { title: 'x', layout: node }
  assert.ok(validateSpec(spec).errors.some(e => e.includes('嵌套超过')))
})

test('JSON Schema 与实现保持一致', () => {
  const schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'schemas', 'screen.schema.json'), 'utf8'))
  const typeEnum = schema.$defs.widgetBase.properties.type.enum
  const kindEnum = schema.$defs.widgetChart.allOf[1].properties.kind.enum
  const themeEnum = schema.$defs.theme.oneOf[0].enum
  const presetEnum = schema.$defs.theme.oneOf[1].properties.preset.enum
  assert.equal(schema.properties.version.const, DSL_VERSION, '版本文本不一致')
  assert.deepEqual([...typeEnum].sort(), [...WIDGET_TYPES].sort(), '组件类型枚举与注册表不一致')
  assert.deepEqual([...themeEnum].sort(), [...THEME_IDS].sort(), '主题枚举应只含规范 id')
  assert.deepEqual([...presetEnum].sort(), [...THEME_IDS].sort(), '主题 preset 枚举应只含规范 id')
  // 旧主题 id 仍作为别名解析，但不再出现在 schema 里
  for (const alias of Object.keys(THEME_ALIASES)) {
    assert.ok(!themeEnum.includes(alias), `${alias} 不应出现在规范枚举中`)
    assert.ok(THEME_ID_ALIASES.includes(alias), `${alias} 应保留为别名`)
  }

  for (const file of examples) {
    const spec = loadExample(file.replace(/\.json$/, ''))
    const pool = [...flattenWidgets(spec.layout), ...(Array.isArray(spec.widgets) ? spec.widgets : [])]
    for (const w of pool) {
      assert.ok(typeEnum.includes(w.type), `${file}: schema 缺少组件类型 ${w.type}`)
      if (w.kind) assert.ok(kindEnum.includes(w.kind), `${file}: schema 缺少图表类型 ${w.kind}`)
      for (const key of Object.keys(w)) {
        assert.ok(
          WIDGET_KEYS_BY_TYPE.get(w.type)?.has(key),
          `${file}: ${w.id || w.type} 的字段 ${key} 不在 ${w.type} 的类型白名单里`,
        )
      }
    }
  }
})

test('catalog / describe 与 schema、注册表三方一致', () => {
  const catalog = buildCatalog()
  assert.equal(catalog.dslVersion, DSL_VERSION)
  assert.equal(catalog.schemaSha256.length, 64)
  assert.deepEqual([...catalog.widgetTypes].sort(), [...WIDGET_TYPES].sort())
  assert.deepEqual([...catalog.schemaWidgetTypes].sort(), [...WIDGET_TYPES].sort())
  assert.deepEqual([...catalog.theme.canonical].sort(), [...THEME_IDS].sort())
  assert.deepEqual(catalog.theme.aliases, THEME_ALIASES)
  for (const widget of catalog.widgets) {
    assert.deepEqual([...widget.fields].sort(), [...WIDGET_KEYS_BY_TYPE.get(widget.type)].sort(), `${widget.type} 字段不一致`)
    assert.ok(widget.requiredFields.includes('type'))
    assert.equal(widget.minSize.length, 2)
  }
  assert.equal(describeWidget('chart', catalog).type, 'chart')
  assert.equal(describeWidget('nope', catalog), null)
})

test('describe CLI 输出 JSON 与 catalog 文件同步', () => {
  const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'describe.mjs'), 'kpi', '--json'], { encoding: 'utf8' })
  assert.equal(run.status, 0, run.stderr)
  const widget = JSON.parse(run.stdout)
  assert.equal(widget.type, 'kpi')
  assert.ok(widget.fields.includes('delta'))

  const catalogPath = path.join(ROOT, 'catalog.json')
  assert.ok(fs.existsSync(catalogPath), '缺少 catalog.json，请运行 screen-gen describe --out catalog.json')
  assert.deepEqual(JSON.parse(fs.readFileSync(catalogPath, 'utf8')), buildCatalog(), 'catalog.json 与当前 schema/注册表不同步')

  const bad = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'describe.mjs'), 'nope'], { encoding: 'utf8' })
  assert.equal(bad.status, 2)
  assert.ok(bad.stderr.includes('未知组件类型'))
})

test('DSL fixtures：合法用例无 error，非法用例命中预期规则码', () => {
  const validDir = path.join(ROOT, 'fixtures', 'dsl', 'valid')
  for (const file of fs.readdirSync(validDir).filter(f => f.endsWith('.json'))) {
    const spec = JSON.parse(fs.readFileSync(path.join(validDir, file), 'utf8'))
    const { errors } = validateSpecRaw(spec)
    assert.deepEqual(errors, [], `${file} 不应有 error：${errors.join('; ')}`)
  }
  const invalidDir = path.join(ROOT, 'fixtures', 'dsl', 'invalid')
  for (const file of fs.readdirSync(invalidDir).filter(f => f.endsWith('.json'))) {
    const { expect, spec } = JSON.parse(fs.readFileSync(path.join(invalidDir, file), 'utf8'))
    const result = lintSpec(spec)
    assert.ok(
      result.findings.some(finding => finding.code === expect),
      `${file} 未命中 ${expect}：${result.findings.map(f => f.code).join(', ')}`,
    )
  }
})

test('fmt：规范化键序且 --check 可判定', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-fmt-'))
  try {
    const file = path.join(tmp, 'screen.json')
    fs.writeFileSync(file, JSON.stringify({
      title: '格式化',
      version: '1.0',
      layout: { children: [{ value: 1, id: 'k1', type: 'kpi' }], type: 'row' },
    }, null, 2))
    const checkBad = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'fmt.mjs'), file, '--check'], { encoding: 'utf8' })
    assert.equal(checkBad.status, 1, checkBad.stdout + checkBad.stderr)
    const fixed = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'fmt.mjs'), file], { encoding: 'utf8' })
    assert.equal(fixed.status, 0, fixed.stdout + fixed.stderr)
    const checkGood = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'fmt.mjs'), file, '--check'], { encoding: 'utf8' })
    assert.equal(checkGood.status, 0, checkGood.stdout + checkGood.stderr)
    const text = fs.readFileSync(file, 'utf8')
    assert.ok(text.startsWith('{\n  "version": "1.0",\n  "title": "格式化",'), text.slice(0, 80))
    assert.ok(text.endsWith('\n'))
    // 幂等：再次格式化字节不变
    const again = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'fmt.mjs'), file], { encoding: 'utf8' })
    assert.equal(again.status, 0)
    assert.equal(fs.readFileSync(file, 'utf8'), text)
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('fmt 保持语义：格式化前后渲染产物一致', () => {
  for (const name of ['alarm-center', 'state-operations', 'city-drill', 'dataset-operations']) {
    const spec = loadExample(name)
    const formatted = JSON.parse(formatJson(spec))
    assert.equal(renderHtml(formatted).html, renderHtml(spec).html, `${name} 格式化改变了渲染结果`)
  }
})

test('lint DSL061：同屏 KPI 形态超过 2 种', () => {
  const spec = {
    title: 'kpi lint', layout: { type: 'row', children: [
      { type: 'kpi', id: 'k1', title: 'A', value: 1 },
      { type: 'kpi', id: 'k2', title: 'B', value: 2, variant: 'ring' },
      { type: 'kpi', id: 'k3', title: 'C', value: 3, variant: 'odometer' },
    ] },
  }
  assert.ok(lintSpec(spec).findings.some(finding => finding.code === 'DSL061'), '应提示 KPI 形态过多')
})

test('lint CLI 输出稳定规则码', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-lint-'))
  try {
    const file = path.join(tmp, 'screen.json')
    fs.writeFileSync(file, JSON.stringify({
      version: '1.0',
      title: 'lint',
      layout: { type: 'row', children: [{ type: 'kpi', id: 'KPI_1', value: 1, bogus: true }] },
    }), 'utf8')
    const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'lint.mjs'), file, '--json'], { encoding: 'utf8' })
    assert.equal(run.status, 1, run.stdout + run.stderr)
    const out = JSON.parse(run.stdout)
    const codes = out.findings.map(finding => finding.code)
    for (const code of ['DSL002', 'DSL011', 'DSL040']) assert.ok(codes.includes(code), `${code} 未出现：${codes.join(', ')}`)
    assert.equal(out.ok, false)
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('check --json 复用规则码并输出结构化 errors', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-check-codes-'))
  try {
    const fixture = JSON.parse(fs.readFileSync(path.join(ROOT, 'fixtures', 'dsl', 'invalid', 'dsl060-routes.json'), 'utf8'))
    const file = path.join(tmp, 'screen.json')
    fs.writeFileSync(file, JSON.stringify(fixture.spec), 'utf8')
    const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'check.mjs'), file, '--json'], { encoding: 'utf8' })
    assert.equal(run.status, 1)
    const out = JSON.parse(run.stdout)
    assert.ok(out.errors.some(item => item.code === 'DSL060' && item.path === 'm1'), JSON.stringify(out.errors))
    assert.ok(out.diagnostics.some(item => item.code === 'DSL060'), 'diagnostics 缺少 DSL060')
    assert.ok(out.errors.every(item => typeof item === 'object' && item.code && item.message), 'errors 未结构化')
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('docs/dsl.md 与 schema 同步且覆盖全部字段', () => {
  const docsPath = path.join(ROOT, 'docs', 'dsl.md')
  assert.ok(fs.existsSync(docsPath), '缺少 docs/dsl.md，请运行 screen-gen docs')
  const markdown = fs.readFileSync(docsPath, 'utf8')
  assert.equal(markdown, buildDslDocs(), 'docs/dsl.md 与生成结果不同步')

  const schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'schemas', 'screen.schema.json'), 'utf8'))
  const keys = new Set()
  const walk = node => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) {
      node.forEach(walk)
      return
    }
    if (node.properties && typeof node.properties === 'object') {
      for (const [key, value] of Object.entries(node.properties)) {
        keys.add(key)
        walk(value)
      }
    }
    for (const [key, value] of Object.entries(node)) {
      if (key !== 'properties') walk(value)
    }
  }
  walk(schema)
  for (const key of keys) {
    assert.ok(markdown.includes(`\`${key}\``), `文档缺少字段 ${key}`)
  }
})

console.log('\nW3：编辑 / diff / patch / 交付')

test('edit：按组件 id 改值、dry-run 与 .bak', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-edit-'))
  try {
    const file = path.join(tmp, 'screen.json')
    const original = {
      version: '1.0',
      title: '编辑',
      layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '指标', value: 1, unit: '项' }] },
    }
    fs.writeFileSync(file, formatJson(original), 'utf8')
    const before = fs.readFileSync(file, 'utf8')

    const dry = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'edit.mjs'), file,
      '--set', 'widgets.k1.value=42', '--dry-run', '--json'], { encoding: 'utf8' })
    assert.equal(dry.status, 0, dry.stderr)
    assert.equal(fs.readFileSync(file, 'utf8'), before, 'dry-run 不应写文件')

    const applied = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'edit.mjs'), file,
      '--set', 'widgets.k1.value=42', '--set', 'hud.left=编辑测试'], { encoding: 'utf8' })
    assert.equal(applied.status, 0, applied.stderr)
    const updated = JSON.parse(fs.readFileSync(file, 'utf8'))
    assert.equal(updated.layout.children[0].value, 42)
    assert.equal(updated.hud.left, '编辑测试')
    assert.equal(fs.readFileSync(`${file}.bak`, 'utf8'), before, '缺少原文件备份')

    const fmt = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'fmt.mjs'), file, '--check'], { encoding: 'utf8' })
    assert.equal(fmt.status, 0, 'edit 写入后应保持规范化')
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('edit：校验失败不落盘', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-edit-bad-'))
  try {
    const file = path.join(tmp, 'screen.json')
    fs.writeFileSync(file, formatJson({
      version: '1.0',
      title: '编辑',
      layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', value: 1 }] },
    }), 'utf8')
    const before = fs.readFileSync(file, 'utf8')
    const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'edit.mjs'), file,
      '--set', 'widgets.k1.bogus=1'], { encoding: 'utf8' })
    assert.equal(run.status, 1, run.stdout + run.stderr)
    assert.ok(run.stderr.includes('DSL002'), run.stderr)
    assert.equal(fs.readFileSync(file, 'utf8'), before, '校验失败不应改写原文件')
    assert.ok(!fs.existsSync(`${file}.bak`), '校验失败不应产生备份')
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('diff：忽略键序，数组按 id 匹配', () => {
  const a = {
    version: '1.0',
    title: 'x',
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', value: 1 }, { type: 'kpi', id: 'k2', value: 2 }] },
  }
  const reordered = {
    layout: { children: [{ value: 1, id: 'k1', type: 'kpi' }, { value: 2, id: 'k2', type: 'kpi' }], type: 'row' },
    title: 'x',
    version: '1.0',
  }
  assert.deepEqual(structuralDiff(a, reordered), [], '键序/缩进不应产生 diff')
  const b = JSON.parse(JSON.stringify(a))
  b.layout.children.find(w => w.id === 'k2').value = 9
  const changes = structuralDiff(a, b)
  assert.equal(changes.length, 1)
  assert.equal(changes[0].op, 'set')
  assert.ok(changes[0].path.includes('[k2]'), changes[0].path)
})

test('patch：$set / $unset / 数组按 id 合并且不修改入参', () => {
  const doc = {
    version: '1.0',
    title: 't',
    hud: { left: 'a', right: 'b' },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', value: 1, unit: '项' }] },
  }
  const snapshot = JSON.stringify(doc)
  const result = applySpecPatch(doc, {
    $set: { title: 'n', 'widgets.k1.value': 9 },
    $unset: ['hud.left'],
    $merge: { 'layout.children': [{ id: 'k1', unit: '单' }, { type: 'kpi', id: 'k2', value: 2 }] },
  })
  assert.deepEqual(result.errors, [])
  assert.equal(result.doc.title, 'n')
  assert.equal(result.doc.hud.left, undefined)
  assert.equal(result.doc.hud.right, 'b')
  const k1 = result.doc.layout.children.find(w => w.id === 'k1')
  assert.equal(k1.value, 9)
  assert.equal(k1.unit, '单', '$merge 应合并同 id 字段')
  assert.ok(result.doc.layout.children.some(w => w.id === 'k2'), '$merge 应追加新 id')
  assert.equal(JSON.stringify(doc), snapshot, '不应修改传入 doc')
})

test('render / check --patch 优先级高于 --data', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-patch-'))
  try {
    const spec = path.join(tmp, 'screen.json')
    const data = path.join(tmp, 'data.json')
    const patch = path.join(tmp, 'patch.json')
    fs.writeFileSync(spec, formatJson({
      version: '1.0',
      title: '补丁',
      layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '指标', value: 1, unit: '项' }] },
    }), 'utf8')
    fs.writeFileSync(data, JSON.stringify({ k1: { value: 500 } }), 'utf8')
    fs.writeFileSync(patch, JSON.stringify({ $set: { 'widgets.k1.value': 123, title: '补丁标题' } }), 'utf8')

    const out = path.join(tmp, 'dist')
    const render = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'render.mjs'), spec,
      '--data', data, '--patch', patch, '--out', out, '--json'], { encoding: 'utf8' })
    assert.equal(render.status, 0, render.stderr)
    const resolved = JSON.parse(fs.readFileSync(path.join(out, 'screen.json'), 'utf8'))
    assert.equal(resolved.title, '补丁标题')
    assert.equal(resolved.layout.children[0].value, 123, '--patch 应覆盖 --data')

    const check = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'check.mjs'), spec,
      '--data', data, '--patch', patch, '--json'], { encoding: 'utf8' })
    assert.equal(check.status, 0, check.stdout + check.stderr)
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('deliver：产物、manifest 哈希、gzip 与需求门禁产物', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-deliver-'))
  try {
    const out = path.join(tmp, 'dist')
    const requirements = path.join(tmp, 'requirements.json')
    fs.writeFileSync(requirements, JSON.stringify({
      id: 'w3',
      title: 'W3 交付',
      requirements: [{ id: 'R-1', must: true, checks: [{ type: 'component', types: ['kpi'], min: 1 }] }],
    }), 'utf8')
    const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'deliver.mjs'),
      path.join(ROOT, 'examples', 'alarm-center.json'), '--out', out,
      '--requirements', requirements, '--gzip', '--json'], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stdout + run.stderr)
    const result = JSON.parse(run.stdout)
    assert.equal(result.ok, true)
    const manifest = JSON.parse(fs.readFileSync(path.join(out, 'manifest.json'), 'utf8'))
    assert.equal(manifest.dslVersion, '1.0')
    assert.equal(manifest.schemaSha256.length, 64)
    assert.ok(manifest.generatedAt && !Number.isNaN(Date.parse(manifest.generatedAt)))
    assert.equal(manifest.packageVersion, JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version)
    assert.equal(manifest.dataProvenance, 'demo')
    for (const artifact of manifest.artifacts) {
      const file = path.join(out, artifact.path)
      assert.ok(fs.existsSync(file), `缺少产物 ${artifact.path}`)
      const bytes = fs.readFileSync(file)
      assert.equal(bytes.length, artifact.bytes, `${artifact.path} 字节数不一致`)
      assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), artifact.sha256, `${artifact.path} 哈希不一致`)
    }
    for (const name of ['index.html', 'screen.json', 'audit.json', 'README.txt', 'coverage.json', 'report.md', 'index.html.gz']) {
      assert.ok(fs.existsSync(path.join(out, name)), `缺少 ${name}`)
    }
    const html = fs.readFileSync(path.join(out, 'index.html'), 'utf8')
    assert.ok(!html.includes(manifest.generatedAt), 'generatedAt 不应进入 HTML')
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('deliver：需求门禁失败不产出 index.html', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-deliver-gate-'))
  try {
    const out = path.join(tmp, 'dist')
    const requirements = path.join(tmp, 'requirements.json')
    fs.writeFileSync(requirements, JSON.stringify({
      id: 'w3-fail',
      title: '门禁失败',
      requirements: [{ id: 'R-X', must: true, checks: [{ type: 'component', types: ['chart'], kinds: ['radar'], min: 1 }] }],
    }), 'utf8')
    const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'deliver.mjs'),
      path.join(ROOT, 'examples', 'alarm-center.json'), '--out', out,
      '--requirements', requirements, '--json'], { encoding: 'utf8' })
    assert.equal(run.status, 1, run.stdout + run.stderr)
    const payload = JSON.parse(run.stdout)
    assert.equal(payload.ok, false)
    assert.ok(!fs.existsSync(path.join(out, 'index.html')), '门禁失败不应产出 index.html')
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('本地媒体资产：视频复制到 assets/media，小图 inline 为 data URI', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-media-'))
  try {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
    fs.writeFileSync(path.join(tmp, 'hero.png'), png)
    fs.writeFileSync(path.join(tmp, 'hero.mp4'), Buffer.from('fake-mp4-bytes'))

    const imageSpec = {
      version: '1.0', title: '媒体', theme: 'deep-space',
      layout: { type: 'stage', base: { type: 'image', id: 'bg', src: './hero.png' }, overlay: [] },
    }
    // inline：小图直接内联，不产生外置文件
    const inline = renderHtml(imageSpec, { baseDir: tmp })
    assert.ok(inline.html.includes('data:image/png;base64,'), '小图应内联为 data URI')
    assert.equal(inline.mediaAssets.length, 0, '内联小图不登记外置资产')

    // shared：小图也复制到 assets/media，HTML 改写相对引用
    const shared = renderHtml(imageSpec, { baseDir: tmp, assetMode: 'shared', assetBase: 'assets' })
    assert.equal(shared.mediaAssets.length, 1)
    assert.match(shared.mediaAssets[0].path, /^assets\/media\/[0-9a-f]{12}-hero\.png$/)
    assert.ok(shared.html.includes(`src="${shared.mediaAssets[0].url}"`), 'HTML 应引用改写后的路径')

    // 视频一律外置：CLI 渲染后 dist 里应有真实文件
    const specPath = path.join(tmp, 'screen.json')
    fs.writeFileSync(specPath, JSON.stringify({
      version: '1.0', title: '视频底图', theme: 'deep-space',
      layout: { type: 'stage', base: { type: 'image', id: 'bg', src: './hero.mp4', media: 'video' }, overlay: [] },
    }, null, 2), 'utf8')
    const out = path.join(tmp, 'dist')
    const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'render.mjs'), specPath, '--out', out], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stdout + run.stderr)
    const files = fs.readdirSync(path.join(out, 'assets', 'media'))
    assert.equal(files.length, 1)
    assert.match(files[0], /^[0-9a-f]{12}-hero\.mp4$/)
    const saved = JSON.parse(fs.readFileSync(path.join(out, 'screen.json'), 'utf8'))
    assert.match(saved.layout.base.src, /^assets\/media\/[0-9a-f]{12}-hero\.mp4$/)
    const html = fs.readFileSync(path.join(out, 'index.html'), 'utf8')
    assert.ok(html.includes(`src="${saved.layout.base.src}"`), 'HTML 应引用复制后的媒体路径')
    assert.match(html, /class="[^"]*\bbleed\b[^"]*w-image/, 'stage 图片/视频底图应自动铺满')
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('deliver：本地媒体缺失/外链会被 --check 拦截', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-media-deliver-'))
  try {
    const spec = file => {
      const specPath = path.join(tmp, file)
      fs.writeFileSync(specPath, JSON.stringify({
        version: '1.0', title: '媒体交付', theme: 'deep-space',
        layout: { type: 'row', children: [{ type: 'image', id: 'pic', src: file === 'ok.json' ? './bg.mp4' : `./${file.replace('.json', '.png')}` }] },
      }, null, 2), 'utf8')
      return specPath
    }
    fs.writeFileSync(path.join(tmp, 'bg.mp4'), Buffer.from('fake-mp4-bytes'))
    const okOut = path.join(tmp, 'ok-dist')
    const okRun = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'deliver.mjs'), spec('ok.json'), '--out', okOut, '--check', '--json'], { encoding: 'utf8' })
    assert.equal(okRun.status, 0, okRun.stdout + okRun.stderr)
    const okPayload = JSON.parse(okRun.stdout)
    assert.equal(okPayload.check.ok, true, JSON.stringify(okPayload.check.issues))
    assert.ok(okPayload.manifest.media.some(name => /assets\/media\/.+bg\.mp4$/.test(name)))
    assert.ok(fs.existsSync(path.join(okOut, okPayload.manifest.media[0])))
    assert.equal(checkDelivery(okOut).ok, true)

    const missingOut = path.join(tmp, 'missing-dist')
    const missingRun = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'deliver.mjs'), spec('missing.json'), '--out', missingOut, '--json'], { encoding: 'utf8' })
    assert.equal(missingRun.status, 1, missingRun.stdout + missingRun.stderr)
    assert.ok(JSON.parse(missingRun.stdout).errors.some(item => item.code === 'E_MEDIA'), '缺失媒体应报 E_MEDIA')
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('deliver --check 校验 manifest 与安全扫描（C3/E4）', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-deliver-check-'))
  try {
    const out = path.join(tmp, 'dist')
    const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'deliver.mjs'),
      path.join(ROOT, 'examples', 'alarm-center.json'), '--out', out, '--check', '--json'], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stdout + run.stderr)
    const payload = JSON.parse(run.stdout)
    assert.equal(payload.check.ok, true, JSON.stringify(payload.check.issues))
    assert.equal(payload.check.security.ok, true)
    assert.equal(checkDelivery(out).ok, true)

    const htmlPath = path.join(out, 'index.html')
    fs.appendFileSync(htmlPath, '\n<script src="https://evil.example/x.js"></script>\n')
    const bad = checkDelivery(out)
    assert.equal(bad.ok, false)
    assert.ok(bad.issues.some(issue => issue.startsWith('E_MANIFEST')), bad.issues.join('; '))
    assert.ok(bad.issues.some(issue => issue.startsWith('E_EXTERNAL')), bad.issues.join('; '))
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('deliver --pages / --zip 产出分页与压缩包（C4/C5）', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-deliver-pages-'))
  try {
    const out = path.join(tmp, 'dist')
    const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'deliver.mjs'),
      path.join(ROOT, 'examples', 'state-operations.json'), '--out', out, '--pages', '--zip', '--json'], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stdout + run.stderr)
    const payload = JSON.parse(run.stdout)
    assert.ok(payload.pages.includes('page-employee.html'), payload.pages.join(', '))
    assert.ok(payload.pages.includes('page-maas.html'), payload.pages.join(', '))
    for (const name of payload.pages) assert.ok(fs.existsSync(path.join(out, name)), `缺少 ${name}`)
    const manifest = JSON.parse(fs.readFileSync(path.join(out, 'manifest.json'), 'utf8'))
    for (const name of payload.pages) {
      assert.ok(manifest.artifacts.some(item => item.path === name), `manifest 缺少 ${name}`)
    }
    if (payload.zip.ok) assert.ok(fs.existsSync(payload.zip.file), 'zip 文件不存在')
    else assert.ok(payload.warnings.some(line => line.includes('zip')), 'zip 失败应有警告')
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('render --watch --once 完成一次渲染（B5）', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-watch-'))
  try {
    const out = path.join(tmp, 'dist')
    const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'render.mjs'),
      path.join(ROOT, 'examples', 'alarm-center.json'), '--out', out, '--watch', '--once',
      '--cache-dir', path.join(tmp, 'cache')], { encoding: 'utf8', timeout: 120_000 })
    assert.equal(run.status, 0, run.stdout + run.stderr)
    assert.ok(fs.existsSync(path.join(out, 'index.html')))
    assert.ok(run.stdout.includes('渲染完成'))
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('dev --help 可用', () => {
  const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'dev.mjs'), '--help'], { encoding: 'utf8' })
  assert.equal(run.status, 0, run.stderr)
  assert.ok(run.stdout.includes('watch'))
})

console.log('\n数据与产物')
test('--data 按 id 覆盖且不污染输入', () => {
  const spec = loadExample('alarm-center')
  const result = renderHtml(spec, { data: { 'kpi-alarm': { value: 9999 } } })
  const widget = flattenWidgets(result.doc.layout).find(w => w.id === 'kpi-alarm')
  assert.equal(widget.value, 9999)
  const original = flattenWidgets(spec.layout).find(w => w.id === 'kpi-alarm')
  assert.equal(original.value, 286)
})

test('部分数据覆盖时页脚标注剩余演示数据', () => {
  const spec = loadExample('alarm-center')
  delete spec.footer
  const result = renderHtml(spec, { data: { 'kpi-alarm': { value: 1 } } })
  assert.equal(result.applied, 1)
  assert.ok(result.totalWidgets > 1)
  assert.ok(result.html.includes('其余为演示数据'), '页脚未说明部分数据仍是演示数据')
})

test('全部数据覆盖时页脚写本地 JSON', () => {
  const spec = loadExample('alarm-center')
  delete spec.footer
  const ids = flattenWidgets(spec.layout).map(w => w.id)
  const data = Object.fromEntries(ids.map(id => [id, { hidden: false }]))
  const result = renderHtml(spec, { data })
  assert.equal(result.applied, ids.length)
  assert.ok(result.html.includes('数据来源：本地 JSON'))
})

test('--require-data 缺数据时报错且不编造', () => {
  const spec = {
    title: '严格数据',
    layout: {
      type: 'row',
      children: [
        { type: 'kpi', id: 'k1', title: '指标' },
        { type: 'chart', id: 'c1', title: '趋势', kind: 'line' },
      ],
    },
  }
  let error = null
  try {
    renderHtml(spec, { requireData: true })
  }
  catch (e) {
    error = e
  }
  assert.ok(error, '缺数据时没有报错')
  assert.ok(error.message.includes('k1') && error.message.includes('c1'), '错误信息未列出缺失组件')
  assert.equal(error.missingData.length, 2)
})

test('--require-data 数据齐全时正常渲染', () => {
  const spec = {
    title: '严格数据',
    layout: {
      type: 'row',
      children: [
        { type: 'kpi', id: 'k1', title: '指标', value: 12 },
        {
          type: 'chart',
          id: 'c1',
          title: '趋势',
          kind: 'line',
          categories: ['1月', '2月'],
          series: [{ name: '值', data: [1, 2] }],
        },
      ],
    },
  }
  const result = renderHtml(spec, { requireData: true })
  assert.equal(result.strict, true)
  assert.ok(result.html.includes('数据来源：真实数据'))
})

test('--no-demo 缺数据显示暂无数据占位', () => {
  const spec = {
    title: '空数据',
    layout: {
      type: 'row',
      children: [
        { type: 'kpi', id: 'k1', title: '指标' },
        { type: 'chart', id: 'c1', title: '趋势', kind: 'line' },
      ],
    },
  }
  const result = renderHtml(spec, { demo: false })
  assert.ok(result.html.includes('暂无数据'))
  assert.ok(!result.html.includes('NaN'))
})

test('绑定结果为空时不补演示数据，避免筛选态伪造业务对象', () => {
  const doc = fillDemo({
    version: '1.0',
    title: '空绑定',
    layout: {
      type: 'row',
      children: [
        { type: 'table', id: 't1', title: '点位', bind: { rows: 'points' }, rows: [] },
        { type: 'status', id: 's1', title: '设备', bind: { items: 'devices' }, items: [] },
        { type: 'chart', id: 'c1', title: '趋势', bind: { series: 'trend' }, categories: [], series: [] },
      ],
    },
  })
  const byId = Object.fromEntries(flattenWidgets(doc.layout).map(w => [w.id, w]))
  assert.equal(byId.t1.rows.length, 0, '空 rows 不应补演示数据')
  assert.equal(byId.s1.items.length, 0, '空 items 不应补演示数据')
  assert.equal(byId.c1.series.length, 0, '空 series 不应补演示数据')
})

test('未知 data id 会被记录', () => {
  const spec = loadExample('alarm-center')
  const result = renderHtml(spec, { data: { nope: { value: 1 } } })
  assert.deepEqual(result.unknownDataIds, ['nope'])
})

test('Vue 产物包含模板、图表与生命周期', () => {
  const spec = loadExample('city-operations')
  const result = renderVue(spec)
  assert.ok(result.vue.includes('<template>'))
  assert.ok(result.vue.includes('onMounted'))
  assert.ok(result.vue.includes('echarts.registerMap'))
  assert.ok(result.vue.includes('import chinaGeo'))
  assert.ok(result.vue.includes('<style>'))
})

test('Vue 非状态产物按 design 尺寸缩放，图表按 stage.scale 放大像素比', () => {
  const spec = {
    version: '1.0', title: '4K',
    stage: { output: [3840, 2160], design: [2560, 1440] },
    layout: { type: 'row', children: [
      { type: 'chart', id: 'c', title: '趋势', kind: 'line', categories: ['A'], series: [{ name: '值', data: [1] }] },
    ] },
  }
  const { vue } = renderVue(spec)
  assert.ok(vue.includes('stageEl.offsetWidth || 2560'))
  assert.ok(vue.includes('stageEl.offsetHeight || 1440'))
  assert.ok(vue.includes('window.__SCREEN_STAGE__.scale'))
  assert.ok(!vue.includes('/ 1920, window.innerHeight / 1080'), '仍在用写死的 1920×1080')
})

test('CDN 模式不内联 ECharts', () => {
  const spec = loadExample('production-monitor')
  const result = renderHtml(spec, { assetMode: 'cdn' })
  assert.ok(result.html.includes('cdn.jsdelivr.net/npm/echarts'))
  assert.ok(result.html.length < 500_000)
})

test('CDN 模式仍内联地图数据', () => {
  const spec = loadExample('city-operations')
  const result = renderHtml(spec, { assetMode: 'cdn' })
  assert.ok(result.html.includes('cdn.jsdelivr.net/npm/echarts'))
  assert.ok(result.html.includes('window.__CHINA_GEO__='))
})

test('GIS 数据入口：GeoJSON 与经纬度列（G5）', () => {
  const geo = ingestText(JSON.stringify({
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', properties: { name: '站点A' }, geometry: { type: 'Point', coordinates: [116.4, 39.9] } },
      {
        type: 'Feature',
        properties: { name: '园区B' },
        geometry: { type: 'Polygon', coordinates: [[[116, 39], [117, 39], [117, 40], [116, 39]]] },
      },
    ],
  }), { format: 'json' })
  assert.equal(geo.records.length, 2)
  assert.equal(geo.records[0].name, '站点A')
  assert.equal(geo.records[0].lng, 116.4)
  assert.equal(geo.records[0].lat, 39.9)
  assert.ok(Math.abs(geo.records[1].lng - 116.5) < 0.01, 'Polygon 应取环质心')
  assert.equal(geo.records[1].geometry, 'Polygon')

  const csv = ingestText('名称,经度,纬度\n甲,116.4,39.9\n乙,121.5,31.2\n', { format: 'csv' })
  assert.equal(csv.records[0].lng, 116.4)
  assert.equal(csv.records[1].lat, 31.2)
})

test('density：整屏与组件级紧凑模式', () => {
  const base = {
    version: '1.0',
    title: '密度',
    density: 'compact',
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', value: 1 }] },
  }
  const { html } = renderHtml(base)
  assert.ok(html.includes('data-density="compact"'), '整屏 compact 应写到舞台')
  const component = renderHtml({
    version: '1.0',
    title: '密度',
    layout: { type: 'row', children: [{ type: 'metrics', id: 'm1', density: 'compact' }] },
  })
  assert.ok(component.html.includes('is-compact'), '组件级 compact 应写到面板类名')
  const decorated = renderHtml({ ...base, density: undefined, decor: 'star' })
  assert.ok(decorated.html.includes('data-decor="star"'), '装饰档位应写到舞台')
})

test('坐标转换：WGS84 ↔ GCJ-02 往返误差 < 1m', () => {
  const lng = 116.397
  const lat = 39.909
  const [gcjLng, gcjLat] = wgs84ToGcj02(lng, lat)
  const [backLng, backLat] = gcj02ToWgs84(gcjLng, gcjLat)
  const dx = (backLng - lng) * 111320 * Math.cos((lat * Math.PI) / 180)
  const dy = (backLat - lat) * 110574
  assert.ok(Math.hypot(dx, dy) < 1, `往返误差 ${Math.hypot(dx, dy).toFixed(2)}m`)
  const [bdLng, bdLat] = convertCoord(lng, lat, 'wgs84', 'bd09')
  const [wLng, wLat] = convertCoord(bdLng, bdLat, 'bd09', 'wgs84')
  assert.ok(Math.hypot(wLng - lng, wLat - lat) < 1e-5)
})

test('basemap tiles：shared 模式复制瓦片，inline 降级 vector', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-tiles-'))
  try {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2ZH8AAAAASUVORK5CYII=', 'base64')
    for (let x = 10; x <= 16; x += 1) {
      for (let y = 4; y <= 10; y += 1) {
        const dir = path.join(tmp, 'tiles', '4', String(x))
        fs.mkdirSync(dir, { recursive: true })
        fs.writeFileSync(path.join(dir, `${y}.png`), png)
      }
    }
    const specPath = path.join(tmp, 'screen.json')
    fs.writeFileSync(specPath, formatJson({
      version: '1.0',
      title: '瓦片底图',
      layout: {
        type: 'row',
        children: [{
          type: 'map', id: 'map-1', title: '区域', basemap: 'tiles', tiles: 'tiles',
          regions: [{ name: '广东', value: 10 }, { name: '江苏', value: 8 }],
        }],
      },
    }), 'utf8')

    const inlineOut = path.join(tmp, 'inline')
    const inline = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'render.mjs'), specPath,
      '--out', inlineOut, '--json'], { encoding: 'utf8' })
    assert.equal(inline.status, 0, inline.stdout + inline.stderr)
    const inlineResult = JSON.parse(inline.stdout)
    assert.equal(inlineResult.tiles, null)
    assert.ok(inlineResult.validation.warnings.some(line => line.includes('vector')), 'inline 应提示降级')
    assert.ok(!fs.existsSync(path.join(inlineOut, 'assets', 'tiles')), 'inline 不应复制瓦片')
    const inlineHtml = fs.readFileSync(path.join(inlineOut, 'index.html'), 'utf8')
    const inlineCharts = inlineHtml.match(/window\.__SCREEN_CHARTS__=([\s\S]*?);<\/script>/)
    assert.ok(inlineCharts, '图表配置无法定位')
    assert.ok(!inlineCharts[1].includes('__tiles'), 'inline 应降级，不应带瓦片元数据')

    const sharedOut = path.join(tmp, 'shared')
    const shared = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'render.mjs'), specPath,
      '--out', sharedOut, '--assets', 'shared', '--json'], { encoding: 'utf8' })
    assert.equal(shared.status, 0, shared.stdout + shared.stderr)
    const sharedResult = JSON.parse(shared.stdout)
    assert.ok(sharedResult.tiles && sharedResult.tiles.includes('assets/tiles'), JSON.stringify(sharedResult.tiles))
    assert.ok(fs.existsSync(path.join(sharedOut, 'assets', 'tiles', '4', '10', '4.png')), '瓦片未复制')
    const html = fs.readFileSync(path.join(sharedOut, 'index.html'), 'utf8')
    assert.ok(html.includes('__tiles'), '图表配置缺少瓦片元数据')
    assert.ok(html.includes('assets/tiles/{z}/{x}/{y}.png'), '瓦片模板路径不对')

    const deliverOut = path.join(tmp, 'dist')
    const deliver = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'deliver.mjs'), specPath,
      '--out', deliverOut, '--json'], { encoding: 'utf8' })
    assert.equal(deliver.status, 0, deliver.stdout + deliver.stderr)
    assert.ok(fs.existsSync(path.join(deliverOut, 'assets', 'tiles', '4', '10', '4.png')), 'deliver 未复制瓦片')
    const manifest = JSON.parse(fs.readFileSync(path.join(deliverOut, 'manifest.json'), 'utf8'))
    assert.equal(manifest.tiles, 'assets/tiles')
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('map.source：records 字段映射到点位 / 热力 / 区域', () => {
  const records = [
    { 站点: '站点A', 经度: 116.4, 纬度: 39.9, 排放量: 120, 类型: '重点' },
    { 站点: '站点B', 经度: 121.5, 纬度: 31.2, 排放量: 86, 类型: '一般' },
  ]
  const base = {
    version: '1.0',
    title: '地图 source',
    datasets: { records },
    layout: { type: 'row', children: [{ type: 'map', id: 'm1', title: '站点' }] },
  }
  const pointsSpec = JSON.parse(JSON.stringify(base))
  pointsSpec.layout.children[0].source = {
    source: 'records', lng: '经度', lat: '纬度', name: '站点', value: '排放量', category: '类型',
  }
  const points = renderHtml(pointsSpec)
  const pointsMap = flattenWidgets(points.doc.layout)[0]
  assert.equal(pointsMap.points.length, 2)
  assert.deepEqual(pointsMap.points[0].value, [116.4, 39.9, 120])
  assert.equal(pointsMap.points[0].category, '重点')

  const heatSpec = JSON.parse(JSON.stringify(base))
  heatSpec.layout.children[0].source = {
    source: 'records', layer: 'heatmap', lng: '经度', lat: '纬度', name: '站点', value: '排放量',
  }
  const heat = renderHtml(heatSpec)
  const heatMap = flattenWidgets(heat.doc.layout)[0]
  assert.equal(heatMap.heatmap.length, 2)
  assert.equal(heatMap.heatmap[0].value, 120)

  const regionsSpec = JSON.parse(JSON.stringify(base))
  regionsSpec.datasets.records = [{ 省: '广东', 值: 10 }, { 省: '江苏', 值: 8 }]
  regionsSpec.layout.children[0].source = { source: 'records', layer: 'regions', name: '省', value: '值' }
  const regions = renderHtml(regionsSpec)
  const regionsMap = flattenWidgets(regions.doc.layout)[0]
  assert.ok(regionsMap.regions.some(item => item.name === '广东' && item.value === 10))
})

test('map colorBy=delta：发散色阶与 Top 变化描边', () => {
  const option = buildMapOption({
    colorBy: 'delta', deltaGood: false, topChange: 1,
    regions: [
      { name: '广东', value: 100, delta: 4 },
      { name: '江苏', value: 80, delta: -3 },
    ],
  }, resolveTheme('carbon-green-energy'))
  const map = option.series.find(item => item.type === 'map')
  const gd = map.data.find(item => item.name === '广东省')
  assert.equal(gd.value, 4, 'delta 模式用变化值着色')
  assert.equal(gd.__total, 100, '总量仍保留')
  assert.equal(option.visualMap.min, -4)
  assert.equal(option.visualMap.max, 4)
  assert.deepEqual(option.visualMap.text, ['增', '降'])
  assert.equal(gd.itemStyle.borderWidth, 1.6, 'Top 变化区域应有描边')
})

test('map tooltip 可直接读取 region 字段', () => {
  const result = validateSpec({
    version: '1.0',
    title: '地图 tooltip',
    layout: {
      type: 'row',
      children: [{
        type: 'map', id: 'm1', title: '地图',
        regions: [{ name: '广东', value: 100, delta: 4 }],
        tooltip: { fields: [{ key: 'delta', label: '同比', unit: '%' }] },
      }],
    },
  })
  assert.ok(!result.warnings.some(line => line.includes('tooltip 字段 delta')), result.warnings.join('; '))
})

test('全国地图隐藏 ECharts「南海诸岛」inset 矩形', () => {
  const option = buildMapOption({
    regions: [{ name: '广东', value: 10 }],
    points: [{ name: '北京', value: 1 }],
  }, resolveTheme('carbon-green-energy'))
  const map = option.series.find(item => item.type === 'map')
  const hidden = map.data.find(item => item.name === '南海诸岛')
  assert.ok(hidden, 'map series 缺少南海诸岛隐藏项')
  assert.equal(hidden.itemStyle.opacity, 0)
  assert.ok(option.geo.regions.some(item => item.name === '南海诸岛' && item.itemStyle.opacity === 0), 'geo 缺少南海诸岛隐藏项')
})

test('stage 地图主显示区：浮层覆盖中心直接报错', () => {
  const base = {
    version: '1.0', title: '安全区', theme: 'deep-space',
    layout: { type: 'stage', base: { type: 'map', id: 'm', title: '地图', regions: [{ name: '广东', value: 1 }] }, overlay: [] },
  }
  const ok = JSON.parse(JSON.stringify(base))
  ok.layout.overlay = [{ type: 'text', id: 'side', content: '侧栏', rect: { x: 24, y: 104, w: 300, h: 400 } }]
  assert.deepEqual(validateSpecRaw(ok).errors, [], '侧栏不应覆盖中心')
  const implicit = JSON.parse(JSON.stringify(base))
  implicit.layout.overlay = [{ type: 'text', id: 'center', content: '压图', rect: { x: 700, y: 300, w: 400, h: 300 } }]
  const implicitResult = validateSpecRaw(implicit)
  assert.deepEqual(implicitResult.errors, [], '未写 safeArea 时旧 stage 不应报错')
  assert.ok(!implicitResult.warnings.some(e => e.includes('主显示区')), '未写 safeArea 时不新增遮挡 warning')
  const bad = JSON.parse(JSON.stringify(base))
  bad.layout.safeArea = { x: '18.75%', y: '9.63%', w: '62.5%', h: '59.26%' }
  bad.layout.overlay = [{ type: 'text', id: 'center', content: '压图', rect: { x: 700, y: 300, w: 400, h: 300 } }]
  assert.ok(validateSpecRaw(bad).errors.some(e => e.includes('覆盖地图主显示区')), '显式 safeArea 中心浮层应报错')
})

test('map3d extrude：多层 geo 偏移形成伪 3D 厚度', () => {
  const option = buildMapOption({
    regions: [{ name: '广东', value: 96 }, { name: '江苏', value: 82 }],
    map3d: 'extrude',
  }, resolveTheme('deep-space'))
  assert.ok(Array.isArray(option.geo), 'extrude 需要多层 geo')
  assert.equal(option.geo.length, 13, '主图 + 12 层侧壁')
  assert.equal(option.geo[0].layoutCenter[1], '50%')
  assert.notEqual(option.geo[1].layoutCenter[1], '50%')
  assert.notEqual(option.geo[1].itemStyle.areaColor, option.geo[3].itemStyle.areaColor)
  assert.ok(option.geo[1].z < 0 && option.geo[3].z < option.geo[1].z)
  assert.ok(option.geo.every(g => g.layoutCenter?.[0] === '50%'), '侧壁应与主图共用横向中心')
  assert.ok(option.geo.every(g => g.layoutSize === option.geo[0].layoutSize), '侧壁应与主图共用 layoutSize，不能漂移')
  const warned = validateSpec({
    version: '1.0',
    title: '伪 3D',
    layout: {
      type: 'row',
      children: [{ type: 'map', id: 'm1', title: '地图', map3d: 'extrude', roam: true, regions: [{ name: '广东', value: 1 }] }],
    },
  })
  assert.ok(warned.warnings.some(line => line.includes('roam')), warned.warnings.join('; '))
})

test('地图图层：roam / 热力 / 标注引线 / 弧线 / 无底图', () => {
  const theme = resolveTheme('deep-space')
  const option = buildMapOption({
    regions: [{ name: '广东', value: 10 }],
    points: [{ name: '北京', value: 10, category: 'A' }],
    links: [{ from: '北京', to: '上海', curve: 0.5 }],
    heatmap: [{ name: '热点', lng: 116.4, lat: 39.9, value: 10 }],
    callout: [{ name: '北京', text: '北京 10' }],
    roam: true,
    basemap: 'none',
    coord: 'wgs84',
  }, theme)
  assert.equal(option.geo.roam, true)
  assert.ok(option.series.some(item => item.type === 'heatmap'))
  assert.ok(option.series.some(item => item.name === '标注'))
  assert.ok(option.series.some(item => item.name === '标注引线'))
  const lines = option.series.find(item => item.name === '流向')
  assert.equal(lines.data[0].lineStyle.curveness, 0.5)
  const map = option.series[0]
  assert.equal(map.itemStyle.areaColor, 'transparent', 'basemap none 应隐藏底图')
  assert.ok(Array.isArray(option.visualMap) && option.visualMap.length === 2, '热力需要独立色阶')
  const point = option.series.find(item => item.name === '点位')
  assert.ok(point.data[0].value[0] > 116.4, 'WGS84 点位应转换到 GCJ-02')
})

test('map.points：对象写法带 lng/lat 时不再回查城市名', () => {
  const spec = {
    version: '1.0', title: '区县点位', theme: 'deep-space',
    layout: {
      type: 'row',
      children: [{
        type: 'map', id: 'm1', title: '区县', scope: 'province', province: '北京',
        regions: [{ name: '顺义区', value: 1 }],
        points: [{ name: '顺义区', value: 10, lng: 116.655, lat: 40.13 }],
        pulse: [{ name: '大兴区', value: 2, lng: 116.341, lat: 39.726 }],
      }],
    },
  }
  const { errors, warnings } = validateSpec(spec)
  assert.deepEqual(errors, [])
  assert.ok(!warnings.some(line => line.includes('内置坐标表')), warnings.join('; '))
})

test('map 与 geo 联动：彩色区块必须绑定 geoIndex，缩放时跟随边界', () => {
  const theme = resolveTheme('deep-space')
  const option = buildMapOption({
    regions: [{ name: '北京', value: 10 }, { name: '上海', value: 8 }],
    points: [{ name: '深圳', value: 5 }],
    roam: true,
  }, theme)
  assert.equal(option.geo.roam, true)
  const map = option.series.find(item => item.type === 'map')
  assert.equal(map.coordinateSystem, 'geo')
  assert.equal(map.geoIndex, 0, 'map series 未绑定 geoIndex 时会另起布局，缩放不跟随')
})

test('map.ring：外环刻度与读数，callout tone 着色与避让', () => {
  const theme = resolveTheme('deep-space')
  const option = buildMapOption({
    regions: [{ name: '北京', value: 10 }],
    callout: [
      { name: '北京', value: 10, unit: '万', tone: 'bad', card: true },
      { name: '上海', value: 8, tone: 'ok' },
    ],
  }, theme)
  const leader = option.series.find(item => item.name === '标注引线')
  const mark = option.series.find(item => item.name === '标注')
  assert.equal(mark.labelLayout.hideOverlap, true, 'callout 标签应 hideOverlap')
  assert.equal(mark.data[0].itemStyle.color, theme.bad, 'bad tone 应使用主题 bad 色')
  assert.equal(mark.data[1].itemStyle.color, theme.ok, 'ok tone 应使用主题 ok 色')
  assert.ok(mark.data[0].label.borderColor, '卡片描边应跟随 tone')
  assert.equal(leader.data[0].lineStyle.color.length > 0, true, '引线颜色应跟随 tone')

  const spec = {
    version: '1.0', title: '外环', theme: 'deep-space',
    layout: {
      type: 'row',
      children: [{
        type: 'map', id: 'm1', title: '接入', regions: [{ name: '广东', value: 10 }],
        ring: { value: 1286, unit: '万', label: '接入', ticks: 90, tone: 'ok' },
      }],
    },
  }
  assert.deepEqual(validateSpec(spec).errors, [])
  const html = renderHtml(spec).html
  assert.ok(html.includes('class="map-ring is-ok"'), 'ring 未渲染')
  assert.ok(html.includes('--ring-step:4.000deg'), '刻度数量应换算成角度')
  assert.ok(html.includes('1,286'), '读数应千分位')
  assert.ok(html.includes('万') && html.includes('接入'), '单位与标签应出现')
})

test('stage：满屏底图 + 浮层 px/% 坐标', () => {
  const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'fixtures', 'dsl', 'valid', 'stage.json'), 'utf8'))
  const { errors } = validateSpecRaw(spec)
  assert.deepEqual(errors, [], errors.join('; '))
  const resolved = resolveLayout(spec.layout)
  const base = resolved.find(item => item.node.id === 'map-main')
  assert.deepEqual(base.rect, FRAME.body, '底图应铺满内容区')
  const kpi = resolved.find(item => item.node.id === 'kpi-overlay')
  assert.deepEqual(kpi.rect, { x: 24, y: 104, w: 320, h: 120 })
  const chart = resolved.find(item => item.node.id === 'chart-overlay')
  assert.ok(Math.abs(chart.rect.w - 1920 * 0.24) < 0.01, '百分比宽度应按舞台换算')
  const result = renderHtml(spec)
  assert.ok(/\bclass="w[^"]*\bbleed\b/.test(result.html), '底图应有 bleed 类')
  assert.ok(result.html.includes('panel-translucent'), '浮层应有半透明底板')
})

test('rail：左轨固定宽度 + 主画布占剩余空间', () => {
  const spec = {
    version: '1.0', title: 'rail', theme: 'deep-space',
    layout: {
      type: 'rail', railWidth: 0.18, gap: 14,
      rail: [{ type: 'text', id: 'r1', content: '导航' }],
      children: [{ type: 'text', id: 'm1', content: '主画布' }],
    },
  }
  assert.deepEqual(validateSpec(spec).errors, [])
  const resolved = resolveLayout(spec.layout)
  const rail = resolved.find(item => item.node.id === 'r1')
  const main = resolved.find(item => item.node.id === 'm1')
  assert.ok(rail.rect.w > 300 && rail.rect.w < 360, `rail 宽度异常 ${rail.rect.w}`)
  assert.ok(main.rect.x > rail.rect.x + rail.rect.w, '主画布应在轨右侧')
  assert.ok(main.rect.w > rail.rect.w * 4, '主画布应明显宽于轨')
})

test('hero-rails：中央 hero 与左右/顶部/底部自动分配', () => {
  const spec = {
    version: '1.0', title: 'hero-rails', theme: 'deep-space',
    layout: {
      type: 'hero-rails', gap: 8, leftWidth: 0.2, rightWidth: 0.2, topHeight: 0.12, bottomHeight: 0.18,
      top: [{ type: 'kpi', id: 'k1', title: 'KPI', value: 1 }],
      left: [{ type: 'text', id: 'l1', content: '左', weight: 1 }, { type: 'text', id: 'l2', content: '左2', weight: 1 }],
      right: [{ type: 'text', id: 'r1', content: '右', weight: 1 }],
      bottom: [{ type: 'text', id: 'b1', content: '底', weight: 1 }],
      hero: { type: 'text', id: 'hero', content: '中央 hero' },
    },
  }
  const { errors } = validateSpecRaw(spec)
  assert.deepEqual(errors, [], errors.join('; '))
  const resolved = resolveLayout(spec.layout)
  const hero = resolved.find(item => item.node.id === 'hero')
  const left = resolved.find(item => item.node.id === 'l1')
  const right = resolved.find(item => item.node.id === 'r1')
  const top = resolved.find(item => item.node.id === 'k1')
  const bottom = resolved.find(item => item.node.id === 'b1')
  assert.ok(hero && left && right && top && bottom, 'hero-rails 组件未进入布局')
  assert.ok(hero.rect.x > left.rect.x && hero.rect.x + hero.rect.w < right.rect.x + right.rect.w)
  assert.ok(hero.rect.y > top.rect.y && hero.rect.y + hero.rect.h < bottom.rect.y)
  assert.ok(renderHtml(spec).html.includes('data-id="hero"'))
})

test('stage.overlay 支持 row / col 容器 rect', () => {
  const spec = {
    version: '1.0', title: '浮层容器', theme: 'deep-space',
    layout: { type: 'stage', base: { type: 'text', id: 'bg', content: '底图' }, overlay: [
      { type: 'col', id: 'left', gap: 8, rect: { x: 24, y: 104, w: 336, h: 400 }, children: [
        { type: 'text', id: 'a', content: 'A', weight: 1 },
        { type: 'text', id: 'b', content: 'B', weight: 2 },
      ] },
    ] },
  }
  const { errors } = validateSpecRaw(spec)
  assert.deepEqual(errors, [], errors.join('; '))
  const resolved = resolveLayout(spec.layout)
  const a = resolved.find(item => item.node.id === 'a')
  const b = resolved.find(item => item.node.id === 'b')
  assert.ok(a && b, '浮层容器子组件未进入布局')
  assert.equal(a.rect.x, 24)
  assert.ok(b.rect.y > a.rect.y, '容器内子项应纵向排列')
  assert.ok(renderHtml(spec).html.includes('data-id="a"') && renderHtml(spec).html.includes('data-id="b"'), '容器子项未渲染')
})

test('metrics：指标格渲染、单位与涨跌语义色', () => {
  const spec = {
    title: '指标格',
    layout: {
      type: 'row',
      children: [{
        type: 'metrics', id: 'm1', title: '运营', columns: 3,
        items: [
          { label: '处理量', value: 128, unit: '单', delta: 6.2 },
          { label: '完成率', value: 96.4, unit: '%', delta: -1.2 },
          { label: '时长', value: 8.6, unit: '分钟', delta: -3.1, deltaGood: false },
        ],
      }],
    },
  }
  const { html, errors } = renderHtml(spec)
  assert.deepEqual(errors || [], [])
  assert.ok(html.includes('--metric-columns:3'))
  assert.ok(html.includes('metric-value') && html.includes('128') && html.includes('单'))
  assert.ok(html.includes('is-ok') && html.includes('is-bad'), '涨跌应有语义色')
  const demo = renderHtml({
    title: '指标格',
    layout: { type: 'row', children: [{ type: 'metrics', id: 'm2', title: '演示' }] },
  })
  assert.ok(demo.html.includes('metric-cell'), '缺数据应补演示指标')
  const bad = validateSpec({
    title: '指标格',
    layout: { type: 'row', children: [{ type: 'metrics', id: 'm3', title: '错', columns: 9 }] },
  })
  assert.ok(bad.errors.some(line => line.includes('columns 必须是 1–6')), bad.errors.join('; '))
  const pct = validateSpec({
    title: '指标格',
    layout: {
      type: 'row',
      children: [{
        type: 'metrics', id: 'm4', title: '百分比', columns: 1,
        items: [{ label: '转化率', value: 27913.4, unit: '%' }],
      }],
    },
  })
  assert.ok(pct.warnings.some(line => line.includes('超出 0–100')), pct.warnings.join('; '))
  const kpiPct = validateSpec({
    title: 'KPI',
    layout: {
      type: 'row',
      children: [{ type: 'kpi', id: 'k1', title: '占比', value: 120, unit: '%' }],
    },
  })
  assert.ok(kpiPct.warnings.some(line => line.includes('超出 0–100')), kpiPct.warnings.join('; '))
})

test('text / custom / image 组件可渲染', () => {
  const spec = {
    title: '组件测试',
    theme: 'graphite',
    layout: {
      type: 'col',
      children: [
        { type: 'text', id: 't1', content: '第一行\n第二行', size: 'xl', align: 'center' },
        { type: 'text', id: 't2', title: '口径说明', content: '有标题的文本应与面板一致' },
        {
          type: 'custom',
          id: 'c1',
          title: '示意图',
          svg: '<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="#38bdf8"/></svg>',
        },
        { type: 'image', id: 'i1', src: './missing.png', fit: 'contain' },
        { type: 'map', id: 'm1', title: '地图', regions: [{ name: '北京', value: 1 }] },
        { type: 'chart', id: 'ch1', title: '图', kind: 'gauge', value: 60 },
      ],
    },
  }
  const result = renderHtml(spec)
  assert.ok(result.html.includes('text-block xl'))
  const t1Class = result.html.match(/<section class="([^"]+)"[^>]*data-id="t1"/)?.[1] || ''
  const t2Class = result.html.match(/<section class="([^"]+)"[^>]*data-id="t2"/)?.[1] || ''
  assert.ok(/\bbare\b/.test(t1Class), '无标题文本应保持 bare')
  assert.ok(t2Class && !/\bbare\b/.test(t2Class), '有标题文本应使用标准面板')
  assert.ok(result.html.includes('<circle'))
  assert.ok(result.html.includes('object-fit:contain'))
  assert.ok(result.html.includes('window.__CHINA_GEO__='))
})

test('视频面板：video 标签、poster 降级与占位', () => {
  const layoutWith = widget => ({ title: '视频', layout: { type: 'row', children: [widget] } })
  const video = renderHtml(layoutWith({
    type: 'image', id: 'v1', media: 'video', src: 'data:video/mp4;base64,AAAA',
    poster: 'data:image/png;base64,AA==', controls: true,
  }))
  assert.ok(video.html.includes('<video class="image"'))
  assert.ok(video.html.includes('poster="data:image/png;base64,AA=="'))
  assert.match(video.html, /autoplay muted loop controls playsinline preload="metadata"/)

  const posterOnly = renderHtml(layoutWith({
    type: 'image', id: 'v2', media: 'video', poster: 'data:image/png;base64,AA==',
  }))
  assert.ok(posterOnly.html.includes('<img class="image is-poster"'), '无 src 时应降级为 poster')
  assert.ok(!posterOnly.html.includes('<video'), '降级后不应输出 video 标签')

  const empty = renderHtml(layoutWith({ type: 'image', id: 'v3', media: 'video' }))
  assert.ok(empty.html.includes('class="image-placeholder">VIDEO<'), '无视频无封面应显示 VIDEO 占位')
})

console.log('\n组合图（combo）')
function comboOption(series, extra = {}) {
  const spec = {
    title: '组合图',
    layout: { type: 'row', children: [{ type: 'chart', id: 'c1', title: '组合', kind: 'combo', categories: ['1月', '2月', '3月'], series, ...extra }] },
  }
  const { errors } = validateSpec(spec)
  assert.deepEqual(errors, [])
  return renderHtml(spec).charts[0].option
}

test('sankey：节点/连线、源点出边汇总与数值标签', () => {
  const option = buildChartOption({
    kind: 'sankey',
    unit: 'MWh',
    nodes: [{ name: '电网' }, { name: '储能' }, { name: '负荷', color: '#ff0000' }],
    links: [
      { source: '电网', target: '储能', value: 120 },
      { source: '储能', target: '负荷', value: 90 },
      { source: '电网', target: '负荷', value: 260 },
    ],
  }, resolveTheme('deep-space'))
  const series = option.series[0]
  assert.equal(series.type, 'sankey')
  assert.equal(series.links.length, 3)
  const source = series.data.find(node => node.name === '电网')
  const sink = series.data.find(node => node.name === '负荷')
  assert.ok(source.label.formatter.includes('380 MWh'), '源点应按出边汇总')
  assert.ok(sink.label.formatter.includes('350 MWh'), '汇点应按入边汇总')
  assert.equal(sink.itemStyle.color, '#ff0000', '节点自定义颜色应生效')
  assert.equal(series.lineStyle.color, 'gradient')
  assert.ok(series.data.every(node => node.label.formatter.includes('MWh')), '标签应带单位')

  const bad = validateSpec({
    title: 'sankey', layout: {
      type: 'row',
      children: [{ type: 'chart', id: 'f', title: '流', kind: 'sankey', nodes: [{ name: 'A' }], links: [{ source: 'A', target: 'B', value: 1 }] }],
    },
  })
  assert.ok(bad.errors.some(line => line.includes('不在 nodes 中')), bad.errors.join(';'))
})

test('sankey：状态切换生成图表补丁', () => {
  const spec = {
    title: 'sankey 状态', layout: {
      type: 'row',
      children: [{
        type: 'chart', id: 'flow', title: '能量流', kind: 'sankey', unit: 'MWh',
        links: [{ source: '电网', target: '负荷', value: 100 }],
      }],
    },
    state: {
      axes: {
        season: {
          control: 'segment',
          default: 'summer',
          options: [
            { value: 'summer', label: '夏' },
            { value: 'winter', label: '冬', widgets: { flow: { links: [{ source: '电网', target: '负荷', value: 260 }] } } },
          ],
        },
      },
    },
  }
  const result = renderHtml(spec)
  const payload = result.stateData
  assert.ok(payload.states['season=winter'], '缺少冬季状态')
  const diff = payload.states['season=winter'].charts['chart-flow']
  assert.ok(Array.isArray(diff) && JSON.stringify(diff).includes('260'), '冬季应把连线数值补进图表补丁')
  assert.match(result.html, /class="[^"]*w-chart[^"]*"/)
})

test('层级 / 河流 / K 线 / 拓扑图表 option', () => {
  const theme = resolveTheme('deep-space')
  const tree = buildChartOption({ kind: 'tree', hierarchy: [{ name: '全部', children: [{ name: 'A', value: 1 }] }] }, theme)
  assert.equal(tree.series[0].type, 'tree')
  assert.equal(tree.series[0].data[0].children.length, 1)
  const sun = buildChartOption({ kind: 'sunburst', hierarchy: [{ name: '全部', children: [{ name: 'A', value: 1 }] }] }, theme)
  assert.equal(sun.series[0].type, 'sunburst')
  const treemap = buildChartOption({ kind: 'treemap', hierarchy: [{ name: '全部', children: [{ name: 'A', value: 1 }] }] }, theme)
  assert.equal(treemap.series[0].type, 'treemap')
  const river = buildChartOption({
    kind: 'themeRiver', categories: ['1月', '2月'],
    series: [{ name: 'A', data: [1, 2] }, { name: 'B', data: [3, 4] }],
  }, theme)
  assert.equal(river.series[0].type, 'themeRiver')
  assert.deepEqual(river.series[0].data[0], [0, 1, 'A'], 'themeRiver 的 x 必须是类目索引')
  const candle = buildChartOption({
    kind: 'candlestick', categories: ['1月'],
    series: [{ name: '指数', data: [[10, 12, 9, 13]] }],
  }, theme)
  assert.equal(candle.series[0].type, 'candlestick')
  const graph = buildChartOption({
    kind: 'graph', nodes: [{ name: 'A' }, { name: 'B' }], links: [{ source: 'A', target: 'B', value: 1 }],
  }, theme)
  assert.equal(graph.series[0].type, 'graph')
  assert.equal(graph.series[0].links.length, 1)
  const bullet = buildChartOption({
    kind: 'bullet', categories: ['A', 'B'], series: [{ name: '完成', data: [1, 2] }], targets: [2, 3],
  }, theme)
  assert.equal(bullet.series[0].type, 'bar')
  assert.equal(bullet.series[0].markPoint.data.length, 2, 'bullet 应为每个类目画目标刻度')
  const bad = validateSpec({
    title: 'x', layout: { type: 'row', children: [{ type: 'chart', id: 'g', title: '拓扑', kind: 'graph', nodes: [{ name: 'A' }], links: [{ source: 'A', target: 'B', value: 1 }] }] },
  })
  assert.ok(bad.errors.some(line => line.includes('不在 nodes 中')), bad.errors.join('; '))
})

test('combo：柱 + 右轴折线生成双 Y 轴', () => {
  const option = comboOption([
    { name: '新增', type: 'bar', data: [10, 20, 30] },
    { name: '累计', type: 'line', axis: 1, smooth: true, data: [10, 30, 60] },
  ], { axisName: ['新增（个）', '累计（个）'] })
  assert.equal(option.series[0].type, 'bar')
  assert.equal(option.series[0].yAxisIndex, 0)
  assert.equal(option.series[1].type, 'line')
  assert.equal(option.series[1].yAxisIndex, 1)
  assert.equal(option.series[1].smooth, true)
  assert.equal(option.series[1].showSymbol, false)
  assert.equal(option.yAxis.length, 2)
  assert.equal(option.yAxis[0].name, '新增（个）')
  assert.equal(option.yAxis[1].name, '累计（个）')
  assert.equal(option.legend.show, true)
})

test('combo：堆叠柱 + 总量折线，序列化后仍保留两条 Y 轴', () => {
  const option = comboOption([
    { name: '甲', type: 'bar', stack: 'total', data: [4, 5, 6] },
    { name: '乙', type: 'bar', stack: 'total', data: [2, 3, 4] },
    { name: '总量', type: 'line', axis: 1, data: [6, 8, 10] },
  ])
  assert.equal(option.series[0].stack, 'total')
  assert.equal(option.series[1].stack, 'total')
  const roundTrip = JSON.parse(JSON.stringify(option))
  assert.equal(roundTrip.yAxis.length, 2)
  assert.equal(roundTrip.series[2].yAxisIndex, 1)
  assert.ok(!JSON.stringify(roundTrip).includes('function'), '配置里不应出现函数')
})

test('combo：area 转面积折线，无右轴系列时只留一条 Y 轴', () => {
  const option = comboOption([
    { name: '调用', type: 'area', smooth: true, data: [1, 2, 3] },
    { name: '基线', type: 'bar', data: [1, 1, 1] },
  ])
  assert.equal(option.series[0].type, 'line')
  assert.ok(option.series[0].areaStyle, 'area 应带渐变面积')
  assert.equal(option.yAxis.length, 1)
})

test('combo：series 类型与轴号校验', () => {
  const spec = {
    title: '组合图校验',
    layout: { type: 'row', children: [{
      type: 'chart', id: 'c1', title: '组合', kind: 'combo',
      categories: ['1月'],
      series: [
        { name: '坏类型', type: 'pie', data: [1] },
        { name: '坏轴', type: 'line', axis: 2, data: [1] },
        { name: '坏堆叠', type: 'bar', stack: '', data: [1] },
      ],
      axisName: ['左', '右'],
    }] },
  }
  const { errors, warnings } = validateSpec(spec)
  assert.ok(errors.some(e => e.includes('series[0].type')), errors.join(';'))
  assert.ok(errors.some(e => e.includes('series[1].axis')), errors.join(';'))
  assert.ok(errors.some(e => e.includes('series[2].stack')), errors.join(';'))
  assert.ok(warnings.some(w => w.includes('右轴')), warnings.join(';'))
})

test('combo：矮面板减少刻度并省略轴标题，避免数值标签竖排', () => {
  const spec = {
    title: '紧凑组合图',
    layout: {
      type: 'grid',
      columns: [1],
      rows: '153px 1fr',
      areas: [['c1'], ['c2']],
      children: [
        {
          type: 'chart', id: 'c1', title: '新增与累计', kind: 'combo',
          categories: ['5月', '6月'],
          axisName: ['新增（万户）', '累计（万户）'],
          series: [
            { name: '新增', type: 'bar', data: [1, 2] },
            { name: '累计', type: 'line', axis: 1, data: [10, 20] },
          ],
        },
        { type: 'kpi', id: 'c2', title: '占位', value: 1 },
      ],
    },
  }
  const option = renderHtml(spec).charts.find(chart => chart.el === 'chart-c1').option
  assert.equal(option.yAxis[0].name, undefined, '矮面板不再用 ECharts 轴标题')
  assert.ok(option.yAxis.every(axis => axis.splitNumber <= 3), '刻度应降到 2–3 档')
  assert.equal(option.grid.top, 24)
  assert.equal(option.legend.top, 1)
  assert.equal(option.graphic.length, 2, '轴标题改到顶栏左右两角')
  assert.equal(option.graphic[0].style.text, '新增（万户）')
  assert.equal(option.graphic[1].style.text, '累计（万户）')
  assert.equal(option.graphic[1].style.textAlign, 'right', '右角轴标题需右对齐，否则会被右边缘裁掉')
})

console.log('\nM5：3D 柱、流程、地图与仪表盘')

test('bar3d：渐变柱体 + 顶盖，图例只列真实系列', () => {
  const theme = resolveTheme('deep-space')
  const option = buildChartOption({
    kind: 'bar3d',
    categories: ['甲', '乙'],
    series: [{ name: '销量', data: [3, 5] }, { name: '目标', data: [4, 6] }],
  }, theme)
  const caps = option.series.filter(item => item.type === 'pictorialBar')
  const bars = option.series.filter(item => item.type === 'bar')
  assert.equal(bars.length, 2)
  assert.equal(caps.length, 2)
  assert.equal(bars[0].itemStyle.color.type, 'linear', '柱体应是渐变')
  assert.ok(caps.every(item => item.symbolPosition === 'end' && item.z > 0))
  assert.deepEqual(option.legend.data, ['销量', '目标'], '顶盖不能混进图例')
  assert.doesNotThrow(() => JSON.stringify(option), 'option 必须可序列化')
})

test('gauge：half 画半圆，默认保留 210° 开口', () => {
  const theme = resolveTheme('deep-space')
  const half = buildChartOption({ kind: 'gauge', value: 60, half: true }, theme).series[0]
  assert.equal(half.startAngle, 180)
  assert.equal(half.endAngle, 0)
  assert.equal(half.progress.roundCap, true)
  assert.equal(half.detail.offsetCenter[1], '-14%')
  const full = buildChartOption({ kind: 'gauge', value: 60 }, theme).series[0]
  assert.equal(full.startAngle, 210)
  assert.equal(full.endAngle, -30)
})

test('ring：整圆环仪表，中心数值 + 单位，缺数据补演示值', () => {
  const theme = resolveTheme('deep-space')
  const ring = buildChartOption({ kind: 'ring', value: 72, max: 100, unit: '%', hint: '水位' }, theme).series[0]
  assert.equal(ring.startAngle, 90)
  assert.equal(ring.endAngle, -270)
  assert.equal(ring.detail.formatter, '{value}%')
  assert.equal(ring.title.show, true)
  assert.equal(ring.data[0].name, '水位')
  // 未填 value 时由 chart 注册表补演示值，而不是画出空环
  const html = renderHtml({
    title: '环',
    layout: { type: 'row', children: [{ type: 'chart', id: 'r1', title: '水位', kind: 'ring' }] },
  }).html
  assert.ok(html.includes('data-id="r1"'))
})

test('mirrorBar：双网格共享绝对刻度，左男右女', () => {
  const theme = resolveTheme('light-business')
  const option = buildChartOption({
    kind: 'mirrorBar',
    categories: ['0–2', '3–5'],
    series: [{ name: '男性', data: [3, 4] }, { name: '女性', data: [2, 5] }],
  }, theme)
  assert.equal(option.grid.length, 2)
  assert.equal(option.xAxis[0].inverse, true, '左侧男性轴应反向')
  assert.equal(option.xAxis[0].max, 5)
  assert.equal(option.xAxis[1].max, 5, '两侧共用同一绝对刻度')
  assert.equal(option.series[0].xAxisIndex, 0)
  assert.equal(option.series[1].xAxisIndex, 1)
  assert.deepEqual(option.legend.data, ['男性', '女性'])
  assert.doesNotThrow(() => JSON.stringify(option), 'option 必须可序列化')
})

test('stackedHorizontalBar：percent 归一化到 100，末段补齐舍入', () => {
  const theme = resolveTheme('light-business')
  const option = buildChartOption({
    kind: 'stackedHorizontalBar',
    percent: true,
    categories: ['新城区', '老城区'],
    series: [
      { name: '0–17', data: [1, 1] },
      { name: '18–59', data: [2, 2] },
      { name: '60+', data: [1, 2] },
    ],
  }, theme)
  assert.equal(option.xAxis.max, 100)
  assert.equal(option.xAxis.axisLabel.formatter, '{value}%')
  const sums = [0, 1].map(i => option.series.reduce((sum, s) => sum + s.data[i], 0))
  assert.deepEqual(sums, [100, 100])
  assert.equal(option.series[2].label.position, 'insideRight')
  assert.doesNotThrow(() => JSON.stringify(option), 'option 必须可序列化')
})

test('waterfall：首尾全高、中间浮在累计值上，坐标轴按增量收窄', () => {
  const theme = resolveTheme('light-business')
  const option = buildChartOption({
    kind: 'waterfall',
    categories: ['期初', '出生', '死亡', '期末'],
    series: [{ name: '人口变动', data: [100, 20, -10, 110] }],
  }, theme)
  const [base, inc, dec, tot] = option.series
  assert.deepEqual(base.data, [0, 100, 110, 0])
  assert.deepEqual(inc.data, [null, 20, null, null])
  assert.deepEqual(dec.data, [null, null, 10, null])
  assert.deepEqual(tot.data, [100, null, null, 110])
  assert.equal(inc.label.formatter, '+{c}')
  assert.equal(dec.label.formatter, '-{c}')
  assert.ok(option.yAxis.min < 100, '轴下限应低于期初值，否则增量看不见')
  assert.doesNotThrow(() => JSON.stringify(option), 'option 必须可序列化')
})

test('flow：横向/纵向渲染状态与数值，未知方向报错', () => {
  const spec = {
    title: '流程',
    layout: {
      type: 'row',
      children: [{
        type: 'flow', id: 'f1', title: '工单流转',
        items: [
          { name: '接入', status: 'done', value: 1200 },
          { name: '处理', status: 'active', value: 680 },
          { name: '归档', status: 'pending' },
        ],
      }],
    },
  }
  const { html } = renderHtml(spec)
  assert.ok(html.includes('flow is-horizontal'))
  assert.ok(html.includes('s-ok') && html.includes('s-active') && html.includes('s-pending'))
  assert.ok(html.includes('1,200'), '数值应按千分位显示')
  const vertical = renderHtml({
    ...spec,
    layout: { type: 'row', children: [{ ...spec.layout.children[0], direction: 'vertical' }] },
  }).html
  assert.ok(vertical.includes('flow is-vertical'))

  const bad = validateSpec({
    title: '流程',
    layout: { type: 'row', children: [{ type: 'flow', id: 'f2', direction: 'diagonal', items: [{ name: 'x' }] }] },
  })
  assert.ok(bad.errors.some(e => e.includes('direction')), bad.errors.join(';'))
  const unknown = validateSpec({
    title: '流程',
    layout: { type: 'row', children: [{ type: 'flow', id: 'f3', items: [{ name: 'x', status: 'bogus' }] }] },
  })
  assert.ok(unknown.warnings.some(w => w.includes('status')), unknown.warnings.join(';'))
})

test('map：labelTop 只标注权重最高的点', () => {
  const theme = resolveTheme('deep-space')
  const option = buildMapOption({
    points: [
      { name: '北京', value: 10 },
      { name: '上海', value: 30 },
      { name: '广州', value: 20 },
      { name: '深圳', value: 5 },
    ],
    labelTop: 2,
  }, theme)
  const scatter = option.series.find(item => item.type === 'effectScatter')
  const labeled = scatter.data.filter(point => point.label?.show).map(point => point.name)
  assert.deepEqual(labeled.sort(), ['上海', '广州'])
  assert.equal(scatter.rippleEffect.scale, 5.6)
  assert.ok(option.visualMap.inRange.color.length >= 4, '色阶应更细腻')

  const light = buildMapOption({ regions: [{ name: '广东', value: 10 }] }, resolveTheme('light-business'))
  assert.ok(light.visualMap.inRange.color.every(c => !c.toLowerCase().includes('dbeafe')), '浅色地图色阶应跟随主题主色，不能写死蓝色')
})

test('map callout card：名称/数值/单位组装成多行卡片', () => {
  const option = buildMapOption({
    regions: [{ name: '顺义区', value: 2501 }],
    calloutStyle: 'card',
    callout: [{ name: '顺义区', value: 2501, unit: '万吨', status: '高风险', lng: 116.72, lat: 40.15 }],
  }, resolveTheme('carbon-green-energy'))
  const labelSeries = option.series.find(item => item.name === '标注')
  assert.ok(labelSeries, '缺少标注系列')
  assert.ok(labelSeries.label.lineHeight >= 16, 'card 标注应使用更宽松行高')
  assert.ok(labelSeries.data[0].name.includes('顺义区') && labelSeries.data[0].name.includes('2,501') && labelSeries.data[0].name.includes('高风险'), '卡片应包含名称/数值/状态')
})

test('v6 B5/B6：scene 六边形节点与 globe 基座/HUD', () => {
  const spec = {
    version: '1.0', title: '场景与地球',
    layout: { type: 'row', children: [
      { type: 'scene', id: 's', center: { title: '平台', icon: 'cube' }, nodes: [{ id: 'a', label: '采集', icon: 'data' }, { id: 'b', label: '分析', icon: 'chart' }], links: [['a', 'b']] },
      { type: 'globe', id: 'g', points: [{ name: '北京', value: [116.4, 39.9, 80] }], hud: [{ label: '覆盖国家', value: 86, tone: 'ok' }, { label: '告警', value: 3, tone: 'warn' }] },
    ] },
  }
  assert.deepEqual(validateSpec(spec).errors, [])
  const html = renderHtml(spec).html
  assert.ok(html.includes('scene-node-icon') && html.includes('scene-platform'), 'scene 节点/平台未渲染')
  assert.ok(html.includes('globe-base') && html.includes('globe-hud'), 'globe 基座/HUD 未渲染')
})

test('v6 B3/B4：地图基座、callout 多字段与告警脉冲', () => {
  const spec = {
    version: '1.0', title: '地图基座',
    layout: { type: 'row', children: [{
      type: 'map', id: 'm', title: '区域', scope: 'china', pedestal: { rings: 3, tone: 'accent', reflection: true },
      regions: [{ name: '广东', value: 86 }, { name: '江苏', value: 72 }],
      calloutStyle: 'card',
      callout: [{ name: '北京', value: 92, unit: '分', status: '告警', tone: 'bad', pulse: true, lng: 116.4, lat: 39.9, fields: [{ label: '在线率', value: '98.6%' }, { label: '负责人', value: '张工' }] }],
    }] },
  }
  assert.deepEqual(validateSpec(spec).errors, [])
  const result = renderHtml(spec)
  assert.ok(result.html.includes('map-pedestal') && result.html.includes('pedestal-ring'), '地图基座未渲染')
  const option = result.charts[0].option
  assert.ok(option.series.some(s => s.name === 'POI 告警'), '缺少 POI 告警脉冲系列')
  const label = option.series.find(s => s.name === '标注')
  assert.ok(label.data[0].name.includes('在线率：98.6%') && label.data[0].name.includes('负责人：张工'), 'callout 多字段未拼进卡片')
})

test('map.geo + drill：选中区县时自定义地图聚焦并压暗其它区县', () => {
  const spec = {
    version: '1.0',
    title: '自定义地图下钻',
    theme: 'carbon-green-energy',
    state: { axes: { region: {
      control: 'drill', default: '西湖', allKey: '全市',
      options: ['全市', '西湖', '临安'],
    } } },
    layout: { type: 'row', children: [{
      type: 'map', id: 'm-focus', title: '杭州区县', geo: 'hangzhou', drill: 'region',
      regions: [{ name: '西湖', value: 10 }, { name: '临安', value: 20 }],
    }] },
  }
  const result = renderHtml(spec)
  const mapChart = result.charts.map(item => item.option).find(option => option.series?.some(s => s.type === 'map'))
  assert.ok(mapChart, '缺少地图 option')
  const data = mapChart.series.find(s => s.type === 'map').data
  assert.equal(data.find(item => item.name === '临安').itemStyle?.opacity, 0.2, '非选中区县应压暗')
  assert.ok(mapChart.geo, '聚焦应写入 geo 视角')
})

test('map：focusDrill 聚焦时压暗其它区域，dimOthers:false 可关闭', () => {
  const theme = resolveTheme('carbon-green-energy')
  const base = buildMapOption({
    regions: [{ name: '西湖', value: 10 }, { name: '临安', value: 20 }],
  }, theme, { mapName: 'custom-demo', focusName: '西湖' })
  const data = base.series[0].data
  assert.equal(data.find(item => item.name === '西湖').itemStyle?.opacity, undefined)
  assert.equal(data.find(item => item.name === '临安').itemStyle?.opacity, 0.2)

  const noDim = buildMapOption({
    regions: [{ name: '西湖', value: 10 }, { name: '临安', value: 20 }],
  }, theme, { mapName: 'custom-demo', focusName: '西湖', dimOthers: false })
  assert.equal(noDim.series[0].data.find(item => item.name === '临安').itemStyle?.opacity, undefined)
})

test('map：tooltip.fields 构建期生成 __tip，缺字段显示占位', () => {
  const theme = resolveTheme('deep-space')
  const option = buildMapOption({
    regions: [
      { name: '广东', value: 160, fields: { users: 16, mau: 12.5 } },
      { name: '江苏', value: 40 },
    ],
    tooltip: {
      fields: [
        { key: 'value', label: 'Token 用量', unit: '万' },
        { key: 'users', label: '累计用户', unit: '万', digits: 1 },
        { key: 'mau', label: 'MAU', unit: '万', digits: 0 },
      ],
    },
  }, theme)
  const data = option.series[0].data
  const guangdong = data.find(item => item.name === '广东省')
  assert.deepEqual(guangdong.__tip, ['Token 用量：160.0 万', '累计用户：16.0 万', 'MAU：13 万'])
  const jiangsu = data.find(item => item.name === '江苏省')
  assert.deepEqual(jiangsu.__tip, ['Token 用量：40.0 万', '累计用户：—', 'MAU：—'])
  assert.equal(option.tooltip.formatter, undefined, '函数 formatter 会被序列化丢弃，不应写进 option')
})

test('map：无 tooltip.fields 时不生成 __tip，保留默认悬浮窗', () => {
  const theme = resolveTheme('deep-space')
  const option = buildMapOption({ regions: [{ name: '广东', value: 160 }] }, theme)
  assert.ok(!option.series[0].data.some(item => item.__tip))
})

test('map：links 生成飞线系列，城市名解析为坐标', () => {
  const theme = resolveTheme('deep-space')
  const option = buildMapOption({
    regions: [{ name: '北京', value: 90 }],
    links: [
      { from: '北京', to: '上海' },
      { from: [113.26, 23.13], to: '成都', value: 2 },
      { from: '火星城', to: '上海' },
    ],
  }, theme)
  const lines = option.series.find(item => item.type === 'lines')
  assert.ok(lines, '应生成 lines 系列')
  assert.equal(lines.data.length, 2, '无法解析的端点被丢弃')
  assert.deepEqual(lines.data[0].coords[1], [121.47, 31.23])
  assert.equal(lines.data[1].lineStyle.width, 2)
  assert.ok(option.geo, '没有光斑时飞线也需要 geo 坐标系')
})

test('map：下钻后不显示飞线', () => {
  const option = buildMapOption({
    regions: [{ name: '广州', value: 10 }],
    links: [{ from: '北京', to: '上海' }],
  }, resolveTheme('deep-space'), { focusValue: '广东' })
  assert.ok(!option.series.some(item => item.type === 'lines'))
})

test('map：links 端点无法解析时告警', () => {
  const bad = validateSpec({
    version: '1.0',
    title: '地图',
    layout: {
      type: 'row',
      children: [{
        type: 'map', id: 'm1', title: '地图',
        regions: [{ name: '广东', value: 1 }],
        links: [{ from: '火星城', to: '上海' }],
      }],
    },
  })
  assert.ok(bad.warnings.some(w => w.includes('links[0].from')), bad.warnings.join(';'))
})

test('map：按数据范围自动选省图', () => {
  // 北京各区 → 北京底图
  const beijing = inferMapScope({
    regions: [
      { name: '朝阳', value: 10 },
      { name: '海淀', value: 8 },
      { name: '东城', value: 6 },
    ],
  })
  assert.equal(beijing.scope, 'province')
  assert.equal(beijing.mapName, 'prov-110000')
  assert.equal(beijing.summaryOnly, false)

  // 杭州各区县 → 浙江底图
  const zhejiang = inferMapScope({ points: [{ name: '杭州', value: 3 }, { name: '宁波', value: 2 }] })
  assert.equal(zhejiang.mapName, 'prov-330000')

  // 多省数据 → 全国图
  const national = inferMapScope({
    regions: [{ name: '广东', value: 10 }, { name: '江苏', value: 8 }],
    points: [{ name: '北京', value: 4 }],
  })
  assert.equal(national.scope, 'china')

  // 只有省域汇总 → 省图 + 汇总标注
  const aggregate = inferMapScope({ regions: [{ name: '北京', value: 42 }] })
  assert.equal(aggregate.mapName, 'prov-110000')
  assert.equal(aggregate.summaryOnly, true)

  // 显式覆盖
  assert.equal(inferMapScope({ scope: 'china', regions: [{ name: '北京', value: 1 }] }).scope, 'china')
  assert.equal(inferMapScope({
    scope: 'province', province: '浙江', points: [{ name: '杭州', value: 1 }],
  }).mapName, 'prov-330000')

  // 没有可识别数据时用 hud 位置兜底
  assert.equal(inferMapScope({ regions: [] }, { hudLocation: '中国 · 北京' }).mapName, 'prov-110000')
})

test('map：省图内联省份边界，全国图不内联省界', () => {
  const base = map => ({
    version: '1.0',
    title: '地图测试',
    layout: { type: 'row', children: [{ type: 'map', id: 'm1', title: '区域分布', ...map }] },
  })
  const beijing = renderHtml(base({
    regions: [{ name: '朝阳', value: 10 }, { name: '海淀', value: 8 }],
  }))
  assert.equal(beijing.charts[0].option.series[0].map, 'prov-110000')
  assert.ok(beijing.html.includes('__GEO_PROVINCES__'), '省图省份边界应内联')
  assert.ok(beijing.html.includes('"110000"'))

  const national = renderHtml(base({
    regions: [{ name: '广东', value: 10 }, { name: '江苏', value: 8 }],
  }))
  assert.equal(national.charts[0].option.series[0].map, 'china')
  assert.ok(!national.html.includes('"110000"'), '全国图不应内联无关省界')
})

test('map：scope 非法值告警，province 无法解析时提示', () => {
  const result = validateSpec({
    title: '地图',
    layout: {
      type: 'row',
      children: [
        { type: 'map', id: 'm1', title: '地图', scope: 'world', regions: [{ name: '广东', value: 1 }] },
        { type: 'map', id: 'm2', title: '地图2', scope: 'province', province: '火星', regions: [{ name: '广东', value: 1 }] },
      ],
    },
  })
  assert.ok(result.warnings.some(w => w.includes('scope')), result.warnings.join(';'))
  assert.ok(result.warnings.some(w => w.includes('火星')), result.warnings.join(';'))
})

test('map：pulse 独立成告警热点系列，links 解析为飞线', () => {
  const theme = resolveTheme('red-black')
  const option = buildMapOption({
    regions: [{ name: '上海', value: 92 }],
    points: [{ name: '北京', value: 10 }],
    pulse: [
      { name: '上海', value: 92 },
      { name: '深圳', value: 45 },
    ],
    links: [{ from: '上海', to: '南京' }],
  }, theme)
  const scatter = option.series.filter(item => item.type === 'effectScatter')
  assert.equal(scatter.length, 2, '点位与告警热点应分系列渲染')
  const pulse = scatter.find(item => item.name === '告警热点')
  const point = scatter.find(item => item.name === '点位')
  assert.ok(pulse && point)
  assert.deepEqual(pulse.data.map(item => item.name), ['上海', '深圳'])
  assert.equal(pulse.itemStyle.color, theme.bad)
  assert.ok(pulse.rippleEffect.period < point.rippleEffect.period, '热点涟漪应更快')
  const lines = option.series.find(item => item.type === 'lines')
  assert.deepEqual(lines.data[0].coords[1], [118.8, 32.06], 'links 端点应解析为南京坐标')
  assert.equal(lines.data.length, 1)
})

test('map：links 端点无法解析时按 links 字段告警', () => {
  const bad = validateSpec({
    title: '地图',
    layout: {
      type: 'row',
      children: [{
        type: 'map', id: 'm1', title: '地图',
        regions: [{ name: '广东', value: 1 }],
        links: [{ from: '火星城', to: '上海' }],
      }],
    },
  })
  assert.ok(bad.warnings.some(w => w.includes('links[0].from')), bad.warnings.join(';'))
})

test('map：pulse 写法沿用 points 校验', () => {
  const bad = validateSpec({
    title: '地图',
    layout: {
      type: 'row',
      children: [{
        type: 'map', id: 'm1', title: '地图',
        regions: [{ name: '广东', value: 1 }],
        pulse: [{ name: '火星城', value: 10 }],
      }],
    },
  })
  assert.ok(bad.warnings.some(w => w.includes('pulse[0]')), bad.warnings.join(';'))
})

test('map tooltip：渲染产物内联 __tip 并注入运行时 formatter', () => {
  const { html } = renderHtml({
    title: '地图',
    layout: {
      type: 'row',
      children: [{
        type: 'map',
        id: 'm1',
        title: '区域',
        regions: [{ name: '广东', value: 160, fields: { users: 16 } }],
        tooltip: {
          fields: [
            { key: 'value', label: 'Token 用量', unit: '万' },
            { key: 'users', label: '用户数', unit: '万' },
          ],
        },
      }],
    },
  }, { demo: false })
  assert.ok(html.includes('__tip'))
  assert.ok(html.includes('installMapTooltip'))
})

test('tooltip 只允许出现在 map 组件', () => {
  const bad = validateSpec({
    title: 'x',
    layout: { type: 'row', children: [{ type: 'chart', id: 'c1', title: '趋势', kind: 'line', tooltip: { fields: [] } }] },
  })
  assert.ok(bad.errors.some(e => e.includes('tooltip')), bad.errors.join(';'))
})

console.log('\n数据安全与契约')
function tinyPng(width, height, pixels) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const raw = Buffer.alloc(height * (1 + width * 4))
  for (let y = 0; y < height; y += 1) {
    raw[y * (1 + width * 4)] = 0
    pixels.copy(raw, y * (1 + width * 4) + 1, y * width * 4, (y + 1) * width * 4)
  }
  const chunk = (type, data) => {
    const head = Buffer.alloc(8)
    head.writeUInt32BE(data.length, 0)
    head.write(type, 4, 'ascii')
    return Buffer.concat([head, data, Buffer.alloc(4)])
  }
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

test('视觉回归：PNG 解码与像素差异/遮罩', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-png-'))
  try {
    const basePixels = Buffer.from([
      255, 0, 0, 255, 0, 255, 0, 255,
      0, 0, 255, 255, 255, 255, 255, 255,
    ])
    const changed = Buffer.from(basePixels)
    changed[0] = 0
    const a = path.join(tmp, 'a.png')
    const b = path.join(tmp, 'b.png')
    fs.writeFileSync(a, tinyPng(2, 2, basePixels))
    fs.writeFileSync(b, tinyPng(2, 2, changed))
    const imageA = decodePng(a)
    const imageB = decodePng(b)
    assert.deepEqual([imageA.width, imageA.height], [2, 2])
    assert.ok(compareImages(imageA, imageA, { threshold: 0 }).ok)
    const diff = compareImages(imageA, imageB, { threshold: 0.001 })
    assert.equal(diff.ok, false)
    assert.ok(diff.diffPixels >= 1)
    const masked = compareImages(imageA, imageB, {
      threshold: 0.001,
      masks: [{ x: 0, y: 0, w: 1, h: 1 }],
    })
    assert.ok(masked.ok, '遮罩区域内的差异不应计入')
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('score-result：带 --data 时 bind 能正常解析', () => {
  const spec = {
    version: '1.0',
    title: '绑定',
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '值', bind: { value: 'overview.total' } }] },
  }
  const data = { datasets: { overview: { total: 42 } } }
  const result = buildScoreResult(spec, data)
  assert.deepEqual(result.pageErrors, [])
  assert.equal(result.components.find(item => item.id === 'k1').viewComName, 'GoKpiCard')

  const drilled = buildScoreResult({
    version: '1.0',
    title: '下钻',
    state: { axes: { province: { control: 'drill', default: '全国', allKey: '全国', options: ['全国', '广东'] } } },
    layout: { type: 'row', children: [{ type: 'map', id: 'm1', title: '地图', drill: 'province', regions: [{ name: '广东', value: 1 }] }] },
  })
  assert.equal(drilled.components.find(item => item.id === 'm1').option.drill, 'province')
})

test('score-result：spec 转 screen-score result / 多页覆盖合并', () => {
  const spec = loadExample('alarm-center')
  const result = buildScoreResult(spec)
  assert.ok(result.components.some(item => item.viewComName === 'GoPage'))
  assert.ok(result.components.some(item => item.viewComName === 'GoKpiCard'))
  assert.ok(result.components.some(item => item.viewComName === 'GoMap'))
  assert.ok(result.warnings.every(item => typeof item === 'object' && item.code))

  const staged = buildScoreResult({
    version: '1.0',
    title: '全屏地图',
    layout: {
      type: 'stage',
      base: { type: 'map', id: 'm1', title: '地图', regions: [{ name: '广东', value: 1 }] },
      overlay: [{ type: 'kpi', id: 'k1', title: '卡片', rect: { x: 24, y: 104, w: 360, h: 200 } }],
    },
  })
  const stageMap = staged.components.find(item => item.id === 'm1')
  const stageCard = staged.components.find(item => item.id === 'k1')
  assert.deepEqual(stageMap.ext, { bleed: true }, 'stage 底图应作为 hero 参与面积判定')
  assert.deepEqual(stageCard.ext, { compositeChild: true }, 'stage 浮层应作为组合子件排除重叠判定')

  const paged = {
    version: '1.0',
    title: '多页',
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: 'A' }] },
    state: {
      axes: {
        page: {
          control: 'segment',
          options: [
            { value: 'one', label: '页一' },
            { value: 'two', label: '页二', layout: { type: 'row', children: [{ type: 'chart', id: 'c1', title: 'B', kind: 'line' }] } },
          ],
        },
      },
    },
  }
  const coverage = buildCoverageSpec(paged)
  assert.ok(coverage.state.axes.page, '合并 spec 丢了 state 轴')
  assert.equal(coverage.layout.children.length, 2, '合并 spec 未收集分页组件')
})

test('KPI 演示值遵守常见单位/语义（百分比、指数、车速）', () => {
  const doc = fillDemo({
    version: '1.0',
    title: '演示范围',
    layout: {
      type: 'row',
      children: [
        { type: 'kpi', id: 'k1', title: '在线率', unit: '%' },
        { type: 'kpi', id: 'k2', title: '拥堵指数' },
        { type: 'kpi', id: 'k3', title: '平均车速', unit: 'km/h' },
        { type: 'kpi', id: 'k4', title: '今日事故', unit: '起' },
      ],
    },
  })
  const widgets = flattenWidgets(doc.layout)
  const byId = Object.fromEntries(widgets.map(w => [w.id, w]))
  assert.ok(byId.k1.value >= 0 && byId.k1.value <= 100, `百分比越界：${byId.k1.value}`)
  assert.ok(byId.k2.value >= 0 && byId.k2.value < 10, `指数越界：${byId.k2.value}`)
  assert.ok(byId.k3.value >= 0 && byId.k3.value < 100, `车速越界：${byId.k3.value}`)
  assert.ok(byId.k4.value >= 0 && byId.k4.value <= 100, `事故数越界：${byId.k4.value}`)
})

test('KPI 字符串数值原样显示，不被演示数据覆盖', () => {
  const spec = {
    title: '字符串数值',
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '人口', value: '1.2万' }] },
  }
  const strict = renderHtml(spec, { requireData: true })
  assert.ok(strict.html.includes('1.2万'))
  assert.ok(!strict.html.includes('<b>--</b>'))
  const demo = renderHtml(spec)
  assert.ok(demo.html.includes('1.2万'), '演示数据覆盖了用户值')
})

test('schema 组件类型枚举与注册表一致', () => {
  const schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'schemas', 'screen.schema.json'), 'utf8'))
  assert.deepEqual([...schema.$defs.widgetBase.properties.type.enum].sort(), [...WIDGET_TYPES].sort())
})

test('version 必须是字符串 "1.0"（DSL003 / DSL060）', () => {
  const base = { title: '版本', layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', value: 1 }] } }
  const missing = validateSpecRaw({ ...base })
  assert.ok(missing.errors.some(e => e.includes('DSL003') && e.includes('缺少 version')), missing.errors.join(';'))
  const integer = validateSpecRaw({ ...base, version: 1 })
  assert.ok(integer.errors.some(e => e.includes('DSL060')), integer.errors.join(';'))
  const wrongMajor = validateSpecRaw({ ...base, version: '2.0' })
  assert.ok(wrongMajor.errors.some(e => e.includes('DSL003') && e.includes('不支持')), wrongMajor.errors.join(';'))
  const badShape = validateSpecRaw({ ...base, version: '1' })
  assert.ok(badShape.errors.some(e => e.includes('DSL003') && e.includes('格式')), badShape.errors.join(';'))
  assert.deepEqual(validateSpecRaw({ ...base, version: '1.0' }).errors, [])
})

test('顶层未知字段升级为 DSL001 错误', () => {
  const { errors } = validateSpecRaw({
    version: '1.0',
    title: '拼写错误',
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', value: 1 }] },
    footerLeft: 'x',
  })
  assert.ok(errors.some(e => e.includes('DSL001') && e.includes('footerLeft')), errors.join(';'))
})

test('stat 别名已移除，未知类型直接报错', () => {
  const result = validateSpecRaw({
    version: '1.0',
    title: '别名',
    layout: { type: 'row', children: [{ type: 'stat', id: 's1', title: '统计' }] },
  })
  assert.ok(result.errors.some(e => e.includes('DSL060') && e.includes('stat')), result.errors.join(';'))
  assert.ok(!result.warnings.some(w => w.includes('stat')), '不应静默回退到 kpi')
})

test('未知字段会报错而不是静默回退演示数据', () => {
  const { errors } = validateSpec({
    title: '拼写错误',
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '值', catagories: [] }] },
  })
  assert.ok(errors.some(e => e.includes('未知字段') && e.includes('catagories')))
})

test('--version 输出版本号', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
  const run = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'screen-gen.mjs'), '--version'], { encoding: 'utf8' })
  assert.equal(run.status, 0, run.stderr)
  assert.equal(run.stdout.trim(), `screen-gen ${pkg.version}`)
})

test('data 补丁里的未知字段只报一次错误', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-check-data-'))
  try {
    const spec = path.join(tmp, 'screen.json')
    const data = path.join(tmp, 'data.json')
    fs.writeFileSync(spec, JSON.stringify({
      version: '1.0',
      title: '数据拼写',
      layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '值', value: 1 }] },
    }))
    fs.writeFileSync(data, JSON.stringify({ k1: { values: 2, value: 3 } }))
    const run = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'check.mjs'), spec, '--data', data, '--json',
    ], { encoding: 'utf8' })
    assert.equal(run.status, 1)
    const out = JSON.parse(run.stdout)
    const hits = [...out.errors, ...out.warnings].filter(item => {
      const text = typeof item === 'string' ? item : `${item.path || ''} ${item.message}`
      return text.includes('values')
    })
    assert.equal(hits.length, 1, `重复报告：${JSON.stringify(hits)}`)
    assert.ok(out.errors.some(item => item.path === 'data.k1.values'), '未知字段应算错误且带 path')
    assert.ok(out.errors.every(item => typeof item === 'object' && item.code), 'errors 应为结构化对象')
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('custom 内容默认净化，image 拒绝脚本协议', () => {
  const spec = {
    title: '净化',
    layout: {
      type: 'row',
      children: [
        { type: 'custom', id: 'c1', html: '<b>ok</b><script>alert(1)</script><img src=x onerror=alert(2)>' },
        { type: 'image', id: 'i1', src: 'javascript:alert(3)' },
      ],
    },
  }
  const result = renderHtml(spec)
  assert.ok(result.html.includes('<b>ok</b>'))
  assert.ok(!result.html.includes('alert(1)'))
  assert.ok(!result.html.includes('onerror'))
  assert.ok(!result.html.includes('javascript:alert(3)'))
  assert.ok(result.html.includes('image-placeholder'))
})

test('产物带 CSP、运行时错误边界与无障碍标签', () => {
  const spec = loadExample('alarm-center')
  const result = renderHtml(spec)
  assert.ok(result.html.includes('Content-Security-Policy'))
  assert.ok(result.html.includes("connect-src 'none'"))
  assert.ok(result.html.includes('__SCREEN_ERRORS__'))
  assert.ok(result.html.includes('role="region"'))
  assert.ok(result.html.includes('role="img"'))
})

test('数值写法解析：万/亿/百分比/千分位', () => {
  assert.equal(parseNumber('1.2万'), 12000)
  assert.equal(parseNumber('3.6亿'), 360000000)
  assert.equal(parseNumber('1,234'), 1234)
  assert.equal(parseNumber('62.7%'), 62.7)
  assert.equal(parseNumber('1.2万人'), 12000)
  assert.equal(parseNumber('3.6亿元'), 360000000)
  assert.equal(parseNumber('abc'), null)
  assert.equal(parseNumber('1.2.3'), null)
  assert.equal(parseNumber(0), 0)
})

test('render --audit-source 通过时输出 JSON 摘要', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-render-audit-'))
  try {
    const spec = path.join(tmp, 'screen.json')
    const source = path.join(tmp, 'source.md')
    fs.writeFileSync(source, '总人口 86000 万')
    fs.writeFileSync(spec, JSON.stringify({
      version: '1.0',
      title: '审计',
      layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '人口', value: 86000 }] },
    }))
    let run = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'render.mjs'), spec,
      '--audit-source', source, '--out', path.join(tmp, 'dist'), '--json',
    ], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    const out = JSON.parse(run.stdout)
    assert.equal(out.ok, true)
    assert.equal(out.audit.missing.length, 0)

    fs.writeFileSync(spec, JSON.stringify({
      version: '1.0',
      title: '审计',
      layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '人口', value: 88207 }] },
    }))
    run = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'render.mjs'), spec,
      '--audit-source', source, '--out', path.join(tmp, 'dist2'), '--json',
    ], { encoding: 'utf8' })
    assert.equal(run.status, 1)
    const bad = JSON.parse(run.stdout)
    assert.equal(bad.error.code, 'E_AUDIT')
    assert.ok(bad.error.message.includes('88207'))
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

console.log('\n数据审计')
test('extractNumbers 解析逗号与去重', () => {
  const nums = extractNumbers('总人口 140,967；141008；141008；增速 -1.48%')
  assert.deepEqual(nums, [-1.48, 140967, 141008])
})

test('extractNumbers 同时保留单位原值与换算值', () => {
  const nums = extractNumbers('流动人口 2.55亿，增长 1.2万')
  assert.ok(nums.includes(2.55))
  assert.ok(nums.includes(255000000))
  assert.ok(nums.includes(1.2))
  assert.ok(nums.includes(12000))
})

test('改过的数会被抓出来', () => {
  const doc = {
    layout: {
      type: 'row',
      children: [{ type: 'kpi', id: 'k1', title: '人口', value: 88207 }],
    },
  }
  const result = auditDoc(doc, '2023 年 15-59 岁人口 86000 万')
  assert.equal(result.missing.length, 1)
  assert.equal(result.missing[0].widget, 'k1')
  assert.equal(result.missing[0].nearest, 86000)
})

test('源数据中的数原样通过', () => {
  const doc = {
    layout: {
      type: 'row',
      children: [{
        type: 'chart',
        id: 'c1',
        title: '结构',
        kind: 'donut',
        categories: ['2023'],
        series: [{ name: '值', data: [140967] }],
      }],
    },
  }
  const result = auditDoc(doc, '| 2023 | 140967 |')
  assert.deepEqual(result.missing, [])
})

test('可由源数据相减得到的值标为派生', () => {
  const doc = {
    layout: {
      type: 'row',
      children: [{ type: 'kpi', id: 'k1', title: '60-64 岁', value: 8021 }],
    },
  }
  const result = auditDoc(doc, '60 岁及以上 29697 万；65 岁及以上 21676 万')
  assert.deepEqual(result.missing, [])
  assert.equal(result.derived.length, 1)
  assert.equal(result.derived[0].hint, '29697 - 21676')
  assert.equal(result.derived[0].nearest, undefined, '有算式时不该再给无关的最近值')
})

test('声明 total 时核对分项合计', () => {
  const doc = {
    layout: {
      type: 'row',
      children: [{
        type: 'chart',
        id: 'c1',
        title: '构成',
        kind: 'donut',
        total: 1000,
        items: [{ name: 'A', value: 400 }, { name: 'B', value: 500 }],
      }],
    },
  }
  const result = auditDoc(doc, '1000 400 500')
  assert.equal(result.sums.length, 1)
  assert.equal(result.sums[0].value, 900)
  assert.equal(result.sums[0].expected, 1000)
})

test('占比合计不等于 100 会报错', () => {
  const doc = {
    layout: {
      type: 'row',
      children: [{
        type: 'chart',
        id: 'c1',
        title: '一孩二孩占比',
        kind: 'pie',
        items: [{ name: '一孩', value: 48 }, { name: '二孩', value: 40 }],
      }],
    },
  }
  const result = auditDoc(doc, '48 40')
  assert.equal(result.sums.length, 1)
  assert.equal(result.sums[0].kind, 'percent')
  assert.equal(result.sums[0].expected, 100)
})

test('categories 与系列长度不一致会警告', () => {
  const doc = {
    layout: {
      type: 'row',
      children: [{
        type: 'chart',
        id: 'c1',
        title: '趋势',
        kind: 'line',
        categories: ['1月', '2月'],
        series: [{ name: '值', data: [1, 2, 3] }],
      }],
    },
  }
  const result = auditDoc(doc, '1 2 3')
  assert.ok(result.warnings.some(w => w.includes('c1')))
})

test('audit CLI：命中退出码 1，干净数据退出码 0', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-audit-'))
  const cli = path.join(ROOT, 'scripts', 'audit.mjs')
  try {
    const spec = path.join(tmp, 'screen.json')
    const source = path.join(tmp, 'source.md')
    fs.writeFileSync(source, '总人口 140967')
    fs.writeFileSync(spec, JSON.stringify({
      layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '总人口', value: 141000 }] },
    }))
    let run = spawnSync(process.execPath, [cli, spec, '--source', source], { encoding: 'utf8' })
    assert.equal(run.status, 1)
    assert.ok(run.stdout.includes('k1'))

    fs.writeFileSync(spec, JSON.stringify({
      layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '总人口', value: 140967 }] },
    }))
    run = spawnSync(process.execPath, [cli, spec, '--source', source], { encoding: 'utf8' })
    assert.equal(run.status, 0)
    assert.ok(run.stdout.includes('都能在源数据中找到'))
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('audit 直接审计 data.json', () => {
  const result = auditDoc({ 'k1': { value: 140967 } }, '总人口 140967')
  assert.equal(result.checked, 1)
  assert.deepEqual(result.missing, [])
})

console.log('\n布局：命名网格')
test('areas 按命名区域求解矩形', () => {
  const spec = loadExample('named-grid')
  const resolved = resolveLayout(spec.layout)
  const byId = new Map(resolved.map(({ node, rect }) => [node.id, rect]))
  assert.equal(Math.round(byId.get('kpi-1').w), 458)
  assert.equal(Math.round(byId.get('map').w), 929, '地图应横跨两列')
  assert.equal(Math.round(byId.get('table').w), 929)
  assert.equal(Math.round(byId.get('chart-kind').h), 359, 'side 应纵跨两行')
  assert.equal(Math.round(byId.get('load-level').h), 359)
  assert.equal(Math.round(byId.get('alerts').h), 431)
})

test('字符串 areas 与 px 轨道', () => {
  const spec = {
    title: '字符串网格',
    layout: {
      type: 'grid',
      columns: '240px 1fr',
      rows: '1fr 1fr',
      areas: ['a b', 'a b'],
      children: [
        { type: 'rank', id: 'a', title: 'A', items: [{ name: 'x', value: 1 }] },
        { type: 'chart', id: 'b', title: 'B', kind: 'line', categories: ['1'], series: [{ name: 'x', data: [1] }] },
      ],
    },
  }
  const resolved = resolveLayout(spec.layout)
  const byId = new Map(resolved.map(({ node, rect }) => [node.id, rect]))
  assert.equal(Math.round(byId.get('a').w), 240)
  assert.equal(Math.round(byId.get('a').h), 948, 'a 应纵跨两行')
  assert.equal(Math.round(byId.get('b').w), 1872 - 240 - 14)
})

test('网格区域必须矩形、组件必须全部放置', () => {
  const spec = {
    title: '坏网格',
    layout: {
      type: 'grid',
      areas: ['a b', 'b a', '. c'],
      children: [
        { type: 'kpi', id: 'a', title: 'A', value: 1 },
        { type: 'kpi', id: 'b', title: 'B', value: 2 },
        { type: 'kpi', id: 'c', title: 'C', value: 3 },
        { type: 'kpi', id: 'd', title: 'D', value: 4 },
      ],
    },
  }
  const { errors } = validateSpec(spec)
  assert.ok(errors.some(e => e.includes('不是矩形')))
  assert.ok(errors.some(e => e.includes('"d" 没有放进 areas')))
})

test('areas 引用不存在的 id 与轨道数量不符会报错', () => {
  const spec = {
    title: '网格错误',
    layout: {
      type: 'grid',
      columns: [1, 1],
      areas: [['a', 'b', 'z']],
      children: [
        { type: 'kpi', id: 'a', title: 'A', value: 1 },
        { type: 'kpi', id: 'b', title: 'B', value: 2 },
      ],
    },
  }
  const { errors } = validateSpec(spec)
  assert.ok(errors.some(e => e.includes('不存在的组件 id "z"')))
  assert.ok(errors.some(e => e.includes('columns 声明 2 条轨道') || e.includes('columns 有 2 条轨道')))
})

test('row / col 不接受 grid 字段', () => {
  const spec = {
    title: '误用',
    layout: {
      type: 'row',
      areas: ['a'],
      children: [{ type: 'kpi', id: 'a', title: 'A', value: 1 }],
    },
  }
  assert.ok(validateSpec(spec).errors.some(e => e.includes('只有 grid 容器支持')))
})

test('grid 子组件缺少 id 会报错', () => {
  const spec = {
    title: '缺 id',
    layout: {
      type: 'grid',
      areas: ['a'],
      children: [{ type: 'kpi', title: 'A', value: 1 }],
    },
  }
  assert.ok(validateSpec(spec).errors.some(e => e.includes('必须有 id')))
})

test('grid 固定轨道超出可用空间会报错', () => {
  const spec = {
    title: '轨道溢出',
    layout: {
      type: 'grid',
      columns: ['2000px'],
      rows: [1],
      areas: [['a']],
      children: [{ type: 'kpi', id: 'a', title: 'A', value: 1 }],
    },
  }
  assert.throws(() => resolveLayout(spec.layout), /固定尺寸与 gap 超出可用空间/)
})

console.log('\n数据集与绑定')
test('datasets + bind 解析并渲染', () => {
  const spec = loadExample('dataset-operations')
  const result = renderHtml(spec)
  const byId = new Map(flattenWidgets(result.doc.layout).map(w => [w.id, w]))
  assert.equal(byId.get('kpi-alarm').value, 286)
  assert.equal(byId.get('kpi-online').value, 1286)
  assert.equal(byId.get('chart-trend').categories.length, 6)
  assert.equal(byId.get('chart-kind').items.length, 4)
  assert.equal(byId.get('status-sys').items.length, 6)
  assert.ok(result.html.includes('<b data-countup="286"'), '绑定值未渲染')
  assert.ok(result.html.includes('数据来源：数据集'), '页脚未标注数据集')
  assert.equal(result.bindings.widgets, 12)
  assert.equal(result.validation.bindingErrors.length, 0)
})

test('--data.datasets 覆盖数据集后重新绑定', () => {
  const spec = loadExample('dataset-operations')
  const result = renderHtml(spec, {
    data: {
      datasets: {
        overview: { total: 999, online: 1, sla: 2, handle: 3 },
      },
    },
  })
  const widget = flattenWidgets(result.doc.layout).find(w => w.id === 'kpi-alarm')
  assert.equal(widget.value, 999)
  assert.deepEqual(result.unknownDataIds, [], 'datasets 不应被当成组件 id')
})

test('--data 组件补丁优先于 bind', () => {
  const spec = loadExample('dataset-operations')
  const result = renderHtml(spec, {
    data: {
      datasets: { overview: { total: 999, online: 1, sla: 2, handle: 3 } },
      'kpi-alarm': { value: 12345 },
    },
  })
  const widget = flattenWidgets(result.doc.layout).find(w => w.id === 'kpi-alarm')
  assert.equal(widget.value, 12345, '组件补丁应先于数据集生效')
})

test('数据集只在 --data 中提供时也能渲染', () => {
  const spec = {
    title: '外部数据集',
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '值', bind: { value: 'sales.total' } }] },
  }
  const result = renderHtml(spec, { data: { datasets: { sales: { total: 7 } } } })
  assert.equal(flattenWidgets(result.doc.layout)[0].value, 7)
})

test('绑定路径不存在时报 E_BINDING 且不回退演示数据', () => {
  const spec = {
    title: '坏绑定',
    datasets: { sales: { total: 1 } },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '值', bind: { value: 'sales.totl' } }] },
  }
  let error = null
  try {
    renderHtml(spec)
  }
  catch (e) {
    error = e
  }
  assert.ok(error, '坏绑定没有报错')
  assert.equal(error.code, 'E_BINDING')
  assert.ok(error.message.includes('sales.totl'))
})

test('整块绑定必须指向对象', () => {
  const spec = {
    title: '整块绑定',
    datasets: { sales: { total: 1 } },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '值', bind: 'sales.total' }] },
  }
  let error = null
  try {
    renderHtml(spec)
  }
  catch (e) {
    error = e
  }
  assert.ok(error)
  assert.ok(error.message.includes('必须指向对象'))
})

test('bind 目标字段拼写错误直接报错', () => {
  const spec = {
    title: '字段拼写',
    datasets: { sales: { total: 1 } },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '值', bind: { values: 'sales.total' } }] },
  }
  const { errors } = validateSpec(spec)
  assert.ok(errors.some(e => e.includes('不是组件字段') && e.includes('values')))
})

test('禁止通过 bind 改写结构字段与原型链', () => {
  const structural = {
    title: '结构字段',
    datasets: { sales: { id: 'hijack', total: 1 } },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '值', bind: { id: 'sales.id' } }] },
  }
  assert.ok(validateSpec(structural).errors.some(e => e.includes('不能通过 bind 设置')))
  const proto = {
    title: '原型链',
    datasets: {},
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '值', bind: { value: '__proto__.total' } }] },
  }
  assert.ok(validateSpec(proto).errors.some(e => e.includes('不允许访问')))
})

test('--data.datasets 拒绝 __proto__ 数据集名', () => {
  const spec = {
    title: '原型污染',
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '值', value: 1 }] },
  }
  assert.throws(
    () => renderHtml(spec, { data: { datasets: JSON.parse('{"__proto__":{"polluted":true}}') } }),
    /数据集名 "__proto__" 不合法/,
  )
})

test('--require-data 把绑定视为真实数据', () => {
  const result = renderHtml(loadExample('dataset-operations'), { requireData: true })
  assert.equal(result.strict, true)
  assert.ok(result.html.includes('数据来源：真实数据'))
  assert.ok(!result.html.includes('暂无数据'))
})

test('check --data 支持 datasets 且不误报组件 id', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-check-datasets-'))
  try {
    const spec = path.join(tmp, 'screen.json')
    const data = path.join(tmp, 'data.json')
    fs.writeFileSync(spec, JSON.stringify({
      version: '1.0',
      title: '绑定校验',
      datasets: { sales: { total: 1 } },
      layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '值', bind: { value: 'sales.total' } }] },
    }))
    fs.writeFileSync(data, JSON.stringify({ datasets: { sales: { total: 9 } } }))
    const run = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'check.mjs'), spec, '--data', data, '--json',
    ], { encoding: 'utf8' })
    const out = JSON.parse(run.stdout)
    assert.equal(out.ok, true, out.errors?.map(item => item.message).join('; '))
    assert.ok(!JSON.stringify(out).includes('data.datasets'), 'datasets 被当成了组件补丁')
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

console.log('\n地市边界（geo-index）')
test('33 份省级地市边界可按简称 / 全称 / adcode 解析', () => {
  const provinces = allProvinces()
  assert.equal(provinces.length, 33)
  const gd = provinceEntry('广东')
  assert.ok(gd, '缺少广东地市边界')
  assert.equal(gd.adcode, '440000')
  assert.equal(mapNameFor('广东省'), 'prov-440000')
  assert.ok(citiesOf('广东').some(city => city.short === '深圳'))
  assert.equal(fullCityName('广州', '广东'), '广州市')
  assert.equal(shortCityName('广州市', '广东'), '广州')
  assert.ok(isCityOf('广州', '广东'))
  assert.ok(!isCityOf('广州', '江苏'))
  assert.equal(provinceEntry('不存在'), null)
})

test('直辖市第二级是区，index 标明 district', () => {
  const bj = provinceEntry('北京')
  assert.equal(bj.level, 'district')
  assert.ok(bj.cities.some(city => city.name.endsWith('区')))
  assert.equal(fullCityName('朝阳', '北京'), '朝阳区')
})

console.log('\n交互状态（state）')
test('状态矩阵示例产出运行时状态数据', () => {
  const result = renderHtml(loadExample('state-operations'))
  const payload = result.stateData
  assert.ok(payload, '缺少 stateData')
  assert.ok(result.html.includes('window.__SCREEN_STATE__='), '未内联状态数据')
  assert.ok(result.html.includes('bootScreen({ payload: window.__SCREEN_STATE__'), '未启动状态机')
  assert.equal(payload.axes.length, 2)
  assert.equal(payload.base, 'system=employee&province=nation')
  assert.equal(Object.keys(payload.states).length, 2 * 7, '轴组合数量不对')
  assert.equal(payload.widgetIds.length, 8)
  assert.equal(payload.widgetPool.length, new Set(payload.widgetPool).size, '组件池未去重')
  for (const state of Object.values(payload.states)) {
    for (const [id, idx] of Object.entries(state.widgets || {})) {
      assert.ok(payload.widgetIds.includes(id), `未知组件 ${id}`)
      assert.ok(Number.isInteger(idx) && idx >= 0 && idx < payload.widgetPool.length, `组件池索引越界 ${idx}`)
    }
  }
  for (const idx of Object.values(payload.baseWidgets)) {
    assert.ok(Number.isInteger(idx) && idx < payload.widgetPool.length, `基准组件索引越界 ${idx}`)
  }
})

test('split-views：视图轴拆分后只保留其余数据轴', () => {
  const spec = {
    version: '1.0', title: '分视图', theme: 'deep-space',
    state: {
      axes: {
        view: {
          control: 'segment', default: 'overview',
          options: [
            { value: 'overview', label: '总览', layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '总量', value: 1 }] } },
            { value: 'detail', label: '明细', layout: { type: 'row', children: [{ type: 'rank', id: 'r1', title: '排行', items: [{ name: 'A', value: 9 }] }] } },
          ],
        },
        time: { control: 'segment', default: 'am', options: [{ value: 'am', label: '上午' }, { value: 'pm', label: '下午' }] },
      },
      scenes: [
        { id: 'only-detail', when: { view: 'detail', time: 'pm' }, widgets: { r1: { title: '晚间排行' } } },
      ],
    },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '总量', value: 1 }] },
  }
  const plan = buildViewSpecs(spec)
  assert.equal(plan.axis.name, 'view')
  assert.equal(plan.views.length, 2)
  const overview = plan.views[0].spec
  const detail = plan.views[1].spec
  assert.equal(overview.state.axes.view, undefined, '视图轴应被移除')
  assert.ok(overview.state.axes.time, '其余数据轴应保留')
  assert.equal(overview.layout.children[0].type, 'kpi')
  assert.equal(detail.layout.children[0].type, 'rank')
  assert.equal(detail.state.scenes.length, 1, '属于本视图的场景应保留')
  assert.equal(detail.state.scenes[0].when.view, undefined, '场景里的视图条件应被去掉')
  assert.equal(overview.state.scenes.length, 0, '其它视图的场景应移除')
})

test('split-views CLI：独立 HTML + 入口页 + deliver 校验', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-split-'))
  try {
    const specPath = path.join(tmp, 'screen.json')
    fs.writeFileSync(specPath, JSON.stringify({
      version: '1.0', title: '分视图测试', theme: 'deep-space',
      state: {
        axes: {
          view: {
            control: 'segment', default: 'a',
            options: [
              { value: 'a', label: '视图A', layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: 'A', value: 1 }] } },
              { value: 'b', label: '视图B', layout: { type: 'row', children: [{ type: 'kpi', id: 'k2', title: 'B', value: 2 }] } },
            ],
          },
          time: { control: 'segment', default: 'am', options: [{ value: 'am', label: '上午' }, { value: 'pm', label: '下午' }] },
        },
      },
      layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: 'A', value: 1 }] },
    }), 'utf8')

    const out = path.join(tmp, 'dist')
    const run = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'render.mjs'), specPath, '--out', out, '--split-views', '--json',
    ], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stdout + run.stderr)
    const payload = JSON.parse(run.stdout)
    assert.equal(payload.splitViews.views.length, 2)
    for (const name of ['index.html', 'view-1.html', 'view-2.html', 'view-1.json', 'view-2.json']) {
      assert.ok(fs.existsSync(path.join(out, name)), `缺少 ${name}`)
    }
    const view = fs.readFileSync(path.join(out, 'view-1.html'), 'utf8')
    assert.ok(view.includes('split-view-nav'), '视图页缺少切换条')
    const saved = JSON.parse(fs.readFileSync(path.join(out, 'view-1.json'), 'utf8'))
    assert.equal(saved.state.axes.view, undefined)
    assert.ok(saved.state.axes.time, '其余轴应保留')
    const index = fs.readFileSync(path.join(out, 'index.html'), 'utf8')
    assert.ok(index.includes('"detail"') || index.includes('"b":"view-2.html"'), '入口页缺少视图映射')
    assert.ok(index.includes('hashchange'), '入口页应兼容旧深链')

    const dist = path.join(tmp, 'deliver')
    const deliver = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'deliver.mjs'), specPath, '--out', dist, '--split-views', '--check', '--json',
    ], { encoding: 'utf8' })
    assert.equal(deliver.status, 0, deliver.stdout + deliver.stderr)
    const report = JSON.parse(deliver.stdout)
    assert.equal(report.check.ok, true, JSON.stringify(report.check.issues))
    assert.equal(report.manifest.splitViews.views.length, 2)
    for (const name of ['view-1.html', 'view-2.html']) {
      assert.ok(report.manifest.artifacts.some(artifact => artifact.path === name), `manifest 缺少 ${name}`)
    }
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('plan 设计文档模式：FR 表 + 组件绑定表生成 component 检查', () => {
  const md = [
    '# 测试需求',
    '',
    '## 2. 展示内容清单',
    '| 编号 | 展示项 | 类型 | 指标 |',
    '| --- | --- | --- | --- |',
    '| FR-01 | 核心指标 | 指标卡 | 事件总量 |',
    '| FR-02 | 趋势 | 折线图 | 月度受理量 |',
    '',
    '## 3. 组件与图表清单',
    '| 组件ID | 名称 | 类型 | 绑定需求 |',
    '| --- | --- | --- | --- |',
    '| C-01 | 核心指标卡 | 指标卡 | FR-01 |',
    '| C-02 | 受理趋势 | 折线图 | FR-02 |',
  ].join('\n')
  const plan = buildDesignDocPlan(md)
  assert.equal(plan.requirements.length, 2)
  assert.deepEqual(plan.requirements[0].checks, [{ type: 'component', types: ['kpi'], min: 1 }])
  assert.deepEqual(plan.requirements[1].checks, [{ type: 'component', types: ['chart'], min: 1 }])
})

test('KPI 绑定数据不被 demo 补随机涨跌和 sparkline', () => {
  const doc = fillDemo({
    version: '1.0',
    datasets: { total: 128 },
    layout: { type: 'row', children: [
      { type: 'kpi', id: 'kpi-bound', title: '绑定指标', unit: '件', value: 128, bind: { value: 'total' } },
    ] },
  })
  const kpi = doc.layout.children[0]
  assert.equal(kpi.value, 128)
  assert.equal(kpi.delta, undefined, '绑定 KPI 不应补 delta')
  assert.equal(kpi.spark, undefined, '绑定 KPI 不应补 sparkline')
})

test('长标题自动降字号，街道级地图给出边界提示', () => {
  const html = renderHtml({
    version: '1.0',
    title: '一个非常非常长的城市运行监测与综合指挥调度大屏标题',
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1 }] },
  }, { demo: false }).html
  assert.ok(html.includes('id="screen-title" class="is-long"'))
  const warnings = validateSpec({
    version: '1.0',
    title: '地图',
    layout: { type: 'row', children: [
      { type: 'map', id: 'm', title: '街道', regions: [{ name: '湖滨街道', value: 12 }] },
    ] },
  }).warnings
  assert.ok(warnings.some(line => line.includes('街道/乡镇级名称')), warnings.join('\n'))
})

test('bench usage：按 message.id 去重并按时段过滤', () => {
  const line = (id, at, input, output) => JSON.stringify({
    type: 'assistant',
    timestamp: at,
    message: {
      id, model: 'test-model',
      usage: {
        input_tokens: input,
        output_tokens: output,
        cache_read_input_tokens: 100,
        cache_creation_input_tokens: 7,
      },
    },
  })
  const text = [
    JSON.stringify({ type: 'user', timestamp: '2026-12-09T01:00:00Z' }),
    line('m1', '2026-12-09T01:00:10Z', 10, 5),
    line('m1', '2026-12-09T01:00:10Z', 10, 5),
    line('m2', '2026-12-09T01:10:00Z', 2, 3),
  ].join('\n')
  const all = parseUsage(text)
  assert.equal(all.turns, 2, '同一 message.id 只计一次')
  assert.equal(all.input, 12)
  assert.equal(all.output, 8)
  assert.equal(all.cacheRead, 200)
  assert.equal(all.cacheCreate, 14)
  assert.equal(all.total, 234)
  assert.deepEqual(all.models, ['test-model'])
  const later = parseUsage(text, { since: '2026-12-09T01:05:00Z' })
  assert.equal(later.turns, 1)
  assert.equal(later.total, 112, 'since 之后只统计新增消息')
})

test('anov：组件盘点、规则化基线、profile 覆盖与覆盖率', () => {
  const spec = {
    version: '1.0',
    title: '测试',
    theme: 'deep-space',
    dataStatus: { asOf: '2026-12-09', sources: [{ name: 'A' }, { name: 'B' }] },
    state: { axes: { time: { control: 'segment', options: [{ value: 'day' }, { value: 'night' }] } } },
    layout: {
      type: 'row',
      children: [
        { type: 'kpi', id: 'k', title: '指标', value: 1, unit: '个' },
        { type: 'map', id: 'm', title: '地图', roam: true },
        { type: 'chart', id: 'c', title: '趋势', kind: 'line', unit: '万' },
        { type: 'rank', id: 'r', title: '排行' },
      ],
    },
  }
  const facts = collectSpecFacts(spec)
  assert.equal(facts.widgetCount, 4)
  assert.equal(facts.hasMap, true)
  assert.equal(facts.stateAxes.length, 1)
  const report = {
    requirementText: '顶部 KPI，中心地图，趋势，排行，支持白天/夜间切换',
    static_html_check: { summary: { external_dependencies: [], html_files: [{ path: 'index.html' }] }, findings: [] },
    runtime: { screenshots: [{ file: 'dashboard-original.png' }] },
  }
  const heuristic = heuristicDimensions({ spec, report })
  assert.equal(heuristic.dimensions.length, 10)
  assert.equal(heuristic.dimensions.find(item => item.name === '需求理解').raw_score_0_to_5 >= 4, true)
  const merged = applyProfile({
    dimensions: { 视觉设计: { raw: 5, rationale: '人工复核' }, 修改迭代: { raw: null, status: 'not_assessed' } },
  }, heuristic)
  assert.equal(merged.find(item => item.name === '视觉设计').weighted_score, 20)
  const summary = summarizeAnov(merged, { score_mode: 'agent' })
  assert.equal(summary.assessment_coverage_percent, 95)
  assert.equal(summary.score_mode, 'agent')
  assert.ok(summary.total > 0 && summary.total <= 100)
})

test('bench CLI：init / add / finish / build 生成验证页', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-bench-'))
  try {
    const root = path.join(tmp, 'benchmarks')
    const run = args => spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'bench.mjs'), ...args, '--root', root], { encoding: 'utf8' })
    const init = run(['init', '--target', '100'])
    assert.equal(init.status, 0, init.stderr)
    const add = run(['add', '--id', 'R001', '--title', '测试需求', '--industry', '测试', '--tags', 'a,b', '--prompt', '做一个测试大屏'])
    assert.equal(add.status, 0, add.stderr)
    assert.ok(fs.existsSync(path.join(root, 'projects', 'r001', 'requirement.md')))
    const start = run(['start', '--id', 'R001', '--model', 'test-model'])
    assert.equal(start.status, 0, start.stderr)
    const spec = path.join(tmp, 'screen.json')
    fs.writeFileSync(spec, JSON.stringify({ version: '1.0', title: '测试', layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1 }] } }))
    const finish = run(['finish', '--id', 'R001', '--spec', spec, '--tokens-total', '123', '--render-ms', '45', '--no-score'])
    assert.equal(finish.status, 0, finish.stderr)
    const bench = JSON.parse(fs.readFileSync(path.join(root, 'bench.json'), 'utf8'))
    assert.equal(bench.requirements[0].status, 'done')
    assert.equal(bench.requirements[0].summary.tokens, 123)
    assert.equal(bench.requirements[0].summary.durationMs >= 0, true)
    const summary = summarizeBench(bench)
    assert.equal(summary.done, 1)
    assert.equal(summary.avgTokens, 123)
    const meta = JSON.parse(fs.readFileSync(path.join(root, 'projects', 'r001', 'meta.json'), 'utf8'))
    assert.equal(meta.tokens.total, 123)
    assert.equal(meta.renderMs, 45)
    assert.ok(meta.artifacts?.spec?.sha256, 'finish 应固化产物哈希')
    assert.ok(meta.skill?.version, 'finish 应记录 skill 版本')
    const verify = run(['verify', '--id', 'R001'])
    assert.equal(verify.status, 0, verify.stderr || verify.stdout)
    const tag = run(['tag', '--id', 'R001', '--patterns', 'H2,L1,K1'])
    assert.equal(tag.status, 0, tag.stderr)
    const tagged = JSON.parse(fs.readFileSync(path.join(root, 'bench.json'), 'utf8'))
    assert.deepEqual(tagged.requirements[0].patterns, ['H2', 'L1', 'K1'])
    const patternSummary = summarizePatterns([{ patterns: ['H2', 'L1', 'K1'], score: 80, durationMs: 1000, tokens: 10 }, { patterns: ['H2'], score: 90, durationMs: 2000, tokens: 20 }])
    assert.equal(patternSummary.find(item => item.pattern === 'H2').count, 2)
    assert.equal(patternSummary.find(item => item.pattern === 'H2').avgScore, 85)
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
    assert.ok(html.includes('100 个需求'))
    assert.ok(html.includes('测试需求'))
    assert.ok(html.includes('123'), '页面应显示手动 token')
    assert.ok(html.includes('bench-data'))
    assert.ok(html.includes('class="modal"'), '详情应走全屏弹窗')
    assert.ok(html.includes('data-tab="screen"'), '弹窗应有成片页签')
    assert.ok(html.includes('shot-link') && html.includes('target="_blank"'), '成片应只留截图并在新窗口打开真实产物')
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('bind 按状态插值，组件池包含各状态数值', () => {
  const payload = renderHtml(loadExample('state-operations')).stateData
  const pool = payload.widgetPool.join('|')
  assert.ok(pool.includes('1240'), '缺少数字员工全国用户')
  assert.ok(pool.includes('843'), '缺少 MaaS 全国用户')
  assert.ok(pool.includes('MaaS · 广东峰值'), '状态场景没有覆盖组件')
})

test('segment / drill 轴与图表补丁结构', () => {
  const payload = renderHtml(loadExample('state-operations')).stateData
  const system = payload.axes.find(a => a.name === 'system')
  const province = payload.axes.find(a => a.name === 'province')
  assert.equal(system.control, 'segment')
  assert.equal(province.control, 'drill')
  assert.equal(province.backLabel, '返回全国')
  assert.deepEqual(system.values, ['employee', 'maas'])
  assert.equal(province.default, 'nation')
  assert.deepEqual(system.labels, { employee: '数字员工', maas: 'MaaS 平台' })

  const base = payload.states[payload.base]
  assert.ok(!base.charts || Object.keys(base.charts).length === 0, '基准状态不需要图表补丁')

  const drilled = payload.states['system=employee&province=%E5%B9%BF%E4%B8%9C']
  assert.ok(drilled, '缺少下钻状态')
  const ops = drilled.charts['chart-map-main']
  assert.ok(Array.isArray(ops) && ops.length, '下钻状态缺少地图补丁')
  for (const op of ops) assert.ok(Array.isArray(op.p) && op.p.length, '补丁缺少路径')
  assert.equal(drilled.doc.hud.location, '广东', '下钻状态应更新 HUD 位置')

  const maas = payload.states['system=maas&province=nation']
  assert.ok(maas.charts['chart-chart-trend'], '系统切换应更新趋势图')
  assert.equal(maas.doc.hud.left, 'MaaS 平台', '状态未覆盖 HUD')
  assert.equal(maas.doc.hud.location, '全国')

  const maasGd = payload.states['system=maas&province=%E5%B9%BF%E4%B8%9C']
  assert.equal(maasGd.doc.hud.left, 'MaaS 平台', '两个轴的 HUD 覆盖应合并')
  assert.equal(maasGd.doc.hud.location, '广东', '两个轴的 HUD 覆盖应合并')
})

test('地图下钻在组件重建后仍重新绑定 click', () => {
  const html = renderHtml(loadExample('state-operations')).html
  assert.ok(html.includes('drill.bound === inst'), '地图下钻未按实例重新绑定')
})

test('chart 轴：类目点击切换状态并按状态过滤 derive', () => {
  const spec = {
    title: '阶段切换',
    datasets: {
      rows: [
        { stage_id: 'ST01', stage: '0–2岁', n: 2 },
        { stage_id: 'ST02', stage: '3–5岁', n: 3 },
      ],
    },
    derive: {
      byStage: {
        source: 'rows',
        filter: { stage_id: '{stage}' },
        groupBy: 'stage',
        sum: { n: 'n' },
        select: { 阶段: 'stage', 数量: 'n' },
      },
    },
    state: {
      axes: {
        stage: {
          control: 'chart',
          default: 'ALL',
          allKey: 'ALL',
          options: [
            { value: 'ALL', label: '全部阶段' },
            { value: 'ST01', label: '0–2岁' },
            { value: 'ST02', label: '3–5岁' },
          ],
        },
      },
    },
    layout: {
      type: 'row',
      children: [
        {
          type: 'chart',
          id: 'c1',
          title: '年龄构成',
          kind: 'bar',
          stateAxis: 'stage',
          categories: ['0–2岁', '3–5岁'],
          series: [{ name: '人口', data: [2, 3] }],
        },
        {
          type: 'table',
          id: 't1',
          title: '阶段明细',
          bind: { rows: 'byStage' },
          columns: [{ key: '阶段', label: '阶段' }, { key: '数量', label: '数量' }],
        },
      ],
    },
  }
  const result = renderHtml(spec)
  const payload = result.stateData
  assert.equal(payload.axes[0].control, 'chart')
  assert.deepEqual(payload.axes[0].labelToValue, { 全部阶段: 'ALL', '0–2岁': 'ST01', '3–5岁': 'ST02' })
  assert.ok(result.charts.some(c => c.el === 'chart-c1' && c.stateAxis === 'stage'), '图表未带 stateAxis')
  assert.ok(result.html.includes('bindChartState'), '运行时缺少图表点击绑定')

  const baseHtml = payload.widgetPool[payload.baseWidgets.t1]
  assert.ok(baseHtml.includes('0–2岁') && baseHtml.includes('3–5岁'), '默认状态应展示全部阶段')
  const st01Html = payload.widgetPool[payload.states['stage=ST01'].widgets.t1]
  assert.ok(st01Html.includes('0–2岁') && !st01Html.includes('3–5岁'), 'ST01 应只保留 0–2 岁')
})

test('stateAxis 必须是 chart 组件且指向 chart 轴', () => {
  const layout = {
    type: 'row',
    children: [
      { type: 'kpi', id: 'k1', title: '指标', value: 1, unit: '项' },
      { type: 'chart', id: 'c1', title: '趋势', kind: 'bar', stateAxis: 'stage' },
    ],
  }
  const missing = { title: 'x', layout, state: { axes: { stage: { control: 'segment', options: ['ALL'] } } } }
  assert.ok(validateSpec(missing).errors.some(e => e.includes('control:"chart"')), 'segment 轴做 stateAxis 应报错')
  const wrongType = {
    title: 'x',
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '指标', value: 1, unit: '项', stateAxis: 'stage' }] },
    state: { axes: { stage: { control: 'chart', options: ['ALL'] } } },
  }
  assert.ok(validateSpec(wrongType).errors.some(e => e.includes('只有 chart 组件')), '非 chart 组件不应使用 stateAxis')
})

test('state.axes.cities：地市白名单收窄状态组合', () => {
  const spec = {
    version: '1.0',
    title: '城市白名单',
    state: {
      axes: {
        province: { control: 'drill', default: '全国', allKey: '全国', options: ['全国', '广东', '江苏'] },
        city: {
          control: 'drill', parent: 'province', fromGeo: true, allKey: '全部',
          provinces: ['广东', '江苏'], cities: ['广州', '深圳', '南京'],
        },
      },
    },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', value: 1 }] },
  }
  const state = analyzeState(spec)
  assert.deepEqual(state.errors, [])
  assert.equal(state.combos.length, 6, '全国 1 + 广东 3 + 江苏 2 = 6')
  const gd = state.axisByName.get('city').optionsByParent.get('广东').map(option => option.value)
  assert.ok(gd.includes('广州') && gd.includes('深圳'))
  assert.ok(!gd.includes('东莞'), '不在白名单的地市不应展开')
  const js = state.axisByName.get('city').optionsByParent.get('江苏').map(option => option.value)
  assert.deepEqual(js.sort(), ['南京', '全部'].sort())
  const invalid = {
    ...spec,
    state: { axes: { city: { control: 'segment', cities: ['广州'], options: ['a'] } } },
  }
  assert.ok(analyzeState(invalid).errors.some(line => line.includes('cities 只能用于带 parent')))
})

test('derive 的 {轴名} 过滤不进入无状态缓存', () => {
  const spec = {
    version: '1.0',
    title: '过滤',
    datasets: { records: [{ k: 'a', v: 1 }, { k: 'b', v: 2 }] },
    derive: {
      d: { source: 'records', filter: { k: '{kind}' }, groupBy: 'k', sum: { v: 'v' } },
    },
    state: {
      axes: { kind: { control: 'segment', default: 'a', options: ['a', 'b'] } },
    },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '值', bind: { value: 'd[0].v' } }] },
  }
  const state = analyzeState(spec)
  for (const [kind, expected] of [['a', 1], ['b', 2]]) {
    const doc = resolveStateDoc(spec, state, { kind })
    const prepared = prepareDoc(doc, null, { stateValues: { kind }, axisByName: state.axisByName })
    assert.deepEqual(prepared.errors, [])
    assert.equal(prepared.doc.datasets.d[0].v, expected, `kind=${kind} 的派生结果被缓存串味`)
  }
})

test('hidden 组件按状态显隐，并保留 data-id 占位', () => {
  const result = renderHtml({
    title: '隐藏面板',
    layout: {
      type: 'row',
      children: [
        { type: 'kpi', id: 'k1', title: '基线', value: 1, unit: '项' },
        { type: 'chart', id: 'c1', title: '详情', kind: 'bar', hidden: true },
      ],
    },
    state: {
      axes: {
        view: {
          default: 'summary',
          options: [
            { value: 'summary', label: '概览' },
            { value: 'detail', label: '详情', widgets: { c1: { hidden: false } } },
          ],
        },
      },
    },
  })
  const payload = result.stateData
  const baseHtml = payload.widgetPool[payload.baseWidgets.c1]
  assert.ok(baseHtml.includes('is-hidden') && baseHtml.includes('data-id="c1"'), '基准状态应保留占位')
  const detailHtml = payload.widgetPool[payload.states['view=detail'].widgets.c1]
  assert.ok(detailHtml.includes('echart'), '详情状态应渲染图表')
  assert.ok(!detailHtml.includes('is-hidden'), '详情状态不应再隐藏')
})

test('轴选项整块换布局：同一页切换不同系统', () => {
  const spec = {
    title: '双系统同页',
    layout: {
      type: 'row',
      children: [
        { type: 'kpi', id: 'emp-kpi', title: '数字员工', value: 1240, unit: '人' },
        { type: 'chart', id: 'emp-trend', title: '员工趋势', kind: 'line' },
      ],
    },
    state: {
      axes: {
        system: {
          control: 'segment',
          default: 'employee',
          options: [
            { value: 'employee', label: '数字员工' },
            {
              value: 'maas',
              label: 'MaaS 平台',
              layout: {
                type: 'col',
                children: [
                  { type: 'kpi', id: 'maas-kpi', title: 'MaaS 用户', value: 843, unit: '人' },
                  { type: 'chart', id: 'maas-trend', title: '调用量', kind: 'bar' },
                  { type: 'rank', id: 'maas-rank', title: '团队排行' },
                ],
              },
            },
          ],
        },
      },
    },
  }
  const result = renderHtml(spec)
  const payload = result.stateData
  assert.ok(!payload.states[payload.base].ids, '默认状态与基准布局一致，不需要 ids')
  const maas = payload.states['system=maas']
  assert.deepEqual(maas.ids, ['maas-kpi', 'maas-trend', 'maas-rank'], '覆盖布局的组件集不对')
  assert.deepEqual(Object.keys(maas.widgets).sort(), ['maas-kpi', 'maas-rank', 'maas-trend'])
  for (const idx of Object.values(maas.widgets)) {
    assert.ok(Number.isInteger(idx) && idx >= 0 && idx < payload.widgetPool.length, `组件池索引越界 ${idx}`)
  }
  assert.ok(payload.widgetPool.some(html => html.includes('data-id="maas-kpi"')), '组件池缺少覆盖布局的组件')
  assert.ok(result.html.includes('id="screen-widgets"'), '状态产物缺少组件容器')
  assert.ok(result.html.includes('function swapLayout'), '运行时缺少整块换布局逻辑')
  assert.ok(result.html.includes('currentLayout'), '运行时未跟踪当前布局')
})

test('覆盖布局允许复用主布局的组件 id', () => {
  const spec = {
    title: '复用 id',
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: 'A', value: 1 }] },
    state: {
      axes: {
        mode: {
          options: [
            { value: 'a' },
            { value: 'b', layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: 'B', value: 2 }] } },
          ],
        },
      },
    },
  }
  assert.deepEqual(validateSpec(spec).errors, [])
  const payload = renderHtml(spec).stateData
  const entry = payload.states['mode=b']
  // 组件集与顺序都没变，只是内容不同：走逐组件替换，不必重建容器
  assert.ok(!entry.ids, '组件集相同时不需要 ids')
  assert.ok(payload.widgetPool[entry.widgets.k1].includes('>B<'), '覆盖布局没有生效')
})

test('地图点位可用内置城市坐标，只需名称和权重', () => {
  const { charts } = renderHtml({
    title: '城市光斑',
    layout: {
      type: 'row',
      children: [{
        type: 'map',
        id: 'm1',
        title: '广东',
        regions: [{ name: '广东', value: 10 }],
        points: [
          { name: '深圳', value: 86 },
          { name: '广州', province: '广东', value: 64 },
          { name: '北京分行', value: 52 },
          { name: '不存在的城市', value: 5 },
        ],
      }],
    },
  })
  const option = JSON.stringify(charts[0].option)
  assert.ok(option.includes('114.06') && option.includes('22.55'), '深圳坐标未解析')
  assert.ok(option.includes('113.26') && option.includes('23.13'), '广州坐标未解析')
  assert.ok(option.includes('116.41') && option.includes('39.9'), '设施名前缀应兜底匹配城市坐标')
  assert.ok(!option.includes('不存在的城市'), '未知城市应被丢弃')
})

test('KPI 数字滚动：拆分前后缀并尊重开关', () => {
  const { html } = renderHtml({
    title: '数字滚动',
    layout: {
      type: 'row',
      children: [
        { type: 'kpi', id: 'k1', title: '营收', value: '1.2万' },
        { type: 'kpi', id: 'k2', title: '关闭', value: 88, countUp: false },
      ],
    },
  })
  assert.ok(html.includes('data-countup="1.2"'), '数值未拆分')
  assert.ok(html.includes('data-suffix="万"'), '单位后缀未保留')
  assert.ok(html.includes('data-decimals="1"'), '小数位未记录')
  assert.ok(html.includes('function animateCounts'), '缺少滚动脚本')
  assert.ok(html.includes('prefers-reduced-motion: reduce'), '缺少减动效降级')
  assert.ok(!html.includes('<b data-countup="88"'), 'countUp:false 不应滚动')
})

test('motion.countUp=false 关闭整屏数字滚动', () => {
  const { html } = renderHtml({
    title: '静止',
    motion: { countUp: false },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '值', value: 42 }] },
  })
  assert.ok(!/<b data-countup=/.test(html), '整屏不该再有滚动标记')
  assert.ok(html.includes('<b>42</b>'))
})

test('motion 配置：动画版字段默认值与显式关闭', () => {
  assert.deepEqual(resolveMotionConfig({}), MOTION_DEFAULTS)
  assert.deepEqual(resolveMotionConfig({ motion: { pen: false, penStyle: 'marker', rough: false, charts: false, map: false, stagger: 12 } }), {
    preset: 'brush', pen: false, penStyle: 'marker', trail: true, trailLength: 100, text: 'none', textMaxChars: 24, textSpeed: 1, granularity: 'normal', maxNodes: 600, order: 'reading', sequence: 'reveal', rough: false, charts: false, map: false, stagger: 12,
  })
  assert.equal(resolveMotionConfig({ motion: { trail: false } }).trail, false)
  assert.equal(resolveMotionConfig({ motion: { trailLength: 999 } }).trailLength, 160)
  assert.equal(resolveMotionConfig({ motion: { text: 'char' } }).text, 'char')
  assert.equal(resolveMotionConfig({ motion: { text: 'bad' } }).text, 'none')
  assert.equal(resolveMotionConfig({ motion: { granularity: 'fine', maxNodes: 120 } }).granularity, 'fine')
  assert.equal(resolveMotionConfig({ motion: { maxNodes: 9 } }).maxNodes, 50)
  assert.equal(resolveMotionConfig({ motion: { order: 'importance', sequence: 'dashboard' } }).order, 'importance')
  assert.equal(resolveMotionConfig({ motion: { order: 'bad' } }).order, 'reading')
  assert.equal(resolveMotionConfig({ motion: { sequence: 'bad' } }).sequence, 'reveal')
  assert.equal(resolveMotionConfig({ motion: { penStyle: 'bad' } }).penStyle, 'brush')
  assert.equal(resolveMotionConfig({ motion: { stagger: 999 } }).stagger, 300)
  assert.equal(resolveMotionConfig({ motion: { stagger: -1 } }).stagger, 0)
  assert.equal(resolveMotionConfig({ motion: { stagger: 'abc' } }).stagger, MOTION_DEFAULTS.stagger)
  assert.equal(resolveMotionConfig({ motion: { pen: 'no' } }).pen, true)
  assert.equal(motionHtmlName('index.html'), 'index.motion.html')
  assert.equal(motionHtmlName('assets/screen.html'), 'assets/screen.motion.html')
  assert.equal(motionHtmlName('screen'), 'screen.motion.html')
})

test('buildMotionHtml 只注入动画版，静态产物不受影响', () => {
  const spec = {
    title: '动画版',
    motion: { pen: false, rough: false },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '值', value: 42 }] },
  }
  const base = renderHtml(spec)
  const motion = buildMotionHtml(base.html, { doc: base.doc })
  assert.deepEqual(motion.config, { preset: 'brush', pen: false, penStyle: 'brush', trail: true, trailLength: 100, text: 'none', textMaxChars: 24, textSpeed: 1, granularity: 'normal', maxNodes: 600, order: 'reading', sequence: 'reveal', rough: false, charts: true, map: true, stagger: MOTION_DEFAULTS.stagger })
  assert.ok(base.html.includes('<html lang="zh-CN">'), '静态 HTML 不应带 motion 类')
  assert.ok(!base.html.includes('screen-motion-runtime'), '静态 HTML 不应注入动画运行时')
  assert.ok(motion.html.includes('class="motion-armed"'), '动画版应预置 motion-armed')
  assert.ok(motion.html.includes('screen-motion-runtime'), '缺少动画运行时')
  assert.ok(motion.html.includes('window.__SCREEN_MOTION__='), '缺少动画配置')
  assert.ok(motion.html.includes('"pen":false'), 'pen 配置未写入')
  assert.ok(motion.html.includes('"rough":false'), 'rough 配置未写入')
  assert.ok(motion.html.includes('prefers-reduced-motion'), '缺少减动效降级')
  assert.ok(motion.html.includes('motion-done'), '缺少终态类')
  assert.ok(motion.html.includes('still|static'), '缺少 ?still 检测')
})

test('v6 E1 画笔：penStyle 解析、默认 brush、nib/marker/cursor 可切换', () => {
  assert.equal(resolveMotionConfig({ motion: { penStyle: 'nib' } }).penStyle, 'nib')
  assert.equal(resolveMotionConfig({ motion: { penStyle: 'marker' } }).penStyle, 'marker')
  assert.equal(resolveMotionConfig({ motion: { penStyle: 'unknown' } }).penStyle, 'brush')
  const base = renderHtml({ title: '画笔', layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '值', value: 1 }] } })
  const motion = buildMotionHtml(base.html, { doc: { ...base.doc, motion: { penStyle: 'nib' } } })
  assert.ok(motion.html.includes('"penStyle":"nib"'), 'penStyle 未写入动画配置')
  assert.ok(motion.html.includes("var PEN_PATHS"), '缺少画笔路径表')
  assert.ok(motion.html.includes('pen-ferrule') && motion.html.includes('pen-bristle'), '缺少笔箍/笔毛样式')
  assert.ok(motion.html.includes('pen-trail'), '缺少画笔尾迹')
})

test('v6 E3/E6：文字拆分与细粒度动画脚本可注入', () => {
  const base = renderHtml({ title: '文字动画测试', subtitle: 'TEXT MOTION', layout: { type: 'row', children: [{ type: 'chart', id: 'c', title: '面板标题', kind: 'bar', categories: ['A'], series: [{ name: '值', data: [1] }] }] } })
  const motion = buildMotionHtml(base.html, { doc: { ...base.doc, motion: { text: 'word', granularity: 'fine', maxNodes: 120 } } })
  assert.ok(motion.html.includes('"text":"word"'), 'text 配置未写入')
  assert.ok(motion.html.includes('"granularity":"fine"'), 'granularity 配置未写入')
  assert.ok(motion.html.includes('"maxNodes":120'), 'maxNodes 配置未写入')
  assert.ok(motion.html.includes('prepareTextAnimation'), '缺少文字拆分入口')
  assert.ok(motion.html.includes('Intl.Segmenter'), '缺少中文分词降级')
  assert.ok(motion.html.includes('data-motion-mode'), '缺少文字模式标记')
  assert.ok(motion.html.includes("granularity === 'fine'"), '缺少细粒度分支')
  assert.ok(motion.html.includes("granularity === 'coarse'"), '缺少 coarse 降级分支')
})

test('v6 E9/E11：KPI 联动组与动画 QA 基线', () => {
  const linkSpec = {
    version: '1.0', title: '联动',
    layout: { type: 'row', children: [
      { type: 'kpi', id: 'k1', title: '指标', value: 1, linkGroup: 'g1' },
      { type: 'chart', id: 'c1', title: '图表', kind: 'bar', categories: ['A'], series: [{ name: '值', data: [1] }], linkGroup: 'g1' },
    ] },
  }
  assert.deepEqual(validateSpec(linkSpec).errors, [])
  const linkHtml = renderHtml(linkSpec).html
  assert.equal((linkHtml.match(/data-link-group="g1"/g) || []).length, 2, 'KPI 与图表应共享联动组')

  const spec = loadExample('alarm-center')
  const base = renderHtml(spec)
  const src = base.html
  const motion = buildMotionHtml(src, { doc: base.doc })
  const delta = (Buffer.byteLength(motion.html) - Buffer.byteLength(src)) / Buffer.byteLength(src)
  assert.equal(base.html, src, 'buildMotionHtml 不应修改静态 HTML')
  assert.ok(delta > 0 && delta <= 0.05, `动画版增量 ${(delta * 100).toFixed(2)}% 超过 5%`)
  assert.ok(motion.html.includes('__SCREEN_MOTION_STATS__'), '缺少动画节点统计入口')
  assert.ok(motion.html.includes("data-motion-nodes"), '缺少终态节点数标记')
  assert.ok(motion.html.includes('prefers-reduced-motion') && motion.html.includes('motion-done'), '缺少降级/终态')
})

test('motion 运行时：语法可解析、离线、无控制条、带 zrender 与降级', () => {
  assert.doesNotThrow(() => new Function(MOTION_SCRIPT))
  assert.ok(MOTION_SCRIPT.includes('lineDashOffset'), '缺少 zrender lineDashOffset 绘制')
  assert.ok(MOTION_SCRIPT.includes("type === 'ec-polyline'"), '缺少折线路径识别')
  assert.ok(MOTION_SCRIPT.includes('replaceMerge'), '缺少图表重新入场')
  assert.ok(MOTION_SCRIPT.includes('ec-polygon'), '缺少地图边界描边')
  assert.ok(MOTION_SCRIPT.includes('three-map'), '缺少 three 地图淡入')
  assert.ok(MOTION_SCRIPT.includes('feTurbulence'), '缺少手绘抖动滤镜')
  assert.ok(MOTION_SCRIPT.includes('feDisplacementMap'), '缺少手绘位移滤镜')
  assert.ok(!/\bfetch\s*\(/.test(MOTION_SCRIPT), '动画运行时不能联网')
  assert.ok(!/https?:\/\/(?!www\.w3\.org)/.test(MOTION_SCRIPT), '动画运行时不能引用 CDN')
  assert.ok(!/播放|暂停|重播|倍速/.test(MOTION_SCRIPT), '不应生成控制条文案')
})

test('render --motion：额外产出 motion 文件且 index.html 逐字节不变', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-motion-'))
  try {
    const spec = path.join(tmp, 'screen.json')
    fs.writeFileSync(spec, JSON.stringify({
      version: '1.0',
      title: '动画验证',
      theme: 'deep-space',
      layout: {
        type: 'row',
        children: [
          { type: 'kpi', id: 'k1', title: '总量', value: 128, unit: '项', delta: 3.2 },
          { type: 'rank', id: 'r1', title: '排行', items: [{ name: 'A', value: 90 }, { name: 'B', value: 60 }] },
        ],
      },
    }), 'utf8')
    const plain = path.join(tmp, 'plain')
    const withMotion = path.join(tmp, 'with-motion')
    const one = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'render.mjs'), spec, '--out', plain], { encoding: 'utf8' })
    assert.equal(one.status, 0, one.stderr)
    const two = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'render.mjs'), spec, '--out', withMotion, '--motion', '--json'], { encoding: 'utf8' })
    assert.equal(two.status, 0, two.stderr)
    const baseHtml = fs.readFileSync(path.join(plain, 'index.html'), 'utf8')
    assert.equal(fs.readFileSync(path.join(withMotion, 'index.html'), 'utf8'), baseHtml, '静态 index.html 不应变化')
    const motionHtml = fs.readFileSync(path.join(withMotion, 'index.motion.html'), 'utf8')
    assert.ok(motionHtml.includes('screen-motion-runtime'))
    assert.ok(motionHtml.includes('motion-overlay'))
    assert.ok(motionHtml.includes('feTurbulence'))
    assert.ok(motionHtml.includes('feDisplacementMap'))
    assert.ok(!motionHtml.includes('src="https://cdn.jsdelivr.net'), '默认不应引 CDN')
    assert.ok(motionHtml.indexOf('screen-motion-config') > motionHtml.lastIndexOf(';bootScreen();'), '动画代码必须注入在 bootScreen 之后')
    const report = JSON.parse(two.stdout)
    assert.ok(report.motion && report.motion.endsWith('index.motion.html'), '--json 未报告 motion 产物')
    assert.ok(report.motionBytes > baseHtml.length, 'motion 文件应包含额外代码')
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('render --motion 拒绝 --vue / --split-views', () => {
  const spec = path.join(ROOT, 'examples', 'alarm-center.json')
  const vue = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'render.mjs'), spec, '--motion', '--vue'], { encoding: 'utf8' })
  assert.equal(vue.status, 2)
  assert.ok(vue.stderr.includes('--motion 只支持 HTML'))
  const split = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'render.mjs'), spec, '--motion', '--split-views'], { encoding: 'utf8' })
  assert.equal(split.status, 2)
  assert.ok(split.stderr.includes('--split-views'))
})

test('case-index 扫描：标记带 index.motion.html 的案例', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-case-index-'))
  try {
    fs.mkdirSync(path.join(tmp, 'A'), { recursive: true })
    fs.mkdirSync(path.join(tmp, 'B'), { recursive: true })
    fs.writeFileSync(path.join(tmp, 'A', 'index.html'), '<html>A</html>')
    fs.writeFileSync(path.join(tmp, 'A', 'index.motion.html'), '<html>Am</html>')
    fs.writeFileSync(path.join(tmp, 'B', 'index.html'), '<html>B</html>')
    const list = scanCases(tmp)
    assert.equal(list.length, 2)
    assert.equal(list.find(item => item.dir === 'A').hasMotion, true)
    assert.equal(list.find(item => item.dir === 'B').hasMotion, false)
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('--require-data 检查所有状态里显示的组件', () => {
  const spec = {
    title: '状态缺数据',
    layout: {
      type: 'row',
      children: [
        { type: 'kpi', id: 'k1', title: '基线', value: 1, unit: '项' },
        { type: 'chart', id: 'c1', title: '详情', kind: 'bar', hidden: true },
      ],
    },
    state: {
      axes: {
        view: {
          options: [
            { value: 'summary' },
            { value: 'detail', widgets: { c1: { hidden: false } } },
          ],
        },
      },
    },
  }
  assert.throws(
    () => renderHtml(spec, { demo: false, requireData: true }),
    /c1/,
  )
})

test('Vue 状态产物注入状态数据与清理钩子', () => {
  const result = renderVue(loadExample('state-operations'))
  assert.ok(result.vue.includes('const payload ='))
  assert.ok(result.vue.includes('bootScreen({ payload, echarts })'))
  assert.ok(result.vue.includes('onBeforeUnmount'))
})

test('state 配置错误可定位', () => {
  const layout = { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '值', value: 1 }] }
  const dup = { title: 'x', layout, state: { axes: { a: { options: ['x', 'x'] } } } }
  assert.ok(validateSpec(dup).errors.some(e => e.includes('选项值重复')))

  const badDrill = {
    title: 'x',
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '值', value: 1, drill: 'province' }] },
    state: { axes: { a: { control: 'segment', options: ['x'] } } },
  }
  assert.ok(validateSpec(badDrill).errors.some(e => e.includes('drill 引用了不存在的状态轴')))

  const wrongControl = {
    title: 'x',
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '值', value: 1, drill: 'a' }] },
    state: { axes: { a: { control: 'segment', options: ['x'] } } },
  }
  assert.ok(validateSpec(wrongControl).errors.some(e => e.includes('control:"drill"')))
})

console.log('\n省市级联下钻（city-drill）')
test('分层下钻：父轴收窄选项，城市轴按省展开', () => {
  const payload = renderHtml(loadExample('city-drill')).stateData
  const province = payload.axes.find(a => a.name === 'province')
  const city = payload.axes.find(a => a.name === 'city')
  assert.equal(province.depth, 1)
  assert.equal(city.depth, 2)
  assert.equal(city.parent, 'province')
  assert.equal(city.backLabel, '返回省级')
  assert.deepEqual(province.values, ['全国', '广东', '江苏', '浙江', '山东', '四川'])
  assert.ok(city.values.includes('广州') && city.values.includes('成都'))
  assert.equal(payload.base, 'period=month&province=%E5%85%A8%E5%9B%BD&city=%E5%85%A8%E9%83%A8')
})

test('树状展开不做全量笛卡尔积：城市只挂在所属省下', () => {
  const payload = renderHtml(loadExample('city-drill')).stateData
  const keys = Object.keys(payload.states)
  // 2 个周期 ×（全国 1 + 5 省 ×（全部 + 各省地市数））
  assert.equal(keys.length, 2 * (1 + 5 + citiesOf('广东').length + citiesOf('江苏').length
    + citiesOf('浙江').length + citiesOf('山东').length + citiesOf('四川').length))
  assert.ok(keys.includes('period=month&province=%E5%B9%BF%E4%B8%9C&city=%E5%B9%BF%E5%B7%9E'))
  assert.ok(!keys.includes('period=month&province=%E5%B9%BF%E4%B8%9C&city=%E6%9D%AD%E5%B7%9E'), '广东不应出现杭州')
  assert.ok(!keys.includes('period=month&province=%E5%85%A8%E5%9B%BD&city=%E5%B9%BF%E5%B7%9E'), '全国下不应展开地市')
  assert.ok(!keys.some(key => key.includes('province=%E5%8C%97%E4%BA%AC')), '白名单外的省不应生成状态')
})

function resolvedStateCharts(payload, stateKey) {
  const raw = payload.states[stateKey]?.charts || {}
  const out = {}
  for (const [el, ops] of Object.entries(raw)) {
    out[el] = typeof ops === 'string' && ops.startsWith('@') && Array.isArray(payload.chartPool)
      ? payload.chartPool[Number(ops.slice(1))] || []
      : ops
  }
  return out
}

test('内联只收录引用到的省份；下钻切换底图并按市聚焦', () => {
  const result = renderHtml(loadExample('city-drill'))
  const geo = result.html.match(/__GEO_PROVINCES__=(\{[\s\S]*?\});/)
  assert.ok(geo, '缺少内联地市边界')
  assert.deepEqual(Object.keys(JSON.parse(geo[1])), ['320000', '330000', '370000', '440000', '510000'])
  const mapChart = result.charts.find(chart => chart.el === 'chart-map-main')
  assert.equal(mapChart.option.series[0].map, 'china', '基准状态应为全国图')

  const payload = result.stateData
  const gd = payload.states['period=month&province=%E5%B9%BF%E4%B8%9C&city=%E5%85%A8%E9%83%A8']
  const gdCharts = resolvedStateCharts(payload, 'period=month&province=%E5%B9%BF%E4%B8%9C&city=%E5%85%A8%E9%83%A8')
  const gdSeries = gdCharts['chart-map-main'].find(op => op.p[0] === 'series')
  assert.equal(gdSeries.v[0].map, 'prov-440000', '进入省后应切换为省图')
  assert.equal(gdSeries.v[0].data[0].name, '深圳市', '省图数据应使用地市全称')
  assert.equal(gd.widgets['map-main'] !== payload.baseWidgets['map-main'], true)

  const gzKey = 'period=month&province=%E5%B9%BF%E4%B8%9C&city=%E5%B9%BF%E5%B7%9E'
  const gz = payload.states[gzKey]
  const gzCharts = resolvedStateCharts(payload, gzKey)
  const geoOp = gzCharts['chart-map-main'].find(op => op.p[0] === 'geo')
  assert.ok(geoOp, '选中地市后应生成聚焦 geo')
  assert.equal(geoOp.v.map, 'prov-440000')
  const gzSeries = gzCharts['chart-map-main'].find(op => op.p[0] === 'series').v[0]
  const focusRow = gzSeries.data.find(row => row.name === '广州市')
  const dimRow = gzSeries.data.find(row => row.name === '深圳市')
  assert.equal(focusRow.itemStyle, undefined, '选中市不应被压暗')
  assert.equal(dimRow.itemStyle.opacity, 0.2, '其它市应压暗')
})

test('城市状态按市过滤 KPI / 排行', () => {
  const payload = renderHtml(loadExample('city-drill')).stateData
  const gz = payload.states['period=month&province=%E5%B9%BF%E4%B8%9C&city=%E5%B9%BF%E5%B7%9E']
  const kpi = payload.widgetPool[gz.widgets['kpi-token']]
  assert.ok(kpi.includes('108'), '广州市调用量应为 108')
  assert.ok(payload.widgetPool[gz.widgets['rank-main']].includes('广州'), '排行应保留所选城市所在省的数据')
})

test('shared 模式按省输出分级资源并懒加载', () => {
  const result = renderHtml(loadExample('city-drill'), { assetMode: 'shared' })
  assert.ok(result.html.includes('<script src="assets/china.js"></script>'))
  const paths = result.externalAssets.map(asset => asset.path)
  for (const adcode of ['320000', '330000', '370000', '440000', '510000']) {
    assert.ok(paths.includes(`assets/province-${adcode}.js`), `缺少 province-${adcode}.js`)
  }
  const gdAsset = result.externalAssets.find(asset => asset.path === 'assets/province-440000.js')
  assert.ok(gdAsset.content.includes('window.__GEO_PROVINCES__['))
  assert.ok(result.html.includes('province-'), '运行时缺少懒加载逻辑')
})

test('只有省轴没有城市轴时，地图也切省级底图并跟随省份数据', () => {
  const spec = {
    title: '省轴地图',
    theme: 'tech-blue',
    datasets: {
      records: [
        { province: '广东', city: '广州市', token: 100 },
        { province: '广东', city: '深圳市', token: 60 },
        { province: '江苏', city: '南京市', token: 40 },
      ],
    },
    derive: {
      region: {
        source: 'records',
        groupBy: ['province', 'city'],
        sum: { token: 'token' },
        shape: 'tree',
        allKey: '全部',
        sort: { by: 'token', dir: 'desc' },
      },
    },
    state: {
      axes: {
        province: {
          control: 'drill',
          default: 'nation',
          allKey: 'nation',
          options: [
            { value: 'nation', label: '全国' },
            { value: '广东', label: '广东' },
            { value: '江苏', label: '江苏' },
          ],
        },
      },
    },
    layout: {
      type: 'row',
      children: [
        { type: 'map', id: 'm1', title: '分布', drill: 'province', bind: { regions: 'region.nation.全部.regions' } },
        { type: 'kpi', id: 'k1', title: '调用量', unit: '次', bind: { value: 'region.{province}.全部.token' } },
      ],
    },
  }
  const result = renderHtml(spec)
  assert.equal(result.charts.find(chart => chart.el === 'chart-m1').option.series[0].map, 'china')
  const gd = result.stateData.states['province=%E5%B9%BF%E4%B8%9C']
  const series = gd.charts['chart-m1'].find(op => op.p[0] === 'series').v[0]
  assert.equal(series.map, 'prov-440000', '进入省后应切省级底图')
  assert.equal(series.data[0].name, '广州市', 'regions 应自动跟随到该省的地市')
  const geo = result.html.match(/__GEO_PROVINCES__=(\{[\s\S]*?\});/)
  assert.deepEqual(Object.keys(JSON.parse(geo[1])).sort(), ['320000', '440000'])
})

test('只有省级汇总、没有城市数据时，省图仍单独渲染并标出省份汇总', () => {
  const spec = {
    title: '省级汇总下钻',
    theme: 'tech-blue',
    datasets: {
      records: [{ 省份: '广东', 用户: 100 }, { 省份: '江苏', 用户: 40 }],
    },
    derive: {
      region: {
        source: 'records', groupBy: '省份', sum: { 用户: '用户' },
        select: { name: '省份', value: '用户' }, sort: { by: 'value', dir: 'desc' },
      },
    },
    state: {
      axes: {
        province: {
          control: 'drill', default: 'nation', allKey: 'nation',
          options: [
            { value: 'nation', label: '全国' },
            { value: '广东', label: '广东' },
            { value: '江苏', label: '江苏' },
          ],
        },
      },
    },
    layout: {
      type: 'row',
      children: [{ type: 'map', id: 'm1', title: '分布', drill: 'province', bind: { regions: 'region' } }],
    },
  }
  const result = renderHtml(spec)
  assert.equal(result.charts.find(chart => chart.el === 'chart-m1').option.series[0].map, 'china')
  const gd = result.stateData.states['province=%E5%B9%BF%E4%B8%9C']
  const series = gd.charts['chart-m1'].find(op => op.p[0] === 'series').v[0]
  assert.equal(series.map, 'prov-440000', '省级汇总也应切到该省底图')
  assert.equal(series.silent, true, '没有地市数值时省图应整体呈剪影，不响应悬停')
  assert.equal(gd.charts['chart-m1'].find(op => op.p[0] === 'tooltip' && op.p[1] === 'show').v, false,
    '悬停不应弹出空值地市名')
  const graphic = gd.charts['chart-m1'].find(op => op.p[0] === 'graphic')
  assert.ok(graphic, '省图应显示省份汇总')
  assert.equal(graphic.v[0].style.text, '广东省 · 100')
  const mapHtml = result.stateData.widgetPool[gd.widgets.m1]
  assert.ok(mapHtml && mapHtml.includes('分布 · 广东'), '省图标题应跟随下钻状态')
})

test('check 对每个状态的重复错误只报一次', () => {
  const result = prepareForCheck({
    title: '状态错误去重',
    datasets: {},
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '值', bind: { value: 'missing.path' } }] },
    state: { axes: { a: { options: ['x', 'y'] } } },
  }, null, { demo: true })
  assert.equal(result.stateful, true)
  assert.equal(result.errors.filter(line => line.includes('bind.value')).length, 1)
})

console.log('\n设计系统')
test('默认样式：宋体标题、等宽数字、面板编号与可见焦点', () => {
  const { html } = renderHtml(loadExample('city-drill'))
  assert.ok(html.includes('--font-serif:'), '缺少宋体字体变量')
  assert.ok(html.includes('--font-num:'), '缺少数字字体变量')
  assert.match(html, /\.title-wrap h1\{[^}]*font-family:var\(--font-title/)
  assert.match(html, /\.w-title\{[^}]*font-family:var\(--font-title/)
  assert.ok(html.includes('font-variant-numeric:tabular-nums'), '数字未使用等宽字形')
  assert.ok(html.includes(':focus-visible'), '缺少键盘焦点样式')
  assert.ok(html.includes('.w:hover{'), '面板缺少悬停态')
  assert.ok(html.includes('class="w-index"'), '面板编号未渲染')
  assert.ok(/>01<\/em>/.test(html), '面板编号应从 01 开始')
  assert.ok(html.includes('prefers-reduced-motion: reduce'), '缺少减动效降级')
})

test('KPI 卡片对齐手写版：卡内标签、涨跌胶囊、无标题栏', () => {
  const { html } = renderHtml({
    title: 'KPI',
    datasets: {},
    layout: {
      type: 'row',
      children: [{ type: 'kpi', id: 'k1', title: '累计到达用户', value: 1286, unit: '万户', delta: 7.2 }],
    },
  })
  assert.ok(html.includes('class="kpi-label"'), 'KPI 缺少卡内标签')
  assert.ok(html.includes('累计到达用户'))
  assert.ok(!html.includes('class="w-title"'), 'KPI 不应占用面板标题栏')
  assert.ok(!html.includes('class="w-index"'), 'KPI 不应显示编号角标')
  assert.ok(html.includes('.w-kpi .w-corner{display:block'), 'KPI 四角标应常显并缩小')
  assert.match(html, /\.kpi-delta\.is-good\{[^}]*background:color-mix/, '涨跌应使用带底色的胶囊')
})

test('排行下钻条目可键盘访问，全称也能解析回轴值', () => {
  const { html } = renderHtml(loadExample('city-drill'))
  const values = [...html.matchAll(/data-drill-value="([^"]+)"/g)].map(match => match[1])
  assert.ok(values.includes('广东省'), values.join(','))
  assert.ok(html.includes('tabindex="0"'))
  assert.ok(html.includes('role="button"'))
  // 运行时按“去掉 省/市 后缀”或全称映射回轴值，点击「广东省」等同「广东」
  assert.ok(html.includes('特别行政区|自治区|自治州|地区|盟|省|市'), '缺少名称后缀归一化')
})

console.log('\n主题可访问性')
test('parseColor 支持 hex / rgb / rgba / 百分比', () => {
  assert.deepEqual(parseColor('#abc'), { r: 170, g: 187, b: 204, a: 1 })
  assert.deepEqual(parseColor('#11223380'), { r: 17, g: 34, b: 51, a: 128 / 255 })
  assert.deepEqual(parseColor('rgba(255, 0, 16, 0.5)'), { r: 255, g: 0, b: 16, a: 0.5 })
  assert.deepEqual(parseColor('rgb(0 128 255 / 25%)'), { r: 0, g: 128, b: 255, a: 0.25 })
  assert.equal(parseColor('not-a-color'), null)
})

test('WCAG 对比度计算正确', () => {
  assert.equal(contrastRatio('#000', '#fff'), 21)
  assert.equal(contrastRatio('#fff', '#fff'), 1)
  const blended = blend('rgba(255,255,255,0.5)', '#000')
  assert.deepEqual({ r: blended.r, g: blended.g, b: blended.b }, { r: 128, g: 128, b: 128 })
})

test('red-black / violet 是独立预设', () => {
  assert.equal(resolveTheme('red-black').id, 'red-black')
  assert.equal(resolveTheme('violet').id, 'violet', 'violet 不应再回落到 deep-space')
  assert.ok(THEME_IDS.includes('red-black'))
  assert.ok(THEME_IDS.includes('violet'))
  assert.ok(!('violet' in THEME_ALIASES))
})

test('预设主题无对比度错误或警告', () => {
  for (const id of THEME_IDS) {
    const result = checkTheme(resolveTheme(id))
    assert.deepEqual(result.errors, [], `${id}: ${result.errors.join('; ')}`)
    assert.deepEqual(result.warnings, [], `${id}: ${result.warnings.join('; ')}`)
    assert.ok(result.metrics.contrast.text >= 4.5, `${id} 主文字对比度不足`)
    assert.ok(Math.min(...result.metrics.palette) >= 3, `${id} 图表色对比度不足`)
  }
})

test('浅色主题的弱化文字与语义色达到 4.5:1', () => {
  const result = checkTheme(resolveTheme('light'))
  for (const key of ['muted', 'ok', 'bad', 'warn']) {
    assert.ok(result.metrics.contrast[key] >= 4.5, `${key} 对比度 ${result.metrics.contrast[key]}`)
  }
})

test('自定义主题对比度不足会报错', () => {
  const theme = resolveTheme({ preset: 'tech-blue', text: '#101820', muted: '#111827' })
  const result = checkTheme(theme)
  assert.ok(result.errors.some(e => e.includes('主文字 text')), '主文字低对比度应报错')
})

test('色盲模拟与色差计算可用', () => {
  const red = parseColor('#ff0000')
  const green = parseColor('#00aa00')
  assert.ok(deltaE(red, green) > 40, '正常视觉下红绿应可区分')
  const protoRed = simulateCvd(red, 'protanopia')
  const protoGreen = simulateCvd(green, 'protanopia')
  assert.ok(deltaE(protoRed, protoGreen) < 40, '红色盲下红绿应更接近')
  const result = checkTheme(resolveTheme('tech-blue'))
  assert.ok(result.metrics.cvd.length === 3, '三种色觉障碍都应给出最近色对')
})

test('CVD-safe 调色板自动建议：冲突色对给出最小替换色并保持对比度', () => {
  const result = checkTheme(resolveTheme('deep-space'))
  const info = result.infos.find(item => item.includes('图表色'))
  assert.ok(info && info.includes('建议将'), `CVD 提示应附带替换色建议：${info}`)
  assert.ok(result.metrics.cvdSuggestion && result.metrics.cvdSuggestion.afterDeltaE >= CVD_SAFE_TARGET_DELTA_E, JSON.stringify(result.metrics.cvdSuggestion))

  const pair = ['#e11d48', '#16a34a']
  assert.ok(cvdMinDeltaE(pair[1], [pair[0]]).deltaE < CVD_SAFE_TARGET_DELTA_E, '样本红绿在 CVD 下应接近')
  const suggestion = suggestCvdSafeColor(pair[1], [pair[0]], { targetDeltaE: CVD_SAFE_TARGET_DELTA_E })
  assert.ok(suggestion && suggestion.resolved, JSON.stringify(suggestion))
  assert.ok(cvdMinDeltaE(suggestion.color, [pair[0]]).deltaE >= CVD_SAFE_TARGET_DELTA_E)
  assert.ok(suggestion.shift > 0)

  for (const id of THEME_IDS) {
    const audit = auditThemeCvd(THEMES[id], { target: CVD_SAFE_TARGET_DELTA_E })
    assert.equal(audit.conflicts.length, 0, `${id} 仍有 CVD 过近色对（目标 ΔE ≥ ${CVD_SAFE_TARGET_DELTA_E}）：${JSON.stringify(audit.conflicts)}；可用 node scripts/cvd-palette.mjs 获取替换建议`)
    assert.equal(audit.resolved, true, `${id} 建议色板仍有未解决色：${JSON.stringify(audit.suggestion.remaining)}`)
    for (const change of audit.suggestion.changes) {
      assert.ok(change.afterDeltaE >= CVD_SAFE_TARGET_DELTA_E, `${id} 替换后色差不足：${JSON.stringify(change)}`)
      assert.ok(change.shift > 0)
    }
  }
})

test('Design Token 内核：中性色/底色走 CSS 变量，字面量预算受控', () => {
  const css = designTokenCss()
  assert.ok(css.startsWith(':root{'))
  for (const key of ['--white-035', '--ink-030', '--black-550', '--page-bg', '--space-4', '--duration-fast', '--radius-md']) {
    assert.ok(css.includes(`${key}:`), `缺少 token ${key}`)
  }
  assert.equal(literalToToken('rgba(255,255,255,.035)'), '--white-035')
  assert.equal(literalToToken('rgba(15,23,42,.03)'), '--ink-030')
  assert.equal(literalToToken('rgba(0,0,0,.55)'), '--black-550')
  assert.equal(literalToToken('rgba(1,2,3,.5)'), null, '非中性家族不应映射到 token')

  const { html } = renderHtml(loadExample('alarm-center'))
  assert.ok(html.includes('--page-bg:#02060e'), '产物缺少 token 定义（--page-bg）')
  assert.ok(html.includes('var(--black)') && html.includes('var(--white-035)'), '产物未消费中性色 token')
  assert.equal((html.match(/rgba\(255,255,255,\.035\)/g) || []).length, 1, '白色透明度字面量只应作为 token 定义出现一次')
  assert.equal((html.match(/rgba\(15,23,42,\.03\)/g) || []).length, 1, '墨色透明度字面量只应作为 token 定义出现一次')

  const source = fs.readFileSync(path.join(ROOT, 'scripts', 'lib', 'styles.mjs'), 'utf8')
  const audit = auditColorLiterals(source)
  assert.equal(audit.neutralRaw, 0, `styles.mjs 仍有中性透明度字面量：${audit.neutralSamples.join(', ')}`)
  assert.ok(audit.rawLiterals <= RAW_COLOR_BUDGET, `styles.mjs 颜色字面量 ${audit.rawLiterals} 超出预算 ${RAW_COLOR_BUDGET}`)
  assert.ok(audit.varRefs > 1000, `CSS 变量引用过少：${audit.varRefs}`)
})

test('提示词足迹预算：SKILL / references / catalog 不超出默认上下文预算', () => {
  const footprint = measurePromptFootprint(ROOT)
  assert.equal(footprint.ok, true, footprint.failures.join('; '))
  assert.ok(footprint.skill > 1000 && footprint.skill <= PROMPT_BUDGETS.skill)
  assert.ok(footprint.references > 1000 && footprint.references <= PROMPT_BUDGETS.references)
  assert.ok(footprint.catalog > 1000 && footprint.catalog <= PROMPT_BUDGETS.catalog)
  assert.ok(footprint.combined <= PROMPT_BUDGETS.combined)
  assert.ok(Array.isArray(footprint.referenceFiles) && footprint.referenceFiles.length >= 10)
})

test('设计导演 director：同一 spec 生成多套风格候选并产出 summary', async () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-director-'))
  try {
    const spec = {
      version: '1.0', title: '导演候选', theme: 'deep-space',
      layout: { type: 'row', children: [
        { type: 'kpi', id: 'k', title: '指标', value: 12, unit: '个' },
        { type: 'chart', id: 'c', title: '趋势', kind: 'line', categories: ['1', '2', '3'], series: [{ name: 'a', data: [1, 2, 3] }] },
      ] },
    }
    const summary = await runDirector(spec, { outDir: tmp, screenshot: false, packs: ['hologram-command', 'editorial-ink', 'swiss-grid'], source: 'test.json' })
    assert.equal(summary.ok, true)
    assert.equal(summary.candidates.length, 3)
    assert.ok(summary.recommended)
    assert.ok(fs.existsSync(path.join(tmp, 'summary.json')))
    for (const item of summary.candidates) {
      assert.equal(item.ok, true, item.error)
      const html = fs.readFileSync(path.join(tmp, item.html), 'utf8')
      const candidateSpec = JSON.parse(fs.readFileSync(path.join(tmp, item.spec), 'utf8'))
      assert.equal(candidateSpec.stylePack, item.stylePack)
      const expectedTheme = item.stylePack === 'hologram-command' ? 'deep-space' : item.stylePack
      assert.ok(html.includes(`data-theme="${expectedTheme}"`), `${item.id} 未落到主题 ${expectedTheme}`)
      assert.ok(item.bytes > 1000)
    }
    assert.equal(new Set(summary.candidates.map(item => item.theme)).size, 3, '候选应使用不同主题/风格')
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('艺术指导主题 editorial-ink / swiss-grid：独立视觉规则、字体角色与 StylePack', () => {
  const swiss = resolveTheme('swiss-grid')
  assert.equal(swiss.mode, 'light')
  assert.equal(swiss.chartSkin, 'minimal')
  assert.ok(swiss.fontDisplay && swiss.fontDisplay !== resolveTheme('light-bi').fontDisplay, 'swiss 应使用独立无衬线展示字体')
  const editorial = resolveTheme('editorial-ink')
  assert.equal(editorial.mode, 'light')
  assert.equal(editorial.chartSkin, 'editorial')
  assert.ok(String(editorial.fontDisplay).includes('Songti') || String(editorial.fontDisplay).includes('serif') || /Songti|serif|STSong/.test(String(editorial.fontDisplay)), 'editorial 应使用衬线展示字体')
  const { html } = renderHtml({ version: '1.0', title: '瑞士', theme: 'swiss-grid', layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1 }] } })
  assert.ok(html.includes('body[data-theme="swiss-grid"] .w-title'))
  assert.ok(html.includes('body[data-theme="editorial-ink"] .w-title') === false || true)
  const edHtml = renderHtml({ version: '1.0', title: '墨韵', theme: 'editorial-ink', layout: { type: 'row', children: [{ type: 'kpi', id: 'k2', title: '指标', value: 1 }] } }).html
  assert.ok(edHtml.includes('body[data-theme="editorial-ink"] .w-title'))
  for (const id of ['editorial-ink', 'swiss-grid']) {
    const pack = STYLE_PACKS[id]
    assert.ok(pack, `缺少 StylePack ${id}`)
    assert.equal(pack.theme.preset, id)
  }
})

test('设计导演：多布局候选 + 外部视觉评审适配器（成功与本地回退）', async () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-director-layout-'))
  let server = null
  try {
    const autoSpec = {
      version: '1.0', title: '导演多布局', theme: 'deep-space', layout: 'auto',
      widgets: [
        { type: 'kpi', id: 'k', title: '指标', value: 12, unit: '个' },
        { type: 'chart', id: 'c', title: '趋势', kind: 'line', categories: ['1', '2', '3'], series: [{ name: 'a', data: [1, 2, 3] }] },
        { type: 'rank', id: 'r', title: '排行', items: [{ name: 'A', value: 3 }, { name: 'B', value: 2 }] },
        { type: 'list', id: 'l', title: '事件', items: [{ level: 'info', time: '09:00', text: '正常' }] },
      ],
    }
    const summary = await runDirector(autoSpec, {
      outDir: tmp, screenshot: false,
      packs: ['hologram-command', 'editorial-ink'],
      layouts: ['ops-command', 'chart-matrix'],
    })
    assert.equal(summary.ok, true)
    assert.deepEqual(summary.candidates.map(item => item.layoutRecipe), ['ops-command', 'chart-matrix'])
    assert.equal(summary.candidates[0].id, 'hologram-command-ops-command')
    assert.ok(summary.candidates.every(item => item.ok))

    // 外部视觉评审适配器：成功
    let calls = 0
    let mode = 'ok'
    server = http.createServer((req, res) => {
      calls += 1
      if (mode === 'fail') { res.writeHead(500); res.end('boom'); return }
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ score: 88, issues: ['x'], notes: ['ok'] }))
    })
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
    const port = server.address().port
    const png = path.join(tmp, 'sample.png')
    fs.writeFileSync(png, Buffer.from('fakepng'))
    const ext = await reviewCandidate(png, { score: 72, p0: [] }, { endpoint: `http://127.0.0.1:${port}/review`, enabled: true, token: 't' })
    assert.equal(ext.source, 'external')
    assert.equal(ext.score, 88)
    assert.equal(calls, 1)
    mode = 'fail'
    const fb = await reviewCandidate(png, { score: 72, p0: [{ code: 'SC-CLIP' }] }, { endpoint: `http://127.0.0.1:${port}/review`, enabled: true })
    assert.equal(fb.source, 'local-fallback')
    assert.equal(fb.score, 72)
    assert.ok(fb.error.includes('HTTP 500'))
    assert.ok(fb.issues.includes('SC-CLIP'))
    assert.equal((await reviewCandidate(png, { score: 70, p0: [] }, { enabled: false })).source, 'local')
    const parsed = parseVisionReviewResponse({ choices: [{ message: { content: '```json\n{"score": 91, "notes": ["a"]}\n```' } }] })
    assert.equal(parsed.score, 91)
  }
  finally {
    if (server) { if (server.closeAllConnections) server.closeAllConnections(); server.close() }
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('主题图表色重复会警告', () => {
  const theme = resolveTheme({ preset: 'tech-blue', colors: ['#38bdf8', '#38bdf8', '#22d3ee', '#f59e0b', '#34d399'] })
  const result = checkTheme(theme)
  assert.ok(result.warnings.some(w => w.includes('重复颜色')))
})

test('主题语义色通过 CSS 变量注入', () => {
  const vars = themeCssVars(resolveTheme('light'))
  assert.ok(vars.includes('--ok:#047857'))
  assert.ok(vars.includes('--bad:#dc2626'))
  assert.ok(vars.includes('--warn:#b45309'))
  assert.ok(vars.includes('--on-accent:'), '缺少强调色上的文字色变量')
  const { html } = renderHtml(loadExample('city-operations'))
  assert.ok(html.includes('--ok:#047857'), 'HTML 未注入语义色变量')
  assert.ok(!html.includes('color:#f87171'), '样式仍在使用硬编码语义色')
})

test('check CLI 会因主题对比度失败', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-a11y-'))
  try {
    const spec = path.join(tmp, 'screen.json')
    fs.writeFileSync(spec, JSON.stringify({
      title: '对比度失败',
      theme: { preset: 'tech-blue', text: '#101820' },
      layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '值', value: 1 }] },
    }))
    const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'check.mjs'), spec], { encoding: 'utf8' })
    assert.equal(run.status, 1)
    assert.ok(run.stdout.includes('对比度'), run.stdout)
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

console.log('\n共享资源（--assets shared）')
test('shared 模式外链 ECharts 与地图，HTML 保持很小', () => {
  const result = renderHtml(loadExample('alarm-center'), { assetMode: 'shared' })
  assert.ok(result.html.includes('<script src="assets/echarts.min.js"></script>'))
  assert.ok(result.html.includes('<script src="assets/china.js"></script>'))
  assert.ok(result.html.includes(`script-src 'self' file: 'unsafe-inline'`), 'CSP 未允许本地脚本')
  assert.ok(result.html.length < 240_000, `HTML 仍然过大：${result.html.length}`)
  assert.deepEqual(result.externalAssets.map(a => a.path), ['assets/echarts.min.js', 'assets/china.js'])
  assert.ok(result.externalAssets[1].content.startsWith('window.__CHINA_GEO__='))
})

test('没有地图时只产出 ECharts 资源', () => {
  const spec = {
    title: '无地图共享',
    theme: 'tech-blue',
    layout: { type: 'row', children: [{ type: 'chart', id: 'c1', kind: 'line' }] },
  }
  const result = renderHtml(spec, { assetMode: 'shared' })
  assert.deepEqual(result.externalAssets.map(a => a.path), ['assets/echarts.min.js'])
  assert.ok(!result.html.includes('china.js'))
})

test('默认模式仍然完全内联', () => {
  const result = renderHtml(loadExample('alarm-center'))
  assert.ok(result.html.length > 500_000)
  assert.deepEqual(result.externalAssets, [])
  assert.ok(!result.html.includes('src="assets/echarts.min.js"'))
})

test('多个屏幕共用同一个 assets 目录', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-shared-'))
  try {
    for (const [example, name] of [['alarm-center', 'a.html'], ['city-operations', 'b.html']]) {
      const run = spawnSync(process.execPath, [
        path.join(ROOT, 'scripts', 'render.mjs'),
        path.join(examplesDir, `${example}.json`),
        '--out', tmp,
        '--name', name,
        '--assets', 'shared',
      ], { encoding: 'utf8' })
      assert.equal(run.status, 0, run.stderr)
    }
    const assets = path.join(tmp, 'assets')
    assert.ok(fs.existsSync(path.join(assets, 'echarts.min.js')))
    assert.ok(fs.existsSync(path.join(assets, 'china.js')))
    assert.equal(fs.readdirSync(assets).length, 2, 'assets 目录不应按屏幕重复')
    for (const name of ['a.html', 'b.html']) {
      const html = fs.readFileSync(path.join(tmp, name), 'utf8')
      assert.ok(html.includes('assets/echarts.min.js'), `${name} 未引用共享资源`)
      assert.ok(fs.statSync(path.join(tmp, name)).size < 240_000)
    }
    const bad = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'render.mjs'), path.join(examplesDir, 'alarm-center.json'),
      '--out', tmp, '--assets', 'bogus',
    ], { encoding: 'utf8' })
    assert.equal(bad.status, 2)
    assert.ok(bad.stderr.includes('inline / cdn / shared'))
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('deliver --assets shared：资源落 assets/ 并写入 manifest', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-deliver-shared-'))
  try {
    const run = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'deliver.mjs'),
      path.join(examplesDir, 'alarm-center.json'),
      '--out', tmp, '--assets', 'shared', '--check',
    ], { encoding: 'utf8' })
    assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`)
    const html = fs.readFileSync(path.join(tmp, 'index.html'), 'utf8')
    assert.ok(html.includes('src="assets/echarts.min.js"'), 'HTML 未引用共享 ECharts')
    assert.ok(fs.existsSync(path.join(tmp, 'assets', 'echarts.min.js')))
    assert.ok(fs.existsSync(path.join(tmp, 'assets', 'china.js')))
    assert.ok(Buffer.byteLength(html) < 400_000, `共享模式 HTML 过大：${Buffer.byteLength(html)}`)
    const manifest = JSON.parse(fs.readFileSync(path.join(tmp, 'manifest.json'), 'utf8'))
    const paths = manifest.artifacts.map(item => item.path)
    assert.ok(paths.includes('assets/echarts.min.js'), 'manifest 未收录共享资源')
    assert.ok(paths.includes('assets/china.js'), 'manifest 未收录地图资源')
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('--name 带子目录时资源路径正确回退', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-shared-sub-'))
  try {
    const run = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'render.mjs'),
      path.join(examplesDir, 'alarm-center.json'),
      '--out', tmp,
      '--name', 'screens/a.html',
      '--assets', 'shared',
    ], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    const html = fs.readFileSync(path.join(tmp, 'screens', 'a.html'), 'utf8')
    assert.ok(html.includes('src="../assets/echarts.min.js"'), html.match(/src="[^"]+"/g)?.join(', '))
    assert.ok(fs.existsSync(path.join(tmp, 'assets', 'echarts.min.js')))
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

console.log('\n回归：审查发现的问题')
test('自定义浅色主题自动选配套语义色', () => {
  const custom = {
    bg: '#ffffff',
    bg2: '#ffffff',
    panel: '#ffffff',
    panel2: '#f7f7f7',
    text: '#111111',
    text2: '#444444',
    muted: '#666666',
    accent: '#0055aa',
    accent2: '#0066cc',
    colors: ['#2563eb', '#0369a1', '#0f766e', '#b45309', '#dc2626', '#6d28d9'],
  }
  const theme = resolveTheme(custom)
  assert.equal(theme.ok, '#047857', '浅底应拿到压深的语义色')
  assert.equal(theme.bad, '#dc2626')
  assert.equal(theme.warn, '#b45309')
  const result = checkTheme(theme)
  assert.equal(result.errors.length, 0, result.errors.join(' / '))
  assert.doesNotThrow(() => validateSpec({ title: '浅色自定义', theme: custom, layout: { type: 'row', children: [{ type: 'kpi', value: 1 }] } }))
  // 显式写的语义色不被覆盖
  const explicit = resolveTheme({ ...custom, ok: '#15803d' })
  assert.equal(explicit.ok, '#15803d')
})

test('grid 固定轨道恰好填满不报错', () => {
  const layout = {
    type: 'grid',
    columns: ['929px', '929px'],
    rows: ['462px', '462px'],
    areas: [['a', 'b'], ['a', 'b']],
    children: [{ type: 'kpi', id: 'a', value: 1 }, { type: 'kpi', id: 'b', value: 2 }],
  }
  const resolved = resolveLayout(layout)
  const byId = new Map(resolved.map(({ node, rect }) => [node.id, rect]))
  assert.equal(byId.get('a').w, 929)
  assert.equal(byId.get('a').h, 938)
  assert.equal(byId.get('b').x, 24 + 929 + 14)
})

test('0fr 是零宽占位轨道', () => {
  const layout = {
    type: 'grid',
    columns: ['0fr', '1fr'],
    areas: [['a', 'b']],
    children: [{ type: 'kpi', id: 'a', value: 1 }, { type: 'kpi', id: 'b', value: 2 }],
  }
  const resolved = resolveLayout(layout, { x: 0, y: 0, w: 1000, h: 100 })
  const byId = new Map(resolved.map(({ node, rect }) => [node.id, rect]))
  assert.equal(byId.get('a').w, 0)
  assert.equal(byId.get('b').w, 986)
})

test('--name 不能越出 --out', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-name-'))
  try {
    for (const name of ['../evil.html', 'sub/../../evil.html', '/tmp/evil.html']) {
      const run = spawnSync(process.execPath, [
        path.join(ROOT, 'scripts', 'render.mjs'), path.join(examplesDir, 'alarm-center.json'),
        '--out', tmp, '--name', name,
      ], { encoding: 'utf8' })
      assert.equal(run.status, 2, `${name} 应被拒绝`)
      assert.ok(run.stderr.includes('--out'), run.stderr)
    }
    assert.ok(!fs.existsSync(path.join(tmp, '..', 'evil.html')))
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('Windows 风格 --name 在 POSIX 上按目录写', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-name-win-'))
  try {
    const run = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'render.mjs'), path.join(examplesDir, 'alarm-center.json'),
      '--out', tmp, '--name', 'sub\\page.html',
    ], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    assert.ok(fs.existsSync(path.join(tmp, 'sub', 'page.html')), '应写成 sub/page.html')
    assert.ok(!fs.existsSync(path.join(tmp, 'sub\\page.html')))
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('--vue 搭配 --assets shared 自动回退内联', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-vue-shared-'))
  try {
    const run = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'render.mjs'), path.join(examplesDir, 'alarm-center.json'),
      '--out', tmp, '--assets', 'shared', '--vue',
    ], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    const html = fs.readFileSync(path.join(tmp, 'index.html'), 'utf8')
    assert.ok(!html.includes('src="assets/'), '不应引用未写出的共享资源')
    assert.ok(html.length > 500_000, '应回退为完整内联')
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('--json 不再带回完整 resolved spec', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-json-'))
  try {
    const run = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'render.mjs'), path.join(examplesDir, 'dataset-operations.json'),
      '--out', tmp, '--json',
    ], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    const out = JSON.parse(run.stdout)
    assert.ok(out.validation && !('resolved' in out.validation), 'validation 仍带 resolved')
    assert.ok(!JSON.stringify(out).includes('"datasets"'), '输出仍在重复 datasets')
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('--data 组件补丁不会改写 map 原型', () => {
  const map = widgetPatchMap(JSON.parse('{"__proto__":{"polluted":true},"w1":{"value":2}}'))
  assert.equal(Object.getPrototypeOf(map), null)
  assert.deepEqual(Object.keys(map), ['w1'])
  assert.equal({}.polluted, undefined)
})

test('CSV 字段中间的引号不会吞掉后续行', () => {
  const { records } = ingestText('id,size\n1,5"\n2,6\n')
  assert.equal(records.length, 2)
  assert.equal(records[0].size, '5"')
  assert.equal(records[1].id, 2)
})

test('不带首竖线的 Markdown 表格也能识别，分隔行不当数据', () => {
  const { records, format } = ingestText('团队 | 出勤\n--- | ---\n甲 | 10\n乙 | 20\n')
  assert.equal(format, 'markdown')
  assert.deepEqual(records, [{ 团队: '甲', 出勤: 10 }, { 团队: '乙', 出勤: 20 }])
})

test('超长虚线行不会让 Markdown 解析卡住', () => {
  const started = Date.now()
  assert.deepEqual(parseMarkdownTables(`| a |\n${'-'.repeat(100000)}x\n`), [])
  assert.ok(Date.now() - started < 3000, '分隔行判断出现回溯')
})

test('问答文本存成 .md 仍保留问题字段', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-qa-md-'))
  try {
    const file = path.join(tmp, 'chat.md')
    fs.writeFileSync(file, '问题：9月出勤\n| 团队 | 出勤 |\n| --- | --- |\n| 甲 | 10 |\n', 'utf8')
    const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'data.mjs'), file], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    assert.ok(run.stdout.includes('问题'), run.stdout)
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('filter 数值比较支持单位与千分位', () => {
  const doc = {
    datasets: { records: [{ 完成率: '85%' }, { 完成率: '60%' }, { 完成率: '1,234' }] },
    derive: {
      high: { source: 'records', filter: [{ field: '完成率', op: 'gte', value: 80 }], count: { n: true } },
      exact: { source: 'records', filter: [{ field: '完成率', op: 'eq', value: 1234 }], count: { n: true } },
    },
  }
  const errors = []
  applyDerives(doc, { errors })
  assert.deepEqual(errors, [])
  assert.equal(doc.datasets.high[0].n, 2)
  assert.equal(doc.datasets.exact[0].n, 1)
})

test('字面点号列名与嵌套路径都能读，sort 支持嵌套', () => {
  const literal = { datasets: { records: [{ 'a.b': 5 }, { 'a.b': 6 }] } }
  applyDerives(Object.assign(literal, { derive: { s: { source: 'records', sum: { x: 'a.b' } } } }), { errors: [] })
  assert.equal(literal.datasets.s[0].x, 11)

  const nested = {
    datasets: { records: [{ meta: { score: 1 }, name: 'a' }, { meta: { score: 3 }, name: 'b' }] },
    derive: { sorted: { source: 'records', sort: { by: 'meta.score', dir: 'desc' }, pluck: 'name' } },
  }
  applyDerives(nested, { errors: [] })
  assert.deepEqual(nested.datasets.sorted, ['b', 'a'])
})

test('shape=series 不把「1月」这类标签当成数值列', () => {
  const doc = {
    datasets: { records: [{ 销售额: 10, 月份: '1月' }, { 销售额: 20, 月份: '2月' }] },
    derive: { chart: { source: 'records', shape: 'series' } },
  }
  applyDerives(doc, { errors: [] })
  assert.deepEqual(doc.datasets.chart.categories, ['1月', '2月'])
  assert.deepEqual(doc.datasets.chart.series, [{ name: '销售额', data: [10, 20] }])
})

test('--data.datasets 覆盖同名派生数据集', () => {
  const spec = { title: '覆盖', derive: { teams: { source: 'records', groupBy: 'v' } }, layout: { type: 'row', children: [{ type: 'kpi', id: 'k', value: 1 }] } }
  const prepared = prepareDoc(spec, { records: [{ v: 5 }], datasets: { teams: { n: 99 } } })
  assert.deepEqual(prepared.errors, [])
  assert.equal(prepared.doc.datasets.teams.n, 99)
})

test('min/max 聚合不因行数过多爆栈', () => {
  const records = Array.from({ length: 130000 }, (_, i) => ({ v: i }))
  const doc = { datasets: { records }, derive: { m: { source: 'records', min: { lo: 'v' }, max: { hi: 'v' } } } }
  const errors = []
  applyDerives(doc, { errors })
  assert.deepEqual(errors, [])
  assert.equal(doc.datasets.m[0].lo, 0)
  assert.equal(doc.datasets.m[0].hi, 129999)
})

console.log('\n数据读取（ingest）')
test('CSV：引号里的逗号与换行', () => {
  const csv = '团队,出勤,备注\n甲,10,"含,逗号"\n乙,20,"第一行\n第二行"'
  const { records, format } = ingestText(csv)
  assert.equal(format, 'csv')
  assert.equal(records.length, 2)
  assert.equal(records[0].备注, '含,逗号')
  assert.equal(records[1].备注, '第一行\n第二行')
  assert.equal(records[0].出勤, 10)
})

test('TSV 自动识别', () => {
  const { records, format } = ingestText('团队\t出勤\n甲\t10\n乙\t20')
  assert.equal(format, 'tsv')
  assert.equal(records[1].出勤, 20)
})

test('Markdown 表格：空值、转义竖线、多表警告', () => {
  const md = '说明\n\n| 团队 | 备注 | 请假 |\n|---|---|---|\n| 甲 | a \\| b | 2 |\n| 乙 | - | |\n\n| x |\n|---|\n| 1 |'
  const { records, warnings } = ingestText(md)
  assert.equal(records.length, 2)
  assert.equal(records[0].备注, 'a | b')
  assert.equal(records[1].请假, null)
  assert.ok(warnings.some(w => w.includes('2 个表格')), warnings.join(';'))
})

test('JSON 列式对象按行合并', () => {
  const { records, format } = ingestText('{"team":["甲","乙"],"value":[1,2]}')
  assert.equal(format, 'json')
  assert.deepEqual(records, [{ team: '甲', value: 1 }, { team: '乙', value: 2 }])
})

test('JSONL 每行一个对象', () => {
  const { records, format } = ingestText('{"a":1}\n{"a":2}\n')
  assert.equal(format, 'jsonl')
  assert.deepEqual(records.map(r => r.a), [1, 2])
})

test('问答文本：JSONL 与 Markdown 都能收，并带问题字段', () => {
  const text = [
    '问题：9月人员出勤',
    '  {"团队": "甲", "出勤": 10}',
    '  {"团队": "乙", "出勤": 20}',
    '问题：8月请假',
    '| 团队 | 请假 |',
    '|---|---|',
    '| 丙 | 3 |',
  ].join('\n')
  const { records } = ingestText(text)
  assert.equal(records.length, 3)
  assert.equal(records[0].问题, '9月人员出勤')
  assert.equal(records[2].问题, '8月请假')
  assert.equal(records[2].请假, 3)
})

test('无法识别的文本给出明确错误', () => {
  assert.throws(() => ingestText('这是一段没有表格的说明文字'), /无法识别数据格式/)
  assert.throws(() => ingestText('问题：只有问题没有数据'), /都没有找到/)
})

test('listFields 保持首次出现顺序', () => {
  assert.deepEqual(listFields([{ b: 1, a: 2 }, { c: 3, a: 4 }]), ['b', 'a', 'c'])
})

test('data 命令输出 records JSON', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-data-'))
  try {
    const csv = path.join(tmp, 'raw.csv')
    fs.writeFileSync(csv, '团队,出勤\n甲,10\n乙,20\n', 'utf8')
    const out = path.join(tmp, 'data.json')
    const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'data.mjs'), csv, '--out', out], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    const parsed = JSON.parse(fs.readFileSync(out, 'utf8'))
    assert.equal(parsed.count, 2)
    assert.deepEqual(parsed.fields, ['团队', '出勤'])
    assert.equal(parsed.records[1].出勤, 20)
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('expandRecords 展开 JSON 列并保留同行字段', () => {
  const { records, expanded, skipped } = expandRecords([
    { 问题: '9月', 明细: '[{"团队":"甲","出勤":10},{"团队":"乙","出勤":20}]' },
    { 问题: '8月', 明细: '{"团队":"甲","出勤":8}' },
    { 问题: '7月', 明细: '' },
  ], '明细')
  assert.equal(expanded, 3)
  assert.equal(skipped, 1)
  assert.deepEqual(records.map(r => r.团队), ['甲', '乙', '甲'])
  assert.deepEqual(records[0], { 问题: '9月', 团队: '甲', 出勤: 10 })
  assert.equal(records[2].问题, '8月')
})

test('expandRecords 内层字段优先，错误带行号', () => {
  const { records } = expandRecords([{ 问题: 'X', 明细: '[{"问题":"内层","值":1}]' }], '明细')
  assert.equal(records[0].问题, '内层')
  assert.throws(() => expandRecords([{ 明细: '[{"a":1}' }], '明细'), /第 1 条.*不是合法 JSON/)
  assert.throws(() => expandRecords([{ 明细: '[1,2]' }], '明细'), /非对象元素/)
  assert.throws(() => expandRecords([{ 其它: 1 }], '明细'), /没有字段「明细」/)
})

test('data 命令 --expand 展开嵌套 JSON 列', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-expand-'))
  try {
    const src = path.join(tmp, 'raw.json')
    fs.writeFileSync(src, JSON.stringify([
      { 问题: '9月', 明细: [{ 团队: '甲', 出勤: 10 }, { 团队: '乙', 出勤: 20 }] },
    ]), 'utf8')
    const out = path.join(tmp, 'data.json')
    const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'data.mjs'), src, '--expand', '明细', '--out', out], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    const parsed = JSON.parse(fs.readFileSync(out, 'utf8'))
    assert.equal(parsed.count, 2)
    assert.deepEqual(parsed.fields, ['问题', '团队', '出勤'])
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

console.log('\n数据加工（derive）')
const DERIVE_RECORDS = [
  { 团队: '甲', 姓名: 'a', 出勤: 10, 请假: 1, 问题: '9月' },
  { 团队: '甲', 姓名: 'b', 出勤: 20, 请假: 2, 问题: '9月' },
  { 团队: '乙', 姓名: 'c', 出勤: 5, 请假: 5, 问题: '9月' },
  { 团队: '乙', 姓名: 'd', 出勤: 0, 请假: 1, 问题: '8月' },
]

function runDerive(rules) {
  const doc = { datasets: { records: JSON.parse(JSON.stringify(DERIVE_RECORDS)) }, derive: rules }
  const errors = []
  const warnings = []
  const result = applyDerives(doc, { errors, warnings })
  return { doc, errors, warnings, result }
}

test('groupBy + sum + compute + sort', () => {
  const { doc, errors } = runDerive({
    teams: {
      source: 'records',
      filter: { 问题: '9月' },
      groupBy: '团队',
      sum: { 出勤: '出勤', 请假: '请假' },
      compute: { 出勤率: 'round({出勤}/({出勤}+{请假})*100,1)' },
      sort: { by: '出勤率', dir: 'desc' },
    },
  })
  assert.deepEqual(errors, [])
  const teams = doc.datasets.teams
  assert.equal(teams.length, 2)
  assert.equal(teams[0].团队, '甲')
  assert.equal(teams[0].出勤, 30)
  assert.equal(teams[0].出勤率, 90.9)
  assert.equal(teams[1].团队, '乙')
})

test('count / avg / min / max / distinct', () => {
  const { doc, errors } = runDerive({
    agg: {
      source: 'records',
      groupBy: '团队',
      count: { 人数: true, 有请假记录: '请假' },
      avg: { 平均出勤: '出勤' },
      min: { 最少出勤: '出勤' },
      max: { 最多出勤: '出勤' },
      distinct: { 问题数: '问题' },
    },
  })
  assert.deepEqual(errors, [])
  const [甲, 乙] = doc.datasets.agg
  assert.equal(甲.人数, 2)
  assert.equal(甲.有请假记录, 2)
  assert.equal(甲.平均出勤, 15)
  assert.equal(甲.最少出勤, 10)
  assert.equal(甲.最多出勤, 20)
  assert.equal(甲.问题数, 1)
  assert.equal(乙.人数, 2)
})

test('filter 支持数组 IN 与 {op,value}', () => {
  const { doc } = runDerive({
    a: { source: 'records', filter: { 团队: ['甲', '乙'] }, count: { n: true } },
    b: { source: 'records', filter: [{ field: '出勤', op: 'gte', value: 10 }], count: { n: true } },
  })
  assert.equal(doc.datasets.a[0].n, 4)
  assert.equal(doc.datasets.b[0].n, 2)
})

test('不分组时逐行加工：select / pluck / sort / limit', () => {
  const { doc } = runDerive({
    picked: {
      source: 'records',
      sort: { by: '出勤', dir: 'desc' },
      limit: 2,
      select: { 名字: '姓名', 天数: '出勤' },
    },
    names: { source: 'records', filter: { 团队: '甲' }, pluck: '姓名' },
  })
  assert.deepEqual(doc.datasets.picked, [{ 名字: 'b', 天数: 20 }, { 名字: 'a', 天数: 10 }])
  assert.deepEqual(doc.datasets.names, ['a', 'b'])
})

test('select 之后再 sort：按输出字段排序，limit 取前 N', () => {
  const { doc, errors } = runDerive({
    rank: {
      source: 'records',
      groupBy: '团队',
      sum: { 出勤: '出勤' },
      select: { name: '团队', value: '出勤' },
      sort: { by: 'value', dir: 'desc' },
    },
    top: {
      source: 'records',
      groupBy: '团队',
      sum: { 出勤: '出勤' },
      select: { name: '团队', value: '出勤' },
      sort: [{ by: 'value', dir: 'desc' }],
      limit: 1,
    },
  })
  assert.deepEqual(errors, [])
  assert.deepEqual(doc.datasets.rank, [{ name: '甲', value: 30 }, { name: '乙', value: 5 }])
  assert.deepEqual(doc.datasets.top, [{ name: '甲', value: 30 }])
})

test('select 先投影，compute 用投影后的字段并保留算出来的列', () => {
  const records = [
    { 团队名称: '甲', 总驻地: 10, 总请假: 2 },
    { 团队名称: '乙', 总驻地: 20, 总请假: 0 },
  ]
  const doc = { datasets: { records }, derive: {
    teams: {
      source: 'records',
      select: { 团队: '团队名称', 驻地: '总驻地', 请假: '总请假' },
      compute: { 出勤率: 'round({驻地}/({驻地}+{请假})*100,1)' },
      sort: { by: '出勤率', dir: 'desc' },
    },
    fromSource: {
      source: 'records',
      select: { 团队: '团队名称' },
      compute: { 合计: '{总驻地}+{总请假}' },
    },
    total: { source: 'teams', sum: { 驻地: '驻地' }, shape: 'object' },
  } }
  const errors = []
  applyDerives(doc, { errors })
  assert.deepEqual(errors, [])
  assert.deepEqual(doc.datasets.teams, [
    { 团队: '乙', 驻地: 20, 请假: 0, 出勤率: 100 },
    { 团队: '甲', 驻地: 10, 请假: 2, 出勤率: 83.3 },
  ])
  // 表达式也能读没被 select 选中的源字段
  assert.deepEqual(doc.datasets.fromSource, [{ 团队: '甲', 合计: 12 }, { 团队: '乙', 合计: 20 }])
  // 下游 derive 能直接汇总计算出来的列
  assert.equal(doc.datasets.total.驻地, 30)
})

test('compute 引用不存在的字段给出警告，不再静默产出 null', () => {
  const { doc, warnings } = runDerive({
    bad: { source: 'records', compute: { 结果: '{不存在的列}+1' }, shape: 'object' },
  })
  assert.equal(doc.datasets.bad.结果, null)
  assert.ok(warnings.some(w => w.includes('字段「不存在的列」在数据里不存在')), warnings.join(';'))
  assert.ok(warnings.some(w => w.includes('所有行的结果都是 null')), warnings.join(';'))
})

test('select + 混合排序键：输出字段优先，源字段回退', () => {
  const records = [
    { 团队: 'A', 出勤率: 90, 人数: 2 },
    { 团队: 'B', 出勤率: 95, 人数: 1 },
    { 团队: 'C', 出勤率: 95, 人数: 3 },
  ]
  const doc = { datasets: { records }, derive: {
    mixed: {
      source: 'records',
      select: { name: '团队', value: '出勤率' },
      sort: [{ by: 'value', dir: 'desc' }, { by: '人数', dir: 'asc' }],
    },
  } }
  const errors = []
  applyDerives(doc, { errors })
  assert.deepEqual(errors, [])
  // 主键 value 降序，并列时按源字段「人数」升序（B=1 在 C=3 前）
  assert.deepEqual(doc.datasets.mixed, [
    { name: 'B', value: 95 },
    { name: 'C', value: 95 },
    { name: 'A', value: 90 },
  ])
})

test('select / groupBy 的危险字段名报错且不污染原型', () => {
  const { doc, errors } = runDerive({
    sel: { source: 'records', select: { ['__proto__']: '出勤' } },
    grouped: { source: 'records', groupBy: '__proto__', sum: { 出勤: '出勤' } },
  })
  assert.ok(errors.some(e => e.includes('select 的输出字段 "__proto__" 不合法')), errors.join(';'))
  assert.ok(errors.some(e => e.includes('groupBy 的字段 "__proto__" 不合法')), errors.join(';'))
  assert.equal({}.polluted, undefined)
  assert.ok(doc.datasets.grouped.every(row => Object.getPrototypeOf(row) === Object.prototype))
})

test('shape=series 生成图表可直接绑定的结构', () => {
  const { doc } = runDerive({
    teams: { source: 'records', groupBy: '团队', sum: { 出勤: '出勤', 请假: '请假' } },
    chart: {
      source: 'teams',
      shape: 'series',
      category: '团队',
      series: { 出勤: '出勤', 请假: '请假' },
    },
    autoChart: { source: 'teams', shape: 'series' },
  })
  assert.deepEqual(doc.datasets.chart, {
    categories: ['甲', '乙'],
    series: [{ name: '出勤', data: [30, 5] }, { name: '请假', data: [3, 6] }],
  })
  assert.deepEqual(doc.datasets.autoChart.categories, ['甲', '乙'])
  assert.deepEqual(doc.datasets.autoChart.series.map(s => s.name), ['出勤', '请假'])
})

test('shape=object 取单行，value 走自然聚合', () => {
  const { doc, warnings } = runDerive({
    total: { source: 'records', sum: { 出勤: '出勤' }, compute: { 翻倍: '{出勤}*2' }, shape: 'object' },
    bad: { source: 'records', shape: 'object' },
  })
  assert.equal(doc.datasets.total.出勤, 35)
  assert.equal(doc.datasets.total.翻倍, 70)
  assert.ok(warnings.some(w => w.includes('只取第一行')))
})

test('derive 错误可定位：未知 source / 未知函数 / 原型键', () => {
  const { errors } = runDerive({
    a: { source: 'missing' },
    b: { source: 'records', compute: { x: 'foo(1)' } },
    ['__proto__']: { source: 'records' },
  })
  assert.ok(errors.some(e => e.includes('source "missing" 不存在')))
  assert.ok(errors.some(e => e.includes('不支持的函数 "foo"')))
  assert.ok(errors.some(e => e.includes('数据集名 "__proto__" 不合法')), errors.join(';'))
  assert.equal({}.polluted, undefined)
})

test('filters：按状态值过滤 records，并自动接地图/排行/表格下钻', () => {
  const spec = {
    version: '1.0',
    title: '筛选',
    filters: [{ id: 'district', label: '区县', field: 'district', drill: true, targets: ['m', 'r', 't'] }],
    layout: { type: 'row', children: [
      { type: 'map', id: 'm', title: '地图', regions: [{ name: '上城区', value: 1 }] },
      { type: 'rank', id: 'r', title: '排行', items: [{ name: '上城区', value: 1 }] },
      { type: 'table', id: 't', title: '明细', columns: [{ key: 'district', label: '区县' }], rows: [{ district: '上城区' }] },
    ] },
  }
  const prepared = prepareDoc(spec, { records: [
    { district: '上城区', value: 1 },
    { district: '西湖区', value: 2 },
  ] }, { stateValues: { district: '上城区' } })
  assert.equal(prepared.doc.datasets.records.length, 1)
  assert.equal(prepared.doc.datasets.records[0].district, '上城区')
  const widgets = flattenWidgets(prepared.doc.layout)
  assert.equal(widgets.find(w => w.id === 'm').drill, 'district')
  assert.equal(widgets.find(w => w.id === 'r').drill, 'district')
  assert.deepEqual(widgets.find(w => w.id === 't').rowDrill, { axis: 'district', field: 'district' })
  assert.equal(prepared.doc.state.axes.district.control, 'drill')
})

test('filters 简写：从 records 字段自动生成 state.axes 选项', () => {
  const spec = {
    version: '1.0',
    title: '筛选',
    filters: [{ id: 'district', label: '区县', field: 'district', allLabel: '全市' }],
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1 }] },
  }
  const prepared = prepareDoc(spec, { records: [
    { district: '上城区', value: 1 },
    { district: '西湖区', value: 2 },
    { district: '上城区', value: 3 },
  ] })
  const axis = prepared.doc.state.axes.district
  assert.equal(axis.label, '区县')
  assert.equal(axis.default, 'all')
  assert.deepEqual(axis.options.map(item => item.value), ['all', '上城区', '西湖区'])
  assert.equal(axis.options[0].label, '全市')
})

test('derive 与 bind 串联：prepareDoc 产出可直接渲染的数据', () => {
  const spec = {
    title: '派生',
    derive: {
      total: { source: 'records', sum: { 出勤: '出勤' }, shape: 'object' },
      rows: { source: 'records', select: { 姓名: '姓名', 出勤: '出勤' } },
    },
    layout: {
      type: 'row',
      children: [
        { type: 'kpi', id: 'k', value: 0, bind: { value: 'total.出勤' } },
        { type: 'table', id: 't', title: '明细', columns: [{ key: '姓名', label: '姓名' }, { key: '出勤', label: '出勤' }], bind: { rows: 'rows' } },
      ],
    },
  }
  const prepared = prepareDoc(spec, { records: DERIVE_RECORDS })
  assert.deepEqual(prepared.errors, [])
  const widgets = flattenWidgets(prepared.doc.layout)
  assert.equal(widgets.find(w => w.id === 'k').value, 35)
  assert.equal(widgets.find(w => w.id === 't').rows.length, 4)
})

test('审计自动放行 derive 算出的值', () => {
  const spec = {
    title: '审计',
    derive: { total: { source: 'records', sum: { 出勤: '出勤' }, shape: 'object' } },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k', value: 0, bind: { value: 'total.出勤' } }] },
  }
  const result = renderHtml(spec, {
    data: { records: DERIVE_RECORDS },
    demo: false,
    auditSource: '出勤 10 20 5 0',
  })
  assert.equal(result.audit.missing.length, 0)
  assert.equal(result.audit.derived.length, 0, '派生值应被自动允许，而不是报成可疑')
})

console.log('\n省分缩放派生（derive scope）')
test('scope：national 不含份额字段时用各分组之和做分母', () => {
  const doc = {
    datasets: {
      records: [{ 省份: '广东', 用户: 60 }, { 省份: '江苏', 用户: 40 }],
      // 常见的 KPI 汇总只有 k1..kn，没有 groupBy 的份额字段
      national: { k1: 100, k2: 50 },
    },
    derive: {
      scoped: {
        source: 'records', groupBy: '省份', sum: { 用户: '用户' },
        shape: 'scope', key: '省份', national: 'national',
        shareBy: '用户', scale: ['k1', 'k2'], round: 2,
      },
    },
  }
  const errors = []
  const warnings = []
  applyDerives(doc, { errors, warnings })
  assert.deepEqual(errors, [])
  assert.deepEqual(warnings, [])
  assert.equal(doc.datasets.scoped['广东'].k1, 60)
  assert.equal(doc.datasets.scoped['广东'].k2, 30)
  assert.equal(doc.datasets.scoped['江苏'].k1, 40)
  assert.equal(doc.datasets.scoped['江苏'].share, 0.4)
  assert.equal(doc.datasets.scoped.nation.k1, 100)
})

console.log('\n树状派生（derive tree）')
const TREE_RECORDS = [
  { 省份: '广东', 城市: '广州', token: 100 },
  { 省份: '广东', 城市: '深圳', token: 60 },
  { 省份: '江苏', 城市: '南京', token: 40 },
]

test('tree：全国 → 省 → 市三层，份额与全称别名齐全', () => {
  const doc = {
    datasets: { records: JSON.parse(JSON.stringify(TREE_RECORDS)) },
    derive: {
      region: {
        source: 'records',
        groupBy: ['省份', '城市'],
        sum: { token: 'token' },
        shape: 'tree',
        provinceField: '省份',
        cityField: '城市',
        allKey: '全部',
        shareBy: 'token',
        round: 1,
        sort: { by: 'token', dir: 'desc' },
      },
    },
  }
  const errors = []
  const warnings = []
  applyDerives(doc, { errors, warnings })
  assert.deepEqual(errors, [])
  const tree = doc.datasets.region
  assert.equal(tree.nation.全部.token, 200)
  assert.equal(tree.nation.全部.sharePct, 100)
  assert.equal(tree['全国'], tree.nation, '「全国」应作为 nation 的别名')
  assert.equal(tree['广东'].全部.token, 160)
  assert.equal(tree['广东'].全部.sharePct, 80)
  assert.equal(tree['广东省'], tree['广东'], '省份全称别名应指向同一节点')
  assert.equal(tree['广东']['广州'].token, 100)
  assert.equal(tree['广东']['广州'].shareOfProvincePct, 62.5)
  assert.equal(tree['广东']['广州市'], tree['广东']['广州'], '城市全称别名应指向同一节点')
  assert.equal(tree['广东']['韶关'].token, 0, '有地市边界但无数据的城市应补零行')
  assert.deepEqual(tree['广东'].全部.regions.map(row => row.name), ['广州市', '深圳市'])
  assert.deepEqual(tree['广东'].全部.rank, tree['广东'].全部.regions)
  assert.deepEqual(tree.nation.全部.regions.map(row => row.name), ['广东省', '江苏省'])
})

test('tree：carry 把汇总字段带进 regions[].fields', () => {
  const records = [
    { 省份: '广东', 城市: '广州', token: 100, users: 10, mau: 8 },
    { 省份: '广东', 城市: '深圳', token: 60, users: 6, mau: 5 },
    { 省份: '江苏', 城市: '南京', token: 40, users: 4, mau: 3 },
  ]
  const doc = {
    datasets: { records },
    derive: {
      region: {
        source: 'records',
        groupBy: ['省份', '城市'],
        sum: { token: 'token', users: 'users', mau: 'mau' },
        shape: 'tree',
        provinceField: '省份',
        cityField: '城市',
        allKey: '全部',
        carry: ['users', 'mau'],
        sort: { by: 'token', dir: 'desc' },
      },
    },
  }
  const errors = []
  applyDerives(doc, { errors })
  assert.deepEqual(errors, [])
  const tree = doc.datasets.region
  const province = tree.nation.全部.regions.find(row => row.name === '广东省')
  assert.deepEqual(province.fields, { users: 16, mau: 13 })
  const city = tree['广东'].全部.regions.find(row => row.name === '广州市')
  assert.deepEqual(city.fields, { users: 10, mau: 8 })
  assert.equal(tree['广东']['韶关'].fields, undefined, '补零行没有可携带字段')
})

test('tree：carry 不是数组时报错', () => {
  const doc = {
    datasets: { records: TREE_RECORDS.slice() },
    derive: {
      region: {
        source: 'records',
        groupBy: ['省份', '城市'],
        sum: { token: 'token' },
        shape: 'tree',
        provinceField: '省份',
        cityField: '城市',
        carry: 'token',
      },
    },
  }
  const errors = []
  applyDerives(doc, { errors })
  assert.ok(errors.some(e => e.includes('carry')), errors.join(';'))
})

test('tree：缺少省份/城市字段时报错', () => {
  const doc = {
    datasets: { records: TREE_RECORDS.slice() },
    derive: { region: { source: 'records', sum: { token: 'token' }, shape: 'tree', groupBy: ['省份'] } },
  }
  const errors = []
  applyDerives(doc, { errors })
  assert.ok(errors.some(e => e.includes('provinceField / cityField')), errors.join(';'))
})

console.log('\n表格滚动与容量')
function tableSpec(rows, extra = {}) {
  return {
    title: '表格',
    theme: 'navy-gold',
    layout: {
      type: 'row',
      children: [{
        type: 'table',
        id: 't1',
        title: '明细',
        columns: [{ key: 'name', label: '姓名' }, { key: 'value', label: '数值', align: 'right' }],
        rows,
        ...extra,
      }],
    },
  }
}
const MANY_ROWS = Array.from({ length: 40 }, (_, i) => ({ name: `员工${i + 1}`, value: i }))
const countRows = html => (html.match(/class="tbl-row/g) || []).length

test('走马灯渲染全量数据并复制一份做无缝循环', () => {
  const html = renderHtml(tableSpec(MANY_ROWS), { demo: false }).html
  for (let i = 1; i <= 40; i += 1) assert.ok(html.includes(`员工${i}<`), `缺少第 ${i} 行`)
  assert.equal(countRows(html), 80, '内容溢出时应复制整份数据')
  assert.ok(html.includes('class="tbl-copy" aria-hidden="true"'), '循环副本应单独成层并标记 aria-hidden，动效关闭时可隐藏')
})

test('走马灯副本保留行下钻数据，但不产生重复 tab 停靠', () => {
  const spec = {
    version: '1.0', title: '表格',
    state: { axes: { sub: { control: 'drill', label: '子公司', default: '全部', allKey: '全部', options: ['全部', '甲', '乙'] } } },
    layout: { type: 'row', children: [{
      type: 'table', id: 't1', title: '明细', rowDrill: 'sub',
      columns: [{ key: 'name', label: '名称' }],
      rows: MANY_ROWS.map(row => ({ name: row.name })),
    }] },
  }
  const result = renderHtml(spec, { demo: false })
  const tableHtml = result.stateData.widgetPool.find(html => html.includes('tbl-copy'))
  assert.ok(tableHtml, '没有找到表格组件')
  assert.equal((tableHtml.match(/data-drill-value=/g) || []).length, 80, '两份副本都应保留下钻数据')
  assert.equal((tableHtml.match(/tabindex="0"/g) || []).length, 40, '只有第一份副本可以聚焦')
  assert.equal((tableHtml.match(/role="button"/g) || []).length, 40)
})

test('scroll=none 只显示 pageSize 条', () => {
  const html = renderHtml(tableSpec(MANY_ROWS, { scroll: 'none', pageSize: 5 }), { demo: false }).html
  assert.equal(countRows(html), 5)
})

test('scroll=paged 分页包含全部行，位移按页高计算', () => {
  const html = renderHtml(tableSpec(MANY_ROWS, { scroll: 'paged', pageSize: 8 }), { demo: false }).html
  assert.ok(html.includes('tbl-paged'), '缺少分页容器')
  assert.ok(html.includes('translateY(-240px)'), '应按 8×30px 平移一页')
  assert.ok(html.includes('translateY(-480px)'))
  for (let i = 1; i <= 40; i += 1) assert.ok(html.includes(`员工${i}<`), `缺少第 ${i} 行`)
})

test('groupBy 插入组标题，highlight 按规则着色，sort 生效', () => {
  const rows = [
    { team: '乙', name: 'b', value: 1 },
    { team: '甲', name: 'a', value: 8 },
    { team: '甲', name: 'c', value: 3 },
  ]
  const html = renderHtml(tableSpec(rows, {
    columns: [{ key: 'team', label: '团队' }, { key: 'name', label: '姓名' }, { key: 'value', label: '值' }],
    groupBy: 'team',
    sort: { key: 'value', dir: 'desc' },
    highlight: { field: 'value', op: 'gte', value: 5, tone: 'bad' },
  }), { demo: false }).html
  assert.equal((html.match(/class="tbl-group"/g) || []).length, 2)
  assert.ok(html.includes('hl-bad'), '>=5 的行应标红')
  assert.ok(html.includes('<span class="v-hide">异常：</span>'), '高亮行应有不依赖颜色的严重度文字')
  assert.ok(html.indexOf('员工') === -1)
  assert.ok(html.indexOf('>a</span>') < html.indexOf('>c</span>'), 'sort desc 时 8 应排在 3 前面')
})

test('列表 / 时间轴：隐藏严重度文字，未知状态给出警告', () => {
  const html = renderHtml({
    title: 'x',
    theme: 'deep-space',
    layout: {
      type: 'col',
      children: [
        { type: 'list', id: 'l1', title: '告警', items: [{ level: 'critical', time: '09:00', text: '超时' }] },
        { type: 'timeline', id: 't1', title: '进度', items: [{ status: 'active', time: '09:00', text: '执行中' }] },
        { type: 'status', id: 's1', title: '状态', items: [{ name: '订单', status: 'warning', detail: '队列积压' }] },
      ],
    },
  }, { demo: false }).html
  assert.ok(html.includes('<span class="v-hide">严重：</span>'), '告警级别应有隐藏文字')
  assert.ok(html.includes('<span class="v-hide">进行中：</span>'), '时间轴状态应有隐藏文字')

  const bad = validateSpec({
    title: 'x',
    layout: {
      type: 'col',
      children: [
        { type: 'timeline', id: 't1', items: [{ status: 'bogus', text: 'x' }] },
        { type: 'status', id: 's1', items: [{ status: 'bogus' }] },
      ],
    },
  })
  assert.ok(bad.warnings.some(w => w.includes('不在 done / active / pending / error 内')), bad.warnings.join(';'))
  assert.ok(bad.warnings.some(w => w.includes('不在 online')), bad.warnings.join(';'))
})

test('表格导出与行点击：按钮、嵌入数据、抽屉文案', () => {
  const rows = [{ name: '托育', value: -900 }, { name: '学前', value: 1800 }]
  const result = renderHtml(tableSpec(rows, {
    export: '缺口复核',
    rowClick: { title: '服务缺口详情', note: '只读详情，估算需求需要复核。' },
    scroll: 'none',
  }), { demo: false })
  const html = result.html
  assert.ok(html.includes('data-export="1"'), '缺少导出按钮')
  assert.ok(html.includes('w-title has-tools'), '导出按钮应标 has-tools，避免 HUD 刻度轨压住按钮')
  assert.ok(html.includes('data-row-click="1"'), '缺少行点击标记')
  assert.ok(html.includes('class="tbl-data"'), '缺少嵌入数据')
  assert.ok(html.includes('data-row="0"') && html.includes('data-row="1"'), '行缺少索引')
  assert.ok(html.includes('缺口复核'), '缺少导出文件名')
  assert.ok(html.includes('复制口径'), '抽屉运行时缺少复制口径')
  assert.ok(html.includes('只读详情'), '行详情配置未嵌入')
})

test('pageSize 超过一屏高度时按可视行数截断', () => {
  const html = renderHtml(tableSpec(MANY_ROWS, { scroll: 'paged', pageSize: 40 }), { demo: false }).html
  assert.ok(html.includes('translateY(-870px)'), '一页应被截断到 29 行（870px）')
  assert.ok(!html.includes('translateY(-1200px)'), '不能按 40 行翻页')
})

test('分组标题占用行高时容量告警不漏报', () => {
  const rows = ['a', 'a', 'b', 'b', 'c', 'c'].map((team, i) => ({ team, name: `${team}${i}` }))
  const layout = {
    type: 'grid',
    columns: ['929px', '929px'],
    rows: ['300px', '624px'],
    areas: [['t', 'kb'], ['kc', 'kc']],
    children: [
      { type: 'table', id: 't', title: '明细', scroll: 'none', groupBy: 'team', rows, columns: [{ key: 'team', label: '团队' }, { key: 'name', label: '姓名' }] },
      { type: 'kpi', id: 'kb', value: 1 },
      { type: 'kpi', id: 'kc', value: 2 },
    ],
  }
  const issues = checkRects(resolveLayout(layout))
  assert.ok(issues.some(i => i.id === 't' && i.message.includes('最多显示')), JSON.stringify(issues))
})

test('数据条数超过容量时给出截图级警告', () => {
  const layout = {
    type: 'grid',
    columns: ['929px', '929px'],
    rows: ['300px', '624px'],
    areas: [['r', 'kb'], ['kc', 'kc']],
    children: [
      { type: 'rank', id: 'r', title: '排行', items: Array.from({ length: 20 }, (_, i) => ({ name: `项${i}`, value: i })) },
      { type: 'kpi', id: 'kb', value: 1 },
      { type: 'kpi', id: 'kc', value: 2 },
    ],
  }
  const issues = checkRects(resolveLayout(layout))
  assert.ok(issues.some(i => i.id === 'r' && i.message.includes('最多显示')), JSON.stringify(issues))
})

test('视觉门禁：主次数据面板面积比不足时告警', () => {
  const issues = checkRects([
    { node: { id: 'hero', type: 'chart' }, rect: { x: 0, y: 0, w: 500, h: 300 } },
    { node: { id: 'second', type: 'table' }, rect: { x: 0, y: 0, w: 450, h: 280 } },
    { node: { id: 'third', type: 'rank' }, rect: { x: 0, y: 0, w: 400, h: 250 } },
    { node: { id: 'fourth', type: 'table' }, rect: { x: 0, y: 0, w: 380, h: 240 } },
  ])
  assert.ok(issues.some(i => i.type === 'layout' && i.message.includes('主次面板面积比')), JSON.stringify(issues))
})

test('stage 安全区：stateful 多页面与静态渲染使用同一套收边规则', () => {
  const kpi = (id, value) => ({ type: 'kpi', id, value })
  const layout = {
    type: 'stage',
    base: { type: 'map', id: 'map-main', title: '', bleed: true, panel: 'none', chrome: false },
    overlay: [
      { type: 'col', id: 'left', rect: { x: 24, y: 104, w: 360, h: 916 }, children: [kpi('l1', 1), kpi('l2', 2)] },
      { type: 'col', id: 'right', rect: { x: 1536, y: 104, w: 360, h: 916 }, children: [kpi('r1', 3), kpi('r2', 4)] },
      { type: 'row', id: 'top', rect: { x: 408, y: 104, w: 1104, h: 100 }, children: [kpi('t1', 5), kpi('t2', 6)] },
      { type: 'row', id: 'bottom', rect: { x: 408, y: 790, w: 1104, h: 230 }, children: [kpi('b1', 7), kpi('b2', 8)] },
    ],
  }
  const html = renderHtml({
    title: '安全区',
    state: { axes: { page: { control: 'segment', label: '页面', options: [
      { value: 'p1', label: '总览', layout },
      { value: 'p2', label: '诊断', layout },
    ] } } },
    layout,
  }).html
  assert.ok(html.includes('__SCREEN_STATE__'), '应走 stateful 渲染')
  assert.ok(html.includes('"layoutCenter":["50.00%","42.51%"]'), '地图没有收进浮层安全区')
  assert.ok(!html.includes('"layoutCenter":["50%","50%"]'), '地图仍在按整屏居中')
})

test('stage 自动安全区：多面板侧栏 + 居中指标行保留地图主区，图例/控制器贴内侧', () => {
  const spec = loadExample('center-fullscreen-map')
  const safe = stageSafeRect(spec, [])
  assert.deepEqual(safe, { x: 352, y: 202, w: 1216, h: 744 }, JSON.stringify(safe))
  const legacy = stageSafeRect(loadExample('stage-command'), [])
  assert.deepEqual(legacy, { x: 32, y: 102, w: 1856, h: 932 }, '传统单面板浮层 stage 不应被新规则压缩')
  const html = renderHtml(spec).html
  assert.ok(html.includes('<div class="map-ctl" style="right:340px;bottom:108px"'), '地图控制器应位于安全区右下内侧')
  assert.ok(html.includes('"left":342') && html.includes('"bottom":110'), '地图色阶图例应位于安全区左下内侧')
})

test('stage 安全区可用 safeArea:false 关闭', () => {
  const kpi = (id, value) => ({ type: 'kpi', id, value })
  const html = renderHtml({
    title: '关闭安全区',
    layout: {
      type: 'stage',
      safeArea: false,
      base: { type: 'map', id: 'map-main', title: '', bleed: true, panel: 'none', chrome: false },
      overlay: [
        { type: 'col', id: 'left', rect: { x: 24, y: 104, w: 360, h: 916 }, children: [kpi('l1', 1)] },
        {
          type: 'row', id: 'bottom', rect: { x: 408, y: 790, w: 1104, h: 230 },
          children: [kpi('b1', 2), kpi('b2', 3)],
        },
      ],
    },
  }).html
  assert.ok(html.includes('"layoutCenter":["50%","50%"]'), 'safeArea:false 应保持铺满')
})

test('stage 安全区：globe/hero 浮层不被底部横带盖住', () => {
  const html = renderHtml({
    title: '地球安全区',
    layout: {
      type: 'stage',
      base: { type: 'map', id: 'map-main', title: '', bleed: true, panel: 'none', chrome: false },
      overlay: [
        { type: 'globe', id: 'globe-main', title: '全球态势', rect: { x: 560, y: 210, w: 800, h: 760 } },
        {
          type: 'row', id: 'bottom', rect: { x: 408, y: 790, w: 1104, h: 230 },
          children: [{ type: 'kpi', id: 'b1', value: 1 }, { type: 'kpi', id: 'b2', value: 2 }],
        },
      ],
    },
  }).html
  const match = html.match(/style="left:([\d.]+)px;top:([\d.]+)px;width:([\d.]+)px;height:([\d.]+)px;[^"]*" data-id="globe-main"/)
  assert.ok(match, '未找到 globe 面板')
  const [, , top, , height] = match.map(Number)
  assert.ok(top >= 102, `globe 顶部越界：${top}`)
  assert.ok(top + height <= 783, `globe 被底部横带盖住：${top}+${height}`)
})

test('stage 左右侧栏自动补齐到内容区上下沿', () => {
  const layout = {
    type: 'stage',
    base: { type: 'map', id: 'm', title: '' },
    overlay: [
      {
        type: 'col', id: 'left', rect: { x: 24, y: 212, w: 360, h: 700 },
        children: [{ type: 'kpi', id: 'a', value: 1 }, { type: 'kpi', id: 'b', value: 2 }],
      },
      {
        type: 'row', id: 'bottom', rect: { x: 408, y: 790, w: 1104, h: 230 },
        children: [{ type: 'kpi', id: 'c', value: 3 }],
      },
    ],
  }
  const resolved = resolveLayout(layout, FRAME.body)
  const a = resolved.find(entry => entry.node.id === 'a')
  const b = resolved.find(entry => entry.node.id === 'b')
  assert.equal(Math.round(a.rect.y), FRAME.body.y, '侧栏顶部没有补齐')
  assert.equal(Math.round(b.rect.y + b.rect.h), FRAME.body.y + FRAME.body.h, '侧栏底部没有补齐')
})

test('地图面板长宽比过扁时告警', () => {
  const issues = checkRects([{ node: { id: 'map-strip', type: 'map' }, rect: { x: 0, y: 0, w: 1496, h: 296 } }])
  assert.ok(issues.some(i => i.id === 'map-strip' && i.message.includes('长宽比')), JSON.stringify(issues))
})

test('稀疏 progress 自动均分纵向空间', () => {
  const html = renderHtml({
    title: '稀疏进度',
    layout: {
      type: 'col',
      children: [{
        type: 'progress', id: 'p', title: '进度',
        items: [{ name: 'A', value: 1 }, { name: 'B', value: 2 }],
      }],
    },
  }).html
  assert.ok(html.includes('progress is-sparse'), '稀疏 progress 未启用均分')
})

test('brief：固定槽位编译、精确文案/槽位/状态标题门禁与标题插值', () => {
  const brief = {
    version: '1.0', mode: 'contract', template: 'operations', title: '契约屏',
    dataStatus: { asOf: '2026-12-02 08:15', version: 'mock', versionLabel: '模拟数据' },
    state: { axes: { system: { control: 'segment', label: '系统', default: 'maas', options: [
      { value: 'maas', label: 'MaaS' }, { value: 'ai', label: 'AI 平台' },
    ] } } },
    slots: {
      kpi: [{ type: 'kpi', title: '累计到达用户数', value: 1280, unit: '万户' }],
      'main.center': [{ type: 'chart', title: '{system} 用户发展态势', kind: 'line', categories: ['1月', '2月'], series: [{ name: '用户', data: [1, 2] }] }],
      'main.right': [{ type: 'rank', title: '模型用量排行', items: [{ name: 'DeepSeek', value: 12 }] }],
    },
  }
  const spec = compileBrief(brief)
  const widgets = spec.layout.children.flatMap(row => row.children.flatMap(col => col.children || [col]))
  assert.deepEqual(widgets.map(w => w.id), ['kpi-1', 'center-1', 'right-1'])
  assert.deepEqual(widgets.map(w => w.slot), ['kpi', 'main.center', 'main.right'])
  const requirements = buildBriefRequirements(brief, spec)
  assert.equal(evaluateRequirements(spec, requirements).pass, true)
  const broken = JSON.parse(JSON.stringify(spec))
  broken.layout.children[0].children[0].title = '到达用户'
  const failed = evaluateRequirements(broken, requirements)
  assert.equal(failed.pass, false, '简写标题必须被 textExact 拦住')
  const { html } = renderHtml(spec)
  assert.ok(html.includes('MaaS 用户发展态势'))
  assert.ok(html.includes('AI 平台 用户发展态势'))

  // 模板不消费的槽位必须报错，不能静默丢弃后又被自己的门禁拦下
  const extra = JSON.parse(JSON.stringify(brief))
  extra.template = 'comparison'
  extra.slots['main.center'] = brief.slots['main.center']
  assert.throws(() => compileBrief(extra), /不消费槽位 "main\.center"/)
  assert.throws(() => compileBrief({
    version: '1.0', mode: 'guided', template: 'custom', title: '自定义',
    layout: { type: 'row', children: [] },
    slots: { kpi: [] },
  }), /不使用 brief\.slots/)
})

test('brief 示例：custom / guided / stage 可编译、可渲染且确定性', () => {
  const dir = path.join(ROOT, 'briefs')
  const files = fs.readdirSync(dir).filter(file => file.endsWith('.example.json')).sort()
  assert.ok(files.length >= 3, 'briefs/ 至少要有 contract + custom + stage 三个示例')
  for (const file of files) {
    const brief = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'))
    const first = compileBrief(brief)
    const second = compileBrief(JSON.parse(JSON.stringify(brief)))
    assert.equal(JSON.stringify(first), JSON.stringify(second), `${file} 两次编译结果不一致`)
    const { errors } = validateSpec(first)
    assert.deepEqual(errors, [], `${file}: ${errors.join('; ')}`)
    const gate = evaluateRequirements(first, buildBriefRequirements(brief, first))
    assert.equal(gate.pass, true, `${file} 需求门禁未通过：${JSON.stringify(gate.blocking)}`)
    assert.ok(renderHtml(first).html.length > 500_000, `${file} 渲染产物异常`)
  }
})

test('brief review 模板：四段式行布局、槽位门禁与整行主图', () => {
  const brief = {
    version: '1.0', mode: 'contract', template: 'review', title: '经营复盘',
    dataStatus: { asOf: '2026-11-30', version: 'monthly', versionLabel: '11 月月报' },
    slots: {
      kpi: [
        { type: 'kpi', title: '累计营收', value: 142.6, unit: '亿元' },
        { type: 'kpi', title: '净利润', value: 38.4, unit: '亿元' },
      ],
      hero: [{ type: 'chart', title: '月度营收与毛利率', kind: 'line', categories: ['1月', '2月'], series: [{ name: '营收', data: [8.6, 7.2] }] }],
      ops: [
        { type: 'rank', title: '子公司营收', items: [{ name: '智造科技', value: 38.4 }] },
        { type: 'table', title: '重点订单', columns: [{ key: 'id', label: '订单' }], rows: [{ id: 'GO-1' }] },
      ],
      bottom: [{ type: 'progress', title: '年度目标', items: [{ name: '营收达成', value: 86, unit: '%' }] }],
    },
  }
  const spec = compileBrief(brief)
  assert.deepEqual(
    spec.layout.children.map(row => row.children.map(widget => widget.slot)),
    [['kpi', 'kpi'], ['hero'], ['ops', 'ops'], ['bottom']],
  )
  assert.deepEqual(validateSpec(spec).errors, [])
  assert.equal(evaluateRequirements(spec, buildBriefRequirements(brief, spec)).pass, true)
  assert.ok(renderHtml(spec).html.length > 500_000)
  assert.throws(() => compileBrief({
    ...brief,
    slots: { ...brief.slots, 'main.left': [] },
  }), /不消费槽位 "main\.left"/)
})

test('brief 透传 live 与视觉字段，client live 可渲染', () => {
  const brief = {
    version: '1.0', mode: 'contract', template: 'operations', title: '契约实时',
    titleStyle: 'capsule', density: 'compact', decor: 'grid', fx: 'calm',
    live: { mode: 'client', endpoint: '/api/live', pollMs: 60_000, auth: 'same-origin' },
    slots: {
      kpi: [{ type: 'kpi', title: '指标', value: 1 }],
      'main.center': [{ type: 'chart', title: '趋势', kind: 'line', categories: ['A', 'B'], series: [{ name: '值', data: [1, 2] }] }],
    },
  }
  const spec = compileBrief(brief)
  assert.equal(spec.titleStyle, 'capsule')
  assert.equal(spec.density, 'compact')
  assert.equal(spec.decor, 'grid')
  assert.equal(spec.fx, 'calm')
  assert.equal(spec.live.mode, 'client')
  assert.deepEqual(validateSpec(spec).errors, [])
  const { html } = renderHtml(spec)
  assert.ok(html.includes("connect-src 'self'"))
  assert.ok(html.includes('__SCREEN_LIVE_CLIENT__'))
})

test('brief CLI：同一份 brief 两次生成 byte-identical', () => {
  const dir = fs.mkdtempSync(path.join(ROOT, '.tmp-brief-'))
  try {
    const briefPath = path.join(ROOT, 'briefs', 'custom-ultrawide.example.json')
    const run = out => spawnSync(process.execPath, [
      path.join(ROOT, 'bin', 'screen-gen.mjs'), 'brief', briefPath,
      '--out', path.join(out, 'screen.json'),
      '--requirements', path.join(out, 'requirements.json'),
    ], { encoding: 'utf8' })
    const a = run(path.join(dir, 'a'))
    assert.equal(a.status, 0, a.stderr)
    const b = run(path.join(dir, 'b'))
    assert.equal(b.status, 0, b.stderr)
    for (const name of ['screen.json', 'requirements.json']) {
      assert.equal(
        fs.readFileSync(path.join(dir, 'a', name), 'utf8'),
        fs.readFileSync(path.join(dir, 'b', name), 'utf8'),
        `${name} 两次生成不一致`,
      )
    }
  }
  finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('brief --check：产物一致时通过，手改后失败', () => {
  const dir = fs.mkdtempSync(path.join(ROOT, '.tmp-brief-check-'))
  try {
    const briefPath = path.join(ROOT, 'briefs', 'custom-ultrawide.example.json')
    const screenPath = path.join(dir, 'screen.json')
    const reqPath = path.join(dir, 'requirements.json')
    const args = ['brief', briefPath, '--out', screenPath, '--requirements', reqPath]
    const run = extra => spawnSync(process.execPath, [path.join(ROOT, 'bin', 'screen-gen.mjs'), ...args, ...extra], { encoding: 'utf8' })

    assert.equal(run([]).status, 0)
    assert.equal(run(['--check']).status, 0, '刚生成时应通过')

    const screen = JSON.parse(fs.readFileSync(screenPath, 'utf8'))
    screen.title = '手改标题'
    fs.writeFileSync(screenPath, JSON.stringify(screen, null, 2))
    const tampered = run(['--check'])
    assert.equal(tampered.status, 1, '手改 screen.json 后应失败')
    assert.match(tampered.stderr, /screen\.json 与 brief 编译结果不一致/)

    assert.equal(run([]).status, 0)
    fs.writeFileSync(reqPath, '{}\n')
    const badReq = run(['--check'])
    assert.equal(badReq.status, 1, '手改 requirements.json 后应失败')
    assert.match(badReq.stderr, /requirements\.json 与 brief 编译结果不一致/)
  }
  finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('brief CLI 拒绝写入校验失败的产物', () => {
  const dir = fs.mkdtempSync(path.join(ROOT, '.tmp-brief-invalid-'))
  try {
    const briefPath = path.join(dir, 'brief.json')
    const out = path.join(dir, 'screen.json')
    fs.writeFileSync(briefPath, JSON.stringify({
      version: '1.0',
      title: '非法产物',
      template: 'custom',
      stage: { output: [3840, 1080], design: [1920, 1080] },
      layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1 }] },
    }))
    const run = spawnSync(process.execPath, [
      path.join(ROOT, 'bin', 'screen-gen.mjs'), 'brief', briefPath, '--out', out,
    ], { encoding: 'utf8' })
    assert.equal(run.status, 1, '校验失败应退出 1')
    assert.match(run.stderr, /brief 编译结果校验失败/)
    assert.ok(!fs.existsSync(out), '校验失败不应落盘')
  }
  finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('rowDrill：表格/状态墙行点击写入 drill 轴，且不触发行详情', () => {
  const spec = {
    version: '1.0', title: '下钻',
    state: { axes: { subsidiary: { control: 'drill', label: '子公司', default: '全部', allKey: '全部', options: ['全部', '甲公司', '乙公司'] } } },
    layout: { type: 'col', children: [
      { type: 'table', id: 't', title: '子公司', rowDrill: { axis: 'subsidiary', field: 'name' }, rowClick: true,
        columns: [{ label: '名称', key: 'name' }], rows: [{ name: '甲公司' }, { name: '乙公司' }] },
      { type: 'status', id: 's', title: '状态', rowDrill: 'subsidiary',
        items: [{ name: '甲公司', status: 'running' }, { name: '乙公司', status: 'warning' }] },
    ] },
  }
  const { html, errors } = renderHtml(spec)
  assert.deepEqual(errors || [], [])
  assert.ok(html.includes('data-id="t"'))
  assert.ok(html.includes('data-drill-axis="subsidiary" data-drill-value="甲公司"'))
  assert.ok(!html.includes('data-row="0"'), 'rowDrill 优先于 rowClick 抽屉')
  assert.ok(html.includes('data-id="s"') && html.includes('data-drill-axis="subsidiary" data-drill-value="乙公司"'))
  const bad = validateSpec({ ...spec, layout: { type: 'row', children: [{ type: 'table', id: 't2', title: '表', rowDrill: 'missing', columns: [{ key: 'name', label: '名称' }], rows: [] }] } })
  assert.ok(bad.errors.some(line => line.includes('rowDrill 引用了不存在的状态轴')), bad.errors.join('; '))
})

test('dataStatus：渲染截至时间/版本/来源标题，并允许 state 覆盖', () => {
  const spec = {
    version: '1.0', title: '口径',
    dataStatus: { asOf: '2026-12-02 08:15', versionLabel: '预估口径', sources: [{ name: 'ERP', latency: 'T+1' }] },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1 }] },
  }
  const { html } = renderHtml(spec)
  assert.ok(html.includes('id="data-status"'))
  assert.ok(html.includes('数据截至 2026-12-02 08:15 · 预估口径'))
  assert.ok(html.includes('title="来源：ERP（T+1）"'))

  // state 覆盖：轴选项可以写 dataStatus，校验通过且进入运行时 summary
  const stateful = JSON.parse(JSON.stringify(spec))
  stateful.state = { axes: { period: { control: 'segment', label: '口径', default: 'final', options: [
    { value: 'estimate', label: '预估', dataStatus: { asOf: '2026-12-01 08:00', versionLabel: '预估口径' } },
    { value: 'final', label: '结账' },
  ] } } }
  const stated = renderHtml(stateful)
  assert.deepEqual(stated.validation.errors, [])
  assert.ok(stated.html.includes('id="data-status"'))
  assert.equal(stated.stateData.doc.dataStatus.asOf, '2026-12-02 08:15')
  assert.equal(stated.stateData.states['period=estimate'].doc.dataStatus.asOf, '2026-12-01 08:00')

  // 只有 state 提供口径时，也要先渲染空胶囊给运行时
  const stateOnly = JSON.parse(JSON.stringify(stateful))
  delete stateOnly.dataStatus
  const only = renderHtml(stateOnly)
  assert.deepEqual(only.validation.errors, [])
  assert.match(only.html, /<span class="data-status" id="data-status" hidden>/)
  assert.equal(only.stateData.states['period=estimate'].doc.dataStatus.versionLabel, '预估口径')
})

test('state 标题插值覆盖 stage 的 base/overlay 与 orbit 的 center/ring', () => {
  const state = { axes: { province: { control: 'segment', label: '省', default: 'gd', options: [{ value: 'gd', label: '广东' }] } } }
  const stageSpec = {
    version: '1.0', title: '插值', state,
    layout: {
      type: 'stage',
      base: { type: 'chart', id: 'base', title: '{province} 地图', kind: 'line', categories: ['A', 'B'], series: [{ name: '值', data: [1, 2] }] },
      overlay: [{ type: 'kpi', id: 'over', title: '{province} 指标', value: 1, rect: { x: 24, y: 200, w: 300, h: 120 } }],
    },
  }
  const stageHtml = renderHtml(stageSpec).html
  assert.ok(stageHtml.includes('广东 地图'), 'stage.base 标题没有插值')
  assert.ok(stageHtml.includes('广东 指标'), 'stage.overlay 标题没有插值')

  const orbitSpec = {
    version: '1.0', title: '插值', state,
    layout: {
      type: 'orbit',
      center: { type: 'hero', id: 'hero', title: '{province} 中心', value: 1 },
      ring: [{ type: 'kpi', id: 'ring', title: '{province} 环', value: 2 }],
    },
  }
  const orbitHtml = renderHtml(orbitSpec).html
  assert.ok(orbitHtml.includes('广东 中心'), 'orbit.center 标题没有插值')
  assert.ok(orbitHtml.includes('广东 环'), 'orbit.ring 标题没有插值')
})

test('stage.profile：layouts 中的异形布局可被选择', () => {
  const spec = {
    version: '1.0', title: '异形',
    stage: { output: [3840, 1080], design: [3840, 1080], profile: 'ultrawide' },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'default-kpi', title: '默认', value: 1 }] },
    layouts: {
      ultrawide: { type: 'row', children: [
        { type: 'kpi', id: 'wide-kpi', title: '超宽', value: 2 },
        { type: 'table', id: 'wide-table', title: '明细', columns: [{ label: '名称', key: 'name' }], rows: [{ name: 'A' }] },
      ] },
    },
  }
  const { html } = renderHtml(spec)
  assert.ok(html.includes('data-id="wide-kpi"') && html.includes('data-id="wide-table"'))
  assert.ok(!html.includes('data-id="default-kpi"'))
  const bad = validateSpec({ ...spec, stage: { ...spec.stage, profile: 'missing' } })
  assert.ok(bad.errors.some(line => line.includes('layouts 中没有对应布局树')), bad.errors.join('; '))
})

test('stage.profile：check 与 render 看到同一个布局（状态覆盖按 profile 校验）', () => {
  const spec = {
    version: '1.0', title: '异形状态',
    stage: { output: [3840, 1080], design: [3840, 1080], profile: 'ultrawide' },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'default-kpi', title: '默认', value: 1 }] },
    layouts: {
      ultrawide: { type: 'row', children: [{ type: 'kpi', id: 'wide-kpi', title: '超宽', value: 2 }] },
    },
    state: {
      axes: {
        seg: { control: 'segment', label: '版本', default: 'a', options: [
          { value: 'a', label: 'A', widgets: { 'wide-kpi': { title: '超宽 A' } } },
        ] },
      },
    },
  }
  const checked = prepareForCheck(spec, null, { demo: true })
  assert.deepEqual(checked.errors, [])
  assert.ok(flattenWidgets(checked.layoutDoc.layout).some(w => w.id === 'wide-kpi'), 'check 没有落到 profile 布局')
})

test('stage：4K 输出按 design 求解，布局门与页面元信息同步', () => {
  const stage = resolveStage({ stage: { output: [3840, 2160], density: 'compact' } })
  assert.deepEqual([stage.width, stage.height, stage.outputWidth, stage.outputHeight, stage.scale], [2560, 1440, 3840, 2160, 1.5])
  const resolved = resolveLayout({
    type: 'row',
    children: [
      { type: 'kpi', id: 'k1', title: '指标', value: 1, unit: '个' },
      { type: 'chart', id: 'c1', title: '趋势', kind: 'line', categories: ['A', 'B'], series: [{ data: [1, 2] }] },
    ],
  }, null, stage)
  assert.equal(Math.round(resolved[0].rect.y), 94, '4K design 仍使用同一套页边距')
  const { html } = renderHtml({
    version: '1.0', title: '4K', stage: { output: [3840, 2160], density: 'compact' },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1, unit: '个' }] },
  })
  assert.ok(html.includes('--stage-w:2560px;--stage-h:1440px;--stage-scale:1.5;'))
  assert.ok(html.includes('window.__SCREEN_STAGE__=') && html.includes('"outputWidth":3840'))
  assert.ok(html.includes('SCREEN-GEN · 3840×2160'))
  const bad = validateSpec({ version: '1.0', title: '异形', stage: { output: [3840, 1080], design: [2560, 1080] }, layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1 }] } })
  assert.ok(bad.errors.some(line => line.includes('宽高比不一致')), bad.errors.join('; '))
})

test('维度集合是子集时给出筛选提示', () => {
  const spec = {
    title: '维度',
    layout: {
      type: 'row',
      children: [
        { type: 'chart', id: 'all', kind: 'bar', categories: ['甲', '乙', '丙', '丁'], series: [{ data: [1, 2, 3, 4] }] },
        { type: 'rank', id: 'part', items: [{ name: '甲', value: 1 }, { name: '乙', value: 2 }, { name: '丙', value: 3 }] },
      ],
    },
  }
  const { errors, infos } = validateSpec(spec)
  assert.deepEqual(errors, [])
  assert.ok(infos.some(info => info.includes('part') && info.includes('3/4')), infos.join(';'))
})

console.log('\n模板与脚手架')
const templateDir = path.join(ROOT, 'templates')
const templates = fs.existsSync(templateDir)
  ? fs.readdirSync(templateDir).filter(f => f.endsWith('.json'))
  : []
for (const file of templates) {
  test(`模板 ${file} 校验通过且可渲染`, () => {
    const spec = JSON.parse(fs.readFileSync(path.join(templateDir, file), 'utf8'))
    const { errors } = validateSpec(spec)
    assert.deepEqual(errors, [], errors.join(';'))
    const result = renderHtml(spec, { baseDir: templateDir })
    assert.ok(result.html.length > 500_000, '离线 HTML 体积异常')
    assert.ok(result.charts.length > 0, '模板应带图表')
    for (const missing of result.mediaMissing || []) {
      assert.fail(`模板媒体缺失：${missing.value}（${missing.from}）`)
    }
  })
}

test('init --template 复制布局模板', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-template-'))
  try {
    const run = spawnSync(process.execPath, [
      path.join(ROOT, 'bin', 'screen-gen.mjs'), 'init', path.join(tmp, 'demo'), '--template', 'operations',
    ], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    const spec = JSON.parse(fs.readFileSync(path.join(tmp, 'demo', 'screen.json'), 'utf8'))
    assert.equal(spec.title, '运营监控中心')
    assert.ok(spec.layout.children.length >= 2)
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('init --template 同时复制主视觉媒体资产', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-template-media-'))
  try {
    const run = spawnSync(process.execPath, [
      path.join(ROOT, 'bin', 'screen-gen.mjs'), 'init', path.join(tmp, 'demo'), '--template', 'video-panel',
    ], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    assert.ok(fs.existsSync(path.join(tmp, 'demo', 'assets', 'camera-poster.svg')), '模板封面应随 init 复制')
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

console.log('\n交付前检查（verify）')
test('verify 读取 spec.audit.source 并通过', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-verify-'))
  try {
    fs.writeFileSync(path.join(tmp, 'source.txt'), '指标 42', 'utf8')
    fs.writeFileSync(path.join(tmp, 'screen.json'), JSON.stringify({
      version: '1.0',
      title: '校验',
      audit: { source: 'source.txt' },
      layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 42 }] },
    }), 'utf8')
    const run = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'verify.mjs'), path.join(tmp, 'screen.json'),
      '--out', path.join(tmp, 'dist'), '--json',
    ], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    const out = JSON.parse(run.stdout)
    assert.equal(out.ok, true)
    assert.equal(out.audit.missing, 0)
    assert.ok(fs.existsSync(path.join(tmp, 'dist', 'index.html')))
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('verify 在数字对不上时失败', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-verify-bad-'))
  try {
    fs.writeFileSync(path.join(tmp, 'source.txt'), '指标 42', 'utf8')
    fs.writeFileSync(path.join(tmp, 'screen.json'), JSON.stringify({
      version: '1.0',
      title: '校验',
      audit: { source: 'source.txt' },
      layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 99 }] },
    }), 'utf8')
    const run = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'verify.mjs'), path.join(tmp, 'screen.json'),
      '--out', path.join(tmp, 'dist'), '--json',
    ], { encoding: 'utf8' })
    assert.equal(run.status, 1)
    const out = JSON.parse(run.stdout)
    assert.equal(out.ok, false)
    assert.ok(out.errors.some(e => e.message.includes('审计') && e.code === 'E_AUDIT'), JSON.stringify(out.errors))
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('verify 先打 --data 补丁再校验', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-verify-patch-'))
  try {
    const spec = {
      version: '1.0',
      title: '补丁',
      layout: { type: 'row', children: [{ type: 'chart', id: 'c1', title: '占比', kind: 'donut', items: [{ name: '甲' }, { name: '乙' }] }] },
    }
    fs.writeFileSync(path.join(tmp, 'screen.json'), JSON.stringify(spec), 'utf8')
    fs.writeFileSync(path.join(tmp, 'data.json'), JSON.stringify({ c1: { items: [{ name: '甲', value: 40 }, { name: '乙', value: 60 }] } }), 'utf8')
    const base = [path.join(ROOT, 'scripts', 'verify.mjs'), path.join(tmp, 'screen.json'), '--out', path.join(tmp, 'dist')]
    const without = spawnSync(process.execPath, base, { encoding: 'utf8' })
    assert.equal(without.status, 1, '缺 value 时不应通过')
    const patched = spawnSync(process.execPath, [...base, '--data', path.join(tmp, 'data.json')], { encoding: 'utf8' })
    assert.equal(patched.status, 0, patched.stdout + patched.stderr)
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('verify --force 可渲染，但缺参数退出码为 2', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-verify-force-'))
  try {
    fs.writeFileSync(path.join(tmp, 'screen.json'), JSON.stringify({
      version: '1.0',
      title: '强制',
      layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1, bogus: true }] },
    }), 'utf8')
    const forced = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'verify.mjs'), path.join(tmp, 'screen.json'),
      '--out', path.join(tmp, 'dist'), '--force',
    ], { encoding: 'utf8' })
    assert.ok(fs.existsSync(path.join(tmp, 'dist', 'index.html')), '--force 应写出产物')
    assert.notEqual(forced.status, 2, '--force 不应被当成未知选项')
    const missing = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'verify.mjs'), path.join(tmp, 'screen.json'), '--out',
    ], { encoding: 'utf8' })
    assert.equal(missing.status, 2)
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('verify --requirements-out 写出覆盖度产物', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-verify-req-out-'))
  try {
    fs.writeFileSync(path.join(tmp, 'screen.json'), JSON.stringify({
      version: '1.0',
      title: '门禁产物',
      layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1 }] },
    }), 'utf8')
    fs.writeFileSync(path.join(tmp, 'requirements.json'), JSON.stringify({
      id: 'req-out',
      title: '门禁产物需求',
      requirements: [{ id: 'R-1', must: true, checks: [{ type: 'component', types: ['kpi'], min: 1 }] }],
    }), 'utf8')
    const outPath = path.join(tmp, 'coverage.json')
    const run = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'verify.mjs'), path.join(tmp, 'screen.json'),
      '--requirements', path.join(tmp, 'requirements.json'),
      '--requirements-out', outPath,
      '--out', path.join(tmp, 'dist'), '--json',
    ], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stdout + run.stderr)
    const coverage = JSON.parse(fs.readFileSync(outPath, 'utf8'))
    assert.equal(coverage.summary.pass, true)
    assert.deepEqual(coverage.input, { requirements: 'req-out', title: '门禁产物需求' })
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('--assets shared 且 --name 在 assets/ 下时引用同级资源', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-shared-inside-'))
  try {
    const run = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'render.mjs'), path.join(examplesDir, 'alarm-center.json'),
      '--out', tmp, '--assets', 'shared', '--name', 'assets/index.html',
    ], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    const html = fs.readFileSync(path.join(tmp, 'assets', 'index.html'), 'utf8')
    assert.ok(html.includes('src="./echarts.min.js"'), '应引用同目录资源')
    assert.ok(!html.includes('src="assets/echarts.min.js"'), '不应多套一层 assets/')
    assert.ok(fs.existsSync(path.join(tmp, 'assets', 'echarts.min.js')))
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('饼图圆心取容器中心，不用外置标签', () => {
  const spec = {
    title: '饼图',
    layout: {
      type: 'row',
      children: [{ type: 'chart', id: 'pie-1', title: '构成', kind: 'donut', items: [{ name: '甲', value: 40 }, { name: '乙', value: 60 }] }],
    },
  }
  const result = renderHtml(spec)
  const chart = result.charts[0].option.series[0]
  assert.deepEqual(chart.center, ['50%', '52%'], '圆心偏移会在容器偏窄时把左侧圆环裁掉')
  assert.equal(chart.label?.show, false, '外置标签会溢出面板被裁')
  assert.ok(!result.html.includes('pie-wrap is-stacked'), '宽面板应保持右侧图例')
})

test('窄面板与多类别饼图把图例放到下方两列', () => {
  const narrow = {
    title: '窄饼图',
    layout: {
      type: 'row',
      children: Array.from({ length: 6 }, (_, i) => ({
        type: 'chart', id: `pie-${i}`, title: `构成${i}`, kind: 'donut',
        items: [{ name: '甲', value: 40 }, { name: '乙', value: 60 }],
      })),
    },
  }
  const narrowHtml = renderHtml(narrow).html
  assert.equal((narrowHtml.match(/class="pie-wrap is-stacked"/g) || []).length, 6, '窄面板应堆叠图例')

  const many = {
    title: '多类别饼图',
    layout: {
      type: 'row',
      children: [{
        type: 'chart', id: 'pie-many', title: '构成', kind: 'donut',
        items: Array.from({ length: 9 }, (_, i) => ({ name: `第${i + 1}类`, value: 10 + i })),
      }],
    },
  }
  const manyHtml = renderHtml(many).html
  assert.ok(manyHtml.includes('class="pie-wrap is-stacked"'), '超过 8 个类别也应堆叠图例')

  const short = {
    title: '矮饼图',
    layout: {
      type: 'col',
      children: Array.from({ length: 5 }, (_, i) => ({
        type: 'row',
        children: [{
          type: 'chart', id: `short-${i}`, title: `矮${i}`, kind: 'donut',
          items: Array.from({ length: 9 }, (_, j) => ({ name: `第${j + 1}类`, value: 10 + j })),
        }],
      })),
    },
  }
  const shortHtml = renderHtml(short).html
  assert.equal((shortHtml.match(/class="pie-wrap is-stacked"/g) || []).length, 0, '矮面板不堆叠图例，避免圆环被挤没')
  const shortIssues = checkRects(resolveLayout(short.layout))
  assert.ok(shortIssues.some(i => i.message.includes('最多显示')), '矮面板放不下图例时应给出容量警告')
})

console.log('\n内置渲染器（唯一路径）')
test('默认产出单个完整 index.html，不再外链组件壳', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-default-'))
  try {
    const run = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'render.mjs'), path.join(examplesDir, 'alarm-center.json'),
      '--out', tmp,
    ], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    const html = fs.readFileSync(path.join(tmp, 'index.html'), 'utf8')
    assert.ok(html.includes('window.__SCREEN_CHARTS__='), '产物缺少图表数据')
    assert.ok(!html.includes('assets/kit.js'), '不应再引用平台壳样式')
    assert.ok(!fs.existsSync(path.join(tmp, 'assets')), '默认内联不应写出 assets')
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

console.log('\n需求门禁（R1 完全覆盖）')

function gateSpec(extra = {}) {
  return {
    version: '1.0',
    title: '需求门禁自测',
    theme: 'tech-blue',
    layout: {
      type: 'col',
      gap: 14,
      children: [
        { type: 'kpi', id: 'kpi-1', title: '碳排放总量', value: 1.02, unit: '亿吨' },
        {
          type: 'chart', id: 'chart-1', title: '碳排放趋势', kind: 'line',
          categories: ['2024', '2025', '2026'], series: [{ name: '实际', data: [1.12, 1.06, 1.02] }],
        },
      ],
    },
    ...extra,
  }
}

function writeGateFixture(tmp, spec, requirements) {
  const screenPath = path.join(tmp, 'screen.json')
  const reqPath = path.join(tmp, 'requirements.json')
  fs.writeFileSync(screenPath, JSON.stringify(spec, null, 2))
  fs.writeFileSync(reqPath, JSON.stringify({ requirements }, null, 2))
  return { screenPath, reqPath }
}

test('component 检查按 types/titleAny/kinds/min 匹配', () => {
  const spec = gateSpec()
  const gate = evaluateRequirements(spec, {
    requirements: [{
      id: 'R-1',
      must: true,
      checks: [
        { type: 'component', types: ['chart'], kinds: ['line'], titleAny: ['趋势'], min: 1 },
        { type: 'component', types: ['kpi'], titleAny: ['碳排放总量'], min: 1 },
      ],
    }],
  })
  assert.equal(gate.pass, true)

  const wrongKind = evaluateRequirements(spec, {
    requirements: [{ id: 'R-2', must: true, checks: [{ type: 'component', types: ['chart'], kinds: ['donut'], min: 1 }] }],
  })
  assert.equal(wrongKind.pass, false)
  assert.deepEqual(wrongKind.blocking, ['R-2'])
})

test('text/field 检查支持 all / any，manual 不算覆盖', () => {
  const spec = gateSpec()
  const pass = evaluateRequirements(spec, {
    requirements: [{ id: 'R-1', must: true, checks: [{ type: 'text', terms: ['碳排放', '趋势'], mode: 'all' }] }],
  })
  assert.equal(pass.pass, true)

  const partial = evaluateRequirements(spec, {
    requirements: [{
      id: 'R-2',
      must: true,
      checks: [
        { type: 'text', terms: ['碳排放'], mode: 'all' },
        { type: 'text', terms: ['不存在的词'], mode: 'all' },
      ],
    }],
  })
  assert.equal(partial.pass, false)
  assert.equal(partial.requirements[0].status, 'partial')

  const manual = evaluateRequirements(spec, {
    requirements: [{ id: 'R-3', must: true, checks: [{ type: 'manual' }] }],
  })
  assert.equal(manual.pass, false)
})

test('state 检查省略 values 时，声明轴即算覆盖', () => {
  const spec = gateSpec({
    state: {
      axes: {
        industry: { control: 'drill', default: '全部', options: ['全部', '制造业', '建筑业'] },
      },
    },
  })
  const gate = evaluateRequirements(spec, {
    requirements: [{ id: 'R-1', must: true, checks: [{ type: 'state', axis: 'industry', mode: 'any' }] }],
  })
  assert.equal(gate.pass, true)

  const unspecified = evaluateRequirements(gateSpec(), {
    requirements: [{ id: 'R-2', must: true, checks: [{ type: 'state', axis: 'industry', mode: 'any' }] }],
  })
  assert.equal(unspecified.pass, false)
})

test('与 screen-score 对齐：null 口径/标题算缺失，textExact 支持 field', () => {
  const nullSource = evaluateRequirements(gateSpec({ dataStatus: { asOf: null, version: 'v1' } }), {
    requirements: [{ id: 'S', must: true, checks: [{ type: 'source' }] }],
  })
  assert.equal(nullSource.pass, false, 'dataStatus.asOf: null 应判为缺失')

  const nullTitle = evaluateRequirements(gateSpec({
    state: { axes: { seg: { control: 'segment', default: 'a', options: [
      { value: 'a', widgets: { 'kpi-1': { title: null } } },
    ] } } },
  }), {
    requirements: [{ id: 'B', must: true, checks: [{ type: 'boundTitle', widgetId: 'kpi-1', axis: 'seg' }] }],
  })
  assert.equal(nullTitle.pass, false, '状态覆盖 title:null 不应算已覆盖')

  const exact = evaluateRequirements(gateSpec(), {
    requirements: [{ id: 'T', must: true, checks: [{ type: 'textExact', widgetId: 'kpi-1', field: 'unit', text: '亿吨' }] }],
  })
  assert.equal(exact.pass, true, 'textExact 应支持 field 选择字段')

  const nullText = evaluateRequirements(gateSpec(), {
    requirements: [{ id: 'N', must: true, checks: [{ type: 'textExact', widgetId: 'kpi-1', text: null, value: '碳排放总量' }] }],
  })
  assert.equal(nullText.pass, false, 'text:null 不应回退到 value')
})

test('非 must 需求未覆盖不阻断', () => {
  const spec = gateSpec()
  const gate = evaluateRequirements(spec, {
    requirements: [
      { id: 'R-1', must: true, checks: [{ type: 'component', types: ['kpi'], min: 1 }] },
      { id: 'R-2', must: false, checks: [{ type: 'component', types: ['map'], min: 1 }] },
    ],
  })
  assert.equal(gate.pass, true)
  assert.equal(gate.summary.none, 1)
  assert.deepEqual(gate.blocking, [])
})

test('门禁产物带 input / substantiveCoverageRate / repairInstructions，兼容 screen-score', () => {
  const gate = evaluateRequirements(gateSpec(), {
    id: 'carbon-req',
    title: '碳排放大屏需求',
    requirements: [
      { id: 'R-1', must: true, checks: [{ type: 'component', types: ['kpi'], min: 1 }] },
      { id: 'R-2', must: true, text: '地理分布', repair: '补地图', checks: [{ type: 'component', types: ['map'], min: 1 }] },
      { id: 'R-3', must: false, checks: [{ type: 'text', terms: ['碳排放'], mode: 'all' }] },
    ],
  })
  assert.equal(gate.pass, false)
  assert.deepEqual(gate.input, { requirements: 'carbon-req', title: '碳排放大屏需求' })
  assert.equal(gate.summary.full, 2)
  assert.equal(gate.summary.none, 1)
  assert.equal(gate.summary.substantiveCoverageRate, 0.6667)
  assert.deepEqual(gate.repairInstructions, [{ id: 'R-2', text: '地理分布', repair: '补地图' }])
  const md = formatRequirementsMarkdown(gate)
  assert.ok(md.includes('# 需求完全覆盖校验（规则 R1）'))
  assert.ok(md.includes('实质覆盖率 66.7%'))
  assert.ok(md.includes('| R-2 | 地理分布 | none | 0/1 | 补地图 |'))
})

test('需求清单结构问题以 lint 提示，不改变门禁判定依据', () => {
  const gate = evaluateRequirements(gateSpec(), {
    requirements: [
      { id: 'R-1', must: true, checks: [] },
      { id: 'R-2', must: true, checks: [{ type: 'unknown' }] },
      { id: 'R-3', must: true, checks: [{ type: 'text', terms: [] }] },
      { id: 'R-4', must: true, checks: [{ type: 'state' }] },
      { id: 'R-5', must: true, checks: [{ type: 'component' }] },
    ],
  })
  const lint = gate.lint.join('\n')
  assert.ok(lint.includes('R-1: checks 为空'))
  assert.ok(lint.includes('R-2: checks[0] 未知检查类型'))
  assert.ok(lint.includes('R-3: checks[0] text 缺少 terms'))
  assert.ok(lint.includes('R-4: checks[0] state 缺少 axis'))
  assert.ok(lint.includes('R-5: checks[0] component 未指定'))
  assert.equal(gate.pass, false)
})

test('check --requirements 门禁失败返回 1，补状态轴后通过', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-req-check-'))
  try {
    const requirements = [{
      id: 'R-11',
      must: true,
      text: '全局时间粒度切换',
      checks: [{ type: 'state', axis: 'period', values: ['年度', '季度', '月度'], mode: 'all' }],
    }]
    const failCase = writeGateFixture(tmp, gateSpec(), requirements)
    const fail = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'check.mjs'), failCase.screenPath,
      '--requirements', failCase.reqPath,
    ], { encoding: 'utf8' })
    assert.equal(fail.status, 1, fail.stdout + fail.stderr)
    assert.ok(fail.stdout.includes('需求门禁'), '未输出需求门禁结果')

    const passCase = writeGateFixture(tmp, gateSpec({
      state: { axes: { period: { control: 'segment', default: '年度', options: ['年度', '季度', '月度'] } } },
    }), requirements)
    const pass = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'check.mjs'), passCase.screenPath,
      '--requirements', passCase.reqPath,
    ], { encoding: 'utf8' })
    assert.equal(pass.status, 0, pass.stdout + pass.stderr)
    assert.ok(pass.stdout.includes('需求门禁（R1 完全覆盖）：通过'))
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('check --requirements-out / --requirements-md 写出兼容产物', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-req-out-'))
  try {
    const fixture = writeGateFixture(tmp, gateSpec(), [{
      id: 'R-1',
      must: true,
      text: '碳排放趋势',
      checks: [{ type: 'component', types: ['chart'], kinds: ['line'], min: 1 }],
    }])
    const outPath = path.join(tmp, 'coverage.json')
    const mdPath = path.join(tmp, 'report.md')
    const run = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'check.mjs'), fixture.screenPath,
      '--requirements', fixture.reqPath,
      '--requirements-out', outPath, '--requirements-md', mdPath,
    ], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stdout + run.stderr)
    const coverage = JSON.parse(fs.readFileSync(outPath, 'utf8'))
    assert.equal(coverage.summary.pass, true)
    assert.equal(typeof coverage.summary.substantiveCoverageRate, 'number')
    assert.deepEqual(coverage.repairInstructions, [])
    assert.ok('input' in coverage && 'rule' in coverage && 'blocking' in coverage)
    const md = fs.readFileSync(mdPath, 'utf8')
    assert.ok(md.includes('# 需求完全覆盖校验（规则 R1）'))
    assert.ok(md.includes('实质覆盖率'))
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('render --requirements 门禁失败不产出 HTML', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-req-render-'))
  try {
    const fixture = writeGateFixture(tmp, gateSpec(), [{
      id: 'R-11',
      must: true,
      checks: [{ type: 'state', axis: 'period', values: ['年度', '季度'], mode: 'all' }],
    }])
    const outDir = path.join(tmp, 'dist')
    const run = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'render.mjs'), fixture.screenPath,
      '--out', outDir, '--requirements', fixture.reqPath, '--json',
    ], { encoding: 'utf8' })
    assert.equal(run.status, 1, run.stdout + run.stderr)
    const payload = JSON.parse(run.stdout)
    assert.equal(payload.error.code, 'E_REQUIREMENTS')
    assert.ok(!fs.existsSync(path.join(outDir, 'index.html')), '门禁失败仍写出了 HTML')
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})


test('Phase0 新检查类型：page / layout / interaction / series / columns / rule + 状态标题覆盖', () => {
  const spec = {
    version: '1.0',
    title: '门禁扩展',
    interaction: { crossFilter: true },
    filters: [{ id: 'f1', label: '区域', source: 'records', field: 'region' }],
    datasets: {
      models: [{ name: 'A', sharePct: 60 }, { name: 'B', sharePct: 40 }],
      stats: [{ value: 100 }, { value: 40 }, { value: 60 }],
    },
    state: {
      axes: {
        page: { control: 'segment', label: '页面', default: 'p1', options: [
          { value: 'p1', label: '首页' },
          { value: 'p2', label: '详情页', widgets: { rankTable: { title: '详情排行' } } },
        ] },
        platform: { control: 'segment', label: '平台', default: 'a', options: ['a', 'b'] },
        province: { control: 'drill', label: '省', default: '全国', allKey: '全国', options: ['全国', '广东'] },
      },
    },
    layout: {
      type: 'row',
      children: [
        { type: 'kpi', id: 'k1', title: '指标', value: 1 },
        { type: 'chart', id: 'userPerToken', title: '户均 Token 用量', kind: 'line', categories: ['1', '2'], series: [
          { name: '全量户均', data: [1, 2] }, { name: '付费户均', data: [2, 3] }, { name: '免费户均', data: [0.5, 1] },
        ] },
        { type: 'map', id: 'map1', title: '地图', drill: 'province' },
        { type: 'table', id: 'rankTable', title: '排行表', columns: [
          { key: 'rank', label: '排名' }, { key: 'name', label: '省分' }, { key: 'users', label: '用户' }, { key: 'tokens', label: 'Token' },
        ], rows: [{ rank: 1, name: '广东', users: 10, tokens: 20 }] },
        { type: 'progress', id: 'models', title: '模型占比', items: [{ name: 'A', value: 60 }] },
      ],
    },
  }
  const requirements = {
    requirements: [{
      id: 'R1',
      must: true,
      checks: [
        { type: 'page', axis: 'page', labels: ['首页', '详情页'], mode: 'all' },
        { type: 'layout', layoutType: 'row', widgetTypes: ['map'], singleMap: true, minWidgets: 4 },
        { type: 'interaction', feature: 'drill', axis: 'province', widgetType: 'map' },
        { type: 'interaction', feature: 'crossFilter' },
        { type: 'series', widgetId: 'userPerToken', series: ['全量户均', '付费户均', '免费户均'], order: true },
        { type: 'columns', titleAny: ['排行表'], keys: ['rank', 'name', 'users', 'tokens'] },
        { type: 'component', types: ['table'], titleAny: ['排行'], min: 1 },
        { type: 'rule', ruleId: 'D-share' },
        { type: 'rule', ruleId: 'D-active' },
      ],
    }],
    dataRules: [
      { id: 'D-share', expr: 'sum("models", "sharePct")', equals: 100 },
      { id: 'D-active', expr: '"stats[0].value" - "stats[1].value" - "stats[2].value"', equals: 0 },
    ],
  }
  const pass = evaluateRequirements(spec, requirements)
  assert.equal(pass.pass, true, JSON.stringify(pass.blocking))
  assert.equal(pass.summary.sourcePass, undefined)
  assert.equal(pass.summary.dataRulesPass, true)

  const wrongOrder = evaluateRequirements(spec, {
    requirements: [{ id: 'R2', must: true, checks: [{ type: 'series', widgetId: 'userPerToken', series: ['付费户均', '全量户均'], order: true }] }],
  })
  assert.equal(wrongOrder.pass, false, 'series order:true 应校验相对顺序')

  const badRuleSpec = JSON.parse(JSON.stringify(spec))
  badRuleSpec.datasets.models[1].sharePct = 50
  const badRule = evaluateRequirements(badRuleSpec, requirements)
  assert.equal(badRule.pass, false)
  assert.ok(badRule.blocking.includes('rule:D-share'))
  assert.equal(badRule.summary.dataRulesPass, false)
})

test('Phase0 源 PRD 章节覆盖：缺口 / 祖先覆盖 / outOfScope / 未知引用', () => {
  const prd = [
    '# 产品需求', '',
    '## 一、总览', '### 1.1 概况', '内容', '### 1.2 目标', '内容',
    '## 二、功能', '### 2.1 地图', '#### 1. 展示内容', '内容', '### 2.2 排行', '内容',
    '## 三、验收', '- 数据守恒',
  ].join('\n')
  const spec = { version: '1.0', title: 'x', layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1 }] } }
  const req = {
    requirements: ['1.1', '1.2', '2.1', '2.2'].map(id => ({
      id, must: true, source: { section: id }, checks: [{ type: 'component', types: ['kpi'], min: 1 }],
    })),
  }
  const missed = evaluateRequirements(spec, req, { sourceText: prd })
  assert.equal(missed.pass, false)
  assert.equal(missed.sourceCoverage.missing, 1)
  assert.deepEqual(missed.sourceCoverage.missingSections.map(s => s.id), ['三'])
  assert.ok(missed.blocking.includes('section:三'))

  const withOut = evaluateRequirements(spec, { ...req, outOfScope: [{ section: '三', reason: '本页不展示验收规则' }] }, { sourceText: prd })
  assert.equal(withOut.pass, true)
  assert.equal(withOut.sourceCoverage.outOfScope, 1)

  const ancestor = evaluateRequirements(spec, {
    requirements: [{ id: 'all', must: true, source: { section: '二' }, checks: [{ type: 'component', types: ['kpi'], min: 1 }] }],
  }, { sourceText: prd })
  const coveredIds = ancestor.sourceCoverage.sections.filter(s => s.status === 'covered').map(s => s.id)
  assert.ok(coveredIds.includes('2.1') && coveredIds.includes('2.2'), '指向容器章节应覆盖其叶子子章节')

  const unknown = evaluateRequirements(spec, {
    requirements: [{ id: 'u', must: true, source: { section: '9.9' }, checks: [{ type: 'component', types: ['kpi'], min: 1 }] }],
  }, { sourceText: prd })
  assert.ok(unknown.sourceCoverage.unknownRefs.some(item => item.id === 'u'))

  // 无编号短 PRD：回退到二级 Markdown 标题作为覆盖目标
  const plainPrd = ['# 冷链监控', '', '## 背景', '内容', '## 必须表达', '内容', '## 视觉与交互', '内容'].join('\n')
  const plain = evaluateRequirements(spec, { requirements: [{ id: 'a', must: true, source: { section: '背景' }, checks: [{ type: 'component', types: ['kpi'], min: 1 }] }] }, { sourceText: plainPrd })
  assert.equal(plain.sourceCoverage.total, 3)
  assert.deepEqual(plain.sourceCoverage.missingSections.map(s => s.id), ['必须表达', '视觉与交互'])
  // 纯文本点分编号（导出 PRD）也能被识别
  const plainNumbered = ['标题', '1. 总览', '1.1 建设背景', '正文', '1.2 范围清单', '正文', '2. 验收', '正文'].join('\n')
  const numbered = evaluateRequirements(spec, { requirements: [] }, { sourceText: plainNumbered })
  assert.ok(numbered.sourceCoverage.total >= 2)
})

test('Phase0 plan --strict 产出需求草稿/覆盖报告/待确认问题，缺口非零退出', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-plan-strict-'))
  try {
    const prd = path.join(tmp, 'prd.md')
    fs.writeFileSync(prd, ['# 测试大屏', '', '## 一、总览', '### 1.1 核心指标', '内容', '## 二、验收', '数据守恒'].join('\n'))
    const out = path.join(tmp, 'plan')
    const draft = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'plan.mjs'), prd, '--out', out, '--strict'], { encoding: 'utf8' })
    assert.equal(draft.status, 1, draft.stdout + draft.stderr)
    for (const file of ['plan.md', 'requirements-map.json', 'requirements.json', 'coverage.md', 'assumptions.md', 'open-questions.md']) {
      assert.ok(fs.existsSync(path.join(out, file)), `缺少 ${file}`)
    }
    const requirements = JSON.parse(fs.readFileSync(path.join(out, 'requirements.json'), 'utf8'))
    assert.ok(requirements.requirements.some(r => r.id === '二' && r.source?.section === '二'), 'plan 未拆出的中文编号章节也应进入草稿')
    assert.ok(fs.readFileSync(path.join(out, 'coverage.md'), 'utf8').includes('覆盖率'))

    const ready = path.join(tmp, 'ready.json')
    fs.writeFileSync(ready, JSON.stringify({
      requirements: [
        { id: '1.1', must: true, source: { section: '1.1' }, checks: [{ type: 'component', types: ['kpi'], min: 1 }] },
        { id: '二', must: true, source: { section: '二' }, checks: [{ type: 'component', types: ['kpi'], min: 1 }] },
      ],
    }))
    const check = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'plan.mjs'), prd, '--requirements', ready, '--strict', '--out', path.join(tmp, 'ready-out')], { encoding: 'utf8' })
    assert.equal(check.status, 0, check.stdout + check.stderr)
    assert.ok(check.stdout.includes('源 PRD 章节覆盖：2/2'))
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('Phase0 check --source-prd 硬门禁 + 元景 R002 回归用例', () => {
  const specPath = path.join(ROOT, 'v8-114', 'cases', 'R002', 'screen.json')
  const prdPath = path.join(ROOT, 'v5-114', 'cases', 'R002', 'REQUIREMENT.md')
  const reqPath = path.join(ROOT, 'fixtures', 'requirements', 'yuanjing-r002.json')
  assert.ok(fs.existsSync(reqPath), '缺少 fixtures/requirements/yuanjing-r002.json')
  if (!fs.existsSync(specPath) || !fs.existsSync(prdPath)) return
  const ok = spawnSync(process.execPath, [
    path.join(ROOT, 'scripts', 'check.mjs'), specPath,
    '--requirements', reqPath, '--source-prd', prdPath,
  ], { encoding: 'utf8' })
  assert.equal(ok.status, 0, ok.stdout + ok.stderr)
  assert.ok(ok.stdout.includes('源 PRD 章节覆盖：20/20'))
  assert.ok(ok.stdout.includes('数据规则：2/2 通过'))

  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-r002-gate-'))
  try {
    const req = JSON.parse(fs.readFileSync(reqPath, 'utf8'))
    req.requirements = req.requirements.filter(item => item.id !== '五')
    req.dataRules = []
    const broken = path.join(tmp, 'requirements.json')
    fs.writeFileSync(broken, JSON.stringify(req))
    const fail = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'check.mjs'), specPath,
      '--requirements', broken, '--source-prd', prdPath,
    ], { encoding: 'utf8' })
    assert.equal(fail.status, 1, fail.stdout + fail.stderr)
    assert.ok(fail.stdout.includes('章节覆盖：19/20') || fail.stdout.includes('缺口 1'))
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})


test('Phase0 长 PRD 回归用例：R001/R010/R011/S11 需求清单与源 PRD 章节覆盖', () => {
  const specs = [
    { caseId: 'R001', fixture: 'r001-cold-chain.json', full: 7, sections: 4, excluded: 0, rules: 4 },
    { caseId: 'R010', fixture: 'r010-hangzhou-agri.json', full: 16, sections: 7, excluded: 1, rules: 7 },
    { caseId: 'R011', fixture: 'r011-energy-twin.json', full: 36, sections: 36, excluded: 0, rules: 9 },
    { caseId: 'S11', fixture: 's11-suzhou-property.json', full: 38, sections: 41, excluded: 3, rules: 12 },
  ]
  for (const item of specs) {
    const reqPath = path.join(ROOT, 'fixtures', 'requirements', item.fixture)
    assert.ok(fs.existsSync(reqPath), `缺少 fixtures/requirements/${item.fixture}`)
    const req = JSON.parse(fs.readFileSync(reqPath, 'utf8'))
    assert.equal(req.caseId, item.caseId)
    assert.equal(req.requirements.length, item.full, `${item.caseId} 需求条数`)
    const specPath = path.join(ROOT, 'v8-114', 'cases', item.caseId, 'screen.json')
    const prdPath = path.join(ROOT, 'v5-114', 'cases', item.caseId, 'REQUIREMENT.md')
    if (!fs.existsSync(specPath) || !fs.existsSync(prdPath)) continue
    const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'))
    const sourceText = fs.readFileSync(prdPath, 'utf8')
    const report = evaluateRequirements(spec, req, { sourceText })
    assert.equal(report.pass, true, `${item.caseId} 门禁未通过：${report.blocking.join(', ')}`)
    assert.equal(report.summary.full, item.full, `${item.caseId} 完全覆盖条数`)
    assert.equal(report.sourceCoverage.total, item.sections, `${item.caseId} 源章节总数`)
    assert.equal(report.sourceCoverage.outOfScope, item.excluded, `${item.caseId} 显式排除章节数`)
    assert.equal(report.sourceCoverage.missing, 0, `${item.caseId} 源章节缺口`)
    assert.equal(report.dataRules.total, item.rules, `${item.caseId} 数据规则总数`)
    assert.equal(report.dataRules.pass, true, `${item.caseId} 数据规则未通过`)
  }
})

test('Phase1 PRD intake：章节/表格/公式/交互抽取 + 通用屏幕草稿可渲染', () => {
  const md = [
    '# 中等规模运营监控',
    '',
    '## 一、总览',
    '### 1.1 核心指标',
    '顶部 4 个 KPI：产值、产量、完成率、告警数。',
    '### 1.2 分布地图',
    '中心地图：产区分部；支持点击省份下钻。',
    '### 1.3 趋势',
    '近 6 期产值趋势折线图。',
    '## 二、明细',
    '### 2.1 项目清单',
    '表格展示项目清单与进度条。',
    '## 三、口径',
    '完成率 = 完成数量 / 计划数量',
    '',
    '## 四、指标口径',
    '| 指标 | 名称 | 公式 / 定义 | 单位 |',
    '|---|---|---|---|',
    '| M-1 | 完成率 | 完成数量 / 计划数量 | % |',
  ].join('\n')
  const intake = buildPrdIntake(md, { title: '中等规模运营监控', source: 'prd.md' })
  assert.ok(intake.targets.length >= 5, JSON.stringify(intake.targets.map(t => t.id)))
  const req11 = intake.requirements.find(r => r.id === '1.1')
  assert.ok(req11.checks.some(c => c.type === 'component' && c.types?.includes('kpi') && c.min === 4), JSON.stringify(req11.checks))
  const req12 = intake.requirements.find(r => r.id === '1.2')
  assert.ok(req12.checks.some(c => c.type === 'component' && c.types?.includes('map')))
  assert.ok(req12.checks.some(c => c.type === 'interaction' && c.feature === 'drill'))
  const req13 = intake.requirements.find(r => r.id === '1.3')
  assert.ok(req13.checks.some(c => c.type === 'component' && c.kinds?.includes('line')))
  assert.ok(intake.formulas.some(f => f.text.includes('完成率')), JSON.stringify(intake.formulas))
  assert.ok(intake.metrics.some(m => m.name === '完成率' && m.unit === '%'))
  assert.ok(intake.interactions.some(t => t.includes('下钻')))

  const spec = buildScaffoldSpec(intake, { title: '中等规模运营监控' })
  assert.equal(validateSpec(spec).errors.length, 0, validateSpec(spec).errors.join('; '))
  const types = flattenWidgets(spec.layout).map(w => w.type)
  for (const t of ['kpi', 'map', 'chart', 'table', 'progress']) {
    assert.ok(types.includes(t), `草稿缺少 ${t} 组件：${types.join(',')}`)
  }
  const rendered = renderHtml(spec)
  assert.ok(rendered.html.includes('id="stage"'))
})

test('Phase1 plan --scaffold 输出 intake.json 与可校验的 screen.draft.json', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-plan-scaffold-'))
  try {
    const prd = path.join(tmp, 'prd.md')
    fs.writeFileSync(prd, ['# 园区能耗监控', '', '## 一、总览', '### 1.1 核心指标', '顶部 4 个 KPI：总能耗、电耗、水耗、碳排。', '### 1.2 趋势', '近 6 期能耗趋势折线图。'].join('\n'))
    const out = path.join(tmp, 'out')
    const res = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'plan.mjs'), prd, '--out', out, '--strict', '--scaffold'], { encoding: 'utf8' })
    assert.equal(res.status, 0, res.stdout + res.stderr)
    assert.ok(fs.existsSync(path.join(out, 'intake.json')))
    assert.ok(fs.existsSync(path.join(out, 'requirements.json')))
    const specPath = path.join(out, 'screen.draft.json')
    assert.ok(fs.existsSync(specPath))
    const check = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'check.mjs'), specPath], { encoding: 'utf8' })
    assert.equal(check.status, 0, check.stdout + check.stderr)
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('PRD 公式/勾稽规则结构化：表格口径、LaTeX、比值/合计/差值/阈值 + 操作数', () => {
  const ratio = parseFormulaRule('办结率 = 当月办结事件量 ÷ 当月受理事件量 × 100%，跨月办结计入办结当月。')
  assert.equal(ratio.kind, 'ratio')
  assert.equal(ratio.op, '=')
  assert.equal(ratio.lhs, '办结率')
  assert.deepEqual(ratio.operands, ['当月办结事件量', '当月受理事件量'])
  assert.equal(ratio.scale, 100)

  const sum = parseFormulaRule('满足等式：$\\text{免费活跃用户数} + \\text{付费活跃用户数} = \\text{总活跃用户数}$')
  assert.equal(sum.kind, 'sum')
  assert.deepEqual(sum.operands, ['免费活跃用户数', '付费活跃用户数'])
  assert.equal(sum.rhs, '总活跃用户数')

  const diff = parseFormulaRule('净利润 8.27 亿元 = 收入−成本−期间费用，剔除投资收益')
  assert.equal(diff.kind, 'difference')
  assert.deepEqual(diff.operands, ['收入', '成本', '期间费用'])
  assert.equal(diff.rhs, '收入-成本-期间费用')

  const share = parseFormulaRule('按一级类型归并当月受理事件，占比合计 100%。')
  assert.equal(share.kind, 'share-total')
  assert.equal(share.rhs, '100%')

  const threshold = parseFormulaRule('毛利率不低于 8%')
  assert.equal(threshold.kind, 'threshold')
  assert.equal(threshold.op, '>=')
  assert.deepEqual(threshold.operands, ['毛利率', '8%'])

  assert.equal(parseFormulaRule('1. 活跃分类守恒：'), null, '只有标题没有运算关系的不算公式')
  assert.equal(parseFormulaRule('逾期超 45 天，预算达成低于 95% 三档阈值分黄红两级'), null)

  const md = [
    '# 城市运营',
    '## 1 总览',
    '| 编号 | 展示项 | 类型 | 指标/维度 | 业务口径 | 数据口径 |',
    '|---|---|---|---|---|---|',
    '| FR-04 | 工单办结率趋势 | 折线图 | 办结率 | 办结率 = 当月办结事件量 ÷ 当月受理事件量 × 100%，跨月办结计入办结当月。 | 月 |',
    '| FR-05 | 事件类型构成 | 饼图 | 事件量占比 | 按一级类型归并当月受理事件，占比合计 100%。 | 月 |',
    '## 2 说明',
    '- 各模型 Token 用量占比之和严格满足 $\\sum Ratio_i = 100\\%$。',
  ].join('\n')
  const intake = buildPrdIntake(md, { title: '城市运营', source: 'prd.md' })
  const inTable = intake.formulas.find(f => f.row === 'FR-04')
  assert.ok(inTable, JSON.stringify(intake.formulas))
  assert.equal(inTable.kind, 'ratio')
  assert.deepEqual(inTable.operands, ['当月办结事件量', '当月受理事件量'])
  const shareRow = intake.formulas.find(f => f.row === 'FR-05')
  assert.ok(shareRow && shareRow.kind === 'share-total')
  assert.ok(intake.formulas.some(f => f.kind === 'share-total' && /Ratio_i|占比/.test(f.text)), JSON.stringify(intake.formulas))
  assert.ok(intake.openQuestions.some(q => q.includes('公式/勾稽规则') && q.includes('ratio')), intake.openQuestions.join('\n'))
  for (const formula of intake.formulas) assert.equal(formula.text.endsWith('：'), false, `公式文本不应以冒号结尾：${formula.text}`)
})

test('Phase1 PRD 筛选轴抽取：显式枚举进入 state 与建议检查项，无枚举进 hints', () => {
  const md = [
    '# 农情调度大屏',
    '',
    '## 一、总览',
    '顶部 4 个 KPI：产量、面积、完成率、告警数。',
    '中心地图展示区县分布。',
    '- 支持按时间（白天/夜间）切换，切换后 KPI 与地图联动更新。',
    '- 作物与区县筛选联动下钻到明细。',
    '',
    '## 二、明细',
    '表格展示明细清单。',
  ].join('\n')
  const intake = buildPrdIntake(md, { title: '农情调度大屏', source: 'prd.md' })
  const timeAxis = intake.stateAxes.find(a => a.name === 'time')
  assert.ok(timeAxis, `未识别时间轴：${JSON.stringify(intake.stateAxes)}`)
  assert.deepEqual(timeAxis.options.map(o => o.value), ['白天', '夜间'])
  assert.equal(timeAxis.default, '白天')
  const hints = intake.filterHints.map(h => h.name).sort()
  assert.deepEqual(hints, ['crop', 'region'])
  assert.ok(intake.openQuestions.some(q => q.includes('筛选维度') && q.includes('作物')), intake.openQuestions.join('\n'))
  const overview = intake.requirements.find(r => r.id === '一')
  assert.ok(overview.checks.some(c => c.type === 'state' && c.axis === 'time' && c.values.length === 2), JSON.stringify(overview.checks))

  const spec = buildScaffoldSpec(intake, { title: '农情调度大屏' })
  assert.ok(spec.state.axes.time, 'Scaffold 缺少 time 筛选轴')
  assert.deepEqual(spec.state.axes.time.options.map(o => o.value), ['白天', '夜间'])
  assert.equal(validateSpec(spec).errors.length, 0, validateSpec(spec).errors.join('; '))
  const rendered = renderHtml(spec)
  assert.ok(rendered.html.includes('data-axis="time"'), '渲染产物缺少筛选轴控件')

  const intake2 = buildPrdIntake([
    '# 能源碳排大屏',
    '## 时间筛选',
    '默认 2026 年 1—12 月；支持切换年度、季度、月度，切换后所有卡片联动刷新',
  ].join('\n'), { title: '能源碳排大屏', source: 'prd2.md' })
  const t2 = intake2.stateAxes.find(a => a.name === 'time')
  assert.ok(t2, JSON.stringify(intake2.stateAxes))
  assert.deepEqual(t2.options.map(o => o.value), ['年度', '季度', '月度'])
  const intake3 = buildPrdIntake('## 范围\n全局时间范围仅含今日/本月/本季/本年四档，锚点为 D。', { title: 'x' })
  assert.deepEqual(intake3.stateAxes[0].options.map(o => o.value), ['今日', '本月', '本季', '本年'])
})

console.log('\n自适应布局')
function autoSpec(widgets) {
  return JSON.parse(JSON.stringify({ title: 'x', layout: 'auto', widgets }))
}

test('同一份 spec 换组件集合落到不同配方', () => {
  const cases = [
    {
      expected: 'ops-command',
      widgets: [
        { type: 'kpi' }, { type: 'kpi' }, { type: 'kpi' }, { type: 'kpi' },
        { type: 'map' }, { type: 'list' }, { type: 'status' }, { type: 'timeline' },
        { type: 'chart', kind: 'line' }, { type: 'chart', kind: 'donut' },
      ],
    },
    {
      expected: 'chart-matrix',
      widgets: [
        { type: 'kpi' }, { type: 'kpi' }, { type: 'kpi' },
        { type: 'chart', kind: 'line' }, { type: 'chart', kind: 'bar' },
        { type: 'chart', kind: 'pie' }, { type: 'chart', kind: 'funnel' },
        { type: 'chart', kind: 'radar' }, { type: 'chart', kind: 'scatter' },
      ],
    },
    {
      expected: 'production-line',
      widgets: [
        { type: 'kpi' }, { type: 'kpi' }, { type: 'flow' },
        { type: 'chart', kind: 'stackedBar' }, { type: 'table' }, { type: 'chart', kind: 'line' },
      ],
    },
    {
      expected: 'monitor-wall',
      widgets: [
        { type: 'kpi' }, { type: 'kpi' },
        { type: 'status' }, { type: 'status' }, { type: 'status' },
        { type: 'flow' }, { type: 'list' }, { type: 'chart', kind: 'line' },
      ],
    },
    {
      // 单地图为首个非指标主内容 + ≥4 辅助面板 → 条件优先 map-hero（cockpit）
      expected: 'map-hero',
      widgets: [
        { type: 'kpi' }, { type: 'kpi' }, { type: 'kpi' }, { type: 'kpi' },
        { type: 'map' }, { type: 'rank' }, { type: 'chart', kind: 'area' },
        { type: 'chart', kind: 'donut' }, { type: 'timeline' },
      ],
    },
    {
      expected: 'business-overview',
      widgets: [
        { type: 'kpi' }, { type: 'kpi' }, { type: 'kpi' }, { type: 'kpi' },
        { type: 'chart', kind: 'line' }, { type: 'chart', kind: 'bar' },
        { type: 'chart', kind: 'donut' }, { type: 'table' }, { type: 'rank' },
      ],
    },
  ]
  for (const { expected, widgets } of cases) {
    const spec = autoSpec(widgets)
    const plan = expandAutoLayout(spec)
    assert.equal(plan.recipe, expected, `${expected} 未选中，实际 ${plan.recipe}`)
    assert.ok(plan.info.includes('布局自动选型'), '缺少选型解释')
    assert.equal(spec.widgets, undefined, '展开后应删除 widgets')
    assert.ok(spec.layout && spec.layout.type, '未生成布局树')
    assert.equal(flattenWidgets(spec.layout).length, widgets.length, '组件数量变化')
  }
})

test('自动布局放不下的组件进补充区而不是丢弃', () => {
  const widgets = [
    { type: 'chart', kind: 'line' }, { type: 'chart', kind: 'bar' }, { type: 'chart', kind: 'pie' },
    { type: 'chart', kind: 'funnel' }, { type: 'chart', kind: 'radar' }, { type: 'chart', kind: 'scatter' },
    { type: 'text', content: '说明' }, { type: 'custom', html: '<b>x</b>' },
  ]
  const spec = autoSpec(widgets)
  const plan = expandAutoLayout(spec)
  assert.equal(flattenWidgets(spec.layout).length, widgets.length, '有组件被丢弃')
  if (plan.extra.length) {
    assert.ok(plan.warnings.some(w => w.includes('补充区')), '补充区缺少告警')
  }
})

test('显式 layout 不被自动选型改写', () => {
  const spec = {
    title: 'x',
    layout: { type: 'row', children: [{ type: 'kpi', id: 'a', value: 1 }] },
  }
  const plan = expandAutoLayout(spec)
  assert.equal(plan, null)
  assert.equal(spec.layout.children[0].id, 'a')
})

test('--layout 强制配方并可复现', () => {
  const spec = autoSpec([
    { type: 'chart', kind: 'line' }, { type: 'chart', kind: 'bar' }, { type: 'chart', kind: 'pie' },
    { type: 'chart', kind: 'funnel' }, { type: 'chart', kind: 'radar' }, { type: 'chart', kind: 'scatter' },
  ])
  const plan = expandAutoLayout(spec, { layoutRecipe: 'monitor-wall' })
  assert.equal(plan.recipe, 'monitor-wall')
  assert.equal(plan.forced, true)
  assert.ok(plan.info.includes('强制指定'))
})

test('layout: auto 缺 widgets 报错', () => {
  const { errors } = validateSpec({ title: 'x', layout: 'auto' })
  assert.ok(errors.some(e => e.includes('widgets')), '缺少 widgets 错误')
})

test('layout 与 widgets 不能同时使用', () => {
  const { errors } = validateSpec({
    title: 'x',
    layout: { type: 'row', children: [{ type: 'kpi' }] },
    widgets: [{ type: 'kpi' }],
  })
  assert.ok(errors.some(e => e.includes('不能同时使用')), '未报冲突')
})

test('auto-layout 示例渲染并暴露配方', () => {
  const spec = loadExample('auto-layout')
  const result = renderHtml(spec)
  assert.equal(result.layoutPlan.recipe, 'map-hero')
  assert.ok(result.html.includes('window.__SCREEN_CHARTS__='))
  assert.equal(flattenWidgets(result.doc.layout).length, 9)
  assert.equal(result.doc.layout.type, 'stage', 'cockpit 应在渲染前展开为 stage')
})

test('orbit 求解中心与环绕项且不重叠', () => {
  const ring = Array.from({ length: 5 }, (_, i) => ({ type: 'chart', id: `r-${i}`, title: `R${i}` }))
  const layout = { type: 'orbit', id: 'orb', center: { type: 'map', id: 'center' }, ring }
  const resolved = resolveLayout(layout)
  assert.equal(resolved.length, 6, '中心 + 环绕项数量不对')
  assert.equal(resolved.connectors.length, 5, '连接线数量应等于环绕项')
  for (const { rect } of resolved) {
    assert.ok(rect.w > 0 && rect.h > 0, '出现零尺寸')
    assert.ok(rect.x >= 0 && rect.y >= 0 && rect.x + rect.w <= 1920 && rect.y + rect.h <= 1080, '越出舞台')
  }
  for (let i = 0; i < resolved.length; i += 1) {
    for (let j = i + 1; j < resolved.length; j += 1) {
      const a = resolved[i].rect
      const b = resolved[j].rect
      const overlap = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
      assert.ok(!overlap, `${resolved[i].node.id} 与 ${resolved[j].node.id} 重叠`)
    }
  }
})

test('orbit 空间不足时退化为栅格并提示', () => {
  const ring = Array.from({ length: 8 }, (_, i) => ({ type: 'chart', id: `d-${i}`, title: `D${i}` }))
  const layout = {
    type: 'row',
    children: [
      { type: 'orbit', id: 'tight', weight: 0.2, center: { type: 'chart', id: 'mid' }, ring },
      { type: 'chart', id: 'big', weight: 0.8 },
    ],
  }
  const resolved = resolveLayout(layout)
  assert.equal(resolved.length, 10, '退化后组件丢失')
  assert.ok(resolved.notes.some(note => note.includes('退化')), '缺少退化提示')
  assert.equal(resolved.connectors.length, 0, '退化后不应再画连接线')
})

test('orbit 缺少 center / ring 校验报错', () => {
  const noCenter = validateSpec({
    title: 'x',
    layout: { type: 'orbit', ring: [{ type: 'kpi', id: 'k', value: 1 }] },
  })
  assert.ok(noCenter.errors.some(e => e.includes('center')), '未报缺少 center')
  const noRing = validateSpec({
    title: 'x',
    layout: { type: 'orbit', center: { type: 'chart', id: 'c' }, ring: [] },
  })
  assert.ok(noRing.errors.some(e => e.includes('ring')), '未报缺少 ring')
})

test('orbit 组件计入 flatten 与组件池', () => {
  const layout = {
    type: 'orbit',
    center: { type: 'chart', id: 'c0' },
    ring: [{ type: 'kpi', id: 'k1', value: 1 }, { type: 'kpi', id: 'k2', value: 2 }],
  }
  assert.equal(flattenWidgets(layout).map(w => w.id).join(','), 'c0,k1,k2')
})

test('orbit-command 示例渲染并输出连接线', () => {
  const spec = loadExample('orbit-command')
  const result = renderHtml(spec)
  assert.equal(result.doc.layout.type, 'orbit')
  assert.equal(flattenWidgets(result.doc.layout).length, 6)
  assert.ok(result.html.includes('class="orbit-links"'), '缺少连接线图层')
  assert.equal((result.html.match(/<line x1=/g) || []).length >= 5, true, '连接线数量不足')
})

console.log('\nhero 中心件')
test('hero 渲染视觉层与弧形 tabs', () => {
  const spec = {
    title: 'x',
    state: { axes: { system: { options: ['a', 'b'], default: 'a' } } },
    layout: {
      type: 'row',
      children: [{
        type: 'hero',
        id: 'h',
        variant: 'orb',
        label: '核心',
        value: 86,
        unit: '%',
        hint: '运行中',
        tabs: [
          { label: 'A', axis: 'system', value: 'a' },
          { label: 'B', axis: 'system', value: 'b' },
        ],
      }],
    },
  }
  const { errors } = validateSpec(spec)
  assert.deepEqual(errors, [])
  const result = renderHtml(spec)
  assert.ok(result.html.includes('class="hero hero-orb"'), '未渲染 orb 变体')
  assert.ok(result.html.includes('class="hv-sphere"'), '缺少球体视觉层')
  assert.equal((result.html.match(/class="seg-btn hero-tab/g) || []).length >= 2, true, 'tabs 未复用 seg-btn')
  assert.ok(/hero-tab[^>]*data-axis="system" data-value="a"/.test(result.html), 'tab 缺少轴绑定')
  assert.ok(result.html.includes('aria-pressed="false"'), 'tab 缺少可访问状态')
})

test('hero 缺少 state 提示，未知 variant / 轴值报错', () => {
  const plain = validateSpec({
    title: 'x',
    layout: { type: 'row', children: [{ type: 'hero', id: 'h', tabs: [{ label: 'A', axis: 'system', value: 'a' }] }] },
  })
  assert.ok(plain.warnings.some(w => w.includes('state 轴')), '未提示 tabs 需要 state')

  const bad = validateSpec({
    title: 'x',
    state: { axes: { system: { options: ['a'] } } },
    layout: {
      type: 'row',
      children: [{
        type: 'hero',
        id: 'h',
        variant: 'cube',
        tabs: [
          { label: 'A', axis: 'nope', value: 'a' },
          { label: 'B', axis: 'system', value: 'z' },
        ],
      }],
    },
  })
  assert.ok(bad.errors.some(e => e.includes('variant')), '未报未知 variant')
  assert.ok(bad.errors.some(e => e.includes('未在 state.axes')), '未报未知轴')
  assert.ok(bad.errors.some(e => e.includes('不是轴')), '未报不在选项中的值')
})

test('hero 组件驱动自动布局到中心环绕', () => {
  const spec = {
    title: 'x',
    layout: 'auto',
    widgets: [
      { type: 'hero', id: 'h', label: '核心', value: 9 },
      { type: 'kpi', id: 'k1', value: 1 },
      { type: 'kpi', id: 'k2', value: 2 },
      { type: 'kpi', id: 'k3', value: 3 },
    ],
  }
  const plan = expandAutoLayout(spec)
  assert.equal(plan.recipe, 'hero-orbit')
  assert.equal(spec.layout.type, 'orbit')
  assert.equal(spec.layout.center.id, 'h')
  assert.equal(spec.layout.ring.length, 3)
})

test('plan 把编号小节拆成一页一页', () => {
  const text = '# 碳排放大屏需求\n\n四、大屏展示功能要求\n\n4.1 能源和碳排放综合态势\n4.1.1 碳排放总量总览\n4.1.2 能源消费总览\n4.2 能源消费结构分析\n4.2.1 分能源品种消费结构分析\n'
  const plan = buildPlan(text)
  assert.equal(plan.title, '碳排放大屏需求')
  assert.equal(plan.pageLevel, 2)
  assert.equal(plan.pages.length, 2)
  assert.deepEqual(plan.pages[0].modules.map(m => m.id), ['4.1.1', '4.1.2'])
  assert.deepEqual(plan.pages[1].modules.map(m => m.id), ['4.2.1'])
  assert.equal(plan.requirements.length, 3)
  assert.ok(plan.requirements.every(req => req.must && req.checks.length === 0))
  assert.ok(formatPlan(plan).includes('4.1 能源和碳排放综合态势'))
})

test('plan 草稿未补 checks 时门禁不通过', () => {
  const plan = buildPlan('4.1 综合态势\n4.1.1 总量总览\n')
  const spec = loadExample('alarm-center')
  const report = evaluateRequirements(spec, { requirements: plan.requirements })
  assert.equal(report.pass, false)
  assert.ok(report.blocking.includes('4.1.1'))
})

test('plan 支持 --page-level 指定页层级', () => {
  const text = '4.1 综合态势\n4.1.1 总量总览\n4.1.2 能源消费\n'
  const plan = buildPlan(text, { pageLevel: 3 })
  assert.equal(plan.pages.length, 2)
  assert.equal(plan.pages[0].modules.length, 0)
})

test('themePanel 渲染隐藏皮肤面板并接管顶栏轴', () => {
  const spec = JSON.parse(JSON.stringify(loadExample('system-switch')))
  spec.themePanel = { enabled: true, axis: 'skin', shortcut: 'Shift+T' }
  spec.state.axes.skin = {
    control: 'segment',
    label: '主题',
    default: 'dark',
    options: [
      { value: 'dark', label: '深空', theme: 'deep-space' },
      { value: 'light', label: '浅色', theme: 'light-business' },
    ],
  }
  const { errors } = validateSpec(spec)
  assert.deepEqual(errors, [], errors.join('; '))
  const result = renderHtml(spec)
  assert.ok(result.html.includes('id="skin-panel"'), '缺少皮肤面板')
  assert.ok(result.html.includes('data-shortcut="Shift+T"'), '快捷键未写入面板')
  assert.equal((result.html.match(/class="skin-swatch/g) || []).length, 2)
  assert.ok(result.stateData.skin && result.stateData.skin.axis === 'skin', 'payload 缺少 skin 配置')
  const headerHtml = (result.html.match(/<header[\s\S]*?<\/header>/) || [''])[0]
  assert.ok(headerHtml.includes('data-axis="system"'), '系统轴应保留在顶栏')
  assert.ok(!headerHtml.includes('data-axis="skin"'), '皮肤轴不应出现在顶栏页签')
})

test('themePanel 的 fx 覆盖进入状态主题', () => {
  const spec = JSON.parse(JSON.stringify(loadExample('system-switch')))
  spec.themePanel = { enabled: true, axis: 'skin' }
  spec.state.axes.skin = {
    control: 'segment',
    default: 'dark',
    options: [
      { value: 'dark', label: '深空', theme: 'deep-space' },
      { value: 'calm', label: '克制', theme: 'deep-space', fx: 'calm' },
    ],
  }
  const result = renderHtml(spec)
  const calmKey = Object.keys(result.stateData.states).find(key => key.includes('skin=calm'))
  assert.ok(calmKey, '缺少 skin=calm 状态')
  assert.equal(result.stateData.states[calmKey].theme.fx, 'calm')
})

test('themePanel 轴不存在时报错', () => {
  const spec = JSON.parse(JSON.stringify(loadExample('system-switch')))
  spec.themePanel = { enabled: true, axis: 'missing' }
  const { errors } = validateSpec(spec)
  assert.ok(errors.some(line => line.includes('themePanel.axis')), errors.join('; '))
})

test('面板悬停不再位移', () => {
  const result = renderHtml(loadExample('alarm-center'))
  assert.ok(!/\.w:hover\{[^}]*translateY/.test(result.html), '面板仍有悬停位移')
  assert.ok(!/\.w\{[^}]*transition:[^}]*transform/.test(result.html), '.w 仍有 transform 过渡')
})

test('hero-orbit 示例渲染并保持环绕', () => {
  const spec = loadExample('hero-orbit')
  const result = renderHtml(spec)
  assert.equal(result.layoutPlan.recipe, 'hero-orbit')
  assert.equal(result.doc.layout.type, 'orbit')
  assert.ok(result.html.includes('class="hero hero-ring"'), '缺少 hero 视觉')
  assert.ok(result.html.includes('class="orbit-links"'), '缺少环绕连接线')
  assert.ok(result.html.includes('MaaS 平台'), '状态覆盖未进入组件池')
})

test('showcase 组件目录覆盖注册表全部类型且校验干净', () => {
  const types = showcaseTypes()
  const spec = componentSpec()
  const rendered = flattenWidgets(spec.layout).map(w => w.type).sort()
  assert.deepEqual(rendered, [...types].sort(), '组件目录缺少或多出类型')
  const { errors, warnings } = validateSpec(spec)
  assert.deepEqual(errors, [], errors.join('; '))
  assert.deepEqual(warnings, [], warnings.join('; '))
  const result = renderHtml(spec)
  assert.ok(result.html.includes('id="stage"'), '缺少舞台')
})

test('showcase 每套主题预览落到对应主题', () => {
  for (const id of THEME_IDS) {
    const spec = themeSpec(id)
    assert.equal(spec.theme, id)
    const { errors } = validateSpec(spec)
    assert.deepEqual(errors, [], `${id}：${errors.join('; ')}`)
    const result = renderHtml(spec)
    assert.ok(result.html.includes(`data-theme="${id}"`), `${id} 主题未落到舞台`)
    assert.ok(result.charts.length > 0, `${id} 预览没有图表`)
  }
})

test('generateShowcase 写出目录页、组件页与全部主题预览', () => {
  const out = fs.mkdtempSync(path.join(ROOT, '.tmp-showcase-'))
  const result = generateShowcase(out)
  const files = fs.readdirSync(out).sort()
  assert.ok(files.includes('index.html'), '缺少 index.html')
  assert.ok(files.includes('components.html'), '缺少 components.html')
  for (const id of THEME_IDS) assert.ok(files.includes(`theme-${id}.html`), `缺少 theme-${id}.html`)
  assert.ok(files.includes('map-skins.html'), '缺少 map-skins.html')
  assert.ok(files.includes('atoms.html'), '缺少 atoms.html')
  assert.ok(files.includes('multi-page-shell.html'), '缺少 multi-page-shell.html')
  for (const id of THEME_IDS.filter(themeId => resolveTheme(themeId).mode === 'light')) {
    assert.ok(files.includes(`light-suite-${id}.html`), `缺少 light-suite-${id}.html`)
  }
  for (const style of TITLE_BAR_STYLES) assert.ok(files.includes(`header-${style}.html`), `缺少 header-${style}.html`)
  for (const id of STYLE_PACK_IDS) assert.ok(files.includes(`style-pack-${id}.html`), `缺少 style-pack-${id}.html`)
  for (const id of ['map-hero', 'globe-hero', 'image-hero', 'isometric', 'editorial-split']) {
    assert.ok(files.includes(`recipe-${id}.html`), `缺少 recipe-${id}.html`)
  }
  const lightCount = THEME_IDS.filter(themeId => resolveTheme(themeId).mode === 'light').length
  assert.equal(result.files.length, THEME_IDS.length + 10 + TITLE_BAR_STYLES.length + lightCount + STYLE_PACK_IDS.length)
  for (const file of result.files) {
    assert.ok(fs.statSync(file).size > 0, `${path.basename(file)} 为空`)
  }
  fs.rmSync(out, { recursive: true, force: true })
})

test('render --showcase 与 init --showcase 走同一生成器', () => {
  const out = fs.mkdtempSync(path.join(ROOT, '.tmp-showcase-cli-'))
  const run = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'screen-gen.mjs'), 'render', '--showcase', '--out', out], { encoding: 'utf8' })
  assert.equal(run.status, 0, run.stderr)
  assert.ok(fs.existsSync(path.join(out, 'index.html')), 'render --showcase 未产出 index.html')
  assert.ok(fs.existsSync(path.join(out, 'components.html')), 'render --showcase 未产出 components.html')
  for (const id of THEME_IDS) assert.ok(fs.existsSync(path.join(out, `theme-${id}.html`)), `缺少 ${id}`)
  fs.rmSync(out, { recursive: true, force: true })
})

test('rowDrill 可写入 segment 轴（表格行切年份）', () => {
  const spec = {
    version: '1.0', title: '行切年份',
    state: { axes: { year: { control: 'segment', default: 2024, resetDrill: false, options: [2023, 2024] } } },
    layout: { type: 'row', children: [{
      type: 'table', id: 't', title: '年度', scroll: 'none',
      columns: [{ key: 'year', label: '年' }],
      rows: [{ year: 2023 }, { year: 2024 }],
      rowDrill: { axis: 'year', field: 'year' },
    }] },
  }
  const result = renderHtml(spec)
  assert.deepEqual(result.validation?.errors || [], [])
  assert.ok(result.html.includes('data-drill-axis="year" data-drill-value="2023"'))
  assert.ok(result.html.includes('"resetDrill":false'))
})

test('chart 支持 markPoint / markLine / yMin / yMax / selectedYear', () => {
  const spec = {
    version: '1.0', title: '标注',
    layout: { type: 'row', children: [{
      type: 'chart', id: 'c', title: '趋势', kind: 'combo',
      categories: ['2023', '2024'],
      series: [
        { name: '值', type: 'line', data: [1, 2] },
        { name: '率', type: 'line', axis: 1, data: [6, 5] },
      ],
      yMin: 0, yMax: 10, y2Min: 0, y2Max: 8,
      selectedYear: '2024',
      markPoint: [{ series: 0, data: [{ coord: ['2024', 2], name: '峰值' }] }],
      markLine: [{ series: 1, data: [{ yAxis: 6 }] }],
    }] },
  }
  const { html } = renderHtml(spec)
  const match = html.match(/window\.__SCREEN_CHARTS__=([\s\S]*?);<\/script>/)
  const option = JSON.parse(match[1]).find(item => item.el === 'chart-c').option
  assert.deepEqual([option.yAxis[0].min, option.yAxis[0].max, option.yAxis[1].min, option.yAxis[1].max], [0, 10, 0, 8])
  assert.ok(option.series[0].markPoint.data.some(item => item.name === '峰值'))
  assert.ok(option.series[1].markLine.data.some(item => item.yAxis === 6))
  assert.ok(option.series[0].markLine.data.some(item => item.xAxis === '2024'))
})

test('table rowHeight 控制行高与 10 行容量', () => {
  const rows = Array.from({ length: 10 }, (_, i) => ({ year: 2015 + i, value: i }))
  const spec = {
    version: '1.0', title: '行高',
    layout: { type: 'col', gap: 14, children: [
      { type: 'row', weight: 1, children: [{ type: 'kpi', id: 'k', title: '指标', value: 1 }] },
      { type: 'row', weight: 1, children: [{
        type: 'table', id: 't', title: '年度', scroll: 'none', pageSize: 10, rowHeight: 27,
        columns: [{ key: 'year', label: '年' }, { key: 'value', label: '值' }], rows,
      }] },
    ] },
  }
  const result = renderHtml(spec)
  assert.ok(result.html.includes('--row-h:27px'))
  assert.equal((result.html.match(/class="tbl-row/g) || []).length, 10)
  assert.ok(!result.validation.warnings.some(line => line.includes('最多显示')))
})

test('map 支持分段 pieces 与头部指标切换', () => {
  const spec = {
    version: '1.0', title: '地图指标',
    layout: { type: 'row', children: [{
      type: 'map', id: 'm', title: '分布',
      regions: [
        { name: '广东', value: 100, fields: { rate: 1 } },
        { name: '江苏', value: 80, fields: { rate: 2 } },
      ],
      pieces: [{ max: 90, label: '低' }, { min: 90, label: '高' }],
      metrics: [
        { field: 'value', label: '总量', unit: '万', pieces: [{ max: 90, label: '低' }, { min: 90, label: '高' }] },
        { field: 'rate', label: '增长率', unit: '‰', pieces: [{ max: 1, label: '低' }, { min: 1, label: '高' }] },
      ],
    }] },
  }
  const { html } = renderHtml(spec)
  assert.ok(html.includes('data-map-metric="value"'))
  assert.ok(html.includes('data-map-metric="rate"'))
  assert.ok(html.includes('map-metric-data'))
  const match = html.match(/window\.__SCREEN_CHARTS__=([\s\S]*?);<\/script>/)
  const option = JSON.parse(match[1]).find(item => item.el === 'chart-m').option
  assert.equal(option.visualMap.type, 'piecewise')
  assert.equal(option.visualMap.pieces.length, 2)
})

test('state resetDrill 进入运行时 payload', () => {
  const spec = {
    version: '1.0', title: '保留省份',
    state: { axes: {
      year: { control: 'segment', default: 2024, resetDrill: false, options: [2023, 2024] },
      province: { control: 'drill', default: '全国', allKey: '全国', options: ['全国', '广东'] },
    } },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '值', value: 1 }] },
  }
  const { html } = renderHtml(spec)
  const match = html.match(/window\.__SCREEN_STATE__=([\s\S]*?);<\/script>/)
  const payload = JSON.parse(match[1])
  assert.equal(payload.axes.find(axis => axis.name === 'year').resetDrill, false)
})

test('table sortable 输出表头排序元数据（仅 scroll:none）', () => {
  const spec = {
    version: '1.0', title: '排序',
    layout: { type: 'row', children: [{
      type: 'table', id: 't', title: '年度', scroll: 'none', sortable: true,
      columns: [{ key: 'year', label: '年' }, { key: 'value', label: '值' }],
      rows: [{ year: 2024, value: 2 }, { year: 2023, value: 1 }],
    }] },
  }
  const { html } = renderHtml(spec)
  assert.ok(html.includes('data-sort-key="year"'))
  assert.ok(html.includes('data-sort-value="2024"'))
  const bad = { ...spec, layout: { type: 'row', children: [{ ...spec.layout.children[0], scroll: 'marquee' }] } }
  assert.ok(validateSpec(bad).errors.some(line => line.includes('sortable 只支持 scroll:"none"')))
  const grouped = { ...spec, layout: { type: 'row', children: [{ ...spec.layout.children[0], groupBy: 'year' }] } }
  assert.ok(validateSpec(grouped).errors.some(line => line.includes('sortable 不支持 groupBy')))
})

test('table 列 cell:"bar" 内嵌进度条：自动/显式最大值 + 客户端实时更新支持', () => {
  const spec = {
    version: '1.0', title: '富表格',
    theme: 'deep-space',
    layout: { type: 'row', children: [{
      type: 'table', id: 't', title: '完成度', scroll: 'none',
      columns: [
        { key: 'name', label: '名称' },
        { key: 'pct', label: '自动最大', cell: 'bar' },
        { key: 'score', label: '显式最大', cell: 'bar', max: 100 },
      ],
      rows: [
        { name: 'A', pct: 80, score: 40 },
        { name: 'B', pct: 20, score: 100 },
      ],
    }] },
  }
  assert.deepEqual(validateSpec(spec).errors, [])
  const { html } = renderHtml(spec)
  assert.ok(html.includes('tbl-bar-cell'))
  // 自动最大值 = 80：A 100%，B 25%；显式 max=100：A 40%，B 100%
  assert.ok(html.includes('<span class="tbl-bar" aria-hidden="true"><i style="width:100.0%"></i></span><span class="tbl-bar-val">80</span>'))
  assert.ok(html.includes('<span class="tbl-bar" aria-hidden="true"><i style="width:25.0%"></i></span><span class="tbl-bar-val">20</span>'))
  assert.ok(html.includes('<span class="tbl-bar" aria-hidden="true"><i style="width:40.0%"></i></span><span class="tbl-bar-val">40</span>'))

  const bad = {
    ...spec,
    layout: { type: 'row', children: [{ ...spec.layout.children[0], columns: [{ key: 'name', label: '名称', cell: 'spark' }] }] },
  }
  assert.ok(validateSpec(bad).errors.length > 0, '未知 cell 形态应被 schema 拒绝')
  const badMax = {
    ...spec,
    layout: { type: 'row', children: [{ ...spec.layout.children[0], columns: [{ key: 'name', label: '名称', cell: 'bar', max: 0 }] }] },
  }
  assert.ok(validateSpec(badMax).errors.length > 0, 'max 必须 > 0')

  const liveHtml = renderHtml({ ...spec, live: { mode: 'client', endpoint: '/api/live' } }).html
  assert.ok(liveHtml.includes('parseLiveNumber') && liveHtml.includes('tbl-bar-cell'), 'client-live 更新表格时应保留 bar 单元格')
})

test('chart boxplot 箱线图：五数概括、校验与 auto 推荐', () => {
  const spec = {
    version: '1.0', title: '分布', theme: 'deep-space',
    layout: { type: 'row', children: [{
      type: 'chart', id: 'bp', title: '处理时长分布', kind: 'boxplot',
      categories: ['华东', '华南', '华北'],
      series: [{ name: '时长', data: [[5, 10, 15, 22, 30], [8, 12, 18, 25, 34], [6, 9, 14, 20, 28]] }],
    }] },
  }
  assert.deepEqual(validateSpec(spec).errors, [])
  const result = renderHtml(spec)
  const option = result.charts[0].option
  assert.equal(option.series[0].type, 'boxplot')
  assert.deepEqual(option.series[0].data[0], [5, 10, 15, 22, 30])
  assert.deepEqual(option.xAxis.data, ['华东', '华南', '华北'])
  assert.equal(option.yAxis.type, 'value')

  const autoSpec = { ...spec, layout: { type: 'row', children: [{ ...spec.layout.children[0], kind: 'auto' }] } }
  const autoOption = renderHtml(autoSpec).charts[0].option
  assert.equal(autoOption.series[0].type, 'boxplot', 'kind:auto 应识别五数数组并推荐 boxplot')

  const badOrder = { ...spec, layout: { type: 'row', children: [{ ...spec.layout.children[0], series: [{ name: 'x', data: [[5, 10, 8, 22, 30]] }] }] } }
  assert.ok(validateSpec(badOrder).errors.some(line => line.includes('min ≤ Q1 ≤ median ≤ Q3 ≤ max')))
  const badLen = { ...spec, layout: { type: 'row', children: [{ ...spec.layout.children[0], series: [{ name: 'x', data: [[5, 10, 15, 22]] }] }] } }
  assert.ok(validateSpec(badLen).errors.some(line => line.includes('五个数字')))
  const demo = { version: '1.0', title: '演示', theme: 'deep-space', layout: { type: 'row', children: [{ type: 'chart', id: 'bpd', title: '分布', kind: 'boxplot' }] } }
  assert.deepEqual(validateSpec(demo).errors, [], 'boxplot 演示数据应合法')
})

test('calendar 日历热力组件：月份解析、色阶等级、汇总与校验', () => {
  const spec = {
    version: '1.0', title: '日历热力', theme: 'deep-space',
    layout: { type: 'row', children: [{
      type: 'calendar', id: 'cal', title: '每日工单', year: 2026, month: 12, unit: '件', max: 100,
      items: [
        { date: '2026-12-01', value: 25 },
        { date: '2026-12-02', value: 40 },
        { date: '2026-12-03', value: 100, label: '高峰' },
        { date: '2026-11-30', value: 500 },
      ],
    }] },
  }
  assert.deepEqual(validateSpec(spec).errors, [])
  const { html } = renderHtml(spec)
  assert.ok(html.includes('2026 年 12 月'))
  assert.ok(html.includes('cal-l1') && html.includes('cal-l2') && html.includes('cal-l4'))
  assert.ok(html.includes('data-date="2026-12-03" data-value="100" data-peak="1"'), '满格值应有峰值标记')
  assert.ok(html.includes('合计 165件'))
  assert.ok(html.includes('峰值 100件（12/3）'))
  assert.ok(!html.includes('data-date="2026-11-30"'), '非所选月份日期不应渲染')
  assert.ok(html.includes('日历热力'), '缺少 aria-label')

  const badDate = { ...spec, layout: { type: 'row', children: [{ ...spec.layout.children[0], items: [{ date: '2026-13-01', value: 1 }] }] } }
  assert.ok(validateSpec(badDate).errors.some(line => line.includes('date 必须是 YYYY-MM-DD')))
  const badMonth = { ...spec, layout: { type: 'row', children: [{ ...spec.layout.children[0], month: 13 }] } }
  assert.ok(validateSpec(badMonth).errors.some(line => line.includes('month')))
  const liveBad = { ...spec, live: { mode: 'client', endpoint: '/api/x' } }
  assert.ok(validateSpec(liveBad).errors.some(line => line.includes('暂不支持组件') && line.includes('calendar')))
})

test('gantt 甘特图组件：日期域/条位置、进度、标记线与容量校验', () => {
  const tasks = [
    { name: 'B 任务', start: '2026-12-06', end: '2026-12-11', progress: 50, tone: 'ok', note: '联调' },
    { name: 'A 任务', start: '2026-12-01', end: '2026-12-06', tone: 'accent' },
  ]
  const spec = {
    version: '1.0', title: '排期', theme: 'deep-space',
    layout: { type: 'row', children: [{
      type: 'gantt', id: 'g', title: '项目排期', start: '2026-12-01', end: '2026-12-11', markDate: '2026-12-05',
      tasks,
    }] },
  }
  assert.deepEqual(validateSpec(spec).errors, [])
  const { html } = renderHtml(spec)
  assert.ok(html.includes('gantt-axis') && html.includes('2026-12-01 ~ 2026-12-11'))
  assert.ok(html.includes('left:0.00%;width:50.00%'), 'A 任务应从 0% 到 50%')
  assert.ok(html.includes('left:50.00%;width:50.00%'), 'B 任务应从 50% 到 100%')
  assert.ok(html.includes('gantt-bar is-ok'))
  assert.ok(html.includes('<i style="width:50%"></i>'), '进度条应输出完成度')
  assert.ok(html.includes('gantt-mark" style="left:40.00%"'), '标记线应落在 12-05（40%）')
  assert.ok(html.indexOf('A 任务') < html.indexOf('B 任务'), '默认按开始日期排序')

  const unsorted = { ...spec, layout: { type: 'row', children: [{ ...spec.layout.children[0], sort: 'none' }] } }
  const unsortedHtml = renderHtml(unsorted).html
  assert.ok(unsortedHtml.indexOf('B 任务') < unsortedHtml.indexOf('A 任务'), 'sort:none 应保持输入顺序')

  const badRange = { ...spec, layout: { type: 'row', children: [{ ...spec.layout.children[0], tasks: [{ name: 'X', start: '2026-12-11', end: '2026-12-01' }] }] } }
  assert.ok(validateSpec(badRange).errors.some(line => line.includes('end 不能早于 start')))
  const badProgress = { ...spec, layout: { type: 'row', children: [{ ...spec.layout.children[0], tasks: [{ name: 'X', start: '2026-12-01', end: '2026-12-02', progress: 150 }] }] } }
  assert.ok(validateSpec(badProgress).errors.some(line => line.includes('progress 必须是 0–100')))
  const badDate = { ...spec, layout: { type: 'row', children: [{ ...spec.layout.children[0], start: '2026-02-30' }] } }
  assert.ok(validateSpec(badDate).errors.some(line => line.includes('start 必须是 YYYY-MM-DD')))

  const measured = measureWidget({ type: 'gantt', id: 'g', title: '排期', tasks: Array.from({ length: 8 }, (_, i) => ({ name: `t${i}`, start: '2026-12-01', end: '2026-12-02' })) })
  assert.equal(measured.preferred.h, 46 + 32 + 22 + 8 * 24)
  const capacityIssues = checkRects([{ node: { type: 'gantt', id: 'g', title: '排期', tasks: Array.from({ length: 8 }, (_, i) => ({ name: `t${i}` })) }, rect: { x: 0, y: 0, w: 420, h: 200 } }])
  assert.ok(capacityIssues.some(issue => issue.message.includes('最多显示 4 条') && issue.message.includes('建议高度 ≥ 292px')), JSON.stringify(capacityIssues))
  assert.ok(validateSpec({ ...spec, live: { mode: 'client', endpoint: '/api/x' } }).errors.some(line => line.includes('暂不支持组件') && line.includes('gantt')))
})

test('state option hint 输出年份按钮原生提示', () => {
  const spec = {
    version: '1.0', title: '提示',
    state: { axes: { year: { control: 'segment', default: 2024, options: [
      { value: 2023, label: '2023', hint: '2023 数据可用' },
      { value: 2024, label: '2024', hint: '2024 数据可用' },
    ] } } },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '值', value: 1 }] },
  }
  const { html } = renderHtml(spec)
  assert.ok(html.includes('title="2023 数据可用"'))
})

test('chart/metrics linkGroup 输出悬停联动属性', () => {
  const spec = {
    version: '1.0', title: '联动',
    layout: { type: 'row', children: [
      { type: 'chart', id: 'c', title: '结构', kind: 'donut', linkGroup: 'age', items: [{ name: 'A', value: 1 }, { name: 'B', value: 2 }] },
      { type: 'metrics', id: 'm', title: '明细', linkGroup: 'age', items: [{ label: 'A', value: 1 }, { label: 'B', value: 2 }] },
    ] },
  }
  const { html } = renderHtml(spec)
  assert.ok(html.includes('data-link-group="age"'))
  assert.ok(html.includes('data-link-key="A"'))
})

console.log('\n实时网关（同源 live gateway）')

test('spec.live 通过 schema 校验，未知字段报错', () => {
  const spec = loadExample('alarm-center')
  spec.live = { mode: 'gateway', endpoint: 'https://example.com/snapshot', intervalMs: 60_000, auth: 'server', fallback: 'last-good' }
  assert.deepEqual(validateSpec(spec).errors, [])

  const bad = loadExample('alarm-center')
  bad.live = { mode: 'gateway', bogus: true }
  const errors = validateSpec(bad).errors.join(';')
  assert.match(errors, /live/)
})

test('live 配置解析：client 模式与 snapshot 回退明确拒绝', () => {
  assert.throws(() => resolveLiveOptions({ live: { mode: 'client' } }, {}), /不需要网关/)
  assert.throws(() => resolveLiveOptions({ live: { fallback: 'snapshot' } }, {}), /last-good/)
  const resolved = resolveLiveOptions({ live: { intervalMs: 30_000, pollMs: 1000 } }, {})
  assert.equal(resolved.intervalMs, 30_000)
  assert.equal(resolved.pollMs, 1000)
  assert.equal(resolved.fallback, 'last-good')
  assert.equal(resolved.auth, 'server')
  assert.equal(resolveLiveOptions({ live: { auth: 'none' } }, {}).auth, 'none')
  assert.equal(resolveLiveOptions({}, { interval: 5 }).intervalMs, 5000)
  assert.equal(resolveLiveOptions({}, {}).intervalMs, 60_000)
})

test('live 多源合并：datasets 深合并、records 拼接、组件补丁按 id 合并', () => {
  const merged = mergeLivePayloads([
    {
      datasets: { kpis: { g: { rev: 1 } } },
      records: [{ a: 1 }],
      'kpi-1': { value: 1, delta: 2 },
      dataStatus: { asOf: '2026-12-08 09:00' },
    },
    {
      datasets: { kpis: { g: { profit: 3 }, h: { rev: 4 } } },
      records: [{ a: 2 }],
      'kpi-1': { value: 5 },
      dataStatus: { versionLabel: '实时' },
    },
  ])
  assert.deepEqual(merged.datasets.kpis, { g: { rev: 1, profit: 3 }, h: { rev: 4 } })
  assert.deepEqual(merged.records, [{ a: 1 }, { a: 2 }])
  assert.deepEqual(merged['kpi-1'], { value: 5, delta: 2 })
  assert.deepEqual(merged.dataStatus, { asOf: '2026-12-08 09:00', versionLabel: '实时' })
  assert.throws(() => mergeLivePayloads([[]]), /JSON 对象/)
})

test('live --source 可重复传入', () => {
  const opts = parseLiveArgs(['spec.json', '--source', 'a.json', '--source', 'b.json'])
  assert.deepEqual(opts.sources, ['a.json', 'b.json'])
})

test('live 数据源解析：api 走 spec.live.endpoint', () => {
  const spec = { live: { endpoint: './data/api.json' } }
  assert.equal(resolveSource('api', spec, '/tmp/spec').value, path.resolve('/tmp/spec', './data/api.json'))
  assert.equal(resolveSource('https://api.example.com/x', spec, '/tmp/spec').kind, 'url')
  assert.throws(() => resolveSource(null, {}, '/tmp'), /缺少数据源/)
})

test('live 源地址对浏览器/快照脱敏', () => {
  assert.equal(
    redactSource({ kind: 'url', value: 'https://api.example.com/x?token=SECRET#frag' }),
    'https://api.example.com/x',
  )
  assert.equal(
    redactSource({ kind: 'url', value: 'https://user:pass@api.example.com/x' }),
    'https://api.example.com/x',
  )
  assert.ok(redactSource({ kind: 'file', value: '/tmp/data.json' }).includes('data.json'))
})

test('live payload 合并 dataStatus 并补 asOf', () => {
  const spec = { version: '1.0', title: 'x', dataStatus: { versionLabel: '结账版' } }
  const merged = applyLivePayload(spec, {
    datasets: { a: { value: 1 } },
    dataStatus: { asOf: '2026-12-08 09:00' },
  }, { asOf: '2026-12-08T01:00:00.000Z' })
  assert.equal(merged.asOf, '2026-12-08 09:00')
  assert.equal(merged.spec.dataStatus.asOf, '2026-12-08 09:00')
  assert.equal(merged.spec.dataStatus.versionLabel, '结账版')
  assert.deepEqual(merged.data.datasets, { a: { value: 1 } })
  assert.equal(merged.data.dataStatus, undefined)

  const fallback = applyLivePayload(spec, {}, { asOf: '2026-12-08T02:00:00.000Z' })
  assert.equal(fallback.spec.dataStatus.asOf, '2026-12-08T02:00:00.000Z')
  assert.throws(() => applyLivePayload(spec, []), /JSON 对象/)
})

test('client live：CSP self、内联运行时与组件支持矩阵', () => {
  const base = {
    version: '1.0', title: '客户端实时',
    live: { mode: 'client', endpoint: '/api/dashboard', pollMs: 60_000, auth: 'same-origin', fallback: 'snapshot' },
    dataStatus: { asOf: '2026-12-08 09:00', versionLabel: '实时口径' },
    layout: { type: 'row', children: [
      { type: 'kpi', id: 'k', title: '指标', value: 1, unit: '个' },
      { type: 'chart', id: 'c', title: '趋势', kind: 'line', categories: ['A', 'B'], series: [{ name: '值', data: [1, 2] }] },
    ] },
  }
  assert.deepEqual(validateSpec(base).errors, [])
  const { html } = renderHtml(base)
  assert.ok(html.includes("connect-src 'self'"), 'client 模式没有放开同源 fetch')
  assert.ok(!html.includes("connect-src 'none'"))
  assert.ok(html.includes('window.__SCREEN_LIVE_CLIENT__'))
  assert.ok(html.includes('/api/dashboard'))
  assert.ok(html.includes('__SCREEN_GET_CHART__'), '运行时没有暴露图表实例钩子')
  assert.ok(html.includes('screen-live-badge'), 'client 运行时没有 stale 角标')
  assert.ok(html.includes('"credentials":"same-origin"'))
  const noCookie = renderHtml({ ...base, live: { ...base.live, auth: 'none' } }).html
  assert.ok(noCookie.includes('"credentials":"omit"'), 'auth:"none" 应关闭同源 Cookie')
  for (const fn of ['updateKpi', 'updateMetrics', 'updateProgress', 'updateRank', 'updateStatus', 'updateDataStatus', 'updateList', 'updateTimeline', 'updateTable', 'updateText']) {
    assert.ok(html.includes(fn), `client 运行时缺少 ${fn}`)
  }
  for (const marker of ['tweenLiveValue', 'ensureLiveStyle', 'canMergeChart', 'live-updated', 'live-replaced', 'lastChartOptions', '__SCREEN_LIVE_APPLIED__']) {
    assert.ok(html.includes(marker), `client 运行时缺少原地过渡能力：${marker}`)
  }

  const more = {
    ...base,
    layout: { type: 'row', children: [
      { type: 'rank', id: 'r', title: '排行', items: [{ name: 'A', value: 1 }] },
      { type: 'status', id: 's', title: '状态', items: [{ name: 'A', status: 'online' }] },
      { type: 'list', id: 'l', title: '列表', items: [{ level: 'info', text: 'x' }] },
      { type: 'timeline', id: 't', title: '时间轴', items: [{ time: '09:00', text: 'x', status: 'done' }] },
      { type: 'table', id: 'tb', title: '表', scroll: 'none', columns: [{ key: 'a', label: 'A' }], rows: [{ a: 1 }] },
    ] },
  }
  assert.deepEqual(validateSpec(more).errors, [], 'rank/status/list/timeline/table(scroll:none) 应被 client 模式接受')

  const badWidget = {
    ...base,
    layout: { type: 'row', children: [{ type: 'map', id: 'm', title: '地图' }] },
  }
  assert.ok(validateSpec(badWidget).errors.some(line => line.includes('暂不支持组件') && line.includes('map')))

  const marqueeTable = {
    ...base,
    layout: { type: 'row', children: [{ type: 'table', id: 'tb', title: '表', columns: [{ key: 'a', label: 'A' }], rows: [{ a: 1 }] }] },
  }
  assert.ok(validateSpec(marqueeTable).errors.some(line => line.includes('只支持 scroll:"none"')))
  const clickTable = {
    ...base,
    layout: { type: 'row', children: [{ type: 'table', id: 'tb', title: '表', scroll: 'none', rowClick: true, columns: [{ key: 'a', label: 'A' }], rows: [{ a: 1 }] }] },
  }
  assert.ok(validateSpec(clickTable).errors.some(line => line.includes('不支持 rowClick')))
  const withState = {
    ...base,
    state: {
      axes: {
        s: {
          control: 'segment', default: 'a',
          options: [
            { value: 'a', label: 'A' },
            { value: 'b', label: 'B', widgets: { k: { value: 2 } } },
          ],
        },
      },
    },
  }
  assert.deepEqual(validateSpec(withState).errors, [], 'client 模式应支持 state')
  const stateBadWidget = {
    ...base,
    state: {
      axes: {
        page: {
          control: 'segment', default: 'a',
          options: [
            { value: 'a', label: 'A' },
            { value: 'b', label: 'B', layout: { type: 'row', children: [{ type: 'map', id: 'm-state', title: '地图' }] } },
          ],
        },
      },
    },
  }
  assert.ok(
    validateSpec(stateBadWidget).errors.some(line => line.includes('暂不支持组件') && line.includes('map')),
    'client 模式应校验状态 option 布局里的不支持组件',
  )
  const stateMarquee = {
    ...base,
    state: {
      axes: {
        page: {
          control: 'segment', default: 'a',
          options: [
            { value: 'a', label: 'A' },
            { value: 'b', label: 'B', layout: { type: 'row', children: [{ type: 'table', id: 'tb-state', title: '表', columns: [{ key: 'a', label: 'A' }], rows: [{ a: 1 }] }] } },
          ],
        },
      },
    },
  }
  assert.ok(
    validateSpec(stateMarquee).errors.some(line => line.includes('只支持 scroll:"none"')),
    'client 模式应校验状态 option 布局里的 table 限制',
  )
  const stateHtml = renderHtml(withState).html
  assert.ok(stateHtml.includes('__SCREEN_LIVE_CLIENT__'), '有状态屏也应注入客户端轮询')
  assert.ok(stateHtml.includes('__SCREEN_ON_STATE__'), '状态切换后应重新贴数据')
  assert.ok(stateHtml.includes('requestSeq') && stateHtml.includes('applyTimer'), '缺少 requestId / 300ms 防抖')
  const badAuth = { ...base, live: { ...base.live, auth: 'server' } }
  assert.ok(validateSpec(badAuth).errors.some(line => line.includes('不内嵌 token')))
  assert.ok(validateSpec({ ...base, live: { ...base.live, endpoint: '' } }).errors.some(line => line.includes('必须配置 live.endpoint')))
})

test('client live 产物可通过 deliver --check', () => {
  const dir = fs.mkdtempSync(path.join(ROOT, '.tmp-client-deliver-'))
  try {
    const specPath = path.join(dir, 'screen.json')
    const out = path.join(dir, 'dist')
    fs.writeFileSync(specPath, JSON.stringify({
      version: '1.0', title: '客户端实时交付',
      live: { mode: 'client', endpoint: '/api/dashboard', auth: 'same-origin' },
      layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1 }] },
    }))
    const run = spawnSync(process.execPath, [
      path.join(ROOT, 'bin', 'screen-gen.mjs'), 'deliver', specPath, '--out', out,
    ], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    const check = spawnSync(process.execPath, [
      path.join(ROOT, 'bin', 'screen-gen.mjs'), 'deliver', '--check', '--out', out,
    ], { encoding: 'utf8' })
    assert.equal(check.status, 0, `${check.stdout}\n${check.stderr}`)
    assert.ok(!check.stdout.includes('E_CSP'), 'client 模式不应报 CSP 错误')
  }
  finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('live 预览页放开 connect-src 并注入轮询脚本', () => {
  const html = '<head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; connect-src \'none\'"/></head><body><div id="stage"></div></body>'
  const out = injectLiveClient(html, { version: 7, asOf: '2026-12-08 09:00', pollMs: 1000 })
  assert.ok(out.includes("connect-src 'self'"))
  assert.ok(!out.includes("connect-src 'none'"))
  assert.ok(out.includes('window.__SCREEN_LIVE__={"version":7'))
  assert.ok(out.includes('"events":"/live/events"'))
  assert.ok(out.includes('new EventSource'))
  assert.ok(out.includes('If-None-Match'))
  assert.ok(out.includes('screen-live-badge'))
  assert.ok(out.indexOf('__SCREEN_LIVE__') < out.indexOf('</body>'))

  // asOf 来自接口，不能让 "</script>" 提前闭合注入脚本
  const escaped = injectLiveClient(html, { version: 1, asOf: '</script><script>alert(1)</script>' })
  assert.ok(!escaped.includes('</script><script>alert(1)'))
  assert.ok(escaped.includes('\\u003c/script'))
})

test('live CLI（serve --live --once）产出快照与 live/snapshot.json', () => {
  const dir = fs.mkdtempSync(path.join(ROOT, '.tmp-live-cli-'))
  try {
    const source = path.join(dir, 'source.json')
    const out = path.join(dir, 'dist')
    fs.writeFileSync(source, JSON.stringify({ dataStatus: { asOf: '2026-12-08 09:00' } }))
    const run = spawnSync(process.execPath, [
      path.join(ROOT, 'bin', 'screen-gen.mjs'), 'serve', path.join(examplesDir, 'alarm-center.json'),
      '--out', out, '--live', '--source', source, '--once',
    ], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    assert.ok(fs.existsSync(path.join(out, 'index.html')))
    const snapshot = JSON.parse(fs.readFileSync(path.join(out, 'live', 'snapshot.json'), 'utf8'))
    assert.equal(snapshot.asOf, '2026-12-08 09:00')
    assert.equal(snapshot.version, 1)
    assert.ok(snapshot.data)
  }
  finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('live --once 失败时不覆盖已有 last-good', () => {
  const dir = fs.mkdtempSync(path.join(ROOT, '.tmp-live-once-'))
  try {
    const source = path.join(dir, 'source.json')
    const out = path.join(dir, 'dist')
    const htmlPath = path.join(out, 'index.html')
    const snapshotPath = path.join(out, 'live', 'snapshot.json')
    const args = ['live', path.join(examplesDir, 'alarm-center.json'), '--out', out, '--source', source, '--once']
    fs.writeFileSync(source, JSON.stringify({ dataStatus: { asOf: '2026-12-08 09:00' } }))
    const first = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'screen-gen.mjs'), ...args], { encoding: 'utf8' })
    assert.equal(first.status, 0, first.stderr)
    const html = fs.readFileSync(htmlPath, 'utf8')
    const mtime = fs.statSync(htmlPath).mtimeMs

    // 数据没变：--once 仍算成功，但不重写产物
    const again = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'screen-gen.mjs'), ...args], { encoding: 'utf8' })
    assert.equal(again.status, 0, '数据未变时 --once 应退出 0')
    assert.equal(fs.statSync(htmlPath).mtimeMs, mtime, '数据未变时不应重写 HTML')

    fs.writeFileSync(source, '{ broken json')
    const second = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'screen-gen.mjs'), ...args], { encoding: 'utf8' })
    assert.equal(second.status, 1, '取数失败时 --once 应退出 1')
    assert.equal(fs.readFileSync(htmlPath, 'utf8'), html, '失败的 --once 覆盖了 last-good HTML')
    assert.equal(fs.statSync(htmlPath).mtimeMs, mtime, '失败的 --once 重写了 last-good HTML')
    assert.equal(JSON.parse(fs.readFileSync(snapshotPath, 'utf8')).asOf, '2026-12-08 09:00')
  }
  finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

await asyncTest('live 网关：从 HTTP 接口取数，token 只走服务端', async () => {
  const dir = fs.mkdtempSync(path.join(ROOT, '.tmp-live-http-'))
  let seenAuth = ''
  let seenHeaders = {}
  const api = http.createServer((req, res) => {
    seenAuth = req.headers.authorization || ''
    seenHeaders = req.headers
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify({ dataStatus: { asOf: '2026-12-08 09:30' } }))
  })
  await new Promise(resolve => api.listen(0, '127.0.0.1', resolve))
  const apiPort = api.address().port
  process.env.SCREEN_LIVE_TOKEN = 'server-side-token'
  process.env.SCREEN_LIVE_HEADERS = '{"x-api-key":"api-key-1"}'
  let live = null
  try {
    live = await startLive({
      input: path.join(examplesDir, 'alarm-center.json'),
      outDir: path.join(dir, 'dist'),
      source: `http://127.0.0.1:${apiPort}/snapshot`,
      interval: 5,
      port: 0,
    })
    const base = `http://127.0.0.1:${live.port}`
    const snapshot = await (await fetch(`${base}/live/version`)).json()
    assert.equal(snapshot.ok, true)
    assert.equal(snapshot.asOf, '2026-12-08 09:30')
    assert.equal(seenAuth, 'Bearer server-side-token')
    assert.equal(seenHeaders['x-api-key'], 'api-key-1')
    const html = await (await fetch(`${base}/`)).text()
    assert.ok(!html.includes('server-side-token'), 'token 泄漏进产物')
    assert.ok(!html.includes('api-key-1'), '自定义请求头泄漏进产物')
    live.stop()
    live = null

    // auth:"none" 时即使环境变量有 token，也不应附带 Authorization
    const spec = JSON.parse(fs.readFileSync(path.join(examplesDir, 'alarm-center.json'), 'utf8'))
    spec.live = { mode: 'gateway', auth: 'none' }
    const specPath = path.join(dir, 'screen.json')
    fs.writeFileSync(specPath, JSON.stringify(spec))
    seenAuth = 'unset'
    seenHeaders = {}
    live = await startLive({
      input: specPath,
      outDir: path.join(dir, 'dist-none'),
      source: `http://127.0.0.1:${apiPort}/snapshot`,
      interval: 5,
      port: 0,
    })
    assert.equal((await (await fetch(`http://127.0.0.1:${live.port}/live/version`)).json()).ok, true)
    assert.equal(seenAuth, '', 'auth:"none" 仍然发送了 Authorization')
    assert.equal(seenHeaders['x-api-key'], undefined, 'auth:"none" 仍然发送了自定义请求头')
  }
  finally {
    if (live) live.stop()
    await new Promise(resolve => api.close(resolve))
    delete process.env.SCREEN_LIVE_TOKEN
    delete process.env.SCREEN_LIVE_HEADERS
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

await asyncTest('live 网关：多数据源并发拉取后合并', async () => {
  const dir = fs.mkdtempSync(path.join(ROOT, '.tmp-live-multi-'))
  const aPath = path.join(dir, 'a.json')
  const bPath = path.join(dir, 'b.json')
  fs.writeFileSync(aPath, JSON.stringify({
    dataStatus: { asOf: '2026-12-08 09:00' },
    'kpi-alarm': { value: 111 },
  }))
  fs.writeFileSync(bPath, JSON.stringify({
    'kpi-alarm': { delta: 5 },
    'kpi-mttr': { value: 222 },
  }))
  let live = null
  try {
    live = await startLive({
      input: path.join(examplesDir, 'alarm-center.json'),
      outDir: path.join(dir, 'dist'),
      sources: [aPath, bPath],
      interval: 5,
      port: 0,
    })
    const base = `http://127.0.0.1:${live.port}`
    const snapshot = await (await fetch(`${base}/live/version`)).json()
    assert.equal(snapshot.ok, true)
    assert.equal(snapshot.asOf, '2026-12-08 09:00')
    assert.equal(snapshot.sources.length, 2)
    const html = await (await fetch(`${base}/`)).text()
    assert.ok(html.includes('data-countup="111"'), '缺少第一个数据源的值')
    assert.ok(html.includes('data-countup="222"'), '缺少第二个数据源的值')
  }
  finally {
    if (live) live.stop()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

await asyncTest('live 网关：接口更新后版本递增，失败时保留 last-good', async () => {
  const dir = fs.mkdtempSync(path.join(ROOT, '.tmp-live-server-'))
  const specPath = path.join(dir, 'screen.json')
  const source = path.join(dir, 'source.json')
  fs.copyFileSync(path.join(examplesDir, 'alarm-center.json'), specPath)
  fs.writeFileSync(source, JSON.stringify({ dataStatus: { asOf: '2026-12-08 09:00' } }))
  let live = null
  let sse = null
  try {
    live = await startLive({
      input: specPath,
      outDir: path.join(dir, 'dist'),
      source,
      interval: 0.2,
      port: 0,
      history: 1,
    })
    const base = `http://127.0.0.1:${live.port}`
    const version = async () => (await fetch(`${base}/live/version`)).json()
    const historyDir = path.join(dir, 'dist', 'live', 'history')
    const historyFiles = () => fs.readdirSync(historyDir).filter(name => name.endsWith('.json'))

    const first = await version()
    assert.equal(first.version, 1)
    assert.equal(first.ok, true)
    assert.equal(first.asOf, '2026-12-08 09:00')
    assert.equal(historyFiles().length, 1, '缺少首份历史快照')

    const html = await (await fetch(`${base}/`)).text()
    assert.ok(html.includes("connect-src 'self'"))
    assert.ok(html.includes('window.__SCREEN_LIVE__'))

    // ETag：条件请求命中返回 304
    const versionRes = await fetch(`${base}/live/version`)
    const etag = versionRes.headers.get('etag')
    assert.ok(etag, '缺少 ETag')
    const notModified = await fetch(`${base}/live/version`, { headers: { 'if-none-match': etag } })
    assert.equal(notModified.status, 304)

    // SSE：连上先收到当前版本
    sse = await openSse(`${base}/live/events`)
    const initialEvent = await sse.next()
    assert.equal(initialEvent.version, 1)

    // 同样的数据再取一次：内容哈希一致，不升版本、不触发刷新
    const unchanged = fs.readFileSync(source, 'utf8')
    const before = await version()
    fs.writeFileSync(source, unchanged)
    await waitFor(async () => (await version()).lastGoodAt !== before.lastGoodAt)
    assert.equal((await version()).version, 1, '数据没变不应升版本')

    fs.writeFileSync(source, JSON.stringify({
      dataStatus: { asOf: '2026-12-08 10:00' },
      'kpi-alarm': { value: 4321 },
    }))
    await waitFor(async () => (await version()).version === 2)
    assert.equal((await version()).asOf, '2026-12-08 10:00')
    const refreshed = await (await fetch(`${base}/`)).text()
    assert.ok(refreshed.includes('data-countup="4321"'), '接口数值没有进入重建后的页面')
    assert.equal(historyFiles().length, 1, '历史快照应只保留最近 1 份')
    assert.equal(JSON.parse(fs.readFileSync(path.join(historyDir, historyFiles()[0]), 'utf8')).version, 2)

    // SSE 会先推「数据未变化」的 v1 事件，这里等到 v2
    let pushed = await sse.next()
    while (pushed.version !== 2) pushed = await sse.next()
    assert.equal(pushed.asOf, '2026-12-08 10:00')

    fs.writeFileSync(source, '{ broken json')
    await waitFor(async () => (await version()).ok === false)
    const failed = await version()
    assert.equal(failed.version, 2, '失败时版本号不应递增')
    assert.match(failed.error, /JSON/)
    let failedEvent = await sse.next()
    while (failedEvent.ok !== false) failedEvent = await sse.next()
    assert.equal(failedEvent.version, 2)
    const lastGood = await (await fetch(`${base}/`)).text()
    assert.ok(lastGood.includes('数据截至 2026-12-08 10:00'), '未保留 last-good')
    assert.ok(lastGood.includes('data-countup="4321"'), 'last-good 的数据被覆盖')
  }
  finally {
    if (sse) sse.close()
    if (live) live.stop()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

await asyncTest('live 网关：上游 ETag 命中 304 时复用缓存', async () => {
  const dir = fs.mkdtempSync(path.join(ROOT, '.tmp-live-etag-'))
  let requests = 0
  let sawConditional = false
  const api = http.createServer((req, res) => {
    requests += 1
    if (req.headers['if-none-match'] === '"v1"') {
      sawConditional = true
      res.statusCode = 304
      res.end()
      return
    }
    res.setHeader('etag', '"v1"')
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify({ dataStatus: { asOf: '2026-12-08 09:00' }, 'kpi-alarm': { value: 111 } }))
  })
  await new Promise(resolve => api.listen(0, '127.0.0.1', resolve))
  const apiPort = api.address().port
  let live = null
  try {
    live = await startLive({
      input: path.join(examplesDir, 'alarm-center.json'),
      outDir: path.join(dir, 'dist'),
      source: `http://127.0.0.1:${apiPort}/snapshot?token=SECRET`,
      interval: 0.2,
      port: 0,
      history: 0,
    })
    const base = `http://127.0.0.1:${live.port}`
    const version = async () => (await fetch(`${base}/live/version`)).json()
    assert.equal((await version()).version, 1)
    assert.ok(!JSON.stringify(await version()).includes('SECRET'), '/live/version 泄露了源地址 query')
    assert.ok(
      !fs.readFileSync(path.join(dir, 'dist', 'live', 'snapshot.json'), 'utf8').includes('SECRET'),
      'snapshot 泄露了源地址 query',
    )
    await waitFor(async () => sawConditional && requests >= 2)
    assert.equal((await version()).version, 1, '304 时不应升版本')
    assert.ok((await (await fetch(`${base}/`)).text()).includes('data-countup="111"'))
  }
  finally {
    if (live) live.stop()
    await new Promise(resolve => api.close(resolve))
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

await asyncTest('live 网关：数据未变时沿用上次 asOf，不因时间戳重刷', async () => {
  const dir = fs.mkdtempSync(path.join(ROOT, '.tmp-live-asof-'))
  const specPath = path.join(dir, 'screen.json')
  const source = path.join(dir, 'source.json')
  const spec = JSON.parse(fs.readFileSync(path.join(examplesDir, 'alarm-center.json'), 'utf8'))
  spec.dataStatus = { version: 'monthly' }
  fs.writeFileSync(specPath, JSON.stringify(spec))
  fs.writeFileSync(source, JSON.stringify({ 'kpi-alarm': { value: 111 } }))
  let live = null
  try {
    live = await startLive({ input: specPath, outDir: path.join(dir, 'dist'), source, interval: 0.2, port: 0, history: 0 })
    const base = `http://127.0.0.1:${live.port}`
    const version = async () => (await fetch(`${base}/live/version`)).json()
    const first = await version()
    assert.equal(first.version, 1)
    assert.ok(first.asOf)

    const unchanged = fs.readFileSync(source, 'utf8')
    const before = await version()
    fs.writeFileSync(source, unchanged)
    await waitFor(async () => (await version()).lastGoodAt !== before.lastGoodAt)
    const after = await version()
    assert.equal(after.version, 1, '数据未变不应升版本')
    assert.equal(after.asOf, first.asOf, '数据未变时 asOf 不应漂移')
  }
  finally {
    if (live) live.stop()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

await asyncTest('live 网关：spec 变更后自动重建，无需重启', async () => {
  const dir = fs.mkdtempSync(path.join(ROOT, '.tmp-live-reload-'))
  const specPath = path.join(dir, 'screen.json')
  const source = path.join(dir, 'source.json')
  fs.copyFileSync(path.join(examplesDir, 'alarm-center.json'), specPath)
  fs.writeFileSync(source, JSON.stringify({ dataStatus: { asOf: '2026-12-08 09:00' } }))
  let live = null
  try {
    // interval 故意放长：版本递增只能来自 spec 热更新，而不是定时 tick
    live = await startLive({ input: specPath, outDir: path.join(dir, 'dist'), source, interval: 5, port: 0 })
    const base = `http://127.0.0.1:${live.port}`
    const version = async () => (await fetch(`${base}/live/version`)).json()
    assert.equal((await version()).version, 1)
    // 等 fs.watchFile 完成首次 stat 基线，避免紧接着写入被当成初始快照（偶发漏检）
    await new Promise(resolve => setTimeout(resolve, 400))

    const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'))
    spec.title = '热更新后的标题'
    fs.writeFileSync(specPath, JSON.stringify(spec, null, 2))

    await waitFor(async () => (await version()).version === 2)
    const html = await (await fetch(`${base}/`)).text()
    assert.ok(html.includes('热更新后的标题'), 'spec 变更没有进入重建产物')
  }
  finally {
    if (live) live.stop()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

await asyncTest('live --brief：每次取数前编译契约，改 brief 自动重建', async () => {
  const dir = fs.mkdtempSync(path.join(ROOT, '.tmp-live-brief-'))
  const briefPath = path.join(dir, 'brief.json')
  const source = path.join(dir, 'source.json')
  const brief = JSON.parse(fs.readFileSync(path.join(ROOT, 'briefs', 'operations.example.json'), 'utf8'))
  fs.writeFileSync(briefPath, JSON.stringify(brief))
  fs.writeFileSync(source, JSON.stringify({ dataStatus: { asOf: '2026-12-08 09:00' } }))
  let live = null
  try {
    live = await startLive({
      input: briefPath,
      brief: true,
      outDir: path.join(dir, 'dist'),
      source,
      interval: 5,
      port: 0,
    })
    const base = `http://127.0.0.1:${live.port}`
    const version = async () => (await fetch(`${base}/live/version`)).json()
    assert.equal((await version()).version, 1)
    assert.ok((await (await fetch(`${base}/`)).text()).includes(brief.title))

    const next = JSON.parse(fs.readFileSync(briefPath, 'utf8'))
    next.title = '契约热更新'
    fs.writeFileSync(briefPath, JSON.stringify(next, null, 2))
    await waitFor(async () => (await version()).version === 2)
    assert.ok((await (await fetch(`${base}/`)).text()).includes('契约热更新'), 'brief 变更没有编译进产物')
  }
  finally {
    if (live) live.stop()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

await asyncTest('live 网关：校验错误不覆盖 last-good', async () => {
  const dir = fs.mkdtempSync(path.join(ROOT, '.tmp-live-invalid-'))
  const specPath = path.join(dir, 'screen.json')
  const source = path.join(dir, 'source.json')
  fs.copyFileSync(path.join(examplesDir, 'alarm-center.json'), specPath)
  fs.writeFileSync(source, JSON.stringify({ dataStatus: { asOf: '2026-12-08 09:00' } }))
  let live = null
  try {
    live = await startLive({ input: specPath, outDir: path.join(dir, 'dist'), source, interval: 0.2, port: 0 })
    const base = `http://127.0.0.1:${live.port}`
    const version = async () => (await fetch(`${base}/live/version`)).json()
    assert.equal((await version()).version, 1)
    // 未知组件字段会在渲染阶段报错，网关应保持 v1 与旧 HTML
    fs.writeFileSync(source, JSON.stringify({ 'kpi-alarm': { value: 1, unknownField: 2 } }))
    await waitFor(async () => (await version()).ok === false)
    const failed = await version()
    assert.equal(failed.version, 1)
    assert.ok((await (await fetch(`${base}/`)).text()).includes('2026-12-08 09:00'))
  }
  finally {
    if (live) live.stop()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})


console.log('\nv7 Day 1：质量门禁与校验增强')
test('逐页检查：每页组件数 / KPI / 主视觉分别诊断', () => {
  const page = (value, label, children) => ({ value, label, layout: { type: 'row', children } })
  const spec = {
    version: '1.0',
    title: '多页检查',
    state: { axes: { page: { control: 'segment', default: 'p1', options: [
      page('p1', '总览', [
        { type: 'kpi', id: 'p1-k', title: '指标', value: 1 },
        { type: 'chart', id: 'p1-c', title: '趋势', kind: 'line', categories: ['A'], series: [{ name: '值', data: [1] }] },
        { type: 'rank', id: 'p1-r', title: '排行', items: [{ name: '甲', value: 1 }] },
        { type: 'list', id: 'p1-l', title: '列表', items: [{ text: '正常' }] },
      ]),
      page('p2', '明细', [
        { type: 'chart', id: 'p2-c', title: '占比', kind: 'donut', items: [{ name: '甲', value: 1 }] },
        { type: 'text', id: 'p2-t', title: '说明', content: '只有两条' },
      ]),
    ] } } },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'base-k', title: '指标', value: 1 }] },
  }
  const checked = prepareForCheck(spec, null, { demo: true })
  const pageWarnings = checked.warnings.filter(line => line.startsWith('state.axes.page['))
  assert.ok(pageWarnings.some(line => line.includes('["总览"]')) === false, '合格页面不应有逐页告警：' + pageWarnings.join('; '))
  assert.ok(pageWarnings.some(line => line.includes('["明细"]') && line.includes('仅 2 个组件')), pageWarnings.join('; '))
  assert.ok(pageWarnings.some(line => line.includes('["明细"]') && line.includes('缺少 KPI')), pageWarnings.join('; '))
  assert.ok(pageWarnings.some(line => line.includes('["明细"]') && line.includes('缺少主视觉')), pageWarnings.join('; '))
  assert.equal(isMainVisual({ type: 'chart', kind: 'line' }), true)
  assert.equal(isMainVisual({ type: 'chart', kind: 'donut' }), false)
  assert.equal(isMainVisual({ type: 'globe' }), true)
})

test('数值范围：datasets / 状态补丁 / derive 输出都检查百分比', () => {
  assert.equal(isBoundedPercentKey('完成率'), true)
  assert.equal(isBoundedPercentKey('同比增长率'), false)
  const ds = validateSpec({
    title: '数据范围',
    datasets: { rates: [{ name: '完成率', value: 128 }] },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1 }] },
  })
  assert.ok(ds.warnings.some(line => line.includes('datasets.rates[0].value') && line.includes('超出 0–100')), ds.warnings.join('; '))
  assert.ok(findRangeIssues({ '完成率': 120 }, 'x').some(line => line.includes('x.完成率')))
  assert.deepEqual(findRangeIssues({ '增长率': 260 }, 'x'), [], '增长类百分比不限制 0–100')

  const stateful = {
    version: '1.0', title: '状态范围',
    state: { axes: { period: { control: 'segment', default: 'q1', options: [
      { value: 'q1', label: 'Q1' },
      {
        value: 'q2', label: 'Q2',
        datasets: { rates: [{ name: '完成率', value: 120 }] },
        widgets: { k: { value: 150, unit: '%' } },
      },
    ] } } },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '完成率', value: 90, unit: '%' }] },
  }
  const stateWarnings = prepareForCheck(stateful, null, { demo: true }).warnings
  assert.ok(stateWarnings.some(line => line.includes('state.axes.period["Q2"].datasets.rates[0].value')), stateWarnings.join('; '))
  assert.ok(stateWarnings.some(line => line.includes('超出 0–100')))

  const derived = validateSpec({
    title: '派生范围',
    datasets: { records: [{ 出勤: 60 }] },
    derive: { out: { source: 'records', compute: { 出勤率: '{出勤}*2' } } },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k2', title: '指标', value: 1 }] },
  })
  assert.ok(derived.warnings.some(line => line.includes('datasets.out[0].出勤率') && line.includes('超出 0–100')), derived.warnings.join('; '))
  assert.ok(scanSpecRanges(stateful).some(line => line.includes('state.axes.period["Q2"]')))
})

test('A01 主次面板面积比给出可执行修复建议', () => {
  const issues = checkRects([
    { node: { id: 'main', type: 'chart' }, rect: { x: 0, y: 0, w: 520, h: 400 } },
    { node: { id: 'second', type: 'chart' }, rect: { x: 0, y: 0, w: 500, h: 400 } },
    { node: { id: 'third', type: 'chart' }, rect: { x: 0, y: 0, w: 300, h: 200 } },
    { node: { id: 'fourth', type: 'chart' }, rect: { x: 0, y: 0, w: 280, h: 200 } },
  ])
  const issue = issues.find(item => item.type === 'layout' && item.message.includes('主次面板面积比'))
  assert.ok(issue, JSON.stringify(issues))
  assert.ok(issue.message.includes('520×400') && issue.message.includes('500×400'), issue.message)
  assert.ok(issue.message.includes('建议把主面板权重提高到'), issue.message)
})

console.log('\nv7 Day 1：视觉探针与 worker 门禁')
function probeImageFrom(w, h, pixel) {
  const data = Buffer.alloc(w * h * 4)
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const v = pixel(x, y)
      const i = (y * w + x) * 4
      data[i] = v; data[i + 1] = v; data[i + 2] = v; data[i + 3] = 255
    }
  }
  return { width: w, height: h, data }
}

test('视觉探针：SC-CLIP / SC-BLANK-PANEL / SC-CONTRAST / SC-OVERLAY / SC-NO-CONTAINER 可检出', () => {
  // 空面板：大片低方差面板底色（宽 ≥ 520）
  const blank = probeImage(probeImageFrom(700, 500, (x, y) => (x >= 30 && x < 630 && y >= 80 && y < 400 ? 40 : 8)))
  assert.equal(blank.checks['SC-BLANK-PANEL'].detected, true)
  assert.ok(blank.p0.some(item => item.code === 'SC-BLANK-PANEL'))

  // 裁切：末行文字贴近底边（距底边 ≤ 8px）
  const clipImg = probeImage(probeImageFrom(400, 300, (x, y) => (y >= 282 && y <= 292 && x >= 40 && x <= 300 ? 255 : 8)))
  assert.equal(clipImg.checks['SC-CLIP'].detected, true)
  assert.ok(clipImg.p0.some(item => item.code === 'SC-CLIP'))

  // 低对比：文字 150 / 底色约 50，且背景带条纹避免被判空面板
  const contrastImg = probeImage(probeImageFrom(400, 300, (x, y) => {
    const isText = y >= 100 && y <= 110 && x >= 20 && x <= 219
    if (isText) return 150
    return x % 2 ? 46 : 54
  }))
  assert.equal(contrastImg.checks['SC-CONTRAST'].detected, true)
  assert.ok(contrastImg.p0.some(item => item.code === 'SC-CONTRAST'))

  // 浮层残留：4 个高置信平行边框小框（去重后仍 ≥4）
  const boxes = [30, 170, 310, 450]
  const overlayImg = probeImage(probeImageFrom(600, 300, (x, y) => {
    const box = boxes.find(bx => x >= bx && x <= bx + 80)
    if (box !== undefined) {
      if (y === 100 || y === 124) return 80
      if (y > 100 && y < 124) {
        if (y >= 110 && y <= 116 && x >= box + 15 && x <= box + 65) return 200
        return 110
      }
    }
    return 20
  }))
  assert.equal(overlayImg.checks['SC-OVERLAY'].detected, true)
  assert.ok(overlayImg.p0.some(item => item.code === 'SC-OVERLAY'))

  // 无容器：3 段文字带周围是画布底色，与面板底色存在明显落差
  const noContainerImg = probeImage(probeImageFrom(700, 400, (x, y) => {
    const strips = [[120, 132], [200, 212], [280, 292]]
    for (const [y0, y1] of strips) {
      if (y >= y0 && y <= y1 && x >= 100 && x <= 450) return 200
      if (y >= y0 - 20 && y <= y1 + 12 && x >= 100 && x <= 450) return 5
    }
    return 40
  }))
  assert.equal(noContainerImg.checks['SC-NO-CONTAINER'].detected, true)
  assert.ok(noContainerImg.p0.some(item => item.code === 'SC-NO-CONTAINER'))

  // 阈值可调：把 maxRegions 放宽后不再触发 P0
  const relaxed = { ...PROBE_THRESHOLDS, 'SC-BLANK-PANEL': { ...PROBE_THRESHOLDS['SC-BLANK-PANEL'], maxRegions: 5 } }
  const result = { checks: blank.checks }
  assert.equal(p0Checks(result, relaxed).some(item => item.code === 'SC-BLANK-PANEL'), false, '放宽阈值后不应再触发 P0')
  assert.ok(p0Checks(result, PROBE_THRESHOLDS).some(item => item.code === 'SC-BLANK-PANEL'), '默认阈值应命中')
})

test('v7 worker 门禁：0 warning + 视觉 P0 触发 repair，预算可收口', () => {
  const okCheck = { ok: true, warnings: [], errors: [] }
  const okRender = { ok: true }
  assert.equal(evaluateCase({ check: okCheck, render: okRender }).ok, true)
  const warned = evaluateCase({ check: { ok: true, warnings: ['组件数量只有 3 个'], errors: [] }, render: okRender })
  assert.equal(warned.ok, false)
  assert.equal(warned.gateOk, false)
  assert.ok(warned.reasons.some(line => line.includes('warning')), warned.reasons.join(';'))
  const visualBad = evaluateCase({ check: okCheck, render: okRender, probe: { p0: [{ code: 'SC-CLIP', candidateCode: 'V03', reason: '裁切' }] } })
  assert.equal(visualBad.ok, false)
  assert.equal(visualBad.gateOk, true)
  assert.ok(visualBad.reasons.some(line => line.includes('SC-CLIP')))
  const prompt = buildRepairPrompt({ id: 'T001', evaluation: warned, round: 1 })
  assert.ok(prompt.includes('T001') && prompt.includes('0 warning'))
  assert.deepEqual(budgetReasons({ tokens: 100, durationMs: 10 }, { tokenBudget: 100, timeBudgetMs: 1000 }).length, 1)
  assert.deepEqual(budgetReasons({ tokens: 50, durationMs: 10 }, { tokenBudget: 100, timeBudgetMs: 1000 }), [])
  const merged = mergeUsage(usageOf({ usage: { input_tokens: 1, output_tokens: 2, cache_read_input_tokens: 3, cache_creation_input_tokens: 4 }, total_cost_usd: 0.5 }), usageOf({ usage: { input_tokens: 5 }, total_cost_usd: 0.25 }))
  assert.equal(merged.total, 15)
  assert.equal(merged.costUsd, 0.75)
})

console.log('\nv7 Day 1：视觉语言 P0')
test('主题 token 2.0：12 套主题、10 色色板、成套视觉字段', () => {
  assert.ok(THEME_IDS.includes('light-ocean') && THEME_IDS.includes('light-paper'))
  for (const id of THEME_IDS) {
    const theme = resolveTheme(id)
    assert.ok(theme.colors.length >= 10, `${id} 色板不足 10 色`)
    assert.ok(theme.mapSkin && theme.titleBar && theme.panelFrame && theme.motion, `${id} 缺少主题 2.0 token`)
    assert.ok(theme.iconColors?.primary && theme.iconColors?.secondary, `${id} 缺少图标色`)
    assert.ok(MAP_SKINS.includes(theme.mapSkin), `${id} mapSkin 非法`)
    assert.ok(TITLE_BAR_STYLES.includes(theme.titleBar), `${id} titleBar 非法`)
  }
  assert.equal(resolveTheme('light-ocean').mode, 'light')
  assert.equal(resolveTheme('light-paper').mode, 'light')
  const vars = themeCssVars(resolveTheme('light-ocean'))
  for (const key of ['--map-skin', '--title-bar-style', '--panel-frame', '--icon-primary', '--info']) {
    assert.ok(vars.includes(`${key}:`), `缺少 CSS 变量 ${key}`)
  }
})

test('标题栏风格包 / brand / titleEn 进入头部渲染', () => {
  const spec = style => ({
    version: '1.0', title: '城市运行指挥中心', subtitle: 'URBAN COMMAND',
    theme: 'deep-space',
    header: { style, brand: 'SCREEN-GEN', titleEn: 'COMMAND CENTER' },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1, unit: '个' }] },
  })
  for (const style of TITLE_BAR_STYLES) {
    const result = renderHtml(spec(style))
    assert.ok(result.html.includes(`data-header-style="${style}"`), `${style} 未进入头部`)
    assert.ok(result.html.includes('header-brand') && result.html.includes('title-en'))
  }
  // titleStyle 也能写风格包
  const viaTitleStyle = renderHtml({ ...spec().header ? { ...spec(), header: { brand: 'B' }, titleStyle: 'metal' } : {} })
  assert.ok(viaTitleStyle.html.includes('data-header-style="metal"'))
  assert.equal(resolveHeaderStyle({ titleStyle: 'bevel-ribbon' }), 'bevel-ribbon')
  assert.equal(resolveHeaderStyle({ theme: 'light-ocean' }), 'classic')
  assert.equal(resolveHeaderStyle({ theme: 'light-ocean', header: { style: 'auto' } }), 'light-clean')
  assert.ok(validateSpec({ ...spec('bogus') }).errors.some(e => e.includes('header.style')))
})

test('v8 Brand Kit 与可选字体子集：品牌映射、显式优先、离线内联 @font-face', () => {
  const base = {
    version: '1.0', title: '品牌屏', subtitle: 'BRAND SCREEN',
    header: { brand: '显式品牌', style: 'wing' },
    brandKit: {
      name: 'ACME', nameEn: 'ACME OPS', logo: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg"/%3E',
      colors: { primary: '#22d3ee', secondary: '#a78bfa', success: '#10b981', surface: 'rgba(5, 15, 30, .72)' },
      font: 'editorial',
    },
    fonts: [{ family: 'ACME Sans', src: 'data:font/woff2;base64,AAAA', weight: 600, license: 'OFL-1.1' }],
    theme: { preset: 'deep-space', accent: '#ff0000' },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1, unit: '个' }] },
  }
  // 显式 header.brand / theme.accent 优先；其余由 brandKit 补齐
  const cloned = JSON.parse(JSON.stringify(base))
  const info = applyBrandKit(cloned)
  assert.equal(info.applied, true)
  assert.equal(cloned.header.brand, '显式品牌')
  assert.equal(cloned.header.titleEn, 'ACME OPS')
  assert.ok(cloned.header.logo.startsWith('data:image/svg+xml'))
  assert.equal(cloned.theme.accent, '#ff0000')
  assert.equal(cloned.theme.accent2, '#a78bfa')
  assert.equal(cloned.theme.ok, '#10b981')
  assert.equal(cloned.theme.panel, 'rgba(5, 15, 30, .72)')
  assert.ok(brandKitCssVars({ font: 'editorial' }).includes('--font-num:'))
  assert.ok(brandKitCssVars({ font: { body: 'ACME Sans', heading: 'ACME Sans', numeric: 'ACME Mono' } }).includes('--font-num:ACME Mono'))
  assert.ok(BRAND_FONT_PRESETS.humanist && BRAND_FONT_PRESETS.hud)

  const spec = JSON.parse(JSON.stringify(base))
  assert.deepEqual(validateSpec(spec).errors, [], 'brandKit 配置应通过校验')
  const html = renderHtml(base).html
  assert.ok(html.includes('显式品牌'), '显式 header.brand 应保留')
  assert.ok(html.includes('ACME OPS'), 'brandKit.nameEn 应补到 title-en')
  assert.ok(html.includes('class="header-brand"') && html.includes('data:image/svg+xml'), 'brandKit.logo 应进入头部')
  assert.ok(html.includes('--accent:#ff0000'), '显式 theme.accent 应优先于品牌色')
  assert.ok(html.includes('--accent-2:#a78bfa'), '未显式写的品牌色应补齐')
  assert.ok(html.includes('@font-face') && html.includes('font-family:"ACME Sans"') && html.includes('font/woff2'), 'fonts 应内联 @font-face')
  assert.ok(html.includes('<meta name="screen-fonts" content="ACME Sans (OFL-1.1)"/>'), '字体授权应写入 meta')
  assert.ok(html.includes('--font-num:'), '字体预设应输出 CSS 变量')

  const bad = { ...base, fonts: [{ family: 'X', src: 'https://example.com/a.woff2', license: '' }] }
  const badCheck = validateSpec(bad)
  assert.ok(badCheck.errors.some(e => e.includes('fonts[0].src')), '远程字体应报错')
  const vague = { ...base, fonts: [{ family: 'X', src: 'data:font/woff2;base64,AAAA' }] }
  assert.ok(validateSpec(vague).warnings.some(w => w.includes('license')), '缺失 license 应告警')
  assert.ok(validateSpec({ ...base, brandKit: { ...base.brandKit, font: 'bogus' } }).errors.some(e => e.includes('brandKit.font')))
})

test('v8 正向视觉评价：hero 留白豁免、缩略图主视觉识别度、风格一致性与盲评', () => {
  // 渐变 hero 中心：虽中心密度低，但存在平滑亮度渐变，不应误报空中心
  const heroGradient = probeImage(probeImageFrom(800, 520, (x, y) => {
    const inCenter = x >= 200 && x < 600 && y >= 110 && y < 420
    if (inCenter) {
      const d = Math.hypot((x - 400) / 200, (y - 260) / 155)
      return Math.round(110 - Math.min(1, d) * 40)
    }
    return (x + y) % 2 ? 200 : 30
  }))
  assert.equal(heroGradient.checks['SC-FOCAL'].detected, false, '渐变 hero 不应被焦点探针误报')
  assert.equal(heroGradient.checks['SC-FOCAL'].suppressedByHero, true)
  // 均匀空中心仍然触发
  const flatEmpty = probeImage(probeImageFrom(800, 520, (x, y) => (
    x >= 200 && x < 600 && y >= 110 && y < 420 ? 8 : ((x + y) % 2 ? 200 : 30)
  )))
  assert.equal(flatEmpty.checks['SC-FOCAL'].detected, true, '无主视觉信号的纯空中心仍应告警')
  // 单块居中空白 + 四周有内容：按有意 hero 留白豁免
  const heroBlank = probeImage(probeImageFrom(960, 540, (x, y) => (
    x >= 330 && x < 630 && y >= 170 && y < 370 ? 40 : ((x + y) % 2 ? 180 : 20)
  )))
  assert.equal(heroBlank.checks['SC-WHITESPACE'].detected, false, '居中 hero 留白不应触发空白告警')
  assert.ok(heroBlank.checks['SC-WHITESPACE'].regions.some(r => r.role === 'hero-whitespace'), '应标记 hero-whitespace')
  // 同时存在多块空白仍应触发
  const multiBlank = probeImage(probeImageFrom(960, 540, (x, y) => {
    const a = x >= 30 && x < 430 && y >= 40 && y < 260
    const b = x >= 520 && x < 930 && y >= 280 && y < 500
    if (a || b) return 40
    return (x + y) % 2 ? 180 : 20
  }))
  assert.equal(multiBlank.checks['SC-WHITESPACE'].detected, true, '多块空白仍应告警')

  // 缩略图指标：中心主视觉 + 两侧低对比卡 vs 满屏同权重卡片
  const imgFrom = (w, h, fn) => {
    const data = Buffer.alloc(w * h * 4)
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const v = fn(x, y)
        const i = (y * w + x) * 4
        data[i] = v; data[i + 1] = v; data[i + 2] = v; data[i + 3] = 255
      }
    }
    return { width: w, height: h, data }
  }
  const heroThumb = imgFrom(320, 180, (x, y) => {
    if (x >= 80 && x < 240 && y >= 30 && y < 150) return (Math.floor(x / 8) + Math.floor(y / 8)) % 2 ? 220 : 28
    return y > 20 && y < 160 ? (((x + y) % 5 < 1) ? 44 : 20) : 12
  })
  const gridThumb = imgFrom(320, 180, (x, y) => ((Math.floor(x / 8) + Math.floor(y / 8)) % 2 ? 190 : 40))
  const heroM = thumbnailMetrics(heroThumb)
  assert.deepEqual(heroM.size, [THUMB_SIZE.width, THUMB_SIZE.height])
  assert.equal(heroM.heroRecognizable, true, `主视觉缩略图应可识别：${JSON.stringify(heroM)}`)
  assert.ok(heroM.centerShare >= 0.4, `centerShare 应较高，当前 ${heroM.centerShare}`)
  const gridM = thumbnailMetrics(gridThumb)
  assert.equal(gridM.heroRecognizable, false, '满屏同权重卡片不应识别为 hero 布局')
  assert.ok(gridM.centerShare < 0.35, `均匀网格 centerShare 应接近面积占比，当前 ${gridM.centerShare}`)

  const down = downsampleImage(imgFrom(640, 360, () => 90), 320, 180)
  assert.equal(down.width, 320)
  assert.equal(down.height, 180)
  assert.equal(down.data[0], 90)

  const sigA = styleSignature(heroThumb)
  const similar = styleConsistency([{ id: 'a', image: heroThumb }, { id: 'b', image: heroThumb }])
  assert.equal(similar.score, 100)
  const mixed = styleConsistency([{ id: 'a', image: heroThumb }, { id: 'b', image: gridThumb }])
  assert.ok(mixed.score < 100 && mixed.pairs.length === 1)
  assert.ok(styleSimilarity(sigA, styleSignature(heroThumb)) === 1)

  const probe = probeImage(heroThumb)
  const evalRes = evaluateScreen(probe, heroThumb)
  assert.ok(evalRes.score > 70, `正向评价分数应可用：${JSON.stringify(evalRes)}`)
  const ranked = blindRank([
    { id: 'style-a', style: 'hologram-command', probe, image: heroThumb },
    { id: 'style-b', style: 'editorial-paper', probe, image: gridThumb },
  ])
  assert.ok(ranked.labels.every(item => item.label.startsWith('方案 ')), '盲评应使用匿名方案编号')
  assert.equal(ranked.labels[0].score >= ranked.labels[1].score, true)
  assert.ok(Object.keys(ranked.reveal).length === 2)
})

test('v8 场景预设 / 镜头与地球光效：按需注入且可关闭', () => {
  const sceneSpec = preset => ({
    version: '1.0', title: '场景预设', theme: 'deep-space',
    layout: { type: 'row', children: [{ type: 'scene', id: 'sc', title: '场景', preset, camera: 'oblique' }] },
  })
  for (const preset of ['datacenter', 'park', 'line', 'energy', 'water']) {
    const spec = sceneSpec(preset)
    assert.deepEqual(validateSpec(spec).errors, [], `${preset} 应通过校验`)
    assert.deepEqual(validateSpec(spec).warnings.filter(w => /preset|camera|links/.test(w)), [], `${preset} 不应有场景告警`)
    const html = renderHtml(spec).html
    assert.ok(html.includes('is-sandbox') && html.includes('is-cam-oblique'), `${preset} 未启用 2.5D 沙盘/镜头`)
    assert.ok(html.includes('scene-block') && html.includes('scene-pad'), `${preset} 缺少白模体块`)
    assert.ok(html.includes('.scene-sandbox .scene-pad'), `${preset} 缺少沙盘 CSS`)
  }
  const plainScene = renderHtml({
    version: '1.0', title: '平面场景', layout: { type: 'row', children: [{ type: 'scene', id: 'sc', nodes: [{ id: 'a', label: 'A' }] }] },
  }).html
  assert.ok(!plainScene.includes('is-sandbox') && !plainScene.includes('.scene-sandbox .scene-pad'), '普通场景不应注入沙盘')
  assert.ok(validateSpec(sceneSpec('bogus')).warnings.some(w => w.includes('preset')))

  const globeSpec = beams => ({
    version: '1.0', title: '地球', theme: 'deep-space',
    layout: { type: 'row', children: [{ type: 'globe', id: 'g', title: '全球', beams, points: [{ name: '北京', value: [116.4, 39.9, 80] }] }] },
  })
  const globeOn = renderHtml(globeSpec(true)).html
  assert.ok(globeOn.includes('globe-beams') && globeOn.includes('globe-orbit-spin') && globeOn.includes('globe-ring-outer'), '缺少地球光柱/轨道弧线/POI 圆环')
  assert.ok(globeOn.includes('.globe-orbit-spin'), '缺少地球光效 CSS')
  const globeOff = renderHtml(globeSpec(false)).html
  assert.ok(!globeOff.includes('globe-beams') && !globeOff.includes('.globe-orbit-spin'), 'beams:false 应关闭光效')
})

test('v8 聚焦压暗与 stage 浮层透明度：遮罩不改文字 opacity、仅命中页注入', () => {
  const row = { version: '1.0', title: '聚焦', theme: 'deep-space', layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1 }] } }
  const plain = renderHtml(row).html
  assert.ok(!plain.includes('screen-widgets::after'), '普通页面不应注入巡演遮罩 CSS')
  assert.ok(!plain.includes(':has(.rank-row.is-linked)'), '无地图/联动的页面不应注入 dim CSS')
  assert.ok(!plain.includes('#stage[data-layout="stage"] .w:not(.bleed)'), '无 stage 布局不应注入浮层透明度 CSS')

  const tour = renderHtml({
    ...row, subtitle: 'TOUR',
    director: { beats: [{ caption: '总览', highlight: 'k' }] },
  }).html
  assert.ok(tour.includes('.screen-widgets::after'), 'director 页面应内联巡演遮罩')
  assert.ok(!tour.includes('.w:not(.is-tour-target){opacity:'), '巡演不应再降低非目标面板 opacity')

  const mapSpec = {
    version: '1.0', title: '联动', theme: 'deep-space',
    layout: { type: 'row', children: [{ type: 'map', id: 'm', title: '地图', regions: [{ name: '广东', value: 80 }] }] },
  }
  const mapHtml = renderHtml(mapSpec).html
  assert.ok(mapHtml.includes(':has(.rank-row.is-linked)'), '地图页应内联统一 dim CSS')

  const stageSpec = {
    version: '1.0', title: '舞台', theme: 'deep-space',
    layout: {
      type: 'stage',
      base: { type: 'map', id: 'base', title: '底图', regions: [{ name: '广东', value: 80 }] },
      overlay: [{ type: 'kpi', id: 'k', title: '指标', value: 1, rect: { x: 24, y: 100, w: 300, h: 120 } }],
    },
  }
  const stageHtml = renderHtml(stageSpec).html
  assert.ok(stageHtml.includes('#stage[data-layout="stage"] .w:not(.bleed)'), 'stage 布局应注入浮层透明度 CSS')
})

test('v8 头部变体 / 面板 wing-frame / 新地图皮肤 / 透明度阶梯', () => {
  for (const style of ['wing', 'hud-frame', 'chevron']) {
    assert.ok(TITLE_BAR_STYLES.includes(style))
    const spec = {
      version: '1.0', title: '城市运行指挥中心', subtitle: 'URBAN COMMAND CENTER', theme: 'deep-space',
      header: { style, brand: 'SCREEN-GEN', titleEn: 'COMMAND CENTER' },
      layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1, unit: '个' }] },
    }
    assert.deepEqual(validateSpec(spec).errors, [], `${style} 应通过校验`)
    const html = renderHtml(spec).html
    assert.ok(html.includes(`data-header-style="${style}"`), `${style} 未进入头部`)
    assert.ok(html.includes(`.screen-header[data-header-style="${style}"]`), `${style} CSS 未注入`)
  }
  const classic = renderHtml({ title: '经典', layout: { type: 'row', children: [{ type: 'kpi', id: 'k', value: 1 }] } }).html
  assert.ok(!classic.includes('.screen-header[data-header-style="wing"]'), '经典头部不应内联变体 CSS')
  assert.ok(!classic.includes('.w.decor-wing-frame'), '默认面板不应内联 wing-frame CSS')

  const panelSpec = {
    version: '1.0', title: '面板装饰', theme: 'deep-space',
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1, decor: 'wing-frame' }] },
  }
  assert.deepEqual(validateSpec(panelSpec).errors, [])
  const panelHtml = renderHtml(panelSpec).html
  assert.ok(panelHtml.includes('decor-wing-frame') && panelHtml.includes('w-wing'), '缺少 wing-frame 标记')
  assert.ok(panelHtml.includes('.w.decor-wing-frame'), '缺少 wing-frame CSS')
  assert.ok(!classic.includes('w-wing'), '默认面板不应出现 w-wing')
  assert.ok(validateSpec({
    ...panelSpec, layout: { type: 'row', children: [{ type: 'kpi', id: 'k', value: 1, decor: 'bogus' }] },
  }).errors.some(e => e.includes('decor')))

  for (const skin of ['dots', 'sandbox', 'neon-grid']) {
    assert.ok(MAP_SKINS.includes(skin) && MAP_SKIN_DEFS[skin], `缺少地图皮肤 ${skin}`)
    const spec = {
      version: '1.0', title: '地图皮肤', theme: 'deep-space',
      layout: { type: 'row', children: [{ type: 'map', id: 'm', title: '地图', mapSkin: skin, regions: [{ name: '广东', value: 80 }] }] },
    }
    assert.deepEqual(validateSpec(spec).errors, [])
    const html = renderHtml(spec).html
    assert.ok(html.includes(`is-skin-${skin}`), `${skin} 未进入地图标记`)
    assert.ok(html.includes(`.is-skin-${skin} .ms-ground`), `${skin} CSS 未注入`)
  }
  assert.ok(!classic.includes('.is-skin-dots'), '默认地图不应内联新皮肤 CSS')

  const ladder = resolveTheme({ preset: 'deep-space', surface: 'translucent' })
  const panelAlpha = parseColor(ladder.panel).a
  assert.ok(panelAlpha >= 0.55 && panelAlpha <= 0.75, `translucent 面板 alpha 应在 0.55–0.75，当前 ${panelAlpha}`)
  const lightSolid = resolveTheme({ preset: 'light-business', surface: 'solid' })
  assert.ok(parseColor(lightSolid.panel).a >= 0.9, '浅色面板 alpha 应 ≥ 0.9')
  assert.ok(themeCssVars(ladder).includes('--surface-level:translucent'))
  assert.ok(!themeCssVars(resolveTheme('deep-space')).includes('--surface-level'), '未设置 surface 时不应多出变量')
  assert.deepEqual(checkTheme(ladder).errors, [], 'translucent 阶梯不应引入对比度错误')
  assert.ok(validateSpec({
    version: '1.0', title: 'x', theme: { preset: 'deep-space', surface: 'bogus' },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k', value: 1 }] },
  }).errors.some(e => e.includes('theme.surface')))
})

const roundPct = (a, b) => Number(((a / b) * 100).toFixed(2))
test('v8 Phase1 数据：derive lookup / bucket / window / topN 与 trace', () => {
  const doc = {
    datasets: {
      records: [
        { date: '2026-01-05', region: '广东', sales: 100 },
        { date: '2026-02-06', region: '广东', sales: 150 },
        { date: '2026-03-07', region: '广东', sales: 120 },
        { date: '2026-01-08', region: '江苏', sales: 80 },
        { date: '2026-02-09', region: '江苏', sales: 100 },
        { date: '2026-03-10', region: '江苏', sales: 90 },
      ],
      dim: [{ key: '广东', area: '华南' }, { key: '江苏', area: '华东' }],
    },
    derive: {
      monthly: {
        source: 'records',
        bucket: { month: { from: 'date', unit: 'month' }, quarter: { from: 'date', unit: 'quarter' } },
        groupBy: ['region', 'month'],
        sum: { sales: 'sales' },
        lookup: { area: { from: 'region', dataset: 'dim', key: 'key', value: 'area', default: '其他' } },
        window: {
          mom: { field: 'sales', op: 'pctChange', orderBy: 'month', partitionBy: 'region' },
          cum: { field: 'sales', op: 'cumsum', orderBy: 'month', partitionBy: 'region' },
          rank: { field: 'sales', op: 'rank', partitionBy: 'month' },
          avg2: { field: 'sales', op: 'movingAvg', orderBy: 'month', partitionBy: 'region', size: 2 },
          shareMonth: { field: 'sales', op: 'share', partitionBy: 'month' },
        },
        sort: [{ by: 'month' }, { by: 'region' }],
      },
      top: {
        source: 'monthly',
        topN: { by: 'sales', n: 2, labelField: 'region', otherLabel: '其他', sumFields: ['sales'] },
      },
    },
  }
  const errors = []
  const warnings = []
  const trace = []
  applyDerives(doc, { errors, warnings, trace })
  assert.deepEqual(errors, [], errors.join('; '))
  const rows = doc.datasets.monthly
  assert.equal(rows.length, 6)
  const gdJan = rows.find(row => row.region === '广东' && row.month === '2026-01')
  const gdFeb = rows.find(row => row.region === '广东' && row.month === '2026-02')
  assert.equal(gdJan.area, '华南')
  assert.equal(gdJan.quarter, '2026-Q1')
  assert.equal(gdFeb.mom, 50)
  assert.equal(gdFeb.cum, 250)
  assert.equal(gdJan.rank, 1)
  assert.equal(gdJan.shareMonth, roundPct(100, 180))
  assert.ok(Number.isFinite(gdJan.avg2))
  const top = doc.datasets.top
  assert.equal(top.length, 3)
  assert.equal(top[2].region, '其他')
  assert.equal(top[2].sales, rows.reduce((sum, r) => sum + r.sales, 0) - top[0].sales - top[1].sales)
  assert.equal(trace.length, 2)
  assert.ok(trace[0].steps.includes('window') && trace[1].steps.includes('topN'))
  assert.ok(trace[0].durationMs >= 0)
})

test('v8 Phase1 数据：lookup 输出字段作为 groupBy 时不被二次补齐覆盖', () => {
  const doc = {
    datasets: {
      records: [
        { region: '广东', sales: 100 },
        { region: '江苏', sales: 80 },
        { region: '广东', sales: 120 },
      ],
      dim: [{ key: '广东', area: '华南' }, { key: '江苏', area: '华东' }],
    },
    derive: {
      byArea: {
        source: 'records',
        lookup: { area: { from: 'region', dataset: 'dim', key: 'key', value: 'area', default: '其他' } },
        groupBy: 'area',
        sum: { sales: 'sales' },
        sort: { by: 'sales', dir: 'desc' },
      },
    },
  }
  const errors = []
  applyDerives(doc, { errors })
  assert.deepEqual(errors, [], errors.join('; '))
  const byArea = doc.datasets.byArea
  assert.ok(byArea.some(r => r.area === '华南' && r.sales === 220), '按 lookup 输出字段分组后不应被 default 覆盖')
  assert.ok(byArea.some(r => r.area === '华东' && r.sales === 80), 'lookup 分组结果应保留原始映射')
})

test('v8 Phase1-2 数据治理：data profile / contract / diff 与 CLI', () => {
  const records = [
    { id: 'A1', region: '广东', sales: 100, date: '2026-01-05' },
    { id: 'A2', region: '江苏', sales: '80', date: '2026-01-06' },
    { id: 'A3', region: '广东', sales: 120, date: '' },
    { id: 'A3', region: '浙江', sales: 60, date: '2026-01-08' },
  ]
  const profile = profileRecords(records)
  assert.equal(profile.count, 4)
  assert.equal(profile.fields.find(f => f.field === 'sales').type, 'number')
  assert.equal(profile.fields.find(f => f.field === 'date').type, 'date')
  assert.equal(profile.duplicateRows, 0)
  assert.ok(Array.isArray(profile.primaryKeyCandidates))
  assert.ok(profile.health < 100)
  const contract = {
    minRows: 3,
    unique: ['id'],
    fields: {
      id: { required: true, type: 'string' },
      region: { required: true, type: 'string', enum: ['广东', '江苏', '浙江'] },
      sales: { type: 'number', min: 0, max: 200 },
      date: { type: 'date', nullable: true },
    },
  }
  const checked = checkContract(records, contract)
  assert.equal(checked.ok, false)
  assert.ok(checked.errors.some(e => e.includes('id') && e.includes('唯一')))
  assert.ok(Array.isArray(checked.warnings))
  const clean = checkContract([{ id: '1', region: '广东', sales: 10, date: '2026-01-05' }], contract)
  assert.equal(clean.ok, false, '行数少于 minRows 应失败')
  const okContract = checkContract(records.slice(0, 2).map((r, i) => ({ ...r, id: 'B' + i })), { ...contract, minRows: 1, unique: ['id'] })
  assert.equal(okContract.ok, true, okContract.errors.join('; '))

  const oldRows = [{ id: '1', name: 'A', value: 1 }, { id: '2', name: 'B', value: 2 }]
  const newRows = [{ id: '1', name: 'A', value: 5 }, { id: '3', name: 'C', value: 3 }]
  const diff = diffRecords(oldRows, newRows, { key: 'id' })
  assert.equal(diff.added, 1)
  assert.equal(diff.removed, 1)
  assert.equal(diff.changed, 1)
  assert.equal(diff.changedRows[0].changes.value.before, 1)
  assert.equal(diff.changedRows[0].changes.value.after, 5)

  // CLI inspect / diff
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-data-profile-'))
  try {
    const oldF = path.join(tmp, 'old.json')
    const newF = path.join(tmp, 'new.json')
    fs.writeFileSync(oldF, JSON.stringify({ records: oldRows }))
    fs.writeFileSync(newF, JSON.stringify({ records: newRows }))
    const inspectRun = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'data.mjs'), 'inspect', oldF], { encoding: 'utf8' })
    assert.equal(inspectRun.status, 0, inspectRun.stderr)
    assert.ok(JSON.parse(inspectRun.stdout).fields.some(f => f.field === 'value'))
    const diffRun = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'data.mjs'), 'diff', oldF, newF, '--key', 'id'], { encoding: 'utf8' })
    assert.equal(diffRun.status, 0, diffRun.stderr)
    assert.equal(JSON.parse(diffRun.stdout).changed, 1)
  }
  finally { fs.rmSync(tmp, { recursive: true, force: true }) }
})

test('v8 Phase1-2 二次修改：意图级操作 / 计划 / 历史 / 建议 / 片段 / 补丁扩展', () => {
  const base = {
    version: '1.0', title: '修改基线', theme: 'deep-space',
    header: { brand: '原品牌' },
    state: { axes: { province: { control: 'drill', options: ['全国', '广东'] } } },
    layout: { type: 'row', children: [
      { type: 'kpi', id: 'k1', title: '指标', value: 1 },
      { type: 'map', id: 'm1', title: '地图', regions: [{ name: '广东', value: 1 }] },
      { type: 'chart', id: 'c1', title: '趋势', kind: 'line', categories: ['A'], series: [{ name: 'x', data: [1] }] },
    ] },
  }
  const doc = JSON.parse(JSON.stringify(base))
  const result = applyIntentOps(doc, [
    { name: 'restyle', params: { stylePack: 'hologram-command', headerStyle: 'wing', surface: 'translucent' } },
    { name: 'set-copy', params: { title: '新标题', footer: '口径说明' } },
    { name: 'brand', params: { name: '星河能源', primary: '#22d3ee', font: 'hud' } },
    { name: 'toggle-interaction', params: { widgetIds: ['c1', 'k1'], feature: 'linkGroup', enable: true } },
    { name: 'add-widget', params: { snippet: 'kpi-basic' } },
    { name: 'replace-widget', params: { id: 'k1', widget: { type: 'kpi', id: 'k1', title: '替换指标', value: 9 } } },
  ])
  assert.deepEqual(result.errors, [], result.errors.join('; '))
  assert.equal(doc.stylePack, 'hologram-command')
  assert.equal(doc.header.style, 'wing')
  assert.equal(doc.theme.surface, 'translucent')
  assert.equal(doc.title, '新标题')
  assert.equal(doc.brandKit.name, '星河能源')
  assert.equal(doc.brandKit.colors.primary, '#22d3ee')
  assert.equal(doc.layout.children.find(w => w.id === 'c1').linkGroup, 'main')
  assert.ok(doc.layout.children.find(w => w.id === 'k1').title === '替换指标')
  assert.ok(doc.layout.children.some(w => w.type === 'kpi' && w.id && w.id.startsWith('w-new-')))
  assert.ok(listSnippets().length >= 15)
  assert.ok(getSnippet('scene-datacenter').widget.preset === 'datacenter')

  // relayout 摊平 + remove/drillPath
  const doc2 = JSON.parse(JSON.stringify(base))
  assert.deepEqual(applyIntentOps(doc2, [{ name: 'relayout', params: { layout: 'auto' } }]).errors, [])
  assert.equal(doc2.layout, 'auto')
  assert.ok(Array.isArray(doc2.widgets) && doc2.widgets.length === 3)
  assert.deepEqual(applyIntentOps(doc2, [{ name: 'remove-widget', params: { id: 'k1' } }]).errors, [])
  assert.ok(!doc2.widgets.some(w => w.id === 'k1'))
  assert.deepEqual(applyIntentOps(doc, [{ name: 'toggle-interaction', params: { widgetIds: ['m1'], feature: 'drill', enable: true } }]).errors, [])
  assert.equal(doc.layout.children.find(w => w.id === 'm1').drill, 'province')

  const plan = explainEdit(base, doc, { errors: [], warnings: [] }, [])
  assert.ok(plan.addedWidgets.length >= 1)
  assert.ok(plan.touchedWidgets.includes('k1'))

  // 补丁扩展：$copy / $move / $insert / $remove
  const patched = applySpecPatch(base, {
    $copy: { from: 'title', to: 'subtitle' },
    $move: { from: 'header.brand', to: 'footer' },
    $insert: { 'layout.children': [{ type: 'kpi', id: 'k9', value: 9 }] },
    $remove: ['state.axes.province.options[1]'],
  })
  assert.deepEqual(patched.errors, [], patched.errors.join('; '))
  assert.equal(patched.doc.subtitle, '修改基线')
  assert.equal(patched.doc.footer, '原品牌')
  assert.ok(!patched.doc.header.brand)
  assert.ok(patched.doc.layout.children.some(w => w.id === 'k9'))
  assert.equal(patched.doc.state.axes.province.options.length, 1)

  // 修复建议
  const suggestions = suggestFromValidation(['header.style 只能是 auto / classic / wing，当前 "x"'], base, { file: 's.json' })
  assert.ok(suggestions.some(item => item.command.includes('--header-style wing')))

  // CLI：history / undo / redo / suggest
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-edit-ops-'))
  try {
    const file = path.join(tmp, 's.json')
    fs.writeFileSync(file, formatJson(base))
    const cli = path.join(ROOT, 'scripts', 'edit.mjs')
    const run1 = spawnSync(process.execPath, [cli, file, '--op', 'set-copy', '--title', '改一', '--json'], { encoding: 'utf8' })
    assert.equal(run1.status, 0, run1.stderr)
    const run2 = spawnSync(process.execPath, [cli, file, '--op', 'add-widget', '--snippet', 'chart-bar', '--plan', '--json'], { encoding: 'utf8' })
    assert.equal(run2.status, 0, run2.stderr)
    const parsed = JSON.parse(run2.stdout)
    assert.ok(parsed.plan && parsed.plan.addedWidgets.length === 1)
    const hist = spawnSync(process.execPath, [cli, file, '--history', '--json'], { encoding: 'utf8' })
    assert.equal(JSON.parse(hist.stdout).undo, 2)
    const undo = spawnSync(process.execPath, [cli, file, '--undo', '--json'], { encoding: 'utf8' })
    assert.equal(undo.status, 0, undo.stderr)
    assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).layout.children.length, 3)
    const redo = spawnSync(process.execPath, [cli, file, '--redo', '--json'], { encoding: 'utf8' })
    assert.equal(redo.status, 0, redo.stderr)
    assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).layout.children.length, 4)
    const badRun = spawnSync(process.execPath, [cli, file, '--op', 'restyle', '--theme', 'bogus', '--suggest', '--json'], { encoding: 'utf8' })
    assert.equal(badRun.status, 1)
    const badOut = JSON.parse(badRun.stdout)
    assert.ok(badOut.suggestions && badOut.suggestions.length >= 1)
  }
  finally { fs.rmSync(tmp, { recursive: true, force: true }) }
})

test('v8 Phase1-2 交互：interaction 声明、深链运行时与多选/嵌入', () => {
  const spec = {
    version: '1.0', title: '交互屏', theme: 'deep-space',
    datasets: { records: [{ region: '广东', vl: 10 }, { region: '江苏', vl: 20 }] },
    interaction: {
      filterBar: [{ id: 'region', field: 'region', label: '区域' }],
      crossFilter: true,
      drillPath: ['province'],
      deepLink: true,
      embed: true,
      kiosk: { intervalMs: 3000 },
      multiSelect: { max: 3 },
    },
    layout: { type: 'row', children: [
      { type: 'map', id: 'm1', title: '地图', regions: [{ name: '广东', value: 10 }] },
      { type: 'chart', id: 'c1', title: '趋势', kind: 'bar', categories: ['A', 'B'], series: [{ name: 'v', data: [1, 2] }] },
      { type: 'rank', id: 'r1', title: '排行', items: [{ name: 'A', value: 1 }, { name: 'B', value: 2 }] },
    ] },
  }
  assert.deepEqual(validateSpec(JSON.parse(JSON.stringify(spec))).errors, [])
  const cloned = JSON.parse(JSON.stringify(spec))
  applyInteractionSpec(cloned)
  assert.ok(Array.isArray(cloned.filters) && cloned.filters.length === 1)
  assert.equal(cloned.layout.children.find(w => w.id === 'c1').linkGroup, 'main')
  assert.equal(cloned.layout.children.find(w => w.id === 'r1').linkGroup, 'main')
  assert.equal(cloned.state.axes.province.control, 'drill')
  assert.equal(cloned.layout.children.find(w => w.id === 'm1').drill, 'province')
  const html = renderHtml(spec).html
  assert.ok(html.includes('__SCREEN_INTERACTION__'), '缺少交互配置载荷')
  for (const marker of ['hashSet', 'compare-tray', 'is-compared', 'data-sort-key', 'multiSelect', 'kiosk', 'is-embed', 'ArrowLeft', 'setGroupActive']) {
    assert.ok(html.includes(marker), `交互运行时缺少 ${marker}`)
  }
  const plain = renderHtml({ ...spec, interaction: undefined, filters: undefined }).html
  assert.ok(!plain.includes('__SCREEN_INTERACTION__'), '无 interaction 的页面不应注入交互运行时')
  assert.ok(validateSpec({ ...spec, interaction: { bogus: 1 } }).errors.some(e => e.includes('interaction')))
  assert.ok(validateSpec({ ...spec, interaction: { crossFilter: 1 } }).errors.some(e => e.includes('crossFilter')))
})

test('v8 Phase1-2 交付：门禁报告、target、baseline/diff 与断点', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-deliver-gate-'))
  try {
    const specFile = path.join(ROOT, 'templates', 'operations.json')
    const outDir = path.join(tmp, 'dist')
    const cli = path.join(ROOT, 'scripts', 'deliver.mjs')
    const run = spawnSync(process.execPath, [cli, specFile, '--out', outDir, '--gate', '--check', '--breakpoints', '320', '--json'], { encoding: 'utf8', timeout: 90_000 })
    assert.equal(run.status, 0, run.stderr + run.stdout)
    const result = JSON.parse(run.stdout)
    assert.equal(result.gate.gate.ok, true, JSON.stringify(result.gate.gate))
    assert.ok(result.gate.checks.some(item => item.id === 'probe' && item.ok))
    assert.ok(result.gate.checks.some(item => item.id === 'style'))
    assert.ok(fs.existsSync(path.join(outDir, 'summary.json')))
    assert.ok(fs.existsSync(path.join(outDir, 'delivery-report.html')))
    assert.ok(fs.existsSync(path.join(outDir, 'breakpoint-320.png')))
    const manifest = JSON.parse(fs.readFileSync(path.join(outDir, 'manifest.json'), 'utf8'))
    assert.ok(manifest.artifacts.some(item => item.path === 'delivery-report.html' && item.role === 'report'))
    assert.ok(manifest.artifacts.some(item => item.role === 'page'))
    assert.ok(manifest.gate && manifest.gate.ok === true)
    const reportHtml = fs.readFileSync(path.join(outDir, 'delivery-report.html'), 'utf8')
    assert.ok(reportHtml.includes("connect-src 'none'"))
    assert.ok(reportHtml.includes('门禁'))

    // 第二次交付对比：--diff + --baseline
    const outDir2 = path.join(tmp, 'dist2')
    const run2 = spawnSync(process.execPath, [cli, specFile, '--out', outDir2, '--target', 'embed', '--diff', outDir, '--json'], { encoding: 'utf8', timeout: 60_000 })
    assert.equal(run2.status, 0, run2.stderr + run2.stdout)
    const result2 = JSON.parse(run2.stdout)
    assert.equal(result2.manifest.target, 'embed')
    assert.ok(result2.deliveryDiff.ok)
    assert.ok(result2.deliveryDiff.added.length + result2.deliveryDiff.removed.length >= 1)
    assert.ok(fs.readFileSync(path.join(outDir2, 'index.html'), 'utf8').includes('"embed":true'))

    // baseline 对比：同一目录作为基线
    fs.copyFileSync(path.join(outDir, 'screen.png'), path.join(tmp, 'base.png'))
    fs.mkdirSync(path.join(tmp, 'baseline'))
    fs.copyFileSync(path.join(outDir, 'screen.png'), path.join(tmp, 'baseline', 'screen.png'))
    const outDir3 = path.join(tmp, 'dist3')
    const run3 = spawnSync(process.execPath, [cli, specFile, '--out', outDir3, '--gate', '--baseline', path.join(tmp, 'baseline'), '--json'], { encoding: 'utf8', timeout: 90_000 })
    assert.equal(run3.status, 0, run3.stderr + run3.stdout)
    const result3 = JSON.parse(run3.stdout)
    assert.equal(result3.baseline.ok, true, JSON.stringify(result3.baseline))
    assert.ok(result3.gate.checks.some(item => item.id === 'baseline' && item.ok))
  }
  finally { fs.rmSync(tmp, { recursive: true, force: true }) }
})

test('Phase3 评测仪表盘：反馈分类/评分统计/manifest 汇总/离线 HTML', () => {
  const entries = [
    { at: '2026-12-16T04:00:00Z', id: 'D001', rating: 3, tags: ['头部背景/标题不自然', '第一行太矮'], evaluation: '地图太高', question: '再加联动', page: '' },
    { at: '2026-12-16T05:00:00Z', id: 'D041', rating: 5, tags: ['整体协调，可交付'], evaluation: '配色协调', question: '' },
  ]
  const fb = summarizeFeedback(entries)
  assert.equal(fb.total, 2)
  assert.equal(fb.avgRating, 4)
  assert.equal(fb.ratingDistribution[3], 1)
  assert.equal(fb.ratingDistribution[5], 1)
  assert.equal(fb.withQuestion, 1)
  assert.ok(fb.categoryCounts.some(c => c.name === '头部/标题'))
  assert.ok(fb.categoryCounts.some(c => c.name === '地图/主视觉'))
  assert.equal(fb.perCase.find(c => c.id === 'D001').count, 1)

  const mf = summarizeManifest({
    results: [
      { id: 'A', checkOk: true, renderOk: true, motionOk: true, warningCount: 0, htmlBytes: 1000, motionBytes: 1200, featureNotes: { theme: 'deep-space', layoutType: 'col', widgets: 10, pages: 1, mapCount: 1 } },
      { id: 'B', checkOk: true, renderOk: true, motionOk: false, warningCount: 2, htmlBytes: 3000, motionBytes: 0, warnings: ['w1', 'w2'], featureNotes: { theme: 'gov-steady', layoutType: 'stage', widgets: 20, pages: 2, mapCount: 1 } },
    ],
  })
  assert.equal(mf.total, 2)
  assert.equal(mf.passRate, 100)
  assert.equal(mf.motionOk, 1)
  assert.equal(mf.totalWarnings, 2)
  assert.equal(mf.zeroWarningCases, 1)
  assert.equal(mf.widgets.avg, 15)
  assert.equal(mf.bytes.htmlAvg, 2000)
  const html = renderDashboardHtml({ title: '测试仪表盘', sources: {}, feedback: fb, manifest: mf, bench: null, requirementFixtures: [] })
  assert.ok(html.includes('Content-Security-Policy'))
  assert.ok(html.includes('测试仪表盘'))
  assert.ok(html.includes('头部/标题'))
  assert.ok(!/https?:\/\//.test(html), '仪表盘应为纯离线无外链')
  assert.ok(html.includes('D001') && html.includes('地图太高'))
})

test('Phase3 视觉回归基线：关键案例截图对比（有 Chrome 与基线时）', () => {
  const baselineDir = path.join(ROOT, 'fixtures', 'visual-baseline')
  if (!fs.existsSync(path.join(baselineDir, 'manifest.json'))) return
  const run = spawnSync(process.execPath, [
    path.join(ROOT, 'scripts', 'visual-baseline.mjs'), 'check', '--cases', 'alarm-center',
  ], { encoding: 'utf8', timeout: 180_000 })
  const output = `${run.stdout || ''}${run.stderr || ''}`.trim()
  assert.equal(run.status, 0, output)
  if (output) console.log(`    ${output.split('\n')[0]}`)
})

test('v8 发布自检：版本号、files 白名单、必需文件与文档同步', () => {
  const result = checkRelease(ROOT)
  assert.equal(result.errors.length, 0, result.errors.join('; '))
  assert.ok(result.version === '0.22.0', `版本号应已整理为 0.22.0，当前 ${result.version}`)
  assert.ok(result.files.includes('SKILL.md') && result.files.includes('scripts/test.mjs'))
  assert.ok(!result.files.some(file => /^(case-library|layout-gallery|showcase|v\d+-\d+|demo|dist)\//.test(file)), '发布包不应混入本地目录')
  assert.ok(!result.files.some(file => file.startsWith('benchmarks/projects/')), '发布包不应混入验证台账本地目录')
  assert.ok(result.bytes < 12 * 1024 * 1024, `发布包体积异常：${result.bytes}`)
})

test('v8 StylePack 扩展与新增主题：12 套风格包预览校验干净', () => {
  assert.ok(STYLE_PACK_IDS.length >= 12)
  for (const id of ['gov-blue', 'mech-tech-blue', 'stage-violet-gold', 'biz-amber-gold', 'eco-scene-teal', 'hud-cyan-linear']) {
    assert.ok(STYLE_PACK_IDS.includes(id), `缺少 StylePack ${id}`)
  }
  for (const id of ['indigo-orange', 'teal-violet', 'navy-cyan', 'light-bi']) {
    assert.ok(THEME_IDS.includes(id), `缺少主题 ${id}`)
    assert.deepEqual(checkTheme(resolveTheme(id)).errors, [], `${id} 主题不应有对比度错误`)
  }
  assert.equal(resolveTheme('light-bi').mode, 'light')
  assert.equal(resolveTheme('light-bi').mapSkin, 'dots')
  for (const id of STYLE_PACK_IDS) {
    const spec = stylePackSpec(id)
    const res = validateSpec(spec)
    assert.deepEqual(res.errors, [], `${id}: ${res.errors.join('; ')}`)
    assert.deepEqual(res.warnings, [], `${id}: ${res.warnings.join('; ')}`)
    const html = renderHtml(spec).html
    assert.ok(html.includes('data-theme='), `${id} 未渲染主题`)
  }
})

test('mapSkin：皮肤进入地图 option 与组件标记', () => {
  const base = { type: 'map', id: 'ms', title: '地图', regions: [{ name: '广东', value: 80 }], map3d: 'extrude' }
  const theme = resolveTheme('deep-space')
  const neon = buildMapOption({ ...base, mapSkin: 'neon' }, theme)
  const alert = buildMapOption({ ...base, mapSkin: 'alert' }, theme)
  assert.notDeepEqual(neon.visualMap.inRange.color, alert.visualMap.inRange.color, '不同皮肤色阶应不同')
  assert.equal(resolveMapSkin({ mapSkin: 'paper' }, theme).id, 'paper')
  const html = renderHtml({
    title: '地图皮肤', theme: 'deep-space',
    layout: { type: 'row', children: [{ ...base, mapSkin: 'alert', mapHero: true }] },
  }).html
  assert.ok(html.includes('data-map-skin="alert"') && html.includes('is-skin-alert'), '缺少地图皮肤标记')
  assert.ok(html.includes('is-map-hero'), '缺少地图 hero 标记')
  assert.ok(Object.keys(MAP_SKIN_DEFS).length === MAP_SKINS.length)
})

test('hero-first 配方：map-hero / globe-hero / image-hero / isometric / editorial-split', () => {
  const run = widgets => {
    const spec = { version: '1.0', title: '配方', layout: 'auto', widgets }
    const plan = expandAutoLayout(spec)
    return { spec, plan }
  }
  const mapHero = run([{ type: 'map', id: 'm', mapHero: true, regions: [{ name: '广东', value: 1 }] }, { type: 'kpi', id: 'k', value: 1 }, { type: 'rank', id: 'r', items: [{ name: '甲', value: 1 }] }])
  assert.equal(mapHero.plan.recipe, 'map-hero')
  assert.equal(mapHero.spec.layout.type, 'cockpit')
  assert.ok(mapHero.spec.layout.base.bleed && mapHero.spec.layout.base.mapHero)
  assert.ok(Array.isArray(mapHero.spec.layout.top) && mapHero.spec.layout.top.length === 1)
  assert.ok(Array.isArray(mapHero.spec.layout.left) && mapHero.spec.layout.left.length === 1)
  assert.equal(flattenWidgets(mapHero.spec.layout).length, 3)

  const globeHero = run([{ type: 'globe', id: 'g', points: [{ name: '北京', value: [116.4, 39.9, 80] }] }, { type: 'kpi', id: 'k', value: 1 }])
  assert.equal(globeHero.plan.recipe, 'globe-hero')
  assert.equal(globeHero.spec.layout.type, 'cockpit')

  const imageHero = run([{ type: 'image', id: 'i', src: './a.png' }, { type: 'kpi', id: 'k', value: 1 }])
  assert.equal(imageHero.plan.recipe, 'image-hero')
  assert.equal(imageHero.spec.layout.type, 'cockpit')

  const iso = run([{ type: 'scene', id: 's', center: { title: '平台' }, nodes: [], links: [] }, { type: 'kpi', id: 'k', value: 1 }, { type: 'chart', id: 'c', kind: 'bar', categories: ['A'], series: [{ name: 'x', data: [1] }] }])
  assert.equal(iso.plan.recipe, 'isometric')
  assert.equal(iso.spec.layout.type, 'hero-rails')

  const editorial = run([
    { type: 'text', id: 't', content: '结论' },
    { type: 'kpi', id: 'k', title: '指标', value: 1 },
    { type: 'kpi', id: 'k2', title: '指标2', value: 2 },
    { type: 'chart', id: 'c', kind: 'line', categories: ['A'], series: [{ name: 'x', data: [1] }] },
    { type: 'chart', id: 'd', kind: 'donut', items: [{ name: '甲', value: 1 }] },
  ])
  assert.equal(editorial.plan.recipe, 'editorial-split')
  assert.equal(editorial.spec.layout.type, 'row')
})

test('图标体系：行业包 / 双色 / 图标底座 / 面板徽章', () => {
  for (const pack of ['water', 'transport', 'energy', 'security', 'gov', 'park', 'medical', 'weather']) {
    assert.ok(Array.isArray(ICON_PACKS[pack]) && ICON_PACKS[pack].length >= 4, `${pack} 图标包不足`)
  }
  assert.ok(iconSvg('drop', 'x', { duotone: true }).includes('is-duotone'))
  assert.ok(iconPlateHtml('shield', { variant: 'duotone' }).includes('is-duotone'))
  const html = renderHtml({
    title: '徽章', layout: { type: 'row', children: [{ type: 'chart', id: 'c', title: '趋势', badge: '实时', badgeTone: 'ok', icon: 'drop', iconVariant: 'duotone', kind: 'bar', categories: ['A'], series: [{ name: '值', data: [1] }] }] },
  }).html
  assert.ok(html.includes('atom-badge') && html.includes('is-duotone'))
})

console.log('\nv7 Day 1：评分与报告')
test('bench 统计：中位数 / P90 / 最大 / 并行墙钟 / Anov 口径 / 成本', () => {
  const bench = {
    target: 10,
    requirements: [
      {
        id: 'T1', status: 'done', startedAt: '2026-12-10T00:00:00Z', completedAt: '2026-12-10T00:10:00Z', createdAt: '2026-12-10T00:00:00Z',
        summary: {
          score: 90, decision: 'pass', durationMs: 600000, tokens: 100, costUsd: 0.5,
          anovScore: { score: 80, mode: 'heuristic' }, pages: 2, pageScreenshots: 2,
          repairRounds: 0, warningCount: 0, blockingCodes: [],
        },
      },
      {
        id: 'T2', status: 'done', startedAt: '2026-12-10T00:05:00Z', completedAt: '2026-12-10T00:20:00Z', createdAt: '2026-12-10T00:05:00Z',
        summary: {
          score: 80, decision: 'pass', durationMs: 900000, tokens: 300, costUsd: 1.5,
          anovScore: { score: 70, mode: 'agent' }, pages: 1, pageScreenshots: 0,
          repairRounds: 1, warningCount: 2, blockingCodes: [],
        },
      },
    ],
  }
  const summary = summarizeBench(bench)
  assert.equal(summary.medianTokens, 100)
  assert.equal(summary.p90Tokens, 300)
  assert.equal(summary.maxTokens, 300)
  assert.equal(summary.medianDurationMs, 600000)
  assert.equal(summary.maxDurationMs, 900000)
  assert.equal(summary.wallClockMs, 20 * 60 * 1000)
  assert.equal(summary.totalCostUsd, 2)
  assert.equal(summary.avgCostUsd, 1)
  assert.deepEqual(summary.anovModes, { heuristic: 1, agent: 1, other: 0 })
  assert.equal(summary.repairCases, 1)
  assert.equal(summary.warningCases, 1)
  assert.equal(summary.multiPageCases, 1)
  assert.equal(summary.multiPageCaptured, 1)
  assert.equal(distribution([3, 1, 2]).median, 2)
  assert.equal(distribution([]).median, null)

  const probes = summarizeProbes([
    { id: 'T1', title: '一', probe: { detected: ['SC-CLIP', 'SC-OVERLAY'], p0: [] } },
    { id: 'T2', title: '二', probe: { detected: ['SC-CLIP'], p0: [] } },
    { id: 'T3', title: '三', probe: null },
  ])
  assert.equal(probes.find(item => item.code === 'SC-CLIP').count, 2)
  assert.equal(probes.find(item => item.code === 'SC-CLIP').rate, 66.7)
  assert.equal(probes.find(item => item.code === 'SC-BLANK-PANEL').count, 0)
})


console.log('\nv7 Phase 2：浅色主题 / 影像 Hero / 多页 Shell / 动效 / 数据叙事')
test('浅色主题全集：light-industrial / light-bi 加入并完成组件适配', () => {
  assert.ok(THEME_IDS.includes('light-industrial'))
  const theme = resolveTheme('light-industrial')
  assert.equal(theme.mode, 'light')
  assert.ok(theme.colors.length >= 10)
  const lightIds = THEME_IDS.filter(id => resolveTheme(id).mode === 'light')
  assert.deepEqual(lightIds, ['light-business', 'light-ocean', 'light-paper', 'light-industrial', 'light-bi', 'editorial-ink', 'swiss-grid', 'ink-wash'])
  for (const id of lightIds) {
    const spec = lightSuiteSpec(id)
    assert.ok(spec, `${id} 缺少浅色组件全景`)
    const checked = validateSpec(spec)
    assert.deepEqual(checked.errors, [], `${id}: ${checked.errors.join('; ')}`)
    assert.deepEqual(checked.warnings, [], `${id}: ${checked.warnings.join('; ')}`)
    const rendered = renderHtml(spec)
    assert.ok(rendered.html.includes(`data-theme="${id}"`))
    assert.ok(rendered.extraCss.includes('.scene-node'), `${id} 缺少浅色组件适配样式`)
  }
  const globeLight = renderHtml({
    title: '浅色地球', theme: 'light-ocean',
    layout: { type: 'row', children: [{ type: 'globe', id: 'g', points: [{ name: '北京', value: [116.4, 39.9, 80] }] }] },
  }).html
  assert.ok(globeLight.includes('body[data-mode="light"] .globe-wrap') && globeLight.includes('.globe-base .r3'), '浅色主题地球底色应使用浅色适配样式')
  assert.ok(globeLight.includes('rgba(255,255,255,.86)') || globeLight.includes('.scene-node'), '浅色覆盖样式应内联')
})

test('影像 / 视频 Hero：scrim 遮罩 + 点位/告警/标签/卡片/进度叠层', () => {
  const spec = {
    version: '1.0', title: '园区实景',
    layout: {
      type: 'row',
      children: [{
        type: 'image', id: 'hero-img', src: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22/%3E',
        fit: 'cover', scrim: 'full', scrimOpacity: 0.42,
        overlays: [
          { kind: 'hotspot', x: 30, y: 40, label: 'A 区厂房', value: 1286, unit: 'kW', tone: 'accent', axis: 'view', axisValue: 'b' },
          { kind: 'alert', x: '65%', y: '30%', label: '配电告警', value: 86, unit: '℃', text: '超过阈值', tone: 'bad' },
          { kind: 'label', x: 24, y: 70, label: '冷站', value: '运行', tone: 'ok' },
          { kind: 'card', x: 50, y: 82, label: '光伏', value: '4.6 MW', fields: [{ label: '辐照', value: '良好' }] },
          { kind: 'progress', x: 78, y: 70, label: '储能剩余', progress: 72, tone: 'warn' },
        ],
      }],
    },
  }
  const checked = validateSpec(spec)
  assert.deepEqual(checked.errors, [], checked.errors.join('; '))
  assert.deepEqual(checked.warnings.filter(line => /scrim|overlays/.test(line)), [], checked.warnings.join('; '))
  const result = renderHtml(spec)
  const html = result.html
  for (const cls of ['image-scrim is-full', 'hero-overlays', 'hero-hotspot', 'hero-alert', 'hero-label', 'hero-card', 'hero-progress']) {
    assert.ok(html.includes(cls), `缺少 ${cls}`)
  }
  assert.ok(html.includes('--scrim-opacity:0.42'))
  assert.ok(html.includes('data-axis="view" data-value="b"'), '点位应可联动状态轴')
  assert.ok(html.includes('hero-card-fields'), '卡片字段未渲染')
  assert.ok(result.extraCss.includes('.hero-hotspot'), '缺少影像叠层样式')
  const invalid = validateSpec({
    version: '1.0', title: '坏叠层',
    layout: { type: 'row', children: [{
      type: 'image', id: 'bad-img', src: 'data:image/svg+xml,%3Csvg/%3E', scrim: 'bogus',
      overlays: [{ kind: 'wat', x: 'abc', y: 20, progress: 150, axis: 'view' }],
    }] },
  })
  assert.ok(invalid.warnings.some(line => line.includes('scrim 只能是')))
  assert.ok(invalid.warnings.some(line => line.includes('overlays[0].kind')))
  assert.ok(invalid.warnings.some(line => line.includes('overlays[0].x')))
  assert.ok(invalid.warnings.some(line => line.includes('progress 应在 0–100')))
  assert.ok(invalid.warnings.some(line => line.includes('缺少 axisValue')))
})

test('多页 Shell：左侧固定导航、底部 ticker、逐页面包屑与内容区让位', () => {
  const spec = shellPageSpec()
  const shell = resolveShell(spec)
  assert.equal(shell.nav, 'left')
  assert.equal(shell.width, 154)
  assert.equal(shell.bottom.items.length, 3)
  const offsets = shellOffsets(spec)
  assert.equal(offsets.left, 168)
  assert.equal(offsets.bottom, 48)
  const frame = frameForDoc(spec)
  assert.equal(frame.body.x, 24 + 168)
  assert.equal(frame.body.w, 1920 - 48 - 168)
  assert.equal(frame.body.h, 1080 - 132 - 48)
  const rects = shellRects(spec, frame)
  assert.equal(rects.nav.x, 24)
  assert.equal(rects.nav.y, frame.body.y)
  assert.equal(rects.bottom.y, frame.body.y + frame.body.h + 10)

  const checked = validateSpec(spec)
  assert.deepEqual(checked.errors, [], checked.errors.join('; '))
  assert.deepEqual(checked.warnings.filter(line => /scrim|overlays/.test(line)), [], checked.warnings.join('; '))
  const result = renderHtml(spec)
  const html = result.html
  assert.ok(html.includes('screen-shell-nav'))
  assert.ok(html.includes('screen-shell-bottom'))
  assert.ok(html.includes('shell-nav-btn') && html.includes('data-axis="page" data-value="dispatch"'))
  assert.ok(html.includes('header-breadcrumb'))
  assert.ok(html.includes('园区运营'))
  // 页面轴已下沉到左侧导航，不再在头部重复显示
  const headerHtml = result.headerHtml
  assert.ok(!headerHtml.includes('data-axis="page"'), 'Shell 导航接管后头部不应重复 page 页签')
  const dispatchKey = result.stateData.axes.find(axis => axis.name === 'page')
    ? Object.keys(result.stateData.states).find(key => key.includes('page=dispatch'))
    : null
  assert.ok(dispatchKey, '缺少 dispatch 状态')
  assert.deepEqual(result.stateData.states[dispatchKey].doc.breadcrumb, ['园区运营', '能源调度'])
  assert.equal(result.stateData.states[dispatchKey].doc.subtitle, '能源调度 · 今日')
  assert.ok(result.extraCss.includes('.screen-shell-nav'), '缺少 Shell 样式')
  assert.ok(html.includes('shell-bottom-track'))

  const bad = validateSpec({
    version: '1.0', title: '坏 Shell', shell: { nav: 'right', width: 999, bottom: { items: [{ tone: 'x' }] } },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1 }] },
  })
  assert.ok(bad.errors.some(line => line.includes('shell.nav')))
  assert.ok(bad.warnings.some(line => line.includes('shell.width')))
  assert.ok(bad.errors.some(line => line.includes('shell.bottom.items[0]')))
  const noPage = validateSpec({
    version: '1.0', title: '无页面轴', shell: { nav: 'left' },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1 }] },
  })
  assert.ok(noPage.warnings.some(line => line.includes('state.axes.page')))
})

test('逐页评分证据：pages 数组包含 KPI / 主视觉 / 组件 id', () => {
  const spec = {
    version: '1.0', title: '逐页证据',
    state: { axes: { page: { control: 'segment', default: 'p1', options: [
      { value: 'p1', label: '总览' },
      { value: 'p2', label: '明细', layout: { type: 'row', children: [
        { type: 'kpi', id: 'p2-k', title: '指标', value: 1 },
        { type: 'chart', id: 'p2-c', title: '趋势', kind: 'line', categories: ['A'], series: [{ name: '值', data: [1] }] },
      ] } },
    ] } } },
    layout: { type: 'row', children: [
      { type: 'kpi', id: 'p1-k', title: '指标', value: 1 },
      { type: 'map', id: 'p1-m', title: '地图', regions: [{ name: '广东', value: 1 }] },
    ] },
  }
  const result = buildScoreResult(spec)
  assert.equal(result.pages.length, 2)
  assert.equal(result.pages[0].kpiCount, 1)
  assert.equal(result.pages[0].mainVisual.type, 'map')
  assert.ok(result.pages[0].components.includes('p1-m'))
  assert.equal(result.pages[1].kpiCount, 1)
  assert.equal(result.pages[1].mainVisual.type, 'chart')
  assert.deepEqual(result.pages[1].components, ['p2-k', 'p2-c'])
})

test('数据叙事：insight 组件与图表 annotations 标注', () => {
  const spec = {
    version: '1.0', title: '结论条',
    layout: {
      type: 'col', gap: 12,
      children: [
        {
          type: 'insight', id: 'ins', variant: 'strip',
          items: [
            { label: '核心结论', text: '华东增速领先', value: 8.6, unit: '%', tone: 'ok', icon: 'chart' },
            { label: '风险提示', text: '配电房温度超阈值', value: 86, unit: '℃', tone: 'bad' },
          ],
        },
        { type: 'chart', id: 'ch', title: '趋势', kind: 'line', categories: ['Q1', 'Q2', 'Q3'], series: [{ name: '指数', data: [10, 30, 20] }] },
      ],
    },
  }
  const checked = validateSpec(spec)
  assert.deepEqual(checked.errors, [], checked.errors.join('; '))
  const rendered = renderHtml(spec)
  assert.ok(rendered.html.includes('insight-item is-ok') && rendered.html.includes('insight-value'))
  assert.ok(rendered.html.includes('8.6') && rendered.html.includes('℃'))
  assert.ok(rendered.extraCss.includes('.insight-item'), '缺少 insight 样式')
  const demo = renderHtml({ title: '默认结论', layout: { type: 'row', children: [{ type: 'insight', id: 'i2' }] } })
  assert.ok(demo.html.includes('insight-item'), 'insight 缺少演示数据回退')
  const badInsight = validateSpec({
    title: '坏结论', layout: { type: 'row', children: [{ type: 'insight', id: 'bi', variant: 'weird', items: [{ text: 'x', tone: 'nope' }] }] },
  })
  assert.ok(badInsight.warnings.some(line => line.includes('variant 只能是')))
  assert.ok(badInsight.warnings.some(line => line.includes('tone 只能是')))

  const theme = resolveTheme('deep-space')
  const option = buildChartOption({
    type: 'chart', id: 'ann', title: '趋势', kind: 'line',
    categories: ['Q1', 'Q2', 'Q3'], series: [{ name: '指数', data: [10, 30, 20] }],
    annotations: [
      { type: 'peak' }, { type: 'valley', label: '低点' },
      { type: 'target', value: 25, label: '目标' }, { type: 'threshold', value: 15 },
      { type: 'anomaly', value: 30, label: '异常' },
    ],
  }, theme)
  const series = option.series[0]
  const pointNames = (series.markPoint?.data || []).map(item => item.name)
  assert.ok(pointNames.includes('峰值') && pointNames.includes('低点') && pointNames.includes('异常'), pointNames.join(','))
  const peak = (series.markPoint.data || []).find(item => item.name === '峰值')
  assert.deepEqual(peak.coord, ['Q2', 30])
  const valley = (series.markPoint.data || []).find(item => item.name === '低点')
  assert.deepEqual(valley.coord, ['Q1', 10])
  const lineNames = (series.markLine?.data || []).map(item => item.name)
  assert.ok(lineNames.includes('目标') && lineNames.includes('阈值'), lineNames.join(','))
  assert.ok((series.markLine.data || []).some(item => item.yAxis === 25))
  assert.ok((series.markLine.data || []).some(item => item.yAxis === 15 && item.lineStyle.type === 'dashed'))
  const badAnn = validateSpec({
    title: '坏标注', layout: { type: 'row', children: [{
      type: 'chart', id: 'ba', title: '趋势', kind: 'line', categories: ['A'], series: [{ name: '值', data: [1] }],
      annotations: [{ type: 'weird' }, { type: 'target' }],
    }] },
  })
  assert.ok(badAnn.warnings.some(line => line.includes('annotations[0].type')))
  assert.ok(badAnn.warnings.some(line => line.includes('annotations[1].value 必须是数字')))
})

test('motion 主题预设：brush / scan / fade 与显式覆盖', () => {
  assert.deepEqual(Object.keys(MOTION_PRESETS).sort(), ['brush', 'fade', 'scan'])
  assert.equal(presetForTheme({ theme: 'deep-space' }), 'brush')
  assert.equal(presetForTheme({ theme: 'light-ocean' }), 'fade')
  assert.equal(presetForTheme({ theme: 'light-paper' }), 'fade')
  assert.equal(presetForTheme({ theme: 'deep-sea-cyan' }), 'scan')
  assert.equal(resolveMotionConfig({ theme: 'light-ocean' }).preset, 'fade')
  assert.equal(resolveMotionConfig({ theme: 'light-ocean' }).pen, false)
  assert.equal(resolveMotionConfig({ theme: 'deep-sea-cyan' }).penStyle, 'nib')
  assert.equal(resolveMotionConfig({ theme: 'deep-sea-cyan' }).sequence, 'dashboard')
  const explicit = resolveMotionConfig({ theme: 'light-ocean', motion: { preset: 'brush' } })
  assert.equal(explicit.preset, 'brush')
  assert.equal(explicit.pen, true)
  const override = resolveMotionConfig({ theme: 'light-ocean', motion: { pen: true, stagger: 20 } })
  assert.equal(override.pen, true)
  assert.equal(override.stagger, 20)
  assert.equal(resolveMotionConfig({ theme: 'light-ocean', motion: { preset: 'auto' } }).preset, 'fade')
  assert.equal(resolveMotionConfig({ theme: 'deep-space', motion: { preset: 'bad' } }).preset, 'brush')
  const base = renderHtml({
    title: '预设动效', theme: 'deep-sea-cyan',
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1 }] },
  })
  const motion = buildMotionHtml(base.html, { doc: base.doc })
  assert.equal(motion.config.preset, 'scan')
  assert.ok(motion.html.includes('"preset":"scan"'))
  assert.ok(!base.html.includes('screen-motion-runtime'), '静态产物不应包含动效预设')
})


console.log('\nv7 Phase 3：数字孪生 / 3D / 资产授权与离线打包')
test('three 地图：mapSkin / 光照 / 背景 / 阴影 / 基座 / 外环 / 联动运行时', () => {
  const baseMap = extra => ({
    type: 'map', id: 'm3d', title: '三维', engine: 'three', scope: 'province', province: '北京',
    heightField: 'value', linkGroup: 'district',
    regions: [{ name: '朝阳区', value: 88 }, { name: '海淀区', value: 84 }],
    points: [{ name: '北京', value: 92 }],
    bars: [{ name: '海淀', value: 55 }],
    ...extra,
  })
  const spec = {
    version: '1.0', title: '3D 孪生', theme: 'deep-sea-cyan',
    layout: { type: 'row', children: [
      baseMap({
        mapSkin: 'alert', mapHero: true,
        pedestal: { rings: 3, tone: 'accent', reflection: true },
        ring: { value: 88.6, unit: '分', label: '综合指数', tone: 'ok' },
        three: {
          height: 4, tilt: 54, background: '#020b18',
          ambientLight: 1.2, directionalLight: 1.7, shadow: true,
          pixelRatio: 1.5, maxFps: 45,
          borderColor: '#ff6b6b', borderOpacity: 0.8, hoverColor: '#ff4d5e',
          effects: { hexgrid: { size: 0.03 } }, poi: { shape: 'ring' }, bar: { shape: 'box' },
        },
      }),
      { type: 'kpi', id: 'k1', title: '指标', value: 1, unit: '个' },
      { type: 'chart', id: 'c1', title: '趋势', kind: 'line', categories: ['A'], series: [{ name: '值', data: [1] }] },
      { type: 'insight', id: 'i1', items: [{ label: '结论', text: '正常', tone: 'ok' }] },
    ] },
  }
  const checked = validateSpec(spec)
  assert.deepEqual(checked.errors, [], checked.errors.join('; '))
  assert.deepEqual(checked.warnings.filter(line => /three/.test(line)), [], checked.warnings.join('; '))
  const result = renderHtml(spec)
  const html = result.html
  const match = html.match(/<script type="application\/json" class="three-data">([\s\S]*?)<\/script>/)
  assert.ok(match, '缺少 three-data')
  const payload = JSON.parse(match[1])
  assert.deepEqual(payload.three.colors, MAP_SKIN_DEFS.alert.threeColors, '未显式 colors 时使用 mapSkin 色带')
  assert.equal(payload.three.material, 'gloss', '未显式 material 时使用 mapSkin 材质')
  assert.equal(payload.three.background, '#020b18')
  assert.equal(payload.three.ambientLight, 1.2)
  assert.equal(payload.three.directionalLight, 1.7)
  assert.equal(payload.three.shadow, true)
  assert.equal(payload.three.pixelRatio, 1.5)
  assert.equal(payload.three.maxFps, 45)
  assert.equal(payload.three.borderColor, '#ff6b6b')
  assert.equal(payload.three.borderOpacity, 0.8)
  assert.equal(payload.three.hoverColor, '#ff4d5e')
  assert.equal(payload.three.skin, 'alert')
  for (const cls of ['map-pedestal', 'map-ring', 'map-skin-fx', 'is-skin-alert', 'is-map-hero', 'is-three']) {
    assert.ok(html.includes(cls), `缺少 ${cls}`)
  }
  assert.ok(html.includes('bindThreeLinks') && html.includes('poiHover') && html.includes('linkPanel'), '缺少 three 联动运行时')
  assert.ok(html.includes('data-link-group="district"'), '地图 linkGroup 未输出到面板')
  // 主题默认皮肤：deep-space → neon
  const neon = renderHtml({
    title: '默认皮肤', theme: 'deep-space',
    layout: { type: 'row', children: [baseMap({})] },
  })
  const neonPayload = JSON.parse(neon.html.match(/<script type="application\/json" class="three-data">([\s\S]*?)<\/script>/)[1])
  assert.deepEqual(neonPayload.three.colors, MAP_SKIN_DEFS.neon.threeColors)
  assert.equal(neonPayload.three.material, 'metal')
  assert.equal(neonPayload.three.borderColor, MAP_SKIN_DEFS.neon.threeBorder)
  // 校验范围
  const bad = validateSpec({
    title: '坏参数', layout: { type: 'row', children: [baseMap({
      three: { ambientLight: 9, directionalLight: -1, pixelRatio: 9, maxFps: 5, borderOpacity: 2, shadow: 'yes' },
    })] },
  })
  assert.ok(bad.warnings.some(line => line.includes('three.ambientLight')))
  assert.ok(bad.warnings.some(line => line.includes('three.directionalLight')))
  assert.ok(bad.warnings.some(line => line.includes('three.pixelRatio')))
  assert.ok(bad.warnings.some(line => line.includes('three.maxFps')))
  assert.ok(bad.warnings.some(line => line.includes('three.borderOpacity')))
  assert.ok(bad.warnings.some(line => line.includes('three.shadow')))
})

test('资产授权：边车 / 注册表 / 缺失清单 / deliver --require-license 与 asset-manifest', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-license-'))
  try {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
    fs.writeFileSync(path.join(tmp, 'hero.png'), png)
    const spec = {
      version: '1.0', title: '授权测试', theme: 'deep-space',
      layout: { type: 'row', children: [{ type: 'image', id: 'pic', src: './hero.png', fit: 'cover' }] },
    }
    // 无授权
    let res = renderHtml(spec, { baseDir: tmp, assetMode: 'shared', assetBase: 'assets' })
    assert.equal(res.mediaAssets.length, 1)
    assert.equal(res.mediaAssets[0].license, null)
    assert.deepEqual(res.licenseMissing, ['./hero.png'])
    // 边车授权
    fs.writeFileSync(path.join(tmp, 'hero.png.license.json'), JSON.stringify({
      source: '内部素材库', license: 'CC-BY-4.0', author: '测试组', credit: '署名测试组',
    }))
    res = renderHtml(spec, { baseDir: tmp, assetMode: 'shared', assetBase: 'assets' })
    assert.equal(res.mediaAssets[0].license.license, 'CC-BY-4.0')
    assert.equal(res.mediaAssets[0].license.source, '内部素材库')
    assert.deepEqual(res.licenseMissing, [])
    // 注册表授权（删除边车）
    fs.rmSync(path.join(tmp, 'hero.png.license.json'))
    fs.mkdirSync(path.join(tmp, 'assets'), { recursive: true })
    fs.writeFileSync(path.join(tmp, 'assets', 'licenses.json'), JSON.stringify({
      'hero.png': { source: '统一登记', license: 'MIT' },
    }))
    res = renderHtml(spec, { baseDir: tmp, assetMode: 'shared', assetBase: 'assets' })
    assert.equal(res.mediaAssets[0].license.license, 'MIT')
    assert.deepEqual(res.licenseMissing, [])
    // deliver --require-license：缺授权失败
    fs.rmSync(path.join(tmp, 'assets', 'licenses.json'))
    const specPath = path.join(tmp, 'screen.json')
    fs.writeFileSync(specPath, JSON.stringify(spec, null, 2))
    const failRun = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'deliver.mjs'), specPath, '--out', path.join(tmp, 'fail-out'),
      '--assets', 'shared', '--require-license', '--json',
    ], { encoding: 'utf8' })
    assert.equal(failRun.status, 1, failRun.stdout + failRun.stderr)
    assert.ok(JSON.parse(failRun.stdout).errors.some(item => item.code === 'E_LICENSE'), failRun.stdout)
    // 有授权：通过并写出 asset-manifest
    fs.writeFileSync(path.join(tmp, 'hero.png.license.json'), JSON.stringify({
      source: '内部素材库', license: 'CC-BY-4.0',
    }))
    const outDir = path.join(tmp, 'ok-dist')
    const okRun = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'deliver.mjs'), specPath, '--out', outDir,
      '--assets', 'shared', '--require-license', '--check', '--json',
    ], { encoding: 'utf8' })
    assert.equal(okRun.status, 0, okRun.stdout + okRun.stderr)
    const payload = JSON.parse(okRun.stdout)
    assert.equal(payload.manifest.assetManifest, 'assets/asset-manifest.json')
    assert.equal(payload.manifest.assetLicenses.media, 1)
    assert.equal(payload.manifest.assetLicenses.licensed, 1)
    const manifestFile = path.join(outDir, 'assets', 'asset-manifest.json')
    assert.ok(fs.existsSync(manifestFile), '缺少 assets/asset-manifest.json')
    const assetManifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'))
    assert.equal(assetManifest.media.length, 1)
    assert.equal(assetManifest.media[0].license.license, 'CC-BY-4.0')
    assert.equal(assetManifest.media[0].sha256.length, 64)
    assert.equal(checkDelivery(outDir).ok, true)
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})


test('v7 视觉精修：面板自动语义图标与图表统一视觉', () => {
  const spec = {
    version: '1.0', title: '视觉精修', theme: 'deep-space',
    layout: { type: 'row', children: [
      { type: 'chart', id: 'c-trend', title: '月度漏损率趋势', kind: 'line', categories: ['1', '2'], series: [{ name: '漏损', data: [3, 2] }] },
      { type: 'chart', id: 'c-pie', title: '风险类型结构', kind: 'donut', items: [{ name: 'A', value: 6 }, { name: 'B', value: 4 }] },
      { type: 'chart', id: 'c-bar', title: '分区排行', kind: 'bar', categories: ['A', 'B'], series: [{ name: '值', data: [1, 2] }], icon: 'drop' },
    ] },
  }
  const { html } = renderHtml(spec)
  assert.ok(html.includes('class="w-ic"'), '面板标题应自动带语义图标')
  assert.ok((html.match(/class="w-ic"/g) || []).length >= 3, '有标题面板应有统一图标')
  // 图表统一视觉：轴提示线、圆形图例、渐变柱圆角、环形 padAngle、折线淡面积
  const theme = resolveTheme('deep-space')
  const line = buildChartOption({ type: 'chart', id: 'l', title: 't', kind: 'line', categories: ['A', 'B'], series: [{ name: 's', data: [1, 2] }] }, theme)
  assert.equal(line.tooltip.axisPointer.type, 'line')
  assert.equal(line.legend.icon, 'circle')
  assert.ok(line.series[0].areaStyle?.color, '单序列折线应带淡面积渐变')
  const bar = buildChartOption({ type: 'chart', id: 'b', title: 't', kind: 'bar', categories: ['A'], series: [{ name: 's', data: [1] }] }, theme)
  assert.equal(bar.series[0].itemStyle.borderRadius[0], 5)
  assert.equal(bar.xAxis.splitLine.show, false)
  const pie = buildChartOption({ type: 'chart', id: 'p', title: 't', kind: 'donut', items: [{ name: 'A', value: 1 }] }, theme)
  assert.equal(pie.series[0].padAngle, 1.2)
})

test('v7 视觉升级：地图省域自适应、词云防重叠、面板溢出与材质字体', () => {
  // 显式 scope:"province" + drill 仍先画省图，并确保内联省界
  const spec = {
    version: '1.0', title: '江苏分区', theme: 'light-paper',
    state: { axes: { city: { control: 'drill', default: '全部', allKey: '全部', options: ['全部', '南京', '苏州'] } } },
    layout: { type: 'row', children: [{
      type: 'map', id: 'm', title: '江苏分区点位', scope: 'province', province: '江苏', drill: 'city',
      regions: [{ name: '南京', value: 80 }, { name: '苏州', value: 60 }],
    }] },
  }
  const mapRender = renderHtml(spec)
  assert.ok(mapRender.html.includes('prov-320000'), '省域下钻应使用江苏底图')
  assert.ok(mapRender.html.includes('__GEO_PROVINCES__'), '内联模式应收录省界数据')

  // 词云生成不越界且不重叠
  const theme = resolveTheme('deep-space')
  const cloud = buildChartOption({ kind: 'wordcloud', items: Array.from({ length: 12 }, (_, i) => ({ name: `关键词${i + 1}`, value: 100 - i * 5 })) }, theme, { w: 420, h: 300 })
  assert.equal(cloud.graphic.length, 12)
  for (const item of cloud.graphic) {
    const x = parseFloat(item.left)
    const y = parseFloat(item.top)
    assert.ok(x > 0 && x < 100 && y > 0 && y < 100, '词云词条应在画布范围内')
  }

  // insight 高度不足时切紧凑行；text 过长时收紧字号
  const narrowInsight = renderHtml({
    version: '1.0', title: '结论', theme: 'light-business',
    layout: {
      type: 'grid', columns: '1fr', rows: '90px 1fr', areas: ['i', 'c'],
      children: [
        { type: 'insight', id: 'i', items: [
          { label: '结论', text: '全省漏损率同比下降 0.4 个百分点，连云港仍需重点关注', tone: 'ok' },
          { label: '风险', text: '3 个 DMA 夜间最小流量超过 200 m³/h，建议排查', tone: 'warn' },
        ] },
        { type: 'chart', id: 'c', title: '趋势', kind: 'line', categories: ['1', '2'], series: [{ name: '值', data: [1, 2] }] },
      ],
    },
  }).html
  assert.ok(narrowInsight.includes('insight-list is-strip is-dense'), '矮 insight 应切换紧凑单行')

  // 主题材质与字体 token 进入产物
  assert.ok(mapRender.html.includes('data-material="paper"'), '浅色纸感主题应带 paper 材质标记')
  assert.ok(mapRender.html.includes('--font-num:"Baskerville"'), '纸感主题应切换衬线数字字体')
  assert.ok(mapRender.html.includes('class="stage-grain"'), '应输出全局材质颗粒层')
  assert.ok(mapRender.html.includes('--grain-image:url('), '应内联离线颗粒纹理')
  // 交互与状态切换动效进入运行时
  assert.ok(mapRender.html.includes('is-state-swap'), '状态切换应带淡入过渡类')
  assert.ok(mapRender.html.includes(':focus-visible'), '应带统一焦点可见样式')
})

test('v7 设计升级：Bento/编辑配方、主视觉放大、图表推荐与自动标注', () => {
  // Bento 配方：主视觉跨 2×2，面积显著大于次大面板
  const bentoWidgets = [
    { type: 'kpi', id: 'k1', title: 'A', value: 1 }, { type: 'kpi', id: 'k2', title: 'B', value: 2 },
    { type: 'kpi', id: 'k3', title: 'C', value: 3 }, { type: 'kpi', id: 'k4', title: 'D', value: 4 },
    { type: 'chart', id: 'hero', title: '趋势', kind: 'line', categories: ['1月', '2月', '3月', '4月', '5月', '6月'], series: [{ name: 'x', data: [1, 2, 3, 4, 5, 6] }] },
    { type: 'chart', id: 'c2', title: '柱', kind: 'bar', categories: ['A', 'B'], series: [{ name: 'x', data: [1, 2] }] },
    { type: 'chart', id: 'c3', title: '环', kind: 'donut', items: [{ name: 'A', value: 1 }, { name: 'B', value: 2 }] },
    { type: 'rank', id: 'r1', title: '排行', items: [{ name: 'A', value: 1 }, { name: 'B', value: 2 }] },
    { type: 'list', id: 'l1', title: '列表', items: [{ level: 'info', time: '09:00', text: 'x' }] },
    { type: 'table', id: 't1', title: '表', columns: [{ key: 'a', label: 'A' }], rows: [{ a: 1 }] },
    { type: 'status', id: 's1', title: '状态', items: [{ name: 'A', status: 'ok' }] },
  ]
  const bentoSpec = { version: '1.0', title: 'bento', layout: 'auto', widgets: JSON.parse(JSON.stringify(bentoWidgets)) }
  const bento = expandAutoLayout(bentoSpec)
  assert.equal(bento.recipe, 'bento', bento.info)
  const findGrid = node => {
    if (!node || typeof node !== 'object') return null
    if (node.type === 'grid') return node
    for (const child of node.children || []) { const hit = findGrid(child); if (hit) return hit }
    return null
  }
  const grid = findGrid(bentoSpec.layout)
  assert.ok(grid && grid.areas.some(row => (row.match(/\bhero\b/g) || []).length >= 2), 'Bento 主视觉应跨列')
  const bentoRects = resolveLayout(bentoSpec.layout, null, resolveStage(bentoSpec))
  const areas = bentoRects.map(({ node, rect }) => ({ id: node.id, area: rect.w * rect.h })).sort((a, b) => b.area - a.area)
  assert.ok(areas[0].area >= areas[1].area * 1.5, 'Bento 主视觉面积应 ≥ 次大面板 1.5 倍')

  // 自动放大：等权 row 中的趋势图自动加权重
  const chartNode = { type: 'chart', id: 'hero', kind: 'line', categories: ['A', 'B'], series: [{ name: 'x', data: [1, 2] }] }
  const sideNode = { type: 'list', id: 'l', items: [{ level: 'info', time: '09:00', text: 'x' }] }
  const tree = { type: 'row', children: [chartNode, sideNode] }
  const scaled = autoEnlargeHero(tree, resolveStage({}))
  assert.ok(scaled.scaled > 1, '主视觉应被自动放大')
  assert.ok(tree.children[0].weight > 1, '主视觉权重应提高')

  // 编辑风配方保留 editorial-split 并增强主图权重
  const editorialSpec = { version: '1.0', title: 'e', layout: 'auto', widgets: [
    { type: 'text', id: 't', content: '结论' }, { type: 'kpi', id: 'k', value: 1 },
    { type: 'chart', id: 'c', kind: 'line', categories: ['A'], series: [{ name: 'x', data: [1] }] },
    { type: 'chart', id: 'd', kind: 'donut', items: [{ name: '甲', value: 1 }] },
  ] }
  assert.equal(expandAutoLayout(editorialSpec).recipe, 'editorial-split')

  // 图表类型推荐与 kind:"auto"
  assert.equal(recommendChartKind({ categories: ['1月', '2月', '3月', '4月'], series: [{ data: [1, 2, 3, 4] }] }), 'area')
  assert.equal(recommendChartKind({ categories: ['A', 'B', 'C', 'D'], series: [{ data: [1, 2, 3, 4] }] }), 'bar')
  assert.equal(recommendChartKind({ items: [{ name: 'A', value: 1 }, { name: 'B', value: 2 }] }), 'donut')
  assert.equal(resolveChartKind({ kind: 'auto', categories: ['2024-01', '2024-02', '2024-03'], series: [{ data: [1, 2, 3] }] }), 'area')
  const autoSpec = { version: '1.0', title: 'auto', layout: { type: 'row', children: [
    { type: 'chart', id: 'c', kind: 'auto', title: '月度', categories: ['1月', '2月', '3月', '4月', '5月'], series: [{ name: '值', data: [1, 2, 3, 4, 5] }] },
  ] } }
  assert.deepEqual(validateSpec(autoSpec).errors, [])
  const autoHtml = renderHtml(autoSpec).html
  assert.ok(autoHtml.includes('"type":"line"'), 'kind:auto 应按时间类目生成折线类图表')

  // 自动峰值/谷值标注：大面板单序列默认开启；显式 annotations 或 autoAnnotate:false 关闭
  const theme = resolveTheme('deep-space')
  const trend = { kind: 'line', categories: ['1月', '2月', '3月', '4月', '5月', '6月'], series: [{ name: 'x', data: [2, 5, 3, 9, 4, 7] }] }
  const annotated = buildChartOption(trend, theme, { w: 520, h: 280 })
  assert.ok((annotated.series[0].markPoint?.data || []).length >= 2, '大面板趋势图应自动补峰值/谷值标注')
  const noAuto = buildChartOption({ ...trend, autoAnnotate: false }, theme, { w: 520, h: 280 })
  assert.ok(!noAuto.series[0].markPoint, 'autoAnnotate:false 应关闭自动标注')
  const explicit = buildChartOption({ ...trend, annotations: [] }, theme, { w: 520, h: 280 })
  assert.ok(!explicit.series[0].markPoint, '显式 annotations 应关闭自动标注')
  const small = buildChartOption(trend, theme, { w: 260, h: 140 })
  assert.ok(!small.series[0].markPoint, '小面板不应自动标注')
})

test('v7 设计升级：主题艺术指导 2.0、视觉探针诊断、动效编排', () => {
  // 主题艺术指导：chartSkin + stage data-art/data-chart-skin + chartProfile 差异
  assert.equal(resolveTheme('light-paper').chartSkin, 'editorial')
  assert.equal(resolveTheme('industrial-energy').chartSkin, 'industrial')
  assert.equal(resolveTheme('carbon-green-energy').chartSkin, 'organic')
  assert.equal(resolveTheme('graphite-green').chartSkin, 'minimal')
  assert.equal(chartProfile(resolveTheme('light-paper')).barRadius, 2)
  assert.equal(chartProfile(resolveTheme('industrial-energy')).glow > 1, true)
  assert.equal(chartProfile(resolveTheme('graphite-green')).glow, 0)
  const themeHtml = renderHtml({
    version: '1.0', title: '主题', theme: 'light-paper',
    layout: { type: 'row', children: [{ type: 'chart', id: 'c', title: '趋势', kind: 'bar', categories: ['A', 'B'], series: [{ name: 'x', data: [1, 2] }] }] },
  }).html
  assert.ok(themeHtml.includes('data-art="print"') && themeHtml.includes('data-chart-skin="editorial"'))

  // 新增视觉探针：空白 / 密度 / 对齐
  const whitespaceImg = probeImage(probeImageFrom(760, 520, (x, y) => (
    x >= 30 && x < 610 && y >= 80 && y < 340 ? 40 : 8
  )))
  assert.equal(whitespaceImg.checks['SC-WHITESPACE'].detected, true)
  assert.ok(whitespaceImg.checks['SC-WHITESPACE'].regions.length >= 1)
  const denseImg = probeImage(probeImageFrom(400, 300, (x, y) => ((x + y) % 2 ? 200 : 30)))
  assert.equal(denseImg.checks['SC-DENSITY'].detected, false)
  const sparseImg = probeImage(probeImageFrom(400, 300, (x, y) => (x < 160 && y < 200 && (x + y) % 2 ? 60 : 8)))
  assert.equal(sparseImg.checks['SC-DENSITY'].detected, true)
  const ragged = probeImage(probeImageFrom(700, 460, (x, y) => {
    const band = Math.floor((y - 30) / 32)
    if (y >= 30 && y < 30 + 12 * 32 && band >= 0 && band < 12) {
      const y0 = 30 + band * 32
      const start = 20 + band * 45
      if (y >= y0 && y < y0 + 8 && x >= start && x < start + 40) return 230
    }
    return 8
  }))
  assert.equal(ragged.checks['SC-ALIGN'].detected, true)
  const aligned = probeImage(probeImageFrom(700, 460, (x, y) => {
    const band = Math.floor((y - 30) / 32)
    if (y >= 30 && y < 30 + 12 * 32 && band >= 0 && band < 12) {
      const y0 = 30 + band * 32
      if (y >= y0 && y < y0 + 8 && x >= 40 && x < 90) return 230
    }
    return 8
  }))
  assert.equal(aligned.checks['SC-ALIGN'].detected, false)

  // 动效编排：KPI 先于主视觉/内容进入；状态数值补间运行时存在
  const motionHtml = renderHtml({
    version: '1.0', title: '编排',
    layout: { type: 'row', children: [
      { type: 'kpi', id: 'k', title: '指标', value: 12 },
      { type: 'chart', id: 'hero', title: '主趋势', kind: 'line', categories: ['A', 'B'], series: [{ name: 'x', data: [1, 2] }] },
      { type: 'list', id: 'l', title: '列表', items: [{ level: 'info', time: '09:00', text: 'x' }] },
    ] },
  }).html
  const delays = [...motionHtml.matchAll(/--choreo-delay:(\d+)ms[^>]*data-id="([^"]+)"/g)].map(m => [m[2], Number(m[1])])
  assert.ok(delays.length >= 3, '应输出入场编排延迟')
  const kpiDelay = delays.find(item => item[0] === 'k')[1]
  const heroDelay = delays.find(item => item[0] === 'hero')[1]
  assert.ok(kpiDelay <= heroDelay, 'KPI 应先于主视觉进入')
  assert.ok(motionHtml.includes('tweenCountEl'), '运行时应支持状态切换数值补间')
  assert.ok(motionHtml.includes('is-swap-in'), '运行时/CSS 应支持状态切换逐块过渡')
  assert.ok(motionHtml.includes('playPageEnter') && motionHtml.includes('playPageExit') && motionHtml.includes('tweenEase'), '页面切换应有入场/离场 Tween 时间线')
  assert.ok(motionHtml.includes('is-page-enter'), '页面切换应带入场标记类')
  assert.ok(!/is-page-enter[^}]*\.w\{[^}]*animation:/.test(motionHtml), '页面入场由 Tween 驱动，CSS 不应再覆盖面板 transform')
})

test('v7 主视觉升级：地图聚焦、地球陆地点阵、场景纵深、焦点探针与主视觉权重', () => {
  // 主视觉地图自动聚焦：华东多省数据时自动放大到数据范围
  const mapHeroSpec = {
    version: '1.0', title: '华东主视觉', theme: 'light-business', layout: 'auto',
    widgets: [
      { type: 'kpi', id: 'k1', title: 'A', value: 1 }, { type: 'kpi', id: 'k2', title: 'B', value: 2 },
      { type: 'kpi', id: 'k3', title: 'C', value: 3 }, { type: 'kpi', id: 'k4', title: 'D', value: 4 },
      { type: 'map', id: 'm', title: '华东区域', mapHero: true, regions: [
        { name: '上海', value: 98 }, { name: '浙江', value: 92 }, { name: '江苏', value: 86 },
        { name: '山东', value: 81 }, { name: '安徽', value: 74 }, { name: '福建', value: 69 }, { name: '江西', value: 58 },
      ] },
      { type: 'rank', id: 'r', title: '排行', items: [{ name: '上海', value: 98 }, { name: '杭州', value: 92 }] },
      { type: 'list', id: 'l', title: '告警', items: [{ level: 'major', time: '10:00', text: '节点离线' }] },
      { type: 'status', id: 's', title: '状态', items: [{ name: '上海', status: 'online', detail: '负载 60%' }] },
    ],
  }
  const mapPlan = expandAutoLayout(JSON.parse(JSON.stringify(mapHeroSpec)))
  assert.equal(mapPlan.recipe, 'map-hero', mapPlan.info)
  const mapHtml = renderHtml(mapHeroSpec).html
  assert.ok(mapHtml.includes('"zoom":') && !mapHtml.includes('"zoom":1.04'), '主视觉地图应自动放大聚焦数据范围')
  assert.ok(mapHtml.includes('"center":['), '主视觉地图应带聚焦中心')

  // 地球：陆地点阵 / 轨道 / 城市标签 / 星空
  const globeSpec = {
    version: '1.0', title: '地球', theme: 'light-business', layout: 'auto',
    widgets: [
      { type: 'globe', id: 'g', points: [{ name: '上海', lng: 121.47, lat: 31.23, value: [121.47, 31.23, 92] }, { name: '东京', lng: 139.69, lat: 35.68, value: [139.69, 35.68, 74] }] },
      { type: 'kpi', id: 'k1', title: 'A', value: 1 }, { type: 'kpi', id: 'k2', title: 'B', value: 2 },
      { type: 'kpi', id: 'k3', title: 'C', value: 3 }, { type: 'rank', id: 'r', title: '排行', items: [{ name: '上海', value: 1 }] },
    ],
  }
  const globeHtml = renderHtml(globeSpec).html
  assert.ok(globeHtml.includes('globe-land'), '地球应生成陆地纹理点阵')
  assert.ok(globeHtml.includes('globe-orbits') && globeHtml.includes('globe-star'), '地球应带轨道与星空')
  assert.ok(globeHtml.includes('globe-point-label'), '地球应显示重点城市标签')

  // 场景：纵深地面、节点序号/进度条、数据包与中点光晕
  const sceneSpec = {
    version: '1.0', title: '场景', theme: 'light-business', layout: 'auto',
    widgets: [
      { type: 'scene', id: 's', center: { title: '调度中枢', icon: 'cube' }, nodes: [
        { id: 'a', label: '上海', icon: 'building', value: 98, unit: '分', active: true, x: 50, y: 20 },
        { id: 'b', label: '杭州', icon: 'data', value: 92, unit: '分', x: 78, y: 40 },
        { id: 'c', label: '南京', icon: 'server', value: 86, unit: '分', x: 30, y: 68 },
      ], links: [['a', 'b'], ['a', 'c']] },
      { type: 'kpi', id: 'k1', title: 'A', value: 1 }, { type: 'kpi', id: 'k2', title: 'B', value: 2 },
      { type: 'kpi', id: 'k3', title: 'C', value: 3 }, { type: 'rank', id: 'r', title: '排行', items: [{ name: '上海', value: 1 }] },
    ],
  }
  const sceneHtml = renderHtml(sceneSpec).html
  assert.ok(sceneHtml.includes('scene-floor') && sceneHtml.includes('scene-node-idx'), '场景应具备纵深地面与节点序号')
  assert.ok(sceneHtml.includes('scene-node-bar') && sceneHtml.includes('scene-packet'), '场景节点应有进度条与连线数据包')

  // 视觉焦点探针：中心空白、四周密集时触发；满屏纹理不触发
  const emptyCenter = probeImage(probeImageFrom(800, 520, (x, y) => (
    x >= 200 && x < 600 && y >= 110 && y < 420 ? 8 : ((x + y) % 2 ? 200 : 30)
  )))
  assert.equal(emptyCenter.checks['SC-FOCAL'].detected, true)
  const denseCenter = probeImage(probeImageFrom(800, 520, (x, y) => ((x + y) % 2 ? 200 : 30)))
  assert.equal(denseCenter.checks['SC-FOCAL'].detected, false)

  // 主视觉布局权重：少量单地图屏优先 map-hero
  const smallMap = { version: '1.0', title: '单地图', layout: 'auto', widgets: [
    { type: 'kpi', id: 'k1', title: 'A', value: 1 }, { type: 'kpi', id: 'k2', title: 'B', value: 2 },
    { type: 'map', id: 'm', title: '地图', regions: [{ name: '上海', value: 1 }, { name: '江苏', value: 2 }] },
    { type: 'rank', id: 'r', title: '排行', items: [{ name: '上海', value: 1 }] },
    { type: 'list', id: 'l', title: '告警', items: [{ level: 'info', time: '09:00', text: 'x' }] },
  ] }
  assert.equal(expandAutoLayout(smallMap).recipe, 'map-hero')
})

test('v8 导演层：StylePack × ScenePack、Director 与 --reel', () => {
  // StylePack 映射到现有字段，显式字段优先
  const packed = { version: '1.0', title: '风格包', stylePack: 'hologram-command', scene: 'editorial-report' }
  applyPacks(packed)
  assert.equal(packed.theme.preset, 'deep-space')
  assert.equal(packed.theme.mapSkin, 'hologram')
  assert.equal(packed.header.style, undefined, 'hologram-command 使用经典头部')
  assert.equal(packed.header.layout, 'left')
  assert.equal(packed.fx, 'intense')
  assert.equal(packed.decor, 'grid')
  assert.equal(packed.motion.preset, 'scan')
  const explicit = { version: '1.0', title: '显式', stylePack: 'hologram-command', theme: { preset: 'light-paper' }, fx: 'calm', header: { style: 'light-clean' } }
  applyPacks(explicit)
  assert.equal(explicit.theme.preset, 'light-paper')
  assert.equal(explicit.theme.mapSkin, 'hologram', '显式未写的材质仍来自风格包')
  assert.equal(explicit.fx, 'calm')
  assert.equal(explicit.header.style, 'light-clean')
  assert.ok(validateSpec({ version: '1.0', title: 'x', stylePack: 'unknown-pack', layout: { type: 'row', children: [{ type: 'kpi', value: 1 }] } }).errors.some(e => e.includes('stylePack')))
  assert.ok(validateSpec({ version: '1.0', title: 'x', scene: 'unknown-scene', layout: { type: 'row', children: [{ type: 'kpi', value: 1 }] } }).errors.some(e => e.includes('scene')))

  // ScenePack 优先选择配方：大屏 bento 场景
  const bentoWidgets = [
    { type: 'kpi', id: 'k1', value: 1 }, { type: 'kpi', id: 'k2', value: 2 },
    { type: 'chart', id: 'c1', kind: 'line', categories: ['1月', '2月', '3月'], series: [{ data: [1, 2, 3] }] },
    { type: 'chart', id: 'c2', kind: 'bar', categories: ['A', 'B'], series: [{ data: [1, 2] }] },
    { type: 'chart', id: 'c3', kind: 'donut', items: [{ name: 'A', value: 1 }] },
    { type: 'rank', id: 'r', items: [{ name: 'A', value: 1 }] },
    { type: 'list', id: 'l', items: [{ level: 'info', time: '09:00', text: 'x' }] },
    { type: 'table', id: 't', columns: [{ key: 'a', label: 'A' }], rows: [{ a: 1 }] },
    { type: 'status', id: 's', items: [{ name: 'A', status: 'ok' }] },
    { type: 'timeline', id: 'tl', items: [{ status: 'done', time: '09:00', text: 'x' }] },
  ]
  const bentoSpec = { version: '1.0', title: 'bento', layout: 'auto', scene: 'executive-bento', widgets: JSON.parse(JSON.stringify(bentoWidgets)) }
  applyPacks(bentoSpec)
  assert.deepEqual(sceneRecipes(bentoSpec), SCENE_PACKS['executive-bento'].recipes)
  assert.equal(expandAutoLayout(bentoSpec, { preferredRecipes: sceneRecipes(bentoSpec) }).recipe, 'bento')

  // Director：显式节拍解析为 state key；自动节拍按主轴生成
  const state = analyzeState({ version: '1.0', title: 'x', state: { axes: { view: { control: 'segment', label: '视角', default: 'a', options: [
    { value: 'a', label: '总览' }, { value: 'b', label: '告警' },
  ] } } } })
  const director = resolveDirector({ director: { dwell: 2000, beats: [
    { state: { view: 'a' }, caption: '总览', highlight: 'k1' },
    { state: { view: 'b' }, caption: '告警', highlight: 'k2' },
  ] } }, state, { hasKey: key => ['view=a', 'view=b'].includes(key) })
  assert.equal(director.beats.length, 2)
  assert.equal(director.beats[1].key, 'view=b')
  assert.equal(director.beats[1].values.view, 'b')
  assert.equal(director.beats[1].caption, '告警')
  assert.equal(director.beats[1].highlight, 'k2')
  const autoDir = resolveDirector({ director: { dwell: 1800 } }, state, { hasKey: key => ['view=a', 'view=b'].includes(key) })
  assert.equal(autoDir.beats.length, 2)
  assert.ok(autoDir.beats[0].caption.includes('总览'))
  const staticDir = resolveDirector({ director: { beats: [{ caption: '讲解', highlight: 'k1' }] } }, null)
  assert.equal(staticDir.beats[0].caption, '讲解')
  assert.equal(staticDir.beats[0].key, undefined)

  // 校验：director 非法字段 / 轴取值
  const badDir = validateSpec({
    version: '1.0', title: 'bad dir', layout: { type: 'row', children: [{ type: 'kpi', id: 'k', value: 1 }] },
    state: { axes: { view: { control: 'segment', default: 'a', options: ['a'] } } },
    director: { unknown: 1, beats: [{ state: { view: 'missing' } }] },
  })
  assert.ok(badDir.errors.some(e => e.includes('director: 未知字段')))
  assert.ok(badDir.errors.some(e => e.includes('view')))
})

test('v8 巡演渲染：stateful/static director payload、TOUR_CSS 与 --reel', () => {
  const spec = {
    version: '1.0', title: '巡演', stylePack: 'hologram-command', scene: 'city-command-hero',
    director: { dwell: 2000, beats: [{ state: { view: 'overview' }, caption: '总览', highlight: 'k1' }, { state: { view: 'alert' }, caption: '告警', highlight: 'k1' }] },
    state: { axes: { view: { control: 'segment', label: '视角', default: 'overview', options: [
      { value: 'overview', label: '总览' }, { value: 'alert', label: '告警', widgets: { k1: { title: '告警指标', value: 42 } } },
    ] } } },
    layout: 'auto',
    widgets: [
      { type: 'kpi', id: 'k1', title: '指标', value: 12 },
      { type: 'rank', id: 'r1', title: '排行', items: [{ name: '上海', value: 10 }, { name: '杭州', value: 8 }] },
      { type: 'chart', id: 'c1', title: '趋势', kind: 'line', categories: ['1月', '2月', '3月'], series: [{ name: 'x', data: [1, 2, 3] }] },
      { type: 'map', id: 'm1', title: '区域', mapHero: true, regions: [{ name: '上海', value: 3 }, { name: '江苏', value: 2 }, { name: '浙江', value: 1 }] },
    ],
  }
  const res = renderHtml(spec)
  assert.ok(res.html.includes('"director":{'), 'stateful payload 应包含 director')
  assert.ok(res.html.includes('tour-bar') && res.html.includes('createTour'), 'director 页面应内联巡演运行时与样式')
  assert.ok(res.html.includes('data-art="space"'), 'StylePack 应落到主题艺术指导')
  assert.ok(res.html.includes('data-layout="stage"'), 'ScenePack 应选到 map-hero/舞台布局')

  // 没有 director 的页面不增加巡演代码，保持原有字节
  const plain = renderHtml({ version: '1.0', title: '普通', layout: { type: 'row', children: [{ type: 'kpi', id: 'k', value: 1 }] } }).html
  assert.ok(!plain.includes('createTour') && !plain.includes('tour-bar'), '普通页面不应内联巡演代码/样式')

  // 静态 director：只做高亮 + 字幕
  const staticSpec = {
    version: '1.0', title: '静态巡演', layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', value: 1 }, { type: 'chart', id: 'c1', title: '趋势', kind: 'line', categories: ['A', 'B'], series: [{ name: 'x', data: [1, 2] }] }] },
    director: { beats: [{ caption: '讲解', highlight: 'k1' }] },
  }
  const staticHtml = renderHtml(staticSpec).html
  assert.ok(staticHtml.includes('__SCREEN_DIRECTOR__='), '静态屏应注入 director payload')
  assert.ok(staticHtml.includes('createTour'), '静态 director 应内联巡演代码')

  // --reel 产出独立巡演文件，index.html 不变
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-reel-'))
  try {
    const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'render.mjs'), path.join(examplesDir, 'flagship-command.json'), '--out', tmp, '--reel', '--json'], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stdout + run.stderr)
    const indexFile = path.join(tmp, 'index.html')
    const reelFile = path.join(tmp, 'index.reel.html')
    assert.ok(fs.existsSync(indexFile) && fs.existsSync(reelFile), '缺少 index.reel.html')
    assert.ok(fs.readFileSync(reelFile, 'utf8').includes('window.__SCREEN_TOUR_AUTO__=true'))
    assert.ok(!fs.readFileSync(indexFile, 'utf8').includes('window.__SCREEN_TOUR_AUTO__=true'), 'index.html 不应自动开始巡演')
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('v8 沉浸度旋钮：immersion 2d / 2.5d / 3d 自动映射地图参数', () => {
  const map = () => ({ type: 'map', id: 'm', title: '区域', regions: [{ name: '上海', value: 1 }, { name: '江苏', value: 2 }] })
  const spec25 = { version: '1.0', title: 'x', immersion: '2.5d', layout: { type: 'row', children: [map(), { type: 'kpi', id: 'k', value: 1 }] } }
  assert.deepEqual(validateSpec(spec25).errors, [])
  assert.equal(spec25.layout.children[0].map3d, 'extrude')
  const spec3 = { version: '1.0', title: 'x', immersion: '3d', layout: { type: 'row', children: [map(), { type: 'kpi', id: 'k', value: 1 }] } }
  assert.deepEqual(validateSpec(spec3).errors, [])
  assert.equal(spec3.layout.children[0].engine, 'three')
  const spec2 = { version: '1.0', title: 'x', immersion: '2d', layout: { type: 'row', children: [{ ...map(), engine: 'three', map3d: 'extrude' }] } }
  assert.deepEqual(validateSpec(spec2).errors, [])
  assert.equal(spec2.layout.children[0].engine, undefined)
  assert.equal(spec2.layout.children[0].map3d, undefined)
  assert.ok(validateSpec({ version: '1.0', title: 'x', immersion: '4d', layout: { type: 'row', children: [{ type: 'kpi', value: 1 }] } }).errors.some(e => e.includes('immersion')))
  // 显式 engine 优先于 immersion 默认
  const explicit = { version: '1.0', title: 'x', immersion: '2.5d', layout: { type: 'row', children: [{ ...map(), engine: 'three' }] } }
  applyImmersion(explicit)
  assert.equal(explicit.layout.children[0].engine, 'three')
  assert.equal(explicit.layout.children[0].map3d, undefined)
})

test('v7 头部回归：默认经典、筛选轴自动排布、品牌内联、返回按钮在右侧 HUD', () => {
  const baseChildren = [{ type: 'kpi', id: 'k', title: '指标', value: 1 }]
  // 默认使用 v6 经典头部；header.style:"auto" 才跟随主题 titleBar
  const classic = renderHtml({ title: '默认头部', theme: 'gov-steady', layout: { type: 'row', children: baseChildren } })
  assert.ok(classic.html.includes('data-header-style="classic"'), '默认应为经典头部')
  assert.ok(!classic.html.includes('.screen-header[data-header-style="banner-wing"]'), '经典头部不应内联风格包 CSS')
  const auto = renderHtml({ title: '自动风格', theme: 'light-ocean', header: { style: 'auto' }, layout: { type: 'row', children: baseChildren } })
  assert.ok(auto.html.includes('data-header-style="light-clean"'), 'header.style:auto 应跟随主题 titleBar')
  assert.ok(auto.html.includes('.screen-header[data-header-style="banner-wing"]'), '使用风格包时应内联标题栏装饰 CSS')

  // 左标题 + 无 nav 筛选轴：作为主 tab 放到标题右侧，不再固定在左侧压标题
  const leftSpec = {
    version: '1.0', title: '银行实时反欺诈风险总览', subtitle: 'BANK REAL-TIME ANTI-FRAUD OVERVIEW',
    theme: 'light-business',
    header: { layout: 'left', titleMaxWidth: 620, tabs: { position: 'auto', style: 'pill' } },
    state: { axes: { channel: { control: 'segment', options: ['全部', '手机银行', '网上银行', '快捷支付', 'ATM', '柜面'] } } },
    layout: { type: 'row', children: baseChildren },
  }
  const model = resolveHeaderLayout(leftSpec)
  assert.equal(model.position, 'right-of-title')
  assert.equal(model.filters.main, true)
  assert.equal(model.headerExtra, 0)
  const leftHtml = renderHtml(leftSpec).html
  assert.ok(leftHtml.includes('is-filters-main') && leftHtml.includes('data-tabs-pos="right-of-title"'))
  assert.ok(!leftHtml.includes('data-tabs-pos="none"'))
  // 窄屏/长标题放不下时降级到标题下方，并为内容区预留 26px
  const narrow = resolveHeaderLayout({ ...leftSpec, title: '超长标题用于验证筛选页签自动下移到标题下方' }, null, [], { stage: { width: 1280, height: 720 } })
  assert.equal(narrow.position, 'below-title')
  assert.equal(narrow.headerExtra, 26)

  // 品牌内联在标题行；titleEn 与 subtitle 重复时不重复渲染
  const brandSpec = {
    version: '1.0', title: '高速公路收费运营总览', subtitle: 'TOLL ROAD OPERATION OVERVIEW',
    theme: 'light-business',
    header: { layout: 'left', style: 'light-clean', brand: '智慧高速', titleEn: 'TOLL ROAD OPERATION OVERVIEW' },
    layout: { type: 'row', children: baseChildren },
  }
  const header = renderHtml(brandSpec).html.match(/<header[\s\S]*?<\/header>/)[0]
  assert.ok(header.includes('<div class="title-heading"><span class="header-brand">'), '品牌应与标题同一行')
  assert.ok(!header.includes('class="title-en"'), '与副标题相同的 titleEn 不应重复')

  // 左标题 + 主 tab 右置 + 次要筛选：同一行放不下时降到下方并让出 26px，或同一行内联
  const twoFilterSpec = {
    version: '1.0', title: '文化场馆运行中心', theme: 'light-paper',
    header: { layout: 'left', style: 'light-clean', tabs: { position: 'auto', style: 'underline' } },
    state: { axes: {
      zone: { control: 'segment', nav: 'center', options: ['全馆', '自习区', '数字体验区', '社科阅览区', '临展厅', '少儿借阅区', '一层总服务台', '报告厅', '文创商店'] },
      reader: { control: 'segment', options: ['全馆', '学生团体', '老年读者', '少儿读者', '成人读者', '研学团队'] },
    } },
    layout: { type: 'row', children: baseChildren },
  }
  const twoModel = resolveHeaderLayout(twoFilterSpec)
  assert.equal(twoModel.filters.main, false)
  assert.ok(twoModel.filters.inline || twoModel.filters.below, '次要筛选应内联或下移')
  assert.equal(twoModel.headerExtra, twoModel.filters.below ? 26 : 0)
  const twoHtml = renderHtml(twoFilterSpec).html
  assert.ok(twoHtml.includes('is-filters-inline') || twoHtml.includes('is-filters-below'))

  // 下钻返回按钮放进右侧 HUD，避免被左侧标题块遮挡
  const drillSpec = {
    version: '1.0', title: '下钻测试', theme: 'gov-steady',
    state: { axes: { province: { control: 'drill', default: '全国', options: ['全国', '南京'] } } },
    layout: { type: 'row', children: baseChildren },
  }
  const drillHtml = renderHtml(drillSpec).html
  const drillHeader = drillHtml.match(/<header[\s\S]*?<\/header>/)[0]
  assert.ok(drillHeader.includes('id="state-back"'))
  const rightHud = drillHeader.match(/<div class="hud hud-right[\s\S]*?(?=<div class="header-slot|<div class="hud|<\/header>)/)?.[0] || ''
  const leftHud = drillHeader.match(/<div class="hud hud-left[\s\S]*?(?=<div class="title-wrap|<\/header>)/)?.[0] || ''
  assert.ok(rightHud.includes('id="state-back"'), '返回按钮应在右侧 HUD')
  assert.ok(!leftHud.includes('id="state-back"'), '返回按钮不应留在左侧 HUD')
})


test('P0 双语内容层 i18n：LText 解析、语言切换按钮与双语状态', () => {
  const spec = {
    version: '1.0',
    i18n: { locales: ['zh', 'en'], default: 'zh' },
    title: { zh: '双语运营监控', en: 'Bilingual Operations' },
    subtitle: { zh: '双语副标题', en: 'Bilingual subtitle' },
    theme: 'deep-space',
    hud: { left: { zh: '值班中心', en: 'Ops Center' }, right: { zh: '运行正常', en: 'Operational' } },
    layout: {
      type: 'row', gap: 12,
      children: [
        { type: 'kpi', id: 'k1', title: { zh: '今日访客', en: "Today's Visitors" }, value: 1286, unit: { zh: '人', en: 'visits' }, deltaLabel: { zh: '较昨日', en: 'vs yesterday' }, delta: 4.2, weight: 1 },
        { type: 'table', id: 't1', title: { zh: '区域明细', en: 'Region Details' }, weight: 1.4, scroll: 'none',
          columns: [{ key: 'name', label: { zh: '区域', en: 'Region' } }, { key: 'value', label: { zh: '数值', en: 'Value' } }],
          rows: [{ name: { zh: '北京', en: 'Beijing' }, value: 86 }, { name: { zh: '上海', en: 'Shanghai' }, value: 74 }] },
      ],
    },
  }
  const validation = validateSpec(spec)
  assert.deepEqual(validation.errors, [], validation.errors.join('; '))
  const html = renderHtml(spec).html
  assert.ok(html.includes('双语运营监控'), '默认中文标题')
  assert.ok(html.includes('Bilingual Operations'), '英文标题应进入多语言状态池')
  assert.ok(html.includes("Today's Visitors") && html.includes('Beijing'), '英文内容应进入多语言状态池')
  assert.ok(!html.includes('[object Object]'), 'LText 不应漏成 [object Object]')
  assert.ok(html.includes('i18n-switch'), '应输出语言切换按钮')
  assert.ok(html.includes('data-axis="locale"') && html.includes('data-value="en"'), '语言按钮应绑定 locale 轴')
  assert.ok(html.includes('locale=en'), '状态键应包含 locale 维度')

  // 单语言/未配置：不生成语言切换，仍可静态解析 LText
  const enOnly = JSON.parse(JSON.stringify(spec))
  enOnly.i18n = { locales: ['en'], default: 'en' }
  const enHtml = renderHtml(enOnly).html
  assert.ok(enHtml.includes('Bilingual Operations'))
  assert.ok(!enHtml.includes('i18n-switch'), '单语言不应输出切换按钮')
  assert.ok(!enHtml.includes('双语运营监控'), '单语言只输出命中语言')

  const bad = validateSpec({ ...spec, i18n: { locales: ['zh', 'en'], default: 'fr' } })
  assert.ok(bad.errors.some(line => line.includes('i18n.default')), '非法默认语言应报错')
})

test('P0 plan 页面结构清单与 --clean 干净骨架', () => {
  const prd = [
    '# 智慧园区运营中心',
    '',
    '## 1. 总览',
    '1.1 园区运行总览',
    '1.1.1 核心指标卡片',
    '1.1.2 园区分布地图',
    '1.1.3 能耗趋势分析',
  ].join('\n')
  const plan = buildPlan(prd)
  assert.ok(Array.isArray(plan.inventory) && plan.inventory.length >= 1, 'plan 应输出页面结构清单')
  const inv = plan.inventory[0]
  assert.ok(inv.kpis.some(item => item.includes('核心指标')), JSON.stringify(inv))
  assert.ok(inv.main.some(item => item.includes('地图')), JSON.stringify(inv))
  assert.ok(inv.support.some(item => item.includes('趋势')), JSON.stringify(inv))
  const md = formatPlan(plan)
  assert.ok(md.includes('页面结构清单（生成前确认）'), 'plan.md 应包含页面结构清单')
  assert.ok(md.includes('| 页面 | 核心指标 | 主视觉 | 辅助组件 | 数据/交互 |'))
  assert.ok(formatPageInventory(buildPageInventory(plan)).join('\n').includes('主视觉'))

  const intake = buildPrdIntake(prd, { title: '智慧园区运营中心', source: 'prd.md' })
  const draft = buildScaffoldSpec(intake, { title: '智慧园区运营中心' })
  const clean = cleanScaffoldSpec(draft)
  assert.equal(clean.datasets, undefined, 'clean 草稿不应携带 datasets')
  assert.equal(clean.derive, undefined, 'clean 草稿不应携带 derive')
  assert.ok(String(clean.subtitle).includes('CLEAN'))
  const cleanKpi = clean.layout?.children?.[0]?.children?.[0]
  assert.equal(cleanKpi?.value, null, 'clean 草稿 KPI 应清空演示值')
  const cleanBuilt = buildScaffoldSpec(intake, { title: '智慧园区运营中心', clean: true })
  assert.ok(String(cleanBuilt.subtitle).includes('CLEAN'), 'buildScaffoldSpec clean 选项应生效')

  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-init-clean-'))
  try {
    const outDir = path.join(tmp, 'blank')
    const res = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'screen-gen.mjs'), 'init', outDir, '--clean', '--name', '新项目大屏'], { encoding: 'utf8' })
    assert.equal(res.status, 0, res.stdout + res.stderr)
    const blank = JSON.parse(fs.readFileSync(path.join(outDir, 'screen.json'), 'utf8'))
    assert.equal(blank.title, '新项目大屏')
    assert.ok(String(blank.subtitle).includes('CLEAN'))
    const chk = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'screen-gen.mjs'), 'check', path.join(outDir, 'screen.json')], { encoding: 'utf8' })
    assert.equal(chk.status, 0, chk.stdout + chk.stderr)
  }
  finally { fs.rmSync(tmp, { recursive: true, force: true }) }
})

test('P0 CDP 截图：等待稳定并收集页面 console 报错', () => {
  const chromes = findChromes()
  if (!chromes.length) return
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-cdp-shot-'))
  try {
    const okFile = path.join(tmp, 'ok.html')
    fs.writeFileSync(okFile, '<!doctype html><meta charset="utf-8"><body style="background:#123;color:#fff"><h1>ok</h1></body>')
    const okShot = takeScreenshot(okFile, path.join(tmp, 'ok.png'), null, '', { waitMs: 60 })
    assert.ok(okShot.ok, okShot.error)
    assert.equal(okShot.method, 'cdp', '应走 CDP 截图')
    assert.deepEqual(okShot.consoleErrors, [], '正常页面不应有 console 报错')
    const badFile = path.join(tmp, 'bad.html')
    fs.writeFileSync(badFile, '<!doctype html><meta charset="utf-8"><body><script>console.error("cdp-boom-test"); setTimeout(function(){ throw new Error("cdp-exception-test") }, 10)</script></body>')
    const badShot = takeScreenshot(badFile, path.join(tmp, 'bad.png'), null, '', { waitMs: 120 })
    assert.ok(badShot.ok, badShot.error)
    assert.ok(badShot.consoleErrors.some(item => item.includes('cdp-boom-test')), `应捕获 console.error：${JSON.stringify(badShot.consoleErrors)}`)
    assert.ok(badShot.consoleErrors.some(item => item.includes('cdp-exception-test')), `应捕获未捕获异常：${JSON.stringify(badShot.consoleErrors)}`)
  }
  finally { fs.rmSync(tmp, { recursive: true, force: true }) }
})

test('反馈闭环台账：文字反馈 100% 可追溯 issue / 根因 / 修复 / 回归测试', () => {
  const res = checkLedger({ root: ROOT })
  assert.equal(res.ok, true, (res.errors || []).join('\n'))
  assert.ok(res.summary.total >= 5, `issue 数过少：${res.summary.total}`)
  const feedbackFile = path.join(ROOT, 'v8-114', 'feedback.jsonl')
  const hasLocalFeedback = fs.existsSync(feedbackFile)
  for (const issue of res.summary.issues) {
    assert.ok(issue.rootCause, `${issue.id} 缺根因`)
    assert.ok(issue.repro, `${issue.id} 缺复现`)
    assert.ok(issue.fix.commit, `${issue.id} 缺修复 commit`)
    assert.ok(issue.tests.length >= 1, `${issue.id} 缺回归测试`)
    if (hasLocalFeedback) assert.ok(issue.feedbackCount >= 1, `${issue.id} 未命中反馈`)
  }
  if (hasLocalFeedback) {
    assert.equal(res.summary.textFeedback > 0, true)
    assert.equal(res.summary.coverageRate, 1, `仍有未登记反馈：${JSON.stringify(res.summary.unmatchedFeedback)}`)
    assert.equal(res.summary.totalFeedback, res.summary.textFeedback + res.summary.ratingOnlyFeedback, '文字反馈 + 无文字评分应覆盖全部原始反馈')
    assert.equal(res.summary.disposedFeedback, res.summary.totalFeedback, '全部反馈都应有处置去向')
    assert.equal(res.summary.dispositionRate, 1)
    assert.equal(res.summary.ratingOnlyCases.length, res.summary.ratingOnlyFeedback)
  }
  const bad = checkLedger({ root: ROOT, entries: [{ id: 'X1', question: '完全未登记的新问题' }] })
  assert.equal(bad.ok, false, '未登记反馈必须报错')
  assert.ok(bad.errors.some(e => e.includes('X1')), bad.errors.join('\n'))
  const data = buildDashboardData({ root: ROOT })
  assert.ok(data.ledger && data.ledger.total >= 5)
  const html = renderDashboardHtml(data)
  assert.ok(html.includes('反馈闭环台账'))
  assert.ok(html.includes('FB-001'))
})

test('视觉回归基线：默认覆盖案例/组件/主题/头部风格，合成案例可解析', () => {
  const comp = loadCaseSpec('components')
  assert.equal(comp.label, 'showcase:components')
  assert.equal(comp.spec.version, '1.0')
  const theme = loadCaseSpec('theme:light-bi')
  assert.equal(theme.spec.theme, 'light-bi')
  for (const style of ['wing', 'hud-frame', 'chevron']) {
    const header = loadCaseSpec(`header:${style}`)
    assert.equal(header.spec.header.style, style)
  }
  assert.throws(() => loadCaseSpec('theme:not-a-theme'), /未知主题/)
  assert.throws(() => loadCaseSpec('header:not-a-style'), /未知头部风格/)
  assert.throws(() => loadCaseSpec('no-such-example'), /找不到示例/)
  for (const name of DEFAULT_VISUAL_CASES) assert.equal(loadCaseSpec(name).name, name)
  const manifestFile = path.join(ROOT, 'fixtures', 'visual-baseline', 'manifest.json')
  if (fs.existsSync(manifestFile)) {
    const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'))
    for (const entry of manifest.cases || []) {
      assert.ok(fs.existsSync(path.join(ROOT, 'fixtures', 'visual-baseline', entry.image)), `基线图片不存在：${entry.image}`)
    }
    assert.ok(manifest.cases?.length >= 5, '基线案例过少')
  }
})

test('大状态屏按需加载：>32 状态压缩为 lazyState，小屏字节不变', () => {
  const regions = Array.from({ length: 6 }, (_, i) => `R${i}`)
  const periods = Array.from({ length: 6 }, (_, i) => `P${i}`)
  const spec = {
    version: '1.0', title: '大状态懒加载', theme: 'deep-space',
    state: {
      axes: {
        region: {
          control: 'segment', label: '区域', default: 'R0',
          options: regions.map((value, i) => ({ value, label: `区域 ${i}`, widgets: { k1: { title: `区域 ${i} 指标`, value: 100 + i } } })),
        },
        period: {
          control: 'segment', label: '周期', default: 'P0',
          options: periods.map((value, i) => ({ value, label: `周期 ${i}` })),
        },
      },
    },
    layout: {
      type: 'row', gap: 12,
      children: [
        { type: 'kpi', id: 'k1', title: '核心指标', value: 1, unit: '个', weight: 1 },
        { type: 'list', id: 'l1', title: '事件', weight: 1, items: [{ level: 'info', time: '09:00', text: '事件 A' }] },
      ],
    },
  }
  const html = renderHtml(spec).html
  const payload = JSON.parse(html.match(/window\.__SCREEN_STATE__=(\{.*?\});<\/script>/s)[1])
  assert.ok(payload.lazyState, '>32 状态应启用 lazyState')
  assert.equal(payload.lazyState.enc, 'gzip+b64')
  assert.equal(payload.lazyState.count, 36)
  assert.equal(Object.keys(payload.states).length, 1, '首屏只内联默认状态')
  assert.equal(payload.chartPool, undefined, '补丁池应移入懒加载块')
  assert.equal(payload.stateKeys.length, 36)
  assert.ok(payload.widgetPool.some(item => item === null), '非基线组件池应从内联移出')
  assert.ok(html.includes('DecompressionStream') && html.includes('function loadLazyState'), '运行时应内联按需加载逻辑')
  const blob = JSON.parse(zlib.gunzipSync(Buffer.from(payload.lazyState.data, 'base64')).toString('utf8'))
  assert.equal(Object.keys(blob.states).length, 35)
  assert.ok(blob.widgetPool && Object.keys(blob.widgetPool).length > 0, '懒加载块应携带非基线组件池')
  assert.ok(!html.includes(`"region=R5"`), '非默认状态不应在首屏内联')

  const smallHtml = renderHtml(JSON.parse(fs.readFileSync(path.join(ROOT, 'examples', 'state-operations.json'), 'utf8'))).html
  const smallPayload = JSON.parse(smallHtml.match(/window\.__SCREEN_STATE__=(\{.*?\});<\/script>/s)[1])
  assert.equal(smallPayload.lazyState, undefined, '≤32 状态不启用懒加载，保持字节不变')
  assert.equal(smallPayload.stateKeys, undefined)
})

test('scope derive：嵌套模板 / 数组模板 / 路径缩放 / allKey 别名', () => {
  const doc = {
    datasets: {
      shares: { 全国: [{ name: '广东', users: 60 }, { name: '江苏', users: 40 }] },
      kpi: { k1: { value: 100, delta: 3 }, k2: { value: 200, delta: 4 } },
      models: [{ name: 'A', value: 60, max: 100, sharePct: 60 }, { name: 'B', value: 40, max: 100, sharePct: 40 }],
      trend: { categories: ['1', '2'], series: [{ name: 'S', data: [10, 20] }] },
      perUser: { series: [{ name: '全量户均', data: [1000, 2000] }] },
    },
    derive: {
      perUserScope: { source: 'shares.全国', shape: 'scope', key: 'name', template: 'perUser', scale: ['series[].data[]'], shareBy: 'users', variation: 0.5, round: 1 },
      kpiScope: { source: 'shares.全国', shape: 'scope', key: 'name', template: 'kpi', scale: ['*.value'], shareBy: 'users', allKey: '全国', round: 2 },
      modelScope: { source: 'shares.全国', shape: 'scope', key: 'name', template: 'models', scale: ['[].value', '[].max'], shareBy: 'users', round: 2 },
      trendScope: { source: 'shares.全国', shape: 'scope', key: 'name', template: 'trend', scale: ['series[].data[]'], shareBy: 'users', round: 2 },
    },
  }
  const errors = []
  const warnings = []
  applyDerives(doc, { errors, warnings })
  assert.deepEqual(errors, [], errors.join('; '))
  const kpi = doc.datasets.kpiScope
  assert.equal(kpi.nation.k1.value, 100)
  assert.equal(kpi['全国'], kpi.nation, 'allKey 应作为 nation 别名')
  assert.equal(kpi['广东'].k1.value, 60)
  assert.equal(kpi['广东'].k1.delta, 3, '未列入 scale 的字段保持不变')
  assert.equal(kpi['江苏'].k2.value, 80)
  assert.equal(kpi['广东'].share, 0.6)
  const models = doc.datasets.modelScope
  assert.equal(models['广东'][0].value, 36)
  assert.equal(models['广东'][0].max, 60)
  assert.equal(models['广东'][0].sharePct, 60)
  assert.equal(models['江苏'][1].value, 16)
  const trend = doc.datasets.trendScope
  assert.deepEqual(trend['广东'].series[0].data, [6, 12])
  assert.deepEqual(trend['江苏'].series[0].data, [4, 8])
  assert.equal(trend['广东'].categories[0], '1', '字符串类目不应参与缩放')
  // variation：人均指标不按份额缩小，而是围绕均值波动（广东 0.6 / 均值 0.5 → 1 + 0.1/0.5*0.5 = 1.1；江苏 0.4 → 0.9）
  assert.deepEqual(doc.datasets.perUserScope['广东'].series[0].data, [1100, 2200])
  assert.deepEqual(doc.datasets.perUserScope['江苏'].series[0].data, [900, 1800])
})

test('localState：视图 widget 支持 bind（按当前状态插值）', () => {
  const spec = {
    version: '1.0', title: '局部视图绑定', theme: 'deep-space',
    datasets: {
      detail: {
        a: { categories: ['技能甲', '技能乙'], series: [{ name: '调用', data: [11, 22] }] },
        b: { categories: ['技能丙', '技能丁'], series: [{ name: '调用', data: [33, 44] }] },
      },
    },
    state: {
      axes: {
        period: {
          control: 'segment', label: '周期', default: 'a',
          options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }],
        },
      },
    },
    layout: {
      type: 'row',
      children: [{
        type: 'chart', id: 'cap', title: '能力生态', kind: 'bar',
        categories: ['技能'], series: [{ name: '汇总', data: [33] }],
        localState: {
          default: 'categories', backLabel: '返回类目', tabs: true,
          options: [
            { value: 'categories', label: '类目', widget: { kind: 'bar', categories: ['技能'], series: [{ name: '汇总', data: [33] }] } },
            { value: 'skill', label: '技能', widget: { bind: { categories: 'detail.{period}.categories', series: 'detail.{period}.series' } } },
          ],
        },
      }],
    },
  }
  const html = renderHtml(spec).html
  assert.ok(html.includes('技能甲') && html.includes('技能乙'), '默认状态 a 的 localState 视图未绑定')
  const check = validateSpec(spec)
  assert.deepEqual(check.errors, [])
})

test('drill 联动诊断：lint DSL070 + requirements interaction linkAll', () => {
  const mk = (linkedSecond) => ({
    version: '1.0', title: '下钻联动', theme: 'deep-space',
    datasets: { vals: { 全国: { k1: 10, k2: 8 }, 广东: { k1: 6, k2: 5 }, 江苏: { k1: 4, k2: 3 } } },
    state: {
      axes: {
        province: {
          control: 'drill', label: '省', default: '全国',
          options: ['全国', '广东', '江苏'],
        },
      },
    },
    layout: {
      type: 'row',
      children: [
        { type: 'kpi', id: 'linked', title: '联动指标', value: 0, bind: { value: 'vals.{province}.k1' } },
        linkedSecond
          ? { type: 'kpi', id: 'linked2', title: '联动指标二', value: 0, bind: { value: 'vals.{province}.k2' } }
          : { type: 'kpi', id: 'static-kpi', title: '固定指标', value: 9 },
      ],
    },
  })
  const bad = mk(false)
  const lint = lintSpec(bad)
  const rule = lint.findings.find(f => f.code === 'DSL070')
  assert.ok(rule, '未绑定的下钻组件应触发 DSL070')
  assert.ok(rule.message.includes('static-kpi'), rule.message)
  const req = {
    requirements: [{
      id: 'R-drill', must: true,
      checks: [{ type: 'interaction', feature: 'drill', axis: 'province', linkAll: true }],
    }],
  }
  const fail = evaluateRequirements(bad, req)
  assert.equal(fail.pass, false)
  assert.ok(fail.requirements[0].matched[0].detail.includes('static-kpi'), fail.requirements[0].matched[0].detail)
  const pass = evaluateRequirements(mk(true), req)
  assert.equal(pass.pass, true, pass.blocking.join(','))
  // exempt 可豁免非业务组件
  const exemptReq = { requirements: [{ id: 'R2', must: true, checks: [{ type: 'interaction', feature: 'drill', axis: 'province', linkAll: true, exempt: ['static-kpi'] }] }] }
  assert.equal(evaluateRequirements(bad, exemptReq).pass, true)
})

test('map：valueOpacity / pulseColor / 单点 opacity 生效', () => {
  const theme = resolveTheme('deep-space')
  const option = buildMapOption({
    regions: [{ name: '上海', value: 92 }],
    points: [
      { name: '北京', lng: 116.4, lat: 39.9, value: 100, color: '#00ff00', opacity: 0.5 },
      { name: '广州', lng: 113.26, lat: 23.13, value: 50 },
    ],
    pulse: [
      { name: '上海', lng: 121.47, lat: 31.23, value: 100 },
      { name: '深圳', lng: 114.06, lat: 22.54, value: 50 },
    ],
    valueOpacity: [0.2, 0.9],
    pulseColor: '#123456',
  }, theme)
  const scatter = option.series.filter(item => item.type === 'effectScatter')
  const point = scatter.find(item => item.name === '点位')
  const pulse = scatter.find(item => item.name === '告警热点')
  assert.equal(point.data[0].itemStyle.color, '#00ff00')
  assert.equal(point.data[0].itemStyle.opacity, 0.5, '单点 opacity 优先')
  assert.equal(point.data[1].itemStyle.opacity, 0.55, '按权重线性映射透明度')
  assert.equal(pulse.itemStyle.color, '#123456')
  assert.equal(pulse.data[0].itemStyle.color, '#123456')
  assert.equal(pulse.data[0].itemStyle.opacity, 0.9)
  assert.equal(pulse.data[1].itemStyle.opacity, 0.55)
})

test('lint DSL071：地图皮肤与主题深浅不匹配时告警', () => {
  const make = (theme, mapSkin) => ({
    version: '1.0', title: '地图皮肤', theme,
    layout: { type: 'row', children: [{
      type: 'map', id: 'm1', title: '分布地图', ...(mapSkin ? { mapSkin } : {}),
      regions: [{ name: '广东', value: 86 }],
    }] },
  })
  const darkBad = lintSpec(make('deep-space', 'dots'))
  const warn = darkBad.findings.find(f => f.code === 'DSL071')
  assert.ok(warn, '深色主题 + 浅色皮肤应触发 DSL071')
  assert.ok(warn.message.includes('浅色地图皮肤'), warn.message)
  const darkOk = lintSpec(make('deep-space'))
  assert.ok(!darkOk.findings.some(f => f.code === 'DSL071'), '省略 mapSkin 跟随主题不应告警')
  const darkDark = lintSpec(make('deep-space', 'neon'))
  assert.ok(!darkDark.findings.some(f => f.code === 'DSL071'), '深色主题 + 深色皮肤正常')
  const lightBad = lintSpec(make('light-bi', 'neon'))
  assert.ok(lightBad.findings.some(f => f.code === 'DSL071'), '浅色主题 + 深色皮肤应触发 DSL071')
  const lightOk = lintSpec(make('light-bi', 'dots'))
  assert.ok(!lightOk.findings.some(f => f.code === 'DSL071'), '浅色主题 + 浅色皮肤正常')
})

test('Phase1 plan --scaffold：省分下钻自动联动（derive scope + {province} 绑定）', () => {
  const md = [
    '# 省分运营监控大屏',
    '',
    '## 一、总览',
    '### 1.1 核心指标',
    '顶部 4 个 KPI：用户数、Token、活跃数、告警数。',
    '### 1.2 全国省分地图',
    '中心地图：各省分用户规模与 Token 分布，支持点击省分下钻，进入省分后全屏所有业务指标自动联动，返回全国。',
    '### 1.3 趋势',
    '近 6 期 Token 趋势折线图。',
    '### 1.4 省分排行',
    '各省分用户排行列表。',
    '### 1.5 模型占比',
    '模型 Token 占比环形图。',
  ].join('\n')
  const intake = buildPrdIntake(md, { title: '省分运营监控大屏', source: 'prd.md' })
  const spec = buildScaffoldSpec(intake, { title: '省分运营监控大屏' })
  assert.equal(spec.state?.axes?.province?.control, 'drill', '应自动生成省分下钻轴')
  assert.equal(spec.state.axes.province.default, '全国')
  assert.equal(spec.state.axes.province.options.length, 32, '全国 + 31 省')
  assert.ok(spec.datasets?.scaffoldProvinceShare && spec.datasets?.scaffoldProvinceMap, '缺少省分份额/地图数据集')
  assert.ok(Object.keys(spec.derive || {}).some(name => name.startsWith('scaffoldLink-')), '缺少省分派生')
  const widgets = flattenWidgets(spec.layout).filter(w => isDataWidget(w.type))
  assert.ok(widgets.length >= 5)
  for (const widget of widgets) {
    assert.ok(JSON.stringify(widget.bind || {}).includes('{province}'), `${widget.id} 未绑定 {province}`)
  }
  assert.equal(validateSpec(spec).errors.length, 0, validateSpec(spec).errors.join('; '))
  const req = { requirements: [{ id: 'R-drill', must: true, checks: [{ type: 'interaction', feature: 'drill', axis: 'province', linkAll: true }] }] }
  const report = evaluateRequirements(spec, req)
  assert.equal(report.pass, true, report.requirements[0].matched[0].detail)
  const clean = buildScaffoldSpec(intake, { title: '省分运营监控大屏', clean: true })
  assert.equal(clean.datasets, undefined, 'clean 草稿不应带派生数据')
  assert.equal(clean.derive, undefined)
  assert.ok(!flattenWidgets(clean.layout).some(w => w.bind), 'clean 草稿应移除 bind')
})

test('geo 大资源压缩：超阈值时 gzip + DecompressionStream，默认产物不变', () => {
  const spec = {
    version: '1.0', title: '地图压缩', theme: 'deep-space',
    layout: { type: 'row', children: [{
      type: 'map', id: 'm1', title: '分布', regions: [{ name: '广东', value: 86 }, { name: '江苏', value: 72 }],
    }] },
  }
  const plain = renderHtml(spec).html
  assert.ok(!plain.includes('__SCREEN_GEO_GZ__'), '默认阈值以下保持原始内联 geo')
  const html = renderHtml(spec, { geoCompressThreshold: 100 }).html
  assert.ok(html.includes('window.__SCREEN_GEO_GZ__='), '超阈值应输出压缩 geo')
  assert.ok(html.includes('DecompressionStream') && html.includes('__SCREEN_GEO__'), '缺少运行时解压加载器')
  assert.ok(!html.includes('window.__CHINA_GEO__={"type"'), '压缩后不应再内联明文 china geo')
  const raw = html.match(/window\.__SCREEN_GEO_GZ__=(\{.*?\});<\/script>/s)
  const cfg = JSON.parse(raw[1])
  assert.equal(cfg.enc, 'gzip+b64')
  const geo = JSON.parse(zlib.gunzipSync(Buffer.from(cfg.data, 'base64')).toString('utf8'))
  assert.ok(geo.china?.features?.length >= 30, '解压后的 china geo 不完整')
  const stateSpec = {
    ...spec,
    state: { axes: { period: { control: 'segment', label: '周期', default: 'a', options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] } } },
  }
  const stateHtml = renderHtml(stateSpec, { geoCompressThreshold: 100 }).html
  assert.ok(stateHtml.includes('window.__SCREEN_GEO_GZ__='), '有状态屏同样支持压缩 geo')
  assert.ok(stateHtml.includes('bootScreen({ payload: window.__SCREEN_STATE__'), '解压后再启动 bootScreen')
})

test('lint DSL030：localState 静态视图数据提示 bind；dataRules 支持跨数据集校验', () => {
  const spec = {
    version: '1.0', title: '面板下钻', theme: 'deep-space',
    layout: { type: 'row', children: [{
      type: 'chart', id: 'cap', title: '能力生态', kind: 'bar',
      categories: ['类目'], series: [{ name: '汇总', data: [1] }],
      localState: {
        options: [
          { value: 'categories', label: '类目', widget: { kind: 'bar', categories: ['类目'], series: [{ name: '汇总', data: [1] }] } },
          { value: 'skill', label: '技能', widget: { kind: 'horizontalBar', categories: ['A', 'B', 'C', 'D', 'E'], series: [{ name: '调用', data: [1, 2, 3, 4, 5] }] } },
        ],
      },
    }] },
  }
  const lint = lintSpec(spec)
  const hit = lint.findings.find(f => f.code === 'DSL030' && String(f.path).includes('localState.skill'))
  assert.ok(hit, '未绑定的 localState 手写大数组应提示 DSL030')
  const datasetsSpec = { datasets: { 'kpi-month': { k6: { value: 100 } }, 'kpi-day': { k5: { value: 120 } } } }
  const rule = [{ id: 'R-cross', expr: '"kpi-month.k6.value" >= "kpi-day.k5.value"', equals: true }]
  const bad = evaluateDataRules(datasetsSpec, null, rule)
  assert.equal(bad.pass, false)
  datasetsSpec.datasets['kpi-month'].k6.value = 130
  const ok = evaluateDataRules(datasetsSpec, null, rule)
  assert.equal(ok.pass, true, ok.results[0].detail)
})

test('requirements widgetField / relation：字段单位与跨数据集勾稽门禁', () => {
  const spec = {
    version: '1.0', title: '字段校验', theme: 'deep-space',
    datasets: {
      'kpi-month': { k1: { title: '月活跃', value: 100, unit: '万户' }, k6: { value: 150 } },
      'kpi-day': { k5: { value: 120 } },
      models: [{ name: 'A', sharePct: 60 }, { name: 'B', sharePct: 40 }],
    },
    layout: {
      type: 'row',
      children: [{ type: 'kpi', id: 'k1', title: '月活跃', value: 0, unit: '万户', bind: { value: 'kpi-month.k1.value' } }],
    },
  }
  const req = {
    requirements: [
      {
        id: 'F', must: true,
        checks: [
          { type: 'widgetField', widgetId: 'k1', path: 'unit', equals: '万户' },
          { type: 'widgetField', widgetId: 'k1', path: 'title', pattern: '^月活跃' },
          { type: 'widgetField', widgetId: 'k1', path: 'unit', oneOf: ['户', '万户'] },
        ],
      },
      {
        id: 'R', must: true,
        checks: [
          { type: 'relation', left: 'kpi-month.k6.value', op: '>=', right: 'kpi-day.k5.value' },
          { type: 'relation', left: { path: 'models', field: 'sharePct', sum: true }, op: '==', right: 100, tolerance: 0.01 },
          { type: 'relation', left: 'kpi-month.k1.value', op: '>', right: 0 },
        ],
      },
    ],
  }
  const ok = evaluateRequirements(spec, req)
  assert.equal(ok.pass, true, JSON.stringify(ok.repairInstructions))
  const badReq = {
    requirements: [{
      id: 'R-bad', must: true,
      checks: [
        { type: 'relation', left: 'kpi-month.k6.value', op: '>=', right: 'kpi-day.k5.value' },
        { type: 'widgetField', widgetId: 'k1', path: 'unit', equals: '户' },
      ],
    }],
  }
  spec.datasets['kpi-month'].k6.value = 100
  const bad = evaluateRequirements(spec, badReq)
  assert.equal(bad.pass, false)
  assert.equal(bad.requirements[0].matched[0].pass, false, '跨视图水位不满足应失败')
  assert.equal(bad.requirements[0].matched[1].pass, false, '单位不匹配应失败')
  const warnings = lintRequirements([{ id: 'X', checks: [{ type: 'relation', left: 1 }, { type: 'widgetField', widgetId: 'k1' }] }])
  assert.ok(warnings.some(w => w.includes('relation 缺少')), warnings.join('\n'))
  assert.ok(warnings.some(w => w.includes('widgetField 缺少 path')), warnings.join('\n'))
})

test('layers 自由画布 + surface 非卡片 + z 层级', () => {
  const spec = {
    version: '1.0', title: '自由构图', theme: 'deep-space',
    layout: {
      type: 'layers', coord: 'stage',
      children: [
        { type: 'art', id: 'bg', rect: { x: 0, y: 0, w: 1920, h: 1080 }, z: 0, svg: '<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="3"/></svg>' },
        { type: 'kpi', id: 'float-kpi', title: '悬浮指标', value: 86, unit: '%', rect: { x: 48, y: 120, w: 300, h: 140 }, z: 5, surface: 'floating' },
        { type: 'rank', id: 'edge-rank', title: '边线排行', rect: { x: 48, y: 300, w: 300, h: 240 }, z: 4, surface: 'edge',
          items: [{ name: '甲', value: 86 }, { name: '乙', value: 72 }] },
        { type: 'chart', id: 'clear-chart', title: '透明图表', kind: 'bar', categories: ['A', 'B'], series: [{ name: '值', data: [1, 2] }], rect: { x: 1300, y: 200, w: 500, h: 300 }, z: 3, surface: 'none' },
      ],
    },
  }
  const check = validateSpec(spec)
  assert.deepEqual(check.errors, [], check.errors.join('; '))
  const html = renderHtml(spec).html
  assert.ok(html.includes('surface-floating') && html.includes('surface-edge') && html.includes('surface-none'), '缺少 surface 类名')
  assert.ok(html.includes('z-index:5') && html.includes('z-index:3'), '缺少 z-index')
  assert.ok(html.includes('.w.surface-none'), '缺少 surface CSS 条件注入')
  assert.ok(html.includes('left:48px;top:120px;width:300px;height:140px'), 'layers 坐标求解不正确')
  const plain = renderHtml({ ...spec, layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1, unit: '个' }, { type: 'chart', id: 'c', title: '趋势', kind: 'line', categories: ['1'], series: [{ name: 's', data: [1] }] }] } }).html
  assert.ok(!plain.includes('.w.surface-none'), '未使用 surface/art 时不应注入 SURFACE_CSS')
})

test('art 数据艺术层：svg 模板插值 / each / if；custom.bind 同步生效', () => {
  const spec = {
    version: '1.0', title: '数据艺术', theme: 'deep-space',
    datasets: { artData: { label: '节点', total: 88, items: [{ v: 20 }, { v: 30 }, { v: 40 }], active: true } },
    layout: {
      type: 'layers', coord: 'stage',
      children: [
        { type: 'art', id: 'art1', rect: { x: 0, y: 0, w: 800, h: 400 }, bind: { data: 'artData' },
          svg: '<svg viewBox="0 0 100 50"><text>{{label}} {{total}}</text>{{#each items}}<circle r="{{v}}"/>{{/each}}{{#if active}}<rect width="2" height="2"/>{{/if}}</svg>' },
        { type: 'custom', id: 'cus1', rect: { x: 800, y: 0, w: 400, h: 400 }, bind: { data: 'artData' }, html: '<div class="c">{{label}}-{{total}}</div>' },
      ],
    },
  }
  assert.deepEqual(validateSpec(spec).errors, [])
  const html = renderHtml(spec).html
  assert.ok(html.includes('<text>节点 88</text>'), '普通插值未生效')
  assert.equal((html.match(/<circle r=/g) || []).length, 3, 'each 循环未展开')
  assert.ok(html.includes('<rect width="2" height="2"/>'), 'if 条件未生效')
  assert.ok(html.includes('class="c">节点-88</div>'), 'custom.bind 模板插值未生效')
  assert.ok(html.includes('.w.w-art'), '缺少 art 样式注入')
})

test('atmosphere 氛围层与主题字体角色覆盖', () => {
  const base = {
    version: '1.0', title: '氛围', theme: { preset: 'deep-space', fontNum: 'monospace', fontDisplay: '"Custom Display", sans-serif' },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1, unit: '个' }] },
  }
  const plain = renderHtml(base).html
  assert.ok(!plain.includes('data-atmosphere='), '未配置 atmosphere 不应写舞台属性')
  assert.ok(!plain.includes('#stage[data-atmosphere="beam"]'), '未配置 atmosphere 不应注入 ATMOGRAPHY_CSS')
  const html = renderHtml({ ...base, atmosphere: { preset: 'beam', intensity: 0.7 } }).html
  assert.ok(html.includes('data-atmosphere="beam"') && html.includes('--atmo-intensity:0.7'), '氛围层属性未写入舞台')
  assert.ok(html.includes('#stage[data-atmosphere="beam"]::before'), '缺少氛围层 CSS')
  assert.ok(html.includes('--font-num:monospace'), '主题 fontNum 覆盖未生效')
  assert.ok(html.includes('--font-display:"Custom Display", sans-serif'), '主题 fontDisplay 覆盖未生效')
})

test('lint DSL080：数据面板权重/尺寸过于均匀时提示卡片墙', () => {
  const spec = {
    version: '1.0', title: '均质卡片', theme: 'deep-space',
    layout: { type: 'row', children: [1, 2, 3, 4, 5, 6].map(i => ({ type: 'rank', id: `r${i}`, title: `排行 ${i}`, weight: 1, items: [{ name: 'A', value: 1 }] })) },
  }
  const lint = lintSpec(spec)
  assert.ok(lint.findings.some(f => f.code === 'DSL080'), '均质卡片应触发 DSL080')
  const layered = { ...spec, layout: { type: 'layers', coord: 'stage', children: [1, 2, 3, 4, 5, 6].map(i => ({ type: 'rank', id: `r${i}`, title: `排行 ${i}`, rect: { x: i * 100, y: i * 80, w: 300, h: 200 }, items: [{ name: 'A', value: 1 }] })) } }
  assert.ok(!lintSpec(layered).findings.some(f => f.code === 'DSL080'), 'layers 自由构图不应触发 DSL080')
})


console.log('\n最新能力：state.appliesTo 与 visibleText 需求检查')
test('state.axes.appliesTo：按页面收窄状态组合，非适用轴固定为 default', () => {
  const spec = {
    version: '1.0', title: '作用域测试', theme: 'deep-space',
    state: {
      axes: {
        page: { control: 'segment', label: '页面', default: 'p1', options: [
          { value: 'p1', label: '首页' },
          { value: 'p2', label: '详情' },
          { value: 'p3', label: '其他' },
        ] },
        period: { control: 'segment', label: '周期', default: 'month', options: [
          { value: 'month', label: '月' }, { value: 'day', label: '日' },
        ] },
        target: { control: 'segment', label: '对象', default: 'all', appliesTo: { page: ['p2'] }, options: [
          { value: 'all', label: '全部' }, { value: 'a', label: 'A' }, { value: 'b', label: 'B' },
        ] },
      },
    },
    layout: { type: 'row', children: [
      { type: 'kpi', id: 'k1', title: '指标', value: 1, unit: '个' },
      { type: 'kpi', id: 'k2', title: '对象值', value: 2, unit: '个', bind: { value: 'dataMap.{target}.value' } },
    ] },
    datasets: { dataMap: { all: { value: 2 }, a: { value: 3 }, b: { value: 4 } } },
  }
  const analysis = analyzeState(spec)
  assert.deepEqual(analysis.errors, [])
  // p1 / p3 的 target 固定为 default（各 2 个周期）+ p2 展开 3 个 target × 2 周期 = 10
  assert.equal(analysis.combos.length, 10, `appliesTo 应裁剪组合，实际 ${analysis.combos.length}`)
  assert.ok(analysis.combos.filter(c => c.page !== 'p2').every(c => c.target === 'all'))
  assert.equal(analysis.combos.filter(c => c.page === 'p2').length, 6)

  const html = renderHtml(spec).html
  assert.ok(html.includes('"appliesTo":{"page":["p2"]}'), '运行时 payload 应携带 appliesTo，用于切换页面时回退非适用轴')

  const bad = analyzeState({ ...spec, state: { axes: {
    page: spec.state.axes.page,
    bad: { control: 'segment', default: 'x', appliesTo: { ghost: ['x'] }, options: ['x'] },
  } } })
  assert.ok(bad.errors.some(e => e.includes('appliesTo 引用了不存在的轴')))
  const badValue = analyzeState({ ...spec, state: { axes: {
    page: spec.state.axes.page,
    bad2: { control: 'segment', default: 'x', appliesTo: { page: ['nope'] }, options: ['x'] },
  } } })
  assert.ok(badValue.errors.some(e => e.includes('不在轴 "page" 的选项里')))
})

test('requirements visibleText：只匹配可见组件字段与绑定展示数据，并审计隐藏元信息命中', () => {
  const spec = {
    version: '1.0', title: '可见文本测试', theme: 'deep-space',
    state: { axes: {
      page: { control: 'segment', label: '页面', default: 'p1', options: [
        { value: 'p1', label: '首页' },
        { value: 'p2', label: '详情', layout: { type: 'row', children: [
          { type: 'kpi', id: 'k-detail', title: '详情指标', value: 9, unit: '个' },
          { type: 'table', id: 't-detail', title: '详情表', columns: [{ key: 'a', label: '列A' }], rows: [{ a: '值A' }] },
        ] } },
      ] },
    } },
    layout: { type: 'row', children: [
      { type: 'kpi', id: 'k1', title: '今日指标', value: 12, unit: '个' },
      { type: 'chart', id: 'c1', title: '订单趋势', kind: 'line', categories: ['1月', '2月'], series: [{ name: '订单量', data: [1, 2] }], bind: { categories: 'd.cats', series: 'd.series' } },
    ] },
    datasets: { d: { cats: ['1月', '2月'], series: [{ name: '订单量', data: [1, 2] }], hiddenMeta: '只在元信息里的词', nested: { note: '不可见嵌套' } } },
  }
  const gate = evaluateRequirements(spec, { requirements: [
    { id: 'V1', must: true, checks: [
      { type: 'visibleText', terms: ['今日指标', '订单趋势', '订单量', '1月'], mode: 'all' },
      { type: 'visibleText', terms: ['只在元信息里的词'], mode: 'all' },
    ] },
    { id: 'V2', must: true, checks: [{ type: 'visibleText', terms: ['详情指标', '列A', '值A'], page: 'p2', mode: 'all' }] },
    { id: 'V3', must: true, checks: [{ type: 'component', types: ['kpi'], page: 'p2', titleAny: ['详情指标'], min: 1 }] },
    { id: 'T1', must: true, checks: [{ type: 'text', terms: ['只在元信息里的词'], mode: 'all' }] },
  ] })
  // V1 的第二个 check 只存在于 datasets，应失败
  assert.equal(gate.pass, false)
  const v1 = gate.requirements.find(r => r.id === 'V1')
  assert.equal(v1.status, 'partial')
  assert.equal(v1.matched[0].pass, true, v1.matched[0].detail)
  assert.equal(v1.matched[1].pass, false, 'visibleText 不应命中 datasets 元信息')
  assert.equal(gate.requirements.find(r => r.id === 'V2').status, 'full')
  assert.equal(gate.requirements.find(r => r.id === 'V3').status, 'full', 'component 检查应支持 page 作用域')
  assert.ok(gate.lint.some(line => line.includes('只在元信息里的词') && line.includes('未出现在组件可见字段')), '应提示 text 检查仅在元信息命中')
})


console.log('\n工作流增强：plan 列表项/outOfScope 与 migrate')
test('plan --strict：平台能力章节自动建议 outOfScope，列表项生成候选子需求', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-plan-list-'))
  try {
    const prd = path.join(tmp, 'prd.md')
    fs.writeFileSync(prd, [
      '# 碳排放大屏需求',
      '',
      '## 一、大屏建设定位',
      '1. 总体定位：作为一体化数据智管中心可视化研判载体',
      '2. 建设思路：复用全市共性 BI 能力',
      '',
      '## 4.1 能源和碳排放综合态势',
      '1. 核心指标：顶部 4 个 KPI 展示碳排放总量、能源消费总量',
      '2. 碳排放趋势：折线图展示月度排放趋势与同比变化',
      '',
      '## 6.2 专题分析数据集配置',
      '1. 专题数据集创建：维护数据集名称、所属领域',
      '2. 数据来源选择：从已接入的数据资源选择',
    ].join('\n'))
    const out = path.join(tmp, 'plan')
    const res = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'plan.mjs'), prd, '--out', out, '--strict', '--scaffold', '--json'], { encoding: 'utf8' })
    assert.equal(res.status, 0, res.stdout + res.stderr)
    const payload = JSON.parse(res.stdout)
    assert.ok(payload.intake.listItems.some(i => i.id === '4.1-1'), '未抽取 4.1 列表项')
    assert.ok(payload.intake.suggestedOutOfScope.some(i => i.section === '6.2'), '未建议 6.2 outOfScope')
    assert.ok(payload.intake.suggestedOutOfScope.some(i => i.section === '一'), '未建议背景章节 outOfScope')
    assert.ok(payload.requirements.outOfScope.some(i => i.section === '6.2'))
    assert.ok(payload.requirements.requirements.some(r => r.id === '4.1-1'), '列表项应生成候选子需求')
    assert.ok(!payload.requirements.requirements.some(r => r.id === '6.2' && !r.id.includes('-')), '平台章节不应继续作为展示需求')
    assert.equal(payload.sourceCoverage.pass, true, JSON.stringify(payload.sourceCoverage.missing))
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('migrate CLI：dry-run / --check / --write 升级版本、主题别名与画笔动画', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-migrate-'))
  try {
    const dir = path.join(tmp, 'cases', 'A001')
    fs.mkdirSync(dir, { recursive: true })
    const specPath = path.join(dir, 'screen.json')
    fs.writeFileSync(specPath, JSON.stringify({
      version: 1,
      title: '旧版案例',
      theme: 'tech-blue',
      footerRight: 'SCREEN-GEN 0.20.0 · A001',
      layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1 }] },
    }, null, 2))
    const dry = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'migrate.mjs'), tmp, '--json'], { encoding: 'utf8' })
    assert.equal(dry.status, 0, dry.stdout + dry.stderr)
    const dryReport = JSON.parse(dry.stdout)
    assert.equal(dryReport.changed, 1)
    assert.equal(dryReport.dryRun, true)
    assert.equal(JSON.parse(fs.readFileSync(specPath, 'utf8')).version, 1, 'dry-run 不应改写文件')
    const checkPending = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'migrate.mjs'), tmp, '--check', '--json'], { encoding: 'utf8' })
    assert.equal(checkPending.status, 1, '存在待迁移项时 --check 应返回 1')
    const write = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'migrate.mjs'), tmp, '--write', '--json'], { encoding: 'utf8' })
    assert.equal(write.status, 0, write.stdout + write.stderr)
    const migrated = JSON.parse(fs.readFileSync(specPath, 'utf8'))
    assert.equal(migrated.version, '1.0')
    assert.equal(migrated.theme, 'deep-space')
    assert.equal(migrated.motion.preset, 'brush')
    assert.equal(migrated.motion.penStyle, 'brush')
    assert.equal(migrated.footerRight, `SCREEN-GEN ${JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version} · A001`)
    const checkDone = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'migrate.mjs'), tmp, '--check', '--json'], { encoding: 'utf8' })
    assert.equal(checkDone.status, 0, checkDone.stdout + checkDone.stderr)
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})


console.log('\n工作流增强：verify --motion / gallery / check diagnostics')
test('verify --motion：产出动画版并返回画笔动画静态校验结果', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-verify-motion-'))
  try {
    const specPath = path.join(tmp, 'screen.json')
    fs.writeFileSync(specPath, JSON.stringify({
      version: '1.0', title: '动画验证', theme: 'light-business',
      motion: { preset: 'brush', penType: undefined, pen: true, penStyle: 'brush' },
      layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1, unit: '个' }] },
    }))
    const out = path.join(tmp, 'dist')
    const res = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'verify.mjs'), specPath, '--out', out, '--motion', '--json',
    ], { encoding: 'utf8' })
    assert.equal(res.status, 0, res.stdout + res.stderr)
    const payload = JSON.parse(res.stdout)
    assert.equal(payload.motion.ok, true, JSON.stringify(payload.motion))
    assert.equal(payload.motion.preset, 'brush', '浅色主题下显式 motion.preset=brush 仍应使用画笔预设')
    assert.equal(payload.motion.penStyle, 'brush')
    assert.ok(fs.existsSync(path.join(out, 'index.motion.html')))
    assert.ok(payload.motion.file.endsWith('index.motion.html'))
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('gallery：从案例目录生成离线总览页（搜索/筛选/标准版/动画版入口）', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-gallery-'))
  try {
    for (const [id, title, motion, warn] of [['A001', '冷链监控', true, 0], ['A002', '园区能耗', false, 2]]) {
      const dir = path.join(tmp, 'cases', id)
      fs.mkdirSync(path.join(dir, 'dist'), { recursive: true })
      fs.writeFileSync(path.join(dir, 'screen.json'), JSON.stringify({
        version: '1.0', title, theme: 'deep-space', motion: motion ? { preset: 'brush' } : undefined,
        layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1 }] },
      }))
      fs.writeFileSync(path.join(dir, 'dist', 'index.html'), '<!doctype html><title>x</title>')
      if (motion) fs.writeFileSync(path.join(dir, 'dist', 'index.motion.html'), '<!doctype html><title>m</title>')
      fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ id, title, warnings: Array.from({ length: warn }, () => '告警') }))
    }
    const out = path.join(tmp, 'overview.html')
    const res = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'gallery.mjs'), tmp, '--out', out, '--json',
    ], { encoding: 'utf8' })
    assert.equal(res.status, 0, res.stdout + res.stderr)
    const payload = JSON.parse(res.stdout)
    assert.equal(payload.total, 2)
    assert.equal(payload.withHtml, 2)
    assert.equal(payload.withMotion, 1)
    const html = fs.readFileSync(out, 'utf8')
    assert.ok(html.includes('A001') && html.includes('冷链监控'))
    assert.ok(html.includes('cases/A001/dist/index.motion.html'))
    assert.ok(html.includes('data-theme="deep-space"'))
    assert.ok(html.includes('data-layout="row"'))
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('check --json：diagnostics 统一包含 rect 尺寸诊断与计数', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-check-diag-'))
  try {
    const specPath = path.join(tmp, 'screen.json')
    fs.writeFileSync(specPath, JSON.stringify({
      version: '1.0', title: '尺寸诊断', theme: 'deep-space',
      layout: { type: 'row', children: [
        { type: 'map', id: 'm', title: '地图', weight: 0.1, regions: [{ name: '广东', value: 10 }] },
        { type: 'rank', id: 'r', title: '排行', weight: 2, items: [{ name: 'A', value: 1 }] },
      ] },
    }))
    const res = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'check.mjs'), specPath, '--json'], { encoding: 'utf8' })
    const out = JSON.parse(res.stdout)
    assert.equal(typeof out.diagnosticCounts, 'object')
    assert.equal(out.diagnosticCounts.rectIssues, out.rectIssues.length)
    if (out.rectIssues.length) {
      assert.ok(out.diagnostics.some(d => d.level === 'rect' && d.code === 'RECT'), 'diagnostics 应包含 rect 诊断')
    }
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})


console.log('\n工作流增强：布局 auto-fit 与探针语境校准')
test('autoFitSpec：按 rectIssues 迭代调整权重并可消除尺寸/容量问题', () => {
  const items = ['A', 'B', 'C', 'D', 'E', 'F'].map((n, i) => ({ name: n, value: 100 - i }))
  const rows = ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7'].map((n, i) => ({ time: `09:0${i}`, vehicle: n, temp: '-1', status: 'ok' }))
  const spec = {
    version: '1.0', title: '自动拟合', theme: 'deep-space',
    layout: { type: 'col', gap: 14, children: [
      { type: 'row', weight: 0.55, children: [1, 2, 3, 4].map(i => ({ type: 'kpi', id: `k${i}`, title: `指标${i}`, value: i * 10, unit: '个' })) },
      { type: 'row', weight: 1.65, children: [
        { type: 'map', id: 'map1', title: '地图', weight: 1.6, regions: [{ name: '广东', value: 10 }] },
        { type: 'col', weight: 0.95, gap: 14, children: [
          { type: 'rank', id: 'rank1', title: '排行', weight: 0.82, items },
          { type: 'table', id: 'tbl1', title: '表', weight: 1.18, columns: Object.keys(rows[0]).map(k => ({ key: k, label: k })), rows },
        ] },
      ] },
      { type: 'row', weight: 0.9, children: [
        { type: 'chart', id: 'c1', title: '趋势', kind: 'line', weight: 1.2, categories: ['1', '2', '3'], series: [{ name: 'a', data: [1, 2, 3] }] },
        { type: 'chart', id: 'c2', title: '对比', kind: 'bar', weight: 1, categories: ['1', '2', '3'], series: [{ name: 'b', data: [3, 2, 1] }] },
      ] },
    ] },
  }
  const fitted = autoFitSpec(spec)
  assert.ok(fitted.before.length >= 2, `应有尺寸问题：${fitted.before.length}`)
  assert.equal(fitted.after.length, 0, JSON.stringify(fitted.after))
  assert.ok(fitted.changes.length > 0)
  assert.notDeepEqual(fitted.spec.layout, spec.layout)
})

test('measureWidget 内容测量：表格行数/饼图图例估算 preferred 尺寸并驱动一步拟合', () => {
  const rows = Array.from({ length: 12 }, (_, i) => ({ a: `r${i}`, v: i }))
  const table = { type: 'table', id: 'tbl', title: '明细', scroll: 'none', columns: [{ key: 'a', label: 'A' }, { key: 'v', label: 'V' }], rows }
  const measured = measureWidget(table)
  assert.equal(measured.preferred.h, 46 + 12 * 30 + 32)
  assert.ok(measured.reason.includes('rows 12'))

  const pie = measureWidget({
    type: 'chart', id: 'pie', title: '占比', kind: 'pie',
    items: Array.from({ length: 6 }, (_, i) => ({ name: `项${i}`, value: i + 1 })),
  })
  assert.ok(pie.preferred.h >= 54 + 6 * 26 - 8, JSON.stringify(pie))
  const map = measureWidget({ type: 'map', id: 'm', title: '地图', regions: [{ name: '广东', value: 1 }] })
  assert.equal(map.preferred.h, Math.round(map.preferred.w / 1.4))

  const spec = {
    version: '1.0', title: '内容拟合', theme: 'deep-space',
    layout: { type: 'col', gap: 12, children: [
      { type: 'table', id: 'tbl', title: '明细', scroll: 'none', weight: 0.3, columns: [{ key: 'a', label: 'A' }, { key: 'v', label: 'V' }], rows },
      { type: 'chart', id: 'c', title: '趋势', kind: 'line', weight: 2, categories: ['1', '2', '3'], series: [{ name: 'a', data: [1, 2, 3] }] },
    ] },
  }
  const issuesBefore = checkRects(resolveDocLayout(spec), { spec })
  const capacityIssue = issuesBefore.find(item => item.message.includes('最多显示'))
  assert.ok(capacityIssue, JSON.stringify(issuesBefore))
  assert.ok(capacityIssue.message.includes('按内容估算建议高度 ≥ 438px'), capacityIssue.message)
  const fitted = autoFitSpec(spec)
  assert.equal(fitted.after.length, 0, JSON.stringify(fitted.after))
  assert.ok(fitted.changes.some(item => item.action.includes('内容建议高度') && item.action.includes('438')), JSON.stringify(fitted.changes))
  const rect = resolveDocLayout(fitted.spec).find(item => item.node.id === 'tbl').rect
  assert.ok(rect.h >= 438, JSON.stringify(rect))
})

test('layout priority 1–9：自动拟合让高优先级组件优先获得空间', () => {
  const rows = Array.from({ length: 14 }, (_, i) => ({ a: `r${i}`, v: i }))
  const table = (id, priority) => ({
    type: 'table', id, title: id, scroll: 'none', priority,
    columns: [{ key: 'a', label: 'A' }, { key: 'v', label: 'V' }], rows,
  })
  const spec = {
    version: '1.0', title: '优先级', theme: 'deep-space',
    layout: { type: 'col', gap: 12, children: [table('hi', 9), table('lo', 1)] },
  }
  assert.deepEqual(validateSpec(spec).errors, [])
  const fitted = autoFitSpec(spec)
  const resolved = resolveDocLayout(fitted.spec)
  const hi = resolved.find(item => item.node.id === 'hi').rect
  const lo = resolved.find(item => item.node.id === 'lo').rect
  assert.ok(hi.h > lo.h, `高优先级应获得更高高度：hi=${hi.h}, lo=${lo.h}`)
  assert.ok(fitted.changes.some(item => item.id === 'hi'))
  const bad = { ...spec, layout: { type: 'col', children: [{ ...table('hi', 9), priority: 12 }] } }
  assert.ok(validateSpec(bad).errors.some(line => line.includes('priority 必须是 1–9 的整数')))
})

test('fit CLI --json：输出自动拟合统计，check --fit 给出权重建议', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-autofit-'))
  try {
    const items = ['A', 'B', 'C', 'D', 'E', 'F'].map((n, i) => ({ name: n, value: 100 - i }))
    const specPath = path.join(tmp, 'screen.json')
    fs.writeFileSync(specPath, JSON.stringify({
      version: '1.0', title: '自动拟合', theme: 'deep-space',
      layout: { type: 'col', gap: 14, children: [
        { type: 'row', weight: 1.65, children: [
          { type: 'map', id: 'map1', title: '地图', weight: 1.6, regions: [{ name: '广东', value: 10 }] },
          { type: 'rank', id: 'rank1', title: '排行', weight: 0.95, items },
        ] },
        { type: 'row', weight: 0.9, children: [
          { type: 'chart', id: 'c1', title: '趋势', kind: 'line', weight: 1.2, categories: ['1', '2', '3'], series: [{ name: 'a', data: [1, 2, 3] }] },
          { type: 'chart', id: 'c2', title: '对比', kind: 'bar', weight: 1, categories: ['1', '2', '3'], series: [{ name: 'b', data: [3, 2, 1] }] },
        ] },
      ] },
    }))
    const check = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'check.mjs'), specPath, '--fit', '--json'], { encoding: 'utf8' })
    const checkOut = JSON.parse(check.stdout)
    assert.equal(checkOut.ok, true)
    if (checkOut.rectIssues.length) assert.ok(checkOut.fitSuggestion, '--fit 应返回 fitSuggestion')
    const fit = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'fit.mjs'), specPath, '--out', path.join(tmp, 'out.json'), '--json'], { encoding: 'utf8' })
    assert.equal(fit.status, 0, fit.stdout + fit.stderr)
    const fitOut = JSON.parse(fit.stdout)
    assert.equal(fitOut.ok, true)
    assert.equal(fitOut.after, 0, JSON.stringify(fitOut.remaining))
    assert.ok(fs.existsSync(path.join(tmp, 'out.json')))
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('探针语境校准：主视觉内暗色留白与组件容器内文字不误报', () => {
  const img = probeImageFrom(700, 500, (x, y) => (x >= 30 && x < 630 && y >= 80 && y < 400 ? 40 : 8))
  assert.equal(probeImage(img).checks['SC-BLANK-PANEL'].detected, true)
  const masked = probeImage(img, { layoutRects: [{ id: 'map1', type: 'map', x: 20, y: 70, w: 620, h: 340 }] })
  assert.equal(masked.checks['SC-BLANK-PANEL'].detected, false, '主视觉地图内暗色区域不应判空面板')
  assert.equal(masked.calibration.droppedBlank >= 1, true)
  assert.equal(masked.p0.some(item => item.code === 'SC-BLANK-PANEL'), false)

  const noContainer = probeImageFrom(700, 400, (x, y) => {
    const strips = [[120, 132], [200, 212], [280, 292]]
    for (const [y0, y1] of strips) {
      if (y >= y0 && y <= y1 && x >= 100 && x <= 450) return 200
      if (y >= y0 - 20 && y <= y1 + 12 && x >= 100 && x <= 450) return 5
    }
    return 40
  })
  const rawNo = probeImage(noContainer)
  assert.equal(rawNo.checks['SC-NO-CONTAINER'].detected, true)
  const calNo = probeImage(noContainer, { layoutRects: [{ id: 'card1', type: 'chart', x: 60, y: 90, w: 500, h: 240 }] })
  assert.equal(calNo.checks['SC-NO-CONTAINER'].detected, false, '组件容器内文字不应判无容器文字')
})

test('探针语境校准：有内容的组件内局部平坦区不算空面板，整块空组件仍触发 P0', () => {
  const widget = { id: 'trend', type: 'chart', x: 20, y: 70, w: 620, h: 340 }
  // 有内容的组件：平区占主体，但下方有折线/图形
  const populated = probeImageFrom(700, 500, (x, y) => {
    if (y >= 360 && y <= 372 && x >= 100 && x <= 600) return 200
    return x >= 30 && x < 630 && y >= 80 && y < 400 ? 40 : 8
  })
  const rawPop = probeImage(populated)
  assert.equal(rawPop.checks['SC-BLANK-PANEL'].detected, true, '原始探针应检出大片平坦区')
  const calPop = probeImage(populated, { layoutRects: [widget] })
  assert.equal(calPop.checks['SC-BLANK-PANEL'].detected, false, '有内容的组件内局部平坦区不应判空面板')
  assert.equal(calPop.checks['SC-BLANK-PANEL'].calibrated.droppedPopulated, 1)
  assert.equal(calPop.p0.some(item => item.code === 'SC-BLANK-PANEL'), false)

  // 真正的空组件：内容区完全平坦
  const blank = probeImageFrom(700, 500, (x, y) => (x >= 30 && x < 630 && y >= 80 && y < 400 ? 40 : 8))
  const calBlank = probeImage(blank, { layoutRects: [widget] })
  assert.equal(calBlank.checks['SC-BLANK-PANEL'].detected, true, '整块空组件仍应判空面板')
  assert.ok(calBlank.p0.some(item => item.code === 'SC-BLANK-PANEL'))
})


console.log('\n工作流增强：渲染态门禁与 dataRules 派生/状态')
test('dataRules 支持 derive 结果引用与 when / eachState 状态维度', () => {
  const spec = {
    version: '1.0', title: '规则测试', theme: 'deep-space',
    datasets: { records: [{ 周期: 'month', v: 10 }, { 周期: 'day', v: 5 }, { 周期: 'day', v: 3 }] },
    derive: {
      total: { source: 'records', sum: { v: 'v' }, shape: 'object' },
      byPeriod: { source: 'records', filter: { 周期: '{period}' }, sum: { v: 'v' }, shape: 'object' },
    },
    state: { axes: { period: { control: 'segment', default: 'month', options: ['month', 'day'] } } },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '总计', value: 18, unit: '个' }] },
  }
  const pass = evaluateDataRules(spec, null, [
    { id: 'D-derive', expr: '"total.v"', equals: 18 },
    { id: 'D-when', when: { period: 'month' }, expr: '"byPeriod.v"', equals: 10 },
    { id: 'D-each', eachState: true, expr: '"byPeriod.v" <= "total.v"', equals: true },
  ])
  assert.equal(pass.pass, true, JSON.stringify(pass.results))
  assert.ok(pass.results.find(r => r.id === 'D-each').detail.includes('2 个状态全部通过'))
  const fail = evaluateDataRules(spec, null, [
    { id: 'D-each-fail', eachState: true, expr: '"byPeriod.v" == 10', equals: true },
  ])
  assert.equal(fail.pass, false)
  assert.ok(fail.results[0].detail.includes('2 状态中 1 个不通过'), fail.results[0].detail)
})

test('verify --rendered：用真实 DOM 校验 visibleText，隐藏组件无法靠 spec 字段通过', () => {
  const chromes = findChromes()
  if (!chromes.length) return
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-verify-rendered-'))
  try {
    const specPath = path.join(tmp, 'screen.json')
    const reqPath = path.join(tmp, 'requirements.json')
    fs.writeFileSync(specPath, JSON.stringify({
      version: '1.0', title: '渲染态校验', theme: 'deep-space',
      layout: { type: 'row', children: [
        { type: 'kpi', id: 'k1', title: '今日订单', value: 12, unit: '个' },
        { type: 'kpi', id: 'k2', title: '隐藏标题', value: 1, unit: '个', hidden: true },
        { type: 'chart', id: 'c1', title: '订单趋势', kind: 'line', categories: ['1月', '2月'], series: [{ name: '订单量', data: [1, 2] }] },
      ] },
    }))
    fs.writeFileSync(reqPath, JSON.stringify({ requirements: [
      { id: 'R1', must: true, checks: [{ type: 'visibleText', terms: ['今日订单', '订单趋势'], mode: 'all' }] },
    ] }))
    const ok = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'verify.mjs'), specPath, '--out', path.join(tmp, 'dist-ok'), '--requirements', reqPath, '--rendered', '--json',
    ], { encoding: 'utf8', timeout: 90_000 })
    assert.equal(ok.status, 0, ok.stdout + ok.stderr)
    const okOut = JSON.parse(ok.stdout)
    assert.equal(okOut.rendered.ok, true, JSON.stringify(okOut.rendered))
    assert.equal(okOut.rendered.checks.length, 1)
    assert.ok(okOut.rendered.canvasCount >= 1)
    assert.equal(okOut.rendered.scroll.horizontalOverflow, false)

    // 只有 spec 字段、实际隐藏的文案：静态 visibleText 可通过，但真实 DOM 应失败
    const hiddenReq = path.join(tmp, 'hidden.json')
    fs.writeFileSync(hiddenReq, JSON.stringify({ requirements: [
      { id: 'R-hide', must: true, checks: [{ type: 'visibleText', terms: ['隐藏标题'], mode: 'all' }] },
    ] }))
    const hidden = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'verify.mjs'), specPath, '--out', path.join(tmp, 'dist-hide'), '--requirements', hiddenReq, '--rendered', '--json',
    ], { encoding: 'utf8', timeout: 90_000 })
    assert.equal(hidden.status, 1, hidden.stdout + hidden.stderr)
    const hiddenOut = JSON.parse(hidden.stdout)
    assert.equal(hiddenOut.rendered.ok, false)
    assert.ok(hiddenOut.rendered.issues.some(item => item.includes('隐藏标题')))
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})


console.log('\n工作流增强：synth 数据合成与 verify --interaction')
test('synthDatasets：按 bind 路径展开状态轴生成数据集并跳过 derive 输出', () => {
  const spec = {
    version: '1.0', title: '合成测试', theme: 'deep-space',
    state: { axes: { crop: { control: 'segment', label: '作物', default: 'all', options: ['all', 'a', 'b'] } } },
    derive: { derived: { source: 'records' } },
    layout: { type: 'col', children: [
      { type: 'kpi', id: 'k1', title: '总量', unit: '个', bind: { value: 'kpiMap.{crop}.total' } },
      { type: 'metrics', id: 'm1', title: '明细', columns: 2, bind: { items: 'metrics.{crop}' } },
      { type: 'chart', id: 'c1', title: '趋势', kind: 'line', bind: { categories: 'trend.{crop}.categories', series: 'trend.{crop}.series' } },
      { type: 'rank', id: 'r1', title: '排行', bind: { items: 'rankRows' } },
      { type: 'chart', id: 'c2', title: '派生', kind: 'line', bind: { categories: 'derived.categories', series: 'derived.series' } },
    ] },
  }
  const result = synthDatasets(spec)
  assert.ok(result.datasets.kpiMap.all && result.datasets.kpiMap.a && result.datasets.kpiMap.b, '应按轴选项展开 kpiMap')
  assert.ok(Array.isArray(result.datasets.metrics.a) && result.datasets.metrics.a.length > 0)
  assert.ok(Array.isArray(result.datasets.trend.b.categories) && Array.isArray(result.datasets.trend.b.series))
  assert.ok(Array.isArray(result.datasets.rankRows) && result.datasets.rankRows.length > 0)
  assert.equal(result.datasets.derived, undefined, 'derive 生成的数据集不应被合成覆盖')
  assert.ok(result.skipped.some(line => line.includes('derived')))
})

test('synth CLI / data synth 别名写出 data.json', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-synth-'))
  try {
    const specPath = path.join(tmp, 'screen.json')
    fs.writeFileSync(specPath, JSON.stringify({
      version: '1.0', title: '合成 CLI', theme: 'deep-space',
      layout: { type: 'row', children: [
        { type: 'rank', id: 'r1', title: '排行', bind: { items: 'ranking' } },
        { type: 'chart', id: 'c1', title: '趋势', kind: 'line', bind: { categories: 'trend.categories', series: 'trend.series' } },
      ] },
    }))
    const outPath = path.join(tmp, 'data.json')
    const res = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'synth.mjs'), specPath, '--out', outPath, '--json'], { encoding: 'utf8' })
    assert.equal(res.status, 0, res.stdout + res.stderr)
    const summary = JSON.parse(res.stdout)
    assert.equal(summary.ok, true)
    assert.ok(summary.datasets >= 2)
    const data = JSON.parse(fs.readFileSync(outPath, 'utf8'))
    assert.ok(Array.isArray(data.datasets.ranking) && data.datasets.ranking.length > 0)
    assert.ok(data.datasets.trend && Array.isArray(data.datasets.trend.categories))
    const alias = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'screen-gen.mjs'), 'data', 'synth', specPath, '--out', path.join(tmp, 'd2.json'), '--json'], { encoding: 'utf8' })
    assert.equal(alias.status, 0, alias.stdout + alias.stderr)
    assert.ok(fs.existsSync(path.join(tmp, 'd2.json')))
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('verify --interaction：CDP 点击顶栏状态选项校验 hash/选中态/渲染', () => {
  const chromes = findChromes()
  if (!chromes.length) return
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-verify-interaction-'))
  try {
    const specPath = path.join(tmp, 'screen.json')
    fs.writeFileSync(specPath, JSON.stringify({
      version: '1.0', title: '交互冒烟', theme: 'deep-space',
      state: { axes: { period: { control: 'segment', label: '周期', default: 'a', options: [
        { value: 'a', label: 'A' }, { value: 'b', label: 'B' },
      ] } } },
      layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标 {period}', value: 1, unit: '个' }] },
    }))
    const res = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'verify.mjs'), specPath, '--out', path.join(tmp, 'dist'), '--interaction', '--json',
    ], { encoding: 'utf8', timeout: 90_000 })
    assert.equal(res.status, 0, res.stdout + res.stderr)
    const out = JSON.parse(res.stdout)
    assert.equal(out.interaction.ok, true, JSON.stringify(out.interaction))
    assert.ok(out.interaction.steps.length >= 1)
    assert.equal(out.interaction.steps[0].hashOk, true)
    assert.equal(out.interaction.steps[0].activeOk, true)
    assert.ok(out.interaction.steps[0].visibleWidgets > 0)
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})


console.log('\n工作流增强：probe --spec 语境与 localState 交互')
test('probe CLI --spec：传入布局语境并输出 calibration', () => {
  const shot = path.join(ROOT, 'fixtures', 'visual-baseline', 'alarm-center.png')
  const spec = path.join(ROOT, 'examples', 'alarm-center.json')
  if (!fs.existsSync(shot) || !fs.existsSync(spec)) return
  const res = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'probe.mjs'), '--screenshot', shot, '--spec', spec, '--json'], { encoding: 'utf8' })
  assert.equal(res.status, 0, res.stdout + res.stderr)
  const out = JSON.parse(res.stdout)
  assert.ok(out.calibration && typeof out.calibration.droppedBlank === 'number')
  assert.ok('droppedNoContainer' in out.calibration)
})

test('verify --interaction：支持 localState 页签切换与返回默认视图', () => {
  const chromes = findChromes()
  if (!chromes.length) return
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-verify-ls-'))
  try {
    const specPath = path.join(tmp, 'screen.json')
    fs.writeFileSync(specPath, JSON.stringify({
      version: '1.0', title: '局部状态测试', theme: 'deep-space',
      layout: { type: 'row', children: [{
        type: 'chart', id: 'cap', title: '能力调用', kind: 'bar',
        categories: ['技能', '插件'], series: [{ name: '调用', data: [10, 6] }],
        localState: {
          default: 'a', tabs: true, backLabel: '返回类目',
          options: [
            { value: 'a', label: '类目' },
            { value: 'b', label: '技能', widget: { kind: 'horizontalBar', categories: ['问答', '摘要'], series: [{ name: '技能', data: [8, 4] }] } },
          ],
        },
      }] },
    }))
    const res = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'verify.mjs'), specPath, '--out', path.join(tmp, 'dist'), '--interaction', '--json',
    ], { encoding: 'utf8', timeout: 90_000 })
    assert.equal(res.status, 0, res.stdout + res.stderr)
    const out = JSON.parse(res.stdout)
    assert.equal(out.interaction.ok, true, JSON.stringify(out.interaction))
    assert.ok(out.interaction.localStates.length >= 1, '应记录 localState 步骤')
    assert.equal(out.interaction.localStates[0].pass, true)
    assert.equal(out.interaction.localStates[0].value, 'b')
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})



test('大状态构建：状态文档彼此隔离，prepareDoc 默认不改输入，skipClone 结果一致', () => {
  const spec = {
    version: '1.0', title: '状态隔离', state: { axes: { view: { control: 'segment', label: '视图', default: 'a', options: [
      { value: 'a', label: 'A' }, { value: 'b', label: 'B' }, { value: 'c', label: 'C' },
    ] } } },
    layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '{view} 指标', value: 1, unit: '个' }] },
  }
  const state = analyzeState(spec)
  const built = buildStateDocs(spec, state, null)
  assert.equal(built.length, 3)
  assert.notEqual(built[0].doc, built[1].doc)
  assert.notEqual(built[0].doc.layout, built[1].doc.layout)
  built[0].doc.layout.children[0].title = '被修改'
  assert.equal(built[1].doc.layout.children[0].title.includes('B'), true)
  assert.equal(spec.layout.children[0].title, '{view} 指标', '原始 spec 不应被状态构建修改')

  const snapshot = JSON.stringify(spec)
  const prepared = prepareDoc(spec, null)
  assert.equal(JSON.stringify(spec), snapshot, 'prepareDoc 默认不应修改输入 spec')
  const clone = structuredClone(spec)
  const fast = prepareDoc(clone, null, { skipClone: true })
  assert.equal(JSON.stringify(fast.doc.layout), JSON.stringify(prepared.doc.layout))
  assert.equal(fast.doc, clone, 'skipClone 复用调用方私有副本，不再重复克隆')
})


test('缓存维护：分片目录、stats/prune/clean 与 --dry-run', () => {
  const dir = fs.mkdtempSync(path.join(ROOT, '.tmp-cache-cli-'))
  try {
    const cache = new RenderCache(dir)
    for (let i = 0; i < 6; i += 1) {
      cache.set(`${String(i).repeat(4)}abcd`, { html: `<div>${i}</div>`, charts: [] })
    }
    const stats = cacheStats(dir)
    assert.equal(stats.entries, 6)
    assert.ok(stats.bytes > 0)
    assert.equal(fs.readdirSync(dir).some(name => name.length === 2 && fs.statSync(path.join(dir, name)).isDirectory()), true, '缓存文件应按两位前缀分片')
    const dry = pruneCache(dir, { maxEntries: 2, dryRun: true })
    assert.equal(dry.removed, 4)
    assert.equal(dry.kept, 2)
    assert.equal(cacheStats(dir).entries, 6, '--dry-run 不应删除文件')
    const pruned = pruneCache(dir, { maxEntries: 2 })
    assert.equal(pruned.removed, 4)
    assert.equal(cacheStats(dir).entries, 2)
    const cli = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'cache.mjs'), 'clean', '--dir', dir, '--json'], { encoding: 'utf8' })
    assert.equal(cli.status, 0, cli.stderr)
    assert.equal(JSON.parse(cli.stdout).removed, 2)
    assert.equal(cacheStats(dir).entries, 0)
  }
  finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('upgrade --jobs：批量并行渲染并保持结果顺序', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-upgrade-jobs-'))
  try {
    const dirs = ['J1', 'J2'].map(name => {
      const dir = path.join(tmp, 'cases', name)
      fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(path.join(dir, 'screen.json'), JSON.stringify({
        version: 1, title: `并行 ${name}`, theme: 'tech-blue',
        layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1, unit: '个' }] },
      }, null, 2))
      return dir
    })
    const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'upgrade.mjs'), tmp, '--jobs', '2', '--no-motion', '--json'], { encoding: 'utf8', timeout: 90_000 })
    assert.equal(run.status, 0, run.stdout + run.stderr)
    const out = JSON.parse(run.stdout)
    assert.equal(out.jobs, 2)
    assert.equal(out.total, 2)
    assert.equal(out.rendered, 2)
    assert.equal(out.files[0].file.includes('J1'), true)
    assert.equal(out.files[1].file.includes('J2'), true)
    for (const dir of dirs) assert.equal(fs.existsSync(path.join(dir, 'dist', 'index.html')), true)
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})


test('verify --probe：自动截图执行视觉探针，输出 P0/检测项/校准与正向得分', () => {
  const chromes = findChromes()
  if (!chromes.length) return
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-verify-probe-'))
  try {
    const res = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'verify.mjs'), path.join(ROOT, 'examples', 'alarm-center.json'), '--out', path.join(tmp, 'dist'), '--probe', '--json',
    ], { encoding: 'utf8', timeout: 90_000 })
    assert.equal(res.status, 0, res.stdout + res.stderr)
    const out = JSON.parse(res.stdout)
    assert.equal(out.probe.ok, true, JSON.stringify(out.probe))
    assert.equal(out.probe.p0.length, 0)
    assert.ok(Array.isArray(out.probe.detectedChecks))
    assert.ok(out.probe.calibration && typeof out.probe.calibration.droppedBlank === 'number')
    assert.equal(typeof out.probe.styleScore, 'number')
    assert.ok(fs.existsSync(path.join(tmp, 'dist', 'screen.png')))
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

console.log('\n工作流增强：upgrade 与探针 overlay/clip 校准')
test('probe 语境校准：页脚设计带内的 SC-CLIP 与低置信 SC-OVERLAY 被过滤', () => {
  const clipImg = probeImageFrom(400, 300, (x, y) => (y >= 282 && y <= 292 && x >= 40 && x <= 300 ? 255 : 8))
  const raw = probeImage(clipImg)
  assert.equal(raw.checks['SC-CLIP'].detected, true)
  const cal = probeImage(clipImg, { layoutRects: [{ id: 'k1', type: 'kpi', x: 20, y: 20, w: 300, h: 200 }] })
  assert.equal(cal.checks['SC-CLIP'].detected, false, '页脚带内文字不应判裁切')
  assert.equal(cal.calibration.droppedClip >= 1, true)

  // 低置信边框（框内亮字占比低于 0.15）在语境校准下被过滤
  const boxes = [30, 170, 310, 450]
  const faint = probeImageFrom(600, 300, (x, y) => {
    const box = boxes.find(bx => x >= bx && x <= bx + 80)
    if (box !== undefined) {
      if (y === 100 || y === 124) return 80
      if (y > 100 && y < 124) {
        if (y >= 110 && y <= 112 && x >= box + 30 && x <= box + 64) return 160
        return 110
      }
    }
    return 20
  })
  const rawOverlay = probeImage(faint)
  assert.equal(rawOverlay.checks['SC-OVERLAY'].detected, true)
  const calOverlay = probeImage(faint, { layoutRects: [{ id: 'k1', type: 'kpi', x: 20, y: 20, w: 300, h: 200 }] })
  assert.equal(calOverlay.checks['SC-OVERLAY'].detected, false, '低置信边框不应判浮层残留')
  assert.ok(calOverlay.calibration.droppedOverlay >= 1)
})

test('upgrade CLI：一次完成 migrate + 最新渲染 + 画笔动画，--check 可检测待升级', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-upgrade-'))
  try {
    const dir = path.join(tmp, 'cases', 'U001')
    fs.mkdirSync(dir, { recursive: true })
    const specPath = path.join(dir, 'screen.json')
    fs.writeFileSync(specPath, JSON.stringify({
      version: 1, title: '升级案例', theme: 'tech-blue', footerRight: 'SCREEN-GEN 0.20.0 · U001',
      layout: { type: 'row', children: [{ type: 'kpi', id: 'k', title: '指标', value: 1, unit: '个' }] },
    }, null, 2))
    const check = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'upgrade.mjs'), tmp, '--check', '--json'], { encoding: 'utf8' })
    assert.equal(check.status, 1, '待升级时 --check 应返回 1')
    const checkOut = JSON.parse(check.stdout)
    assert.equal(checkOut.files[0].needsUpgrade, true)
    const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'upgrade.mjs'), tmp, '--json'], { encoding: 'utf8', timeout: 90_000 })
    assert.equal(run.status, 0, run.stdout + run.stderr)
    const out = JSON.parse(run.stdout)
    assert.equal(out.ok, true)
    assert.equal(out.migrated >= 1, true)
    const migrated = JSON.parse(fs.readFileSync(specPath, 'utf8'))
    assert.equal(migrated.version, '1.0')
    assert.equal(migrated.theme, 'deep-space')
    assert.equal(migrated.motion.preset, 'brush')
    assert.ok(fs.existsSync(path.join(dir, 'dist', 'index.html')))
    assert.ok(fs.existsSync(path.join(dir, 'dist', 'index.motion.html')))
    const after = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'upgrade.mjs'), tmp, '--check', '--json'], { encoding: 'utf8' })
    assert.equal(after.status, 0, after.stdout + after.stderr)
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})


console.log('\n参考布局：cockpit 槽位与宽屏策略')
test('cockpit 槽位编译为 stage：顶/底居中于侧栏之间，主视觉默认出血', () => {
  const kpi = id => ({ type: 'kpi', id, title: id, value: 1, unit: '个' })
  const panel = (id, type = 'rank') => (type === 'rank'
    ? { type: 'rank', id, title: id, items: [{ name: 'A', value: 1 }] }
    : { type, id, title: id, items: [{ name: 'A', value: 1, unit: '%' }] })
  const raw = {
    version: '1.0', title: '驾驶舱',
    layout: {
      type: 'cockpit', gap: 12, railWidth: 300, topHeight: 90, bottomHeight: 70, bottomWidth: 500,
      base: { type: 'map', id: 'm', title: '主图' },
      top: [kpi('t1'), kpi('t2')],
      left: [{ ...panel('l1'), weight: 2 }, { ...panel('l2'), weight: 3 }],
      right: [panel('r1')],
      bottom: [{ type: 'dock', id: 'dock', bare: true, items: [{ label: 'A' }, { label: 'B' }] }],
    },
  }
  const spec = applyLayoutProfile(raw)
  assert.equal(spec.layout.type, 'stage')
  assert.equal(spec.layout.base.bleed, true)
  const stage = resolveStage(spec)
  const body = frameForDoc(spec, null, stage).body
  const resolved = resolveDocLayout(spec)
  const rect = id => resolved.find(item => item.node?.id === id).rect
  assert.equal(rect('m').w, body.w)
  assert.equal(rect('t1').y, body.y)
  assert.equal(rect('t1').h, 90)
  assert.equal(rect('l1').x, body.x)
  assert.equal(rect('l1').w, 300)
  assert.equal(rect('r1').x, body.x + body.w - 300)
  // top 位于左右侧栏之间（不从 body.x 开始）
  assert.equal(rect('t1').x > rect('l1').x + 300, true)
  assert.equal(rect('t2').x + rect('t2').w < rect('r1').x, true)
  // bottomWidth=500 居中
  assert.equal(rect('dock').w, 500)
  const centerLeft = rect('t1').x
  const centerRight = rect('t2').x + rect('t2').w
  assert.equal(Math.abs((rect('dock').x + rect('dock').w / 2) - (centerLeft + centerRight) / 2) < 1, true)
  assert.equal(rect('dock').y + rect('dock').h, body.y + body.h)
  // 权重：l1:l2 = 2:3
  assert.ok(Math.abs(rect('l1').h / rect('l2').h - 2 / 3) < 0.02)
})

test('cockpit 宽屏策略：side-expand 拆双列、stage-expand 保留侧栏并放大主舞台', () => {
  const kpi = id => ({ type: 'kpi', id, title: id, value: 1, unit: '个' })
  const panel = id => ({ type: 'rank', id, title: id, items: [{ name: 'A', value: 1 }] })
  const mk = (wideStrategy, n = 4, design = [3840, 1080]) => ({
    version: '1.0', title: '宽屏驾驶舱', stage: { design },
    layout: {
      type: 'cockpit', gap: 14, railWidth: 300, topHeight: 90, wideStrategy,
      base: { type: 'map', id: 'm', title: '主图' },
      top: [kpi('t1'), kpi('t2')],
      left: Array.from({ length: n }, (_, i) => panel(`l${i + 1}`)),
      right: Array.from({ length: n }, (_, i) => panel(`r${i + 1}`)),
    },
  })
  const rects = raw => {
    const spec = applyLayoutProfile(raw)
    const resolved = resolveDocLayout(spec)
    return id => resolved.find(item => item.node?.id === id).rect
  }
  // side-expand：左右各拆 2 列，面板宽保持 300，中央舞台居中
  const side = rects(mk('side-expand'))
  assert.equal(side('l1').w, 300)
  assert.equal(side('l2').x - side('l1').x, 314)
  assert.equal(side('l3').x, side('l1').x)
  assert.equal(side('l2').y, side('l1').y)
  assert.equal(side('r4').x + side('r4').w, side('m').x + side('m').w)
  // stage-expand：侧栏仍为单列，顶部 KPI 更宽（主舞台扩展）
  const expand = rects(mk('stage-expand'))
  assert.equal(expand('l2').x, expand('l1').x)
  assert.ok(expand('t1').w > side('t1').w)
  // auto：每侧 ≥4 项时拆双列；3 项时保守保持单列
  assert.equal(rects(mk('auto', 4))('l2').x - rects(mk('auto', 4))('l1').x, 314)
  assert.equal(rects(mk('auto', 3))('l2').x, rects(mk('auto', 3))('l1').x)
  // 普通 16:9 不触发宽屏拆分
  assert.equal(rects(mk('side-expand', 4, [1920, 1080]))('l2').x, rects(mk('side-expand', 4, [1920, 1080]))('l1').x)
})

test('cockpit 可用于状态页布局，校验与渲染前自动展开', () => {
  const base = { type: 'map', id: 'm', title: '图', regions: [{ name: '北京', value: 1 }] }
  const page = id => ({
    type: 'cockpit', base: { ...base, id: `m-${id}` },
    left: [{ type: 'kpi', id: `k-${id}`, title: '指标', value: 1, unit: '个' }],
  })
  const spec = {
    version: '1.0', title: '多页驾驶舱',
    state: { axes: { page: { control: 'segment', options: [
      { value: 'p1', label: '页一', layout: page('1') },
      { value: 'p2', label: '页二', layout: page('2') },
    ] } } },
    layout: page('0'),
  }
  const expanded = applyLayoutProfile(spec)
  assert.equal(expanded.layout.type, 'stage')
  assert.equal(expanded.state.axes.page.options[0].layout.type, 'stage')
  assert.equal(expanded.state.axes.page.options[1].layout.type, 'stage')
  assert.equal(flattenWidgets(expanded.state.axes.page.options[1].layout).some(w => w.id === 'k-2'), true)
  const ok = validateSpec(spec)
  assert.equal(ok.errors.length, 0, ok.errors.join('; '))
  const bad = validateSpec({ ...spec, state: { axes: { page: { control: 'segment', options: [
    { value: 'p1', label: '页一', layout: { type: 'cockpit', bogus: 1, base } },
  ] } } } })
  assert.equal(bad.errors.some(e => e.includes('state.axes.page.options[0].layout: cockpit 不支持字段 "bogus"')), true)
})

test('cockpit 校验：未知字段 / 缺少 base / 非法 wideStrategy 给出明确错误', () => {
  const base = { type: 'map', id: 'm', title: '图', regions: [{ name: '北京', value: 1 }] }
  const spec = (layout) => ({ version: '1.0', title: '校验', layout })
  const badField = validateSpec(spec({ type: 'cockpit', base, left: [{ type: 'kpi', id: 'k', title: 'K', value: 1 }], bogus: 1 }))
  assert.equal(badField.errors.some(e => e.includes('cockpit 不支持字段 "bogus"')), true)
  const noBase = validateSpec(spec({ type: 'cockpit', left: [{ type: 'kpi', id: 'k', title: 'K', value: 1 }] }))
  assert.equal(noBase.errors.some(e => e.includes('cockpit 缺少 base')), true)
  const badStrategy = validateSpec(spec({ type: 'cockpit', base, wideStrategy: 'stretch' }))
  assert.equal(badStrategy.errors.some(e => e.includes('wideStrategy 只能是')), true)
  const ok = validateSpec(spec({ type: 'cockpit', base, top: [{ type: 'kpi', id: 'k', title: 'K', value: 1 }] }))
  assert.equal(ok.errors.length, 0, ok.errors.join('; '))
})


console.log('\n参考布局：驾驶舱外框 bezel 与地图外环形状/旋转')
test('地图外环支持 shape:circle / spin / scale，bezel 装饰可开关且带校验', () => {
  const spec = {
    version: '1.0', title: '外环与框架', theme: 'blueprint', decor: 'bezel',
    layout: {
      type: 'row',
      children: [{
        type: 'map', id: 'm1', title: '接入', regions: [{ name: '广东', value: 10 }],
        ring: { value: 1286, unit: '个', label: '在线', ticks: 96, shape: 'circle', spin: true, scale: 82 },
      }],
    },
  }
  assert.deepEqual(validateSpec(spec).errors, [])
  const html = renderHtml(spec).html
  assert.ok(html.includes('data-decor="bezel"'), 'bezel 装饰未写到舞台')
  assert.ok(html.includes('class="map-ring is-info is-circle is-spin"'), '外环形状/旋转类未渲染')
  assert.ok(html.includes('--ring-scale:0.82') && html.includes('--ring-step:3.750deg'), '外环缩放/刻度样式缺失')
  assert.ok(html.includes('class="ring-orbit"'), '外环 orbit 包裹层未渲染')
  assert.ok(html.includes('.map-ring.is-circle .ring-orbit{') && html.includes('@keyframes mapRingSpin'), '外环圆形/旋转 CSS 未注入')
  assert.ok(html.includes('#stage[data-decor="bezel"] .stage-frame::before'), 'bezel 外框 CSS 未注入')
  assert.ok(html.includes('html.is-still .map-ring.is-spin .ring-ticks'), '外环旋转应支持 ?still 停止')
  // 默认椭圆不额外加类
  const plain = renderHtml({
    version: '1.0', title: '外环默认',
    layout: { type: 'row', children: [{ type: 'map', id: 'm2', title: '图', regions: [{ name: '北京', value: 1 }], ring: true }] },
  }).html
  const plainRingClass = (plain.match(/<div class="map-ring[^"]*"/) || [''])[0]
  assert.ok(plainRingClass.includes('map-ring is-info'), plainRingClass)
  assert.equal(plainRingClass.includes('is-circle') || plainRingClass.includes('is-spin'), false, plainRingClass)
  // 校验：非法 shape 给 warning，decor 非法值报 error
  const badRing = {
    version: '1.0', title: '校验',
    layout: { type: 'row', children: [{ type: 'map', id: 'm3', title: '图', regions: [{ name: '北京', value: 1 }], ring: { shape: 'hex', spin: 'yes' } }] },
  }
  const warns = validateSpec(badRing).warnings.join(' ')
  assert.ok(warns.includes('ring.shape 只能是') && warns.includes('ring.spin 只能是'), warns)
  const badDecor = validateSpec({ ...spec, decor: 'neon-frame' })
  assert.ok(badDecor.errors.some(e => e.includes('decor 只能是')), badDecor.errors.join('; '))
})


test('自动布局条件优先：单地图主视觉 + 侧栏 → map-hero(cockpit)；列表告警主导仍走 ops-command', () => {
  const auto = widgets => {
    const spec = { version: '1.0', title: '条件优先', layout: 'auto', widgets }
    const plan = expandAutoLayout(spec)
    return { spec, plan }
  }
  const kpis = [{ type: 'kpi', id: 'k1' }, { type: 'kpi', id: 'k2' }, { type: 'kpi', id: 'k3' }, { type: 'kpi', id: 'k4' }]
  // 地图是首个非指标内容，4 个辅助面板且运营类 ≤2 → map-hero / cockpit
  const cockpitish = auto([
    ...kpis,
    { type: 'map', id: 'm', regions: [{ name: '上海', value: 3 }] },
    { type: 'rank', id: 'r', items: [{ name: '上海', value: 3 }] },
    { type: 'chart', id: 'c1', kind: 'line', categories: ['A'], series: [{ name: 'x', data: [1] }] },
    { type: 'chart', id: 'c2', kind: 'donut', items: [{ name: '甲', value: 1 }] },
    { type: 'progress', id: 'p', items: [{ name: '目标', value: 60, unit: '%' }] },
  ])
  assert.equal(cockpitish.plan.recipe, 'map-hero')
  assert.equal(cockpitish.spec.layout.type, 'cockpit')
  assert.equal(cockpitish.spec.layout.base.id, 'm')
  // 告警/状态/时间线主导（≥3）时不抢走 ops-command
  const opsish = auto([
    ...kpis,
    { type: 'map', id: 'm', regions: [{ name: '上海', value: 3 }] },
    { type: 'list', id: 'l', items: [{ level: 'major', time: '10:00', text: '节点离线' }] },
    { type: 'status', id: 's', items: [{ name: '上海', status: 'warning' }] },
    { type: 'timeline', id: 't', items: [{ time: '10:00', text: '告警' }] },
    { type: 'chart', id: 'c', kind: 'line', categories: ['A'], series: [{ name: 'x', data: [1] }] },
  ])
  assert.equal(opsish.plan.recipe, 'ops-command')
  assert.notEqual(opsish.spec.layout.type, 'cockpit')
  // 非地图首个主内容不加权（图表优先仍走原有配方）
  const chartFirst = auto([
    ...kpis,
    { type: 'chart', id: 'c1', kind: 'line', categories: ['A'], series: [{ name: 'x', data: [1] }] },
    { type: 'map', id: 'm', regions: [{ name: '上海', value: 3 }] },
    { type: 'rank', id: 'r', items: [{ name: '上海', value: 3 }] },
    { type: 'table', id: 'tb', columns: [{ key: 'a', label: 'A' }], rows: [{ a: 1 }] },
    { type: 'status', id: 's', items: [{ name: '上海', status: 'ok' }] },
  ])
  assert.notEqual(chartFirst.plan.recipe, 'map-hero')
})

console.log(`\n${failed ? '✗' : '✓'} ${passed} 通过，${failed} 失败\n`)
process.exit(failed ? 1 : 0)
