# 正向视觉评价（v8）

补充「不出错」探针之外的「好不好看」正向信号，重点回答三个问题：

1. **缩略图下主视觉是否还认得出来**（320×180）
2. **同一套 StylePack 家族在不同页面里是否保持一致**
3. **同一需求套不同 StylePack 的盲评排序**（评分不看风格名，只匿名编号）

## 使用方式

```bash
# 单页 / 多页评估：渲染 → 1920×1080 截图 + 320×180 缩略图截图 → 探针 + 正向指标
node scripts/style-eval.mjs --spec examples/flagship-command.json --out report.json --md report.md

# 同需求 StylePack 盲评（自动接管 theme / header.style / fx / decor / motion）
node scripts/style-eval.mjs --spec examples/flagship-command.json --packs all --blind --out blind.json

# 对已有截图目录做评估（不重新截图）
node scripts/style-eval.mjs --shots /path/to/pngs --out eval.json
```

输出 JSON + Markdown：排名、总分、P0、诊断项、主视觉占比、峰值对比、缩略图识别等级、风格家族一致性得分。

## 指标与阈值

### 1. 缩略图主视觉识别度（`thumbnailMetrics`）

先把整屏截图面积平均降采样到 320×180，再切 16px 网格，计算每格亮度标准差作为「内容能量」：

- `centerShare`：中心区域（x 28–72%、y 18–82%）能量 / 全屏能量。目标 **0.40–0.58**，对应「主视觉 + 两侧指标」层次；满屏同权重卡片大约只有 0.25–0.30（面积占比）。
- `centerPeakRatio`：中心最高能量格 / 四周中位能量格；低于 1.45 说明中心没有比边栏更抓眼。
- `globalContrast`：整图亮度标准差，低于 10 视为过灰/无层次。
- 识别判定：`centerShare ≥ 0.27` 且 `centerPeakRatio ≥ 1.45` 且 `globalContrast ≥ 10`。
- 等级：`excellent`（0.40–0.58 且峰值 ≥1.8）/ `good`（≤0.72）/ `ok`（中心主导 >0.72）/ `flat`（不可识别）。

### 2. 风格家族一致性（`styleConsistency`）

取 320×180 缩略图的 5 维特征：平均亮度、对比度、饱和度、冷暖、主视觉占比，归一化后加权相似度（权重 0.24/0.22/0.18/0.16/0.20），对所有样本两两平均：

- 得分 0–100，`≥ 70` 通过；盲评时顺便输出切到不同 StylePack 后的家族差异。

### 3. 盲评（`blindRank`）

- 输入多组 `{ id, stylePack, 整屏截图, 缩略图 }`，按 `seed + id` 哈希分配匿名标签「方案 A/B/C…」，评分只消费像素与探针结果，不读取 stylePack。
- 排名按总分降序；`reveal` 字段记录匿名标签 → 原 id/风格，供揭晓与复盘。
- 总分 = 100 − P0 × 18 − 诊断项 × 4 − 识别度不足 8 − 主视觉占比/峰值不足（4+4）。

### 4. 探针 hero 留白豁免（`SC-WHITESPACE` / `SC-FOCAL`）

- `SC-WHITESPACE`：区域内单元格均值跨度 ≥8 视为渐变/光晕（`hero-glow`），不计入空白缺陷；单块居中空白（与中心区重合 ≥55%）且四周内容细胞 ≥5% 时标记 `hero-whitespace`，不再判定为空白缺陷；多块空白或边缘空白仍照常告警。
- `SC-FOCAL`：中心低方差单元格存在跨尺度亮度跨度 ≥10，或高亮中心明显高于边栏底色（≥30 且跨度 ≥4）时，判定检测到 hero 信号（`suppressedByHero: true`），不报中心偏空；均匀纯色空中心仍会触发。

## 基线记录（2026-12-16，本机无头 Chromium）

- `examples/flagship-command.json`：96 分；`centerShare 0.298`、`centerPeakRatio 6.26`、`good`；P0 0；诊断 `SC-ALIGN`。
- 盲评演示（`flagship-command` × `hologram-command` / `editorial-paper`）：两份均识别为 `good`，匿名方案 B 100 分（editorial-paper）> 方案 A 96 分（hologram-command），家族一致性 77.2/100 通过。
- 合成图测试（`scripts/test.mjs`）：中心主视觉 + 两侧低对比卡 `centerShare 0.608 / 峰值 10.01` 可识别；满屏同权重网格 `centerShare 0.255 / 峰值 1.0` 判为 `flat`。

> 基线数字只用于回归对比（同一浏览器与字体环境）；分数变化需附截图与报告 JSON。
