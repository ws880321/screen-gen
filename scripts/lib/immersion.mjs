/**
 * 沉浸度旋钮：immersion: "2d" | "2.5d" | "3d"。
 * 把地图主视觉需要的三维/伪三维参数打包成一个可选档位，避免普通用户逐个写
 * engine / map3d / 光照 / 性能参数；显式组件字段优先（这里只补默认值）。
 */

export const IMMERSION_LEVELS = ['2d', '2.5d', '3d']

function isPlain(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function applyToMap(node, level) {
  if (!node || node.type !== 'map') return false
  if (level === '3d') {
    if (node.engine === undefined) node.engine = 'three'
    if (node.map3d !== undefined) delete node.map3d
    return true
  }
  if (level === '2.5d') {
    if (node.engine !== 'three' && node.map3d === undefined && node.basemap !== 'tiles') node.map3d = 'extrude'
    return true
  }
  if (level === '2d') {
    if (node.engine === 'three') delete node.engine
    if (node.map3d !== undefined) delete node.map3d
    return true
  }
  return false
}

function walk(value, level, touched) {
  if (!value || typeof value !== 'object') return
  if (Array.isArray(value)) { for (const item of value) walk(item, level, touched); return }
  if (value.type === 'map') {
    if (applyToMap(value, level)) touched.add(value)
  }
  for (const key of ['children', 'overlay', 'base', 'hero', 'top', 'left', 'right', 'bottom', 'ring', 'rail', 'layout', 'layouts', 'widgets']) {
    if (value[key]) walk(value[key], level, touched)
  }
  for (const option of Object.values(value.axes || {})) {
    if (option && typeof option === 'object') {
      if (option.layout) walk(option.layout, level, touched)
      if (option.widgets) walk(option.widgets, level, touched)
    }
  }
  for (const scene of Array.isArray(value.scenes) ? value.scenes : []) {
    if (scene?.layout) walk(scene.layout, level, touched)
    if (scene?.widgets) walk(scene.widgets, level, touched)
  }
}

/** @returns {{level:string|null, applied:number}} */
export function applyImmersion(spec) {
  const level = typeof spec?.immersion === 'string' && IMMERSION_LEVELS.includes(spec.immersion) ? spec.immersion : null
  if (!level || !spec) return { level: null, applied: 0 }
  const touched = new Set()
  walk(spec, level, touched)
  return { level, applied: touched.size }
}
