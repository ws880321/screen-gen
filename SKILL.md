---
name: screen-gen
description: 生成 1920×1080 数据可视化大屏，输出可直接运行的离线 HTML 或 Vue 单文件组件。当用户提出「大屏」「可视化大屏」「数据看板」「监控大屏」「指挥中心」「驾驶舱」「数据大屏」需求，或要求把一段业务描述/一份数据做成屏幕页面时使用。模型只写一份紧凑的 screen.json，渲染器负责 HTML/CSS/ECharts 与离线资源，不依赖任何低代码平台、不联网、不需要 API Key。
---

# screen-gen

把「一段需求」变成「一个能双击打开的大屏」。

- 输入：自然语言需求、可选的真实数据
- 输出：`index.html`（默认，离线可用）+ 可选 `Screen.vue`
- 你只负责写 `screen.json`；HTML/CSS/图表代码全部由渲染器生成

**不要手写 HTML、CSS、JavaScript 或 ECharts 配置。** 手写会绕过离线资源、缩放、主题和校验，必然出现空白图表或错位。

---

## 流程分档（先判断，再动手）

生成前先按输入选择流程，不能把所有任务都当成快速生成：

| 档位 | 适用条件 | 必须做的事 |
|---|---|---|
| **快速档 Lite** | 一句话/短描述、单屏、无 PRD、无真实数据、无正式验收 | 写 `screen.json` → `render` → 交付；回复里明确写「结构校验通过，未做需求覆盖门禁」 |
| **标准档 Standard** | PRD / 需求文档 / 多页 / 多系统 / 真实数据 / 数据口径 / 正式验收 | 必须走下面 Gate 0 → Gate 4，不允许跳过需求门禁直接 `render` 交付 |

### 标准档工作流（PRD / 正式交付必须执行）

```text
Gate 0 需求标准化理解（不渲染）
  node bin/screen-gen.mjs plan prd.md --out docs/plan --strict
  → requirements.json / coverage.md / assumptions.md / open-questions.md / plan.md
  → 按 PRD 叶子编号章节 100% 映射，must 需求必须有可机检 checks（manual 不算 full）
  → 补齐 checks，再用 plan --requirements requirements.json --strict 校验（退出码 0 才继续）
  ↓（PRD/多页项目保留一次确认：页清单 + 需求清单 + open-questions）
Gate 1 需求 → 实现映射：每条需求绑定页面/组件/字段/状态/数据/交互
  ↓
Gate 2 写 screen.json / brief
  ↓
Gate 3 一条命令硬门禁（不通过不交付）
  node bin/screen-gen.mjs verify screen.json \
    --requirements requirements.json --source-prd prd.md \
    --audit-source data.md --out dist
  → check + 需求 must full + 源 PRD 章节覆盖 + dataRules + 数据审计 + 渲染
Gate 4 交付：deliver --gate，并分开汇报「结构 / 需求覆盖 / 数据规则 / 审计」结果
```

规则：
- PRD 里每个叶子编号章节（如 `3.1`、`五、`）都必须被 requirements 映射，或在 `outOfScope` 说明原因；漏章节直接失败。
- 需求检查类型：`component` / `field` / `text` / `textExact` / `slot` / `boundTitle` / `source` / `state` / `page` / `layout` / `interaction` / `series` / `columns` / `rule` / `manual`（`manual` 永不算 full）。
- 数据勾稽/守恒用 `dataRules`（安全表达式，例如 `sum("models-employee-month","sharePct") == 100`、免费+付费=总活跃）。
- 汇报必须区分：结构校验 / 需求覆盖（含源章节覆盖）/ 数据规则 / 审计；不能用一句「可以交付」掩盖未跑的需求门禁。

---

## 快速模式（默认，目标 ≤ 60 秒）

慢的从来不是渲染器（单次约 1–2 秒），而是工具往返和截图。默认按下面的最小路径执行，**不超过 6 次工具调用**：

1. 只读本文件。需要字段细节时最多再读 1 个 reference；**不要读 `scripts/` 源码，不要递归 `ls`**。
2. 复制最接近的示例当骨架，比从零写快。需要完整风格/场景/巡演时优先复制旗舰示例：
   ```bash
   cp <skill>/examples/flagship-command.json screen.json
   # 或业务屏骨架
   cp <skill>/examples/alarm-center.json screen.json
   ```
   新生成优先先选 `stylePack`（`hologram-command` / `orbit-core` / `industrial-twin` / `city-one-map` / `launch-stage` / `editorial-paper` / `gov-blue` / `mech-tech-blue` / `stage-violet-gold` / `biz-amber-gold` / `eco-scene-teal` / `hud-cyan-linear` / `twin-indigo` / `twin-teal-violet` / `light-bi-clean` / `navy-cyan-grid` / `editorial-ink` / `swiss-grid` / `ink-wash` / `dark-luxury` / `blueprint`，完整表见 `references/packs.md`）和 `scene`（`city-command-hero` / `regional-command` / `executive-bento` / `editorial-report` / `digital-twin-stage` / `globe-stage` / `image-stage` / `launch-reveal` / `chart-briefing`），再写组件；需要投屏演示时加 `director` 并用 `render --reel` 产出巡演版。详见 `references/packs.md`。
3. 一次 `Write` 改标题、主题、组件与数据。
4. 一条命令完成校验 + 渲染（`render` 内含校验，失败会报错并打印尺寸警告，**不要单独再跑 `check`**）：
   ```bash
   node <skill>/bin/screen-gen.mjs render screen.json --out dist
   ```
5. 直接交付。**生成过程一律不截图、不裁图、不读图片、不跑外部调色板校验，也不要读取生成的 `index.html`**（产物有几 MB，读它没有信息量）。用户说“看效果”也先交付 HTML 并说明可以截图；**只有用户点名「截图 / 截个图看看 / 视觉验收」时才截**，且一次最多 2 张。截图本身约 2–5 秒，改动后优先靠 `check` 的容量提示和文本核对，不要每改一处就重截。

> 需要排查布局时再单独跑 `check`；需要完整字段时再读 `references/spec.md`。常规生成不需要。

**用户给了大量真实数据时，同样遵守上面的预算**：

- 先把数据落成 `data.json`，`screen.json` 只写结构、标题和 `bind`；不要把整张表抄进 spec 再反复编辑。
  ```bash
  node <skill>/bin/screen-gen.mjs data user-data.csv --out data.json
  ```
  `data` 自动识别 JSON / JSONL / CSV / TSV / `;` / `|` / Markdown 表格 / 问答文本（`问题：`）/ xlsx，输出统一的 `records`。
- 单元格里塞着 JSON（「问题 + 一坨明细」的问答表很常见）用 `--expand` 展开，不要写 Python 解析：
  ```bash
  node <skill>/bin/screen-gen.mjs data 问答数据.xlsx --expand 原始数据 --out data.json
  ```
  展开后每行明细成为一条记录，同一行的其它字段（如「用户问题」）会复制过来，再用 `derive.filter` 按问题分组。
- 数据是直接粘贴在对话里的：一次 `Write` 把原文存成 `data/source.md`（保留 Markdown 表格与问答分段），再跑同一条 `data` 命令；这份文件同时作为 `--audit-source`。**粘贴的数据同样要过 `data`，不要直接往 spec 里抄数字。**
- 汇总、占比、排序交给顶层 `derive`，不要让模型手算，也不要手工造数组：
  ```json
  { "derive": { "teams": { "source": "records", "groupBy": "团队",
      "sum": { "出勤": "出勤天数" },
      "compute": { "出勤率": "round({出勤}/({出勤}+{请假})*100,1)" } } } }
  ```
  组件用 `bind` 引用派生结果；derive 算出的数字审计会自动放行。
- 同一份数据要给多个组件用时，写进顶层 `datasets`，组件用 `bind` 引用（`"bind": { "value": "overview.total" }` 或整块 `"bind": "trend"`），不要在每个组件里重复抄一遍。
- 写完自检：spec 里如果出现成片的字面数字（≥6 个点的时间序列、≥5 个类别的分组结果、成列明细），说明还在手抄，停下来改成 `derive` + `bind`。只有用户直接给出的单点 KPI 可以直接写字面量。
- 只做一个布局。**不要生成 A/B 两套方案**，除非用户明确要求对比。
- 数据多不等于要多读文档：不要因此去读 `scripts/` 源码或 dataviz 等外部 skill。
- 一次 `Write` + 一次 `render`。缺数据用 `--require-data` 让渲染器报错，不要逐条手工核对。
- 有真实数据要审计时才用 `verify`（它会把校验 + 审计 + 渲染再跑一遍）：
  ```bash
  node <skill>/bin/screen-gen.mjs verify screen.json --data data.json --audit-source user-data.csv \
    --requirements requirements.json --source-prd prd.md --out dist
  ```
  没有真实数据、或已经 `render` 过，就不要再跑 `verify`，直接交付。`--screenshot` 只有用户点名要图时才加。

---


## 契约模式（重复交付 / 多智能体对齐）

需要同一份需求在不同 agent 间保持结构、文案、槽位一致时，不要直接写 `screen.json`：

```bash
node bin/screen-gen.mjs brief brief.json --out screen.json --requirements requirements.json
node bin/screen-gen.mjs check screen.json --data data.json --requirements requirements.json
```

- `brief.json` 固定 template + slots，组件 id 稳定生成：`operations` / `map-center` / `comparison` / `detail` 用 `main.left` / `main.center` / `main.right` / `bottom`；`review` 用四段式 `kpi` / `hero` / `ops` / `bottom`；
- 标题原文进 brief，状态标题用 `{axis}`；
- `dataStatus` 写截至时间、版本、来源；视觉字段 `titleStyle` / `density` / `decor` / `fx` / `themePanel` 和 `live` 都可以直接写在 brief 里；
- `--requirements` 自动生成 `textExact / slot / boundTitle / state / source` 检查（`source` 默认校验 `dataStatus.asOf` 与 `version`）；
- `--check` 只编译比较不写盘：CI / 提交前确认 `screen.json`、`requirements.json` 与 brief 逐字节一致，防止手改漂移；写盘前会跑完整校验，非法产物直接拒绝；
- 特殊结构用 `template:"custom"` + `brief.layout`，或继续用 Free 模式直接写 `screen.json`。

示例：`briefs/operations.example.json`（contract 三栏）、`briefs/custom-ultrawide.example.json`（guided + custom + 32:9）、`briefs/guided-stage.example.json`（guided + stage + 2K 原生输出）；说明：`references/brief.md`。

## 30 秒上手

```bash
cd <skill 目录>

# 1. 从示例起步（可选）
node bin/screen-gen.mjs init demo --example alarm-center
node bin/screen-gen.mjs init demo --template operations   # 布局模板

# 2. 改 demo/screen.json，然后校验
node bin/screen-gen.mjs check demo/screen.json

# 3. 渲染
node bin/screen-gen.mjs render demo/screen.json --out demo/dist

# 4. 本地预览
node bin/screen-gen.mjs serve demo/dist --port 8080

# 组件 / 主题目录（选型参考）：27 类组件 + 22 套主题预览，全部离线
node bin/screen-gen.mjs render --showcase --out dist/showcase
node bin/screen-gen.mjs serve dist/showcase

# 字段速查（机器目录）：某类组件接受哪些字段（新增组件/主题/模板见 references/contributing.md 检查清单）
node bin/screen-gen.mjs describe chart
node bin/screen-gen.mjs describe --json --out catalog.json

# 规范格式化 / 规则码检查 / 生成 DSL 文档
node bin/screen-gen.mjs fmt demo/screen.json --check
node bin/screen-gen.mjs lint demo/screen.json --json
node bin/screen-gen.mjs docs --out docs/dsl.md

# 二次修改与交付
node bin/screen-gen.mjs edit demo/screen.json --set widgets.kpi-alarm.value=42 --dry-run
node bin/screen-gen.mjs diff old.json new.json
node bin/screen-gen.mjs deliver demo/screen.json --out demo/dist --gzip
```

产物 `demo/dist/index.html` 是单个自包含文件，可以直接双击打开，不联网也能显示图表和中国地图（ECharts 与地图数据已内联，不需要额外的 JS/CSS 资源）。

---

## 完整工作流

### 0. 需求拆页与需求门禁（给了 PRD / 需求文档时必做）

需求文档里有编号小节（如 `4.1 综合态势` … `4.5 研判成果`）时，**一个一级小节 = 一页**，不要塞成一张混合屏。先跑拆解，**补齐需求清单并通过覆盖校验后才写 `screen.json`**：

```bash
# Gate 0：拆页 + 抽取 PRD（章节/表格/指标/公式/交互/模块）+ 生成草稿
node <skill>/bin/screen-gen.mjs plan 需求.md --out docs/plan --strict --scaffold
node <skill>/bin/screen-gen.mjs plan 需求.md --out docs/plan --strict --scaffold --clean   # 清理草稿演示数据
node <skill>/bin/screen-gen.mjs init demo --clean --name "大屏标题"                 # 空白起始骨架
# 有「FR 表 + 组件与图表清单」的设计文档：把需求和详设一起传，直接用表驱动拆解
node <skill>/bin/screen-gen.mjs plan 01-需求文档.md 02-详设文档.md --design-doc --out docs/plan --strict --scaffold
# 补齐/核对 checks 后校验源 PRD 章节覆盖（0 退出才允许进入 Gate 1）
node <skill>/bin/screen-gen.mjs plan 需求.md --requirements docs/plan/requirements.json --strict
```

- `plan.md` 开头输出「页面结构清单（生成前确认）」表（页面 × 核心指标 × 主视觉 × 辅助组件 × 数据/交互），先确认结构再写 `screen.json`。
- 产出 `plan.md`、`requirements-map.json`、`requirements.json`、`coverage.md`、`assumptions.md`、`open-questions.md`、`intake.json`；`--scaffold` 额外生成 `screen.draft.json`（按章节/模块/关键词自动推断布局与组件，**只是结构草稿**，仍要补真实数据、交互、指标口径并通过 Gate 3）；加 `--clean` 会清空演示数据/占位值，避免残留旧行业内容。
- 源 PRD 的每个叶子编号章节（如 `3.1`、`五、`）都必须被 requirements 引用，或在 `outOfScope` 写原因；`open-questions.md` 不为空时停下确认，不猜。
- 每条 must 需求必须有可机检 `checks`；`manual` 只提示人工确认，**永不算 full**。
- `--design-doc`（或文档里存在 FR/F 表时自动）会读取「展示内容清单」和「组件与图表清单」，按 `绑定需求` 列自动生成 `component` 检查。
- 页面实现用 `state.axes.page`：每页一个 option，`layout` 整块覆盖；页签和 hash 深链由渲染器接管。

### 1. 先定三件事

从需求里提取，不要反问显而易见的信息：

| 要素 | 默认 |
|------|------|
| 主题 | 按下面的行业表选；没有线索用 `deep-space` |
| 核心视觉 | 有地域 → 地图；否则最大的趋势图 |
| 数据 | 用户没给 → 用演示数据，并在交付时说明 |

只有这三点都无法判断时才问用户，且一次问完。

#### 先定主题（按行业，不要一律科技蓝）

| 内容 / 行业线索 | 主题 |
|------|------|
| 政务、统计、汇报、正式场合 | `gov-steady`（会议室投屏可用 `light-business`） |
| 水务、海洋、清新浅色 | `light-ocean` |
| 汇报、编辑风、结论优先 | `light-paper` |
| 工业、制造、设备、浅色监控 | `light-industrial` |
| 生产、制造、能源、环保、双碳 | `carbon-green-energy` |
| 装备、工业、设备巡检、夜间监控 | `industrial-energy` |
| 应急、安全、告警指挥 | `deep-space`，红色只做点缀；需要更强压迫感用 `red-black` |
| 发布会、科技品牌、产品总览 | `violet` |
| 通用、没有明显行业 | `deep-space`（默认） |

- 一个屏只用一个主题；混搭会散。
- **不要连续沿用上一个屏的 preset**：同一次任务做多张屏、或目录里已有上一张屏时，除非行业完全相同，否则换一个主题。
- 选主题不需要读 [references/themes.md](references/themes.md)；要自定义色值或对比度细节时再读。

### 2. 选布局

打开 [references/layouts.md](references/layouts.md)，从 12 个配方里选一个：

- 告警/应急/运维 → 运维指挥中心
- 经营/汇报 → 经营总览
- 区域/物流/城市 → 地图中心
- 多系统并排 → 三栏监控墙
- 纯数据分析 → 纯图表矩阵
- 制造/能源/设备 → 产线监控
- 主图要跨行/跨列、想按名字摆放 → 命名网格（`type: "grid"` + `areas`）
- 中心主图 + 四周环绕小卡 → 环绕容器（`type: "orbit"` + `center` + `ring`，自动画连接线）
- 地图/主视觉铺满 + 浮层面板 → 舞台（`type: "stage"` + `base` + `overlay`，`rect` 写 px 或 %）
- 中央主视觉 + 居中 KPI 行 + 左右满高侧栏 + 底部 dock（不用写 rect，宽屏自动扩展） → 驾驶舱槽位（`type: "cockpit"` + `base` / `top` / `left` / `right` / `bottom`，配合 `wideStrategy` / `railWidth` / `topHeight` / `bottomHeight`）
- 一个面板里并排多个迷你指标 → `metrics`（`items` + `columns`，2×3 / 3×2）

拿不准、或想让组件集合自己决定排布时，把组件平铺到顶层 `widgets`、写 `"layout": "auto"`（或省略 `layout`），选型引擎会挑配方并展开；输出里的 `layoutPlan` 给出原因，`--layout <id>` 可强制指定。示例见 `examples/auto-layout.json`。

### 3. 写 screen.json

完整字段见 [docs/dsl.md](docs/dsl.md) 与 [references/spec.md](references/spec.md)，组件用法见 [references/widgets.md](references/widgets.md)。

最小可用结构：

```json
{
  "version": "1.0",
  "title": "智能运维告警中心",
  "subtitle": "ALARM OPERATIONS CENTER",
  "theme": "deep-space",
  "hud": { "left": "实时监控", "location": "华东 · 上海", "right": "生产环境" },
  "layout": {
    "type": "col",
    "children": [
      { "type": "row", "weight": 0.7, "children": [
        { "type": "kpi", "id": "kpi-1", "title": "今日告警", "value": 286, "unit": "条", "delta": 12.4, "deltaGood": false, "deltaLabel": "较昨日", "tone": "danger" },
        { "type": "kpi", "id": "kpi-2", "title": "在线设备", "value": 1286, "unit": "台", "delta": 2.1, "deltaLabel": "较昨日" },
        { "type": "kpi", "id": "kpi-3", "title": "处置时长", "value": 8.6, "unit": "分钟", "delta": -6.2, "deltaGood": false, "deltaLabel": "较昨日" },
        { "type": "kpi", "id": "kpi-4", "title": "SLA 达标率", "value": 99.2, "unit": "%", "delta": 0.6, "deltaLabel": "较上周", "tone": "success" }
      ] },
      { "type": "row", "weight": 1.6, "children": [
        { "type": "list", "id": "alert-list", "title": "实时告警", "weight": 1.1 },
        { "type": "map", "id": "map-region", "title": "区域告警分布", "weight": 1.5 },
        { "type": "col", "weight": 0.95, "children": [
          { "type": "chart", "id": "chart-type", "title": "告警类型占比", "kind": "donut" },
          { "type": "progress", "id": "progress-1", "title": "核心资源水位" }
        ] }
      ] },
      { "type": "row", "weight": 1, "children": [
        { "type": "status", "id": "status-1", "title": "系统运行状态", "weight": 1.3, "columns": 3 },
        { "type": "rank", "id": "rank-1", "title": "告警类型排行", "weight": 1 },
        { "type": "chart", "id": "chart-bar", "title": "区域处置效率", "kind": "bar", "weight": 1 },
        { "type": "timeline", "id": "timeline-1", "title": "处置时间线", "weight": 1 }
      ] }
    ]
  }
}
```

没有写数据的组件会自动补演示数据，所以上面的骨架已经能出图。**但交付前尽量把关键数字换成用户给的真实数据，或在回复里明确说明是演示数据。**

需要单面板内切换多个小视图（如能力类目 → TOP 明细）时，用 chart 的 `localState`（不参与全局 state 组合数）；需要系统/周期切换或地图下钻时，加顶层 `state`（轴 + 场景覆盖），组件用 `{轴名}` 插值绑定派生数据；如果只是按某个数据字段做筛选条，用顶层 `filters` 简写（`{ id, label, source, field, targets?, drill?, click? }`），渲染器会从 records/datasets 自动生成选项，按当前状态过滤数据；`drill:true` 自动把目标地图/排行/表格接成下钻，`click:true` 自动给目标图表接类目联动；运行时按钮、下钻、Esc、hash 深链都由渲染器接管。图表类目联动用 `control: "chart"` 轴 + 图表 `stateAxis`，点击类目切换状态，`derive.filter` 写 `{轴名}` 按状态过滤（等于 `allKey` 时自动丢弃）。两个系统排布完全不同时，在轴选项上写 `layout` 整块换布局（同页切换，不刷新页面）。需要现场切主题/风格时，加一个皮肤轴（option 带 `theme` / `fx`）并配顶层 `themePanel`（默认隐藏、快捷键呼出，面板由渲染器生成）。写法见 [references/spec.md](references/spec.md#交互状态)，完整示例 `examples/state-operations.json` 和 `examples/system-switch.json`。**不要为此手写 JS。**

表格需要导出或行详情时，用 `export: true`（或文件名）和 `rowClick: { title, note }`：标题栏自动出「导出」，点击行打开只读抽屉并支持复制口径；不要手写 CSV / 弹层脚本。

地图点位只写城市名和数值即可（`{ "name": "深圳", "value": 86 }`），经纬度由内置城市坐标表补全。没有 `drill` 时底图会按数据自动选：数据只落在同一个省（例如全是北京各区）就直接画该省地市图，跨多省仍是全国图；需要覆盖时写 `"scope": "china" | "province"` + `"province": "北京"`。需要省 → 市下钻时，在 `state` 里声明 `province` 与 `city` 两个 `control: "drill"` 轴（`city` 写 `parent: "province"`、`fromGeo: true` 和 `provinces` 白名单），地图写 `"drill": "province"`，数据用 `derive` 的 `"shape": "tree"`；地图、KPI、图表、排行会一起按当前省市过滤，Esc / 返回按钮逐级回退。只做省级下钻、不需要按市过滤 KPI 时，也至少要声明 `province` 轴：树状数据里有该省地市，点进省份后地图会自动换省图；`regions` 绑在 `nation.全部` 聚合路径上会自动跟随当前省份，不要让地图一直绑全国数据。完整写法见 `examples/city-drill.json`。GIS 增强：`roam` 缩放平移（右下角自动出控制条）、`heatmap` 热力、`callout` 常驻标注 + 引线、`links[].curve` 弧线、`coord: "wgs84" | "bd09"` 自动转 GCJ-02、`basemap: "none"` 只画数据层、`map3d: "extrude"` 伪 3D 拉伸（纯 2D，静态，roam 会被忽略）；需要真 3D 时写 `engine: "three"`（`regions` 着色 + `heightField`/`heightRange`、`points`→3D POI、`bars`→3D 柱图、`links`→3D 飞线、`pulse`→圆环 POI、`heatmap`→地面热力层、`callout`→标注 POI、`three.effects` 的 `hexgrid`/`contour` 等，WebGL 不可用时自动降级 2D 矢量图；`--assets cdn` / `--vue` 不支持，单文件约 +945 KB，`render` / `deliver --assets shared` 可分摊体积）；已有 records 时用 `source` 直接映射 `lng/lat/name/value/category` 成点位或热力；本地 XYZ 瓦片写 `basemap: "tiles"` + `tiles: "相对目录"`，`render` 用 `--assets shared`、`deliver` 自动打包，单文件会降级 vector；满屏叠层见 `examples/stage-command.json`。

柱 + 折线这类多轴图用 `kind: "combo"`，每个系列写 `type: "bar" | "line" | "area"` 和 `axis: 0 | 1`，`stack` 同名即堆叠，`axisName: ["左轴", "右轴"]` 写轴标题。KPI 数字默认滚动，需要静止时写 `countUp: false`。

### 4. 校验

```bash
node bin/screen-gen.mjs check screen.json
```

- `error` 必须修完。
- `--json` 输出的 `errors` 是 `{ code, message, path?, hint? }`；先按 `code`/`path` 定位，再改一处重跑，不要整份重写。
- `DSL001/DSL002/DSL003/DSL060`：顶层/组件字段拼错或版本不对。`version` 必须是字符串 `"1.0"`；未知字段会给出最近似字段建议。字段白名单用 `screen-gen describe <type>` 查；完整规范见 `docs/dsl.md`。
- `screen-gen lint <spec> --json` 输出全部规则码（DSL010 重复 id、DSL011 非 kebab-case、DSL020 标题过长、DSL030 手写字面量、DSL040 组件数量、DSL050 state 组合过多）。
- `尺寸` 警告要当成真问题：内容会被截断。调整 `weight` 或删除组件。
- `无法匹配的省份/城市` 警告：地图名称用内置边界里的简称（`广东`、`内蒙古`）；市级状态下的城市名写简称或全称均可。
- `主题 ... 对比度` 错误：文字/语义色在面板上低于 3:1，或图表色低于 3:1。换 `preset` 或调深/调亮对应颜色；浅色主题最容易在 `muted` 和系列色上出问题。色觉障碍（CVD）提示会附带建议替换色（`metrics.cvdSuggestion`），整屏可用 `node scripts/cvd-palette.mjs`（`npm run cvd:palette`）查看各主题的自动建议色板。`
- `色觉障碍` 提示不阻断渲染，但图表必须有图例/数值，涨跌必须有 ▲/▼。

**需求门禁（给了需求清单时必须开）**：

```bash
node bin/screen-gen.mjs check screen.json --requirements docs/quality/requirements-map.json
```

- 规则 R1：清单里每条 `must: true` 必须达到 `full`；`partial` / `none` 都算未覆盖，直接失败。
- 检查类型共 9 种，字段与判定与 screen-score 对齐：`component`、`field` / `text`、`textExact`、`slot`、`boundTitle`、`source`、`state`、`manual`。`textExact` 用 `widgetId` + `text`（可选 `field`，默认 `title`）；`slot` 按组件 `slot` 计数；`boundTitle` 要求标题含 `{axis}` 或每个状态都覆盖标题；`source` 默认要求 `dataStatus.asOf` 与 `version`；`manual` 永不判 full。完整字段与判定见 [references/brief.md](references/brief.md#检查类型与判定)。
- `check` / `verify` 可加 `--requirements-out coverage.json` / `--requirements-md report.md` 落盘门禁结果；字段与 screen-score 的 `coverage.json` 对齐（`summary.substantiveCoverageRate` / `repairInstructions` / `blocking`），可直接交给下游 `generation_gate.py` / `extract_evidence.py` 消费。
- 需求清单自身的问题（空 `checks`、未知检查类型、空 `terms`、缺 `axis`）以 ⚠ 提示输出，不影响退出码，但要当成清单写错来修。
- 未通过时 `check` / `render` / `verify` 退出码均为 1；`render` / `verify` 默认不产出 HTML，确实要先看画面再加 `--force`。

### 5. 渲染

```bash
node bin/screen-gen.mjs render screen.json --out dist
node bin/screen-gen.mjs render screen.json --out dist --timing --json   # 各阶段耗时
```

交付前的一次性检查（结构 + 审计 + 渲染，可选截图）：

```bash
node bin/screen-gen.mjs verify screen.json --data data.json --requirements requirements.json --audit-source user-data.csv --out dist
node bin/screen-gen.mjs verify screen.json --data data.json --screenshot   # 额外截一张 1920×1080
```

交付打包（在 verify 基础上写 manifest / audit / README，可选 gzip / 分页 / zip）：

```bash
node bin/screen-gen.mjs deliver screen.json --data data.json --out dist --gzip
node bin/screen-gen.mjs deliver screen.json --out dist --pages --zip --check
node bin/screen-gen.mjs deliver screen.json --out dist --assets shared   # 资源放 assets/，HTML 更小
node bin/screen-gen.mjs deliver --check --out dist     # 复核已有交付包
```

退出码 `0` 表示可以交付；`1` 表示有错误、数字对不上、门禁未通过或交付校验失败。

开发循环与缓存：

```bash
node bin/screen-gen.mjs render screen.json --out dist --watch   # 监听变更加量重渲染
node bin/screen-gen.mjs render screen.json --out dist --no-cache
node bin/screen-gen.mjs dev screen.json --out dist --port 8080
```

渲染默认写 `.screen-cache/`；缓存命中与全量渲染逐字节一致，可放心用于调稿。

二次修改：

```bash
node bin/screen-gen.mjs edit screen.json --set widgets.kpi-1.value=42 --unset hud.left --dry-run
node bin/screen-gen.mjs diff old.json new.json --json
node bin/screen-gen.mjs render screen.json --patch patch.json --out dist
```

`--patch` 优先级最高（inline → bind → datasets → `--data` → `--patch`）：`$set` 改字段、`$unset` 删字段、`$merge` 按 `id` 合并数组项。路径支持 `widgets.<id>.<field>`，不依赖数组下标。

默认产出**单个自包含 HTML**：ECharts、中国/省份地图数据与运行时全部内联，离线可用、`file://` 双击即可打开，不发任何网络请求。

常用参数：

| 参数 | 作用 |
|------|------|
| `--data data.json` | 按组件 id 覆盖数据（也支持 `datasets` / `records`） |
| `--showcase` | 不读 spec，生成组件 / 主题预览目录（`render --showcase --out dist/showcase`） |
| `--vue` | 额外产出 `Screen.vue` + `china.json` |
| `--motion` | 额外产出动画版 `index.motion.html`（自动播放一次、无控制条；`?still` 直接终态） |
| `--cdn` | ECharts 走 CDN，HTML 变小但需要联网 |
| `--assets shared` | ECharts/地图放到 `<out>/assets` 共用（`--vue` 自动回退内联） |
| `--no-demo` | 不补演示数据，缺数据的组件显示「暂无数据」 |
| `--require-data` | 只允许真实数据，缺数据直接报错（用户要求“不要编数据”时用） |
| `--requirements <file>` | 需求门禁：清单每条 must 必须完全覆盖（R1），否则拒绝渲染 |
| `--audit-source <file>` | 渲染前核对数字是否来自原始数据，对不上直接失败 |
| `--audit-allow <a,b>` | 审计时明确允许的派生值 |
| `--allow-html` | 跳过 custom 组件的 HTML/SVG 净化（仅限可信内容） |
| `--json` | 机器可读输出（成功摘要或带错误码的失败） |
| `--force` | 忽略校验错误强行渲染（不建议） |

### 6. 交付

告诉用户：

- 产物路径（`dist/index.html` 单个文件即可交付）
- 标题、主题、组件数量
- 是否用了演示数据
- 需要 URL 时运行 `serve`，或直接让用户双击打开

### 7. 有真实数据时

用户给 Excel / JSON / CSV / Markdown 表格 / 问答文本 / 接口数据：

1. **先落成统一的 records**，不要按格式各写一套解析：
   ```bash
   node <skill>/bin/screen-gen.mjs data user-data.csv --out data.json
   ```
   自动识别 JSON / JSONL / CSV / TSV / `;` / `|` / Markdown 表格 / 问答文本；xlsx 需要系统 `unzip`。输出 `{ records, format, count, fields }`，可直接作为 `--data` 传入。
   单元格里是 JSON 字符串时加 `--expand <字段>` 展开成多条记录（同一行其它字段会复制过去），例如 `data 问答数据.xlsx --expand 原始数据 --out data.json`；不要写 Python 解析。
   数据粘贴在对话里时，先 `Write` 成 `data/source.md` 再跑这条命令；这份文件就是 `--audit-source`，粘贴的数据一样能溯源。一份文档有多张表时用 `--table N` 逐张导出，再合并成一个 `data.json`（各自的 `datasets` 分开命名），不要因为表多就退回手抄。
2. **汇总、比率、排序写 `derive`**，不要手算也不要手工拼数组：
   ```json
   "derive": {
     "byTeam": { "source": "records", "groupBy": "团队",
       "sum": { "出勤": "出勤天数", "请假": "请假天数" },
       "compute": { "出勤率": "round({出勤}/({出勤}+{请假})*100,1)" },
       "sort": { "by": "出勤率", "dir": "desc" } },
     "chart": { "source": "byTeam", "shape": "series", "category": "团队",
       "series": { "出勤": "出勤", "请假": "请假" } }
   }
   ```
   组件用 `bind` 引用；多个组件共用同一份数据时放进 `datasets`。完整字段见 [references/data.md](references/data.md)。
3. **交付前跑一次 `verify`**，确认结构、数字和产物都对得上：
   ```bash
   node <skill>/bin/screen-gen.mjs verify screen.json --data data.json --audit-source user-data.csv --out dist
   ```
   退出码非 0 时，先修掉「不在源数据中」的值，不要直接交付。derive 算出的数字会自动放行，手写数字仍逐个核对。
4. 页脚写上数据来源与时间。

**用户只给几个模块、且要求“只按真实数据生成”时：**

- 只为有数据的模块建组件，不要给没数据的模块编数字或留空面板。
- 渲染加 `--require-data`：缺任何组件的数据都会报错并列出 id，绝不补演示数据。
- 需要保留空模块时改用 `--no-demo`，组件显示「暂无数据」。
- **用户给的数值必须原样使用**：不要为了凑总数、凑百分比或让图表好看而改写、补算未给出的值。合计对不上时先指出差异，让用户确认；派生值（如 `60-64 岁 = 60+ − 65+`）要标明是计算值。
- KPI/stat 的 `value` 可以是 number 或已带单位的字符串（`"1.2万"`）；图表 `series` 必须是 number。
- 字段名写错会直接报错（例如 `catagories`），不会再静默回退到演示数据。

用户给接口地址：**你先取数**（curl / 脚本），转成 JSON 再传入。静态产物里不允许出现 `fetch`、WebSocket、Token。

**需要页面持续跟随接口变化时**，用同源实时网关，不要手改产物：

```bash
node <skill>/bin/screen-gen.mjs serve screen.json --out dist --live \
  --source https://api.example.com/dashboard/snapshot --interval 60 --port 8080
```

- 网关在服务端定时取数 → 重建 HTML → 原子替换；上游支持 ETag 时自动条件请求（304 复用缓存），内容哈希不变时跳过版本递增（数据没变不刷新，asOf 不漂移）。浏览器优先用 SSE `/live/events` 接收版本事件，不支持时轮询 `/live/version`（ETag/304）；版本变化自动刷新，失败保留 last-good 并显示 stale 角标。
- 接口返回与 `--data` 同构的 JSON（`datasets` / `records` / 组件 id 补丁）；可选 `dataStatus.asOf` 更新页脚口径。`--source` 可重复，多源并发合并（datasets 深合并、records 拼接），任一源失败整轮保留 last-good。
- 鉴权只在服务端：`SCREEN_LIVE_TOKEN`（Bearer）与 `SCREEN_LIVE_HEADERS`（JSON 对象，附加/覆盖请求头）；落盘产物仍是离线快照（`connect-src 'none'`），只有网关返回的预览页放开 `'self'`。
- 输入是 `brief.json` 时加 `--brief`：每次取数前重新编译契约，改 brief 自动重建。
- `--once` 适合 cron 定时重建；运行中改 spec/brief 会自动重建，不用重启；`--history <n>` 保留最近 N 份变化快照（默认 20，0 关闭）。默认值写在 spec 的 `live` 字段，CLI 参数优先。
- `live.mode: "client"` 不走网关：产物内拉取同源接口，支持 `kpi` / `metrics` / `progress` / `text` / `chart` / `rank` / `status` / `list` / `timeline` / `table`（仅 `scroll:"none"`），并支持 `state`（切状态后重新贴最新数据，300ms 防抖 + requestId 防竞态，失败保留 last-good）；新帧优先原地复用 DOM（KPI/metrics/progress/rank 数值补间与条宽过渡，同结构 chart 合并补间），接口返回已解析的组件字段（不跑 derive），细节见 [references/spec.md](references/spec.md#客户端模式livemode-client)。

---

## 扩展能力速记

- 二维风险矩阵用 `chart kind: "heatmap"`（`categories` × `yCategories`，值 0–3）。
- 能量流/资金流用 `chart kind: "sankey"`（`nodes` + `links: [{source,target,value}]`，`unit` 写单位）；参考 `examples/energy-flow.json`，不要用 `flow` 步骤条硬画流量。
- 区县/园区级底图用 `map.geo: "<name>"`，GeoJSON 放 `assets/geo/<name>.json`；`regions` 名称与 GeoJSON 一致。下钻聚焦用 `focusDrill`（默认开），压暗非选中区县用 `dimOthers`。
- 同一屏多视图用 segment 轴 + `nav: "right"` + 每个选项的 `layout`；状态数按轴展开，超过 400 会警告。组合到 1000+（如 4 视图 × 4 时间 × 5 作物 × 14 区县）时改用 `render --split-views [--view-axis view]`：每个视图单独 HTML，状态只乘其余轴，入口页兼容旧深链。
- 无数据空态用组件级 `emptyText` / `emptyHint` / `emptyTone`，不要手写占位 HTML；写了空态字段就不会被演示数据覆盖。单值缺失（KPI / metrics 的 `value: null`）渲染 `--` + 说明；图表 null 留断点，缺月自动提示。
- 中间地图/主视觉 + 四周信息栏**首选**写 `layout.type:"cockpit"`（自动布局时 `layout:"auto"` 的单地图 + 侧栏也会条件优先落到 `map-hero` → 同一个 cockpit 槽位；列表/告警/状态/时间线 ≥3 个时仍走 `ops-command`）：`base`（主视觉，地图默认出血）+ `top`（居中 KPI 行，夹在侧栏之间）+ `left`/`right`（满高侧栏，组件用 `weight` 分配高度）+ `bottom`（居中 dock，可写 `bottomWidth` 收窄）；`wideStrategy:"auto"|"side-expand"|"stage-expand"` 控制 21:9/32:9 宽屏是侧栏拆双列还是主舞台扩展（每侧 ≥4 项才拆双列，16:9 不拆）。它编译成 stage，自动安全区与地图内侧图例/控制器同样生效。想要参考图式的驾驶舱包边写 `decor:"bezel"`（网格底 + 切角双线包边 + 四角角标 + 刻度轨 + 顶中缺口）；地图外环写 `ring:{ shape:"circle", scale:82, spin:true, value, unit, label }` 可保持正圆、缩进让位顶部 KPI 并缓慢旋转。参考 `examples/center-fullscreen-map.json`。
- 3D 数字孪生类屏用 `stage.base` image/video 铺满 + overlay 浮层；overlay 项可直接放 `row`/`col` 容器并写 `rect`。本地图片/视频写相对 `src`（相对 screen.json），渲染会自动复制到 `dist/assets/media/` 并改写引用；参考 `templates/hero-media.json`。
- 中央 hero + 左右信息栏 + 顶部 KPI/底部明细用 `layout.type:"hero-rails"`，hero 天然不被侧栏覆盖；参考 `templates/hero-rails.json`。
- 视频监控面板用 `stage.base` 的 `media:"video"` + `poster`，标题/状态/指标走 `text` / `status` / `metrics` 浮层；参考 `templates/video-panel.json`，没有 `src` 时自动降级为封面。
- 地图常驻标注用 `map.calloutStyle:"card"` + `tone`（ok/warn/bad/info），不要手写 HTML 卡片；标注自动避让。地图外环用 `map.ring`（可带 value/unit/label），参考 `references/widgets.md#map`。顶部“标题左/页签中/时钟右”用 `header.layout:"left"` + 轴 `nav:"center"`。
- KPI 在 120px 高度即可显示 sparkline（compact 18px）。
- 地图主显示区不能被浮层遮挡：`stage.base` 为 map 时，渲染器会按左右侧栏、上下横带自动算安全区，底图只画在空闲矩形里；`globe` / `hero` 浮层也会被收进安全区。显式写 `stage.safeArea`（对象）可自定义地图区域并启用覆盖报错；写 `false` 关闭自动收边。`hero-rails` 结构自带安全区，无需配置。
- 地图格子长宽比保持 1.2–1.6（跨两行或收窄所在列）；`checkRects` 对 >2.2 的横条/竖条地图格子告警，避免地图按短边缩成一小块、两边全空。左右 `col` 浮层会自动补齐到内容区上下沿。
- 头部增强：`header.tabs:{position:"auto"|"below-title"|"right-of-title"|"split"|"bottom-bar", style:"bevel"|"underline"|"chip", max:6, overflow:"more"}` 让渲染器按标题/HUD 宽度自动选页签位置；兼容旧字符串 `inline`/`below`/`split`/`bottom`/`auto`。`below-title` 会自动下移内容区 26px；一屏最多一组主 tab + 一组次筛选（多出的筛选自动折成「筛选」下拉，尽量不占第二行）。轴 `nav:"bottom"` 下沉到底部导航带；轴选项 `icon` 加内置线性图标；`header.meta:"split"` 天气左/日期右，`actions:["home"]`、`clock:false`、`compact:true` 按需组合。
- 头部设计约束：默认用经典头部（`header.style` 非必要不写）；不要自行编造 `header.brand` / `header.titleEn` / 单位名，需求原文没有就省略。无 `nav:"center"` 主页面轴时，无 `nav` 的筛选轴会自动升为主 tab（左标题右置、居中 `split` 到标题两侧，放不下才下移）；风格包装饰铺满整条头部背景，不再给标题单独套框。头部高 74px，内容区默认从 y=94 开始（`below-title` 为 120），单行内容垂直居中；地图下钻的「返回全国」在右侧 HUD。页签最多保留 2 组、选项过多时让渲染器折叠为「更多/筛选」下拉，不要把 8–9 个按钮硬铺在一行。
- 首排纯数字 KPI 指标行会自动收紧高度（无 sparkline 118px、带 sparkline 140px），多余高度让给下方内容；不要把指标行权重写得过高期待它填满，也不要手动给 KPI 卡片塞空白。`ring` / `cylinder` / `compare` 等特殊变体行不受此上限影响。
- 视觉精修（v7）：面板标题会自动按标题/类型补语义图标（显式 `icon` 优先；不需要逐个手写）；主视觉面板（面积最大）自动启用 spotlight，小面板自动降为 quiet 表面；图表默认启用统一精修（圆形可滚动图例、虚线网格/轴指示线、柱形/折线渐变、环形 padAngle、玻璃 tooltip）。这些不需要 spec 配置。
- 视觉自适应：显式 `scope:"province"`/`province` 的地图即使带 `drill` 也先画省图并在内联模式自动收录省界；词云带确定性碰撞检测和边界收边，放不下的词会缩小字号而不重叠/裁切；`insight` 高度不足自动切单行紧凑排布；`text` 过长按可用行列自动降字号。
- 字体与材质：主题自动切换成套排版与材质——serif 主题（`gov-steady` / `light-business` / `light-paper`）数字用衬线体，`graphite-green` 数字用等宽体，其余用展示窄体；每套主题带 `material`（`glass` / `metal` / `paper` / `organic` / `minimal`）与低透明度离线颗粒层。不要手写 CSS 调字体或质感。
- 交互质感：所有可交互元素有统一 `:focus-visible` 焦点环；表格行、列表项、状态卡、排行行、时间轴有 hover 反馈；按钮按下有 1px 反馈；切状态时内容区做淡入上浮，KPI 数值从旧值滚到新值、变更组件逐块过渡（`?still` / `prefers-reduced-motion` 自动关闭）。
- 版式配方：自动布局新增 `bento`（主视觉跨 2×2 + 左侧纵列 + 右侧叠卡 + 底部明细），`editorial-split` 升级为编辑风分栏（左侧大结论/指标 + 右侧 1.8 倍主图）；`map-hero` / `globe-hero` / `image-hero` 输出 cockpit 槽位，单地图为首个非指标主内容 + ≥4 辅助面板（运营类 ≤2）时条件优先 `map-hero`；自动配方求解后会检测主视觉面积，必要时自动提高其权重到次大面板 1.45 倍以上（显式 `layout` 不改）。
- 图表叙事：`chart.kind:"auto"` 按数据形状自动选图（时间类目单序列→`area`、时间多序列→`line`、普通分类→`bar`、`items`→`donut`/`horizontalBar`、结构数据→`sankey`/`sunburst`/`radar`/`gauge`）；大面板单序列趋势图默认自动补峰值/谷值标注（`autoAnnotate:false` 或显式 `annotations:[]` 关闭）。
- 主题艺术指导 2.0：每套主题除配色/材质/字体外，还带 `chartSkin`（`tech` / `editorial` / `industrial` / `organic` / `minimal`）与舞台 `data-art`，自动改变柱圆角、线宽、发光、网格线型、图例图标、tooltip 圆角与面板标题细节，不需要手写样式。
- 视觉探针：除 SC-CLIP/OVERLAY/BLANK-PANEL/CONTRAST/NO-CONTAINER 外，新增诊断项 `SC-WHITESPACE`（大片留白占比；hero 居中留白/渐变光晕豁免）、`SC-DENSITY`（内容密度与四象限失衡）、`SC-ALIGN`（文本左缘孤立对齐点）、`SC-FOCAL`（中心内容密度低于四周，主视觉可能偏空；中心渐变/高亮 hero 信号豁免），写入 `probe.json` 与 `summary.detectedChecks`（默认诊断不单独触发 P0）。正向视觉评价用 `node scripts/style-eval.mjs --spec <screen.json> [--packs all --blind]`（320×180 缩略图识别度 + 风格一致性 + 匿名盲评），方法与基线见 `benchmarks/visual-eval.md`。
- 沉浸度旋钮：顶层 `immersion: "2d" | "2.5d" | "3d"` 自动给地图主视觉补 `map3d:"extrude"`（2.5d）或 `engine:"three"`（3d），显式组件字段优先；不需要逐个手写三维光照/性能参数。
- 导演层（v8）：顶层 `stylePack` + `scene` 用少量字段选择完整风格包与场景构图（映射现有主题/配方/材质/动效，显式字段优先）；`director` 按 state 轴或 beats 编排讲解节拍（字幕 + 高亮 + 状态切换），`?tour` / `render --reel` 触发自动巡演，`?still` / reduced-motion 自动关闭，普通页面不增加巡演字节。详见 `references/packs.md`。
- 视觉语言（v8）：`header.style` 新增 `wing` / `hud-frame` / `chevron` 3 种纯 CSS 头部变体；组件 `decor:"wing-frame"` 提供切角包边 + 侧向光带面板；地图皮肤新增 `dots` / `sandbox` / `neon-grid`；`theme.surface`（`solid` / `translucent` / `glass`）统一面板透明度阶梯，对比度校验按嵌套有效 alpha 合成；巡演聚焦改为遮罩压暗（不降低文字 opacity），地图/联动高亮统一 dim 规则，stage 主视觉页贴边浮层更通透。three 地图在 WebGL 不可用 / 初始化失败 / 上下文丢失时自动降级为 2D 矢量地图（`window.__SCREEN_FALLBACKS__`）；`scene` 支持行业预设（`datacenter`/`park`/`line`/`energy`/`water`）+ 2.5D 沙盘镜头（`camera: iso|oblique|front|top`），`globe` 默认增加边缘放射光柱 / 轨道弧线 / POI 外圈（`beams:false` 关闭）。`links`/`pulse`/`heatmap`/`callout` 已接入 three 3D 渲染（`three.flyline` / `pulse` / `heatmap` / `callout`）。`brandKit`（品牌名/Logo/品牌色/字体预设）与 `fonts[]`（离线内联 `@font-face` + license meta）用于品牌化交付，只填空缺不覆盖显式 theme/header；详见 `references/fonts.md`。
- 双语内容层（v8 P0）：顶层 `i18n` 开启 LText `{zh,en}` 内容层；多语言自动生成 `locale` 状态轴与顶栏语言切换，图表/表格/地图/页脚随语言更新，深链带 `locale=en`。未配置时产物字节不变。
- 交付/交互/数据/修改增强（v8）：`deliver --gate` 统一门禁 + `delivery-report.html`/`summary.json`、`--target`/`--baseline`/`--diff`/`--breakpoints`/`--data-contract`；`interaction` 声明式筛选/联动/下钻路径/深链/multiSelect/embed/kiosk；`derive` 支持 lookup/bucket/window/topN 与 trace（`derive --explain`）；`data inspect/contract/diff`；`edit --op` 意图级修改、`--plan/--suggest/--list-snippets/--history/--undo/--redo`，`--patch` 支持 `$copy/$move/$insert/$remove`。新增 4 套主题（`indigo-orange` / `teal-violet` / `navy-cyan` / `light-bi`）与 6 套 2456 风格包（`gov-blue` / `mech-tech-blue` / `stage-violet-gold` / `biz-amber-gold` / `eco-scene-teal` / `hud-cyan-linear`）；showcase 自动生成 `style-pack-*.html` 与 ScenePack 卡片，模板新增 2.5D 数据中心/能源站与浅色 BI 园区。未显式启用时产物字节不变。
- 主视觉增强（v7）：`mapHero`/满屏地图在数据只覆盖部分省份时自动聚焦数据范围（`map.autoFocus` 默认 true，可用 false 关闭），底图保持全屏铺满；地球自动生成陆地点阵/轨道/星空/重点城市标签；`scene` 增加纵深地面、节点序号/进度条与连线数据包；`image` 叠层卡片/进度/热点自动加强描边、聚光与暗角；`hero` 中心件默认裸视觉并带刻度环/轨道/卫星。主视觉布局权重上调（map-hero / globe-hero / image-hero / isometric / hero-orbit 优先），`check` 会对 stage/hero-rails/orbit 的主视觉面积占比和是否被次大面板抢焦点给出布局警告。
- 新增 `scene`（中心平台 + 节点连线）和 `figure`（人物轮廓 + 周边指标）；`media.items` 做 2×2 视频墙；`metrics.variant:"icon"` / `layout:"strip"`、`rank.groups` 双列、`kpi.variant:"cylinder"`、`chart.labelMode:"callout"|"outside"`、`chart.bubble`、`map.rail` / `map.popovers`、`table.captionStat` / `tone:"risk"` 都是可选项，不写保持旧行为。
- `map3d:"extrude"` 的侧壁层必须与主图共用横向中心和 `layoutSize`，只做纵向小偏移，禁止横向/缩放漂移。
- 多页 Shell：`shell:{nav:"left", width:154, bottom:{left,right,items}}` 固定左侧页面导航 + 底部口径/事件 ticker，内容区自动让位；配合 `state.axes.page` 选项里的 `subtitle` / `breadcrumb` / `layout` 做逐页标题、面包屑与独立布局。
- 影像/视频 Hero：`image` 支持 `scrim:"left"|"right"|"bottom"|"top"|"full"` 遮罩和 `overlays:[{kind:"hotspot"|"alert"|"label"|"card"|"progress", x, y, label, value, unit, tone, text, fields, axis, axisValue}]` 透明 HUD 叠层；写 `axis`+`axisValue` 的点位可点击联动状态轴。
- 数据叙事：`insight` 组件写 `items:[{label,text,value,unit,tone,icon}]` 做结论条 / 风险提示；`chart.annotations:[{type:"peak"|"valley"|"target"|"threshold"|"anomaly",series?,value?,label?,tone?,direction?}]` 自动画峰值/谷值/目标线/阈值线/异常点。
- 动效预设：`motion.preset:"auto"|"brush"|"scan"|"fade"`；`auto` 跟随主题（浅色→fade、全息/孪生/深海→scan、其余→brush）。只影响 `--motion` 动画版，静态 HTML 字节不变；推荐标题写 `motion.text:"word"|"char"`、图表写 `granularity:"fine"`。
- 三维地图（opt-in）：`map.engine:"three"` 复用 `mapSkin` 的色带/材质/边界/悬停色，支持 `three.ambientLight / directionalLight / shadow / background / pixelRatio / maxFps / borderColor / hoverColor`、`pedestal` 基座、`ring` 外环、POI/柱点击下钻与 `linkGroup` 悬停联动；只做 `mapHero` 或明确 `engine:"three"` 时加载，不写则零额外字节。
- 实景/视频 Hero：`image` + `scrim` 遮罩 + `overlays`（hotspot/alert/label/card/progress，可带 `axis+axisValue` 联动）；本地图片/视频用相对路径或边车 `<file>.license.json` / `assets/licenses.json` 登记授权。
- 资产交付：`deliver --require-license` 拦截缺授权媒体，`assets/asset-manifest.json` 固化媒体/瓦片/vendor 的 sha256 与授权；完整规范见 [references/3d-assets.md](references/3d-assets.md)。

## 设计默认值（照做就不难看）

- 画布 1920×1080，内容区 1872×938；`gap` 统一 14。
- 顶部 3–4 个 KPI，一行排开；纯数字 KPI 行自动收紧到 118px（带 sparkline 140px）。
- 中部一个视觉中心（地图或主趋势图），面积 ≥ 其它面板的 1.5 倍。
- 底部放明细：表格 / 状态墙 / 排行 / 时间轴。
- 组件 8–20 个；同一类型 ≤ 5 个；相邻面板不重复图表类型。
- 渲染器按 weight 分配行高，组件自带最小尺寸与可视容量；出现「最多显示 N 条」告警时放大面板或减内容，容量速查见 [references/quality.md](references/quality.md#9-容量速查19201080-实测)。
- 中文标题 ≤ 12 字；数字带单位；时间格式全屏统一。
- 一个主题贯穿全屏；异常红只给异常数据。
- 浅色主题用于会议室/汇报，深色用于值班室/监控。
- 动效强度用顶层 `fx`：深色默认 `intense`、浅色默认 `calm`，一般不用写；截图/打印/低端设备写 `off`。不要逐组件手调动画。
- 想要更强的 HUD/驾驶舱观感时，用 `"theme": { "preset": "deep-space", "chrome": "hud" }`（斜切翼板、括号角、铭牌、刻度轨、KPI 光台）；默认 `classic`，不要手写 CSS。
- 个别面板嫌装饰多，用组件级 `"chrome": false`，不要为此改主题或删面板。

更细的验收清单见 [references/quality.md](references/quality.md)。

---

## 参考文件

| 文件 | 内容 |
|------|------|
| [references/spec.md](references/spec.md) | 完整字段规范 |
| [references/layouts.md](references/layouts.md) | 13 个布局配方 + 自动布局 + 环绕（orbit）容器 |
| [references/packs.md](references/packs.md) | StylePack × ScenePack 高层风格/场景预设 + Director 自动巡演 |
| [references/fonts.md](references/fonts.md) | Brand Kit 品牌套件 + 可选字体子集（离线 @font-face / 授权清单） |
| [references/widgets.md](references/widgets.md) | 组件选择与使用 |
| [references/themes.md](references/themes.md) | 22 个主题预设（含 8 套浅色 / mapSkin / 标题栏风格）与自定义 |
| [references/data.md](references/data.md) | 数据读取、derive、审计与各组件数据形状 |
| [references/quality.md](references/quality.md) | 交付前检查清单 |
| [references/3d-assets.md](references/3d-assets.md) | 三维 / 实景 Hero / GLB 预留规范与资产授权、离线打包 |
| [references/3d-postfx.md](references/3d-postfx.md) | GLB / Bloom / DOF 后置评估与默认交付约束 |
| [schemas/screen.schema.json](schemas/screen.schema.json) | JSON Schema，编辑器补全用 |
| `templates/` | 布局模板：`operations` / `comparison` / `detail` + v8 `datacenter-2.5d` / `energy-station-2.5d` / `light-bi-park` 等 |

示例：

- `examples/flagship-command.json` — 旗舰样板（`stylePack` + `scene` + `director` 巡演 + 地图主视觉）
- `examples/flagship-hud.json` — 暗蓝青紫网格 + 城市指挥自动布局（`navy-cyan-grid + city-command-hero`，自动选到 `map-hero` → cockpit 槽位）
- `examples/flagship-light.json` — 浅色 BI 简报 + 经营总览（`light-bi-clean + executive-bento`）
- `examples/center-fullscreen-map.json` — 中间全屏地图（`blueprint` + `cockpit` 槽位 + `decor:"bezel"` 驾驶舱外框 + 圆形旋转 `map.ring`：出血地图 + 居中 KPI 行 + 左右满高侧栏 + 底部居中 dock；自动安全区保证地图主区不被遮挡，图例/缩放控制器贴安全区内侧；宽屏按 `wideStrategy` 自动扩展）
- `examples/alarm-center.json` — 运维告警（地图 + 列表 + 状态墙）
- `examples/production-monitor.json` — 生产监控（堆叠柱 + 雷达 + 漏斗 + 表格）
- `examples/city-operations.json` — 城市运行（浅色主题 + 地图 + 进度）
- `examples/dataset-operations.json` — 数据集 + 绑定（整块 / 逐字段绑定）
- `examples/named-grid.json` — 命名网格（主图跨列、侧栏跨行）
- `examples/state-operations.json` — 状态矩阵（系统切换 + 省分下钻 + hash 深链）
- `examples/system-switch.json` — 同页整块换系统（`layout` 覆盖）+ 城市光斑点位
- `examples/city-drill.json` — 省市级联下钻（树状派生 + 双 drill 轴）+ 组合图
- `examples/hud-command.json` — `theme.chrome: "hud"` 视觉语言（翼板 / 括号角 / 铭牌 / 光台）
- `examples/auto-layout.json` — 顶层 `widgets` + `layout: "auto"` 自动选型
- `examples/orbit-command.json` — `orbit` 环绕容器（中心地图 + 环绕指标 + 连接线）

---

## 需求验证台账（100 条）

用户要求做「第 N 个验证需求」或「把这次生成记进台账」时，走仓库内的 benchmark 流程（不是 screen-gen 产物能力）：

```bash
node scripts/bench.mjs add --id R001 --title "标题" --requirement prd.md
node scripts/bench.mjs start --id R001
# 用 screen-gen 生成 screen.json + render dist
node scripts/bench.mjs finish --id R001 --spec screen.json --dist dist --render-ms <timings.totalMs>
node scripts/bench.mjs build
```

- 统一页面：`benchmarks/index.html`（需求原文、产物、评分、耗时/token 全部汇总）。
- `start` 记录当前 Claude 会话 JSONL 偏移，`finish` 自动统计该段任务的 token 与墙钟时间；评分走本机 `screen-score`。
- 这是允许主动截图与跑评分的场景：截图用于评分探针和缩略图，不额外做 A/B 视觉对比。
- 流程与目录约定见 `benchmarks/README.md`；目标是累计 100 条需求。需求原文由用户提供，不要自行编造需求入账。

---

## 硬性约束

- ❌ 不手写 HTML / CSS / ECharts option；只写 JSON。
- ❌ 不引入外部依赖、不执行 `npm install`。
- ❌ 不手工抄表、不手算汇总或比率：真实数据一律先 `data` 转 records（粘贴在对话里的先落盘成文件），再用 `derive` 声明筛选/分组/汇总/排序，组件用 `bind` 引用（表达式不执行任意代码）。
- ❌ 不写自定义解析脚本：单元格里是 JSON 时用 `data --expand <字段>`，格式不认识就先改 `data` 的 ingest，而不是在项目里放 `extract.py`。
- ❌ spec 里不写成片的字面数字：≥6 个点的时间序列、≥5 个类别的分组结果、成列明细都必须来自 `datasets`。只有用户直接给出的单点 KPI 可以直接写字面量。
- ❌ 有源文件时不要跳过审计：`verify` 带上 `--audit-source`（粘贴的数据用落盘的 `data/source.md`）。
- ❌ 有需求清单时不要跳过需求门禁：`check` / `render` / `verify` 带 `--requirements`；任一 must 需求未 `full` 即失败，不得只靠人工目测放行。
- ❌ 需求文档有编号一级小节时不要合并成一张屏：先 `plan` 拆页（一节一页），确认页清单后再写 spec。
- ✅ `plan --strict` 会把叶子章节下的编号/列表项抽成候选子需求（`intake.listItems`），并把平台配置/权限/安全/告警/非功能/模型后端等章节建议写入 `outOfScope`（`intake.suggestedOutOfScope`）；批量升级旧 spec 用 `screen-gen migrate <目录> --write`（默认 dry-run，`--check` 用于 CI）。
- ✅ `screen-gen probe --screenshot shot.png --spec screen.json` 传入布局矩形做语境校准（主视觉暗区、组件内文字、低置信浮层框、页脚设计带裁切）；`verify --interaction` 同时覆盖 localState 页签切换/返回默认视图（结果在 `interaction.localStates`）。
- ✅ 存量项目一条命令升级并重渲染：`screen-gen upgrade <目录> [--motion brush]`（迁移 `version`/主题/`motion`/`footerRight` → 渲染标准版 + 动画版）；CI 用 `upgrade <目录> --check`。
- ✅ 增量缓存体积过大或变慢时：`screen-gen cache stats` 查看，`screen-gen cache prune --max-age-days 14 --max-entries 20000` 清理；批量升级用 `upgrade <目录> --jobs 4` 并行。
- ✅ `screen-gen synth <screen.json> --out data.json`（或 `screen-gen data synth`）按 `bind` 路径（含 `{轴名}` 展开）与组件 demo 模板生成确定性 `data.json`，跳过 `derive` 产物；`verify --interaction` 用 CDP 逐个点击顶栏 segment 选项校验 hash/选中态/渲染面/console。
- ✅ `verify --rendered` 用 CDP 打开真实产物，将 `visibleText` 与渲染 DOM 可见文本比对，并检查滚动溢出/canvas/console 错误（隐藏组件不能靠 spec 字段通过）；`verify --probe` 自动截图并复用版式语境校准跑视觉探针，输出 `probe`（P0 项阻断）；`dataRules` 支持引用 `derive` 结果，并支持 `when: { 轴: 值 }` 与 `eachState: true` 状态维度。
- ✅ 显式布局尺寸/容量/主次比告警可用 `screen-gen fit <spec> --write` 自动拟合权重（按 `checkRects` 诊断迭代调整，`--min-only` 只按最小尺寸拟合）；`check --fit` 会输出 `fitSuggestion`；交付视探针 `evaluateVisualDelivery` 会传入布局矩形，忽略主视觉统一暗区、已有内容组件内的局部平坦区（仅整块空组件判空面板）与组件容器内文字误报。
- ✅ `screen-gen gallery <案例根目录>` 从 manifest 或目录扫描生成离线总览页（搜索/主题/布局/告警筛选 + 标准版 / 动画版入口 + 懒加载预览）；`verify --motion` 会额外写出并静态校验 `index.motion.html`；`check --json` 的 `diagnostics` 统一包含 errors/warnings/infos 与 `level:"rect"` 尺寸问题。
- ✅ 检查作用域：`component / textExact / widgetField / series / columns / visibleText` 可写 `page`、`when: { 轴: 值 }` 限定到具体页面/状态；`visibleText` 只认组件可见字段与绑定展示数据，不认 datasets 元信息，防止关键词凑检查。
- ✅ 页面专属筛选轴写 `state.axes.<name>.appliesTo: { page: ["p2"] }`：非适用页面固定为默认值，不参与状态笛卡尔积。
- ❌ 不在产物或 spec 里写 API Key / Token / 密码。
- ❌ 不手写地图下钻 / 底图切换逻辑：用 `state` 的 `drill` 轴 + `fromGeo`，由渲染器接管。
- ✅ 地图内置 33 份省级地市边界，支持省 → 市二级下钻；台湾暂无地市边界，直辖市第二级是区。
- ❌ 不做编辑、导入、截图等平台能力；表格 CSV 导出用 `table.export`，不要手写下载脚本。只生产屏幕代码。
- ❌ 生成过程中不截图、不读图片、不读生成的 `index.html`、不跑外部调色板校验；只有用户点名「截图 / 视觉验收」才截，整次最多 2 张。
- ❌ 不读 `scripts/` 源码（除非用户要求修改渲染器）。
- ❌ 不生成 A/B 多套方案，除非用户明确要求对比。
- ✅ 默认离线：ECharts 与中国地图内联在 HTML 里。
- ✅ 状态切换 / 下钻 / 同页换整套布局写在 `state` 里，构建期展开，产物仍是单个离线 HTML。
- ✅ 页面需要持续跟随接口变化时用 `serve --live` 同源网关（服务端取数、重建、轮询刷新）；不要手写 `fetch` 塞进产物，也不要把 token 写进 spec。
- ✅ 默认演示数据；真实数据必须来自用户或用户提供的接口。
- ✅ 有疑问先看 `references/`，不要猜字段名。
