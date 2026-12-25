/**
 * JSON Schema 的白名单视图。
 *
 * validate / bindings / data 都需要“哪些字段是合法的”，
 * 统一从这里读，避免 schema 与实现各维护一份。
 *
 * DSL 1.0 起 schema 按组件类型拆分：widgetBase 放公共字段，
 * widget<Kpi|Chart|...> 通过 allOf 追加类型专有字段。
 */

import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const SCHEMA_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'schemas',
  'screen.schema.json',
)

const SCHEMA_TEXT = fs.readFileSync(SCHEMA_PATH, 'utf8')
export const SCHEMA = JSON.parse(SCHEMA_TEXT)

/** DSL 版本：与 schema.properties.version.const 保持一致 */
export const DSL_VERSION = SCHEMA.properties.version.const

/** schema 文件自身的 sha256，供 catalog / manifest 记录 */
export const SCHEMA_SHA256 = crypto.createHash('sha256').update(SCHEMA_TEXT).digest('hex')

const BASE_DEF = SCHEMA.$defs.widgetBase
const BASE_KEYS = Object.keys(BASE_DEF.properties)

/** 把 widgetKpi → kpi、widgetBar3d → bar3d（当前只有单词类型） */
function typeOfDefName(name) {
  return name.replace(/^widget/, '').replace(/^[A-Z]/, ch => ch.toLowerCase())
}

/** 从 oneOf/allOf 分支里收集属性键与 required，不依赖固定下标 */
function collectBranches(def) {
  const branches = []
  const append = branch => {
    if (!branch || typeof branch !== 'object') return
    if (Array.isArray(branch.allOf)) branch.allOf.forEach(append)
    if (branch.$ref) {
      const ref = branch.$ref.replace(/^#\/\$defs\//, '')
      if (ref !== 'widgetBase') append(SCHEMA.$defs[ref])
      return
    }
    branches.push(branch)
  }
  append(def)
  return branches
}

const perType = new Map()
for (const [name, def] of Object.entries(SCHEMA.$defs)) {
  if (name === 'widgetBase' || !/^widget[A-Z]/.test(name)) continue
  const branches = collectBranches(def)
  const own = new Set()
  const required = new Set()
  let type = null
  for (const branch of branches) {
    for (const key of Object.keys(branch.properties || {})) {
      own.add(key)
      if (branch.properties[key]?.const !== undefined) type = branch.properties[key].const
    }
    for (const key of branch.required || []) required.add(key)
  }
  if (!type) type = typeOfDefName(name)
  perType.set(type, { name, keys: new Set([...BASE_KEYS, ...own]), required: [...required] })
}

/** 每种组件类型可用的字段集合（含 widgetBase 公共字段） */
export const WIDGET_KEYS_BY_TYPE = new Map(
  [...perType.entries()].map(([type, info]) => [type, info.keys]),
)

/** 每种组件类型 required 字段 */
export const WIDGET_REQUIRED_BY_TYPE = new Map(
  [...perType.entries()].map(([type, info]) => [type, new Set(info.required)]),
)

/** schema 认可的组件类型（规范名，不含别名） */
export const SCHEMA_WIDGET_TYPES = [...perType.keys()]

/** 所有组件字段的并集；bindings / --data 白名单仍按并集判断 */
export const WIDGET_KEYS = new Set([...WIDGET_KEYS_BY_TYPE.values()].flatMap(set => [...set]))

/** 公共字段（所有组件都接受） */
export const WIDGET_BASE_KEYS = new Set(BASE_KEYS)

// row/col 与 grid 的字段分开定义在 schema 里，白名单取并集；
// 具体某个容器能用哪些字段由 validate 按类型判断
export const CONTAINER_KEYS = new Set([
  ...Object.keys(SCHEMA.$defs.rowCol.properties),
  ...Object.keys(SCHEMA.$defs.gridContainer.properties),
  ...Object.keys(SCHEMA.$defs.orbitContainer.properties),
  ...Object.keys(SCHEMA.$defs.stageContainer.properties),
  ...Object.keys(SCHEMA.$defs.heroRailsContainer.properties),
  ...Object.keys(SCHEMA.$defs.railContainer.properties),
  ...Object.keys(SCHEMA.$defs.layersContainer.properties),
  ...Object.keys(SCHEMA.$defs.cockpitContainer.properties),
])
export const SPEC_KEYS = new Set(Object.keys(SCHEMA.properties))

/** 只能由绑定读取、不能由绑定写入的结构字段。 */
export const BIND_FORBIDDEN_FIELDS = new Set(['type', 'id', 'bind', 'weight'])

export function isKnownWidgetField(key) {
  return WIDGET_KEYS.has(key)
}

/** 某组件类型是否接受该字段；未知类型返回 undefined */
export function acceptsWidgetField(type, key) {
  const keys = WIDGET_KEYS_BY_TYPE.get(type)
  return keys ? keys.has(key) : undefined
}

/** 编辑距离最近的合法字段，用于拼写提示。 */
export function nearestField(key, candidates) {
  let best = null
  let bestDistance = Infinity
  for (const candidate of candidates) {
    const distance = editDistance(key, candidate)
    if (distance < bestDistance) {
      best = candidate
      bestDistance = distance
    }
  }
  // 距离太远就不猜，避免给出误导性建议
  const limit = Math.max(2, Math.ceil(key.length / 3))
  return bestDistance <= limit ? best : null
}

function editDistance(a, b) {
  const rows = a.length + 1
  const cols = b.length + 1
  const prev = Array.from({ length: cols }, (_, i) => i)
  for (let i = 1; i < rows; i += 1) {
    let diag = prev[0]
    prev[0] = i
    for (let j = 1; j < cols; j += 1) {
      const temp = prev[j]
      prev[j] = Math.min(
        prev[j] + 1,
        prev[j - 1] + 1,
        diag + (a[i - 1] === b[j - 1] ? 0 : 1),
      )
      diag = temp
    }
  }
  return prev[cols - 1]
}
