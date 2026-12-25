import { numberItem } from '../collect-shared.mjs'
import { int, pick } from '../demo-shared.mjs'
import { parseNumber } from '../numbers.mjs'
import { attr, esc, panel } from './shared.mjs'

const WEEKDAYS_MON = ['一', '二', '三', '四', '五', '六', '日']
const WEEKDAYS_SUN = ['日', '一', '二', '三', '四', '五', '六']
const PALETTES = { accent: 'var(--accent)', ok: 'var(--ok)', warn: 'var(--warn)', bad: 'var(--bad)' }
const DATE_RE = /^(\d{4})-(\d{1,2})-(\d{1,2})$/

function parseDate(text) {
  const match = String(text ?? '').trim().match(DATE_RE)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  const check = new Date(Date.UTC(year, month - 1, day))
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null
  return { year, month, day, key: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` }
}

function resolveMonth(node, items) {
  const explicitYear = Number.isFinite(Number(node.year)) ? Number(node.year) : null
  const explicitMonth = Number.isFinite(Number(node.month)) ? Number(node.month) : null
  if (explicitYear && explicitMonth) return { year: explicitYear, month: explicitMonth }
  let latest = null
  for (const item of items) {
    const parsed = parseDate(item?.date)
    if (!parsed) continue
    if (!latest || parsed.key > latest.key) latest = parsed
  }
  if (latest) {
    return { year: explicitYear ?? latest.year, month: explicitMonth ?? latest.month }
  }
  return { year: explicitYear ?? 2026, month: explicitMonth ?? 1 }
}

function valueMapForMonth(node, items, year, month) {
  const map = new Map()
  for (const item of items) {
    const parsed = parseDate(item?.date)
    if (!parsed || parsed.year !== year || parsed.month !== month) continue
    const value = parseNumber(item?.value)
    if (value == null) continue
    map.set(parsed.day, { raw: item?.value, value, label: item?.label })
  }
  return map
}

function Calendar(node, rect, ctx) {
  const items = Array.isArray(node.items) ? node.items : []
  const { year, month } = resolveMonth(node, items)
  const values = valueMapForMonth(node, items, year, month)
  const maxExplicit = Number(node.max)
  let max = Number.isFinite(maxExplicit) && maxExplicit > 0 ? maxExplicit : 0
  let sum = 0
  let peak = null
  for (const [day, entry] of values) {
    sum += entry.value
    if (!peak || entry.value > peak.value) peak = { day, value: entry.value }
    if (entry.value > max) max = entry.value
  }
  if (!(max > 0)) max = 1
  const unit = node.unit ? String(node.unit) : ''
  const palette = PALETTES[node.palette] || PALETTES.accent
  const weekStart = node.weekStart === 'sun' ? 'sun' : 'mon'
  const dows = weekStart === 'mon' ? WEEKDAYS_MON : WEEKDAYS_SUN
  const first = new Date(Date.UTC(year, month - 1, 1))
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const startDow = weekStart === 'mon' ? (first.getUTCDay() + 6) % 7 : first.getUTCDay()
  const cells = []
  for (let i = 0; i < startDow; i += 1) cells.push('<span class="cal-cell is-empty" aria-hidden="true"></span>')
  const showValues = rect.w >= 360 && rect.h >= 240
  for (let day = 1; day <= daysInMonth; day += 1) {
    const entry = values.get(day)
    const dateText = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    if (!entry) {
      cells.push(`<span class="cal-cell" title="${attr(dateText)}"><span class="cal-d">${day}</span></span>`)
      continue
    }
    const ratio = Math.max(0, Math.min(1, entry.value / max))
    const level = ratio <= 0.25 ? 1 : ratio <= 0.5 ? 2 : ratio <= 0.75 ? 3 : 4
    const tip = `${dateText} · ${entry.raw ?? entry.value}${unit}${entry.label ? ` · ${entry.label}` : ''}`
    cells.push(`<span class="cal-cell is-on cal-l${level}" title="${attr(tip)}" data-date="${attr(dateText)}" data-value="${attr(entry.raw ?? entry.value)}"${ratio >= 1 ? ' data-peak="1"' : ''}><span class="cal-d">${day}</span>${showValues ? `<span class="cal-v">${esc(entry.raw ?? entry.value)}</span>` : ''}</span>`)
  }
  while (cells.length % 7 !== 0) cells.push('<span class="cal-cell is-empty" aria-hidden="true"></span>')
  const monthLabel = `${year} 年 ${month} 月`
  const summary = values.size
    ? `合计 ${Number(sum.toFixed(2))}${unit}${peak ? ` · 峰值 ${peak.value}${unit}（${month}/${peak.day}）` : ''}`
    : '本月暂无数据'
  const body = `<div class="cal" style="--cal-tone:${palette}">`
    + `<div class="cal-head"><b class="cal-month">${monthLabel}</b><span class="cal-summary" title="${attr(summary)}">${esc(summary)}</span></div>`
    + `<div class="cal-grid" role="grid" aria-label="${attr(`${monthLabel}日历热力`)}">`
    + dows.map(d => `<span class="cal-dow" role="columnheader">${d}</span>`).join('')
    + cells.join('')
    + '</div></div>'
  return panel(node, rect, body, ctx, { className: 'w-calendar' })
}

export default {
  type: 'calendar',
  minSize: [280, 200],
  needsTitle: true,
  dataWidget: true,
  render: Calendar,
  hasData: node => Array.isArray(node.items) && node.items.length > 0,
  demo(w, rand) {
    if (Array.isArray(w.items) && w.items.length) return
    const year = Number.isFinite(Number(w.year)) ? Number(w.year) : 2026
    const month = Number.isFinite(Number(w.month)) ? Number(w.month) : 12
    const days = new Date(Date.UTC(year, month, 0)).getUTCDate()
    w.items = Array.from({ length: days }, (_, i) => {
      const day = i + 1
      const weekend = [0, 6].includes(new Date(Date.UTC(year, month - 1, day)).getUTCDay())
      return {
        date: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
        value: int(rand, weekend ? 20 : 40, weekend ? 60 : 160),
        label: pick(rand, ['平稳', '偏高', '高峰', '回落']),
      }
    })
  },
  validate(node, label, { err, warn }) {
    if (node.year !== undefined && (!Number.isInteger(node.year) || node.year < 2000 || node.year > 2100)) {
      err(`${label}: year 必须是 2000–2100 的整数`)
    }
    if (node.month !== undefined && (!Number.isInteger(node.month) || node.month < 1 || node.month > 12)) {
      err(`${label}: month 必须是 1–12 的整数`)
    }
    if (node.max !== undefined && (!Number.isFinite(Number(node.max)) || Number(node.max) <= 0)) {
      err(`${label}: max 必须是 > 0 的数字`)
    }
    if (node.weekStart !== undefined && !['mon', 'sun'].includes(node.weekStart)) {
      err(`${label}: weekStart 只能是 mon / sun`)
    }
    if (node.palette !== undefined && !Object.prototype.hasOwnProperty.call(PALETTES, node.palette)) {
      warn(`${label}: palette 只能是 accent / ok / warn / bad，当前回退到 accent`)
    }
    if (!Array.isArray(node.items)) {
      if (node.items !== undefined) err(`${label}: items 必须是数组`)
      return
    }
    if (node.items.length > 400) warn(`${label}: items 超过 400 条，只统计所选月份内的日期`)
    node.items.slice(0, 400).forEach((item, index) => {
      if (!item || typeof item !== 'object') { err(`${label}: items[${index}] 必须是对象`); return }
      if (!parseDate(item.date)) err(`${label}: items[${index}].date 必须是 YYYY-MM-DD`)
      if (item.value !== undefined && item.value !== null && parseNumber(item.value) == null) {
        err(`${label}: items[${index}].value 必须是数字或可解析数字`)
      }
    })
  },
  numbers(node, id) {
    const out = []
    for (const [index, item] of (node.items || []).slice(0, 400).entries()) {
      const entry = numberItem(id, `items[${index}]`, item?.value)
      if (entry) out.push(entry)
    }
    return out
  },
}
