# GLB / Bloom / DOF 后置评估（v8）

结论：**暂不进入默认交付**；仅作为 `--assets shared` 可选重资产能力评估，保持默认单文件离线产物不膨胀。

## 现状盘点

- 当前内联的 three 是 `three@0.170.0` 核心单文件构建（`assets/vendor/three.min.js`，约 690 KB），只含核心渲染器/几何体/材质，不含 `examples/jsm` 的加载器与后期处理。
- `three-map-3d`（约 277 KB）只依赖 three 核心即可完成区县 3D、POI、柱图、飞线、热力层；开启 `map.engine:"three"` 单文件约 +945 KB。
- 默认三套地图链路（ECharts 2D / 2.5D `map3d:"extrude"` / `scene` 2.5D 沙盘 / `globe` SVG）已覆盖当前主要需求，且离线体积可控。

## 候选能力评估

| 能力 | 需要新增依赖 | 预计体积 | 风险 / 代价 | 建议 |
|---|---|---|---|---|
| GLB / glTF 模型 | `GLTFLoader` + `DRACOLoader`（可选）+ 模型文件 | Loader ~60–120 KB，模型 0.3–5 MB | 模型文件不能随意内联；需单独资产目录、授权登记、离线回退 | 后置；仅支持 `--assets shared` 外置模型 + 加载失败降级静态图 |
| Bloom 泛光 | `EffectComposer` / `RenderPass` / `UnrealBloomPass` | ~40–80 KB | 多通道渲染，低端 GPU / 投影屏性能风险；`fx:off` / `?still` 必须可关 | 后置；仅在浏览器支持 WebGL2 且显式开启时启用，提供强度档位 |
| DOF 景深 | `BokehPass` / 深度通道 | ~20–40 KB | 与 tooltip/POI 拾取、小屏可读性冲突；移动端开销高 | 后置；仅作静态主视觉可选项，默认关闭 |

## 约束（未来实现时必须遵守）

1. **默认不内联**：上述能力必须走 `--assets shared`（或独立资产目录），单文件 inline 模式应保持当前体积预算（`fixtures/golden.json` 中的 `budgetBytes` 不因重资产抬高）；`--assets cdn` / `--vue` 明确报错或降级。
2. **失败可降级**：WebGL2 / WebGL 不可用、模型加载失败、后期处理初始化失败时回落到当前 2D/2.5D 主视觉或静态截图，不出现空面板或 `chart-error`。
3. **可关闭**：`fx:"off"` / `?still` / `prefers-reduced-motion` 下禁用 Bloom/DOF 与模型动画；保留 `window.__SCREEN_ERRORS__` / `__SCREEN_FALLBACKS__` 可观测字段。
4. **授权与体积**：模型/贴图与字体一样登记授权清单与字节数，进入资产清单（`deliver` 审计）；发布自检 `node scripts/release-check.mjs` 会拦截默认包内新增的 `gltf` / `postprocessing` 目录。
5. **验收点**：先完成 `--assets shared` 分包与降级回归，再评估是否值得为单个旗舰场景引入；不改变 DSL 既有字段语义。

## 当前可替代方案

- 需要立体主视觉：`map.engine:"three"` / `map3d:"extrude"` / `scene.preset` + `camera`（2.5D 沙盘白模）/ `globe` 边缘光柱与轨道弧线。
- 需要静态模型感：`image` 实景 hero + `hero.overlays` 热区 + `stylePack:"industrial-twin"`。
- 需要发光氛围：`fx:"intense"` + 主题 `glow` / 面板光晕 / 图表 `shadowBlur`，无需后期处理通道。
