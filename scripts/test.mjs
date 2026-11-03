#!/usr/bin/env node
/**
 * 无依赖自测：示例渲染、离线资产、校验规则、数据覆盖、Vue 产物结构。
 * 运行：node scripts/test.mjs
 */

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { blend, checkTheme, contrastRatio, deltaE, parseColor, simulateCvd } from './lib/a11y.mjs'
import { auditDoc, extractNumbers } from './lib/audit.mjs'
import { prepareDoc, widgetPatchMap } from './lib/bindings.mjs'
import { buildChartOption } from './lib/chart.mjs'
import { applyDerives } from './lib/derive.mjs'
import { expandRecords, ingestText, listFields, parseMarkdownTables } from './lib/ingest.mjs'
import { flattenWidgets, resolveLayout } from './lib/layout.mjs'
import { parseNumber } from './lib/numbers.mjs'
import { THEME_IDS, resolveTheme, themeCssVars } from './lib/themes.mjs'
import { checkRects, validateSpec } from './lib/validate.mjs'
import { WIDGET_TYPES } from './lib/widgets/index.mjs'
import { renderHtml, renderVue } from './render.mjs'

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
test('所有主题可解析', () => {
  for (const id of ['tech-blue', 'emerald', 'crimson', 'violet', 'amber', 'ocean', 'graphite', 'navy-gold', 'light']) {
    const theme = resolveTheme(id)
    assert.equal(theme.id, id)
    assert.ok(theme.colors.length >= 5)
  }
})

test('布局矩形不重叠且落在舞台内', () => {
  const spec = loadExample('alarm-center')
  const resolved = resolveLayout(spec.layout)
  for (const { rect } of resolved) {
    assert.ok(rect.x >= 24 - 0.5 && rect.y >= 104 - 0.5, '超出左上边界')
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
    layout: { type: 'row', children: [{ type: 'chart', kind: 'sunburst', series: [{ data: [1] }] }] },
  }
  assert.ok(validateSpec(spec).errors.some(e => e.includes('未知图表类型')))
})

test('类目轴显示全部标签，长名拥挤时旋转', () => {
  const theme = resolveTheme('tech-blue')
  const teams = ['可视化产品研发团队', '数据科学研发团队', '创新产品研发团队', '区块链研发交付团队']
  const bar = buildChartOption({ kind: 'bar', categories: teams, series: [{ name: '请假', data: [15, 4, 1, 0] }] }, theme)
  assert.equal(bar.xAxis.axisLabel.interval, 0, '不允许 ECharts 自动隐藏类目标签')
  assert.equal(bar.xAxis.axisLabel.rotate, 30, '长团队名应旋转')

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
  const widget = schema.$defs.widget.properties
  const typeEnum = widget.type.enum
  const kindEnum = widget.kind.enum
  const themeEnum = schema.$defs.theme.oneOf[0].enum
  assert.deepEqual([...themeEnum].sort(), [...THEME_IDS].sort(), '主题枚举不一致')

  for (const file of examples) {
    const spec = loadExample(file.replace(/\.json$/, ''))
    for (const w of flattenWidgets(spec.layout)) {
      assert.ok(typeEnum.includes(w.type), `${file}: schema 缺少组件类型 ${w.type}`)
      if (w.kind) assert.ok(kindEnum.includes(w.kind), `${file}: schema 缺少图表类型 ${w.kind}`)
    }
  }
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
  const data = Object.fromEntries(ids.map(id => [id, { value: 1 }]))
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

test('text / custom / image 组件可渲染', () => {
  const spec = {
    title: '组件测试',
    theme: 'graphite',
    layout: {
      type: 'col',
      children: [
        { type: 'text', id: 't1', content: '第一行\n第二行', size: 'xl', align: 'center' },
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
  assert.ok(result.html.includes('<circle'))
  assert.ok(result.html.includes('object-fit:contain'))
  assert.ok(result.html.includes('window.__CHINA_GEO__='))
})

console.log('\n数据安全与契约')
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
  assert.deepEqual(schema.$defs.widget.properties.type.enum, WIDGET_TYPES)
})

test('stat 与 kpi 共用同一套演示数据', () => {
  const { html } = renderHtml({
    title: '别名',
    layout: { type: 'row', children: [{ type: 'stat', id: 's1', title: '统计' }] },
  })
  assert.ok(!html.includes('暂无数据'), 'stat 不应该缺演示数据')
  assert.ok(/<b>\d+<\/b>/.test(html), 'stat 应该渲染出数字')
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
      title: '数据拼写',
      layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '值', value: 1 }] },
    }))
    fs.writeFileSync(data, JSON.stringify({ k1: { values: 2, value: 3 } }))
    const run = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'check.mjs'), spec, '--data', data, '--json',
    ], { encoding: 'utf8' })
    assert.equal(run.status, 1)
    const out = JSON.parse(run.stdout)
    const hits = [...out.errors, ...out.warnings].filter(line => line.includes('values'))
    assert.equal(hits.length, 1, `重复报告：${hits.join(' | ')}`)
    assert.ok(out.errors.some(line => line.includes('data.k1.values')), '未知字段应算错误')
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
  assert.equal(Math.round(byId.get('chart-kind').h), 355, 'side 应纵跨两行')
  assert.equal(Math.round(byId.get('load-level').h), 355)
  assert.equal(Math.round(byId.get('alerts').h), 427)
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
  assert.equal(Math.round(byId.get('a').h), 938, 'a 应纵跨两行')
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
  assert.ok(result.html.includes('<b>286</b>'), '绑定值未渲染')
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
      title: '绑定校验',
      datasets: { sales: { total: 1 } },
      layout: { type: 'row', children: [{ type: 'kpi', id: 'k1', title: '值', bind: { value: 'sales.total' } }] },
    }))
    fs.writeFileSync(data, JSON.stringify({ datasets: { sales: { total: 9 } } }))
    const run = spawnSync(process.execPath, [
      path.join(ROOT, 'scripts', 'check.mjs'), spec, '--data', data, '--json',
    ], { encoding: 'utf8' })
    const out = JSON.parse(run.stdout)
    assert.equal(out.ok, true, out.errors?.join('; '))
    assert.ok(!JSON.stringify(out).includes('data.datasets'), 'datasets 被当成了组件补丁')
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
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

test('9 个预设主题无对比度错误或警告', () => {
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
  assert.ok(result.html.length < 200_000, `HTML 仍然过大：${result.html.length}`)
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
      assert.ok(fs.statSync(path.join(tmp, name)).size < 120_000)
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
  assert.ok(html.indexOf('员工') === -1)
  assert.ok(html.indexOf('>a</span>') < html.indexOf('>c</span>'), 'sort desc 时 8 应排在 3 前面')
})

test('pageSize 超过一屏高度时按可视行数截断', () => {
  const html = renderHtml(tableSpec(MANY_ROWS, { scroll: 'paged', pageSize: 40 }), { demo: false }).html
  assert.ok(html.includes('translateY(-840px)'), '一页应被截断到 28 行（840px）')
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
    const result = renderHtml(spec)
    assert.ok(result.html.length > 500_000, '离线 HTML 体积异常')
    assert.ok(result.charts.length > 0, '模板应带图表')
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

console.log('\n交付前检查（verify）')
test('verify 读取 spec.audit.source 并通过', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-verify-'))
  try {
    fs.writeFileSync(path.join(tmp, 'source.txt'), '指标 42', 'utf8')
    fs.writeFileSync(path.join(tmp, 'screen.json'), JSON.stringify({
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
    assert.ok(out.errors.some(e => e.includes('审计')), out.errors.join(';'))
  }
  finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('verify 先打 --data 补丁再校验', () => {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.tmp-verify-patch-'))
  try {
    const spec = {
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

console.log(`\n${failed ? '✗' : '✓'} ${passed} 通过，${failed} 失败\n`)
process.exit(failed ? 1 : 0)
