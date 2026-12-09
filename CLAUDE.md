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
node bin/screen-gen.mjs deliver examples/alarm-center.json --out dist --gzip --check
node bin/screen-gen.mjs deliver --check --out dist
node bin/screen-gen.mjs dev examples/alarm-center.json --out dist --port 8080
node bin/screen-gen.mjs serve examples/alarm-center.json --out dist --live --source <url|file|api> --interval 60
node bin/screen-gen.mjs live examples/alarm-center.json --out dist --source data.json --once
node bin/screen-gen.mjs verify examples/alarm-center.json --data data.json --audit-source data.md --out dist [--screenshot]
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
- Province/city drill uses `assets/provinces/index.json` + `<adcode>.json` (33 provinces) resolved via `lib/geo-index.mjs` and `lib/map-names.mjs`.

### 实时网关（live）
`scripts/live.mjs` 实现 P0 同源网关（`serve --live` 委托到这里）：定时 `fetch`/读文件 → `renderScreen` 重建 → 原子替换 `index.html`/`screen.json`，并把每次成功快照写到 `<out>/live/snapshot.json`。浏览器端不直连业务接口；网关返回的预览页由 `injectLiveClient` 放开 `connect-src 'self'` 并注入版本轮询（`/live/version`），失败时页面保留 last-good 并显示 stale 角标。落盘产物仍是离线快照（`connect-src 'none'`）。数据源契约与 `--data` 同构，可带 `dataStatus`（`applyLivePayload` 合并并补 `asOf`）；`--source` 可重复，`mergeLivePayloads` 并发合并多源。网关支持上游 ETag/304（复用缓存 payload）、SSE `/live/events` 与 `/live/version` ETag、`--history`、spec/brief 热更新、`SCREEN_LIVE_HEADERS`；数据不变时 `asOf` 不漂移。`live.mode:"client"` 不走网关：`lib/client-live.mjs` 给静态产物注入同源轮询运行时（支持 kpi/metrics/progress/text/chart/rank/status/list/timeline/table(scroll:none)，不支持 state），CSP 改为 `connect-src 'self'`，`deliver --check` 对 client 模式放行同源 fetch。`resolveLiveOptions` 拒绝 client 模式（提示直接 render）。静态服务共用 `scripts/lib/static.mjs`。`--once` 供 cron 使用。

### Data ingest, derive, bind, audit
- `scripts/data.mjs` + `lib/ingest.mjs`: JSON/JSONL/CSV/TSV/`;`/`|`/Markdown tables/Q&A text/xlsx → `{records,format,count,fields}`. `--expand <field>` explodes JSON stored in cells.
- `derive`: filter/groupBy/sum/count/avg/min/max/distinct/compute/select/pluck/sort/limit/shape (incl. `shape:"tree"` for province→city). Expressions use a whitelist evaluator (arithmetic, `{field}`, `round/abs/min/max`), never `eval`.
- `datasets` + `bind`: named top-level data; path resolution rejects `__proto__`/`prototype`/`constructor`. Precedence: inline field → `bind` → `--data.datasets` → `--data` widget patches. Bind failures raise `E_BINDING`, never silently fall back to demo data.
- `lib/audit.mjs`: checks every rendered number against `--audit-source`; derive-produced numbers are auto-allowed, hand-written numbers must be traceable.
- `lib/requirements.mjs` (R1 gate, mirrors screen-score `coverage_check.py`): each `must` requirement must reach `full`. `check`/`verify` can write score-compatible artifacts via `--requirements-out coverage.json` / `--requirements-md report.md` (`summary.substantiveCoverageRate`, `repairInstructions`, `blocking`, `input`), so screen-score's `generation_gate.py` / `extract_evidence.py` can consume gen output directly. Requirements-doc lint (empty `checks`/`terms`, unknown check type, missing `axis`) surfaces as ⚠ and never changes the exit code.

### Effects (`fx`)
`lib/effects.mjs` is the single knob for visual intensity: `off` / `calm` / `standard` / `intense`, theme-based defaults, `resolveDocTheme` (attaches `theme.fx`), chart glow multiplier, and the runtime config. `styles.mjs` consumes `--fx-*` tokens scoped by `#stage[data-fx=...]`; `chart.mjs` scales every `shadowBlur` and disables animation for `off`; `runtime.mjs` reads `payload.fxConfig` / `window.__SCREEN_FX__` to gate count-up and pie/map carousel. Widgets can opt out of decorative panel markup with `chrome: false`. When adding new animated effects, add a `--fx-*` token and a level override rather than hardcoding duration/opacity.

### Widget registry
- Each type lives in `lib/widgets/<type>.mjs` exporting a def (`type/aliases/minSize/needsTitle/dataWidget/render/hasData/demo/validate/numbers`), registered in `lib/widgets/index.mjs` `DEFS`. Render/demo/validate/audit all read this registry — there are no per-stage switches.
- Newer DSL knobs: `filters`（从 records 字段自动生成筛选轴）; `chart.wordcloud`; `table.scroll:"auto"`; `chart.markPoint/markLine/selectedYear/yMin/yMax/y2Min/y2Max`; `map.pieces`（分段 visualMap）与 `map.metrics`（组件头部指标切换，运行期只更新地图）；`table.rowHeight` / `table.sortable`（仅 scroll:none）；`chart/metrics.linkGroup`（悬停联动）；`state.axes.*.resetDrill`（segment 切换保留 drill）；`state.axes.*.options[].hint`（按钮原生提示）；`rowDrill` 可写 segment 轴。
- `hero` (`lib/widgets/hero.mjs`) is a CSS-only visual anchor (`ring`/`orb`/`pedestal`) with arc-arranged `tabs`; tabs are `.seg-btn` elements whose `data-axis`/`data-value` reuse the existing runtime state delegation, so they write top-level `state` axes without extra JS. `recipes.mjs` detects `hasHero` and builds an `orbit` tree (`hero-orbit`).
- Map extras are renderer-side only: `points` (accent effectScatter), `pulse` (separate bad-color effectScatter with faster ripple), `links` (curved flow lines), `heatmap`, `callout` (label + leader line), `points[].category` coloring, `roam` (with corner controls in `runtime.mjs`), `colorBy: "delta"` diverging region coloring with `topChange` outlines, map-hover → rank highlight, `basemap: none`, and `coord` conversion via `lib/coord.mjs` (WGS84/GCJ-02/BD-09, GCJ-02 is the built-in boundary system), and `map3d: "extrude"` (stacked `geo` layers offset downward with darker side walls; static, roam ignored). `basemap: "tiles"` uses a local XYZ directory (`tiles`, `tileZoom`); `render --assets shared`/`deliver` copy it to `assets/tiles`, while inline/Vue/drill views fall back to vector with a warning. `runtime.mjs` mounts a `.tile-layer` under the chart and reprojects tiles through `convertToPixel({geoIndex:0})` on `georoam`. `lib/map-source.mjs` resolves `map.source` field mappings from `datasets.records` into `points`/`heatmap`/`regions`/`pulse` inside `prepareDoc`, before bindings.
- Layout containers are `row`/`col`/`grid`/`orbit`/`stage`/`hero-rails`/`rail`; `stage` (`lib/layout.mjs`) lets a `bleed` base map fill the content area while `overlay` widgets use px or % `rect` screen coordinates. `panel: "translucent" | "none"` and component `density: "compact"` are renderer/CSS-level.
- Widget registry now includes 15 types with `metrics` (2×3/3×2 mini metric grid); `chart.kind` also covers `tree`/`sunburst`/`treemap`/`themeRiver`/`candlestick`/`graph`/`bullet`, and `kpi.variant` covers `number`/`ring`/`plate`/`odometer`/`compare`. `runtime.mjs` quiesces `effectScatter`/`lines` under `?still` / reduced-motion.
- Map auto scope (`lib/map-scope.mjs`): without a `drill` axis the map chooses `prov-<adcode>` when all `regions`/`points`/`pulse` names resolve inside one province (city/district level), and stays `china` for multi-province data; `scope` (`auto`/`china`/`province`) + `province` override, `hud.location` is only a last-resort hint. The static renderer inlines the referenced province geo (`__GEO_PROVINCES__` / `assets/province-<adcode>.js`).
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
- ESM only, zero dependencies, Node >=18.
- 离线产物 CSP `connect-src 'none'`，不写 `fetch` / WebSocket / token。唯一例外：`live.mode:"client"` 允许同源 `fetch`（`connect-src 'self'`）；仍禁止 token、跨域请求与 WebSocket。
- `docs/plans/2026-12-04-screen-components-hud-restyle.md` is the classic 2.0 redesign plan. The platform kit is retired, themes are 7 canonical packs (`deep-space` default; `red-black`/`violet` added) with legacy ids as aliases, and the visual layer includes glass panels, chart theme helpers, `bar3d`, `flow`, half gauges, and map point labels.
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
