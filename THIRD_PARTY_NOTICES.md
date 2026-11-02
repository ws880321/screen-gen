# 第三方资源声明

本 skill 的 `assets/` 目录包含以下第三方资源。

## Apache ECharts 5.6.0

- 文件：`assets/echarts.min.js`
- 项目：https://echarts.apache.org/
- 许可证：Apache License 2.0
- 用途：渲染所有图表；默认内联进产物 HTML，保证离线可用。

Apache ECharts 的版权归 Apache Software Foundation 及贡献者所有。使用、修改、再分发需遵守 Apache-2.0 条款，保留版权与许可声明。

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

## 字体

不包含任何网络字体。产物使用系统中文字体栈（PingFang SC / Microsoft YaHei / Noto Sans SC 等）。
