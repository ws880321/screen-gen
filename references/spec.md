# screen.json 规范

一份大屏就是一个 JSON 文件。**你只写这个 JSON**，渲染器负责所有 HTML / CSS / ECharts 代码。

字段名是严格校验的：写错（例如把 `categories` 写成 `catagories`）会直接报错，而不是静默回退到演示数据。完整字段以 `schemas/screen.schema.json` 和生成的 [dsl.md](../docs/dsl.md) 为准。`check` / `verify` / `lint --json` 的错误项是 `{ code, message, path?, hint? }`。

## 目录

1. [坐标系统](#坐标系统)
2. [顶层字段](#顶层字段)
3. [布局节点](#布局节点)
4. [组件字段](#组件字段)
5. [数据集与绑定](#数据集与绑定)
6. [交互状态](#交互状态)
7. [实时数据（live）](#实时数据live)
8. [数据覆盖](#数据覆盖)
9. [输出与命令](#输出与命令)

## 坐标系统

- 默认舞台是 **1920 × 1080**，浏览器自动等比缩放。
- `stage` 可以声明原生输出与设计基准：`output` 决定清晰度，`design` 决定信息容量；默认两者都是 1920×1080。
- 内容区（去掉顶部标题和底部页脚）默认为 **1872 × 938**，起点 `(24, 104)`；设计尺寸变化时按同一套 24px 页边距重算。
- 你只写比例权重，像素由渲染器计算。

## 顶层字段

```json
{
  "version": "1.0",
  "title": "智能运维告警中心",
  "subtitle": "ALARM OPERATIONS CENTER",
  "theme": "deep-space",
  "stage": { "output": [3840, 2160], "design": [2560, 1440], "density": "compact" },
  "hud": { "left": "实时监控", "location": "华东 · 上海", "right": "生产环境" },
  "footer": "数据更新：2026-11-02 09:30:00",
  "footerRight": "SCREEN-GEN · 1920×1080",
  "layout": { "type": "col", "children": [] }
}
```

| 字段 | 必填 | 说明 |
|------|------|------|
| `version` | 是 | DSL 版本，当前必须是字符串 `"1.0"`；整数 `1` 或缺失会报 `DSL003` / `DSL060` |
| `title` | 是 | 大屏标题，建议 6–16 个汉字 |
| `subtitle` | 否 | 标题下的副标题，常用英文或拼音 |
| `titleStyle` | 否 | 面板标题形态：`tick`（默认，渐变竖条）/ `underline`（下划线）/ `capsule`（胶囊） |
| `density` | 否 | `comfortable`（默认）/ `compact`；组件级 `density` 可单独覆盖 |
| `decor` | 否 | `auto`（默认）/ `none` / `grid` / `hex-grid` / `star` / `radar` / `mechanical` / `bezel`（驾驶舱外框：切角双线包边 + 四角角标 + 两侧刻度轨 + 顶中缺口）舞台装饰档位 |
| `theme` | 否 | 预设 id 或主题对象，默认 `deep-space`；对象可加 `chrome: "classic" \| "hud"` 切换面板视觉语言；见 [themes.md](themes.md) |
| `brandKit` | 否 | 品牌套件：`{ name, nameEn, logo, mode, colors, font }`，品牌色/名称/Logo/字体只填空缺；见 [fonts.md](fonts.md) |
| `fonts` | 否 | 可选字体子集 `[{ family, src, weight, style, license, unicodeRange }]`，离线内联 `@font-face` 并写入字体授权 meta；见 [fonts.md](fonts.md) |
| `fx` | 否 | 效果档位：`off` / `calm` / `standard` / `intense`。省略时深色主题 `intense`、浅色主题 `calm`；见 [效果档位](#效果档位fx) |
| `stage` | 否 | 原生分辨率与设计基准：`{ output: [宽,高], design: [宽,高], density }`；缺省 1920×1080 |
| `size` | 否 | 旧字段，等价于 `stage.output` 但已弃用；建议使用 `stage` |
| `dataStatus` | 否 | 数据截至/版本/来源元数据：`{ asOf, version, versionLabel, sources: [{ name, latency }] }`，自动渲染为页脚口径胶囊 |
| `live` | 否 | 实时数据配置：`{ mode, endpoint, intervalMs, pollMs, auth, fallback }`，由 `screen-gen serve --live` 使用；见 [实时数据](#实时数据live) |
| `layouts` | 否 | 按 `stage.profile` 选择的备选布局树，用于异形屏 |
| `hud.left` | 否 | 左上角状态文字，默认「实时监控」 |
| `hud.location` | 否 | 左上角位置文字，可选 |
| `hud.right` | 否 | 右上角文字，时间会自动显示在它右侧 |
| `hud.date` | 否 | 左侧日期（`YYYY-MM-DD 周X`，浏览器本地时间），默认开启；`false` 关闭 |
| `hud.weather` | 否 | 右侧天气；默认演示值，`false` 关闭，或写对象覆盖：`{ "city": "上海", "text": "晴", "temp": "26℃" }` |
| `footer` | 否 | 左下角说明；未传数据时默认提示「演示数据」 |
| `footerRight` | 否 | 右下角文字 |
| `datasets` | 否 | 具名数据集，组件用 `bind` 引用，见 [数据集与绑定](#数据集与绑定) |
| `derive` | 否 | 从 `records` / 数据集计算派生数据集（分组汇总、比率、取列），见 [派生数据集](#派生数据集-derive) |
| `motion.countUp` | 否 | KPI 数字滚动，默认开启；`false` 整屏关闭。系统 `prefers-reduced-motion` 下也会自动关闭 |
| `motion.pen` | 否 | `render --motion` 动画版的画笔光标跟随描边，默认开启 |
| `motion.penStyle` | 否 | 画笔形态：`brush`（默认）/ `nib` / `marker` / `cursor` / `none`；科技屏可切 `nib` |
| `motion.trail` | 否 | 画笔尾迹，默认开启；`false` 关闭 |
| `motion.trailLength` | 否 | 尾迹保留长度 40–160px，默认 100 |
| `motion.text` | 否 | 标题文字动画：`none`（默认）/ `line` / `word` / `char` / `typewriter`；只作用于主标题、副标题、面板标题 |
| `motion.textMaxChars` | 否 | 文字拆分最大字数，超过自动降级为 `line`，默认 24 |
| `motion.textSpeed` | 否 | 文字动画速度倍率 0.25–3，默认 1 |
| `motion.granularity` | 否 | `coarse` 只动画面板 / `normal` 面板+行 / `fine` 到单元格、单柱、单扇区、单点 |
| `motion.maxNodes` | 否 | `fine` 粒度节点预算，默认 600，超限自动降级 |
| `motion.order` | 否 | `reading`（默认）/ `value`（大指标优先）/ `importance`（主视觉优先） |
| `motion.sequence` | 否 | `reveal`（默认）/ `dashboard`（KPI 先出）/ `brush`（画笔优先） |
| `motion.rough` | 否 | `render --motion` 动画版的手绘抖动滤镜，默认开启 |
| `motion.charts` | 否 | `render --motion` 动画版的图表入场（折线绘制 / 柱状生长 / 饼环展开），默认开启 |
| `motion.map` | 否 | `render --motion` 动画版的地图边界 / 点位 / 飞线入场，默认开启 |
| `motion.stagger` | 否 | `render --motion` 动画版逐项延迟，0–300ms，默认 70 |
| `state` | 否 | 系统切换 / 地图下钻等交互状态矩阵，见 [交互状态](#交互状态) |
| `filters` | 否 | `state.axes` 简写：按 `source` + `field` 自动生成选项，并按状态过滤 datasets/records；`targets` + `drill`/`click` 可自动接地图/排行/表格/图表联动 |
| `themePanel` | 否 | 快捷键呼出的主题/风格面板，接管一个 `segment` 轴；见 [主题面板](#主题面板themepanel) |
| `audit` | 否 | 审计默认配置：`source` / `allow` / `allowFile`，路径相对 spec |
| `layout` | 是* | 布局树根节点；写 `"auto"` 或省略时由顶层 `widgets` 自动选型 |
| `widgets` | 否 | 自动布局的组件池；`layout` 为 `"auto"` 或省略时必填，组件字段同 `layout` 里的组件 |

\* 用自动布局时 `layout` 可省略或写 `"auto"`，此时由 `widgets` 决定布局；显式 `layout` 与 `widgets` 不能同时使用。


### 舞台尺寸与密度

```json
{
  "stage": {
    "output": [3840, 2160],
    "design": [2560, 1440],
    "density": "compact"
  }
}
```

- `output`：实际输出画布，决定图表和截图的物理像素。
- `design`：布局求解使用的设计坐标，决定能放多少信息；省略时按 `density` 从 `output` 反推：
  - `comfortable` → 1920 宽
  - `compact` → 2560 宽
  - `dense` → 3072 宽
- `output` 与 `design` 必须同宽高比；异形屏（32:9 / 竖屏）需要 layout profile，不在本字段内解决。
- 4K 原生示例：`output: [3840,2160], design: [2560,1440]`，UI 实际放大 1.5×，比 1920 基准多约 1.78 倍面积。
- 4K 远看、不改版：`output: [3840,2160]` + `density: "comfortable"`，信息量与 1920 相同，但图表原生清晰。
### 自动布局（layout: "auto"）

把组件平铺进顶层 `widgets`，渲染器按组件集合推断最合适的布局配方：

```json
{
  "title": "区域运行总览",
  "layout": "auto",
  "widgets": [
    { "type": "kpi", "id": "k1", "title": "运行场站", "value": 286 },
    { "type": "map", "id": "m1", "title": "区域分布" },
    { "type": "rank", "id": "r1", "title": "区域排行" }
  ]
}
```

- 内置 7 个配方：`ops-command` / `business-overview` / `map-center` / `monitor-wall` / `chart-matrix` / `production-line` / `hero-orbit`，打分规则见 [layouts.md](layouts.md#自动布局layout-auto)。
- `check` / `render` 的提示里会写明选型原因（`布局自动选型：检测到 地图×1 + ... → map-center`）；`--json` 输出 `layoutRecipe` 与 `layoutPlan`。
- 某个配方放不下的组件会进入底部补充区并告警，不会静默丢弃。
- 调试时用 `--layout <配方 id>` 强制配方；显式 `layout` 永远优先，不会被自动选型改写。

### 效果档位（fx）

`fx` 只控制动效强度，不改变配色。主题给默认档位，spec 里可以覆盖：

| 档位 | 适用场景 | 表现 |
|------|----------|------|
| `intense` | 值班室、监控大屏（深色主题默认） | 描边流光、星点、光晕、外框呼吸全开；环形图/地图点位自动轮播 |
| `standard` | 平衡性能与观感（其它深色主题兜底） | 动效放慢、发光收至 70% |
| `calm` | 会议室、政务汇报（浅色主题默认） | 极慢环境光、弱辉光；关闭高频小动效与轮播 |
| `off` | 截图、打印、低端设备 | 关闭装饰动效、图表补间与数字滚动，只保留静态高亮 |

- 同一份 spec 加 URL 参数 `?still`（或 `?static`）仍可临时冻结全部装饰动效，不受 `fx` 影响。
- 描边转速、星点/光晕/外框透明度都由 CSS 变量 `--fx-*` 驱动；图表外发光按档位统一缩放（`intense` 1 / `standard` 0.7 / `calm` 0.45 / `off` 0），不需要逐个组件调。
- `intense` 且组件超过 18 个时，`check` 会给性能提示；低端设备建议降一档，而不是删数据。

### 动画版（render --motion）

默认仍只产出 `index.html`。需要演示动画时显式加 `--motion`，会额外写出 `<name>.motion.html`（默认 `index.motion.html`）：

```bash
node scripts/render.mjs screen.json --out dist --motion
```

- 动画版自动播放一次：外框 / 标题 / 面板边框 / KPI / 排行与列表依次入场，没有播放、暂停、重播、倍速或配置控制条。
- 画笔光标与手绘抖动默认开启；画笔形态 `motion.penStyle` 可选 `brush`（默认）/ `nib` / `marker` / `cursor` / `none`，关闭写 `motion: { "pen": false, "rough": false }`；`none` 只隐藏笔、保留描边；`motion.trail` / `trailLength` 控制 40–160px 墨迹尾迹。`motion.text` 可让主标题/副标题/面板标题按行、词、字或打字机入场；正文不逐字，超过 `textMaxChars`（默认 24）自动降级为整行。`motion.granularity:"fine"` 会把动画下放到表格单元格、排行序号、指标格和图表系列；`maxNodes` 默认 600，超限自动降级；`order` / `sequence` 控制面板出场顺序（reading / value / importance，reveal / dashboard / brush）。KPI 可写 `linkGroup` 与图表/指标共用联动组，KPI 入场时同组面板轻亮一次。
- ECharts 折线优先用 zrender 的 `lineDashOffset` 绘制；柱状生长、饼环 scale-in、系列 stagger 与地图边界描边只作用于动画版。
- `?still` / `?static` 与 `prefers-reduced-motion` 直接进入终态；切换状态、点击下钻或改变 hash 时立即收起动画，不重播。
- 动画代码只注入 `.motion.html`，静态 `index.html` 的字节不变；`verify`、截图与评分仍只读取 `index.html`。
- 案例总览可用 `scripts/case-index.mjs` 辅助：存在 `index.motion.html` 的案例会在总览卡片上显示「动画版」入口，不修改案例目录。

### 视觉语言（theme.chrome）

主题对象可以再选一套面板骨架，只改装饰，不动配色和布局：

```json
{ "theme": { "preset": "deep-space", "chrome": "hud" } }
```

| chrome | 表现 |
|--------|------|
| `classic`（默认） | 圆角玻璃面板、静态内框、四角标只在主面板出现 |
| `hud` | 顶部斜切翼板、中央梯形光台；面板切角 + 四角括号、斜切编号铭牌、菱形标题锚点 + 右侧刻度轨；KPI 底部光台基座 + 顶部菱形刻度 |

`hud` 仍走主题色变量与 `fx` 档位，浅色主题会自动降低装饰强度；装饰全部由 CSS 伪元素实现，不增加 DOM，也不影响容量与点击区域。非法值会被 `check` 报错；省略时为 `classic`。

## 布局节点

节点分容器和组件；容器有三种：**弹性容器**（row / col）、**命名网格**（grid）和**环绕容器**（orbit）。

### 弹性容器 row / col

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

### 命名网格 grid

按名字摆放区域，适合「KPI 一排 + 主图跨两列 + 右侧栏跨两行」这类结构，不用手算嵌套权重。

```json
{
  "type": "grid",
  "gap": 14,
  "columns": [1, 1, 1],
  "rows": "0.7fr 1.5fr 1fr",
  "areas": [
    ["k1", "k2", "k3"],
    ["map", "map", "side"],
    ["list", "list", "side"]
  ],
  "children": [
    { "type": "kpi", "id": "k1", "title": "A", "value": 1 },
    { "type": "kpi", "id": "k2", "title": "B", "value": 2 },
    { "type": "kpi", "id": "k3", "title": "C", "value": 3 },
    { "type": "map", "id": "map", "title": "地图" },
    { "type": "list", "id": "list", "title": "列表" },
    { "type": "col", "id": "side", "children": [] }
  ]
}
```

| 字段 | 说明 |
|------|------|
| `columns` | 列轨道：轨道数量（`3`）、权重数组（`[1, 2, 1]`）或字符串（`"1fr 2fr 240px"`） |
| `rows` | 行轨道，写法同 `columns` |
| `areas` | 命名区域矩阵；每行可以是数组或空格分隔的字符串；同名单元格合并为一个组件，`.` 表示空格 |
| `children` | 子组件/容器数组；**放在 grid 里的子项必须写 `id`**，`areas` 靠 id 定位 |

轨道单位：

| 写法 | 含义 |
|------|------|
| `1` / `1.5fr` / `auto` | 按权重分配剩余空间 |
| `240px` | 固定像素 |

规则：

- 每个名字占据的单元格必须组成矩形，否则报错。
- `areas` 里的名字必须对应 `children` 里的 `id`；每个子项都必须出现在 `areas` 中。
- grid 最多 16 个子项；嵌套层数同样计入 6 层上限。
- 同一个 grid 内不能重复占用同一个 id。

### 环绕容器 orbit

中心一件主图，其余组件按角度环绕在四周，中心与环绕项之间自动画连接线。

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

| 字段 | 说明 |
|------|------|
| `center` | 必填，中心组件：占短边约 44% 的方形区域 |
| `ring` | 必填，环绕项数组（1–8 个），按角度均分在椭圆环上 |
| `startAngle` | 首个环绕项角度（度），默认 `-90`（正上方）；`0` 为右侧 |
| `gap` | 预留字段，默认 14 |
| `weight` | 在父容器里占的比例 |

规则：

- 求解器检查越界和两两重叠，必要时缩小环绕项；仍放不下会**自动退化为栅格排列**（中心一行 + 环绕项每行最多 3 个），`check` 给出退化警告，组件不会被丢弃。
- 连接线由构建期算好端点，运行时随状态切换重画；`?still` / `fx=off` / reduced-motion 下静止或隐藏。
- orbit 内部不要再写 `children` / `areas` / `columns` / `rows`；只支持 `center` + `ring`。
- 完整示例见 [examples/orbit-command.json](../examples/orbit-command.json)。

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
- `icon` 标题前的六边形图标铭牌，可选：`alert` / `shield` / `server` / `chart` / `map` / `users` / `database` / `cpu` / `network` / `clock` / `target` / `gauge`；未知名称报错。
- `trend` 标题栏右侧涨跌三角标：`{ "value": -8.6, "unit": "%", "label": "较昨日", "good": true }`。正数显示 ▲、负数 ▼；默认上涨为好，`good: false` 时下跌显示绿色；`unit` 紧跟在数值后（如 `%`），`label` 再接在后面，≤ 12 字。
- `chip` / `chipTone` 标题栏右侧状态胶囊：`"chip": "实时"`，`chipTone` 取 `accent`（默认）/ `ok` / `warn` / `bad`。适合标记实时性、异常数、口径等短状态；和 `trend` 同时写时先涨跌标后胶囊。
- `weight` 只在父容器内生效。
- `bind` 引用 `datasets` 里的数据，见 [数据集与绑定](#数据集与绑定)。
- `hidden` 为 `true` 时当前状态不渲染该组件（保留占位，状态覆盖里可以切回来）。
- `chrome` 为 `false` 时保留面板底色与标题，去掉描边流光和四角标；适合数据表格墙、打印或需要极致简洁的面板。`bare` 比它更彻底，会连外框一起去掉。
- `drill` 绑定一个 `control: "drill"` 的状态轴：地图省份、排行条目被点击时切到对应值，见 [交互状态](#交互状态)。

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
| `countUp` | 数字滚动，默认开启；`false` 该卡片静态显示 |

数字滚动只动中间的数值部分：`"1.2万"`、`"-6.2%"` 会拆成前缀 / 数值 / 后缀，保留小数位；带千分位的字符串（`"1,240"`）直接静态显示，避免动画期间格式跳变。状态切换后会重新滚一遍。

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
| `bar3d` | 同上 | 伪 3D 柱（渐变柱体 + 顶盖），适合需要体量感的对比 |
| `horizontalBar` | 同上 | 横向条形，适合排行 |
| `stackedBar` | 同上 | 堆叠柱状 |
| `stackedHorizontalBar` | 同上 | 横向堆叠条，`percent: true` 时按类目归一化到 100%（构成对比） |
| `mirrorBar` | 同上，恰好两条系列 | 镜像/人口金字塔：左列系列向左、右列系列向右，中间共用类目轴 |
| `waterfall` | `series[0].data` + `categories` | 瀑布图：首项为起点、末项为终点，中间项为正负增量 |
| `pie` | `items` | 饼图 |
| `donut` | `items` | 环形图 |
| `radar` | `indicators` + `series` | 雷达图 |
| `gauge` | `value` + `max` + `unit` | 仪表盘 |
| `scatter` | `series: [{name, data: [[x,y]]}]` | 散点 |
| `funnel` | `items` | 漏斗 |
| `sankey` | `nodes` + `links` | 桑基 / 能量流：`links: [{ source, target, value }]`，`unit` 写单位 |
| `combo` | `categories` + `series`（每项带 `type` / `axis`） | 柱线组合、双 Y 轴、堆叠 + 总量 |

补充字段：

- `legend`: `false` 关闭图例；多系列默认开启。
- `smooth`: `false` 关闭折线平滑。
- `items`: `[{ "name": "数据库", "value": 38 }]`
- `total`: 分项合计的期望值，仅供 `audit` 核对，不参与渲染。
- `indicators`: `[{ "name": "性能", "max": 100 }]`
- `xName` / `yName`: 单一坐标轴标题，`xName` 写 x 轴、`yName` 写 y 轴。支持 `line` / `area` / `bar` / `stackedBar` / `bar3d` / `horizontalBar` / `stackedHorizontalBar` / `scatter`；写在其它图型（含 `combo`）上会告警并忽略。双轴标题改用下面的 `axisName`。
- `half`: `gauge` 专用，`true` 画半圆仪表盘（180°→0°），矮面板更透气。
- `ring`: 整圆环仪表，`value` + `max`（默认 100）+ `unit`（默认 `%`），`hint` 显示在数字下方；适合并排多项水位。
- `percent`: `stackedHorizontalBar` 专用，`true` 把每个类目归一化到 100%，条内标注末段占比。
- `mirrorBar`: 两条系列分别画在左右两个坐标区（第一条向左、第二条向右），类目名在两区之间右对齐；适合人口金字塔、男女/收支对冲对比。
- `waterfall`: `series[0].data` 按「起点, +增量, -减量, …, 终点」给出；`categories` 与之等长。渲染器自动累加并画透明底座，增量为正显示 `+{c}`、为负显示 `-{c}`，首尾项画通顶柱。
- 单系列颜色可写 `series[i].color`。

**`combo` 系列字段**（每个系列自己声明画法，全部 JSON 可序列化）：

```json
{
  "type": "chart", "id": "chart-growth", "title": "新增与累计", "kind": "combo",
  "categories": ["1月", "2月", "3月"],
  "series": [
    { "name": "新增", "type": "bar", "data": [120, 132, 101] },
    { "name": "累计", "type": "line", "axis": 1, "smooth": true, "data": [120, 252, 353] }
  ],
  "axisName": ["新增（个）", "累计（个）"]
}
```

| 字段 | 取值 | 默认 | 说明 |
|------|------|------|------|
| `type` | `bar` / `line` / `area` | `bar` | `area` = line + 面积渐变 |
| `axis` | `0` / `1` | `0` | 指定右轴时才生成第二条 Y 轴 |
| `stack` | 非空字符串 | 无 | 同组名系列堆叠 |
| `area` / `smooth` | 布尔 | `false` | 折线平滑 / 面积（`type: "area"` 亦可） |
| `axisName` | `[左轴名, 右轴名]` | 无 | 仅 `combo` 生效；写了右轴名但没有 `axis:1` 系列会告警，其它图型上写会告警并忽略 |

- `linkGroup`: 与同组 `metrics` 做悬停联动（图表扇区 ↔ 指标卡），两边写同一个字符串。
- `markPoint` / `markLine`: ECharts 标注配置；数组项写 `{ "series": 0, ... }` 可指定系列，`selectedYear` 在类目轴上画所选年份竖线。
- `yMin` / `yMax` / `y2Min` / `y2Max`: combo 左/右轴范围；单轴图用 `yMin` / `yMax`。人口、GDP 这类大基数序列可设非零基线，避免折线贴平。
- `stateAxis`: 图表类目点击轴名。点击类目后把轴切到对应值，再点一次回到 `allKey`；轴必须声明 `control: "chart"`，见 [图表点击轴](#图表点击轴)。配合 `derive.filter` 的 `{轴名}` 插值即可联动过滤表格 / KPI。

**尺寸**：普通图表 ≥ 260×160；地图 ≥ 380×280。雷达/仪表/漏斗在 400×200 以下会很挤。

### map — 中国省级 / 省内地市地图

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

- 支持**省级行政区**；`广东` 会自动归一为 `广东省`。地市边界内置 33 份省级文件，城市名写简称（`广州`）或全称（`广州市`）都能匹配。
- **自动底图范围**：没有 `drill` 时按数据自动判断——`regions` / `points` / `pulse` 的行政区都在同一个省（如全是北京各区）就直接用该省地市底图，跨多省仍用全国图。需要覆盖时写 `scope: "china" | "province" | "auto"`（默认 `auto`）和 `province`（如 `"北京"`）。只有省份汇总、没有地市数值时，整省按单色显示并在图下标注省份数值；`hud.location` 只在没有可识别数据时兜底。
- `links` 叠加飞线（`lines` + 拖尾流光），端点写城市名（内置坐标表）或 `[经度, 纬度]`；仅全国视图显示：
  ```json
  "links": [
    { "from": "北京", "to": "深圳", "value": 1.8 },
    { "from": "上海", "to": "成都" }
  ]
  ```
  `value` 可选，控制线宽（1–2.4）。两者同时写时以 `links` 为准；端点解析不到时 `check` 会告警并丢弃该条。
- `engine: "three"`: 真 3D 区县挤出（three.js + three-map-3d）。默认 `echarts` 不变；开启后支持 `heightField`（区县高度，可配 `three.heightRange`）/ `colorField` / `colorBy:"delta"` / `three.height|tilt|material|colors|controls`；`points` 渲染为 3D POI（`three.poi`，含 `plane`）；默认启用 **DOM 标注层**（`three.overlayLabels:true`）：POI/callout 标签按相机投影绘制在 canvas 之上的屏幕空间层，始终不被区县/柱体遮挡，靠近边缘自动收边不裁切，同屏重叠时按 `callout > point > pulse` 优先级避让（可用 `three.poi.label:{text,fontSize,color,backgroundColor,maxWidth,position,gap}` 定制；`three.overlayLabels:false` 退回 3D 精灵标签，`three.poi.label:false` 关闭标注），`bars` 渲染为 3D 柱图（`three.bar`），`three.effects` 支持 `hexgrid` / `contour` / `outline` / `mirror` / `aura` / `grid`。点击走与 ECharts 地图相同的 `drill` 轴。`links` 渲染为 3D 飞线（`three.flyline`）、`pulse` 为圆环 POI（`three.pulse`）、`heatmap` 为地面热力层（`three.heatmap`）、`callout` 为常驻标注 POI（`three.callout`）；WebGL 不可用/初始化失败/上下文丢失时自动降级为 2D 矢量地图（`window.__SCREEN_FALLBACKS__`）。`metrics` / `pieces` / `topChange` / 瓦片底图仍会告警忽略；`--assets inline` 单文件增加约 945 KB（上限 5 MB，超出用 shared；`deliver --assets shared` 可把 HTML 降到几百 KB），`--assets cdn` 与 `--vue` 明确报错。
- `pieces`: 分段视觉映射（ECharts `pieces`），图例从连续条改为区间块。
- `metrics`: 地图头部指标切换，形如 `[{ "field": "naturalGrowthRate", "label": "自然增长率", "unit": "‰", "pieces": [...] }]`；`regions[].fields` 提供候选值，点击只更新地图，不重建页面/不改变状态。
- `tooltip.fields` 把地图悬浮窗从「名称 + 数值」扩展成多字段：
  ```json
  "tooltip": { "fields": [
    { "key": "value", "label": "Token 用量", "unit": "万" },
    { "key": "mau", "label": "MAU", "unit": "万", "digits": 1 }
  ] }
  ```
  `key: "value"` 取区块数值，其它 key 从 `regions[].fields` 读取（`regions` 可以直接写 `fields`，也可以用 `derive` 的 `carry` 自动带出）；缺值显示「—」。`tooltip` 只对 `map` 生效。
- `min` / `max` 控制色阶；不写则按数据自动。
- `labels: true` 显示省份名称。
- `legend: false` 隐藏左下角色阶。
- `zoom` 调整地图缩放，默认 `1.04`。
- `points`: 叠加光斑点位，两种写法：
  - `{ "name": "深圳", "value": 86 }` — 内置城市坐标表自动补经纬度，点大小按数值缩放；
  - `{ "name": "某地", "value": [经度, 纬度, 数值] }` — 表里没有的坐标手写。
  - 城市名有歧义时加 `"province": "广东"`；内置表只覆盖常用城市，未命中的点会被丢弃并在 `check` 中提示。
  - `labelTop`: 只给权重最高的前 N 个点标注名称（`0` 关闭）。默认全国视图标 3 个，省内下钻时全标。
- `pulse`: 告警/活跃脉冲点，写法与 `points` 相同，单独成一个 `effectScatter` 系列：默认用主题的 `bad` 色、涟漪更快更大，和普通点位区分。`pulseColor` 可改默认颜色，单点 `color` 优先级更高；`points` 与 `pulse` 可以同时写；`?still` / `fx=off` / reduced-motion 下涟漪退化为悬停高亮。
- `mapSkin` 建议省略跟随主题；显式指定时需与主题深浅一致（深色主题用 `neon` / `terrain` / `industrial` / `hologram` / `alert` / `sandbox` / `neon-grid`，浅色主题用 `light` / `glass` / `paper` / `dots`）；不匹配时 `lint` 给出 `DSL071` 告警，避免深色屏地图整块发白。
- `valueOpacity`: 点位与脉冲透明度按权重线性映射：`true` 等价 `[0.35, 0.95]`，也可写 `[min, max]`；单点 `opacity`（0–1）优先。适合「气泡大小 + 透明度共同映射规模」的活跃热点。
- 图表 `series[].color` 可覆盖主题系列色（例如双轴图指定柱=科技青、线=琥珀金）；若 `series` 由 `bind` 整块替换，颜色需写在数据集 series 项里。
- `drill`: 下钻轴名。点击省份后切到该轴对应选项，例如 `"drill": "province"`，见 [交互状态](#交互状态)。只要树状数据里有该省的地市，进入省后地图就自动换成该省地市底图（不要求额外声明 `city` 轴）；`regions` 绑定到 `region.<allKey>.全部.regions` 这类聚合路径时，会按当前省份自动跟随到 `region.<省>.全部.regions`。
- **二级下钻**：`province` 轴旁再声明一个 `parent: "province"` 的 `city` 轴（`control: "drill"`、`fromGeo: true`），地图同样自动切底图——全国视图用 `china`，进入省后用该省地市边界；选中地市后按该市聚焦，其余地市压暗。`regions` 用树状派生按 `{province}` / `{city}` 插值绑定即可，底图与名称转换由渲染器处理。
- 数据里用「全省」这类聚合占位、没有地市明细时，地图保持全国底图并聚焦当前省份，不会切成空白的省图。
- 默认 HTML 只内联实际会用到地市边界的省份（含自动判定为省图的省份）；`--assets shared` 会拆成 `assets/province-<adcode>.js`，进入该省时才 `<script>` 懒加载。
- **大体积内联地图压缩**：内联模式的 china + 省界/地市边界原始 JSON 超过约 1.5 MB 时，自动压成 `gzip + base64` 的 `__SCREEN_GEO_GZ__`，运行时用 `DecompressionStream('gzip')` 解压后再 `bootScreen`（需要 Chrome 80+ / Firefox 113+ / Safari 16.4+；`three` 引擎页面不启用）；小图保持原明文内联，产物字节不变；`window.__SCREEN_GEO__ = { loaded, bytes }` 可探测加载完成。`renderHtml(spec, { geoCompressThreshold: n })` 可调整阈值（0 关闭）。

**限制**：台湾暂无地市边界（`check` 会报未知省份）；直辖市 / 香港 / 澳门第二级是「区」，`assets/provinces/index.json` 里标为 `level: "district"`。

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
- `scroll`: `marquee`（默认，匀速滚动）/ `paged`（整页翻动）/ `none`（只显示前 N 条）/ `auto`（超出容量自动 paged，否则 none）。
- `pageSize`: 每页行数，默认按组件高度算。
- `groupBy`: 按字段插入组标题行，组名和条数会自动显示。
- `sort`: `{ "key": "output", "dir": "desc" }`，也支持数组做多级排序。
- `highlight`: `{ "field": "status", "op": "eq", "value": "故障", "tone": "bad" }`，`op` 支持 `eq/ne/gt/gte/lt/lte/contains/exists`，`tone` 为 `bad/warn/ok`；可传数组。
- `rowHeight`: 行高（px，20–40），默认 30；窄面板用 26–28 可以多放 1–2 行。
- `sortable`: 表头点击本地排序，仅 `scroll:"none"` 支持；配合 `rowDrill` 时行下钻属性会随行移动。
- `export`: `true` 或文件名（可带中文）。标题栏右上出现「导出」按钮，把当前状态下的表格行下载为 CSV（带 BOM，Excel 直接打开不乱码）。
- `rowClick`: `true` 或 `{ "title": "...", "subtitle": "...", "note": "..." }`。点击行打开只读详情抽屉，列出该行全部字段、当前筛选上下文，并提供「复制口径」。

行数超出可视区时默认滚动；`scroll: "none"` 只显示前 `pageSize` 条，校验会提示有多少条看不到。导出与抽屉使用渲染期嵌入的行数据，和当前状态筛选后的表格一致；产物仍然离线，不发起网络请求。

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

### flow — 流程 / 链路

```json
{
  "type": "flow",
  "id": "flow-order",
  "title": "工单流转",
  "direction": "horizontal",
  "items": [
    { "name": "采集接入", "status": "done", "value": 1200, "unit": "单" },
    { "name": "清洗校验", "status": "done", "value": 980, "unit": "单" },
    { "name": "分析建模", "status": "active", "value": 640, "unit": "单" },
    { "name": "结果下发", "status": "pending", "value": 210, "unit": "单" }
  ]
}
```

- `direction`: `horizontal`（默认，节点横向串联）/ `vertical`（纵向步骤）。
- `status`: `done` / `success` / `active` / `running` / `pending` / `warning` / `error` / `offline` 等；已有状态色和文字映射，未知状态按待处理显示。
- 每个节点可选 `value` / `unit`（千分位显示）和 `detail`（悬停提示）。节点超出可视数量时只显示前 N 个，`check` / `verify` 会给容量提示。

### hero — 中心视觉件

纯 CSS/SVG 的视觉锚点，适合放在 `orbit` 容器中心或大屏中部；不引入 WebGL。

```json
{
  "type": "hero",
  "id": "hero-core",
  "variant": "ring",
  "label": "数字员工",
  "value": 12864,
  "unit": "人",
  "hint": "全量在线",
  "tabs": [
    { "label": "数字员工", "axis": "system", "value": "employee" },
    { "label": "MaaS 平台", "axis": "system", "value": "maas" }
  ]
}
```

- `variant`: `ring`（同心环 + 扫描，默认）/ `orb`（球体辉光）/ `pedestal`（基座 + 悬浮核）。
- `label` / `hint`：中心主标题与副说明；`value` + `unit` 可在 `state` 覆盖里随状态切换。
- `tabs`：沿下弧排列的切换按钮，最多 8 个；点击写入 `axis` 对应的 `state` 轴，选中态与顶栏 segmented 控件同步。`tabs` 必须配合顶层 `state`，没有 state 时 `check` 会提示不会响应点击。
- 视觉全部走 `--fx-*` 档位：`fx: "off"`、`?still`、`prefers-reduced-motion` 下自动静态化，不依赖图表实例。
- 建议尺寸 ≥ 280×220；放在 `orbit` 中心时会按短边自动缩放。

完整示例见 `examples/hero-orbit.json`（自动布局 + hero + 环绕 + 平台切换）。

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

`src` 支持相对路径、http(s) 或 data URI。相对路径按 **screen.json 所在目录**解析：渲染时文件会复制到 `<out>/assets/media/<hash>-<文件名>`，HTML 引用同步改写，所以 `dist/` 可以单独分发。`--assets inline`（默认）下小于 64KB 的图片内联为 data URI，视频始终外置。`fit`: `cover` / `contain`。`media: "video"` 时渲染 `<video>`，配 `poster` 封面。

## 数据集与绑定

同一份数据要被多个组件使用时，写进顶层 `datasets`，组件用 `bind` 引用，不要重复抄写。

```json
{
  "datasets": {
    "overview": { "total": 286, "online": 1286 },
    "trend": {
      "categories": ["00:00", "04:00", "08:00"],
      "series": [{ "name": "严重", "data": [3, 5, 9] }]
    },
    "kinds": { "items": [{ "name": "数据库", "value": 38 }] }
  },
  "layout": {
    "type": "row",
    "children": [
      { "type": "kpi", "id": "kpi-total", "title": "今日告警", "bind": { "value": "overview.total" } },
      { "type": "chart", "id": "chart-trend", "title": "趋势", "kind": "line",
        "bind": { "categories": "trend.categories", "series": "trend.series" } },
      { "type": "chart", "id": "chart-kind", "title": "类型", "kind": "donut", "bind": "kinds" }
    ]
  }
}
```

### `bind` 两种写法

| 写法 | 含义 |
|------|------|
| `"bind": "kinds"` | **整块绑定**：路径必须指向对象，对象的每个字段合并进组件（可一次绑定 `items` 等多个字段） |
| `"bind": { "value": "overview.total" }` | **逐字段绑定**：组件字段 → 数据集路径 |

### 路径规则

- 从 `datasets` 根开始；`sales.series` 与 `datasets.sales.series` 等价。
- 支持数组下标：`rows[0].value`。
- 有 `state` 时，路径里的 `{轴名}` 会按当前状态替换：`"scope-{system}.{province}.用户"`。轴名必须在 `state.axes` 里声明。
- 路径或字段解析失败直接报错（`E_BINDING`），**不会回退演示数据**。
- 不能绑定结构字段 `type` / `id` / `bind` / `weight`；也不允许 `__proto__`、`prototype`、`constructor`。
- 整块绑定里的未知字段同样会报错，避免拼写错误被静默忽略。

### 生效顺序

```
组件内联字段  →  bind  →  --data.datasets  →  --data 组件补丁
```

`--data` 里的 `datasets` 按数据集名整体替换，然后重新解析所有 `bind`；组件补丁最后应用，优先级最高。

```json
{
  "datasets": { "overview": { "total": 312, "online": 1286 } },
  "kpi-note": { "delta": 8.2 }
}
```

绑定后的组件算「有真实数据」：`--require-data` 不会把它们判为缺数据，页脚会写「数据来源：数据集」。

## 派生数据集 derive

`derive` 在 `bind` 之前执行，把原始记录（`records`）加工成组件能直接绑定的数据集。汇总、比率、取列都交给它算，**不要让模型手算后写死**。

```json
{
  "derive": {
    "teams": {
      "source": "records",
      "filter": { "问题": "各团队 9 月出勤" },
      "groupBy": "团队",
      "sum": { "出勤": "驻地出勤天数", "请假": "请假天数" },
      "compute": { "出勤率": "round({出勤}/({出勤}+{请假})*100,1)" },
      "sort": { "by": "出勤率", "dir": "desc" }
    },
    "teamNames": { "source": "teams", "pluck": "团队" },
    "teamChart": {
      "source": "teams",
      "shape": "series",
      "category": "团队",
      "series": { "出勤": "出勤", "请假": "请假" }
    },
    "total": {
      "source": "teams",
      "sum": { "出勤": "出勤", "请假": "请假" },
      "compute": { "出勤率": "round({出勤}/({出勤}+{请假})*100,1)" },
      "shape": "object"
    }
  }
}
```

组件照常 `bind`：`{ "value": "total.出勤率" }`、`"bind": "teamChart"`、`{ "items": "teams" }`。

| 字段 | 说明 |
|------|------|
| `source` | 数据集名，默认 `records`；也可以引用前面 derive 的结果 |
| `filter` | 简写 `{ 字段: 值 }` / `{ 字段: [值, 值] }`，或 `[{ field, op, value }]`；`op` 支持 `eq/ne/gt/gte/lt/lte/in/nin/contains/exists` |
| `groupBy` | 分组字段，字符串或数组 |
| `sum` | `{ 输出字段: 输入字段 }`；输入可以是字段数组（几列相加） |
| `count` | `{ 输出字段: 字段名 }` 统计非空；值为 `true` 统计行数 |
| `avg` / `min` / `max` | `{ 输出字段: 输入字段 }` |
| `distinct` | `{ 输出字段: 输入字段 }` 去重计数 |
| `compute` | `{ 输出字段: 表达式 }`，支持 `+ - * / %`、括号、`{字段}` 引用和 `round/abs/min/max`；不执行任意代码 |
| `select` | `{ 输出字段: 来源字段 }` 改名/裁列 |
| `pluck` | 取某一列成数组，常用于 `categories` |
| `sort` | `{ "by": "字段", "dir": "asc|desc" }`，也支持数组；字段可以是源字段，也可以是 `select` 的输出字段 |
| `limit` | 最多保留几行（始终在排序之后取，先截断后排序会得到错误的前 N） |
| `shape` | `rows`（默认）/ `object`（单行）/ `series`（`{ categories, series }`，图表直接整块绑定）/ `map`（按字段值做键的对象）/ `scope`（全国汇总按地区份额缩放，见下）/ `tree`（全国 → 省 → 市三层，见下） |
| `category` | `shape: "series"` 的分类字段，省略时自动取第一个非数值列 |
| `series` | `shape: "series"` 的系列映射 `{ 系列名: 字段名 }`，省略时自动取数值列 |
| `key` | `shape: "map"` / `"scope"` 的键字段，如 `省份` |
| `national` | `shape: "scope"` 的全国汇总数据集名，必须是 `shape: "object"` 的结果 |
| `scale` | `shape: "scope"` 要按份额缩放的字段；默认取全国汇总里的全部数值字段 |
| `carry` | 原样带出的字段：`shape: "scope"` 从当前行带出；`shape: "tree"` 挂到 `regions[].fields`，供地图 Tooltip 使用 |
| `shareBy` | `shape: "scope"` / `"tree"` 计算份额与排序的数值字段 |
| `round` | 保留小数位，默认 2 |
| `provinceField` / `cityField` | `shape: "tree"` 的省 / 市字段，省略时取 `groupBy[0]` / `groupBy[1]` |
| `allKey` | `shape: "tree"` 的聚合态键，默认 `全部`（`全国` 会自动作为 `nation` 的别名） |
| `fullNames` | `shape: "tree"` 的 `regions[].name` 是否输出地市全称，默认 `true` |

**`shape: "tree"`** 输出三层结构，供 `{province}` / `{city}` 双轴插值绑定：

```json
{
  "derive": {
    "region": {
      "source": "records", "groupBy": ["省份", "城市"],
      "sum": { "token": "token", "users": "users" },
      "shape": "tree", "provinceField": "省份", "cityField": "城市",
      "allKey": "全部", "shareBy": "token", "sort": { "by": "token", "dir": "desc" }
    }
  }
}
```

输出形态（键用简称，同时给全称别名）：

```json
{
  "nation": { "全部": { "token": 1029, "sharePct": 100, "regions": [/* 省 */], "rank": [/* 省 */] } },
  "全国":   { "全部": { /* 同上，nation 的别名 */ } },
  "广东": {
    "全部": { "token": 336, "sharePct": 32.7, "shareOfProvincePct": 100, "regions": [/* 市 */] },
    "广州": { "token": 108, "sharePct": 10.5, "shareOfProvincePct": 32.1, "regions": [/* 同省 */] },
    "广州市": { /* 广州 的别名 */ }
  }
}
```

- 每层都带 `share` / `sharePct`（占全国）与 `shareOfProvince` / `shareOfProvincePct`（占本省），同一个 KPI 绑定可以跨层复用。
- `regions[].name` 是地图要的全称（`广州市`），`short` 是轴值（`广州`）。
- 省内有地市边界但源数据没覆盖的城市会补零行，保证市级状态的 `bind` 不中断；`regions` / `rank` 仍只含有数据的城市。
- 省份同时给简称键与全称键，轴值写 `广东` 或 `广东省` 都能绑定。

**`shape: "scope"`** 会输出 `{ nation: {...全国汇总, share: 1}, 广东: {...}, 江苏: {...} }`：每个地区的数值 = 全国值 × 该地区在 `shareBy` 上的占比，`carry` 字段原样保留。配合 `state` 的 `bind` 插值，一个 KPI 就能随「系统 + 省份」切换。

- `national` 也可以是数组或任意嵌套结构，此时推荐用 `template` 指向模板数据集（数组模板需显式写 `scale`）；`source` 支持点号路径（如 `ranking-month.全国`），`allKey` 可把聚合态额外输出为指定别名（例如 `全国`）。
- `scale` 支持路径模式：`*.value`（所有顶层对象的 value）、`[].value` / `[].max`（数组元素字段）、`[1].value`（指定下标）、`series[].data[]`（嵌套数组数值）；`variation: 0–1` 用于人均/比率类指标，按省分相对全国均值的偏离缩放（`1 + (share/avgShare - 1) × variation`，限制在 0.5–1.5 倍），而不是按份额缩小。

```json
{
  "derive": {
    "nation-employee": { "source": "records", "filter": { "系统": "employee" },
      "sum": { "用户": "用户", "请求": "请求" }, "max": { "峰值": "峰值" }, "shape": "object" },
    "scope-employee": { "source": "records", "filter": { "系统": "employee" },
      "groupBy": "省份", "sum": { "用户": "用户", "请求": "请求" }, "max": { "峰值": "峰值" },
      "shape": "scope", "key": "省份", "national": "nation-employee",
      "scale": ["用户", "请求"], "carry": ["峰值"], "shareBy": "用户" }
  }
}
```

组件写 `"bind": { "value": "scope-{system}.{province}.用户" }`，下钻到广东时绑定 `scope-employee.广东.用户`。

规则：

- 不写 `groupBy` 也没有聚合时逐行加工（`select` / `pluck` / `sort` / `limit` / `compute`），不会压成一行。
- `compute` 引用的字段不存在、或整列算出来都是 null 时会给出警告——这两种情况会让 KPI 和图表静默变成 0 / 空。
- 加工顺序固定为 `filter → groupBy/聚合 → select → compute → sort → limit → pluck → shape`。`compute` 里的字段名按 `select` 之后的结果解析（`"select": {"驻地": "总驻地出勤天数"}` 后写 `{驻地}`），未选中的源字段仍可读取；算出来的列会保留在输出里，供 `sort` / 下游 `derive` / `bind` 使用。
- `filter` 的 `eq/ne/gt/gte/lt/lte/in` 按数值比较（支持 `"1,234"`、`"62.7%"`、`"1.2万"`）；两边都不是数字时才按字符串比。
- 字段名先按字面键读取，取不到再按点号路径下钻；`sort` / `pluck` / `select` / `series` 行为一致。
- 表达式里的空值会向上传播，`x/0` 结果为 `null`，不会产生 `NaN`。
- `derive` 结果写进 `doc.datasets`，与手写数据集一样可以被 `--data.datasets` 覆盖（同名时以 `--data` 为准）。
- `derive` 算出的数值在 `--audit-source` 审计中自动放行；手写数字仍会被逐个核对。
- 名字冲突、未知 `source`、未知函数、语法错误都会以 `E_BINDING` 报出，并带上数据集名。

原始记录从哪来？见 [data.md](data.md) 的 `screen-gen data`：CSV / TSV / JSON / JSONL / Markdown 表格 / 问答文本 / xlsx 都能统一成 `{ "records": [...] }`。

## 交互状态

系统切换、周期切换、地图下钻这类「同一张屏的多个状态」，写成顶层 `state`。构建期会把每个轴组合展开成一份完整组件集，运行期只替换变化的组件 HTML、图表补丁、主题和文字；产物仍是单个离线 HTML。

> **大状态屏按需加载**：状态组合超过 32 个时，HTML 首屏只内联默认状态与基线组件；其余状态、`chartPool` 图表补丁池、非基线组件 HTML 会压缩进 `payload.lazyState`（gzip + base64），运行时在首次切到非默认状态时通过浏览器 `DecompressionStream` 异步解压并合并（需要现代浏览器：Chrome 80+ / Firefox 113+ / Safari 16.4+）。≤32 个状态的小屏不启用，产物字节不变；工具/测试读取的 `renderHtml().stateData` 仍是完整逻辑状态。折叠详情页参数/目录见渲染性能说明。

```json
{
  "state": {
    "axes": {
      "system": {
        "control": "segment",
        "label": "系统",
        "default": "employee",
        "options": [
          { "value": "employee", "label": "数字员工" },
          {
            "value": "maas",
            "label": "MaaS 平台",
            "theme": "violet",
            "hud": { "left": "MaaS 平台" },
            "widgets": { "map-main": { "title": "全国 MaaS 调用分布" } }
          }
        ]
      },
      "province": {
        "control": "drill",
        "label": "省分",
        "default": "nation",
        "backLabel": "返回全国",
        "options": [
          { "value": "nation", "label": "全国", "hud": { "location": "全国" } },
          { "value": "广东", "label": "广东", "hud": { "location": "广东" } },
          { "value": "江苏", "label": "江苏", "hud": { "location": "江苏" } }
        ]
      }
    },
    "scenes": [
      {
        "id": "maas-guangdong",
        "when": { "system": "maas", "province": "广东" },
        "widgets": { "kpi-peak": { "hint": "MaaS · 广东峰值" } }
      }
    ]
  }
}
```

需要两套排布完全不同的系统（不是同一批面板换数据）时，给选项加 `layout` 整块替换布局树，见 [examples/system-switch.json](../examples/system-switch.json)。

选项除了 `theme`，还支持 `fx`（`off` / `calm` / `standard` / `intense`）覆盖该状态的效果档位；主题对象里的 `chrome` 也会随状态切换。

### 主题面板（themePanel）

把「主题 / 风格」做成默认隐藏的浮层，按键呼出，避免占用顶栏。轴仍然是普通 `segment` 轴，面板按钮复用同一套状态切换逻辑：

```json
{
  "themePanel": { "enabled": true, "axis": "skin", "shortcut": "Shift+T", "title": "主题与风格" },
  "state": {
    "axes": {
      "skin": {
        "control": "segment",
        "label": "主题",
        "default": "dark",
        "options": [
          { "value": "dark", "label": "深空", "theme": "deep-space" },
          { "value": "calm", "label": "深空·克制", "theme": "deep-space", "fx": "calm" },
          { "value": "light", "label": "政务浅色", "theme": "light-business" }
        ]
      }
    }
  }
}
```

- `axis` 指定的 segment 轴不再渲染到顶栏，改由隐藏面板承载；面板打开时 `Esc` 优先关闭面板。
- 每个 option 是一个预生成皮肤状态，构建期会为它生成主题 CSS 变量与图表配色，切换时图表也会跟着换色。
- `shortcut` 支持 `Shift+T`、`Ctrl+Shift+L`、`Meta+K` 等组合；`hint` 可自定义面板底部提示。
- 皮肤数会与其它轴做笛卡尔积，建议控制在 3–4 个以内。

### 省市级联下钻

两个层级的 drill 轴用 `parent` 串起来，选项由内置地市边界自动生成，不需要手写省市列表：

```json
{
  "state": {
    "axes": {
      "province": {
        "control": "drill", "label": "省分",
        "default": "全国", "allKey": "全国", "fromGeo": true
      },
      "city": {
        "control": "drill", "label": "地市",
        "default": "全部", "allKey": "全部",
        "parent": "province", "fromGeo": true,
        "provinces": ["广东", "江苏", "浙江"],
        "cities": ["广州", "深圳", "南京", "苏州", "杭州", "宁波"]
      }
    }
  }
}
```

- 顶层 drill 轴（`province`）的选项 = `provinces` 白名单里的省 + `allKey`（聚合态）。
- 子轴（`city`）按父轴当前值展开：`全国` 下只有 `全部`；选中某省后是 `全部` + 该省地市。
- 组合按树展开，不做「父 × 子全量笛卡尔积」：白名单外的省不会生成城市状态。
- `cities` 可再收窄地市：数组对全部省生效，也可写成 `{ "广东": ["广州", "深圳"] }` 按省指定；不写时会展开该省全部地市，状态组合数可能迅速变大。
- 地图写 `"drill": "province"`，KPI / 图表 / 排行用 `{province}` / `{city}` 插值绑定树状派生，切换市时一起过滤。

### 图表点击轴

`control: "chart"` 的轴不生成顶部按钮，而是由图表类目点击驱动。适合「点年龄阶段/业务类型，下方表格跟着过滤」这类联动：

```json
{
  "state": {
    "axes": {
      "stage": {
        "control": "chart",
        "label": "年龄段",
        "default": "ALL",
        "allKey": "ALL",
        "options": [
          { "value": "ALL", "label": "全部" },
          { "value": "ST01", "label": "0–2岁" },
          { "value": "ST02", "label": "3–5岁" }
        ]
      }
    }
  },
  "layout": {
    "type": "chart", "id": "chart-pyramid", "kind": "mirrorBar",
    "stateAxis": "stage",
    "bind": { "categories": "life.categories", "series": "life.series" }
  }
}
```

- 图表写 `"stateAxis": "stage"`；只有 `chart` 组件支持该字段，且轴必须是 `control: "chart"`。
- 点击类目写入轴值；再次点击当前类目回到 `allKey`（缺省回 `default`）。类目名与选项 `label` 对应，`value` 不必等于类目名。
- 类目本身不需要随轴变化（上图点击后图表仍显示全部年龄段），过滤落到 `derive` 上：

```json
{ "source": "service", "filter": { "stage_id": "{stage}" }, "groupBy": "service_name" }
```

`{stage}` 等于 `allKey` 或 `*` 时该过滤条件会被丢弃，所以聚合态不需要另写一套 derive。

| 字段 | 说明 |
|------|------|
| `axes` | 状态轴对象，键是轴名（bind 里的 `{轴名}` 就用它） |
| `axes.<name>.control` | `segment`（顶部按钮组，默认）、`drill`（地图/排行点击）或 `chart`（图表类目点击）。drill 轴可以多层，用 `parent` 串起来 |
| `axes.<name>.nav` | `left` / `center` / `right`：把 segment 轴渲染到顶部左/中/右；中间适合视图页签，右侧适合状态切换；不写时留在左侧筛选区 |
| `axes.<name>.default` | 默认值，必须在 options 里；省略取第一个选项 |
| `axes.<name>.label` | 按钮文案 / 范围标签，默认轴名 |
| `axes.<name>.allKey` | 聚合态取值（省级通常是 `全国`，市级是 `全部`）；不写时 drill 轴默认用 `default` 作为聚合态 |
| `axes.<name>.backLabel` | drill 轴的返回按钮文案；子轴默认「返回省级」，顶层默认「返回全国」 |
| `axes.<name>.parent` | 父 drill 轴名。声明后选项由父轴当前值 + 地市边界生成，不能再写 `options` |
| `rowDrill` | 组件行点击写入的轴；支持 `drill` 与 `segment` 轴（segment 轴可做表格行切年份） |
| `axes.<name>.fromGeo` | `true` 时从内置地市边界取选项（省份简称 / 地市简称） |
| `axes.<name>.provinces` | 顶层 drill 轴的下钻白名单（省份数组）；也是组合数的收窄手段 |
| `axes.<name>.cities` | 子级地市白名单（数组或 `{ 省: [城市] }`），用于避免展开全省地市导致状态组合爆炸 |
| `axes.<name>.resetDrill` | `false` 时切换该 segment 轴保留当前 drill 省份；默认 `true`（复位到聚合态） |
| `axes.<name>.appliesTo` | 轴作用域 `{ 依赖轴: 取值 \| [取值...] }`：仅当依赖轴命中时展开该轴选项，否则固定为 `default`。用于把「预测对象」等筛选轴限制到指定页面，避免 `page × 筛选` 的无效笛卡尔积（例：`"appliesTo": { "page": ["p3"] }`）；运行时切页会自动把非适用轴回退到默认值并隐藏其控件 |
| `axes.<name>.options[].hint` | 选项按钮的原生悬停提示（`title`），可用于年份数据可用性 |
| `axes.<name>.options` | 手写选项数组，可以写字符串、数字，或 `{ value, label, ...覆盖 }`；值不能重复，每轴最多 64 项 |
| `scenes` | 条件覆盖：`when: { 轴名: 值 \| "*" }`，命中后按数组顺序应用，后面的覆盖前面的 |

选项和场景支持同一组覆盖字段：

| 字段 | 说明 |
|------|------|
| `value` / `label` | 选项值 / 显示文案 |
| `theme` | 切到该状态时换主题（预设 id 或主题对象） |
| `title` / `subtitle` / `footer` / `footerRight` | 覆盖对应文字 |
| `hud` | 覆盖左上 / 位置 / 右上文字，如 `{ "left": "MaaS 平台" }` |
| `dataStatus` | 覆盖数据截至/版本/来源，用于预估版 ↔ 结账版切换 |
| `datasets` | 覆盖具名数据集（同名整体替换） |
| `widgets` | 按组件 id 覆盖字段，如 `{ "map-main": { "title": "..." } }` |
| `layout` | 整块替换布局树（结构同顶层 `layout`）：组件集合、数量和排布都可以不同，用于同一页切换两套完全不同的系统 |
| `focus` | 仅 drill 选项：地图视角 `{ "center": [经度, 纬度], "zoom": 3 }`；不写则按省份轮廓自动计算 |

运行时行为：

- 点顶部 `segment` 按钮切轴；`rank` 条目和地图点击切 `drill` 轴；图表类目点击切 `stateAxis` 指向的 `chart` 轴；名称按简称归一（`广东省` → `广东`、`广州市` → `广州`）。
- 切换 `segment` 轴会把 `drill` 轴复位到默认值。`Esc` 或返回按钮按层级栈回退：市 → 省 → 全国。
- 地址栏 hash 同步当前状态（`#period=月&province=广东&city=广州市`），带 hash 打开页面会直接进入该状态；非法的省 / 市值会被忽略。
- 排行、表格、状态墙、列表使用 `data-drill-axis` / `data-drill-value` 的条目都支持键盘 Enter / 空格触发下钻，`tabindex` 与 `role="button"` 由渲染器补上。
- 状态覆盖可以切换 `hidden`：例如某个只有 MaaS 才显示的面板，在其它选项里 `"widgets": { "panel": { "hidden": true } }`。
- 选项写了 `layout` 时整块换布局：运行时销毁当前图表、按新布局重建组件容器并重新初始化图表；组件集合与主布局相同的状态仍走逐组件替换。

限制与建议：

- 组合数按轴树展开（父轴值 → 子轴选项），不是全量笛卡尔积。超过 2048 个直接报错，超过 400 个会警告（产物会明显变大）；用 `provinces` / `cities` 白名单收窄。
- 多视图 + 多筛选时组合数容易到 1000+（例如 4 视图 × 4 时间 × 5 作物 × 14 区县 = 1120）；构建期逐组合克隆数据，需给 Node 加 `NODE_OPTIONS=--max-old-space-size=8192`。
- **超过 400 个组合优先用分视图构建**：`render --split-views [--view-axis view]` 把「每个选项带 layout」的视图轴拆出去，每个视图单独产出 `view-1.html` / `view-2.html`，状态数只乘其余数据轴（4 视图 × 280 → 每份 280）。入口 `index.html` 负责跨视图跳转；旧深链 `index.html#view=明细&time=pm` 会自动跳到 `view-2.html#time=pm`，视图页左下角也有切换条。`deliver --split-views` 同样可用，manifest 会记录 `splitViews` 与每个视图文件。
- 每个组合都会完整校验一遍；`check` / `verify` 的错误按文案去重，不会因为状态多而刷屏。
- 同一个布局内组件 id 必须唯一；不同布局之间可以复用同一个 id（例如 `kpi-users` 在两个系统里表示同名指标），渲染器按「当前布局」解析。
- 整块换布局会让该状态无法复用主布局的图表实例，切换时有一次重建开销；两个系统结构接近时优先用 `widgets` 覆盖。
- `--require-data` 会逐个状态检查：只在个别状态显示的组件同样必须提供数据。
- 数据不够时优先用 `derive` 的 `shape: "scope"` 按份额换算，不要把每个省份 × 系统的数值都手抄一遍。

完整示例见 [examples/state-operations.json](../examples/state-operations.json)。


### 风格包 / 场景包 / 导演（v8）

```json
{
  "stylePack": "hologram-command",
  "scene": "city-command-hero",
  "director": { "dwell": 3200, "loop": true }
}
```

- `stylePack`：16 套风格包（`hologram-command` / `orbit-core` / `industrial-twin` / `city-one-map` / `launch-stage` / `editorial-paper` / `gov-blue` / `mech-tech-blue` / `stage-violet-gold` / `biz-amber-gold` / `eco-scene-teal` / `hud-cyan-linear` / `twin-indigo` / `twin-teal-violet` / `light-bi-clean` / `navy-cyan-grid`），映射主题、材质、标题栏、装饰与动效档位；显式字段优先。
- `scene`：`city-command-hero` / `regional-command` / `executive-bento` / `editorial-report` / `digital-twin-stage` / `globe-stage` / `image-stage` / `launch-reveal` / `chart-briefing`，为 `layout:"auto"` 提供优先配方与默认头部对齐。
- `director`：`beats[{state,caption,highlight,dwell}]` 或省略 `beats` 按主 state 轴自动生成巡演；`render --reel` 产出 `index.reel.html`，`?tour` 启动，`?still` / reduced-motion 关闭。详见 `references/packs.md`。

### 品牌套件与字体子集（v8）

- `brandKit` 先于主题解析合并：`brandKit.colors` 映射到 `theme.accent / accent2 / ok / bad / warn / bg / panel / border...`，只填未显式写的字段；`brandKit.name/nameEn/logo` 兜底 `header.brand/titleEn/logo`；`brandKit.font` 预设或 `{body,heading,numeric,display}` 输出字体 CSS 变量。
- `fonts[]` 支持本地文件或 `data:` URI；渲染时内联 `@font-face`，`license` 写入 `<meta name="screen-fonts">`；远程 URL 校验报错。
- 详见 [fonts.md](fonts.md)。

### 声明式交互（interaction，v8）

```json
{
  "interaction": {
    "filterBar": [{ "id": "region", "field": "区域", "label": "区域" }],
    "crossFilter": true,
    "drillPath": ["province", "city"],
    "deepLink": true,
    "embed": false,
    "kiosk": { "intervalMs": 8000 },
    "multiSelect": { "max": 4 }
  }
}
```

- `filterBar`：`true` 使用顶层 `filters`，或直接给 `filters` 数组；自动生成 `state.axes` 头部控件，配合 `derive.filter` 的 `{轴名}` 过滤数据。
- `crossFilter`：`true` / 组名 / `{ group, targets? }`；自动给 chart / rank / metrics / map / table / list / status 接 `linkGroup`，悬停或点击联动高亮同组条目。
- `drillPath`：轴名数组（自动补 `control:"drill"` 与 `parent` 链）或 `{ axes, map?, rank?, table?, field? }`；自动接到地图/排行/列表/表格。
- `deepLink`（默认 `true`）：state 轴继续走 hash 深链；额外把表格排序 `sort.<id>`、媒体分页 `page.<id>`、地图指标 `metric.<id>`、多选 `sel.<id>` 写入 hash，刷新/分享可恢复。
- `embed`: `true` 或 `?embed=1` 隐藏头部/页脚/侧栏外壳；`deliver --target embed` 会自动开启。
- `kiosk`: `true` 或 `?kiosk=1` 按 `intervalMs`（默认 8000ms）自动轮播主页面轴。
- `multiSelect`: `{ max }`（默认 4）；Ctrl/⌘ 点击行加入对比条（`compare-tray`），选中项写 URL。
- 交互运行时只对有 `interaction` 的页面内联，普通页面字节不变；方向键支持在页签组内切换焦点。

### 顶部标题区（header）

```json
{
  "header": {
    "layout": "left",
    "titleMaxWidth": 640,
    "tabs": { "position": "auto", "style": "underline", "max": 6, "overflow": "more" },
    "chips": [{ "label": "生产", "tone": "ok" }, { "label": "告警 3", "tone": "bad" }]
  }
}
```

- `layout: "left"`：标题/副标题左对齐，隐藏左侧 HUD 的日期/位置；视图轴配 `nav: "center"` 后形成“标题左 / 页签右 / 时钟右”。
- `layout` 默认 `center`，保持原来的居中标题。
- `titleMaxWidth` 控制左标题最大宽度，默认 640。
- `tabs` 支持对象写法（v6 推荐）：`position` 取 `auto` / `below-title` / `right-of-title` / `split` / `bottom-bar` / `header-right` / `none`；`style` 取 `pill` / `bevel` / `underline` / `chip`；`max` 限制单轴选项数（默认 6）；`overflow` 取 `more` / `none`。
- 兼容旧字符串：`"inline"` → `right-of-title`（仅左标题）、`"below"` → `below-title`、`"split"` → `split`、`"bottom"` → `bottom-bar`、`"auto"` 自动决策。
- 自动决策：左标题优先 `right-of-title`，标题 + 页签 + 右侧 HUD 放不下时降到 `below-title`；居中标题优先把主 tab 分列 `split` 到标题两侧，两侧宽度足够才 split，否则 `below-title`。`below-title` 会把内容区整体下移 26px，避免页签压副标题。
- 头部最多保留一组主页面 tab + 一组次筛选 tab；三组及以上会给出 warning，建议把筛选下沉到面板（v6 A7/A8）。
- `tabs: "bottom"` 或轴 `nav: "bottom"`：页签下沉到底部导航带，舞台自动隐藏页脚；适合中央全屏地图/地球，不压主视觉。
- `tabsStyle`：`pill` 胶囊（默认）/ `bevel` 斜切 banner / `underline` 极简下划线 / `chip` 紧凑方块（below-title 默认）；轴级同名字段可覆盖。
- 轴选项 `icon`：给页签加内置线性图标（`chart` / `alert` / `paw` / `truck` / `finance` 等）。
- `meta: "split"`：天气在左、日期在右、标题居中（灰绿极简风）；默认日期左、天气右。左标题布局会忽略该值，避免信息压到标题。
- `actions: ["home"]`：右上角 home 按钮；`clock: false` 关闭时钟；`compact: true` 收紧标题和副标题。
- `chips`：右上角状态胶囊，最多 4 个；`tone` 取 `accent` / `ok` / `warn` / `bad`。适合生产/预发、告警数、数据版本。
- 视觉与排布约定（v7 修正）：
  - 默认使用经典头部（`data-header-style="classic"`）；`header.style` / `titleStyle` 风格包只在需求明确要品牌视觉时使用，装饰背景自动铺满整条头部宽度，标题容器不再单独套框。v8 风格包扩展为 9 种：除 `banner-wing` / `bevel-ribbon` / `line-glow` / `metal` / `light-clean` / `twin-overlay` 外，新增 `wing`（切角徽章 + 对称翼刻度）/ `hud-frame`（HUD 切角框 + 刻度轨）/ `chevron`（斜切底板 + 双线刻度条）。
  - 不要自行编造 `header.brand` / `header.titleEn` / 单位抬头；需求原文没有的机构名、英文名一律不写。
  - 没有 `nav:"center"` 主页面轴时，无 `nav` 的筛选轴自动成为主 tab 组参与排布：左标题优先右置，居中标题空间足够时 `split` 到标题两侧，放不下才降级 `below-title`。
  - 一颗主 tab 之外的次要筛选自动折叠为「筛选」下拉（`overflow:"none"` 时才保留原样并告警），避免头部出现多行按钮或铺满一排 tab；单轴选项超过 `max` 默认折叠为「更多」。
  - 头部高 74px，标题与单行页签在头部内垂直居中；内容区顶部固定从 y=94 开始，`below-title` 时为 y=120，不再额外留空白首行。
  - 地图下钻的「返回全国/返回上级」按钮位于右上 HUD（`#state-back`，高 30px、可点击区域完整），不会被标题或页签遮挡。
- KPI 行收紧：`col` 下直接由纯数字 `kpi` 组成的 `row` 自动限制高度（无 sparkline 118px / 带 sparkline 140px / `odometer` 132px），剩余高度按权重分给同级其他行，避免指标卡内部大片留白；`ring` / `cylinder` / `compare` 等特殊变体或混入其他组件的行不受限制。
- 视觉体系（v7）：有标题面板自动推断图标（显式 `icon` 覆盖）；最大面板自动 spotlight，小面板自动 quiet；图表视觉、字体配对（serif 数字）、主题材质（`data-material` + 离线颗粒层）与交互状态（focus-visible / hover / 状态切换淡入）全部由渲染器生成，spec 无需额外配置。
- 省域下钻：地图同时写 `scope:"province"`/`province` 与 `drill` 时，初始状态也按省图渲染，内联模式自动包含省界；词云/文本/insight 会自动做碰撞、边界与高度适配。

### 数据版本与口径（dataStatus）

```json
{
  "dataStatus": {
    "asOf": "2026-12-02 08:15",
    "version": "estimate",
    "versionLabel": "预估口径",
    "sources": [
      { "name": "ERP", "latency": "T+1" },
      { "name": "子公司报表包", "latency": "T+1，与 ERP 1–3 天时差" }
    ]
  }
}
```

- 页脚自动出现「数据截至 … · 预估口径」胶囊；来源写入 `title`。
- 版本切换继续用 `state` 轴：轴选项/场景可以覆盖 `dataStatus`，同时用 `datasets` 覆盖结账版数据，避免两版混算。
- `asOf` 是数据截止时间，不会覆盖浏览器实时时钟；两者同时显示。

### 筛选条简写（filters）

只按数据字段筛选取值时，不必手写整套 `state.axes`：

```json
{
  "filters": [
    { "id": "district", "label": "区县", "source": "records", "field": "district",
      "targets": ["map-main", "rank-district", "table-alerts"],
      "drill": true, "click": false }
  ]
}
```

- 选项从 `datasets[source]`（默认 `records`）的 `field` 去重生成，第一项是「全部」，值取 `allKey`（默认 `all`）。
- 当前状态不是 all 时，渲染前会按 `field` 过滤 datasets/records；`derive` 自动基于过滤后的 records 重算。
- `targets` 内的 `map` / `rank` / `list` 自动写 `drill`，`table` 自动写 `rowDrill`；`click: true` 时 `chart` 自动写 `stateAxis`。
- 地图下钻时地图绑定的区域数据集不会被过滤，保证底图完整；需要额外排除的数据集写 `except: ["datasetName"]`。
- 仍可用 `derive.filter` 的 `{轴名}` 做更细的二次过滤；两者可以叠加。

## 中英双语（i18n）

- 顶层 `i18n` 开启内容层：`"i18n": true`（默认 `zh` / `en`，默认语言 `zh`），或对象 `{ "locales": ["zh","en"], "default": "zh", "labels": { "zh": "中文", "en": "EN" }, "axis": "locale", "axisLabel": "语言" }`。
- 任意文本字段可写 LText 对象 `{ "zh": "...", "en": "..." }`：标题、副标题、HUD、页脚、面板 title、KPI/指标标签与单位、图表 categories/series name/items、表格 columns/rows、列表/排行/状态/进度条目、地图 regions/points/tooltip、state 选项覆盖内容等。
- 多语言（`locales.length > 1`）时自动追加隐藏的 `locale` 状态轴并复用状态矩阵：组件 HTML、图表 option、标题/页脚、`<html lang>` 随语言切换；顶栏右上角自动生成语言切换按钮（`i18n-switch`），URL hash 带 `locale=en` 可深链；切换不触发整屏晃动动画。
- 未配置 `i18n` 时不影响既有产物；只写单一语言时按 `default` 静态解析 LText。`state.axes.*.options[].label` 也可写 LText（状态控件标签按默认语言解析）。

## 实时数据（live）

默认产物是**生成时快照**：构建期取数、固化进单文件 HTML，`connect-src 'none'`，打开后不再联网。需要页面持续跟随接口变化时，用同源实时网关，不要往产物里写 `fetch`：

```bash
screen-gen serve screen.json --out dist --live \
  --source https://api.example.com/dashboard/snapshot --interval 60 --port 8080
```

输入是 brief 时加 `--brief`，网关会在每次取数前重新编译契约；改 `brief.json` 会自动重建：

```bash
screen-gen serve brief.json --out dist --live --brief \
  --source https://api.example.com/dashboard/snapshot --interval 60
```

`--source` 可以重复：多个源并发拉取，按参数顺序合并。`datasets` 深合并、`records` 拼接、`dataStatus` 浅合并、组件补丁按 id 合并（后面的源覆盖同名字段）；任一源失败整轮失败，保留 last-good，不出现半新半旧。

```bash
screen-gen serve screen.json --out dist --live \
  --source https://api.example.com/kpi --source https://api.example.com/orders --interval 60
```

spec 里可以写好默认值，CLI 参数优先：

```json
{
  "live": {
    "mode": "gateway",
    "endpoint": "https://api.example.com/dashboard/snapshot",
    "intervalMs": 60000,
    "pollMs": 2000,
    "auth": "server",
    "fallback": "last-good"
  }
}
```

| 字段 | 说明 |
|------|------|
| `mode` | `gateway`（默认，同源网关定时重建）/ `client`（产物内拉取同源接口，v1 支持 KPI/metrics/progress/text/chart） |
| `endpoint` | 网关拉取的 URL；相对路径按 spec 所在目录解析，便于本地文件联调。CLI `--source` 优先，`--source api` 表示用这个值 |
| `intervalMs` | 取数并重建的间隔，默认 60000；CLI `--interval` 以秒为单位 |
| `pollMs` | 浏览器轮询 `/live/version` 的间隔，默认 2000 |
| `auth` | `server`（默认，网关带 `SCREEN_LIVE_TOKEN`）/ `same-origin` / `none`。网关只在 `server` 时附带 token，`same-origin` 属于 P1 客户端模式 |
| `fallback` | gateway 只支持 `last-good`（默认，失败保留上次成功快照）；`snapshot` 属于 P1 客户端模式，网关会直接拒绝 |

**数据源契约**：接口返回一个 JSON 对象，字段与 `--data` 完全一致（`datasets` / `records` / 组件 id 补丁）；额外的 `dataStatus` 会浅合并进 spec，接口没给 `asOf` 时自动用抓取时间，页脚口径胶囊随之更新。

**运行方式**：

1. 网关定时取数 → `renderScreen` 重建 → 原子替换 `<out>/index.html` 与 `<out>/screen.json`。
2. 上游响应带 `ETag` 时，下一轮自动带 `If-None-Match`；304 直接复用缓存 payload。重建结果与上一次内容哈希一致时**不升版本、不重写文件**，页脚 `asOf` 也不会因为抓取时间变化而漂移。
3. 浏览器预览页优先用 SSE `/live/events` 接收版本事件；没有 `EventSource` 时退化为轮询 `/live/version`（支持 ETag / `If-None-Match`，未变化返回 304）。版本变化就 `location.reload()`；失败时页面保留 last-good，右下角显示 stale 角标。SSE 断线由浏览器自动重连，低频轮询兜底并负责「服务不可达」提示。
4. 每次内容变化的成功快照写 `<out>/live/snapshot.json`（`version` / `asOf` / `fetchedAt` / `data`）；同时按 `--history <n>`（默认 20，0 关闭）保留最近 N 份到 `<out>/live/history/`，可回溯。
5. 运行中修改 spec（`screen.json`）会自动重新加载并立即重建，不用重启网关；spec 解析失败时继续使用旧 spec。
6. `--once` 只执行一次取数重建，适合 cron；失败退出码 1，不会覆盖已有产物。

**安全与 CSP**：

- Token 只从服务端环境变量 `SCREEN_LIVE_TOKEN` 读取，以 `Authorization: Bearer …` 转发，永不写进 HTML。
- 其他鉴权头用服务端环境变量 `SCREEN_LIVE_HEADERS`（JSON 对象），如 `{"X-Api-Key":"…"}`；仅在 `live.auth:"server"` 时发送，`auth:"none"` 时不带任何鉴权头。
- 落盘产物保持离线快照语义（`connect-src 'none'`）；只有网关返回的预览页把 CSP 改为 `connect-src 'self'`，并注入轮询脚本。
- 网关只监听 `127.0.0.1`（可用 `--host` 改），跨域请求由服务端完成，浏览器不直连业务接口。

### 客户端模式（`live.mode: "client"`）

产物内嵌初始快照，浏览器每 `pollMs` 拉一次同源接口，增量更新组件；不经过网关。收到新帧时 KPI / metrics / progress / rank 原地复用 DOM 节点（数值 460ms 补间、进度/排行条宽度过渡、轻量高亮闪烁），同结构 chart 用 `setOption` merge 原地补间，结构变化才全量替换；`?still` 或 reduced-motion 直接落终态。

```json
{
  "live": {
    "mode": "client",
    "endpoint": "/api/dashboard/live",
    "pollMs": 60000,
    "auth": "same-origin",
    "fallback": "snapshot"
  }
}
```

接口返回**已解析的组件字段**，不在浏览器端跑 derive / bind：

```json
{
  "asOf": "2026-12-08 09:30",
  "dataStatus": { "asOf": "2026-12-08 09:30", "versionLabel": "实时口径" },
  "widgets": {
    "kpi-1": { "value": 42, "delta": 3.1, "unit": "%", "title": "在线率" },
    "metrics-1": { "items": [{ "label": "今日处理", "value": 128, "unit": "单" }], "columns": 3 },
    "progress-1": { "items": [{ "name": "年度目标", "value": 86 }] },
    "text-1": { "content": "..." },
    "table-1": {
      "columns": [{ "key": "id", "label": "订单", "align": "left" }],
      "rows": [{ "id": "SO-1" }]
    }
  },
  "charts": {
    "chart-1": { "...": "完整 ECharts option" }
  }
}
```

- 支持组件：`kpi` / `metrics` / `progress` / `text` / `chart` / `rank` / `status` / `list` / `timeline` / `table`（仅 `scroll:"none"`，不支持 `rowClick` / `export` / `rowDrill` / `groupBy` / `highlight` / `sort`，分组/排序/高亮请在接口侧预计算）；其他类型（map / hero / flow / image / custom 等）会在 `check` 时直接报错，请改用 gateway。
- 支持 `state`：轮询更新当前状态可见的组件；切换 segment / drill 后会把最新 payload 重新贴到新状态 DOM，不会沿用上一状态的旧值。payload 按组件 `id` 匹配，新状态里不存在的 `id` 自动跳过。
- 轮询节奏按看板周期配置 `pollMs`：5 分钟（300000）/ 30 分钟（1800000）；同一刷新窗口内多次响应有 300ms 防抖，并用 requestId 只应用最后一次请求。
- 失败时保留 last-good（DOM 不动）并显示 stale 角标；首屏还没成功取过数时保持静默。
- `metrics` 可在 payload 里带 `columns`（1–6）；省略时按 items 数推断（>6 为 3 列，否则 2 列）。
- `auth` 只能是 `same-origin` / `none`，不内嵌 token；写成 `server` 会报错。`none` 使用 `credentials:"omit"`，不发送同源 Cookie。
- 产物 CSP 为 `connect-src 'self'`；接口必须同源（跨域请用同源代理）。
- 页面不可见时暂停轮询，回到前台立即补一次；单次请求 10s 超时，避免请求堆积。
- `deliver --check` 对 client 模式放行 `connect-src 'self'` 与同源 `fetch`，仍会拦截外链 / WebSocket / eval。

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

## spec 补丁（--patch）

`--patch patch.json` 改的是 spec 本身（结构、标题、主题、kind 等），优先级最高：
inline → bind → datasets → `--data` → `--patch`。

```json
{
  "$set":   { "title": "新标题", "widgets.kpi-1.value": 42 },
  "$unset": ["hud.left"],
  "$merge": { "layout.children": [{ "id": "kpi-1", "unit": "单" }] }
}
```

- 路径文法与 `edit` 相同：普通 JSON 路径或 `widgets.<id>.<field>`。
- `$merge` 的目标必须是数组；每项带字符串 `id`，同 id 合并字段，新 id 追加。
- 补丁应用后会重新校验；有 error 默认拒绝渲染（`--force` 可跳过）。

## 输出与命令

```bash
# 原始数据 → records JSON（CSV / TSV / JSON / JSONL / Markdown / 问答文本 / xlsx）
node scripts/data.mjs raw.csv --out data.json

# 组件字段速查（来自 schema + 注册表，不读源码）
node scripts/describe.mjs [type] [--json] [--out catalog.json]

# 生成 DSL 规范文档 / 规范化 / 规则码检查
node scripts/docs.mjs [--out docs/dsl.md]
node scripts/fmt.mjs screen.json [--check]
node scripts/lint.mjs screen.json [--json]

# 二次修改 / 比较 / spec 补丁
node scripts/edit.mjs screen.json --set widgets.kpi-1.value=42 [--unset hud.left] [--dry-run]
node scripts/diff.mjs old.json new.json [--json]
node scripts/render.mjs screen.json --out dist --patch patch.json

# 校验（0 = 通过，1 = 有错误）
node scripts/check.mjs screen.json [--data data.json] [--patch patch.json]

# 交付前一次跑完：校验 + 审计 + 渲染（可选截图）
node scripts/verify.mjs screen.json --data data.json --out dist [--screenshot]

# 交付打包：verify + manifest/audit/README（可选 gzip / 分页 / zip）
node scripts/deliver.mjs screen.json --data data.json --out dist [--gzip] [--pages] [--zip] [--check]
node scripts/deliver.mjs --check --out dist      # 复核交付包

# 开发循环：watch + serve
node scripts/dev.mjs screen.json --out dist [--port 8080]

# 渲染 HTML（默认离线内联 ECharts + 中国地图）
node scripts/render.mjs screen.json --out dist [--timing --json]
node scripts/render.mjs screen.json --out dist --watch          # 监听变更加量重渲染
node scripts/render.mjs screen.json --out dist --no-cache       # 关闭 .screen-cache

# 额外产出 Vue SFC（需要项目自己安装 echarts）
node scripts/render.mjs screen.json --out dist --vue

# 数据覆盖
node scripts/render.mjs screen.json --out dist --data data.json

# 多个大屏共用一套资源（HTML 只保留结构，约 40 KB）
node scripts/render.mjs screen.json --out dist --name alarm.html --assets shared

# 本地预览
node scripts/serve.mjs dist --port 8080

# 同源实时网关：定时取数 → 重建 → 页面自动刷新
node scripts/serve.mjs screen.json --out dist --live --source https://api.example.com/snapshot --interval 60
node scripts/live.mjs screen.json --out dist --source data.json --once   # 只重建一次（cron）
```

`--name` 只接受 `--out` 内的相对路径（可以带子目录，如 `screens/alarm.html`）；绝对路径或含 `..` 的写法直接退出码 2，避免写到输出目录之外。`--vue` 产物自包含，和 `--assets shared` 同时出现时自动回退为内联资源。

输出目录包含：

| 文件 | 说明 |
|------|------|
| `index.html` | 双击即可运行，离线可用 |
| `screen.json` | 合并演示数据后的最终 spec |
| `Screen.vue` | 仅 `--vue` 时产出 |
| `china.json` / `provinces/<adcode>.json` | 仅 `--vue` 且包含地图时产出（只含 spec 引用到的省） |
| `assets/echarts.min.js` | 仅 `--assets shared` 且包含图表时产出 |
| `assets/china.js` | 仅 `--assets shared` 且包含地图时产出 |
| `assets/province-<adcode>.js` | 仅 `--assets shared` 且用到省内地市边界时产出，运行时按需懒加载 |

页面支持双击进入全屏。

### 交付门禁与目标（deliver v8）

- `--gate`：统一质量门禁（校验 + 截图 + 视觉探针 P0 + 正向视觉评价 + 可选基线/需求/审计/契约），产出 `summary.json` 与 `delivery-report.html`（CSP 离线可读），失败退出码 1。
- `--target single | shared | pages | embed`：single 单文件；shared 公共资源；pages 导出 state 分页；embed 隐藏头部/页脚/侧栏外壳并开启交互运行时。
- `--baseline <dir>`：对比基线 `screen.png`（或 `<breakpoint>.png`）差异；`--breakpoints 320,768,1920` 生成多断点截图并逐断点对比。
- `--diff <prev-dist>`：对比上次交付 manifest 的文件增删改与需求/视觉摘要。
- `--data-contract <contract.json>`：数据契约校验（同 `data contract` / `check --data-contract`），错误阻断交付。
- `manifest.json` 每个产物带 `role`（page/spec/audit/screenshot/report/font/media/vendor…）与 sha256；字体授权从 `fonts[]` 汇总。

`--patch` 除 `$set` / `$unset` / `$merge` 外支持 `$copy`（复制路径）、`$move`（移动路径）、`$insert`（数组追加或按下标插入）、`$remove`（删除路径）；`edit` 支持意图级 `--op`（restyle/relayout/set-copy/rebind/add-widget/replace-widget/remove-widget/toggle-interaction/brand）、`--plan/--explain`、`--suggest`、`--list-snippets`、`--history/--undo/--redo`（历史保存在 `<spec>.edit-history.json`）。
