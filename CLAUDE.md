# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this repo is

`screen-gen` is a zero-dependency Node.js (>=18, ESM) CLI/skill that compiles a declarative `screen.json` into a self-contained 1920×1080 dashboard: offline HTML by default, optional Vue SFC. No build step, no `npm install` — the default artifact is static HTML/CSS/JS with no runtime network; `live.mode:"client"` is the explicit exception (same-origin polling only). `SKILL.md` is the agent-facing usage contract; `references/*.md` hold the detailed spec/widget/theme/data/quality docs.

## Commands

Canonical entry: `node bin/screen-gen.mjs <cmd>`.

```bash
node scripts/test.mjs                                  # full self-test (~251 checks); the only test runner
node bin/screen-gen.mjs check examples/alarm-center.json
node bin/screen-gen.mjs describe chart                 # schema + registry 的字段目录
node bin/screen-gen.mjs describe --out catalog.json
node bin/screen-gen.mjs docs --out docs/dsl.md         # 生成 DSL 规范文档
node bin/screen-gen.mjs fmt examples/alarm-center.json --check
node bin/screen-gen.mjs lint examples/alarm-center.json --json
node bin/screen-gen.mjs edit examples/alarm-center.json --set widgets.kpi-alarm.value=42 --dry-run
node bin/screen-gen.mjs diff a.json b.json
node bin/screen-gen.mjs render examples/alarm-center.json --out /tmp/screen --timing
node bin/screen-gen.mjs render examples/alarm-center.json --out dist --motion   # index.html + index.motion.html
node bin/screen-gen.mjs case-index scan cases --json
node bin/screen-gen.mjs deliver examples/alarm-center.json --out dist --gzip --check
node bin/screen-gen.mjs deliver --check --out dist
node bin/screen-gen.mjs dev examples/alarm-center.json --out dist --port 8080
node bin/screen-gen.mjs serve examples/alarm-center.json --out dist --live --source <url|file|api> --interval 60
node bin/screen-gen.mjs live examples/alarm-center.json --out dist --source data.json --once
node bin/screen-gen.mjs verify examples/alarm-center.json --data data.json --audit-source data.md --out dist [--screenshot]
node scripts/style-eval.mjs --spec examples/flagship-command.json --out eval.json --md eval.md
node scripts/style-eval.mjs --spec examples/flagship-command.json --packs all --blind --out blind.json
node scripts/release-check.mjs
node bin/screen-gen.mjs plan requirements.md --out docs/plan   # numbered sections → page plan + requirements draft
node bin/screen-gen.mjs plan 01-需求.md 02-详设.md --design-doc --out docs/plan   # FR 表 + 组件绑定表 → requirements-map
node bin/screen-gen.mjs data raw.csv --out data.json
node bin/screen-gen.mjs init demo --example alarm-center   # or --template operations|comparison|detail
node bin/screen-gen.mjs render --showcase --out dist/showcase   # component/theme catalog (no spec input)
node bin/screen-gen.mjs showcase dist/showcase                  # same generator, standalone
node bin/screen-gen.mjs serve dist --port 8080

# 100 需求验证台账（需求 → 大屏 → 评分；见 benchmarks/README.md）
node scripts/bench.mjs add --id R001 --title "标题" --requirement prd.md
node scripts/bench.mjs start --id R001
node scripts/bench.mjs finish --id R001 --spec screen.json --dist dist --render-ms 1200
node scripts/bench.mjs score --id R001
node scripts/bench.mjs revise --id R001 --spec v2/screen.json --dist v2/dist
node scripts/bench.mjs build           # 生成 benchmarks/index.html
node scripts/bench.mjs serve --open    # HTTP 预览（file:// 下 iframe 可能被拦）
node scripts/bench.mjs list
```

- `npm test` runs `scripts/test.mjs`; `npm run check|data|render|showcase|serve|verify` map to the same scripts.
- Tests are declared with `test(name, fn)` inside `scripts/test.mjs`. There is no per-test filter — run the whole file. To isolate one screen, use `check` on a single `examples/*.json`.
- No linter/formatter config. CI (`.gitlab-ci.yml`) runs `node scripts/test.mjs` plus `check` on every `examples/*.json` under Node 18 and 20.

## Architecture

### Compile pipeline
`screen.json` (+ optional `--data`) flows through:

0. Auto layout (`lib/layout-advisor.mjs`): when `layout` is `"auto"` or omitted with top-level `widgets`, `recipes.mjs` scores the widget set, picks a recipe, and expands it to a row/col tree (leftovers go to a bottom extra zone + warning). Explicit `layout` objects are never touched; `--layout <id>` forces a recipe.
1. `prepareDoc` (`lib/bindings.mjs`): merge `--data.datasets`, inject `--data.records`, run `derive` (`lib/derive.mjs`), resolve `bind` paths.
2. Demo fill (`lib/demo.mjs`) unless `--require-data` / `--no-demo`.
3. `applyWidgetPatches`: `--data` per-widget-id patches applied last (highest priority).
4. `validateSpec` (`lib/validate.mjs`): hard errors abort render unless `--force`.
5. `resolveLayout` (`lib/layout.mjs`): weight/row/col/grid/orbit solver → absolute rect per widget. Orbit returns the rect list with attached `.connectors` (center↔ring line endpoints) and `.notes` (degradation messages); when ring items can't fit even at the smallest scale, `orbit` degrades to a fallback grid and pushes a note that surfaces as a `check` warning.
6. Widget registry (`lib/widgets/`) renders HTML + ECharts options.
7. Assemble document with inlined ECharts/geo assets + `lib/runtime.mjs` client script.

`check.mjs` and `verify.mjs` share `prepareForCheck` (`lib/state-prepare.mjs`) so validation order matches render.

### Renderer (`renderScreen` in `scripts/render.mjs`)
- **Single built-in path** — `renderHtml` / `renderStatefulHtml` / `renderVue` inline ECharts + China/province geo + `lib/runtime.mjs`. Output is one self-contained HTML by default; `--assets shared|cdn` and `--vue` are opt-in variants.
- The former `platform`/`ScreenKit` renderer (`lib/platform-render.mjs`, `renderer/kit.*`, `--renderer`/`--single-file`) was removed; the vendored kit is gone. Do not reintroduce it.
- `scripts/test.mjs` covers `renderHtml`/`renderVue` directly.

### Showcase catalog (`scripts/showcase.mjs`)
- `componentSpec()` builds one named-grid screen from the live widget registry (all 15 types, 4×4 areas, map spans two columns); `themeSpec(id)` builds a compact preview per theme. Both go through the normal `renderHtml` path, so they fail if a registry/schema change breaks a widget.
- `generateShowcase(outDir)` writes `index.html` (directory page with palette swatches), `components.html`, and `theme-<id>.html` for every `THEME_IDS`. CLI entry points: `render --showcase`, `init <dir> --showcase`, and `showcase [dir]`; all delegate to the same generator.

### Interactive state (build-time expansion)
- `lib/state.mjs` parses `spec.state` axes (`segment` / `drill`) and scenes; child drill axes accept `provinces` and `cities` whitelists to keep combo counts bounded. `prepareDoc` reuses state-invariant derive results, and `fillDemo` clones only the layout, not datasets.
- `lib/state-prepare.mjs` expands axis combos into one full doc per combo at build time; parent/child axes expand as a tree (province→city), not a full cartesian product.
- Renderer emits a deduped widget-HTML pool + per-state chart `setOption` diffs + `window.__SCREEN_STATE__`; `lib/runtime.mjs` (inlined function source) handles segment controls, map/rank drill, Esc, and hash deep-links at runtime. No client framework.
- Orbit connectors are also per-state: `render.mjs` emits a `<svg class="orbit-links">` overlay plus `payload.baseConnectors` / `states[key].connectors`; runtime redraws the lines on `applyState`. CSS (`.orbit-links line`) gets stroke/opacity from `--fx-*` tokens so `fx=off` / `?still` / reduced motion still honor the effect level.
- 大状态屏按需加载（>32 状态自动启用）：`render.mjs` 把非基线 `states`、`chartPool` 与非基线 `widgetPool` 压进 `payload.lazyState`（gzip+base64），首屏只内联默认状态；`runtime.mjs` 的 `loadLazyState()` 用 `DecompressionStream` 在首次切到非默认状态时异步解压并合并（`window.__SCREEN_STATE_LAZY__`）。≤32 状态不启用，`runtimeFn(withTour, withLazy)` 会剔除懒加载代码，保证小屏与静态页字节不变；`renderHtml().stateData` 始终返回完整逻辑状态。V8-114 R002 128 状态 payload 1.8MB→~124KB，HTML 6.9MB→5.1MB。
- Province/city drill uses `assets/provinces/index.json` + `<adcode>.json` (33 provinces) resolved via `lib/geo-index.mjs` and `lib/map-names.mjs`.

### 实时网关（live）
`scripts/live.mjs` 实现 P0 同源网关（`serve --live` 委托到这里）：定时 `fetch`/读文件 → `renderScreen` 重建 → 原子替换 `index.html`/`screen.json`，并把每次成功快照写到 `<out>/live/snapshot.json`。浏览器端不直连业务接口；网关返回的预览页由 `injectLiveClient` 放开 `connect-src 'self'` 并注入版本轮询（`/live/version`），失败时页面保留 last-good 并显示 stale 角标。落盘产物仍是离线快照（`connect-src 'none'`）。数据源契约与 `--data` 同构，可带 `dataStatus`（`applyLivePayload` 合并并补 `asOf`）；`--source` 可重复，`mergeLivePayloads` 并发合并多源。网关支持上游 ETag/304（复用缓存 payload）、SSE `/live/events` 与 `/live/version` ETag、`--history`、spec/brief 热更新、`SCREEN_LIVE_HEADERS`；数据不变时 `asOf` 不漂移。`live.mode:"client"` 不走网关：`lib/client-live.mjs` 给静态产物注入同源轮询运行时（支持 kpi/metrics/progress/text/chart/rank/status/list/timeline/table(scroll:none) 与 state 切换后重贴最新数据），CSP 改为 `connect-src 'self'`，`deliver --check` 对 client 模式放行同源 fetch。`resolveLiveOptions` 拒绝 client 模式（提示直接 render）。静态服务共用 `scripts/lib/static.mjs`。`--once` 供 cron 使用。

### Data ingest, derive, bind, audit
- `scripts/data.mjs` + `lib/ingest.mjs`: JSON/JSONL/CSV/TSV/`;`/`|`/Markdown tables/Q&A text/xlsx → `{records,format,count,fields}`. `--expand <field>` explodes JSON stored in cells.
- `derive`: filter/groupBy/sum/count/avg/min/max/distinct/compute/select/pluck/sort/limit/shape (incl. `shape:"tree"` for province→city). Expressions use a whitelist evaluator (arithmetic, `{field}`, `round/abs/min/max`), never `eval`.
- `datasets` + `bind`: named top-level data; path resolution rejects `__proto__`/`prototype`/`constructor`. Precedence: inline field → `bind` → `--data.datasets` → `--data` widget patches. Bind failures raise `E_BINDING`, never silently fall back to demo data.
- `lib/audit.mjs`: checks every rendered number against `--audit-source`; derive-produced numbers are auto-allowed, hand-written numbers must be traceable.
- `lib/requirements.mjs` (R1 gate, mirrors screen-score `coverage_check.py`): each `must` requirement must reach `full`. `check`/`verify` can write score-compatible artifacts via `--requirements-out coverage.json` / `--requirements-md report.md` (`summary.substantiveCoverageRate`, `repairInstructions`, `blocking`, `input`), so screen-score's `generation_gate.py` / `extract_evidence.py` can consume gen output directly. Requirements-doc lint (empty `checks`/`terms`, unknown check type, missing `axis`) surfaces as ⚠ and never changes the exit code.

### Header 槽位与页签位置（v6 A1–A6）
`lib/header.mjs` 把头部决策集中到一处：`resolveHeaderLayout(spec, state)` 读取 `header.layout` / `header.tabs`（兼容旧字符串，推荐对象 `{position,style,max,overflow}`）与 state 轴，按标题宽度、副标题、tab 估算宽度、左右 HUD 宽度选择 `right-of-title` / `below-title` / `split` / `bottom-bar` / `header-right` / `none`。`below-title` 默认 `chip`，内容区下移 26px；`bottom-bar` 预留 52px 导航带，内容区缩短。`layout.mjs` 的 `frameForDoc(doc,state)` 统一给渲染、check、verify 用同一份头部/底栏偏移；`validate.mjs` 对 split 宽度不足、left+split、3 组以上页签、选项超过 `max`、内容压底栏给 warning。CSS 只消费 `--header-tabs-*` / `--header-title-*` 变量，不再写固定 50%±620px。第三组头部 tab 自动折叠为「筛选」，单轴超过 `tabs.max`（默认 6）时前 N-1 个 +「更多」下拉，`overflow:"none"` 才告警。

### Motion 动画版 (`--motion`)
`scripts/lib/motion.mjs` 只在 CLI 写文件阶段把动画运行时注入 `<name>.motion.html`（默认 `index.motion.html`），静态 `index.html` 字节不变。自动播放一次、无控制条；`?still` / `prefers-reduced-motion` 直接终态；画笔光标（`motion.penStyle: brush|nib|marker|cursor|none`，`motion.trail/trailLength` 控制 40–160px 尾迹）、手绘抖动（`feTurbulence`）、ECharts zrender 折线绘制、地图边界描边均由 `motion.pen/penStyle/trail/rough/charts/map/stagger/text/granularity/maxNodes/order/sequence` 控制；`text` 只拆标题白名单，`granularity:fine` 下到单元格/序号/图表系列，`maxNodes` 默认 600 超限降级；`order/sequence` 控制面板顺序，KPI `linkGroup` 入场时同组面板轻亮一次，运行时输出 `__SCREEN_MOTION_STATS__` / `data-motion-nodes`。`--motion` 与 `--vue` / `--split-views` 互斥；`deliver`、`verify`、评分仍只读 `index.html`。`scripts/lib/case-index.mjs` + `scripts/case-index.mjs` 用于扫描案例并给已有总览补「动画版」入口。

### Effects (`fx`)
`lib/effects.mjs` is the single knob for visual intensity: `off` / `calm` / `standard` / `intense`, theme-based defaults, `resolveDocTheme` (attaches `theme.fx`), chart glow multiplier, and the runtime config. `styles.mjs` consumes `--fx-*` tokens scoped by `#stage[data-fx=...]`; `chart.mjs` scales every `shadowBlur` and disables animation for `off`; `runtime.mjs` reads `payload.fxConfig` / `window.__SCREEN_FX__` to gate count-up and pie/map carousel. Widgets can opt out of decorative panel markup with `chrome: false`. When adding new animated effects, add a `--fx-*` token and a level override rather than hardcoding duration/opacity.

### Widget registry
- Each type lives in `lib/widgets/<type>.mjs` exporting a def (`type/aliases/minSize/needsTitle/dataWidget/render/hasData/demo/validate/numbers`), registered in `lib/widgets/index.mjs` `DEFS`. Render/demo/validate/audit all read this registry — there are no per-stage switches.
- v6 面板控件：`panelTabs:[{label,axis,value,icon?,hint?}]` / `panelControl:{type:"select",axis,label?}` 把筛选从头部下沉到面板；`chart.tabs` / `media.tabs` 是 `panelTabs` 别名。运行时复用 `data-axis` 委托，`select[data-axis]` 走 change 监听，状态切换时同步选中值。
- Newer DSL knobs: `filters`（从 records 字段自动生成筛选轴）; `chart.wordcloud`; `table.scroll:"auto"`; `chart.markPoint/markLine/selectedYear/yMin/yMax/y2Min/y2Max`; `map.pieces`（分段 visualMap）与 `map.metrics`（组件头部指标切换，运行期只更新地图）；`table.rowHeight` / `table.sortable`（仅 scroll:none）；`chart/metrics.linkGroup`（悬停联动）；`state.axes.*.resetDrill`（segment 切换保留 drill）；`state.axes.*.options[].hint`（按钮原生提示）；`rowDrill` 可写 segment 轴。
- 上限升级（2026-12-21）：新增 `layers` 自由画布容器（`coord:"body"|"stage"`、子项 `rect`/`z`，支持重叠/出血/跨区），组件 `surface`（`none`/`flat`/`edge`/`floating`）与 `z-index`；新增 `art` 组件（声明式 SVG/HTML 数据艺术模板，支持 `{{path}}`/`{{#each}}`/`{{#if}}`，`data`/`vars` 可 `bind`）并让 `custom` 共享模板插值；顶层 `atmosphere`（beam/vignette/grid/aurora/editorial）与主题 `fontDisplay/fontNum/fontBody/fontSerif` 覆盖；lint 新增 `DSL080`（均质卡片墙提示）；新的 `examples/flagship-command-2.json` 用 layers+art+scene+atmosphere+director 组合；视觉基线扩到 13 张。
- 模板与旗舰示例（2026-12-21）：全部 `templates/*.json` 迁移到 `stylePack` × `scene` 驱动；新增 4 套 StylePack（`twin-indigo` / `twin-teal-violet` / `light-bi-clean` / `navy-cyan-grid`，共 16 套）；新增旗舰示例 `examples/flagship-hud.json`（navy-cyan-grid + city-command-hero）与 `examples/flagship-light.json`（light-bi-clean + executive-bento）。
- 公共能力（2026-12-21 审计补齐）：`plan --scaffold` 检测省分/省份 + 地图时自动添加 `province` 钻取轴、省份份额/全国+地市地图数据、每组件 `scope` 派生与 `{province}` 绑定（`scripts/lib/scaffold-link.mjs`；`--clean` 跳过并移除 bind）；大体积内联 geo（默认 >1.5 MB）自动 gzip+base64 并用 `DecompressionStream` 解压后启动（`geoCompressThreshold` 可调，three 不启用）；`lint` 新增 `DSL030` localState 未绑定静态数组提示；浏览器交互回归（state/three/client-live）改用真实时间 CDP 会话 `withCdpPage`（`lib/cdp-shot.mjs`），不再依赖 `--dump-dom` 虚拟时间；`derive` 的 `shape:"scope"` 支持嵌套/数组模板路径缩放（`*.value` / `[].value` / `series[].data[]`）、`template`、点号 `source`、`allKey` 与 `variation`；`localState.options[].widget.bind` 按状态解析；map `valueOpacity`/`pulseColor` + `mapPoint.opacity`；requirements `interaction` drill 支持 `linkAll:true`（全屏联动门禁），新增 `widgetField`（字段/单位/格式）与 `relation`（跨数据集/组件字段勾稽，支持 sum）检查，`lint` 新增 `DSL070` 报告未绑定下钻轴的数据组件；`series[].color` 可在绑定数据集里覆盖系列色。
- `hero` (`lib/widgets/hero.mjs`) is a CSS-only visual anchor (`ring`/`orb`/`pedestal`) with arc-arranged `tabs`; tabs are `.seg-btn` elements whose `data-axis`/`data-value` reuse the existing runtime state delegation, so they write top-level `state` axes without extra JS. `recipes.mjs` detects `hasHero` and builds an `orbit` tree (`hero-orbit`).
- `map.engine:"three"` 默认启用 DOM 标注层（`three.overlayLabels`，默认 true）：`three-runtime.mjs` 把 POI/callout 标签投影到 canvas 之上的 `.three-labels` 屏幕层，边缘收边、`callout > point > pulse` 优先级碰撞避让，`three.poi.label` 仅控制文案/样式；`overlayLabels:false` 退回 three-map-3d 内置 3D 精灵标签，`label:false` 关闭标注。事件驱动刷新（指针/滚轮/点击/窗口 resize + 有限 settle 定时器），空闲不占用帧循环。
Map extras are renderer-side only: `points` (accent effectScatter), `pulse` (separate bad-color effectScatter with faster ripple), `links` (curved flow lines), `heatmap`, `callout` (label + leader line), `points[].category` coloring, `roam` (with corner controls in `runtime.mjs`), `colorBy: "delta"` diverging region coloring with `topChange` outlines, map-hover → rank highlight, `basemap: none`, and `coord` conversion via `lib/coord.mjs` (WGS84/GCJ-02/BD-09, GCJ-02 is the built-in boundary system), and `map3d: "extrude"` (stacked `geo` layers offset downward with darker side walls; static, roam ignored). `basemap: "tiles"` uses a local XYZ directory (`tiles`, `tileZoom`); `render --assets shared`/`deliver` copy it to `assets/tiles`, while inline/Vue/drill views fall back to vector with a warning. `runtime.mjs` mounts a `.tile-layer` under the chart and reprojects tiles through `convertToPixel({geoIndex:0})` on `georoam`. `lib/map-source.mjs` resolves `map.source` field mappings from `datasets.records` into `points`/`heatmap`/`regions`/`pulse` inside `prepareDoc`, before bindings.
- Layout containers are `row`/`col`/`grid`/`orbit`/`stage`/`hero-rails`/`rail`/`layers` plus the `cockpit` sugar (slots `base`/`top`/`left`/`right`/`bottom`, weights, `railWidth`/`topHeight`/`bottomHeight`/`topWidth`/`bottomWidth`, `wideStrategy: auto|side-expand|stage-expand`). `expandCockpitLayout` in `lib/layout.mjs` compiles `cockpit` into a normal `stage` tree inside `applyLayoutProfile`; wide stages (ratio ≥2.15) split a rail into two columns only when it has ≥4 items (or `side-expand`), otherwise `stage-expand` keeps single rails and widens the central stage. `stage` (`lib/layout.mjs`) lets a `bleed` base map fill the content area while `overlay` widgets use px or % `rect` screen coordinates. `panel: "translucent" | "none"` and component `density: "compact"` are renderer/CSS-level.
- Widget registry now includes 27 types (incl. `calendar` 日历热力 / `gantt` 甘特排期), with `profile`（水位剖面/管道纵断面/供需流向）and `ticker`（时间 + 事件跑马灯）, `scene` (platform + nodes + links) and `figure` (human silhouette + stats) alongside `metrics` (2×3/3×2 mini metric grid); `chart.kind` also covers `tree`/`sunburst`/`treemap`/`themeRiver`/`candlestick`/`graph`/`bullet`/`boxplot`, and `kpi.variant` covers `number`/`ring`/`plate`/`odometer`/`compare`. `runtime.mjs` quiesces `effectScatter`/`lines` under `?still` / reduced-motion.
- Map auto scope (`lib/map-scope.mjs`): without a `drill` axis the map chooses `prov-<adcode>` when all `regions`/`points`/`pulse` names resolve inside one province (city/district level), and stays `china` for multi-province data; `scope` (`auto`/`china`/`province`) + `province` override, `hud.location` is only a last-resort hint. The static renderer inlines the referenced province geo (`__GEO_PROVINCES__` / `assets/province-<adcode>.js`).
- `map.engine:"three"` is the opt-in real-3D path (`lib/three-runtime.mjs`, vendored `three@0.170.0` converted by `scripts/build-three-global.mjs` + `three-map-3d@0.1.2`). Stateful screens carry map data in `__SCREEN_STATE__.threeBase` / `states[key].three`, keeping widget HTML identical so `__SCREEN_ON_STATE__` updates heat/heights/POI/bars in place; province drills reuse the instance via `setOption({geoJson})` and restore tilt. Static screens keep `script.three-data`; a MutationObserver handles real widget swaps. Supports `regions` / `colorField` / `colorBy:"delta"` / `heightField` + `heightRange` (per-region extrusion via `layer.regions[i].baseHeight`, pinned to 0.1.2 internals), `points`→POI (`three.poi`, including `plane`), `bars`→3D bar (`three.bar`), `three.effects` (`hexgrid`/`contour`/`outline`/`mirror`/`aura`/`grid`), tooltip and click drill; `pulse`/`heatmap`/`links`/`callout`/`metrics`/`pieces`/`topChange`/tiles warn and are ignored. The engine is off by default so no three asset is shipped and the base runtime/CSS output stays byte-identical; the runtime self-boots and is only inlined when the engine is on. Inline adds ~945 KB and errors over 5 MB; `--assets shared` (also on `deliver`) keeps HTML small, while `--assets cdn` and `--vue` throw. `scripts/deliver.mjs` strips the three vendor files from the security scan; `scripts/test-three-browser.mjs` adds an optional Chrome-driven hover/click/tab regression.
- `scripts/lib/widgets.mjs` is a thin compatibility re-export of `widgets/index.mjs`.
- Adding/removing a type requires updating `schemas/screen.schema.json` (`widget.type.enum`); `scripts/test.mjs` fails if registry and schema enum diverge.

### Schema is the single source of truth
`schemas/screen.schema.json` (DSL `"1.0"`) defines allowed spec/widget/container fields. Since W1 it is split per widget type: `$defs.widgetBase` holds common fields, `$defs.widget<Kpi|Chart|…>` uses `allOf + unevaluatedProperties:false`, and `$defs.widget` is a `oneOf`. `lib/schema.mjs` derives `SPEC_KEYS`/`WIDGET_KEYS`/`WIDGET_KEYS_BY_TYPE`/`CONTAINER_KEYS`, `DSL_VERSION`, and `SCHEMA_SHA256` from it; `lib/catalog.mjs` builds `catalog.json` for `screen-gen describe`; `lib/docs.mjs` generates `docs/dsl.md` from the same schema; `lib/canonical.mjs` backs `fmt`; `lib/lint.mjs` adds stable rule codes (DSL001–DSL060) on top of `validateSpec`; `lib/errors.mjs` turns diagnostic strings into `{code,message,path?,hint?}` for `check`/`verify`/`render --json`. W3 adds `lib/edit-path.mjs` (path grammar + `widgets.<id>` lookup), `lib/structural-diff.mjs` (`diff`, id-matched arrays), `lib/spec-patch.mjs` (`--patch` with `$set`/`$unset`/`$merge`, highest priority after `--data`), and `scripts/deliver.mjs` (verify + manifest/audit/README/gzip/pages/zip/check). W5/W6 add `metrics`, `density`, `stage` layout, map roam/heatmap/callout/category/coord/basemap, and `decor` presets. W4 adds `lib/cache.mjs` (content-hashed widget cache; hit output must stay byte-identical, including panel `seq`/`badgeSeq` replay), `scripts/watch.mjs` (`render --watch`), `scripts/dev.mjs` (watch + serve), and `deliver --check` (manifest hashes + external-link/`fetch`/`eval`/CSP scan, ignoring the vendored ECharts bundle). Validation is strict: `version` must be the string `"1.0"` (missing → `DSL003`, integer `1` → `DSL060`), unknown top-level fields → `DSL001`, unknown/type-mismatched widget fields → `DSL002` with nearest-field suggestions. Bad bind paths error, theme WCAG contrast below 3:1 errors (3–4.5:1 warns), color-blind simulation warnings, and layout capacity issues are surfaced via `checkRects`.

### 需求验证台账（benchmarks，100 条）
- 需求原文由用户提供，不要自行虚构需求入账。`scripts/bench.mjs` + `benchmarks/bench.json` 记录「需求原文 → screen.json → dist → 评分 → 耗时/token」，并支持 `--patterns` / `bench tag` 给每条记录打 H/L/K/S 模式标签；页面按模式聚合平均分、耗时与 token。用户要求做第 N 个验证需求时：`bench add`（登记原文）→ `bench start`（记录会话 offset）→ 生成/渲染 → `bench finish --spec --dist --render-ms`（复制产物、截图、汇总 token、跑双评分、重建页面）。
- token 来自 Claude Code 会话 JSONL：`finish` 读取 `start` 记录的字节偏移之后新增的 assistant 消息，按 `message.id` 去重；会话切换时按 `startedAt` 回退到最新会话。手动覆盖用 `--tokens-total`。
- 双评分：`score/` 走本机 `~/.claude/skills/screen-score`（`python3.10` + numpy/Pillow），产出 `result/evidence/gate.json` 与 `report.md`；`score-anov/` 走 `~/.claude/skills/anov-screen-evaluator`，复用项目截图采证，若存在 `profile.json` 则填十维 Agent 分，否则用规则化基线并在报告中标记 `heuristic`。两套结果都保留，页面并列展示。页面 `benchmarks/index.html` 由 `bench build` 生成，单文件离线。
- `finish` / `seal` 会把生成当时的 skill 产物固化为快照：`meta.artifacts` 记录 dist/index.html、截图、spec、评分等文件的字节数与 sha256，`meta.skill` 记录 skill 版本/DSL/提交；`bench verify` 复核未被改动。案例目录、产物与生成页面只保留本地，不入库；工具代码与 README 仍提交。

## Conventions and gotchas
- `screen-gen probe --screenshot shot.png --spec screen.json` supplies layout rects to probe calibration; `verify --interaction` also clicks `localState` tabs and verifies back-to-default (`interaction.localStates`).
- `screen-gen synth <spec> --out data.json` (alias `data synth`) synthesizes deterministic demo datasets from widget `bind` paths (expanding `{axis}` placeholders via state options) using component demo templates, skipping `derive` outputs; `verify --interaction` runs `lib/cdp-interact-check.mjs` to click top-bar segment options and check hash/active state/visible widgets/console.
- `verify --rendered` runs `lib/cdp-render-check.mjs` (CDP DOM) to validate `visibleText` requirements against real visible DOM text plus scroll/canvas/console issues; `verify --probe` auto-screenshots and runs the calibrated visual probe via `evaluateVisualDelivery` (P0 gates exit code, result `probe`); `dataRules` now evaluates `derive` outputs and supports `when: { axis: value }` / `eachState: true` state contexts.
- `screen-gen fit <spec> [--write]` runs min-size density fit plus `lib/auto-fit.mjs` rect-issue-driven weight fitting (`--min-only` skips auto; `--json` reports before/after); `check --fit` returns `fitSuggestion`. Visual delivery probe gets `layoutRects` and calibrates away blank regions inside map/globe/scene/hero/image and no-container hits inside widget rects/header/footer bands.
- `screen-gen gallery <caseRoot>` builds an offline overview (`overview.html`, manifest-aware or directory scan); `verify --motion` writes and statically validates `index.motion.html` (`window.__SCREEN_MOTION__`, `motion-armed`, `prefers-reduced-motion`, `motion-pen`); `check --json` includes `level:"rect"` entries in `diagnostics` plus `diagnosticCounts`.
- `plan --strict` now extracts numbered/bulleted list items as candidate sub-requirements (`intake.listItems`) and suggests `outOfScope` for platform/back-office/security/alert/non-functional/model-backend sections (`intake.suggestedOutOfScope`), applying high-confidence suggestions to the draft `requirements.json`; `screen-gen migrate <dir> [--write]` bulk-upgrades old specs (`version`, theme aliases, explicit brush `motion`, `footerRight` version); `screen-gen upgrade <dir>` chains migrate + render (standard + `--motion`), with `--check` and `--jobs N` (parallel renders pass `--no-cache`) for CI/batch; `screen-gen cache stats|prune|clean` maintains the sharded `.screen-cache`. State expansion reuses freshly cloned docs via `prepareDoc(..., {skipClone:true})` and `resolveBindings(..., {skipClone:true})` to avoid triple deep-clones per combo.
- `state.axes.<name>.appliesTo: { page: ["p2"] }` scopes a filter axis to specific pages (non-matching states fix the axis to its default instead of multiplying combos; runtime clamps and hides inactive controls). Requirements checks gain `visibleText` (visible widget/bound content only) plus `page`/`when`/`state` scoping for `component`/`textExact`/`widgetField`/`series`/`columns`/`visibleText`; hidden-only `text`/`field` hits are reported as non-blocking lint.
- ESM only, zero dependencies, Node >=18.
- 离线产物 CSP `connect-src 'none'`，不写 `fetch` / WebSocket / token。唯一例外：`live.mode:"client"` 允许同源 `fetch`（`connect-src 'self'`）；仍禁止 token、跨域请求与 WebSocket。
- `docs/plans/2026-12-04-screen-components-hud-restyle.md` is the classic 2.0 redesign plan. The platform kit is retired, themes are 10 canonical packs (`deep-space` default; `deep-sea-cyan`/`red-black`/`violet` added) with legacy ids as aliases, and the visual layer includes glass panels, chart theme helpers, `bar3d`, `flow`, half gauges, and map point labels.
- `docs/plans/2026-12-04-adaptive-layout-and-component-plan.md` is the adaptive-layout plan; M1–M6 are done (auto layout/recipes, `orbit`, `hero`, map `pulse`/`links` + 2 themes, showcase generator, final regression/docs/mirrors/version v0.7.0).
- Watch the name collisions: `scripts/data.mjs` (CLI ingest) vs `scripts/lib/data.mjs` (missing-data checks); `scripts/lib/widgets.mjs` (shim) vs `scripts/lib/widgets/` (registry).
- User-facing CLI text, errors, and docs are Chinese; keep that convention.
- `assets/` holds ECharts 5.6.0 and China geo; licensing in `THIRD_PARTY_NOTICES.md`.
- `verify --screenshot` prefers a Playwright headless shell, else system Chrome/Edge; override with `CHROME_PATH`.

## Where to look
- `SKILL.md` — agent workflow and hard constraints
- `references/spec.md`, `widgets.md`, `layouts.md`, `themes.md`, `data.md`, `quality.md`
- `examples/*.json` (14) and `templates/*.json` (3)
- `schemas/screen.schema.json` — field whitelist / editor completion
