#!/usr/bin/env node
/**
 * CDP 交互冒烟：打开生成页面，逐个点击顶栏 segment 状态选项，检查 hash / 选中态 / 渲染面 / console 错误。
 * stdin：{ chrome, htmlPath, width, height, waitMs }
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
  const url = `${pathToFileURL(path.resolve(cfg.htmlPath)).href}?still`
  const width = Number(cfg.width) || 1920
  const height = Number(cfg.height) || 1080
  const waitMs = Number.isFinite(Number(cfg.waitMs)) ? Number(cfg.waitMs) : 350
  return await withCdpPage({ chrome: cfg.chrome, url, width, height, timeoutMs: 30000 }, async ({ evaluate, sleep, consoleErrors }) => {
    await sleep(waitMs)
    const data = await evaluate(`(async () => {
      function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
      var groups = {};
      var btns = document.querySelectorAll('.screen-header .seg-btn[data-axis][data-value]');
      for (var i = 0; i < btns.length; i += 1) {
        var b = btns[i];
        if (b.hidden) continue;
        var ax = b.getAttribute('data-axis');
        if (!groups[ax]) groups[ax] = [];
        if (!groups[ax].some(function (x) { return x.value === b.getAttribute('data-value'); })) {
          groups[ax].push({ value: b.getAttribute('data-value'), el: b });
        }
      }
      var steps = [];
      var axes = Object.keys(groups);
      for (var a = 0; a < axes.length; a += 1) {
        var axis = axes[a];
        var list = groups[axis];
        for (var v = 0; v < list.length; v += 1) {
          var item = list[v];
          // 重新查找当前按钮，避免切页/重渲染后旧节点失效
          var current = document.querySelector('.screen-header .seg-btn[data-axis="' + axis + '"][data-value="' + item.value + '"]');
          if (!current || current.hidden) continue;
          if (current.classList.contains('is-active')) continue;
          var beforeHash = decodeURIComponent(location.hash || '');
          try { current.click(); } catch (err) { steps.push({ axis: axis, value: item.value, pass: false, error: String(err && err.message || err) }); continue; }
          await wait(axis === 'page' ? 520 : 220);
          var afterHash = decodeURIComponent(location.hash || '');
          var active = document.querySelector('.screen-header .seg-btn[data-axis="' + axis + '"][data-value="' + item.value + '"]');
          var visibleWidgets = document.querySelectorAll('#screen-widgets .w:not([hidden]), #stage .w:not([hidden])').length;
          var hashOk = afterHash.indexOf(axis + '=' + item.value) >= 0;
          var activeOk = !!(active && active.classList.contains('is-active'));
          steps.push({
            axis: axis, value: item.value, pass: hashOk && activeOk && visibleWidgets > 0,
            beforeHash: beforeHash, afterHash: afterHash, hashOk: hashOk, activeOk: activeOk, visibleWidgets: visibleWidgets
          });
        }
      }
      var localStates = [];
      var roots = document.querySelectorAll('.local-state');
      for (var r = 0; r < roots.length; r += 1) {
        var root = roots[r];
        var widget = root.closest ? root.closest('.w') : null;
        var widgetId = widget ? (widget.getAttribute('data-id') || '') : '';
        var tabs = root.querySelectorAll('[data-ls-go]');
        var defaultValue = root.getAttribute('data-ls-default') || '';
        var tabValues = [];
        for (var t = 0; t < tabs.length; t += 1) tabValues.push(tabs[t].getAttribute('data-ls-go'));
        for (var tv = 0; tv < tabValues.length; tv += 1) {
          var tabVal = tabValues[tv];
          if (tabVal === defaultValue) continue;
          var btn = root.querySelector('[data-ls-go="' + tabVal + '"]');
          if (!btn) continue;
          btn.click();
          await wait(120);
          var activeVal = root.getAttribute('data-ls-active');
          var pane = root.querySelector('[data-ls-pane="' + tabVal + '"]');
          var paneOk = !!(pane && pane.classList.contains('is-active') && pane.getAttribute('aria-hidden') === 'false');
          var backBtn = root.querySelector('[data-ls-back]');
          var backOk = !!backBtn;
          var backWorked = false;
          if (backBtn && !backBtn.hidden) {
            backBtn.click();
            await wait(100);
            backWorked = root.getAttribute('data-ls-active') === defaultValue;
          } else {
            backWorked = true;
          }
          localStates.push({
            widgetId: widgetId, value: tabVal, pass: activeVal === tabVal && paneOk && backOk && backWorked,
            active: activeVal, paneOk: paneOk, backWorked: backWorked
          });
        }
      }
      return { axes: axes, steps: steps, localStates: localStates };
    })()`)
    return { ok: true, ...data, consoleErrors }
  })
}

run()
  .then(result => { process.stdout.write(JSON.stringify(result)) })
  .catch(err => {
    process.stdout.write(JSON.stringify({ ok: false, error: err.message, steps: [], consoleErrors: [] }))
    process.exitCode = 1
  })
