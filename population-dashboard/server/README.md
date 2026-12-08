# 人口大屏 BFF / 聚合服务

零依赖 Node BFF，实现 PRD 的 8 个取数接口，并输出 screen-gen live gateway 可直接消费的 `/api/dashboard/snapshot`。

## 运行

```bash
# 1. 启动 BFF
node server/bff.mjs --port 9000

# 2. 用 BFF 快照跑同源实时网关
node ../bin/screen-gen.mjs serve screen.json \
  --out dist --live --source api --interval 300 --port 8080
```

`screen.json.live.endpoint` 已指向 `http://127.0.0.1:9000/api/dashboard/snapshot`；`--source api` 会读取该值。浏览器打开 `http://127.0.0.1:8080/`，网关每 5 分钟重建，失败保留 last-good。

## 接口

| Path | 说明 |
|---|---|
| `/api/population/indicators` | 5 个核心指标 |
| `/api/population/trend` | 近十年序列 + 拐点汇总 |
| `/api/population/map` | 分省数据（`year`、`metric`） |
| `/api/population/age-structure` | 三段年龄结构 |
| `/api/population/annual-metrics` | 逐年明细 |
| `/api/population/years` | 年份可用性 |
| `/api/population/turning-points` | 峰值/首次转负 |
| `/api/population/map/ranking` | 分省 Top 5 |
| `/api/population/regions` | 全国 + 31 省清单 |
| `/api/population/metric-definitions` | 口径说明 |
| `/api/population/refresh-status` | 最近刷新记录 |
| `/api/dashboard/snapshot` | 聚合后的 `datasets` 快照 |

## 接真实接口

把 `readDatasets()` 换成对 8 个业务接口的 `fetch` + 字段映射；快照结构保持 `{ datasets: { indicators, trend, age, summary, annual, mapByMetric } }`，其余部分不用改。
