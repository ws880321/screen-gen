# 数字孪生 / 3D 与外部资产规范（v7 Phase 3）

默认产物必须保持**离线、单文件、零外部依赖**。所有 3D / 实景能力都是 **opt-in**：不写对应字段时，不加载 three 运行库、不打包模型、不引入额外字节。

## 1. 能力边界

| 能力 | 入口 | 默认 | 说明 |
|---|---|---|---|
| 2D / 2.5D 挤出地图 | `map` + `map3d:"extrude"` | 开箱即用 | 纯 ECharts，离线体积最小 |
| three 真 3D 地图 | `map.engine:"three"` | opt-in | 离线依赖 `three.min.js` + `three-map-3d`（约 +945 KB，shared 模式放 `assets/vendor/`） |
| 地图皮肤 / 基座 / 外环 | `mapSkin`、`map.pedestal`、`map.ring` | 主题默认 | 同一套 `mapSkin` 同时驱动 2D 调色板与 three 色带 / 材质 / 边界 / 悬停色 |
| 实景 / 视频 Hero | `image`（`media:"video"` 为视频）+ `overlays` | opt-in | 本地图片/视频 + 遮罩 + 透明 HUD 叠层 |
| 符号化场景 / 地球 | `scene` / `globe` / `hero` / `figure` | 开箱即用 | 无外部模型资产的数字孪生替代表达 |
| GLB / glTF 模型场景 | 规范预留，见 §4 | 未启用 | 需要用户提供模型与授权后再接入；**默认渲染不会加载模型** |
| GIS / Cesium / 3D Tiles | 独立 `gis` 产物路线 | 独立产线 | 瓦片/地形/3D Tiles 体积与授权不适合默认离线单文件，不进入 `render` |

## 2. three 3D 地图增强（Phase 3）

```json
{
  "type": "map", "id": "map-3d", "engine": "three",
  "mapSkin": "hologram", "mapHero": true, "heightField": "value",
  "pedestal": { "rings": 3, "tone": "accent", "reflection": true },
  "ring": { "value": 88.6, "unit": "分", "label": "综合指数", "tone": "ok" },
  "three": {
    "height": 4, "tilt": 54, "controls": "both",
    "ambientLight": 1.2, "directionalLight": 1.7, "shadow": true,
    "background": "transparent", "pixelRatio": 1.5, "maxFps": 60,
    "effects": { "hexgrid": { "size": 0.03 }, "contour": { "width": 0.004 } },
    "poi": { "shape": "ring", "plane": "ground", "size": 16 },
    "bar": { "heightField": "value", "heightRange": [3, 13], "shape": "box" }
  }
}
```

- **光照 / 背景 / 参数**：`ambientLight`、`directionalLight`、`shadow`、`background`、`pixelRatio`、`maxFps` 透传给 `three-map-3d`；`background:"transparent"`（默认）时透出 `.map-skin-fx` 的 CSS 网格/地面/云层材质层。
- **皮肤一致性**：未显式写 `three.colors` / `material` / `borderColor` / `hoverColor` / `borderOpacity` 时，自动取 `mapSkin` 的 `threeColors` / `threeMaterial` / `threeBorder` / `threeHover`；组件级 `three.*` 优先。
- **基座与外环**：`pedestal` 与 `ring` 在 three 地图同样渲染（面板内的 CSS 平台/刻度环），`mapHero:true` 去掉卡片外框作为主视觉舞台。
- **联动**：
  - 地图悬停 / POI 悬停 → 给同 `linkGroup` 面板里 `data-link-key` 匹配的条目加 `.is-linked`（`metrics` 等组件支持 `linkGroup`）；
  - 点击区域 / POI / 3D 柱 → 按 `drill` 轴或洲/市名称匹配写 `location.hash`，复用 `state` 切换与相机记忆；
  - 有状态屏数据放在 `__SCREEN_STATE__.threeBase / states[key].three`，切换状态不重建实例。
- **性能提示**：`effects.hexgrid` 的扫描动画是持续渲染，在无 GPU 的 headless 截图/低端设备上可能不收敛；此类环境优先 `contour` 等静态特效，或关闭扫描。`shadow:true` 会启用实时阴影贴图，截图/低配设备慎用。
- **适用场景**：地图是主视觉、需要 3D 质感与悬停/下钻；纯汇报或低端设备优先 2D / 2.5D。
- 模板参考：`templates/three-stage-hud.json`、`templates/three-command.json`、`examples/three-map.json`。

## 3. 实景 / 视频 Hero 资产与叠层

- `image.src` / `poster` 写本地相对路径（相对 `screen.json`）：
  - `render --assets inline`：小图（≤64KB）内联为 data URI，视频与较大图片落到 `assets/media/`；
  - `--assets shared` / `deliver`：全部复制到 `assets/media/<sha256前12位>-<文件名>`，HTML 改写为相对引用，可整包离线分发。
- `scrim` 控制可读性遮罩：`none / left / right / bottom / top / full` + `scrimOpacity`（0–1）。
- `overlays` 叠层类型：`hotspot`（点位）、`alert`（告警框）、`label`（设备标签）、`card`（信息卡，可带 `fields`）、`progress`（进度胶囊）；`x/y` 为相对面板的百分比；`axis + axisValue` 让点位可点击联动状态轴。
- 模板参考：`templates/twin-overlay.json`、`templates/hero-media.json`、`templates/video-panel.json`。

## 4. GLB / glTF 场景接入规范（预留）

当前渲染器**没有内置 GLTFLoader**；在需要真实 3D 模型时按以下规范准备资产，后续接入只替换加载层，不改布局/状态/报告结构：

1. **资产位置与命名**：`assets/model/<name>.glb`（二进制 glTF 2.0 优先）；纹理如无法内嵌，放 `assets/model/<name>/textures/` 并使用相对 URI。
2. **格式限制**：
   - 不使用 Draco / Meshopt / KTX2 / Basis 等需要额外解码器的扩展，除非对应解码器已作为本地 vendor 打包并写入 `THIRD_PARTY_NOTICES.md`；
   - 顶点数建议 ≤ 200k、单模型 ≤ 10MB；`--assets shared` 下放到 `assets/model/`，默认单文件不内联模型；
   - 模型需自带单位与坐标约定说明（米 / Y-up / 中心地面原点），不得依赖在线 CDN 或远程贴图。
3. **授权元数据**（必须）：
   - 每个本地资产优先提供同目录边车 `<file>.license.json`，或统一在 `assets/licenses.json` 登记：

```json
{
  "assets/model/plant.glb": {
    "source": "内部资产库 / 或来源链接",
    "license": "CC-BY-4.0 / 内部授权 / MIT",
    "author": "作者或部门",
    "credit": "署名要求"
  }
}
```

4. **校验门禁**：交付前运行 `screen-gen deliver ... --require-license`；任何本地图片/视频/模型缺少授权元数据时以 `E_LICENSE` 拒绝打包。
5. **安全与离线**：模型和纹理只允许同源相对路径或 data URI；禁止运行时网络请求、WebSocket、token；CSP 保持 `connect-src 'none'`（`live.mode:"client"` 除外）。
6. **没有模型资产时**：不要伪造“真 3D”；用 `image/video hero + overlays`、`three 地图` 或 `scene/globe/figure` 符号化主视觉替代。

## 5. 资产授权与离线打包

- **媒体授权来源**：
  - 边车文件：`hero.png.license.json`（放在原图旁，随模板 `init` 一起复制）；
  - 统一登记：项目 `assets/licenses.json`（对象映射或 `[{ file, source, license, author, credit }]` 数组）。
- **`render` / 渲染结果**：`mediaAssets[].license` 携带授权信息；`licenseMissing` 列出未登记的本地媒体。
- **`deliver` 产包**：
  - 复制 `assets/media/*`、`assets/tiles/`、shared 模式的 `assets/vendor/*`；
  - 有媒体 / 瓦片 / vendor 时写出 `assets/asset-manifest.json`，记录每个资产的路径、字节数、sha256 与授权信息；
  - `manifest.json` 写入 `assetManifest` 与 `assetLicenses: { media, licensed, missing }`；
  - `deliver --require-license`：缺授权直接失败并返回 `E_LICENSE`；
  - `deliver --check` 同时校验 `assets/asset-manifest.json` 是否存在与所有产物哈希。
- **第三方库**：ECharts（Apache-2.0）、three（MIT）、three-map-3d（MIT）许可见 `THIRD_PARTY_NOTICES.md` 与 `assets/vendor/*.LICENSE`；新增 vendor 必须同时补许可证文件。


## immersion 沉浸度旋钮（v8）

```json
{ "immersion": "2.5d" }
```

- `2d`：强制地图保持平面，移除 `map3d` / `engine:"three"`。
- `2.5d`：地图自动补 `map3d:"extrude"`（无 engine、无显式 map3d、非 tiles 时）。
- `3d`：地图自动补 `engine:"three"`（显式 engine 优先）；仍受 3D 体积/性能约束，`--assets shared` 可分摊 vendor。
- 显式组件字段始终优先：需要更细的光照/性能参数可继续在 map 组件上覆盖。

## 2D 优雅降级（v8）

当运行环境缺少 WebGL / three 运行库缺失 / `createMap` 初始化抛错 / `webglcontextlost` 时，three 地图会自动降级为内联 SVG 2D 地图（同一份区县数值色阶 + 点位 + 下钻/联动），不依赖 ECharts，也不写入 `chart-error`；降级记录在 `window.__SCREEN_FALLBACKS__` 与容器 `data-three-fallback="1"`，状态切换会原地重绘 SVG。

重资产（GLB / Bloom / DOF）后置评估与默认交付约束见 [3d-postfx.md](3d-postfx.md)。
