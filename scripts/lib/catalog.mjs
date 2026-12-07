/**
 * 机器可读的组件目录。
 *
 * 只从 schema + 组件注册表 + 主题表生成，不手写第二份字段表；
 * 测试会断言三者一致（schema ↔ registry ↔ catalog）。
 */

import {
  DSL_VERSION,
  SCHEMA_SHA256,
  SCHEMA_WIDGET_TYPES,
  WIDGET_KEYS_BY_TYPE,
  WIDGET_REQUIRED_BY_TYPE,
} from './schema.mjs'
import { THEME_ALIASES, THEME_IDS } from './themes.mjs'
import { getWidgetDef, WIDGET_TYPES } from './widgets/index.mjs'

const DATA_SHAPES = {
  kpi: { value: 'number | string', optional: ['delta', 'unit', 'spark'] },
  chart: { categories: 'array', series: 'array', items: 'array（pie/donut/funnel）' },
  map: { regions: 'array', points: 'array', pulse: 'array', links: 'array' },
  rank: { items: 'array' },
  table: { rows: 'array', columns: 'array | number' },
  progress: { items: 'array' },
  timeline: { items: 'array' },
  status: { items: 'array' },
  list: { items: 'array' },
  flow: { items: 'array' },
  hero: { value: 'number | string', optional: ['tabs'] },
  text: { content: 'string' },
  custom: { html: 'string', svg: 'string' },
  image: { src: 'string' },
}

function widgetEntry(type) {
  const def = getWidgetDef(type)
  const fields = [...(WIDGET_KEYS_BY_TYPE.get(type) || [])].sort()
  const required = [...(WIDGET_REQUIRED_BY_TYPE.get(type) || [])].sort()
  return {
    type,
    aliases: def?.aliases || [],
    requiredFields: required,
    fields,
    dataShape: DATA_SHAPES[type] || null,
    minSize: def?.minSize || null,
    needsTitle: !!def?.needsTitle,
    dataWidget: !!def?.dataWidget,
    capabilities: {
      bind: fields.includes('bind'),
      hidden: fields.includes('hidden'),
      chrome: fields.includes('chrome'),
      title: fields.includes('title'),
      stateAxis: fields.includes('stateAxis'),
      drill: fields.includes('drill'),
      mapExtras: type === 'map',
    },
  }
}

export function buildCatalog() {
  return {
    dslVersion: DSL_VERSION,
    schemaSha256: SCHEMA_SHA256,
    theme: {
      canonical: [...THEME_IDS],
      aliases: { ...THEME_ALIASES },
    },
    widgetTypes: [...WIDGET_TYPES],
    schemaWidgetTypes: [...SCHEMA_WIDGET_TYPES],
    widgets: WIDGET_TYPES.map(widgetEntry),
  }
}

export function describeWidget(type, catalog = buildCatalog()) {
  return catalog.widgets.find(widget => widget.type === type) || null
}

export function formatCatalog(catalog = buildCatalog()) {
  const lines = [
    `screen-gen DSL ${catalog.dslVersion} · schema sha256 ${catalog.schemaSha256.slice(0, 12)}…`,
    `组件类型（${catalog.widgets.length}）：${catalog.widgets.map(w => w.type).join(', ')}`,
    `主题（${catalog.theme.canonical.length}）：${catalog.theme.canonical.join(', ')}`,
  ]
  for (const widget of catalog.widgets) {
    lines.push('')
    lines.push(`${widget.type}${widget.aliases.length ? `（别名：${widget.aliases.join(', ')}）` : ''}`)
    lines.push(`  字段：${widget.fields.join(', ')}`)
    if (widget.dataShape) lines.push(`  数据：${Object.entries(widget.dataShape).map(([k, v]) => `${k}=${v}`).join(' · ')}`)
    if (widget.minSize) lines.push(`  最小尺寸：${widget.minSize[0]}×${widget.minSize[1]}`)
  }
  return lines.join('\n')
}

export function formatWidget(widget) {
  const lines = [
    `${widget.type}${widget.aliases.length ? `（别名：${widget.aliases.join(', ')}）` : ''}`,
    `  required：${widget.requiredFields.join(', ') || '—'}`,
    `  fields：${widget.fields.join(', ')}`,
  ]
  if (widget.dataShape) lines.push(`  dataShape：${JSON.stringify(widget.dataShape)}`)
  if (widget.minSize) lines.push(`  minSize：${widget.minSize[0]}×${widget.minSize[1]}`)
  lines.push(`  needsTitle：${widget.needsTitle} · dataWidget：${widget.dataWidget}`)
  lines.push(`  capabilities：${Object.entries(widget.capabilities).filter(([, v]) => v).map(([k]) => k).join(', ') || '—'}`)
  return lines.join('\n')
}
