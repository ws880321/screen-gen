# Changelog

## 0.21.0（工作流、门禁与质量治理，2026-12-16）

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

# Changelog

- **模板与旗舰示例升级（2026-12-21）**：17 个 `templates/*.json` 全部改为 `stylePack` × `scene` 驱动（移除冗余 theme/fx/header.style）；新增 4 套 StylePack：`twin-indigo`、`twin-teal-violet`、`light-bi-clean`、`navy-cyan-grid`（共 16 套）；新增旗舰示例 `examples/flagship-hud.json`（暗蓝青紫网格 + 城市指挥自动布局）与 `examples/flagship-light.json`（浅色 BI 简报 + 经营总览），均已校验 0 warning 并登记黄金哈希；测试 **534 通过**。
- **需求语义门禁增强（2026-12-21）**：requirements 新增 `widgetField` 与 `relation` 检查类型，`lintRequirements` 结构诊断；测试 532 通过。

- **旗舰上限升级（2026-12-21）**：
  - 新布局 `layers` 自由画布：`coord: body|stage`、子项 `rect`/`z` 任意叠放/重叠/出血；组件新增 `surface: none|flat|edge|floating` 与 `z-index`，surface/art CSS 按需注入（旧产物字节不变）。
  - 新组件 `art`：声明式 SVG/HTML 数据艺术模板，支持 `{{path}}` 插值、`{{#each}}` 循环、`{{#if}}` 条件与 `data`/`vars` 绑定；`custom` 同步支持同一套模板插值与 `custom.bind`。
  - 材质/字体：顶层 `atmosphere`（beam/vignette/grid/aurora/editorial）注入 CSS 舞台氛围层；主题对象支持 `fontDisplay` / `fontNum` / `fontBody` / `fontSerif` 覆盖字体角色变量。
  - 新旗舰 `examples/flagship-command-2.json`：`layers` 全屏构图 + `art` 光环/轨道场 + `scene` 2.5D 数据中心 + `surface` 浮层 + `atmosphere` beam + `director` 导览（13 组件，0 warning）。
  - 设计质量门禁：lint 新增 `DSL080` 提示均质卡片墙；视觉基线加入 `flagship-command-2` / `flagship-hud` / `flagship-light`（13 张）。
  - 测试 **539 通过**。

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
