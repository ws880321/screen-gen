# ANOV GIS 适配方案（2026-12-10）

状态：**方案，不进入默认 render**
结论：ANOV GIS / Cesium 只做**独立 GIS 产物**，不作为 screen-gen 的默认运行时依赖，也不打进离线单文件。

## 1. 依赖事实

| 包 | 版本 | 许可证 | 解包体积 |
|---|---|---|---|
| `@anov/gis` | 1.8.9 | ISC | 64.4 MB |
| `cesium` | 1.143.0 | Apache-2.0 | 78.0 MB |

两者都远超默认单文件预算（5 MB），且 Cesium 需要独立的 `Workers/`、`Assets/`、`ThirdParty/`、`Widgets/` 目录，不能像 ECharts 那样单文件内联。`@anov/gis` 的许可证是 ISC，但**业务授权、数据服务与离线部署权限仍需 ANOV 侧确认**，不能仅凭 npm 许可证判断可交付。

## 2. 边界

### 进入 `gis` 产物，不进入 `render`

```bash
screen-gen gis screen.json --out dist/gis \
  --tile-url <内部瓦片服务> \
  --terrain-url <内部地形服务> \
  --cesium-dir node_modules/cesium/Build/Cesium
```

- 产物形态：`dist/gis/index.html` + `assets/cesium/`（Workers / Assets / ThirdParty / Widgets）+ `screen.json`。
- 必须通过 HTTP(S) 提供服务，`file://` 打开时 Worker 与 Cesium 资产加载会被浏览器拦截。
- `screen-gen render` / `deliver` 的离线单文件契约不变；`check` 遇到 `gis` 字段只做结构校验，不加载 Cesium。

### 不做的

- 不把 Cesium 加进默认 `render`。
- 不把 token 写进 HTML（静态页面的任何 token 都等于公开）。
- 不把在线瓦片/地形作为默认底图。
- 不在本轮实现 3D Tiles / 倾斜摄影 / 点云，只保留 Cesium 场景壳与数据接入点。

## 3. DSL 草案

```json
{
  "type": "map",
  "id": "map-main",
  "engine": "gis",
  "scope": "province",
  "province": "北京",
  "gis": {
    "scene": "3d",
    "baseMap": "imagery",
    "terrain": true,
    "cameras": [{ "lng": 116.4, "lat": 39.9, "height": 12000, "pitch": -55 }],
    "layers": [
      { "type": "geojson", "uri": "assets/geo/hangzhou.json", "heightField": "value" }
    ]
  }
}
```

P0 只落地 `geojson` 图层与固定相机；`3dtiles` / `pointcloud` / `heatmap` 作为后续扩展的保留枚举，`check` 遇到未实现枚举直接报错，不静默降级。

## 4. 运行时边界

```text
scripts/gis.mjs                  # CLI：组装 dist/gis，不碰 render 管线
scripts/lib/gis/cesium-adapter.mjs  # createViewer / addGeoJsonLayer / flyTo
scripts/lib/gis/assets.mjs       # Cesium 资产目录复制与存在性校验
scripts/lib/gis/runtime.mjs      # 浏览器端：Viewer、点击拾取、状态桥接
```

- **状态桥**：与 three 地图一致，实例常驻；切状态只更新图层数据/相机，不重建 Viewer。
- **坐标**：统一 GCJ-02 → WGS84 后交给 Cesium（Cesium 使用 WGS84/ECEF）；复用 `lib/coord.mjs`，禁止在图层里各自转换。
- **降级**：Cesium 资产缺失、Worker 启动失败、瓦片服务不可达时，页面显示明确错误块并保留 last-good 截图，不输出空白画布。
- **CSP**：`worker-src blob: 'self'`、`connect-src 'self' <瓦片域名>`、`img-src data: blob: <瓦片域名>`；不允许 `script-src` 外域。
- **离线**：如必须离线，需提供本地瓦片目录（XYZ）与本地地形包；否则明确为「内网在线」产物，不能宣称离线。

## 5. 部署前提（必须由用户确认）

1. 内网 HTTP(S) 地址与端口，页面不能以 `file://` 交付。
2. 瓦片/影像服务地址与鉴权方式（天地图 key 或内部服务）。
3. 地形服务地址（可选）；没有地形时 `terrain: false`。
4. 是否允许把 ANOV GIS / Cesium 资产复制进交付包；`@anov/gis@1.8.9` 的 ISC 许可证与 ANOV 商业授权是否覆盖该交付场景。
5. 是否需要离线瓦片缓存；需要时给出覆盖范围与层级。
6. 是否允许浏览器直连瓦片域名；不允许时由网关做同源代理，页面只连 `'self'`。

## 6. 与 three 引擎的关系

| 场景 | 方案 |
|---|---|
| 1920×1080 大屏、区县挤出、离线单文件 | `map.engine:"three"`（已落地） |
| 真实地形/影像/3D Tiles/倾斜摄影、内网服务 | `screen-gen gis` + Cesium（本方案） |
| 只需要视觉厚度、无真实地理服务 | `map3d:"extrude"`（默认伪 3D） |

三者互斥，`check` 同时出现多个 engine 时按优先级报错：`gis` > `three` > `echarts` / `extrude`。

## 7. 下一步（需要用户输入）

- 提供内网瓦片/地形地址、鉴权方式与一份最小 GeoJSON。
- 确认 ANOV GIS 资产与授权的交付范围。
- 确认后再开 `scripts/gis.mjs` 的 P0：只做 Viewer + 一个 GeoJSON 图层 + 固定相机 + 截图验收；通过后再加 3D Tiles。
