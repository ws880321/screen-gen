#!/usr/bin/env node
/**
 * 组件 / 主题预览目录生成器。
 *
 *   node scripts/showcase.mjs --out dist/showcase
 *   node bin/screen-gen.mjs render --showcase --out dist/showcase
 *   node bin/screen-gen.mjs init showcase --showcase
 *
 * 产出：
 *   index.html            目录页（组件入口 + 7 套主题色板）
 *   components.html       全部组件类型（注册表顺序，演示数据）
 *   theme-<id>.html       每套主题一张示例屏
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderHtml } from './render.mjs'
import { THEME_IDS, THEMES } from './lib/themes.mjs'
import { WIDGET_TYPES, getWidgetDef } from './lib/widgets/index.mjs'

const COMPONENT_INFO = {
  kpi: '关键指标 + 环比',
  chart: '趋势 / 对比 / 构成',
  map: '省级与地市分布',
  rank: 'Top 排行',
  table: '明细与滚动',
  progress: '水位与完成度',
  timeline: '时间节点',
  status: '对象状态墙',
  list: '逐条告警',
  flow: '分步流转',
  scene: '中心平台 + 节点连线',
  figure: '人物轮廓 + 周边指标',
  hero: '中心视觉锚点',
  text: '说明与结论',
  custom: '自定义 SVG',
  image: '现场画面',
}

/** 注册表里真实存在的组件类型（按注册顺序，去重别名） */
export function showcaseTypes() {
  const seen = new Set()
  const out = []
  for (const type of WIDGET_TYPES) {
    const def = getWidgetDef(type)
    if (!def || seen.has(def.type)) continue
    seen.add(def.type)
    out.push(def.type)
  }
  return out
}

function canvasNode(type) {
  switch (type) {
    case 'globe':
      return { type, id: type, title: '地球 Globe', points: [{ name: '北京', value: [116.4, 39.9, 80] }, { name: '上海', value: [121.47, 31.23, 72] }, { name: '深圳', value: [114.06, 22.55, 66] }], arcs: [{ from: [116.4, 39.9], to: [121.47, 31.23], value: 1 }] }
    case 'media':
      return { type, id: type, title: '通知 Media', text: '11 月 5 日召开警示教育大会，深入推进全面从严治党。', meta: '2026-12-10 · 通知公告' }
    case 'scene':
      return {
        type, id: type, title: '生态场景 Scene',
        center: { title: '数据中台', subtitle: 'DATA PLATFORM', icon: 'cube' },
        nodes: [
          { id: 'a', label: '采集', icon: 'data' },
          { id: 'b', label: '清洗', icon: 'search' },
          { id: 'c', label: '存储', icon: 'box' },
          { id: 'd', label: '分析', icon: 'chart' },
          { id: 'e', label: '应用', icon: 'bolt' },
          { id: 'f', label: '可视', icon: 'globe' },
        ],
        links: [['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'e'], ['e', 'f']],
      }
    case 'figure':
      return {
        type, id: type, title: '人物画像 Figure',
        points: [
          { label: '男性', value: 45, unit: '%' },
          { label: '女性', value: 55, unit: '%' },
          { label: '20–30 岁', value: 32, unit: '%' },
          { label: '30–40 岁', value: 28, unit: '%' },
        ],
      }
    case 'dock':
      return { type, id: type, items: [{ label: '总览', icon: '总', active: true }, { label: '监控', icon: '监' }, { label: '调度', icon: '调' }, { label: '分析', icon: '析' }] }
    case 'selector':
      return { type, id: type, items: [{ label: '今日', value: 186, active: true }, { label: '本周', value: 860 }, { label: '本月', value: 2860 }] }
    case 'kpi':
      return { type, id: type, title: '关键指标 KPI', value: 1286, unit: '台', delta: 6.4, deltaLabel: '较昨日', tone: 'success' }
    case 'chart':
      return {
        type, id: type, title: '趋势 Chart', kind: 'line',
        categories: ['00时', '04时', '08时', '12时', '16时', '20时'],
        series: [{ name: '访问量', data: [32, 28, 46, 64, 58, 72] }],
      }
    case 'map':
      return {
        type, id: type, title: '地图 Map',
        regions: [
          { name: '广东', value: 86 }, { name: '江苏', value: 72 },
          { name: '浙江', value: 64 }, { name: '山东', value: 51 },
          { name: '四川', value: 38 }, { name: '湖北', value: 34 },
          { name: '福建', value: 26 }, { name: '陕西', value: 16 },
        ],
        points: [{ name: '广州', value: 72 }],
        pulse: [{ name: '深圳', value: 86 }],
        map3d: 'extrude',
      }
    case 'rank':
      return { type, id: type, title: '排行 Rank', items: ['华东', '华南', '华北', '华中', '西南'].map((name, i) => ({ name, value: 96 - i * 14 })) }
    case 'table':
      return {
        type, id: type, title: '明细 Table',
        columns: [{ key: 'name', label: '对象' }, { key: 'value', label: '数值', align: 'right' }, { key: 'status', label: '状态' }],
        rows: [
          { name: '订单中心', value: 1286, status: '正常' },
          { name: '支付网关', value: 986, status: '告警' },
          { name: '用户服务', value: 742, status: '正常' },
          { name: '库存服务', value: 518, status: '维护' },
          { name: '消息队列', value: 364, status: '正常' },
        ],
      }
    case 'progress':
      return { type, id: type, title: '水位 Progress', items: [{ name: 'CPU', value: 68, max: 100, unit: '%' }, { name: '内存', value: 74, max: 100, unit: '%' }, { name: '带宽', value: 52, max: 100, unit: '%' }] }
    case 'timeline':
      return {
        type, id: type, title: '节点 Timeline',
        items: [
          { time: '09:10', text: '任务下发', status: 'done' },
          { time: '09:20', text: '参数校验', status: 'done' },
          { time: '09:30', text: '执行中', status: 'active' },
          { time: '09:40', text: '结果归档', status: 'pending' },
        ],
      }
    case 'status':
      return {
        type, id: type, title: '状态 Status', columns: 2,
        items: [
          { name: '订单中心', status: 'online', detail: '运行正常' },
          { name: '支付网关', status: 'warning', detail: '延迟偏高' },
          { name: '用户服务', status: 'error', detail: '实例离线' },
          { name: '消息队列', status: 'running', detail: '批处理中' },
        ],
      }
    case 'list':
      return {
        type, id: type, title: '告警 List',
        items: [
          { level: 'critical', time: '09:28', text: '数据库连接数超过阈值' },
          { level: 'major', time: '09:24', text: '支付网关 P99 延迟升高' },
          { level: 'minor', time: '09:19', text: '日志节点磁盘使用率 82%' },
          { level: 'info', time: '09:12', text: '消息队列积压已回落' },
        ],
      }
    case 'flow':
      return {
        type, id: type, title: '流转 Flow', direction: 'vertical',
        items: [
          { name: '采集接入', status: 'done', value: 1080, unit: '单' },
          { name: '清洗校验', status: 'done', value: 860, unit: '单' },
          { name: '分析建模', status: 'active', value: 520, unit: '单' },
          { name: '结果下发', status: 'pending' },
        ],
      }
    case 'metrics':
      return {
        type, id: type, title: '指标格 Metrics', columns: 3,
        items: [
          { label: '处理量', value: 1280, unit: '单', delta: 6.2 },
          { label: '完成率', value: 96.4, unit: '%', delta: -1.2 },
          { label: '平均时长', value: 8.6, unit: '分钟', delta: -3.1, deltaGood: false },
        ],
      }
    case 'hero':
      return { type, id: type, title: '中心件 Hero', variant: 'ring', label: '在线率', value: 99.2, unit: '%', hint: '视觉锚点' }
    case 'text':
      return { type, id: type, title: '文本 Text', content: '全部组件由同一份 screen.json 驱动' }
    case 'custom':
      return {
        type, id: type, title: '自定义 Custom',
        svg: '<svg viewBox="0 0 160 80" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">'
          + '<rect x="8" y="8" width="144" height="64" rx="10" fill="none" stroke="currentColor" stroke-width="2"/>'
          + '<text x="80" y="47" text-anchor="middle" fill="currentColor" font-size="16">SVG</text></svg>',
      }
    case 'image':
      return {
        type, id: type, title: '图片 Image', fit: 'cover',
        src: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='4' height='3'%3E%3Crect width='4' height='3' fill='%234fd8ff'/%3E%3Ccircle cx='2' cy='1.5' r='0.7' fill='%23ffffff'/%3E%3C/svg%3E",
      }
    default:
      return { type, id: type, title: type }
  }
}

/** 组件目录：15 类组件铺进 4×4 命名网格，地图跨两列 */
export function componentSpec() {
  const types = showcaseTypes()
  // 固定排布，保证类型齐全时布局稳定；缺类型时自动补空位
  const order = ['kpi', 'chart', 'map', 'globe', 'rank', 'table', 'metrics', 'progress', 'timeline', 'status', 'list', 'flow', 'hero', 'text', 'custom', 'image', 'media', 'dock', 'selector']
  const present = order.map(type => (types.includes(type) ? type : null)).filter(Boolean)
  const extra = types.filter(type => !order.includes(type))
  const all = [...present, ...extra]
  const areas = [
    ['kpi', 'chart', 'map', 'map'],
    ['rank', 'table', 'metrics', 'progress'],
    ['timeline', 'status', 'list', 'flow'],
    ['hero', 'text', 'custom', 'image'],
  ]
  const placed = new Set(areas.flat().filter(name => name !== '.'))
  const children = all.map(type => {
    const node = canvasNode(type)
    if (!node.title) node.title = type
    return node
  })
  // 注册表新增类型时让目录页仍能渲染：不再受固定 areas 约束，回退到自动布局
  const complete = all.every(type => placed.has(type))
  return {
    version: '1.0',
    title: '组件目录',
    subtitle: 'COMPONENT CATALOG',
    theme: 'deep-space',
    fx: 'standard',
    layout: complete
      ? { type: 'grid', gap: 14, columns: [1, 1, 1, 1], rows: '1fr 1fr 1fr 1fr', areas, children }
      : {
          type: 'col', gap: 14,
          children: Array.from({ length: Math.ceil(children.length / 6) }, (_, i) => ({
            type: 'row', gap: 14, children: children.slice(i * 6, i * 6 + 6),
          })),
        },
  }
}

export function themeSpec(id) {
  const theme = THEMES[id]
  return {
    version: '1.0',
    title: `${theme.label} · 主题预览`,
    subtitle: `${id.toUpperCase()} THEME PREVIEW`,
    theme: id,
    hud: { left: '主题预览', location: '离线', right: id },
    layout: {
      type: 'col',
      gap: 14,
      children: [
        {
          type: 'row',
          weight: 0.7,
          gap: 14,
          children: [
            { type: 'kpi', id: 'k1', title: '核心指标', value: 1286, unit: '项', delta: 6.4, deltaLabel: '较昨日', tone: 'success' },
            { type: 'kpi', id: 'k2', title: '异常指标', value: 86, unit: '项', delta: 12.8, deltaGood: false, deltaLabel: '较昨日', tone: 'danger' },
            { type: 'kpi', id: 'k3', title: '完成率', value: 96.4, unit: '%', delta: 1.2, deltaLabel: '较上周' },
            { type: 'kpi', id: 'k4', title: '平均时延', value: 8.6, unit: 'ms', delta: -6.2, deltaGood: false, deltaLabel: '较昨日', tone: 'warn' },
          ],
        },
        {
          type: 'row',
          weight: 1.5,
          gap: 14,
          children: [
            {
              type: 'chart', id: 'trend', title: '趋势与系列色', kind: 'area', weight: 1.5,
              categories: ['00时', '04时', '08时', '12时', '16时', '20时'],
              series: [
                { name: '本期', data: [32, 28, 46, 64, 58, 72] },
                { name: '上期', data: [24, 22, 38, 52, 48, 60] },
              ],
            },
            {
              type: 'chart', id: 'share', title: '构成占比', kind: 'donut',
              items: [
                { name: '类型一', value: 38 },
                { name: '类型二', value: 27 },
                { name: '类型三', value: 21 },
                { name: '类型四', value: 14 },
              ],
            },
          ],
        },
        {
          type: 'row',
          weight: 1.1,
          gap: 14,
          children: [
            {
              type: 'rank', id: 'rank', title: '排行', weight: 1.2,
              items: [
                { name: '对象甲', value: 96 },
                { name: '对象乙', value: 78 },
                { name: '对象丙', value: 62 },
                { name: '对象丁', value: 44 },
                { name: '对象戊', value: 28 },
              ],
            },
            {
              type: 'status', id: 'status', title: '语义色', columns: 3, weight: 1.4,
              items: [
                { name: '正常', status: 'online', detail: 'ok' },
                { name: '运行中', status: 'running', detail: 'accent' },
                { name: '告警', status: 'warning', detail: 'warn' },
                { name: '故障', status: 'error', detail: 'bad' },
                { name: '离线', status: 'offline', detail: 'muted' },
              ],
            },
          ],
        },
      ],
    },
  }
}

function esc(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function swatches(theme) {
  return [theme.bg, theme.panel, theme.accent, theme.accent2, theme.text, ...(theme.colors || []).slice(0, 3)]
    .map(color => `<i style="background:${esc(color)}"></i>`)
    .join('')
}

function indexHtml(types) {
  const cards = THEME_IDS.map(id => {
    const theme = THEMES[id]
    return `<a class="card" href="theme-${esc(id)}.html">
      <span class="kicker">${esc(theme.mode === 'light' ? '浅色' : '深色')}</span>
      <strong>${esc(theme.label)}</strong>
      <code>${esc(id)}</code>
      <span class="swatches">${swatches(theme)}</span>
    </a>`
  }).join('')
  const list = types.map(type => `<li><strong>${esc(type)}</strong><span>${esc(COMPONENT_INFO[type] || '')}</span></li>`).join('')
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>screen-gen · 组件与主题目录</title>
<style>
  :root { color-scheme: dark; --bg:#070b14; --panel:#0e1728; --line:#22334f; --text:#eaf3ff; --muted:#8fa7c6; --accent:#4fd8ff; }
  * { box-sizing: border-box; }
  body { margin:0; padding:40px clamp(20px,5vw,72px) 64px; background:radial-gradient(circle at 20% 0%, #12233d, var(--bg) 55%); color:var(--text); font-family:"HarmonyOS Sans SC","PingFang SC","Microsoft YaHei",sans-serif; }
  header { display:flex; align-items:flex-end; justify-content:space-between; gap:24px; flex-wrap:wrap; border-bottom:1px solid var(--line); padding-bottom:20px; }
  h1 { margin:0; font-size:clamp(24px,3vw,40px); letter-spacing:.02em; }
  header p { margin:6px 0 0; color:var(--muted); font-size:14px; }
  h2 { margin:44px 0 16px; font-size:18px; font-weight:600; color:var(--accent); letter-spacing:.08em; }
  .grid { display:grid; gap:14px; grid-template-columns:repeat(auto-fill,minmax(230px,1fr)); }
  .card { display:flex; flex-direction:column; gap:6px; padding:16px; border:1px solid var(--line); border-radius:12px; background:linear-gradient(160deg,rgba(24,40,68,.75),rgba(10,18,32,.7)); color:inherit; text-decoration:none; transition:transform .18s ease, border-color .18s ease; }
  .card:hover, .card:focus-visible { transform:translateY(-2px); border-color:var(--accent); outline:none; }
  .card strong { font-size:17px; }
  .card code, .kicker { color:var(--muted); font-size:12px; }
  .swatches { display:flex; gap:4px; margin-top:6px; }
  .swatches i { width:22px; height:22px; border-radius:6px; border:1px solid rgba(255,255,255,.12); }
  ul.types { display:grid; gap:8px; grid-template-columns:repeat(auto-fill,minmax(210px,1fr)); margin:0; padding:0; list-style:none; }
  ul.types li { display:flex; justify-content:space-between; gap:10px; padding:10px 12px; border:1px solid var(--line); border-radius:9px; background:rgba(14,23,40,.7); font-size:14px; }
  ul.types span { color:var(--muted); }
  .wide { grid-column:span 1; }
  @media (min-width:720px) { .wide { grid-column:span 2; } }
</style>
</head>
<body>
<header>
  <div>
    <h1>组件与主题目录</h1>
    <p>由组件注册表与主题预设自动生成 · 所有页面离线可用</p>
  </div>
  <a class="card wide" href="components.html">
    <span class="kicker">COMPONENT CATALOG</span>
    <strong>查看全部 ${types.length} 类组件</strong>
    <span class="kicker">KPI / 图表 / 地图 / 表格 / 状态墙 / 中心件 …</span>
  </a>
</header>
<h2>组件</h2>
<ul class="types">${list}</ul>
<h2>主题预览</h2>
<div class="grid">${cards}</div>
<h2>说明</h2>
<p style="color:var(--muted);font-size:14px;line-height:1.7;margin:0">目录页与预览屏均由 <code>screen-gen</code> 生成；修改注册表或主题预设后重新运行 <code>render --showcase</code> 即可更新。预览里的数字是演示数据，不代表真实业务。</p>
</body>
</html>`
}

/** 生成目录页 + 组件目录 + 每套主题预览。返回写出的文件列表。 */
export function generateShowcase(outDir) {
  const target = path.resolve(outDir)
  fs.mkdirSync(target, { recursive: true })
  const types = showcaseTypes()
  const files = []

  const write = (name, html) => {
    const file = path.join(target, name)
    fs.writeFileSync(file, html, 'utf8')
    files.push(file)
  }

  write('components.html', renderHtml(componentSpec()).html)
  for (const id of THEME_IDS) {
    write(`theme-${id}.html`, renderHtml(themeSpec(id)).html)
  }
  write('index.html', indexHtml(types))
  return { outDir: target, files, types, themes: THEME_IDS }
}

function parseArgs(argv) {
  const opts = { outDir: null, json: false }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--showcase') continue
    if (arg === '-o' || arg === '--out') opts.outDir = argv[++i]
    else if (arg === '--json') opts.json = true
    else if (arg === '-h' || arg === '--help') {
      console.log('用法：node scripts/showcase.mjs [dir] [--out <dir>] [--json]')
      process.exit(0)
    }
    else if (!arg.startsWith('-')) opts.outDir = arg
    else {
      console.error(`未知选项：${arg}`)
      process.exit(2)
    }
  }
  return opts
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  const outDir = opts.outDir || path.join('dist', 'showcase')
  const result = generateShowcase(outDir)
  if (opts.json) {
    console.log(JSON.stringify({ ok: true, outDir: result.outDir, types: result.types, themes: result.themes, files: result.files.length }))
    return
  }
  console.log(`✓ 预览目录：${path.join(result.outDir, 'index.html')}`)
  console.log(`  组件 ${result.types.length} 类 · 主题 ${result.themes.length} 套 · 文件 ${result.files.length} 个`)
  console.log(`  下一步：node bin/screen-gen.mjs serve ${path.relative(process.cwd(), result.outDir)}`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
