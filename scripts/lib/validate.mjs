/**
 * spec 结构校验。
 *
 * 只做静态检查，不依赖浏览器；check.mjs 用它输出错误/警告，
 * render.mjs 在遇到 error 时拒绝渲染（--force 可跳过）。
 *
 * bind 解析默认在这里完成：校验看到的是绑定后的真实字段，
 * 而不是“有 bind 但字段为空”的假象。调用方已经解析过时传 { resolve: false }。
 */

import { checkTheme } from './a11y.mjs'
import { prepareDoc } from './bindings.mjs'
import { FX_LABELS, FX_LEVELS, resolveFx } from './effects.mjs'
import { expandAutoLayout } from './layout-advisor.mjs'
import { CONTAINER_KEYS, DSL_VERSION, SPEC_KEYS, WIDGET_KEYS, WIDGET_KEYS_BY_TYPE, nearestField } from './schema.mjs'
import { CONTAINER_TYPES, MAX_DEPTH, applyLayoutProfile, analyzeGrid, analyzeOrbit, flattenWidgets, frameForDoc, isContainer, resolveStage } from './layout.mjs'
import { findRangeIssues } from './range-check.mjs'
import { HEADER_TAB_OVERFLOW, HEADER_TAB_POSITIONS, HEADER_TAB_STYLES, resolveHeaderLayout } from './header.mjs'
import { analyzeState, resolveStateDoc } from './state.mjs'
import { CHROME_MODES, THEME_ID_ALIASES, TITLE_BAR_STYLES, SURFACE_LEVELS, isKnownTheme, resolveTheme } from './themes.mjs'
import { WIDGET_TYPES, getWidgetDef, validateWidgetData } from './widgets/index.mjs'
import { measureWidget } from './measure.mjs'
import { ICON_NAMES, isKnownIcon } from './widgets/shared.mjs'
import { STYLE_PACK_IDS, SCENE_PACK_IDS, applyPacks, isKnownStylePack, isKnownScenePack, sceneRecipes } from './packs.mjs'
import { IMMERSION_LEVELS, applyImmersion } from './immersion.mjs'
import { BRAND_FONT_PRESETS, isKnownBrandFont, applyBrandKit } from './brand-kit.mjs'
import { normalizeI18nConfig, validateI18nConfig, injectLocaleAxis, resolveI18nDoc } from './i18n.mjs'

export { isKnownWidgetField } from './schema.mjs'

/** 实际用到的系列色数量（图表按系列数，饼图按分项数） */
function usedColorCount(doc) {
  let max = 0
  for (const widget of flattenWidgets(doc?.layout)) {
    if (!widget || widget.type !== 'chart') continue
    max = Math.max(max, (widget.series || []).length, (widget.items || []).length)
  }
  return max || undefined
}

function validateDirector(spec, err) {
  const dir = spec.director
  if (!dir || typeof dir !== 'object' || Array.isArray(dir)) {
    err('director 必须是对象：{ enabled?, auto?, autoStart?, loop?, dwell?, beats? }')
    return
  }
  const allowed = new Set(['enabled', 'auto', 'autoStart', 'loop', 'dwell', 'beats'])
  for (const key of Object.keys(dir)) {
    if (!allowed.has(key)) err(`director: 未知字段 "${key}"（可用：enabled / auto / autoStart / loop / dwell / beats）`)
  }
  for (const key of ['enabled', 'auto', 'autoStart', 'loop']) {
    if (dir[key] !== undefined && typeof dir[key] !== 'boolean') err(`director.${key} 必须是布尔值`)
  }
  if (dir.dwell !== undefined && (!Number.isInteger(dir.dwell) || dir.dwell < 800 || dir.dwell > 30000)) {
    err('director.dwell 必须是 800–30000 的整数（毫秒）')
  }
  if (dir.beats === undefined) return
  if (!Array.isArray(dir.beats)) {
    err('director.beats 必须是数组')
    return
  }
  if (dir.beats.length > 24) err('director.beats 最多 24 个节拍')
  const axes = Object.fromEntries(Object.entries(spec.state?.axes || {}).map(([name, axis]) => [name, { name, ...axis }]))
  dir.beats.forEach((beat, i) => {
    if (!beat || typeof beat !== 'object' || Array.isArray(beat)) {
      err(`director.beats[${i}] 必须是对象`)
      return
    }
    for (const key of Object.keys(beat)) {
      if (!['state', 'caption', 'title', 'dwell', 'highlight', 'focus'].includes(key)) {
        err(`director.beats[${i}]: 未知字段 "${key}"`)
      }
    }
    if (beat.dwell !== undefined && (!Number.isInteger(beat.dwell) || beat.dwell < 800 || beat.dwell > 30000)) {
      err(`director.beats[${i}].dwell 必须是 800–30000 的整数`)
    }
    for (const key of ['caption', 'title', 'highlight', 'focus']) {
      if (beat[key] !== undefined && typeof beat[key] !== 'string') err(`director.beats[${i}].${key} 必须是字符串`)
    }
    if (beat.state === undefined) return
    if (!beat.state || typeof beat.state !== 'object' || Array.isArray(beat.state)) {
      err(`director.beats[${i}].state 必须是 { 轴名: 值 } 对象`)
      return
    }
    if (!Object.keys(axes).length) {
      err(`director.beats[${i}].state 需要顶层 state 轴`)
      return
    }
    for (const [axisName, value] of Object.entries(beat.state)) {
      const axis = axes[axisName]
      if (!axis) { err(`director.beats[${i}].state 未知轴 "${axisName}"`); continue }
      const ok = (axis.options || []).some(option => String(option?.value ?? option) === String(value))
      if (!ok) err(`director.beats[${i}].state.${axisName} 的值 "${value}" 不在轴选项中`)
    }
  })
}

export function validateSpec(spec, options = {}) {
  applyPacks(spec)
  applyBrandKit(spec)
  applyImmersion(spec)
  // cockpit 会在 applyLayoutProfile 中编译成 stage；先校验原始槽位字段，避免展开后漏检
  const rawLayout = spec?.layout
  const rawProfiles = spec?.layouts
  const rawProfileKey = spec?.stage?.profile && rawProfiles?.[spec.stage.profile] ? spec.stage.profile : null
  const rawState = spec?.state && typeof spec.state === 'object' ? spec.state : null
  spec = applyLayoutProfile(spec)
  const resolve = options.resolve !== false
  const errors = []
  const warnings = []
  const infos = []
  const err = msg => errors.push(msg)
  const warn = msg => warnings.push(msg)
  const validateCockpit = (node, path) => {
    if (!node || node.type !== 'cockpit') return
    for (const key of Object.keys(node)) {
      if (!CONTAINER_KEYS.has(key)) err(`DSL002: ${path}: cockpit 不支持字段 "${key}"`)
    }
    if (!node.base) err(`${path}: cockpit 缺少 base（中央主视觉组件）`)
    for (const key of ['top', 'bottom', 'left', 'right']) {
      if (node[key] !== undefined && !Array.isArray(node[key])) err(`${path}.${key} 必须是数组`)
    }
    if (node.gap !== undefined && (!Number.isFinite(node.gap) || node.gap < 0 || node.gap > 48)) {
      warn(`${path}.gap=${node.gap} 超出建议范围 0–48`)
    }
    if (node.railWidth !== undefined && (!Number.isFinite(node.railWidth) || node.railWidth < 120 || node.railWidth > 720)) {
      warn(`${path}.railWidth=${node.railWidth} 超出建议范围 120–720`)
    }
    for (const key of ['topHeight', 'bottomHeight']) {
      if (node[key] !== undefined && (!Number.isFinite(node[key]) || node[key] < 40 || node[key] > 360)) {
        warn(`${path}.${key}=${node[key]} 超出建议范围 40–360`)
      }
    }
    for (const key of ['topWidth', 'bottomWidth']) {
      if (node[key] !== undefined && (!Number.isFinite(node[key]) || node[key] < 120)) {
        warn(`${path}.${key}=${node[key]} 建议 ≥120`)
      }
    }
    if (node.wideStrategy !== undefined && !['auto', 'side-expand', 'stage-expand'].includes(node.wideStrategy)) {
      err(`${path}.wideStrategy 只能是 auto / side-expand / stage-expand`)
    }
  }
  validateCockpit(rawLayout, 'layout')
  if (rawProfileKey) validateCockpit(rawProfiles[rawProfileKey], `layouts.${rawProfileKey}`)
  if (rawState?.axes && typeof rawState.axes === 'object') {
    for (const [axisName, axis] of Object.entries(rawState.axes)) {
      (Array.isArray(axis?.options) ? axis.options : []).forEach((option, i) => {
        if (option && typeof option === 'object') validateCockpit(option.layout, `state.axes.${axisName}.options[${i}].layout`)
      })
    }
  }
  if (Array.isArray(rawState?.scenes)) {
    rawState.scenes.forEach((scene, i) => validateCockpit(scene?.layout, `state.scenes[${i}].layout`))
  }
  const i18nErrors = validateI18nConfig(spec)
  errors.push(...i18nErrors)

  if (!spec || typeof spec !== 'object') {
    return { errors: ['spec 不是对象'], warnings, infos, bindingErrors: [], applied: [], resolved: spec, theme: null }
  }
  const i18nConfig = normalizeI18nConfig(spec)
  if (i18nConfig) {
    // 校验用本地化副本，不能把调用方 spec 里的其他语言内容抹掉
    spec = JSON.parse(JSON.stringify(spec))
    injectLocaleAxis(spec, i18nConfig)
    resolveI18nDoc(spec, i18nConfig, i18nConfig.defaultLocale)
  }

  if (spec.mode !== undefined && !['contract', 'guided', 'free'].includes(spec.mode)) {
    err('mode 只能是 contract / guided / free')
  }

  // 自动布局先展开，后面的字段与组件校验看到的是真实布局树
  try {
    expandAutoLayout(spec, { layoutRecipe: options.layoutRecipe, preferredRecipes: sceneRecipes(spec) })
  }
  catch (e) {
    err(e.message)
  }

  // DSL003 / DSL060：版本必须是字符串 "1.0"；整数 1 是旧写法。
  // 缺失、非法、不支持的 major 都直接拒绝，避免旧 spec 被静默按新语义渲染。
  if (spec.version === undefined) {
    err(`DSL003: 缺少 version，当前 DSL 版本为 "${DSL_VERSION}"`)
  }
  else if (typeof spec.version !== 'string') {
    err(spec.version === 1
      ? `DSL060: version 改为字符串 "${DSL_VERSION}"（整数 1 是旧写法）`
      : `DSL003: version 必须是字符串 "${DSL_VERSION}"，当前为 ${JSON.stringify(spec.version)}`)
  }
  else if (!/^\d+\.\d+$/.test(spec.version)) {
    err(`DSL003: version 格式应为 "<major>.<minor>"，当前 "${spec.version}"`)
  }
  else if (spec.version.split('.')[0] !== '1') {
    err(`DSL003: 不支持的 version "${spec.version}"，当前仅支持 1.x`)
  }

  for (const key of Object.keys(spec)) {
    if (!SPEC_KEYS.has(key)) {
      const hint = nearestField(key, SPEC_KEYS)
      err(`DSL001: 未知顶层字段 "${key}"（不可忽略${hint ? `；是否想写 "${hint}"` : ''}）`)
    }
  }

  if (!spec.title || typeof spec.title !== 'string') err('缺少 title（大屏标题）')
  else if (spec.title.length > 30) warn(`title 过长（${spec.title.length} 字），建议不超过 16 字`)

  if (spec.stylePack !== undefined && !isKnownStylePack(spec.stylePack)) {
    const hint = typeof spec.stylePack === 'string' && spec.stylePack ? `，是否想写 "${nearestField(spec.stylePack, STYLE_PACK_IDS)}"` : ''
    err(`stylePack 未知："${spec.stylePack}"，可选：${STYLE_PACK_IDS.join(', ')}${hint}`)
  }
  if (spec.immersion !== undefined && !IMMERSION_LEVELS.includes(spec.immersion)) {
    err(`immersion 只能是 ${IMMERSION_LEVELS.join(' / ')}，当前 "${spec.immersion}"`)
  }
  if (spec.scene !== undefined && !isKnownScenePack(spec.scene)) {
    const hint = typeof spec.scene === 'string' && spec.scene ? `，是否想写 "${nearestField(spec.scene, SCENE_PACK_IDS)}"` : ''
    err(`scene 未知："${spec.scene}"，可选：${SCENE_PACK_IDS.join(', ')}${hint}`)
  }
  if (spec.brandKit !== undefined) {
    const kit = spec.brandKit
    if (!kit || typeof kit !== 'object' || Array.isArray(kit)) err('brandKit 必须是对象')
    else {
      for (const key of Object.keys(kit)) {
        if (!['name', 'nameEn', 'logo', 'mode', 'colors', 'font'].includes(key)) err(`brandKit: 未知字段 "${key}"（可用：name / nameEn / logo / mode / colors / font）`)
      }
      for (const key of ['name', 'nameEn', 'logo']) {
        if (kit[key] !== undefined && typeof kit[key] !== 'string') err(`brandKit.${key} 必须是字符串`)
      }
      if (kit.mode !== undefined && !['dark', 'light'].includes(kit.mode)) err('brandKit.mode 只能是 dark / light')
      if (kit.colors !== undefined) {
        if (!kit.colors || typeof kit.colors !== 'object' || Array.isArray(kit.colors)) err('brandKit.colors 必须是对象')
        else {
          for (const [key, value] of Object.entries(kit.colors)) {
            if (typeof value !== 'string' || !value.trim()) err(`brandKit.colors.${key} 必须是颜色字符串`)
          }
        }
      }
      if (kit.font !== undefined) {
        if (typeof kit.font === 'string') {
          if (!isKnownBrandFont(kit.font)) err(`brandKit.font 只能是 ${Object.keys(BRAND_FONT_PRESETS).join(' / ')} 或 {body,heading,numeric,display}，当前 "${kit.font}"`)
        }
        else if (!kit.font || typeof kit.font !== 'object' || Array.isArray(kit.font)) err('brandKit.font 必须是预设名或对象')
        else {
          for (const [key, value] of Object.entries(kit.font)) {
            if (!['body', 'heading', 'numeric', 'display'].includes(key)) err(`brandKit.font: 未知字段 "${key}"（可用：body / heading / numeric / display）`)
            else if (typeof value !== 'string' || !value.trim()) err(`brandKit.font.${key} 必须是非空字符串`)
          }
        }
      }
    }
  }
  if (spec.fonts !== undefined) {
    if (!Array.isArray(spec.fonts)) err('fonts 必须是数组')
    else {
      spec.fonts.forEach((entry, i) => {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) { err(`fonts[${i}] 必须是对象`); return }
        for (const key of Object.keys(entry)) {
          if (!['family', 'src', 'weight', 'style', 'license', 'unicodeRange'].includes(key)) err(`fonts[${i}]: 未知字段 "${key}"`)
        }
        if (typeof entry.family !== 'string' || !entry.family.trim()) err(`fonts[${i}].family 必须是非空字符串`)
        if (typeof entry.src !== 'string' || !/^(data:|[^:]+$)/i.test(entry.src.trim())) err(`fonts[${i}].src 只支持本地相对路径或 data: URI（离线产物不加载远程字体）`)
        if (entry.style !== undefined && !['normal', 'italic', 'oblique'].includes(entry.style)) err(`fonts[${i}].style 只能是 normal / italic / oblique`)
        if (!entry.license || typeof entry.license !== 'string') warn(`fonts[${i}] 建议填写 license（如 OFL-1.1），产物会用 meta 记录字体授权`)
      })
    }
  }
  if (spec.interaction !== undefined) {
    const it = spec.interaction
    if (!it || typeof it !== 'object' || Array.isArray(it)) err('interaction 必须是对象')
    else {
      const allowed = ['filterBar', 'crossFilter', 'drillPath', 'deepLink', 'embed', 'kiosk', 'multiSelect']
      for (const key of Object.keys(it)) {
        if (!allowed.includes(key)) err(`interaction: 未知字段 "${key}"（可用：${allowed.join(' / ')}）`)
      }
      if (it.filterBar !== undefined && typeof it.filterBar !== 'boolean' && !Array.isArray(it.filterBar)) {
        err('interaction.filterBar 必须是布尔值或 filters 数组')
      }
      if (it.crossFilter !== undefined && typeof it.crossFilter !== 'boolean' && typeof it.crossFilter !== 'string' && (typeof it.crossFilter !== 'object' || it.crossFilter === null || Array.isArray(it.crossFilter))) {
        err('interaction.crossFilter 必须是布尔值 / 组名 / { group, targets? }')
      }
      if (it.drillPath !== undefined) {
        const okArray = Array.isArray(it.drillPath) && it.drillPath.every(item => typeof item === 'string')
        const okObj = it.drillPath && typeof it.drillPath === 'object' && !Array.isArray(it.drillPath) && Array.isArray(it.drillPath.axes)
        if (!okArray && !okObj) err('interaction.drillPath 必须是轴名数组或 { axes: [...] }')
      }
      for (const key of ['deepLink', 'embed']) {
        if (it[key] !== undefined && typeof it[key] !== 'boolean') err(`interaction.${key} 必须是布尔值`)
      }
      if (it.kiosk !== undefined && typeof it.kiosk !== 'boolean' && (typeof it.kiosk !== 'object' || it.kiosk === null || Array.isArray(it.kiosk))) {
        err('interaction.kiosk 必须是布尔值或 { intervalMs }')
      }
      if (it.multiSelect !== undefined && typeof it.multiSelect !== 'boolean' && (typeof it.multiSelect !== 'object' || it.multiSelect === null || Array.isArray(it.multiSelect))) {
        err('interaction.multiSelect 必须是布尔值或 { max }')
      }
    }
  }
  if (spec.director !== undefined) validateDirector(spec, err)

  if (spec.titleStyle !== undefined && !['tick', 'underline', 'capsule', ...TITLE_BAR_STYLES].includes(spec.titleStyle)) {
    err(`titleStyle 只能是 tick / underline / capsule 或标题栏风格包 ${TITLE_BAR_STYLES.join(' / ')}，当前 "${spec.titleStyle}"`)
  }
  if (spec.header && typeof spec.header === 'object') {
    if (spec.header.style !== undefined && spec.header.style !== 'auto' && !TITLE_BAR_STYLES.includes(spec.header.style)) {
      err(`header.style 只能是 auto / ${TITLE_BAR_STYLES.join(' / ')}，当前 "${spec.header.style}"`)
    }
    if (spec.header.brand !== undefined && typeof spec.header.brand !== 'string') err('header.brand 必须是字符串')
    else if (typeof spec.header.brand === 'string' && spec.header.brand.length > 24) warn(`header.brand 过长（${spec.header.brand.length} 字）`)
    if (spec.header.logo !== undefined && typeof spec.header.logo !== 'string') err('header.logo 必须是字符串')
    if (spec.header.titleEn !== undefined && typeof spec.header.titleEn !== 'string') err('header.titleEn 必须是字符串')
    else if (typeof spec.header.titleEn === 'string' && spec.header.titleEn.length > 48) warn(`header.titleEn 过长（${spec.header.titleEn.length} 字）`)
    if (spec.header.tabs === 'inline' && spec.header.layout !== 'left') {
      warn('header.tabs:"inline" 需要配合 header.layout:"left"；当前会按标题下方页签渲染')
    }
    if (spec.header.tabs && typeof spec.header.tabs === 'object' && !Array.isArray(spec.header.tabs)) {
      const tabs = spec.header.tabs
      for (const key of Object.keys(tabs)) {
        if (!['position', 'style', 'max', 'overflow'].includes(key)) {
          err(`header.tabs: 未知字段 "${key}"，仅支持 position / style / max / overflow`)
        }
      }
      if (tabs.position !== undefined && !HEADER_TAB_POSITIONS.includes(tabs.position)) {
        err(`header.tabs.position 只能是 ${HEADER_TAB_POSITIONS.join(' / ')}，当前 "${tabs.position}"`)
      }
      if (tabs.style !== undefined && !HEADER_TAB_STYLES.includes(tabs.style)) {
        err(`header.tabs.style 只能是 ${HEADER_TAB_STYLES.join(' / ')}，当前 "${tabs.style}"`)
      }
      if (tabs.max !== undefined && (!Number.isInteger(tabs.max) || tabs.max < 1 || tabs.max > 12)) {
        err(`header.tabs.max 必须是 1–12 的整数，当前 ${JSON.stringify(tabs.max)}`)
      }
      if (tabs.overflow !== undefined && !HEADER_TAB_OVERFLOW.includes(tabs.overflow)) {
        err(`header.tabs.overflow 只能是 ${HEADER_TAB_OVERFLOW.join(' / ')}，当前 "${tabs.overflow}"`)
      }
    }
    if (Array.isArray(spec.header.chips)) {
      spec.header.chips.forEach((chip, i) => {
        if (!chip || typeof chip.label !== 'string' || !chip.label.trim()) {
          err(`header.chips[${i}] 缺少 label`)
        }
        else if (chip.label.length > 12) {
          warn(`header.chips[${i}] "${chip.label}" 超过 12 字，右上角可能溢出`)
        }
      })
    }
    const panelAxis = spec.themePanel && spec.themePanel.axis
    const headerModel = resolveHeaderLayout(spec, null, panelAxis ? [panelAxis] : [], { stage: resolveStage(spec) })
    for (const message of headerModel.warnings) warn(message)
  }
  if (spec.shell !== undefined) {
    const shell = spec.shell
    if (!shell || typeof shell !== 'object' || Array.isArray(shell)) {
      err('shell 必须是对象：{ nav, width?, bottom? }')
    }
    else {
      if (shell.nav !== undefined && !['left', 'none'].includes(shell.nav)) {
        err(`shell.nav 只能是 left / none，当前 "${shell.nav}"`)
      }
      if (shell.width !== undefined && (!Number.isFinite(Number(shell.width)) || shell.width < 110 || shell.width > 260)) {
        warn('shell.width 建议在 110–260')
      }
      if (shell.bottom !== undefined && typeof shell.bottom !== 'boolean'
        && (!shell.bottom || typeof shell.bottom !== 'object' || Array.isArray(shell.bottom))) {
        err('shell.bottom 必须是布尔值或 { left?, right?, height?, items? }')
      }
      if (shell.bottom && typeof shell.bottom === 'object' && shell.bottom.items !== undefined) {
        if (!Array.isArray(shell.bottom.items)) err('shell.bottom.items 必须是数组')
        else shell.bottom.items.forEach((item, i) => {
          if (!item || typeof item.text !== 'string' || !item.text.trim()) err(`shell.bottom.items[${i}] 缺少 text`)
          if (item?.tone !== undefined && !['accent', 'ok', 'warn', 'bad', 'info'].includes(item.tone)) {
            err(`shell.bottom.items[${i}].tone 只能是 accent / ok / warn / bad / info`)
          }
        })
      }
      const pageAxis = spec.state?.axes?.page
      if (shell.nav === 'left' && (!pageAxis || (pageAxis.control || 'segment') !== 'segment')) {
        warn('shell.nav:"left" 需要 state.axes.page 分段轴才能生成左侧导航')
      }
    }
  }
  if (!spec.state?.axes) {
    const panelWidgets = flattenWidgets(spec.layout)
    for (const widget of panelWidgets) {
      const hasPanelControls = Array.isArray(widget.panelTabs)
        || (['chart', 'media'].includes(widget.type) && Array.isArray(widget.tabs))
        || widget.panelControl !== undefined
      if (hasPanelControls) {
        err(`${widget.id || widget.type || '组件'}: panelTabs / panelControl 需要先声明 state.axes`)
      }
    }
  }
  if (spec.density !== undefined && !['comfortable', 'compact'].includes(spec.density)) {
    err(`density 只能是 comfortable / compact，当前 "${spec.density}"`)
  }
  if (spec.decor !== undefined && !['auto', 'none', 'grid', 'hex-grid', 'star', 'radar', 'mechanical', 'bezel'].includes(spec.decor)) {
    err(`decor 只能是 auto / none / grid / hex-grid / star / radar / mechanical / bezel，当前 "${spec.decor}"`)
  }

  if (spec.fx !== undefined && !FX_LEVELS.includes(spec.fx)) {
    err(`fx 只能是 ${FX_LEVELS.map(level => `${level}（${FX_LABELS[level]}）`).join(' / ')}，当前 "${spec.fx}"`)
  }

  if (spec.themePanel !== undefined) {
    const panel = spec.themePanel
    if (!panel || typeof panel !== 'object' || Array.isArray(panel)) {
      err('themePanel 必须是对象')
    }
    else {
      if (panel.enabled !== undefined && typeof panel.enabled !== 'boolean') err('themePanel.enabled 必须是布尔值')
      if (panel.shortcut !== undefined && typeof panel.shortcut !== 'string') err('themePanel.shortcut 必须是字符串，如 "Shift+T"')
      const axisName = panel.axis || 'skin'
      const axis = spec.state?.axes?.[axisName]
      if (!axis) {
        err(`themePanel.axis 指向的轴 "${axisName}" 不存在；请先声明 state.axes.${axisName}（control: "segment"）`)
      }
      else if ((axis.control || 'segment') !== 'segment') {
        err(`themePanel 只能接管 segment 轴，"${axisName}" 是 ${axis.control}`)
      }
    }
  }

  if (spec.live !== undefined) {
    const live = spec.live
    if (!live || typeof live !== 'object' || Array.isArray(live)) {
      err('live 必须是对象：{ mode, endpoint, intervalMs, pollMs, auth, fallback }')
    }
    else {
      const liveKeys = ['mode', 'endpoint', 'intervalMs', 'pollMs', 'auth', 'fallback']
      for (const key of Object.keys(live)) {
        if (!liveKeys.includes(key)) {
          const hint = nearestField(key, new Set(liveKeys))
          err(`live 未知字段 "${key}"${hint ? `；是否想写 "${hint}"` : ''}（可用：${liveKeys.join(', ')}）`)
        }
      }
      if (live.mode !== undefined && !['gateway', 'client'].includes(live.mode)) {
        err(`live.mode 只能是 gateway / client，当前 "${live.mode}"`)
      }
      if (live.endpoint !== undefined && (typeof live.endpoint !== 'string' || !live.endpoint.trim())) {
        err('live.endpoint 必须是非空字符串（URL 或相对 spec 的 JSON 文件路径）')
      }
      if (live.intervalMs !== undefined && !(typeof live.intervalMs === 'number' && live.intervalMs >= 100)) {
        err('live.intervalMs 必须是 ≥100 的毫秒数')
      }
      if (live.pollMs !== undefined && !(typeof live.pollMs === 'number' && live.pollMs >= 500)) {
        err('live.pollMs 必须是 ≥500 的毫秒数')
      }
      if (live.auth !== undefined && !['server', 'same-origin', 'none'].includes(live.auth)) {
        err('live.auth 只能是 server / same-origin / none')
      }
      if (live.fallback !== undefined && !['last-good', 'snapshot'].includes(live.fallback)) {
        err('live.fallback 只能是 last-good / snapshot')
      }
      if (live.mode === 'client') {
        if (!live.endpoint) err('live.mode:"client" 必须配置 live.endpoint（同源接口）')
        else if (/^https?:\/\//i.test(String(live.endpoint))) {
          warn('client 模式接口必须同源：绝对 URL 会被 connect-src \'self\' 拦截，请走同源代理')
        }
        if (live.auth === 'server') {
          err('client 模式不内嵌 token：live.auth 只能是 same-origin / none')
        }
        const allowed = new Set(['kpi', 'metrics', 'progress', 'text', 'chart', 'rank', 'status', 'list', 'timeline', 'table'])
        const baseLayout = spec.layout && typeof spec.layout === 'object'
          ? spec.layout
          : { type: 'row', children: Array.isArray(spec.widgets) ? spec.widgets : [] }
        // 状态 option / scene 的独立布局同样会在切状态后上屏，必须一起校验支持矩阵
        const layouts = [baseLayout]
        for (const cfg of Object.values(spec.state?.axes || {})) {
          for (const option of cfg?.options || []) {
            if (option && typeof option === 'object' && option.layout) layouts.push(option.layout)
          }
        }
        for (const scene of spec.state?.scenes || []) {
          if (scene && typeof scene === 'object' && scene.layout) layouts.push(scene.layout)
        }
        const seenWidgets = new Set()
        const allWidgets = []
        for (const layout of layouts) {
          for (const widget of flattenWidgets(layout)) {
            if (!widget || seenWidgets.has(widget)) continue
            seenWidgets.add(widget)
            allWidgets.push(widget)
          }
        }
        const unsupported = new Set()
        for (const widget of allWidgets) {
          if (!widget || !widget.type) continue
          if (!allowed.has(widget.type)) {
            unsupported.add(widget.type)
            continue
          }
          if (widget.type === 'table') {
            const label = widget.id || widget.title || 'table'
            if ((widget.scroll || 'marquee') !== 'none') {
              err(`client 模式 table 只支持 scroll:"none"（${label} 当前是 ${widget.scroll || 'marquee'}）`)
            }
            if (widget.rowClick !== undefined && widget.rowClick !== false) {
              err(`client 模式 table 不支持 rowClick（${label}）`)
            }
            if (widget.export) err(`client 模式 table 不支持 export（${label}）`)
            if (widget.rowDrill !== undefined) err(`client 模式 table 不支持 rowDrill（${label}）`)
            if (widget.groupBy !== undefined) err(`client 模式 table 不支持 groupBy（请在接口里预先分组；${label}）`)
            if (widget.highlight) err(`client 模式 table 不支持 highlight（请用 gateway；${label}）`)
            if (widget.sort) err(`client 模式 table 不支持 sort（请在接口里预先排序；${label}）`)
          }
        }
        if (unsupported.size) {
          err(`client 模式暂不支持组件：${[...unsupported].sort().join(' / ')}（请使用 gateway）`)
        }
      }
    }
  }

  let themeInfo = null
  let themeValid = !(typeof spec.theme === 'string' && spec.theme && !isKnownTheme(spec.theme))
  if (themeValid && spec.theme != null && typeof spec.theme !== 'string' && typeof spec.theme !== 'object') {
    err('theme 必须是主题 id 或对象')
    themeValid = false
  }
  if (spec.theme && typeof spec.theme === 'string' && !isKnownTheme(spec.theme)) {
    err(`未知主题 "${spec.theme}"，可选：${THEME_ID_ALIASES.join(', ')}`)
  }
  if (spec.theme && typeof spec.theme === 'object' && spec.theme.chrome !== undefined && !CHROME_MODES.includes(spec.theme.chrome)) {
    err(`theme.chrome 只能是 ${CHROME_MODES.join(' / ')}，当前 "${spec.theme.chrome}"`)
  }
  if (spec.theme && typeof spec.theme === 'object' && spec.theme.surface !== undefined && !SURFACE_LEVELS.includes(spec.theme.surface)) {
    err(`theme.surface 只能是 ${SURFACE_LEVELS.join(' / ')}，当前 "${spec.theme.surface}"`)
  }

  if (spec.stage !== undefined) {
    if (!spec.stage || typeof spec.stage !== 'object' || Array.isArray(spec.stage)) {
      err('stage 必须是对象：{ output: [宽, 高], design: [宽, 高], density }')
    }
    else {
      const stage = resolveStage(spec)
      const outputAspect = stage.outputWidth / stage.outputHeight
      const designAspect = stage.width / stage.height
      if (Math.abs(outputAspect - designAspect) > 0.01) {
        err(`stage 的 output 与 design 宽高比不一致：${stage.outputWidth}×${stage.outputHeight} vs ${stage.width}×${stage.height}；异形屏需要 layout profile`)
      }
      if (stage.outputWidth < stage.width || stage.outputHeight < stage.height) {
        warn(`stage 输出 ${stage.outputWidth}×${stage.outputHeight} 小于设计 ${stage.width}×${stage.height}，会缩小输出`)
      }
      const profile = spec.stage.profile
      if (profile && profile !== 'default' && (!spec.layouts || !spec.layouts[profile])) {
        err(`stage.profile "${profile}" 在 layouts 中没有对应布局树`)
      }
      if (stage.width !== 1920 && stage.width < 1280) {
        warn(`stage 设计宽度 ${stage.width} 偏小，可能放不下现有组件`)
      }
    }
  }
  if (spec.size && !spec.stage && (spec.size.width !== 1920 || spec.size.height !== 1080)) {
    warn('非 1920 的 size 已弃用；请使用 stage.output / stage.design')
  }

  if (spec.datasets !== undefined) {
    if (!spec.datasets || typeof spec.datasets !== 'object' || Array.isArray(spec.datasets)) {
      err('datasets 必须是对象：{ "数据集名": ... }')
    }
  }

  if (spec.widgets !== undefined) {
    if (!Array.isArray(spec.widgets)) {
      err('widgets 必须是组件数组')
    }
    else if (spec.layout && typeof spec.layout === 'object') {
      err('layout 与顶层 widgets 不能同时使用：显式布局把组件写进 layout，自动布局用 "layout": "auto" + widgets')
    }
  }
  if (spec.layout === 'auto') {
    err('layout: "auto" 需要顶层 widgets 数组且至少包含 1 个组件')
    return { errors, warnings, infos, bindingErrors: [], applied: [], resolved: spec, theme: null }
  }
  if (!spec.layout || typeof spec.layout !== 'object') {
    err('缺少 layout（显式布局树，或 "layout": "auto" + 顶层 widgets）')
    return { errors, warnings, infos, bindingErrors: [], applied: [], resolved: spec, theme: null }
  }

  // 状态矩阵本身（轴、选项、场景、组合数、drill 引用）先做一遍静态校验；
  // 调用方已经按每个状态校验过时传 { checkState: false }，避免重复报错
  const checkState = options.checkState !== false
  const state = checkState ? analyzeState(spec) : null
  if (state) {
    errors.push(...state.errors)
    warnings.push(...state.warnings)
  }
  // hero.tabs 写的是 state 轴：有 state 时校验轴名/选项，没有 state 时给提示。
  // 状态矩阵按组合逐份校验，调用方会把 axisByName 传进来（checkState=false 时靠它）。
  const stateAxisByName = options.axisByName || (checkState ? state?.axisByName : null) || null
  const statefulDoc = !!(options.axisByName || (state && state.present))

  // 解析 bind 后再做组件级校验，避免绑定字段被当成“缺数据”；
  // 有 state 时按默认值插值 {轴名}，否则路径里会残留字面量 {system}。
  let doc = spec
  let bindingErrors = []
  let applied = []
  if (resolve) {
    const target = state?.present && !state.errors.length
      ? resolveStateDoc(spec, state, state.defaults)
      : spec
    const prepared = prepareDoc(target, null, state?.present
      ? { stateValues: state.defaults, axisByName: state.axisByName }
      : {})
    doc = prepared.doc
    bindingErrors = prepared.errors
    applied = prepared.applied
    errors.push(...bindingErrors)
    warnings.push(...prepared.warnings)
  }
  // 绑定失败的组件不再重复报“将使用演示数据”，避免错误与提示互相打架
  const bindingFailed = new Set(bindingErrors.map(line => line.slice(0, line.indexOf(':'))).filter(Boolean))

  // 遍历布局树
  const ids = new Map()
  let widgetCount = 0

  const walk = (node, path, depth) => {
    if (!node || typeof node !== 'object') {
      err(`${path} 不是对象`)
      return
    }
    if (depth > MAX_DEPTH) {
      err(`${path} 嵌套超过 ${MAX_DEPTH} 层`)
      return
    }

    if (isContainer(node)) {
      for (const key of Object.keys(node)) {
        if (!CONTAINER_KEYS.has(key)) err(`DSL002: ${path}: 容器不支持字段 "${key}"（可用：${[...CONTAINER_KEYS].join(', ')}）`)
      }
      if (node.gap !== undefined && (!Number.isFinite(node.gap) || node.gap < 0 || node.gap > 48)) {
        warn(`${path}.gap=${node.gap} 超出建议范围 0–48`)
      }
      if (node.id) {
        if (ids.has(node.id)) err(`组件 id 重复：${node.id}`)
        ids.set(node.id, node)
      }
      if (node.type === 'orbit') {
        for (const key of ['areas', 'columns', 'rows', 'children']) {
          if (node[key] !== undefined) err(`${path}: orbit 不支持 "${key}"（用 center + ring）`)
        }
        const analysis = analyzeOrbit(node)
        for (const message of analysis.errors) err(`${path}: ${message}`)
        if (analysis.center) walk(analysis.center, `${path}.center`, depth + 1)
        analysis.ring.forEach((child, i) => walk(child, `${path}.ring[${i}]`, depth + 1))
        return
      }
      if (node.type === 'hero-rails') {
        if (!node.hero) err(`${path}: hero-rails 缺少 hero`)
        for (const key of ['top', 'left', 'right', 'bottom']) {
          if (node[key] !== undefined && !Array.isArray(node[key])) err(`${path}.${key} 必须是数组`)
        }
        for (const key of ['leftWidth', 'rightWidth', 'topHeight', 'bottomHeight']) {
          if (node[key] !== undefined && (!Number.isFinite(node[key]) || node[key] < 0 || node[key] > 0.45)) {
            warn(`${path}.${key}=${node[key]} 超出建议范围 0–0.45`)
          }
        }
        const left = Array.isArray(node.left) ? node.left : []
        const right = Array.isArray(node.right) ? node.right : []
        const top = Array.isArray(node.top) ? node.top : []
        const bottom = Array.isArray(node.bottom) ? node.bottom : []
        if ((node.leftWidth ?? 0.18) + (node.rightWidth ?? 0.18) >= 0.85) {
          warn(`${path}: 左右栏占比之和过大，hero 会过窄`)
        }
        if ((node.topHeight ?? 0.12) + (node.bottomHeight ?? 0.2) >= 0.8) {
          warn(`${path}: 顶部/底部占比之和过大，hero 会过矮`)
        }
        if (node.hero) walk(node.hero, `${path}.hero`, depth + 1)
        left.forEach((child, i) => walk(child, `${path}.left[${i}]`, depth + 1))
        right.forEach((child, i) => walk(child, `${path}.right[${i}]`, depth + 1))
        top.forEach((child, i) => walk(child, `${path}.top[${i}]`, depth + 1))
        bottom.forEach((child, i) => walk(child, `${path}.bottom[${i}]`, depth + 1))
        return
      }
      if (node.type === 'rail') {
        if (!Array.isArray(node.rail) || !node.rail.length) err(`${path}: rail 缺少 rail 子项`)
        else node.rail.forEach((child, i) => walk(child, `${path}.rail[${i}]`, depth + 1))
        if (node.railWidth !== undefined && (!Number.isFinite(Number(node.railWidth)) || Number(node.railWidth) < 0.1 || Number(node.railWidth) > 0.4)) {
          warn(`${path}: railWidth 建议在 0.1–0.4`)
        }
        if (!Array.isArray(node.children) || !node.children.length) err(`${path}: rail 缺少 children 主区`)
        else node.children.forEach((child, i) => walk(child, `${path}.children[${i}]`, depth + 1))
        return
      }
      if (node.type === 'layers') {
        if (node.coord !== undefined && !['body', 'stage'].includes(node.coord)) {
          err(`${path}: layers.coord 只能是 body / stage`)
        }
        if (!Array.isArray(node.children) || !node.children.length) {
          err(`${path}: layers 缺少 children`)
          return
        }
        if (node.children.length > 24) err(`${path}: layers 子项最多 24 个`)
        node.children.forEach((child, i) => {
          if (!child?.rect) err(`${path}.children[${i}]: layers 子项缺少 rect`)
          walk(child, `${path}.children[${i}]`, depth + 1)
        })
        return
      }
      if (node.type === 'stage') {
        if (!node.base) err(`${path}: stage 缺少 base（铺满内容区的底图组件）`)
        if (node.overlay !== undefined && !Array.isArray(node.overlay)) err(`${path}: stage.overlay 必须是数组`)
        if (node.base) walk(node.base, `${path}.base`, depth + 1)
        const isMapBase = node.base?.type === 'map'
        const design = resolveStage(spec)
        const length = (value, total) => {
          if (typeof value === 'number' && Number.isFinite(value)) return value
          if (typeof value === 'string' && value.trim().endsWith('%')) return (Number.parseFloat(value) / 100) * total
          return Number(value)
        }
        // 安全区是 opt-in：只有显式写 stage.safeArea 才启用遮挡校验，
        // 避免旧 stage 屏因为默认安全区突然多出 warning。
        const safe = isMapBase && node.safeArea ? node.safeArea : null
        const safeRect = safe ? {
          x: length(safe.x, design.width),
          y: length(safe.y, design.height),
          w: length(safe.w, design.width),
          h: length(safe.h, design.height),
        } : null
        ;(node.overlay || []).forEach((item, i) => {
          if (!item?.rect) err(`${path}.overlay[${i}]: 浮层缺少 rect`)
          if (safeRect && item.rect) {
            const r = {
              x: length(item.rect.x, design.width),
              y: length(item.rect.y, design.height),
              w: length(item.rect.w, design.width),
              h: length(item.rect.h, design.height),
            }
            const overlap = Math.max(0, Math.min(r.x + r.w, safeRect.x + safeRect.w) - Math.max(r.x, safeRect.x))
              * Math.max(0, Math.min(r.y + r.h, safeRect.y + safeRect.h) - Math.max(r.y, safeRect.y))
            if (overlap > 0) {
              err(`${path}.overlay[${i}]: 浮层覆盖地图主显示区（safeArea）；请把浮层移到边缘，或显式缩小 stage.safeArea`)
            }
          }
          walk(item, `${path}.overlay[${i}]`, depth + 1)
        })
        return
      }
      if (!Array.isArray(node.children) || !node.children.length) {
        err(`${path}（${node.type}）缺少 children`)
        return
      }
      if (node.type === 'grid') {
        for (const key of ['center', 'ring', 'startAngle']) {
          if (node[key] !== undefined) err(`${path}: 只有 orbit 容器支持 "${key}"`)
        }
        for (const message of analyzeGrid(node).errors) err(`${path}: ${message}`)
      }
      else {
        for (const key of ['areas', 'columns', 'rows']) {
          if (node[key] !== undefined) err(`${path}: 只有 grid 容器支持 "${key}"`)
        }
        for (const key of ['center', 'ring', 'startAngle']) {
          if (node[key] !== undefined) err(`${path}: 只有 orbit 容器支持 "${key}"`)
        }
        const allKpiRow = node.type === 'row' && node.children.every(c => c.type === 'kpi')
        const maxChildren = allKpiRow ? 10 : 6
        if (node.children.length > maxChildren && resolveStage(spec).width < 2400) warn(`${path} 有 ${node.children.length} 个子项，横向可能过挤`)
      }
      node.children.forEach((child, i) => walk(child, `${path}.children[${i}]`, depth + 1))
      return
    }

    widgetCount += 1
    const label = node.id || path

    if (node.type === 'stat') {
      err(`DSL060: ${label}: 组件类型 "stat" 已移除，改用 "kpi"`)
      return
    }
    if (!WIDGET_TYPES.includes(node.type)) {
      err(`${label}: 未知组件类型 "${node.type}"，可用：${WIDGET_TYPES.join(', ')}`)
      return
    }
    const typeKeys = WIDGET_KEYS_BY_TYPE.get(node.type)
    for (const key of Object.keys(node)) {
      // DSL060：已移除的旧写法，给比「未知字段」更明确的迁移提示
      if (key === 'routes') {
        err(`DSL060: ${label}: 字段 "routes" 已移除，改用 "links"`)
        continue
      }
      if (key === 'chart') {
        err(`DSL060: ${label}: 字段 "chart" 已移除，改用 "kind"`)
        continue
      }
      if (!WIDGET_KEYS.has(key)) {
        const hint = nearestField(key, WIDGET_KEYS)
        err(`DSL002: ${label}: 未知字段 "${key}"（会造成数据被忽略并回退到演示数据${hint ? `；是否想写 "${hint}"` : ''}）`)
        continue
      }
      // stateAxis 的类型限制由 state.mjs 结合轴声明给出更精确的错误
      if (key === 'stateAxis') continue
      if (typeKeys && !typeKeys.has(key)) {
        const owners = [...WIDGET_KEYS_BY_TYPE.entries()]
          .filter(([, keys]) => keys.has(key))
          .map(([type]) => type)
        err(`DSL002: ${label}: 字段 "${key}" 只有 ${owners.join(' / ')} 组件支持，当前 ${node.type}`)
      }
    }
    if (node.type === 'hero' && Array.isArray(node.tabs) && node.tabs.length) {
      if (!statefulDoc) {
        warn(`${label}: hero.tabs 需要顶层 state 轴才能切换，当前不会响应点击`)
      }
      else if (stateAxisByName) {
        node.tabs.forEach((tab, i) => {
          if (!tab || typeof tab.axis !== 'string' || !tab.axis) return
          const axis = stateAxisByName.get(tab.axis)
          if (!axis) {
            err(`${label}: hero.tabs[${i}].axis "${tab.axis}" 未在 state.axes 中声明`)
            return
          }
          const pool = new Set()
          for (const option of axis.options || []) pool.add(String(option.value))
          if (axis.optionsByParent) {
            for (const list of axis.optionsByParent.values()) {
              for (const option of list) pool.add(String(option.value))
            }
          }
          if (pool.size && !pool.has(String(tab.value))) {
            err(`${label}: hero.tabs[${i}].value "${tab.value}" 不是轴 "${tab.axis}" 的选项`)
          }
        })
      }
    }
    if (!CONTAINER_TYPES.has(node.type) && node.type !== 'text' && getWidgetDef(node.type)?.needsTitle && !node.title) {
      warn(`${label}: ${node.type} 建议设置 title（面板标题）`)
    }
    if (node.icon !== undefined && !isKnownIcon(node.icon)) {
      err(`${label}: 未知图标 "${node.icon}"，可用：${ICON_NAMES.join(', ')}`)
    }
    if (node.trend !== undefined) {
      const trend = node.trend
      if (!trend || typeof trend !== 'object' || Array.isArray(trend)) {
        err(`${label}: trend 必须是对象 { value, unit?, label?, good? }`)
      }
      else {
        for (const key of Object.keys(trend)) {
          if (!['value', 'unit', 'label', 'good'].includes(key)) err(`${label}: trend 不支持字段 "${key}"（可用：value, unit, label, good）`)
        }
        if (!Number.isFinite(trend.value)) err(`${label}: trend.value 必须是数字`)
        if (trend.unit !== undefined && typeof trend.unit !== 'string') err(`${label}: trend.unit 必须是字符串`)
        if (trend.label !== undefined && typeof trend.label !== 'string') err(`${label}: trend.label 必须是字符串`)
        if (trend.good !== undefined && typeof trend.good !== 'boolean') err(`${label}: trend.good 必须是布尔值`)
        if (typeof trend.label === 'string' && trend.label.length > 12) warn(`${label}: trend.label 过长（${trend.label.length} 字），标题栏会挤`)
      }
    }
    if (node.chip !== undefined) {
      if (typeof node.chip !== 'string' || !node.chip.trim()) err(`${label}: chip 必须是非空字符串`)
      else if (node.chip.length > 12) warn(`${label}: chip 过长（${node.chip.length} 字），标题栏会挤`)
    }
    if (node.badge !== undefined) {
      if (typeof node.badge !== 'string' || !node.badge.trim()) err(`${label}: badge 必须是非空字符串`)
      else if (node.badge.length > 10) warn(`${label}: badge 过长（${node.badge.length} 字）`)
    }
    if (node.badgeTone !== undefined && !['accent', 'ok', 'warn', 'bad', 'info'].includes(node.badgeTone)) {
      err(`${label}: badgeTone 只能是 accent / ok / warn / bad / info，当前 "${node.badgeTone}"`)
    }
    if (node.iconVariant !== undefined && !['linear', 'duotone'].includes(node.iconVariant)) {
      err(`${label}: iconVariant 只能是 linear / duotone，当前 "${node.iconVariant}"`)
    }
    if (node.mapHero !== undefined && typeof node.mapHero !== 'boolean') {
      err(`${label}: mapHero 必须是布尔值`)
    }
    if (node.density !== undefined && !['comfortable', 'compact'].includes(node.density)) {
      err(`${label}: density 只能是 comfortable / compact，当前 "${node.density}"`)
    }
    if (node.priority !== undefined && (!Number.isInteger(node.priority) || node.priority < 1 || node.priority > 9)) {
      err(`${label}: priority 必须是 1–9 的整数，当前 ${JSON.stringify(node.priority)}`)
    }
    if (node.panel !== undefined && !['solid', 'translucent', 'none'].includes(node.panel)) {
      err(`${label}: panel 只能是 solid / translucent / none，当前 "${node.panel}"`)
    }
    if (node.decor !== undefined && !['default', 'wing-frame'].includes(node.decor)) {
      err(`${label}: decor 只能是 default / wing-frame，当前 "${node.decor}"`)
    }
    if (node.bleed !== undefined && typeof node.bleed !== 'boolean') {
      err(`${label}: bleed 必须是布尔值`)
    }
    if (node.rect !== undefined && (!node.rect || typeof node.rect !== 'object' || Array.isArray(node.rect))) {
      err(`${label}: rect 必须是 { x, y, w, h } 对象`)
    }
    if (node.chipTone !== undefined && !['accent', 'ok', 'warn', 'bad'].includes(node.chipTone)) {
      err(`${label}: chipTone 只能是 accent / ok / warn / bad，当前 "${node.chipTone}"`)
    }
    if (node.tooltip !== undefined && node.type !== 'map') {
      err(`${label}: tooltip 仅支持 map 组件（${node.type} 不渲染地图悬浮窗）`)
    }
    if (node.title && String(node.title).length > 24) {
      warn(`${label}: title 过长（${String(node.title).length} 字）`)
    }
    if (node.id) {
      if (ids.has(node.id)) err(`组件 id 重复：${node.id}`)
      ids.set(node.id, node)
    }
    else {
      warn(`${path}: 缺少 id（渲染时会自动生成，但无法用 --data 覆盖）`)
    }

    if (!bindingFailed.has(String(label))) {
      validateWidgetData(node, label, { err, warn, info: msg => infos.push(msg) })
    }
  }

  walk(doc.layout, 'layout', 1)

  // 数值范围：datasets / derive 输出里的占比类百分比统一限制 0–100
  if (doc.datasets && typeof doc.datasets === 'object') {
    for (const line of findRangeIssues(doc.datasets, 'datasets')) warn(line)
  }

  // 主题校验放在组件遍历之后：知道实际用了几个系列色，色盲/对比度提示才不会指向没上屏的颜色
  if (themeValid) {
    try {
      const theme = resolveTheme(spec.theme)
      const a11y = checkTheme(theme, { colorCount: usedColorCount(doc) })
      errors.push(...a11y.errors)
      warnings.push(...a11y.warnings)
      infos.push(...a11y.infos)
      themeInfo = { id: theme.id, label: theme.label, ...a11y.metrics }
      // 主题色板固定 6 色，超出后 palette() 会从头复用，相邻系列容易撞色
      const paletteSize = (theme.colors || []).length
      if (paletteSize > 0) {
        for (const widget of flattenWidgets(doc.layout)) {
          if (widget.type !== 'chart') continue
          const need = Math.max(
            Array.isArray(widget.series) ? widget.series.filter(s => s && s.color === undefined).length : 0,
            Array.isArray(widget.items) ? widget.items.filter(it => it && it.color === undefined).length : 0,
          )
          if (need > paletteSize) {
            warn(`${widget.id || widget.title || 'chart'}: ${need} 个系列/条目超过主题色板 ${paletteSize} 色，第 ${paletteSize + 1} 项起会循环复用颜色；可给元素写 color 或减少分类`)
          }
        }
      }
    }
    catch (e) {
      err(`主题解析失败：${e.message}`)
    }
  }

  const heroFirstLayout = ['stage', 'hero-rails', 'orbit'].includes(spec.layout?.type)
  if (heroFirstLayout) {
    // hero-first：主视觉 + 少量大面板，不再要求堆到 18–28 个等权组件
    if (widgetCount > 12) warn(`主视觉布局组件 ${widgetCount} 个，hero-first 建议保留 6–12 个可见面板（其余下沉到详情/分页）`)
    else if (widgetCount < 4) warn(`组件数量只有 ${widgetCount} 个，主视觉布局也至少建议 4 个（主视觉 + 2–3 个数据面板）`)
    else infos.push(`hero-first 布局：${widgetCount} 个组件，主视觉 + 少量大面板`)
  }
  else if (widgetCount < 4) warn(`组件数量只有 ${widgetCount} 个，大屏建议 8–20 个`)
  else if (widgetCount > 30) warn(`组件数量 ${widgetCount} 个，可能过密（建议 ≤ 24）`)
  else if (widgetCount < 6 || widgetCount > 24) infos.push(`组件数量 ${widgetCount}，常见区间 8–20`);

  // 效果档位是性能旋钮：intense 下每个面板都有描边流光+扫光，面板太多会明显掉帧
  let effectiveFx = spec.fx
  try {
    effectiveFx = resolveFx({ fx: spec.fx }, resolveTheme(spec.theme))
  }
  catch { /* 主题错误前面已经报过 */ }
  if (effectiveFx === 'intense' && widgetCount > 18) {
    warn(`fx=intense 且组件 ${widgetCount} 个，描边流光与扫光开销较大；低端设备建议加 "fx": "standard"`)
  }

  const widgets = flattenWidgets(doc.layout)
  const types = new Set(widgets.map(w => w.type))
  if (!types.has('kpi') && !types.has('stat')) warn('没有 KPI 指标卡，大屏通常需要一个数字概览区')
  if (!types.has('chart') && !types.has('map') && !types.has('globe') && !types.has('scene') && !types.has('figure') && !types.has('hero')) warn('没有图表或地图，信息密度可能不足')
  if (widgets.length > 3 && types.size === 1) warn('所有组件类型相同，视觉层次会偏平')

  // 同一份数据被不同组件筛选成不同维度时提示一下：常见于“总览 + 排行 + 明细”混用不同口径
  const dims = []
  for (const widget of widgets) {
    let values = null
    let kind = ''
    if (widget.type === 'chart' && Array.isArray(widget.categories)) {
      values = widget.categories.map(value => String(value))
      kind = '分类'
    }
    else if (['rank', 'progress', 'status', 'list'].includes(widget.type) && Array.isArray(widget.items)) {
      values = widget.items.map(item => String(item?.name ?? '')).filter(Boolean)
      kind = '条目'
    }
    if (values && values.length >= 3) {
      const unique = new Set(values)
      if (unique.size >= 3) {
        dims.push({ id: widget.id || widget.title || widget.type, kind, values: unique, size: unique.size })
      }
    }
  }
  let dimensionInfos = 0
  for (let i = 0; i < dims.length && dimensionInfos < 3; i += 1) {
    for (let j = i + 1; j < dims.length && dimensionInfos < 3; j += 1) {
      const a = dims[i]
      const b = dims[j]
      if (a.size === b.size) continue
      const [small, large] = a.size < b.size ? [a, b] : [b, a]
      if (![...small.values].every(value => large.values.has(value))) continue
      infos.push(
        `「${small.id}」的${small.kind}只覆盖「${large.id}」中的 ${small.size}/${large.size} 项，确认是否为有意筛选`,
      )
      dimensionInfos += 1
    }
  }

  return { errors, warnings, infos, bindingErrors, applied, resolved: doc, theme: themeInfo }
}

/**
 * 布局求解后，按真实矩形再检查一次最小尺寸与溢出风险。
 * 返回 [{ id, type, w, h, level, message }]
 */
export function checkRects(resolved, chrome = null) {
  const issues = []
  for (const { node, rect } of resolved) {
    const min = getWidgetDef(node.type)?.minSize
    if (min && (rect.w < min[0] || rect.h < min[1])) {
      issues.push({
        id: node.id,
        type: node.type,
        level: 'warn',
        message: `实际尺寸 ${Math.round(rect.w)}×${Math.round(rect.h)} 小于建议最小值 ${min[0]}×${min[1]}，内容可能被截断`,
      })
    }
    if (rect.w < 40 || rect.h < 30) {
      issues.push({
        id: node.id,
        type: node.type,
        level: 'warn',
        message: `实际尺寸 ${Math.round(rect.w)}×${Math.round(rect.h)} 过小`,
      })
    }
    // 地图按短边等比缩放：横条/竖条格子会把地图压成一小块，两边全空。
    // stage 的 bleed 底图由安全区控制，不参与这条判断。
    if (node.type === 'map' && !node.bleed && rect.h > 0) {
      const aspect = rect.w / rect.h
      if (aspect > 2.2) {
        issues.push({
          id: node.id,
          type: 'map',
          level: 'warn',
          message: `地图面板 ${Math.round(rect.w)}×${Math.round(rect.h)}（长宽比 ${aspect.toFixed(1)}:1）过扁，地图会按短边缩小、左右留白；建议让地图跨两行或收窄所在列（目标 1.2–1.6:1）`,
        })
      }
      else if (aspect < 0.62) {
        issues.push({
          id: node.id,
          type: 'map',
          level: 'warn',
          message: `地图面板 ${Math.round(rect.w)}×${Math.round(rect.h)}（长宽比 ${aspect.toFixed(1)}:1）过窄，地图会按短边缩小、上下留白；建议让地图跨两列或降低所在行高（目标 1.2–1.6:1）`,
        })
      }
    }
    // 数据条数超过可视容量时提醒：table 走马灯/分页能看全，rank/list 等只显示前 N 条
    const capacity = getWidgetDef(node.type)?.capacity?.(node, rect)
    if (capacity && !capacity.scrolls) {
      const count = Array.isArray(node.rows)
        ? node.rows.length
        : Array.isArray(node.items)
          ? node.items.length
          : Array.isArray(node.tasks)
            ? node.tasks.length
            : Array.isArray(node.groups)
              ? Math.max(0, ...node.groups.map(group => (group?.items || []).length))
              : 0
      if (count > capacity.visible) {
        const measured = measureWidget(node)
        const hint = measured.preferred.h > rect.h
          ? `；按内容估算建议高度 ≥ ${measured.preferred.h}px（当前 ${Math.round(rect.h)}px，${measured.reason}）`
          : ''
        issues.push({
          id: node.id,
          type: node.type,
          level: 'warn',
          message: `有 ${count} 条数据，当前尺寸最多显示 ${capacity.visible} 条，其余不会显示（放大组件或拆分${hint}）`,
        })
      }
    }
  }
  // V2 视觉门禁：主次面板面积比不足时，画面会回到“所有卡片一样大”的模板感。
  // 只统计真正的数据面板，排除 KPI、文本和装饰件。
  const dataTypes = new Set(['chart', 'map', 'table', 'rank', 'status', 'list', 'progress', 'timeline', 'metrics'])
  const areas = resolved
    .filter(({ node }) => dataTypes.has(node.type))
    .map(({ node, rect }) => ({ id: node.id || node.type, area: rect.w * rect.h }))
    .sort((a, b) => b.area - a.area)
  if (areas.length >= 4 && areas[1].area > 0) {
    const ratio = areas[0].area / areas[1].area
    if (ratio < 1.5) {
      const byId = new Map(resolved.map(({ node, rect }) => [node.id || node.type, rect]))
      const largest = byId.get(areas[0].id)
      const second = byId.get(areas[1].id)
      const sizeText = largest && second
        ? `最大「${areas[0].id}」${Math.round(largest.w)}×${Math.round(largest.h)} vs 次大「${areas[1].id}」${Math.round(second.w)}×${Math.round(second.h)}`
        : ''
      issues.push({
        id: areas[0].id,
        type: 'layout',
        level: 'warn',
        message: `主次面板面积比仅 ${ratio.toFixed(2)}（建议 ≥1.5），画面容易缺少视觉锚点`
          + `${sizeText ? `（${sizeText}）` : ''}；建议把主面板权重提高到 1.8–2.2，或收窄/合并次大面板`,
      })
    }
  }
  if (chrome?.spec) {
    issues.push(...checkHeroRects(chrome.spec, resolved))
    issues.push(...checkChromeRects(chrome.spec, resolved))
  }
  return issues
}

/** 主视觉布局审计：hero-first 布局里主视觉必须足够大，不能被等权卡片淹没 */
function checkHeroRects(spec, resolved) {
  const layoutType = spec?.layout?.type
  if (!['stage', 'hero-rails', 'orbit'].includes(layoutType)) return []
  const heroTypes = new Set(['map', 'globe', 'image', 'scene', 'figure', 'hero'])
  const entries = resolved.map(({ node, rect }) => ({ node, rect, area: rect.w * rect.h }))
  const hero = entries.filter(({ node }) => heroTypes.has(node?.type)).sort((a, b) => b.area - a.area)[0]
  if (!hero || !hero.area) return []
  const issues = []
  const stage = resolveStage(spec)
  const body = frameForDoc(spec).body
  const bodyArea = Math.max(1, body.w * body.h)
  const minShare = layoutType === 'orbit' ? 0.11 : (layoutType === 'hero-rails' ? 0.24 : 0.42)
  const share = hero.area / bodyArea
  if (share < minShare) {
    issues.push({
      id: hero.node.id || hero.node.type,
      type: 'layout',
      level: 'warn',
      message: `主视觉「${hero.node.id || hero.node.type}」仅占内容区 ${(share * 100).toFixed(0)}%（建议 ≥${Math.round(minShare * 100)}%），会显得主视觉只是普通面板；请加大 hero 权重或减少侧栏宽度`,
    })
  }
  const others = entries.filter(({ node, area }) => node && !heroTypes.has(node.type) && area > 0).sort((a, b) => b.area - a.area)
  if (others.length && others[0].area > hero.area * 1.25) {
    issues.push({
      id: hero.node.id || hero.node.type,
      type: 'layout',
      level: 'warn',
      message: `主视觉「${hero.node.id || hero.node.type}」面积小于次大面板「${others[0].node.id || others[0].node.type}」，视觉中心被抢；请提高 hero 权重到 1.8–2.2`,
    })
  }
  return issues
}

/** 头部/页签与内容区的碰撞检查（页签不在 resolved 里，按固定带高估算） */
function checkChromeRects(spec, resolved) {
  if (!resolved.length) return []
  const issues = []
  const stage = resolveStage(spec)
  const axes = Object.entries(spec.state?.axes || {}).map(([name, axis]) => ({ name, ...axis }))
  const segments = axes.filter(axis => (axis.control || 'segment') === 'segment')
  const bottom = segments.filter(axis => axis.nav === 'bottom'
    || (spec.header?.tabs === 'bottom' && axis.nav === 'center'))
  const top = segments.filter(axis => !bottom.includes(axis))
  const contentTop = Math.min(...resolved.map(({ rect }) => rect.y))
  const contentBottom = Math.max(...resolved.map(({ rect }) => rect.y + rect.h))
  const bodyTop = frameForDoc(spec).body.y
  if (top.length && contentTop < bodyTop) {
    issues.push({
      id: 'header-tabs',
      type: 'layout',
      level: 'warn',
      message: `首排内容顶部 y=${Math.round(contentTop)} 与顶部页签间距不足，建议内容区从 y≥${bodyTop} 开始，或把页签改为 nav:"bottom"`,
    })
  }
  if (bottom.length) {
    const navTop = stage.height - 90
    if (contentBottom > navTop + 1) {
      issues.push({
        id: 'header-tabs',
        type: 'layout',
        level: 'warn',
        message: `内容区底部 y=${Math.round(contentBottom)} 压到底部导航带（顶部 ${navTop}），请缩短内容或改用顶部页签`,
      })
    }
  }
  return issues
}
