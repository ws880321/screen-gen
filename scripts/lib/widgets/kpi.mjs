import { buildSparklineOption } from '../chart.mjs'
import { checkNumericList } from '../checks-shared.mjs'
import { numberItem, walkNumbers } from '../collect-shared.mjs'
import { int, seriesValues } from '../demo-shared.mjs'
import { isBlank, isNumericLike } from '../numbers.mjs'
import { attr, esc, nonEmpty, panel } from './shared.mjs'

function Kpi(node, rect, ctx) {
  // number 原样显示；字符串视为用户预格式化好的值（如 "1.2万"），不再转数字
  const value = Number.isFinite(node.value)
    ? node.value
    : (typeof node.value === 'string' && node.value.trim() ? node.value : '--')
  // 数字滚动只动中间的数值部分，前后缀（"约"/"万"/"%"）保持原样；
  // 带千分位的字符串交给静态展示，避免动画期间格式跳变
  const text = String(value)
  const countUp = node.countUp !== false && ctx.motion?.countUp !== false
  const parts = countUp && !text.includes(',') ? text.match(/^([^\d-]*)(-?\d+(?:\.\d+)?)([\s\S]*)$/) : null
  const number = parts ? Number(parts[2]) : null
  const valueHtml = parts && Number.isFinite(number)
    ? `<b data-countup="${attr(parts[2])}" data-decimals="${parts[2].includes('.') ? parts[2].split('.')[1].length : 0}"`
      + ` data-prefix="${attr(parts[1])}" data-suffix="${attr(parts[3])}">${esc(value)}</b>`
    : `<b>${esc(value)}</b>`
  const unit = node.unit ? `<span class="kpi-unit">${esc(node.unit)}</span>` : ''
  const hasDelta = Number.isFinite(node.delta)
  let deltaHtml = ''
  if (hasDelta) {
    const up = node.delta >= 0
    const good = node.deltaTone === 'good'
      ? true
      : node.deltaTone === 'bad'
        ? false
        : node.deltaTone === 'neutral'
          ? null
          : node.deltaGood === false ? !up : up
    const toneClass = good === null ? 'neutral' : good ? 'is-good' : 'is-bad'
    const label = node.deltaLabel ? `<span class="kpi-delta-label">${esc(node.deltaLabel)}</span>` : ''
    deltaHtml = `<div class="kpi-meta"><span class="kpi-delta ${toneClass}">${up ? '▲' : '▼'} ${Math.abs(node.delta)}${esc(node.deltaUnit || '%')}</span>${label}</div>`
  }
  else if (node.hint) {
    deltaHtml = `<div class="kpi-meta"><span class="kpi-delta-label">${esc(node.hint)}</span></div>`
  }

  const spark = Array.isArray(node.spark) && node.spark.length > 1 && rect.h >= 140
  let sparkHtml = ''
  if (spark) {
    const el = `spark-${node.id}`
    sparkHtml = `<div class="kpi-spark" id="${attr(el)}"></div>`
    ctx.charts.push({
      el,
      option: buildSparklineOption(node.spark, ctx.theme, node.color || ctx.theme.accent),
    })
  }

  const tone = node.tone === 'danger' || node.tone === 'warning' || node.tone === 'success'
    ? ` tone-${node.tone}`
    : ''
  // 手写版的 KPI 是「卡内标签置顶」，不占面板标题栏；编号与四角标也一并省掉
  const label = node.title ? `<div class="kpi-label">${esc(node.title)}</div>` : ''
  const body = `<div class="kpi${tone}${spark ? ' has-spark' : ''}${rect.h < 140 ? ' compact' : ''}">`
    + label
    + `<div class="kpi-value">${valueHtml}${unit}</div>`
    + deltaHtml
    + sparkHtml
    + '</div>'
  return panel(node, rect, body, ctx, { className: 'w-kpi', title: false })
}

export default {
  type: 'kpi',
  aliases: ['stat'],
  minSize: [150, 100],
  needsTitle: false,
  dataWidget: true,
  render: Kpi,
  hasData: node => nonEmpty(node.value),
  demo(w, rand) {
    // 只补空值：任何非空写法（包括 "1.2万"）都是用户数据，不能覆盖
    if (isBlank(w.value)) w.value = int(rand, 60, 980)
    if (!w.unit) w.unit = '项'
    // hint 是用户显式写的副标题；补 delta 会让它被 ▲10.9% 顶掉
    if (!Number.isFinite(w.delta) && !w.hint) w.delta = Number((int(rand, -180, 220) / 10).toFixed(1))
    if (!w.spark) w.spark = seriesValues(rand, 12, 10, 100)
  },
  validate(node, label, { err, warn, info }) {
    if (isBlank(node.value)) info(`${label}: 未提供 value，将使用演示数据`)
    else if (typeof node.value !== 'number' && typeof node.value !== 'string') {
      err(`${label}: value 必须是数字或字符串`)
    }
    else if (typeof node.value === 'string' && !isNumericLike(node.value)) {
      warn(`${label}: value "${node.value}" 不是可解析的数值，审计将无法核对`)
    }
    if (node.spark !== undefined) {
      if (!Array.isArray(node.spark)) err(`${label}: spark 必须是数组`)
      else checkNumericList(node.spark, label, 'spark', err, warn)
    }
  },
  numbers(node, id) {
    const out = []
    const value = numberItem(id, 'value', node.value)
    if (value) out.push(value)
    const delta = numberItem(id, 'delta', node.delta, 'derived')
    if (delta) out.push(delta)
    walkNumbers(id, 'spark', node.spark, 'derived', out)
    return out
  },
}
