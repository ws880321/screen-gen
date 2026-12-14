# 第三方资源声明

本 skill 的 `assets/` 目录包含以下第三方资源。

## Apache ECharts 5.6.0

- 文件：`assets/echarts.min.js`
- 项目：https://echarts.apache.org/
- 许可证：Apache License 2.0
- 用途：渲染所有图表；默认内联进产物 HTML，保证离线可用。

Apache ECharts 的版权归 Apache Software Foundation 及贡献者所有。使用、修改、再分发需遵守 Apache-2.0 条款，保留版权与许可声明。

## three.js 0.170.0

- 文件：`assets/vendor/three.min.js`、`assets/vendor/three.LICENSE`
- 项目：https://threejs.org/
- 许可证：MIT
- 用途：`map.engine: "three"` 的 WebGL 运行时；仅在显式开启时内联或落到 `assets/vendor/`。
- 构建：由 `scripts/build-three-global.mjs` 从官方 `three@0.170.0/build/three.module.min.js` 转换（末尾 `export{...}` → `window.THREE={...}`，包进 IIFE）。

## three-map-3d 0.1.2

- 文件：`assets/vendor/three-map-3d/index.global.min.js`、`assets/vendor/three-map-3d.LICENSE`
- 项目：https://www.npmjs.com/package/three-map-3d
- 许可证：MIT（`package.json` 声明；npm 包内未附 LICENSE 文件，`three-map-3d.LICENSE` 按 MIT 标准文本补齐）
- 用途：GeoJSON 挤出、热力着色、hover/tooltip 与点击事件；仅在 `map.engine: "three"` 时加载。

three.js 与 three-map-3d 的版权归各自作者所有。使用、修改、再分发需保留 MIT 版权与许可声明。

## 中国省级行政区 GeoJSON

- 文件：`assets/china.json`
- 内容：35 个省级行政区边界（含港澳台），格式包含 `adcode` / `name` / `center` / `centroid` / `acroutes` 等属性。
- 来源：Aliyun DataV.GeoAtlas 省级边界数据（`https://geo.datav.aliyun.com/areas_v3/bound/100000_full.json` 同源格式）。
- 用途：`map` 组件注册 `china` 地图。

**合规提示**

- 该数据仅适合内部演示、开发与测试。
- 在中国境内公开发布、展示涉及国界的中国地图，应使用经自然资源部审核的标准地图，并标注审图号。
- 对外商业交付前，请自行确认地图数据的授权与合规要求，必要时替换为有资质的地图服务。
- 本 skill 不提供地图审图服务，也不对地图边界数据的合规性作保证。

## 中国地市 / 区县 GeoJSON

- 文件：`assets/provinces/<adcode>.json`、`assets/provinces/index.json`
- 内容：33 份省级地市边界（不含台湾），共 475 个 feature；直辖市、香港、澳门为区级。
- 来源：同样取自 Aliyun DataV.GeoAtlas（`areas_v3/bound/<adcode>_full.json` 同源格式）。
- 精简方式：坐标保留 4 位小数（约 11m 精度），`properties` 只保留 `name` / `adcode` / `level` / `cp`，地理边界与地名不变。
- 用途：`map` 组件在省分下钻时切换为 `prov-<adcode>` 底图，支持地市轮廓与点击。

> 该数据与 `assets/china.json` 适用同样的合规提示：仅适合内部演示；对外发布涉及国界的地图需使用经自然资源部审核的标准地图并标注审图号。


## 杭州区县自定义 GeoJSON

- 文件：`assets/geo/hangzhou.json`
- 内容：杭州市 13 个区县边界，`properties.name` 转为简称（上城 / 拱墅 / 西湖 / 滨江 / 萧山 / 余杭 / 临平 / 钱塘 / 富阳 / 临安 / 桐庐 / 淳安 / 建德）。
- 来源：Aliyun DataV.GeoAtlas `https://geo.datav.aliyun.com/areas_v3/bound/330100_full.json`。
- 用途：`map.geo: "hangzhou"` 的面板级自定义底图；与内置省市数据适用同样的内部演示合规提示。

## 字体

不包含任何网络字体。产物使用系统中文字体栈（PingFang SC / Microsoft YaHei / Noto Sans SC 等），标题优先使用系统宋体（Songti SC / Noto Serif SC / SimSun）。
