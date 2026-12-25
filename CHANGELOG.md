# Changelog

## Unreleased（下一版：设计系统地基）

### 自动布局条件优先 cockpit：主视觉配方输出 cockpit 槽位（2026-12-25）

- `recipes.mjs` 的 `map-hero` / `globe-hero` / `image-hero` 构建结果从手写百分比 `stage.overlay` 改为 `cockpit` 槽位树（`base` + `top` + `left` / `right`，`gap:12`、`railWidth:380`、`topHeight:110`）；渲染前统一展开成 stage，16:9 自动安全区与地图内侧图例/控制器照常生效，21:9 / 32:9 宽屏自动获得 `stage-expand`（每侧 <4 项保持单列扩主舞台）。
- `scoreMapHero` 增加条件加权：当**单地图是首个非指标主内容**、组件总数 ≤14、辅助面板 ≥4 且列表/状态/时间线/流程合计 ≤2 时给 8.6 分，使 `auto-layout`（map-center → map-hero）与 `flagship-hud`（ops-command → map-hero）自动落到 cockpit；列表/告警/状态/时间线 ≥3 的运维屏仍由 `ops-command` 接管，非地图首个主内容不加权。显式 `mapHero:true` / `bleed:true` 仍为 10.4。
- 视觉探针校准增强：`delivery-gate` / `probe` 把主视觉 `safeRect` 带入 `layoutRects`，`probeContrast` 忽略主视觉安全区像素、并把高饱和亮色（地图/柱条等图形）排除出文字亮度统计，避免更大尺寸的地图/彩色主视觉把 SC-CONTRAST 误报为低对比文字；新增探针回归断言不需要改动既有合成用例。
- 回归：更新 `fixtures/golden.json`（`auto-layout`、`flagship-command`、`flagship-hud`）与 `fixtures/visual-baseline`（同三例中两张，自动布局不在基线）；`references/layouts.md`、`SKILL.md` 同步；`verify --probe` 三例 P0=0（styleScore 100 / 96 / 84），测试 **588 通过**。

### 驾驶舱外框 `decor:"bezel"` 与地图外环圆形/旋转/缩放（2026-12-25）

- 新增舞台装饰档位 `decor:"bezel"`：网格底 + 切角双线包边（`clip-path` + 内阴影光晕）+ 四角加厚角标 + 左右边缘刻度轨 + 顶中导航缺口；`bezel` 自带 48px 网格背景，避免替换主题背景后中间地图发亮导致探针误报。schema / validate（非法值报 error）/ `references/spec.md` / `references/widgets.md` / `SKILL.md` 同步。
- `map.ring` 新增 `shape:"ellipse"|"circle"`、`spin:boolean`、`scale:40–100`：`circle` 用容器查询单位 `min(100cqw,100cqh)` 在宽地图里保持正圆居中；`scale` 缩进外环为顶部 KPI 行让位；`spin` 让刻度环 36s/圈缓慢旋转，`?still` / `fx:"off"` / `prefers-reduced-motion` 自动停。外环 DOM 增加 `.ring-orbit` 包裹层（默认椭圆几何不变）；非法 `shape` / `spin` / `scale` 给 warning。
- 新增按需注入 CSS `BEZEL_RING_CSS`（`render.mjs` 在 `decor:"bezel"` 或存在 `map.ring` 时注入），不增加共享基础 CSS 体积：其他 26 个黄金示例字节保持不变；`examples/center-fullscreen-map.json` 启用 `decor:"bezel"` + `ring:{ shape:"circle", scale:82, spin:true, value:1286 }`，探针 P0=0 / styleScore=100，黄金哈希与 `fixtures/golden.json` 同步；新增外环/装饰回归测试，测试 **587 通过**。

### cockpit 驾驶舱槽位布局与宽屏策略（2026-12-25）

- 新增 `layout.type:"cockpit"` 结构化布局容器（`scripts/lib/layout.mjs` 的 `expandCockpitLayout`，在 `applyLayoutProfile` 内编译为普通 `stage` 树）：`base` 中央主视觉（`map`/`globe`/`image`/`scene`/`figure` 默认 `bleed:true`）、`top` / `bottom` 居中带（只在左右侧栏之间，可写 `topWidth` / `bottomWidth` 收窄居中）、`left` / `right` 满高侧栏；组件用 `weight` 分配高度/宽度；`gap` / `railWidth` / `topHeight` / `bottomHeight` 可调。编译产物复用现有 stage 自动安全区、地图内侧图例/缩放控制器与校验规则。
- 宽屏策略 `wideStrategy`（设计舞台宽高比 ≥2.15）：`auto` 任一侧栏 ≥4 项时拆双列；`side-expand` 有 ≥4 项的侧栏强制拆 2 列（每列 `railWidth`，32:9 变身 2×3 矩阵）；`stage-expand` 保持单列并把多余宽度让给中央主舞台（2560×1080 主视觉扩展）；每栏 <4 项时不拆，避免 3 项拆成 2+1 拉坏面板；16:9 永不拆分。
- `examples/center-fullscreen-map.json` 改为 cockpit 写法（顶部 4 KPI、左右各 3 面板、底部 640px 居中 dock；渲染结果与优化后的 stage 版本一致，探针 P0=0 / styleScore=100）；schema 新增 `$defs.cockpitContainer` 并纳入 `layoutNode`，`CONTAINER_KEYS` / `flattenWidgets` / `stageSafeRect` 兼容 raw cockpit spec；`validate` 在展开前校验未知字段、缺少 `base`、非法 `wideStrategy`；catalog、`docs/dsl.md`、`references/layouts.md`、`SKILL.md`、`CLAUDE.md` 同步；支持状态页/场景 `layout` 内的 cockpit 自动展开与校验；新增 16:9 槽位/宽屏策略/校验/状态页回归测试，测试 **586 通过**。

### Design Token 内核第一阶段（2026-12-25）

- 新增 `scripts/lib/tokens.mjs`：Design Token 内核，统一定义基础色（white/black/page-bg/ink-900）、中性透明度阶梯（`--white-035`、`--ink-030`、`--black-550` 等，按 alpha×1000 归一，`.1` 与 `.10` 共用同名 token）、语义尺度（8px 空间、圆角、字号阶梯、动效时长/缓动、层级 z-index）；导出 `designTokenCss()`、`literalToToken()`、`auditColorLiterals()`，并注入 `:root`。
- `scripts/lib/styles.mjs` 迁移：把全部中性透明度家族（`rgba(255,255,255,*)` / `rgba(15,23,42,*)` / `rgba(0,0,0,*)`）与 `#000` / `#fff` / `#ffffff` / `#02060e` / `#071223` / `#dbe6f3` / `#0f172a` 替换为 token 变量，颜色字面量 **461 → 163**、中性透明度残留 **291 → 0**，CSS 变量引用 1584 处；计算值逐像素不变（视觉回归 13/13 通过，仅更新 `fixtures/golden.json`）。单文件 gzip 增量约 +0.6KB。
- 新增 `scripts/tokens-audit.mjs` + `npm run tokens:audit`（校验中性透明度零残留、raw 字面量不超 200 预算并输出唯一值/变量引用统计）；测试新增 Design Token 内核断言；后续补充 table `cell:"bar"` 后测试 **567 通过**。

### table 富单元格 `cell:"bar"`（2026-12-25）

- `table.columns[]` 新增 `cell: "text" | "bar"` 与 `max`：`bar` 列把数值渲染为内嵌进度条 + 原值文本（默认按该列最大数值归一，`max` 可显式指定满格值），数值文本仍保留在 DOM 与审计口径中；CSS 全部消费 Design Token（`--space-2` / `--radius-pill` / `--white-040` 等）。
- client-live `updateTable` 同步支持 bar 单元格重绘（含 `parseLiveNumber` 解析千分位/万/亿/% 等写法），实时刷新后保留进度条形态；schema / catalog / `docs/dsl.md` / `references/widgets.md` 同步；新增 schema、渲染与 client-live 回归断言。

### 布局内容测量与内容感知 auto-fit（2026-12-25）

- 新增 `scripts/lib/measure.mjs`：`measureWidget(node)` 按类型与数据量估算组件 `preferred` 尺寸（table `rows × rowHeight + 标题/内边距`、rank/list/status/metrics/timeline/progress 条目数、pie 图例列数、chart 类别/系列、map 1.4:1 宽高比），返回 `{ min, preferred, units, reason }`。
- `checkRects` 容量告警附带「按内容估算建议高度 ≥ Npx（当前 …，原因）」；`auto-fit.mjs` 改用测量结果一步计算高度/宽度权重倍率（clamp 1.05–2.4 / 1.05–2.2），`changes[].action` 记录内容建议尺寸，减少多轮固定 ×1.22 逼近；原有布局与黄金产物不变。新增 measure/auto-fit 回归测试。测试 **568 通过**。

### 新增 `calendar` 日历热力组件（2026-12-25）

- 新增第 26 类组件 `calendar`（`scripts/lib/widgets/calendar.mjs`）：按 `YYYY-MM-DD` 每日数据渲染月份热力网格；自动解析 `year/month`（缺省取数据最晚日期）、`max` 色阶（缺省取月内最大值）、4 档热力等级 `cal-l1..l4`（`palette: accent/ok/warn/bad`）、周起始 `mon/sun`、头部月份 + 合计/峰值汇总、悬停日期/数值/标签提示、峰值描边；宽高足够时单元格显示数值，DOM 保留 `data-date/data-value` 便于测试与审计。
- 样式全部使用 Design Token（`--space-2` / `--radius-xs` / `--white-030/040` / `--ink-*` 等），含浅色模式；`validate` 校验日期/年月/`max`/`weekStart`/`palette`，`demo`/`numbers`/`hasData` 齐备；schema `$defs.widgetCalendar` + enum + oneOf、`catalog.json`、`docs/dsl.md`、`references/widgets.md` 同步；client-live 校验自动拒绝 `calendar`。新增组件渲染/校验/汇总/峰值回归测试；测试 **569 通过**。

### 新增 `chart.kind:"boxplot"` 箱线图与提示词预算守卫（2026-12-25）

- `chart.kind` 新增 `boxplot`（分布/区间对比）：`categories` 类别轴 + `series[].data` 五数概括 `[min, Q1, median, Q3, max]`；ECharts boxplot 主题化样式（盒体半透明填充 + 边框描边 + 圆角/阴影），支持 `legend` / `xName` / `yName` / `yMin` / `yMax`；`kind:"auto"` 检测到五数数组自动推荐 `boxplot`；校验五数长度、数字类型与单调不减，演示数据与文档同步。测试 **572 通过**。
- 新增 `scripts/prompt-budget.mjs` + `npm run prompt:budget`：统计 SKILL.md（预算 40k）、references 合计（165k）、catalog（40k）、合计（240k）与 `docs/dsl.md`（75k）字符足迹并输出最大参考文件；纳入 CI test 与自测断言，防止组件/文档扩张悄悄推高默认上下文成本（当前合计 230,194 / 240,000）。

### 设计导演多候选与布局优先级（2026-12-25）

- 新增 `scripts/director.mjs` + `npm run director`：同一份 spec 本地套用多套 StylePack 生成候选（布局/数据不变，覆盖 theme/fx/decor/motion/header），默认有 Chrome 时截图并用探针 P0 + 正向视觉分排序，输出 `candidates/<pack>/index.html`、`screen.json`、`screen.png` 与 `summary.json`（`recommended`）；支持 `--packs` / `--no-screenshot` / `--json`；不重复消耗模型文本 token。新增多候选回归测试。
- 新增共享元素 FLIP 切页过渡：`runtime.mjs` 捕获旧 `data-id` 矩形，换布局后用 WAAPI 平移/小幅缩放至新矩形（`window.__SCREEN_FLIP__` 计数），大幅尺寸变化退化为纯位移；`playPageEnter` 跳过 FLIP 组件；状态浏览器回归改为双布局切页并断言 FLIP 触发；新增艺术指导主题专属 CSS（editorial-ink 衬线标题/细边框，swiss-grid 硬边零圆角/红黑标题）按主题按需注入；测试 **575 通过**。
- 多画布/异形屏 profile（`stage.profile` + `layouts` + 自动宽高比选择 + `stage.output/design/density` 缩放）补充文档并保持测试覆盖；
- 布局新增组件字段 `priority`（1–9，默认 5）：`autoFitSpec` 的缺口评分与权重倍率按优先级缩放（高优先级优先拿空间），`validate` 校验范围；schema、catalog、docs/dsl、`references/layouts.md` 同步，新增优先级 auto-fit 测试。测试 **574 通过**。

### 中间全屏地图布局优化与示例（2026-12-25）

- `stageSafeRect` 自动安全区增强：支持多面板纵向堆叠的侧栏列（同 x/同宽、总高度覆盖 ≥38% 内容区）与居中横带（仅中央区域中线 ±35%、高度 ≤32% 内容区的矮条状浮层；并集宽度 ≥30%、连续度 ≥50%、横跨中线）；左右下角分离浮层与高侧栏面板不再误判为横带而压缩地图。
- 地图色阶图例（visualMap）与 `+ − ⤢` 缩放控制器自动落在安全区内侧边缘（左侧栏右边 / 右侧栏左边），不再位于屏幕外角或被侧栏遮挡。
- 新增 `examples/center-fullscreen-map.json`（`blueprint` + 全屏出血地图 + `pedestal` 舞台基座 + 居中 4 KPI（夹在侧栏之间）+ 左右满高侧栏列 + 底部居中 `dock` 快捷导航 + 表格 `cell:"bar"`）；check 0 warning、verify --probe P0=0 / styleScore=100；补充自动安全区/图例控制器位置回归测试（测试 **582 通过**）与 `references/layouts.md` / `SKILL.md` 指南。

### 收尾：全量 Token 化、外部视觉评审、三套新流派、运行时 priority 降级（2026-12-25）

- **全量颜色 Token 化**：`styles.mjs` 剩余 163 处颜色字面量全部迁入 `tokens.mjs`（新增 `SURFACE_TOKENS` / `THEME_ART_TOKENS` / `MAP_SKIN_TOKENS` / `HEADER_ART_TOKENS` / `MEDIA_HERO_TOKENS` / `STATUS_TOKENS`，共 123 个 token；动态 scrim 走 `--scrim-rgb` 通道）；`tokens-audit` 颜色字面量 **0/0**、中性透明度 0、Token 定义 241；`tokensCssFor()` 只注入当前页面 CSS 实际引用的 token，并把 7 套主题画布 CSS 拆为 `THEME_CANVAS_CSS` 按主题按需注入（共享产物回落到 234–236KB）。
- **设计导演升级**：`director.mjs` 支持 `--layouts` 多布局配方候选（自动布局屏）+ 可插拔外部视觉评审适配器 `lib/vision-review.mjs`（`SCREEN_VISION_REVIEW_URL/TOKEN/MODEL`、`--vision-review/--vision-url/--vision-token/--vision-model`；支持 `{score,issues,notes}` 与 OpenAI chat content JSON；失败/超时/未配置自动回退本地探针与正向视觉分，写入 `vision.source`）。
- **新增三套 Art Direction 流派 + 旗舰示例**：`ink-wash` 东方水墨（宣纸/朱砂/墨绿/衬线）、`dark-luxury` 深色奢华（黑曜石/鎏金/衬线/金属）、`blueprint` 技术蓝图（蓝图网格/等宽数字/虚线框）+ 对应 StylePack 与专属按需 CSS；新增 `examples/art-ink-wash.json` / `art-dark-luxury.json` / `art-blueprint.json` 及黄金哈希；主题总数 22、StylePack 21、浅色主题 8。
- **运行时 priority 降级**：`runtime.mjs` 对内容溢出的 `.w[data-priority]` 按优先级处理：1–2 自动隐藏、3–4 降级为可滚动、5+ 仅标记 `data-overflow`；`window.__SCREEN_PRIORITY_DEGRADE__` 输出统计；新增 `test-priority-browser.mjs` 浏览器回归（接入 test.mjs 与 CI browser job）。
- 全量验证：测试 **579 通过**，视觉基线 13/13，`tokens-audit` 0/0，`prompt-budget` 通过，`release-check` 通过；同步 `~/.claude/skills/screen-gen`。按约定未提交 git。

### 新增两套艺术指导流派：`editorial-ink` 墨韵编辑 / `swiss-grid` 瑞士网格（2026-12-25）

- 新增第 18/19 套主题 `editorial-ink`（暖纸底 #f4efe4、衬线展示标题、墨红 #9b2c2c + 墨绿 #1f5c55、纸感材质 radius 2 / blur 1 / 极低 glow、paper 地图皮肤）与 `swiss-grid`（白底硬边、Helvetica 系无衬线、红 #d92d20 + 黑 #111 强调、零圆角零模糊、minimal 图表皮肤）；两套均为浅色主题并带完整 10 色 CVD-safe 序列色板，通过对比度校验。
- `chartSkinFor` 将 `swiss` 艺术映射到 `minimal` 图表档案；`THEME_ART` 补充两套主题的标题/数字字体、圆角、模糊与面板参数；新增 StylePack `editorial-ink` / `swiss-grid`；schema theme/stylePack 枚举、catalog、docs/dsl、`references/themes.md`、`references/packs.md`、`SKILL.md` 同步；浅色主题全集测试覆盖新主题。

### 新增 `gantt` 甘特/排期组件（2026-12-25）

- 新增第 27 类组件 `gantt`（`scripts/lib/widgets/gantt.mjs`）：`tasks[]` 起止日期（YYYY-MM-DD）、`progress` 0–100、`tone`、`note`；自动计算时间域（或显式 `start`/`end`）、按开始日期排序（`sort:"none"` 保持输入）、自适应刻度（3–6 个，跨年/长跨度带年份）、`markDate` 标记线；每行任务名 + 轨道（外层区间条 + 内层完成度）；头部显示范围与刻度；`capacity` 按 24px 行高提示容量，`measureWidget` 同步支持 gantt preferred 尺寸。
- 样式使用 Design Token（`--space-*/--radius-*/--white-*/--ink-*`、`--ok/--warn/--bad/--accent-2` 语义色），含浅色模式；schema `$defs.widgetGantt` + enum + oneOf、`catalog.json`、`docs/dsl.md`、`references/widgets.md`、`SKILL.md`(27 类)、`CLAUDE.md` 同步；`checkRects` 组件容量统计纳入 `tasks`；组件密度告警上限调整到 >30；client-live 校验自动拒绝 `gantt`。新增渲染/排序/标记线/校验/容量/measure 回归测试；测试 **570 通过**。

## 0.22.0（工作流门禁、质量治理与旗舰上限，2026-12-25）

### client-live state 切换回归与文档对齐（2026-12-25）

- `lib/validate.mjs` 的 client 模式支持矩阵改为遍历**所有状态 option / scene 的独立布局**（此前只校验顶层 `layout`），状态页里隐藏的 `map` / `table`（非 `scroll:"none"` 或 rowClick/export 等）现在也会在 `check` 时报错；补充对应回归断言。
- `scripts/test-client-live-browser.mjs` 新增 state 场景：轮询拿到新数据后点击 segment 切到「月度」，验证 KPI 标题/数值与 chart 标题/数据都重新贴到新状态 DOM（`__SCREEN_LIVE_APPLIED__` 递增、无旧值残留）；修正 `client-live.mjs` 头部注释与 `CLAUDE.md` 中「不支持 state」的过时描述（`references/spec.md` 与 `SKILL.md` 已声明支持）；测试仍 **565 通过**。

### CVD-safe 调色板自动建议（2026-12-25）

- `scripts/lib/a11y.mjs` 新增并导出 `cvdMinDeltaE(color, others)`、`suggestCvdSafeColor(color, others, options)`、`suggestCvdSafePalette(themeOrColors, options)` 与 `CVD_SAFE_TARGET_DELTA_E`(8)：在色相/饱和度/亮度网格中搜索满足目标 CVD ΔE 且对面板对比度 ≥3:1 的最小改动替换色（结果缓存）；整套色板按从后往前顺序替换，优先保留靠前的主色/品牌色。
- `checkTheme` 的色觉障碍提示附带「建议将 X 调整为 Y（ΔE a→b）」，并写入 `metrics.cvdSuggestion`；函数本身不修改传入的主题对象。
- 新增 `scripts/cvd-palette.mjs`（`npm run cvd:palette [-- --theme id --target 8 --json]`）：扫描主题的过近 CVD 色对并输出自动建议。
- **已把建议色板应用到 17 套内置主题**（`scripts/lib/themes.mjs`，共替换 51 个靠后的系列色，保留主色/品牌色）：全部主题在红/绿/蓝色盲下任意色对 ΔE ≥ 8、对面板对比度 ≥ 3:1；同步更新 `fixtures/golden.json` 与 `production-monitor` / `theme:light-bi` 视觉基线（13/13 通过）；测试新增断言防止新主题回归过近色对（`auditThemeCvd(...).conflicts.length === 0`）；同步 `references/themes.md`、`SKILL.md`。测试 **565 通过**。

### PRD 公式/勾稽规则结构化（2026-12-25）

- `lib/prd-intake.mjs` 新增 `normalizeFormulaText` / `parseFormulaRule`：把公式与勾稽规则解析为 `{ kind, op, lhs, rhs, operands, scale, expression }`，覆盖 `ratio`（÷ 或 /）、`sum`（+ / 与…之和 / 守恒式）、`difference`（−）、`share-total`（占比合计 100%）、`threshold`（≤/≥/不低于/不超过）与一般 `equation`；自动去掉 markdown 列表前缀、LaTeX（`\text{}` / `\div` / `\times` / `\sum` / `\%`）、全角运算符与末尾冒号。
- `extractFormulas` 扩展：除指标口径表与正文行外，扫描所有表格单元格（如 FR 表「业务口径」列），保留 `row` 行号与 `section`；过滤工程 SLA/性能/轮询类阈值噪声；同一公式去重；`intake.formulas` 直接携带结构化字段，`openQuestions` 输出 kind 统计并提示转成 dataRules + rule/relation 检查；`plan --strict` 的 `open-questions.md` 列出 kind / operands / scale。
- 真实需求回归（本地 benchmarks/projects r001–r010）：r005/r006/r007/r008/r009 的 FR 表公式（办结率、在线率、处置完成率、走访覆盖率、占比合计）与 r002 LaTeX 等式/户均公式/r004 成本拆分全部结构化，操作数正确拆分；新增公式解析与 FR 表抽取测试。测试 **564 通过**。

### 探针组件内容校准、CI 浏览器回归与反馈总账（2026-12-25）

- 探针语境校准补齐「组件内局部平坦区」：`SC-BLANK-PANEL` 在传入 `layoutRects` 时会统计组件内容区（跳过标题带与外圈边框）的非平坦单元格，已有可见内容（≥ `minWidgetContentCells`(8) 且占比 ≥ `minWidgetContentRatio`(0.01)）的组件内部平坦区不再判空面板，只有整块组件为空才保留 P0；结果写入 `calibration.droppedPopulated` / `calibration.droppedVisual`。修复 2 组件极简屏（大面板内折线/排行留白）误报 2 处 `SC-BLANK-PANEL` 的校准缺口；新增有内容/整块空组件对照回归测试。
- CI 新增 `browser` job（非阻断 `allow_failure`）：安装 chromium 后运行 `test-state-browser` / `test-client-live-browser` / `test-three-browser` 与 `verify --probe --rendered --interaction`（`alarm-center` 与 `state-operations` 两个示例），与 `visual` 同策略先积累 Linux 稳定性数据。
- 反馈闭环台账补齐全部原始反馈总账：`summarizeLedger` 新增 `totalFeedback / ratingOnlyFeedback / ratingOnlyCases / disposedFeedback / dispositionRate`，无文字评分反馈显式计数；当前 53/53 已处置（文字 43 条全部命中 issue + 无文字评分 10 条）；评测仪表盘与 CLI 同步展示。测试 **563 通过**。

### 语义门禁与状态作用域（2026-12-24）

#### 后续：synth 数据合成与 verify --interaction

- 新增 `scripts/upgrade.mjs` + CLI `screen-gen upgrade <screen.json|目录...> [--motion brush|scan|fade|auto] [--no-motion] [--no-render] [--check] [--json]`：一条命令完成旧 spec 迁移 + 最新渲染 + 画笔动画版；`--check` 检测待迁移/缺产物并返回非零，结果摘要 `{ok,total,migrated,rendered,failed,check,files}`。
- 探针语境校准增强：传入 `layoutRects` 时，低于 `SC-OVERLAY` 高置信阈值（宽/高/亮字占比/亮度差）的装饰线框不再判浮层残留；末行位于页脚设计带内的 `SC-CLIP` 自动豁免（`suppressed:"footer-band"`），校准计数增加 `droppedOverlay` / `droppedClip`。
- `verify --probe`：自动截图并复用交付门禁的版式语境校准跑视觉探针，输出 `probe` 字段（`p0 / detectedChecks / candidateCodes / calibration / styleScore`）；存在 P0 项时 verify 返回非零。
- 增量缓存维护：缓存文件改为两位前缀分片目录（避免上万文件堆积在单目录）；新增 `scripts/cache.mjs` + CLI `screen-gen cache stats|prune|clean [--dir .screen-cache] [--max-age-days N] [--max-entries N] [--dry-run] [--json]`，支持按年龄/条数清理并输出释放体积。
- `upgrade` 批量并行：新增 `--jobs N`（默认 1），多案例同时渲染且结果顺序稳定；并行模式子进程自动 `--no-cache`，避免共享缓存写竞争。
- 大状态构建加速：`resolveStateDoc` / `resolveBindings` 改用 `structuredClone`，并在 `buildStateDocs → prepareDoc → resolveBindings` 链路消除重复深拷贝；128 状态样例 `state-expand` 由 1210ms 降至 376ms（总渲染 2332ms → 1411ms），产物逐字节一致。
- 补充：`probe --spec <screen.json>` 传入布局矩形做探针语境校准；`verify --interaction` 增加 localState 切换/返回默认视图检查（`interaction.localStates`）；测试 **562 通过**（新增 verify --probe、缓存维护、upgrade --jobs、overlay/clip 校准与状态文档隔离用例）。
- 新增 `scripts/synth.mjs` + CLI `screen-gen synth <screen.json> [--out data.json] [--no-vary] [--json]`（及 `data synth` 别名）：按 `bind` 路径展开 `{轴名}` 占位符，复用组件 demo 模板生成确定性 `datasets`；跳过 `derive` 输出，不覆盖已有 datasets。
- `verify --interaction`：新增 `lib/cdp-interact-check.mjs`，通过 CDP 逐个点击顶栏 segment 状态选项，验证 hash 同步、选中态、可见组件面与 console 错误，结果写入 JSON `interaction` 字段（`axes/steps/issues`），失败返回非零。
- 文档与测试：`references/data.md` 补充 synth；测试 **554 通过**（新增 synthDatasets / synth CLI+别名 / verify --interaction 用例）。


#### 后续：verify --rendered 与 dataRules 派生/状态支持
- `verify --rendered`：新增 `lib/cdp-render-check.mjs`，通过 CDP 打开真实产物，提取 DOM `innerText` + aria-label/title/alt 可见文本，对 requirements 中 `visibleText` 逐条复核；同时检查页面滚动溢出、chart/map 是否生成 canvas、console 错误，结果写入 JSON `rendered` 字段；隐藏组件无法再靠 spec 字段通过。
- `dataRules` 升级：求值前自动执行 `derive` 并合并派生数据集（含 state option `datasets` 覆盖与 `--data` 优先级）；规则支持 `when: { 轴: 值 }` 状态上下文与 `eachState: true` 全状态检查（输出 `states` 明细），失败仍以 `rule:<id>` 阻断。
- 测试 **551 通过**（新增 dataRules derive/when/eachState 与 verify --rendered 隐藏组件回归用例）。


#### 后续：布局 auto-fit 与探针语境校准
- 新增 `scripts/lib/auto-fit.mjs`：依据 `checkRects` 的尺寸/容量/地图长宽比/主次面板面积比诊断迭代调整显式 row/col 权重（保留历史最优），支持容量严重度评分与局部父容器定位。
- `fit` 默认在最小尺寸密度拟合后执行 auto-fit（`--min-only` 关闭，`--json` 输出 `initial/before/after/iterations/changes/remaining`）；`check --fit` 返回 `fitSuggestion` 并在 human 输出中提示可自动改善的问题数。
- 探针语境校准：`probeImage(image, { layoutRects })` 过滤主视觉内暗色留白（SC-BLANK-PANEL）与组件容器/头尾设计带内文字（SC-NO-CONTAINER），`evaluateVisualDelivery(shot, { doc })` 自动从布局解析矩形，`deliver --gate` 已传入 `renderResult.doc`。
- 测试 **549 通过**（新增 autoFitSpec、fit CLI/check --fit、探针校准用例）。


#### 后续：verify --motion / gallery / 统一诊断
- `verify` 新增 `--motion`：额外产出 `index.motion.html` 并静态校验动画配置（`__SCREEN_MOTION__`、`motion-armed`、`prefers-reduced-motion`、`motion-pen`、显式 `preset:"brush"`），结果写入 JSON 的 `motion` 字段；校验失败返回非零。
- 新增 `scripts/gallery.mjs` + `screen-gen gallery <案例根目录> [--out overview.html] [--title ...] [--json]`：支持 manifest 或目录扫描，生成离线总览页（搜索/主题/布局/类型/告警筛选、标准版与画笔动画版入口、懒加载 iframe 预览、相对路径重写）。
- `check --json` 的 `diagnostics` 统一纳入 `level:"rect"` 的尺寸问题，并新增 `diagnosticCounts { errors, warnings, infos, rectIssues }`。
- 测试 **546 通过**（新增 verify --motion、gallery、check diagnostics 用例）。


#### 后续：PRD 列表项 / outOfScope 建议与批量迁移 CLI
- `lib/prd-intake.mjs` 新增 `extractSectionListItems` 与 `suggestOutOfScopeSections`：叶子章节下的编号/项目符号列表项进入 `intake.listItems` 并按 `suggestChecksForText` 生成候选子需求（`4.1-1` 等）；平台配置/权限/安全/告警/非功能/模型后端/背景章节生成 `suggestedOutOfScope`（high/medium），`plan --strict` 草稿默认把 high 置信章节移入 `outOfScope`，同时写入 `open-questions.md` 与 `intake.json`。
- 新增 `scripts/migrate.mjs` + CLI `screen-gen migrate <screen.json|目录> [--motion brush|scan|fade|auto] [--no-motion] [--write] [--check] [--json]`：默认 dry-run；批量升级 `version` / 主题旧别名 / 显式 `motion` 画笔动画配置 / `footerRight` 版本号；`--check` 可用于 CI 门禁。
- 测试 **543 通过**（新增 plan 列表项/outOfScope 与 migrate dry-run/--check/--write 用例）。
- `state.axes.<name>.appliesTo`：`{ 依赖轴: 取值 | [取值...] }` 声明轴作用域；仅依赖轴命中时展开该轴选项，否则固定为 `default`，构建期裁剪无效笛卡尔积；运行时 payload 携带 `appliesTo`，切页自动回退非适用轴并隐藏其控件。
- requirements 新增 `visibleText` 检查（只匹配组件可见字段与 `bind` 解析后的展示数据，不扫描 datasets 元信息）；`component / textExact / widgetField / series / columns / visibleText` 支持 `page` / `when` / `state` 作用域；`text` / `field` 若只在 datasets 元信息命中会在门禁 lint 中给出防填充提示。
- 同步 schema（`$defs.stateAxis.appliesTo`）、`catalog.json`、`docs/dsl.md`、`references/spec.md`、`references/brief.md`、`SKILL.md`；测试 **541 通过**（新增 appliesTo 组合裁剪/校验/运行时 payload 与 visibleText/作用域/可见性审计用例）。

### 反馈闭环台账与视觉回归深化（2026-12-21）
- 新增 `scripts/feedback-ledger.mjs` 与 `fixtures/feedback-ledger.json`：反馈原文按 `signals` 匹配到 issue，校验 `id/title/category/status/rootCause/repro/fix.commit/tests/antiPattern` 完整，`fixed` 的 commit 与回归测试用例真实存在，未登记的文字反馈直接报错；现有 53 条反馈归类为 5 个 issue（文字反馈覆盖 43/43 = 100%）。
- `scripts/eval-dashboard.mjs` 新增「反馈闭环台账」区块与 CLI 摘要，展示命中反馈数、根因、修复 commit、回归测试。
- 视觉回归基线扩充并修复陈旧基线：`visual-baseline` 支持合成案例 `components` / `theme:<id>` / `header:<style>`，默认从 5 个案例扩展到 10 个（+组件目录、`light-bi` 主题、`wing`/`hud-frame`/`chevron` 头部），`--cases` 过滤逻辑修正。
- 视觉基线接入 `.gitlab-ci.yml` 的 `visual` job（安装 chromium + Noto CJK 字体，`allow_failure` 非阻断）；`.gitignore` 忽略本地工作树与案例/产物目录；发布白名单与 `release-check` 纳入 `fixtures/feedback-ledger.json`；`references/contributing.md` 补充台账与视觉基线流程。
- **超大状态屏按需加载**：状态组合超过 32 个时，非默认状态 / `chartPool` 补丁池 / 非基线组件池压缩为 `payload.lazyState`（gzip+base64），首屏只内联默认状态；运行时首次切到非默认状态时通过 `DecompressionStream` 异步解压合并（`window.__SCREEN_STATE_LAZY__` 验证钩子）。R002 128 状态 payload 1.8MB→124KB、HTML 6.9MB→5.1MB；`city-drill` 2.72MB→2.52MB。≤32 状态不启用且运行时剔除懒加载代码，小屏与静态页字节不变；`renderHtml().stateData` 仍返回完整逻辑状态。补充单测与有状态浏览器回归（`.gitlab-ci.yml` 不变）。
- **长 PRD 通用筛选轴抽取（Phase 1 增强）**：`lib/prd-intake.mjs` 新增 `extractStateAxes`，识别原文显式枚举的筛选轴（`按时间（白天/夜间）切换`、`全局时间范围仅含今日/本月/本季/本年四档`、`支持切换年度/季度/月度`、`作物（A/B/C）` 等），输出 `intake.stateAxes` 与无枚举选项的 `filterHints`；`buildScaffoldSpec` 自动并入 `state.axes`（默认组合预算 ≤64，超出写入 footer），requirements 草稿为提到的筛选轴自动生成 `state` 检查项；`plan --scaffold` 输出筛选轴摘要并把 `stateAxes/filterHints` 写入 `intake.json`。R001/R010/R011 通用草稿分别识别时间（白天/夜间）、时间（今日/本月/本季/本年，crop/region 进入 hints）、页面 4 + 时间（年度/季度/月度），check 均 0 error / 0 warning。
- **three 地图 3D 标签遮挡/裁切修复**：`three-runtime.mjs` 新增 DOM 屏幕空间标注层（`.three-labels`），POI / pulse / callout 标签经相机投影绘制在 canvas 之上，不再被区县/柱体遮挡；靠近容器边缘自动收边（`data-clamped`），同屏重叠按 `callout > point > pulse` 优先级避让（`data-hidden="overlap"`）；默认关闭内置 3D 精灵标签避免重影，支持 `three.overlayLabels:false` 退回旧行为与 `three.poi.label` 样式/文案/位置定制；事件驱动刷新（pointer/wheel/click/resize + 有限 settle 定时器）。schema / catalog / dsl / spec / widgets 文档同步；新增单测与 three 浏览器回归（DOM 标注层、收边、避让、无内置精灵、不拦截交互）；`three-map` 黄金哈希已更新。
- **元景 PRD 对照审计的公共能力修复（2026-12-21）**：
  - `derive` `shape:"scope"` 扩展：`template`/`national` 支持对象与数组模板；`scale` 支持路径模式 `*.value` / `[].value` / `[].max` / `[1].value` / `series[].data[]`；`allKey` 输出聚合态别名；`variation`（0–1）用于人均/比率指标围绕均值相对波动；`source` 支持点号路径读取嵌套数据集。
  - `localState.options[].widget.bind` 支持字符串或字段映射绑定，按当前 state 插值解析，面板内下钻明细可随平台/周期/省分联动。
  - 地图：`valueOpacity`（true / `[min,max]`）按权重映射点位与 pulse 透明度，`pulseColor` 配置 pulse 默认色，`mapPoint.opacity` 单点透明度优先；`series[].color` 支持已在组合图/柱状/折线生效并在绑定数据集保留。
  - 公共门禁：新增 `lib/state-linkage.mjs`，`requirements` `interaction` drill 支持 `linkAll:true` / `scope:"all"` / `exempt` 校验所有数据组件（含 localState bind）绑定 `{轴名}`；`lint` 新增 `DSL070` 报告未联动的下钻组件。
  - 同步 schema / catalog / docs / spec / data / brief / widgets / CLAUDE；测试增至 **527 项通过**（新增 scope 嵌套/数组/variation、localState bind、DRill linkAll+DSL070、地图透明度/pulseColor 用例）。
  - 地图皮肤适配：`lint` 新增 `DSL071`，检测深色主题误用浅色 `mapSkin`（如 `dots`）导致地图发白、浅色主题误用深色皮肤；`v9-yuanjing` 移除显式 `mapSkin:"dots"` 改为跟随 `deep-blue-gold` 主题默认深色皮肤（`industrial`），地图底色/色阶恢复深色鎏金。测试 **528 项通过**。
- 测试增至 527 项通过（新增懒加载单测、筛选轴抽取测试、three DOM 标注层与公共能力用例；浏览器回归扩展大状态按需加载与 three 标注层）。

### 模板与旗舰示例升级（2026-12-21）

- **模板与旗舰示例升级（2026-12-21）**：17 个 `templates/*.json` 全部改为 `stylePack` × `scene` 驱动（移除冗余 theme/fx/header.style）；新增 4 套 StylePack：`twin-indigo`、`twin-teal-violet`、`light-bi-clean`、`navy-cyan-grid`（共 16 套）；新增旗舰示例 `examples/flagship-hud.json`（暗蓝青紫网格 + 城市指挥自动布局）与 `examples/flagship-light.json`（浅色 BI 简报 + 经营总览），均已校验 0 warning 并登记黄金哈希；测试 **534 通过**。

- **旗舰上限升级（2026-12-21）**：
  - 新布局 `layers` 自由画布：`coord: body|stage`、子项 `rect`/`z` 任意叠放/重叠/出血；组件新增 `surface: none|flat|edge|floating` 与 `z-index`，surface/art CSS 按需注入（旧产物字节不变）。
  - 新组件 `art`：声明式 SVG/HTML 数据艺术模板，支持 `{{path}}` 插值、`{{#each}}` 循环、`{{#if}}` 条件与 `data`/`vars` 绑定；`custom` 同步支持同一套模板插值与 `custom.bind`。
  - 材质/字体：顶层 `atmosphere`（beam/vignette/grid/aurora/editorial）注入 CSS 舞台氛围层；主题对象支持 `fontDisplay` / `fontNum` / `fontBody` / `fontSerif` 覆盖字体角色变量。
  - 新旗舰 `examples/flagship-command-2.json`：`layers` 全屏构图 + `art` 光环/轨道场 + `scene` 2.5D 数据中心 + `surface` 浮层 + `atmosphere` beam + `director` 导览（13 组件，0 warning）。
  - 设计质量门禁：lint 新增 `DSL080` 提示均质卡片墙；视觉基线加入 `flagship-command-2` / `flagship-hud` / `flagship-light`（13 张）。
  - 测试 **539 通过**。

- **需求语义门禁增强（2026-12-21）**：requirements 新增 `widgetField` 与 `relation` 检查类型，`lintRequirements` 结构诊断；测试 532 通过。

### 升级说明（0.21.0 → 0.22.0）

- 无破坏性 DSL 变更：`screen.json` 仍为 `version:"1.0"`，旧 spec 可直接渲染；新增能力均为可选字段/命令。
- 版本节奏：`0.22.0` 汇总 0.21.0 之后落地的工作流门禁、探针语境校准、状态懒加载、PRD 抽取、旗舰上限与反馈台账增强；历史条目移至 0.21.0/0.20.0。
- 行为变化：`verify --probe` / `deliver --gate` 在传入布局矩形时，已有可见内容的组件内局部平坦区不再判 `SC-BLANK-PANEL`（整块空组件仍阻断）；`plan` 的 `intake.formulas` 新增结构化字段（向后兼容 `text/section`）。
- CI：`visual` 与新增 `browser` job 当前均为 `allow_failure`，稳定后可改为硬门禁。
- 建议回归命令：`node scripts/test.mjs`（564）、`node scripts/feedback-ledger.mjs check`、`node scripts/visual-baseline.mjs check`、`node scripts/release-check.mjs`。

## 0.21.0（工作流、门禁与质量治理，2026-12-16）

### Phase 3：视觉回归 / 评测仪表盘 / 贡献与发布治理（2026-12-16）
- 新增 `scripts/visual-baseline.mjs`：关键案例（flagship-command / alarm-center / city-drill / production-monitor / header-inline）`?still` 截图快照 + `fixtures/visual-baseline/manifest.json`，`check` 用像素阈值回归对比；`npm run visual:baseline`。
- 新增 `scripts/eval-dashboard.mjs`：读取 `feedback.jsonl` / `manifest.json` / `bench.json` / 需求 fixture，自动归类问题、统计评分分布与高频选项、汇总通过率/告警/布局/体积/耗时/Bench 趋势，输出离线 `dashboard.html` + `dashboard.json`（无外链无脚本、CSP 自约束）；`npm run eval:dashboard`；评审画廊加入口。
- 新增 `references/contributing.md`：新组件/主题/StylePack/ScenePack/模板、需求门禁、PRD 解析、发布前检查、版本节奏与反馈闭环清单。
- 发布治理：版本升至 `0.21.0`；`release-check` 要求 `references/contributing.md` 且校验 `CHANGELOG.md` 含当前版本小节；`catalog.json` / `docs/dsl.md` 与 schema 保持自动同步。
- 文档：进度规划更新；测试增至 514 项。

### 面板级局部状态与状态体积优化（Phase 2，2026-12-16）
- chart 新增 `localState` 面板级局部状态：`options[].widget` 覆盖视图字段、`tabs` 视图按钮、`triggers` 图表类目点击下钻、`backLabel` 返回默认视图；不参与全局 state 组合；运行时补齐切换/ARIA/resize/返回与图表点击绑定，CSS 支持淡入位移。
- 大状态屏图表补丁池：状态组合超过 32 时把重复的 chart diff 抽成 `payload.chartPool`，state `.charts` 用 `@index` 引用，运行时透明解析；R002 128 状态 payload 2.09MB→1.65MB，HTML 6.9MB→6.4MB。
- 元景 R002 右侧能力生态改为可交互：点击类目（技能/插件/连接器/功能标签）或页签展开 TOP 明细，返回类目，状态组合不膨胀。
- 新增 `scripts/test-state-browser.mjs` 浏览器交互回归（切页入场动画类 / 周期筛选 / 排行下钻 + 返回全国 / localState 切换），测试增至 512 项；状态组合预算告警阈值 400→200。
- 更新 schema/localState、catalog/docs、references/widgets.md。

### PRD 抽取与通用草稿（Phase 1，2026-12-16）
- 新增 `scripts/lib/prd-intake.mjs`：从 PRD 抽取章节、页面清单、表格分类（FR / 组件 / 指标口径 / 交互 / 验收）、指标与公式、交互规则、数据来源、模块清单，并生成带建议检查项的 requirements 草稿。
- `plan` 新增 `--scaffold`：输出 `intake.json` + `screen.draft.json`，按模块关键词推断 KPI/地图/趋势/表格/进度/状态组件，支持多页 `state.axes.page` 与全屏地图 `stage` 布局；每页最多 1 个地图、草稿自动限量组件；无编号短 PRD 按标题回退、纯文本编号 PRD 可识别。
- v8-114 的 R001/R010/R011/S11 长 PRD 从通用 14 组件兜底切换为 intake+scaffold 草稿（R011 识别 4 页 + 全屏地图 stage），114 案例重新生成仍 `114/114` check/render/motion 通过，0 兜底、0 多地图案例、告警 15。
- 文档：更新 `SKILL.md` 标准档 Gate 0 与 `references/brief.md` intake / scaffold 说明。

### 需求门禁与 PRD 覆盖（Phase 0，2026-12-16）
- `requirements` 门禁扩展：新增 `page / layout / interaction / series / columns / rule` 检查类型；`component / series / columns` 识别状态 option/scene 的标题/列覆盖；`manual` 仍永不算 full。
- 源 PRD 章节覆盖：`plan --strict` 生成 `requirements.json / coverage.md / assumptions.md / open-questions.md`，覆盖 PRD 叶子编号章节（点分编号与中文编号），未映射章节或空 checks 非零退出；`plan --requirements <file> --strict` 可在写 screen.json 前校验需求清单。
- `check / verify / deliver` 新增 `--source-prd <prd.md>`：同时校验 must 需求 full、源 PRD 章节覆盖率 100% 与 `dataRules` 数据规则（安全表达式，支持 `sum(path,"field")`、路径引用与比较）。
- `deliver --gate` 摘要纳入源章节覆盖与数据规则检查；R002 元景回归用例 `fixtures/requirements/yuanjing-r002.json` 覆盖 20 章节 + 2 条数据勾稽规则。

### 生成质量修复（2026-12-16）
- 头部 `wing/hud-frame/chevron` 底板改为 84px（恢复与内容区 10px 间距），移除标题局部背景/裁切；KPI 行高度上限放宽，自动布局 recipe 提升主视觉权重、压低底部行权重；`validate` 放开纯 KPI 行（≤10）的横向过挤提醒。
- 修复 `derive.lookup` 在按 lookup 输出字段 `groupBy` 时被二次补齐 `default` 覆盖的问题，并补充回归测试。
- v8-114 重新生成（v8.1）：显式布局、stage 多页、orbit/hero-rails、架构段落解析与主题跟随，114/114 check/render 通过，0 兜底，0 多地图案例，告警降至 15（需求本身要求 19–20 模块的 stage 提醒 + P001 无 KPI 提醒）。
- 页面/页签切换入场/离场动画：内置零依赖 Tween 时间线（rAF + 缓动函数 power4Out/power3Out/inCubic、stagger、可取消、后台/headless 定时器兜底）；切页先旧面板错峰淡出位移，再按「KPI → 主视觉 → 其余面板」错峰上浮入场，并按页签顺序做左右方向滑入；标题/HUD 只做透明度入场避免覆盖 `.title-wrap` 居中 transform；KPI 数字重新滚入，页签高亮即时同步；普通筛选切换保留轻量淡入；`?still`/reduced-motion 跳过。

### 自测
- `node scripts/test.mjs`：514 通过 / 0 失败。

## 0.20.0（v8 批次，2026-12-16）

### 视觉语言与主题
- 头部新增 3 种纯 CSS 风格变体：`wing` 切角翼 / `hud-frame` HUD 框 / `chevron` 斜切底板 + 刻度条。
- 面板新增组件级 `decor:"wing-frame"`（切角包边 + 侧向光带 + 底部收边）。
- 地图皮肤新增 `dots` 浅色点阵 / `sandbox` 斜视沙盘 / `neon-grid` 霓虹路网。
- 新增透明度体系：`theme.surface`（`solid | translucent | glass`）统一 panel/panel2/border/grid/glow alpha；对比度校验按嵌套有效 alpha 合成。
- 巡演聚焦改为遮罩压暗；地图/联动高亮统一 dim 规则；stage 主视觉页浮层透明度自适应。
- 新增主题：`indigo-orange` / `teal-violet` / `navy-cyan` / `light-bi`（共 17 套）。
- 新增 6 套 2456 骨架 StylePack（共 12 套）：`gov-blue` / `mech-tech-blue` / `stage-violet-gold` / `biz-amber-gold` / `eco-scene-teal` / `hud-cyan-linear`。

### 主视觉与 3D
- `scene` 增加行业预设 `datacenter / park / line / energy / water` 与镜头 `camera: iso | oblique | front | top`，支持 2.5D 沙盘底座 + 白模体块。
- `globe` 默认增加边缘放射光柱、轨道弧线与 POI 外圈（`beams:false` 关闭）。
- three 地图接入 `links`（flyline）/ `pulse`（圆环 POI）/ `heatmap`（地面热力层）/ `callout`（标注 POI），并支持 WebGL 不可用或上下文丢失时降级 2D 矢量地图。
- 新增 3D 后置评估文档 `references/3d-postfx.md`（GLB / Bloom / DOF 暂不进入默认交付）。

### 品牌、评价与工具
- 新增 Brand Kit（`brandKit`：品牌名/Logo/品牌色/字体预设）与 `fonts[]` 离线字体子集内联 + 授权 meta，详见 `references/fonts.md`。
- 新增正向视觉评价：`scripts/style-eval.mjs`（320×180 缩略图主视觉识别度、StylePack 家族一致性、匿名盲评）与 `benchmarks/visual-eval.md`；`SC-WHITESPACE` / `SC-FOCAL` 增加 hero 留白豁免。
- client live 支持 metrics / progress / rank / chart 原地过渡；新增 `scripts/test-client-live-browser.mjs` 浏览器回归。
- showcase 增加 12 个 StylePack 预览页与 ScenePack 卡片；模板新增 `datacenter-2.5d` / `energy-station-2.5d` / `light-bi-park`。
- 新增发布自检 `scripts/release-check.mjs` 与 `npm run release:check`；`package.json` 增加 `files` 白名单。

### 交付 / 交互 / 数据 / 修改（Phase 1–3 核心）
- 交付：`deliver --gate` 统一门禁报告（`summary.json` + `delivery-report.html`）、`--target`、`--baseline`、`--diff`、`--breakpoints`、`--data-contract`；manifest 角色与字体授权。
- 修改：`edit --op` 意图级操作、影响分析 `--plan/--explain`、修复建议 `--suggest`、历史 `--undo/--redo`、组件片段库、`--patch` 扩展。
- 数据：`data inspect/contract/diff`；`derive` 的 lookup/bucket/window/topN 与 trace；`check --data-contract`。
- 交互：`interaction` 声明（filterBar/crossFilter/drillPath/deepLink/embed/kiosk/multiSelect）+ 可选交互运行时；rank/table/list/status linkGroup。

## 0.19.0

- v7：质量门禁、视觉语言、多页 Shell、3D 与资产规范；Director 自动巡演、StylePack × ScenePack、双评分台账。
