import { numberItem } from '../collect-shared.mjs'
import { int, pick } from '../demo-shared.mjs'
import { parseNumber } from '../numbers.mjs'
import { attr, esc, panel } from './shared.mjs'

const TONES = new Set(['accent', 'ok', 'warn', 'bad', 'info'])
const DATE_RE = /^(\d{4})-(\d{1,2})-(\d{1,2})$/
const DAY_MS = 86_400_000
const MAX_TASKS = 30

function parseDate(text) {
  const match = String(text ?? '').trim().match(DATE_RE)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  const stamp = Date.UTC(year, month - 1, day)
  const check = new Date(stamp)
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null
  return { stamp, key: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` }
}

function formatTick(stamp, showYear) {
  const d = new Date(stamp)
  const md = `${d.getUTCMonth() + 1}/${d.getUTCDate()}`
  return showYear ? `${d.getUTCFullYear()}-${md}` : md
}

function resolveDomain(node, tasks) {
  let min = Infinity
  let max = -Infinity
  for (const task of tasks) {
    const a = parseDate(task?.start)
    const b = parseDate(task?.end)
    if (a && a.stamp < min) min = a.stamp
    if (b && b.stamp > max) max = b.stamp
  }
  const explicitStart = parseDate(node.start)
  const explicitEnd = parseDate(node.end)
  const start = explicitStart ? explicitStart.stamp : min
  const end = explicitEnd ? explicitEnd.stamp : max
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null
  return { start, end: end >= start ? end : start, span: Math.max(1, end - start) }
}

function Gantt(node, rect, ctx) {
  const rawTasks = (Array.isArray(node.tasks) ? node.tasks : []).slice(0, MAX_TASKS)
  const tasks = rawTasks
    .map((task, index) => {
      const start = parseDate(task?.start)
      const end = parseDate(task?.end)
      if (!start || !end) return null
      return {
        index,
        name: String(task.name ?? '任务'),
        start: start.stamp,
        end: Math.max(start.stamp, end.stamp),
        startKey: start.key,
        endKey: end.key,
        progress: Math.max(0, Math.min(100, Number(parseNumber(task.progress)) || 0)),
        tone: TONES.has(task.tone) ? task.tone : null,
        note: task.note ? String(task.note) : '',
      }
    })
    .filter(Boolean)
  if (node.sort !== 'none') tasks.sort((a, b) => a.start - b.start || a.end - b.end || a.index - b.index)
  const domain = resolveDomain(node, tasks)
  if (!domain) return panel(node, rect, '<div class="placeholder">暂无排期数据</div>', ctx, { className: 'w-gantt' })
  const { start, end, span } = domain
  const labelW = Math.round(Math.max(84, Math.min(200, rect.w * 0.32)))
  const tickCount = Math.max(3, Math.min(6, Math.round(rect.w / 170)))
  const showYear = new Date(start).getUTCFullYear() !== new Date(end).getUTCFullYear() || span > 180 * DAY_MS
  const ticks = Array.from({ length: tickCount }, (_, i) => {
    const stamp = Math.round(start + (span * i) / (tickCount - 1))
    return `<span class="gantt-tick" style="left:${((stamp - start) / span * 100).toFixed(2)}%">${esc(formatTick(stamp, showYear))}</span>`
  }).join('')
  const mark = parseDate(node.markDate)
  const markPct = mark ? Math.max(0, Math.min(100, ((mark.stamp - start) / span) * 100)) : null
  const rows = tasks.map((task) => {
    const left = Math.max(0, Math.min(100, ((task.start - start) / span) * 100))
    const right = Math.max(left, Math.min(100, ((task.end - start) / span) * 100))
    const width = Math.max(1.5, right - left)
    const toneClass = task.tone ? ` is-${task.tone}` : ''
    const tip = `${task.name} · ${task.startKey} → ${task.endKey}${task.progress ? ` · 完成 ${task.progress}%` : ''}${task.note ? ` · ${task.note}` : ''}`
    const progress = task.progress > 0 ? `<i style="width:${task.progress.toFixed(0)}%"></i>` : ''
    return `<div class="gantt-row" title="${attr(tip)}">`
      + `<span class="gantt-name">${esc(task.name)}</span>`
      + `<span class="gantt-track"><span class="gantt-bar${toneClass}" style="left:${left.toFixed(2)}%;width:${width.toFixed(2)}%">${progress}</span>`
      + `${markPct != null ? `<span class="gantt-mark" style="left:${markPct.toFixed(2)}%" aria-hidden="true"></span>` : ''}</span>`
      + '</div>'
  }).join('')
  const rangeText = `${new Date(start).toISOString().slice(0, 10)} ~ ${new Date(end).toISOString().slice(0, 10)}`
  const body = `<div class="gantt" style="--gantt-label:${labelW}px">`
    + `<div class="gantt-axis"><span class="gantt-range" title="${attr(rangeText)}">${esc(rangeText)}</span><span class="gantt-ticks">${ticks}</span></div>`
    + `<div class="gantt-body" role="list" aria-label="${attr(node.title ? `${node.title}甘特图` : '甘特图')}">${rows}</div>`
    + '</div>'
  return panel(node, rect, body, ctx, { className: 'w-gantt' })
}

export default {
  type: 'gantt',
  minSize: [320, 200],
  needsTitle: true,
  dataWidget: true,
  render: Gantt,
  hasData: node => Array.isArray(node.tasks) && node.tasks.length > 0,
  capacity(node, rect) {
    const bodyH = rect.h - (node.title ? 46 : 10) - 32 - 22
    return { visible: Math.max(1, Math.floor(bodyH / 24)), scrolls: false }
  },
  demo(w, rand) {
    if (Array.isArray(w.tasks) && w.tasks.length) return
    const base = Date.UTC(2026, 11, 1)
    const names = ['需求评审', '数据接入', '页面设计', '联调测试', '上线验收', '复盘优化']
    w.tasks = names.map((name, i) => {
      const start = base + i * 3 * DAY_MS
      const end = start + int(rand, 2, 5) * DAY_MS
      return {
        name,
        start: new Date(start).toISOString().slice(0, 10),
        end: new Date(end).toISOString().slice(0, 10),
        progress: int(rand, 10, 100),
        tone: pick(rand, ['accent', 'ok', 'info']),
      }
    })
  },
  validate(node, label, { err, warn }) {
    for (const key of ['start', 'end', 'markDate']) {
      if (node[key] !== undefined && !parseDate(node[key])) err(`${label}: ${key} 必须是 YYYY-MM-DD`)
    }
    if (node.sort !== undefined && !['start', 'none'].includes(node.sort)) err(`${label}: sort 只能是 start / none`)
    if (!Array.isArray(node.tasks)) {
      if (node.tasks !== undefined) err(`${label}: tasks 必须是数组`)
      return
    }
    if (node.tasks.length > MAX_TASKS) warn(`${label}: tasks 超过 ${MAX_TASKS} 条，只显示前 ${MAX_TASKS} 条`)
    node.tasks.slice(0, MAX_TASKS).forEach((task, index) => {
      if (!task || typeof task !== 'object') { err(`${label}: tasks[${index}] 必须是对象`); return }
      if (!task.name) err(`${label}: tasks[${index}] 缺少 name`)
      const start = parseDate(task.start)
      const end = parseDate(task.end)
      if (!start) err(`${label}: tasks[${index}].start 必须是 YYYY-MM-DD`)
      if (!end) err(`${label}: tasks[${index}].end 必须是 YYYY-MM-DD`)
      if (start && end && end.stamp < start.stamp) err(`${label}: tasks[${index}] end 不能早于 start`)
      if (task.progress !== undefined && task.progress !== null) {
        const progress = parseNumber(task.progress)
        if (progress == null || progress < 0 || progress > 100) err(`${label}: tasks[${index}].progress 必须是 0–100`)
      }
      if (task.tone !== undefined && !TONES.has(task.tone)) warn(`${label}: tasks[${index}].tone 只能是 accent / ok / warn / bad / info`)
    })
  },
  numbers(node, id) {
    const out = []
    for (const [index, task] of (node.tasks || []).slice(0, MAX_TASKS).entries()) {
      const entry = numberItem(id, `tasks[${index}].progress`, task?.progress)
      if (entry) out.push(entry)
    }
    return out
  },
}
