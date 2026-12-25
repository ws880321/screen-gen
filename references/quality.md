# 质量检查

交付前逐条过一遍。带 ✅ 的必须满足。

## 1. 结构

- ✅ 全屏只有一个视觉中心（地图或最大的趋势图），面积明显大于其它面板。
- ✅ 顶部有 3–4 个 KPI，给整屏定调。
- ✅ 组件总数 8–20；同一类型不超过 5 个。
- ✅ 相邻面板不出现两个完全相同的图表类型。
- ✅ 每一行的高度与内容匹配：表格/列表行高足够，KPI 不被压扁。
- ✅ 没有大片空白：底部一行要填满，或主动减少一行。
- ✅ 有需求清单时，`--requirements` 门禁通过：每条 must 需求 `full`，`partial` / `none` 都算未覆盖；`--source-prd` 校验源 PRD 叶子章节 100% 映射，`dataRules` 校验守恒/占比等数据规则。检查类型与判定见 [brief.md](brief.md#检查类型与判定)；门禁结果可用 `--requirements-out coverage.json` / `--requirements-md report.md` 落盘。
- ✅ 交付汇报分开写清：结构校验 / 需求覆盖（含源章节覆盖）/ 数据规则 / 数据审计，不用一句「可以交付」代替未执行的门禁。

## 2. 文案

- ✅ 主标题 6–16 个汉字；副标题可英文。
- ✅ 面板标题 ≤ 12 个汉字，不加句号。
- ✅ 数字带单位；百分比保留 1 位小数即可。
- ✅ 时间格式统一（全屏用 `09:28` 或 `09:28:14`，不要混用）。
- ✅ 同义字段统一叫法（不要一处「告警数」、一处「告警数量」）。
- ❌ 面板里不写完整句子，不写「如下图所示」。
- ❌ 不编造具体到个位的真实业务数字；演示数据要在页脚标注。

## 3. 布局

- ✅ 跑过 `check.mjs`，没有 error。
- ✅ 尺寸警告逐条看过；KPI < 150×120、图表 < 260×160、地图 < 500×320 基本都会截断。
- ✅ 权重总和不必等于 1，但同一行的比例要符合直觉（主图更大）。
- ✅ `gap` 全屏一致，通常 14；不要一行 8 一行 24。
- ✅ 嵌套不超过 3 层；超过说明结构过碎。
- ✅ 用 `grid` 时，`areas` 的每个名字都能在 `children.id` 找到，且没有组件漏放；同名区域是矩形。

## 4. 颜色

- ✅ 一个主题贯穿全屏。
- ✅ 强调色只用于重点；异常红只出现在异常数据上。
- ✅ KPI 的 `tone` 有区分，不要四个都一样。
- ✅ 图表系列色来自主题调色板；不要手写刺眼的纯红/纯绿。
- ✅ `check` 没有对比度错误：`text`/`text2`/`muted`/语义色 ≥ 4.5:1，`accent` ≥ 3:1，系列色 ≥ 3:1。
- ✅ 浅色主题的 `muted` 与系列色已压深；不要把深色主题的亮色直接搬到白底上。
- ✅ 涨跌、正常/异常同时有 ▲/▼ 或文字，不只靠红绿；`check` 的色觉障碍提示要看一眼。
- ✅ 语义色走主题变量（`ok`/`bad`/`warn`），自定义主题时不要只改强调色。

## 5. 数据

- ✅ 轴类图表的 `categories` 与每个 `series.data` 等长。
- ✅ 雷达每个系列的 `data` 与 `indicators` 等长。
- ✅ 地图省份名称能匹配（check 会警告）。
- ✅ 饼图类别 4–6 个，多余的合并为「其他」。
- ✅ 表格列 4–6 个，状态词短。
- ✅ 用真实数据时，页脚写明数据来源与时间。
- ✅ 用真实数据时，`audit --source <原始数据>` 退出码为 0；被改写或凑数的值必须先修掉。
- ✅ KPI 的字符串数值（如 `"1.2万"`）能原样显示，且不被演示数据覆盖。
- ✅ 字段名没有拼写错误（未知字段会直接报错）。
- ✅ 多个组件共用同一份数据时写进 `datasets` 并用 `bind` 引用，没有重复抄写。
- ✅ `bind` 路径都能解析（`check` 无 `E_BINDING`），没有靠演示数据掩盖绑定失败。
- ✅ custom 内容不含 `<script>`/事件属性；确需原始 HTML 时确认是可信内容并加 `--allow-html`。

## 6. 视觉验收（可选）

**默认不做。** 用户说“看效果”也先交付 HTML；只有点名「截图 / 视觉验收」时才执行。不要为了验收反复截图、裁图、读图片，也不要读取生成的 `index.html`。

需要时：

```bash
node scripts/render.mjs screen.json --out dist
node scripts/serve.mjs dist
# 打开 http://127.0.0.1:8080/
```

检查项：

- ✅ 浏览器控制台没有报错。
- ✅ 所有图表都渲染出内容（不是空白 canvas）。
- ✅ 没有文字溢出面板、没有被裁掉的行。
- ✅ 地图省份有颜色差异，不是一片同色。
- ✅ 1366×768 和 1920×1080 下都完整显示（整体缩放，不应出现滚动条）。
- ✅ 双击进入全屏正常。

需要截图时只截 1920×1080 一张，按上面清单核对；不要裁图后反复读图。`verify --screenshot` 默认走 CDP（--remote-debugging-pipe）：等加载/字体/动画稳定后截图，并收集 `console.error` / 未捕获异常 / Log error 作为警告输出（旧版 Chrome 不可用时自动回退 `--screenshot`）。

**实时网关（`serve --live`）额外验收**：

- ✅ 接口正常：一个 `interval` 内 `/live/version` 版本递增，页面自动刷新，页脚 `asOf` 更新。
- ✅ 接口失败：版本不递增，页面保留 last-good，右下角出现 stale 角标，不白屏。
- ✅ 断网：静态快照仍可读；恢复后自动续更。
- ✅ HTML 内无 token；只有网关返回的预览页 `connect-src 'self'`，落盘产物仍是 `'none'`。
- ✅ 状态切换后仍取对应状态数据，不混用（state 矩阵由构建期生成，网关整页重建）。

**视觉探针（`probe.json` / `summary.detectedChecks`）**：

- 门禁项（可触发 P0）：`SC-CLIP`（裁切）、`SC-OVERLAY`（浮层残留）、`SC-BLANK-PANEL`（空面板）、`SC-CONTRAST`（低对比）、`SC-NO-CONTAINER`（无容器文字）。
- 诊断项（默认只报告，不单独触发 P0）：`SC-WHITESPACE`（大片低方差留白面积占比；单块居中留白且四周有内容/区域带渐变时按 `hero-whitespace` / `hero-glow` 豁免）、`SC-DENSITY`（有效内容密度 + 四象限失衡）、`SC-ALIGN`（文本左缘大量孤立对齐点，提示内边距/行首参差）、`SC-FOCAL`（中心内容密度显著低于四周，提示主视觉偏空或被边栏抢焦点；检测到中心渐变/高亮 hero 信号时 `suppressedByHero` 豁免）。
- 正向视觉评价：`node scripts/style-eval.mjs --spec <screen.json> [--packs all --blind]` 生成 1920×1080 + 320×180 截图并评估缩略图主视觉识别度、StylePack 家族一致性、匿名盲评排序；方法与基线见 `benchmarks/visual-eval.md`。
- 语境校准：`verify --probe` 与 `evaluateVisualDelivery` / `deliver --gate` 会把版式矩形传入探针——主视觉组件（map/globe/scene/image/figure/hero）内的暗色留白不再判 `SC-BLANK-PANEL`；已有可见内容的组件内部局部平坦区（组件内容区非平坦单元格 ≥ `minWidgetContentCells`(8) 且占比 ≥ `minWidgetContentRatio`(0.01)）也不算空面板，只有整块空组件保留 P0（阈值可在 `PROBE_THRESHOLDS['SC-BLANK-PANEL']` 调整）；位于组件卡片内或头部/页脚设计带的文字不再判 `SC-NO-CONTAINER`，低于高置信阈值的装饰线框不再判 `SC-OVERLAY`，末行落在页脚设计带内的 `SC-CLIP` 自动豁免（`suppressed:"footer-band"`），结果写入探针 `calibration` 字段（`droppedBlank/droppedVisual/droppedPopulated/droppedNoContainer/droppedOverlay/droppedClip`）。
- 诊断项触发时优先检查对应区域是否内容过少、布局头轻脚重或对齐不统一；如为有意的负空间设计可忽略。

- 主视觉布局（`stage` / `hero-rails` / `orbit`）会检查主视觉面积占比与主次关系：主视觉过小或被次大面板压过时 `check` 给出布局警告，优先调整 hero 权重/侧栏宽度，而不是删业务面板。

## 7. 性能与离线

- 默认内联 ECharts + 中国地图，HTML 约 1.1–1.7 MB；这是离线可用的代价，正常。
- 多个大屏部署到同一目录时用 `--assets shared`，公共资源只存一份，单页 HTML 约 40 KB。
- 不需要联网、不需要安装依赖、不需要构建。
- 图表数量对性能影响很小；避免单个页面超过 30 个 canvas。
- 动画只使用 `transform` / `opacity`；表格滚动用 CSS animation。
- 效果强度用顶层 `fx` 控制（`off` / `calm` / `standard` / `intense`）。深色主题默认 `intense`，浅色默认 `calm`；`intense` 且组件超过 18 个时 `check` 会提示掉帧风险，优先降档而不是删数据。
- 个别面板嫌装饰多，用组件级 `"chrome": false` 去掉描边流光/角标，保留面板底色与标题。

## 8. 安全

- ❌ 不在 spec、data、产物里写任何 API Key、Token、密码。
- ❌ 不把用户输入拼进 `custom.html` / `custom.svg`。
- ✅ 外部图片优先下载到本地再用相对路径；必须用远程图片时确认可访问。
- ✅ 产物不含 `fetch`、WebSocket、第三方统计脚本。

## 常见问题排查

| 现象 | 原因 | 处理 |
|------|------|------|
| KPI 没有迷你趋势线 | 组件高度 < 140px | 增大高度或删掉 `spark` |
| 饼图标签重叠 / 被裁 | 面板太窄 | 渲染器自动把图例移到圆环下方两列；仍挤就减少类别 |
| 表格只显示一部分 | 行数超出可视区 | 正常，会自动滚动；不想滚动就减少行数 |
| 地图有的省份没颜色 | 名称不匹配 / 没有数据 | 看 check 警告；省名用简称 |
| 文字被截断 | 面板太小 | 看尺寸警告，调权重或减内容 |
| 图表空白 | 数据形状不对 | 对照 data.md 检查 `series` / `items` |
| 浅色主题标题看不见 | 用了自定义主题但没改 `text` | 设置 `text` 为深色 |
| 页面出现滚动条 | 浏览器窗口比例与 16:9 差异大 | 正常，舞台会等比缩放并居中 |

## 9. 容量速查（1920×1080 实测）

渲染器按容器权重分配高度，根 col 各行 weight 合计控制在 3.8–3.9。按下面的容量排组件，出现「最多显示 N 条」告警就换行位或减内容，不要靠绝对定位硬压。

| 行高 | 能放下 |
|---|---|
| 322px | rank 6 项 · status 2 列 6–8 卡 · timeline 6 节点 · list 5 条 · map ≥ 600×320 |
| 243px | table 3 行（pageSize ≤ 3）· progress 4 项 · 6–8 点趋势图 · rank ≤ 4 · list ≤ 3 · timeline ≤ 4 |
| 223px | 整行 combo/折线（≤ 13 点）；不要再并排放其它组件 |

- 一行 4 个面板是上限；同时要地图 + 4 个高密度面板时删一个。
- donut/pie 面板宽度 ≥ 380px、类别名 ≤ 4 字，否则图例被截断。
- 声明 `state` 分段轴时，底部切换条会占用画布最下沿的空间；底行别放关键信息。
- 默认不截图；只有用户点名「截图 / 视觉验收」时才截，整次最多 2 张，改动后优先靠 `check` 的容量提示和文本核对。
- 17 套主题预设（12 套深色 + 5 套浅色：`light-business` / `light-ocean` / `light-paper` / `light-industrial` / `light-bi`，另含 `indigo-orange` / `teal-violet` / `navy-cyan` 三套参考配色）。旧 id（`tech-blue`/`navy-gold` 等）作为别名接受，但新 spec 直接用 themes.md 里的 17 个规范 id。
- 告警类用 `deep-space` + 红色只点缀Ⅰ级/异常，不要整屏红。
- table 的数据集必须是 `{ "rows": [...] }`；写 `{ "items": [...] }` 会被忽略并回退演示数据（伴随 `rows 中的字段 name、value、time 没有对应 column` 告警）。rank/status/donut/map 才用 `items`。
- bar/line/combo 的数据集必须是 `{ "categories": [...], "series": [{ "name", "type", "data": [...] }] }`；只写 `{ "items": [...] }` 会被忽略并补演示的「本期/上期」两组假数据 —— 柱图看着正常，语义全错。`items` 只适用于 pie/donut/rank/status/progress/map/timeline/list。
- 类目名必须唯一：同一类目重复出现（如两天都写 `00:00`）会被 ECharts 叠在同一刻度上，看起来像丢数据；跨天用 `0h`–`44h` 或 `2日00` 这类短标签。
- 折线量程窄（如水位 150–153 落在 0–180 轴）会压成平线，看不出趋势；改成「距基准」指标（距警戒/距目标）或换小量纲，别让平线冒充趋势。

## 设计质量 lint（2026-12-21）

- `DSL070`：下钻轴存在未绑定 `{轴名}` 的数据组件（下钻后不联动）。
- `DSL071`：地图皮肤深浅与主题模式不匹配（深色主题用浅色 `mapSkin` 会发白）。
- `DSL080`：≥6 个数据面板权重/尺寸过于均匀（卡片墙风险），建议提高主视觉权重或使用 `layers`/`art` 自由构图。
