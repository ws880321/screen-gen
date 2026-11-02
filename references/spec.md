# screen.json 规范

一份大屏就是一个 JSON 文件。**你只写这个 JSON**，渲染器负责所有 HTML / CSS / ECharts 代码。

字段名是严格校验的：写错（例如把 `categories` 写成 `catagories`）会直接报错，而不是静默回退到演示数据。完整字段以 `schemas/screen.schema.json` 为准。

## 目录

1. [坐标系统](#坐标系统)
2. [顶层字段](#顶层字段)
3. [布局节点](#布局节点)
4. [组件字段](#组件字段)
5. [数据覆盖](#数据覆盖)
6. [输出与命令](#输出与命令)

## 坐标系统

- 舞台固定 **1920 × 1080**，浏览器自动等比缩放，不用考虑响应式。
- 内容区（去掉顶部标题和底部页脚）为 **1872 × 938**，起点 `(24, 104)`。
- 你只写比例权重，像素由渲染器计算。

## 顶层字段

```json
{
  "version": 1,
  "title": "智能运维告警中心",
  "subtitle": "ALARM OPERATIONS CENTER",
  "theme": "tech-blue",
  "size": { "width": 1920, "height": 1080 },
  "hud": { "left": "实时监控", "location": "华东 · 上海", "right": "生产环境" },
  "footer": "数据更新：2026-11-02 09:30:00",
  "footerRight": "SCREEN-GEN · 1920×1080",
  "layout": { "type": "col", "children": [] }
}
```

| 字段 | 必填 | 说明 |
|------|------|------|
| `title` | 是 | 大屏标题，建议 6–16 个汉字 |
| `subtitle` | 否 | 标题下的副标题，常用英文或拼音 |
| `theme` | 否 | 预设 id 或主题对象，默认 `tech-blue`；见 [themes.md](themes.md) |
| `size` | 否 | 固定 1920×1080，写其它值会被忽略并警告 |
| `hud.left` | 否 | 左上角状态文字，默认「实时监控」 |
| `hud.location` | 否 | 左上角位置文字，可选 |
| `hud.right` | 否 | 右上角文字，时间会自动显示在它右侧 |
| `footer` | 否 | 左下角说明；未传数据时默认提示「演示数据」 |
| `footerRight` | 否 | 右下角文字 |
| `layout` | 是 | 布局树根节点 |

## 布局节点

两种节点：**容器**和**组件**。

### 容器

```json
{
  "type": "row",
  "gap": 14,
  "weight": 1.5,
  "children": []
}
```

| 字段 | 说明 |
|------|------|
| `type` | `row`（横向）或 `col`（纵向） |
| `children` | 子节点数组，不能为空 |
| `gap` | 子节点间距，默认 14，建议 8–20 |
| `weight` | 在**父容器**里占的比例，默认 1 |

权重按同级总和分配。例如同一行三个子项权重 `1 / 2 / 1`，可用宽度 1844，则宽度约为 `461 / 922 / 461`。

**布局规则**

- 最多嵌套 6 层，超过 3 层通常说明结构过碎。
- 一个容器最多 6 个子项；超过会警告。
- 常用结构：根 `col` → 三行 `row` → 行内 `col` 再分上下。

### 组件

```json
{
  "type": "kpi",
  "id": "kpi-alarm",
  "title": "今日告警",
  "weight": 1,
  "value": 286,
  "unit": "条"
}
```

- `type` 必须是 [组件字段](#组件字段) 里列出的类型。
- `id` 全屏唯一；建议显式写，`--data` 靠它定位。缺省会自动生成但无法被数据覆盖。
- `title` 面板标题，图表/表格/列表类建议必填，建议 ≤ 12 字。
- `weight` 只在父容器内生效。

## 组件字段

### kpi / stat — 指标卡

```json
{
  "type": "kpi",
  "id": "kpi-alarm",
  "title": "今日告警",
  "value": 286,
  "unit": "条",
  "delta": 12.4,
  "deltaUnit": "%",
  "deltaLabel": "较昨日",
  "deltaGood": false,
  "tone": "danger",
  "spark": [42, 51, 38, 64, 72, 58, 81, 69, 92, 88, 76, 64]
}
```

| 字段 | 说明 |
|------|------|
| `value` | 数值或已格式化字符串（如 `"1.2万"`），主数字；字符串原样显示，不参与计算 |
| `unit` | 单位，如 `条`、`%`、`kWh/件` |
| `delta` | 环比数值；正数显示 ▲，负数显示 ▼ |
| `deltaUnit` | 默认 `%` |
| `deltaLabel` | 如 `较昨日`、`较上周` |
| `deltaGood` | 上升是否为好事，默认 `true`；下降是好事时传 `false`（如能耗、时长） |
| `deltaTone` | 直接指定 `good` / `bad` / `neutral`，优先级最高 |
| `tone` | 主数字颜色：`danger` / `warning` / `success` |
| `spark` | 迷你趋势线数值数组；组件高度 < 140px 时自动隐藏 |
| `hint` | 没有 `delta` 时显示的一行说明 |
| `color` | 自定义主色 |

**尺寸**：建议 ≥ 150×120。一行 4 个 KPI 时高度 170–200 最好看。

### chart — 图表

```json
{
  "type": "chart",
  "id": "chart-trend",
  "title": "24 小时告警趋势",
  "kind": "area",
  "categories": ["00:00", "02:00", "04:00"],
  "series": [
    { "name": "严重", "data": [4, 3, 2] },
    { "name": "一般", "data": [12, 9, 8] }
  ]
}
```

| `kind` | 数据形状 | 说明 |
|--------|----------|------|
| `line` | `categories` + `series` | 折线 |
| `area` | 同上 | 面积折线 |
| `bar` | 同上 | 柱状 |
| `horizontalBar` | 同上 | 横向条形，适合排行 |
| `stackedBar` | 同上 | 堆叠柱状 |
| `pie` | `items` | 饼图 |
| `donut` | `items` | 环形图 |
| `radar` | `indicators` + `series` | 雷达图 |
| `gauge` | `value` + `max` + `unit` | 仪表盘 |
| `scatter` | `series: [{name, data: [[x,y]]}]` | 散点 |
| `funnel` | `items` | 漏斗 |

补充字段：

- `legend`: `false` 关闭图例；多系列默认开启。
- `smooth`: `false` 关闭折线平滑。
- `items`: `[{ "name": "数据库", "value": 38 }]`
- `total`: 分项合计的期望值，仅供 `audit` 核对，不参与渲染。
- `indicators`: `[{ "name": "性能", "max": 100 }]`
- `xName` / `yName`: 散点轴名称。
- 单系列颜色可写 `series[i].color`。

**尺寸**：普通图表 ≥ 260×160；地图 ≥ 380×280。雷达/仪表/漏斗在 400×200 以下会很挤。

### map — 中国省级地图

```json
{
  "type": "map",
  "id": "map-region",
  "title": "区域告警分布",
  "regions": [
    { "name": "广东", "value": 86 },
    { "name": "江苏", "value": 72 }
  ]
}
```

- 只支持**省级行政区**；`广东` 会自动归一为 `广东省`。
- `min` / `max` 控制色阶；不写则按数据自动。
- `labels: true` 显示省份名称。
- `legend: false` 隐藏左下角色阶。
- `zoom` 调整地图缩放，默认 `1.04`。

**尺寸**：建议 ≥ 500×320，越大越好；它是大屏的视觉中心。

### rank — 排行榜

```json
{
  "type": "rank",
  "id": "rank-types",
  "title": "告警类型排行",
  "items": [
    { "name": "连接池耗尽", "value": 86 },
    { "name": "接口超时", "value": 72 }
  ]
}
```

`max` 可固定条形比例基准。建议 5–8 项。

### table — 表格

```json
{
  "type": "table",
  "id": "table-lines",
  "title": "产线运行明细",
  "columns": [
    { "key": "line", "label": "产线" },
    { "key": "output", "label": "产量", "align": "right" },
    { "key": "status", "label": "状态" }
  ],
  "rows": [
    { "line": "冲压一号线", "output": 1860, "status": "运行中" }
  ]
}
```

- `width` 可写像素，缺省均分。
- `align`: `left` / `center` / `right`。
- 行数超出可视区时自动匀速滚动，鼠标悬停暂停。

### progress — 进度 / 水位

```json
{
  "type": "progress",
  "id": "progress-capacity",
  "title": "核心资源水位",
  "items": [
    { "name": "CPU 使用率", "value": 68, "unit": "%" },
    { "name": "内存使用率", "value": 74, "max": 100, "unit": "%" }
  ]
}
```

`max` 默认 100。建议 3–6 项。

### timeline — 时间轴

```json
{
  "type": "timeline",
  "id": "timeline-handle",
  "title": "处置时间线",
  "items": [
    { "time": "09:28", "text": "告警已派单", "status": "done" },
    { "time": "09:30", "text": "连接池扩容", "status": "active" },
    { "time": "09:32", "text": "观察指标", "status": "pending" }
  ]
}
```

`status`: `done`（已完成）/ `active`（进行中，发光）/ `pending`（等待）/ `error`（异常）。

### status — 状态卡片墙

```json
{
  "type": "status",
  "id": "status-systems",
  "title": "系统运行状态",
  "columns": 3,
  "items": [
    { "name": "订单中心", "status": "warning", "detail": "连接数偏高" }
  ]
}
```

`status`: `online` / `running` / `warning` / `error` / `offline` / `idle`。

`columns` 默认按宽度自动（宽 > 520 用 3，否则 2）。

### list — 告警 / 消息列表

```json
{
  "type": "list",
  "id": "alert-list",
  "title": "实时告警",
  "items": [
    { "level": "critical", "time": "09:28:14", "text": "数据库连接数超过阈值" }
  ]
}
```

`level`: `critical`（红）/ `major`（橙）/ `minor`（黄）/ `info`（主题色）。

### text — 文本块

```json
{
  "type": "text",
  "id": "note",
  "content": "第一行\n第二行",
  "size": "lg",
  "align": "center",
  "bare": true
}
```

`size`: `sm` / `md` / `lg` / `xl`。`bare` 默认 `true`（无面板外框）。

### custom — 自定义 HTML / SVG

```json
{
  "type": "custom",
  "id": "logo",
  "title": "标识",
  "svg": "<svg viewBox='0 0 100 100'>...</svg>"
}
```

`html` 优先于 `svg`。默认会净化：移除 `<script>`、`<iframe>`、内联事件和 `javascript:` 协议；确需原始可信内容时渲染加 `--allow-html`。需要复杂图形（拓扑、示意图）时用它。

### image — 图片

```json
{
  "type": "image",
  "id": "photo",
  "title": "现场画面",
  "src": "./assets/site.jpg",
  "fit": "cover"
}
```

`src` 支持相对路径或 data URI。相对路径相对于最终 HTML 文件。`fit`: `cover` / `contain`。

## 数据覆盖

推荐把数据单独放 `data.json`，按组件 `id` 覆盖任意字段：

```json
{
  "kpi-alarm": { "value": 312, "delta": 8.2 },
  "chart-trend": {
    "categories": ["00:00", "04:00", "08:00"],
    "series": [
      { "name": "严重", "data": [3, 5, 9] },
      { "name": "一般", "data": [10, 16, 24] }
    ]
  }
}
```

也接受 `{ "widgets": { ... } }` 或 `{ "data": { ... } }` 包一层。未匹配的 id 会在命令行提示。

不传 `data` 时，渲染器给缺数据的组件补**确定性演示数据**，并在页脚标注「演示数据」。可以用 `--no-demo` 关闭。

## 输出与命令

```bash
# 校验（0 = 通过，1 = 有错误）
node scripts/check.mjs screen.json [--data data.json]

# 渲染 HTML（默认离线内联 ECharts + 中国地图）
node scripts/render.mjs screen.json --out dist

# 额外产出 Vue SFC（需要项目自己安装 echarts）
node scripts/render.mjs screen.json --out dist --vue

# 数据覆盖
node scripts/render.mjs screen.json --out dist --data data.json

# 本地预览
node scripts/serve.mjs dist --port 8080
```

输出目录包含：

| 文件 | 说明 |
|------|------|
| `index.html` | 双击即可运行，离线可用 |
| `screen.json` | 合并演示数据后的最终 spec |
| `Screen.vue` | 仅 `--vue` 时产出 |
| `china.json` | 仅 `--vue` 且包含地图时产出 |

页面支持双击进入全屏。
