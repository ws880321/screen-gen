/**
 * 从 schema + 注册表生成 docs/dsl.md（A7）。
 *
 * 字段表只有这一份生成逻辑；测试会断言 schema 里的每个属性
 * 都出现在生成文档中，防止文档漂移。
 */

import { buildCatalog } from './catalog.mjs'
import { DSL_VERSION, SCHEMA, SCHEMA_SHA256 } from './schema.mjs'
import { THEME_ALIASES, THEME_IDS } from './themes.mjs'
import { getWidgetDef, WIDGET_TYPES } from './widgets/index.mjs'

const LAYOUT_DEFS = [
  ['rowCol', 'row / col'],
  ['gridContainer', 'grid'],
  ['orbitContainer', 'orbit'],
]

const STATE_DEFS = [
  ['stateAxis', 'state.axes.<name>'],
  ['stateOption', 'state.axes.<name>.options[] 对象形式'],
  ['stateScene', 'state.scenes[]'],
]

function refName(ref) {
  return ref.replace(/^#\/\$defs\//, '')
}

function typeLabel(node) {
  if (!node || typeof node !== 'object') return '—'
  if (node.const !== undefined) return `\`${JSON.stringify(node.const)}\``
  if (node.enum) return node.enum.map(value => `\`${value}\``).join(' / ')
  if (node.oneOf) return node.oneOf.map(typeLabel).join(' \\| ')
  if (node.$ref) return `\`${refName(node.$ref)}\``
  if (node.type === 'array') {
    return Array.isArray(node.items) ? 'array' : `array<${typeLabel(node.items)}>`
  }
  if (Array.isArray(node.type)) return node.type.join(' \\| ')
  return node.type ? `\`${node.type}\`` : '—'
}

function escapeCell(text) {
  return String(text ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ')
}

function fieldTable(properties, required = []) {
  const rows = ['| 字段 | 必填 | 类型 | 说明 |', '|------|------|------|------|']
  for (const [key, node] of Object.entries(properties || {})) {
    const desc = node?.description || ''
    rows.push(`| \`${key}\` | ${required.includes(key) ? '是' : '否'} | ${typeLabel(node)} | ${escapeCell(desc)} |`)
  }
  return rows.join('\n')
}

/** 取 def 自己的字段表；oneOf 分支（含 items）合并，供嵌套结构章节使用。 */
function propertiesOf(def) {
  if (def?.properties) return def.properties
  if (def?.items?.properties) return def.items.properties
  if (!def?.oneOf) return null
  const merged = {}
  for (const branch of def.oneOf) {
    const properties = branch.properties || branch.items?.properties
    if (properties) Object.assign(merged, properties)
  }
  return Object.keys(merged).length ? merged : null
}

/** 递归输出嵌套对象字段表（例如 hud.weather 里的 city / text / temp）。 */
function nestedTables(properties, prefix) {
  const lines = []
  for (const [key, node] of Object.entries(properties || {})) {
    const nested = propertiesOf(node)
    if (!nested) continue
    lines.push(`#### ${prefix}.${key}`)
    lines.push('')
    lines.push(fieldTable(nested))
    lines.push('')
    lines.push(...nestedTables(nested, `${prefix}.${key}`))
  }
  return lines
}

function widgetSchema(type) {
  const defName = `widget${type[0].toUpperCase()}${type.slice(1)}`
  const def = SCHEMA.$defs[defName]
  return def?.allOf?.[1]?.properties || {}
}

export function buildDslDocs() {
  const catalog = buildCatalog()
  const required = SCHEMA.required || []
  const lines = []

  lines.push('# screen-gen DSL')
  lines.push('')
  lines.push(`> 由 \`screen-gen docs\` 从 schema 与组件注册表生成，请勿手改。`)
  lines.push(`> DSL 版本：\`${DSL_VERSION}\` · schema sha256：\`${SCHEMA_SHA256}\``)
  lines.push('')
  lines.push('一份大屏就是一个 `screen.json`。字段名严格校验：未知字段、错误的类型字段、旧写法都会直接报错（规则码见文末）。')
  lines.push('')
  lines.push('## 最小示例')
  lines.push('')
  lines.push('```json')
  lines.push('{')
  lines.push('  "version": "1.0",')
  lines.push('  "title": "示例",')
  lines.push('  "theme": "deep-space",')
  lines.push('  "layout": {')
  lines.push('    "type": "row",')
  lines.push('    "children": [')
  lines.push('      { "type": "kpi", "id": "kpi-1", "title": "指标", "value": 128, "unit": "项" },')
  lines.push('      { "type": "chart", "id": "chart-1", "title": "趋势", "kind": "line", "categories": ["1月", "2月"], "series": [{ "name": "数值", "data": [1, 2] }] }')
  lines.push('    ]')
  lines.push('  }')
  lines.push('}')
  lines.push('```')
  lines.push('')
  lines.push('## 顶层字段')
  lines.push('')
  lines.push(fieldTable(SCHEMA.properties, required))
  lines.push('')
  lines.push('布局在 `layout` 里递归描述；也可以把组件平铺到顶层 `widgets` 并写 `"layout": "auto"`。')
  lines.push('')
  lines.push('## 布局容器')
  lines.push('')
  for (const [defName, label] of LAYOUT_DEFS) {
    const def = SCHEMA.$defs[defName]
    lines.push(`### ${label}`)
    lines.push('')
    lines.push(fieldTable(def.properties, def.required))
    lines.push('')
    lines.push(...nestedTables(def.properties, defName))
  }
  lines.push('`layout` 节点也可以是组件本身；容器通过 `children` / `center` + `ring` 嵌套。')
  lines.push('')
  lines.push('## 组件公共字段')
  lines.push('')
  lines.push('所有组件类型都接受以下字段：')
  lines.push('')
  lines.push(fieldTable(SCHEMA.$defs.widgetBase.properties, SCHEMA.$defs.widgetBase.required))
  lines.push('')
  lines.push('## 组件类型')
  lines.push('')
  for (const type of WIDGET_TYPES) {
    const def = getWidgetDef(type)
    const schema = widgetSchema(type)
    lines.push(`### ${type}`)
    lines.push('')
    const meta = [
      def?.needsTitle ? '需要标题' : null,
      def?.dataWidget ? '需要数据' : null,
      def?.minSize ? `最小尺寸 ${def.minSize[0]}×${def.minSize[1]}` : null,
      def?.aliases?.length ? `别名 ${def.aliases.join(' / ')}` : null,
    ].filter(Boolean)
    if (meta.length) lines.push(`> ${meta.join(' · ')}`)
    lines.push('')
    lines.push(fieldTable(schema, SCHEMA.$defs[`widget${type[0].toUpperCase()}${type.slice(1)}`]?.allOf?.[1]?.required))
    lines.push('')
    lines.push(...nestedTables(schema, type))
  }
  lines.push('## 交互状态')
  lines.push('')
  for (const [defName, label] of STATE_DEFS) {
    const def = SCHEMA.$defs[defName]
    lines.push(`### ${label}`)
    lines.push('')
    lines.push(fieldTable(def.properties, def.required))
    lines.push('')
    lines.push(...nestedTables(def.properties, defName))
  }
  lines.push('## 数据派生')
  lines.push('')
  lines.push(fieldTable(SCHEMA.$defs.deriveNode.properties))
  lines.push('')
  lines.push(...nestedTables(SCHEMA.$defs.deriveNode.properties, 'deriveNode'))
  lines.push('## 嵌套结构与其它字段')
  lines.push('')
  const covered = new Set([
    'widgetBase', 'stateAxis', 'stateOption', 'stateScene', 'rowCol',
    'gridContainer', 'orbitContainer', 'deriveNode',
  ])
  for (const type of WIDGET_TYPES) covered.add(`widget${type[0].toUpperCase()}${type.slice(1)}`)
  // 顶层内联对象（themePanel / size / motion / audit / state）的字段
  for (const [name, node] of Object.entries(SCHEMA.properties)) {
    const properties = propertiesOf(node)
    if (!properties) continue
    lines.push(`### ${name}`)
    lines.push('')
    lines.push(fieldTable(properties, node.required || []))
    lines.push('')
    lines.push(...nestedTables(properties, name))
  }
  for (const [defName, def] of Object.entries(SCHEMA.$defs)) {
    if (covered.has(defName)) continue
    const properties = propertiesOf(def)
    if (!properties) continue
    lines.push(`### ${defName}`)
    lines.push('')
    lines.push(fieldTable(properties, def.required || []))
    lines.push('')
    lines.push(...nestedTables(properties, defName))
  }
  lines.push('## 主题')
  lines.push('')
  lines.push(`规范主题：${THEME_IDS.map(id => `\`${id}\``).join('、')}`)
  lines.push('')
  lines.push('旧 id 仍可解析为别名：')
  lines.push('')
  lines.push('| 旧 id | 规范 id |')
  lines.push('|-------|---------|')
  for (const [alias, target] of Object.entries(THEME_ALIASES)) {
    lines.push(`| \`${alias}\` | \`${target}\` |`)
  }
  lines.push('')
  lines.push('## 规则码')
  lines.push('')
  lines.push('| 码 | 级别 | 含义 |')
  lines.push('|----|------|------|')
  const rules = [
    ['DSL001', 'error', '顶层未知字段'],
    ['DSL002', 'error', '组件未知字段 / 字段不属于当前组件类型'],
    ['DSL003', 'error', 'version 缺失、格式错误或 major 不支持'],
    ['DSL010', 'error', '组件 id 重复'],
    ['DSL011', 'warn', 'id 不符合 kebab-case'],
    ['DSL020', 'warn', '标题超过建议长度'],
    ['DSL030', 'warn', '手写字面量，建议改用 datasets + bind'],
    ['DSL040', 'info', '组件数量偏离常见区间'],
    ['DSL050', 'warn', 'state 组合数偏多'],
    ['DSL060', 'error', '已移除的旧写法（routes / stat / chart / 整数 version）'],
  ]
  for (const row of rules) lines.push(`| ${row.join(' | ')} |`)
  lines.push('')
  lines.push('## spec 补丁（--patch）')
  lines.push('')
  lines.push('补丁优先级最高：inline → bind → datasets → `--data` → `--patch`。')
  lines.push('')
  lines.push('```json')
  lines.push('{')
  lines.push('  "$set":   { "title": "新标题", "widgets.kpi-1.value": 42 },')
  lines.push('  "$unset": ["hud.left"],')
  lines.push('  "$merge": { "layout.children": [{ "id": "kpi-1", "unit": "单" }] }')
  lines.push('}')
  lines.push('```')
  lines.push('')
  lines.push('- `$set`：路径 → 新值；`widgets.<id>.<field>` 按组件 id 定位。')
  lines.push('- `$unset`：移除字段（路径必须存在）。')
  lines.push('- `$merge`：目标必须是数组；每项带 `id`，同 id 合并字段，新 id 追加。')
  lines.push('')
  lines.push('## 命令')
  lines.push('')
  lines.push('```bash')
  lines.push('screen-gen describe [type] [--json] [--out catalog.json]')
  lines.push('screen-gen fmt screen.json [--check]')
  lines.push('screen-gen lint screen.json [--json]')
  lines.push('screen-gen edit screen.json --set widgets.kpi-1.value=42 [--unset hud.left] [--dry-run]')
  lines.push('screen-gen diff old.json new.json [--json]')
  lines.push('screen-gen check screen.json [--data data.json] [--patch patch.json]')
  lines.push('screen-gen render screen.json --out dist [--patch patch.json] [--watch] [--no-cache] [--timing --json]')
  lines.push('screen-gen deliver screen.json --out dist [--gzip] [--pages] [--zip] [--requirements requirements.json]')
  lines.push('screen-gen deliver --check --out dist')
  lines.push('screen-gen dev screen.json --out dist [--port 8080]')
  lines.push('```')
  lines.push('')
  lines.push(`组件共 ${catalog.widgets.length} 类；字段以本页与 \`schemas/screen.schema.json\` 为准。`)
  lines.push('')

  return lines.join('\n')
}
