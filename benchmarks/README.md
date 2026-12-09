# Screen-Gen 100 需求验证台账

记录每次「需求原文 → 生成大屏 → 自动评分」的完整证据，用来观察 skill 的稳定性、退化点和优化收益。

统一页面：`benchmarks/index.html`。需求由用户提供，不要自行编造需求入账。交互产物预览建议用 HTTP 打开：

```bash
node scripts/bench.mjs serve --open     # http://127.0.0.1:8080/
```

`file://` 下部分浏览器会拦截 local iframe，此时弹窗「成片」页签可切「静态截图」；HTTP 预览没有这个限制。

## 目录

```text
benchmarks/
├── bench.json                 需求清单 + 汇总（唯一索引）
├── index.html                 统一验证页（由 bench build 生成）
├── projects/<id>/
│   ├── requirement.md         原始需求（入账时复制/写入）
│   ├── meta.json              时间、token、模型、commit、渲染耗时
│   ├── screen.json            screen-gen 输入
│   ├── dist/                  生成产物快照（本地保留，不入库）
│   ├── screenshot.png         全尺寸截图（评分探针用，本地保留）
│   ├── thumb.png              640px 缩略图（页面用）
│   └── score/
│       ├── result.json        screen-score 兼容结果
│       ├── evidence.json      机器采证
│       ├── gate.json          自动评分回执
│       └── report.md          可读评分报告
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

# 4. 入账：复制 spec/dist、自动截图、统计 token、跑评分、重建页面
node scripts/bench.mjs finish --id R001 \
  --spec benchmarks/projects/r001/screen.json --dist /tmp/r001-dist \
  --render-ms 1200

# 5. 单独重跑评分 / 重建页面
node scripts/bench.mjs score --id R001
node scripts/bench.mjs tag --id R001 --patterns H2,L1,K1,S9   # 模式标签
node scripts/bench.mjs seal --id R001     # 固化产物哈希 + skill 版本/提交
node scripts/bench.mjs verify --id R001   # 复核快照未被改动
node scripts/bench.mjs build
```

也可以一次看状态：

```bash
node scripts/bench.mjs list
```

## 时间与 token 怎么来

- **耗时**：`bench start` 记录 `startedAt`，`bench finish` 记录 `finishedAt`，差值即任务墙钟时间（包含需求理解、写 spec、渲染、修复）。
- **token**：`bench start` 记录当前 Claude Code 会话 JSONL 的路径与字节偏移；`finish` 读取偏移之后新增的 assistant 消息，按 `message.id` 去重后汇总 `input / output / cache_read / cache_creation`。
- 会话被 compact 或换文件时，会回退到最新会话并按 `startedAt` 过滤。
- 需要手动覆盖时：`--tokens-total 12345`。
- 渲染耗时单独记录：`--render-ms`（取 screen-gen `--timing --json` 的 `timings.totalMs`）。

## 评分

`bench finish` / `bench score` 自动调用本机 `screen-score`：

1. `scripts/score-result.mjs` 把 screen.json 转成 screen-score 兼容结果；
2. `extract_evidence.py` 机器采证；
3. `generation_gate.py` + 截图探针给出 provisional 总分、grade、decision、阻断码、修复建议；
4. 写入 `score/gate.json` 与 `score/report.md`。

要求 python 带 numpy/Pillow（本机 `python3.10`）。可用 `BENCH_PYTHON=...` 覆盖，`SCREEN_SCORE_DIR=...` 指定 skill 目录。

## 页面

`bench build` 生成单文件 `benchmarks/index.html`：

- 完成度、平均分、可用率、平均耗时/token、阻断数
- 评分趋势条
- 搜索 / 状态 / 90+ / 阻断 / 行业 / 模式筛选
- 模式效果：按 H/L/K/S 聚合平均分、耗时、token
- 列表用卡片网格展示：缩略图、标题、行业/模式标签、分数；所有细节都在弹窗里
- 点击记录打开全屏弹窗，页签切换「需求原文 / 成片 / 评分 / 文件」；成片只显示截图，点击截图在新窗口打开真实产物；spec、评分报告、gate、meta 在弹窗内预览
- 深链 `benchmarks/index.html#R001` 直接打开该条弹窗

## 约定

- 目标是 100 条需求；`bench.json` 的 `target` 控制进度分母。
- 样例条目在 `summary.sample=true` 时标记为「样例」，不计入平均值。
- 案例目录、产物和生成页面只保留在本地，**不提交 git**；`benchmarks/README.md` 与 `scripts/bench*.mjs` 工具代码正常入库。
- 本地仍保留生成当时的快照：`meta.artifacts` 记录 dist/index.html、截图、spec、评分等文件的字节数与 sha256，`meta.skill` 记录 skill 版本/DSL/提交；`bench verify` 复核未被改动。
- 只预览、不参与评分的文件可后续外置存储；当前优先保证「生成当时的产物」可追溯。
- 页面不联网、不依赖构建工具。
