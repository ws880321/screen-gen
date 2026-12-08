# 2026-12-08 待办：Contract 收口 + 实时接口数据

状态：**进行中（2026-12-07 记录；2026-12-08 已完成 G 的 C 最小闭环）**
当前分支：`feat/visual-v2-canvas-profiles`
已完成并推送：V2、原生 2K/4K、layout profile、rowDrill、dataStatus、brief 契约编译与四类门禁。

## A. Contract 模式收口（优先）

> 2026-12-08 更新：工作区只找到 `大屏skill测试/集团经营分析大屏/screen.json`（旧 demo：DSL `version: 1`、主题 `amber`、无 `dataStatus`）。已以此为底生成 `brief.json` 草案，**待人工确认后**才替换原文件；确认清单见「H」。

- [x] 用 `briefs/operations.example.json` 的模式，为集团驾驶舱生成正式 `brief.json` 草案：`大屏skill测试/集团经营分析大屏/brief.json`（以旧 demo 为底，见「H」）
- [ ] 人工确认：KPI 原名/顺序、槽位、状态标题、数据口径、来源延迟（见「H」待确认清单）
- [x] `screen-gen brief` 生成 `screen.json` + `requirements.json`，与现有手写版 diff：`brief-build/screen.json`、`brief-build/diff.txt`
- [x] 删除手写 `screen.json`，改由 brief 编译；加 `brief → screen.json` 字节一致检查：项目里已替换并新增 `check-brief.sh`（项目无 git/CI，先做本地/提交前脚本；有 CI 后直接接这条命令）
- [x] 补 `brief` 的 `custom/guided` 示例（32:9、stage）：`briefs/custom-ultrawide.example.json`、`briefs/guided-stage.example.json`
- [x] 把 screen-score `coverage_check.py` 的检查类型写进 skill 文档：9 种类型 + 判定写入 `references/brief.md#检查类型与判定`，SKILL/README/quality 同步；`null` 口径/标题、`textExact` 字段选择、`slot` 的 `option.slot` 已与 screen-score 对齐
- [x] 用同一 brief 两次生成跑 diff，确认 screen.json 一致：自测覆盖两次 `compileBrief` 与两次 CLI 生成的 byte-identical
- [x] 交叉验证：三个 `briefs/*.example.json` 编译出的 `screen.json + requirements.json` 交给 screen-score `coverage_check.py --screen`，全部 exit 0（本机 `~/.claude/skills/screen-score`）

## B. 实时接口数据：问题定义

现状：screen-gen 默认产物是**生成时快照**——构建期取数、固化进单文件 HTML，`connect-src 'none'`，打开后不再联网。接口后数据变化，HTML 不会自动更新。

需求：**产物能实时获取接口数据**。需要明确是“浏览器端实时”还是“服务端定时重建”，两者不能混为一谈。

## C. 方案一：同源实时网关（推荐先做）

浏览器不直接调业务接口；本地/同源 server 负责取数、转换、重建、推送。

```text
浏览器 → live server → 业务 API
         ↑ 同源 SSE / 版本轮询
```

- 新增 `screen-gen serve --live` 或 `scripts/live-server.mjs`
- 配置写入 spec：

```json
{
  "live": {
    "mode": "gateway",
    "endpoint": "/api/dashboard/snapshot",
    "intervalMs": 60000,
    "auth": "server",
    "fallback": "last-good"
  }
}
```

- server 定时 `fetch` API → 转成 `datasets` → 调 `render` 重建 → 原子替换 `index.html`
- 浏览器通过 SSE `/live/events` 或轮询 `/live/version` 自动刷新；刷新失败保留 last-good
- 兼容 state/layout profile：所有状态仍由现有构建期矩阵生成
- 安全：token 只在 server 环境变量；HTML 内无密钥；CSP 仍不需要放开业务域
- 优点：复用全部现有渲染能力，改动最小，适合复杂/多状态屏
- 缺点：不是“HTML 自己 fetch”；需要跑服务；首次打开仍是快照

## D. 方案二：客户端 Live 模式（后续）

> 2026-12-08：**v1 已实现**（`scripts/lib/client-live.mjs`）。产物内注入同源轮询运行时，支持 `kpi` / `metrics` / `progress` / `text` / `chart` / `rank` / `status` / `list` / `timeline` / `table`（仅 `scroll:"none"`）；不支持 `state`，端点返回**已解析的组件字段**而不是原始 datasets；`deliver --check` 对 client 模式放行同源 `fetch`。

产物内嵌初始快照 + 运行时数据适配器，联网时更新、断网时回退快照。

- spec 新增：

```json
{
  "live": {
    "mode": "client",
    "endpoint": "/api/dashboard/datasets",
    "pollMs": 60000,
    "auth": "same-origin",
    "fallback": "snapshot"
  }
}
```

- 端点返回**规范化 datasets JSON**，不要在浏览器端重写完整 derive 引擎
- 生成时注入 runtime `live-data.mjs`：
  - fetch + AbortController + 退避重试 + `visibilitychange` 暂停
  - 更新 KPI/表格/状态墙/图表 option；state 切换时按当前状态更新
  - `dataStatus.asOf` / last-success / stale / error 角标
- CSP 从 `connect-src 'none'` 改为 `connect-src 'self'`（仅 live 模式）
- 不内嵌 Token；跨域走同源代理；接口返回数据必须做 XSS/字段白名单校验
- 优点：HTML 真正实时拉数据
- 缺点：需要为每类 widget 写客户端更新逻辑；复杂 state/derive 需要服务端预先算好 datasets；跨域/auth 复杂

## E. 推荐路线

1. **P0** 做同源 live gateway：先解决“每天/每分钟刷新 + 保留 state”的实际需求
2. **P1** 做 client live：只支持简单屏或“服务端返回 datasets”的屏
3. **P2** SSE 增量更新 + ETag + 断线续传 + last-good 持久化

不建议一上来做“浏览器直接调 13 个业务接口”：CORS、鉴权、字段转换、状态矩阵都会变成前端负担。

## F. 实时数据验收

- [ ] 接口正常：60s 内页面数值更新，`asOf` 更新
- [ ] 接口失败：页面保留 last-good，显示 stale/error，不白屏
- [ ] 断网：静态快照可读；恢复后自动续更
- [ ] 鉴权：HTML 内无 token；同源代理可配环境变量
- [ ] 状态切换：切换后仍取对应状态数据，不混用
- [ ] 审计：每次快照保存 `data.json` + `asOf`，可回溯
- [ ] CSP：仅 live 模式放开 `connect-src`，离线模式保持 `none`

## G. 明天先做哪一步

先做 **C 的最小闭环**：

```bash
screen-gen serve screen.json --out dist --live \
  --source api --interval 60 --port 8080
```

只实现：定时取数 → 重建 → 浏览器轮询 version 自动刷新。  
跑通集团驾驶舱后再决定是否投入 D 的客户端运行时。

### 已完成（2026-12-08）

- `scripts/live.mjs`：`serve --live` / `live` 两个入口；`--source <url|file|api>`、`--interval`、`--once`。
  定时取数 → `renderScreen` 重建 → 原子替换 `index.html` / `screen.json`。
- `scripts/lib/static.mjs`：serve 与 live 共用的 MIME / 路径防护。
- 预览页按请求注入轮询脚本并放开 `connect-src 'self'`；落盘产物仍是离线快照。
  `/live/version` 返回 `{ version, ok, error, asOf, ... }`，版本变化才 reload；
  失败保留 last-good，页面右下角显示 stale 角标。
- 数据源契约与 `--data` 同构；可选 `dataStatus` 合并进 spec，缺 `asOf` 用抓取时间。
  每次成功快照写 `<out>/live/snapshot.json`；token 只读 `SCREEN_LIVE_TOKEN`。
- schema 增加顶层 `live`（gateway/client、endpoint、intervalMs、pollMs、auth、fallback），
  validate 增加未知字段/枚举检查；client 模式在渲染时告警、`live` 命令直接拒绝。
- 自测新增 10 条（schema/配置解析、payload 合并、CSP/注入、CLI `--once`、last-good 不覆盖、HTTP 取数/token、网关刷新与失败回退）。

### 下一步（P1，未开始）

- 集团驾驶舱接正式接口跑一轮（真实 token、真实 asOf）。
- SSE `/live/events` + ETag / 断线续传（P2）。
- D：`live.mode: "client"` 产物内轮询（只做服务端返回 datasets 的简单屏）。

## H. 集团驾驶舱 brief 草案（2026-12-08）

目标目录：`~/workspace/大屏skill测试/集团经营分析大屏/`（旧 demo，DSL `version:1`，主题 `amber`）。

产物：

- `brief.json`：`template:"review"` 四段式，`dataStatus` 草案，`datasets` 内联 10 组
- `screen.json`（项目根）：已由 brief 编译并替换手写版；旧版备份在 `brief-build/screen.handwritten.json`
- `requirements.json`（项目根）：自动生成 20 条门禁
- `check-brief.sh`：`brief → screen.json / requirements.json` 字节一致检查（项目无 git/CI，先做本地/提交前脚本）
- `brief-build/diff.txt`：与手写 `screen.json` 的结构化 diff
- `brief-build/dist/index.html`：编译产物渲染（1221 KB）
- `dist/`：已用新渲染器重出为单文件；旧 platform-kit 构建备份在 `dist.legacy/`

槽位映射（按 PRD 的 Z-KPI → Z-HERO → Z-OPS → Z-BOT）：

| 槽位 | 组件 |
|---|---|
| `kpi` | 累计营收 / 净利润 / 新签订单 / 回款率 / 毛利率 |
| `hero` | 月度营收与毛利率（combo 整行） |
| `ops` | 子公司营收 Top6 / 区域公司状态 / 重点订单 / 业务构成 |
| `bottom` | 年度目标 / 经营节点 / 提示事项 / 区域营收 |

验证：

- 自动门禁：**20/20 完全覆盖，通过**（4 个槽位 + 14 个标题原文 + `A-scope` 轴值 + `SRC` 口径）
- 手写 `docs/quality/requirements-map.json`（13 条 must）：**13/13 完全覆盖，通过**
- screen-score `coverage_check.py --screen`：自动门禁与手写清单均为 **exit 0**
- 与手写版 diff：新增 `datasets` / `dataStatus` / `slot` / `weight` / `gap`；`chart-mix` 从主图行移到 `ops` 行（对齐 PRD）；`theme` 由 `amber` 规范化为 `industrial-energy`；`version` 由 `1` 改为 `"1.0"`

已确认（2026-12-08）：

- [x] `chart-mix` 放 `ops` 第四栏（PRD 写法）
- [x] 主题用规范名 `industrial-energy`
- [x] 用编译结果替换手写 `screen.json`；加字节一致检查；两份需求清单都留，CI/提交前用自动生成的 20 条
- [x] 自动门禁与手写清单在替换后的 `screen.json` 上复跑，仍为 20/20 与 13/13

仍待确认 / 后续：

- [ ] `dataStatus.asOf = 2026-11-30`、`versionLabel = 11 月月报`、`sources = 经营数据（模拟）/ 月报` 是否改为真实口径
- [ ] `brief.json` 尚未纳入版本库（目标目录不是 git 仓库）；接入 CI 后把 `check-brief.sh` 挂到流水线

## I. 同日代码评审修复

- state 覆盖支持 `dataStatus`（补 `OVERRIDE_KEYS` 与形状校验）；运行时 summary 带上 dataStatus，状态屏的口径胶囊不再被隐藏。
- `check` / `verify` / 需求门禁先应用 `stage.profile`，与 `render` 看到同一棵布局树。
- 非状态 Vue 产物按 design 尺寸缩放、按 `stage.scale` 放大图表像素比。
- `brief`：`template:"custom"` 可达；模板不消费的槽位、custom 下的 `slots` 直接报错。
- state 标题插值覆盖 `stage.base/overlay` 与 `orbit.center/ring`。
- 表格走马灯副本去掉 `tabindex` / `role`（保留点击数据），消除 aria-hidden 内的重复焦点。
- visual-check 遮罩按截图宽度等比缩放，2K/4K 不再误报时钟差异。
- 页脚左栏 `flex:1`，dataStatus 胶囊不再把左侧文案挤向中间。
- live：gateway 只支持 `fallback:"last-good"`；`auth:"none"` / `"same-origin"` 不附带服务端 token。
- `fixtures/golden.json` 已按新产物更新；自测 330 通过。

## J. 当日追加功能（2026-12-08）

- live：内容哈希去抖——重建产物与上次一致时不升版本、不重写文件，浏览器不再每个间隔整页刷新。
- live：新增 `SCREEN_LIVE_HEADERS`（服务端 JSON 请求头，附加/覆盖）；`auth:"none"` 时不带任何鉴权头。
- brief：写盘前跑完整 `validateSpec`，编译结果有 error 时退出 1、不落盘；`--check` 同样先校验。
- live：新增 SSE `/live/events` 版本推送与 `/live/version` ETag/304；注入脚本优先 `EventSource`，低频轮询兜底（同时负责不可达角标）。
- live：`--history <n>`（默认 20）保留最近 N 份变化快照到 `live/history/`；运行中修改 spec 自动重建，无需重启。
- live：`--brief` 直接以 `brief.json` 为输入，每次取数前重新编译契约；改 brief 自动重建。
- client live v1：`live.mode:"client"` 产物内同源轮询，支持 kpi/metrics/progress/text/chart/rank/status/list/timeline/table(scroll:none)，不支持 state；CSP 改 `connect-src 'self'`，`deliver --check` 放行同源 fetch；页面隐藏暂停轮询、单次 10s 超时。
- brief：透传 `live` / `titleStyle` / `density` / `decor` / `fx` / `themePanel`，brief 里可直接启用 client live。
- live：`--source` 可重复，多源并发合并（datasets 深合并 / records 拼接 / 组件补丁按 id），任一源失败整轮保留 last-good。
- live：上游 ETag → `If-None-Match` / 304 复用缓存 payload；数据未变时沿用上次 `asOf`，避免抓取时间戳导致无谓重刷。
- 自测 346 通过。

## K. 第二轮代码评审修复（2026-12-08）

- client live：`updateStatus` 重名导致 status 组件从不更新 → 数据口径更新器改名 `updateDataStatus`。
- live：`/live/version`、快照与日志里的源地址脱敏（URL 去掉 query/hash/userinfo），错误信息也替换完整 URL。
- client live / gateway：304 恢复时清除 stale 角标。
- `/live/version` ETag 改用稳定字段（version/ok/error/asOf），不再被 `lastGoodAt` 打穿。
- visual-check：遮罩按截图高度 / 1080 缩放，并支持 `--mask-scale`。
- client live：`metrics` 更新时同步 `--metric-columns`；payload 可带 `columns`。
- `live --once` 不再监听端口，适合禁止 listen 的 cron 沙箱。
- `screen.schema.json` 的 live.mode 描述、`brief.schema.json`（review / id / 视觉字段 / live）同步。
- `CLAUDE.md` 明确 client live 是同源 fetch 的唯一例外。
- 自测 347 通过。
