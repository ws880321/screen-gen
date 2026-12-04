import { numberItem } from '../collect-shared.mjs'
import { int } from '../demo-shared.mjs'
import { esc, panel } from './shared.mjs'

const FLOW_TONES = {
  done: 'ok', success: 'ok', ok: 'ok', online: 'ok', normal: 'ok',
  active: 'active', running: 'active', processing: 'active', current: 'active',
  pending: 'pending', waiting: 'pending', idle: 'pending', queued: 'pending',
  warning: 'warn', warn: 'warn',
  error: 'bad', failed: 'bad', fail: 'bad', offline: 'bad',
}

const FLOW_LABELS = {
  done: '完成', success: '成功', ok: '正常', online: '在线', normal: '正常',
  active: '进行中', running: '运行中', processing: '处理中', current: '当前',
  pending: '待处理', waiting: '等待', idle: '未开始', queued: '排队中',
  warning: '告警', warn: '告警',
  error: '失败', failed: '失败', fail: '失败', offline: '离线',
}

function toneOf(status) {
  return FLOW_TONES[status] || 'pending'
}

function labelOf(status) {
  return FLOW_LABELS[status] || status || ''
}

function formatValue(item) {
  const value = item.value
  if (value === undefined || value === null || value === '') return ''
  const unit = item.unit ? String(item.unit) : ''
  if (typeof value === 'number' && Number.isFinite(value)) {
    return `${value.toLocaleString('en-US')}${unit}`
  }
  return `${esc(value)}${esc(unit)}`
}

function visibleCount(node, rect) {
  const direction = node.direction === 'vertical' ? 'vertical' : 'horizontal'
  if (direction === 'vertical') {
    return Math.max(1, Math.floor((rect.h - 54 + 22) / 64))
  }
  return Math.max(1, Math.floor((rect.w - 20 + 26) / 134))
}

function Flow(node, rect, ctx) {
  const direction = node.direction === 'vertical' ? 'vertical' : 'horizontal'
  const limit = visibleCount(node, rect)
  const items = (node.items || []).slice(0, limit)
  const cards = items.map((item, i) => {
    const status = item.status || ''
    const tone = toneOf(status)
    const active = tone === 'active' ? ' is-active' : ''
    const value = formatValue(item)
    const meta = value || labelOf(status)
    const hint = [item.detail, labelOf(status)].filter(Boolean).join(' · ')
    return `<div class="flow-node s-${esc(tone)}${active}"${hint ? ` title="${esc(hint)}"` : ''}>`
      + `<span class="flow-idx">${String(i + 1).padStart(2, '0')}</span>`
      + '<span class="flow-text">'
      + `<span class="flow-name">${esc(item.name ?? '')}</span>`
      + (meta ? `<span class="flow-meta">${meta}</span>` : '')
      + '</span>'
      + '</div>'
  }).join('')
  const body = `<div class="flow is-${direction}">${cards}</div>`
  return panel(node, rect, body, ctx, { className: `w-flow is-${direction}` })
}

export default {
  type: 'flow',
  minSize: [300, 120],
  needsTitle: true,
  dataWidget: true,
  render: Flow,
  hasData: node => Array.isArray(node.items) && node.items.length > 0,
  capacity(node, rect) {
    return { visible: visibleCount(node, rect), scrolls: false }
  },
  demo(w, rand) {
    if (!w.items?.length) {
      w.items = [
        { name: '采集接入', status: 'done', value: int(rand, 900, 1200), unit: '单' },
        { name: '清洗校验', status: 'done', value: int(rand, 760, 980), unit: '单' },
        { name: '分析建模', status: 'active', value: int(rand, 420, 760), unit: '单' },
        { name: '结果下发', status: 'pending', value: int(rand, 200, 420), unit: '单' },
        { name: '归档入库', status: 'pending' },
      ]
    }
  },
  validate(node, label, { err, warn, info }) {
    if (node.direction !== undefined && !['horizontal', 'vertical'].includes(node.direction)) {
      err(`${label}: direction 只能是 horizontal / vertical，当前 ${JSON.stringify(node.direction)}`)
    }
    if (!Array.isArray(node.items) || !node.items.length) {
      info(`${label}: 未提供 items，将使用内置演示数据`)
      return
    }
    node.items.forEach((item, i) => {
      if (!item || typeof item !== 'object') {
        err(`${label}: items[${i}] 必须是对象`)
        return
      }
      if (!item.name) warn(`${label}: items[${i}] 缺少 name，流程节点会显示为空`)
      if (item.value !== undefined && item.value !== null && item.value !== ''
        && typeof item.value !== 'number' && typeof item.value !== 'string') {
        warn(`${label}: items[${i}].value 应为数字或文本`)
      }
      if (item.status !== undefined && !FLOW_TONES[item.status]) {
        warn(`${label}: items[${i}].status "${item.status}" 不是已知状态，将按待处理显示`)
      }
    })
  },
  numbers(node, id) {
    const out = []
    for (const it of node.items || []) {
      const item = numberItem(id, `items[${it.name || ''}]`, it.value)
      if (item) out.push(item)
    }
    return out
  },
}
