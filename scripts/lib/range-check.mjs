/**
 * 数值范围校验：datasets / derive 输出 / 状态补丁里的百分比不能超出 0–100。
 *
 * 组件级的 kpi / metrics 已各自检查百分比；这里补齐同一份数据被直接写进
 * datasets、derive 结果或 state.axes.*.options[].datasets / widgets 时漏掉的范围检查。
 *
 * 只对“语义上确定为占比类”的字段做 0–100 限制：
 * - 字段名含 率 / 占比 / 比重 / 完成度 / percent / pct / ratio，且不带增长/同比/环比等变化语义；
 * - 或对象带 unit:"%" 的 value / data 数值（变化类指标仍允许负值/大于 100）。
 */

const PERCENT_KEY = /(率|占比|比重|完成度|percent|pct|ratio)/i
const CHANGE_KEY = /(增长|增速|同比|环比|变化|波动|差值|delta|change|growth)/i

export function isBoundedPercentKey(key) {
  const text = String(key ?? '')
  if (!PERCENT_KEY.test(text)) return false
  return !CHANGE_KEY.test(text)
}

function isChangeNode(node) {
  const label = [node?.name, node?.label, node?.title].filter(Boolean).join(' ')
  return CHANGE_KEY.test(label)
}

function isPercentUnit(unit) {
  return typeof unit === 'string' && /%/.test(unit)
}

function rangeMessage(path, value, max = 100) {
  return `${path}: 百分比 ${value} 超出 0–${max}，请确认单位或口径`
}

/**
 * 遍历任意数据（数组/对象/原始值），返回越界提示列表。
 * @param {any} value
 * @param {string} basePath 用于提示的路径前缀
 * @returns {string[]}
 */
export function findRangeIssues(value, basePath = 'value') {
  const issues = []
  const seen = new Set()
  const push = (path, number) => {
    const message = rangeMessage(path, number)
    if (seen.has(message)) return
    seen.add(message)
    issues.push(message)
  }

  const visit = (node, path, inherited = { unit: null, change: false }) => {
    if (node === null || node === undefined) return
    if (typeof node === 'number') {
      if (!Number.isFinite(node)) {
        issues.push(`${path}: 数值不是有限数`)
        return
      }
      if (isPercentUnit(inherited.unit) && !inherited.change && (node < 0 || node > 100)) {
        push(path, node)
      }
      return
    }
    if (Array.isArray(node)) {
      node.forEach((item, index) => visit(item, `${path}[${index}]`, inherited))
      return
    }
    if (typeof node !== 'object') return

    const unit = typeof node.unit === 'string' ? node.unit : inherited.unit
    const change = isChangeNode(node) || inherited.change
    const percentNamed = isBoundedPercentKey(node.name) || isBoundedPercentKey(node.label) || isBoundedPercentKey(node.title)
    for (const [key, child] of Object.entries(node)) {
      if (key === '__proto__' || key === 'prototype' || key === 'constructor') continue
      const childPath = `${path}.${key}`
      if (typeof child === 'number') {
        if (!Number.isFinite(child)) {
          issues.push(`${childPath}: 数值不是有限数`)
          continue
        }
        const boundedKey = isBoundedPercentKey(key) && !change
        const boundedUnit = (key === 'value' || key === 'data') && (isPercentUnit(unit) || percentNamed) && !change
        if ((boundedKey || boundedUnit) && (child < 0 || child > 100)) {
          push(childPath, child)
        }
        continue
      }
      visit(child, childPath, { unit, change })
    }
  }

  visit(value, basePath)
  return issues
}

/**
 * 检查 spec 中所有原始（未解析）位置的数据范围：
 * - 顶层 datasets
 * - state.axes.*.options[].datasets / widgets
 * - state.scenes[].datasets / widgets
 * derive 输出在解析后的 doc.datasets 里，由 validateSpec 调用 findRangeIssues 覆盖。
 *
 * @returns {string[]}
 */
export function scanSpecRanges(spec) {
  const issues = []
  const seen = new Set()
  const add = list => {
    for (const line of list) {
      if (seen.has(line)) continue
      seen.add(line)
      issues.push(line)
    }
  }
  if (spec?.datasets && typeof spec.datasets === 'object') {
    add(findRangeIssues(spec.datasets, 'datasets'))
  }
  const axes = spec?.state?.axes && typeof spec.state.axes === 'object' ? spec.state.axes : {}
  for (const [axisName, axis] of Object.entries(axes)) {
    if (!axis || !Array.isArray(axis.options)) continue
    axis.options.forEach((option, index) => {
      if (!option || typeof option !== 'object') return
      const label = option.label ?? option.value ?? index
      const prefix = `state.axes.${axisName}["${label}"]`
      if (option.datasets && typeof option.datasets === 'object') {
        add(findRangeIssues(option.datasets, `${prefix}.datasets`))
      }
      if (option.widgets && typeof option.widgets === 'object') {
        add(findRangeIssues(option.widgets, `${prefix}.widgets`))
      }
    })
  }
  if (Array.isArray(spec?.state?.scenes)) {
    spec.state.scenes.forEach((scene, index) => {
      if (!scene || typeof scene !== 'object') return
      const prefix = `state.scenes[${scene.id ?? index}]`
      if (scene.datasets && typeof scene.datasets === 'object') {
        add(findRangeIssues(scene.datasets, `${prefix}.datasets`))
      }
      if (scene.widgets && typeof scene.widgets === 'object') {
        add(findRangeIssues(scene.widgets, `${prefix}.widgets`))
      }
    })
  }
  return issues
}
