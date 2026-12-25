#!/usr/bin/env node
/**
 * 客户端 live 浏览器回归：轮询收到第二帧后验证 metrics / progress / rank / chart 原地过渡，
 * 以及 state 切换后最新数据重新贴到新 DOM（kpi 标题/数值与 chart 数据）。
 *
 * 零依赖：本地 HTTP 服务提供页面与 /api/dashboard，两次响应返回不同数据；
 * 用 CDP 真实时间等待注入脚本写出的 DOM 复用与数值结果（独立 profile）。
 * 找不到浏览器时跳过（退出码 0）。
 */

import fs from 'node:fs'
import http from 'node:http'
import { renderHtml } from './render.mjs'
import { findChromes } from './verify.mjs'
import { withCdpPage } from './lib/cdp-shot.mjs'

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


const STATE_SPEC = {
  version: '1.0',
  title: '客户端实时状态切换',
  live: { mode: 'client', endpoint: '/api/dashboard', pollMs: 1000, auth: 'same-origin' },
  state: {
    axes: {
      period: {
        control: 'segment', label: '周期', default: 'day',
        options: [
          { value: 'day', label: '日度' },
          { value: 'month', label: '月度', widgets: { k: { title: '月度指标' }, c: { title: '月度趋势' } } },
        ],
      },
    },
  },
  layout: {
    type: 'row', gap: 12,
    children: [
      { type: 'kpi', id: 'k', title: '日度指标', value: 1, unit: '件' },
      { type: 'chart', id: 'c', title: '日度趋势', kind: 'line', categories: ['1', '2', '3'], series: [{ name: 'a', data: [1, 2, 3] }] },
    ],
  },
}

const STATE_FRAME = {
  asOf: '2026-12-08 09:05',
  widgets: { k: { value: 160 } },
  charts: {
    c: { xAxis: { type: 'category', data: ['1', '2', '3'] }, yAxis: { type: 'value' }, series: [{ type: 'line', name: 'a', data: [5, 6, 7] }] },
  },
}

const STATE_SCRIPT = `<pre id="live-state-result" hidden></pre>
<script>
(function () {
  function q(sel) { return document.querySelector(sel); }
  function waitFor(cond, ms) {
    return new Promise(function (resolve) {
      var start = Date.now();
      (function loop() {
        if (cond()) return resolve(true);
        if (Date.now() - start > ms) return resolve(false);
        setTimeout(loop, 50);
      })();
    });
  }
  (async function () {
    await waitFor(function () { return (window.__SCREEN_LIVE_APPLIED__ || 0) >= 1; }, 5000);
    var btn = Array.prototype.slice.call(document.querySelectorAll('.seg-btn')).find(function (el) {
      return el.getAttribute('data-value') === 'month' || String(el.textContent || '').trim() === '月度';
    });
    if (btn) btn.click();
    await waitFor(function () {
      var label = q('[data-id="k"] .kpi-label');
      return label && String(label.textContent).indexOf('月度') >= 0;
    }, 2000);
    await waitFor(function () {
      var chart = window.__SCREEN_GET_CHART__ ? window.__SCREEN_GET_CHART__('chart-c') : null;
      return chart && JSON.stringify((chart.getOption().series || [])[0].data || []).indexOf('5') >= 0;
    }, 2000);
    await new Promise(function (resolve) { setTimeout(resolve, 100); });
    var k = q('[data-id="k"]');
    var chart = window.__SCREEN_GET_CHART__ ? window.__SCREEN_GET_CHART__('chart-c') : null;
    document.getElementById('live-state-result').textContent = JSON.stringify({
      clicked: !!btn,
      applied: window.__SCREEN_LIVE_APPLIED__ || 0,
      label: k && k.querySelector('.kpi-label') ? k.querySelector('.kpi-label').textContent : '',
      value: k && k.querySelector('.kpi-value') ? k.querySelector('.kpi-value').textContent : '',
      chartTitle: q('[data-id="c"] .w-title') ? q('[data-id="c"] .w-title').textContent : '',
      chartData: chart ? JSON.stringify((chart.getOption().series || [])[0].data) : null,
    });
  })().catch(function (err) {
    document.getElementById('live-state-result').textContent = JSON.stringify({ error: String(err && err.stack ? err.stack : err) });
  });
})();
</script>`

function serve(html, frame = FRAME2) {
  const server = http.createServer((req, res) => {
    if (req.url === '/api/dashboard') {
      // 初始 DOM 是 spec 里的旧值；第一帧 live 数据直接给新值，验证原地更新而不依赖多轮轮询时序
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
      res.end(JSON.stringify(frame))
      return
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(html)
  })
  return new Promise(resolve => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }))
  })
}


async function runStateCheck(chrome) {
  const base = renderHtml(STATE_SPEC).html
  const bodyEnd = base.lastIndexOf('</body>')
  const html = bodyEnd >= 0 ? `${base.slice(0, bodyEnd)}${STATE_SCRIPT}${base.slice(bodyEnd)}` : `${base}${STATE_SCRIPT}`
  const { server, port } = await serve(html, STATE_FRAME)
  try {
    const raw = await withCdpPage({ chrome, url: `http://127.0.0.1:${port}/?still`, width: 1600, height: 900, timeoutMs: 20000 }, async ({ evaluate, sleep }) => {
      const deadline = Date.now() + 12000
      while (Date.now() < deadline) {
        const text = await evaluate(`(document.getElementById('live-state-result') || {}).textContent || ''`)
        if (text && String(text).trim()) return String(text)
        await sleep(100)
      }
      return '{"error":"等待 state 测试结果超时"}'
    })
    const result = JSON.parse(raw)
    if (result.error) throw new Error(result.error)
    if (!result.clicked) throw new Error(`未找到月度状态按钮：${JSON.stringify(result)}`)
    if (result.applied < 2) throw new Error(`state 切换后未重新贴最新数据：${JSON.stringify(result)}`)
    if (!String(result.label).includes('月度')) throw new Error(`state 切换后 kpi 标题未更新：${JSON.stringify(result)}`)
    if (!String(result.value).includes('160')) throw new Error(`state 切换后 kpi 数值未重贴：${JSON.stringify(result)}`)
    if (!String(result.chartTitle).includes('月度')) throw new Error(`state 切换后 chart 标题未更新：${JSON.stringify(result)}`)
    if (!String(result.chartData).includes('5')) throw new Error(`state 切换后 chart 数据未重贴：${JSON.stringify(result)}`)
  }
  finally {
    if (server.closeAllConnections) server.closeAllConnections()
    server.close()
  }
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
      try {
        const raw = await withCdpPage({ chrome, url: `http://127.0.0.1:${port}/?still`, width: 1600, height: 900, timeoutMs: 20000 }, async ({ evaluate, sleep }) => {
          const deadline = Date.now() + 15000
          while (Date.now() < deadline) {
            const text = await evaluate(`(document.getElementById('live-test-result') || {}).textContent || ''`)
            if (text && String(text).trim()) return String(text)
            await sleep(100)
          }
          throw new Error('页面没有输出测试结果（等待超时）')
        })
        const result = JSON.parse(raw)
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
        const stateResult = await runStateCheck(chrome)
        console.log(`✓ client live 浏览器交互（metrics / progress / rank / chart 原地过渡 · state 切换重贴数据）· ${chrome.split('/').pop()}`)
        return 0
      }
      catch (e) {
        lastError = e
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
