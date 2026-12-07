# 视觉系统 V2（全局能力）

V2 不是某几张屏的定制皮肤，而是渲染器默认的视觉层：所有 `screen.json` 自动继承，主题只决定艺术方向。

## 1. 主题艺术指导（`THEME_ART`）

`scripts/lib/themes.mjs` 为 7 套主题分别定义：

| 字段 | 作用 |
|---|---|
| `art` | 背景语法：space / paper / print / industrial / organic / emergency / violet |
| `radius` | 面板圆角；政务 4px、红黑 2px、碳绿 16px |
| `blur` | 面板磨砂强度；纸墨与印刷感主题降低 |
| `titleFont` | `display` 或 `serif`；标题与面板标题共用 |
| `panelSheen` / `panelGlow` | 面板扫光与内发光强度 |
| `kpiSize` | KPI 数值基准字号 |

这些值通过 `themeCssVars()` 注入 CSS 变量：

```text
--font-display / --font-title
--panel-radius / --panel-blur
--panel-sheen / --panel-glow-opacity
--title-size / --title-spacing / --kpi-value-size
--art-id
```

## 2. 画布氛围

`styles.mjs` 按 `body[data-theme]` 输出不同的背景语法，而不是同一张底换色：

- `deep-space`：深空星点 + 冷光网格 + 紫色副光
- `gov-steady`：金色径向光 + 88px 政务网格，无动画
- `light-business`：纸白底 + 蓝灰网格，无暗角
- `industrial-energy`：琥珀斜纹 + 网格
- `carbon-green-energy`：等高线纹理 + 绿色网格
- `red-black`：水平扫描线 + 更强暗角
- `violet`：紫/粉 mesh 光斑

## 3. 面板与字体

- 标准面板降低扫光/内发光，主面板（hero）单独加强边框、底色和阴影；
- 面板标题使用主题 `--font-title`，标题字体不再一律宋体；
- KPI 数值使用 `--kpi-value-size`，窄体等宽数字保留；
- 有标题的 `text` 组件默认走标准面板，无标题文本保持 bare（见 `scripts/lib/widgets/text.mjs`）。

## 4. 图表

- 轴标签 11px、网格线更弱、图例改为圆角块；
- 环形图圆心显示总计（合计为 100% 的占比图自动跳过）；
- 柱体最大宽度 20px、顶部圆角 4px；
- 地图名称标签仍由 `labels` 显式开启，避免省图被地名塞满。

## 5. 视觉门禁

`checkRects()` 新增主次数据面板面积比检查：

- 只统计 `chart / map / table / rank`；
- 最大 / 第二大 < 1.35 时告警，防止回到“所有卡片一样大”；
- 与 screen-score 的 A01 方向一致，但不把 timeline/flow 等支撑面板算成 hero。

## 6. 回归

改动视觉层后必须：

```bash
node scripts/test.mjs
for d in demo/rounds/*/; do node bin/screen-gen.mjs check "$d/screen.json" --data "$d/data.json"; done
```

并重跑 `verify --screenshot` 与 `generation_gate.py`，确认无容量告警、无门禁回退。

## 7. 原生分辨率与设计密度（stage）

```json
"stage": { "output": [3840, 2160], "design": [2560, 1440], "density": "compact" }
```

- `output` 是输出画布；`design` 是布局求解坐标。两者同宽高比。
- 输出 / 设计 = UI 缩放：`3840/2560 = 1.5`。字号按设计 px 写，最终放大 1.5 倍。
- `density` 在未写 `design` 时反推设计宽度：comfortable 1920 / compact 2560 / dense 3072。
- 运行时按 `#stage.offsetWidth/Height` 适配缩放；ECharts `devicePixelRatio` 取输出倍率，图表按原生分辨率绘制。
- `verify --screenshot` 的截图窗口使用 `output` 尺寸。
- 异形屏（32:9 / 竖屏）用 `stage.profile` + 顶层 `layouts` 选择另一棵布局树；`check`、`verify`、截图和视觉门禁都作用在被选中的 profile 上。

## 8. 行下钻与数据口径元数据

### `rowDrill`

`table` / `status` / `list` 支持行点击写入 drill 轴：

```json
{ "type": "table", "rowDrill": { "axis": "subsidiary", "field": "name" } }
```

- 与 `state.axes.<axis>.control = "drill"` 配合；
- 运行时复用现有 `data-drill-axis` / `data-drill-value` 委托，支持 Enter / 空格；
- `rowDrill` 优先于 `rowClick`，不会同时打开详情抽屉。

### `dataStatus`

```json
"dataStatus": {
  "asOf": "2026-12-02 08:15",
  "version": "estimate",
  "versionLabel": "预估口径",
  "sources": [{ "name": "ERP", "latency": "T+1" }]
}
```

- 页脚自动生成「数据截至 … · 预估口径」胶囊，来源写入 title；
- `state` 轴选项/场景可覆盖 `dataStatus`，配合 `datasets` 切换预估/结账版本；
- 不覆盖浏览器实时时钟，明确区分“数据时间”和“当前时间”。
