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
import { auditDoc, extractNumbers } from './lib/audit.mjs'
import { flattenWidgets, resolveLayout } from './lib/layout.mjs'
import { parseNumber } from './lib/numbers.mjs'
import { THEME_IDS, resolveTheme } from './lib/themes.mjs'
import { validateSpec } from './lib/validate.mjs'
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

console.log(`\n${failed ? '✗' : '✓'} ${passed} 通过，${failed} 失败\n`)
process.exit(failed ? 1 : 0)
