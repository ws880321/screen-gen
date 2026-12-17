/**
 * 可选交互运行时：只带 `interaction` 配置的页面才会内联，保证普通页面字节不变。
 * 负责 deepLink（排序/分页/选中项进 URL）、crossFilter 点击联动、multiSelect 多选对比、
 * embed/kiosk 模式与键盘方向键切页签。
 */

import { interactionConfig } from './interaction.mjs'

export function interactionTag(spec) {
  const cfg = interactionConfig(spec)
  if (!cfg) return ''
  const json = JSON.stringify(cfg).replace(/</g, '\\u003c')
  return `<script>window.__SCREEN_INTERACTION__=${json};${INTERACTION_JS}</script>`
}

export const INTERACTION_JS = `
(function () {
  var cfg = window.__SCREEN_INTERACTION__ || null;
  if (!cfg) return;
  var doc = document;
  var hashLock = false;

  function ensureStyle() {
    if (doc.getElementById('screen-interaction-style')) return;
    var style = doc.createElement('style');
    style.id = 'screen-interaction-style';
    style.textContent =
      '.is-embed .screen-header,.is-embed .header-band,.is-embed .screen-footer,.is-embed .screen-shell-nav,.is-embed .screen-shell-bottom{display:none!important}'
      + 'body.is-embed{background:transparent!important}'
      + '.compare-tray{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483000;display:flex;align-items:center;gap:10px;padding:8px 14px;border-radius:10px;font:12px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#eaf3ff;background:rgba(6,14,28,.92);border:1px solid rgba(79,216,255,.4);box-shadow:0 10px 30px rgba(0,0,0,.4)}'
      + '.compare-tray[hidden]{display:none}'
      + '.compare-tray button{font:inherit;color:inherit;background:none;border:1px solid rgba(255,255,255,.25);border-radius:6px;padding:2px 8px;cursor:pointer}'
      + '.rank-row.is-compared,.tbl-row.is-compared,.list-item.is-compared,.status-card.is-compared{box-shadow:inset 2px 0 0 var(--accent,#4fd8ff);background-color:rgba(79,216,255,.12)!important}';
    (doc.head || doc.documentElement).appendChild(style);
  }

  function parseHash() {
    var pairs = [];
    var raw = String(location.hash || '').slice(1);
    if (!raw) return pairs;
    raw.split('&').forEach(function (part) {
      if (!part) return;
      var idx = part.indexOf('=');
      var key = idx < 0 ? part : part.slice(0, idx);
      var value = idx < 0 ? '' : part.slice(idx + 1);
      try { pairs.push([decodeURIComponent(key), decodeURIComponent(value.replace(/\\+/g, ' '))]); }
      catch (err) { pairs.push([key, value]); }
    });
    return pairs;
  }

  function hashGet(key) {
    var pairs = parseHash();
    for (var i = pairs.length - 1; i >= 0; i -= 1) if (pairs[i][0] === key) return pairs[i][1];
    return null;
  }

  function hashSet(key, value) {
    if (hashLock) return;
    var pairs = parseHash();
    var found = false;
    var out = [];
    pairs.forEach(function (pair) {
      if (pair[0] === key) {
        if (value !== null && !found) { out.push([key, String(value)]); found = true; }
      }
      else out.push(pair);
    });
    if (value !== null && !found) out.push([key, String(value)]);
    var next = out.map(function (pair) { return encodeURIComponent(pair[0]) + '=' + encodeURIComponent(pair[1]); }).join('&');
    if (next === String(location.hash || '').slice(1)) return;
    try { history.replaceState(null, '', next ? '#' + next : location.pathname + location.search); }
    catch (err) { location.hash = next; }
  }

  function checkboxFor(child) {
    return child && child.closest ? child.closest('[data-id]') : null;
  }

  /* ---------- 行内联动：点击/悬停让同组组件高亮 ---------- */
  function decorateLinkKeys() {
    if (!cfg.crossFilter) return;
    var groups = doc.querySelectorAll('[data-link-group]');
    for (var i = 0; i < groups.length; i += 1) {
      var rows = groups[i].querySelectorAll('.rank-row,.tbl-row,.list-item,.status-card');
      for (var r = 0; r < rows.length; r += 1) {
        var row = rows[r];
        if (row.getAttribute('data-link-key') !== null) continue;
        var key = row.getAttribute('data-drill-value') || '';
        if (!key) {
          var nameEl = row.querySelector('.rank-name,.status-name,.tbl-cell,.x');
          key = nameEl ? String(nameEl.textContent || '').trim().split('\\n')[0] : '';
          if (key && key.indexOf('：') >= 0) key = key.slice(key.indexOf('：') + 1);
        }
        if (key) row.setAttribute('data-link-key', key);
      }
    }
  }

  function setGroupActive(group, key) {
    var sections = doc.querySelectorAll('[data-link-group]');
    for (var i = 0; i < sections.length; i += 1) {
      var section = sections[i];
      if (section.getAttribute('data-link-group') !== group) continue;
      var cells = section.querySelectorAll('[data-link-key]');
      for (var c = 0; c < cells.length; c += 1) {
        cells[c].classList.toggle('is-linked', !!key && cells[c].getAttribute('data-link-key') === key);
      }
      var el = section.querySelector('.echart');
      if (!el || !window.__SCREEN_GET_CHART__) continue;
      var inst = window.__SCREEN_GET_CHART__(el.id);
      if (!inst) continue;
      try {
        inst.dispatchAction({ type: key ? 'downplay' : 'downplay', seriesIndex: 0 });
        if (!key) continue;
        var option = inst.getOption();
        var data = (option.series && option.series[0] && option.series[0].data) || [];
        for (var j = 0; j < data.length; j += 1) {
          if (String(data[j] && data[j].name) === String(key)) {
            inst.dispatchAction({ type: 'highlight', seriesIndex: 0, dataIndex: j });
            break;
          }
        }
      }
      catch (err) { /* 图表未就绪时忽略 */ }
    }
  }

  var activeCross = {};
  function bindCrossFilter() {
    if (!cfg.crossFilter) return;
    var group = cfg.crossFilter.group || 'main';
    var sections = doc.querySelectorAll('[data-link-group]');
    for (var i = 0; i < sections.length; i += 1) {
      var section = sections[i];
      if (section.getAttribute('data-link-group') !== group) continue;
      if (section.__crossBound) continue;
      section.__crossBound = true;
      section.addEventListener('click', function (event) {
        var cell = event.target && event.target.closest ? event.target.closest('[data-link-key]') : null;
        if (!cell) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        var key = cell.getAttribute('data-link-key');
        activeCross[group] = activeCross[group] === key ? '' : key;
        setGroupActive(group, activeCross[group]);
      });
    }
    // 图表点击：绑定到 ECharts 实例
    var widgets = doc.querySelectorAll('[data-id]');
    for (var w = 0; w < widgets.length; w += 1) {
      var widget = widgets[w];
      if (widget.getAttribute('data-link-group') !== group) continue;
      var el = widget.querySelector('.echart');
      if (!el || !window.__SCREEN_GET_CHART__) continue;
      var inst = window.__SCREEN_GET_CHART__(el.id);
      if (!inst || inst.__crossBound) continue;
      inst.__crossBound = true;
      inst.on('click', function (params) {
        if (!params || params.name == null) return;
        var key = String(params.name);
        activeCross[group] = activeCross[group] === key ? '' : key;
        setGroupActive(group, activeCross[group]);
      });
    }
  }

  /* ---------- deepLink：表格排序 / 媒体分页 / 地图指标 ---------- */
  function restoreSort(widgetId, spec) {
    var widget = doc.querySelector('[data-id="' + widgetId + '"]');
    if (!widget) return;
    var parts = String(spec || '').split(':');
    var index = Number(parts[0]);
    var dir = parts[1] === 'desc' ? 'desc' : 'asc';
    if (!isFinite(index)) return;
    var header = widget.querySelector('[data-sort-index="' + index + '"]');
    if (!header) return;
    if (header.getAttribute('data-sort-dir') === dir) return;
    hashLock = true;
    header.click();
    if (header.getAttribute('data-sort-dir') !== dir) header.click();
    hashLock = false;
  }

  function restoreFromHash() {
    if (!cfg.deepLink) return;
    var pairs = parseHash();
    hashLock = true;
    pairs.forEach(function (pair) {
      var key = pair[0];
      var value = pair[1];
      if (key.indexOf('sort.') === 0) restoreSort(key.slice(5), value);
      else if (key.indexOf('page.') === 0) {
        var btn = doc.querySelector('[data-id="' + key.slice(5) + '"] [data-media-page="' + value + '"]');
        if (btn) btn.click();
      }
      else if (key.indexOf('metric.') === 0) {
        var m = doc.querySelector('[data-id="' + key.slice(7) + '"] [data-map-metric="' + value + '"]');
        if (m) m.click();
      }
      else if (key.indexOf('sel.') === 0) applySelection(key.slice(4), value.split(',').filter(Boolean));
    });
    hashLock = false;
  }

  function bindDeepLink() {
    if (!cfg.deepLink) return;
    doc.addEventListener('click', function (event) {
      var target = event.target;
      if (!target || !target.closest) return;
      var head = target.closest('[data-sort-key]');
      if (head) {
        var widget = head.closest('[data-id]');
        if (!widget) return;
        var id = widget.getAttribute('data-id');
        setTimeout(function () {
          var dir = head.getAttribute('data-sort-dir') || 'asc';
          hashSet('sort.' + id, head.getAttribute('data-sort-index') + ':' + dir);
        }, 0);
        return;
      }
      var pageBtn = target.closest('[data-media-page]');
      if (pageBtn) {
        var wall = pageBtn.closest('[data-id]');
        if (wall) hashSet('page.' + wall.getAttribute('data-id'), pageBtn.getAttribute('data-media-page'));
        return;
      }
      var metricBtn = target.closest('[data-map-metric]');
      if (metricBtn) {
        var w = metricBtn.closest('[data-id]');
        if (w) hashSet('metric.' + w.getAttribute('data-id'), metricBtn.getAttribute('data-map-metric'));
      }
    }, true);
  }

  /* ---------- multiSelect：Ctrl/⌘ 点击多行，底部对比条 + URL 记忆 ---------- */
  var selection = {};
  function ensureTray() {
    var tray = doc.getElementById('compare-tray');
    if (tray) return tray;
    tray = doc.createElement('div');
    tray.id = 'compare-tray';
    tray.className = 'compare-tray';
    tray.hidden = true;
    doc.body.appendChild(tray);
    return tray;
  }
  function rowsOfWidget(widget) {
    return Array.prototype.slice.call(widget.querySelectorAll('.rank-row,.tbl-row,.list-item,.status-card'));
  }
  function updateTray() {
    var tray = ensureTray();
    var keys = Object.keys(selection);
    var total = 0;
    keys.forEach(function (id) { total += (selection[id] || []).length; });
    if (!total) { tray.hidden = true; return; }
    tray.hidden = false;
    tray.innerHTML = '';
    var text = doc.createElement('span');
    var items = [];
    keys.forEach(function (id) {
      (selection[id] || []).forEach(function (index) {
        var widget = doc.querySelector('[data-id="' + id + '"]');
        var row = widget ? rowsOfWidget(widget)[Number(index)] : null;
        if (row) items.push((row.querySelector('.rank-name,.status-name,.tbl-cell,.x') || row).textContent.trim().slice(0, 18));
      });
    });
    text.textContent = '已选 ' + total + ' 项：' + items.join(' · ');
    var clear = doc.createElement('button');
    clear.type = 'button';
    clear.textContent = '清空';
    clear.setAttribute('data-compare-clear', '1');
    tray.appendChild(text);
    tray.appendChild(clear);
  }
  function applySelection(widgetId, indexes) {
    var widget = doc.querySelector('[data-id="' + widgetId + '"]');
    if (!widget) return;
    var max = (cfg.multiSelect && cfg.multiSelect.max) || 4;
    var picked = indexes.map(Number).filter(function (n) { return isFinite(n) && n >= 0; }).slice(0, max);
    selection[widgetId] = picked;
    var rows = rowsOfWidget(widget);
    rows.forEach(function (row, index) { row.classList.toggle('is-compared', picked.indexOf(index) >= 0); });
    updateTray();
  }
  function bindMultiSelect() {
    if (!cfg.multiSelect) return;
    doc.addEventListener('click', function (event) {
      var target = event.target;
      if (!target || !target.closest) return;
      if (target.closest('[data-compare-clear]')) {
        Object.keys(selection).forEach(function (id) { hashSet('sel.' + id, null); });
        selection = {};
        var marked = doc.querySelectorAll('.is-compared');
        for (var i = 0; i < marked.length; i += 1) marked[i].classList.remove('is-compared');
        updateTray();
        return;
      }
      if (!(event.metaKey || event.ctrlKey || event.shiftKey)) return;
      var row = target.closest('.rank-row,.tbl-row,.list-item,.status-card');
      if (!row) return;
      var widget = row.closest('[data-id]');
      if (!widget) return;
      var id = widget.getAttribute('data-id');
      var index = rowsOfWidget(widget).indexOf(row);
      if (index < 0) return;
      event.preventDefault();
      event.stopPropagation();
      var list = (selection[id] || []).slice();
      var pos = list.indexOf(index);
      if (pos >= 0) list.splice(pos, 1);
      else {
        var max = (cfg.multiSelect && cfg.multiSelect.max) || 4;
        if (list.length >= max) list.shift();
        list.push(index);
      }
      applySelection(id, list);
      hashSet('sel.' + id, list.join(','));
    }, true);
  }

  /* ---------- embed / kiosk ---------- */
  function applyModes() {
    var search = String(location.search || '');
    var embed = cfg.embed || /(?:^|[?&])embed=1(?:&|$)/.test(search);
    if (embed) doc.body.classList.add('is-embed');
    var kioskOn = !!cfg.kiosk || /(?:^|[?&])kiosk=1(?:&|$)/.test(search);
    if (!kioskOn) return;
    var interval = (cfg.kiosk && cfg.kiosk.intervalMs) || 8000;
    setInterval(function () {
      if (doc.hidden) return;
      var groups = doc.querySelectorAll('.seg.is-center');
      var seg = groups[0] || doc.querySelector('.seg');
      if (!seg) return;
      var btns = Array.prototype.slice.call(seg.querySelectorAll('.seg-btn'));
      if (btns.length < 2) return;
      var index = 0;
      for (var i = 0; i < btns.length; i += 1) if (btns[i].classList.contains('is-active')) index = i;
      btns[(index + 1) % btns.length].click();
    }, interval);
  }

  /* ---------- 键盘方向键切换页签 ---------- */
  function bindKeyboard() {
    doc.addEventListener('keydown', function (event) {
      var key = event.key;
      if (!key || ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].indexOf(key) < 0) return;
      var target = event.target;
      if (!target || !target.closest) return;
      var seg = target.closest('.seg');
      if (!seg) return;
      var btns = Array.prototype.slice.call(seg.querySelectorAll('.seg-btn'));
      if (!btns.length) return;
      var index = btns.indexOf(target);
      if (index < 0) return;
      event.preventDefault();
      var next = index;
      if (key === 'Home') next = 0;
      else if (key === 'End') next = btns.length - 1;
      else if (key === 'ArrowRight' || key === 'ArrowDown') next = (index + 1) % btns.length;
      else next = (index - 1 + btns.length) % btns.length;
      btns[next].focus();
    });
  }

  function refresh() {
    ensureStyle();
    decorateLinkKeys();
    bindCrossFilter();
    updateTray();
  }

  function boot() {
    ensureStyle();
    applyModes();
    bindDeepLink();
    bindMultiSelect();
    bindKeyboard();
    refresh();
    restoreFromHash();
    // 状态切换后 DOM 被替换：重新装饰与绑定
    var prevOnState = window.__SCREEN_ON_STATE__;
    window.__SCREEN_ON_STATE__ = function (key) {
      if (typeof prevOnState === 'function') {
        try { prevOnState(key); } catch (err) { /* ignore */ }
      }
      setTimeout(refresh, 60);
    };
    window.addEventListener('hashchange', function () { setTimeout(restoreFromHash, 30); });
    setTimeout(refresh, 120);
    setTimeout(refresh, 600);
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 0); });
  else setTimeout(boot, 0);
})();`
