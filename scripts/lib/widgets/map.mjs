import { buildMapOption } from '../chart.mjs'
import { numberItem } from '../collect-shared.mjs'
import { PROVINCES, int } from '../demo-shared.mjs'
import { PROVINCE_FULL_NAMES, normalizeProvince } from '../map-names.mjs'
import { isNumericLike } from '../numbers.mjs'
import { chartEl, panel } from './shared.mjs'

function MapWidget(node, rect, ctx) {
  const option = buildMapOption(node, ctx.theme)
  return panel(node, rect, chartEl(node, rect, ctx, option), ctx, { className: 'w-map' })
}

export default {
  type: 'map',
  minSize: [380, 280],
  needsTitle: true,
  dataWidget: true,
  render: MapWidget,
  hasData: node => Array.isArray(node.regions) && node.regions.length > 0,
  demo(w, rand) {
    if (!w.regions?.length) {
      w.regions = PROVINCES.map(name => ({ name, value: int(rand, 10, 100) }))
    }
  },
  validate(node, label, { warn, info }) {
    if (!Array.isArray(node.regions) || !node.regions.length) {
      info(`${label}: 未提供 regions，将使用内置演示数据`)
      return
    }
    const unknown = node.regions
      .map(r => r?.name)
      .filter(name => name && !PROVINCE_FULL_NAMES.includes(normalizeProvince(name)))
    if (unknown.length) {
      warn(`${label}: 无法匹配的省份 ${unknown.slice(0, 6).join('、')}${unknown.length > 6 ? ' 等' : ''}（只支持省级行政区）`)
    }
    node.regions.forEach((region, i) => {
      if (region && region.value !== undefined && !isNumericLike(region.value)) {
        warn(`${label}: regions[${i}].value 不是数字，地图上不会显示（当前 ${JSON.stringify(region.value)}）`)
      }
    })
  },
  numbers(node, id) {
    const out = []
    for (const r of node.regions || []) {
      const item = numberItem(id, `regions[${r.name || ''}]`, r.value)
      if (item) out.push(item)
    }
    return out
  },
}
