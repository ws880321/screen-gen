#!/usr/bin/env node
/**
 * 同源实时网关（P0，方案一）。
 *
 * 浏览器不直接调业务接口：网关定时取数 → 重建 HTML → 原子替换，
 * 页面通过 SSE /live/events（或轮询 /live/version）感知版本变化并刷新。
 * 接口失败保留 last-good。
 *
 * 用法：
 *   screen-gen serve <screen.json> --out dist --live \
 *     [--source <url|file|api>] [--interval 60] [--port 8080]
 *
 * 也可直接：node scripts/live.mjs <screen.json> --out dist ...
 *
 * 约定：
 * - 数据源返回 JSON 对象，字段与 --data 相同（datasets / records / 组件 id 补丁）；
 *   可选 dataStatus 会合并进 spec 并显示为页脚口径胶囊。
 * - token 只从环境变量 SCREEN_LIVE_TOKEN 读取，永不写进产物。
 * - 落盘产物仍是离线快照，connect-src 'none'；只有网关返回的预览页放开为 'self'。
 * - 每次成功快照写到 <out>/live/snapshot.json（含 data 与 asOf），可回溯。
 */

import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { compileBrief } from './brief.mjs'
import { renderScreen } from './render.mjs'
import { resolveRequest, sendFile, sendJson } from './lib/static.mjs'
import { validateSpec } from './lib/validate.mjs'

const DEFAULT_INTERVAL_MS = 60_000
const DEFAULT_POLL_MS = 2_000
const DEFAULT_TIMEOUT_MS = 15_000

function usage() {
  console.log(`screen-gen live — 同源实时网关（定时取数 + 重建 + 自动刷新）

用法:
  screen-gen serve <screen.json> --out dist --live [选项]
  screen-gen live <screen.json> [选项]

选项:
  --out <dir>         输出目录（默认 ./dist）
  --source <value>    数据源：http(s) URL / 本地 JSON 文件 / api（读 spec.live.endpoint）；
                      可重复，多个源并发拉取后合并（datasets 深合并、records 拼接）
  --interval <秒>     取数重建间隔（默认 spec.live.intervalMs 或 60）
  --port <n>          监听端口（默认 8080，0 表示随机）
  --host <addr>       监听地址（默认 127.0.0.1）
  --timeout <秒>      单次取数超时（默认 15）
  --history <n>       保留最近 N 份内容变化的快照（默认 20，0 关闭）
  --brief             <screen.json> 位置传的是 brief.json：每次取数前先编译契约
  --data <file>       初始/回退数据（同 render --data）
  --no-demo           不补演示数据
  --require-data      缺数据直接报错
  --force             忽略校验错误强行渲染
  --once              只取数重建一次后退出（适合 cron）
  -h, --help          显示帮助

环境变量:
  SCREEN_LIVE_TOKEN   以 Bearer 方式附加到服务端请求的 Authorization 头
  SCREEN_LIVE_HEADERS 附加/覆盖请求头的 JSON 对象，如 {"X-Api-Key":"..."}
                      仅在 auth:"server" 时生效；值不会写进产物
`)
}

export function parseLiveArgs(argv) {
  const opts = {
    input: null,
    outDir: 'dist',
    sources: [],
    interval: null,
    port: 8080,
    host: '127.0.0.1',
    timeout: DEFAULT_TIMEOUT_MS / 1000,
    history: 20,
    brief: false,
    dataFile: null,
    demo: true,
    requireData: false,
    force: false,
    once: false,
    help: false,
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    switch (arg) {
      case '--out':
      case '-o': opts.outDir = argv[++i]; break
      case '--source': opts.sources.push(argv[++i]); break
      case '--interval': opts.interval = Number(argv[++i]); break
      case '--port': opts.port = Number(argv[++i]); break
      case '--host': opts.host = argv[++i]; break
      case '--timeout': opts.timeout = Number(argv[++i]); break
      case '--history': opts.history = Number(argv[++i]); break
      case '--brief': opts.brief = true; break
      case '--data': opts.dataFile = argv[++i]; break
      case '--no-demo': opts.demo = false; break
      case '--require-data': opts.requireData = true; break
      case '--force': opts.force = true; break
      case '--once': opts.once = true; break
      case '-h':
      case '--help': opts.help = true; break
      default:
        if (arg.startsWith('-')) {
          console.error(`未知选项：${arg}`)
          usage()
          process.exit(2)
        }
        if (!opts.input) opts.input = arg
    }
  }
  if (opts.interval !== null && !(Number.isFinite(opts.interval) && opts.interval > 0)) {
    console.error(`--interval 必须是正数（秒），收到 "${opts.interval}"`)
    process.exit(2)
  }
  if (!Number.isFinite(opts.port) || opts.port < 0) {
    console.error(`--port 必须是非负整数，收到 "${opts.port}"`)
    process.exit(2)
  }
  if (!(Number.isFinite(opts.timeout) && opts.timeout > 0)) {
    console.error(`--timeout 必须是正数（秒），收到 "${opts.timeout}"`)
    process.exit(2)
  }
  if (!Number.isInteger(opts.history) || opts.history < 0) {
    console.error(`--history 必须是非负整数（保留最近 N 份快照，0 关闭），收到 "${opts.history}"`)
    process.exit(2)
  }
  return opts
}

/** CLI --source 优先；`api` 表示用 spec.live.endpoint；相对路径按 baseDir 解析。 */
export function resolveSource(raw, spec, baseDir) {
  const live = spec?.live && typeof spec.live === 'object' ? spec.live : {}
  const explicit = raw == null ? null : String(raw)
  const value = explicit === 'api' ? live.endpoint : (explicit || live.endpoint)
  if (!value) {
    throw new Error('缺少数据源：请传 --source <url|file|api>，或在 spec.live.endpoint 配置')
  }
  if (/^https?:\/\//i.test(value)) return { kind: 'url', value }
  return { kind: 'file', value: path.resolve(baseDir, value) }
}

/** live 配置合并：CLI > spec.live > 默认值。 */
export function resolveLiveOptions(spec, opts) {
  const live = spec?.live && typeof spec.live === 'object' ? spec.live : null
  const mode = live?.mode || 'gateway'
  if (mode !== 'gateway') {
    throw new Error('live.mode "client" 不需要网关：直接 render 生成 HTML，由产物自己拉取同源接口')
  }
  const intervalMs = opts.interval != null
    ? Math.round(opts.interval * 1000)
    : (Number(live?.intervalMs) > 0 ? Number(live.intervalMs) : DEFAULT_INTERVAL_MS)
  const pollMs = Number(live?.pollMs) >= 500 ? Number(live.pollMs) : DEFAULT_POLL_MS
  const fallback = live?.fallback || 'last-good'
  if (fallback !== 'last-good') {
    throw new Error(`gateway 模式下 fallback 只能是 last-good；"${fallback}" 属于 client 模式（不需要 gateway）`)
  }
  return {
    intervalMs: Math.max(100, intervalMs),
    pollMs,
    // gateway 只有 server 鉴权会在服务端请求上带 token；same-origin/none 不发 token
    auth: live?.auth || 'server',
    fallback,
  }
}

/**
 * 把网关返回的数据合并进 spec：
 * - dataStatus 是元数据，合并到 spec 并补 asOf（接口没给就用抓取时间）；
 * - 其余字段原样作为 --data 使用（datasets / records / 组件补丁）。
 */
export function applyLivePayload(spec, payload, meta = {}) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('实时数据必须是 JSON 对象（{ datasets, records, ... }）')
  }
  const doc = JSON.parse(JSON.stringify(spec))
  const rawStatus = payload.dataStatus
  if (rawStatus != null && (typeof rawStatus !== 'object' || Array.isArray(rawStatus))) {
    throw new Error('dataStatus 必须是对象：{ asOf, version, versionLabel, sources }')
  }
  const status = rawStatus || null
  const asOf = (status && typeof status.asOf === 'string' && status.asOf)
    || meta.asOf
    || new Date().toISOString()
  if (status || doc.dataStatus) {
    doc.dataStatus = { ...(doc.dataStatus || {}), ...(status || {}), asOf }
  }
  const data = { ...payload }
  delete data.dataStatus
  return { spec: doc, data, asOf }
}

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function deepMerge(base, next) {
  const out = { ...base }
  for (const [key, value] of Object.entries(next)) {
    out[key] = isPlainObject(value) && isPlainObject(out[key]) ? deepMerge(out[key], value) : value
  }
  return out
}

/**
 * 多数据源合并：datasets 深合并、records 拼接、dataStatus 浅合并、
 * 组件补丁按 id 浅合并；后面的 source 覆盖前面的字段。
 */
export function mergeLivePayloads(payloads) {
  const out = {}
  for (const payload of payloads) {
    if (!isPlainObject(payload)) throw new Error('实时数据必须是 JSON 对象（{ datasets, records, ... }）')
    for (const [key, value] of Object.entries(payload)) {
      if (key === 'datasets' && isPlainObject(value)) {
        out.datasets = deepMerge(isPlainObject(out.datasets) ? out.datasets : {}, value)
      }
      else if (key === 'records' && Array.isArray(value)) {
        out.records = [...(Array.isArray(out.records) ? out.records : []), ...value]
      }
      else if (key === 'dataStatus' && isPlainObject(value)) {
        out.dataStatus = { ...(isPlainObject(out.dataStatus) ? out.dataStatus : {}), ...value }
      }
      else if (isPlainObject(value) && isPlainObject(out[key])) {
        out[key] = { ...out[key], ...value }
      }
      else {
        out[key] = value
      }
    }
  }
  return out
}

/** 预览页注入：放开同源 connect-src，加版本轮询与 stale 角标。 */
export function injectLiveClient(html, info = {}) {
  const cfg = {
    version: info.version ?? 0,
    asOf: info.asOf ?? null,
    pollMs: info.pollMs ?? DEFAULT_POLL_MS,
    endpoint: info.endpoint || '/live/version',
    events: info.events || '/live/events',
  }
  const relaxed = html.replace("connect-src 'none'", "connect-src 'self'")
  // asOf 来自接口，可能含 "</script>"；转义 "<" 防止提前闭合脚本标签
  const json = JSON.stringify(cfg).replace(/</g, '\\u003c')
  const snippet = `<script>window.__SCREEN_LIVE__=${json};${LIVE_CLIENT_JS}</script>`
  return relaxed.includes('</body>')
    ? relaxed.replace('</body>', `${snippet}\n</body>`)
    : relaxed + snippet
}

const LIVE_CLIENT_JS = `
(function () {
  var cfg = window.__SCREEN_LIVE__ || {};
  var endpoint = cfg.endpoint || '/live/version';
  var events = cfg.events || '/live/events';
  var pollMs = cfg.pollMs || 2000;
  var etag = null;
  var badge = null;
  function ensureBadge() {
    if (badge && badge.isConnected) return badge;
    badge = document.createElement('div');
    badge.id = 'screen-live-badge';
    badge.setAttribute('role', 'status');
    badge.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;'
      + 'padding:6px 10px;border-radius:6px;font:12px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;'
      + 'color:#fff;background:rgba(190,40,40,.92);box-shadow:0 4px 14px rgba(0,0,0,.25);pointer-events:none;';
    document.body.appendChild(badge);
    return badge;
  }
  function show(text) { ensureBadge().textContent = text; }
  function hide() { if (badge) badge.remove(); badge = null; }
  function apply(snap) {
    if (!snap) return;
    if (snap.version !== cfg.version) { location.reload(); return; }
    if (snap.ok === false) {
      show('实时数据更新失败，显示 last-good' + (snap.asOf ? ' · ' + snap.asOf : ''));
    }
    else { hide(); }
  }
  function poll() {
    var headers = {};
    if (etag) headers['If-None-Match'] = etag;
    fetch(endpoint, { cache: 'no-store', credentials: 'same-origin', headers: headers })
      .then(function (res) {
        if (res.status === 304) { hide(); return null; }
        if (!res.ok) throw new Error('HTTP ' + res.status);
        etag = res.headers.get('ETag') || etag;
        return res.json();
      })
      .then(apply)
      .catch(function () { show('实时服务不可达，页面保持上次快照'); });
  }
  if (window.EventSource) {
    var source = new EventSource(events);
    source.onmessage = function (event) {
      try { apply(JSON.parse(event.data)); } catch (err) { /* 忽略坏事件 */ }
    };
    // 断线由浏览器自动重连；低频轮询兜底，同时负责「服务不可达」角标
    setInterval(poll, Math.max(pollMs * 5, 10000));
  }
  else {
    setInterval(poll, pollMs);
    poll();
  }
})();
`

function stamp() {
  const d = new Date()
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map(n => String(n).padStart(2, '0')).join(':')
}

/** 日志里优先显示相对路径；在 cwd 之外则保留绝对路径。 */
function displayPath(target) {
  const rel = path.relative(process.cwd(), target)
  return rel && !rel.startsWith('..') ? rel : target
}

/** 对日志 / 版本端点 / 快照展示的源地址脱敏：URL 去掉 query、hash 与 userinfo。 */
export function redactSource(item) {
  if (!item) return ''
  if (item.kind === 'url') {
    try {
      const url = new URL(item.value)
      url.username = ''
      url.password = ''
      url.search = ''
      url.hash = ''
      return url.toString()
    }
    catch {
      return String(item.value).replace(/[?#].*$/, '')
    }
  }
  return displayPath(item.value)
}

function contentHash(text) {
  return crypto.createHash('sha256').update(text).digest('hex')
}

/** 只保留最近 limit 份历史快照；文件名以版本号开头，可按字典序排序。 */
function pruneHistory(dir, limit) {
  let files
  try {
    files = fs.readdirSync(dir).filter(name => name.endsWith('.json')).sort()
  }
  catch {
    return
  }
  for (const name of files.slice(0, Math.max(0, files.length - limit))) {
    try { fs.unlinkSync(path.join(dir, name)) } catch { /* 忽略清理失败 */ }
  }
}

function writeAtomic(target, content) {
  fs.mkdirSync(path.dirname(target), { recursive: true })
  const tmp = `${target}.${process.pid}.tmp`
  try {
    fs.writeFileSync(tmp, content, 'utf8')
    fs.renameSync(tmp, target)
  }
  catch (e) {
    try { fs.unlinkSync(tmp) } catch { /* 忽略清理失败 */ }
    throw e
  }
}

/** 服务端请求头：token + SCREEN_LIVE_HEADERS；auth 非 server 时不附带任何鉴权。 */
function authHeaders(auth) {
  const headers = {}
  if (auth !== 'server') return headers
  const token = process.env.SCREEN_LIVE_TOKEN || ''
  if (token) headers.authorization = `Bearer ${token}`
  const raw = process.env.SCREEN_LIVE_HEADERS || ''
  if (!raw) return headers
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('必须是 JSON 对象')
    }
    for (const [name, value] of Object.entries(parsed)) {
      if (value !== undefined && value !== null) headers[name] = String(value)
    }
  }
  catch (e) {
    console.warn(`⚠ SCREEN_LIVE_HEADERS 解析失败（${e.message}），本次请求只带 SCREEN_LIVE_TOKEN`)
  }
  return headers
}

async function fetchSource(source, { timeoutMs, headers: extraHeaders = {}, ifNoneMatch = '' }) {
  const fetchedAt = new Date().toISOString()
  if (source.kind === 'file') {
    return { text: fs.readFileSync(source.value, 'utf8'), fetchedAt, etag: '' }
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const headers = { accept: 'application/json', ...extraHeaders }
    if (ifNoneMatch) headers['if-none-match'] = ifNoneMatch
    const res = await fetch(source.value, { headers, signal: controller.signal })
    if (res.status === 304) {
      return { notModified: true, etag: ifNoneMatch, fetchedAt }
    }
    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText || ''}`.trim())
    return { text: await res.text(), fetchedAt, etag: res.headers.get('etag') || '' }
  }
  catch (e) {
    if (e.name === 'AbortError') throw new Error(`取数超时（${timeoutMs}ms）`)
    throw e
  }
  finally {
    clearTimeout(timer)
  }
}

/**
 * 启动网关：先尝试一次取数重建，失败则回退 --data / 已存在的 last-good。
 * @returns {Promise<{server: http.Server|null, port: number, state: object, tick: Function, stop: Function}>}
 *   `--once` 模式不监听端口，`server` 为 null。
 */
export async function startLive(opts) {
  if (!opts.input) throw new Error('缺少 spec：screen-gen live <screen.json>')
  const specPath = path.resolve(opts.input)
  // --brief：每次取数前先编译契约；热更新时同样重新编译
  const loadDoc = () => {
    const raw = JSON.parse(fs.readFileSync(specPath, 'utf8'))
    if (!opts.brief) return raw
    const compiled = compileBrief(raw)
    const { errors } = validateSpec(compiled)
    if (errors.length) throw new Error(`brief 编译结果校验失败：\n- ${errors.join('\n- ')}`)
    return compiled
  }
  let spec
  try {
    spec = loadDoc()
  }
  catch (e) {
    throw new Error(`${opts.brief ? 'brief' : 'spec'} 读取/编译失败：${e.message}`)
  }
  const liveOptions = resolveLiveOptions(spec, opts)
  // 支持多个 --source；未指定时回退到 spec.live.endpoint（api）
  const rawSources = (Array.isArray(opts.sources) && opts.sources.length)
    ? opts.sources
    : (opts.source ? [opts.source] : [])
  if (!rawSources.length) rawSources.push('api')
  const seenSources = new Set()
  const sources = rawSources.map(raw => resolveSource(
    raw,
    spec,
    raw !== 'api' ? process.cwd() : path.dirname(specPath),
  )).filter((item) => {
    const key = `${item.kind}:${item.value}`
    if (seenSources.has(key)) return false
    seenSources.add(key)
    return true
  })
  const sourceLabels = sources.map(redactSource)

  let initialData = null
  if (opts.dataFile) {
    try {
      initialData = JSON.parse(fs.readFileSync(path.resolve(opts.dataFile), 'utf8'))
    }
    catch (e) {
      throw new Error(`data 读取失败：${e.message}`)
    }
  }

  const outDir = path.resolve(opts.outDir)
  const htmlPath = path.join(outDir, 'index.html')
  const screenPath = path.join(outDir, 'screen.json')
  const snapshotPath = path.join(outDir, 'live', 'snapshot.json')
  const historyDir = path.join(outDir, 'live', 'history')
  const historyLimit = Math.max(0, Number(opts.history ?? 20) || 0)
  const baseDir = path.dirname(specPath)
  const renderOptions = {
    demo: opts.demo,
    requireData: opts.requireData,
    force: opts.force,
    baseDir,
  }
  const state = {
    version: 0,
    hash: null,
    ok: true,
    error: null,
    asOf: null,
    fetchedAt: null,
    intervalMs: liveOptions.intervalMs,
    pollMs: liveOptions.pollMs,
    fallback: liveOptions.fallback,
    source: sourceLabels.join(' + '),
    sources: sourceLabels,
    payloadHash: null,
    lastGoodAt: null,
  }

  // 已有 last-good 时先记下它的哈希：重启后数据没变就不触发一次多余刷新
  if (fs.existsSync(htmlPath)) {
    try { state.hash = contentHash(fs.readFileSync(htmlPath, 'utf8')) } catch { /* 读不到就按首次处理 */ }
  }

  // SSE：页面无需轮询，状态变化时立即推送；断线由 EventSource 自动重连
  const sseClients = new Set()
  function versionPayload() {
    return {
      version: state.version,
      ok: state.ok,
      error: state.error,
      asOf: state.asOf,
      fetchedAt: state.fetchedAt,
      lastGoodAt: state.lastGoodAt,
      intervalMs: state.intervalMs,
      fallback: state.fallback,
      sources: state.sources,
    }
  }
  function broadcastVersion() {
    const text = `data: ${JSON.stringify(versionPayload())}\n\n`
    for (const client of sseClients) {
      try { client.write(text) }
      catch { sseClients.delete(client) }
    }
  }

  const requestHeaders = authHeaders(liveOptions.auth)
  // 每个源记住上一次的 ETag 与 payload；上游支持 304 时无需重复传输
  const upstream = sources.map(() => ({ etag: '', payload: null }))
  let busy = false
  let stopped = false
  async function tick() {
    if (busy || stopped) return state
    busy = true
    try {
      const timeoutMs = Math.round((opts.timeout || DEFAULT_TIMEOUT_MS / 1000) * 1000)
      // 多数据源并发拉取：任一失败整轮失败，保留 last-good，避免半新半旧
      const payloads = await Promise.all(sources.map(async (item, index) => {
        const label = sourceLabels[index]
        const cached = upstream[index]
        let result
        try {
          result = await fetchSource(item, { timeoutMs, headers: requestHeaders, ifNoneMatch: cached.etag })
        }
        catch (e) {
          // 底层错误可能带完整 URL（含 query token），用脱敏标签替换掉
          const detail = String(e.message || e).split(item.value).join(label)
          throw new Error(`${label} 取数失败：${detail}`)
        }
        if (result.notModified) {
          if (!cached.payload) throw new Error(`${label} 返回 304，但没有可复用的缓存数据`)
          return cached.payload
        }
        let payload
        try {
          payload = JSON.parse(result.text)
        }
        catch {
          throw new Error(`${label} 不是合法 JSON`)
        }
        upstream[index] = { etag: result.etag || '', payload }
        return payload
      }))
      const payload = mergeLivePayloads(payloads)
      const payloadHash = contentHash(JSON.stringify(payload))
      const fetchedAt = new Date().toISOString()
      // 数据没变时沿用上一次 asOf，避免页脚时间每轮都变导致无谓刷新
      const asOf = payloadHash === state.payloadHash ? (state.asOf || fetchedAt) : fetchedAt
      const prepared = applyLivePayload(spec, payload, { asOf })
      const result = renderScreen(prepared.spec, { ...renderOptions, data: prepared.data })
      if (stopped) return state
      for (const asset of result.mediaAssets || []) {
        const target = path.join(outDir, asset.path)
        fs.mkdirSync(path.dirname(target), { recursive: true })
        if (!fs.existsSync(target)) fs.copyFileSync(asset.from, target)
      }
      // 数据没变就跳过重建与版本递增，避免浏览器每个间隔都整页刷新
      const hash = contentHash(result.html)
      if (hash === state.hash) {
        state.ok = true
        state.error = null
        state.payloadHash = payloadHash
        state.asOf = prepared.asOf
        state.fetchedAt = fetchedAt
        state.lastGoodAt = fetchedAt
        console.log(`[${stamp()}] · 数据未变化，保持 v${state.version}`)
        broadcastVersion()
        return state
      }
      const nextVersion = state.version + 1
      const snapshotText = JSON.stringify({
        version: nextVersion,
        asOf: prepared.asOf,
        fetchedAt,
        source: state.source,
        data: payload,
      }, null, 2)
      // 先落盘再推进版本：任何一步失败都不会让页面刷新到半成品
      writeAtomic(htmlPath, result.html)
      writeAtomic(screenPath, JSON.stringify(result.doc, null, 2))
      writeAtomic(snapshotPath, snapshotText)
      if (historyLimit > 0) {
        const name = `v${String(nextVersion).padStart(4, '0')}-${fetchedAt.replace(/[:.]/g, '-')}.json`
        writeAtomic(path.join(historyDir, name), snapshotText)
        pruneHistory(historyDir, historyLimit)
      }
      state.version = nextVersion
      state.hash = hash
      state.payloadHash = payloadHash
      state.ok = true
      state.error = null
      state.asOf = prepared.asOf
      state.fetchedAt = fetchedAt
      state.lastGoodAt = fetchedAt
      console.log(`[${stamp()}] ✓ 快照 v${state.version} · ${state.asOf} · ${displayPath(htmlPath)}`)
      broadcastVersion()
    }
    catch (e) {
      state.ok = false
      state.error = e.message
      console.error(`[${stamp()}] ✗ 实时更新失败（保留 last-good）：${e.message}`)
      broadcastVersion()
    }
    finally {
      busy = false
    }
    return state
  }

  // 首次：先取数；失败时只有「没有 last-good 且不是 --once」才补静态快照
  await tick()
  if (state.version === 0) {
    if (fs.existsSync(htmlPath)) {
      console.log(`[${stamp()}] 首次取数失败，沿用已有产物（last-good）· ${displayPath(htmlPath)}`)
    }
    else if (!opts.once) {
      try {
        const result = renderScreen(spec, { ...renderOptions, data: initialData })
        for (const asset of result.mediaAssets || []) {
          const target = path.join(outDir, asset.path)
          fs.mkdirSync(path.dirname(target), { recursive: true })
          if (!fs.existsSync(target)) fs.copyFileSync(asset.from, target)
        }
        state.hash = contentHash(result.html)
        writeAtomic(htmlPath, result.html)
        writeAtomic(screenPath, JSON.stringify(result.doc, null, 2))
        console.log(`[${stamp()}] 初始快照（静态）· ${displayPath(htmlPath)}`)
      }
      catch (e) {
        throw new Error(`初始渲染失败：${e.message}`)
      }
    }
  }

  // --once 只需要一次取数/重建：不监听端口，也不启动 watcher/调度
  if (opts.once) {
    return { server: null, port: 0, state, tick, stop: () => {} }
  }

  const server = http.createServer((req, res) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)
      if (url.pathname === '/live/version') {
        const payload = versionPayload()
        // 只用稳定字段算 ETag：fetchedAt/lastGoodAt 每轮都会变，会让 304 永远不命中
        const stable = { version: payload.version, ok: payload.ok, error: payload.error, asOf: payload.asOf }
        const etag = `"${contentHash(JSON.stringify(stable)).slice(0, 16)}"`
        res.setHeader('ETag', etag)
        if (req.headers['if-none-match'] === etag) {
          res.statusCode = 304
          res.setHeader('Cache-Control', 'no-store')
          res.end()
          return
        }
        sendJson(res, payload)
        return
      }
      if (url.pathname === '/live/events') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-store',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        })
        res.write('retry: 2000\n\n')
        res.write(`data: ${JSON.stringify(versionPayload())}\n\n`)
        sseClients.add(res)
        const heartbeat = setInterval(() => {
          try { res.write(': ping\n\n') } catch { /* 客户端已断开 */ }
        }, 15_000)
        heartbeat.unref?.()
        req.on('close', () => {
          clearInterval(heartbeat)
          sseClients.delete(res)
        })
        return
      }
      const target = resolveRequest(outDir, url.pathname)
      if (target.status) {
        res.statusCode = target.status
        res.end(target.message)
        return
      }
      sendFile(res, target.filePath, {
        rewrite: (filePath, html) => (filePath === htmlPath
          ? injectLiveClient(html, {
            version: state.version,
            asOf: state.asOf,
            pollMs: state.pollMs,
          })
          : html),
      })
    }
    catch (e) {
      if (!res.headersSent) res.statusCode = 500
      res.end('internal error')
      console.error(`[${stamp()}] ✗ 请求处理失败：${e.message}`)
    }
  })

  let timer = null
  const schedule = () => {
    if (stopped) return
    timer = setTimeout(async () => {
      await tick()
      schedule()
    }, liveOptions.intervalMs)
  }

  const port = await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(opts.port ?? 0, opts.host || '127.0.0.1', () => {
      server.removeListener('error', reject)
      resolve(server.address().port)
    })
  })
  schedule()

  // spec 热更新：改 screen.json / brief 编译产物后立即重建，不用重启网关
  let specWatchTimer = null
  const reloadSpec = (curr, prev) => {
    if (stopped || curr.mtimeMs === prev.mtimeMs) return
    if (specWatchTimer) clearTimeout(specWatchTimer)
    specWatchTimer = setTimeout(async () => {
      specWatchTimer = null
      try {
        spec = loadDoc()
        console.log(`[${stamp()}] 检测到 ${opts.brief ? 'brief' : 'spec'} 变更，重新取数重建`)
        await tick()
      }
      catch (e) {
        console.error(`[${stamp()}] ✗ ${opts.brief ? 'brief' : 'spec'} 重新加载失败（继续使用旧${opts.brief ? ' brief' : ' spec'}）：${e.message}`)
      }
    }, 200)
  }
  if (!opts.once) fs.watchFile(specPath, { interval: 300 }, reloadSpec)

  const stop = () => {
    stopped = true
    if (timer) clearTimeout(timer)
    if (specWatchTimer) clearTimeout(specWatchTimer)
    if (!opts.once) fs.unwatchFile(specPath, reloadSpec)
    for (const client of sseClients) {
      try { client.end() } catch { /* 已断开 */ }
    }
    sseClients.clear()
    server.close()
    server.closeAllConnections?.()
  }
  return { server, port, state, tick, stop }
}

async function main() {
  const opts = parseLiveArgs(process.argv.slice(2))
  if (opts.help) {
    usage()
    return
  }
  if (!opts.input) {
    usage()
    process.exit(2)
  }

  if (opts.once) {
    let live
    try {
      live = await startLive({ ...opts, port: 0 })
    }
    catch (e) {
      console.error(`✗ ${e.message}`)
      process.exit(1)
    }
    live.stop()
    // 数据没变化时版本仍为 0，但取数成功就是成功；只有取数/重建失败才退出 1
    const ok = live.state.ok
    if (!ok) console.error(`✗ ${live.state.error || '未取得实时数据'}`)
    process.exit(ok ? 0 : 1)
  }

  let live
  try {
    live = await startLive(opts)
  }
  catch (e) {
    console.error(`✗ ${e.message}`)
    process.exit(1)
  }
  console.log(`实时网关：http://${opts.host || '127.0.0.1'}:${live.port}/`)
  console.log(`数据源：${live.state.source} · 间隔 ${Math.round(live.state.intervalMs / 1000)}s`)
  console.log(`输出：${path.resolve(opts.outDir)}（页面轮询 /live/version 自动刷新）`)
  console.log('按 Ctrl+C 退出。')

  const stop = () => {
    live.stop()
    process.exit(0)
  }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedDirectly) {
  main().catch(e => {
    console.error(`✗ ${e.message}`)
    process.exit(1)
  })
}
