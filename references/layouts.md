# 布局配方

先选一个配方，再往里填组件。所有配方都基于 1872×938 的内容区，`gap` 默认 14。

## 目录

1. [运维指挥中心](#1-运维指挥中心operations-center)
2. [经营总览](#2-经营总览executive-overview)
3. [地图中心](#3-地图中心map-centric)
4. [三栏监控墙](#4-三栏监控墙three-column)
5. [纯图表矩阵](#5-纯图表矩阵chart-matrix)
6. [产线 / 设备监控](#6-产线--设备监控production-line)

---

## 1. 运维指挥中心（operations-center）

适合：告警中心、应急指挥、IT 运维。

- 顶部：4 个 KPI（高度约 180）
- 中部：左列表 + 中地图 + 右两图（高度约 380）
- 底部：状态墙 + 排行 + 柱图 + 时间轴（高度约 260）

```json
{
  "type": "col",
  "gap": 14,
  "children": [
    {
      "type": "row",
      "weight": 0.7,
      "children": [
        { "type": "kpi", "id": "kpi-1", "weight": 1 },
        { "type": "kpi", "id": "kpi-2", "weight": 1 },
        { "type": "kpi", "id": "kpi-3", "weight": 1 },
        { "type": "kpi", "id": "kpi-4", "weight": 1 }
      ]
    },
    {
      "type": "row",
      "weight": 1.6,
      "children": [
        { "type": "list", "id": "alert-list", "weight": 1.1 },
        { "type": "map", "id": "map-region", "weight": 1.5 },
        {
          "type": "col",
          "weight": 0.95,
          "children": [
            { "type": "chart", "id": "chart-pie", "kind": "donut", "weight": 1 },
            { "type": "progress", "id": "progress-1", "weight": 1.1 }
          ]
        }
      ]
    },
    {
      "type": "row",
      "weight": 1,
      "children": [
        { "type": "status", "id": "status-1", "weight": 1.3, "columns": 3 },
        { "type": "rank", "id": "rank-1", "weight": 1 },
        { "type": "chart", "id": "chart-bar", "kind": "bar", "weight": 1 },
        { "type": "timeline", "id": "timeline-1", "weight": 1 }
      ]
    }
  ]
}
```

## 2. 经营总览（executive-overview）

适合：销售、运营、财务、政务汇报。

- 顶部 4 KPI
- 中部两张主图（趋势 + 结构），权重 1.4 : 1
- 底部表格 + 排行

```json
{
  "type": "col",
  "children": [
    { "type": "row", "weight": 0.72, "children": [
      { "type": "kpi", "id": "kpi-1" }, { "type": "kpi", "id": "kpi-2" },
      { "type": "kpi", "id": "kpi-3" }, { "type": "kpi", "id": "kpi-4" }
    ] },
    { "type": "row", "weight": 1.65, "children": [
      { "type": "chart", "id": "chart-trend", "kind": "area", "weight": 1.45 },
      { "type": "chart", "id": "chart-structure", "kind": "donut", "weight": 1 }
    ] },
    { "type": "row", "weight": 1, "children": [
      { "type": "table", "id": "table-1", "weight": 1.6 },
      { "type": "rank", "id": "rank-1", "weight": 0.9 }
    ] }
  ]
}
```

## 3. 地图中心（map-centric）

适合：区域分布、物流、城市运行、渠道分析。

- 中间地图占约 55% 宽度，左右各一列
- 左列：2 个 KPI + 排行
- 右列：环形图 + 进度
- 地图必须给足高度（≥ 380）

```json
{
  "type": "row",
  "children": [
    { "type": "col", "weight": 0.8, "children": [
      { "type": "kpi", "id": "kpi-1", "weight": 1 },
      { "type": "kpi", "id": "kpi-2", "weight": 1 },
      { "type": "rank", "id": "rank-1", "weight": 1.4 }
    ] },
    { "type": "map", "id": "map-1", "weight": 1.7 },
    { "type": "col", "weight": 0.85, "children": [
      { "type": "chart", "id": "chart-pie", "kind": "donut", "weight": 1.1 },
      { "type": "progress", "id": "progress-1", "weight": 1 },
      { "type": "list", "id": "list-1", "weight": 1.1 }
    ] }
  ]
}
```

## 4. 三栏监控墙（three-column）

适合：需要同时看多个系统的值班大屏。

- 左：告警列表 + 趋势
- 中：地图 + KPI 条
- 右：状态墙 + 排行 + 仪表

```json
{
  "type": "row",
  "children": [
    { "type": "col", "weight": 1, "children": [
      { "type": "list", "id": "list-1", "weight": 1.2 },
      { "type": "chart", "id": "chart-trend", "kind": "line", "weight": 1 }
    ] },
    { "type": "col", "weight": 1.5, "children": [
      { "type": "row", "weight": 0.5, "children": [
        { "type": "kpi", "id": "kpi-1" }, { "type": "kpi", "id": "kpi-2" },
        { "type": "kpi", "id": "kpi-3" }
      ] },
      { "type": "map", "id": "map-1", "weight": 1.6 }
    ] },
    { "type": "col", "weight": 1, "children": [
      { "type": "status", "id": "status-1", "weight": 1.1, "columns": 2 },
      { "type": "rank", "id": "rank-1", "weight": 1 },
      { "type": "chart", "id": "chart-gauge", "kind": "gauge", "weight": 0.8 }
    ] }
  ]
}
```

## 5. 纯图表矩阵（chart-matrix）

适合：数据分析、经营监控，不需要地图。

- 顶部 4 KPI
- 下面 2×3 六个图表，等宽等高；或 3×2

```json
{
  "type": "col",
  "children": [
    { "type": "row", "weight": 0.7, "children": [
      { "type": "kpi", "id": "kpi-1" }, { "type": "kpi", "id": "kpi-2" },
      { "type": "kpi", "id": "kpi-3" }, { "type": "kpi", "id": "kpi-4" }
    ] },
    { "type": "row", "weight": 1, "children": [
      { "type": "chart", "id": "c1", "kind": "line" },
      { "type": "chart", "id": "c2", "kind": "bar" },
      { "type": "chart", "id": "c3", "kind": "donut" }
    ] },
    { "type": "row", "weight": 1, "children": [
      { "type": "chart", "id": "c4", "kind": "stackedBar" },
      { "type": "chart", "id": "c5", "kind": "radar" },
      { "type": "chart", "id": "c6", "kind": "horizontalBar" }
    ] }
  ]
}
```

> 六个图表要换着来：趋势、结构、对比、分布、进度、排行。不要六个柱状图。

## 6. 产线 / 设备监控（production-line）

适合：制造、能源、设备、IoT。

- 顶部 4 KPI
- 中部：堆叠柱（产量）+ 雷达（质量）+ 仪表/漏斗
- 底部：明细表 + TOP5 + 状态墙

```json
{
  "type": "col",
  "children": [
    { "type": "row", "weight": 0.7, "children": [
      { "type": "kpi", "id": "kpi-1" }, { "type": "kpi", "id": "kpi-2" },
      { "type": "kpi", "id": "kpi-3" }, { "type": "kpi", "id": "kpi-4" }
    ] },
    { "type": "row", "weight": 1.7, "children": [
      { "type": "chart", "id": "chart-output", "kind": "stackedBar", "weight": 1.45 },
      { "type": "chart", "id": "chart-quality", "kind": "radar", "weight": 1 },
      { "type": "col", "weight": 0.95, "children": [
        { "type": "chart", "id": "chart-load", "kind": "gauge" },
        { "type": "chart", "id": "chart-pass", "kind": "funnel" }
      ] }
    ] },
    { "type": "row", "weight": 1.05, "children": [
      { "type": "table", "id": "table-1", "weight": 1.5 },
      { "type": "chart", "id": "chart-top", "kind": "horizontalBar", "weight": 1.1 },
      { "type": "status", "id": "status-1", "weight": 1, "columns": 3 }
    ] }
  ]
}
```

---

## 选择建议

| 需求信号 | 配方 |
|----------|------|
| 告警、应急、值班 | 1 运维指挥中心 |
| 汇报、经营、政务 | 2 经营总览 |
| 区域、物流、渠道 | 3 地图中心 |
| 多系统并排 | 4 三栏监控墙 |
| 纯数据分析 | 5 纯图表矩阵 |
| 制造、能源、设备 | 6 产线监控 |

## 尺寸红线

| 组件 | 最小建议尺寸 |
|------|--------------|
| KPI | 150 × 120 |
| 普通图表 | 260 × 160 |
| 地图 | 500 × 320 |
| 表格 | 360 × 220 |
| 状态墙 | 280 × 180 |

`check.mjs` 会在实际求解后检查这些尺寸，发现过小会输出警告。**不要忽略尺寸警告**，内容会被截断。
