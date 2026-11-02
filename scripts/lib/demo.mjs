/**
 * 演示数据兜底。
 *
 * 模型只写结构和标题也能立刻看到成品；真实数据通过 --data 覆盖。
 * 同一份 spec 的数据是确定性的（按组件 id 播种），重复渲染结果一致。
 */

import { flattenWidgets } from './layout.mjs'
import { isBlank } from './numbers.mjs'

const MONTHS = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月']

const PROVINCES = [
  '广东', '江苏', '浙江', '山东', '河南', '四川', '湖北', '湖南', '福建', '安徽', '河北', '陕西',
]

const ZONES = ['华东', '华南', '华北', '华中', '西南', '西北', '东北', '海外']

const SYSTEMS = ['订单中心', '支付网关', '用户服务', '库存服务', '消息队列', '数据同步', '报表服务', '搜索服务']

function rng(seed) {
  let s = 2166136261
  for (const ch of String(seed)) s = Math.imul(s ^ ch.charCodeAt(0), 16777619) >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

const pick = (rand, list) => list[Math.floor(rand() * list.length)]
const int = (rand, min, max) => Math.floor(min + rand() * (max - min + 1))
const fixed = (n, digits = 1) => Number(n.toFixed(digits))

function seriesValues(rand, count, min = 20, max = 100) {
  let v = int(rand, min, max)
  return Array.from({ length: count }, () => {
    v = Math.max(min, Math.min(max, v + int(rand, -12, 12)))
    return v
  })
}

/** 给缺失数据的组件补演示数据；已有字段一律不覆盖 */
export function fillDemo(spec, { disabled = false } = {}) {
  if (disabled) return spec
  const clone = JSON.parse(JSON.stringify(spec))
  for (const w of flattenWidgets(clone.layout)) {
    if (!w || typeof w !== 'object') continue
    const rand = rng(`${w.id || ''}:${w.type || ''}:${w.title || ''}`)
    fillWidget(w, rand)
  }
  return clone
}

function fillWidget(w, rand) {
  switch (w.type) {
    case 'kpi': {
      // 只补空值：任何非空写法（包括 "1.2万"）都是用户数据，不能覆盖
      if (isBlank(w.value)) w.value = int(rand, 60, 980)
      if (!w.unit) w.unit = '项'
      if (!Number.isFinite(w.delta)) w.delta = fixed(int(rand, -180, 220) / 10, 1)
      if (!w.spark) w.spark = seriesValues(rand, 12, 10, 100)
      return
    }
    case 'chart': {
      const kind = w.kind || 'line'
      switch (kind) {
        case 'pie':
        case 'donut':
          if (!w.items?.length) {
            w.items = ZONES.slice(0, 5).map(name => ({ name, value: int(rand, 10, 100) }))
          }
          return
        case 'funnel':
          if (!w.items?.length) {
            w.items = ['曝光', '点击', '访问', '加购', '成交'].map((name, i) => ({
              name,
              value: 1000 - i * 160 + int(rand, -40, 40),
            }))
          }
          return
        case 'radar':
          if (!w.indicators?.length) {
            w.indicators = ['性能', '可用性', '安全', '成本', '体验'].map(name => ({ name, max: 100 }))
          }
          if (!w.series?.length) {
            w.series = [{ name: '本期', data: seriesValues(rand, 5, 40, 98) }]
          }
          return
        case 'gauge':
          if (isBlank(w.value)) w.value = int(rand, 45, 95)
          if (!Number.isFinite(w.max)) w.max = 100
          if (!w.unit) w.unit = '%'
          return
        case 'scatter': {
          if (!w.series?.length) {
            w.series = [{
              name: '样本',
              data: Array.from({ length: 26 }, () => [int(rand, 10, 100), int(rand, 10, 100)]),
            }]
          }
          return
        }
        case 'horizontalBar': {
          if (!w.categories?.length) w.categories = ZONES.slice(0, 6)
          if (!w.series?.length) {
            w.series = [{ name: '数量', data: seriesValues(rand, w.categories.length, 10, 100) }]
          }
          return
        }
        default: {
          if (!w.categories?.length) w.categories = MONTHS
          if (!w.series?.length) {
            w.series = [
              { name: '本期', data: seriesValues(rand, w.categories.length, 20, 100) },
              { name: '上期', data: seriesValues(rand, w.categories.length, 15, 85) },
            ]
          }
          return
        }
      }
    }
    case 'map':
      if (!w.regions?.length) {
        w.regions = PROVINCES.map(name => ({ name, value: int(rand, 10, 100) }))
      }
      return
    case 'rank':
      if (!w.items?.length) {
        w.items = ZONES.map(name => ({ name, value: int(rand, 20, 100) }))
      }
      return
    case 'table':
      if (!w.columns?.length) {
        w.columns = [
          { key: 'name', label: '名称' },
          { key: 'value', label: '数值', align: 'right' },
          { key: 'status', label: '状态' },
          { key: 'time', label: '更新时间' },
        ]
      }
      if (!w.rows?.length) {
        const statuses = ['正常', '告警', '离线', '维护中']
        w.rows = Array.from({ length: 8 }, (_, i) => ({
          name: `${pick(rand, SYSTEMS)}-${String(i + 1).padStart(2, '0')}`,
          value: int(rand, 10, 999),
          status: pick(rand, statuses),
          time: `09:${String(int(rand, 0, 59)).padStart(2, '0')}`,
        }))
      }
      return
    case 'progress':
      if (!w.items?.length) {
        w.items = [
          { name: 'CPU 使用率', value: int(rand, 30, 90), max: 100, unit: '%' },
          { name: '内存使用率', value: int(rand, 30, 90), max: 100, unit: '%' },
          { name: '带宽占用', value: int(rand, 20, 80), max: 100, unit: '%' },
          { name: '磁盘使用率', value: int(rand, 20, 80), max: 100, unit: '%' },
        ]
      }
      return
    case 'timeline':
      if (!w.items?.length) {
        const states = ['done', 'done', 'active', 'pending', 'pending']
        w.items = ['任务下发', '参数校验', '执行中', '等待复核', '结果归档'].map((text, i) => ({
          time: `09:${String(10 + i * 7).padStart(2, '0')}`,
          text,
          status: states[i],
        }))
      }
      return
    case 'status':
      if (!w.items?.length) {
        const states = ['online', 'running', 'warning', 'offline', 'online', 'warning']
        w.items = SYSTEMS.slice(0, 6).map((name, i) => ({
          name,
          status: states[i],
          detail: states[i] === 'offline' ? '无响应' : `负载 ${int(rand, 20, 90)}%`,
        }))
      }
      return
    case 'list':
      if (!w.items?.length) {
        const levels = ['critical', 'major', 'minor', 'info']
        const texts = [
          '数据库连接数超过阈值',
          '接口 P99 延迟升高',
          '磁盘使用率达到 82%',
          '节点心跳恢复',
          '任务队列积压 1200 条',
          '证书将在 7 天后过期',
        ]
        w.items = texts.map((text, i) => ({
          level: levels[i % levels.length],
          time: `09:${String(int(rand, 0, 59)).padStart(2, '0')}:${String(int(rand, 0, 59)).padStart(2, '0')}`,
          text,
        }))
      }
      return
    case 'text':
      if (!w.content) w.content = w.title || '数据可视化'
      return
    default:
      return
  }
}
