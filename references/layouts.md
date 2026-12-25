# 布局配方

先选一个配方，再往里填组件。所有配方都基于 1872×938 的内容区，`gap` 默认 14。

## 自动布局（layout: "auto"）

> 可选 `scene` 场景包（`references/packs.md`）为自动布局指定优先配方；显式 `layout` 与 `--layout` 优先。

不想自己搭 row/col 时，把组件平铺到顶层 `widgets`，写 `"layout": "auto"`（或直接省略 `layout`），选型引擎会按组件集合挑一个配方并展开成布局树：

```json
{
  "title": "区域运行总览",
  "theme": "gov-steady",
  "layout": "auto",
  "widgets": [
    { "type": "kpi", "id": "kpi-1", "title": "运行场站", "value": 286 },
    { "type": "map", "id": "map-1", "title": "区域分布", "regions": [] },
    { "type": "rank", "id": "rank-1", "title": "负载排行", "items": [] }
  ]
}
```

| 配方 id | 触发信号 | 槽位 |
|---------|----------|------|
| `ops-command` | 有地图 + 列表/状态墙/时间轴 | 地图 hero + 告警列表 + 状态墙 + 底部明细 |
| `production-line` | 有 flow + 堆叠柱（不要地图） | 流程 hero + 堆叠柱 + 明细表 |
| `monitor-wall` | 无地图、状态墙/列表/流程 ≥ 3 | 三列分组状态 + 顶部 KPI |
| `chart-matrix` | 无地图、图表 ≥ 3、其它组件少 | 均分图表网格，不强行造 hero |
| `map-center` | 有地图、组件总数不多（地图不是首个非指标主内容） | 地图 hero + 两侧列表/排行 + 底部图 |
| `map-hero` | 地图 `mapHero:true` / `bleed:true`；或 ≤8 个组件的地图屏；或**单地图是首个非指标主内容 + ≥4 辅助面板且列表/状态/时间线/流程 ≤2** | **cockpit 槽位**：满屏出血地图（默认 2.5D 挤出）+ 居中 KPI 带 + 左右满高侧栏（宽屏自动扩展） |
| `globe-hero` | 有 `globe` 组件 | **cockpit 槽位**：地球铺满 + KPI 带 + 左右侧栏 |
| `image-hero` | 有 `image` / `media` 组件 | **cockpit 槽位**：本地图片/视频铺满 + 透明悬浮卡片 |
| `isometric` | 有 `scene` / `figure` 组件 | 场景/画像中心件 + KPI 带 + 左右轨 |
| `editorial-split` | 有 `text`/`insight` + 图表/地图，组件不多 | 编辑风分栏：左侧大结论/指标 + 右侧 1.8 倍主图 + 少量数据卡 |
| `business-overview` | 有图表 + 多个 KPI（不要地图/flow） | KPI 条 + 主趋势 hero + 次图 + 明细 |
| `hero-orbit` | 显式 `hero` 组件，或 4–12 个组件且无明确主导 | 中心 hero/最大图 + 环绕小卡 + 底部补充 |
| `bento` | 非地图/非 hero 的复杂屏（≥10 组件、图表 + 表格/排行 + 列表/状态等） | Bento 便当格：主视觉跨 2×2 + 左侧纵列 + 右侧叠卡 + 底部明细带 |

- 选型结果可解释：`check` / `render` / `verify` 加 `--json` 输出 `layoutRecipe`（配方 id）和 `layoutPlan`（分数、信号、警告）；人类可读输出会打印「布局自动选型：检测到 … → map-center（地图中心）」。
- 主槽位放不下的组件不会被丢弃，统一收进底部补充区并给出警告；尺寸不足的组件会被移出主槽位再拟合一版。
- Hero-first 密度：`stage` / `hero-rails` / `orbit` 布局建议保留 6–12 个可见面板（主视觉 + 少量大面板），超过 12 个会给出 warning；不再要求堆到 18–28 个等权组件。
- 想强制某个配方：`--layout <id>`（`check` / `render` / `verify` 都支持），可用 id 即上表 13 个。
- 主视觉自动放大：自动配方（含被 `--layout` 强制的配方）求解后，如果最大主视觉面积不足次大面板 1.45 倍且不低于其一半，会逐级提高主视觉在父级 row/col 的权重（并保证组件不低于最小尺寸）；显式 `layout` 对象完全不动。
- 主视觉配方权重：`map-hero`（显式 mapHero/bleed 10.4；单地图 ≤8 组件 8.2；单地图为首个非指标主内容 + ≥4 辅助面板且列表/状态/时间线/流程 ≤2 时 8.6）、`globe-hero` 10.2、`image-hero` 10、`isometric` 9.8、`hero-orbit` 10.5–11.3 优先于普通网格配方；有地图/地球/影像/场景/hero 组件且组件数 6–12 时优先主视觉布局。`map-hero` / `globe-hero` / `image-hero` 的构建结果统一为 `cockpit` 槽位（编译成 stage，宽屏自动 side-expand/stage-expand）；列表/告警/状态/时间线 ≥3 个的运维屏仍走 `ops-command`。`stage` / `hero-rails` / `orbit` 会审计主视觉面积占比，过低或被次大面板压过时给出警告。
- **组件优先级 `priority`（1–9，默认 5）**：自动拟合（`fit` / `autoFitSpec`）在内容放不下时，高优先级组件的缺口评分权重更高、权重倍率更大（`priorityScale = 1 + (p-5)*0.04`），低优先级组件让步；未写 `priority` 时行为与原有一致。运行时（`runtime.mjs`）在首屏、切状态与 resize 后检查带 `data-priority` 的组件是否内容溢出：**1–2 自动隐藏**（`.is-auto-hidden`，`data-degraded="hidden"`）、**3–4 降级为可滚动**（`.is-degraded`，`data-degraded="compact"`）、**5+ 仅标记 `data-overflow`**；统计写入 `window.__SCREEN_PRIORITY_DEGRADE__`。
- **内容测量（`lib/measure.mjs`）**：`measureWidget(node)` 按组件类型与数据条数估算 `preferred` 尺寸（如表 `rows × rowHeight + 标题/内边距`、排行/列表条数、饼图图例列数、地图 1.4:1 宽高比）；`checkRects` 的容量告警会附带「按内容估算建议高度 ≥ Npx」，`fit` / `autoFitSpec` 用它一步计算权重倍率（而非固定 ×1.22 多轮逼近），`changes[].action` 记录建议高度与当前 rect。
- 显式写出 `layout` 对象时完全不介入，自动选型只在 `"auto"` 或省略 `layout` + 顶层 `widgets` 时生效。
- 完整示例见 `examples/auto-layout.json`。

## 多画布 / 异形屏（stage.output / design / layouts）

- 常规分辨率用 `stage.output` + `stage.design` + `stage.density` 控制设计坐标与缩放（如 `output:[3840,2160]` + `density:"compact"` → design 2560×1440）。
- 异形屏（21:9 / 32:9 / 竖屏）可在顶层写 `layouts: { short: {...}, wide: {...}, tall: {...} }`；未显式指定 `stage.profile` 时按设计舞台宽高比自动选择：`ratio≥3.2 → 32:9/ultrawide/24:9/wide/short`、`≥2.3 → 24:9/ultrawide/wide/short`、`≥2.2 → ultrawide/24:9/wide/short`、`≥1.9 → short/wide`、`≤1.3 → tall/portrait`。
- 也可写 `stage: { profile: "short", output: [3440, 1440] }` 强制指定 profile；`stage.output` 与 `stage.design` 宽高比不一致时必须提供对应 `layouts` profile，否则 `check` 报错。`applyLayoutProfile` 会在校验/渲染前把选中的布局树写回 `layout`。
- 切页/换布局共享元素过渡（FLIP）：`runtime.mjs` 在离场前捕获相同 `data-id` 组件的旧矩形，切换后用 WAAPI 从旧位置平移/小幅缩放到新位置（尺寸变化超过 ±38% 时仅位移避免内容变形），由 `window.__SCREEN_FLIP__` 记录接管的组件数；`?still` / reduced-motion 下跳过，FLIP 组件不再重复播放错峰入场。

## 目录

1. [运维指挥中心](#1-运维指挥中心operations-center)
2. [经营总览](#2-经营总览executive-overview)
3. [地图中心](#3-地图中心map-centric)
4. [三栏监控墙](#4-三栏监控墙three-column)
5. [纯图表矩阵](#5-纯图表矩阵chart-matrix)
6. [产线 / 设备监控](#6-产线--设备监控production-line)
7. [命名网格](#7-命名网格named-grid)
8. [环绕布局](#8-环绕布局orbit)

---

## 1. 运维指挥中心（operations-center）

适合：告警中心、应急指挥、IT 运维。

- 顶部：4 个 KPI（纯数字 KPI 行自动收紧到约 118px，带 sparkline 约 140px）
- 中部：左列表 + 中地图 + 右两图（高度约 380）
- 底部：状态墙 + 排行 + 柱图 + 时间轴（高度约 260）

```json
{
  "type": "col",
  "gap": 14,
  "children": [
    {
      "type": "row",
      "weight": 0.7,
      "children": [
        { "type": "kpi", "id": "kpi-1", "weight": 1 },
        { "type": "kpi", "id": "kpi-2", "weight": 1 },
        { "type": "kpi", "id": "kpi-3", "weight": 1 },
        { "type": "kpi", "id": "kpi-4", "weight": 1 }
      ]
    },
    {
      "type": "row",
      "weight": 1.6,
      "children": [
        { "type": "list", "id": "alert-list", "weight": 1.1 },
        { "type": "map", "id": "map-region", "weight": 1.5 },
        {
          "type": "col",
          "weight": 0.95,
          "children": [
            { "type": "chart", "id": "chart-pie", "kind": "donut", "weight": 1 },
            { "type": "progress", "id": "progress-1", "weight": 1.1 }
          ]
        }
      ]
    },
    {
      "type": "row",
      "weight": 1,
      "children": [
        { "type": "status", "id": "status-1", "weight": 1.3, "columns": 3 },
        { "type": "rank", "id": "rank-1", "weight": 1 },
        { "type": "chart", "id": "chart-bar", "kind": "bar", "weight": 1 },
        { "type": "timeline", "id": "timeline-1", "weight": 1 }
      ]
    }
  ]
}
```

> **KPI 行高度约定**：`col` 中直接放纯数字 `kpi` 的 `row`（不含 `ring` / `cylinder` / `compare` 等特殊变体，也不混入其他组件）会自动收紧高度上限——无 sparkline 118px，带 sparkline 140px，`odometer` 132px。按权重算出的多余高度会自动补给同级的其他内容行，不会在 KPI 卡片里留下上下大块空白；如果确实需要更高指标行，改用特殊变体或混入其他组件即可不触发上限。

## 2. 经营总览（executive-overview）

适合：销售、运营、财务、政务汇报。

- 顶部 4 KPI
- 中部两张主图（趋势 + 结构），权重 1.4 : 1
- 底部表格 + 排行

```json
{
  "type": "col",
  "children": [
    { "type": "row", "weight": 0.72, "children": [
      { "type": "kpi", "id": "kpi-1" }, { "type": "kpi", "id": "kpi-2" },
      { "type": "kpi", "id": "kpi-3" }, { "type": "kpi", "id": "kpi-4" }
    ] },
    { "type": "row", "weight": 1.65, "children": [
      { "type": "chart", "id": "chart-trend", "kind": "area", "weight": 1.45 },
      { "type": "chart", "id": "chart-structure", "kind": "donut", "weight": 1 }
    ] },
    { "type": "row", "weight": 1, "children": [
      { "type": "table", "id": "table-1", "weight": 1.6 },
      { "type": "rank", "id": "rank-1", "weight": 0.9 }
    ] }
  ]
}
```

## 3. 地图中心（map-centric）

适合：区域分布、物流、城市运行、渠道分析。

- 中间地图占约 55% 宽度，左右各一列
- 左列：2 个 KPI + 排行
- 右列：环形图 + 进度
- 地图必须给足高度（≥ 380）
- 需要省 → 市下钻时，地图与排行共用 `"drill": "province"`，KPI/图表用 `{province}` / `{city}` 绑定树状派生；返回按钮与 Esc 逐级回退。参考 `examples/city-drill.json`。

```json
{
  "type": "row",
  "children": [
    { "type": "col", "weight": 0.8, "children": [
      { "type": "kpi", "id": "kpi-1", "weight": 1 },
      { "type": "kpi", "id": "kpi-2", "weight": 1 },
      { "type": "rank", "id": "rank-1", "weight": 1.4 }
    ] },
    { "type": "map", "id": "map-1", "weight": 1.7 },
    { "type": "col", "weight": 0.85, "children": [
      { "type": "chart", "id": "chart-pie", "kind": "donut", "weight": 1.1 },
      { "type": "progress", "id": "progress-1", "weight": 1 },
      { "type": "list", "id": "list-1", "weight": 1.1 }
    ] }
  ]
}
```

## 4. 三栏监控墙（three-column）

适合：需要同时看多个系统的值班大屏。

- 左：告警列表 + 趋势
- 中：地图 + KPI 条
- 右：状态墙 + 排行 + 仪表

```json
{
  "type": "row",
  "children": [
    { "type": "col", "weight": 1, "children": [
      { "type": "list", "id": "list-1", "weight": 1.2 },
      { "type": "chart", "id": "chart-trend", "kind": "line", "weight": 1 }
    ] },
    { "type": "col", "weight": 1.5, "children": [
      { "type": "row", "weight": 0.5, "children": [
        { "type": "kpi", "id": "kpi-1" }, { "type": "kpi", "id": "kpi-2" },
        { "type": "kpi", "id": "kpi-3" }
      ] },
      { "type": "map", "id": "map-1", "weight": 1.6 }
    ] },
    { "type": "col", "weight": 1, "children": [
      { "type": "status", "id": "status-1", "weight": 1.1, "columns": 2 },
      { "type": "rank", "id": "rank-1", "weight": 1 },
      { "type": "chart", "id": "chart-gauge", "kind": "gauge", "weight": 0.8 }
    ] }
  ]
}
```

## 5. 纯图表矩阵（chart-matrix）

适合：数据分析、经营监控，不需要地图。

- 顶部 4 KPI
- 下面 2×3 六个图表，等宽等高；或 3×2

```json
{
  "type": "col",
  "children": [
    { "type": "row", "weight": 0.7, "children": [
      { "type": "kpi", "id": "kpi-1" }, { "type": "kpi", "id": "kpi-2" },
      { "type": "kpi", "id": "kpi-3" }, { "type": "kpi", "id": "kpi-4" }
    ] },
    { "type": "row", "weight": 1, "children": [
      { "type": "chart", "id": "c1", "kind": "line" },
      { "type": "chart", "id": "c2", "kind": "bar" },
      { "type": "chart", "id": "c3", "kind": "donut" }
    ] },
    { "type": "row", "weight": 1, "children": [
      { "type": "chart", "id": "c4", "kind": "stackedBar" },
      { "type": "chart", "id": "c5", "kind": "radar" },
      { "type": "chart", "id": "c6", "kind": "horizontalBar" }
    ] }
  ]
}
```

> 六个图表要换着来：趋势、结构、对比、分布、进度、排行。不要六个柱状图。

## 6. 产线 / 设备监控（production-line）

适合：制造、能源、设备、IoT。

- 顶部 4 KPI
- 中部：堆叠柱（产量）+ 雷达（质量）+ 仪表/漏斗
- 底部：明细表 + TOP5 + 状态墙

```json
{
  "type": "col",
  "children": [
    { "type": "row", "weight": 0.7, "children": [
      { "type": "kpi", "id": "kpi-1" }, { "type": "kpi", "id": "kpi-2" },
      { "type": "kpi", "id": "kpi-3" }, { "type": "kpi", "id": "kpi-4" }
    ] },
    { "type": "row", "weight": 1.7, "children": [
      { "type": "chart", "id": "chart-output", "kind": "stackedBar", "weight": 1.45 },
      { "type": "chart", "id": "chart-quality", "kind": "radar", "weight": 1 },
      { "type": "col", "weight": 0.95, "children": [
        { "type": "chart", "id": "chart-load", "kind": "gauge" },
        { "type": "chart", "id": "chart-pass", "kind": "funnel" }
      ] }
    ] },
    { "type": "row", "weight": 1.05, "children": [
      { "type": "table", "id": "table-1", "weight": 1.5 },
      { "type": "chart", "id": "chart-top", "kind": "horizontalBar", "weight": 1.1 },
      { "type": "status", "id": "status-1", "weight": 1, "columns": 3 }
    ] }
  ]
}
```

## 7. 命名网格（named-grid）

适合主图要跨行/跨列、或希望直接按名字摆放区域的场景。用 `areas` 写布局，比嵌套 row/col 更直观。

- 4 列 × 3 行
- 顶部 4 KPI
- 中部：列表 + 地图（跨两列）+ 右侧栏（跨两行）
- 底部：排行 + 表格（跨两列）

```json
{
  "type": "grid",
  "gap": 14,
  "columns": [1, 1, 1, 1],
  "rows": "0.7fr 1.5fr 1fr",
  "areas": [
    ["k1", "k2", "k3", "k4"],
    ["list", "map", "map", "side"],
    ["rank", "table", "table", "side"]
  ],
  "children": [
    { "type": "kpi", "id": "k1", "title": "指标一" },
    { "type": "kpi", "id": "k2", "title": "指标二" },
    { "type": "kpi", "id": "k3", "title": "指标三" },
    { "type": "kpi", "id": "k4", "title": "指标四" },
    { "type": "list", "id": "list", "title": "实时事件" },
    { "type": "map", "id": "map", "title": "区域分布" },
    { "type": "col", "id": "side", "children": [
      { "type": "chart", "id": "chart-pie", "title": "类型占比", "kind": "donut" },
      { "type": "progress", "id": "progress-1", "title": "资源水位" }
    ] },
    { "type": "rank", "id": "rank", "title": "排行" },
    { "type": "table", "id": "table", "title": "明细" }
  ]
}
```

要点：

- `areas` 里的每个名字必须对应 `children` 里的 `id`，每个子项都要被放置。
- 同名单元格必须组成矩形；`.` 留给空位。
- 轨道可以写权重（`1`、`1.5fr`）或固定像素（`240px`）。
- 完整示例见 `examples/named-grid.json`。

## 8. 环绕布局（orbit）

适合中心主图 + 四周环绕小卡的构图（指挥中心、态势总览）。容器类型是 `orbit`，不是配方：显式写 `layout` 即可。

```json
{
  "type": "orbit",
  "startAngle": -90,
  "center": { "type": "map", "id": "map-main", "title": "区域分布" },
  "ring": [
    { "type": "kpi", "id": "k1", "title": "在线率", "value": 99.2, "unit": "%" },
    { "type": "chart", "id": "c1", "title": "类型占比", "kind": "donut" },
    { "type": "rank", "id": "r1", "title": "区域排行" },
    { "type": "timeline", "id": "t1", "title": "关键事件" }
  ]
}
```

- 中心占短边约 44% 的方形区域；`ring` 项按角度均分在椭圆环上，`startAngle` 默认 -90（正上方），可写 `0` / `45` 等调整起点。
- 中心可以放任意组件；想做强视觉锚点就放 `hero`（`ring` / `orb` / `pedestal` 三种变体，自带平台切换 tabs），示例见 `examples/hero-orbit.json`。自动布局检测到显式 `hero` 时会直接选 `hero-orbit` 并生成 `orbit` 树。
- 求解器会检查越界与两两重叠，必要时缩小环绕项；仍放不下就**自动退化为栅格排列**（中心一行 + 环绕项每行最多 3 个），`check` 会给出 `orbit ... 已退化为栅格排列` 警告，组件一个都不会丢。
- 中心与各环绕项之间会画虚线连接（构建期算好端点，切状态时运行时重画）；`?still` / `fx=off` / reduced-motion 下线条静止或隐藏。
- `ring` 最多 8 项；完整示例见 `examples/orbit-command.json`。

---

## 9. 满屏舞台（stage）

地图/主视觉/图片/视频铺满内容区，其余面板用屏幕坐标压在上面。适合 GIS 一张图、数字孪生、指挥驾驶舱。

```json
{
  "layout": {
    "type": "stage",
    "base": { "type": "image", "id": "scene", "media": "video", "src": "scene.mp4", "fit": "cover" },
    "overlay": [
      { "type": "kpi", "id": "kpi-1", "title": "事件总量", "value": 1286,
        "rect": { "x": 24, "y": 104, "w": 300, "h": 110 }, "panel": "translucent" },
      { "type": "rank", "id": "rank-1", "title": "区域排行",
        "rect": { "x": "76%", "y": "20%", "w": "23%", "h": "30%" }, "panel": "translucent" }
    ]
  }
}
```

- `rect` 是设计舞台坐标（默认 1920×1080；`stage.design` 可改），支持 px 数字或百分比字符串。
- `overlay` 的每一项可以是单个组件，也可以是 **row / col 容器**；容器同样写 `rect`，内部再按 `weight` 分配。左侧指标列、右侧告警列、底部三卡这种结构直接用容器，不要拆成十几个绝对定位组件。
- **地图主显示区保护**：`stage.base` 是 `map` 时，渲染器默认按左右侧栏和上下横带自动计算安全区，地图只画在空闲矩形里；`globe` / `hero` 浮层也会被收进安全区，不再被底部横带盖住。自动规则（v8）：同 x/同宽、纵向堆叠总高度 ≥38% 内容区的多个浮层识别为侧栏列；顶部/底部仅在中央区域（中线 ±35% 内容区）、高度 ≤32% 内容区的矮条状浮层形成并集宽度 ≥30% 且连续度 ≥50%、横跨中线的行时保留横带（左右下角各一块但中间断开、或侧栏高面板都不会误压地图）。地图色阶图例（visualMap）与缩放入口（`+ − ⤢`）会自动落在安全区内侧边缘（左侧栏右边、右侧栏左边），不再跑到屏幕外角。显式写 `stage.safeArea`（对象）可自定义地图区域，并让 `check` 对覆盖该区域的浮层直接报错；写 `false` 关闭自动收边。推荐值 `18.75% / 9.63% / 62.5% / 59.26%`；类 3D 大屏的左右栏、底部栏应放在安全区外。
- 满屏底图不显示面板标题栏：`stage.base` 地图、`bleed` 地图和 `globe` 默认只把 `title` 当 aria-label；需要标题时显式写 `titleBar:true`。
- `panel`：`solid`（默认）/ `translucent`（半透明磨砂）/ `none`（无底板）。
- `base` 可以是 `map`、`image` 或 `media:"video"` 的 image；静态 3D 场景用图片/视频铺满，HUD 用 overlay 压在上面。图片/视频底图会自动铺满（无需 `bleed`），本地文件会复制到 `dist/assets/media/`，参考 `templates/hero-media.json`。
- 视频监控面板参考 `templates/video-panel.json`：`base` 写 `media:"video"` + `poster`，标题/状态/时间/指标分别用 `text` / `status` / `metrics` / `kpi` 浮层；没有 `src` 时自动降级为封面，不会出破图。
- `bleed: true` 的底图去掉面板内边距、边框与阴影，图表直接铺满。
- 顶部“标题左 + 页签中 + 时钟右”：顶层写 `"header": {"layout": "left", "tabs": "inline"}`，视图轴写 `"nav": "center"`；右上角状态胶囊用 `header.chips`。
- 左右 `col` 浮层会自动补齐到内容区上下沿，不需要手写满高；同一 x 带上下还有其它浮层时不会强拉。
- 地图不要放进又宽又扁的格子：`row`/`grid` 里地图格子的长宽比建议 1.2–1.6，超过 2.2 时 `check` 会告警（地图按短边缩放，两边会空）。自动布局会优先给地图中心大位；显式 grid 需要自己让地图跨两行或收窄所在列。
- 浮层默认不压地图安全区；确实要地图铺在浮层下面时写 `safeArea: false`。关键地图操作区（右下角控制条）仍不要被盖住。
- 顶部一行 KPI 建议水平居中（与画面中线对齐）并夹在左右侧栏之间（优先与侧栏顶部对齐，KPI 行宽度不超过中间净宽）；侧栏面板尽量同宽同 x 堆叠成列并占满内容区高度；主视觉底部可加居中 dock 快捷导航，地图可用 `pedestal`/`ring` 舞台基座。这样自动安全区会准确留出中间主地图区域；参考 `examples/center-fullscreen-map.json`。
- 不想手写 `overlay` 绝对坐标时，直接用下一节的 **cockpit 槽位布局**，它会自动算出上述结构。

## 9.1 驾驶舱槽位（cockpit）

`cockpit` 是 stage 的结构化语法糖：只描述“中央主视觉 + 顶/底居中带 + 左/右满高栏”，由布局器计算坐标；编译后就是普通 `stage`，自动安全区、地图内侧图例/控制器、验证规则全部适用。

```json
{
  "layout": {
    "type": "cockpit",
    "gap": 12,
    "railWidth": 320,
    "topHeight": 100,
    "bottomHeight": 88,
    "bottomWidth": 640,
    "wideStrategy": "auto",
    "base": { "type": "map", "id": "map-center", "title": "全国分布", "scope": "china", "pedestal": { "rings": 3 } },
    "top": [{ "type": "kpi", "id": "k1", "title": "在线节点", "value": 1286 }],
    "left": [{ "type": "chart", "id": "trend", "weight": 30, "...": "..." }],
    "right": [{ "type": "status", "id": "st", "weight": 27, "...": "..." }],
    "bottom": [{ "type": "dock", "id": "dock", "bare": true, "items": [] }]
  }
}
```

- **slots**：`base`（必填，中央主视觉；`map`/`globe`/`image`/`scene`/`figure` 默认 `bleed:true` 出血铺满内容区）、`top` / `bottom`（只占左右侧栏之间的中央区；`bottomWidth` / `topWidth` 可收窄并水平居中，例如底部 640px dock）、`left` / `right`（满高侧栏列）。槽位内组件按 `weight` 分配高度/宽度，缺省等分。
- **尺寸**：`gap`（默认 14）、`railWidth`（单列侧栏宽，默认 320）、`topHeight`（默认 100）、`bottomHeight`（默认 80）。
- **宽屏策略 `wideStrategy`**（设计舞台宽高比 ≥2.15 时生效）：
  - `auto`（默认）：任一（或合计）侧栏 ≥4 项时自动拆双列；每栏 <4 项保持单列，把多出的宽度让给中央主视觉。
  - `side-expand`：有 ≥4 项的侧栏拆成 2 列（每列仍为 `railWidth`，如 32:9 下两侧变身 2×3 卡片矩阵），中央舞台居中不拉伸。
  - `stage-expand`：侧栏保持单列，中央地图/主视觉向两侧扩展；适合 2560×1080 这类“主视觉变大”的宽屏。
  - 普通 16:9 不拆分。例：左侧 3 项 + 右侧 3 项时 `auto` 等同 `stage-expand`；想强制 2×3 矩阵可在每侧放 ≥4 项或写 `side-expand`。
- **安全区**：默认交给自动安全区（识别左右侧栏与居中顶/底带）；也可写 `safeArea: { x, y, w, h }` 或 `false` 覆盖。
- 校验：未知字段、缺少 `base`、`wideStrategy` 非法值报 error；`gap` / `railWidth` / `topHeight` / `bottomHeight` 越界给 warning。
- 也可写在 `state.axes.<axis>.options[].layout` / `state.scenes[].layout` 中作为分页布局，渲染/校验前会自动展开。
- 搭配 `decor:"bezel"` 可加驾驶舱外框（网格底 + 切角双线包边 + 四角角标 + 左右刻度轨 + 顶中导航缺口）；`base` 地图可配 `ring:{ shape:"circle", scale:82, spin:true, ... }` 让外环保持正圆并让位顶部 KPI 行。
- 参考 `examples/center-fullscreen-map.json`（16:9 与宽屏都可直接渲染）。

## 9.2 自由画布（layers）

需要打破卡片墙、做压边浮层 / 重叠 / 出血 / 超大主视觉时，用 `layers`：子项按 `rect` 自由摆放，允许重叠与跨区。

```json
{
  "layout": {
    "type": "layers", "coord": "stage",
    "children": [
      { "type": "art", "id": "bg", "rect": { "x": 0, "y": 0, "w": 1920, "h": 1080 }, "z": 0, "svg": "<svg viewBox=\"0 0 1920 1080\">...</svg>" },
      { "type": "scene", "id": "core", "preset": "datacenter", "camera": "oblique",
        "rect": { "x": 620, "y": 196, "w": 680, "h": 620 }, "z": 2, "surface": "none", "titleBar": false },
      { "type": "kpi", "id": "k1", "title": "在线算力节点", "value": 1286, "unit": "个",
        "rect": { "x": 430, "y": 112, "w": 250, "h": 104 }, "z": 3, "surface": "none" },
      { "type": "list", "id": "alerts", "title": "实时告警",
        "rect": { "x": 1542, "y": 250, "w": 330, "h": 290 }, "z": 3, "surface": "floating" }
    ]
  }
}
```

- `coord`：`body`（默认，`rect` 相对内容区）/ `stage`（相对 1920×1080 整屏，可做全屏出血背景）。
- 子项 `rect` 支持 px 或百分比字符串；`z` 控制叠放层级；子项可以是任意 layoutNode（含 row/col/rail/grid）。
- 组件级 `surface`：`none`（透明直出）/ `flat`（纯色细边）/ `edge`（左侧强调线浮层）/ `floating`（悬浮毛玻璃）+ `z`，只在需要去卡片化时注入样式。
- 参考 `examples/flagship-command-2.json`。

## 9.5 左轨 + 主画布（rail）

适合左侧固定导航/状态栏 + 右侧全画布的参考屏构图：

```json
{
  "type": "rail", "railWidth": 0.18, "gap": 14,
  "rail": [ { "type": "list", "id": "nav", "title": "监控对象" } ],
  "children": [ { "type": "row", "weight": 1, "children": [ /* KPI / 地图 / 图表 */ ] } ]
}
```

- `railWidth` 默认 0.16，建议 0.14–0.22；`side` 可切到右侧。
- 轨内适合放导航清单、资源水位、节点状态；主区放 KPI + 地图/趋势。
- 参考 `templates/rail.json`；不要把所有内容都塞进轨，主视觉仍需 ≥50% 面积。

## 10. 中心主视觉（hero-rails）

适合“中央地图/3D/图片 + 四周信息栏 + 顶部 KPI + 底部明细”的屏。hero 由布局保证不被侧栏/底栏覆盖，不需要自己算 `rect`。

```json
{
  "layout": {
    "type": "hero-rails",
    "gap": 10,
    "leftWidth": 0.18,
    "rightWidth": 0.18,
    "topHeight": 0.12,
    "bottomHeight": 0.18,
    "top": [ { "type": "kpi", "id": "k1", "title": "指标", "value": 1 } ],
    "left": [ { "type": "progress", "id": "l1", "title": "资源水位" } ],
    "right": [ { "type": "rank", "id": "r1", "title": "排行" } ],
    "bottom": [ { "type": "metrics", "id": "b1", "title": "指标", "columns": 3 } ],
    "hero": { "type": "map", "id": "hero-map", "title": "区域态势" }
  }
}
```

- `leftWidth` / `rightWidth` 是占内容区宽度比例，默认 0.18；`topHeight` / `bottomHeight` 是高度比例，默认 0.12 / 0.20。
- `hero` 必填，可以是 map / image / video / chart 等；左右/顶/底数组可省略。
- 适合图 1/2/3/5/8/9/10/12/14 这类构图；如果浮层位置必须自由压在地图上，用 `stage`。
- 与 `stage` 的区别：`hero-rails` 用结构自动留出安全区；`stage` 用绝对坐标，地图安全区默认按浮层自动计算，可用 `safeArea` 对象覆盖或写 `false` 关闭。

### Bento 不规则网格

命名网格 `grid` 用重复的 area 名做跨行跨列，就是参考屏里的 Bento 布局：

```json
{
  "type": "grid", "columns": [1, 1, 1, 1], "rows": "0.7fr 1.5fr 1fr",
  "areas": [
    ["k1", "k2", "k3", "side"],
    ["hero", "hero", "hero", "side"],
    ["a", "b", "c", "side"]
  ]
}
```

- `hero` 跨 3 列 × 2 行，`side` 跨 3 行；主视觉面积应 ≥ 其它面板的 1.5 倍。
- 适合高管总览、经营驾驶舱、产品首页；参考 `templates/bento.json`。
- 不要所有格子一样大；至少一个跨行/跨列主卡，否则又回到普通卡片网格。

## 选择建议

| 需求信号 | 配方 |
|----------|------|
| 中央地图/3D + 四周信息栏 | 10 中心主视觉（hero-rails） |
| 告警、应急、值班 | 1 运维指挥中心 |
| 汇报、经营、政务 | 2 经营总览 |
| 区域、物流、渠道 | 3 地图中心 |
| 多系统并排 | 4 三栏监控墙 |
| 纯数据分析 | 5 纯图表矩阵 |
| 制造、能源、设备 | 6 产线监控 |
| 主图跨行/跨列、按名字摆放 | 7 命名网格 |
| 中心主图 + 四周环绕小卡 | 8 环绕布局（orbit） |
| 中央地图/主视觉 + 居中 KPI 行 + 左右侧栏 + 底部 dock（含宽屏自动扩展） | cockpit 驾驶舱槽位 |

## 尺寸红线

| 组件 | 最小建议尺寸 |
|------|--------------|
| KPI | 150 × 120 |
| 普通图表 | 260 × 160 |
| 地图 | 500 × 320 |
| 表格 | 360 × 220 |
| 状态墙 | 280 × 180 |

`check.mjs` 会在实际求解后检查这些尺寸，发现过小会输出警告。**不要忽略尺寸警告**，内容会被截断。
