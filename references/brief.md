# brief.json：契约模式

`brief.json` 是 PRD 与 `screen.json` 之间的可评审契约。它只描述内容、槽位、数据绑定和状态，不描述自由布局。

```bash
node bin/screen-gen.mjs brief brief.json --out screen.json --requirements requirements.json
node bin/screen-gen.mjs brief brief.json --out screen.json --requirements requirements.json --check
node bin/screen-gen.mjs check screen.json --data data.json --requirements requirements.json
```

`--check` 只编译并比较、不写盘：`screen.json` / `requirements.json` 与 brief 编译结果逐字节不一致就退出 1。CI 或提交前跑它，防止手改产物或改完 brief 忘记重新编译。

写盘前会先跑一次完整 `validateSpec`：编译结果有 error（例如 stage 宽高比不一致、组件字段写错）时退出 1，不会写出非法的 `screen.json`。

## 模式

- `contract`：固定模板 + 固定槽位，默认。
- `guided`：`template: "custom"` + `brief.layout`，保留自定义布局；槽位检查可退化。
- `free`：不经过 brief，直接写 `screen.json`；不属于契约模式。

示例：

- `briefs/operations.example.json`：contract，`operations` 三栏 + KPI + 底部。
- `briefs/custom-ultrawide.example.json`：guided + custom，32:9（3840×1080）四栏。
- `briefs/guided-stage.example.json`：guided + custom + `stage`，2K 原生输出（3840×2160 / 设计 2560×1440）+ 满屏地图浮层。

## 顶层字段

| 字段 | 说明 |
|---|---|
| `version` | 固定 `"1.0"` |
| `mode` | `contract` / `guided`；缺省 `contract` |
| `template` | `operations` / `map-center` / `comparison` / `detail` / `review` / `custom` |
| `title` / `subtitle` | 标题原文 |
| `theme` / `stage` / `hud` / `footer` | 与 screen.json 同义 |
| `titleStyle` / `density` / `decor` / `fx` / `themePanel` | 与 screen.json 同义 |
| `dataStatus` | 数据截至/版本/来源；会渲染成页脚口径胶囊 |
| `datasets` / `derive` / `state` | 与 screen.json 同义 |
| `live` | 实时配置；`mode:"client"` 可直接由 brief 编译进产物（gateway 仍用 `serve --live --brief`） |
| `slots` | 槽位数组；见下 |
| `layout` | 仅 `template:"custom"` 时使用 |

## 槽位

```json
"slots": {
  "kpi": [],
  "main.left": [],
  "main.center": [],
  "main.right": [],
  "bottom": []
}
```

- 数组顺序就是组件顺序。
- 组件未写 `id` 时，编译器稳定生成 `kpi-1` / `left-1` / `center-1` / `bottom-1`。
- 每个组件自动写入 `slot` 字段，供 `slot` 门禁检查。
- 槽位只锁位置，不锁组件类型；`main.center` 可以是 chart、map、table、hero。
- 每个 template 只消费自己的槽位（例如 `comparison` 没有 `main.center`）；写了模板不消费的槽位会直接报错，不会被静默丢弃。`template:"custom"` 请把组件写进 `brief.layout`，不要再用 `slots`。

### 四段式模板 `review`

`review` 按 PRD 常见的「顶栏 KPI → 主图整行 → 运营四栏 → 底部四栏」组织，固定 4 行：

```json
"slots": {
  "kpi": [],
  "hero": [],
  "ops": [],
  "bottom": []
}
```

- `kpi` / `ops` / `bottom` 里的组件并排成列；`hero` 通常只放一个整行主图。
- 行高权重：`kpi 0.52 / hero 0.97 / ops 1.4 / bottom 0.94`，可保留 PRD 的 Z-KPI→Z-HERO→Z-OPS→Z-BOT 信息架构。
- 适合经营分析、月度复盘这类「一张主图 + 上下两排模块」的屏。

## 自动需求门禁

`--requirements` 会从 brief 生成：

- 每个槽位的 `slot` 检查；
- 每个组件标题的 `textExact` 检查；
- 标题里含 `{axis}` 的 `boundTitle` 检查；
- brief 声明的每个状态轴及其轴值的 `state` 检查；
- 有 `dataStatus` 时的 `source` 检查。

这让“KPI 简写、KPI 放错栏、标题不跟状态切、没有数据口径”在 `check` 阶段直接失败。

### PRD intake 与草稿（`plan --scaffold`）

`plan 需求.md --strict --scaffold --out docs/plan` 会确定性抽取并输出：

- `intake.json`：章节、页面清单、表格分类（FR / 指标口径 / 交互 / 验收）、指标与公式、交互规则、数据来源、模块清单、筛选轴（`stateAxes`）、未列选项的筛选维度提示（`filterHints`）、叶子章节的编号/列表项（`listItems`）、平台/后端/管控章节的排除建议（`suggestedOutOfScope`）与待确认问题；筛选轴只识别原文明确列出的枚举（时间范围仅含今日/本月/本季/本年、按时间（白天/夜间）切换、支持切换年度/季度/月度等），不猜测业务枚举；
- `intake.formulas` 为结构化公式/勾稽规则：除指标口径表与正文行外也扫描 FR 表等表格单元格（保留 `row` 行号），每条含 `text / section` 及解析结果 `kind`（`ratio` / `sum` / `difference` / `share-total` / `threshold` / `equation`）、`op`、`lhs`、`rhs`、`operands`、可选 `scale`（×100）；支持 LaTeX（`\text{}` / `\div` / `\times` / `\sum` / `\%`）与全角运算符规范化，过滤性能/接口 SLA 噪声；`openQuestions` 与 `open-questions.md` 汇总 kind 统计并提示绑定字段后转成 `dataRules` + `rule` / `relation` 检查；
- `requirements.json`：按叶子章节生成的草稿，带来源引用与**建议检查项**（component / interaction / state 等，可在 `suggested` 标记中识别，需人工核对）；
- `coverage.md` / `assumptions.md` / `open-questions.md`；
- `screen.draft.json`（仅 `--scaffold`）：按页面与模块关键词生成的结构合法草稿，支持多页 `state.axes.page`、全屏地图 stage 布局、KPI/地图/趋势/表格/进度/状态等推断；显式筛选轴会自动并入 `state.axes`（默认状态组合预算 ≤64，带省分下钻 128，超出的轴写进 footer 提示）；**不包含真实数据与业务口径，不能直接当最终交付**。
- **省分下钻自动联动**：PRD 提到省分/省份且草稿包含地图时，`plan --scaffold` 会自动添加 `control:"drill"` 的 `province` 轴（全国 + 31 省），生成省份份额/地图（全国省界 + 各省地市边界）与每个数据组件的模板数据集 + `derive shape:"scope"`，并把组件 `bind` 自动改成 `{province}` 插值；KPI、趋势、排行、表格、地图、面板内 `localState` 视图都会随省分切换。`--clean` 不生成演示派生，并会移除草稿上的 `bind`。
- requirements 草稿：筛选轴被需求原文提到且包含筛选/切换/联动/范围等语义时，自动建议 `{type:"state", axis, values, mode:"all"}` 检查项；只有维度名没有枚举选项时写入 `filterHints` 与待确认问题，不生成假选项。

无编号短 PRD 会回退到二级 Markdown 标题；R011 这类纯文本编号 PRD 也能识别点分章节。

### 检查类型与判定

需求清单也可以手写；`checks` 支持 17 种类型（基础 9 种与 screen-score `coverage_check.py` 对齐，另含 v8.3 需求门禁扩展）：

| type | 必填字段 | 判定 |
|---|---|---|
| `component` | 可选 `types` / `titleAny` / `kinds` / `min` | 匹配组件数 ≥ `min`（默认 1）；不写选择器时命中所有组件 |
| `text` / `field` | `terms` 或 `keywords`；可选 `mode` | 子串匹配结果文档；`mode:"all"`（默认）要求全部命中，`"any"` 命中一个即可。命中仅出现在 datasets/元信息而从未进入可见组件时，门禁 lint 会提示（不阻断） |
| `visibleText` | `terms` 或 `keywords`；可选 `mode`、`widgetId` / `titleAny` / `types`、`page` / `when` / `state` | 只匹配组件**可见字段**（标题、标签、图例系列名、表格列/行、地图 tooltip 字段等）与 `bind` 解析后的展示数据，不扫描 datasets 元信息；用于防止关键词填充绕过需求门禁 |
| `textExact` | `widgetId`（或 `id`）+ `text`（或 `value`） | 指定字段（默认 `title`）经 NFKC + 去空白后精确相等 |
| `slot` | `slot`；可选 `types` / `min` | 按组件 `slot`（或平台形态的 `option.slot`）匹配数量 ≥ `min` |
| `boundTitle` | `widgetId` + `axis` | 标题含 `{axis}`，或该轴每个 option 的 `widgets.<widgetId>.title` 都非空（`null` 不算） |
| `source` | 可选 `requires` / `require` | `dataStatus` 的字段都非空；默认要求 `asOf` 与 `version`，`null` / `""` 均算缺失 |
| `state` | `axis`；可选 `values` / `mode` | 省略 `values` 时只要求轴已声明；有 `values` 时按 axis options + scene.when 比对 |
| `manual` | 无 | 永不判为完全覆盖，需人工确认 |
| `page` | 可选 `axis`（默认 `page`）/ `labels` / `values` / `mode` | 校验页面轴存在且标签/取值命中 |
| `layout` | 可选 `layoutType` / `widgetTypes` / `forbidTypes` / `minWidgets` / `singleMap` / `mapHero` | 任一布局（含状态 option/scene layout）满足结构约束 |
| `interaction` | `feature`（drill / filters / crossFilter / deepLink / multiSelect / panelTabs / embed / kiosk 等） | 校验下钻轴/组件或 `interaction` 配置、面板控件 |
| `series` | `widgetId` 或 `titleAny`；可选 `series`/`names`、`order:true`、`min`、`mode` | 图表系列名称与相对顺序（如 全量→付费→免费） |
| `columns` | `widgetId` 或 `titleAny`；可选 `keys`/`columns`/`labels`、`order:true`、`min` | 表格列 key/label 与数量 |
| `rule` | `ruleId` | 引用 `dataRules` 的规则结果，必须通过 |
| `widgetField` | `widgetId` 或 `titleAny`；`path`（支持点号/数组下标，如 `unit`、`title`、`series.0.name`）；`equals` / `text` / `oneOf` / `notEquals` / `contains` / `pattern` | 校验组件字段展示值/单位/格式，支持正则（`pattern`+`flags`） |
| `relation` | `left` + `op`（`>=`/`>`/`<=`/`<`/`==`/`!=`）+ `right`；可选 `tolerance` | 跨数据集/组件字段勾稽；操作数可写路径字符串、字面量，或 `{ path, field?, sum?:true }` / `{ widgetId, path, field?, sum?:true }`（如模型占比合计 `== 100`、月峰值 `>=` 日峰值） |

- `partial` / `none` 都不通过；需求 `mode:"any"` 时任一 check 通过即 `full`，默认 `"all"` 要求全部通过。
- **作用域**：`component` / `textExact` / `widgetField` / `series` / `columns` / `visibleText` 支持 `page`、`when: { 轴: 值 }`、`state: { 轴: 值 }`，只在对应状态布局与 options.widgets 覆盖后的组件集合中匹配；跨页需求可分别断言每页内容。
- `source-prd`：`check/verify/deliver --requirements ... --source-prd prd.md` 额外校验源 PRD 的叶子编号章节覆盖率（必须 100% 映射或在 `outOfScope` 说明）；缺章节会进入 `blocking`（`section:<id>`）。
- `dataRules`：顶层规则用安全表达式校验数据勾稽，例如 `{ "id": "D-share", "expr": "sum(\"models-employee-month\", \"sharePct\")", "equals": 100, "tolerance": 0.5 }`；失败以 `rule:<id>` 阻断。
- `dataRules` 现在会先计算 `derive` 结果再求值，可引用派生数据集路径；规则可写 `when: { period: "month" }` 在指定状态上下文求值（derive 的 `{轴名}` 过滤同步生效），或写 `eachState: true` 要求所有状态组合都满足（结果 `states` 记录逐状态明细）。
- 组件 `component` / `series` / `columns` 检查会读取状态轴 option 与 scene 的 `widgets` 标题/列覆盖。
- `text` / `field` 在给了 `--data` 时会同时搜索数据文件内容；screen-score 只搜索结果文档，这是本实现的扩展。
- 组件池比 screen-score 宽：会摊平 `stage` / `orbit`，并扫描状态 option/scene 布局与顶层 `widgets`；暂不支持平台的 `--screen` / `components` 输入形态。
- 清单结构问题（空 `checks`、未知类型、空 `terms`、缺 `widgetId`/`slot`/`axis`）只输出 ⚠ 告警，不改变退出码。

## 标题随状态切换

```json
{ "title": "{system} 用户发展态势" }
```

状态渲染时会把 `{system}` 替换为轴选项的 `label`。也可以在每个 state option 的 `widgets` 里显式覆盖标题。

## 与 Free 模式的关系

Contract 适合重复交付、多人评审、跨 agent 对齐的屏；Free 保留给一次性视觉探索、GIS、异形屏。  
不要强制所有需求走 brief，否则会限制结构上限。


`interaction` 的 `drill` 检查可加 `linkAll: true`（可选 `exempt`）：要求所有数据组件绑定 `{轴名}`，对应 lint 规则 `DSL070`。

地图皮肤与主题模式不匹配（深色主题配浅色 `mapSkin` / 浅色主题配深色 `mapSkin`）会触发 `lint` 规则 `DSL071`；推荐省略 `mapSkin` 让地图跟随主题。
