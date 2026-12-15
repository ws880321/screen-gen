# Screen-Gen 100 需求验证台账

记录每次「需求原文 → 生成大屏 → 自动评分」的完整证据，用来观察 skill 的稳定性、退化点和优化收益。

统一页面：`benchmarks/index.html`。需求由用户提供，不要自行编造需求入账。交互产物预览建议用 HTTP 打开：

```bash
node scripts/bench.mjs serve --open     # http://127.0.0.1:8080/
```

弹窗「成片」页签只放截图，点击截图在新窗口打开真实产物；HTTP 预览用于本地分享。

## 目录

```text
benchmarks/
├── bench.json                 需求清单 + 汇总（唯一索引）
├── index.html                 统一验证页（由 bench build 生成）
├── projects/<id>/
│   ├── requirement.md         原始需求（入账时复制/写入）
│   ├── meta.json              时间、token/costUsd、attempts/repair、模型、commit、渲染耗时
│   ├── probe.json             轻量视觉探针结果（v7）
│   ├── screenshot-p1.png...   多页案例逐页截图（finish --pages）
│   ├── pageScreenshots        逐页覆盖元数据
│   ├── screen.json            screen-gen 输入
│   ├── dist/                  生成产物快照（本地保留，不入库）
│   ├── screenshot.png         全尺寸截图（评分探针用，本地保留）
│   ├── thumb.png              640px 缩略图（页面用）
│   ├── score/                 screen-score
│   │   ├── result.json        兼容结果
│   │   ├── evidence.json      机器采证
│   │   ├── gate.json          自动评分回执
│   │   └── report.md          可读评分报告
│   └── score-anov/            anov-screen-evaluator
│       ├── profile.json       Agent 十维评分（可选；没有则用规则化基线）
│       ├── evaluation-report.json / .html
│       ├── requirement-checklist.json
│       ├── issues.json
│       ├── summary.json
│       └── evidence/          截图、静态检查、数据剖析、原始采证报告
└── README.md
```

原始材料、产物、评分、耗时/token 都在同一个项目目录里；`bench.json` 只存索引与汇总。

## 每次生成的标准流程

```bash
# 1. 登记需求（首次）
node scripts/bench.mjs add --id R001 --title "园区能源流向" \
  --industry 能源 --tags 能源,流向 --requirement prd.md

# 2. 开始计时（同时记录当前会话文件与偏移）
node scripts/bench.mjs start --id R001 --model deepseek-flash

# 3. 用 screen-gen 生成并渲染
node bin/screen-gen.mjs render benchmarks/projects/r001/screen.json --out /tmp/r001-dist --timing --json

# 4. 入账：复制 spec/dist、自动截图、统计 token、跑双评分、重建页面
node scripts/bench.mjs finish --id R001 \
  --spec benchmarks/projects/r001/screen.json --dist /tmp/r001-dist \
  --render-ms 1200 [--data data.json]

# 5. 单独重跑评分 / 重建页面
node scripts/bench.mjs score --id R001
node scripts/bench.mjs revise --id R001 --spec v2/screen.json --dist v2/dist   # 二次修改：保留 v1，导入 v2 并对比
node scripts/bench.mjs tag --id R001 --patterns H2,L1,K1,S9   # 模式标签
node scripts/bench.mjs seal --id R001     # 固化产物哈希 + skill 版本/提交
node scripts/bench.mjs verify --id R001   # 复核快照未被改动
node scripts/bench.mjs build
```

也可以一次看状态：

```bash
node scripts/bench.mjs list
```

## 二次修改（revise）

`bench revise` 用于补齐「修改迭代」维度：先把当前 `screen.json` / 截图 / 评分快照到 `projects/<id>/revision/`（v1），再像 `finish` 一样导入 v2、重新评分，最后写 `revision/revision.json`（before/after/delta）和 `meta.revision`。有真实二次修改后，Anov 的「修改迭代」维度和 screen-score 的 `scores.json` 才应写实际分数，而不是继续封顶 60。

```bash
node scripts/bench.mjs revise --id R001 --spec v2/screen.json --dist v2/dist --screenshot v2.png
```

## 时间与 token 怎么来

- **耗时**：`bench start` 记录 `startedAt`，`bench finish` 记录 `finishedAt`，差值即任务墙钟时间（包含需求理解、写 spec、渲染、修复）。
- **token**：`bench start` 记录当前 Claude Code 会话 JSONL 的路径与字节偏移；`finish` 读取偏移之后新增的 assistant 消息，按 `message.id` 去重后汇总 `input / output / cache_read / cache_creation`。
- 会话被 compact 或换文件时，会回退到最新会话并按 `startedAt` 过滤。
- 需要手动覆盖时：`--tokens-total 12345`。
- 渲染耗时单独记录：`--render-ms`（取 screen-gen `--timing --json` 的 `timings.totalMs`）。

## 评分（双评分）

`bench finish` / `bench score` 同时跑两套评分，各自保留完整输出：

### 1. screen-score（`score/`）

1. `scripts/score-result.mjs` 把 screen.json 转成 screen-score 兼容结果（会自动带项目内 `data.json`，避免 bind 数据被当成运行错误）；
2. 如果项目里有 `design.md`，用 `plan --design-doc` 的同一套解析从「FR 表 + 组件绑定表」生成 `requirements-map.json`，再跑 R1 覆盖检查，把 `--coverage` 交给门禁；否则退回原始 `requirement.md`；
3. `extract_evidence.py` 机器采证；
4. 若存在 `score/scores.json`（Agent/人工十维定分），`generation_gate.py --scores` 按 `final` 计分；没有则只能按机器扣分码给 `provisional` 分——此时 8 个维度从 100 起扣，只有「修改迭代≤60、质量验证≤70」两个封顶，**无机器问题时任何大屏都会得到 97.3 的天花板分**；
5. 写入 `score/gate.json` 与 `score/report.md`。`scores.json` 由 Agent 依据需求、源码、数据与截图填写，`caps` 用于没有证据的维度。

### 2. anov-screen-evaluator（`score-anov/`）

1. 复用项目截图，调用本机 `~/.claude/skills/anov-screen-evaluator/scripts/evaluate.py` 采集静态检查、数据剖析、运行/视觉状态；
2. 有 `score-anov/profile.json` 时，用 Agent 给出的十维原始分（0–5）折算；没有时用规则化基线，并在报告里标记 `score_mode:"heuristic"`；
3. 修改迭代维度没有前后版本时一律 `not_assessed`，不计入分母，报告披露评估覆盖率；
4. 写入 `evaluation-report.json/.html`、`requirement-checklist.json`、`issues.json`、`summary.json` 与 `evidence/`。

数据源优先 `--data`，其次项目内 `data.json`，最后退回 `screen.json`（内联 datasets）。要求 python 带 numpy/Pillow（本机 `python3.10`）。可用 `BENCH_PYTHON=...` 覆盖，`SCREEN_SCORE_DIR=...` / `ANOV_EVAL_DIR=...` 指定 skill 目录。

## 页面

`bench build` 生成单文件 `benchmarks/index.html`：

- 完成度、screen-score / Anov 双均分、可用率、平均耗时/token
- 评分趋势条
- 搜索 / 状态 / 90+ / 阻断 / 行业 / 模式筛选
- 模式效果：按 H/L/K/S 聚合平均分、耗时、token
- 列表用卡片网格展示：缩略图、标题、行业/模式标签、双评分；所有细节都在弹窗里
- 点击记录打开全屏弹窗，页签切换「需求原文 / 成片 / 评分 / 文件」；评分页并排展示 screen-score 与 Anov 十维，成片只显示截图，点击截图在新窗口打开真实产物；spec、两套评分报告、gate、meta 在弹窗内预览
- 深链 `benchmarks/index.html#R001` 直接打开该条弹窗

## 约定

- 目标是 100 条需求；`bench.json` 的 `target` 控制进度分母。
- 样例条目在 `summary.sample=true` 时标记为「样例」，不计入平均值。
- 案例目录、产物和生成页面只保留在本地，**不提交 git**；`benchmarks/README.md` 与 `scripts/bench*.mjs` 工具代码正常入库。
- 本地仍保留生成当时的快照：`meta.artifacts` 记录 dist/index.html、截图、spec、评分等文件的字节数与 sha256，`meta.skill` 记录 skill 版本/DSL/提交；`bench verify` 复核未被改动。
- 只预览、不参与评分的文件可后续外置存储；当前优先保证「生成当时的产物」可追溯。
- 页面不联网、不依赖构建工具。
