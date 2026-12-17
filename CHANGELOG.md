# Changelog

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

# Changelog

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
