# 2026-12-08 待办：Contract 收口 + 实时接口数据

状态：**待办（2026-12-07 记录）**
当前分支：`feat/visual-v2-canvas-profiles`
已完成并推送：V2、原生 2K/4K、layout profile、rowDrill、dataStatus、brief 契约编译与四类门禁。

## A. Contract 模式收口（优先）

- [ ] 用 `briefs/operations.example.json` 的模式，为集团驾驶舱生成正式 `brief.json`
- [ ] 人工确认：KPI 原名/顺序、槽位、状态标题、数据口径、来源延迟
- [ ] `screen-gen brief` 生成 `screen.json` + `requirements.json`，与现有手写版 diff
- [ ] 删除手写 `screen.json`，改由 brief 编译；CI 加 `brief → screen.json` 字节一致检查
- [ ] 补 `brief` 的 `custom/guided` 示例（32:9、stage）
- [ ] 把 screen-score `coverage_check.py` 的新检查类型写进 skill 文档
- [ ] 用同一 brief 让两个 agent/两次生成跑 diff，确认 screen.json 一致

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
