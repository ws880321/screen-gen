# screen-gen DSL

> 由 `screen-gen docs` 从 schema 与组件注册表生成，请勿手改。
> DSL 版本：`1.0` · schema sha256：`5fe3c2eb275bfdbe781dd1fb9264629c4700695009d44a2e71684c302bf94648`

一份大屏就是一个 `screen.json`。字段名严格校验：未知字段、错误的类型字段、旧写法都会直接报错（规则码见文末）。

## 最小示例

```json
{
  "version": "1.0",
  "title": "示例",
  "theme": "deep-space",
  "layout": {
    "type": "row",
    "children": [
      { "type": "kpi", "id": "kpi-1", "title": "指标", "value": 128, "unit": "项" },
      { "type": "chart", "id": "chart-1", "title": "趋势", "kind": "line", "categories": ["1月", "2月"], "series": [{ "name": "数值", "data": [1, 2] }] }
    ]
  }
}
```

## 顶层字段

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `version` | 是 | `"1.0"` | DSL 版本，当前为字符串 "1.0" |
| `title` | 是 | `string` | 大屏标题 |
| `subtitle` | 否 | `string` | 副标题，通常是英文 |
| `titleStyle` | 否 | `tick` / `underline` / `capsule` / `banner-wing` / `bevel-ribbon` / `line-glow` / `metal` / `light-clean` / `twin-overlay` / `wing` / `hud-frame` / `chevron` | 面板标题形态 tick/underline/capsule；也可写标题栏风格包 banner-wing / bevel-ribbon / line-glow / metal / light-clean / twin-overlay / wing / hud-frame / chevron（等价 header.style） |
| `density` | 否 | `comfortable` / `compact` | 整屏密度：compact 收紧标题栏、内边距与指标格间距 |
| `interaction` | 否 | `object` | 声明式交互（v8）：筛选条 / 点击联动 / 多级下钻路径 / 深链与展示模式 |
| `brandKit` | 否 | `object` | 品牌套件（v8）：品牌色/名称/Logo/字体映射到主题与头部，只填显式字段的空缺 |
| `fonts` | 否 | array<`object`> | 可选自定义字体子集：离线内联 @font-face（本地文件或 data URI），license 记录授权用于产物 meta 溯源 |
| `decor` | 否 | `auto` / `none` / `grid` / `star` / `radar` / `mechanical` / `hex-grid` / `bezel` | 舞台装饰：auto 跟随主题（默认）/ none 关闭 / grid 网格 / hex-grid 六边形网格 / star 星点 / radar 中央雷达环 / mechanical 机械边框 / bezel 驾驶舱外框 |
| `theme` | 否 | `theme` |  |
| `fx` | 否 | `off` / `calm` / `standard` / `intense` | 效果档位：off 全关 / calm 克制 / standard 标准 / intense 强烈。省略时深色主题 intense、浅色 calm |
| `themePanel` | 否 | `object` | 快捷键呼出的主题/风格面板：面板按钮切换 state 轴上的预生成皮肤状态 |
| `size` | 否 | `object` | 旧字段，等价于 stage.output 但保留兼容；建议使用 stage |
| `hud` | 否 | `hud` |  |
| `header` | 否 | `object` | 顶部标题区布局 |
| `footer` | 否 | `string` | 左下角说明 |
| `footerRight` | 否 | `string` | 右下角说明 |
| `motion` | 否 | `object` | 动效开关；countUp 同时作用于静态产物，其余字段只在 render --motion 的动画版里生效 |
| `datasets` | 否 | `object` | 具名数据集，组件用 bind 按路径引用 |
| `derive` | 否 | `object` | 从 records 或其他数据集计算派生数据集（分组汇总、比率、取列） |
| `state` | 否 | `object` | 交互状态矩阵：构建期预计算所有轴组合，运行时切换 |
| `audit` | 否 | `object` |  |
| `layout` | 否 | `layoutNode` \| `"auto"` | 显式布局树；写 "auto" 或省略时由顶层 widgets 驱动自动选型 |
| `widgets` | 否 | array<`widget`> | 自动布局的组件池：配合 "layout": "auto"（或省略 layout），由选型引擎生成布局树 |
| `stage` | 否 | `object` | 原生分辨率与设计基准：output 决定清晰度，design 决定信息容量 |
| `layouts` | 否 | `object` | 按 stage.profile 选择的备选布局树，用于异形屏/多宽高比 |
| `dataStatus` | 否 | `object` | 数据版本/截至时间/来源元数据；自动渲染为页脚状态胶囊，可由 state 覆盖 |
| `live` | 否 | `object` | 实时数据配置：screen-gen serve --live 读取；产物本身仍是离线快照，仅 live 预览页放开 connect-src 'self' |
| `mode` | 否 | `contract` / `guided` / `free` | 工作模式：contract 固定槽位/模板；guided 自定义槽位；free 直接 screen.json |
| `filters` | 否 | array<`object`> | state.axes 简写：从 datasets/records 字段自动生成 segment 选项；derive.filter 用 {轴名} 消费 |
| `shell` | 否 | `object` | 多页 Shell：固定左侧页面导航与底部信息栏；页面内容仍由 state.axes.page 切换 |
| `breadcrumb` | 否 | `string` \| array<`string`> | 页面面包屑/上下文小字；可在 state.axes.page 选项里按页面覆盖 |
| `stylePack` | 否 | `hologram-command` / `orbit-core` / `industrial-twin` / `city-one-map` / `launch-stage` / `editorial-paper` / `gov-blue` / `mech-tech-blue` / `stage-violet-gold` / `biz-amber-gold` / `eco-scene-teal` / `hud-cyan-linear` / `twin-indigo` / `twin-teal-violet` / `light-bi-clean` / `navy-cyan-grid` / `editorial-ink` / `swiss-grid` / `ink-wash` / `dark-luxury` / `blueprint` | 风格包：一次选择主题/材质/标题栏/装饰/动效档位（映射现有字段，显式字段优先） |
| `scene` | 否 | `city-command-hero` / `regional-command` / `executive-bento` / `editorial-report` / `digital-twin-stage` / `globe-stage` / `image-stage` / `launch-reveal` / `chart-briefing` | 场景包：按业务场景优先选择自动布局配方与头部对齐方式 |
| `director` | 否 | `object` | 导演/巡演配置：按 state 轴或 beats 编排演示节奏；?tour / --reel 触发，?still 与 reduced-motion 下关闭 |
| `immersion` | 否 | `2d` / `2.5d` / `3d` | 主视觉/地图沉浸度旋钮：2d 平面 / 2.5d 伪三维挤出 / 3d three 引擎（只补地图默认值，显式字段优先） |
| `i18n` | 否 | `boolean` \| `object` | 中英双语内容层：可在任意文本字段写 { zh, en }，多语言时自动生成语言切换按钮与隐藏 locale 状态轴 |
| `atmosphere` | 否 | `object` | 可选舞台氛围层（纯 CSS 程序化光场/暗角/网格，仅使用该字段时注入 CSS） |

布局在 `layout` 里递归描述；也可以把组件平铺到顶层 `widgets` 并写 `"layout": "auto"`。

## 布局容器

### row / col

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `row` / `col` |  |
| `gap` | 否 | `number` | 子项间距，默认 14 |
| `weight` | 否 | `number` | 父容器内的比例权重 |
| `id` | 否 | `string` |  |
| `children` | 是 | `children` |  |
| `rect` | 否 | `stageRect` | stage 浮层中容器的屏幕坐标；只在 stage.overlay 使用 |

### grid

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `grid` |  |
| `gap` | 否 | `number` | 子项间距，默认 14 |
| `weight` | 否 | `number` | 父容器内的比例权重 |
| `id` | 否 | `string` | grid 中用于 areas 定位 |
| `columns` | 否 | `trackList` |  |
| `rows` | 否 | `trackList` |  |
| `areas` | 否 | array<array<`string`> \| `string`> | 命名区域矩阵；同名单元格合并，. 表示空格 |
| `children` | 是 | `children` |  |
| `rect` | 否 | `stageRect` | stage 浮层中容器的屏幕坐标；只在 stage.overlay 使用 |

### orbit

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `orbit` |  |
| `gap` | 否 | `number` | 子项间距，默认 14 |
| `weight` | 否 | `number` | 父容器内的比例权重 |
| `id` | 否 | `string` |  |
| `startAngle` | 否 | `number` | 首个环绕项的角度（度），默认 -90（正上方） |
| `center` | 是 | `layoutNode` | 中心组件：占短边约 44% 的方形区域 |
| `ring` | 是 | array<`layoutNode`> | 环绕项：按角度均分在中心四周；空间不足时自动退化为栅格 |
| `rect` | 否 | `stageRect` | stage 浮层中容器的屏幕坐标；只在 stage.overlay 使用 |

`layout` 节点也可以是组件本身；容器通过 `children` / `center` + `ring` 嵌套。

## 组件公共字段

所有组件类型都接受以下字段：

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 否 | `kpi` / `chart` / `map` / `rank` / `table` / `metrics` / `progress` / `timeline` / `status` / `list` / `flow` / `scene` / `figure` / `hero` / `text` / `custom` / `image` / `globe` / `media` / `dock` / `selector` / `ticker` / `profile` / `insight` / `art` / `calendar` / `gantt` |  |
| `id` | 否 | `string` | 全屏唯一，--data 靠它定位 |
| `title` | 否 | `string` |  |
| `titleBar` | 否 | `boolean` | 是否显示面板标题栏。globe 与 bleed 底图默认不显示（标题仍用于 aria-label），写 true 可恢复 |
| `frame` | 否 | `glass` / `technical` / `minimal` / `hud` | 面板边框语言：glass 玻璃、technical 细双线切角、minimal 单线极简、hud 双线切角角标 |
| `decor` | 否 | `default` / `wing-frame` | 面板装饰：wing-frame 切角包边 + 侧向光带 + 底部收边（替代通用圆角玻璃） |
| `emptyText` | 否 | `string` | 无数据时显示的主文案，默认“暂无数据” |
| `emptyHint` | 否 | `string` | 无数据时的补充说明；单值 null 时也会作为 -- 下方的解释 |
| `emptyTone` | 否 | `ok` / `warn` / `bad` / `info` | 空态语义色：无预警用 ok，无滞后用 ok，接口异常用 warn/bad |
| `icon` | 否 | `home` / `chart` / `alert` / `cube` / `leaf` / `factory` / `shield` / `users` / `box` / `gear` / `map` / `globe` / `data` / `bolt` / `paw` / `knife` / `truck` / `finance` / `park` / `travel` / `building` / `tag` / `search` / `drop` / `wave` / `pipe` / `reservoir` / `pump` / `valve` / `leak` / `quality` / `road` / `tunnel` / `signal` / `ship` / `plane` / `parking` / `toll` / `camera` / `fire` / `access` / `patrol` / `cyber` / `solar` / `wind` / `battery` / `plug` / `oil` / `gas` / `meter` / `server` / `database` / `cpu` / `network` / `clock` / `target` / `gauge` / `router` / `terminal` / `sensor` / `check` / `close` / `info` / `warn` / `bell` / `lock` / `sun` / `cloud` / `rain` / `snow` / `fog` / `thunder` / `hospital` / `heart` / `pill` / `ambulance` / `flask` / `lamp` | 标题前的图标铭牌（可选，支持行业图标包） |
| `trend` | 否 | `trend` |  |
| `chip` | 否 | `string` | 标题栏右侧状态胶囊文案，如“实时”“异常” |
| `chipTone` | 否 | `accent` / `ok` / `warn` / `bad` | 状态胶囊语义色，默认 accent |
| `weight` | 否 | `number` |  |
| `bare` | 否 | `boolean` | 去掉面板外框 |
| `chrome` | 否 | `boolean` | false 时保留面板底色与标题，去掉描边流光/扫光/角标等装饰 |
| `hidden` | 否 | `boolean` | 在当前状态隐藏（状态覆盖里可切换） |
| `density` | 否 | `comfortable` / `compact` | 组件级密度；省略时跟随整屏 density |
| `rect` | 否 | `stageRect` | stage 浮层坐标：px 数字或百分比字符串 |
| `panel` | 否 | `solid` / `translucent` / `none` | stage 浮层底板：实底 / 半透明 / 无 |
| `bleed` | 否 | `boolean` | 底图组件铺满内容区，去掉面板内边距与边框 |
| `bind` | 否 | `string` \| `object` | 引用 datasets 中的数据 |
| `rowDrill` | 否 | `string` \| `object` | 行点击下钻：axis 写 state.axes 中的 drill 轴，field 写取值字段（默认 name） |
| `slot` | 否 | `string` | 契约模式槽位，如 kpi / main.left / main.right / bottom |
| `panelTabs` | 否 | `panelTabList` |  |
| `panelControl` | 否 | `panelControl` |  |
| `titleEn` | 否 | `string` | 面板标题右侧英文小字 |
| `titleActions` | 否 | array<`object`> | 面板标题右侧动作位；可绑定状态轴 |
| `iconVariant` | 否 | `linear` / `duotone` | 图标形态：linear 线性（默认）/ duotone 双色 |
| `badge` | 否 | `string` | 标题旁视觉原子徽章文案 |
| `badgeTone` | 否 | `accent` / `ok` / `warn` / `bad` / `info` | 徽章语义色，默认 accent |
| `surface` | 否 | `none` / `flat` / `edge` / `floating` | 非卡片表面：none 透明直出 / flat 纯色细边卡片 / edge 左侧强调线透明浮层 / floating 悬浮毛玻璃浮层（配合 layers 自由构图使用） |
| `z` | 否 | `number` | 叠放层级（z-index）；在 layers / stage 重叠布局中使用，数值越大越靠上 |
| `priority` | 否 | `integer` | 布局优先级 1–9（默认 5）：自动拟合遇到内容放不下时，高优先级组件获得更大权重 |

## 组件类型

### kpi

> 需要数据 · 最小尺寸 150×100

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"kpi"` |  |
| `value` | 否 | number \| string \| null | null 渲染为 --，并用 emptyHint/emptyText 说明 |
| `countUp` | 否 | `boolean` | KPI 数字滚动，默认开启 |
| `unit` | 否 | `string` |  |
| `delta` | 否 | `number` |  |
| `deltaUnit` | 否 | `string` |  |
| `deltaLabel` | 否 | `string` |  |
| `deltaGood` | 否 | `boolean` |  |
| `deltaTone` | 否 | `good` / `bad` / `neutral` |  |
| `tone` | 否 | `danger` / `warning` / `success` |  |
| `spark` | 否 | array<`number`> |  |
| `hint` | 否 | `string` |  |
| `color` | 否 | `string` |  |
| `variant` | 否 | `number` / `ring` / `plate` / `odometer` / `compare` / `hex` / `cylinder` | 数字指标形态：number 默认 / ring 环形 / plate 异形底板 / odometer 分格数字 / compare 目标对比 / cylinder 液位圆柱 |
| `layout` | 否 | `default` / `ticker` | ticker 去掉卡片底板，作为中央翻牌/大数字使用 |
| `max` | 否 | `number` | ring / cylinder 变体的最大值，默认 100 |
| `target` | 否 | `number` | compare 变体的目标值 |
| `linkGroup` | 否 | `string` | KPI 与图表/指标共用联动组；KPI 入场时同组面板轻亮一次 |

### chart

> 需要标题 · 需要数据 · 最小尺寸 240×150

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"chart"` |  |
| `kind` | 否 | `auto` / `line` / `area` / `bar` / `bar3d` / `horizontalBar` / `stackedBar` / `stackedHorizontalBar` / `mirrorBar` / `waterfall` / `pie` / `donut` / `radar` / `gauge` / `ring` / `scatter` / `funnel` / `heatmap` / `sankey` / `combo` / `tree` / `sunburst` / `themeRiver` / `candlestick` / `graph` / `bullet` / `treemap` / `wordcloud` / `ringGroup` / `cylinderGroup` / `boxplot` |  |
| `labelMode` | 否 | `inside` / `callout` / `outside` | 饼/环图 callout 外置引线标签；漏斗图 outside 外置标签 |
| `legend` | 否 | `boolean` |  |
| `bubble` | 否 | `boolean` | 词云气泡模式：每个词后面叠一个半透明圆，适合文旅标签云 |
| `value` | 否 | number \| string | gauge / ring 的单值 |
| `unit` | 否 | `string` | gauge / ring / sankey 单位 |
| `color` | 否 | `string` | gauge / ring 主色 |
| `categories` | 否 | array<string \| number> |  |
| `yCategories` | 否 | array<string \| number> | heatmap 纵轴类目（区县/对象），series.data 用 [xIndex, yIndex, value] |
| `series` | 否 | array<`series`> |  |
| `axisName` | 否 | array<`string`> | combo 图的轴标题：[左轴, 右轴] |
| `items` | 否 | array<`item`> |  |
| `nodes` | 否 | array<`object`> | sankey 节点；value 省略时按入边求和 |
| `links` | 否 | array<`object`> | sankey 连线 source → target；value 为流量 |
| `total` | 否 | `number` | 分项合计的期望值，仅供 audit 核对 |
| `indicators` | 否 | array<`object`> |  |
| `smooth` | 否 | `boolean` |  |
| `max` | 否 | `number` |  |
| `min` | 否 | `number` |  |
| `xName` | 否 | `string` |  |
| `yName` | 否 | `string` |  |
| `half` | 否 | `boolean` | gauge 画半圆（180°→0°），矮面板更透气 |
| `percent` | 否 | `boolean` | stackedHorizontalBar 按类目归一化到 100% |
| `stateAxis` | 否 | `string` | chart 专用：点击类目时写入的 control:"chart" 状态轴名 |
| `markPoint` | 否 | `object` \| array<`object`> | ECharts markPoint 配置；数组项可写 { series, data } 指定系列 |
| `markLine` | 否 | `object` \| array<`object`> | ECharts markLine 配置；数组项可写 { series, data } 指定系列 |
| `selectedYear` | 否 | string \| number | 在 combo/line/bar 上标出该 x 类目的竖线（通常由 state option 覆盖） |
| `yMin` | 否 | `number` | 左轴最小值 |
| `yMax` | 否 | `number` | 左轴最大值 |
| `y2Min` | 否 | `number` | 右轴最小值 |
| `y2Max` | 否 | `number` | 右轴最大值 |
| `linkGroup` | 否 | `string` | 与同组 metrics 做悬停联动 |
| `hierarchy` | 否 | array<`hierarchyNode`> | tree / sunburst 的层级数据：{ name, value?, color?, children?[] } |
| `targets` | 否 | array<`number`> | bullet 图每个类目的目标值，按 categories 顺序 |
| `tabs` | 否 | `panelTabList` |  |
| `autoAnnotate` | 否 | `boolean` | 大面板单序列趋势图自动补峰值/谷值标注；显式 annotations 或 false 时关闭 |
| `annotations` | 否 | array<`object`> | 数据叙事标注：自动峰值/谷值、目标线、阈值线、异常点 |
| `localState` | 否 | `object` | 面板级局部状态：在单个面板内切换视图（不参与全局 state 笛卡尔积）；支持页签切换与图表类目点击下钻 |

#### chart.nodes

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `name` | 否 | `string` |  |
| `value` | 否 | number \| string |  |
| `color` | 否 | `string` |  |

#### chart.links

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `source` | 否 | `string` |  |
| `target` | 否 | `string` |  |
| `value` | 否 | `number` |  |

#### chart.indicators

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `name` | 否 | `string` |  |
| `max` | 否 | `number` |  |

#### chart.annotations

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 否 | `peak` / `valley` / `target` / `threshold` / `anomaly` |  |
| `series` | 否 | `integer` | 标注作用在第几个系列，默认 0 |
| `value` | 否 | `number` | target/threshold 的数值，或 anomaly 的阈值 |
| `xAxis` | 否 | string \| number | target/threshold 标在 x 轴（竖线）而不是 y 轴 |
| `label` | 否 | `string` |  |
| `tone` | 否 | `accent` / `ok` / `warn` / `bad` / `info` |  |
| `color` | 否 | `string` |  |
| `direction` | 否 | `above` / `below` | anomaly 判定方向，默认 above |

#### chart.localState

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `default` | 否 | `string` | 默认视图 option value，默认使用第一个 option |
| `backLabel` | 否 | `string` | 非默认视图返回按钮文案，默认「返回」 |
| `tabs` | 否 | `boolean` | 是否显示视图切换按钮，默认 true；false 时仅靠图表类目触发与返回按钮 |
| `options` | 否 | array<`object`> |  |

#### chart.localState.options

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `value` | 否 | `string` |  |
| `label` | 否 | `string` |  |
| `triggers` | 否 | `object` | 图表类目名 → 目标 option value 的点击下钻映射 |
| `widget` | 否 | `object` | 该视图覆盖的 chart 字段（kind/title/categories/series/items/unit/max/legend 等） |

### map

> 需要标题 · 需要数据 · 最小尺寸 380×280

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"map"` |  |
| `drill` | 否 | `string` | 点击地图省份时写入的状态轴名 |
| `scope` | 否 | `auto` / `china` / `province` | 地图底图范围：auto 按数据自动判断（默认），china 全国，province 省图 |
| `geo` | 否 | `string` | assets/geo/<geo>.json 中的自定义 GeoJSON 名称（如 hangzhou），优先于 scope |
| `focusDrill` | 否 | `boolean` | 下钻选中区县/地市时聚焦该区域并压暗其它区域；默认 true |
| `dimOthers` | 否 | `boolean` | 聚焦时是否压暗非选中区域；默认 true |
| `legend` | 否 | `boolean` | 是否显示地图色阶图例（高/低），默认 true；全屏底图可设 false 避免与浮层遮挡 |
| `coord` | 否 | `gcj02` / `wgs84` / `bd09` | 数据坐标系；渲染前统一转成 GCJ-02（内置边界坐标系） |
| `colorBy` | 否 | `value` / `delta` | 区域着色：value 总量（默认）/ delta 同比变化（发散色阶） |
| `deltaGood` | 否 | `boolean` | colorBy=delta 时上升是否为好，默认 false（上升标红） |
| `topChange` | 否 | `integer` | 高亮变化幅度最大的前 N 个区域，默认 0 |
| `basemap` | 否 | `vector` / `none` / `tiles` | 底图：vector 内置边界（默认）/ none 只画数据点线 / tiles 本地 XYZ 瓦片（需 --assets shared，单文件降级 vector） |
| `tiles` | 否 | `string` | 本地 XYZ 瓦片目录（相对 screen.json），仅 basemap=tiles 且 --assets shared 时使用 |
| `tileZoom` | 否 | `number` | 瓦片缩放级别，默认 4 |
| `mapSkin` | 否 | `neon` / `terrain` / `glass` / `light` / `paper` / `industrial` / `hologram` / `alert` / `dots` / `sandbox` / `neon-grid` | 地图皮肤：neon/terrain/glass/light/paper/industrial/hologram/alert/dots 浅色点阵/sandbox 斜视沙盘/neon-grid 霓虹路网，省略时跟随主题 mapSkin |
| `mapHero` | 否 | `boolean` | 地图主视觉模式：去掉卡片框并按舞台主视觉渲染（配合 stage/bleed 使用） |
| `map3d` | 否 | `extrude` | 伪 3D 拉伸：多层 geo 偏移 + 阴影，纯 2D 离线实现（暂不支持 roam） |
| `engine` | 否 | `echarts` / `three` | 地图渲染引擎：echarts 默认伪 3D；three 真 3D 区县挤出（离线单文件约 +945 KB，仅支持 regions 着色） |
| `heightField` | 否 | `string` | three 引擎高度字段：按 regions[].fields（或 value）映射区县挤出高度，归一化到全局 three.height 的 0.25–1.6 倍 |
| `colorField` | 否 | `string` | three 引擎着色字段：取 regions[].fields 中的数值，缺省用 regions[].value |
| `three` | 否 | `object` | three 引擎外观与相机配置 |
| `province` | 否 | `string` | scope=province 时指定省份（如「北京」「浙江」）；auto 下用于消歧 |
| `points` | 否 | array<`mapPoint`> | 地图上的光斑点位（effectScatter）；城市只需写 {name, value}，坐标用内置表。engine=three 时渲染为 POI（three.poi 可配 plane/shape/size/label） |
| `bars` | 否 | array<`mapPoint`> | engine=three 的 3D 柱图数据（写法同 points）；柱高由 three.bar.heightField 映射 |
| `pulse` | 否 | array<`mapPoint`> | 告警热点脉冲点（effectScatter，默认主题异常色 + 更快的涟漪）；写法同 points，与 points 分系列渲染 |
| `links` | 否 | array<`link`> | 城市间流光连线，端点写城市名或 [经度, 纬度]，仅全国视图显示 |
| `source` | 否 | `object` | 把 records/datasets 的行直接映射成地图点位/热力/区域 |
| `callout` | 否 | array<`object`> | 常驻标注 + 引线：{ name, text?, lng?, lat?, dx?, dy? }；未写经纬度时按城市名解析 |
| `calloutStyle` | 否 | `text` / `card` | callout 默认样式：text 单行文字，card 多行卡片（名称/数值/状态） |
| `ring` | 否 | `boolean` \| `object` | 地图外环刻度/光带：true 或 { value, unit, label, ticks, tone, color }；纯装饰，不占安全区 |
| `heatmap` | 否 | array<`object`> | 热力图点：{ lng, lat, value }，需要地理坐标系 |
| `regions` | 否 | array<`object`> |  |
| `labels` | 否 | `boolean` |  |
| `zoom` | 否 | `number` |  |
| `roam` | 否 | `boolean` \| `move` / `scale` | 地图缩放/平移：true 全开，move 只平移，scale 只缩放 |
| `center` | 否 | array<`number`> | [经度, 纬度] 初始中心 |
| `minZoom` | 否 | `number` | 最小缩放倍数 |
| `maxZoom` | 否 | `number` | 最大缩放倍数 |
| `labelTop` | 否 | `integer` | 地图点位标注权重最高的前 N 个名称；0 = 不标，默认全国 3 / 省内全标 |
| `valueOpacity` | 否 | `boolean` \| array<`number`> | 点位与脉冲透明度按权重线性映射；true 等价 [0.35, 0.95]，也支持 [min, max]；单点 opacity 优先 |
| `pulseColor` | 否 | `string` | pulse 脉冲点默认颜色；省略用主题 bad（告警语义），活跃热点可写 accent/accent2 色值；单点 color 优先 |
| `tooltip` | 否 | `mapTooltip` |  |
| `pieces` | 否 | array<`object`> | 分段 visualMap：ECharts pieces 数组；写入后图例改为分段 |
| `metrics` | 否 | array<`object`> | 地图头部指标切换：regions[].fields 中可切换着色的字段 |
| `shadow` | 否 | `boolean` | false 时关闭地图底色/边界阴影，只保留单层地图 |
| `atmosphere` | 否 | `boolean` | 地图氛围：雷达环/扫描装饰，默认 false |
| `rail` | 否 | array<`object`> | 地图内左侧竖向分类按钮，可接状态轴 |
| `popovers` | 否 | array<`object`> | 地图浮层卡，x/y 为面板内百分比，适合设备/点位详情 |
| `pedestal` | 否 | `boolean` \| `object` | 地图基座：椭圆平台 + 多层环 + 底部倒影 |
| `linkGroup` | 否 | `string` | 联动分组：地图悬停/POI 悬停时高亮同 linkGroup 面板里的 data-link-key 条目 |
| `autoFocus` | 否 | `boolean` | 满屏/主视觉地图在数据只覆盖部分省份时自动聚焦数据范围（默认 true） |

#### map.three

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `height` | 否 | `number` | 全局挤出高度，默认 4 |
| `tilt` | 否 | `number` | 相机俯仰角，默认 52° |
| `material` | 否 | `standard` / `metal` / `chrome` / `gloss` | 材质预设，默认 metal |
| `legend` | 否 | `boolean` | 是否显示热力图例，默认 true |
| `legendTitle` | 否 | `string` | 热力图例标题 |
| `colors` | 否 | array<`string`> | 热力色带（低 → 高），缺省用内置蓝金橙色带 |
| `controls` | 否 | `both` / `rotate` / `zoom` / `none` | 轨道控制：both 旋转+缩放（默认，禁平移）/ rotate / zoom / none |
| `heightRange` | 否 | array<`number`> | heightField 的输出区间（世界单位），默认按全局 height 的 0.25–1.6 倍 |
| `effects` | 否 | `object` | three-map-3d 效果插件：contour（轮廓高亮+点阵）/ hexgrid（蜂窝背景）/ outline / mirror / aura / grid，传 false 关闭 |
| `poi` | 否 | `object` | points 的 3D 打点配置：shape / plane / size / color / label / hover，写法同 three-map-3d POI |
| `bar` | 否 | `object` | bars 的 3D 柱图配置：heightField / heightRange / shape / width / color / topColor / scale |
| `flyline` | 否 | `object` | links 的 3D 飞线配置：baseColor / headColor / baseWidth / headWidth / trailLength / duration / curvature / altitude；false 关闭 |
| `pulse` | 否 | `object` | pulse 告警点的 3D 圆环配置：shape / size / color（默认主题 bad）；false 关闭 |
| `heatmap` | 否 | `object` | heatmap 的 3D 地面热力图配置：radius / opacity / colors / resolution（effects.heatmap）；false 关闭 |
| `callout` | 否 | `object` | callout 的 3D 常驻标注配置：shape / size / color（默认主题 accent）；false 关闭 |
| `background` | 否 | `string` | 三维场景背景色；省略或 transparent 时透出面板/地图皮肤 CSS 材质层 |
| `ambientLight` | 否 | `number` | 环境光强度，默认约 1.1 |
| `directionalLight` | 否 | `number` | 主方向光强度，默认约 1.6 |
| `shadow` | 否 | `boolean` | 开启方向光阴影投射（实时阴影，性能开销较高） |
| `pixelRatio` | 否 | `number` | 渲染像素比，默认 min(devicePixelRatio, 2) |
| `maxFps` | 否 | `number` | 三维渲染帧率上限，默认 60 |
| `borderColor` | 否 | `string` | 区域边界线颜色，省略跟随 mapSkin |
| `borderOpacity` | 否 | `number` | 区域边界线透明度，默认 0.55 |
| `hoverColor` | 否 | `string` | 悬停高亮颜色，省略跟随 mapSkin |
| `overlayLabels` | 否 | `boolean` | POI/callout 标签使用 DOM 屏幕空间标注层（默认 true：始终在最上层、边缘收边不裁切、自动碰撞避让、清晰可读）；false 退回 three-map-3d 内置 3D 精灵标签 |

#### map.source

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `source` | 否 | `string` | 数据集名，默认 records；也接受 datasets.xxx |
| `dataset` | 否 | `string` | source 的别名 |
| `layer` | 否 | `points` / `heatmap` / `regions` / `pulse` | 映射到哪一层，默认 points |
| `lng` | 否 | `string` | 经度字段名 |
| `lon` | 否 | `string` | 经度字段别名 |
| `lat` | 否 | `string` | 纬度字段名 |
| `name` | 否 | `string` | 名称字段，默认 name |
| `value` | 否 | `string` | 数值字段，默认 value |
| `category` | 否 | `string` | 分类字段（仅 points/pulse） |

#### map.callout

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `name` | 否 | `string` |  |
| `text` | 否 | `string` |  |
| `value` | 否 | number \| string |  |
| `lng` | 否 | `number` |  |
| `lat` | 否 | `number` |  |
| `province` | 否 | `string` |  |
| `dx` | 否 | `number` | 标注相对锚点的像素偏移（横向） |
| `dy` | 否 | `number` | 标注相对锚点的像素偏移（纵向，负数向上） |
| `color` | 否 | `string` |  |
| `unit` | 否 | `string` |  |
| `status` | 否 | `string` |  |
| `tone` | 否 | `ok` / `warn` / `bad` / `info` |  |
| `card` | 否 | `boolean` | 该条 callout 使用卡片样式 |
| `width` | 否 | `number` |  |
| `index` | 否 | number \| string | 编号标记，显示在 callout 首行 |
| `fields` | 否 | array<`object`> | POI 卡片附加字段 |
| `pulse` | 否 | `boolean` | 该 POI 叠加告警脉冲 |

#### map.callout.fields

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `label` | 否 | `string` |  |
| `value` | 否 | string \| number |  |

#### map.ring

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `value` | 否 | number \| string |  |
| `unit` | 否 | `string` |  |
| `label` | 否 | `string` |  |
| `ticks` | 否 | `number` |  |
| `tone` | 否 | `info` / `ok` / `warn` / `bad` |  |
| `color` | 否 | `string` |  |
| `shape` | 否 | `ellipse` / `circle` | 环形状：ellipse 贴合容器（默认）/ circle 居中正圆（避免宽地图拉成椭圆） |
| `spin` | 否 | `boolean` | 刻度环缓慢旋转（默认 false；?still / fx=off / reduced-motion 停） |
| `scale` | 否 | `number` | 外环缩放百分比（40–100，默认 100）；缩小后为中间 KPI 行让位 |

#### map.heatmap

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `name` | 否 | `string` |  |
| `lng` | 否 | `number` |  |
| `lat` | 否 | `number` |  |
| `value` | 否 | `number` |  |

#### map.regions

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `name` | 否 | `string` |  |
| `value` | 否 | `number` |  |
| `delta` | 否 | `number` | 同比/环比变化值，配合 colorBy=delta 使用 |
| `color` | 否 | `string` |  |
| `fields` | 否 | `object` | 地图 Tooltip 的附加字段，由 derive tree 的 carry 带出 |

#### map.metrics

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `field` | 否 | `string` |  |
| `label` | 否 | `string` |  |
| `unit` | 否 | `string` |  |
| `pieces` | 否 | array<`object`> |  |
| `digits` | 否 | `integer` | tooltip 小数位 |

#### map.rail

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `label` | 否 | `string` |  |
| `icon` | 否 | `string` |  |
| `axis` | 否 | `string` |  |
| `value` | 否 | string \| number |  |
| `active` | 否 | `boolean` |  |

#### map.popovers

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `title` | 否 | `string` |  |
| `x` | 否 | `number` |  |
| `y` | 否 | `number` |  |
| `fields` | 否 | array<`object`> |  |

#### map.popovers.fields

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `label` | 否 | `string` |  |
| `value` | 否 | string \| number |  |

#### map.pedestal

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `rings` | 否 | `integer` |  |
| `tone` | 否 | `accent` / `ok` / `warn` / `bad` |  |
| `reflection` | 否 | `boolean` |  |
| `width` | 否 | `number` |  |

### globe

> 需要标题 · 需要数据 · 最小尺寸 300×300

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"globe"` |  |
| `beams` | 否 | `boolean` | 是否显示地球边缘放射光柱 / 轨道弧线 / POI 外圈（默认 true；false 时关闭） |
| `points` | 否 | array<`object`> | 地球点位：{name,value:[lng,lat,weight]} 或 {name,lng,lat,value} |
| `arcs` | 否 | array<`object`> | 球面飞线：{from:[lng,lat],to:[lng,lat],value?,color?} |
| `color` | 否 | `string` | 主色 |
| `color2` | 否 | `string` | 辅助色 |
| `autoRotate` | 否 | `boolean` | 是否自动旋转，默认 true |
| `hud` | 否 | array<`object`> | 球体下方 HUD 标签 |

#### globe.hud

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `label` | 否 | `string` |  |
| `value` | 否 | string \| number |  |
| `tone` | 否 | `accent` / `ok` / `warn` / `bad` |  |

### rank

> 需要标题 · 需要数据 · 最小尺寸 260×180

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"rank"` |  |
| `linkGroup` | 否 | `string` | 联动分组：与同组图表/指标悬停或点击联动（crossFilter） |
| `drill` | 否 | `string` | 点击排行项时写入的状态轴名 |
| `items` | 否 | array<`item`> |  |
| `groups` | 否 | array<`object`> | 双列/三列排行，每组独立编号，适合商品榜 + 地域榜并排 |
| `columns` | 否 | `number` | groups 的列数，默认等于组数 |
| `max` | 否 | `number` |  |
| `indexStyle` | 否 | `number` / `badge` | 序号样式：number 纯数字 / badge 前三名语义色块 |
| `variant` | 否 | `default` / `top3` | top3：三张 Top3 摘要卡，前三名语义色 |

#### rank.groups

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `title` | 否 | `string` |  |
| `items` | 否 | array<`item`> |  |

### table

> 需要标题 · 需要数据 · 最小尺寸 320×200

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"table"` |  |
| `linkGroup` | 否 | `string` | 联动分组：与同组图表/指标悬停或点击联动（crossFilter） |
| `columns` | 否 | `tableColumns` |  |
| `rows` | 否 | array<`object`> |  |
| `scroll` | 否 | `marquee` / `paged` / `none` / `auto` | 表格滚动方式：marquee 连续滚动 / paged 翻页 / none 只显示前 N 条 |
| `pageSize` | 否 | `integer` | 每页/当前可见行数 |
| `captionStat` | 否 | `object` | 表格头部大数（如「配送单数 19628 单」） |
| `tone` | 否 | `default` / `risk` | risk 给表格行加告警色左边线 |
| `groupBy` | 否 | `string` | 按字段分组，插入组标题行 |
| `export` | 否 | `boolean` \| `string` |  |
| `rowClick` | 否 | `boolean` \| `object` | 点击表格行打开只读详情抽屉；对象可自定义标题/副标题/说明 |
| `sort` | 否 | `sortSpec` |  |
| `highlight` | 否 | `highlightRule` \| array<`highlightRule`> |  |
| `rowHeight` | 否 | `number` | 表格行高（px），默认 30；窄面板可调到 26–28 放下更多行 |
| `sortable` | 否 | `boolean` | 表头点击本地排序；仅 scroll:"none" 支持 |
| `selected` | 否 | string \| number | 高亮行：与 selectedField 匹配的行加 is-selected（不覆盖 highlight 语义色） |
| `selectedField` | 否 | `string` | 高亮行匹配字段，默认 year |
| `paired` | 否 | `boolean` | 成对列视觉分组：相邻两列同底色/分隔线，适合供给-需求、本期-同期 |

#### table.captionStat

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `label` | 否 | `string` |  |
| `value` | 否 | string \| number |  |
| `unit` | 否 | `string` |  |

#### table.rowClick

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `title` | 否 | `string` |  |
| `subtitle` | 否 | `string` |  |
| `note` | 否 | `string` |  |

### metrics

> 需要标题 · 需要数据 · 最小尺寸 240×120

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"metrics"` |  |
| `items` | 否 | array<`metricItem`> |  |
| `columns` | 否 | `number` | 列数；2 列适合 2×3，3 列适合 3×2 |
| `variant` | 否 | `default` / `icon` / `hex` | default / icon 每格圆形图标 / hex 六边形指标格 |
| `layout` | 否 | `default` / `strip` | strip：去掉卡片底板，按条目数铺成一行裸指标条 |
| `icon` | 否 | `string` | variant:icon 时的默认图标名 |
| `linkGroup` | 否 | `string` | 与同组 chart 做悬停联动 |

### profile

> 需要标题 · 需要数据 · 最小尺寸 320×220

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"profile"` |  |
| `variant` | 否 | `waterLevel` / `pipe` / `supplyDemand` | waterLevel 水位剖面 / pipe 管道纵断面 / supplyDemand 供需流向 |
| `water` | 否 | `object` | 水位剖面数据 |
| `points` | 否 | array<`object`> | 管道纵断面：距离 / 高程 / 设施名 |
| `flow` | 否 | number \| string |  |
| `pressure` | 否 | number \| string |  |
| `sources` | 否 | array<`object`> |  |
| `plants` | 否 | array<`object`> |  |
| `users` | 否 | array<`object`> |  |

#### profile.water

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `normal` | 否 | `number` |  |
| `flood` | 否 | `number` |  |
| `dead` | 否 | `number` |  |
| `current` | 否 | `number` |  |
| `unit` | 否 | `string` |  |
| `capacity` | 否 | number \| string |  |
| `capacityUnit` | 否 | `string` |  |
| `min` | 否 | `number` |  |
| `max` | 否 | `number` |  |

#### profile.points

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `distance` | 否 | `number` |  |
| `elevation` | 否 | `number` |  |
| `name` | 否 | `string` |  |
| `value` | 否 | number \| string |  |
| `unit` | 否 | `string` |  |

#### profile.sources

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `name` | 否 | `string` |  |
| `value` | 否 | number \| string |  |
| `unit` | 否 | `string` |  |

#### profile.plants

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `name` | 否 | `string` |  |
| `value` | 否 | number \| string |  |
| `unit` | 否 | `string` |  |

#### profile.users

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `name` | 否 | `string` |  |
| `value` | 否 | number \| string |  |
| `unit` | 否 | `string` |  |

### progress

> 需要标题 · 需要数据 · 最小尺寸 240×150

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"progress"` |  |
| `items` | 否 | array<`item`> |  |
| `showPercent` | 否 | `boolean` | 进度条右侧显示百分比 |

### timeline

> 需要标题 · 需要数据 · 最小尺寸 240×170

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"timeline"` |  |
| `items` | 否 | array<`item`> |  |

### ticker

> 需要数据 · 最小尺寸 320×60

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"ticker"` |  |
| `items` | 否 | array<`object`> |  |
| `max` | 否 | `number` |  |
| `speed` | 否 | `number` |  |

#### ticker.items

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `time` | 否 | `string` |  |
| `text` | 否 | `string` |  |
| `tone` | 否 | `accent` / `ok` / `warn` / `bad` / `info` |  |

### status

> 需要标题 · 需要数据 · 最小尺寸 240×150

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"status"` |  |
| `linkGroup` | 否 | `string` | 联动分组：与同组图表/指标悬停或点击联动（crossFilter） |
| `items` | 否 | array<`item`> |  |
| `columns` | 否 | `number` |  |

### list

> 需要标题 · 需要数据 · 最小尺寸 280×170

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"list"` |  |
| `linkGroup` | 否 | `string` | 联动分组：与同组图表/指标悬停或点击联动（crossFilter） |
| `items` | 否 | array<`item`> |  |

### flow

> 需要标题 · 需要数据 · 最小尺寸 300×120

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"flow"` |  |
| `items` | 否 | array<`item`> |  |
| `direction` | 否 | `horizontal` / `vertical` | flow 流程方向，默认横向 |

### gantt

> 需要标题 · 需要数据 · 最小尺寸 320×200

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"gantt"` |  |
| `start` | 否 | `string` | 时间轴起始日期 YYYY-MM-DD；省略时取任务最早开始日期 |
| `end` | 否 | `string` | 时间轴结束日期 YYYY-MM-DD；省略时取任务最晚结束日期 |
| `sort` | 否 | `start` / `none` | 任务顺序：start 按开始日期（默认）/ none 保持输入顺序 |
| `markDate` | 否 | `string` | 可选时间标记线日期（如今天）YYYY-MM-DD |
| `tasks` | 否 | array<`object`> |  |

#### gantt.tasks

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `name` | 否 | `string` |  |
| `start` | 否 | `string` | YYYY-MM-DD |
| `end` | 否 | `string` | YYYY-MM-DD |
| `progress` | 否 | number \| string \| null | 完成度 0–100 |
| `tone` | 否 | `accent` / `ok` / `warn` / `bad` / `info` |  |
| `note` | 否 | `string` | 悬停提示里的补充说明 |

### scene

> 最小尺寸 420×300

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"scene"` |  |
| `preset` | 否 | `datacenter` / `park` / `line` / `energy` / `water` | 行业场景预设：datacenter 数据中心 / park 智慧园区 / line 智能产线 / energy 综合能源站 / water 智慧水厂；省略 nodes/links/center 时自动填充 |
| `camera` | 否 | `iso` / `oblique` / `front` / `top` | 2.5D 沙盘镜头预设：iso 等距（默认）/ oblique 斜视 / front 低视角 / top 俯视；设置后启用 2.5D 沙盘底座与白模体块 |
| `center` | 否 | `object` |  |
| `nodes` | 否 | array<`object`> |  |
| `links` | 否 | array<array<`string`> \| `object`> |  |

#### scene.center

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `title` | 否 | `string` |  |
| `subtitle` | 否 | `string` |  |
| `icon` | 否 | `string` |  |

#### scene.nodes

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `id` | 否 | `string` |  |
| `label` | 否 | `string` |  |
| `icon` | 否 | `string` |  |
| `value` | 否 | string \| number |  |
| `unit` | 否 | `string` |  |
| `x` | 否 | `number` | 面板内横向百分比，省略时按环形均分 |
| `y` | 否 | `number` | 面板内纵向百分比，省略时按环形均分 |
| `active` | 否 | `boolean` |  |

### figure

> 最小尺寸 260×300

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"figure"` |  |
| `color` | 否 | `string` |  |
| `points` | 否 | array<`object`> |  |

#### figure.points

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `label` | 否 | `string` |  |
| `value` | 否 | string \| number |  |
| `unit` | 否 | `string` |  |
| `x` | 否 | `number` |  |
| `y` | 否 | `number` |  |

### hero

> 最小尺寸 280×220

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"hero"` |  |
| `value` | 否 | number \| string |  |
| `unit` | 否 | `string` |  |
| `countUp` | 否 | `boolean` |  |
| `hint` | 否 | `string` |  |
| `label` | 否 | `string` | hero 中心主标题（value 下方的说明） |
| `variant` | 否 | `ring` / `orb` / `pedestal` | hero 视觉变体：ring 同心环 / orb 球体辉光 / pedestal 基座悬浮核 |
| `tabs` | 否 | array<`heroTab`> | hero 下弧排列的切换按钮，点击写入顶层 state 轴 |

### text

> 最小尺寸 100×36

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"text"` |  |
| `content` | 否 | `string` |  |
| `size` | 否 | `sm` / `md` / `lg` / `xl` |  |
| `align` | 否 | `left` / `center` / `right` |  |
| `color` | 否 | `string` |  |

### custom

> 最小尺寸 100×60

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"custom"` |  |
| `html` | 否 | `string` |  |
| `svg` | 否 | `string` |  |
| `data` | 否 | `object` | 模板插值数据（{{path}} 占位符 / {{#each path}} 循环）；可用 bind 到数据集 |
| `vars` | 否 | `object` | 模板插值变量（同 data，优先级低于 data） |

### art

> 最小尺寸 60×40

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"art"` |  |
| `svg` | 否 | `string` | 声明式 SVG 图形模板；支持 {{path}} 插值、{{#each path}}...{{/each}} 循环、{{#if path}}...{{/if}} 条件；默认净化后内联 |
| `html` | 否 | `string` | 声明式 HTML 图形模板；默认净化后内联（--allow-html 可关闭净化） |
| `data` | 否 | `object` | 模板插值数据；可用 bind 绑定数据集 |
| `vars` | 否 | `object` | 模板插值变量 |

### image

> 最小尺寸 100×60

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"image"` |  |
| `src` | 否 | `string` | 相对路径按 screen.json 所在目录解析，渲染时复制到 <out>/assets/media 并改写引用；也支持 http(s) / data URI |
| `fit` | 否 | `cover` / `contain` |  |
| `media` | 否 | `image` / `video` | image 默认；video 渲染静音循环视频，适合 stage 全屏底图 |
| `poster` | 否 | `string` | video 封面图；相对路径同样会复制到 assets/media |
| `autoplay` | 否 | `boolean` | video 是否自动播放，默认 true |
| `loop` | 否 | `boolean` | video 是否循环，默认 true |
| `muted` | 否 | `boolean` | video 是否静音，默认 true |
| `controls` | 否 | `boolean` | video 是否显示控制条，默认 false |
| `scrim` | 否 | `none` / `left` / `right` / `bottom` / `top` / `full` | 实景 hero 遮罩：none 无 / left·right·bottom·top 单侧渐变 / full 整体压暗，保证叠层文字可读 |
| `scrimOpacity` | 否 | `number` | 遮罩强度 0–1，默认 0.6 |
| `overlays` | 否 | array<`object`> | 实景/影像 hero 上的透明 HUD 叠层：点位、告警框、设备标签、信息卡、进度胶囊 |

#### image.overlays

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `kind` | 否 | `hotspot` / `alert` / `label` / `card` / `progress` | 叠层类型：hotspot 点位 / alert 告警框 / label 设备标签 / card 信息卡 / progress 进度条 |
| `x` | 否 | `number` \| `string` | 相对面板的百分比位置：数字按 % 处理，或写 "12%" |
| `y` | 否 | `number` \| `string` | 相对面板的百分比位置：数字按 % 处理，或写 "12%" |
| `label` | 否 | `string` | 主标签（设备名 / 事件名） |
| `value` | 否 | `string` \| `number` | 显示数值或文本 |
| `unit` | 否 | `string` |  |
| `text` | 否 | `string` | 附加说明文字 |
| `tone` | 否 | `accent` / `ok` / `warn` / `bad` / `info` |  |
| `progress` | 否 | `number` | progress 类型进度百分比 |
| `icon` | 否 | `string` | 可选图标名 |
| `axis` | 否 | `string` | 点击写入的状态轴名（点位联动） |
| `axisValue` | 否 | string \| number | 点击写入的状态轴取值 |
| `fields` | 否 | array<`object`> | card 类型的附加字段 |

#### image.overlays.fields

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `label` | 否 | `string` |  |
| `value` | 否 | string \| number |  |

### media

> 最小尺寸 260×150

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"media"` |  |
| `src` | 否 | `string` | 图片相对路径或 data URI |
| `title` | 否 | `string` |  |
| `text` | 否 | `string` |  |
| `meta` | 否 | `string` |  |
| `layout` | 否 | `left` / `right` |  |
| `items` | 否 | array<`object`> | 视频/图片墙条目，配合 columns 做 2×2 / 3×2 |
| `columns` | 否 | `number` |  |
| `variant` | 否 | `card` / `wall` |  |
| `tabs` | 否 | `panelTabList` |  |
| `pageSize` | 否 | `integer` | 视频墙首屏显示条数；超出显示 +N 角标 |

#### media.items

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `src` | 否 | `string` |  |
| `poster` | 否 | `string` |  |
| `title` | 否 | `string` |  |
| `live` | 否 | `boolean` |  |

### dock

> 最小尺寸 280×70

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"dock"` |  |
| `items` | 是 | array<`object`> |  |

#### dock.items

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `label` | 否 | `string` |  |
| `icon` | 否 | `string` |  |
| `value` | 否 | — |  |
| `axis` | 否 | `string` |  |
| `active` | 否 | `boolean` |  |

### selector

> 最小尺寸 240×56

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"selector"` |  |
| `items` | 是 | array<`object`> |  |

#### selector.items

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `label` | 否 | `string` |  |
| `value` | 否 | — |  |
| `axis` | 否 | `string` |  |
| `active` | 否 | `boolean` |  |

### insight

> 需要数据 · 最小尺寸 240×76

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"insight"` |  |
| `variant` | 否 | `strip` / `alert` / `quote` | 结论条样式：strip 列表 / alert 告警条 / quote 大字编辑式 |
| `items` | 否 | array<`object`> |  |

#### insight.items

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `label` | 否 | `string` | 短标签，如「核心结论」「风险提示」 |
| `text` | 否 | `string` | 结论正文 |
| `value` | 否 | string \| number | 强调数值 |
| `unit` | 否 | `string` |  |
| `tone` | 否 | `accent` / `ok` / `warn` / `bad` / `info` |  |
| `icon` | 否 | `string` | 可选图标名（同组件 icon 图标集） |

### calendar

> 需要标题 · 需要数据 · 最小尺寸 280×200

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"calendar"` |  |
| `year` | 否 | `integer` | 展示年份；省略时取 items 中最晚日期所在年 |
| `month` | 否 | `integer` | 展示月份（1–12）；省略时取 items 中最晚日期所在月 |
| `weekStart` | 否 | `mon` / `sun` | 周起始日，默认 mon |
| `max` | 否 | `number` | 色阶满格值；省略时按所选月份数据最大值 |
| `unit` | 否 | `string` | 汇总/提示中的单位 |
| `palette` | 否 | `accent` / `ok` / `warn` / `bad` | 热力色阶语义色，默认 accent |
| `items` | 否 | array<`object`> |  |

#### calendar.items

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `date` | 否 | `string` | YYYY-MM-DD |
| `value` | 否 | number \| string \| null | 当日数值（可带单位写法，按 parseNumber 解析） |
| `label` | 否 | `string` | 可选说明，悬停提示显示 |

## 交互状态

### state.axes.<name>

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `label` | 否 | `string` | 控件分组标题 |
| `control` | 否 | `segment` / `drill` / `chart` | segment 顶栏分段按钮 / drill 地图与排行点击下钻 / chart 图表类目点击切换 |
| `nav` | 否 | `left` / `center` / `right` / `bottom` | segment 轴渲染到顶栏左侧/中间/右侧或底部导航带；左侧默认筛选，中间视图页签，右侧状态 |
| `tabsStyle` | 否 | `pill` / `bevel` / `underline` / `chip` | 该轴页签外观，覆盖 header.tabsStyle |
| `default` | 否 | string \| number | 默认值，省略时取第一个选项 |
| `backLabel` | 否 | `string` | 下钻轴的返回按钮文字，默认「返回全国」 |
| `cities` | 否 | array<`string`> \| `object` | 子级地市白名单：数组对全部省生效，对象按省名分别指定；用于避免全省地市全部展开 |
| `options` | 是 | array<`string` \| `number` \| `stateOption`> |  |
| `resetDrill` | 否 | `boolean` | 切换该 segment 轴时是否把 drill 轴复位到聚合态；默认 true |
| `appliesTo` | 否 | `object` | 轴作用域：{ 依赖轴: 取值 \| [取值...] }，仅在依赖轴命中时展开该轴选项；未命中时固定为 default，避免跨页筛选轴做无效笛卡尔积 |

### state.axes.<name>.options[] 对象形式

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `value` | 是 | string \| number |  |
| `label` | 否 | `string` |  |
| `icon` | 否 | `string` | 页签图标名，见内置图标 home/chart/alert/cube/leaf/factory/shield/users/box/gear/map/globe/data/bolt/paw/knife/truck/finance/park/travel/building/tag/search/clock |
| `theme` | 否 | `theme` |  |
| `fx` | 否 | `off` / `calm` / `standard` / `intense` | 该状态的效果档位 |
| `title` | 否 | `string` |  |
| `subtitle` | 否 | `string` |  |
| `footer` | 否 | `string` |  |
| `footerRight` | 否 | `string` |  |
| `hud` | 否 | `hud` |  |
| `datasets` | 否 | `object` |  |
| `widgets` | 否 | `object` | 按组件 id 覆盖字段 |
| `layout` | 否 | `layoutNode` | 整块替换布局：同一页切换不同系统/场景 |
| `focus` | 否 | `object` | 下钻时地图中心与缩放，省略则按省份轮廓自动计算 |
| `dataStatus` | 否 | `#/properties/dataStatus` |  |
| `hint` | 否 | `string` | 选项按钮的悬停提示（原生 title） |
| `breadcrumb` | 否 | `string` \| array<`string`> | 页面面包屑/上下文小字，支持 {轴名} 插值 |

#### stateOption.focus

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `center` | 否 | array<`number`> |  |
| `zoom` | 否 | `number` |  |

### state.scenes[]

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `id` | 否 | `string` |  |
| `when` | 是 | `object` | 条件：{ 轴名: 选项值 }，所有条件同时满足时生效 |
| `theme` | 否 | `theme` |  |
| `fx` | 否 | `off` / `calm` / `standard` / `intense` | 该场景的效果档位 |
| `title` | 否 | `string` |  |
| `subtitle` | 否 | `string` |  |
| `footer` | 否 | `string` |  |
| `footerRight` | 否 | `string` |  |
| `hud` | 否 | `hud` |  |
| `datasets` | 否 | `object` |  |
| `widgets` | 否 | `object` |  |
| `layout` | 否 | `layoutNode` | 整块替换布局：同一页切换不同系统/场景 |
| `dataStatus` | 否 | `#/properties/dataStatus` |  |
| `breadcrumb` | 否 | `string` \| array<`string`> | 页面面包屑/上下文小字，支持 {轴名} 插值 |

## 数据派生

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `source` | 否 | `string` | records / datasets.xxx / 其他 derive 名称 |
| `filter` | 否 | object \| array |  |
| `groupBy` | 否 | `string` \| array<`string`> |  |
| `sum` | 否 | `object` |  |
| `count` | 否 | `object` |  |
| `avg` | 否 | `object` |  |
| `min` | 否 | `object` |  |
| `max` | 否 | `object` |  |
| `distinct` | 否 | `object` |  |
| `compute` | 否 | `object` |  |
| `select` | 否 | `object` |  |
| `pluck` | 否 | `string` |  |
| `sort` | 否 | `object` \| array<—> |  |
| `limit` | 否 | `integer` |  |
| `lookup` | 否 | `object` | 维表映射：{ 输出字段: { from, map \| dataset, default? } }；在过滤与分组前补充到源行 |
| `bucket` | 否 | object \| array | 日期分桶：{ 输出字段: { from, unit: day\|week\|month\|quarter\|year\|hour } } 或数组 |
| `window` | 否 | object \| array | 窗口计算：环比 pctChange / 变化 change / 比率 ratio / 累计 cumsum / 移动平均 movingAvg / 排名 rank / 占比 share |
| `topN` | 否 | `object` | TopN + 其他合并：{ n, by?, dir?, labelField?, otherLabel?, sumFields? } |
| `shape` | 否 | `rows` / `object` / `series` / `map` / `scope` / `tree` |  |
| `category` | 否 | `string` | shape=series 时的分类字段 |
| `series` | 否 | `object` | shape=series 时的系列映射：{ 系列名: 字段名 }；省略则自动取数值列 |
| `key` | 否 | `string` | shape=map/scope/tree 时的键字段（如 省份） |
| `parent` | 否 | `string` | shape=tree 时的父级字段（如 城市） |
| `national` | 否 | `string` | shape=scope 时的全国汇总数据集名 |
| `scale` | 否 | array<`string`> | shape=scope 时按份额缩放的字段；省略则缩放全国行里的全部数值字段 |
| `carry` | 否 | array<`string`> | shape=scope 时从省份行原样带出的字段；shape=tree 时挂到 regions[].fields，供地图 Tooltip 使用 |
| `shareBy` | 否 | `string` | shape=scope 时计算份额的字段，默认取 scale 第一项 |
| `round` | 否 | `integer` | shape=scope 缩放结果保留小数位，默认 2 |

#### deriveNode.sort

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `by` | 否 | `string` |  |
| `dir` | 否 | `asc` / `desc` |  |

## 嵌套结构与其它字段

### interaction

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `filterBar` | 否 | `boolean` \| array<`object`> | 筛选条：true 使用顶层 filters，或直接提供 filters 数组（自动生成 state.axes 与头部控件） |
| `crossFilter` | 否 | `boolean` \| `string` \| `object` | 点击/悬停联动：true 或组名，或 { group, targets?: [widgetId] }；自动给图表/排行/指标/地图/表格接 linkGroup |
| `drillPath` | 否 | array<`string`> \| `object` | 多级下钻路径：轴名数组（按顺序自动补 control:drill 与 parent 链），或 { axes, map?, rank?, table?, field? } |
| `deepLink` | 否 | `boolean` | 筛选/排序/分页/选中项写入 URL hash（默认 true） |
| `embed` | 否 | `boolean` | 嵌入模式：?embed=1 或开启后隐藏头部/页脚/侧栏外壳 |
| `kiosk` | 否 | `boolean` \| `object` | 大屏值守模式：?kiosk=1 或开启后按 intervalMs 自动轮播主页面轴 |
| `multiSelect` | 否 | `boolean` \| `object` | 多选对比：Ctrl/⌘ 点击行加入对比条，选中项写入 URL（max 默认 4） |

#### interaction.crossFilter

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `group` | 否 | `string` |  |
| `targets` | 否 | array<`string`> |  |

#### interaction.drillPath

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `axes` | 否 | array<`string`> |  |
| `map` | 否 | `string` |  |
| `rank` | 否 | `string` |  |
| `table` | 否 | `string` |  |
| `field` | 否 | `string` |  |

#### interaction.kiosk

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `intervalMs` | 否 | `number` |  |

#### interaction.multiSelect

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `max` | 否 | `integer` |  |

### brandKit

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `name` | 否 | `string` | 品牌/机构名称，作为 header.brand 的兜底（显式 header.brand 优先） |
| `nameEn` | 否 | `string` | 品牌英文名，作为 header.titleEn 的兜底 |
| `logo` | 否 | `string` | 品牌 Logo 图片地址（本地/data URI），作为 header.logo 的兜底 |
| `mode` | 否 | `dark` / `light` | 品牌色对应的深浅模式提示（仅当未写 theme/preset/mode 时生效） |
| `colors` | 否 | `object` | 品牌色映射到主题 token（只填空缺，显式 theme 优先）：primary/secondary/success/warning/danger/background/surface 或直接写 accent/bg/panel/border 等 |
| `font` | 否 | `modern` / `editorial` / `industrial` / `hud` / `humanist` \| `object` | 品牌字体：预设 modern/editorial/industrial/hud/humanist，或 {body,heading,numeric,display} 字体栈 |

#### brandKit.colors

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `primary` | 否 | `string` |  |
| `secondary` | 否 | `string` |  |
| `accent` | 否 | `string` |  |
| `accent2` | 否 | `string` |  |
| `success` | 否 | `string` |  |
| `ok` | 否 | `string` |  |
| `danger` | 否 | `string` |  |
| `bad` | 否 | `string` |  |
| `warning` | 否 | `string` |  |
| `warn` | 否 | `string` |  |
| `background` | 否 | `string` |  |
| `surface` | 否 | `string` |  |
| `surface2` | 否 | `string` |  |
| `bg` | 否 | `string` |  |
| `bg2` | 否 | `string` |  |
| `panel` | 否 | `string` |  |
| `panel2` | 否 | `string` |  |
| `border` | 否 | `string` |  |
| `text` | 否 | `string` |  |
| `text2` | 否 | `string` |  |
| `muted` | 否 | `string` |  |
| `grid` | 否 | `string` |  |
| `glow` | 否 | `string` |  |
| `info` | 否 | `string` |  |
| `neutral` | 否 | `string` |  |

#### brandKit.font

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `body` | 否 | `string` |  |
| `heading` | 否 | `string` |  |
| `numeric` | 否 | `string` |  |
| `display` | 否 | `string` |  |

### fonts

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `family` | 否 | `string` | font-family 名称（需与 brandKit.font / theme.font 中引用的名称一致） |
| `src` | 否 | `string` | 字体子集文件相对路径或 data:font/woff2;base64,... |
| `weight` | 否 | string \| number | 字重，默认 400 |
| `style` | 否 | `normal` / `italic` / `oblique` |  |
| `license` | 否 | `string` | 授权标识，如 OFL-1.1 / MIT / Apache-2.0 |
| `unicodeRange` | 否 | `string` | 可选 unicode-range 子集范围 |

### themePanel

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `enabled` | 否 | `boolean` | 默认 true；false 时不渲染面板 |
| `axis` | 否 | `string` | 要接管的 segment 轴名（通常是 skin），该轴不再显示在顶栏 |
| `shortcut` | 否 | `string` | 呼出快捷键，如 Shift+T / Ctrl+Shift+L |
| `title` | 否 | `string` |  |
| `hint` | 否 | `string` | 面板底部提示，默认按快捷键生成 |

### size

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `width` | 否 | `number` |  |
| `height` | 否 | `number` |  |

### header

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `layout` | 否 | `center` / `left` | center 默认居中标题；left 标题左对齐，配合 nav:"center" 做“标题左 / 页签中 / 时钟右” |
| `style` | 否 | `auto` / `banner-wing` / `bevel-ribbon` / `line-glow` / `metal` / `light-clean` / `twin-overlay` / `wing` / `hud-frame` / `chevron` | 标题栏风格包；auto/省略时跟随主题 titleBar 默认风格。wing 切角翼 / hud-frame HUD 框 / chevron 斜切底板 + 刻度条 |
| `brand` | 否 | `string` | 标题前的品牌/单位标识文字 |
| `logo` | 否 | `string` | 品牌 Logo 图片地址（本地/data URI，离线打包） |
| `titleEn` | 否 | `string` | 标题英文小字分层 |
| `titleMaxWidth` | 否 | `number` | 左对齐标题最大宽度 |
| `tabs` | 否 | `below` / `inline` / `auto` / `split` / `bottom` \| `object` | 状态页签位置：兼容旧字符串 below / inline / auto / split / bottom；v6 推荐对象写法，position 可选 auto / below-title / right-of-title / split / bottom-bar / header-right / none |
| `tabsStyle` | 否 | `pill` / `bevel` / `underline` / `chip` | 页签外观：pill 胶囊 / bevel 斜切 banner / underline 极简下划线 / chip 紧凑方块（below-title 默认） |
| `meta` | 否 | `default` / `split` | 头部两侧信息：default 日期左/天气右；split 天气左/日期右 |
| `compact` | 否 | `boolean` | 紧凑头部：标题和副标题缩小一档 |
| `clock` | 否 | `boolean` | 是否显示右上角时钟，默认 true |
| `actions` | 否 | array<`home`> | 头部右侧动作按钮，目前支持 home |
| `chips` | 否 | array<`object`> | 头部状态胶囊，如生产/预发、告警数、数据版本 |

#### header.tabs

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `position` | 否 | `auto` / `below-title` / `right-of-title` / `split` / `bottom-bar` / `header-right` / `none` | 页签位置：auto 自动 / below-title 标题下方 / right-of-title 标题右侧（仅 left）/ split 标题两侧 / bottom-bar 底部导航带 / header-right 右侧 / none 不显示 |
| `style` | 否 | `pill` / `bevel` / `underline` / `chip` | 该组页签外观：pill / bevel / underline / chip |
| `max` | 否 | `integer` | 单个状态轴最多显示多少个选项；默认 6 |
| `overflow` | 否 | `more` / `none` | 超限处理：more 折叠为「更多」，none 不折叠 |

#### header.chips

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `label` | 否 | `string` |  |
| `tone` | 否 | `accent` / `ok` / `warn` / `bad` |  |

### motion

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `countUp` | 否 | `boolean` | KPI 数字滚动动画，默认开启；prefers-reduced-motion 下自动关闭 |
| `pen` | 否 | `boolean` | render --motion 动画版：画笔光标跟随描边路径，默认开启 |
| `penStyle` | 否 | `brush` / `nib` / `marker` / `cursor` / `none` | 画笔形态：brush 默认 / nib 细笔尖 / marker 粗头 / cursor 旧箭头 / none 只隐藏笔 |
| `rough` | 否 | `boolean` | render --motion 动画版：描边加手绘抖动滤镜（feTurbulence + feDisplacementMap），默认开启 |
| `charts` | 否 | `boolean` | render --motion 动画版：图表入场动画（折线绘制/柱状生长/饼环展开），默认开启 |
| `map` | 否 | `boolean` | render --motion 动画版：地图边界描边、点位与飞线入场，默认开启 |
| `stagger` | 否 | `integer` | render --motion 动画版：逐项延迟毫秒数，默认 70 |
| `trail` | 否 | `boolean` | 画笔尾迹，默认开启 |
| `trailLength` | 否 | `integer` | 尾迹保留长度（px），默认 100 |
| `text` | 否 | `none` / `line` / `word` / `char` / `typewriter` | 标题文字动画：none 关闭 / line 整行 / word 按词 / char 按字 / typewriter 打字机；只作用于标题白名单 |
| `textMaxChars` | 否 | `integer` | 文字拆分的最大字数，超过自动降级为 line；默认 24 |
| `textSpeed` | 否 | `number` | 文字动画速度倍率，默认 1 |
| `granularity` | 否 | `coarse` / `normal` / `fine` | 动画粒度：coarse 只动画面板 / normal 面板+行 / fine 到单元格/单柱/单扇区/单点 |
| `maxNodes` | 否 | `integer` | fine 粒度最多动画节点数，超限自动降级；默认 600 |
| `order` | 否 | `reading` / `value` / `importance` | 动画编排顺序：reading 阅读动线 / value 大指标优先 / importance 主视觉优先 |
| `sequence` | 否 | `reveal` / `dashboard` / `brush` | 编排预设：reveal 常规揭示 / dashboard KPI 先出 / brush 画笔优先 |
| `preset` | 否 | `auto` / `brush` / `scan` / `fade` | 动效预设：auto 跟随主题（浅色→fade / 全息·孪生→scan / 其余→brush）；也可显式 brush / scan / fade |

### state

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `axes` | 否 | `object` | 可交互的状态维度：系统切换、周期切换、地图下钻等 |
| `scenes` | 否 | array<`stateScene`> | 按条件覆盖标题/主题/组件字段 |

### audit

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `source` | 否 | `string` | 原始数据文件路径（相对 screen.json） |
| `allow` | 否 | array<number \| string> | 允许的派生值 |
| `allowFile` | 否 | `string` | 允许值清单文件（空白/逗号分隔） |

### stage

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `output` | 否 | array<—> \| `object` | 输出画布，如 [3840,2160] |
| `design` | 否 | array<—> \| `object` | 布局求解使用的设计坐标；省略时按 density 从 output 反推 |
| `density` | 否 | `comfortable` / `compact` / `dense` | 设计密度：comfortable 1920 基准，compact 2560 基准，dense 3072 基准（未显式写 design 时生效） |
| `profile` | 否 | `string` | 选择 layouts 中的布局 profile；默认 default |

#### stage.output

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `width` | 否 | `number` |  |
| `height` | 否 | `number` |  |

#### stage.design

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `width` | 否 | `number` |  |
| `height` | 否 | `number` |  |

### dataStatus

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `asOf` | 否 | `string` | 数据截至时间 |
| `version` | 否 | `string` | 版本标识，如 estimate / closing |
| `versionLabel` | 否 | `string` | 版本展示名，如 预估口径 / 结账版 |
| `sources` | 否 | array<`object`> |  |

#### dataStatus.sources

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `name` | 否 | `string` |  |
| `latency` | 否 | `string` |  |
| `asOf` | 否 | `string` |  |

### live

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `mode` | 否 | `gateway` / `client` | 实时方式：gateway 由同源服务定时重建 HTML；client 由产物内拉取同源接口（支持 kpi/metrics/progress/text/chart/rank/status/list/timeline/table(scroll:none)，不支持 state） |
| `endpoint` | 否 | `string` | 同源网关拉取的业务接口 URL（服务端请求，密钥只放服务端环境变量） |
| `intervalMs` | 否 | `number` | 网关拉取并重建的间隔（毫秒），默认 60000 |
| `pollMs` | 否 | `number` | 浏览器轮询 /live/version 的间隔（毫秒），默认 2000 |
| `auth` | 否 | `server` / `same-origin` / `none` | 鉴权位置：server 由网关带 token（默认）；same-origin 浏览器同源；none 无鉴权 |
| `fallback` | 否 | `last-good` / `snapshot` | 接口失败时的回退：last-good 保留上次成功快照（默认） |

### filters

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `id` | 否 | `string` |  |
| `label` | 否 | `string` |  |
| `source` | 否 | `string` |  |
| `field` | 否 | `string` |  |
| `control` | 否 | `segment` |  |
| `nav` | 否 | `left` / `center` / `right` |  |
| `default` | 否 | — |  |
| `allKey` | 否 | — |  |
| `allLabel` | 否 | `string` |  |
| `options` | 否 | array<—> |  |
| `targets` | 否 | array<`string`> |  |
| `drill` | 否 | `boolean` | 自动给目标地图/排行/表格接 drill / rowDrill |
| `click` | 否 | `boolean` | 自动给目标图表接 stateAxis |
| `except` | 否 | array<`string`> | 不参与过滤的数据集名 |

### shell

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `nav` | 否 | `left` / `none` | left 渲染固定左侧导航并占用内容区宽度；none 不显示 |
| `width` | 否 | `number` | 左侧导航宽度（px），默认 156 |
| `bottom` | 否 | `boolean` \| `object` | 底部信息栏：true 或 { left?, right?, height?, items?: [{time?, text, tone?}] } |

#### shell.bottom

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `left` | 否 | `string` |  |
| `right` | 否 | `string` |  |
| `height` | 否 | `number` |  |
| `items` | 否 | array<`object`> |  |

#### shell.bottom.items

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `time` | 否 | `string` |  |
| `text` | 否 | `string` |  |
| `tone` | 否 | `accent` / `ok` / `warn` / `bad` / `info` |  |

### director

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `enabled` | 否 | `boolean` |  |
| `auto` | 否 | `boolean` | 未写 beats 时按主 state 轴自动生成节拍，默认 true |
| `autoStart` | 否 | `boolean` | 打开页面即自动开始巡演（默认由 ?tour / --reel 触发） |
| `loop` | 否 | `boolean` | 循环播放，默认 true |
| `dwell` | 否 | `integer` | 默认节拍停留毫秒数，默认 3600 |
| `beats` | 否 | array<`object`> |  |

#### director.beats

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `state` | 否 | `object` |  |
| `caption` | 否 | `string` |  |
| `title` | 否 | `string` |  |
| `dwell` | 否 | `integer` |  |
| `highlight` | 否 | `string` | 需要高亮的组件 id |
| `focus` | 否 | `string` | highlight 的别名 |

### i18n

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `locales` | 否 | array<`string`> | 语言代码列表，默认 ["zh","en"] |
| `default` | 否 | `string` | 默认语言代码，必须是 locales 之一 |
| `labels` | 否 | `object` | 语言切换按钮显示名，如 { zh: "中文", en: "EN" } |
| `axis` | 否 | `string` | 内部语言状态轴名，默认 locale |
| `axisLabel` | 否 | `string` | 语言轴标签，默认「语言」 |

### atmosphere

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `preset` | 否 | `beam` / `vignette` / `grid` / `aurora` / `editorial` | 舞台氛围层：beam 顶部光束 / vignette 暗角聚焦 / grid 透视网格地面 / aurora 极光色场 / editorial 纸感版式线 |
| `intensity` | 否 | `number` | 氛围强度，默认 0.85 |

### hud

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `left` | 否 | `string` | 左上角状态文字 |
| `location` | 否 | `string` | 左上角位置文字 |
| `right` | 否 | `string` | 右上角文字 |
| `date` | 否 | `boolean` | 左侧日期，默认开启；false 关闭 |
| `weather` | 否 | `boolean` \| `object` |  |

#### hud.weather

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `city` | 否 | `string` |  |
| `text` | 否 | `string` |  |
| `temp` | 否 | string \| number |  |

### theme

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `preset` | 否 | `deep-space` / `deep-sea-cyan` / `gov-steady` / `light-business` / `industrial-energy` / `carbon-green-energy` / `red-black` / `violet` / `graphite-green` / `deep-blue-gold` / `light-ocean` / `light-paper` / `light-industrial` / `indigo-orange` / `teal-violet` / `navy-cyan` / `light-bi` / `editorial-ink` / `swiss-grid` / `ink-wash` / `dark-luxury` / `blueprint` |  |
| `mode` | 否 | `dark` / `light` |  |
| `chrome` | 否 | `classic` / `hud` | 面板视觉语言：classic 圆角玻璃（默认），hud 切角铭牌 + 括号角 + 刻度轨 |
| `surface` | 否 | `solid` / `translucent` / `glass` | 透明度阶梯：solid 实色面板 / translucent 半透明（暗色 0.55–0.75，浅色 ≥0.9）/ glass 通透玻璃；统一驱动 panel / panel2 / border / grid / glow 的 alpha |
| `id` | 否 | `string` |  |
| `label` | 否 | `string` |  |
| `bg` | 否 | `string` |  |
| `bg2` | 否 | `string` |  |
| `glow` | 否 | `string` |  |
| `grid` | 否 | `string` |  |
| `panel` | 否 | `string` |  |
| `panel2` | 否 | `string` |  |
| `border` | 否 | `string` |  |
| `accent` | 否 | `string` |  |
| `accent2` | 否 | `string` |  |
| `text` | 否 | `string` |  |
| `text2` | 否 | `string` |  |
| `muted` | 否 | `string` |  |
| `ok` | 否 | `string` | 语义色：正常/上升好 |
| `bad` | 否 | `string` | 语义色：异常/下降坏 |
| `warn` | 否 | `string` | 语义色：警告 |
| `info` | 否 | `string` | 语义色：信息 |
| `neutral` | 否 | `string` | 中性色 |
| `family` | 否 | `dark-command` / `light-editorial` / `digital-twin` | 主题族：深色指挥 / 浅色编辑 / 数字孪生 |
| `mapSkin` | 否 | `neon` / `terrain` / `glass` / `light` / `paper` / `industrial` / `hologram` / `alert` / `dots` / `sandbox` / `neon-grid` | 地图皮肤：neon / terrain / glass / light / paper / industrial / hologram / alert / dots 浅色点阵 / sandbox 斜视沙盘 / neon-grid 霓虹路网 |
| `titleBar` | 否 | `banner-wing` / `bevel-ribbon` / `line-glow` / `metal` / `light-clean` / `twin-overlay` / `wing` / `hud-frame` / `chevron` | 默认标题栏风格 |
| `panelFrame` | 否 | `glass` / `hud` / `minimal` / `print` / `industrial` | 默认面板框风格 |
| `motion` | 否 | `calm` / `standard` / `intense` | 推荐动效强度 |
| `font` | 否 | `string` |  |
| `colors` | 否 | array<`string`> |  |
| `fontDisplay` | 否 | `string` | 展示/标题字体族（CSS font-family 栈），默认跟随主题字体预设 |
| `fontNum` | 否 | `string` | 数字字体族（CSS font-family 栈），默认跟随主题字体预设 |
| `fontBody` | 否 | `string` | 正文字体族（CSS font-family 栈） |
| `fontSerif` | 否 | `string` | 衬线标题字体族（CSS font-family 栈） |

### stageRect

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `x` | 是 | `rectValue` |  |
| `y` | 是 | `rectValue` |  |
| `w` | 是 | `rectValue` |  |
| `h` | 是 | `rectValue` |  |

### stageContainer

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"stage"` |  |
| `id` | 否 | `string` |  |
| `gap` | 否 | `number` |  |
| `base` | 是 | `layoutNode` | 铺满内容区的底图/主组件 |
| `overlay` | 否 | array<`layoutNode`> | 浮层组件；每项用 rect 指定屏幕坐标（px 或 %） |
| `safeArea` | 否 | object \| boolean | 地图主显示区（px 或 %，相对舞台）；写对象时既作渲染安全区也作遮挡校验，推荐值 18.75%/9.63%/62.5%/59.26%。省略时按浮层自动计算安全区；写 false 关闭自动收边。浮层覆盖显式 safeArea 时 check 直接报错 |
| `rect` | 否 | `stageRect` | layers 容器子项的矩形；x/y/w/h 支持 px 或百分比（相对父 layers 的区域） |

#### stageContainer.safeArea

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `x` | 否 | `number` \| `string` |  |
| `y` | 否 | `number` \| `string` |  |
| `w` | 否 | `number` \| `string` |  |
| `h` | 否 | `number` \| `string` |  |

### metricItem

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `label` | 否 | `string` | 指标名 |
| `name` | 否 | `string` | label 的旧写法，二者等价 |
| `value` | 否 | number \| string \| null | null 渲染为 --，副行显示暂无数据 |
| `unit` | 否 | `string` |  |
| `icon` | 否 | `string` | variant:icon 时的图标名 |
| `delta` | 否 | `number` |  |
| `deltaUnit` | 否 | `string` |  |
| `deltaGood` | 否 | `boolean` |  |
| `color` | 否 | `string` |  |

### trend

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `value` | 是 | `number` | 涨跌值，正数显示 ▲、负数显示 ▼ |
| `unit` | 否 | `string` | 数值单位，如 “%”，紧跟在数字后 |
| `label` | 否 | `string` | 数值后的说明，如“较昨日” |
| `good` | 否 | `boolean` | 该方向是否为好（默认上涨为好）；false 时下跌显示绿色 |

### mapPoint

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `name` | 是 | `string` |  |
| `value` | 是 | array<`number`> \| `number` |  |
| `province` | 否 | `string` | 城市名有歧义时指定省份（如「市辖区」） |
| `color` | 否 | `string` |  |
| `opacity` | 否 | `number` | 点位/脉冲的透明度；省略时按 valueOpacity 由权重线性映射 |
| `category` | 否 | `string` | 点位分类；同名分类使用同一主题色 |

### link

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `from` | 是 | `linkEndpoint` |  |
| `to` | 是 | `linkEndpoint` |  |
| `value` | 否 | `number` | 线宽权重，1–2.4 |
| `curve` | 否 | `number` | 弧度；正值向一侧弯，0 为直线 |

### mapTooltip

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `fields` | 否 | array<`object`> |  |

#### mapTooltip.fields

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `key` | 否 | `string` | 取值字段；value 表示区域数值，其余从 regions[].fields 读取 |
| `label` | 否 | `string` |  |
| `unit` | 否 | `string` |  |
| `digits` | 否 | `integer` |  |

### tableColumns

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `key` | 否 | `string` |  |
| `label` | 否 | `string` |  |
| `width` | 否 | `number` |  |
| `align` | 否 | `left` / `center` / `right` |  |
| `cell` | 否 | `text` / `bar` | 单元格形态：text 纯文本（默认）/ bar 内嵌进度条（数值按列最大值或 max 归一） |
| `max` | 否 | `number` | bar 单元格的归一化最大值；省略时取该列数值最大值 |

### sortSpec

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `key` | 否 | `string` |  |
| `dir` | 否 | `asc` / `desc` |  |

### heroTab

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `label` | 是 | `string` |  |
| `axis` | 是 | `string` | state.axes 里的轴名 |
| `value` | 是 | string \| number | 该轴上的选项值 |

### highlightRule

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `field` | 是 | `string` |  |
| `op` | 否 | `eq` / `ne` / `gt` / `gte` / `lt` / `lte` / `contains` / `exists` |  |
| `value` | 否 | number \| string |  |
| `tone` | 否 | `bad` / `warn` / `ok` |  |

### series

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `name` | 否 | `string` |  |
| `data` | 否 | array<`number` \| `null` \| array<`number`>> |  |
| `color` | 否 | `string` |  |
| `size` | 否 | `number` |  |
| `type` | 否 | `bar` / `line` / `area` | combo 图里该系列的形态，默认 bar |
| `axis` | 否 | `0` / `1` | 0 = 左轴（默认），1 = 右轴 |
| `stack` | 否 | `string` | 堆叠组名；同名系列堆叠 |
| `smooth` | 否 | `boolean` | line/area 是否平滑 |

### item

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `name` | 否 | `string` |  |
| `value` | 否 | number \| null |  |
| `color` | 否 | `string` |  |
| `max` | 否 | `number` |  |
| `unit` | 否 | `string` |  |
| `icon` | 否 | `string` | 进度/排行条目前面的图标名 |
| `time` | 否 | `string` |  |
| `text` | 否 | `string` |  |
| `status` | 否 | `string` |  |
| `level` | 否 | `critical` / `major` / `minor` / `info` |  |
| `detail` | 否 | `string` |  |

### heroRailsContainer

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"hero-rails"` |  |
| `id` | 否 | `string` |  |
| `gap` | 否 | `number` | 模块间距，默认 8 |
| `hero` | 是 | `layoutNode` | 中央主视觉：map / image / video / chart 等 |
| `top` | 否 | array<`layoutNode`> | 顶部 KPI 条 |
| `bottom` | 否 | array<`layoutNode`> | 底部明细条 |
| `left` | 否 | array<`layoutNode`> | 左信息栏 |
| `right` | 否 | array<`layoutNode`> | 右信息栏 |
| `leftWidth` | 否 | `number` | 左栏占内容区宽度比例，默认 0.18 |
| `rightWidth` | 否 | `number` | 右栏占内容区宽度比例，默认 0.18 |
| `topHeight` | 否 | `number` | 顶部条占内容区高度比例，默认 0.12 |
| `bottomHeight` | 否 | `number` | 底部条占内容区高度比例，默认 0.20 |
| `rect` | 否 | `stageRect` | layers 容器子项的矩形；x/y/w/h 支持 px 或百分比（相对父 layers 的区域） |

### hierarchyNode

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `name` | 是 | `string` |  |
| `value` | 否 | `number` |  |
| `color` | 否 | `string` |  |
| `children` | 否 | array<`hierarchyNode`> |  |

### railContainer

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"rail"` |  |
| `gap` | 否 | `number` |  |
| `weight` | 否 | `number` |  |
| `id` | 否 | `string` |  |
| `side` | 否 | `left` / `right` | 轨在左或在右，默认 left |
| `railWidth` | 否 | `number` | 轨占内容区宽度比例，默认 0.16 |
| `rail` | 是 | array<`layoutNode`> |  |
| `children` | 是 | `children` |  |
| `rect` | 否 | `stageRect` |  |

### panelTabList

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `label` | 否 | `string` |  |
| `axis` | 否 | `string` |  |
| `value` | 否 | string \| number |  |
| `icon` | 否 | `string` |  |
| `hint` | 否 | `string` |  |

### panelControl

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 否 | `"select"` | 目前支持 select 面板下拉 |
| `axis` | 是 | `string` | 绑定的状态轴名 |
| `label` | 否 | `string` | 下拉 aria-label，默认取轴 label |
| `allLabel` | 否 | `string` | 聚合项文案，默认沿用轴选项 |

### layersContainer

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"layers"` |  |
| `id` | 否 | `string` |  |
| `weight` | 否 | `number` | 父容器内的比例权重 |
| `rect` | 否 | `stageRect` | 在父 layers 中的矩形 |
| `coord` | 否 | `body` / `stage` | 子项 rect 的坐标基准：body 内容区（默认，0,0 为内容区左上）/ stage 整屏（0,0 为 1920×1080 舞台左上） |
| `children` | 是 | array<`layoutNode`> | 自由画布子项；每项必须写 rect（px 或 %），按声明顺序叠放，可重叠/出血/跨区 |

### cockpitContainer

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"cockpit"` |  |
| `id` | 否 | `string` |  |
| `gap` | 否 | `number` | 槽位间距，默认 14 |
| `base` | 是 | `layoutNode` | 中央主视觉（出血铺满内容区，自动安全区避让浮层） |
| `top` | 否 | array<`layoutNode`> | 顶部居中槽位（只占左右侧栏之间） |
| `bottom` | 否 | array<`layoutNode`> | 底部居中槽位（只占左右侧栏之间） |
| `left` | 否 | array<`layoutNode`> | 左侧满高栏；宽屏 side-expand 时自动拆为双列 |
| `right` | 否 | array<`layoutNode`> | 右侧满高栏；宽屏 side-expand 时自动拆为双列 |
| `railWidth` | 否 | `number` | 单列侧栏宽度，默认 320 |
| `topHeight` | 否 | `number` | 顶部槽位高度，默认 100 |
| `bottomHeight` | 否 | `number` | 底部槽位高度，默认 80 |
| `wideStrategy` | 否 | `auto` / `side-expand` / `stage-expand` | 宽屏（≥2.15:1）策略：auto 按侧栏项数自动决定，side-expand 侧栏拆双列，stage-expand 保持侧栏并扩展主舞台 |
| `safeArea` | 否 | `object` | 显式安全区；省略时按上层浮层自动计算 |
| `topWidth` | 否 | `number` | 顶部槽位内容宽度；省略时占满中央区，设置后居中 |
| `bottomWidth` | 否 | `number` | 底部槽位内容宽度；省略时占满中央区，设置后居中（如居中导航 dock） |

## 主题

规范主题：`deep-space`、`deep-sea-cyan`、`gov-steady`、`light-business`、`light-ocean`、`light-paper`、`light-industrial`、`industrial-energy`、`carbon-green-energy`、`red-black`、`violet`、`graphite-green`、`deep-blue-gold`、`indigo-orange`、`teal-violet`、`navy-cyan`、`light-bi`、`editorial-ink`、`swiss-grid`、`ink-wash`、`dark-luxury`、`blueprint`

旧 id 仍可解析为别名：

| 旧 id | 规范 id |
|-------|---------|
| `tech-blue` | `deep-space` |
| `ocean` | `deep-space` |
| `crimson` | `deep-space` |
| `navy-gold` | `gov-steady` |
| `light` | `light-business` |
| `amber` | `industrial-energy` |
| `graphite` | `industrial-energy` |
| `emerald` | `carbon-green-energy` |

## 规则码

| 码 | 级别 | 含义 |
|----|------|------|
| DSL001 | error | 顶层未知字段 |
| DSL002 | error | 组件未知字段 / 字段不属于当前组件类型 |
| DSL003 | error | version 缺失、格式错误或 major 不支持 |
| DSL010 | error | 组件 id 重复 |
| DSL011 | warn | id 不符合 kebab-case |
| DSL020 | warn | 标题超过建议长度 |
| DSL030 | warn | 手写字面量，建议改用 datasets + bind |
| DSL040 | info | 组件数量偏离常见区间 |
| DSL050 | warn | state 组合数偏多 |
| DSL060 | error | 已移除的旧写法（routes / stat / chart / 整数 version） |

## spec 补丁（--patch）

补丁优先级最高：inline → bind → datasets → `--data` → `--patch`。

```json
{
  "$set":   { "title": "新标题", "widgets.kpi-1.value": 42 },
  "$unset": ["hud.left"],
  "$merge": { "layout.children": [{ "id": "kpi-1", "unit": "单" }] }
}
```

- `$set`：路径 → 新值；`widgets.<id>.<field>` 按组件 id 定位。
- `$unset`：移除字段（路径必须存在）。
- `$merge`：目标必须是数组；每项带 `id`，同 id 合并字段，新 id 追加。

## 命令

```bash
screen-gen describe [type] [--json] [--out catalog.json]
screen-gen fmt screen.json [--check]
screen-gen lint screen.json [--json]
screen-gen edit screen.json --set widgets.kpi-1.value=42 [--unset hud.left] [--dry-run]
screen-gen diff old.json new.json [--json]
screen-gen check screen.json [--data data.json] [--patch patch.json]
screen-gen render screen.json --out dist [--patch patch.json] [--watch] [--no-cache] [--timing --json]
screen-gen deliver screen.json --out dist [--gzip] [--pages] [--zip] [--requirements requirements.json]
screen-gen deliver --check --out dist
screen-gen dev screen.json --out dist [--port 8080]
```

组件共 27 类；字段以本页与 `schemas/screen.schema.json` 为准。
