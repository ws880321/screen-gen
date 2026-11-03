# screen-gen

把一份 `screen.json` 渲染成可离线运行的 1920×1080 数据大屏。

- 默认输出单文件 `index.html`：ECharts 与中国省级地图内联，双击即开，不联网。
- 可选输出 `Screen.vue`：Vue 3 单文件组件，接入现有前端工程。
- 通用数据读取 `data`：JSON / JSONL / CSV / TSV / `;` / `|` / Markdown 表格 / 问答文本 / xlsx 一次转成统一 `records`。
- `derive`：在 spec 里声明筛选、分组、汇总、比率、排序，表达式安全求值，派生数字审计自动放行。
- `datasets` + `bind`：同一份数据只写一次，多个组件按路径引用；`--data` 换数后自动重算。
- `verify`：校验 + 数据审计 + 渲染 + 可选无头截图，一条命令判断能否交付。
- 命名网格 `grid`：用 `areas` 按名字摆放区域，主图可以跨行/跨列，不用手算嵌套权重。
- 主题可访问性：自动检查 WCAG 对比度，模拟红色盲/绿色盲/蓝色盲，对比度不足直接失败。
- `--assets shared`：ECharts 与地图放到公共 `assets/`，同目录的多个大屏共用一份，单页 HTML 约 40 KB。
- 零运行时依赖，只需要 Node.js ≥ 18。
- 不依赖任何低代码平台、后端服务或 API Key。

## 快速开始

```bash
# 从示例创建
node bin/screen-gen.mjs init demo --example alarm-center

# 校验
node bin/screen-gen.mjs check demo/screen.json

# 渲染到 demo/dist/index.html
node bin/screen-gen.mjs render demo/screen.json --out demo/dist

# 本地预览
node bin/screen-gen.mjs serve demo/dist
```

或者直接：

```bash
node bin/screen-gen.mjs render examples/alarm-center.json --out /tmp/screen
open /tmp/screen/index.html
```

## 命令

| 命令 | 说明 |
|------|------|
| `init <dir> [--example <name>]` | 复制示例到目标目录 |
| `init <dir> --template <name>` | 从布局模板起步（`operations` / `comparison` / `detail`） |
| `data <file> [--format <f>] [--table <n>] [--out <json>]` | 把任意表格/文本/JSON 转成统一 `records` |
| `check <spec> [--data <json>]` | 校验结构、数据、尺寸、主题对比度；0 = 通过 |
| `audit <spec> --source <file> [--data <json>]` | 核对数字是否来自原始数据；0 = 全部可溯源 |
| `verify <spec> [--data <json>] [--audit-source <file>] [--out <dir>] [--screenshot]` | 校验 + 审计 + 渲染（+ 截图），0 = 可交付 |
| `render <spec> [--out <dir>] [--data <json>] [--vue] [--cdn] [--assets shared] [--no-demo] [--require-data] [--audit-source <file>] [--json] [--force]` | 渲染 HTML / Vue |
| `serve <dir> [--port 8080]` | 本地静态预览 |
| `--version` / `version` | 输出版本号 |

示例名：`alarm-center`、`production-monitor`、`city-operations`、`dataset-operations`（数据集 + 绑定）、`named-grid`（命名网格）。模板名：`operations`（运维）、`comparison`（对比）、`detail`（明细滚动）。

## 数据读取与派生

用户给的文件通常不是渲染器要的形状。先统一转成 records：

```bash
node bin/screen-gen.mjs data raw.csv --out data.json
node bin/screen-gen.mjs data records.md --table 1 --out data.json
node bin/screen-gen.mjs data chat.txt --out data.json          # “问题：… + 数据”
node bin/screen-gen.mjs data book.xlsx --out data.json         # 需要系统 unzip
```

支持 JSON、JSONL、CSV/TSV/`;`/`|`、Markdown 表格、问答文本（按 `问题：`/`Q:` 分段）和 xlsx（第一个工作表）。输出：

```json
{ "records": [{ "团队": "甲", "出勤": 10 }], "format": "csv", "count": 1, "fields": ["团队", "出勤"] }
```

汇总、比率和排序在 spec 的 `derive` 里声明，不手算：

```json
{
  "derive": {
    "byTeam": {
      "source": "records",
      "filter": { "问题": "9 月出勤" },
      "groupBy": "团队",
      "sum": { "出勤": "驻地出勤天数", "请假": "请假天数" },
      "compute": { "出勤率": "round({出勤}/({出勤}+{请假})*100,1)" },
      "sort": { "by": "出勤率", "dir": "desc" }
    },
    "chart": { "source": "byTeam", "shape": "series", "category": "团队",
      "series": { "出勤": "出勤", "请假": "请假" } }
  }
}
```

- `filter` / `groupBy` / `sum` / `count` / `avg` / `min` / `max` / `distinct` / `compute` / `select` / `pluck` / `sort` / `limit` / `shape`。
- 表达式只支持四则运算、括号、`{字段}` 与 `round/abs/min/max`，不执行任意代码；除零返回空值。
- 派生结果写入 `datasets`，组件用 `bind` 引用；审计自动放行 derive 算出的数字。

## 数据集与绑定

```json
{
  "datasets": {
    "overview": { "total": 286, "online": 1286 },
    "trend": { "categories": ["00:00", "04:00"], "series": [{ "name": "严重", "data": [3, 5] }] }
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

- 整块绑定 `"bind": "trend"` 要求目标是对象；逐字段绑定写 `{ "字段": "路径" }`。
- 生效顺序：内联字段 → `bind` → `--data.datasets` → `--data` 组件补丁。
- 路径/字段解析失败直接报 `E_BINDING`，不会回退演示数据。

## 共享资源

默认每个 HTML 都内联 ECharts 与中国地图（约 1.1–1.7 MB），适合双击即开。一个站点有多个大屏时，用 `--assets shared` 把资源抽出来共用：

```bash
node bin/screen-gen.mjs render a.json --out dist --name alarm.html --assets shared
node bin/screen-gen.mjs render b.json --out dist --name city.html --assets shared
```

`--name` 只接受 `--out` 内的相对路径（可带子目录），绝对路径或含 `..` 会直接报错。`--vue` 产物自包含，与 `--assets shared` 同用时会自动回退为内联。

产物：

```
dist/
├── alarm.html          # 36 KB
├── city.html           # 36 KB
├── assets/
│   ├── echarts.min.js  # ~1.0 MB，两个页面共用
│   └── china.js        # ~570 KB，有地图时生成
└── screen.json         # 最后一次渲染的合并 spec
```

- HTML 用相对路径 `assets/...` 引用资源，离线双击、`serve` 或任意静态服务器都能用。
- CSP 会自动放行本地脚本（`script-src 'self' file:`），仍然禁止网络请求。
- 资源内容相同不会重复写盘；多个屏幕渲染到同一个 `--out` 即可复用。
- 单个大屏仍然建议用默认内联模式，交付时只有一个文件。

## 目录结构

```
screen-gen/
├── SKILL.md                  # 给智能体看的入口说明
├── bin/screen-gen.mjs        # CLI
├── scripts/
│   ├── render.mjs            # 渲染 HTML / Vue
│   ├── check.mjs             # 校验
│   ├── audit.mjs             # 数据溯源审计
│   ├── data.mjs              # 任意格式 → records
│   ├── verify.mjs            # 校验 + 审计 + 渲染 + 截图
│   ├── serve.mjs             # 预览服务器
│   ├── test.mjs              # 自测
│   └── lib/
│       ├── ingest.mjs        # JSON/JSONL/CSV/表格/问答/xlsx 读取
│       ├── derive.mjs        # 筛选/分组/汇总/表达式求值
│       ├── audit-config.mjs  # spec.audit 配置解析
│       ├── widgets/          # 组件注册表：每类一个定义文件
│       │   ├── index.mjs     # 注册、分发（渲染/演示/校验/审计）
│       │   ├── shared.mjs    # 面板外壳、转义、图表挂载点
│       │   └── kpi.mjs ...   # kpi/stat/chart/map/.../image
│       ├── layout.mjs        # 弹性布局 + 命名网格求解
│       ├── bindings.mjs      # 数据集 / bind 解析与数据补丁
│       ├── schema.mjs        # Schema 字段白名单
│       ├── a11y.mjs          # WCAG 对比度与色觉障碍模拟
│       ├── chart.mjs         # ECharts option
│       ├── themes.mjs        # 9 个主题
│       ├── demo.mjs          # 演示数据调度
│       ├── demo-shared.mjs   # 演示数据语料与随机工具
│       ├── checks-shared.mjs # 校验断言
│       ├── collect-shared.mjs # 审计数值取样
│       ├── styles.mjs        # 大屏 CSS
│       ├── map-names.mjs     # 省份名称归一
│       ├── numbers.mjs       # 数值/单位解析
│       ├── sanitize.mjs      # HTML/SVG 与图片地址净化
│       ├── audit.mjs         # 数字溯源与合计核对
│       └── validate.mjs      # 校验规则（字段白名单取自 schema）
├── references/               # spec / 布局 / 组件 / 主题 / 数据 / 质量
├── schemas/                  # JSON Schema（编辑器补全 / 智能体自检）
├── examples/                 # 5 个完整示例
├── templates/                # 3 个布局模板（operations / comparison / detail）
└── assets/
    ├── echarts.min.js        # ECharts 5.6.0（Apache-2.0）
    └── china.json            # 中国省级 GeoJSON
```

## 新增组件类型

1. 新建 `scripts/lib/widgets/<type>.mjs`，默认导出一个定义对象：
   `type / aliases? / minSize / needsTitle / dataWidget / render / hasData / demo? / validate? / numbers?`。
2. 在 `scripts/lib/widgets/index.mjs` 的 `DEFS` 里 import 并加入数组。
3. 在 `schemas/screen.schema.json` 的 `widget.properties.type.enum` 补上类型。
4. 跑 `node scripts/test.mjs`；注册表与 schema 枚举不同步会直接失败。

渲染、演示数据、校验、审计都从这份定义读取，不需要再改四个 switch。

## 自测

```bash
node scripts/test.mjs
```

CI（`.gitlab-ci.yml`）在 Node 18 与 Node 20 上跑同一套自测，并逐个校验 `examples/*.json`。

覆盖（140 项）：5 个示例离线渲染、主题解析、布局边界、校验规则、数据覆盖、Vue 产物结构与 CDN 模式，以及字符串数值、未知字段、HTML 净化、CSP、运行时错误边界、单位换算与数据审计；数据集绑定覆盖整块/逐字段绑定、`--data.datasets` 覆盖、补丁优先级、坏路径报错与原型链防护；命名网格覆盖跨行列、字符串 areas、px 轨道与非矩形/漏放置报错；主题可访问性覆盖颜色解析、WCAG 对比度、9 个预设主题零警告、浅色主题语义色、色盲模拟与重复色警告；共享资源覆盖外链标签、CSP、无地图场景、默认内联与多屏共用同一 assets 目录；数据读取覆盖 CSV 引号/分隔符、JSONL、Markdown 转义、问答分段、xlsx、字段名与 `--expand` 嵌套 JSON 展开；派生覆盖筛选、分组聚合、表达式白名单/除零/原型链、select→compute→sort 顺序（含混合排序键与空列告警）、危险输出名与 series/object 形状与审计自动放行；表格覆盖走马灯/分页/分组/高亮与容量告警；图表覆盖类目标签全量显示与长名旋转；饼图覆盖圆心居中与窄面板图例堆叠；模板覆盖 `init --template`、`verify` 退出码与截图缺省。

## 安全与严格性

- 未知字段直接报错，不会静默回退到演示数据。
- `bind` 路径与目标字段解析失败同样直接报错；禁止原型链路径。
- 主题文字/语义色与面板对比度低于 3:1 会直接报错；3–4.5:1 给警告，图表系列色低于 3:1 给警告。
- `custom.html/svg` 默认净化（移除 script/iframe/事件属性/脚本协议）；确需原始可信内容时加 `--allow-html`。
- 图片地址只允许 http(s)、data:image、file、blob 和相对路径。
- 产物带 CSP：`connect-src 'none'`，页面不能发起网络请求。
- 图表初始化失败会在原位置显示错误信息，并记录到 `window.__SCREEN_ERRORS__`。
- `--audit-source` 让“数字对不上”成为渲染失败，而不是交付后才被发现。

## 产物

| 文件 | 何时生成 |
|------|----------|
| `index.html` | 总是 |
| `screen.json` | 总是（合并演示数据后的最终 spec） |
| `Screen.vue` | `--vue` |
| `china.json` | `--vue` 且包含地图 |
| `assets/echarts.min.js` | `--assets shared` 且包含图表 |
| `assets/china.js` | `--assets shared` 且包含地图 |

`Screen.vue` 需要宿主工程安装 `echarts`，并按需支持 JSON 导入（Vite 默认支持）。

## 限制

- 只支持中国省级地图，不支持市级。
- 数据是静态的；不内置轮询、WebSocket、接口请求。
- `custom` 组件的 HTML/SVG 默认净化；只有加 `--allow-html` 时才原样插入，且仅用于可信内容。
- 中国地图数据的合规说明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 许可证

本 skill 的代码可自由用于内部与商业项目。第三方资源遵循各自许可证，见 `THIRD_PARTY_NOTICES.md`。
