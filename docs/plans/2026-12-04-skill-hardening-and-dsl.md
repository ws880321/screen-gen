# screen-gen 技能加固与 DSL 标准计划

> 启动：2026-12-07（W1，周一）
> 版本：v0.8.0（DSL 标准）→ v0.9.0（二次修改 + 交付 + 速度）→ v0.10.0（设计表现力 + 地图/GIS，可选）
> 前置事实：单屏渲染 0.5–0.8s；同一 spec 两次渲染 HTML **字节完全一致**（sha256 已实测），可直接用于哈希、缓存与回归。

## 0. 执行总览

### 0.1 工作流与优先级

| 工作流 | 内容 | 优先级 | 版本 |
|--------|------|--------|------|
| A DSL 标准 | per-type schema、严格版本、`describe`、`fmt`、`lint`、fixtures、文档、清洁重写 | P0 | v0.8.0 |
| B 二次修改 | `edit`、`diff`、`--patch`、增量缓存、`--watch` | P0（W3 起） | v0.9.0 |
| C 交付 | `deliver` + manifest、gzip、交付校验、多页/zip | P1 | v0.9.0 |
| D 速度 | `--timing`、资源缓存、校验去重、确定性契约 | P1（D1/D4 为 P0） | v0.8–0.9 |
| E 额外加固 | 结构化错误、黄金哈希、`dev`、安全扫描、视觉回归 | P0（E1/E2） | v0.8–0.9 |
| F 设计表现力 | `metrics`、`density`、`map.callout`、舞台装饰、伪 3D、参考屏 fixture | P2 | v0.10.0 |
| G 地图/GIS | `stage` 叠层、`roam`、图层、坐标系、离线底图、GIS 数据入口 | P2 | v0.10.0 |

### 0.2 周概览

| 周 | 工作流 | 主交付 |
|----|--------|--------|
| W1 | A1、A2、A3、A8、D1 基线、D4 | per-type schema、版本/严格校验、`describe`、示例清洁重写、计时基线、确定性测试 |
| W2 | A4、A5、A6、A7、E1、E2 | `fmt`、`lint` 规则码、fixtures、文档生成、结构化错误、黄金哈希 |
| W3 | B1、B2、B3、C1、C2 | `edit`、`diff`、`--patch`、`deliver` + manifest + gzip |
| W4 | B4、B5、C3、C4、C5、D2–D3、E3、E4 | 增量缓存、watch、交付校验、多页/zip、资源缓存、`dev`、安全扫描 |
| W5（可选） | F、G0 | 组件能力补齐、满屏地图 + 浮层 |
| W6（可选） | G1–G3 | 地图 roam/控制条、数据图层、坐标系 |
| W7（可选） | G4–G6 | 离线底图、GIS 数据入口、性能预算 |

### 0.3 依赖关系

- **A1 → A2/A5/A6/A7**：per-type schema 是严格校验、规则码、fixtures、文档生成的前置；A8 在 A1/A2 后一次改完。
- **A4 → B1/B2/B4**：规范化输出是无格式噪声 diff 与缓存键的前置。
- **D4 → C1/B4/E2**：确定性产物契约是 manifest 哈希、缓存命中、黄金哈希的共同前提，W1 固化成测试。
- **E1 → B1/C1**：结构化错误放在 W2，W3 的 `edit`/`deliver` 直接复用。
- **D1（W1 起）→ D2/D3 决策**：先测基线，缓存收益以实测为准。
- **A1 → G0**：`stage` 布局的 `rect`/`bleed` 字段要进 per-type schema。
- **G0 → G1–G3 → G4–G6**：地图能力按层递进，坐标系统一在底图之前完成。

### 0.4 W1 开工清单（周一）

1. `git checkout -b feat/dsl-v1`
2. 跑基线：`node scripts/test.mjs`；对 `examples/*.json` 逐个 `render`，记录耗时与体积（D1 基线）。
3. 固化确定性：同一 spec 连续渲染两次，断言 sha256 相同（D4）。
4. 重写 `schemas/screen.schema.json`：`widgetBase` + 每组件 `$defs` + `oneOf`（A1）。
5. 版本与严格校验：字符串 `"1.0"`、`DSL001`/`DSL002`/`DSL003`（A2）。
6. `describe` + `catalog.json`（A3）。
7. 清洁重写 `examples/`、`templates/`、fixtures（A8）。
8. 收尾：全量 test + 每个 example `check`，打 `v0.8.0-alpha`。

### 0.5 每周固定动作

- `node scripts/test.mjs` 全绿；每个 `examples/*.json` 过 `check`。
- 新增字段/规则同步 schema、catalog、docs，测试断言三方一致。
- 改渲染器必跑黄金哈希；哈希变化必须显式更新并写原因。

## 1. 决策与约束

### 1.1 已确认决策

- **DSL 清洁重来，不考虑既有项目兼容**：直接定义 v1 规范，一次性重写 `examples/`、`templates/`、`fixtures/`；不写迁移工具。
- **标准在后台**：正常生成路径不新增必跑步骤；标准通过「更早报错 + 更准的机器目录」降低 retry。
- **零依赖、离线、CSP 不变**：产物仍是单个自包含 HTML，`connect-src 'none'`。
- **渲染器是唯一实现**：标准服务于本技能质量，不对外发布、不做多级符合性等级。
- **`version` 用字符串 `"1.0"`**；整数 `1` 视为旧写法，命中 `DSL003` / `DSL060`。
- **别名只保留文档化别名**：`links` 是 `routes` 的正式名，旧主题 id 仅作别名并在 `describe` 标注；其余历史写法删除。
- **`deliver` 默认不截图**；`--screenshot` 显式开启（依赖本机 Chrome / Playwright shell）。
- **多页导出与 zip 放 W4 尾部且可选**：先做 C3 `deliver --check`，C4/C5 有余量再做。
- **A1 采用方案 B**：保留 `validateSpec` 为规范校验，schema 作编辑器补全 + 符合性目标，用 `WIDGET_KEYS_BY_TYPE` 补类型专有字段检查。
- **地图默认离线**；在线瓦片与高德/百度 SDK 不做（联网 + Key + CSP 冲突）。
- **满屏叠层用 `layout.type: "stage"`**；浮层面板默认 `panel: "translucent"`。

### 1.2 本期明确不做

- 完整 JSON Schema 通用校验器（选方案 B）。
- DSL 语义化版本迁移矩阵、deprecation 周期（无旧项目）。
- 对外托管 `$id`、公开标准、第三方实现认证。
- 平台能力（在线编辑、导入导出、部署上传）。
- 在线地图 SDK / 在线瓦片 / 需要 API Key 的底图。

## 2. 工作流 A：DSL 标准（P0）

### A1. per-type schema + 类型专有字段校验

- 现状：`schemas/screen.schema.json` 的 `widget` 是扁平对象 + `type` enum，任意组件能写任意字段；`lib/schema.mjs` 从 `$defs.widget.properties` 取并集。
- 目标：
  - 新增 `$defs.widgetBase`（公共字段），每种组件 `$defs.widget<Type>` = `allOf: [$ref widgetBase, {properties:{type:{const:"<type>"}, ...专有字段}}]`。
  - `widget` 改为 `oneOf: [$ref widgetKpi, ...]`。
  - `$id` 改为稳定 `urn:screen-gen:dsl:1`。
  - `lib/schema.mjs` 导出 `WIDGET_KEYS_BY_TYPE`、`DSL_VERSION`、`SCHEMA_SHA256`。
- 校验策略：方案 B（保留 `validateSpec`），用 `WIDGET_KEYS_BY_TYPE` 增加「类型专有字段」检查。
- 落点：`schemas/screen.schema.json`、`scripts/lib/schema.mjs`、`scripts/lib/validate.mjs`、`scripts/test.mjs`。

### A2. 版本与严格校验

- `version` 为字符串 `"1.0"`（不再支持整数）。
- `validateSpec`：
  - 缺失 / 非法 / 不支持的 major → error（`DSL003`）。
  - 顶层未知字段从 warn 升为 error（`DSL001`），与 `additionalProperties:false` 对齐。
  - 组件未知字段保持 error（`DSL002`），并输出建议字段（编辑距离最近的合法字段）。
- 落点：`scripts/lib/validate.mjs`、`schemas/screen.schema.json`。

### A3. 机器目录 `describe` / `catalog`

- 新增 `screen-gen describe [type] [--json] [--out catalog.json]`：
  - 输出来自 schema + 注册表：`type/aliases/requiredFields/fields/dataShape/minSize/needsTitle/dataWidget/capabilities`。
  - agent 不读源码即可写对字段；CI 断言 schema、注册表、目录三方一致。
- 生成物：`catalog.json`（可嵌入 SKILL 的字段速查）。
- 落点：新增 `scripts/describe.mjs` + `scripts/lib/catalog.mjs`；`bin/screen-gen.mjs` 注册命令。

### A4. 规范化 `fmt`

- `screen-gen fmt <spec> [--check]`：稳定键序、2 空格、UTF-8、末尾换行；`--check` 返回 1 表示需要格式化。
- 为 `diff` / `edit` / 缓存提供无格式噪声基线。
- 落点：新增 `scripts/fmt.mjs` + `scripts/lib/canonical.mjs`。

### A5. 规则码 `lint`

- `screen-gen lint <spec> [--json]`：在 `check` 之上输出稳定规则码；不影响渲染，退出码按 error 计。
- 起始规则集：

| 码 | 级别 | 含义 |
|----|------|------|
| DSL001 | error | 顶层未知字段 |
| DSL002 | error | 组件未知字段（附建议字段） |
| DSL003 | error | version 缺失/不支持 |
| DSL010 | error | 组件 id 重复 |
| DSL011 | warn | id 不符合 `kebab-case` |
| DSL020 | warn | 标题超过建议长度 |
| DSL030 | warn | 手写字面量应改 datasets（≥6 点序列 / ≥5 类分组 / 成列明细） |
| DSL040 | info | 组件数量或配额偏离建议 |
| DSL050 | warn | state 组合数偏多（复用现有 `WARN_STATES`） |
| DSL060 | error | 已移除的旧写法（如 `routes`、整数 version） |

- 落点：新增 `scripts/lint.mjs` + `scripts/lib/lint.mjs`；`check` 复用同一套规则码输出。

### A6. 符合性 fixtures + 同步测试

- `fixtures/dsl/`：每种组件、容器、state 构造 → 最小合法用例 + 典型非法用例（每个非法用例断言具体规则码）。
- CI 测试：
  - 所有 `examples/`、`templates/`、`fixtures/` 通过 `validateSpec` 且无 error。
  - schema enum ↔ 注册表 `WIDGET_TYPES` ↔ `catalog.json` 三方一致。
  - 非法用例命中预期规则码。
- 落点：`fixtures/dsl/`、`scripts/test.mjs`。

### A7. 规范文档生成

- 新增 `docs/dsl.md`：语法（顶层/容器/组件/state 的 JSON 文法）、语义、约束、示例。
- 字段表由 schema + catalog 生成；测试断言「schema 每个属性都出现在文档」。
- 落点：新增 `scripts/docs.mjs`（或并入 `describe`）+ `docs/dsl.md`；`references/spec.md` 指向规范文档。

### A8. 清洁重来清理

- 删除历史写法：`routes`（保留 `links`）、整数 `version`、未文档化的旧主题 id / widget 别名。
- 一次性重写 `examples/*.json`、`templates/*.json`、测试 fixture 到规范形态。
- 落点：全仓库示例 + `scripts/test.mjs`。

## 3. 工作流 B：二次修改能力（P0，W3 起）

### B1. `edit`

- `screen-gen edit <spec> --set <path>=<value> [--unset <path>]`：
  - 路径文法（与 `diff`/缓存共用）：`layout.children[0].title`、`widgets.<id>.<field>`、`state.axes.<axis>.default`。
  - 支持按组件 id 选择，不依赖数组下标。
  - 写入前强制 `validateSpec`；temp + rename 原子写；自动 `.bak`；`--dry-run` 输出变更。
- 落点：新增 `scripts/edit.mjs` + `scripts/lib/edit-path.mjs`。

### B2. `diff`

- `screen-gen diff <old> <new> [--json]`：规范化后做结构 diff，忽略键序/格式；输出人读摘要 + 机读列表（path/from/to）。
- 落点：新增 `scripts/diff.mjs`。

### B3. `--patch patch.json`

- spec 级补丁：`$set/$unset/数组按 id 合并`；接入既有优先级链（inline → bind → datasets → patch）。
- 与 `--data` 区分：`--data` 只改数据，`--patch` 可改结构/标题/kind/theme。
- 落点：`scripts/lib/bindings.mjs`（或新增 `lib/patch.mjs`）、`scripts/render.mjs`、`scripts/check.mjs`、`scripts/verify.mjs`。

### B4. 增量渲染缓存

- 按 `hash(组件子树 + 数据 + 选项 + DSL 版本)` 缓存：单组件 HTML、每 state 的 chart `setOption`。
- 缓存目录 `.screen-cache/`（`--no-cache` 关闭、`--cache-dir` 指定）。
- 正确性：缓存命中与全量渲染逐字节一致的测试（利用确定性产物）。
- 落点：新增 `scripts/lib/cache.mjs`，接入 `render.mjs` / `state-prepare.mjs`。

### B5. `render --watch`

- 监听 spec/data，变更触发增量重渲染；终端只打印错误/警告/体积变化。
- 依赖 B4；与 E3 `dev` 合并实现。
- 落点：`scripts/render.mjs` 或新增 `scripts/dev.mjs`。

## 4. 工作流 C：交付能力（P1）

### C1. `deliver`

- `screen-gen deliver <spec> --out dist [--data] [--requirements] [--audit-source] [--screenshot]`：
  - 内部 = verify（结构 + 门禁 + 审计 + 渲染）+ 打包。
  - 产出：`index.html`、`screen.json`（解析后 doc）、`coverage.json`、`report.md`、`audit.json`、`manifest.json`、`README.txt`（可选 screenshot）。
- `manifest.json` 字段：title、packageVersion、dslVersion、schemaSha256、theme、widgetCount、dataProvenance（demo/real/bound）、generatedAt（只进 manifest，不进 HTML）、每个产物的 `sha256` + `bytes`。
- 落点：新增 `scripts/deliver.mjs` + `scripts/lib/manifest.mjs`。

### C2. gzip 预压缩

- 用 Node 内置 `zlib` 额外写 `index.html.gz`，manifest 记录两者；`--gzip` 开关。
- 落点：`scripts/deliver.mjs`。

### C3. 交付校验 `deliver --check`

- 重算 manifest 哈希；扫描 HTML 无外链（`http(s)://`、`fetch`、WebSocket），守住离线/CSP；失败退出码 1。
- 落点：`scripts/lib/manifest.mjs`。

### C4. 多页导出（可选）

- spec 有 state 页时可选产出 `page-<key>.html`，便于逐页截图 / iframe / 打印。
- 落点：`scripts/deliver.mjs`。

### C5. zip 整包（可选）

- 优先系统 `zip`；不存在则输出目录 + manifest（不硬依赖、不引库）。
- 落点：`scripts/deliver.mjs`。

## 5. 工作流 D：生成速度（D1/D4 为 P0）

### D1. `--timing`

- `render` / `verify` / `deliver` 支持 `--timing`，并把 `timings` 并入 `--json`：
  - prepare+derive、validate、state 展开、layout、组件渲染、资源内联、audit、写盘。
- W1 先测基线，作为后续缓存收益的对照。
- 落点：`scripts/render.mjs`、`scripts/verify.mjs`、新增 `scripts/lib/timing.mjs`。

### D2. 资源内存缓存

- 模块级缓存 `readAsset`、`provinceGeoJson`、转义后的 ECharts/地图 `<script>` 串；避免每次渲染重读并重转义 1MB ECharts + 569KB china。
- 落点：`scripts/render.mjs`。

### D3. 校验去重

- state 各组合按结构哈希跳过重复的 `validateSpec` / `resolveLayout`；只在覆盖字段不同。
- 依赖 D1 数据判断收益；若收益小则砍掉。
- 落点：`scripts/lib/state-prepare.mjs`。

### D4. 确定性产物契约（W1 固化测试）

- 实测两次渲染 sha256 相同；写进测试：关键示例连续渲染两次必须逐字节一致；构建路径禁止 `Date/random`（客户端时钟除外）。
- 该契约是 manifest 哈希、增量缓存、回归测试的前提。

## 6. 工作流 E：额外加固（E1/E2 为 P0）

### E1. 结构化错误契约

- 现状：`check/verify --json` 的 `errors` 是字符串数组；agent 难以按错因自修复。
- 目标：错误项改为 `{ code, message, path?, hint? }`，文本输出保持不变；`render --json` 顶层 `error.code` 扩展到全部错误。
- 收益：agent 能精确改一处再重跑，直接减少 retry。
- 落点：`scripts/lib/validate.mjs`、`scripts/check.mjs`、`scripts/verify.mjs`、`scripts/lib/requirements.mjs`。

### E2. 黄金哈希 + 体积预算

- 为每个 `examples/*.json` 记录 `sha256` 黄金值，渲染器改动导致变化即失败（需显式更新）。
- 体积预算：关键示例断言 inline HTML 不超过上限（如 alarm-center ≤ 2.5MB）。
- 落点：`scripts/test.mjs`。

### E3. `dev` 开发循环

- `screen-gen dev <spec>` = render + serve + watch + lint，只打印问题与体积变化；给人工调稿用。
- 依赖 B4/B5；不进入 agent 默认路径。
- 落点：新增 `scripts/dev.mjs`。

### E4. 安全交付扫描

- `deliver --check` 中增加：无外部引用、无 `eval`/`new Function`、CSP 头保持 `connect-src 'none'`、custom 组件 HTML 已净化（未加 `--allow-html`）。
- 落点：`scripts/lib/manifest.mjs`。

### E5. 视觉回归（可选，交给 screen-score）

- gen 负责稳定产出 + 基线截图；像素级探针复用 screen-score `screenshot_probe.py`，不在 gen 内引图像库。
- 落点：CI 脚本 / `docs/plans` 外部集成说明。

## 7. 工作流 F：设计表现力（P2，对应 v0.10.0）

以数字孪生碳排放参考屏为样本（13 组件、三栏 355/1134/355、北京区级地图、顶栏 4 页签）。实测布局逻辑已可 1:1 复刻（0.56s / 1.8MB，地图自动推断 `prov-110000`），差距按「组件能力」补齐，不让 agent 手写：

### F1. `metrics` 组件

- 2×3 / 3×2 迷你指标格（值 + 单位 + 同比），替代用 `table` 近似。
- 字段：`items: [{label, value, unit, delta, deltaGood}]`，`columns` 控制列数。
- 落点：`lib/widgets/metrics.mjs`、注册表、schema、demo/validate。

### F2. `density` 紧凑模式

- `screen.density` 或组件级 `density: "compact"`：收紧内边距、字号、行高与容量模型。
- 当前容量模型偏保守（参考屏报 mix 4→3、metrics 6→3、top8 8→5、yoy 7→5），紧凑模式以「实测可读」为准。
- 落点：`lib/styles.mjs`、`lib/widgets/shared.mjs`、`lib/quality.mjs`（容量）。

### F3. 地图标注 `map.callout`

- 常驻标签 + 引线（不是 hover tooltip），支持 `{ name, text, anchor }` 并高亮 `region`，运行时随 state 切换。
- 参考屏「顺义区 2.501」气泡属于此类。
- 落点：`lib/widgets/map.mjs`、`lib/chart.mjs`、`lib/runtime.mjs`。

### F4. 舞台装饰 `stage`

- 网格、光晕、轨道环、星点由主题级装饰预设提供，不写进每个组件。
- 注意与 G0 的 `layout.type: "stage"` 命名区分：这里是主题装饰，不是布局类型。
- 落点：`lib/styles.mjs`、`lib/themes.mjs`。

### F5. `map3d`（可选，缓做）

- 真 3D 拉伸需要 echarts-gl/WebGL（约 +800KB 资源，离线内联更重）。
- 先做 `map3d: "extrude"` 的伪 3D（多层 geo 偏移 + 阴影，纯 2D 实现，视觉接近）；echarts-gl 版留到 W5 之后评估。
- 落点：`lib/widgets/map.mjs`、`lib/chart.mjs`。

### F6. 参考屏固化为 fixture

- `fixtures/reference/twin-center.json` + 黄金哈希 + 体积预算，防止未来改动破坏密集型布局。
- 落点：`fixtures/reference/`、`scripts/test.mjs`。

## 8. 工作流 G：地图与 GIS（P2，对应 v0.10.0）

> 默认离线、零依赖、单文件产物不变；在线地图 SDK 不进主链路。

### G0. 满屏地图 + 浮层（`stage` 布局）

- 目标：地图 `bleed: true` 占满内容区，图表以浮层压在四周；复刻参考屏的布局逻辑。
- DSL：

```json
"layout": {
  "type": "stage",
  "base": { "type": "map", "id": "map-main", "bleed": true },
  "overlay": [
    { "type": "kpi", "id": "kpi-1", "rect": { "x": 24, "y": 104, "w": 355, "h": 120 }, "panel": "translucent" },
    { "type": "list", "id": "alerts", "rect": { "x": "83%", "y": "70%", "w": "16%", "h": "26%" } }
  ]
}
```

- `rect` 支持 px 与百分比；可选 `anchor: "left|right|top|bottom"` 贴边并自动套 `gap`。
- `panel: "solid" | "translucent" | "none"`；`none` 复用现有 `chrome: false` 语义。
- 校验：允许重叠；每块仍查最小尺寸与容量；新增「浮层遮挡地图面积 > 40%」提示；半透明底按 4.5:1 重算文字对比度。
- state：overlay 随 state 覆盖；浮层固定屏幕坐标，不随地图 roam 平移。
- 落点：`lib/layout.mjs`（stage 分支）、`lib/validate.mjs` + schema（`rect`/`panel`/`bleed`）、`lib/styles.mjs`、`lib/state-prepare.mjs`、`fixtures/dsl/stage.json`。
- 验收：满屏版 `twin-center` fixture 通过；黄金哈希稳定；1920×1080 截图无截断。

### G1. 地图交互基线

- `roam: "move" | "scale" | true | false`（当前硬编码 `false`）、`zoom` 初值、`center`、`minZoom` / `maxZoom`。
- 角落内置控制条：缩放按钮、复位、比例尺、指北针（纯 CSS/SVG，无依赖）。
- 与 drill/state 的规则：进入下钻自动复位 roam；Esc 逐级回退并恢复上一级视野；hash 深链保持一致。
- 触摸：双指缩放、单指平移；`?still` 关闭自动动画但保留手动交互。
- 落点：`lib/widgets/map.mjs`、`lib/chart.mjs`（`buildMapOption`）、`lib/runtime.mjs`。

### G2. 数据图层

- 标注点分类：`points` 增加 `category` → 颜色/SVG 图标；标签避让（`labelLayout.hideOverlap`）。
- 点聚合：5k+ 点时按缩放级别聚合为圆形气泡（客户端聚合），`cluster: false` 可关。
- 热力图：`{ "layer": "heatmap", "data": [{ "lng": …, "lat": …, "value": … }] }`。
- 轨迹/迁徙线：现有 `links` 增加 `curve`（弧度）、箭头、飞线动效。
- 自定义区域：`geojson` 字段（用户自带行政区/园区边界）与内置底图叠加，`regions` 绑定 GeoJSON 属性。
- 落点：`lib/widgets/map.mjs`、`lib/chart.mjs`、`lib/geo-index.mjs`。

### G3. 坐标系

- 新增 `lib/coord.mjs`：WGS84 ↔ GCJ-02 ↔ BD-09 双向转换；内置边界与城市坐标统一按 GCJ-02 标注。
- `map.coord: "gcj02" | "wgs84" | "bd09"`：渲染前统一转换，避免 GPS 数据偏移 300–500m；缺省按 GCJ-02 并在 `check` 提示。
- 测试：已知控制点往返误差 < 1m。
- 落点：`lib/coord.mjs`、`lib/widgets/map.mjs`、`scripts/test.mjs`。

### G4. 离线底图

- `basemap: "none" | "vector" | "tiles"`：
  - `vector`（默认）：内置省/市边界 + 可选用户 GeoJSON；
  - `tiles`：只支持**本地瓦片目录**（用户自备），走 `--assets shared` 目录模式；单文件模式自动降级 `vector` 并警告；
  - `none`：只画数据点/线，适合深色科技风（参考屏即此类）。
- 不内置在线瓦片与高德/百度 SDK。`--online-map` 若确有需求单独立项，不进主链路。
- 落点：`lib/widgets/map.mjs`、`scripts/render.mjs`（资源解析）、`assets/`。

### G5. GIS 数据入口

- `data` 支持 GeoJSON（FeatureCollection → records，属性扁平化）、CSV 经纬度列（`lng/lat` 自动识别）。
- `map.source` 直接绑 records + 字段映射：`{ "source": "records", "lng": "经度", "lat": "纬度", "name": "站点", "value": "排放量", "category": "类型" }`。
- `derive` 增加按区域聚合，并与内置边界的简称/全称对齐。
- 落点：`lib/ingest.mjs`、`lib/derive.mjs`、`lib/widgets/map.mjs`。

### G6. 测试与预算

- fixtures：多图层叠加、聚合、热力、自定义 GeoJSON、坐标往返。
- 性能预算：5,000 点 + 省级边界首帧 < 1.5s；矢量模式 HTML 增量 ≤ 300KB；瓦片模式不进入单文件契约。
- 黄金哈希覆盖 `twin-center-stage`。

## 9. 里程碑与每周验收门

| 里程碑 | 周 | 退出条件 |
|--------|----|----------|
| M1 v0.8.0 | W1–W2 | per-type schema + `describe` 三方一致；所有 examples 规范化并通过 `check`；`lint` 规则码与 fixtures 生效；结构化错误带 code/path/hint；黄金哈希与确定性测试进 CI |
| M2 v0.9.0 | W3–W4 | `edit` 原子且失败不破坏原文件；`diff` 稳定；patch 优先级正确；`deliver` 产物齐全、manifest 可复算、`--check` 无外链/无 eval；缓存命中与全量逐字节一致 |
| M3 v0.10.0（可选） | W5–W7 | 参考屏 `twin-center` 紧凑模式无容量告警；`stage` 满屏叠层 fixture 通过；`roam` 与 drill 状态机测试通过；坐标往返 < 1m；5k 点首帧 < 1.5s |

> D 工作流与 W2/W3 并行测量，不必等排期；缓存（B4）在 W4 集中做。

## 10. 验收标准（DoD）

- **DSL**：所有示例/templates/fixtures 通过规范校验；非法用例命中预期规则码；`describe` 与 schema/注册表三方一致；`docs/dsl.md` 覆盖率测试通过。
- **二次修改**：`edit` 原子写入且失败不破坏原文件；`diff` 输出稳定；patch 与 `--data` 优先级正确；缓存命中与全量渲染逐字节一致。
- **交付**：`deliver` 产物齐全；`manifest` 哈希可复算；`deliver --check` 无外链/无 eval；gzip 可选。
- **速度**：`--timing` 输出各阶段耗时；资源缓存后关键示例耗时下降（以 W1 基线对比）；黄金哈希与体积预算进 CI。
- **错误体验**：常见错误（字段拼错、类型字段错用、数据缺失、门禁未过）都带 code + path + hint。
- **设计表现力**（F）：参考屏 `twin-center` 在紧凑模式下不出现容量告警，黄金哈希稳定；`metrics` / `map.callout` / 舞台装饰均有 schema、catalog 与 fixture 用例。
- **地图能力**（G）：`stage` 满屏叠层 fixture 通过，浮层不遮挡关键地图操作；`roam` 与 drill/state 互不干扰；GCJ/WGS/BD 往返误差 < 1m；5k 点首帧 < 1.5s；单文件模式绝不引用外链瓦片。

## 11. 风险

- **schema 子集校验器正确性**：选方案 B 规避；类型专有字段检查用 fixtures 覆盖。
- **增量缓存失效**：以「缓存 vs 全量逐字节一致」作为合入门槛；缓存键必须含 DSL 版本与选项。
- **标准侵蚀 happy path**：所有新命令可选；SKILL 快速模式命令数不变。
- **文档漂移**：字段表必须生成 + 测试比对，禁止手写第二份。
- **多页/zip 依赖环境**：zip 走系统命令且可降级；多页为可选项。
- **满屏浮层可读性**：浮层遮挡地图、文字对比度下降；靠 `panel: "translucent"` + 遮挡面积提示控制，DoD 用截图核验。
- **瓦片体积/契约**：本地瓦片只能走 `--assets shared` 目录模式，单文件自动降级 vector，绝不内联。
- **坐标系**：内置边界按 GCJ-02；用户数据未标注时默认 GCJ-02 并在 `check` 提示，避免默认偏移。
- **roam 与 drill 冲突**：进入下钻强制复位、Esc 恢复上一级视野，用状态机测试锁住。
