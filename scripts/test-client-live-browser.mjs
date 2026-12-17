#!/usr/bin/env node
/**
 * 客户端 live 浏览器回归：轮询收到第二帧后验证 metrics / progress / rank / chart 原地过渡。
 *
 * 零依赖：本地 HTTP 服务提供页面与 /api/dashboard，两次响应返回不同数据；
 * 用 Chrome/Chromium --dump-dom 读取注入脚本写出的 DOM 复用与数值结果。
 * 找不到浏览器时跳过（退出码 0）。
 */

import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { renderHtml } from './render.mjs'
import { findChromes } from './verify.mjs'

const execFileAsync = promisify(execFile)

const SPEC = {
  version: '1.0',
  title: '客户端实时过渡',
  live: { mode: 'client', endpoint: '/api/dashboard', pollMs: 1000, auth: 'same-origin' },
  dataStatus: { asOf: '2026-12-08 09:00' },
  layout: {
    type: 'row', gap: 12,
    children: [
      { type: 'metrics', id: 'm', title: '关键指标', columns: 2, items: [
        { label: '处理量', value: 100, unit: '项', delta: 1 },
        { label: '在线率', value: 98.5, unit: '%', delta: 0.2 },
      ] },
      { type: 'progress', id: 'p', title: '资源水位', items: [
        { name: 'CPU', value: 40, max: 100, unit: '%' },
        { name: '内存', value: 60, max: 100, unit: '%' },
      ] },
      { type: 'rank', id: 'r', title: '区域排行', max: 100, items: [
        { name: '华东', value: 80 }, { name: '华南', value: 60 }, { name: '华北', value: 40 },
      ] },
      { type: 'chart', id: 'c', title: '趋势', kind: 'line', categories: ['A', 'B', 'C'], series: [{ name: '值', data: [1, 2, 3] }] },
    ],
  },
}

const FRAME1 = {
  asOf: '2026-12-08 09:00',
  widgets: {
    m: { items: [{ label: '处理量', value: 100, unit: '项', delta: 1 }, { label: '在线率', value: 98.5, unit: '%', delta: 0.2 }] },
    p: { items: [{ name: 'CPU', value: 40, max: 100, unit: '%' }, { name: '内存', value: 60, max: 100, unit: '%' }] },
    r: { max: 100, items: [{ name: '华东', value: 80 }, { name: '华南', value: 60 }, { name: '华北', value: 40 }] },
  },
  charts: {
    c: { xAxis: { type: 'category', data: ['A', 'B', 'C'] }, yAxis: { type: 'value' }, series: [{ type: 'line', name: '值', data: [1, 2, 3] }] },
  },
}

const FRAME2 = {
  asOf: '2026-12-08 09:01',
  widgets: {
    m: { items: [{ label: '处理量', value: 160, unit: '项', delta: 4 }, { label: '在线率', value: 99.2, unit: '%', delta: 0.5 }] },
    p: { items: [{ name: 'CPU', value: 85, max: 100, unit: '%' }, { name: '内存', value: 30, max: 100, unit: '%' }] },
    r: { max: 100, items: [{ name: '华东', value: 50 }, { name: '华南', value: 30 }, { name: '华北', value: 10 }] },
  },
  charts: {
    c: { xAxis: { type: 'category', data: ['A', 'B', 'C'] }, yAxis: { type: 'value' }, series: [{ type: 'line', name: '值', data: [5, 4, 3] }] },
  },
}

const TEST_SCRIPT = `<pre id="live-test-result" hidden></pre>
<script>
(function () {
  function q(sel) { return document.querySelector(sel); }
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
  var mCell0 = q('[data-id="m"] .metric-cell');
  var mText0 = mCell0 ? mCell0.querySelector('.metric-value').firstChild : null;
  var pRow0 = q('[data-id="p"] .progress-row');
  var pFill0 = pRow0 ? pRow0.querySelector('.progress-bar i') : null;
  var rRow0 = q('[data-id="r"] .rank-row');
  var rFill0 = rRow0 ? rRow0.querySelector('.rank-bar i') : null;
  var chart00 = window.__SCREEN_GET_CHART__ ? window.__SCREEN_GET_CHART__('chart-c') : null;
  var before = {
    mCell: mCell0, mText: mText0, pRow: pRow0, pFill: pFill0, rRow: rRow0, rFill: rFill0, chart: chart00,
    chartData0: chart00 ? JSON.stringify((chart00.getOption().series || [])[0].data) : null,
    metricText0: mCell0 ? q('[data-id="m"] .metric-cell .metric-value').textContent : '',
    progressWidth0: pFill0 ? pFill0.style.width : null,
    rankWidth0: rFill0 ? rFill0.style.width : null,
  };
  (async function () {
    await waitFor(function () { return (window.__SCREEN_LIVE_APPLIED__ || 0) >= 1; }, 5000);
    await waitFor(function () {
      var el = q('[data-id="m"] .metric-cell .metric-value');
      return el && String(el.textContent).indexOf('160') >= 0;
    }, 3000);
    var chart2 = window.__SCREEN_GET_CHART__ ? window.__SCREEN_GET_CHART__('chart-c') : null;
    var result = {
      applied: window.__SCREEN_LIVE_APPLIED__ || 0,
      asOf: window.__SCREEN_LIVE_LAST_ASOF__ || '',
      liveStyle: !!document.getElementById('screen-live-style'),
      sameMetricCell: q('[data-id="m"] .metric-cell') === before.mCell,
      sameMetricTextNode: q('[data-id="m"] .metric-cell .metric-value') && q('[data-id="m"] .metric-cell .metric-value').firstChild === before.mText,
      metricValue: q('[data-id="m"] .metric-cell .metric-value') ? q('[data-id="m"] .metric-cell .metric-value').textContent : '',
      sameProgressRow: q('[data-id="p"] .progress-row') === before.pRow,
      sameProgressFill: q('[data-id="p"] .progress-bar i') === before.pFill,
      progressWidth0: before.progressWidth0,
      progressWidth: q('[data-id="p"] .progress-bar i') ? q('[data-id="p"] .progress-bar i').style.width : '',
      sameRankRow: q('[data-id="r"] .rank-row') === before.rRow,
      sameRankFill: q('[data-id="r"] .rank-bar i') === before.rFill,
      rankWidth0: before.rankWidth0,
      rankWidth: q('[data-id="r"] .rank-bar i') ? q('[data-id="r"] .rank-bar i').style.width : '',
      rankValue: q('[data-id="r"] .rank-row .rank-val') ? q('[data-id="r"] .rank-row .rank-val').textContent : '',
      sameChart: chart2 === before.chart,
      chartData0: before.chartData0,
      chartData: chart2 ? JSON.stringify((chart2.getOption().series || [])[0].data) : null,
    };
    document.getElementById('live-test-result').textContent = JSON.stringify(result);
  })().catch(function (err) {
    document.getElementById('live-test-result').textContent = JSON.stringify({ error: String(err && err.stack ? err.stack : err) });
  });
})();
</script>`

function serve(html) {
  const server = http.createServer((req, res) => {
    if (req.url === '/api/dashboard') {
      // 初始 DOM 是 spec 里的旧值；第一帧 live 数据直接给新值，验证原地更新而不依赖多轮轮询时序
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
      res.end(JSON.stringify(FRAME2))
      return
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(html)
  })
  return new Promise(resolve => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }))
  })
}

async function main() {
  const chromes = findChromes()
  if (!chromes.length) {
    console.log('· 跳过 client live 浏览器测试（未找到 Chrome/Chromium，可用 CHROME_PATH 指定）')
    return 0
  }
  const base = renderHtml(SPEC).html
  const bodyEnd = base.lastIndexOf('</body>')
  const html = bodyEnd >= 0 ? `${base.slice(0, bodyEnd)}${TEST_SCRIPT}${base.slice(bodyEnd)}` : `${base}${TEST_SCRIPT}`
  const { server, port } = await serve(html)
  let lastError = null
  try {
    for (const chrome of chromes) {
      const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'screen-live-chrome-'))
      try {
        const run = await execFileAsync(chrome, [
          '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
          '--run-all-compositor-stages-before-draw', '--disable-background-timer-throttling',
          '--window-size=1600,900', '--virtual-time-budget=5000', '--dump-dom',
          `http://127.0.0.1:${port}/?still`,
        ], { encoding: 'utf8', timeout: 10_000, maxBuffer: 32 * 1024 * 1024 })
        const dom = run.stdout || ''
        const match = dom.match(/<pre id="live-test-result" hidden="">([\s\S]*?)<\/pre>/) || dom.match(/<pre id="live-test-result">([\s\S]*?)<\/pre>/)
        if (!match) throw new Error('页面没有输出测试结果：' + dom.slice(-400))
        const result = JSON.parse(match[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'))
        if (result.error) throw new Error(result.error)
        if (result.applied < 1) throw new Error(`未收到 live 数据：${JSON.stringify(result)}`)
        if (!result.sameMetricCell || !result.sameMetricTextNode) throw new Error(`metrics 未原地更新：${JSON.stringify(result)}`)
        if (!result.metricValue.includes('160')) throw new Error(`metrics 数值未更新：${JSON.stringify(result)}`)
        if (!result.sameProgressRow || !result.sameProgressFill || Number.parseFloat(result.progressWidth) !== 85) {
          throw new Error(`progress 未原地过渡：${JSON.stringify(result)}`)
        }
        if (!result.sameRankRow || !result.sameRankFill || Number.parseFloat(result.rankWidth) !== 50 || result.rankValue !== '50' || result.rankWidth === result.rankWidth0) {
          throw new Error(`rank 未原地过渡：${JSON.stringify(result)}`)
        }
        if (!result.sameChart || result.chartData === result.chartData0 || !result.chartData.includes('5')) {
          throw new Error(`chart 未原地更新：${JSON.stringify(result)}`)
        }
        if (!result.liveStyle || result.asOf !== '2026-12-08 09:01') {
          throw new Error(`live 样式/口径未更新：${JSON.stringify(result)}`)
        }
        console.log(`✓ client live 浏览器交互（metrics / progress / rank / chart 原地过渡）· ${chrome.split('/').pop()}`)
        return 0
      }
      catch (e) {
        lastError = e
      }
      finally {
        fs.rmSync(profile, { recursive: true, force: true })
      }
    }
    throw lastError || new Error('浏览器测试失败')
  }
  finally {
    if (server.closeAllConnections) server.closeAllConnections()
    server.close()
  }
}

main()
  .then(code => process.exit(code))
  .catch((e) => {
    console.error(`✗ client live 浏览器交互：${e.message}`)
    process.exit(1)
  })
