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
import { THEME_IDS, THEMES, TITLE_BAR_STYLES, MAP_SKINS, resolveTheme, themeCssVars } from './lib/themes.mjs'
import { SCREEN_CSS, ATOMS_CSS } from './lib/styles.mjs'
import { tokensCssFor } from './lib/tokens.mjs'
import { STYLE_PACKS, STYLE_PACK_IDS, SCENE_PACKS, SCENE_PACK_IDS } from './lib/packs.mjs'
import { ICON_PACKS, iconPlateHtml, iconSvg } from './lib/icons.mjs'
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
  insight: '结论条与摘要条',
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
    case 'insight':
      return {
        type, id: type, title: '结论 Insight', variant: 'strip',
        items: [
          { label: '核心结论', text: '华东区域增速领先，建议优先保障重点园区供电与运力', value: '+8.6', unit: '%', tone: 'ok', icon: 'chart' },
          { label: '风险提示', text: 'A 栋配电房温度连续 3 小时高于阈值', value: 86, unit: '℃', tone: 'bad', icon: 'alert' },
        ],
      }
    case 'text':
      return { type, id: type, title: '文本 Text', content: '全部组件由同一份 screen.json 驱动' }
    case 'custom':
      return {
        type, id: type, title: '自定义 Custom',
        svg: '<svg viewBox="0 0 160 80" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">'
          + '<rect x="8" y="8" width="144" height="64" rx="10" fill="none" stroke="currentColor" stroke-width="2"/>'
          + '<text x="80" y="47" text-anchor="middle" fill="currentColor" font-size="16">SVG</text></svg>',
      }
    case 'art':
      return {
        type, id: type, title: '数据艺术 Art',
        data: { label: 'ART', pct: 72 },
        svg: '<svg viewBox="0 0 160 80" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">'
          + '<defs><radialGradient id="ag" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="currentColor" stop-opacity=".5"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></radialGradient></defs>'
          + '<circle cx="80" cy="40" r="34" fill="url(#ag)"/><circle cx="80" cy="40" r="24" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="4 4" class="art-dash"/>'
          + '<text x="80" y="45" text-anchor="middle" fill="currentColor" font-size="14">{{label}} {{pct}}%</text></svg>',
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
  const order = ['kpi', 'chart', 'map', 'globe', 'rank', 'table', 'metrics', 'progress', 'timeline', 'status', 'list', 'flow', 'hero', 'text', 'custom', 'art', 'image', 'media', 'dock', 'selector', 'insight']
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

/** 全部 mapSkin 同屏对比：每张地图一个皮肤，全部程序化渲染 */
export function mapSkinsSpec() {
  const regions = [
    { name: '广东', value: 86 }, { name: '江苏', value: 72 }, { name: '浙江', value: 64 },
    { name: '山东', value: 51 }, { name: '四川', value: 38 }, { name: '湖北', value: 34 },
    { name: '福建', value: 26 }, { name: '陕西', value: 16 },
  ]
  const maps = MAP_SKINS.map(skin => ({
    type: 'map', id: `map-${skin}`, title: `mapSkin · ${skin}`,
    mapSkin: skin, map3d: 'extrude', regions: regions.map(region => ({ ...region })),
    points: [{ name: '广州', value: 72 }],
  }))
  const row = children => ({ type: 'row', gap: 12, weight: 1, children })
  const mapRows = []
  for (let i = 0; i < maps.length; i += 4) mapRows.push(row(maps.slice(i, i + 4)))
  return {
    version: '1.0',
    title: '地图皮肤 · MapSkin',
    subtitle: 'PROCEDURAL MAP SKINS',
    theme: 'deep-space',
    fx: 'standard',
    layout: {
      type: 'col', gap: 12,
      children: [
        {
          type: 'row', weight: 0.42, gap: 12,
          children: [
            { type: 'kpi', id: 'mk1', title: '皮肤数量', value: MAP_SKINS.length, unit: '套', delta: 0, deltaLabel: '程序化' },
            { type: 'kpi', id: 'mk2', title: '覆盖区域', value: 8, unit: '省', delta: 2.1, deltaLabel: '较上月' },
            { type: 'kpi', id: 'mk3', title: '离线资源', value: 0, unit: 'KB', delta: 0, deltaLabel: '零贴图' },
            { type: 'kpi', id: 'mk4', title: '主题默认','value': 12, unit: '套', delta: 2, deltaLabel: '新增浅色' },
          ],
        },
        ...mapRows,
      ],
    },
  }
}

export function headerStyleSpec(style) {
  const themeByStyle = {
    'banner-wing': 'deep-space',
    'bevel-ribbon': 'deep-sea-cyan',
    'line-glow': 'carbon-green-energy',
    'metal': 'industrial-energy',
    'light-clean': 'light-ocean',
    'twin-overlay': 'violet',
    'wing': 'deep-space',
    'hud-frame': 'deep-sea-cyan',
    'chevron': 'violet',
  }
  return {
    version: '1.0',
    title: '城市运行指挥中心',
    subtitle: 'URBAN OPERATION COMMAND CENTER',
    theme: themeByStyle[style] || 'deep-space',
    header: {
      style,
      brand: 'SCREEN-GEN v7',
      titleEn: 'COMMAND CENTER',
    },
    layout: {
      type: 'row', gap: 14,
      children: [
        { type: 'kpi', id: 'hk1', title: '在线设备', value: 1286, unit: '台', delta: 6.4, deltaLabel: '较昨日' },
        { type: 'kpi', id: 'hk4', title: '核心指标', value: 96.4, unit: '%', delta: 1.2, deltaLabel: '较上周' },
        {
          type: 'chart', id: 'hk2', title: '24 小时趋势', kind: 'area', weight: 1.5,
          categories: ['00', '04', '08', '12', '16', '20'],
          series: [{ name: '访问量', data: [32, 28, 46, 64, 58, 72] }],
        },
        {
          type: 'rank', id: 'hk3', title: '区域排行',
          items: [{ name: '华东', value: 96 }, { name: '华南', value: 82 }, { name: '华北', value: 68 }, { name: '西南', value: 54 }],
        },
      ],
    },
  }
}

/** StylePack 风格包预览：直接由 stylePack 驱动主题/头部/装饰/动效 */
export function stylePackSpec(packId) {
  const pack = STYLE_PACKS[packId]
  if (!pack) throw new Error(`未知 StylePack：${packId}`)
  return {
    version: '1.0',
    title: `风格包 · ${pack.label}`,
    subtitle: 'STYLE PACK PREVIEW',
    stylePack: packId,
    layout: {
      type: 'row', gap: 14,
      children: [
        { type: 'kpi', id: 'sp-k1', title: '在线设备', value: 1286, unit: '台', delta: 6.4, deltaLabel: '较昨日' },
        { type: 'kpi', id: 'sp-k2', title: '核心指标', value: 96.4, unit: '%', delta: 1.2, deltaLabel: '较上周' },
        {
          type: 'chart', id: 'sp-chart', title: '24 小时趋势', kind: 'area', weight: 1.3,
          categories: ['00', '04', '08', '12', '16', '20'],
          series: [{ name: '访问量', data: [32, 28, 46, 64, 58, 72] }],
        },
        {
          type: 'rank', id: 'sp-rank', title: '区域排行', weight: 0.9,
          items: [{ name: '华东', value: 96 }, { name: '华南', value: 82 }, { name: '华北', value: 68 }, { name: '西南', value: 54 }],
        },
        {
          type: 'status', id: 'sp-status', title: '节点状态', weight: 0.9,
          items: [
            { name: '数据网关', status: 'online', detail: '运行正常' },
            { name: '消息队列', status: 'warning', detail: '延迟升高' },
            { name: '调度服务', status: 'online', detail: '运行正常' },
            { name: '备份任务', status: 'error', detail: '等待重试' },
          ],
        },
        {
          type: 'list', id: 'sp-list', title: '实时事件', weight: 0.9,
          items: [
            { level: 'critical', time: '09:28', text: '指标超过阈值' },
            { level: 'major', time: '09:24', text: '接口延迟升高' },
            { level: 'minor', time: '09:19', text: '磁盘使用率 82%' },
          ],
        },
      ],
    },
  }
}

const RECIPE_PREVIEWS = {
  'map-hero': {
    theme: 'deep-space',
    title: '地图主视觉 · map-hero',
    subtitle: 'MAP HERO + HUD',
    widgets: [
      {
        type: 'map', id: 'rh-map', title: '区域态势', mapHero: true, mapSkin: 'neon', map3d: 'extrude',
        regions: [
          { name: '广东', value: 86 }, { name: '江苏', value: 72 }, { name: '浙江', value: 64 },
          { name: '山东', value: 51 }, { name: '四川', value: 38 }, { name: '湖北', value: 34 },
        ],
        points: [{ name: '广州', value: 72 }, { name: '南京', value: 61 }],
        pulse: [{ name: '成都', value: 48 }],
      },
      { type: 'kpi', id: 'rh-k1', title: '在线节点', value: 286, unit: '个', delta: 4.2, deltaLabel: '较昨日' },
      { type: 'kpi', id: 'rh-k2', title: '告警数', value: 12, unit: '条', delta: -8.1, deltaGood: false, tone: 'danger', deltaLabel: '较昨日' },
      { type: 'kpi', id: 'rh-k3', title: '响应时长', value: 6.8, unit: 'min', delta: -5, deltaGood: true, deltaLabel: '较昨日' },
      { type: 'rank', id: 'rh-rank', title: '区域排行', items: [{ name: '华东', value: 96 }, { name: '华南', value: 82 }, { name: '华北', value: 68 }, { name: '西南', value: 54 }] },
      { type: 'list', id: 'rh-list', title: '实时事件', items: [{ level: 'critical', time: '09:28', text: '数据库连接数超过阈值' }, { level: 'major', time: '09:24', text: '支付网关延迟升高' }, { level: 'minor', time: '09:19', text: '磁盘使用率 82%' }] },
      { type: 'chart', id: 'rh-trend', title: '近 24 小时趋势', kind: 'line', categories: ['00', '04', '08', '12', '16', '20'], series: [{ name: '请求量', data: [32, 28, 46, 64, 58, 72] }] },
    ],
  },
  'globe-hero': {
    theme: 'deep-sea-cyan',
    title: '地球主视觉 · globe-hero',
    subtitle: 'GLOBE HERO',
    widgets: [
      {
        type: 'globe', id: 'rg-globe', title: '全球业务分布',
        points: [{ name: '北京', value: [116.4, 39.9, 80] }, { name: '上海', value: [121.47, 31.23, 72] }, { name: '深圳', value: [114.06, 22.55, 66] }],
        arcs: [{ from: [116.4, 39.9], to: [121.47, 31.23], value: 1 }, { from: [116.4, 39.9], to: [114.06, 22.55], value: 0.7 }],
      },
      { type: 'kpi', id: 'rg-k1', title: '海外节点', value: 26, unit: '个', delta: 8.2, deltaLabel: '较上月' },
      { type: 'kpi', id: 'rg-k2', title: '跨境链路', value: 18, unit: '条', delta: 3.1, deltaLabel: '较昨日' },
      { type: 'rank', id: 'rg-rank', title: '大区排行', items: [{ name: '亚太', value: 92 }, { name: '欧洲', value: 76 }, { name: '北美', value: 64 }] },
      { type: 'status', id: 'rg-status', title: '节点状态', columns: 2, items: [{ name: '新加坡', status: 'online', detail: '正常' }, { name: '法兰克福', status: 'warning', detail: '延迟偏高' }, { name: '弗吉尼亚', status: 'online', detail: '正常' }, { name: '悉尼', status: 'running', detail: '同步中' }] },
    ],
  },
  'image-hero': {
    theme: 'light-ocean',
    title: '影像主视觉 · image-hero',
    subtitle: 'IMAGE / VIDEO HERO',
    widgets: [
      {
        type: 'image', id: 'ri-image', title: '园区实景', fit: 'cover',
        scrim: 'full', scrimOpacity: 0.46,
        src: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1600' height='900'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0' stop-color='%230369a1'/%3E%3Cstop offset='.55' stop-color='%230e7490'/%3E%3Cstop offset='1' stop-color='%23155e75'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='1600' height='900' fill='url(%23g)'/%3E%3Cg fill='%23ffffff' opacity='.14'%3E%3Crect x='140' y='360' width='180' height='300'/%3E%3Crect x='360' y='280' width='220' height='380'/%3E%3Crect x='620' y='400' width='160' height='260'/%3E%3Crect x='940' y='320' width='240' height='340'/%3E%3Crect x='1220' y='420' width='180' height='240'/%3E%3C/g%3E%3C/svg%3E",
        overlays: [
          { kind: 'hotspot', x: 38, y: 48, label: 'A 区主厂房', value: 1286, unit: 'kW', tone: 'accent' },
          { kind: 'alert', x: 64, y: 34, label: 'B 区配电告警', value: 86, unit: '℃', text: '温度超过阈值 80℃', tone: 'bad' },
          { kind: 'label', x: 32, y: 74, label: 'C 区冷站', value: '运行中', tone: 'ok' },
          { kind: 'progress', x: 66, y: 74, label: '储能剩余', progress: 72, tone: 'accent' },
          { kind: 'card', x: 48, y: 84, label: 'D 区光伏', value: '4.6 MW', text: '今日发电 18.2 MWh', fields: [{ label: '辐照', value: '良好' }, { label: '效率', value: '96.4%' }], tone: 'warn' },
        ],
      },
      { type: 'kpi', id: 'ri-k1', title: '园区能耗', value: 1286, unit: 'kW', delta: -4.2, deltaGood: true, deltaLabel: '较昨日' },
      { type: 'kpi', id: 'ri-k2', title: '设备在线率', value: 99.2, unit: '%', delta: 0.4, deltaLabel: '较昨日' },
      { type: 'chart', id: 'ri-chart', title: '近 6 小时负荷', kind: 'area', categories: ['08', '10', '12', '14', '16', '18'], series: [{ name: '负荷', data: [42, 58, 66, 72, 64, 56] }] },
      { type: 'table', id: 'ri-table', title: '点位状态', scroll: 'none', columns: [{ key: 'name', label: '点位' }, { key: 'value', label: '数值', align: 'right' }], rows: [{ name: 'A 区配电', value: 318 }, { name: 'B 区空调', value: 264 }, { name: 'C 区照明', value: 186 }] },
    ],
  },
  'isometric': {
    theme: 'industrial-energy',
    title: '场景主视觉 · isometric',
    subtitle: 'SCENE / ISOMETRIC HERO',
    widgets: [
      {
        type: 'scene', id: 'rs-scene', title: '产线数字孪生',
        center: { title: '总控平台', subtitle: 'CONTROL HUB', icon: 'cpu' },
        nodes: [
          { id: 'a', label: '原料', icon: 'box' }, { id: 'b', label: '加工', icon: 'gear' },
          { id: 'c', label: '质检', icon: 'shield' }, { id: 'd', label: '仓储', icon: 'factory' },
          { id: 'e', label: '物流', icon: 'truck' }, { id: 'f', label: '能耗', icon: 'bolt' },
        ],
        links: [['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'e'], ['b', 'f'], ['f', 'c']],
      },
      { type: 'kpi', id: 'rs-k1', title: '产线稼动率', value: 92.6, unit: '%', delta: 2.4, deltaLabel: '较昨日' },
      { type: 'kpi', id: 'rs-k2', title: '当日产量', value: 12860, unit: '件', delta: 6.8, deltaLabel: '较昨日' },
      { type: 'kpi', id: 'rs-k3', title: '单位能耗', value: 0.82, unit: 'kWh', delta: -3.1, deltaGood: true, deltaLabel: '较昨日' },
      { type: 'chart', id: 'rs-chart', title: '小时产量', kind: 'bar', categories: ['08', '10', '12', '14', '16', '18'], series: [{ name: '产量', data: [820, 960, 1040, 1120, 1080, 940] }] },
      { type: 'rank', id: 'rs-rank', title: '设备 OEE', items: [{ name: '冲压 1#', value: 96 }, { name: '焊装 2#', value: 89 }, { name: '总装 3#', value: 84 }] },
      { type: 'status', id: 'rs-status', title: '设备状态', columns: 2, items: [{ name: '冲压机', status: 'online', detail: '运行' }, { name: '焊接臂', status: 'warning', detail: '待保养' }, { name: '传送带', status: 'running', detail: '运转' }, { name: '检测台', status: 'online', detail: '正常' }] },
    ],
  },
  'editorial-split': {
    theme: 'light-paper',
    title: '编辑分栏 · editorial-split',
    subtitle: 'EDITORIAL SPLIT',
    widgets: [
      { type: 'text', id: 're-text', title: '本期结论', content: '三季度整体运行平稳，华东区域增速领先，建议优先保障重点园区供电与运力。', size: 'lg' },
      { type: 'kpi', id: 're-k1', title: '综合指数', value: 86.4, unit: '分', delta: 2.1, deltaLabel: '较上季' },
      { type: 'kpi', id: 're-k2', title: '达标率', value: 94.2, unit: '%', delta: 1.6, deltaLabel: '较上季' },
      { type: 'chart', id: 're-chart', title: '季度趋势', kind: 'line', categories: ['Q1', 'Q2', 'Q3', 'Q4'], series: [{ name: '指数', data: [76, 80, 84, 86.4] }] },
      { type: 'chart', id: 're-donut', title: '结构占比', kind: 'donut', items: [{ name: '工业', value: 42 }, { name: '商业', value: 28 }, { name: '居民', value: 20 }, { name: '其他', value: 10 }] },
    ],
  },
}

export function recipeSpec(id) {
  const preview = RECIPE_PREVIEWS[id]
  if (!preview) return null
  return {
    version: '1.0',
    title: preview.title,
    subtitle: preview.subtitle,
    theme: preview.theme,
    layout: 'auto',
    widgets: JSON.parse(JSON.stringify(preview.widgets)),
  }
}

/** 视觉原子与图标体系预览页 */
export function atomsHtml() {
  const dark = resolveTheme('deep-space')
  const light = resolveTheme('light-business')
  const packs = Object.entries(ICON_PACKS).map(([pack, names]) => `
    <div class="atom-cell">
      <h4>${esc(pack)} 图标包</h4>
      <div class="icon-row">${names.map(name => `${iconPlateHtml(name, { variant: pack === 'water' ? 'duotone' : 'linear' })}<small>${esc(name)}</small>`).join('')}</div>
    </div>`).join('')
  const atoms = `
    <div class="atom-cell"><h4>badge</h4><div class="row">
      <em class="atom-badge">实时</em><em class="atom-badge is-ok">正常</em><em class="atom-badge is-warn">预警</em><em class="atom-badge is-bad">告警</em>
    </div></div>
    <div class="atom-cell"><h4>pill / legendChip</h4><div class="row">
      <span class="atom-pill">全部区域</span><span class="atom-legend-chip"><i style="background:var(--accent)"></i>本期</span><span class="atom-legend-chip"><i style="background:var(--accent-2)"></i>同期</span>
    </div></div>
    <div class="atom-cell"><h4>statusDot</h4><div class="row">
      <span class="atom-status-dot"></span><span class="atom-status-dot is-warn"></span><span class="atom-status-dot is-bad"></span><span class="atom-status-dot is-muted"></span>
    </div></div>
    <div class="atom-cell"><h4>progressCapsule</h4><div class="row">
      <span class="atom-progress-capsule" style="--pct:72%"><span class="apc-track"><i class="apc-fill"></i></span><b>72%</b></span>
    </div></div>
    <div class="atom-cell"><h4>corner / divider</h4><div class="row">
      <span class="w" style="position:relative;width:120px;height:64px;inset:auto;display:inline-block"><i class="w-corner tl"></i><i class="w-corner tr"></i><i class="w-corner bl"></i><i class="w-corner br"></i></span>
      <span class="atom-divider" style="flex:1">section</span>
    </div></div>
    <div class="atom-cell"><h4>iconPlate 线性 / 双色</h4><div class="row">
      ${iconPlateHtml('shield', { variant: 'linear' })}${iconPlateHtml('drop', { variant: 'duotone' })}${iconPlateHtml('bolt', { variant: 'duotone' })}${iconPlateHtml('hospital', { variant: 'linear' })}
    </div></div>
    ${packs}`
  const section = (theme, label) => `<section class="theme-block" style="${themeCssVars(theme)}">
    <h2>${esc(label)} · ${esc(theme.label)}</h2>
    <div class="atom-grid">${atoms}</div>
  </section>`
  const body = [section(dark, '深色'), section(light, '浅色')].map((html, i) => i === 0 ? html : html.replace(/class="atom-grid"/g, 'class="atom-grid" data-light="true"')).join('')
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>screen-gen · 视觉原子与图标</title>
<style>${tokensCssFor(SCREEN_CSS + ATOMS_CSS)}${SCREEN_CSS}${ATOMS_CSS}
body.atoms{margin:0;padding:28px clamp(18px,4vw,48px) 64px;background:#070b14;color:#eaf3ff;font-family:var(--font)}
body.atoms a{color:inherit}
.theme-block{padding:22px;border:1px solid rgba(148,178,205,.2);border-radius:16px;margin-bottom:22px;background:var(--bg);color:var(--text)}
.theme-block[style*="--bg:#eef3f9"],.theme-block[data-light="true"]{background:#fff}
.theme-block h2{margin:0 0 14px;font-size:18px;color:var(--accent);letter-spacing:.08em}
.atom-grid{grid-template-columns:repeat(auto-fill,minmax(320px,1fr))}
.atom-cell{background:color-mix(in srgb,var(--panel) 88%,var(--bg));color:var(--text)}
.atom-progress-capsule{min-width:220px}
.atom-cell .row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.icon-row{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.icon-row small{font-size:10px;color:var(--muted);margin-left:-4px}
.back{display:inline-block;margin-bottom:16px;color:var(--muted);text-decoration:none}
.screen-header .title-heading h1{background:none;color:var(--text)}
</style></head>
<body class="atoms">
<a class="back" href="index.html">← 返回目录</a>
<h1>视觉原子与图标体系</h1>
<p style="color:#9fb5a9">badge / pill / corner / divider / legendChip / statusDot / progressCapsule / iconPlate，以及线性 / 双色图标与行业包。</p>
${body}
</body></html>`
}

/** 多页 Shell 预览：固定左侧页面导航 + 底部 ticker/口径栏，每页独立布局与面包屑 */
export function shellPageSpec() {
  const p1 = {
    type: 'col', gap: 14,
    children: [
      {
        type: 'row', weight: 0.55, gap: 14,
        children: [
          { type: 'kpi', id: 'sp1-k1', title: '今日用电', value: 12860, unit: 'kWh', delta: 4.2, deltaLabel: '较昨日' },
          { type: 'kpi', id: 'sp1-k2', title: '在线设备', value: 286, unit: '台', delta: 1.8, deltaLabel: '较昨日' },
          { type: 'kpi', id: 'sp1-k3', title: '告警数', value: 12, unit: '条', delta: -8.6, deltaGood: false, deltaLabel: '较昨日', tone: 'danger' },
        ],
      },
      {
        type: 'row', weight: 1.45, gap: 14,
        children: [
          {
            type: 'chart', id: 'sp1-c', title: '24 小时负荷趋势', kind: 'area', weight: 1.5,
            categories: ['00', '04', '08', '12', '16', '20'],
            series: [{ name: '负荷', data: [42, 38, 52, 68, 64, 56] }],
          },
          {
            type: 'rank', id: 'sp1-r', title: '楼栋能耗排行',
            items: [{ name: 'A 栋厂房', value: 96 }, { name: 'B 栋办公', value: 82 }, { name: 'C 栋冷站', value: 68 }, { name: 'D 栋光伏', value: 54 }],
          },
        ],
      },
    ],
  }
  const p2 = {
    type: 'col', gap: 14,
    children: [
      {
        type: 'row', weight: 0.5, gap: 14,
        children: [
          { type: 'kpi', id: 'sp2-k1', title: '储能剩余', value: 72, unit: '%', delta: -3.2, deltaGood: false, deltaLabel: '较昨日' },
          { type: 'kpi', id: 'sp2-k2', title: '光伏发电', value: 4.6, unit: 'MW', delta: 6.1, deltaLabel: '较昨日' },
        ],
      },
      {
        type: 'row', weight: 1.5, gap: 14,
        children: [
          {
            type: 'chart', id: 'sp2-c', title: '分时功率', kind: 'bar',
            categories: ['08', '10', '12', '14', '16', '18'],
            series: [{ name: '用电', data: [820, 960, 1040, 1120, 1080, 940] }],
          },
          {
            type: 'table', id: 'sp2-t', title: '储能设备明细', scroll: 'none',
            columns: [{ key: 'name', label: '设备' }, { key: 'value', label: 'SOC', align: 'right' }, { key: 'status', label: '状态' }],
            rows: [
              { name: '1# 储能仓', value: '74%', status: '正常' },
              { name: '2# 储能仓', value: '71%', status: '正常' },
              { name: '3# 储能仓', value: '69%', status: '待检' },
            ],
          },
        ],
      },
    ],
  }
  const p3 = {
    type: 'row', gap: 14,
    children: [
      { type: 'kpi', id: 'sp3-k1', title: '待处置事件', value: 12, unit: '件', delta: -18, deltaGood: false, deltaLabel: '较昨日', tone: 'warning' },
      {
        type: 'chart', id: 'sp3-c', title: '事件等级分布', kind: 'bar', weight: 1.3,
        categories: ['严重', '重要', '一般', '提示'],
        series: [{ name: '事件数', data: [2, 4, 4, 2] }],
      },
      {
        type: 'list', id: 'sp3-l', title: '实时事件',
        items: [
          { level: 'critical', time: '09:28', text: 'A 栋配电房温度超过阈值' },
          { level: 'major', time: '09:24', text: 'C 栋冷站压力偏低' },
          { level: 'minor', time: '09:19', text: '3# 储能仓 SOC 低于 70%' },
        ],
      },
      {
        type: 'status', id: 'sp3-s', title: '设施状态', columns: 2,
        items: [
          { name: 'A 栋厂房', status: 'online', detail: '运行正常' },
          { name: 'B 栋办公', status: 'warning', detail: '负载偏高' },
          { name: 'C 栋冷站', status: 'running', detail: '调峰中' },
          { name: 'D 栋光伏', status: 'online', detail: '发电中' },
        ],
      },
    ],
  }
  return {
    version: '1.0',
    title: '园区运营多页驾驶舱',
    subtitle: 'MULTI-PAGE SHELL · LIGHT',
    theme: 'light-ocean',
    header: { style: 'light-clean', brand: 'SCREEN-GEN v7', titleEn: 'PARK OPERATIONS' },
    shell: {
      nav: 'left',
      width: 154,
      bottom: {
        left: '数据口径：模拟运行数据',
        right: 'SCREEN-GEN · 1920×1080',
        items: [
          { time: '09:28', text: 'A 栋配电房温度超过阈值', tone: 'bad' },
          { time: '09:24', text: 'C 栋冷站压力偏低', tone: 'warn' },
          { time: '09:19', text: '全域 286 台设备在线率 99.2%', tone: 'ok' },
        ],
      },
    },
    state: {
      axes: {
        page: {
          control: 'segment',
          label: '页面',
          default: 'overview',
          options: [
            { value: 'overview', label: '总览', icon: 'chart', subtitle: '运营总览 · 实时', breadcrumb: ['园区运营', '总览'] },
            { value: 'dispatch', label: '调度', icon: 'bolt', subtitle: '能源调度 · 今日', breadcrumb: ['园区运营', '能源调度'], layout: p2 },
            { value: 'alarm', label: '告警', icon: 'alert', subtitle: '事件处置 · 实时', breadcrumb: ['园区运营', '告警事件'], layout: p3 },
          ],
        },
      },
    },
    layout: p1,
  }
}

/** 浅色主题组件全景：用组件目录同款网格展示全部组件在浅色主题下的适配 */
export function lightSuiteSpec(id) {
  const theme = THEMES[id]
  if (!theme || theme.mode !== 'light') return null
  return {
    ...componentSpec(),
    title: `${theme.label} · 浅色组件全景`,
    subtitle: 'LIGHT COMPONENT SUITE',
    theme: id,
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
  const headerCards = TITLE_BAR_STYLES.map(style => `<a class="card" href="header-${esc(style)}.html">
    <span class="kicker">标题栏风格</span><strong>${esc(style)}</strong><code>header.style</code></a>`).join('')
  const recipeCards = Object.keys(RECIPE_PREVIEWS).map(id => `<a class="card" href="recipe-${esc(id)}.html">
    <span class="kicker">Hero-first 配方</span><strong>${esc(id)}</strong><code>layout: auto</code></a>`).join('')
  const stylePackCards = STYLE_PACK_IDS.map(id => `<a class="card" href="style-pack-${esc(id)}.html">
    <span class="kicker">StylePack · ${esc(STYLE_PACKS[id].label)}</span><strong>${esc(id)}</strong><code>${esc(STYLE_PACKS[id].description)}</code></a>`).join('')
  const scenePackCards = SCENE_PACK_IDS.map(id => `<div class="card">
    <span class="kicker">ScenePack</span><strong>${esc(SCENE_PACKS[id].label)}</strong><code>${esc(id)} · ${esc(SCENE_PACKS[id].recipes.join(' / '))}</code></div>`).join('')
  const lightIds = THEME_IDS.filter(id => THEMES[id].mode === 'light')
  const lightCards = lightIds.map(id => `<a class="card" href="light-suite-${esc(id)}.html">
    <span class="kicker">浅色全套组件</span><strong>${esc(THEMES[id].label)}</strong><code>${esc(id)}</code></a>`).join('')
  const featureCards = `<a class="card wide" href="map-skins.html"><span class="kicker">MAP SKIN</span><strong>${MAP_SKINS.length} 种地图皮肤同屏</strong><span class="kicker">${MAP_SKINS.join(' / ')}</span></a>
    <a class="card wide" href="atoms.html"><span class="kicker">VISUAL ATOMS</span><strong>视觉原子与图标体系</strong><span class="kicker">badge / pill / statusDot / iconPlate / 行业图标包</span></a>
    <a class="card wide" href="multi-page-shell.html"><span class="kicker">MULTI-PAGE SHELL</span><strong>多页 Shell · 左侧导航 + 底部口径栏</strong><span class="kicker">固定外框 / 逐页面包屑 / 独立布局</span></a>
    ${lightCards}`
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
<h2>地图皮肤 / 视觉原子</h2>
<div class="grid">${featureCards}</div>
<h2>标题栏风格包</h2>
<div class="grid">${headerCards}</div>
<h2>StylePack 风格包</h2>
<div class="grid">${stylePackCards}</div>
<h2>ScenePack 场景包</h2>
<div class="grid">${scenePackCards}</div>
<h2>Hero-first 布局配方</h2>
<div class="grid">${recipeCards}</div>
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
  write('map-skins.html', renderHtml(mapSkinsSpec()).html)
  write('atoms.html', atomsHtml())
  write('multi-page-shell.html', renderHtml(shellPageSpec()).html)
  for (const id of THEME_IDS.filter(themeId => THEMES[themeId].mode === 'light')) {
    write(`light-suite-${id}.html`, renderHtml(lightSuiteSpec(id)).html)
  }
  for (const style of TITLE_BAR_STYLES) {
    write(`header-${style}.html`, renderHtml(headerStyleSpec(style)).html)
  }
  for (const id of STYLE_PACK_IDS) {
    write(`style-pack-${id}.html`, renderHtml(stylePackSpec(id)).html)
  }
  for (const id of Object.keys(RECIPE_PREVIEWS)) {
    write(`recipe-${id}.html`, renderHtml(recipeSpec(id)).html)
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
