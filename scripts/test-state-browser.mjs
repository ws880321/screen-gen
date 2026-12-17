#!/usr/bin/env node
/**
 * 有状态交互浏览器回归（零依赖）：
 * 1) 页签切换入场动画类 / 周期筛选 / 排行下钻 + 返回全国（无 ECharts 图表的轻页面，避免无头虚拟时间抖动）
 * 2) 面板级 localState 切换/返回（静态图表页 + ?still）
 * 找不到浏览器时跳过（退出码 0）。
 */

import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { renderHtml } from './render.mjs'
import { findChromes } from './verify.mjs'

const STATE_SPEC = {
  version: '1.0',
  title: '有状态交互回归',
  theme: 'deep-space',
  state: {
    axes: {
      page: {
        control: 'segment', label: '页面', default: 'a', nav: 'center',
        options: [
          { value: 'a', label: '页 A' },
          { value: 'b', label: '页 B', widgets: { kpi1: { title: '页面 B 指标' } } },
        ],
      },
      period: {
        control: 'segment', label: '周期', default: 'month',
        options: [
          { value: 'month', label: '月度' },
          { value: 'day', label: '日度', widgets: { kpi1: { title: '日度指标' } } },
        ],
      },
      province: {
        control: 'drill', label: '省', default: '全国', allKey: '全国',
        options: ['全国', '广东', '江苏'],
      },
    },
  },
  layout: {
    type: 'row', gap: 14,
    children: [
      { type: 'kpi', id: 'kpi1', title: '核心指标', value: 120, unit: '个', weight: 1 },
      { type: 'list', id: 'list1', title: '实时事件', weight: 1.2, items: [
        { level: 'major', time: '09:10', text: '事件 A 超过阈值' }, { level: 'info', time: '09:20', text: '事件 B 已处理' },
      ] },
      { type: 'rank', id: 'rank', title: '省分排行', drill: 'province', weight: 1,
        items: [{ name: '广东', value: 96 }, { name: '江苏', value: 82 }, { name: '浙江', value: 64 }] },
    ],
  },
}

const LOCAL_SPEC = {
  version: '1.0',
  title: '局部状态回归',
  theme: 'deep-space',
  layout: {
    type: 'row', gap: 14,
    children: [{
      type: 'chart', id: 'ls', title: '能力生态调用频次', kind: 'bar',
      categories: ['技能调用次数', '插件调用次数'], series: [{ name: '调用', data: [10, 8] }],
      localState: {
        default: 'categories', backLabel: '返回类目', tabs: true,
        options: [
          { value: 'categories', label: '类目', triggers: { 技能调用次数: 'skill' } },
          { value: 'skill', label: '技能', widget: { kind: 'horizontalBar', categories: ['问答', '查询'], series: [{ name: '技能', data: [6, 4] }] } },
        ],
      },
    }],
  },
}

const STATE_SCRIPT = `
<pre id="state-test-result" hidden></pre>
<script>
(function () {
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function write(v) { var el = document.getElementById('state-test-result'); if (el) el.textContent = JSON.stringify(v); }
  (async function () {
    var result = { errors: window.__SCREEN_ERRORS__ || [] };
    try {
      await sleep(700);
      var stage = document.getElementById('stage');
      var pageB = document.querySelector('[data-axis="page"][data-value="b"]');
      var sawEnter = false;
      var observer = new MutationObserver(function () {
        if (stage.classList.contains('is-page-enter')) sawEnter = true;
      });
      observer.observe(stage, { attributes: true, attributeFilter: ['class'] });
      pageB.click();
      await sleep(1300);
      observer.disconnect();
      if (stage.classList.contains('is-page-enter')) sawEnter = true;
      result.pageSwitch = {
        sawEnter: sawEnter,
        activeB: pageB.classList.contains('is-active'),
        titleB: /页面 B 指标/.test(document.getElementById('screen-widgets').innerHTML),
        hashHasPageB: decodeURIComponent(location.hash).indexOf('page=b') >= 0,
        enterCleared: !stage.classList.contains('is-page-enter'),
      };
      var sawNonPageSwap = false;
      var swapObserver = new MutationObserver(function () {
        if (stage.classList.contains('is-state-swap')) sawNonPageSwap = true;
        if (document.querySelector('#screen-widgets .is-swap-in')) sawNonPageSwap = true;
      });
      swapObserver.observe(stage, { attributes: true, attributeFilter: ['class'], subtree: true });
      document.querySelector('[data-axis="period"][data-value="day"]').click();
      await sleep(600);
      swapObserver.disconnect();
      result.period = {
        hash: decodeURIComponent(location.hash).indexOf('period=day') >= 0,
        titleDay: /日度指标/.test(document.getElementById('screen-widgets').innerHTML),
        noShake: !sawNonPageSwap && !stage.classList.contains('is-state-swap') && !document.querySelector('#screen-widgets .is-swap-in'),
      };
      var row = document.querySelector('[data-id="rank"] [data-drill-value="广东"]');
      if (!row) throw new Error('找不到下钻排行行');
      row.click();
      await sleep(700);
      var back = document.getElementById('state-back');
      result.drill = {
        hashGuangdong: decodeURIComponent(location.hash).indexOf('province=广东') >= 0,
        backVisible: !!back && !back.hidden,
        scopeText: (document.getElementById('scope-label') || {}).textContent || '',
      };
      if (back) back.click();
      await sleep(600);
      result.back = {
        hashNation: decodeURIComponent(location.hash).indexOf('province=全国') >= 0,
        scopeHidden: !document.getElementById('scope-chip') || document.getElementById('scope-chip').hidden,
      };
      result.errors = window.__SCREEN_ERRORS__ || [];
      write(result);
    }
    catch (err) {
      result.error = String(err && err.stack ? err.stack : err);
      result.errors = window.__SCREEN_ERRORS__ || [];
      write(result);
    }
  })();
})();
</script>`

const LOCAL_SCRIPT = `
<pre id="state-test-result" hidden></pre>
<script>
(function () {
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function write(v) { var el = document.getElementById('state-test-result'); if (el) el.textContent = JSON.stringify(v); }
  (async function () {
    var result = { errors: [] };
    try {
      await sleep(700);
      var root = document.querySelector('.local-state');
      if (!root) throw new Error('找不到 local-state 面板');
      var backBtn = root.querySelector('[data-ls-back]');
      result.local = { initial: root.getAttribute('data-ls-active'), backHidden: backBtn.hidden };
      root.querySelector('[data-ls-go="skill"]').click();
      await sleep(120);
      result.local.afterTab = root.getAttribute('data-ls-active');
      result.local.activePane = root.querySelector('.local-state-pane.is-active').getAttribute('data-ls-pane');
      result.local.backVisible = !backBtn.hidden;
      backBtn.click();
      await sleep(100);
      result.local.afterBack = root.getAttribute('data-ls-active');
      result.errors = window.__SCREEN_ERRORS__ || [];
      write(result);
    }
    catch (err) {
      result.error = String(err && err.stack ? err.stack : err);
      result.errors = window.__SCREEN_ERRORS__ || [];
      write(result);
    }
  })();
})();
</script>`

function runPage(chrome, dir, name, spec, script, { still = false, budget = 6000 } = {}) {
  const html = renderHtml(spec).html
  const idx = html.lastIndexOf('</body>')
  const injected = idx >= 0 ? html.slice(0, idx) + script + html.slice(idx) : html + script
  const file = path.join(dir, `${name}.html`)
  const profile = path.join(dir, `${name}-profile`)
  fs.writeFileSync(file, injected)
  const url = pathToFileURL(file).href + (still ? '?still' : '')
  const sleepSync = ms => {
    try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms) } catch { /* ignore */ }
  }
  const cleanup = () => {
    // Playwright 的 headless shell 在 dump-dom 后偶尔残留 GPU/renderer 子进程；按独立 profile 清理，避免下一次启动被拖死
    if (process.platform !== 'win32') {
      try { spawnSync('pkill', ['-f', profile], { stdio: 'ignore' }) } catch { /* ignore */ }
    }
  }
  let dom = ''
  let lastError = null
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      cleanup()
      sleepSync(300)
      dom = execFileSync(chrome, [
        '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
        '--no-first-run', `--user-data-dir=${profile}`,
        '--run-all-compositor-stages-before-draw', '--disable-background-timer-throttling',
        '--window-size=1600,900', `--virtual-time-budget=${budget}`, '--dump-dom',
        url,
      ], { encoding: 'utf8', timeout: 15_000, maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] })
      break
    }
    catch (e) {
      lastError = e
      cleanup()
      sleepSync(700)
    }
  }
  cleanup()
  sleepSync(300)
  if (!dom) throw lastError || new Error(`${name}: 浏览器没有输出 DOM`)
  const match = dom.match(/<pre id="state-test-result" hidden="">([\s\S]*?)<\/pre>/)
    || dom.match(/<pre id="state-test-result">([\s\S]*?)<\/pre>/)
  if (!match) throw new Error(`${name}: 页面没有输出交互测试结果`)
  return JSON.parse(match[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'))
}

function main() {
  const chromes = findChromes()
  if (!chromes.length) {
    console.log('· 跳过有状态交互浏览器测试（未找到 Chrome/Chromium，可用 CHROME_PATH 指定）')
    return 0
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'screen-state-browser-'))
  try {
    let lastError = null
    for (const chrome of chromes) {
      try {
        const res = runPage(chrome, dir, 'state', STATE_SPEC, STATE_SCRIPT, { budget: 6000 })
        if (res.error) throw new Error(res.error)
        if (!res.pageSwitch?.sawEnter) throw new Error(`切页未观察到 is-page-enter：${JSON.stringify(res.pageSwitch)}`)
        if (!res.pageSwitch?.activeB || !res.pageSwitch?.titleB || !res.pageSwitch?.hashHasPageB || !res.pageSwitch?.enterCleared) {
          throw new Error(`切页状态不正确：${JSON.stringify(res.pageSwitch)}`)
        }
        if (!res.period?.hash || !res.period?.titleDay || !res.period?.noShake) throw new Error(`周期筛选（非页面 tab）状态/无晃动不正确：${JSON.stringify(res.period)}`)
        if (!res.drill?.hashGuangdong || !res.drill?.backVisible || !res.drill?.scopeText.includes('广东')) {
          throw new Error(`下钻联动不正确：${JSON.stringify(res.drill)}`)
        }
        if (!res.back?.hashNation || !res.back?.scopeHidden) throw new Error(`返回全国不正确：${JSON.stringify(res.back)}`)
        if (Array.isArray(res.errors) && res.errors.length) throw new Error(`浏览器运行错误：${JSON.stringify(res.errors)}`)

        const localRes = runPage(chrome, dir, 'local', LOCAL_SPEC, LOCAL_SCRIPT, { still: true, budget: 3500 })
        if (localRes.error) throw new Error(localRes.error)
        if (localRes.local?.initial !== 'categories' || !localRes.local?.backHidden || localRes.local?.afterTab !== 'skill' || localRes.local?.activePane !== 'skill' || !localRes.local?.backVisible || localRes.local?.afterBack !== 'categories') {
          throw new Error(`localState 面板切换不正确：${JSON.stringify(localRes.local)}`)
        }
        if (Array.isArray(localRes.errors) && localRes.errors.length) throw new Error(`localState 浏览器运行错误：${JSON.stringify(localRes.errors)}`)
        console.log(`✓ 有状态交互浏览器回归（切页动画 / 筛选 / 下钻返回 / localState）· ${path.basename(chrome)}`)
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

try {
  process.exit(main())
}
catch (err) {
  console.error(`✗ 有状态交互浏览器测试失败：${err.message}`)
  process.exit(1)
}
