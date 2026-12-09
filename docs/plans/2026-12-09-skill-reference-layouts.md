# 2026-12-09 开发计划：参考布局能力补齐

状态：**A–H 已完成（2026-12-09）；F 采用方案 B**  
分支：`feat/visual-v2-canvas-profiles`  
当前已完成：`hero-rails` 布局、地图 callout 卡片、`stage.safeArea`、地图聚焦/压暗、heatmap、自定义 GeoJSON、图片/视频底图、左标题/中页签/右时钟、120px KPI sparkline。

## 0. 这轮结论

看了 14 张参考布局后，确定后续只补 **skill 通用能力**，不再为单个项目补业务空态。

已确定的原则：

- 新能力全部 opt-in / 新布局类型，不改变旧 `row / col / grid / orbit / stage` 语义
- `hero-rails` 必须显式使用，不进入默认 auto 评分，避免旧 auto 屏换布局
- 地图主显示区优先保护；不能靠面板和地图“叠着看”
- 真 3D 城市/地球/楼宇/曲面不硬做，走静态图/视频或外部 3D

## A. P0：`stage.safeArea` 改成 opt-in（兼容旧屏）

现状：`stage` 地图浮层压中央时，未写 `safeArea` 也会给 warning，旧 stage 屏的 check 日志会变化。

计划：

- [x] 只有显式 `stage.safeArea` 才启用强制校验（覆盖即 error）
- [x] `hero-rails` 自动拥有安全区，不需要 `safeArea`
- [x] 未写 `safeArea` 的旧 `stage` 完全保持原行为，不新增 warning
- [x] 更新 `references/layouts.md` / `spec.md` / `SKILL.md`
- [x] 回归：旧 `examples/stage-command.json`、`fixtures/dsl/valid/stage.json` 无新增 warning
- [x] 测试：显式 safeArea 中心浮层 error；侧栏通过

验收：旧 stage 屏渲染和 check 输出不变；新屏可用 safeArea 强制保护。

## B. P0：静态 3D/2.5D hero 资产打包

现状：`image` / `image.media:"video"` 能引用本地路径，但不会自动复制到 `dist`；发给别人容易丢图/丢视频。

计划：

- [x] 扫描 spec 中 `image` / `video` 的本地 `src`（非 http/data）
- [x] 复制到 `<out>/assets/media/<hash>-<basename>`，HTML 改写相对路径
- [x] 支持 `--assets inline` 的小图 data URI（只对小图，避免 HTML 过大）
- [x] `deliver --check` 校验媒体文件存在、无外链、CSP 不变
- [x] `stage.base` 支持 image/video 全屏；示例模板 `templates/hero-rails.json` 增加 media 版本
- [x] 文档：`references/widgets.md#image`、`references/layouts.md#stage`、`references/spec.md`
- [x] 测试：本地 png/mp4 → dist 文件存在、HTML 路径正确、离线可读

验收：把 `dist/` 单独发给同事，3D/2.5D 静态背景下不丢图。

## C. P0：Sankey / 能量流

参考图 2 底部是真正的能量流向图，现有 `flow` 只是步骤条。

计划：

- [x] 新增 `chart.kind:"sankey"`（或 `flow` 的 `direction` 流向变体）
- [x] 数据：`nodes: [{name, value?}]`、`links: [{source,target,value}]`
- [x] 样式：节点/连线主题色、主链路高亮、数值标签、单位
- [x] 支持 state / bind / audit
- [x] 新增示例或模板：能源流/资金流
- [x] 测试：option 结构、节点/连线、空数据、状态切换
- [x] 文档：`references/widgets.md`、`docs/dsl.md`

验收：图 2 那种“电网→储能→PCS→负荷”的能量流能由 JSON 直接生成，不手写 ECharts。

## D. P1：视频/直播面板

参考图 1 右侧、图 9 浮动车辆卡。

计划：

- [x] 基于 `image.media:"video"` 增加“视频面板”组合：标题、状态、时间、浮层指标
- [x] 支持本地 mp4、`poster`、`autoplay/muted/loop/controls`
- [x] 浮层信息用内置 `text/metrics/status` overlay，不手写 HTML
- [x] 无视频源时降级为 poster/占位
- [x] 测试：video 标签、降级、离线文件

验收：视频面板可直接放进 `hero-rails` 的 hero 或侧栏。

## E. P1：地图外环 / callout 避让 / 本地瓦片

参考图 4、5、8、14。

计划：

- [x] `map.ring`：地图四周外环、刻度/光带；可配数字/单位；不进入地图安全区
- [x] callout 卡片避让：ECharts `labelLayout.hideOverlap` + 可配 `dx/dy`；冲突时隐藏低优先级
- [x] callout 选中态 / tone 颜色：`tone: ok|warn|bad|info`
- [x] 本地 XYZ 瓦片：`basemap:"tiles"` 在 inline / shared / deliver 三种模式的复制与降级
- [x] 文档与测试

验收：地图外环不压图；callout 不互相叠；本地瓦片复制后离线可用。

## F. P2：客户端布局切换（解决 1120 状态 / 8GB）

现状：4 视图 × 4 时间 × 5 作物 × 14 区县 = 1120 个构建期状态，需要 `NODE_OPTIONS=--max-old-space-size=8192`。

计划（二选一）：

- [ ] 方案 A：客户端按 view 切换布局，只构建数据状态，不展开全部 view 组合（未采用）
- [x] 方案 B：分视图增量构建，每个 view 独立 HTML + 共享状态壳（已采用）

验收：1120 级组合不再依赖 8GB；现有 4 视图可切换；旧状态深链可用。

实现（方案 B）：`render/deliver --split-views [--view-axis <name>]`。视图轴从状态矩阵中剥离，每个视图独立渲染其余数据轴（4×280）；入口 `index.html` 负责视图选择与旧深链跳转（`#view=…&time=…` → `view-2.html#time=…`）；视图页左下角有切换条并保留当前 hash。`deliver` manifest 记录 `splitViews`，`--check` 扫描全部 HTML。压测 4×4×5×14：每视图 280 状态，峰值内存约 127MB。

## G. P2：client-live 支持 state / 页面侧轮询

现状：live 网关能整页重建；`client-live` 不支持 state；页面侧 5 分钟轮询、300ms 防抖、requestId、last-good 未做。

计划：

- [x] client-live 增加 state 感知更新
- [x] 按看板周期：F-4 5 分钟，F-5/F-6 30 分钟；页面侧调度
- [x] 300ms 防抖 + requestId 竞态 + 失败保留 last-good + stale 角标
- [x] 状态切换不混用上一状态数据
- [x] 测试：接口失败、断网、状态切换

验收：页面不刷新整页也能按状态更新，失败保留旧值。

## H. P2：空值/缺月/空列表

- [x] KPI/metrics 单点 null → `--`，附“暂无数据”
- [x] 图表缺月断点 + “数据月份不足 12 个”
- [x] F-5 无预警绿色安全态
- [x] F-6 无滞后项目正向态；`fundTotal=0` 时到位率 `--`
- [x] F-4 当日无计划 → 完成率 `--` + 提示
- [x] 统一 `emptyText` / `emptyHint` 与单值 null 的展示规则

## I. 不做

- 真 3D 城市/地球/楼宇/曲面 HUD：ECharts geo 不做，走静态 3D 图/视频或外部 three.js
- 继续调 `map3d` 侧壁：偏移副本无法与地图完全重合；参考图 10 的质感来自预渲染
- 在线地图/在线瓦片：只支持本地瓦片

## J. 明天执行顺序

1. `stage.safeArea` opt-in（0.5 天，先做兼容）
2. 静态 3D/2.5D 资产打包（1 天）
3. Sankey（1 天）
4. 视频面板（0.5 天）
5. 地图外环 / callout 避让 / 本地瓦片（1–2 天）
6. P2 按剩余时间

## K. 验收与回归

- [x] repo 自测全绿（2026-12-09：380 通过）
- [x] golden 全量重算（新增 media / sankey / ring / 空态样式后有意更新）
- [x] 已安装 skill 同步后自测全绿（380 通过）
- [x] 更新 `catalog.json` / `docs/dsl.md` / `references/*` / `SKILL.md`
- [x] 更新 zip 包
- [x] 提交并推送（`f3349c5` 已补推；今日 7 个提交）

## L. 需要准备的外部资产

- 3D 城市/园区/楼宇/地球的静态渲染图或视频（用于 `stage.base` / `image.media`）
- 本地卫星/城市 XYZ 瓦片目录（用于 `basemap:"tiles"`）
- 视频/图片授权确认
- 14 张参考图中要 1:1 复刻的目标屏清单（先选 2–3 张做模板）

## M. 当前状态（2026-12-09）

- 今日完成：stage.safeArea opt-in、本地媒体打包、Sankey、视频面板、地图外环/hideOverlap、client-live state、单值 null/缺月/空态
- 待定：F 客户端布局切换（A/B 二选一，需单独评估 1120 状态的产物结构与深链兼容）
- 本地/远端：`feat/visual-v2-canvas-profiles`，自测 380 通过
- 已安装 skill：380 通过
- zip：`/Users/wangshuai/Desktop/screen-gen-skill-2026-12-09.zip`
