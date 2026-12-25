/**
 * StylePack × ScenePack：高层策展预设。
 *
 * StylePack 回答“怎么长”：主题/材质/标题栏/装饰/动效档位；
 * ScenePack 回答“怎么排”：优先自动布局配方与头部对齐方式。
 * 只映射到现有字段，不引入第二套渲染器；显式字段始终优先。
 */

export const STYLE_PACKS = {
  'hologram-command': {
    id: 'hologram-command',
    label: '全息指挥中心',
    description: '深空蓝全息面板 + HUD 切角 + 网格舞台 + 扫描式动效（经典头部）',
    theme: { preset: 'deep-space', chrome: 'hud', mapSkin: 'hologram', panelFrame: 'hud' },
    fx: 'intense',
    decor: 'grid',
    motion: { preset: 'scan' },
  },
  'orbit-core': {
    id: 'orbit-core',
    label: '深空轨道中枢',
    description: '紫曜深空 + 轨道光环 + 星野舞台 + 扫描式动效',
    theme: { preset: 'violet', chrome: 'classic', mapSkin: 'neon', panelFrame: 'glass' },
    headerStyle: 'line-glow',
    fx: 'intense',
    decor: 'star',
    motion: { preset: 'scan' },
  },
  'industrial-twin': {
    id: 'industrial-twin',
    label: '工业数字孪生',
    description: '工业金属材质 + 切角 HUD + 机械边框 + 手绘式动效',
    theme: { preset: 'industrial-energy', chrome: 'hud', mapSkin: 'industrial', panelFrame: 'industrial' },
    headerStyle: 'auto',
    fx: 'intense',
    decor: 'mechanical',
    motion: { preset: 'brush' },
  },
  'city-one-map': {
    id: 'city-one-map',
    label: '城市一张图',
    description: '低碳能源绿 + 地形地图 + 网格舞台 + 标准动效',
    theme: { preset: 'carbon-green-energy', chrome: 'classic', mapSkin: 'terrain', panelFrame: 'glass' },
    headerStyle: 'line-glow',
    fx: 'standard',
    decor: 'grid',
    motion: { preset: 'brush' },
  },
  'launch-stage': {
    id: 'launch-stage',
    label: '科技发布会',
    description: '石墨极简 + 无装饰舞台 + 大留白 + 扫描揭示',
    theme: { preset: 'graphite-green', chrome: 'classic', mapSkin: 'neon', panelFrame: 'minimal' },
    headerStyle: 'line-glow',
    fx: 'standard',
    decor: 'none',
    motion: { preset: 'scan' },
  },
  'editorial-paper': {
    id: 'editorial-paper',
    label: '轻奢数据编辑风',
    description: '纸感编辑 + 宋体标题/衬线数字 + 出版式面板 + 淡入动效',
    theme: { preset: 'light-paper', chrome: 'classic', mapSkin: 'paper', panelFrame: 'print' },
    headerStyle: 'light-clean',
    fx: 'calm',
    decor: 'none',
    motion: { preset: 'fade' },
  },
  // v8：参考 2456 的 6 套骨架（左右 3 层 × 中间主视觉区）对应风格包
  'gov-blue': {
    id: 'gov-blue',
    label: '政务蓝',
    description: '浅色政务蓝 + 切角翼头部 + 网格舞台 + 淡入动效',
    theme: { preset: 'light-business', accent: '#2563eb', accent2: '#0369a1', chrome: 'classic', mapSkin: 'light', panelFrame: 'glass' },
    headerStyle: 'wing',
    fx: 'calm',
    decor: 'grid',
    motion: { preset: 'fade' },
  },
  'mech-tech-blue': {
    id: 'mech-tech-blue',
    label: '机械科技蓝',
    description: '深空科技蓝 + HUD 框头部 + 工业面板 + 沙盘地图 + 机械边框',
    theme: { preset: 'deep-space', accent: '#38bdf8', accent2: '#60a5fa', chrome: 'hud', mapSkin: 'sandbox', panelFrame: 'industrial' },
    headerStyle: 'hud-frame',
    fx: 'standard',
    decor: 'mechanical',
    motion: { preset: 'scan' },
  },
  'stage-violet-gold': {
    id: 'stage-violet-gold',
    label: '舞台紫金',
    description: '紫曜深空 + 斜切底板头部 + 星野舞台 + 霓虹路网地图',
    theme: { preset: 'violet', accent: '#c084fc', accent2: '#f5cf6b', chrome: 'hud', mapSkin: 'neon-grid', panelFrame: 'glass' },
    headerStyle: 'chevron',
    fx: 'intense',
    decor: 'star',
    motion: { preset: 'scan' },
  },
  'biz-amber-gold': {
    id: 'biz-amber-gold',
    label: '商务琥珀金',
    description: '深蓝鎏金 + 斜切缎带头部 + 工业金地图 + 手绘式动效',
    theme: { preset: 'deep-blue-gold', chrome: 'hud', mapSkin: 'industrial', panelFrame: 'hud' },
    headerStyle: 'bevel-ribbon',
    fx: 'intense',
    decor: 'grid',
    motion: { preset: 'brush' },
  },
  'eco-scene-teal': {
    id: 'eco-scene-teal',
    label: '环保实景青',
    description: '低碳能源绿 + 线性光环头部 + 地形地图 + 实景底图骨架',
    theme: { preset: 'carbon-green-energy', chrome: 'classic', mapSkin: 'terrain', panelFrame: 'glass' },
    headerStyle: 'line-glow',
    fx: 'standard',
    decor: 'grid',
    motion: { preset: 'brush' },
  },
  'hud-cyan-linear': {
    id: 'hud-cyan-linear',
    label: '线性 HUD 青',
    description: '深海青 + HUD 框头部 + 全息地图 + 切角面板 + 扫描式动效',
    theme: { preset: 'deep-sea-cyan', chrome: 'hud', mapSkin: 'hologram', panelFrame: 'hud' },
    headerStyle: 'hud-frame',
    fx: 'intense',
    decor: 'grid',
    motion: { preset: 'scan' },
  },
  // v8.2：为 2.5D / 浅色 BI / 暗蓝青紫主题补齐风格包
  'twin-indigo': {
    id: 'twin-indigo',
    label: '2.5D 智算孪生',
    description: '蓝紫橙光 + HUD 框头部 + 斜视沙盘 + 机械边框 + 扫描式动效',
    theme: { preset: 'indigo-orange', chrome: 'hud', mapSkin: 'sandbox', panelFrame: 'hud' },
    headerStyle: 'hud-frame',
    fx: 'standard',
    decor: 'mechanical',
    motion: { preset: 'scan' },
  },
  'twin-teal-violet': {
    id: 'twin-teal-violet',
    label: '2.5D 能源孪生',
    description: '蓝绿淡紫 + 斜切底板头部 + 全息地图 + 玻璃面板 + 扫描式动效',
    theme: { preset: 'teal-violet', chrome: 'hud', mapSkin: 'hologram', panelFrame: 'glass' },
    headerStyle: 'chevron',
    fx: 'standard',
    decor: 'grid',
    motion: { preset: 'scan' },
  },
  'light-bi-clean': {
    id: 'light-bi-clean',
    label: '浅色 BI 简报',
    description: '浅色 BI 白底 + 斜切底板头部 + 纸感面板 + 浅色点阵地图 + 淡入动效',
    theme: { preset: 'light-bi', chrome: 'classic', mapSkin: 'dots', panelFrame: 'print' },
    headerStyle: 'chevron',
    fx: 'calm',
    decor: 'grid',
    motion: { preset: 'fade' },
  },
  'editorial-ink': {
    id: 'editorial-ink',
    label: '墨韵报刊',
    description: '暖纸底 + 衬线标题 + 墨红强调 + 极轻阴影 + 淡入动效',
    theme: { preset: 'editorial-ink', chrome: 'classic', mapSkin: 'paper', panelFrame: 'print' },
    headerStyle: 'light-clean',
    fx: 'calm',
    decor: 'none',
    motion: { preset: 'fade' },
  },
  'swiss-grid': {
    id: 'swiss-grid',
    label: '瑞士网格',
    description: '白底硬边 + Helvetica 无衬线 + 红黑强调 + 零圆角零模糊 + 淡入动效',
    theme: { preset: 'swiss-grid', chrome: 'classic', mapSkin: 'light', panelFrame: 'minimal' },
    headerStyle: 'light-clean',
    fx: 'calm',
    decor: 'none',
    motion: { preset: 'fade' },
  },
  'ink-wash': {
    id: 'ink-wash',
    label: '东方水墨',
    description: '宣纸底 + 朱砂印章红 + 墨绿 + 衬线标题 + 纸感极简',
    theme: { preset: 'ink-wash', chrome: 'classic', mapSkin: 'paper', panelFrame: 'minimal' },
    headerStyle: 'light-clean',
    fx: 'calm',
    decor: 'none',
    motion: { preset: 'fade' },
  },
  'dark-luxury': {
    id: 'dark-luxury',
    label: '深色奢华',
    description: '黑曜石底 + 鎏金强调 + 衬线标题 + 金属材质 + 淡入动效',
    theme: { preset: 'dark-luxury', chrome: 'classic', mapSkin: 'industrial', panelFrame: 'minimal' },
    headerStyle: 'metal',
    fx: 'calm',
    decor: 'none',
    motion: { preset: 'fade' },
  },
  'blueprint': {
    id: 'blueprint',
    label: '技术蓝图',
    description: '蓝图网格 + 等宽数字 + 虚线边框 + 青白标注线 + 扫描动效',
    theme: { preset: 'blueprint', chrome: 'classic', mapSkin: 'neon', panelFrame: 'glass' },
    headerStyle: 'line-glow',
    fx: 'standard',
    decor: 'grid',
    motion: { preset: 'scan' },
  },
  'navy-cyan-grid': {
    id: 'navy-cyan-grid',
    label: '暗蓝青紫网格',
    description: '暗蓝青紫 + HUD 框头部 + 霓虹路网地图 + 切角面板 + 扫描式动效',
    theme: { preset: 'navy-cyan', chrome: 'hud', mapSkin: 'neon-grid', panelFrame: 'hud' },
    headerStyle: 'hud-frame',
    fx: 'intense',
    decor: 'grid',
    motion: { preset: 'scan' },
  },
}

export const SCENE_PACKS = {
  'city-command-hero': {
    id: 'city-command-hero',
    label: '城市指挥主视觉',
    description: '满屏地图主视觉 + 顶部 KPI dock + 左右 HUD 侧栏',
    recipes: ['map-hero', 'map-center', 'ops-command'],
    headerLayout: 'center',
  },
  'regional-command': {
    id: 'regional-command',
    label: '区域运行指挥',
    description: '地图居中 + 告警列表/排行 + 状态墙 + 底部明细',
    recipes: ['ops-command', 'map-center', 'business-overview'],
    headerLayout: 'center',
  },
  'executive-bento': {
    id: 'executive-bento',
    label: '经营总览便当格',
    description: '非对称 Bento 网格 + 主视觉跨区 + 底部明细带',
    recipes: ['bento', 'business-overview', 'chart-matrix'],
    headerLayout: 'left',
  },
  'editorial-report': {
    id: 'editorial-report',
    label: '编辑风汇报',
    description: '左标题/结论栏 + 右侧大主图 + 少量数据卡',
    recipes: ['editorial-split', 'business-overview'],
    headerLayout: 'left',
  },
  'digital-twin-stage': {
    id: 'digital-twin-stage',
    label: '数字孪生舞台',
    description: '场景/地图主视觉 + 中央舞台 + 左右信息轨',
    recipes: ['isometric', 'map-hero', 'hero-orbit'],
    headerLayout: 'center',
  },
  'globe-stage': {
    id: 'globe-stage',
    label: '全球业务舞台',
    description: '地球铺满舞台 + 顶部 KPI + 两侧 HUD',
    recipes: ['globe-hero', 'hero-orbit'],
    headerLayout: 'center',
  },
  'image-stage': {
    id: 'image-stage',
    label: '影像主视觉舞台',
    description: '实景/视频铺满舞台 + 透明叠层与 HUD',
    recipes: ['image-hero', 'hero-orbit'],
    headerLayout: 'center',
  },
  'launch-reveal': {
    id: 'launch-reveal',
    label: '发布会揭示',
    description: '大留白 + 中心主视觉/大数字 + 少量关键面板',
    recipes: ['hero-orbit', 'image-hero', 'isometric', 'editorial-split', 'business-overview'],
    headerLayout: 'center',
  },
  'chart-briefing': {
    id: 'chart-briefing',
    label: '图表简报',
    description: 'KPI 条 + 主趋势图放大 + 次图矩阵',
    recipes: ['chart-matrix', 'business-overview'],
    headerLayout: 'center',
  },
}

export const STYLE_PACK_IDS = Object.keys(STYLE_PACKS)
export const SCENE_PACK_IDS = Object.keys(SCENE_PACKS)

export function isKnownStylePack(id) {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(STYLE_PACKS, id)
}

export function isKnownScenePack(id) {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(SCENE_PACKS, id)
}

export function sceneRecipes(spec) {
  return isKnownScenePack(spec?.scene) ? SCENE_PACKS[spec.scene].recipes.slice() : []
}

/** 把 StylePack / ScenePack 展开到现有字段；只填空缺，不覆盖显式配置 */
export function applyPacks(spec) {
  const info = { stylePack: null, scene: null, preferredRecipes: [] }
  if (!spec || typeof spec !== 'object') return info
  if (isKnownStylePack(spec.stylePack)) {
    const pack = STYLE_PACKS[spec.stylePack]
    info.stylePack = pack.id
    if (spec.theme === undefined) spec.theme = { ...pack.theme }
    else if (typeof spec.theme === 'string') spec.theme = { ...pack.theme, preset: spec.theme }
    else if (spec.theme && typeof spec.theme === 'object' && !Array.isArray(spec.theme)) {
      spec.theme = { ...pack.theme, ...spec.theme }
    }
    if (pack.headerStyle) {
      if (!spec.header || typeof spec.header !== 'object' || Array.isArray(spec.header)) spec.header = {}
      if (spec.header.style === undefined) spec.header.style = pack.headerStyle
    }
    if (spec.fx === undefined) spec.fx = pack.fx
    if (spec.decor === undefined) spec.decor = pack.decor
    if (pack.motion) {
      if (spec.motion === undefined) spec.motion = { ...pack.motion }
      else if (spec.motion && typeof spec.motion === 'object' && !Array.isArray(spec.motion) && spec.motion.preset === undefined) {
        spec.motion = { ...pack.motion, ...spec.motion }
      }
    }
  }
  if (isKnownScenePack(spec.scene)) {
    const pack = SCENE_PACKS[spec.scene]
    info.scene = pack.id
    info.preferredRecipes = pack.recipes.slice()
    if (pack.headerLayout) {
      if (!spec.header || typeof spec.header !== 'object' || Array.isArray(spec.header)) spec.header = {}
      if (spec.header.layout === undefined) spec.header.layout = pack.headerLayout
    }
  }
  return info
}
