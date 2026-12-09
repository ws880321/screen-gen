# screen-gen DSL

> 由 `screen-gen docs` 从 schema 与组件注册表生成，请勿手改。
> DSL 版本：`1.0` · schema sha256：`db2661f2098fea28578e48ffe0f7ff3b8ef277a1edc98e7738899967c40a699f`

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
| `titleStyle` | 否 | `tick` / `underline` / `capsule` | 面板标题形态：渐变 tick（默认）/ 下划线 / 胶囊 |
| `density` | 否 | `comfortable` / `compact` | 整屏密度：compact 收紧标题栏、内边距与指标格间距 |
| `decor` | 否 | `auto` / `none` / `grid` / `star` | 舞台装饰：auto 跟随主题（默认）/ none 关闭 / grid 网格 / star 星点 |
| `theme` | 否 | `theme` |  |
| `fx` | 否 | `off` / `calm` / `standard` / `intense` | 效果档位：off 全关 / calm 克制 / standard 标准 / intense 强烈。省略时深色主题 intense、浅色 calm |
| `themePanel` | 否 | `object` | 快捷键呼出的主题/风格面板：面板按钮切换 state 轴上的预生成皮肤状态 |
| `size` | 否 | `object` | 旧字段，等价于 stage.output 但保留兼容；建议使用 stage |
| `hud` | 否 | `hud` |  |
| `header` | 否 | `object` | 顶部标题区布局 |
| `footer` | 否 | `string` | 左下角说明 |
| `footerRight` | 否 | `string` | 右下角说明 |
| `motion` | 否 | `object` | 动效开关 |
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
| `type` | 否 | `kpi` / `chart` / `map` / `rank` / `table` / `metrics` / `progress` / `timeline` / `status` / `list` / `flow` / `hero` / `text` / `custom` / `image` |  |
| `id` | 否 | `string` | 全屏唯一，--data 靠它定位 |
| `title` | 否 | `string` |  |
| `emptyText` | 否 | `string` | 无数据时显示的主文案，默认“暂无数据” |
| `emptyHint` | 否 | `string` | 无数据时的补充说明；单值 null 时也会作为 -- 下方的解释 |
| `emptyTone` | 否 | `ok` / `warn` / `bad` / `info` | 空态语义色：无预警用 ok，无滞后用 ok，接口异常用 warn/bad |
| `icon` | 否 | `alert` / `shield` / `server` / `chart` / `map` / `users` / `database` / `cpu` / `network` / `clock` / `target` / `gauge` | 标题前的六边形图标铭牌（可选） |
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
| `variant` | 否 | `number` / `ring` / `plate` / `odometer` / `compare` | 数字指标形态：number 默认 / ring 环形 / plate 异形底板 / odometer 分格数字 / compare 目标对比 |
| `max` | 否 | `number` | ring 变体的最大值，默认 100 |
| `target` | 否 | `number` | compare 变体的目标值 |

### chart

> 需要标题 · 需要数据 · 最小尺寸 240×150

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"chart"` |  |
| `kind` | 否 | `line` / `area` / `bar` / `bar3d` / `horizontalBar` / `stackedBar` / `stackedHorizontalBar` / `mirrorBar` / `waterfall` / `pie` / `donut` / `radar` / `gauge` / `ring` / `scatter` / `funnel` / `heatmap` / `sankey` / `combo` / `tree` / `sunburst` / `themeRiver` / `candlestick` / `graph` / `bullet` / `treemap` / `wordcloud` |  |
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
| `legend` | 否 | `boolean` |  |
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
| `coord` | 否 | `gcj02` / `wgs84` / `bd09` | 数据坐标系；渲染前统一转成 GCJ-02（内置边界坐标系） |
| `colorBy` | 否 | `value` / `delta` | 区域着色：value 总量（默认）/ delta 同比变化（发散色阶） |
| `deltaGood` | 否 | `boolean` | colorBy=delta 时上升是否为好，默认 false（上升标红） |
| `topChange` | 否 | `integer` | 高亮变化幅度最大的前 N 个区域，默认 0 |
| `basemap` | 否 | `vector` / `none` / `tiles` | 底图：vector 内置边界（默认）/ none 只画数据点线 / tiles 本地 XYZ 瓦片（需 --assets shared，单文件降级 vector） |
| `tiles` | 否 | `string` | 本地 XYZ 瓦片目录（相对 screen.json），仅 basemap=tiles 且 --assets shared 时使用 |
| `tileZoom` | 否 | `number` | 瓦片缩放级别，默认 4 |
| `map3d` | 否 | `extrude` | 伪 3D 拉伸：多层 geo 偏移 + 阴影，纯 2D 离线实现（暂不支持 roam） |
| `province` | 否 | `string` | scope=province 时指定省份（如「北京」「浙江」）；auto 下用于消歧 |
| `points` | 否 | array<`mapPoint`> | 地图上的光斑点位（effectScatter）；城市只需写 {name, value}，坐标用内置表 |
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
| `tooltip` | 否 | `mapTooltip` |  |
| `pieces` | 否 | array<`object`> | 分段 visualMap：ECharts pieces 数组；写入后图例改为分段 |
| `metrics` | 否 | array<`object`> | 地图头部指标切换：regions[].fields 中可切换着色的字段 |
| `shadow` | 否 | `boolean` | false 时关闭地图底色/边界阴影，只保留单层地图 |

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

#### map.ring

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `value` | 否 | number \| string |  |
| `unit` | 否 | `string` |  |
| `label` | 否 | `string` |  |
| `ticks` | 否 | `number` |  |
| `tone` | 否 | `info` / `ok` / `warn` / `bad` |  |
| `color` | 否 | `string` |  |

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

### rank

> 需要标题 · 需要数据 · 最小尺寸 260×180

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"rank"` |  |
| `drill` | 否 | `string` | 点击排行项时写入的状态轴名 |
| `items` | 否 | array<`item`> |  |
| `max` | 否 | `number` |  |

### table

> 需要标题 · 需要数据 · 最小尺寸 320×200

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"table"` |  |
| `columns` | 否 | `tableColumns` |  |
| `rows` | 否 | array<`object`> |  |
| `scroll` | 否 | `marquee` / `paged` / `none` / `auto` | 表格滚动方式：marquee 连续滚动 / paged 翻页 / none 只显示前 N 条 |
| `pageSize` | 否 | `integer` | 每页/当前可见行数 |
| `groupBy` | 否 | `string` | 按字段分组，插入组标题行 |
| `export` | 否 | `boolean` \| `string` |  |
| `rowClick` | 否 | `boolean` \| `object` | 点击表格行打开只读详情抽屉；对象可自定义标题/副标题/说明 |
| `sort` | 否 | `sortSpec` |  |
| `highlight` | 否 | `highlightRule` \| array<`highlightRule`> |  |
| `rowHeight` | 否 | `number` | 表格行高（px），默认 30；窄面板可调到 26–28 放下更多行 |
| `sortable` | 否 | `boolean` | 表头点击本地排序；仅 scroll:"none" 支持 |
| `selected` | 否 | string \| number | 高亮行：与 selectedField 匹配的行加 is-selected（不覆盖 highlight 语义色） |
| `selectedField` | 否 | `string` | 高亮行匹配字段，默认 year |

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
| `linkGroup` | 否 | `string` | 与同组 chart 做悬停联动 |

### progress

> 需要标题 · 需要数据 · 最小尺寸 240×150

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"progress"` |  |
| `items` | 否 | array<`item`> |  |

### timeline

> 需要标题 · 需要数据 · 最小尺寸 240×170

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"timeline"` |  |
| `items` | 否 | array<`item`> |  |

### status

> 需要标题 · 需要数据 · 最小尺寸 240×150

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"status"` |  |
| `items` | 否 | array<`item`> |  |
| `columns` | 否 | `number` |  |

### list

> 需要标题 · 需要数据 · 最小尺寸 280×170

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"list"` |  |
| `items` | 否 | array<`item`> |  |

### flow

> 需要标题 · 需要数据 · 最小尺寸 300×120

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `type` | 是 | `"flow"` |  |
| `items` | 否 | array<`item`> |  |
| `direction` | 否 | `horizontal` / `vertical` | flow 流程方向，默认横向 |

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

## 交互状态

### state.axes.<name>

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `label` | 否 | `string` | 控件分组标题 |
| `control` | 否 | `segment` / `drill` / `chart` | segment 顶栏分段按钮 / drill 地图与排行点击下钻 / chart 图表类目点击切换 |
| `nav` | 否 | `left` / `center` / `right` | segment 轴渲染到顶栏左侧/中间/右侧；左侧默认筛选，中间视图页签，右侧状态 |
| `default` | 否 | string \| number | 默认值，省略时取第一个选项 |
| `backLabel` | 否 | `string` | 下钻轴的返回按钮文字，默认「返回全国」 |
| `cities` | 否 | array<`string`> \| `object` | 子级地市白名单：数组对全部省生效，对象按省名分别指定；用于避免全省地市全部展开 |
| `options` | 是 | array<`string` \| `number` \| `stateOption`> |  |
| `resetDrill` | 否 | `boolean` | 切换该 segment 轴时是否把 drill 轴复位到聚合态；默认 true |

### state.axes.<name>.options[] 对象形式

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `value` | 是 | string \| number |  |
| `label` | 否 | `string` |  |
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
| `titleMaxWidth` | 否 | `number` | 左对齐标题最大宽度 |
| `tabs` | 否 | `below` / `inline` | 状态页签位置：below 默认在标题下方；inline 与左对齐标题同一行 |
| `chips` | 否 | array<`object`> | 头部状态胶囊，如生产/预发、告警数、数据版本 |

#### header.chips

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `label` | 否 | `string` |  |
| `tone` | 否 | `accent` / `ok` / `warn` / `bad` |  |

### motion

| 字段 | 必填 | 类型 | 说明 |
|------|------|------|------|
| `countUp` | 否 | `boolean` | KPI 数字滚动动画，默认开启；prefers-reduced-motion 下自动关闭 |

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
| `preset` | 否 | `deep-space` / `gov-steady` / `light-business` / `industrial-energy` / `carbon-green-energy` / `red-black` / `violet` |  |
| `mode` | 否 | `dark` / `light` |  |
| `chrome` | 否 | `classic` / `hud` | 面板视觉语言：classic 圆角玻璃（默认），hud 切角铭牌 + 括号角 + 刻度轨 |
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
| `font` | 否 | `string` |  |
| `colors` | 否 | array<`string`> |  |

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
| `safeArea` | 否 | `object` | 地图主显示区（px 或 %，相对舞台）；显式写出后，浮层覆盖此区域 check 直接报错。省略则不做遮挡校验（opt-in），推荐值 18.75%/9.63%/62.5%/59.26% |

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

## 主题

规范主题：`deep-space`、`gov-steady`、`light-business`、`industrial-energy`、`carbon-green-energy`、`red-black`、`violet`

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

组件共 15 类；字段以本页与 `schemas/screen.schema.json` 为准。
