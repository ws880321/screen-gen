/**
 * 状态矩阵的构建期准备。
 *
 * 把每个轴组合解成一份完整 doc：状态覆盖 → 绑定插值 → --data 覆盖 → 演示数据。
 * render / check / verify 共用同一套顺序，避免三处各写一遍。
 */

import { applyWidgetPatches, prepareDoc } from './bindings.mjs'
import { fillDemo } from './demo.mjs'
import { applyLayoutProfile, assignIds, resolveDocLayout } from './layout.mjs'
import { expandAutoLayout } from './layout-advisor.mjs'
import { applySpecPatch } from './spec-patch.mjs'
import { pageQualityIssues } from './page-quality.mjs'
import { scanSpecRanges } from './range-check.mjs'
import { analyzeState, resolveStateDoc, stateKey } from './state.mjs'
import { checkRects, validateSpec } from './validate.mjs'
import { applyPacks, sceneRecipes } from './packs.mjs'
import { applyImmersion } from './immersion.mjs'
import { applyBrandKit } from './brand-kit.mjs'
import { normalizeI18nConfig, injectLocaleAxis, resolveI18nDoc } from './i18n.mjs'

/** 默认组合排第一（它同时充当图表与组件池的基线），其余按笛卡尔积顺序 */
export function orderedCombos(state) {
  const names = state.axes.map(axis => axis.name)
  const defaultKey = stateKey(names, state.defaults)
  const combos = [
    state.defaults,
    ...state.combos.filter(values => stateKey(names, values) !== defaultKey),
  ]
  return { names, defaultKey, combos }
}

export function patchDataErrors(patch) {
  const lines = []
  for (const { id, field } of patch.unknownFields) {
    lines.push(`data.${id}.${field}: 未知字段（会被忽略；可用字段见 references/spec.md）`)
  }
  for (const { id, field } of patch.forbiddenFields || []) {
    lines.push(`data.${id}.${field}: 不能在 --data 中改写 bind，请覆盖 datasets`)
  }
  return lines
}

/**
 * @returns {Array<{key:string, values:object, doc:object, prepared:object, patch:object, patchErrors:string[]}>}
 */
export function buildStateDocs(spec, state, data, options = {}) {
  const demo = options.demo !== false
  const { names, combos } = orderedCombos(state)
  return combos.map(values => {
    const stateDoc = resolveStateDoc(spec, state, values)
    const prepared = prepareDoc(stateDoc, data, {
      stateValues: values,
      axisByName: state.axisByName,
      skipClone: true,
    })
    let patch = applyWidgetPatches(prepared.doc, data)
    let doc = patch.doc
    // 演示数据不覆盖已有字段，补完再打一次 --data 补丁保证补丁优先级最高
    if (demo) {
      doc = fillDemo(doc)
      patch = applyWidgetPatches(doc, data)
      doc = patch.doc
    }
    const patchErrors = patchDataErrors(patch)
    // spec 补丁优先级最高：在演示数据与 --data 之后应用
    if (options.specPatch) {
      const patched = applySpecPatch(doc, options.specPatch)
      doc = patched.doc
      patchErrors.push(...patched.errors.map(error => `patch: ${error}`))
    }
    return {
      key: stateKey(names, values),
      values,
      doc,
      prepared,
      patch,
      patchErrors,
    }
  })
}

/**
 * check / verify 共用的校验入口。
 * 有状态时逐组合校验并按文案去重（14 个状态容易刷屏），布局提示按组件去重；
 * 否则退回单文档校验。返回的错误/警告已经是最终文案。
 */
export function prepareForCheck(spec, data, options = {}) {
  // 先落到实际布局：check 与 render 必须看到同一套组件 id（stage.profile 会换 layout）
  spec = JSON.parse(JSON.stringify(spec))
  applyPacks(spec)
  applyBrandKit(spec)
  applyImmersion(spec)
  spec = applyLayoutProfile(spec)
  const i18nConfig = normalizeI18nConfig(spec)
  if (i18nConfig) injectLocaleAxis(spec, i18nConfig)
  const demo = options.demo !== false
  let autoLayout = null
  try {
    autoLayout = expandAutoLayout(spec, { layoutRecipe: options.layoutRecipe, preferredRecipes: sceneRecipes(spec) })
  }
  catch (e) {
    return {
      state: null,
      stateful: false,
      layoutDoc: spec,
      validation: null,
      errors: [e.message],
      warnings: [],
      infos: [],
      rectIssues: [],
      derived: [],
      autoLayout: null,
    }
  }
  assignIds(spec)
  const state = analyzeState(spec)
  const result = {
    state,
    stateful: false,
    layoutDoc: spec,
    validation: null,
    errors: [],
    warnings: [],
    infos: [],
    rectIssues: [],
    derived: [],
    autoLayout,
  }
  const applyAutoPlan = () => {
    if (!autoLayout) return
    if (autoLayout.info) result.infos.unshift(autoLayout.info)
    for (const line of autoLayout.warnings || []) result.warnings.push(line)
  }

  if (state.present && state.axes.length && state.combos.length) {
    result.stateful = true
    result.errors.push(...state.errors)
    result.warnings.push(...state.warnings)
    const seenErrors = new Set(result.errors)
    const seenWarnings = new Set(result.warnings)
    for (const line of scanSpecRanges(spec)) {
      if (seenWarnings.has(line)) continue
      seenWarnings.add(line)
      result.warnings.push(line)
    }
    for (const line of pageQualityIssues(spec, state)) {
      if (seenWarnings.has(line)) continue
      seenWarnings.add(line)
      result.warnings.push(line)
    }
    const seenInfos = new Set()
    const seenRects = new Set()
    const pushError = (line) => {
      if (seenErrors.has(line)) return
      seenErrors.add(line)
      result.errors.push(line)
    }

    // D3：不同轴组合可能收敛到同一份 doc（例如场景覆盖后字段相同），
    // 结构哈希相同就跳过重复的 validateSpec / resolveLayout。
    const seenDocs = new Set()
    buildStateDocs(spec, state, data, { demo, specPatch: options.specPatch }).forEach((item, index) => {
      for (const line of item.prepared.errors) pushError(line)
      for (const line of item.patchErrors) pushError(line)
      if (index === 0) {
        result.layoutDoc = item.doc
        result.derived = item.prepared.derived?.names || []
      }
      const docKey = JSON.stringify(item.doc)
      if (seenDocs.has(docKey)) return
      seenDocs.add(docKey)
      const validation = validateSpec(item.doc, { resolve: false, checkState: false, axisByName: state.axisByName })
      if (!result.validation) result.validation = validation
      for (const line of validation.errors) pushError(line)
      for (const line of validation.warnings) {
        if (seenWarnings.has(line)) continue
        seenWarnings.add(line)
        result.warnings.push(line)
      }
      for (const line of validation.infos) {
        if (seenInfos.has(line)) continue
        seenInfos.add(line)
        result.infos.push(line)
      }
      try {
        const resolved = resolveDocLayout(item.doc)
        for (const note of resolved.notes || []) {
          if (seenWarnings.has(note)) continue
          seenWarnings.add(note)
          result.warnings.push(note)
        }
        for (const issue of checkRects(resolved, { spec: item.doc })) {
          const key = `${issue.id}:${issue.type}:${issue.level}:${issue.message}`
          if (seenRects.has(key)) continue
          seenRects.add(key)
          result.rectIssues.push(issue)
        }
      }
      catch (e) {
        pushError(`布局求解失败：${e.message}`)
      }
    })
    applyAutoPlan()
    return result
  }

  const prepared = prepareDoc(spec, data)
  const patched = data ? applyWidgetPatches(prepared.doc, data) : null
  const dataErrors = patched ? patchDataErrors(patched) : []
  result.layoutDoc = prepared.doc
  if (options.specPatch) {
    const resultPatch = applySpecPatch(result.layoutDoc, options.specPatch)
    result.layoutDoc = resultPatch.doc
    dataErrors.push(...resultPatch.errors.map(error => `patch: ${error}`))
  }
  if (i18nConfig) resolveI18nDoc(result.layoutDoc, i18nConfig, i18nConfig.defaultLocale)
  result.validation = validateSpec(result.layoutDoc, { resolve: false })
  result.infos = result.validation.infos
  const rangeWarnings = scanSpecRanges(result.layoutDoc)
  result.warnings = [...new Set([...prepared.warnings, ...result.validation.warnings, ...rangeWarnings])]
  result.errors = [...prepared.errors, ...result.validation.errors, ...dataErrors]
  result.derived = prepared.derived?.names || []
  try {
    const resolved = resolveDocLayout(result.layoutDoc)
    result.rectIssues = checkRects(resolved, { spec: result.layoutDoc })
    for (const note of resolved.notes || []) {
      if (!result.warnings.includes(note)) result.warnings.push(note)
    }
  }
  catch (e) {
    result.errors.push(`布局求解失败：${e.message}`)
  }
  applyAutoPlan()
  return result
}
