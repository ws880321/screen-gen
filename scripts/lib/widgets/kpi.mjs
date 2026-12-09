import { buildSparklineOption } from '../chart.mjs'
import { checkNumericList } from '../checks-shared.mjs'
import { numberItem, walkNumbers } from '../collect-shared.mjs'
import { int, seriesValues } from '../demo-shared.mjs'
import { isBlank, isNumericLike } from '../numbers.mjs'
import { attr, esc, panel } from './shared.mjs'

function Kpi(node, rect, ctx) {
  const empty = isBlank(node.value)
  // 数字最多保留两位小数，避免 derive 累加产生 1285.999999999999 这类浮点尾巴；
  // 字符串视为用户预格式化好的值（如 "1.2万"），不再转数字
  const value = Number.isFinite(node.value)
    ? Math.round(node.value * 100) / 100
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
  const hasDelta = !empty && Number.isFinite(node.delta)
  let deltaHtml = ''
  if (empty) {
    // 单值缺失：主值显示 --，副行解释原因（emptyHint / emptyText），不再显示演示涨跌
    const reason = node.emptyHint || node.emptyText || '暂无数据'
    deltaHtml = `<div class="kpi-meta"><span class="kpi-delta-label kpi-empty">${esc(reason)}</span></div>`
  }
  else if (hasDelta) {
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

  const spark = !empty && Array.isArray(node.spark) && node.spark.length > 1 && rect.h >= 112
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

/** 演示值遵守常见单位/语义，避免出现 954%、419 km/h 这类明显失真。 */
function demoValue(node, rand) {
  const title = String(node.title || '')
  const unit = String(node.unit || '')
  if (/%|‰/.test(unit) || /率|占比|比例|达标|完成度/.test(title)) {
    return Number((35 + rand() * 63).toFixed(1))
  }
  if (/指数/.test(title)) return Number((3 + rand() * 6).toFixed(2))
  if (/车速|速度/.test(title) || /km\/h|公里\/小时/.test(unit)) return Math.round(20 + rand() * 65)
  if (/温度/.test(title)) return Math.round(8 + rand() * 24)
  if (/周转|频次/.test(title)) return Number((2 + rand() * 10).toFixed(1))
  if (/时长|耗时|响应|候诊|停留/.test(title) || /分钟|小时/.test(unit)) return Math.round(5 + rand() * 55)
  if (/事故|故障|高危|异常|告警|攻击|事件/.test(title) || /^[起条次]$/.test(unit)) return int(rand, 5, 80)
  if (/量|额|收入|用户|客流|产量|用电|负荷|人数/.test(title)) return int(rand, 80, 980)
  return int(rand, 60, 980)
}

export default {
  type: 'kpi',
  minSize: [150, 100],
  needsTitle: false,
  dataWidget: true,
  render: Kpi,
  // 显式 null 也算「有数据」：渲染 --，而不是整卡换成空态占位
  hasData: node => node.value !== undefined && !(typeof node.value === 'string' && node.value.trim() === ''),
  demo(w, rand) {
    // 只补空值：显式 null 表示「本期无数据」，保留 --；"1.2万" 等写法是用户数据
    if (isBlank(w.value) && w.value !== null) w.value = demoValue(w, rand)
    if (!w.unit) w.unit = '项'
    // hint 是用户显式写的副标题；补 delta 会让它被 ▲10.9% 顶掉
    if (!Number.isFinite(w.delta) && !w.hint) w.delta = Number((int(rand, -180, 220) / 10).toFixed(1))
    if (!w.spark) {
      const base = Number(w.value)
      if (Number.isFinite(base) && base > 0) {
        w.spark = Array.from({ length: 12 }, () => Math.round(base * (0.82 + rand() * 0.36) * 10) / 10)
      }
      else w.spark = seriesValues(rand, 12, 10, 100)
    }
  },
  validate(node, label, { err, warn, info }) {
    if (node.value === null) info(`${label}: value 为 null，将显示 -- 与 emptyHint`)
    else if (isBlank(node.value)) info(`${label}: 未提供 value，将使用演示数据`)
    else if (typeof node.value !== 'number' && typeof node.value !== 'string') {
      err(`${label}: value 必须是数字或字符串`)
    }
    else if (typeof node.value === 'string' && !isNumericLike(node.value)) {
      warn(`${label}: value "${node.value}" 不是可解析的数值，审计将无法核对`)
    }
    const numeric = typeof node.value === 'number' ? node.value : Number(node.value)
    // 同比/增速本身可以是负值；只有占比类百分比才要求 0–100
    const changeMetric = /同比|增速|增长|变化|波动|差/.test(String(node.title || ''))
    if (node.unit === '%' && Number.isFinite(numeric) && (numeric > 100 || (numeric < 0 && !changeMetric))) {
      warn(`${label}: 百分比 value ${node.value} 超出 0–100，请确认单位或口径`)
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
