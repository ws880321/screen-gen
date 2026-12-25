# 组件使用指南

字段定义见 [spec.md](spec.md#组件字段)。这里回答：**什么场景用什么组件，以及怎么不难看。**

## 先选对表达方式

| 你想表达 | 用这个 |
|----------|--------|
| 一个关键数字 + 环比 | `kpi` |
| 整屏中心视觉锚点 / 平台切换 | `hero` |
| 随时间变化 | `chart` + `line` / `area` |
| 类别对比 | `chart` + `bar` / `horizontalBar` |
| 需要体量感的对比 | `chart` + `bar3d` |
| 构成占比 | `chart` + `donut` / `pie` |
| 两层构成（白班/夜班 × 车间） | `chart` + `stackedBar` |
| 各分区构成占比对比 | `chart` + `stackedHorizontalBar` + `percent` |
| 人口金字塔 / 男女、收支对冲 | `chart` + `mirrorBar` |
| 增减因素拆解（期初 → 期末） | `chart` + `waterfall` |
| 多维评分 | `chart` + `radar` |
| 完成度 / 当前水位 | `progress` 或 `chart` + `gauge` |
| 流程转化 | `chart` + `funnel` |
| 能量/资金多级流向（带流量） | `chart` + `sankey` |
| 组织/目录层级 | `chart` + `tree` / `sunburst` |
| 多类别构成随时间变化 | `chart` + `themeRiver` |
| 价格/区间/波动 | `chart` + `candlestick` |
| 分布/中位数与离散程度 | `chart` + `boxplot` |
| 系统依赖/关系拓扑 | `chart` + `graph` |
| 多类目目标 vs 实际 | `chart` + `bullet` |
| 高频词/热词（无外部插件） | `chart` + `wordcloud` |
| 地理分布 | `map` |
| 排行 | `rank` |
| 明细记录 | `table` |
| 状态是/否、在线离线 | `status` |
| 按时间发生的事 | `timeline` |
| 工序/链路的分步流转 | `flow` |
| 需要逐条阅读的告警 | `list` |
| 说明、口号、注释 | `text` |

## 面板标题工具（所有有标题的组件通用）

数据组件在无数据 / `--no-demo` 时默认显示「暂无数据」；需要业务空态时写 `emptyText` 和 `emptyHint`：

```json
{ "type": "chart", "id": "risk", "title": "未来七天预警", "emptyText": "未来七天无霜冻/高温风险", "emptyHint": "可切换到其他区县查看" }
```

空态规则：

- 写了 `emptyText` 或 `emptyTone` 的组件 **不会被演示数据覆盖**；`items: []` / 无值的 KPI 保留空态，适合「无预警」「无滞后项目」的正向状态。
- `emptyTone: "ok" | "warn" | "bad" | "info"` 给空态主文案加语义色；无预警用 `ok`，接口异常用 `warn` / `bad`。
- 单值缺失（KPI `value: null`、metrics `items[].value: null`）显示 `--`，副行显示 `emptyHint` / `emptyText`（默认「暂无数据」），不再显示演示涨跌或 sparkline。
- 图表 `series[].data` 里的 `null` 表示该点缺失：折线留断点（`connectNulls: false`）；月份类目不足 12 个或含 null 时，右下角自动出现说明胶囊（可用 `emptyHint` 覆盖）。
- 「无预警/安全态」直接写 `{ "type": "status", "emptyText": "无预警", "emptyHint": "当前无告警", "emptyTone": "ok" }`，不要塞一条假数据。

标题栏右侧可以挂两样东西，不用为组件加专门字段：

- `trend`：涨跌三角标，`{ "value": -8.6, "unit": "%", "label": "较昨日", "good": true }`。正数 ▲、负数 ▼，`good` 默认「涨为好」，`good: false` 用于「越低越好」的指标；`unit` 紧跟在数值后（如 `%`）。
- `chip` + `chipTone`：状态胶囊，`"chip": "实时"`，`chipTone` 取 `accent` / `ok` / `warn` / `bad`。适合实时性、待处置数、数据口径这类短状态，控制在 12 字内。
- `panelTabs`：面板标题栏内的紧凑页签，把视频分类、图表维度切换从头部下沉到面板；每一项绑定一个 segment 状态轴：
  `"panelTabs": [{ "label": "月度", "axis": "period", "value": "month" }, { "label": "日度", "axis": "period", "value": "day", "icon": "clock" }]`。
  `chart.tabs` / `media.tabs` 是同一字段的别名。
- `linkGroup`：KPI / 图表 / 指标共用联动组；悬停时同组高亮，动画版里 KPI 入场会给同组面板一次轻亮。
- `panelControl`：面板标题栏右侧下拉，绑定 segment 轴：
  `"panelControl": { "type": "select", "axis": "period", "label": "周期切换" }`。选项直接取状态轴 `options`，运行时切换状态并同步选中值。

KPI 卡没有标题栏，涨跌请用 KPI 自己的 `delta` / `deltaGood`；`trend` 是给图表、表格、列表、地图等面板标题用的。

## kpi

**适合**：一行 4 个，放在最顶部，给整屏定调。

- 一个 KPI 只讲一个数，不要塞两个指标。
- `unit` 一定要写；`deltaLabel` 写清楚对比基准。
- 指标「越小越好」（能耗、时长、故障率）时，`deltaGood: false`，下降才会显示绿色。
- `tone` 用来给主数字上语义色：告警红、风险黄、正常绿。不要四个 KPI 全是红色。
- `spark` 在高度 ≥ 120px 时显示（compact 高度会缩到 18px）；低于 120px 不要硬塞。spark / delta 的行为就是本节这些，不需要读渲染源码。
- 数字默认会滚动（只动数值、保留前后缀和小数位）；需要静止或截图定稿时写 `"countUp": false`，或顶层 `"motion": { "countUp": false }` 整屏关闭。

好例子：

```json
{ "type": "kpi", "id": "kpi-alarm", "title": "今日告警", "value": 286, "unit": "条",
  "delta": 12.4, "deltaGood": false, "deltaLabel": "较昨日", "tone": "danger" }
```

### KPI 形态（`variant`）

同一个数值可以换 5 种表达，默认 `number`：

| variant | 形态 | 额外字段 | 适用 |
|---|---|---|---|
| `number` | 主数字 + 单位 + 环比 + sparkline | — | 默认，最稳 |
| `ring` | 环形进度 + 中心数字 | `max`（默认 100） | 完成率/水位/占比，卡片高度 ≥155px |
| `plate` | 斜切异形底板 + 数字 | — | 需要更强视觉锚点的 1–2 个 KPI |
| `odometer` | 分格数字（翻牌感） | — | 单个超大数字，强冲击力 |
| `compare` | 实际 vs 目标双条 | `target` | 目标达成、预算/产能对比 |
| `cylinder` | 液位圆柱 + 数值 | `max`（默认 100） | 合格率/利用率等 4 连圆柱，参考行业套屏 |

- `layout: "ticker"`：去掉卡片底板，做成中央翻牌/大数字，可和左右 `text` 组合成 ticker 带。

```json
{ "type": "kpi", "id": "kpi-cap", "title": "容量利用率", "value": 78.4, "unit": "%",
  "max": 100, "variant": "ring", "tone": "success" }
{ "type": "kpi", "id": "kpi-goal", "title": "年度目标", "value": 86, "target": 100,
  "unit": "%", "variant": "compare" }
```

- 同一屏最多用 2 种形态；`ring` / `compare` 在矮卡片里会自动退回 `number`，避免溢出。
- `ring` 的 `max` 不参与审计；`compare` 的 `target` 会参与数字审计。
- 参考 `examples/kpi-variants.json`。

## metrics

**适合**：一个面板里并排 4–6 个迷你指标（2×3 / 3×2），替代把 `table` 当指标格用。

- `items`：`{ label, value, unit?, delta?, deltaUnit?, deltaGood? }`。
- `columns`：1–6，默认 2；6 项建议 3 列。
- `variant: "icon"`：每格左侧圆形图标，适合视频墙旁的 2×3 指标；条目可用 `icon` 单独覆盖。
- `variant: "hex"`：六边形指标格，适合深海/工业主题的数字概览。
- `layout: "strip"`：去掉面板底板，按条目数铺成一行裸指标条，适合 hero 上方/下方。
- `items[].icon`：内置线性图标名（`paw` / `truck` / `finance` / `chart` / `alert` 等）。
- 数值与涨跌比 KPI 更紧凑，仍保留语义色；`deltaGood: false` 表示越低越好。
- 缺数据时补 6 条演示指标。

```json
{ "type": "metrics", "id": "metrics-1", "title": "运营指标", "columns": 3,
  "items": [
    { "label": "处理量", "value": 1280, "unit": "单", "delta": 6.2 },
    { "label": "完成率", "value": 96.4, "unit": "%", "delta": -1.2 },
    { "label": "平均时长", "value": 8.6, "unit": "分钟", "delta": -3.1, "deltaGood": false }
  ] }
```

整屏或组件级加 `"density": "compact"` 可进一步收紧标题栏、内边距与指标格间距。
面板边框可用 `frame` 切换：`glass` 玻璃（默认）/ `technical` 细双线切角 / `minimal` 单线极简 / `hud` 双线切角 + 角标。
面板装饰可用 `decor: "wing-frame"`（v8）：切角包边 + 顶部渐隐标题带 + 左侧侧向光带 + 底部收边，替代通用圆角玻璃；只在显式设置该字段的组件上注入样式，不影响其他面板。

### rank 双列

```json
{ "type": "rank", "id": "rank-2", "title": "商品与地域排行", "columns": 2,
  "groups": [
    { "title": "商品", "items": [{ "name": "鹅绒服", "value": 12800 }] },
    { "title": "地域", "items": [{ "name": "舒兰市", "value": 6594 }] }
  ] }
```

- `groups` 每组独立编号，最多 3 列；不写 `groups` 时保持单列 `items`。

### chart 补充
### 面板级局部状态 `localState`（chart）

面板内部可声明 `localState` 切换多个视图，不参与全局 `state.axes` 笛卡尔积：

```json
{
  "type": "chart", "id": "cap", "title": "能力生态调用频次", "kind": "bar",
  "categories": ["技能调用次数", "插件调用次数"],
  "series": [{ "name": "调用", "data": [10, 8] }],
  "localState": {
    "default": "categories", "backLabel": "返回类目", "tabs": true,
    "options": [
      { "value": "categories", "label": "类目", "triggers": { "技能调用次数": "skill" } },
      { "value": "skill", "label": "技能", "widget": { "kind": "horizontalBar", "categories": ["问答"], "series": [{ "name": "技能", "data": [6] }] } }
    ]
  }
}
```

- 每个 option 可覆盖任意 chart 字段（`kind/categories/series/items/unit/max/legend` 等）；`triggers` 把图表类目点击映射到目标视图；
- `tabs:false` 时仅通过类目点击进入、返回按钮回到 `default`；
- 局部状态运行时负责切换可见性、ARIA、图表 resize 与返回按钮，不增加全局状态组合数。


- `labelMode: "callout"`：饼/环图用外置引线标签（名称 + 占比），适合大环图。
- `labelMode: "outside"`：漏斗图外置标签。
- `legend: false` / `"none"`：关闭饼/环图 HTML 图例。
- `bubble: true`：词云每个词后叠半透明圆，做文旅标签云。

### map 内嵌分类与浮层

```json
{ "type": "map", "id": "map-1", "title": "养殖分布",
  "rail": [
    { "label": "养殖主体", "icon": "paw", "axis": "page", "value": "p1", "active": true },
    { "label": "存栏量", "icon": "box" }
  ],
  "popovers": [
    { "title": "舒兰养殖场", "x": 46, "y": 38,
      "fields": [{ "label": "存栏", "value": "8.2 万羽" }, { "label": "状态", "value": "正常" }] }
  ] }
```

- `rail`：面板内左侧竖向分类按钮，可接状态轴；最多 6 个。
- `popovers`：地图浮层卡，`x/y` 是面板内百分比；最多 4 个。

### media 视频墙

```json
{ "type": "media", "id": "wall", "title": "视频监控", "columns": 2,
  "items": [
    { "src": "assets/cam-1.jpg", "title": "1 号舍", "live": true },
    { "src": "assets/cam-2.jpg", "title": "2 号舍" }
  ] }
```

- `columns` 支持 2×4 / 3×2；`pageSize` 控制首屏显示条数，超出显示 `+N` 角标。
- `live: true` 显示 LIVE 角标；本地图片/视频会按 `assets/media` 规则打包。
- 视频分类可写 `media.tabs`（`panelTabs` 别名），有标题时渲染在面板标题栏。

### scene / figure

- `scene`：中心平台 + 图标节点 + 连线，适合数据中台、产业链、生态关系；节点 `x/y` 为面板内百分比，省略时环形均分。v8 新增行业预设 `preset: "datacenter" | "park" | "line" | "energy" | "water"`（自动填充中心、节点、连线与数值）与镜头 `camera: "iso" | "oblique" | "front" | "top"`，启用 2.5D 斜视沙盘底座、白模体块与发光描边；显式 `nodes/links/center` 优先于预设。
- `figure`：人物轮廓 + 四周指标，适合游客画像、人员态势；`points[].x/y` 同样是百分比。

## hero

**适合**：整屏只有一个中心视觉件时（指挥中心、平台总览、发布会大屏），放在 `orbit` 中心或最大面板位置。

- 一个屏最多 1 个 hero；它是锚点，不是第二个 KPI。
- `variant` 按气质选：`ring` 稳态监控、`orb` 科技/发布会、`pedestal` 庄重/基座感。同一屏不要和地图抢中心。
- `label` 写对象名（平台/系统），`value` + `unit` 写核心数字，`hint` 写一句状态。
- `tabs` 只用来切 `state` 轴，最多 8 个；标签 ≤ 8 字，沿下弧排开。没有 `state` 时不要写 `tabs`。
- 纯 CSS 实现，离线可用；`fx: "off"` / `?still` / reduced-motion 下自动静止。

```json
{ "type": "hero", "id": "hero-core", "variant": "ring", "label": "数字员工",
  "value": 12864, "unit": "人", "hint": "全量在线",
  "tabs": [
    { "label": "数字员工", "axis": "system", "value": "employee" },
    { "label": "MaaS 平台", "axis": "system", "value": "maas" }
  ] }
```

## chart

- 图表视觉默认统一精修：可滚动圆形图例、虚线网格与轴提示线、柱形渐变/圆角/悬停光晕、单序列折线淡面积、环形图 `padAngle` 与总中心值、玻璃 tooltip；不需要逐项写 option。
- `kind:"auto"`：按数据形状自动推荐类型（时间类目单序列→`area`、时间多序列→`line`、普通分类→`bar`、`items`→`donut`/`horizontalBar`、`nodes+links`→`sankey`、`nodes`→`graph`、`hierarchy`→`sunburst`、`indicators`→`radar`、单值→`gauge`）；不写 `kind` 时保留旧默认 `line`，仅对 `items`/`nodes`/`hierarchy`/`indicators`/`value` 等非轴数据结构做保守推断。
- 自动标注：大面板（宽≥380、高≥180）的单序列 `line`/`area`/`bar`/`combo` 且数据≥5 点时，默认自动补峰值/谷值标注；写显式 `annotations`（即使是 `[]`）或 `autoAnnotate: false` 可关闭。数据过于平坦时不标注。
- 图表视觉还会跟随主题 `chartSkin` 变化：编辑风低发光小圆角、工业风方图例/强网格、有机风大圆角曲线、极简风无发光细线；见 `references/themes.md`。

### 趋势（line / area）

- 时间点 6–12 个最合适；超过 24 个会糊。
- 两条系列足够，最多 3 条；更多就换堆叠或拆图。
- 面积图只给 1–2 条系列；3 条以上用折线。

### 对比（bar / horizontalBar）

- 类别 ≤ 8 个；名称长（> 5 字）优先 `horizontalBar`。
- 横向条形天然适合排行，但既然有 `rank`，只有需要坐标轴刻度时才用 `horizontalBar`。
- 类目轴不会自动隐藏标签：名称长或类别多时会旋转 30° 而不是漏掉几个（图表里只有一半类目名通常就是这里出过问题）。
- 想要更强的体量感用 `bar3d`（渐变柱体 + 顶盖），其余用法与 `bar` 相同；系列仍建议 ≤ 2 条，3D 柱并排多了会糊。
- `kind: "ringGroup"`：3 个环形仪表并排，`items: [{ name, value, max?, unit?, tone? }]`，适合覆盖率/在线率/完成度。
- `kind: "cylinderGroup"`：3–4 个圆柱液位并排，`items` 同上，适合水池/油罐/料仓液位。

### 构成对比（stackedHorizontalBar）

- 多个对象（区域、渠道）各自拆成同样的构成时用它，一行一类目。
- 写 `"percent": true` 归一化到 100%，条尾标注末段占比；不写则显示绝对量堆叠。
- 类目 ≤ 6 个、每类 2–4 段；段太多会挤到看不清。

### 镜像（mirrorBar）

- 恰好两条系列：第一条画在左侧、第二条画在右侧，类目名居中右对齐。
- 典型是人口金字塔（男/女 × 年龄段）和收支对冲；类目 5–9 个。
- 两组量纲要一致；名称差异大时用 `legend` 之外的标题说明左右含义。

### 瀑布（waterfall）

- `series[0].data` 按「起点, +增量, -减量, …, 终点」写，`categories` 等长。
- 首项和末项自动画通顶柱，中间项按正负着色；适合人口增减、收入拆解、预算差异。
- 至少 3 项、最多 8 项；每段都要有明确业务含义。

### 分布（boxplot）

- `categories` 为类别轴；`series[].data` 每项写五数概括 `[min, Q1, median, Q3, max]`（单调不减）。
- 默认单系列对比多个类别（区域/子公司/时段）；多系列会并排/重叠，建议改用多个小面板或单系列对比。
- `kind:"auto"` 时检测到五数数组会自动推荐 `boxplot`；`xName` / `yName` / `yMin` / `yMax` 可用。

### 构成（donut / pie）

- **优先 donut**，中间留白更透气。
- 类别 4–6 个；超过 6 个合并为「其他」。
- 渲染器会自动生成带数值的图例；面板宽度 < 340px 或类别超过 8 个、且高度够时，图例自动移到圆环下方排成两列（不会用会被面板裁掉的外置标签）。面板太矮时保持右侧图例，图例放不下会给出容量警告。
- 右侧图例宽度随面板放宽（126–200px），长团队名尽量显示全；仍被省略时悬停可看全名。
- 不要用饼图表达「趋势」。

### 多维（radar）

- 维度 5–6 个，最多两组系列（本期/上期）。
- 维度名称 4–6 字，太长会挤。

### 仪表（gauge）

- 只表达一个 0–100 的完成度或负载。
- 面板矮（< 220px）时写 `"half": true` 画半圆，读数和圆弧都更从容。
- 不要放两个仪表并排；一个足够。
- 需要并排展示多项水位（CPU / 内存 / 带宽）时用 `kind: "ring"` 整圆环，`value` + `max` + 单位，矮宽面板也成立；薄环不抢 KPI 的注意力。

### 环仪表（ring）

- 360° 细环 + 中心数值，适合一行 3–4 个并排的资源水位。
- 写 `value`、`max`（默认 100）、`unit`（默认 `%`）；`hint` 显示在数字下方。
- 环数不要超过 6 个；颜色留给 `color`，其余走主题色。

### 漏斗（funnel）

- 阶段 4–6 个，数值递减。
- 适合转化率、工序良率、招聘流程。

### 组合（combo）

- 什么时候用：同一个横轴既要看「量」又要看「累计 / 占比」，例如新增柱 + 累计折线、堆叠柱 + 总量折线。
- 每个系列自己写 `type`（`bar` / `line` / `area`）和 `axis`（`0` 左轴 / `1` 右轴）；有 `axis: 1` 才出现右轴。
- 只有两个量纲时才开双轴；同一量纲开双轴会误导。轴标题写 `axisName`。
- `stack` 写同一个组名即堆叠；堆叠柱旁边配一条总量折线最直观。
- 不要超过 4 个系列；柱线混排时柱用 1–2 个、线用 1 个。

### 热力矩阵（heatmap）

- 用于「日期 × 区县」「时段 × 设备」这类二维风险/密度矩阵，比堆叠柱更容易看出局部热点。
- `categories` 是横轴，`yCategories` 是纵轴；`series[0].data` 写 `[xIndex, yIndex, value]` 三元组。
- 值域固定 **0–3**：`0 无 / 1 低 / 2 中 / 3 高`，渲染器自动生成语义色 visualMap（绿/黄/红），不要再自造色阶。
- 单元格不要放长标签；详细字段放到下方表格或 tooltip。

### 层级 / 旭日 / 树图（tree / sunburst / treemap）

- 用于组织架构、业务分类、目录层级；`hierarchy: [{ name, value?, color?, children?[] }]`。
- `tree` 适合看层级关系，`sunburst` 适合看层级构成占比，`treemap` 用矩形面积表达层级构成；同一份 `hierarchy` 可以切换。
- 叶节点写 `value`；父节点可省略，由叶节点汇总。层级建议 ≤4 层、节点 ≤40。

```json
{ "type": "chart", "id": "org", "title": "业务层级", "kind": "tree",
  "hierarchy": [{ "name": "全部业务", "children": [
    { "name": "数字员工", "value": 612 }, { "name": "MaaS", "value": 386 }
  ] }] }
```

### 主题河流（themeRiver）

- 多类别随时间的构成变化，比堆叠面积更能看出此消彼长。
- `categories` 是时间/阶段，`series` 每项 `{ name, data }`；x 轴自动按类目索引绘制。
- 类目 6–12 个、系列 3–5 个为宜。

### 词云（wordcloud）

- `items: [{ name, value }]`；按词频自动计算字号与颜色，使用主题色板，不依赖外部插件。
- 布局是确定性的螺旋排布 + 碰撞检测 + 边界收边；放不下时自动缩小字号，仍放不下才省略，同一份数据重复渲染位置一致；8–30 个词最易读。
- 词云不替代精确比较：需要排序/数值对照时用 `rank` 或 `horizontalBar`。

### K 线（candlestick）

- `categories` + `series[0].data` 的 `[开, 收, 低, 高]` 四元组；适合价格/区间/波动。
- 自动用主题的 ok/bad 语义色区分涨跌；不要再用红绿之外的自定义色。

### 子弹图（bullet）

- 横向实际值 + 目标刻度 + 浅色区间底；适合多地区/多团队的目标完成对比。
- `categories` + `series[0].data` 实际值；`targets` 按类目顺序写目标值，渲染成竖向刻度。
- 只使用第一条系列；目标值参与数字审计。

### 拓扑 / 关系图（graph）

- `nodes: [{ name, value? }]` + `links: [{ source, target, value? }]`；力导向布局，可拖拽/缩放。
- 节点大小按 value 相对大小计算；链接的 source/target 必须存在于 nodes。
- 节点 5–15 个最易读；超过 20 个建议改用桑基或树图。

### 桑基 / 能量流（sankey）

- 用于「电网 → 储能 → PCS → 负荷」这类多级流向，比步骤条（`flow`）多了每条链路的流量；参考 `examples/energy-flow.json`。
- 数据：`nodes: [{ name, color? }]` + `links: [{ source, target, value }]`；`nodes` 可省略，渲染器会按 links 自动补节点。
- 节点标签自动写「名称 / 数值 单位」，数值取声明的 `value`，未声明时汇点按入边求和、源点按出边求和；`unit` 写单位（如 `MWh`）。
- `links` 的 `source` / `target` 必须能在 `nodes` 里找到（写了 nodes 时），否则 check 直接报错。
- 节点 5–10 个、链路 8–20 条最易读；超过两层汇合不要硬塞，拆成两张图。
- 支持 `state`（切状态的 links 会生成图表补丁）、`bind` 与数字审计。

## map

- 大屏的视觉中心，给最大面积；建议 ≥ 500×320。
- **自定义区县底图**：写 `"geo": "hangzhou"` 使用 `assets/geo/hangzhou.json`（同名格式可扩展）；`regions` 名称必须与 GeoJSON 的 `properties.name` 一致，优先于 `scope` / `province`，并可与 `drill` 组合实现区县点击下钻。
- **下钻聚焦**：`focusDrill: true`（默认）在下钻选中区县/地市时自动缩放到该区域并把其它区域压暗；`dimOthers: false` 可只聚焦、不压暗。
- **常驻 callout 卡片**：`calloutStyle: "card"` 或单条 `card: true`；每条写 `{ name, value, unit, status?, lng?, lat?, dx?, dy?, width?, fields?, pulse? }`，渲染成“名称 / 数值单位 / 状态 / 附加字段”的多行卡片 + 引线。`fields: [{label,value}]` 追加多字段；`pulse:true` 或 `tone:"bad"` 叠加告警脉冲。默认仍是单行文字。
- **地图基座**：`pedestal: true` 或 `{ rings:1–4, tone, reflection, width }`，在地图底部加椭圆平台 + 多层环 + 倒影，适合悬浮主视觉。
- **单层地图**：`shadow: false` 关掉地图底色/边界阴影；`zoom` 可整体缩小地图（含 callout），适合地图缩在中央、四周放面板的布局。
- **全屏地图底图**：`stage` 的 `base` 地图用 `bleed: true` 铺满内容区；此时写 `"legend": false` 关掉左下角色阶图例，避免它压在浮层卡片或坐标轴上。
- 支持省级 + 省内地市二级底图；名称写简称即可（`广东`、`内蒙古`、`广州`），城市写全称（`广州市`）也能匹配。
- 没有 `drill` 时底图按数据自动选：所有行政区名都落在同一个省（如北京各区、杭州各区县）就用该省地市图，跨多省则用全国图；需要强制时写 `scope`（`auto` / `china` / `province`）+ `province`。带 `drill` 时显式 `scope:"province"`/`province` 仍先画省图（例如江苏地市下钻），内联模式会自动收录对应省界。只有省域汇总、没有地市数值时整省按单色显示并标注省份数值。
- **主视觉自动聚焦**：`mapHero: true` / `bleed: true` / stage 底图时，若 `regions` 只覆盖部分省份，会用 `boundingCoords` 把数据范围映射为主视觉焦点（如华东 7 省直接聚焦华东），底图保持全屏铺满；写 `autoFocus: false` 可关闭。
- 数据值差异小的时候手动设 `min` / `max`，否则色阶会看不出差异。
- 不要在同一个屏里放两张地图。
- 地图旁边配一个 `rank` 或 `list` 解释「哪里最严重」。
- 要突出重点城市/节点时加 `points`：`{ "name": "深圳", "value": 86 }` 会自动查内置城市坐标，表里没有的再写 `[经度, 纬度, 数值]`；别手画散点图。
- 点位默认只标权重最高的 3 个名称，避免密集处糊成一片；用 `labelTop` 改数量（`0` 关闭），下钻到省份时会全标。
- 需要流光飞线时写 `links`（仅全国视图显示，下钻后自动隐藏）：`{ "from": "北京", "to": "深圳", "value": 1.8 }`，端点写城市名或 `[经度, 纬度]`；`value` 可选，控制线宽 1–2.4。
- 需要突出告警热点时写 `pulse`（写法同 `points`）：默认用主题异常色 + 更快的涟漪，和普通点位分成两个系列，一眼能分开。告警类大屏优先 `pulse`，`points` 留给普通分布；活跃光斑类需求可用 `pulseColor` 改成主题强调色，并用 `valueOpacity: true` / `[min,max]` 让透明度也随权重映射（单点 `opacity` 优先）。
- `localState.options[].widget` 支持 `bind`（字符串或 `{字段: 路径}`）：按当前 `state` 插值解析，用于面板内下钻 TOP 明细随平台/周期/省分联动，避免手写静态数组；`lint` 的 `DSL030` 会提示未绑定的手写大数组。
- 需要下钻到省分时，地图和排行都写 `"drill": "province"`（轴名对应 `state.axes`），并在 `state` 里声明 `control: "drill"` 的轴。树状数据里有该省地市时，进入省后地图自动换省图；`regions` 还绑在 `nation.全部` 聚合路径上时，会跟着当前省份换到该省的地市列表。
- 需要省 → 市二级下钻时，`state` 里再加一个 `parent: "province"`、`fromGeo: true` 的 `city` 轴；地图会自动切底图并按所选地市聚焦，其余地市压暗。数据用 `derive` 的 `shape: "tree"`，`regions` / KPI / 排行统一按 `{province}` / `{city}` 绑定。完整示例见 `examples/city-drill.json`。
- 下钻场景里只有省级汇总（城市列写成「全省」）时不会切成省图，会退回全国底图并聚焦该省（没有 `drill` 时见上面的自动范围）。
- 悬浮窗需要显示多项指标时写 `tooltip.fields`，每项 `{ "key": "mau", "label": "MAU", "unit": "万", "digits": 1 }`；`key: "value"` 取区块数值，其余从 `regions[].fields` 读取。`regions[].fields` 用 `derive` 的 `carry` 从源数据带出，不要手抄：
  ```json
  { "type": "map", "id": "map-main", "drill": "province",
    "bind": { "regions": "region.{province}.{city}.regions" },
    "tooltip": { "fields": [
      { "key": "value", "label": "Token 用量", "unit": "万" },
      { "key": "mau", "label": "MAU", "unit": "万", "digits": 1 }
    ] } }
  ```
- **分类点位**：`points` / `pulse` 项可加 `category`，同名分类使用同一主题色。
- **热力**：`heatmap: [{ lng, lat, value }]` 叠加在 geo 上，自动生成独立色阶。
- **常驻标注**：`callout: [{ name, text?, value?, unit?, tone?, lng?, lat?, dx?, dy? }]` 画锚点、引线与标签；不写经纬度时按城市名解析，`dx` / `dy` 是标签相对锚点的像素偏移。`tone: "ok" | "warn" | "bad" | "info"` 让锚点、卡片描边和引线统一用语义色；标签自动 `hideOverlap`，空间不够时隐藏低优先级标注，同名点位不再重复标名称。
- **外环**：`ring: true` 或 `{ value, unit, label, ticks, tone, color, shape, spin }` 在地图四周画刻度环与读数胶囊（如“1,286 万 累计接入”）。纯 CSS 装饰，不占布局/安全区；`ticks` 8–180，默认 72；`shape:"circle"` 让环在宽地图中保持正圆居中（默认 `ellipse` 贴合容器）；`spin:true` 让刻度环缓慢旋转（36s/圈，`?still`、`fx:"off"`、`prefers-reduced-motion` 自动停）；`scale:40–100` 缩放外环（默认 100，缩小后给顶部 KPI 行让位）。
- **弧线**：`links` 项可加 `curve`（-1–1），控制飞线弧度。
- **变化着色**：`regions[].delta` + `colorBy: "delta"` 用发散色阶表达同比增减，`topChange` 给变化最大的前 N 个区域加描边；总量仍保留在 tooltip/明细。地图 hover 会联动高亮排行中的同区域。
- **缩放/平移**：`roam: true | "move" | "scale"`，配合 `zoom` / `center` / `minZoom` / `maxZoom`；地图右下角自动出现 + / − / 复位按钮。
- **坐标系**：`coord: "gcj02" | "wgs84" | "bd09"`，渲染前统一转成内置边界的 GCJ-02。
- **底图**：`basemap: "vector"`（默认）/ `"none"`（只画点线热力）/ `"tiles"`（本地 XYZ 瓦片）。
  ```json
  { "type": "map", "id": "map-main", "title": "区域",
    "basemap": "tiles", "tiles": "tiles", "tileZoom": 4,
    "points": [{ "name": "深圳", "value": 86 }] }
  ```
  瓦片目录相对 `screen.json`，按 `{z}/{x}/{y}.png` 组织；`render` 需要 `--assets shared`，`deliver` 会自动复制到 `assets/tiles`；单文件 / Vue / 下钻视图会自动降级回 vector 并给出警告。当前按全国范围取瓦片，瓦片层为静态底图，数据点位与热力仍走 GCJ-02 坐标。
- **伪 3D**：`map3d: "extrude"` 用多层 geo 偏移 + 阴影模拟拉伸厚度，纯 2D 离线实现；静态展示，`roam` 会被忽略（需真 3D 再评估 echarts-gl）。支持带状态轴的省级地图；运行时会把 geo 数组里的每个 map 都注册。**侧壁层必须与主图共用 `layoutCenter` 横坐标和 `layoutSize`，只允许纵向小偏移；不允许横向/缩放漂移。**
- **真 3D**：`engine: "three"` 用 three.js + three-map-3d 渲染可挤出的区县地图，支持旋转/缩放、hover 抬升、tooltip、点击下钻与热力着色。默认不开启，产物会额外内联约 945 KB vendor（单文件门限 5 MB，超出请用 `--assets shared`）；`--assets cdn` / `--vue` 会明确报错。
  ```json
  { "type": "map", "id": "map-main", "title": "北京区县",
    "engine": "three", "scope": "province", "province": "北京",
    "heightField": "value",
    "regions": [{ "name": "朝阳区", "value": 88 }, { "name": "海淀区", "value": 84 }],
    "points": [{ "name": "朝阳", "value": 81 }],
    "bars": [{ "name": "海淀", "value": 76 }],
    "three": {
      "height": 4, "tilt": 52, "material": "metal", "heightRange": [2, 9],
      "effects": { "hexgrid": { "size": 0.03, "sweep": { "period": 8 } },
                   "contour": { "color": "#4ade80", "dots": { "width": 0.03 } } },
      "poi": { "shape": "ring", "plane": "ground", "size": 16, "label": { "text": "{name}" } },
      "bar": { "heightField": "value", "heightRange": [3, 12], "shape": "box" } } }
  ```
  `three` 可写 `height`（全局挤出高度）/ `tilt`（俯仰角 0–90）/ `material`（`standard` / `metal` / `chrome` / `gloss`）/ `legend` / `legendTitle` / `colors` / `controls`（`both` / `rotate` / `zoom` / `none`）/ `heightRange`（heightField 输出区间）/ `effects` / `poi` / `bar`。
  - `heightField` 按字段值映射区县高度，默认全局 `height` 的 0.25–1.6 倍，可用 `heightRange` 指定世界单位区间；`colorField` 着色，`colorBy:"delta"` 用发散色阶。
  - `points` 渲染为 3D 打点：`three.poi` 支持 `shape` / `plane`（`billboard` / `ground`）/ `size` / `color` / `label` / `hover`，其余写法同 three-map-3d POI。默认使用 DOM 标注层（`three.overlayLabels: true`）：标签始终在 3D 画面之上、边缘自动收边、重叠自动避让；`label` 可配 `text` / `position`（top/bottom/left/right/center）/ `fontSize` / `color` / `backgroundColor` / `maxWidth` / `gap` / `offset`，`label:false` 关闭标注，`overlayLabels:false` 退回内置 3D 精灵标签。
  - `bars` 渲染为 3D 柱图：`three.bar` 支持 `heightField` / `heightRange` / `shape`（`cylinder` / `box`）/ `width` / `color` / `topColor` / `scale`。
  - `three.effects` 直接使用 three-map-3d 效果插件：`hexgrid`（蜂窝背景）、`contour`（轮廓高亮 + 点阵）、`outline`、`mirror`、`aura`、`grid`，传 `false` 关闭。
  - `links` → 3D 飞线（`flyline`）、`pulse` → 告警圆环 POI（`three.pulse`）、`heatmap` → 地面热力层（`effects.heatmap` / `three.heatmap`）、`callout` → 常驻标注 POI（`three.callout`）；WebGL 不可用/初始化失败/上下文丢失时降级为 2D 矢量地图（`window.__SCREEN_FALLBACKS__`）；`metrics` / `pieces` / `topChange` / `basemap:"tiles"` 仍会告警并忽略；实例与相机在状态切换间保留，换省图时复用实例并恢复俯仰。
  - 大屏单文件较大时用 `render --assets shared` 或 `deliver --assets shared`，把 ECharts / geo / three 放到 `assets/`，HTML 从 MB 级降到几百 KB。
- **字段映射**：已有 `records` / `datasets` 时可直接写 `source`，把行映射成点位/热力/区域，不必先手工转 `points`：
  ```json
  { "type": "map", "source": {
      "source": "records", "layer": "points",
      "lng": "经度", "lat": "纬度", "name": "站点", "value": "排放量", "category": "类型" } }
  ```
  `layer` 可选 `points`（默认）/ `heatmap` / `regions` / `pulse`；没有 `lng`/`lat` 时按名称查内置城市坐标。

## rank

- 5–8 项；数值从大到小排序。
- 前 3 名自动高亮；`indexStyle: "badge"` 改成圆形语义色块。
- `variant: "top3"`：只显示前三名摘要卡，适合排行头部摘要或小组件位。
- 写 `"drill": "province"` 后条目可点击下钻，和地图共用同一个 drill 轴。
- 数值差异很大时设 `max`，否则后几名条形几乎看不见。
- 行高会均分面板高度（封顶 52px，余量并入间距），条目少也不会在底部留白；不需要为了填满而硬加数据。

## table

- 4–6 列；超过 6 列会挤。
- 数字列右对齐，文字列左对齐。
- 行数超出可视区会自动滚动；不要手动截断到 3 行。
- 滚动方式用 `scroll` 控制（`auto` 会按容量自动选 paged/none）：
  - `"marquee"`（默认）：行数超出可视区时无缝上滚。
  - `"paged"`：按 `pageSize` 分页，到页尾停一下再翻页，适合要逐页阅读的明细。
  - `"none"`：不滚动，超出部分不显示（只适合行数确定的短表）。
- `paired: true`：相邻两列成组（同底色 + 分隔线），适合供给-需求、本期-同期对照。
- 列级 `cell: "bar"`：把该列数值渲染成内嵌进度条 + 原值文本（默认按该列最大数值归一，可用 `max` 指定满格值）；适合完成率、占比、得分等可比较数值列，数值仍保留可读文本与审计口径。
- `groupBy` 按字段分组并插入分组标题行；`sort: { "key": "字段", "dir": "asc|desc" }` 在渲染前排序。
- `highlight` 按规则给单元格着色：`[{ "field": "状态", "op": "eq", "value": "超时", "tone": "bad" }]`，`tone` 取 `ok / warn / bad`。
- 需要导出时设 `export: true`（或写文件名）：标题栏出现「导出」，下载当前状态下的全量行 CSV。
- 需要行详情时设 `rowClick: { "title": "详情", "note": "只读说明" }`：点击行打开抽屉，显示该行字段与筛选上下文，附「复制口径」。
- 需要行下钻时设 `rowDrill: { "axis": "子公司", "field": "name" }`（或字符串 `"子公司"`）：点击行写入对应的 drill 轴；`rowDrill` 优先于 `rowClick`，不会再打开抽屉。
- 行数超过当前尺寸能显示的数量时，`check` / `verify` 会给出容量提示；`rank`、`list`、`progress` 等没有滚动，只显示前 N 条，放不下就拆成两个组件。
- 状态列可以用「运行中 / 告警 / 离线」这类短词。
- `status` / `list` 也支持 `rowDrill`，默认取条目的 `name` 字段；用于子公司卡片、告警列表点选下钻。

## calendar

**适合**：按日聚合的运营/工单/告警/能耗日历热力；用月份网格一眼看出周末低谷、高峰日与稀疏日。

```json
{ "type": "calendar", "id": "cal", "title": "每日工单", "year": 2026, "month": 12, "unit": "件",
  "items": [{ "date": "2026-12-01", "value": 25, "label": "平稳" }, { "date": "2026-12-03", "value": 100, "label": "高峰" }] }
```

- `items`: `{ date: "YYYY-MM-DD", value, label? }[]`（最多 400 条）；`value` 支持数字或 `parseNumber` 可解析写法。
- `year` / `month` 省略时取 `items` 中最晚日期所在年月；只渲染所选月份日期。
- 色阶 4 档（`cal-l1..l4`）按 `value / max` 分级；`max` 省略时取所选月份最大值；`palette` 可选 `accent`（默认）/ `ok` / `warn` / `bad`。
- 头部显示月份与汇总（合计、峰值日期），`weekStart` 可选 `mon`（默认）/ `sun`；面板宽度 ≥360 且高度 ≥240 时单元格内显示数值。
- client-live 暂不支持 `calendar`（会由 `check` 报错，请改用 gateway 或静态屏）。

## gantt

**适合**：项目排期、任务进度、实施路线图；按时间轴展示各任务起止区间与完成度。

```json
{ "type": "gantt", "id": "plan", "title": "项目排期", "start": "2026-12-01", "end": "2026-12-31",
  "markDate": "2026-12-15",
  "tasks": [
    { "name": "需求评审", "start": "2026-12-01", "end": "2026-12-05", "progress": 100, "tone": "ok" },
    { "name": "联调测试", "start": "2026-12-08", "end": "2026-12-20", "progress": 60, "tone": "accent", "note": "含压测" }
  ] }
```

- `tasks[]`（最多 30 条）：`name` / `start` / `end` 必填（`YYYY-MM-DD`，`end ≥ start`），可选 `progress`(0–100)、`tone`（`accent` 默认 / `ok` / `warn` / `bad` / `info`）、`note`（悬停提示）。
- 时间轴 `start` / `end` 省略时取任务最早开工与最晚结束；`sort` 默认 `start` 按开始日期排序，`sort:"none"` 保持输入顺序；`markDate` 画一条标记线（如今天）。
- 头部显示时间范围与刻度；每行左侧任务名、右侧进度条（外层为任务区间，内层高亮为完成度）；`capacity` 按行高 24px 估算可见条数，放不下时 `check` 给出容量与建议高度提示。
- 色阶用主题语义色（`--ok/--warn/--bad`），样式走 Design Token；client-live 暂不支持（`check` 会提示改用 gateway）。

## profile

**适合**：水务/管网行业的剖面与流向图，不塞进通用 chart。

- `variant: "waterLevel"`：水库水位剖面，`water: { normal, flood, dead, current, min?, max?, unit?, capacity?, capacityUnit? }`，画汛限/正常/死水位线与当前水位。
- `variant: "pipe"`：管道纵断面，`points: [{ distance, elevation, name?, value?, unit? }]`，叠加 `flow` / `pressure` 读数。
- `variant: "supplyDemand"`：供需流向，`sources` / `plants` / `users` 各 1–6 个 `{ name, value, unit? }`，水源 → 水厂 → 用户三段。

```json
{ "type": "profile", "id": "water", "title": "水库水位", "variant": "waterLevel",
  "water": { "normal": 82, "flood": 96, "dead": 20, "current": 68, "unit": "m", "capacity": 1286, "capacityUnit": "万m³" } }
```

## progress

- 3–6 项；每项一个 0–100 的百分比。
- 名称 ≤ 8 字，单位统一。
- 用于资源水位、完成率、覆盖率；不要用它做排行（用 `rank`）。

## timeline

- 4–6 个节点，按时间正序。
- 当前节点用 `active`，已完成用 `done`，未开始用 `pending`，异常用 `error`。
- 文案一句话，≤ 20 字。

## status

- 每张卡片 = 一个对象 + 一个状态 + 一行补充。
- `columns` 与面板宽度匹配：窄面板 2 列，宽面板 3 列。
- 状态色有语义：绿=正常，蓝=运行中，黄=告警，红=故障，灰=离线。
- 不要所有对象都是 `online`，否则失去信息量。

## flow

- 用于工序、审批、数据链路的**分步流转**；和 `timeline` 的区别是它强调「步骤先后 + 当前卡在哪一步」，时间不是重点。
- 节点 3–6 个；`direction: "horizontal"` 适合宽面板，`"vertical"` 适合窄高面板。
- `status` 用 `done` / `active` / `pending` / `warning` / `error`；当前节点写 `active` 会自动发光。
- 每个节点可以带 `value` / `unit` 显示流转量（自动千分位）；不要每步都堆长文案。
- 节点太多、宽度不够时只显示前 N 个，`check` / `verify` 会给容量提示。

## list

- 用于需要逐条阅读的告警/消息；每条 ≤ 24 字。
- `level` 控制左边框颜色，按严重程度递减使用。
- 时间列统一格式（`09:28:14` 或 `09:28`）。

## globe

- 主视觉地球：用简化大洲轮廓生成陆地/海洋点阵，带外轨椭圆、星空、球体辉光与城市标签；`points` 写经纬度或 `[lng, lat, 权重]`，`arcs` 用 `{from:[lng,lat], to:[lng,lat], value}` 画飞线；`hud` 显示底部指标胶囊。v8 默认增加边缘放射光柱、轨道弧线与 POI 旋转外圈（`beams:false` 可关闭）。

## scene

- 主视觉场景：自动生成透视地面、平台环、中心枢纽与节点卡片（序号/图标/数值/进度条），`links` 上附流动数据包；节点可显式写 `x` / `y`（百分比）做非对称纵深排布，未写时按椭圆轨道错落布局。
- 行业预设（v8）：`preset:"datacenter"` 数据中心 / `park` 智慧园区 / `line` 智能产线 / `energy` 综合能源站 / `water` 智慧水厂；写 `preset` 或 `camera` 即启用 2.5D 沙盘底座 + 白模体块，镜头可选 `iso`（默认）/ `oblique` / `front` / `top`。

## hero

- 中心视觉锚点：默认以裸视觉渲染（无白色卡片框），支持 `variant:"ring"|"orb"|"pedestal"`；ring 带刻度环、椭圆轨道、卫星点与中心浮动核心，适合 `hero-orbit` 布局。需要卡片底板时写 `bare:false`。

## insight

- 数据叙事结论条；`items:[{label,text,value,unit,tone,icon}]`，无标题时全高展示。面板高度不足时自动切单行紧凑排布（`is-dense`），多条结论不会被裁切；文本过长加 `title` 提供完整内容。

## text

- 只用于说明、口号、注释；不要用它排版正文。内容超出面板可用行列时会自动切到紧凑字号，仍放不下则裁切，避免撑破面板。
- 长文本可加 `title` 悬停提示（渲染器自动加在文本节点上）。
- `size: "xl"` 适合放一个巨大的数字或一句话结论。
- 多行用 `\n`，不要写 HTML。

## custom

- 只在需要拓扑图、示意图、品牌标识时使用。
- `html` / `svg` 原样插入，**只放可信内容**，不要拼接用户输入；默认净化，`--allow-html` 可关闭净化。
- 尽量用 `viewBox` + `width:100%` 让 SVG 自适应。
- 支持 `data` / `vars` 与 `bind`，模板里可写 `{{path}}` 插值、`{{#each path}}...{{/each}}` 循环、`{{#if path}}...{{/if}}`；循环内可用 `{{this}}`、`{{@index}}`。

## art

- 声明式 SVG/HTML 数据艺术层：`type:"art"`，字段 `svg` / `html`、`data`（可 `bind`）、`vars`、`surface`、`z`。
- 与 `custom` 一样支持 `{{path}}` 插值、`{{#each}}` 循环、`{{#if}}` 条件；适合主视觉光环、刻度环、轨道弧线、背景几何与流线。
- 默认透明直出不带卡片外壳；`svg` 内可写 class `art-dash` / `art-spin` / `art-spin-rev` / `art-pulse` 做轻量循环动效（`?still` / reduced-motion 自动停）。
- 放进 `layers` 做整屏底图（`z:0`）或局部装饰；`--allow-html` 仅对可信模板关闭净化。

## image

- 现场画面、产品图、Logo；也可作为 `stage.base` 的全屏 3D 场景底图（图片/视频底图会自动铺满，不需要写 `bleed`）。
- `fit: "cover"` 铺满裁切；`contain` 完整显示留白。
- `media: "video"` 渲染 `<video>`，默认 `autoplay muted loop`；用 `poster` 设置封面，`controls: true` 显示控制条。
- **视频面板组合**参考 `templates/video-panel.json`：`stage.base` 放视频，标题/状态/指标用内置 `text` / `status` / `metrics` / `kpi` / `chart` 浮层，不手写 HTML。模板默认只有 `poster`、没有 `src`，渲染器会降级显示封面；接入实时流时补 `src: "./assets/camera.mp4"` 即可。
- **本地媒体自动打包**：`src` / `poster` 写相对路径（如 `./assets/hero.png`、`./assets/hero.mp4`）时，渲染阶段会把文件复制到 `<out>/assets/media/<hash>-<文件名>` 并改写 HTML 引用，`dist/` 单独拷走不丢图。视频一律外置；`--assets inline`（默认）下小于 64KB 的图片直接内联为 data URI。`http(s)` / `data:` 引用原样保留。
- 本地文件不存在时 `check` / render 给 warning，`deliver` 直接报 `E_MEDIA`；`deliver --check` 还会校验 screen.json 里的媒体文件存在、无外链。
- 没有 `src` 时渲染占位块，check 会提示。

## 组件配额建议

| 类型 | 建议数量 |
|------|----------|
| KPI | 3–4 |
| 图表 | 3–6 |
| 地图 | 0–1 |
| 表格 / 列表 | 1–2 |
| 排行 / 进度 / 状态 / 时间轴 / 流程 | 各 0–1 |
| 文本 / 自定义 / 图片 | 0–2 |

总组件数 8–20 个。少于 6 个会显得空，多于 24 个会挤。

## 新增主视觉与组件（v2）

- **地球 `globe`**：纯展示型离线 SVG 球体，支持 `points`（`{name,value:[lng,lat,weight]}` 或 `{name,lng,lat,value}`）、`arcs`（`{from:[lng,lat],to:[lng,lat],value?}`）、`color` / `color2`、`autoRotate`、`beams`（默认开启边缘放射光柱/轨道弧线/POI 外圈）。适合全球安全态势、网络攻击、全球业务分布；不做点击下钻。球体默认不显示面板标题栏（`title` 只作 aria-label），需要标题时写 `titleBar:true`；`bleed` 地图同理。
- **媒体卡 `media`**：`src` + `title` + `text` + `meta` + `layout:"left|right"`，用于通知公告、新闻图卡、监控缩略图。本地图片会走 `assets/media` 打包。
- **数字选择条 `selector`**：`items[{label,value,active?,axis?}]`，横向数字/选项条，适合参考图式指标切换。
- **底部导航 `dock`**：`items[{label,icon,active?,axis?,value?}]`，渲染圆形图标导航；带 `axis/value` 时沿用状态轴点击。
- **KPI `variant:"hex"`**：六边形铭牌，适合工业/安全类无大卡片场景。
- **Tab `header.tabs:"split"`**：把居中页签拆到标题左右两侧，适合参考图式的分栏导航。
- **地图 `atmosphere:true`**：叠加雷达环/扫描氛围；`callout[].index` 可在标注首行显示编号。
- **装饰 `decor:"mechanical"`**：内嵌机械边框、切角与四角强化，用于全屏科技/工业框架。
- **装饰 `decor:"bezel"`**：驾驶舱外框——切角双线包边 + 加厚四角角标 + 左右边缘刻度轨 + 顶中导航缺口，适合中间全屏地图/指挥驾驶舱（参考 `examples/center-fullscreen-map.json`）。
- **组合图自动双轴**：系列量级差 ≥8 倍时自动把较小系列放到右轴，不再出现柱状系列被压成 0。

- **密度拟合 `screen-gen fit`**：对显式 row/col 布局按组件最小尺寸重分权重，生成 `*.fit.json`，用于 20+ 模块被压到最小尺寸以下的场景。

- **自动补全命令**：`screen-gen derive` 从 records 生成分类汇总 derive；`screen-gen interact` 自动补 drill/rowDrill/linkGroup；`screen-gen scaffold` 把需求页面小节映射为 screen.json 骨架；`screen-gen fit` 做密度权重拟合。
