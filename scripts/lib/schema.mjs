/**
 * JSON Schema 的白名单视图。
 *
 * validate / bindings / data 都需要“哪些字段是合法的”，
 * 统一从这里读，避免 schema 与实现各维护一份。
 */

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

export const SCHEMA = JSON.parse(fs.readFileSync(SCHEMA_PATH, 'utf8'))

export const WIDGET_KEYS = new Set(Object.keys(SCHEMA.$defs.widget.properties))
// row/col 与 grid 的字段分开定义在 schema 里，白名单取并集；
// 具体某个容器能用哪些字段由 validate 按类型判断
export const CONTAINER_KEYS = new Set([
  ...Object.keys(SCHEMA.$defs.rowCol.properties),
  ...Object.keys(SCHEMA.$defs.gridContainer.properties),
  ...Object.keys(SCHEMA.$defs.orbitContainer.properties),
])
export const SPEC_KEYS = new Set(Object.keys(SCHEMA.properties))

/** 只能由绑定读取、不能由绑定写入的结构字段。 */
export const BIND_FORBIDDEN_FIELDS = new Set(['type', 'id', 'bind', 'weight'])

export function isKnownWidgetField(key) {
  return WIDGET_KEYS.has(key)
}
