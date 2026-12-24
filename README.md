# screen-gen

把一份 `screen.json` 渲染成可离线运行的 1920×1080 数据大屏。

- 默认输出单文件 `index.html`：ECharts 与中国省级地图内联，双击即开，不联网。
- 可选输出 `Screen.vue`：Vue 3 单文件组件，接入现有前端工程。
- 通用数据读取 `data`：JSON / JSONL / CSV / TSV / `;` / `|` / Markdown 表格 / 问答文本 / xlsx 一次转成统一 `records`。
- `derive`：在 spec 里声明筛选、分组、汇总、比率、排序，表达式安全求值，派生数字审计自动放行。
- `datasets` + `bind`：同一份数据只写一次，多个组件按路径引用；`--data` 换数后自动重算。
- `verify`：校验 + 数据审计 + 渲染 + 可选无头截图，一条命令判断能否交付；截图自动优先用本机 Playwright headless shell（约 2–5 秒），没有时回退系统 Chrome，也可用 `CHROME_PATH` 指定。
- 命名网格 `grid`：用 `areas` 按名字摆放区域，主图可以跨行/跨列，不用手算嵌套权重。
- 环绕容器 `orbit`：中心主图 + 按角度均分的环绕小卡，自动避让重叠、画连接线；放不下时退化为栅格并告警。
- 中心件 `hero`：纯 CSS/SVG 的 `ring` / `orb` / `pedestal` 视觉锚点，支持中心 label/value 与下弧排列的 `tabs`（点击写入 `state` 轴）；`fx=off` / `?still` / reduced-motion 自动静态化。显式 `hero` 会驱动自动布局选 `hero-orbit` 并生成环绕树。
- 满屏舞台 `stage`：`base` 地图/主视觉铺满内容区（`bleed`），`overlay` 用 px 或 % 的 `rect` 压浮层，`panel: translucent/none` 控制底板；适合 GIS 一张图与数字孪生，示例 `examples/stage-command.json`。
- 迷你指标格 `metrics`：一个面板并排 4–6 项（`columns` 2×3 / 3×2），值 + 单位 + 涨跌语义色；整屏或组件级 `density: "compact"` 可进一步收紧。
- 自适应布局：顶层平铺 `widgets` 并写 `"layout": "auto"`（或省略 `layout`），按组件集合从 7 个配方里选型，输出 `layoutRecipe` 解释原因；显式 `layout` 始终优先，`--layout <id>` 可强制配方。
- 交互状态 `state`：系统/周期切换、地图与排行下钻、主题切换、hash 深链；图表类目点击用 `control: "chart"` 轴 + `stateAxis` 联动过滤，`derive.filter` 支持 `{轴名}` 插值；省/市 drill 轴支持 `provinces` / `cities` 白名单收窄状态组合；选项写 `layout` 可在同一页整块切换到另一套排布。
- 表格导出 / 行详情：`export` 一键下载当前状态的 CSV，`rowClick` 打开只读详情抽屉并复制口径；离线实现，不手写脚本。
- 省市级联下钻：内置 33 份省级地市边界，`province` / `city` 两个 drill 轴联动过滤地图、KPI、图表与排行；只有 `province` 轴时，地图也会按树状数据自动切省图并跟随当前省份；默认 HTML 只内联实际用到的省，`--assets shared` 按省拆成 `province-<adcode>.js` 懒加载。
- 组合图 `kind: "combo"`：系列自声明 `type: bar|line|area`、`axis: 0|1`、`stack`、`smooth`，柱 + 双轴折线、堆叠柱 + 总量折线都写同一份 JSON。
- 更多表达：伪 3D 柱 `kind: "bar3d"`、横向 100% 堆叠 `stackedHorizontalBar`、人口金字塔 `mirrorBar`、增减瀑布 `waterfall`、半圆仪表盘 `"half": true`、整圆环仪表 `ring`、标题栏涨跌标 / 状态胶囊、流程流转 `flow` 组件（横向/纵向、状态色与流转量）、地图点位按权重标 Top-N 名称。
- 设计系统：宋体标题、等宽窄体数字、手写版 KPI 卡片（标签置顶 + 大号数字 + 涨跌胶囊 + 左侧强调条 + 火花线）、面板编号与四角标、hover / 焦点态、入场动效；`prefers-reduced-motion` 自动降级。
- 效果档位 `fx`：`off` / `calm` / `standard` / `intense` 统一控制描边流光、星点、光晕、外框与图表发光；深色默认 `intense`、浅色默认 `calm`，`?still` 仍可临时冻结。个别面板用 `"chrome": false` 去掉装饰但保留面板与标题。
- 视觉语言 `theme.chrome`：`classic`（默认圆角玻璃）或 `hud`（斜切翼板、梯形光台、面板切角与四角括号、斜切编号铭牌、刻度轨、KPI 光台基座）；只改装饰，不动配色与布局，全部 CSS 伪元素实现。
- 地图点位：`{ "name": "深圳", "value": 86 }` 自动查内置城市坐标，省分视角下显示城市光斑与标签；告警热点用 `pulse`（主题异常色 + 更快涟漪，独立系列），城市间流光用 `links`。
- GIS 增强：`roam` 缩放平移（右下角控制条）、`heatmap` 热力、`callout` 常驻标注 + 引线、`links[].curve` 弧线、`points[].category` 分类配色、`coord: "wgs84" | "bd09"` 自动转 GCJ-02、`basemap: "none"` 只画数据层、`map3d: "extrude"` 多层 geo 伪 3D 拉伸、`colorBy: "delta"` 同比发散色阶 + Top 变化描边、地图 hover 联动排行；`source` 可直接把 records 字段映射成点位/热力/区域；`basemap: "tiles"` 支持本地 XYZ 瓦片（render 需 `--assets shared`，deliver 自动打包，单文件降级 vector）。
- KPI 数字滚动：只动数值、保留前后缀与小数位，`countUp: false` / `motion.countUp: false` 可关闭，`prefers-reduced-motion` 下自动静止。
- 动画版 `render --motion`：额外输出 `index.motion.html`，自动播放一次外框/标题/面板边框/KPI/排行/图表/地图入场；笔尖跟随与手绘抖动默认开启，`motion.pen` / `motion.rough` 可关闭。静态 `index.html` 不受影响，`verify`/截图/评分仍只读它。
- KPI 五种形态：`kpi.variant` 支持 `number` / `ring` / `plate` / `odometer` / `compare`，矮卡片自动回退；`compare.target` 参与数字审计；示例 `examples/kpi-variants.json`。
- 高级图表：`chart.kind` 新增 `tree` / `sunburst` / `treemap` / `themeRiver` / `candlestick` / `graph` / `bullet`；层级用 `hierarchy`，拓扑用 `nodes` + `links`；示例 `examples/advanced-charts.json`。
- 头部增强：`header.tabs:{position:"auto", style:"underline"}` 让渲染器按标题/HUD 宽度自动选 `right-of-title` / `below-title` / `split`；兼容旧字符串 `"inline"` / `"below"` / `"split"` / `"bottom"`；`header.chips` 在右上角放生产/告警/版本状态胶囊；示例 `examples/header-inline.json`。
- 主题可访问性：自动检查 WCAG 对比度，模拟红色盲/绿色盲/蓝色盲，对比度不足直接失败。
- `--assets shared`：ECharts 与地图放到公共 `assets/`，同目录的多个大屏共用一份，单页 HTML 约 140 KB。
- 组件 / 主题目录：`render --showcase`（或 `init <dir> --showcase`、`showcase <dir>`）从组件注册表与主题预设自动生成 `index.html` 目录页、22 类组件目录页与 10 套主题预览，全部离线可用，可作为选型与视觉演示。
- 100 需求验证台账：`scripts/bench.mjs` 把「需求原文 → screen.json → 产物 → screen-score 评分 → 耗时/token」收进同一个项目目录，并生成统一页面 `benchmarks/index.html`；用于纵向对比 skill 版本与退化点，流程见 [benchmarks/README.md](benchmarks/README.md)。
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

# 实时网关：接口变化后页面自动刷新（token 只放服务端）
node bin/screen-gen.mjs serve demo/screen.json --out demo/dist --live \
  --source https://api.example.com/dashboard/snapshot --interval 60

# 客户端 live：静态产物自己拉同源接口（无需网关）
# spec 里写 live.mode:"client" + endpoint，然后：
node bin/screen-gen.mjs render demo/screen.json --out demo/dist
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
| `init <dir> --showcase` | 生成组件 / 主题预览目录到目标目录 |
| `describe [type] [--json] [--out catalog.json]` | 从 schema + 注册表生成组件字段目录 |
| `docs [--out docs/dsl.md] [--stdout]` | 生成 DSL 规范文档（字段表来自 schema） |
| `fmt <spec> [--check] [--out <file>]` | 规范化键序 / 缩进；`--check` 只检查 |
| `lint <spec> [--data <json>] [--json]` | 输出稳定规则码（DSL001–DSL060） |
| `edit <spec> --set <path>=<value> [--unset <path>] [--dry-run]` | 按路径修改（支持 `widgets.<id>.<field>`），原子写 + `.bak` |
| `diff <old> <new> [--json]` | 结构化 diff（忽略键序，数组按 id 匹配） |
| `data <file> [--format <f>] [--table <n>] [--out <json>]` | 把任意表格/文本/JSON 转成统一 `records` |
| `check <spec> [--data <json>] [--patch <json>] [--requirements <json>] [--layout <id>]` | 校验结构、数据、尺寸、主题对比度；0 = 通过 |
| `audit <spec> --source <file> [--data <json>]` | 核对数字是否来自原始数据；0 = 全部可溯源 |
| `verify <spec> [--data <json>] [--requirements <json>] [--audit-source <file>] [--out <dir>] [--screenshot] [--motion] [--probe] [--rendered] [--interaction] [--timing]` | 校验 + 需求门禁 + 审计 + 渲染（+ 截图 / 动画版校验 / 视觉探针 / 渲染态 / 交互冒烟），0 = 可交付 |
| `render <spec> [--out <dir>] [--data <json>] [--patch <json>] [--requirements <json>] [--vue] [--motion] [--cdn] [--assets shared] [--no-demo] [--require-data] [--audit-source <file>] [--layout <id>] [--split-views [--view-axis <name>]] [--timing] [--watch] [--no-cache] [--json] [--force]` | 渲染 HTML / Vue；需求门禁未通过默认拒绝渲染；`--split-views` 按视图拆成多个 HTML + 入口页；`--motion` 额外产出自动播放一次的动画版 |
| `probe --screenshot <png> [--spec screen.json] [--json]` | 视觉探针；传 `--spec` 时按布局语境过滤主视觉暗区/组件内文字/低置信浮层/页脚带裁切误报 |
| `migrate <spec\|目录...> [--motion brush\|scan\|fade\|auto] [--no-motion] [--write] [--check] [--json]` | 批量迁移旧 `screen.json`：版本/主题别名/`motion` 画笔动画/`footerRight` 版本号；默认 dry-run |
| `gallery <案例根目录> [--out <overview.html>] [--title <标题>] [--json]` | 从 manifest / 目录扫描生成离线案例总览页（搜索/筛选/标准版 + 画笔动画版入口） |
| `upgrade <spec\|目录...> [--motion brush\|scan\|fade\|auto] [--no-motion] [--no-render] [--check] [--jobs N] [--json]` | 一条命令迁移旧 spec 并重新渲染最新版 + 画笔动画版；`--check` 用于 CI 检测待升级；`--jobs N` 批量并行渲染 |
| `cache stats\|prune\|clean [--dir .screen-cache] [--max-age-days N] [--max-entries N] [--dry-run] [--json]` | 维护增量渲染缓存：统计条目/体积，按年龄或数量上限清理，`clean` 清空 |
| `synth <screen.json> [--out data.json] [--no-vary] [--json]` | 按 `bind` 路径（含状态轴占位符）复用组件 demo 模板合成 `data.json`，跳过 derive 输出；也可用 `data synth` |
| `deliver <spec> [--out <dir>] [--data <json>] [--patch <json>] [--requirements <json>] [--audit-source <file>] [--gzip] [--pages] [--zip] [--check] [--screenshot] [--split-views [--view-axis <name>]] [--json]` | 校验 + 门禁 + 审计 + 渲染，产出 manifest / audit / README / 可选 gzip、分页与 zip |
| `deliver --check [--out <dir>]` | 复核交付包：manifest 哈希、外链、eval/new Function、CSP |
| `dev <spec> [--out <dir>] [--port 8080]` | watch 重渲染 + 本地预览 |
| `render --showcase [--out <dir>]` | 生成组件 / 主题预览目录（无需输入 spec） |
| `case-index scan <dir>` / `case-index annotate <overview.html> --root <dir>` | 扫描案例动画版并给已有总览补「动画版」入口 |
| `showcase [dir] [--out <dir>] [--json]` | 同上的独立命令，默认输出 `dist/showcase` |
| `serve <dir> [--port 8080]` | 本地静态预览 |
| `serve <spec> --out <dir> --live [--brief] [--source <url\|file\|api>]... [--interval 60] [--history 20] [--port 8080]` | 同源实时网关：定时取数 → 重建；`--source` 可重复，多源并发合并（datasets 深合并、records 拼接）；页面经 SSE `/live/events`（或轮询 `/live/version` + ETag）自动刷新；失败保留 last-good |
| `live <spec> [--out <dir>] [--brief] [--source <url\|file\|api>]... [--interval 60] [--history 20] [--once]` | 实时网关独立入口；`--once` 只重建一次（cron）；最近 N 份变化的快照写 `<out>/live/history/`，最新一份写 `<out>/live/snapshot.json` |
| `--version` / `version` | 输出版本号 |

示例名：`alarm-center`、`production-monitor`、`city-operations`、`dataset-operations`（数据集 + 绑定）、`named-grid`（命名网格）、`state-operations`（状态切换 + 省分下钻）、`system-switch`（同页整块换系统 + 城市光斑）、`city-drill`（省市级联下钻 + 组合图 + 树状派生）、`hud-command`（`chrome: "hud"` 视觉语言）、`auto-layout`（顶层 `widgets` + `layout: "auto"` 自动选型）、`orbit-command`（`orbit` 环绕容器 + 连接线）、`hero-orbit`（`hero` 中心件 + 自动布局环绕 + 平台切换 tabs）、`emergency-command`（`red-black` 主题 + 地图 `pulse` / `links`）、`violet-launch`（`violet` 主题 + `hero` 环绕）、`stage-command`（`stage` 满屏地图 + roam/热力/标注引线）。模板名：`operations`（运维）、`comparison`（对比）、`detail`（明细滚动）、`bento`（不规则 Bento 网格）、`hero-rails`（中心主视觉 + 四周栏）、`video-panel`（视频面板）、`tech-command`（拓扑 + 旭日 + 河流 + 子弹 + K 线）、`carbon-command`（碳排综合态势）、`rail`（左轨 + 主画布）、`group-command`（集团经营驾驶舱）。

### 需求门禁（R1 完全覆盖）

给了需求清单时，`check` / `render` / `verify` 都可以加 `--requirements requirements.json`：

```bash
node bin/screen-gen.mjs check screen.json --requirements docs/quality/requirements-map.json
node bin/screen-gen.mjs render screen.json --out dist --requirements docs/quality/requirements-map.json
```

字段名与聚合规则对齐 `screen-score`：每条 `must` 需求必须 `full`，`partial` / `none` 均不通过。检查类型共 9 种：`component`、`field` / `text`、`textExact`、`slot`、`boundTitle`、`source`、`state`、`manual`；字段与判定见 [references/brief.md](references/brief.md#检查类型与判定)。已知差异：给了 `--data` 时 `text` / `field` 会同时搜索数据文件，screen-score 只搜结果文档；组件池会摊平 `stage` / `orbit` 与状态布局。未通过时退出码 1，`render` / `verify` 默认不产出 HTML，加 `--force` 可先看画面。

`check` / `verify` 还支持把结果落盘，字段与 screen-score 的 `coverage.json` 对齐：`--requirements-out coverage.json`（机读，含 `substantiveCoverageRate` / `repairInstructions` / `blocking`）和 `--requirements-md report.md`（人读报告）。需求清单自身的结构问题（空 `checks`、未知检查类型、空 `terms`、缺 `axis`）以 ⚠ 提示输出，不影响退出码。

## 二次修改与交付

```bash
# 按路径改，写入前校验；--dry-run 只看 diff
node bin/screen-gen.mjs edit screen.json --set widgets.kpi-1.value=42 --set 'hud.left=实时监控'
node bin/screen-gen.mjs edit screen.json --set title=新标题 --dry-run

# 比较两个版本（忽略键序，数组按 id 匹配）
node bin/screen-gen.mjs diff old.json new.json --json

# spec 补丁：优先级最高，可改结构/标题/主题
node bin/screen-gen.mjs render screen.json --patch patch.json --out dist
```

`patch.json` 支持 `$set`（路径→值）、`$unset`（路径数组）、`$merge`（数组按 `id` 合并字段、新 id 追加）。路径可用 `widgets.<id>.<field>`，不依赖数组下标。

交付打包：

```bash
node bin/screen-gen.mjs deliver screen.json --out dist --gzip --requirements requirements.json
```

产出 `index.html`、`screen.json`、`audit.json`、`manifest.json`、`README.txt`；有需求清单时加 `coverage.json` / `report.md`，`--gzip` 额外产出 `index.html.gz`。`manifest.json` 记录 DSL 版本、schema 哈希、主题、组件/图表数量、数据来源、生成时间（只进 manifest）和每个产物的 `sha256` + 字节数。

- `--pages`：按 `state` 分页轴写出 `page-<key>.html`
- `--zip`：调用系统 `zip` 打包（不可用时保留目录并警告）
- `deliver --check --out dist`：复核 manifest 哈希、HTML 外链、`fetch`/`WebSocket`、`eval`/`new Function` 与 `connect-src`（离线要求 `'none'`；client live 允许 `'self'` 与同源 `fetch`）

开发循环：`screen-gen dev screen.json --out dist --port 8080`。渲染默认使用 `.screen-cache/` 增量缓存（`--no-cache` 关闭，`--cache-dir` 指定），缓存命中与全量渲染逐字节一致；`render --watch` 监听 spec/data/patch 变更。

## 与 screen-score 衔接

screen-gen 的 spec 可以转成 screen-score 需要的 `result.json`，并合并多页 layout 做 R1 覆盖检查：

```bash
node bin/screen-gen.mjs render screen.json --out dist
node scripts/score-result.mjs screen.json [--data data.json] --out score/result.json --coverage-spec score/coverage-screen.json
python3 <screen-score>/scripts/coverage_check.py --requirements requirements-map.json --result score/coverage-screen.json --screen --out score/coverage.json
python3.10 <screen-score>/scripts/generation_gate.py --result score/result.json --coverage score/coverage.json --screenshot dist/screen.png --out score/gate.json
```

`generation_gate.py` / `screenshot_probe.py` 需要带 numpy + Pillow 的 Python（本机为 `python3.10`）。

## 视觉回归与决策任务

```bash
# 首次建立基线（或确认改版）
node scripts/visual-check.mjs --baseline demo/score-suite/visual-baseline --current demo/score-suite/visual-current --accept

# 发布前对比；默认遮罩顶栏动态日期/时钟
node scripts/visual-check.mjs --baseline demo/score-suite/visual-baseline --current demo/score-suite/visual-current --out visual-report.json
```

退出码 0 = 通过；差异超过阈值（默认 0.2%）时退出 1，并输出差异 bbox。人工验收方法见 [docs/design/decision-tasks.md](docs/design/decision-tasks.md)。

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
- **省市级联**用 `"shape": "tree"`：`groupBy: ["省份", "城市"]` 生成 `全国 → 省 → 市` 三层，每层都带份额字段（`sharePct` / `shareOfProvincePct`），省份 / 城市同时给简称与全称键，组件按 `"bind": { "regions": "region.{province}.{city}.regions" }` 引用。写法见 [references/data.md](references/data.md#树状派生-tree) 与 `examples/city-drill.json`。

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
│   ├── echarts.min.js        # ~1.0 MB，两个页面共用
│   ├── china.js              # ~570 KB，有地图时生成
│   └── province-440000.js    # 地市边界分片，进入该省时才按需加载
└── screen.json               # 最后一次渲染的合并 spec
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
│   ├── serve.mjs             # 预览服务器（--live 委托 live.mjs）
│   ├── live.mjs              # 同源实时网关：定时取数 → 重建 → 版本轮询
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
│       ├── themes.mjs        # 10 套主题预设（含旧 id 别名）
│       ├── demo.mjs          # 演示数据调度
│       ├── demo-shared.mjs   # 演示数据语料与随机工具
│       ├── checks-shared.mjs # 校验断言
│       ├── collect-shared.mjs # 审计数值取样
│       ├── styles.mjs        # 大屏 CSS（宋体标题 / 等宽数字 / 焦点态）
│       ├── map-names.mjs     # 省份名称归一
│       ├── geo-index.mjs     # 地市边界索引与简称↔全称解析
│       ├── city-points.mjs   # 内置城市坐标（地图光斑）
│       ├── numbers.mjs       # 数值/单位解析
│       ├── sanitize.mjs      # HTML/SVG 与图片地址净化
│       ├── audit.mjs         # 数字溯源与合计核对
│       └── validate.mjs      # 校验规则（字段白名单取自 schema）
├── references/               # spec / 布局 / 组件 / 主题 / 数据 / 质量
├── schemas/                  # JSON Schema（编辑器补全 / 智能体自检）
├── tools/prepare-geo.mjs     # 一次性构建地市边界（DataV GeoAtlas → assets/provinces）
├── examples/                 # 14 个完整示例
├── templates/                # 3 个布局模板（operations / comparison / detail）
└── assets/
    ├── echarts.min.js        # ECharts 5.6.0（Apache-2.0）
    ├── china.json            # 中国省级 GeoJSON
    └── provinces/            # 33 份省级地市边界（index.json + <adcode>.json）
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

覆盖（439 项）：14 个示例离线渲染、自动布局选型（6 类组件集的配方判定、`--layout` 强制、省略/`"auto"` 触发、显式布局不介入、`layout` 与 `widgets` 冲突报错、组件不丢失 + 补充区告警）、环绕容器（中心 + 环绕项不重叠、连接线、空间不足退化栅格并提示、缺 center/ring 报错、flatten 计入组件池）、中心件 hero（ring/orb/pedestal 视觉层、弧形 tabs 轴绑定与选中同步、无 state 提示、未知 variant/轴/选项报错、显式 hero 驱动 hero-orbit 自动布局、hero-orbit 示例环绕渲染）、地图增强（`pulse` 独立告警热点系列与主题异常色、`links` 飞线解析与端点告警、pulse/links 端点告警字段）、主题解析、布局边界、校验规则、数据覆盖、Vue 产物结构与 CDN 模式，以及字符串数值、未知字段、HTML 净化、CSP、运行时错误边界、单位换算与数据审计；数据集绑定覆盖整块/逐字段绑定、`--data.datasets` 覆盖、补丁优先级、坏路径报错与原型链防护；命名网格覆盖跨行列、字符串 areas、px 轨道与非矩形/漏放置报错；主题可访问性覆盖颜色解析、WCAG 对比度、10 个预设主题零警告、`red-black`/`violet` 独立预设、旧 id 别名解析、浅色主题语义色、色盲模拟与重复色警告；共享资源覆盖外链标签、CSP、无地图场景、默认内联与多屏共用同一 assets 目录；数据读取覆盖 CSV 引号/分隔符、JSONL、Markdown 转义、问答分段、xlsx、字段名与 `--expand` 嵌套 JSON 展开；派生覆盖筛选、分组聚合、表达式白名单/除零/原型链、select→compute→sort 顺序（含混合排序键与空列告警）、危险输出名与 series/object 形状与审计自动放行；表格覆盖走马灯/分页/分组/高亮与容量告警；图表覆盖类目标签全量显示与长名旋转；饼图覆盖圆心居中与窄面板图例堆叠；模板覆盖 `init --template`、`verify` 退出码与截图缺省；交互状态覆盖状态矩阵展开、组件池去重、`{轴名}` 插值、图表补丁结构、HUD/主题按状态覆盖、hidden 显隐占位、整块换布局（`layout` 覆盖、组件 id 跨布局复用、运行时 `ids` 重建）、跨状态 `--require-data` 检查、Vue 产物注入与错误定位；地图覆盖内置城市坐标解析与未知城市丢弃；KPI 覆盖数字拆分（前缀/后缀/小数位）、`countUp:false` 与 `motion.countUp:false`、reduced-motion 降级；地市边界覆盖 33 省索引、简称↔全称、直辖市 district 与未知名称；省市级联覆盖父轴收窄选项、树状展开（不做全量笛卡尔积）、内联只收录引用省份、省图切换与地市聚焦、城市状态过滤 KPI/排行、只有省轴时地图自动跟随省份、shared 分片命名与懒加载；树状派生覆盖三层结构、份额与全称别名、无数据城市补零、缺字段报错；组合图覆盖双 Y 轴、堆叠柱 + 总量折线、area 转面积折线、序列化无函数与类型/轴号校验；镜像柱 / 横向 100% 堆叠 / 瀑布覆盖双坐标区与反向轴、百分比归一化与末段标注、底座累加与起止通顶柱以及序列化；伪 3D 柱 / 半圆仪表 / 流程组件 / 地图 Top-N 标签覆盖顶盖系列、角度与容量、方向校验和标签取舍；图表点击轴覆盖 `control:"chart"` 与 `stateAxis` 绑定、类目名反查、点击再次聚合、按状态过滤 derive、非 chart 组件 / 非 chart 轴报错；derive 状态过滤覆盖 `{轴名}` 插值与 `allKey` 自动丢弃；表格导出 / 行点击覆盖导出按钮、嵌入数据、行索引与抽屉文案；设计系统覆盖宋体 token、等宽数字、面板编号、KPI 卡内标签 / 涨跌胶囊 / 无标题栏、焦点态与 reduced-motion 仍生效；效果档位覆盖主题默认 / 显式覆盖、发光倍数与运行时开关、舞台 `data-fx`、图表关效与组件 `chrome=false`；视觉语言覆盖 `theme.chrome` 默认值、`hud` 舞台写入与非法值报错；整圆环仪表覆盖角度、单位与演示兜底；面板图标覆盖六边形铭牌输出、未知名称报错与图标枚举；标题栏涨跌标 / 状态胶囊覆盖 ▲▼ 方向、`good` 反转、chip 语义色与非法值报错；动效静默覆盖 `?still` / reduced-motion 下图表停入场与涟漪、表格改为可滚动并隐藏循环副本，列表 / 时间轴输出隐藏严重度文字，未知状态给出警告；一致性收口覆盖 `trend.unit` 单位、`legend:false` 收起图例留白、`xName` / `yName` 落到坐标轴、轴标题误用告警、主题色板超出 6 色时提示复用、排行 / 流程千分位统一，以及 `?still` / `fx=off` / reduced-motion 下关闭面板磨砂与氛围层；组件/主题目录覆盖全部注册类型进入目录页、10 套主题预览落到对应主题、`generateShowcase` 与 `render --showcase` 一次写出目录页 / 组件页 / 10 张主题页；DSL 1.0 覆盖 per-type schema 与注册表一致、版本字符串严格校验（DSL003/DSL060）、顶层/组件未知字段（DSL001/DSL002）、`describe`/catalog 三方一致、`--timing` 阶段耗时与产物不变、关键示例 sha256 确定性；W2 覆盖 `fmt` 幂等/键序、`lint` 规则码（DSL001–DSL060）、DSL fixtures（合法无 error、非法命中预期码）、`docs/dsl.md` 与 schema 同步、check/verify JSON 结构化错误，以及黄金哈希与体积预算；W3 覆盖 `edit`（id 定位、dry-run、.bak、失败不落盘）、`diff`（键序无关、数组按 id）、`--patch`（优先级高于 --data）、`deliver`（manifest 哈希复算、gzip、需求门禁产物），并验证生成的 timestamp 不进入 HTML；W4 覆盖增量缓存（命中与全量逐字节一致，含 seq/badgeSeq 回放）、`render --watch`、`deliver --check`（manifest 哈希/外链/eval/CSP）、分页导出与 zip、以及 dev 入口；W5/W6 覆盖 `metrics` 指标格、`density` 紧凑模式、`stage` 满屏叠层（px/% 浮层、bleed、translucent）、地图 `roam` / 热力 / 标注引线 / 弧线 / 分类配色 / `basemap: none` / WGS84↔GCJ-02 转换（往返 < 1m）与 `decor` 舞台装饰；W7/G5 覆盖 GeoJSON（Point / Polygon 质心）与 CSV 经纬度列自动补 `lng`/`lat`；F5 覆盖 `map3d: "extrude"` 多层 geo 伪 3D（层偏移、z 序、roam 忽略告警）；G5 补齐 `map.source` 字段映射（records → points/heatmap/regions/pulse）；G4 覆盖本地 XYZ 瓦片（shared/deliver 复制、inline/Vue/下钻降级 vector、运行时 convertToPixel 对齐）。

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

- 地图支持中国省级 + 内置 33 份省级地市边界（省 → 市二级下钻）；台湾暂无地市边界，直辖市第二级是区。
- 数据是静态的；不内置轮询、WebSocket、接口请求。
- `custom` 组件的 HTML/SVG 默认净化；只有加 `--allow-html` 时才原样插入，且仅用于可信内容。
- 中国地图数据的合规说明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 许可证

本 skill 的代码可自由用于内部与商业项目。第三方资源遵循各自许可证，见 `THIRD_PARTY_NOTICES.md`。
