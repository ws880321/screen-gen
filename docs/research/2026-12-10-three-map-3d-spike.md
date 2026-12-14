# three-map-3d P0 验证报告（2026-12-10）

状态：**P0 通过，可进入接入**
版本：`three-map-3d@0.1.2` + `three@0.170.0`
验证目录：`/tmp/sg-three-spike`（临时安装），产物 `/tmp/sg-three-spike-out`

## 1. 结论

1. three-map-3d 可以在 **1920×1080 离线单文件**里稳定渲染区县挤出地图，满足默认产物的离线契约。
2. 单文件 1029 KB（北京 16 区）/ 1054 KB（杭州 13 区县），远低于 5 MB 门限。
3. Chrome 稳定版（Chrome for Testing 156）实测：`createMap` 157 ms、页面就绪 306 ms、持续 60 fps；hover tooltip 与 click 回调正常。
4. `setHeatData` / `setOption` 是增量更新：16 区着色 0.7 ms、高度 0.2 ms，**相机位置与俯仰角不变**，可以直接作为 state 切换的桥梁。
5. 唯一硬约束：`window.THREE` 必须先于 IIFE 版库加载；three 与库都需要 vendor（MIT）。

## 2. 验证方式

- 用 `assets/provinces/110000.json`（北京区县）与 `assets/geo/hangzhou.json`（杭州区县）各生成一个 1920×1080 页面。
- three `three.min.js`（674 KB）+ `three-map-3d/dist/index.global.min.js`（271 KB）与 GeoJSON 全部内联，`file://` 直接打开。
- 地图配置：`height: 4`、`material: { preset: 'metal' }`、`heat` 按值着色、`camera.tilt: 52`、hover 抬升、click 写 DOM。
- 交互校验走 DevTools 协议：`mouseMoved` 检查 tooltip，`mousePressed/Released` 检查 click 回调。
- 计时在页面内用 `performance.now()` 记录，不上报任何外部请求。

## 3. 结果

### 3.1 体积与离线

| 页面 | 单文件 | 外链 | 离线打开 |
|---|---|---|---|
| 北京 16 区 | 1029 KB | 无（仅 three 内部注释里的 threejs.org 文本） | 是 |
| 杭州 13 区县 | 1054 KB | 无 | 是 |

依赖体积：

| 文件 | 大小 |
|---|---|
| three 0.170 转换后的 `three.min.js` | 674 KB |
| `three-map-3d/dist/index.global.min.js` | 271 KB |
| `three-map-3d` 解包（含 `.map` / `.d.ts`） | 3.5 MB（入库时只 vendor 运行时文件） |

**three 版本选择**：three-map-3d 0.1.2 的 peer 是 `three >=0.160.0`。当前 vendor **three@0.170.0**：它是最后一个单文件 minified ESM（692 KB），入库前用 `scripts/build-three-global.mjs` 把末尾 `export{...}` 转成 `window.THREE={...}` 并包进 IIFE（674 KB），顺带去掉 0.160 的弃用提示。0.171+ 拆成 `three.core.min.js + three.module.min.js`，0.186+ 不再发布 minified 构建，0.187 只剩约 2.1 MB 未压缩 ESM；继续升级需要 bundler 或 blob/module 加载，和「零依赖、单文件离线」冲突，本轮停在 0.170。

### 3.2 性能（Chrome for Testing 156，SwiftShader 软件渲染）

| 指标 | 北京 | 杭州 |
|---|---|---|
| `createMap` | 157 ms | 126 ms |
| 页面就绪 | 306 ms | 198 ms |
| 持续帧率 | 60 fps | 60 fps |
| JS 堆 | 15.4 MB | 15.2 MB |

软件渲染下仍能 60 fps，硬件 WebGL 只会更好。

### 3.3 交互

| 能力 | 结果 |
|---|---|
| hover 抬升 + tooltip | 通过（`昌平区：66.0`） |
| click 回调 | 通过（`picked: 昌平区`） |
| 轨道旋转 / 缩放 | 通过；`pan` 可单独关闭 |
| 俯仰角 | `camera.tilt` 初始 52°，`setTilt()` 可运行时调整 |

### 3.4 状态桥（关键）

在同一实例上：

| 操作 | 耗时 | 相机 |
|---|---|---|
| `setHeatData(16 区新值)` | 0.7 ms | 位置/俯仰角完全不变 |
| `setOption({ height: 7 })` | 0.2 ms | 不变 |

说明 `engine:"three"` 可以做到「实例常驻，切页只换数据」，不需要重建地图。

## 4. 性能剖析与一个环境异常

用未压缩 ESM 版在页面内打点（北京 16 区）：

| 阶段 | 占比 | 说明 |
|---|---|---|
| `buildMapOutline`（turf union） | ~65% | 只服务「轮廓流光」效果；本需求不用 |
| 区县挤出 `ExtrudeGeometry` | ~22% | 每个区县一次 |
| 其余（投影/材质/描边/图例） | ~13% | 均在百毫秒级 |

**环境异常**：本机 `/Applications/Google Chrome.app` 是 **159.0.8154.59**（Dev/Canary 通道），同一页面 `createMap` 需要 10–21 s；而 Playwright 缓存的 Chrome for Testing **156** 只要 115 ms。两者跑普通 1 亿次循环、200 万对象排序的差距只有 3 倍，说明是 159 在这个几何/union 负载上的 V8 严重退化，不是页面写法问题。

处置：
- 后续截图与验收统一用 Chrome for Testing（`verify.mjs` 本来就优先 Playwright headless shell），不要用本机 159 下结论。
- 报告与回归记录里标注浏览器版本，避免把环境退化当成产物退化。

## 5. 对默认产物的影响

- 默认 `render` 不变：不写 `engine:"three"` 时完全不加载 three，字节预算与当前一致。
- 只有显式 `engine:"three"` 才加入 two 个 vendor 脚本；内联后单文件约 +945 KB。
- 若未来内联超过 5 MB 门限，回退 ECharts 伪 3D 并给出告警，不静默输出空白。

## 6. 决策

**P0 通过**，进入 `map.engine:"three"` 最小接入（P1）。接入范围限定为：

- `regions` / `heightField` / `colorField` / `tooltip` / `onClick`
- 实例常驻，state 切换只调 `setHeatData` / `setOption`
- 缺资源时显式报错或回退 ECharts，不静默空白
- 旧的 `map3d:"extrude"` 行为不变

不建议在本轮引入：
- 轮廓流光（turf union 是当前最重的一段，且视觉收益有限）
- 在线瓦片 / 地形（破坏离线契约）
- Cesium / 3D Tiles（见 ANOV GIS 适配方案）

## 7. 复现

```bash
# 临时安装
cd /tmp/sg-three-spike && npm i three-map-3d@0.1.2 three@0.170.0

# 生成页面（脚本在 /tmp/sg-three-spike-build，不入库）
node /tmp/sg-three-spike-build/build.mjs

# 用 Chrome for Testing 截图
CHROME="$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell"
"$CHROME" --headless=new --no-sandbox --hide-scrollbars --window-size=1920,1080 \
  --screenshot=/tmp/beijing.png file:///tmp/sg-three-spike-out/beijing.html
```

截图：`/tmp/sg-three-spike-out/beijing-cft.png`、`hangzhou-cft.png`。

## 8. 接入后回归（engine:"three"）

- R011 试点（2.7 MB 单文件，含 ECharts + 中国/北京 geo + three）：3D 地图 2.70 s 就绪，四页切换约 0.17–0.19 s（实例与相机常驻），相机位置/俯仰角在切换后保持一致。
- 默认（未开启 three）19 个示例的 HTML 哈希与字节和改动前完全一致；three 运行时只在开启时内联，`runtime.mjs` 零改动。
- 点击下钻走 `location.hash` → 现有 hashchange → applyState 管线；`examples/city-drill` 的 three 版本实测省 → 市二级下钻正常。
- 纯 three + 自定义底图（没有 ECharts）使用 `window.__THREE_GEO_CUSTOM__`，不会触发 ECharts `registerMap`。
- **three-map-3d 0.1.2**（2026-12-10 发布）已替换 vendor：新增 `effects.contour`（轮廓高亮 + 点阵）、`effects.hexgrid`（蜂窝背景）、POI `plane`、3D 柱图 `bar`；当前 DSL 只使用 `regions` / tooltip / click，新能力尚未暴露，但运行时与现有 `regions`、`heightField`、材质、下钻兼容。
- 私有 npm 镜像（192.168.11.164）尚未同步 0.1.2；安装/核对需加 `--registry=https://registry.npmjs.org`。
- 首屏/体积：R011 单文件 2.7 MB，`--assets shared` 后 HTML **232 KB** + 2.6 MB 共享资源；CfT 156 下 three 地图就绪约 **0.3–0.6 s**（冷启动首次会更高）。`render` 与 `deliver` 都支持 `--assets shared`，`deliver --assets shared` 会把 ECharts / geo / three 写入 `assets/` 并纳入 manifest；同时修复了有状态屏 shared 模式漏引省界脚本的问题。
- three 0.170 不再打印弃用警告；`scripts/build-three-global.mjs` 可从 `three.module.min.js` 重新生成 vendor。

