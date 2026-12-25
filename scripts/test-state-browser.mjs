#!/usr/bin/env node
/**
 * 有状态交互浏览器回归（零依赖）：
 * 1) 页签切换入场动画类 / 周期筛选 / 排行下钻 + 返回全国（无 ECharts 图表的轻页面，避免无头虚拟时间抖动）
 * 2) 面板级 localState 切换/返回（静态图表页 + ?still）
 * 找不到浏览器时跳过（退出码 0）。
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { renderHtml } from './render.mjs'
import { findChromes } from './verify.mjs'
import { withCdpPage } from './lib/cdp-shot.mjs'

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
          { value: 'b', label: '页 B', widgets: { kpi1: { title: '页面 B 指标' } }, layout: {
            type: 'row', gap: 14,
            children: [
              { type: 'rank', id: 'rank', title: '省分排行', drill: 'province', weight: 1.2,
                items: [{ name: '广东', value: 96 }, { name: '江苏', value: 82 }, { name: '浙江', value: 64 }] },
              { type: 'kpi', id: 'kpi1', title: '页面 B 指标', value: 120, unit: '个', weight: 1 },
              { type: 'list', id: 'list1', title: '实时事件', weight: 1.2, items: [
                { level: 'major', time: '09:10', text: '事件 A 超过阈值' }, { level: 'info', time: '09:20', text: '事件 B 已处理' },
              ] },
            ],
          } },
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
        flip: window.__SCREEN_FLIP__ || 0,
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

const I18N_SPEC = {
  version: '1.0',
  i18n: { locales: ['zh', 'en'], default: 'zh' },
  title: { zh: '双语回归', en: 'Bilingual Test' },
  subtitle: { zh: '副标题', en: 'Subtitle' },
  theme: 'deep-space',
  layout: {
    type: 'row', gap: 12,
    children: [
      { type: 'kpi', id: 'k1', title: { zh: '访客', en: 'Visitors' }, value: 1286, unit: { zh: '人', en: 'visits' }, weight: 1 },
      { type: 'table', id: 't1', title: { zh: '明细', en: 'Details' }, weight: 1.4, scroll: 'none',
        columns: [{ key: 'name', label: { zh: '区域', en: 'Region' } }, { key: 'value', label: { zh: '数值', en: 'Value' } }],
        rows: [{ name: { zh: '北京', en: 'Beijing' }, value: 86 }, { name: { zh: '上海', en: 'Shanghai' }, value: 74 }] },
    ],
  },
}

const I18N_SCRIPT = `
<pre id="state-test-result" hidden></pre>
<script>
(function () {
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function write(v) { var el = document.getElementById('state-test-result'); if (el) el.textContent = JSON.stringify(v); }
  (async function () {
    var result = { errors: window.__SCREEN_ERRORS__ || [] };
    try {
      await sleep(700);
      var btn = document.querySelector('[data-axis="locale"][data-value="en"]');
      if (!btn) throw new Error('找不到语言切换按钮');
      var sawSwap = false;
      var stage = document.getElementById('stage');
      var observer = new MutationObserver(function () { if (stage.classList.contains('is-state-swap')) sawSwap = true; });
      observer.observe(stage, { attributes: true, attributeFilter: ['class'] });
      btn.click();
      await sleep(650);
      observer.disconnect();
      result.en = {
        lang: document.documentElement.lang,
        dataLocale: document.documentElement.getAttribute('data-locale'),
        title: (document.getElementById('screen-title') || {}).textContent || '',
        widgetText: (document.getElementById('screen-widgets') || {}).textContent || '',
        hash: decodeURIComponent(location.hash),
        active: btn.classList.contains('is-active'),
        noShake: !sawSwap && !stage.classList.contains('is-state-swap'),
      };
      document.querySelector('[data-axis="locale"][data-value="zh"]').click();
      await sleep(500);
      result.zh = {
        title: (document.getElementById('screen-title') || {}).textContent || '',
        widgetText: (document.getElementById('screen-widgets') || {}).textContent || '',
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

const LAZY_SPEC = {
  version: '1.0',
  title: '大状态按需加载回归',
  theme: 'deep-space',
  state: {
    axes: {
      region: {
        control: 'segment', label: '区域', default: 'R0',
        options: Array.from({ length: 6 }, (_, i) => ({
          value: `R${i}`, label: `区域 ${i}`, widgets: { k1: { title: `区域 ${i} 指标`, value: 100 + i } },
        })),
      },
      period: {
        control: 'segment', label: '周期', default: 'P0',
        options: Array.from({ length: 6 }, (_, i) => ({ value: `P${i}`, label: `周期 ${i}` })),
      },
    },
  },
  layout: {
    type: 'row', gap: 12,
    children: [
      { type: 'kpi', id: 'k1', title: '核心指标', value: 100, unit: '个', weight: 1 },
      { type: 'list', id: 'l1', title: '实时事件', weight: 1, items: [{ level: 'info', time: '09:00', text: '事件 A' }] },
    ],
  },
}

const LAZY_SCRIPT = `
<pre id="state-test-result" hidden></pre>
<script>
(function () {
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function write(v) { var el = document.getElementById('state-test-result'); if (el) el.textContent = JSON.stringify(v); }
  (async function () {
    var result = { errors: window.__SCREEN_ERRORS__ || [] };
    try {
      await sleep(400);
      var payload = window.__SCREEN_STATE__;
      result.before = {
        hasLazy: !!(payload && payload.lazyState),
        inlineStates: Object.keys((payload && payload.states) || {}).length,
        loaded: !!(window.__SCREEN_STATE_LAZY__ && window.__SCREEN_STATE_LAZY__.loaded),
      };
      var btn = document.querySelector('[data-axis="region"][data-value="R5"]');
      if (!btn) throw new Error('找不到区域按钮 R5');
      btn.click();
      await sleep(1000);
      result.after = {
        loaded: !!(window.__SCREEN_STATE_LAZY__ && window.__SCREEN_STATE_LAZY__.loaded),
        statesCount: Object.keys((payload && payload.states) || {}).length,
        titleUpdated: /区域 5 指标/.test(document.getElementById('screen-widgets').innerHTML),
        active: btn.classList.contains('is-active'),
        hash: decodeURIComponent(location.hash),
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

async function runPage(chrome, dir, name, spec, script, { still = false, timeoutMs = 30000 } = {}) {
  const html = renderHtml(spec).html
  const idx = html.lastIndexOf('</body>')
  const injected = idx >= 0 ? html.slice(0, idx) + script + html.slice(idx) : html + script
  const file = path.join(dir, `${name}.html`)
  fs.writeFileSync(file, injected)
  const url = pathToFileURL(file).href + (still ? '?still' : '')
  let lastError = null
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const raw = await withCdpPage({ chrome, url, width: 1600, height: 900, timeoutMs }, async ({ evaluate, sleep }) => {
        const deadline = Date.now() + timeoutMs
        while (Date.now() < deadline) {
          const text = await evaluate(`(document.getElementById('state-test-result') || {}).textContent || ''`)
          if (text && String(text).trim()) return String(text)
          await sleep(100)
        }
        throw new Error(`${name}: 页面没有输出交互测试结果`)
      })
      return JSON.parse(raw)
    }
    catch (e) {
      lastError = e
    }
  }
  throw lastError || new Error(`${name}: 浏览器交互测试失败`)
}

async function main() {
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
        const res = await runPage(chrome, dir, 'state', STATE_SPEC, STATE_SCRIPT)
        if (res.error) throw new Error(res.error)
        if (!res.pageSwitch?.sawEnter) throw new Error(`切页未观察到 is-page-enter：${JSON.stringify(res.pageSwitch)}`)
        if (!(res.pageSwitch?.flip >= 1)) throw new Error(`切页应有共享元素 FLIP 过渡：${JSON.stringify(res.pageSwitch)}`)
        if (!res.pageSwitch?.activeB || !res.pageSwitch?.titleB || !res.pageSwitch?.hashHasPageB || !res.pageSwitch?.enterCleared) {
          throw new Error(`切页状态不正确：${JSON.stringify(res.pageSwitch)}`)
        }
        if (!res.period?.hash || !res.period?.titleDay || !res.period?.noShake) throw new Error(`周期筛选（非页面 tab）状态/无晃动不正确：${JSON.stringify(res.period)}`)
        if (!res.drill?.hashGuangdong || !res.drill?.backVisible || !res.drill?.scopeText.includes('广东')) {
          throw new Error(`下钻联动不正确：${JSON.stringify(res.drill)}`)
        }
        if (!res.back?.hashNation || !res.back?.scopeHidden) throw new Error(`返回全国不正确：${JSON.stringify(res.back)}`)
        if (Array.isArray(res.errors) && res.errors.length) throw new Error(`浏览器运行错误：${JSON.stringify(res.errors)}`)

        const localRes = await runPage(chrome, dir, 'local', LOCAL_SPEC, LOCAL_SCRIPT, { still: true })
        if (localRes.error) throw new Error(localRes.error)
        if (localRes.local?.initial !== 'categories' || !localRes.local?.backHidden || localRes.local?.afterTab !== 'skill' || localRes.local?.activePane !== 'skill' || !localRes.local?.backVisible || localRes.local?.afterBack !== 'categories') {
          throw new Error(`localState 面板切换不正确：${JSON.stringify(localRes.local)}`)
        }
        if (Array.isArray(localRes.errors) && localRes.errors.length) throw new Error(`localState 浏览器运行错误：${JSON.stringify(localRes.errors)}`)

        const i18nRes = await runPage(chrome, dir, 'i18n', I18N_SPEC, I18N_SCRIPT)
        if (i18nRes.error) throw new Error(i18nRes.error)
        if (i18nRes.en?.title !== 'Bilingual Test' || !i18nRes.en?.widgetText?.includes('Visitors') || !i18nRes.en?.widgetText?.includes('Beijing') || !i18nRes.en?.widgetText?.includes('Region')
          || i18nRes.en?.lang !== 'en' || i18nRes.en?.dataLocale !== 'en' || !i18nRes.en?.active || !i18nRes.en?.hash?.includes('locale=en') || !i18nRes.en?.noShake) {
          throw new Error(`中英双语切换不正确：${JSON.stringify(i18nRes.en)}`)
        }
        if (i18nRes.zh?.title !== '双语回归' || !i18nRes.zh?.widgetText?.includes('访客') || !i18nRes.zh?.widgetText?.includes('北京')) {
          throw new Error(`切回中文不正确：${JSON.stringify(i18nRes.zh)}`)
        }
        if (Array.isArray(i18nRes.errors) && i18nRes.errors.length) throw new Error(`i18n 浏览器运行错误：${JSON.stringify(i18nRes.errors)}`)

        const lazyRes = await runPage(chrome, dir, 'lazy', LAZY_SPEC, LAZY_SCRIPT, { still: true })
        if (lazyRes.error) throw new Error(lazyRes.error)
        if (!lazyRes.before?.hasLazy || lazyRes.before?.inlineStates !== 1 || lazyRes.before?.loaded) {
          throw new Error(`大状态首屏不满足按需加载：${JSON.stringify(lazyRes.before)}`)
        }
        if (!lazyRes.after?.loaded || lazyRes.after?.statesCount !== 36 || !lazyRes.after?.titleUpdated || !lazyRes.after?.active || !lazyRes.after?.hash?.includes('region=R5')) {
          throw new Error(`大状态切换/懒加载不正确：${JSON.stringify(lazyRes.after)}`)
        }
        if (Array.isArray(lazyRes.errors) && lazyRes.errors.length) throw new Error(`懒加载浏览器运行错误：${JSON.stringify(lazyRes.errors)}`)
        console.log(`✓ 有状态交互浏览器回归（切页动画 / 筛选 / 下钻返回 / localState / 中英双语 / 大状态按需加载）· ${path.basename(chrome)}`)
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
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(`✗ 有状态交互浏览器测试失败：${err.message}`)
    process.exit(1)
  })
