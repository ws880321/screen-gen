import { esc, panel } from './shared.mjs'

const TONES = new Set(['accent', 'ok', 'warn', 'bad', 'info'])

function Ticker(node, rect, ctx) {
  const items = (Array.isArray(node.items) ? node.items : [])
    .filter(item => item && item.text)
    .slice(0, Number(node.max) || 12)
  const rows = items.map((item, i) => {
    const tone = TONES.has(item.tone) ? item.tone : (i % 2 ? 'accent' : 'info')
    return `<span class="ticker-item is-${tone}">`
      + (item.time ? `<time>${esc(item.time)}</time>` : '')
      + `<b>${esc(item.text)}</b></span>`
  }).join('')
  const speed = Math.max(8, Math.min(80, Number(node.speed) || 28))
  const body = `<div class="ticker"><div class="ticker-track" style="--ticker-speed:${speed}s">${rows}${rows}</div></div>`
  return panel(node, rect, body, ctx, { className: 'w-ticker', bare: node.bare ?? !node.title })
}

export default {
  type: 'ticker',
  minSize: [320, 60],
  needsTitle: false,
  dataWidget: true,
  render: Ticker,
  hasData: node => Array.isArray(node.items) && node.items.length > 0,
  demo(w) {
    if (!w.items?.length) {
      w.items = [
        { time: '09:12', text: '东区管网压力恢复正常', tone: 'ok' },
        { time: '09:08', text: '南区泵站 2 号机组切换备用', tone: 'warn' },
        { time: '09:01', text: '全域在线监测点 128 个，数据完整率 99.6%', tone: 'info' },
      ]
    }
  },
  validate(node, label, { err }) {
    if (node.items !== undefined && !Array.isArray(node.items)) err(`${label}: items 必须是数组`)
    for (const [i, item] of (node.items || []).entries()) {
      if (!item || typeof item !== 'object') err(`${label}: items[${i}] 必须是对象`)
      else if (!item.text) err(`${label}: items[${i}] 缺少 text`)
    }
  },
}
