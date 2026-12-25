#!/usr/bin/env node
/**
 * 运行时 priority 降级浏览器回归：
 * 内容溢出的组件按 priority 自动处理——1–2 隐藏、3–4 降级为可滚动、5+ 仅标记 overflow。
 * 找不到浏览器时跳过（退出码 0）。
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { renderHtml } from './render.mjs'
import { findChromes } from './verify.mjs'
import { withCdpPage } from './lib/cdp-shot.mjs'

const tallHtml = '<div style="height:1600px;width:40px;background:linear-gradient(#111,#eee)">overflow content</div>'
const SPEC = {
  version: '1.0',
  title: '优先级降级回归',
  theme: 'deep-space',
  layout: {
    type: 'row', gap: 12,
    children: [
      { type: 'custom', id: 'p1', title: '低优先级溢出', priority: 1, html: tallHtml },
      { type: 'custom', id: 'p3', title: '中优先级溢出', priority: 3, html: tallHtml },
      { type: 'custom', id: 'p5', title: '高优先级溢出', priority: 5, html: tallHtml },
      { type: 'custom', id: 'ok', title: '正常内容', priority: 1, html: '<div>short</div>' },
    ],
  },
}

const SCRIPT = `<pre id="priority-test-result" hidden></pre>
<script>
(function () {
  function waitFor(cond, ms) {
    return new Promise(function (resolve) {
      var start = Date.now();
      (function loop() {
        var ok = false;
        try { ok = !!cond(); } catch (err) { ok = false; }
        if (ok) return resolve(true);
        if (Date.now() - start > ms) return resolve(false);
        setTimeout(loop, 50);
      })();
    });
  }
  (async function () {
    await waitFor(function () { return window.__SCREEN_PRIORITY_DEGRADE__; }, 4000);
    await new Promise(function (resolve) { setTimeout(resolve, 150); });
    var q = function (id) { return document.querySelector('[data-id="' + id + '"]'); };
    var p1 = q('p1');
    var p3 = q('p3');
    var p5 = q('p5');
    var ok = q('ok');
    var result = {
      stats: window.__SCREEN_PRIORITY_DEGRADE__ || null,
      p1Hidden: !!(p1 && p1.classList.contains('is-auto-hidden') && p1.getAttribute('data-degraded') === 'hidden'),
      p1Visible: p1 ? getComputedStyle(p1).display !== 'none' : null,
      p3Degraded: !!(p3 && p3.classList.contains('is-degraded') && p3.getAttribute('data-degraded') === 'compact'),
      p3OverflowStyle: p3 ? getComputedStyle(p3.querySelector('.w-body')).overflowY : null,
      p5Flagged: !!(p5 && p5.getAttribute('data-overflow') === 'true' && !p5.classList.contains('is-degraded') && !p5.classList.contains('is-auto-hidden')),
      okUntouched: !!(ok && !ok.classList.contains('is-degraded') && !ok.classList.contains('is-auto-hidden') && !ok.getAttribute('data-overflow')),
      errors: window.__SCREEN_ERRORS__ || [],
    };
    document.getElementById('priority-test-result').textContent = JSON.stringify(result);
  })().catch(function (err) {
    document.getElementById('priority-test-result').textContent = JSON.stringify({ error: String(err && err.stack ? err.stack : err) });
  });
})();
</script>`

async function main() {
  const chromes = findChromes()
  if (!chromes.length) {
    console.log('· 跳过 priority 降级浏览器测试（未找到 Chrome/Chromium）')
    return 0
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'screen-priority-'))
  const html = renderHtml(SPEC).html
  const idx = html.lastIndexOf('</body>')
  const file = path.join(dir, 'priority.html')
  fs.writeFileSync(file, idx >= 0 ? html.slice(0, idx) + SCRIPT + html.slice(idx) : html + SCRIPT)
  let lastError = null
  try {
    for (const chrome of chromes) {
      try {
        const raw = await withCdpPage({ chrome, url: `${pathToFileURL(file).href}?still`, width: 1600, height: 900, timeoutMs: 40000 }, async ({ evaluate, sleep }) => {
          const deadline = Date.now() + 12000
          while (Date.now() < deadline) {
            const text = await evaluate(`(document.getElementById('priority-test-result') || {}).textContent || ''`)
            if (text && String(text).trim()) return String(text)
            await sleep(100)
          }
          throw new Error('页面没有输出 priority 测试结果（等待超时）')
        })
        const result = JSON.parse(raw)
        if (result.error) throw new Error(result.error)
        if (!result.p1Hidden || result.p1Visible !== false) throw new Error(`priority 1 溢出组件应自动隐藏：${JSON.stringify(result)}`)
        if (!result.p3Degraded || !['auto', 'scroll'].includes(result.p3OverflowStyle)) throw new Error(`priority 3 溢出组件应降级为可滚动：${JSON.stringify(result)}`)
        if (!result.p5Flagged) throw new Error(`priority 5 溢出组件只应标记 overflow：${JSON.stringify(result)}`)
        if (!result.okUntouched) throw new Error(`正常内容不应被降级：${JSON.stringify(result)}`)
        if (!result.stats || result.stats.hidden < 1 || result.stats.degraded < 1) throw new Error(`降级统计异常：${JSON.stringify(result.stats)}`)
        console.log(`✓ priority 运行时降级（1–2 隐藏 / 3–4 滚动降级 / 5+ 标记）· ${chrome.split('/').pop()}`)
        return 0
      }
      catch (e) { lastError = e }
    }
    throw lastError || new Error('浏览器测试失败')
  }
  finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

main()
  .then(code => process.exit(code))
  .catch((e) => { console.error(`✗ priority 运行时降级：${e.message}`); process.exit(1) })
