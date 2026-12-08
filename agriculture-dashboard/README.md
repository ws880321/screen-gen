# 杭州一县一品农业调度大屏

由 `迭代文档-农业产业与乡村振兴` 详细设计文档生成。主视图 V1 + 同屏 V2/V3/V4 视图切换，另附独立聚焦 HTML、本地 BFF 与 live 网关接法。

## 产物

| 文件 | 内容 |
|---|---|
| `dist/index.html` | V1 一屏全景 + 顶部“总览/农机/气象/项目”同屏视图切换（默认总览） |
| `dist/v2/index.html` | V2 农机作业调度（独立版，便于单独投屏） |
| `dist/v3/index.html` | V3 气象风险预警（独立版） |
| `dist/v4/index.html` | V4 帮扶项目督办（独立版） |
| `dist/screen.png` | V1 截图 |
| `server/bff.mjs` | 12 个业务接口 + `/api/dashboard/snapshot` |

```bash
open dist/index.html
open dist/v2/index.html
open dist/v3/index.html
open dist/v4/index.html

# 重新生成模拟数据 / 渲染主屏
# 1120 个状态需要 8GB 堆，否则 Node 默认 4GB 会 OOM
node generate-data.mjs
NODE_OPTIONS=--max-old-space-size=8192 node ../bin/screen-gen.mjs render screen.json --data data.json --out dist
node ../bin/screen-gen.mjs render focus-v2.json --data data.json --out dist/v2
node ../bin/screen-gen.mjs render focus-v3.json --data data.json --out dist/v3
node ../bin/screen-gen.mjs render focus-v4.json --data data.json --out dist/v4

# BFF + live 网关
node server/bff.mjs --port 9000
NODE_OPTIONS=--max-old-space-size=8192 node ../bin/screen-gen.mjs serve screen.json --out dist-live --live \
  --source http://127.0.0.1:9000/api/dashboard/snapshot
```

## 视图与交互

- 全局时间：今日 / 本月 / 本季 / 本年
- 作物：全部 / 西湖龙井 / 临安山核桃 / 建德草莓 / 千岛湖有机鱼
- 区县：全市 + 13 个区县；地图点击、V2 表格/排行点击、V3 预警行点击、V4 区县筛选
- V1 状态矩阵：4 视图 × 4 时间 × 5 作物 × 14 区县 = 1120 个组合（单文件约 9.7MB）
- F-3 固定近 12 个月；F-4 固定当日；F-5 固定未来 7 天
- F-6 作物维度不生效（数据不随作物变化，概览文案标注“不含作物”）
- 顶部右侧“总览/农机/气象/项目”同屏切换，全局筛选状态保留
- 表头排序、地图/表格/排行下钻、状态深链均由渲染器运行时接管

## 面板映射

| 面板 | V1 实现 |
|---|---|
| F-1 产值产量 | 5 个 KPI + 杭州 13 区县自定义 GeoJSON 地图（点击区县下钻） |
| F-2 作物明细 | 未选作物时显示全市汇总（7 项指标 + 4 个旗舰品牌）；选中作物后切单品明细，品牌表含“价格风险”列 |
| F-3 产量价格 | 双轴组合图 + 12 月均值 markLine + 价格异常 markPoint + 独立“同比”指标块 |
| F-4 农机作业 | 完成率环仪表 + 5 项指标 + 区县农机明细/Top4 |
| F-5 气象预警 | 区县 × 未来 7 天风险热力矩阵 + 7 行预警条目 |
| F-6 项目督办 | “督办概览”面板 + 主管部门到位率/项目数组合图 + 按差值升序的滞后项目表 |

主视图已支持同屏 V2/V3/V4 切换；独立 HTML 保留用于单视图投屏/截图。

## BFF 接口

`server/bff.mjs` 暴露：

- `GET /api/screen/filters/options`
- `GET /api/screen/overview/kpi`
- `GET /api/screen/overview/region-map`
- `GET /api/screen/crop/detail`
- `GET /api/screen/crop/brands`
- `GET /api/screen/trend/yield-price`
- `GET /api/screen/machinery/daily`
- `GET /api/screen/machinery/ranking`
- `GET /api/screen/weather/warnings`
- `GET /api/screen/projects/overview`
- `GET /api/screen/projects/fund-by-dept`
- `GET /api/screen/projects/delay-list`
- `GET /api/dashboard/snapshot`

查询参数为 `timeRange` / `crop` / `region`，默认 `本月` / `全部` / `全市`。目前 BFF 读取 `data.json` 模拟数据；真实上线时替换 `readDatasets()` 即可。

## 数据说明

- `data.json` 是模拟数据，由 `generate-data.mjs` 生成；`screen.json` 只写 `bind` 路径。
- 杭州区县 GeoJSON 位于 `../assets/geo/hangzhou.json`，来源与合规提示见 `../THIRD_PARTY_NOTICES.md`。
- 数据更新锚点：2026-12-08 11:20；页脚和 HUD 已标注“模拟数据”。

## 剩余偏差

1. **空数据/缺失月份**：F-1 `--`、F-3 不足 12 月断点、F-5 “未来七天无风险”安全态、F-6 “无滞后项目”正向态仍未做。
2. **轮询与失败保留**：F-4 5 分钟轮询、300ms 防抖、requestId 竞态、失败保留 last-good 尚未在页面侧实现；BFF/live 网关已具备服务端重建能力。
3. **构建内存**：1120 状态需要 `NODE_OPTIONS=--max-old-space-size=8192`，默认 4GB 会 OOM；后续应改为客户端布局切换或分视图增量构建。
4. **F-6 作物控件未置灰**：数据不随作物变化，但顶部作物 tab 仍可点；需要控件 disabled 能力。
5. **真实业务接口**：BFF 仍是模拟数据读取，未对接真实 12 个上游接口的鉴权、超时、重试、缓存。
