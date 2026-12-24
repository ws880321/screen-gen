#!/usr/bin/env node
/**
 * CDP 渲染态检查：打开本地生成 HTML，提取真实可见文本、canvas 数量、滚动溢出与 console 错误。
 * 从 stdin 读取 JSON 配置：{ chrome, htmlPath, width, height, waitMs, hash }
 */
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { withCdpPage } from './cdp-shot.mjs'

async function run() {
  let raw = ''
  for await (const chunk of process.stdin) raw += chunk
  const cfg = JSON.parse(raw || '{}')
  if (!cfg.chrome) throw new Error('缺少 Chrome 可执行文件')
  if (!cfg.htmlPath) throw new Error('缺少 htmlPath')
  const url = `${pathToFileURL(path.resolve(cfg.htmlPath)).href}?still${cfg.hash ? `#${cfg.hash}` : ''}`
  const waitMs = Number.isFinite(Number(cfg.waitMs)) ? Number(cfg.waitMs) : 500
  const width = Number(cfg.width) || 1920
  const height = Number(cfg.height) || 1080
  const result = await withCdpPage({ chrome: cfg.chrome, url, width, height, timeoutMs: 30000 }, async ({ evaluate, sleep, consoleErrors }) => {
    await sleep(waitMs)
    const data = await evaluate(`(() => {
      var norm = function (v) { return String(v == null ? '' : v).replace(/\\s+/g, ' ').trim(); };
      var bodyText = norm(document.body ? document.body.innerText : '');
      var attrs = [];
      var nodes = document.querySelectorAll('[aria-label],[title],[alt]');
      for (var i = 0; i < nodes.length; i += 1) {
        var el = nodes[i];
        var a = el.getAttribute('aria-label');
        var t = el.getAttribute('title');
        var alt = el.getAttribute('alt');
        if (a) attrs.push(a);
        if (t) attrs.push(t);
        if (alt) attrs.push(alt);
      }
      var canvases = document.querySelectorAll('canvas');
      var canvasSizes = [];
      for (var c = 0; c < canvases.length; c += 1) canvasSizes.push([canvases[c].width, canvases[c].height]);
      var docEl = document.documentElement;
      return {
        title: document.title || '',
        visibleText: norm(bodyText + ' ' + attrs.join(' ')),
        textLength: bodyText.length,
        canvasCount: canvases.length,
        canvasSizes: canvasSizes.slice(0, 20),
        scroll: {
          scrollWidth: docEl.scrollWidth, clientWidth: docEl.clientWidth,
          scrollHeight: docEl.scrollHeight, clientHeight: docEl.clientHeight,
          horizontalOverflow: docEl.scrollWidth > docEl.clientWidth + 2,
          verticalOverflow: docEl.scrollHeight > docEl.clientHeight + 2
        }
      };
    })()`)
    return { ok: true, ...data, consoleErrors }
  })
  return result
}

run()
  .then((result) => { process.stdout.write(JSON.stringify(result)) })
  .catch((err) => {
    process.stdout.write(JSON.stringify({ ok: false, error: err.message, consoleErrors: [] }))
    process.exitCode = 1
  })
