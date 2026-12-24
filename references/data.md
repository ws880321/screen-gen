# 数据

渲染器不发起任何网络请求。数据要么写进 `screen.json`，要么用 `--data` 传入。

## 三种数据来源

| 场景 | 做法 |
|------|------|
| 用户只描述需求，没有数据 | 省略数据字段，渲染器补确定性演示数据，页脚标注「演示数据」 |
| 用户给了数据（Excel / JSON / 接口返回） | 直接把数据写进组件，或用 `--data data.json` 覆盖 |
| 用户给了接口地址 | **先自己取数**（curl / 脚本），转成 JSON 再传入；大屏本身不联网 |

不允许在产物里写 `fetch`、WebSocket 或 API Key。

## 先把数据变成 records

用户给的文件格式通常不是渲染器要的形状。统一用 `data` 命令转换，不要手工抄表：

```bash
node scripts/data.mjs raw.csv --out data.json
node scripts/data.mjs source-records.txt --out data.json     # 问答文本
node scripts/data.mjs report.md --table 1 --out data.json    # 选第 2 个表格
node scripts/data.mjs book.xlsx --out data.json              # 需要系统 unzip
node scripts/data.mjs qa.xlsx --expand 原始数据 --out data.json   # 单元格里是 JSON 时展开
```

| 格式 | 识别方式 | 说明 |
|------|----------|------|
| JSON | 顶层数组 / `{records|rows|data|items|list}` / 列式对象 | 列式对象会按行合并 |
| GeoJSON | `FeatureCollection` / `Feature` | 属性展开为 records；Point 取坐标，Polygon/MultiPolygon 取环质心，补 `lng`/`lat` |
| JSONL | 每行一个对象 | 允许行尾逗号 |
| CSV / TSV / `;` / `|` | 按首行自动判断分隔符 | 支持引号内逗号、换行、`""` 转义；表头含 `经度/纬度`、`lng/lat`、`longitude/latitude` 时自动补 `lng`/`lat` |
| Markdown 表格 | 表头 + `|---|` 分隔行 | 支持 `\|` 转义；多表用 `--table` 选 |
| 问答文本 | `问题：` / `Q:` 行分段 | 每段里的 JSONL / 表格 / CSV 都收下，记录带 `问题` 字段 |
| xlsx | 第一个工作表 | 调用系统 `unzip`，没有时先另存 CSV |

GeoJSON 与含经纬度列的数据可以直接交给地图，不必先手工转 `points`：

```json
{ "type": "map", "id": "map-main",
  "source": { "source": "records", "layer": "points",
              "lng": "经度", "lat": "纬度", "name": "站点", "value": "排放量", "category": "类型" } }
```

`source.source` 默认 `records`，也可以写 `datasets.xxx`；`layer` 可选 `points` / `heatmap` / `regions` / `pulse`。

输出：

```json
{ "records": [{ "团队": "甲", "出勤": 10 }], "format": "csv", "source": "raw.csv", "count": 1, "fields": ["团队", "出勤"] }
```

- 直接当 `--data` 传入即可：`render screen.json --data data.json`。
- 数值保持原样：`"007"` 不会变成 `7`，`"1,234"`、`"1.2万"`、`"62.7%"` 由 `derive` / `audit` 统一解析。
- 问答文本适合“一段问题 + 一段数据”的聊天记录：先用 `derive.filter` 按 `问题` 选出要分析的那一段。
- 多表、多个问答段会打印警告，提醒用了第几个表 / 合并了多少条。

### 单元格里是 JSON：`--expand`

Excel/问答表常见的形状是「问题 + 一坨 JSON 字符串」，真正的明细埋在这一列里：

```json
{ "用户问题": "各团队9月出勤", "原始数据": "[{\"团队名称\":\"甲\",\"出勤\":19}, …]" }
```

加 `--expand 原始数据` 后，每个数组元素变成一条记录，同一行的其它字段（问题、月份等）会复制过去；同名字段以内层为准，空单元格跳过。展开结果再交给 `derive.groupBy` 分组：

```bash
node scripts/data.mjs 问答数据.xlsx --expand 原始数据 --out data.json
# 输出：records 53 条，fields 变成 用户问题, 团队名称, 员工姓名, 驻地出勤天数, …
```

- 只接受对象或对象数组；非法 JSON、数组里混入标量都会带行号报错，不静默丢数据。
- 展开后字段会变多，用 `derive.select` 只保留要展示的列。
- 不要再为此写 `extract.py` 之类的自定义解析脚本。

## 合成演示数据：screen-gen synth

```bash
screen-gen synth screen.json --out data.json
# 等价：screen-gen data synth screen.json --out data.json
```

- 去掉 `bind` 后复用各组件注册表的 demo 模板，得到字段演示值，再按 `bind` 路径写回嵌套 `datasets`
- 路径里的 `{轴名}` 会按 `state.axes` 的选项展开（如 `metrics.{crop}` → `metrics.all / metrics.a / metrics.b`）
- 整块绑定（`"bind": "trend"`）会收集 `categories/series/items/rows/regions/points/...` 等演示字段
- 已存在于 `spec.datasets` 或由 `derive` 生成的数据集不会被覆盖（derive 路径记录在 `skipped`）
- 可用 `--no-vary` 关闭不同状态展开值的轻微数值变化；`--json` 输出 `datasets/fields/skipped/warnings` 摘要
- 合成结果是确定性演示数据，不保证自动满足业务 `dataRules`；真实数据仍以 `data` / `--data` 或接口为准

## 派生：汇总与比率交给 derive

手工算合计、算比率最容易出错。`records` 落好之后，用顶层 `derive` 在 spec 里声明计算规则：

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
    "teamChart": { "source": "teams", "shape": "series", "category": "团队",
      "series": { "出勤": "出勤", "请假": "请假" } },
    "total": { "source": "teams", "sum": { "出勤": "出勤" }, "shape": "object" }
  }
}
```

- 组件用 `bind` 引用：`{ "value": "total.出勤" }`、`"bind": "teamChart"`、`{ "items": "teams" }`。
- 完整字段（`filter` / `count` / `avg` / `distinct` / `select` / `pluck` / `limit` / `shape`）见 [spec.md](spec.md#派生数据集-derive)。
- `sort.by` 可以写源字段，也可以写 `select` / `compute` 的输出字段：排行榜惯用的 `"select": { "name": "团队", "value": "出勤率" }` + `"sort": { "by": "value", "dir": "desc" }` 会先投影再排序；`limit` 永远在排序之后取前 N。
- 顺序是 `filter → 聚合 → select → compute → sort`。`compute` 引用了不存在的字段、或整列结果都是 null 时会给出警告，不要忽略——那通常意味着字段名写错。`compute` 里写 `select` 之后的字段名（`总驻地出勤天数` 改名成 `驻地出勤` 后写 `{驻地出勤}`），没选中的源字段也能读，算出来的列不会被 select 丢掉。
- `filter` 的值可以写状态轴占位：`"filter": { "stage_id": "{stage}" }`。每个状态各算一份派生；轴值等于 `allKey`（或 `*`）时该条件自动丢弃，聚合态不用另写一份 derive。屏幕没有 `state` 却写了 `{轴名}` 会报错，不会静默当字面量。支持复合写法如 `"area-{province}"`，只有恰好是 `{轴名}` 时才走聚合态丢弃逻辑。
- 表达式只支持四则运算、括号、`{字段}` 和 `round/abs/min/max`，不执行任意代码。
- **不再需要手工把派生值列进 `--audit-allow`**：derive 算出的值会被审计自动放行，手写数字仍逐个核对。
- 需要「全国汇总 + 各省份额」时用 `"shape": "scope"`：以 `national`（`shape: "object"` 的结果）或 `template`（任意对象/数组模板，如 `{k1:{value,delta}}`、趋势 `{categories,series}`、进度 items 数组）为基数，按 `shareBy` 字段的占比缩放 `scale` 路径（支持 `*.value`、`[].value`、`[].max`、`series[].data[]` 等），`carry` 字段原样带出，结果额外包含 `nation` 与 `allKey`（如 `全国`）别名；人均/比率类指标可加 `variation` 做围绕均值的相对波动。配合 `state` 的 `{轴名}` 插值，整屏 KPI/趋势/模型/面板内下钻都可以随省分联动（见 [spec.md](spec.md#交互状态) 和 `examples/state-operations.json`）。
- 需要「全国 → 省 → 市」三层时用 `"shape": "tree"`，见下。

### 树状派生（tree）

省市级联下钻的数据只写一遍，每层都带份额：

```json
{
  "derive": {
    "region": {
      "source": "records",
      "groupBy": ["省份", "城市"],
      "sum": { "token": "token", "users": "users" },
      "shape": "tree",
      "provinceField": "省份",
      "cityField": "城市",
      "allKey": "全部",
      "shareBy": "token",
      "sort": { "by": "token", "dir": "desc" }
    }
  }
}
```

组件绑定（同一套路径随省 / 市切换）：

```json
{ "type": "map", "id": "map-main", "drill": "province", "bind": { "regions": "region.{province}.{city}.regions" } }
{ "type": "kpi", "id": "kpi-token", "bind": { "value": "region.{province}.{city}.token" } }
{ "type": "rank", "id": "rank-main", "drill": "province", "bind": { "items": "region.{province}.{city}.rank" } }
```

- 输出 `{ nation: { 全部: {...} }, 广东: { 全部: {...}, 广州: {...}, 广州市: {...} }, ... }`；省份 / 城市都同时给简称键与全称键。
- 每层带 `sharePct`（占全国）与 `shareOfProvincePct`（占本省），KPI 可直接绑百分数。
- `regions` / `rank` 的 `name` 是地图 / 排行的全称（`广州市`），`short` 是轴值（`广州`）。
- 有地市边界但数据没覆盖的城市补零行，避免切到该市时绑定失败；`regions` 仍只含有数据的城市。
- 地图 Tooltip 要多显示几项指标时，给 tree 节点加 `"carry": ["users", "mau"]`，这些字段会原样挂到 `regions[].fields`；组件上再用 `tooltip.fields` 引用（见 [widgets.md](widgets.md#map)）。
- 只做省级下钻、没有 `city` 轴时，地图的 `regions` 可以绑聚合路径 `"region.{province}.全部.regions"`：选中省份后渲染器会自动换成该省的地市列表并切省图；数据只有「全省」聚合行时保持全国底图并聚焦该省。
- 完整示例：[examples/city-drill.json](../examples/city-drill.json)。

## 数据集与绑定

同一份数据被多个组件使用时，放进顶层 `datasets`，组件用 `bind` 引用：

```json
{
  "datasets": {
    "overview": { "total": 286, "online": 1286 },
    "trend": {
      "categories": ["00:00", "04:00", "08:00"],
      "series": [{ "name": "严重", "data": [3, 5, 9] }]
    }
  },
  "layout": {
    "type": "row",
    "children": [
      { "type": "kpi", "id": "kpi-total", "title": "今日告警", "bind": { "value": "overview.total" } },
      { "type": "chart", "id": "chart-trend", "title": "趋势", "kind": "line",
        "bind": { "categories": "trend.categories", "series": "trend.series" } }
    ]
  }
}
```

- `"bind": "trend"` 是整块绑定，目标必须是对象；`"bind": { "字段": "路径" }` 是逐字段绑定。
- 路径从 `datasets` 根开始，支持 `rows[0].value`；写 `datasets.xxx` 也等价。
- 绑定失败（数据集或路径不存在、字段拼写错误）直接报错，不会悄悄补演示数据。
- 用 `--data` 换数据时，把新值放在 `datasets` 下即可，绑定会自动重算：

```json
{
  "datasets": { "overview": { "total": 312, "online": 1301 } },
  "kpi-total": { "delta": 8.2 }
}
```

- 生效顺序：组件内联字段 → `bind` → `--data.datasets` → `--data` 组件补丁。
- 绑定后的组件算真实数据：`--require-data` 正常通过，页脚写「数据来源：数据集」。

## 数据覆盖文件

```json
{
  "kpi-alarm": { "value": 312, "delta": 8.2 },
  "chart-trend": {
    "categories": ["00:00", "04:00", "08:00", "12:00", "16:00", "20:00"],
    "series": [
      { "name": "严重", "data": [3, 5, 9, 12, 8, 6] },
      { "name": "一般", "data": [10, 16, 24, 31, 22, 18] }
    ]
  },
  "map-region": {
    "regions": [
      { "name": "广东", "value": 86 },
      { "name": "江苏", "value": 72 }
    ]
  }
}
```

- 键是组件 `id`，值会与组件原字段**浅合并**：数组和对象整体替换。
- 也接受 `{ "widgets": { ... } }` 或 `{ "data": { ... } }`。
- 未匹配的 id 会在命令行提示，通常是拼写错误。
- **只覆盖你给出的组件**：没给 id 的组件仍用演示数据，页脚会写「本地 JSON（x/y 个组件），其余为演示数据」。
- 想让某个组件完全使用真实数据，就把它的完整字段（如 `categories` + `series`、`regions`、`rows`）一起传入，不要只改一个数字。
- **不要改用户给的数**：合计/占比对不上时先报告差异，不要为了凑总数或凑 100% 自行改数。只允许做明确可解释的派生计算，并在交付说明里注明。

## 只允许真实数据（用户只给几个模块）

用户明确要求「不要编数据」「只用我给的数据」时：

```bash
node scripts/render.mjs screen.json --data data.json --require-data
```

- `--require-data` 会关闭演示数据：任何缺数据的组件都会让渲染直接失败，并列出组件 id，不会静默编造。
- 只为**有数据的模块**建组件；不要给没数据的模块留空面板。布局按实际组件伸缩，两个模块也能铺满屏。
- 如果确实要保留暂时没数据的模块，改用 `--no-demo`，这些组件会显示「暂无数据」占位，其余正常渲染。
- 两者都不改变页脚规则：严格模式写「数据来源：真实数据」。

## 数据审计（交付前必做）

`--require-data` 只保证「有数据」，不保证「数字没被改」。交付前用 `audit` 把大屏里的每个数字和用户原始数据逐一对一遍：

```bash
# 独立审计
node scripts/audit.mjs screen.json --source user-data.md
node scripts/audit.mjs screen.json --data data.json --source user-data.md
node scripts/audit.mjs screen.json --source user-data.md --json

# 渲染时强制审计：对不上直接失败，不写产物
node scripts/render.mjs screen.json --data data.json --audit-source user-data.md --out dist
```

- 退出码 `0` = 所有数据数值都能在源数据中找到；`1` = 有对不上的数，**不要直接交付**。
- 支持 `"1.2万"`、`"3.6亿"`、`"62.7%"`、`"1,234"`；源数据里的单位写法会同时保留原值与换算值。
- 输出分三类：
  - **不在源数据中**：被改写、补算或编造的数，必须改回用户给的值，或让用户确认。
  - **派生/计算值**：源数据里没有，但能由两个数加减得到（会给出算式，如 `29697 - 21676`）。确认算法正确，并在交付说明里标明「计算值」。
  - **合计对不上**：组件声明了 `total`，或标题含「占比 / 比例 / %」时，分项之和与期望值不一致。
- 想显式放行某个派生值，用 `--allow 8021,20000`；浮点误差用 `--tolerance 0.01`。
- 只审计 `data.json` 也可以：把 `screen.json` 换成 `data.json` 即可。
- 常见触发场景：为了让饼图凑满 100%、为了让分项加起来等于总量、把 86000 悄悄改成 88207。这些都会被 `audit` 抓出来。
- 用户原始数据里的文字描述、表头、年份也会被当成数字来源，所以 `2019`、`100` 这类数不会被误报；真正可疑的是源数据里找不到的具体值。

### 源数据自相矛盾时

有时源表本身就对不上，例如 2023 年 `0–14 岁 23063 + 15–59 岁 86000 + 60 岁及以上 29697 = 138760`，但总人口写的是 `140967`，差 `2207`。

处理原则：

1. **保留源值**：照写 `86000`，不要为了让分段合计等于总人口而倒算出 `88207`。
2. **把差额写出来**：在页脚或交付说明注明「年龄分组合计低于总人口 2207 万（源数据口径差）」。
3. **只有用户明确要求分段与总量对齐时**，才允许做派生计算，且必须在交付说明里写清公式；不要让审计去当这个决策的替代品。

`audit` 的意义是把这个矛盾摆到台面上，而不是替用户消掉它。

## 各组件数据形状

### KPI

```json
{ "value": 286, "unit": "条", "delta": 12.4, "deltaLabel": "较昨日", "spark": [42, 51, 38] }
```

`value` 也可以写成已格式化的字符串，例如 `"1.2万"`、`"62.7%"`。字符串会原样显示，不会被演示数据覆盖；审计会按单位换算后核对（`"1.2万"` → `12000`）。

### 轴类图表（line / area / bar / horizontalBar / stackedBar）

```json
{
  "categories": ["1月", "2月", "3月"],
  "series": [
    { "name": "本期", "data": [120, 132, 101] },
    { "name": "上期", "data": [110, 128, 96] }
  ]
}
```

要求：

- `categories.length` 与每个 `series[i].data.length` 一致。
- 数值必须是 number，不能是 `"120"` 或 `"12%"`。
- 百分比在图表里通常用 0–100 的数值，轴标签由 ECharts 处理。

### 组合图（combo）

```json
{
  "categories": ["1月", "2月", "3月"],
  "series": [
    { "name": "新增", "type": "bar", "data": [120, 132, 101] },
    { "name": "累计", "type": "line", "axis": 1, "smooth": true, "data": [120, 252, 353] }
  ],
  "axisName": ["新增（个）", "累计（个）"]
}
```

`type` 取 `bar` / `line` / `area`，`axis` 取 `0`（左轴）/ `1`（右轴），`stack` 同名堆叠。把整份 `{ categories, series }` 放进 `datasets`，系列上的 `type/axis/smooth` 会随 `bind` 一起生效。

### 饼 / 环 / 漏斗

```json
{
  "items": [
    { "name": "数据库", "value": 38 },
    { "name": "网络", "value": 26 },
    { "name": "应用", "value": 21 }
  ]
}
```

### 雷达

```json
{
  "indicators": [
    { "name": "性能", "max": 100 },
    { "name": "可用性", "max": 100 }
  ],
  "series": [
    { "name": "本月", "data": [94, 91] },
    { "name": "上月", "data": [89, 88] }
  ]
}
```

每个系列的 `data` 长度必须等于 `indicators` 长度。

### 散点

```json
{
  "xName": "响应时间(ms)",
  "yName": "成功率(%)",
  "series": [
    { "name": "样本", "data": [[120, 99.2], [180, 98.7], [240, 97.9]] }
  ]
}
```

### 表格

```json
{
  "columns": [
    { "key": "name", "label": "名称" },
    { "key": "value", "label": "数值", "align": "right" }
  ],
  "rows": [
    { "name": "订单中心", "value": 128 }
  ]
}
```

`rows` 里多余的键不会显示；`columns` 里缺少的键会显示为空。

### 地图

```json
{
  "regions": [
    { "name": "北京", "value": 42 },
    { "name": "内蒙古", "value": 18 },
    { "name": "香港", "value": 6 }
  ]
}
```

省级名称可以是简称或全称，渲染器会归一化。支持的省份：

```
北京 天津 河北 山西 内蒙古 辽宁 吉林 黑龙江
上海 江苏 浙江 安徽 福建 江西 山东 河南 湖北 湖南
广东 广西 海南 重庆 四川 贵州 云南 西藏 陕西 甘肃
青海 宁夏 新疆 台湾 香港 澳门
```

进入省内视图后，`regions` 写地市名（简称或全称）即可，底图由 `state` 的 `province` / `city` 轴自动切换。城市光斑（`points`）可以直接写城市名和数值：

```json
{
  "points": [
    { "name": "深圳", "value": 86 },
    { "name": "成都", "value": 64 },
    { "name": "某园区", "value": [104.06, 30.66, 40] }
  ]
}
```

内置坐标表覆盖各省常用城市与直辖市/特别行政区本身；表里没有的名字写 `[经度, 纬度, 数值]`，否则会被丢弃并在 `check` 中提示。城市名有歧义时加 `"province": "广东"`。

地市边界内置 33 份省级文件（`assets/provinces/`），无需联网；台湾暂无边界。省市级联的地图数据用上面的 `shape: "tree"` 派生，`regions` 绑定 `region.{province}.{city}.regions`。

图表数据形状（包括组合图的 `series[].type/axis`）见 [widgets.md](widgets.md#图表)。

## 常见数据转换

### 时间序列对齐

多个系列的时间点必须一致。先取并集，再对缺失点补 0 或 `null`（ECharts 会断线）。

### 占比归一

如果原始数据是数量不是百分比，直接传数量即可；饼图会自动算百分比。

### 数值太大

超过 5 位的数字建议在 KPI 上用「万 / 亿」单位，图表轴由 ECharts 自动缩写。

### 状态映射

把接口里的状态码映射成组件认识的值：

| 原始值 | status | list level |
|--------|--------|------------|
| 0 / normal / 正常 | `online` | `info` |
| 1 / running / 运行中 | `running` | `info` |
| 2 / warning / 告警 | `warning` | `minor` / `major` |
| 3 / error / 故障 | `error` | `critical` |
| -1 / offline / 离线 | `offline` | `major` |

## 演示数据

不传数据时自动补齐，规则是确定性的（按组件 id 播种），同一份 spec 每次渲染结果一致。

显示演示数据的页面，页脚会写「演示数据 · 用 --data 替换为真实数据」。交付给用户前，**要么替换真实数据，要么明确说明是演示数据**。

用 `--no-demo` 可以关闭补齐；此时缺数据的图表会是空图，适合严格校验场景。

## 数据体检 / 契约 / 差异（v8）

```bash
node bin/screen-gen.mjs data inspect raw.csv --out profile.json --md profile.md
node bin/screen-gen.mjs data contract raw.csv --contract contract.json --json
node bin/screen-gen.mjs data diff old.json new.json --key id --out diff.json
```

- **inspect**：字段类型推断（number/date/boolean/string/mixed/empty）、空值率、唯一值、数值范围、日期范围、主键候选、重复行、健康分与告警。
- **contract**：`{ minRows?, maxRows?, unique?: ['id'], allowExtra?, fields: { 字段: { type, required, nullable, min, max, enum } } }`；`check --data-contract contract.json` 与 `deliver --data-contract` 会把它作为校验门禁（错误阻断、契约外字段告警）。
- **diff**：指定 `--key` 做行级增/删/改（字段前后值）与字段结构变化；未指定时自动尝试 id/key/name 等唯一字段，否则按整行比较并给出提示。

## derive 新算子（v8）

```json
{
  "derive": {
    "monthly": {
      "source": "records",
      "lookup": { "大区": { "from": "省份", "dataset": "dim", "key": "省份", "value": "大区", "default": "其他" } },
      "bucket": { "月份": { "from": "日期", "unit": "month" }, "季度": { "from": "日期", "unit": "quarter" } },
      "filter": { "月份": "{period}" },
      "groupBy": ["大区", "月份"],
      "sum": { "销售额": "销售额" },
      "window": {
        "环比": { "field": "销售额", "op": "pctChange", "orderBy": "月份", "partitionBy": "大区" },
        "累计": { "field": "销售额", "op": "cumsum", "orderBy": "月份", "partitionBy": "大区" },
        "移动均值": { "field": "销售额", "op": "movingAvg", "orderBy": "月份", "size": 3 },
        "排名": { "field": "销售额", "op": "rank", "partitionBy": "月份" },
        "占比": { "field": "销售额", "op": "share", "partitionBy": "月份" }
      },
      "sort": [{ "by": "月份" }, { "by": "大区" }]
    },
    "top5": { "source": "monthly", "topN": { "by": "销售额", "n": 5, "labelField": "大区", "otherLabel": "其他", "sumFields": ["销售额"] } }
  }
}
```

- `lookup`：维表映射（`map` 字典或 `dataset` 维表数组），在过滤/分组前补充到源行，分组输出也会带上维表列。
- `bucket`：日期分桶 `day | week | month | quarter | year | hour`（支持 `YYYY-MM-DD`、`YYYY年M月D日`、`YYYYMMDD`、时间戳/Excel 序列号）。
- `window`：`pctChange` 环比 / `change` 变化 / `ratio` 比率 / `cumsum` 累计 / `movingAvg` 移动平均 / `rank` 排名 / `share` 占比 / `runningMax` / `runningMin`；支持 `partitionBy` / `orderBy` / `offset` / `size` / `digits`。
- `topN`：按 `by` 取前 N，其余行合并为 `otherLabel` 行（`sumFields` 求和）。
- 可观测：`node bin/screen-gen.mjs derive screen.json --data data.json --explain` 输出每个派生集的输入/输出行数、步骤、耗时与告警；`applyDerives(..., { trace })` 同样返回 trace。
