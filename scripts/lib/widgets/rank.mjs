import { numberItem } from '../collect-shared.mjs'
import { ZONES, int } from '../demo-shared.mjs'
import { normalizeProvince } from '../map-names.mjs'
import { isNumericLike } from '../numbers.mjs'
import { esc, panel } from './shared.mjs'

/** 当前状态下真正能下钻的名字集合：轴自己的选项 + 子轴选项 */
function drillTargets(ctx, axisName) {
  const axis = ctx.axisByName?.get(axisName)
  if (!axis) return null
  const names = new Set()
  const add = list => {
    for (const option of list || []) {
      const value = String(option.value)
      names.add(value)
      names.add(normalizeProvince(value))
    }
  }
  add(axis.options)
  add(ctx.childDrillOf?.(axisName)?.options)
  return names
}

function canDrillTo(targets, name) {
  if (!targets) return false
  const raw = String(name ?? '')
  const short = raw.replace(/(壮族自治区|回族自治区|维吾尔自治区|特别行政区|自治区|自治州|地区|盟|省|市)$/, '')
  return targets.has(raw) || targets.has(normalizeProvince(raw)) || targets.has(short)
}

function Rank(node, rect, ctx) {
  const items = (node.items || []).slice(0, Math.max(1, Math.floor((rect.h - 50) / 34)))
  const max = Number.isFinite(node.max) ? node.max : Math.max(...items.map(i => Number(i.value) || 0), 1)
  const targets = node.drill ? drillTargets(ctx, node.drill) : null
  const rows = items.map((item, i) => {
    const pct = Math.max(2, Math.min(100, ((Number(item.value) || 0) / max) * 100))
    // 省图里没有 city 轴时，排行条目是地市名：点不动就不该显示成可点击
    const drill = node.drill && canDrillTo(targets, item.name)
      ? ` data-drill-axis="${esc(node.drill)}" data-drill-value="${esc(item.name)}" tabindex="0" role="button" aria-label="下钻到 ${esc(item.name)}"`
      : ''
    return `<div class="rank-row"${drill}>`
      + `<span class="rank-no${i < 3 ? ' top' : ''}">${i + 1}</span>`
      // 名称列窄时会省略号截断，title 让悬停仍能看到全名
      + `<span class="rank-name" title="${esc(item.name)}">${esc(item.name)}</span>`
      + `<span class="rank-bar"><i style="width:${pct.toFixed(1)}%;animation-delay:${i * 60}ms"></i></span>`
      + `<span class="rank-val">${esc(item.value)}</span>`
      + '</div>'
  }).join('')
  return panel(node, rect, `<div class="rank">${rows}</div>`, ctx, { className: 'w-rank' })
}

export default {
  type: 'rank',
  minSize: [260, 180],
  needsTitle: true,
  dataWidget: true,
  render: Rank,
  hasData: node => Array.isArray(node.items) && node.items.length > 0,
  capacity: (node, rect) => ({ visible: Math.max(1, Math.floor((rect.h - 50) / 34)), scrolls: false }),
  demo(w, rand) {
    if (!w.items?.length) {
      w.items = ZONES.map(name => ({ name, value: int(rand, 20, 100) }))
    }
  },
  validate(node, label, { err, info }) {
    if (node.items && !Array.isArray(node.items)) err(`${label}: items 必须是数组`)
    if (!node.items?.length) info(`${label}: 未提供 items，将使用演示数据`)
    else {
      node.items.forEach((item, i) => {
        if (item && item.value !== undefined && !isNumericLike(item.value)) {
          err(`${label}: items[${i}].value 必须是数字（当前 ${JSON.stringify(item.value)}）`)
        }
      })
    }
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
