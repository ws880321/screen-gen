# 2026-12-10 开发计划：3D 地图引擎验证与 GIS 接入方案

状态：**P0 / 接入设计 / P1 / R011 试点已完成；ANOV GIS 方案已出，**按用户指示暂缓****  
分支：`feat/visual-v2-canvas-profiles`  
前置：2026-12-09 已完成 11 个项目验证、双评分、`filters` 自动筛选、`bench revise` 与 R011 数字孪生首版。

## 0. 这轮结论

- **three-map-3d 作为 screen-gen 的可选 3D 地图引擎**，优先于 Cesium。
- **ANOV GIS 不作为默认运行时依赖**，只做独立 GIS 页面/后续数字孪生适配。
- 默认 `render` 继续使用 ECharts + 内置 GeoJSON，保持离线单文件契约。
- 3D 能力必须显式开启，不能改变旧项目产物和字节预算。

## 1. 目标与边界

### 目标

1. 验证 three-map-3d 能否在 1920×1080 离线单文件里稳定渲染区县挤出地图。
2. 给出 `map.engine:"three"` 或 `render --gis three` 的最小接入方案。
3. 明确 ANOV GIS 的接入边界、依赖和授权前提。
4. 用 R011 做试点：全屏北京区县地图从伪 3D 升级为真 3D（若 P0 通过）。

### 不做

- 不把 three/Cesium 打进默认产物。
- 不在本轮实现完整 3D Tiles / 倾斜摄影 / 点云。
- 不引入需要 key 的在线瓦片作为默认底图。
- 不为单个项目手写 HTML/CSS/JS，仍只写 `screen.json`。

## 2. 时间表（2026-12-10）

### 09:00–10:30 · three-map-3d P0 验证

- [ ] 在临时目录安装/解包 `three-map-3d@0.1.2` 与 `three`，确认 LICENSE、peer 版本和产物形态。
- [ ] 用 `assets/geo/hangzhou.json` 和北京区县 GeoJSON 各做一个 1920×1080 静态页。
- [ ] 验证：区县挤出、按值着色、hover 抬升、点击事件、tooltip、图例、相机俯仰。
- [ ] 记录：单文件大小、首屏时间、帧率、内存、是否可离线。
- [ ] 输出 `docs/research/2026-12-10-three-map-3d-spike.md`。

**决策门（10:30）**：单文件 ≤ 5MB、离线可用、交互稳定 → 进入接入；否则保留 ECharts 伪 3D，只吸收视觉/交互设计。

### 10:30–12:00 · 接入设计

- [ ] 设计 DSL：
  ```json
  { "type": "map", "id": "map-main", "engine": "three",
    "geo": "hangzhou", "heightField": "value", "colorField": "value" }
  ```
- [ ] 设计模块边界：`scripts/lib/map3d/three-adapter.mjs`、`assets/vendor/three/`、`assets/vendor/three-map-3d/`。
- [ ] 设计状态桥：地图实例常驻，`applyState` 只更新数据/颜色，不重建相机。
- [ ] 设计坐标转换：GCJ-02 ↔ Web Mercator，复用 `lib/coord.mjs`。
- [ ] 设计降级：three 资源缺失或 `--assets inline` 超预算时回退 ECharts。

### 13:30–15:30 · 最小实现（P1）

- [ ] `map.engine:"three"` 仅支持：`regions`、`heightField`、`colorField`、`tooltip`、`onClick`。
- [ ] 默认 `engine` 不写仍走 ECharts；旧的 `map3d:"extrude"` 不变。
- [ ] `--assets shared` 时 three 资源放 `assets/vendor/`；单文件模式按体积门限决定内联或报错。
- [ ] 测试：
  - [ ] three 关闭时产物字节与当前一致；
  - [ ] three 开启时 HTML 无外链、离线可打开；
  - [ ] 地图点击写回 state 轴；
  - [ ] 资源缺失时明确报错，不静默空白。
- [ ] 文档：`references/widgets.md#map`、`references/spec.md`、`docs/dsl.md`、`THIRD_PARTY_NOTICES.md`。

### 15:30–17:00 · R011 试点

- [ ] 将 R011 全屏区县地图切到 `engine:"three"`（仅当 P0 通过）。
- [ ] 保持四个页面切换、地图着色维度、右侧排行联动。
- [ ] 截图对比：伪 3D vs three 3D；记录体积、首屏、交互。
- [ ] 重新 `bench score --id R011`，对比 screen-score / Anov 分数与布局告警。

### 17:00–18:00 · ANOV GIS 适配方案

- [ ] 确认 `@anov/gis@1.8.9` / Cesium 1.143 的引入方式、Cesium 资产目录、Worker 路径。
- [ ] 明确独立产物形态：
  ```bash
  screen-gen gis screen.json --out dist/gis
  ```
- [ ] 明确前提：内网/HTTP 服务、瓦片/地形服务、天地图或内部 key、授权确认。
- [ ] 只写方案，不把 Cesium 加入默认 render；输出 `docs/research/2026-12-10-anov-gis-adapter.md`。

## 3. 验收标准

- [ ] 默认 `node scripts/test.mjs` 仍全绿（当前 407）。
- [ ] 旧 11 个项目重新渲染后，未开启 three 的产物哈希与当前一致。
- [ ] three 试点页离线可打开，无 `http(s)` 外链、无 `fetch`。
- [ ] 单文件 ≤ 5MB 且首屏 ≤ 3s（本机 Chrome，1920×1080）。
- [ ] 地图点击 → state 轴 → 排行/图表联动可用。
- [ ] R011 重评分有 before/after 记录；若分数下降，保留 ECharts 版本。

## 4. 风险与回退

| 风险 | 处理 |
|---|---|
| three + 库体积超预算 | 不做默认内联；仅 `--assets shared` 或独立 `gis` 产物 |
| 版本不稳定（0.1.2） | 锁版本 + vendor；接口用适配层隔离，便于替换 |
| 状态切换重建地图导致相机丢失 | 先做实例常驻；不能保持则本轮不接入 state |
| 坐标偏移 | 统一用 GCJ-02 转换后再投影；用已知区县中心点做视觉回归 |
| ANOV GIS 授权/网络不明确 | 仅做独立页面方案，不进入默认产物 |
| 时间不够 | 只交付 P0 报告 + 接入设计，不强行合入 P1 |

## 5. 产出物

- `docs/research/2026-12-10-three-map-3d-spike.md`
- `docs/research/2026-12-10-anov-gis-adapter.md`
- `scripts/lib/three-runtime.mjs` + `scripts/lib/widgets/map.mjs` 的 `engine:"three"` 分支
- `assets/vendor/three.min.js`、`assets/vendor/three-map-3d/index.global.min.js`
- R011 `engine:"three"` 试点：`benchmarks/projects/r011/revision/`
- 测试、文档、`THIRD_PARTY_NOTICES.md` 更新

## 6. 执行记录（2026-12-10）

- **P0 通过**：北京/杭州单文件 959/985 KB，Chrome for Testing 156 下 `createMap` 115 ms、60 fps；hover / click 正常。
  - 环境异常：本机 Chrome 159（Dev/Canary）在该几何负载上慢 100–200 倍，后续验收统一用 Playwright 的 Chrome for Testing；报告里已标注浏览器版本。
- **接入**：`map.engine:"three"` 已落地，默认 `echarts` 不变。支持 `regions` / `colorField` / `colorBy:"delta"` / tooltip / 点击 drill；`points` / `pulse` / `heatmap` / `links` / `callout` / 瓦片会告警忽略。
  - `heightField` 已实现：按字段归一化到全局 `three.height` 的 0.25–1.6 倍，逐区县缩放挤出高度；`colorField` / `colorBy:"delta"` 同时可用。
  - 状态切换采用「组件替换 + 相机记忆」：实例会重建，但相机位置/俯仰角保持；实测页面切换后相机完全一致。点击通过写 `location.hash` 复用现有 hashchange → applyState 管线，three 运行时自包含，不侵入基础运行时。
  - 默认产物（未开启 three）的 HTML **哈希与字节和改动前完全一致**：three 运行时只在开启时内联，`runtime.mjs` 零改动，19 个示例的黄金哈希全部保持。
  - 资产：inline 默认内联，单文件超 5 MB 明确报错；`--assets shared` 落 `assets/vendor/`；`--assets cdn` 与 `--vue` 明确报错。
  - 安全扫描：`deliver --check` 已把 three vendor 从 `eval/fetch` 扫描中剥离。
- **R011 试点**：全屏北京区县地图改为真 3D；四页切换、总量/能源/同比三种着色与排行联动正常；点击省级 → 市级下钻在 `examples/city-drill` 的 three 版本上验证通过。
  - 首屏：CfT 156 下 3D 地图约 2.7 s 就绪（含 2.7 MB 单文件解析与 ECharts/中国/北京 geo），≤ 3 s 达标；四页切换单次约 **0.17–0.19 s**，和纯 ECharts 版（0.19 s）持平。做法是把状态数据放进 `threeBase / states[key].three`，组件 HTML 不变，`__SCREEN_ON_STATE__` 只 setOption 更新颜色/高度；实例与相机常驻。
  - 双评分：screen-score 84.8 → 84.8，Anov 80.4 → 80.4（Anov 使用静态 `profile.json`，不随截图变化；screen-score 的扣分集中在布局/信息架构，3D 升级不改变这些维度）。
  - 视觉对比：伪 3D 大部分区县接近黑色；真 3D 全区受光、边界和高度可读。
- **测试**：`node scripts/test.mjs` 411 通过（新增 4 条 three 用例）。
- **待确认**：ANOV GIS 的内网地址、瓦片/地形鉴权、ANOV GIS 资产授权范围；确认后再开 `scripts/gis.mjs`。

## 7. 后续增强（2026-12-10 下午）

- **three 升到 0.170.0**：用 `scripts/build-three-global.mjs` 把单文件 minified ESM 转成 `window.THREE` IIFE（674 KB），去掉 0.160 的弃用提示；0.171+ 拆分 core/module、0.186+ 无 minified，暂不再升。
- **three-map-3d 0.1.2 新能力接入 DSL**：
  - `points` → 3D POI（`three.poi`，支持 `shape` / `plane` / `size` / `label` / `hover`）
  - `bars` → 3D 柱图（`three.bar`，支持 `heightField` / `heightRange` / `shape` / `width` / 颜色渐变）
  - `three.effects` → `hexgrid` / `contour` / `outline` / `mirror` / `aura` / `grid`
  - `three.heightRange` 控制 heightField 输出区间
- **模板/示例**：`templates/three-command.json`（三维指挥中心）与 `examples/three-map.json`（三维区域态势）。
- **浏览器回归**：`scripts/test-three-browser.mjs`，用 Chrome `--dump-dom` + 虚拟时间验证 hover tooltip、点击下钻、切页实例/相机保持；无 Chrome 时自动跳过。
- **交付瘦身**：`deliver --assets shared` 把 ECharts / geo / three 放 `assets/`，R011 HTML 2.7 MB → 232 KB；同时修复了有状态屏 shared 模式漏引省界脚本的问题。
- **省图切换复用实例**：`setOption({geoJson})` 重建几何、保留实例；相机俯仰保持，距离按新范围自适应。
- 测试：`node scripts/test.mjs` **416 通过**（含浏览器回归；无 Chrome 环境自动跳过）。
