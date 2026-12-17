/**
 * 组件片段库（v8 Phase 3）：给二次修改提供可直接插入的最小合法组件片段。
 * id 缺省会在 add-widget 时自动分配唯一 id，不会被片段覆盖已有 id。
 */

export const WIDGET_SNIPPETS = {
  'kpi-basic': {
    type: 'kpi', title: '关键指标', value: 1286, unit: '个', delta: 6.4, deltaLabel: '较昨日',
  },
  'kpi-alert': {
    type: 'kpi', title: '异常告警', value: 12, unit: '条', delta: -8.1, deltaGood: true, deltaLabel: '较昨日',
  },
  'chart-trend': {
    type: 'chart', title: '趋势', kind: 'line',
    categories: ['1月', '2月', '3月', '4月', '5月', '6月'],
    series: [{ name: '数值', data: [32, 45, 38, 56, 62, 72] }],
  },
  'chart-bar': {
    type: 'chart', title: '分类对比', kind: 'bar',
    categories: ['华南', '华东', '华北', '西南'],
    series: [{ name: '完成量', data: [86, 72, 64, 48] }],
  },
  'chart-pie': {
    type: 'chart', title: '构成占比', kind: 'pie',
    items: [{ name: '一类', value: 46 }, { name: '二类', value: 32 }, { name: '三类', value: 22 }],
  },
  'rank-top5': {
    type: 'rank', title: '区域排行',
    items: [{ name: '华东', value: 96 }, { name: '华南', value: 82 }, { name: '华北', value: 68 }, { name: '西南', value: 54 }, { name: '东北', value: 41 }],
  },
  'rank-top3': {
    type: 'rank', title: 'Top3', variant: 'top3',
    items: [{ name: '华东', value: 96 }, { name: '华南', value: 82 }, { name: '华北', value: 68 }],
  },
  'metrics-2x3': {
    type: 'metrics', title: '关键指标', columns: 2,
    items: [
      { label: '今日处理', value: 128, unit: '单', delta: 4.2 },
      { label: '平均时长', value: 3.6, unit: 'h', delta: -1.2 },
      { label: '完成率', value: 96.4, unit: '%', delta: 1.1 },
      { label: '异常数', value: 5, unit: '条', delta: 2 },
    ],
  },
  'progress-bars': {
    type: 'progress', title: '完成进度',
    items: [{ name: 'CPU', value: 68, max: 100, unit: '%' }, { name: '内存', value: 74, max: 100, unit: '%' }, { name: '带宽', value: 52, max: 100, unit: '%' }],
  },
  'status-grid': {
    type: 'status', title: '节点状态', columns: 3,
    items: [
      { name: '数据网关', status: 'online', detail: '运行正常' },
      { name: '消息队列', status: 'warning', detail: '延迟升高' },
      { name: '调度服务', status: 'online', detail: '运行正常' },
    ],
  },
  'list-alerts': {
    type: 'list', title: '实时告警',
    items: [
      { level: 'major', time: '09:24', text: '接口延迟升高' },
      { level: 'minor', time: '09:18', text: '磁盘使用率 82%' },
      { level: 'info', time: '09:10', text: '巡检任务完成' },
    ],
  },
  'timeline-basic': {
    type: 'timeline', title: '时间节点',
    items: [
      { time: '09:10', text: '任务下发', status: 'done' },
      { time: '09:30', text: '执行中', status: 'active' },
      { time: '09:50', text: '待归档', status: 'pending' },
    ],
  },
  'table-basic': {
    type: 'table', title: '明细表',
    columns: [{ key: 'name', label: '对象' }, { key: 'value', label: '数值', align: 'right' }, { key: 'status', label: '状态' }],
    rows: [
      { name: '订单中心', value: 1286, status: '正常' },
      { name: '支付网关', value: 986, status: '告警' },
      { name: '用户服务', value: 742, status: '正常' },
    ],
  },
  'scene-datacenter': { type: 'scene', title: '智算中心 2.5D', preset: 'datacenter', camera: 'oblique' },
  'scene-energy': { type: 'scene', title: '综合能源站 2.5D', preset: 'energy', camera: 'iso' },
  'scene-park': { type: 'scene', title: '智慧园区 2.5D', preset: 'park', camera: 'top' },
  'scene-line': { type: 'scene', title: '智能产线 2.5D', preset: 'line', camera: 'oblique' },
  'scene-water': { type: 'scene', title: '智慧水厂 2.5D', preset: 'water', camera: 'iso' },
  'globe-basic': {
    type: 'globe', title: '全球分布',
    points: [{ name: '北京', value: [116.4, 39.9, 80] }, { name: '上海', value: [121.47, 31.23, 72] }, { name: '深圳', value: [114.06, 22.55, 66] }],
    arcs: [{ from: [116.4, 39.9], to: [121.47, 31.23], value: 1 }],
  },
  'map-china': {
    type: 'map', title: '区域分布', mapSkin: 'neon', map3d: 'extrude',
    regions: [{ name: '广东', value: 86 }, { name: '江苏', value: 72 }, { name: '浙江', value: 64 }, { name: '四川', value: 48 }],
    points: [{ name: '广州', value: 72 }],
  },
  'hero-ring': { type: 'hero', title: '中心件', variant: 'ring', label: '运行指数', value: 96.4, unit: '%' },
  'insight-basic': {
    type: 'insight', title: '核心结论',
    items: [
      { label: '结论一', text: '华东区域完成率领先，环比提升明显', value: 96, unit: '%', tone: 'ok' },
      { label: '结论二', text: '支付网关延迟升高，需重点关注', value: 12, unit: '次', tone: 'warn' },
    ],
  },
}

export const SNIPPET_NAMES = Object.keys(WIDGET_SNIPPETS)

export function getSnippet(name, overrides = {}) {
  if (!Object.prototype.hasOwnProperty.call(WIDGET_SNIPPETS, name)) {
    return { error: `未知片段 "${name}"（可用：${SNIPPET_NAMES.join(' / ')}）` }
  }
  const base = JSON.parse(JSON.stringify(WIDGET_SNIPPETS[name]))
  const merged = { ...base, ...(overrides && typeof overrides === 'object' ? overrides : {}) }
  return { widget: merged }
}

export function listSnippets() {
  return SNIPPET_NAMES.map(name => {
    const snippet = WIDGET_SNIPPETS[name]
    return { name, type: snippet.type, title: snippet.title || snippet.type }
  })
}
