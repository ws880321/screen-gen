# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this repo is

`screen-gen` is a zero-dependency Node.js (>=18, ESM) CLI/skill that compiles a declarative `screen.json` into a self-contained 1920×1080 dashboard: offline HTML by default, optional Vue SFC. No build step, no `npm install`, no runtime network — the artifact is static HTML/CSS/JS. `SKILL.md` is the agent-facing usage contract; `references/*.md` hold the detailed spec/widget/theme/data/quality docs.

## Commands

Canonical entry: `node bin/screen-gen.mjs <cmd>`.

```bash
node scripts/test.mjs                                  # full self-test (~222 checks); the only test runner
node bin/screen-gen.mjs check examples/alarm-center.json
node bin/screen-gen.mjs render examples/alarm-center.json --out /tmp/screen
node bin/screen-gen.mjs verify examples/alarm-center.json --data data.json --audit-source data.md --out dist [--screenshot]
node bin/screen-gen.mjs data raw.csv --out data.json
node bin/screen-gen.mjs init demo --example alarm-center   # or --template operations|comparison|detail
node bin/screen-gen.mjs serve dist --port 8080
```

- `npm test` runs `scripts/test.mjs`; `npm run check|data|render|serve|verify` map to the same scripts.
- Tests are declared with `test(name, fn)` inside `scripts/test.mjs`. There is no per-test filter — run the whole file. To isolate one screen, use `check` on a single `examples/*.json`.
- No linter/formatter config. CI (`.gitlab-ci.yml`) runs `node scripts/test.mjs` plus `check` on every `examples/*.json` under Node 18 and 20.

## Architecture

### Compile pipeline
`screen.json` (+ optional `--data`) flows through:

1. `prepareDoc` (`lib/bindings.mjs`): merge `--data.datasets`, inject `--data.records`, run `derive` (`lib/derive.mjs`), resolve `bind` paths.
2. Demo fill (`lib/demo.mjs`) unless `--require-data` / `--no-demo`.
3. `applyWidgetPatches`: `--data` per-widget-id patches applied last (highest priority).
4. `validateSpec` (`lib/validate.mjs`): hard errors abort render unless `--force`.
5. `resolveLayout` (`lib/layout.mjs`): weight/row/col/grid solver → absolute rect per widget.
6. Widget registry (`lib/widgets/`) renders HTML + ECharts options.
7. Assemble document with inlined ECharts/geo assets + `lib/runtime.mjs` client script.

`check.mjs` and `verify.mjs` share `prepareForCheck` (`lib/state-prepare.mjs`) so validation order matches render.

### Renderer (`renderScreen` in `scripts/render.mjs`)
- **Single built-in path** — `renderHtml` / `renderStatefulHtml` / `renderVue` inline ECharts + China/province geo + `lib/runtime.mjs`. Output is one self-contained HTML by default; `--assets shared|cdn` and `--vue` are opt-in variants.
- The former `platform`/`ScreenKit` renderer (`lib/platform-render.mjs`, `renderer/kit.*`, `--renderer`/`--single-file`) was removed; the vendored kit is gone. Do not reintroduce it.
- `scripts/test.mjs` covers `renderHtml`/`renderVue` directly.

### Interactive state (build-time expansion)
- `lib/state.mjs` parses `spec.state` axes (`segment` / `drill`) and scenes.
- `lib/state-prepare.mjs` expands axis combos into one full doc per combo at build time; parent/child axes expand as a tree (province→city), not a full cartesian product.
- Renderer emits a deduped widget-HTML pool + per-state chart `setOption` diffs + `window.__SCREEN_STATE__`; `lib/runtime.mjs` (inlined function source) handles segment controls, map/rank drill, Esc, and hash deep-links at runtime. No client framework.
- Province/city drill uses `assets/provinces/index.json` + `<adcode>.json` (33 provinces) resolved via `lib/geo-index.mjs` and `lib/map-names.mjs`.

### Data ingest, derive, bind, audit
- `scripts/data.mjs` + `lib/ingest.mjs`: JSON/JSONL/CSV/TSV/`;`/`|`/Markdown tables/Q&A text/xlsx → `{records,format,count,fields}`. `--expand <field>` explodes JSON stored in cells.
- `derive`: filter/groupBy/sum/count/avg/min/max/distinct/compute/select/pluck/sort/limit/shape (incl. `shape:"tree"` for province→city). Expressions use a whitelist evaluator (arithmetic, `{field}`, `round/abs/min/max`), never `eval`.
- `datasets` + `bind`: named top-level data; path resolution rejects `__proto__`/`prototype`/`constructor`. Precedence: inline field → `bind` → `--data.datasets` → `--data` widget patches. Bind failures raise `E_BINDING`, never silently fall back to demo data.
- `lib/audit.mjs`: checks every rendered number against `--audit-source`; derive-produced numbers are auto-allowed, hand-written numbers must be traceable.

### Effects (`fx`)
`lib/effects.mjs` is the single knob for visual intensity: `off` / `calm` / `standard` / `intense`, theme-based defaults, `resolveDocTheme` (attaches `theme.fx`), chart glow multiplier, and the runtime config. `styles.mjs` consumes `--fx-*` tokens scoped by `#stage[data-fx=...]`; `chart.mjs` scales every `shadowBlur` and disables animation for `off`; `runtime.mjs` reads `payload.fxConfig` / `window.__SCREEN_FX__` to gate count-up and pie/map carousel. Widgets can opt out of decorative panel markup with `chrome: false`. When adding new animated effects, add a `--fx-*` token and a level override rather than hardcoding duration/opacity.

### Widget registry
- Each type lives in `lib/widgets/<type>.mjs` exporting a def (`type/aliases/minSize/needsTitle/dataWidget/render/hasData/demo/validate/numbers`), registered in `lib/widgets/index.mjs` `DEFS`. Render/demo/validate/audit all read this registry — there are no per-stage switches.
- `scripts/lib/widgets.mjs` is a thin compatibility re-export of `widgets/index.mjs`.
- Adding/removing a type requires updating `schemas/screen.schema.json` (`widget.type.enum`); `scripts/test.mjs` fails if registry and schema enum diverge.

### Schema is the single source of truth
`schemas/screen.schema.json` defines allowed spec/widget/container fields; `lib/schema.mjs` derives `SPEC_KEYS`/`WIDGET_KEYS`/`CONTAINER_KEYS` from it. Validation is strict: unknown fields are errors (no silent demo fallback), bad bind paths error, theme WCAG contrast below 3:1 errors (3–4.5:1 warns), color-blind simulation warnings, and layout capacity issues are surfaced via `checkRects`.

## Conventions and gotchas
- ESM only, zero dependencies, Node >=18.
- Artifact CSP forbids network (`connect-src 'none'`); never emit `fetch`/WebSocket/tokens into output.
- `docs/plans/2026-12-04-screen-components-hud-restyle.md` is the active redesign plan (classic 2.0). M0–M5 are done: the platform kit is retired, themes are 5 canonical packs (`deep-space` default) with legacy ids as aliases, and the visual layer includes glass panels, chart theme helpers, `bar3d`, `flow`, half gauges, and map point labels. M6 is final regression/docs.
- Watch the name collisions: `scripts/data.mjs` (CLI ingest) vs `scripts/lib/data.mjs` (missing-data checks); `scripts/lib/widgets.mjs` (shim) vs `scripts/lib/widgets/` (registry).
- User-facing CLI text, errors, and docs are Chinese; keep that convention.
- `assets/` holds ECharts 5.6.0 and China geo; licensing in `THIRD_PARTY_NOTICES.md`.
- `verify --screenshot` prefers a Playwright headless shell, else system Chrome/Edge; override with `CHROME_PATH`.

## Where to look
- `SKILL.md` — agent workflow and hard constraints
- `references/spec.md`, `widgets.md`, `layouts.md`, `themes.md`, `data.md`, `quality.md`
- `examples/*.json` (9) and `templates/*.json` (3)
- `schemas/screen.schema.json` — field whitelist / editor completion
