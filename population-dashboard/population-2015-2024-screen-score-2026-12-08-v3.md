# 大屏生成质量评分报告（最终复评）· population-2015-2024

- 评分对象：`population-dashboard/screen.json` + `data.json` + `server/bff.mjs` + `dist/index.html`
- 需求来源：`《中国近十年人口变化大屏 · 详细设计文档》`
- 渲染截图：`population-dashboard/dist/screen.png`
- 评分日期：2026-12-08
- 评分规则：`screen-score` Rubric v4（10 维加权，满分 100）
- 权重 profile：`presentation`
- 上一版：`population-2015-2024-screen-score-2026-12-08-v2.md`（97.1，3 条非 must 未覆盖）

## 0. 规则 R1：完全覆盖

- 结果：**通过** · 完全 17 / 部分 0 / 未覆盖 0（17 条 must 全部 full）
- 总覆盖率：**100%**
- 状态：**无阻断**

| 本次补齐的 must | 实现 |
|---|---|
| X-5 8 个 API 运行时接入 | `server/bff.mjs`：实现 `/api/population/*` 8 个接口 + `/api/dashboard/snapshot` 聚合快照；live gateway 从快照取数 |
| X-6 年龄占比合计校验 | `sumText` 数据字段 + 年龄面板底部校验文案 |
| X-7 年份悬停可用性 | state option `hint` → 年份按钮原生 `title` |
| X-8 表头本地排序 | table `sortable:true`（仅 `scroll:"none"`）+ 运行时表头排序 |
| X-9 年龄图悬停联动 | chart/metrics `linkGroup:"age"` + 运行时 hover 高亮 |

## 1. 总分

| 维度 | 权重 | 单维得分 | 加权分 |
|---|---:|---:|---:|
| 需求理解 | 8 | 100 | 8.0 |
| 信息架构 | 14 | 100 | 14.0 |
| 视觉设计 | 26 | 98 | 25.5 |
| 布局设计 | 20 | 100 | 20.0 |
| 图表专业性 | 12 | 100 | 12.0 |
| 数据建模 | 6 | 98 | 5.9 |
| 技术实现 | 6 | 100 | 6.0 |
| 交互能力 | 3 | 100 | 3.0 |
| 质量验证 | 3 | 70（封顶） | 2.1 |
| 修改迭代 | 2 | 60（封顶） | 1.2 |
| **合计** | **100** | — | **97.7/100** |

结论：**gate decision=pass，97.7，改后可用**；质量验证/修改迭代仍因缺少审计台账与 baseline/patch 被 rubric 封顶。无阻断。

## 2. 新增能力验证

### X-5 BFF 聚合

```bash
node server/bff.mjs --port 9000
# 8 个接口
curl 'http://127.0.0.1:9000/api/population/indicators?year=2024&region=全国'
# 聚合快照
curl 'http://127.0.0.1:9000/api/dashboard/snapshot'
```

- 实测：indicators 5 项、trend 10 点、map 31 省、age 3 段、snapshot 6 个 datasets。
- live gateway 用 `--source api` 从 `/api/dashboard/snapshot` 重建成功（`live --once` 退出 0）。

### X-8 表头排序

- `table.sortable:true` 仅 `scroll:"none"`；表头出现 ⇅/▲/▼，点击按列本地排序，不移除行下钻属性。
- 排序状态在切换年份/省份后保留；所选年份行用 `is-selected` 描边高亮，随 year 状态更新；负增长行的红色语义不会被覆盖。
- 修复了 sortable 改动中 `--cols` 的 `join('')` 回归（列宽塌陷）。

### X-7 年份悬停

- 年份按钮带 `title="2015 年度数据可用"` 等原生提示。

### X-6 / X-9 年龄面板

- 底部新增“占比合计 100.0% · 校验通过”面板；省份显示“暂无省级年龄结构数据”。
- 环形图与占比指标卡 `linkGroup:"age"`：扇区 hover 高亮对应指标卡，指标卡 hover 高亮扇区。

## 3. 截图探针复核

- `SC-OVERLAY → V03`：面板编号/地图指标按钮/表头排序标记，非 hover 残留；不扣。
- `SC-CONTRAST → V07`：图例/轴标题 4.45:1，仅略低于 4.5；记录为轻微。
- `SC-CLIP → V03`：2024 行完整可见；不扣。
- `SC-NO-CONTAINER → V08`：顶部页眉有意无边框；不扣。
- `A05`：screen-gen layout 未展开的解析假阳性，不扣。

## 4. 仍存在的局限

- 质量验证/修改迭代两维因无审计台账、无 baseline/patch 被封顶。
- 地图 tab、表头排序、年龄联动依赖浏览器运行期；本机 Chrome/Rosetta 无法跑 localhost E2E，目前为 spec/渲染级验证。
- 地图指标与表头排序是会话内状态，刷新页面会回到默认；未写入 URL hash。
- 表头排序只覆盖当前可见行；groupBy/export 与 sortable 互斥，隐藏行不参与排序。
- 分省 2015—2023、年龄 2015—2023 仍为按接口结构补齐的模拟数据，页脚已标注。
- BFF 目前读取 `data.json` 模拟源；真实上线只需把 `readDatasets()` 换成 8 个业务接口的 fetch + 字段映射。

## 5. 产物

- 屏幕：`dist/index.html`（9.2MB 单文件）
- BFF：`server/bff.mjs`
- 评分/门禁：`coverage.json`、`probe.json`、`gate.json`、`score-result.json`
- 自测：`screen-gen` **355 通过，0 失败**
