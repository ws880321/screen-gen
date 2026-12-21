#!/usr/bin/env node
/**
 * 零依赖 CDP 截图器：通过 Chrome DevTools Protocol（--remote-debugging-pipe）打开本地 HTML，
 * 等页面加载、字体就绪与动画稳定后截图，同时收集 console.error / 未捕获异常 / Log error。
 *
 * 与 `chrome --headless --screenshot`（virtual time）相比，这里可以精确控制等待时机、
 * 避免截到动画中间态，并输出页面运行时错误。
 *
 * 既可作为模块调用：`takeCdpScreenshot({ chrome, htmlPath, target, width, height, waitMs, hash })`
 * 也可作为子进程运行：stdin 传入 JSON 配置，stdout 输出 JSON 结果。
 */

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const DEFAULT_WAIT_MS = 350

function connectPipe(child) {
  const input = child.stdio[3]
  const output = child.stdio[4]
  if (!input || !output) throw new Error('Chrome 未提供 CDP pipe')
  let buffer = ''
  let nextId = 1
  let exited = false
  const pending = new Map()
  const listeners = new Map()

  const rejectAll = (err) => {
    for (const { reject } of pending.values()) reject(err)
    pending.clear()
  }

  output.setEncoding('utf8')
  output.on('data', (chunk) => {
    buffer += chunk
    let idx
    while ((idx = buffer.indexOf('\0')) !== -1) {
      const raw = buffer.slice(0, idx)
      buffer = buffer.slice(idx + 1)
      if (!raw.trim()) continue
      let msg
      try { msg = JSON.parse(raw) } catch { continue }
      if (msg.id) {
        const entry = pending.get(msg.id)
        if (!entry) continue
        pending.delete(msg.id)
        if (msg.error) entry.reject(new Error(msg.error.message || JSON.stringify(msg.error)))
        else entry.resolve(msg.result)
      }
      else if (msg.method) {
        const handlers = listeners.get(msg.method) || []
        for (const fn of handlers.slice()) {
          try { fn(msg.params || {}, msg.sessionId || null) } catch { /* ignore */ }
        }
      }
    }
  })
  child.on('exit', () => {
    exited = true
    rejectAll(new Error('Chrome 进程提前退出'))
  })
  child.on('error', (err) => {
    exited = true
    rejectAll(err)
  })

  const send = (method, params = {}, sessionId = undefined, timeoutMs = 20000) => new Promise((resolve, reject) => {
    if (exited) { reject(new Error('Chrome 进程已退出')); return }
    const id = nextId++
    const timer = setTimeout(() => {
      if (!pending.has(id)) return
      pending.delete(id)
      reject(new Error(`CDP 命令超时：${method}`))
    }, timeoutMs)
    pending.set(id, {
      resolve: (value) => { clearTimeout(timer); resolve(value) },
      reject: (err) => { clearTimeout(timer); reject(err) },
    })
    const msg = { id, method, params }
    if (sessionId) msg.sessionId = sessionId
    try { input.write(`${JSON.stringify(msg)}\0`) }
    catch (err) {
      clearTimeout(timer)
      pending.delete(id)
      reject(err)
    }
  })

  const on = (method, fn) => {
    const list = listeners.get(method) || []
    list.push(fn)
    listeners.set(method, list)
    return () => {
      const cur = listeners.get(method) || []
      listeners.set(method, cur.filter(item => item !== fn))
    }
  }

  return { send, on, child }
}

function errorTextOfArg(arg) {
  if (!arg || typeof arg !== 'object') return ''
  if (arg.value !== undefined) return String(arg.value)
  if (arg.description !== undefined) return String(arg.description)
  if (arg.unserializableValue !== undefined) return String(arg.unserializableValue)
  return ''
}

export async function takeCdpScreenshot({
  chrome,
  htmlPath,
  target,
  width = 1920,
  height = 1080,
  waitMs = DEFAULT_WAIT_MS,
  hash = '',
  url: explicitUrl = null,
}) {
  if (!chrome) throw new Error('缺少 Chrome 可执行文件')
  const url = explicitUrl || `${pathToFileURL(path.resolve(htmlPath)).href}?still${hash ? `#${hash}` : ''}`
  const outFile = path.resolve(target)
  fs.mkdirSync(path.dirname(outFile), { recursive: true })
  fs.rmSync(outFile, { force: true })
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'screen-cdp-'))
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-sandbox',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-timer-throttling',
    '--force-device-scale-factor=1',
    `--window-size=${width},${height}`,
    '--remote-debugging-pipe',
    `--user-data-dir=${profileDir}`,
    'about:blank',
  ]
  const child = spawn(chrome, args, { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] })
  let stderr = ''
  child.stderr.setEncoding('utf8')
  child.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-4000) })
  const cdp = connectPipe(child)
  const consoleErrors = []
  const seenErrors = new Set()
  const pushError = (text) => {
    const clean = String(text || '').replace(/\s+/g, ' ').trim()
    if (!clean || seenErrors.has(clean)) return
    seenErrors.add(clean)
    consoleErrors.push(clean)
  }
  let sessionId = null
  const waitLoad = () => new Promise((resolve, reject) => {
    const timer = setTimeout(() => { off(); reject(new Error('页面加载超时')) }, 25000)
    let off = () => {}
    off = cdp.on('Page.loadEventFired', (_params, sid) => {
      if (sessionId && sid && sid !== sessionId) return
      clearTimeout(timer)
      off()
      resolve()
    })
  })

  try {
    const created = await cdp.send('Target.createTarget', { url: 'about:blank' })
    const attached = await cdp.send('Target.attachToTarget', { targetId: created.targetId, flatten: true })
    sessionId = attached.sessionId
    cdp.on('Runtime.consoleAPICalled', (params, sid) => {
      if (sid !== sessionId) return
      if (params.type === 'error' || params.type === 'assert') {
        pushError((params.args || []).map(errorTextOfArg).join(' '))
      }
    })
    cdp.on('Runtime.exceptionThrown', (params, sid) => {
      if (sid !== sessionId) return
      const details = params.exceptionDetails || {}
      const desc = details.exception && (details.exception.description || details.exception.value)
      pushError(desc || details.text || 'Uncaught exception')
    })
    cdp.on('Log.entryAdded', (params, sid) => {
      if (sid !== sessionId) return
      const entry = params.entry || {}
      if (entry.level === 'error') pushError(entry.text || '')
    })
    await cdp.send('Page.enable', {}, sessionId)
    await cdp.send('Runtime.enable', {}, sessionId)
    await cdp.send('Log.enable', {}, sessionId)
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width, height, deviceScaleFactor: 1, mobile: false,
    }, sessionId)
    const loaded = waitLoad()
    await cdp.send('Page.navigate', { url }, sessionId)
    await loaded
    const settle = Math.max(0, Number(waitMs) || 0)
    await cdp.send('Runtime.evaluate', {
      expression: `new Promise(function(resolve){var done=function(){setTimeout(function(){resolve(true)},${settle})};` +
        'try{if(document.fonts&&document.fonts.ready){document.fonts.ready.then(done,done)}else{done()}}catch(e){done()}})',
      awaitPromise: true,
      returnByValue: true,
    }, sessionId)
    const shot = await cdp.send('Page.captureScreenshot', {
      format: 'png', fromSurface: true, captureBeyondViewport: false,
    }, sessionId)
    if (!shot?.data) throw new Error('CDP 未返回截图数据')
    fs.writeFileSync(outFile, Buffer.from(shot.data, 'base64'))
    try { await cdp.send('Browser.close', {}, undefined, 1500) } catch { /* ignore */ }
    return { ok: true, file: outFile, bytes: fs.statSync(outFile).size, consoleErrors, url }
  }
  catch (err) {
    const detail = [err.message, stderr.trim().split('\n').slice(-2).join(' ')].filter(Boolean).join(' · ')
    return { ok: false, error: `CDP 截图失败：${detail}`, consoleErrors, url }
  }
  finally {
    try { if (!child.killed) child.kill('SIGKILL') } catch { /* ignore */ }
    try { fs.rmSync(profileDir, { recursive: true, force: true }) } catch { /* ignore */ }
  }
}

/**
 * 启动一个真实时间的 CDP 页面会话（零依赖、独立 profile），供浏览器回归测试使用：
 * 相比 `--dump-dom + --virtual-time`，真实等待异步脚本、WebGL 与 fetch，避免虚拟时间抖动。
 *
 * @param {{ chrome:string, url:string, width?:number, height?:number, timeoutMs?:number }} options
 * @param {(ctx:{ evaluate:(expr:string)=>Promise<any>, sleep:(ms:number)=>Promise<void>, consoleErrors:string[] })=>Promise<any>} fn
 */
export async function withCdpPage({ chrome, url, width = 1600, height = 900, timeoutMs = 30000 }, fn) {
  if (!chrome) throw new Error('缺少 Chrome 可执行文件')
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'screen-cdp-page-'))
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-sandbox',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    `--window-size=${width},${height}`,
    '--remote-debugging-pipe',
    `--user-data-dir=${profileDir}`,
    'about:blank',
  ]
  const child = spawn(chrome, args, { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] })
  let stderr = ''
  child.stderr.setEncoding('utf8')
  child.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-4000) })
  const cdp = connectPipe(child)
  const consoleErrors = []
  const seenErrors = new Set()
  const pushError = (text) => {
    const clean = String(text || '').replace(/\s+/g, ' ').trim()
    if (!clean || seenErrors.has(clean)) return
    seenErrors.add(clean)
    consoleErrors.push(clean)
  }
  let sessionId = null
  try {
    const created = await cdp.send('Target.createTarget', { url: 'about:blank' })
    const attached = await cdp.send('Target.attachToTarget', { targetId: created.targetId, flatten: true })
    sessionId = attached.sessionId
    cdp.on('Runtime.consoleAPICalled', (params, sid) => {
      if (sid !== sessionId) return
      if (params.type === 'error' || params.type === 'assert') pushError((params.args || []).map(errorTextOfArg).join(' '))
    })
    cdp.on('Runtime.exceptionThrown', (params, sid) => {
      if (sid !== sessionId) return
      const details = params.exceptionDetails || {}
      const desc = details.exception && (details.exception.description || details.exception.value)
      pushError(desc || details.text || 'Uncaught exception')
    })
    cdp.on('Log.entryAdded', (params, sid) => {
      if (sid !== sessionId) return
      const entry = params.entry || {}
      if (entry.level === 'error') pushError(entry.text || '')
    })
    await cdp.send('Page.enable', {}, sessionId)
    await cdp.send('Runtime.enable', {}, sessionId)
    await cdp.send('Log.enable', {}, sessionId)
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, sessionId)
    let loadedResolve
    let loadedReject
    const loaded = new Promise((resolve, reject) => { loadedResolve = resolve; loadedReject = reject })
    const loadTimer = setTimeout(() => loadedReject(new Error('页面加载超时')), timeoutMs)
    const offLoad = cdp.on('Page.loadEventFired', (_params, sid) => {
      if (sessionId && sid && sid !== sessionId) return
      clearTimeout(loadTimer)
      offLoad()
      loadedResolve()
    })
    await cdp.send('Page.navigate', { url }, sessionId)
    await loaded
    const sleep = ms => new Promise(resolve => setTimeout(resolve, Math.max(0, Number(ms) || 0)))
    const evaluate = async (expression) => {
      const res = await cdp.send('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true,
      }, sessionId, timeoutMs)
      if (res.exceptionDetails) {
        const detail = res.exceptionDetails.exception?.description || res.exceptionDetails.text || '页面脚本执行失败'
        throw new Error(detail)
      }
      return res.result?.value
    }
    return await fn({ evaluate, sleep, consoleErrors })
  }
  catch (err) {
    const detail = [err.message, stderr.trim().split('\n').slice(-2).join(' ')].filter(Boolean).join(' · ')
    throw new Error(detail)
  }
  finally {
    try { await cdp.send('Browser.close', {}, undefined, 1500) } catch { /* ignore */ }
    try { if (!child.killed) child.kill('SIGKILL') } catch { /* ignore */ }
    try { fs.rmSync(profileDir, { recursive: true, force: true }) } catch { /* ignore */ }
  }
}

async function runFromStdin() {
  let raw = ''
  for await (const chunk of process.stdin) raw += chunk
  const config = JSON.parse(raw || '{}')
  return takeCdpScreenshot(config)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runFromStdin()
    .then((result) => { process.stdout.write(JSON.stringify(result)) })
    .catch((err) => {
      process.stdout.write(JSON.stringify({ ok: false, error: err.message, consoleErrors: [] }))
      process.exitCode = 1
    })
}
