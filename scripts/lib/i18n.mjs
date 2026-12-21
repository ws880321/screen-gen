/**
 * 中英双语（LText）内容层：
 * - 顶层 `i18n` 配置：true（默认 zh/en）或 { locales, default, labels, axisLabel }
 * - 任意文本字段可写 `{ "zh": "...", "en": "..." }`，渲染前按当前语言解析为字符串
 * - 多语言时自动追加一个隐藏的 `locale` 状态轴，复用状态矩阵/深链/组件池能力切换语言
 * - 未配置 `i18n` 时完全不介入，既有产物字节不变
 */

export const LOCALE_AXIS = 'locale'
export const DEFAULT_LOCALE_LABELS = { zh: '中文', en: 'EN' }

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

export function normalizeI18nConfig(spec) {
  const raw = spec && spec.i18n
  if (raw === undefined || raw === null || raw === false) return null
  const cfg = raw === true ? {} : (isPlainObject(raw) ? raw : null)
  if (!cfg) return null
  let locales = Array.isArray(cfg.locales) && cfg.locales.length
    ? cfg.locales.map(item => String(item).trim()).filter(Boolean)
    : ['zh', 'en']
  if (!locales.length) locales = ['zh', 'en']
  locales = [...new Set(locales)]
  const requestedDefault = cfg.default !== undefined && cfg.default !== null ? String(cfg.default) : ''
  const defaultLocale = locales.includes(requestedDefault)
    ? requestedDefault
    : (locales.includes('zh') ? 'zh' : locales[0])
  const labels = { ...DEFAULT_LOCALE_LABELS }
  if (isPlainObject(cfg.labels)) {
    for (const [key, value] of Object.entries(cfg.labels)) {
      if (value !== undefined && value !== null && String(value).trim()) labels[key] = String(value)
    }
  }
  const axis = typeof cfg.axis === 'string' && cfg.axis.trim() ? cfg.axis.trim() : LOCALE_AXIS
  return {
    locales,
    defaultLocale,
    labels,
    axis,
    axisLabel: typeof cfg.axisLabel === 'string' && cfg.axisLabel.trim() ? cfg.axisLabel.trim() : '语言',
    raw,
  }
}

export function i18nLocaleFromValues(config, values) {
  if (!config) return null
  const raw = values && values[config.axis]
  if (raw !== undefined && raw !== null && config.locales.includes(String(raw))) return String(raw)
  return config.defaultLocale
}

export function isI18nText(value, config) {
  if (!config || !isPlainObject(value)) return false
  const keys = Object.keys(value)
  if (!keys.length) return false
  const allowed = new Set(config.locales)
  let localeLike = true
  let hasConfigured = false
  for (const key of keys) {
    if (allowed.has(key)) hasConfigured = true
    // LText 可以保留其它语言（例如 locales:["en"] 时仍写 {zh,en}）
    if (!/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})?$/i.test(key)) localeLike = false
    const v = value[key]
    if (typeof v !== 'string' && typeof v !== 'number') return false
  }
  return hasConfigured || (localeLike && keys.every(key => /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})?$/i.test(key)))
}

export function resolveI18nText(value, config, locale) {
  if (!isI18nText(value, config)) return value
  const active = locale && Object.prototype.hasOwnProperty.call(value, locale) ? locale : config.defaultLocale
  if (Object.prototype.hasOwnProperty.call(value, active)) return value[active]
  for (const code of config.locales) {
    if (Object.prototype.hasOwnProperty.call(value, code)) return value[code]
  }
  if (Object.prototype.hasOwnProperty.call(value, config.defaultLocale)) return value[config.defaultLocale]
  return Object.values(value)[0]
}

/** 递归把文档中的 LText 对象解析为当前语言字符串（原地修改并返回） */
export function resolveI18nDoc(value, config, locale = null) {
  if (!config || value === null || value === undefined) return value
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      value[i] = resolveI18nDoc(value[i], config, locale)
    }
    return value
  }
  if (!isPlainObject(value)) return value
  if (isI18nText(value, config)) return resolveI18nText(value, config, locale)
  for (const key of Object.keys(value)) {
    // 顶层 i18n 配置本身（locales/default/labels...）不是待翻译内容
    const child = value[key]
    if (key === 'i18n' && isPlainObject(child)
      && ('locales' in child || 'default' in child || 'labels' in child || 'axis' in child)) continue
    value[key] = resolveI18nDoc(child, config, locale)
  }
  return value
}

/**
 * 多语言时自动追加隐藏的 locale 状态轴（已声明则沿用作者配置）。
 * 该轴会参与状态展开，但不会渲染进顶栏页签；语言切换按钮由 renderHeader 单独输出。
 */
export function injectLocaleAxis(spec, config = normalizeI18nConfig(spec)) {
  if (!spec || !config || config.locales.length <= 1) return false
  if (!isPlainObject(spec.state)) spec.state = {}
  if (!isPlainObject(spec.state.axes)) spec.state.axes = {}
  if (spec.state.axes[config.axis]) return false
  spec.state.axes[config.axis] = {
    control: 'segment',
    label: config.axisLabel,
    default: config.defaultLocale,
    options: config.locales.map(code => ({
      value: code,
      label: config.labels[code] || (code === 'zh' ? '中文' : code.toUpperCase()),
    })),
  }
  return true
}

export function i18nHiddenAxes(config) {
  return config && config.locales.length > 1 ? [config.axis] : []
}

/** 校验顶层 i18n 配置；返回错误列表 */
export function validateI18nConfig(spec) {
  const errors = []
  const raw = spec ? spec.i18n : undefined
  if (raw === undefined || raw === null || typeof raw === 'boolean') return errors
  if (!isPlainObject(raw)) {
    errors.push('i18n 必须是布尔值或对象：{ locales?, default?, labels?, axis? }')
    return errors
  }
  const allowed = new Set(['locales', 'default', 'labels', 'axis', 'axisLabel'])
  for (const key of Object.keys(raw)) {
    if (!allowed.has(key)) errors.push(`i18n: 未知字段 "${key}"`)
  }
  if (raw.locales !== undefined) {
    if (!Array.isArray(raw.locales) || !raw.locales.length) {
      errors.push('i18n.locales 必须是非空数组，如 ["zh","en"]')
    }
    else {
      const seen = new Set()
      raw.locales.forEach((item, i) => {
        const code = String(item || '').trim()
        if (!code) errors.push(`i18n.locales[${i}] 不能为空`)
        else if (seen.has(code)) errors.push(`i18n.locales 重复：${code}`)
        seen.add(code)
      })
    }
  }
  if (raw.default !== undefined) {
    const locales = Array.isArray(raw.locales) && raw.locales.length ? raw.locales.map(String) : ['zh', 'en']
    if (!locales.includes(String(raw.default))) {
      errors.push(`i18n.default "${raw.default}" 必须在 locales 中（可用：${locales.join(', ')}）`)
    }
  }
  if (raw.labels !== undefined) {
    if (!isPlainObject(raw.labels)) errors.push('i18n.labels 必须是 { 语言代码: 显示名 } 对象')
    else {
      for (const [key, value] of Object.entries(raw.labels)) {
        if (typeof value !== 'string' || !value.trim()) errors.push(`i18n.labels.${key} 必须是非空字符串`)
      }
    }
  }
  if (raw.axis !== undefined && (typeof raw.axis !== 'string' || !raw.axis.trim())) {
    errors.push('i18n.axis 必须是非空字符串')
  }
  if (raw.axisLabel !== undefined && typeof raw.axisLabel !== 'string') {
    errors.push('i18n.axisLabel 必须是字符串')
  }
  return errors
}
