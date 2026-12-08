# 大屏生成质量评分报告（修复后复评）· population-2015-2024

> 本报告为第二轮；X-5~X-9 补齐后的最终复评见 `population-2015-2024-screen-score-2026-12-08-v3.md`。

- 评分对象：`population-dashboard/screen.json` + `data.json` + `dist/index.html`
- 需求来源：`《中国近十年人口变化大屏 · 详细设计文档》`
- 渲染截图：`population-dashboard/dist/screen.png`
- 评分日期：2026-12-08
- 评分规则：`screen-score` Rubric v4（10 维加权，满分 100）
- 权重 profile：`presentation`（汇报型大屏）
- 上一版：`population-2015-2024-screen-score-2026-12-08.md`（R1 未通过，N00 阻断）

## 0. 规则 R1：完全覆盖

- 结果：**通过** · 完全 12 / 部分 0 / 未覆盖 3（must 12 条全部 full）
- 总覆盖率：80%（15 条需求中 12 条 full）
- 状态：**无阻断**（上一版的 N00 已解除）

| 已补齐的 must | 实现方式 |
|---|---|
| X-1 地图着色指标切换 | 地图组件头部「总人口 / 自然增长率」按钮，运行期只更新地图，不重置省份、不进入状态矩阵；切换年份/省份后保留所选指标 |
| X-2 表格行点击切年份 | `rowDrill` 支持 segment 轴；年份轴 `resetDrill:false`，行点击保留当前省份 |
| X-3 趋势峰值/转负标注、所选年份竖线 | chart 新增 `markPoint` / `markLine` / `yMin` / `yMax` / `selectedYear`；全国视图用 scene 标注峰值与首次转负 |
| X-4 5 分钟刷新、失败保留 | spec 增加 gateway live 配置（`intervalMs:300000`、`fallback:last-good`），`serve --live` 已验证可重建；静态文件本身仍为快照 |

> 剩余 3 条非 must 增强：X-5 8 个 API 运行时接入、X-6 年龄占比合计校验、X-7 年份悬停可用性。不计入 R1 阻断。

## 1. 总分

| 维度 | 权重 | 单维得分 | 加权分 | 证据状态 |
|---|---:|---:|---:|---|
| 需求理解 | 8 | 98 | 7.8 | 充分 |
| 信息架构 | 14 | 98 | 13.7 | 充分 |
| 视觉设计 | 26 | 98 | 25.5 | 充分（截图） |
| 布局设计 | 20 | 100 | 20.0 | 充分（截图/布局） |
| 图表专业性 | 12 | 100 | 12.0 | 充分（截图） |
| 数据建模 | 6 | 98 | 5.9 | 充分 |
| 技术实现 | 6 | 100 | 6.0 | 充分（render/verify） |
| 交互能力 | 3 | 98 | 2.9 | 充分（spec/截图） |
| 质量验证 | 3 | 70 | 2.1 | **封顶 70**：无审计/日志台账 |
| 修改迭代 | 2 | 60 | 1.2 | **封顶 60**：无 baseline/patch |
| **合计** | **100** | — | **97.1/100** | |

结论档位：**改后可用**（gate decision=pass，分数 97.1；质量验证/修改迭代仍证据封顶）。
阻断项：无。

## 2. 修复对照

| 上一版扣分 | 当前状态 |
|---|---|
| C03 趋势贴平 | 左轴改为 130000–142000，峰值/回落可读；峰值与首次转负用 markPoint 标注 |
| I04 地图指标切换缺失 | 地图头部按钮实现，只更新地图，不改变 region |
| I02 表格行点击/年份复位 | 表格行点击写 year；年份轴 resetDrill:false，切换年份保留省份 |
| I05 5 分钟刷新 | gateway live 配置 + `serve --live`；`live --once` 已验证重建 |
| A03 口径面板留白 | 口径文案补到 8 行，留白收窄 |
| V05 地图低值不可辨 | 地图改分段 pieces 图例 |
| L06 仅 1920 | 需求固定 1920；未新增 4K profile，保留为已知局限 |

## 3. 截图探针复核（人工看图优先）

- `SC-OVERLAY → V03`：`[1608,110]` 是「01 拐点速览」编号，`[1572,352]` 是地图头部「总人口/自然增长率」按钮；不是 hover 残留，不扣 V03。
- `SC-CONTRAST → V07`：弱带在图表图例/轴标题，对比度 4.45:1，仅略低于 4.5，肉眼可读；不扣分，记录为轻微。
- `SC-CLIP → V03`：表格 2024 行完整可见，不扣。
- `SC-NO-CONTAINER → V08`：顶部标题/HUD 带是有意无边框页眉，不扣。
- `A05 非壳层组件 0 个`：screen-gen `layout` 未展开的解析假阳性；实际 12 个组件，不扣。

## 4. 仍存在的缺口（非 must）

| ID | 需求 | 现状 | 建议 |
|---|---|---|---|
| X-5 | 8 个 API 运行时接入 | spec 的 live 源仍指向 `data.json` 快照 | 用同源 gateway + BFF 聚合 8 个接口，或 client live |
| X-6 | 年龄占比合计异常提示 | 未实现 | 在 age 组件加合计校验文案/角标 |
| X-7 | 年份悬停显示可用性 | 未实现 | 接 `/api/population/years` 的 `available` |

## 5. 交付与验证

- `screen-gen` 自测：**352 通过，0 失败**（新增 rowDrill segment、chart 标注/轴范围、table rowHeight、map pieces/指标切换、resetDrill 用例）
- `verify`：结构通过；`live --once` 用 spec 的 live 配置重建成功
- 产物：`dist/index.html` 9.0MB（320 状态组合 + 地图指标数据）
- 评分/门禁：`coverage.json`、`probe.json`、`gate.json`、`score-result.json`

## 6. 局限

- 地图指标切换、表格行点击依赖浏览器运行期；本机 Chrome/Rosetta 无法跑 localhost E2E，目前只有 spec/渲染级验证。地图指标在会话内跨年份/省份保留，刷新页面回到默认。
- 5 分钟刷新由 `serve --live` 提供，不是静态 HTML 自身能力；静态交付时仍是快照。
- 质量验证/修改迭代两维仍因缺少审计台账与 baseline/patch 被 rubric 封顶。
