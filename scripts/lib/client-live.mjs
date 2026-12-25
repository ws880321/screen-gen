/**
 * 客户端 live 模式（P1）运行时。
 *
 * 静态产物内嵌初始快照；浏览器每 pollMs 拉一次同源接口，用「已解析的组件字段」
 * 增量更新 KPI / metrics / progress / text / rank / status / list / timeline / table
 * （table 仅 scroll:"none"），以及完整 ECharts option。
 * 支持 state：切换状态后通过 window.__SCREEN_ON_STATE__ 把最新 payload 重新贴到新 DOM。
 * 不在浏览器端跑 derive/bind，复杂屏请用 gateway 模式。
 *
 * 接口返回：
 *   {
 *     "asOf": "2026-12-08 09:30",
 *     "dataStatus": { "asOf": "...", "versionLabel": "..." },   // 可选
 *     "widgets": { "kpi-1": { "value": 42, "delta": 3.1 } },
 *     "charts": { "chart-1": { ...完整 ECharts option } }
 *   }
 */

export function clientLiveConfig(spec) {
  const live = spec?.live && typeof spec.live === 'object' ? spec.live : {}
  return {
    endpoint: live.endpoint || '',
    pollMs: Math.max(1000, Number(live.pollMs) || 60_000),
    // none：不发送同源 Cookie；其余按同源凭据请求
    credentials: live.auth === 'none' ? 'omit' : 'same-origin',
  }
}

export function clientLiveTag(spec) {
  const cfg = clientLiveConfig(spec)
  if (!cfg.endpoint) return ''
  const json = JSON.stringify(cfg).replace(/</g, '\\u003c')
  return `<script>window.__SCREEN_LIVE_CLIENT__=${json};${CLIENT_LIVE_JS}</script>`
}

export const CLIENT_LIVE_JS = `
(function () {
  var cfg = window.__SCREEN_LIVE_CLIENT__ || {};
  if (!cfg.endpoint) return;
  var pollMs = cfg.pollMs || 60000;
  var etag = null;
  var busy = false;
  var hasLive = false;
  var lastAsOf = null;
  var badge = null;
  var latest = null;
  var requestSeq = 0;
  var appliedSeq = 0;
  var applyTimer = null;
  var lastChartOptions = {};
  var liveStyleEl = null;
  var STATUS_TEXT = { online: '在线', running: '运行中', warning: '告警', error: '故障', offline: '离线', idle: '空闲' };
  var LEVEL_TEXT = { critical: '严重', major: '重要', minor: '次要', info: '提示' };
  var TL_TEXT = { done: '已完成', active: '进行中', pending: '待开始', error: '异常', warning: '警告' };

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
  function str(value) { return value == null ? '' : String(value); }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function safeToken(value) { return str(value).replace(/[^\\w-]/g, ''); }
  function parseLiveNumber(value) {
    if (typeof value === 'number') return isFinite(value) ? value : null;
    if (typeof value !== 'string') return null;
    var m = value.trim().replace(/,/g, '').match(/^(-?\d+(?:\.\d+)?)\s*(千|万|亿|[kKwW])?/);
    if (!m) return null;
    var n = Number(m[1]);
    if (!isFinite(n)) return null;
    var scales = { '千': 1e3, '万': 1e4, '亿': 1e8, k: 1e3, K: 1e3, w: 1e4, W: 1e4 };
    if (m[2]) n *= scales[m[2]];
    return n;
  }
  function formatNum(value) {
    return typeof value === 'number' && isFinite(value)
      ? value.toLocaleString('en-US', { maximumFractionDigits: 1 })
      : str(value);
  }

  function updateDelta(root, data) {
    var host = root.querySelector('.kpi');
    if (!host) return;
    var meta = host.querySelector('.kpi-meta');
    if (data.delta == null || !isFinite(Number(data.delta))) {
      if (meta) meta.remove();
      return;
    }
    var delta = Number(data.delta);
    var up = delta >= 0;
    var good;
    if (data.deltaTone === 'good') good = true;
    else if (data.deltaTone === 'bad') good = false;
    else if (data.deltaTone === 'neutral') good = null;
    else good = data.deltaGood === false ? !up : up;
    var tone = good === null ? 'neutral' : good ? 'is-good' : 'is-bad';
    if (!meta) { meta = document.createElement('div'); meta.className = 'kpi-meta'; host.appendChild(meta); }
    var span = meta.querySelector('.kpi-delta');
    if (!span) { span = document.createElement('span'); meta.insertBefore(span, meta.firstChild); }
    span.className = 'kpi-delta ' + tone;
    span.textContent = (up ? '▲' : '▼') + ' ' + Math.abs(delta) + str(data.deltaUnit || '%');
    var label = meta.querySelector('.kpi-delta-label');
    if (data.deltaLabel) {
      if (!label) { label = document.createElement('span'); label.className = 'kpi-delta-label'; meta.appendChild(label); }
      label.textContent = str(data.deltaLabel);
    }
    else if (label) { label.remove(); }
  }

  function liveStill() {
    if (document.documentElement.classList.contains('is-still')) return true;
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (err) { return false; }
  }
  function tweenLiveValue(target, from, to, finalText) {
    var isNode = target && target.nodeType === 3;
    var set = function (text) {
      if (isNode) target.nodeValue = text;
      else target.textContent = text;
    };
    if (liveStill() || !isFinite(from) || !isFinite(to) || from === to) { set(finalText); return; }
    var decimals = String(finalText).indexOf('.') >= 0
      ? String(finalText).split('.')[1].replace(/[^0-9]/g, '').length
      : 0;
    var start = null;
    var tick = function () {
      var now = Date.now();
      if (start === null) start = now;
      var p = Math.min(1, (now - start) / 460);
      var eased = 1 - Math.pow(1 - p, 3);
      set((from + (to - from) * eased).toFixed(decimals));
      if (p < 1) setTimeout(tick, 16);
      else set(finalText);
    };
    // setTimeout 在后台标签页 / 无头浏览器 / reduced-motion 兜底场景都能稳定推进
    tick();
  }
  function tweenLiveNumber(el, from, to, finalText) { tweenLiveValue(el, from, to, finalText); }

  function ensureLiveStyle() {
    if (liveStyleEl && liveStyleEl.isConnected) return liveStyleEl;
    liveStyleEl = document.createElement('style');
    liveStyleEl.id = 'screen-live-style';
    liveStyleEl.textContent = '.progress-bar i,.rank-bar i{transition:width .55s cubic-bezier(.16,1,.3,1)}'
      + '.live-updated{animation:liveFlash .55s ease}'
      + '@keyframes liveFlash{0%{box-shadow:inset 0 0 0 1px var(--accent)}100%{box-shadow:inset 0 0 0 1px transparent}}'
      + '.live-replaced{animation:liveIn .32s cubic-bezier(.16,1,.3,1) both}'
      + '@keyframes liveIn{from{opacity:.35;transform:translateY(3px)}to{opacity:1;transform:none}}'
      + 'html.is-still .live-updated,html.is-still .live-replaced{animation:none}'
      + '@media (prefers-reduced-motion:reduce){.progress-bar i,.rank-bar i{transition:none}.live-updated,.live-replaced{animation:none}}';
    (document.head || document.documentElement).appendChild(liveStyleEl);
    return liveStyleEl;
  }
  function flashLive(el, cls) {
    if (!el || !el.classList) return;
    el.classList.remove(cls);
    if (el.offsetWidth) void el.offsetWidth;
    el.classList.add(cls);
  }
  function canMergeChart(prev, next) {
    if (!prev || !next || typeof prev !== 'object' || typeof next !== 'object') return false;
    var a = prev.series, b = next.series;
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (var i = 0; i < a.length; i += 1) {
      var ta = a[i] && a[i].type, tb = b[i] && b[i].type;
      if (ta && tb && ta !== tb) return false;
    }
    if (prev.geo || next.geo || prev.radar || next.radar || prev.graph || next.graph) return false;
    return true;
  }

  function updateKpi(root, data) {
    if (data.title != null) {
      var label = root.querySelector('.kpi-label');
      if (label) label.textContent = str(data.title);
    }
    var value = root.querySelector('.kpi-value');
    if (!value) return;
    var empty = data.value === null;
    if (data.value !== undefined) {
      var b = value.querySelector('b');
      if (!b) { b = document.createElement('b'); value.insertBefore(b, value.firstChild); }
      b.removeAttribute('data-countup');
      var finalText = empty ? '--' : str(data.value);
      var prev = parseFloat(String(b.textContent || '').replace(/,/g, ''));
      var next = Number(data.value);
      // live 原地过渡：数字从旧值滚到新值，非数字/静态模式直接替换
      if (!empty && String(b.textContent) !== '--' && isFinite(prev) && isFinite(next) && b.textContent !== finalText) {
        tweenLiveNumber(b, prev, next, finalText);
      }
      else b.textContent = finalText;
    }
    if (data.unit !== undefined) {
      var unit = value.querySelector('.kpi-unit');
      if (data.unit && !empty) {
        if (!unit) { unit = document.createElement('span'); unit.className = 'kpi-unit'; value.appendChild(unit); }
        unit.textContent = str(data.unit);
      }
      else if (unit) { unit.remove(); }
    }
    var spark = root.querySelector('.kpi-spark');
    if (spark) spark.hidden = empty;
    var host = root.querySelector('.kpi');
    var meta = host ? host.querySelector('.kpi-meta') : null;
    if (empty) {
      var reason = data.emptyHint || data.emptyText || '暂无数据';
      if (!meta) { meta = document.createElement('div'); meta.className = 'kpi-meta'; host.appendChild(meta); }
      var deltaEl = meta.querySelector('.kpi-delta');
      if (deltaEl) deltaEl.remove();
      var emptyEl = meta.querySelector('.kpi-delta-label');
      if (!emptyEl) { emptyEl = document.createElement('span'); emptyEl.className = 'kpi-delta-label'; meta.appendChild(emptyEl); }
      emptyEl.classList.add('kpi-empty');
      emptyEl.textContent = str(reason);
      return;
    }
    if (meta) {
      var clearEmpty = meta.querySelector('.kpi-empty');
      if (clearEmpty) { clearEmpty.classList.remove('kpi-empty'); clearEmpty.textContent = ''; }
    }
    if (data.delta !== undefined) updateDelta(root, data);
  }

  function updateMetrics(root, data) {
    var host = root.querySelector('.metrics');
    if (!host || !Array.isArray(data.items)) return;
    ensureLiveStyle();
    var columns = Number(data.columns);
    if (!(isFinite(columns) && columns > 0)) columns = data.items.length > 6 ? 3 : 2;
    columns = Math.max(1, Math.min(6, Math.round(columns)));
    host.style.setProperty('--metric-columns', columns);
    var cells = host.querySelectorAll('.metric-cell');
    if (cells.length === data.items.length) {
      data.items.forEach(function (item, index) {
        var cell = cells[index];
        var empty = item.value === null || item.value === undefined;
        cell.classList.toggle('is-empty', empty);
        var main = cell.querySelector('.metric-main') || cell;
        var label = main.querySelector('.metric-label');
        if (label) label.textContent = str(item.label != null ? item.label : item.name);
        var value = main.querySelector('.metric-value');
        if (value) {
          var small = value.querySelector('small');
          if (!small) { small = document.createElement('small'); value.appendChild(small); }
          var textNode = value.firstChild && value.firstChild.nodeType === 3 ? value.firstChild : null;
          if (!textNode) { textNode = document.createTextNode(''); value.insertBefore(textNode, value.firstChild); }
          var finalText = empty ? '--' : str(item.value);
          var oldText = String(textNode.nodeValue || '');
          var prevNum = parseFloat(oldText.replace(/,/g, ''));
          var nextNum = Number(item.value);
          if (!empty && oldText !== '--' && oldText !== finalText && isFinite(prevNum) && isFinite(nextNum)) {
            tweenLiveValue(textNode, prevNum, nextNum, finalText);
          }
          else textNode.nodeValue = finalText;
          small.textContent = empty ? '' : str(item.unit);
        }
        var deltaEl = main.querySelector('.metric-delta');
        if (empty) {
          var note = str(data.emptyHint || data.emptyText || '暂无数据');
          if (!deltaEl) { deltaEl = document.createElement('div'); main.appendChild(deltaEl); }
          deltaEl.className = 'metric-delta is-empty';
          deltaEl.textContent = note;
        }
        else if (typeof item.delta === 'number' && isFinite(item.delta)) {
          var delta = item.delta;
          var good = item.deltaGood === false ? delta < 0 : delta > 0;
          var tone = delta === 0 ? 'flat' : good ? 'ok' : 'bad';
          var arrow = delta > 0 ? '▲' : delta < 0 ? '▼' : '·';
          if (!deltaEl) { deltaEl = document.createElement('div'); main.appendChild(deltaEl); }
          deltaEl.className = 'metric-delta is-' + tone;
          deltaEl.textContent = arrow + Math.abs(delta) + str(item.deltaUnit || '%');
        }
        else if (deltaEl) deltaEl.remove();
        flashLive(cell, 'live-updated');
      });
      return;
    }
    clear(host);
    data.items.forEach(function (item) {
      var empty = item.value === null || item.value === undefined;
      var cell = document.createElement('div'); cell.className = 'metric-cell' + (empty ? ' is-empty' : '');
      var label = document.createElement('div'); label.className = 'metric-label';
      label.textContent = str(item.label != null ? item.label : item.name);
      var value = document.createElement('div'); value.className = 'metric-value';
      value.textContent = empty ? '--' : str(item.value);
      var small = document.createElement('small'); small.textContent = empty ? '' : str(item.unit);
      value.appendChild(small);
      cell.appendChild(label);
      cell.appendChild(value);
      if (empty) {
        var note = document.createElement('div');
        note.className = 'metric-delta is-empty';
        note.textContent = str(data.emptyHint || data.emptyText || '暂无数据');
        cell.appendChild(note);
      }
      else if (typeof item.delta === 'number' && isFinite(item.delta)) {
        var delta = item.delta;
        var good = item.deltaGood === false ? delta < 0 : delta > 0;
        var tone = delta === 0 ? 'flat' : good ? 'ok' : 'bad';
        var arrow = delta > 0 ? '▲' : delta < 0 ? '▼' : '·';
        var dEl = document.createElement('div');
        dEl.className = 'metric-delta is-' + tone;
        dEl.textContent = arrow + Math.abs(delta) + str(item.deltaUnit || '%');
        cell.appendChild(dEl);
      }
      host.appendChild(cell);
    });
    flashLive(host, 'live-replaced');
  }

  function updateProgress(root, data) {
    var host = root.querySelector('.progress');
    if (!host || !Array.isArray(data.items)) return;
    ensureLiveStyle();
    var rows = host.querySelectorAll('.progress-row');
    if (rows.length === data.items.length) {
      data.items.forEach(function (item, index) {
        var row = rows[index];
        var value = Number(item.value) || 0;
        var max = isFinite(Number(item.max)) ? Number(item.max) : 100;
        var pct = Math.max(0, Math.min(100, max ? (value / max) * 100 : 0));
        var top = row.querySelector('.progress-top');
        if (top) {
          var spans = top.querySelectorAll('span');
          for (var si = 0; si < spans.length; si += 1) {
            if (!spans[si].classList.contains('progress-icon')) { spans[si].textContent = str(item.name); break; }
          }
          var valEl = top.querySelector('b');
          if (valEl) {
            var finalText = str(item.value) + str(item.unit);
            var prevNum = parseFloat(String(valEl.textContent || '').replace(/,/g, ''));
            var nextNum = Number(item.value);
            if (typeof item.value === 'number' && isFinite(prevNum) && isFinite(nextNum) && valEl.textContent !== finalText) {
              tweenLiveValue(valEl, prevNum, nextNum, finalText);
            }
            else valEl.textContent = finalText;
          }
          var pctEl = top.querySelector('.progress-pct');
          if (pctEl) pctEl.textContent = pct.toFixed(0) + '%';
        }
        var fill = row.querySelector('.progress-bar i');
        fill.style.width = pct.toFixed(1) + '%';
        flashLive(row, 'live-updated');
      });
      return;
    }
    clear(host);
    data.items.forEach(function (item, index) {
      var value = Number(item.value) || 0;
      var max = isFinite(Number(item.max)) ? Number(item.max) : 100;
      var pct = Math.max(0, Math.min(100, max ? (value / max) * 100 : 0));
      var row = document.createElement('div'); row.className = 'progress-row';
      var top = document.createElement('div'); top.className = 'progress-top';
      var name = document.createElement('span'); name.textContent = str(item.name);
      var val = document.createElement('b'); val.textContent = str(item.value) + str(item.unit);
      top.appendChild(name); top.appendChild(val);
      var bar = document.createElement('div'); bar.className = 'progress-bar';
      var fill = document.createElement('i');
      fill.style.width = pct.toFixed(1) + '%';
      fill.style.animationDelay = (index * 80) + 'ms';
      bar.appendChild(fill);
      row.appendChild(top); row.appendChild(bar);
      host.appendChild(row);
    });
    flashLive(host, 'live-replaced');
  }

  function updateText(root, data) {
    var block = root.querySelector('.text-block');
    if (!block || data.content === undefined) return;
    clear(block);
    String(data.content).split('\\n').forEach(function (line, index) {
      if (index) block.appendChild(document.createElement('br'));
      block.appendChild(document.createTextNode(line));
    });
  }

  function updateTable(root, data) {
    var tbl = root.querySelector('.tbl');
    var scroll = root.querySelector('.tbl-scroll');
    if (!tbl || !scroll || !Array.isArray(data.rows) || !Array.isArray(data.columns)) return;
    var columns = data.columns;
    tbl.style.setProperty('--cols', columns.map(function (c) {
      return Number.isFinite(c.width) ? c.width + 'px' : '1fr';
    }).join(' '));
    var head = root.querySelector('.tbl-head');
    if (head) {
      clear(head);
      columns.forEach(function (c) {
        var cell = document.createElement('span');
        var barHead = c.cell === 'bar';
        cell.className = 'tbl-cell' + (barHead ? ' is-num' : '');
        cell.style.textAlign = c.align || (barHead ? 'right' : 'left');
        cell.textContent = str(c.label != null ? c.label : c.key);
        head.appendChild(cell);
      });
    }
    clear(scroll);
    var maxByKey = {};
    columns.forEach(function (c) {
      if (c.cell !== 'bar') return;
      var explicit = Number(c.max);
      if (isFinite(explicit) && explicit > 0) { maxByKey[c.key] = explicit; return; }
      var max = 0;
      data.rows.forEach(function (row) {
        var n = parseLiveNumber(row[c.key]);
        if (n !== null && n > max) max = n;
      });
      maxByKey[c.key] = max > 0 ? max : 1;
    });
    var track = document.createElement('div');
    track.className = 'tbl-track';
    track.style.animation = 'none';
    data.rows.forEach(function (row) {
      var line = document.createElement('div');
      line.className = 'tbl-row';
      columns.forEach(function (c) {
        var bar = c.cell === 'bar';
        var cell = document.createElement('span');
        cell.className = 'tbl-cell' + (c.align === 'right' || bar ? ' is-num' : '') + (bar ? ' tbl-bar-cell' : '');
        cell.style.textAlign = c.align || (bar ? 'right' : 'left');
        cell.title = str(row[c.key]);
        if (bar) {
          var n = parseLiveNumber(row[c.key]);
          var max = maxByKey[c.key] || 1;
          var pct = n !== null ? Math.max(0, Math.min(100, (n / max) * 100)) : 0;
          var trackEl = document.createElement('span');
          trackEl.className = 'tbl-bar';
          trackEl.setAttribute('aria-hidden', 'true');
          var fill = document.createElement('i');
          fill.style.width = pct.toFixed(1) + '%';
          trackEl.appendChild(fill);
          var val = document.createElement('span');
          val.className = 'tbl-bar-val';
          val.textContent = str(row[c.key]);
          cell.appendChild(trackEl);
          cell.appendChild(val);
        }
        else cell.textContent = str(row[c.key]);
        line.appendChild(cell);
      });
      track.appendChild(line);
    });
    scroll.appendChild(track);
  }

  function updateRank(root, data) {
    var host = root.querySelector('.rank');
    if (!host || !Array.isArray(data.items)) return;
    ensureLiveStyle();
    var max = isFinite(Number(data.max))
      ? Number(data.max)
      : Math.max.apply(null, data.items.map(function (item) { return Number(item.value) || 0; }).concat([1]));
    var rows = host.querySelectorAll('.rank-row');
    if (rows.length === data.items.length) {
      data.items.forEach(function (item, index) {
        var row = rows[index];
        var pct = Math.max(2, Math.min(100, max ? ((Number(item.value) || 0) / max) * 100 : 0));
        var name = row.querySelector('.rank-name');
        if (name) { name.title = str(item.name); name.textContent = str(item.name); }
        var fill = row.querySelector('.rank-bar i');
        if (fill) fill.style.width = pct.toFixed(1) + '%';
        var val = row.querySelector('.rank-val');
        if (val) {
          var finalText = formatNum(item.value);
          var prevNum = parseFloat(String(val.textContent || '').replace(/,/g, ''));
          var nextNum = Number(item.value);
          if (typeof item.value === 'number' && isFinite(prevNum) && isFinite(nextNum) && val.textContent !== finalText && val.textContent !== '--') {
            tweenLiveValue(val, prevNum, nextNum, finalText);
          }
          else val.textContent = finalText;
        }
        flashLive(row, 'live-updated');
      });
      return;
    }
    clear(host);
    data.items.forEach(function (item, index) {
      var pct = Math.max(2, Math.min(100, max ? ((Number(item.value) || 0) / max) * 100 : 0));
      var row = document.createElement('div'); row.className = 'rank-row';
      var no = document.createElement('span'); no.className = 'rank-no'; no.textContent = String(index + 1);
      var name = document.createElement('span'); name.className = 'rank-name';
      name.title = str(item.name); name.textContent = str(item.name);
      var bar = document.createElement('span'); bar.className = 'rank-bar';
      var fill = document.createElement('i');
      fill.style.width = pct.toFixed(1) + '%';
      fill.style.animationDelay = (index * 60) + 'ms';
      bar.appendChild(fill);
      var val = document.createElement('span'); val.className = 'rank-val'; val.textContent = formatNum(item.value);
      row.appendChild(no); row.appendChild(name); row.appendChild(bar); row.appendChild(val);
      host.appendChild(row);
    });
    flashLive(host, 'live-replaced');
  }

  function updateStatus(root, data) {
    var host = root.querySelector('.status-grid');
    if (!host || !Array.isArray(data.items)) return;
    clear(host);
    data.items.forEach(function (item) {
      var status = item.status || 'idle';
      var label = STATUS_TEXT[status] || status;
      var card = document.createElement('div');
      card.className = 'status-card s-' + safeToken(status);
      var line = document.createElement('div'); line.className = 'status-line';
      var dot = document.createElement('span'); dot.className = 'dot';
      var name = document.createElement('span'); name.className = 'status-name'; name.textContent = str(item.name);
      var pill = document.createElement('span'); pill.className = 'status-pill'; pill.textContent = label;
      line.appendChild(dot); line.appendChild(name); line.appendChild(pill);
      var detail = document.createElement('div'); detail.className = 'status-detail';
      detail.textContent = str(item.detail || label);
      card.appendChild(line); card.appendChild(detail);
      host.appendChild(card);
    });
  }

  function updateList(root, data) {
    var host = root.querySelector('.list');
    if (!host || !Array.isArray(data.items)) return;
    clear(host);
    data.items.forEach(function (item) {
      var level = item.level || 'info';
      var label = LEVEL_TEXT[level] || level;
      var row = document.createElement('div');
      row.className = 'list-item ' + safeToken(level);
      var time = document.createElement('span'); time.className = 't'; time.textContent = str(item.time);
      var text = document.createElement('span'); text.className = 'x';
      var hide = document.createElement('span'); hide.className = 'v-hide'; hide.textContent = label + '：';
      text.appendChild(hide);
      text.appendChild(document.createTextNode(str(item.text)));
      row.appendChild(time); row.appendChild(text);
      host.appendChild(row);
    });
  }

  function updateTimeline(root, data) {
    var host = root.querySelector('.timeline');
    if (!host || !Array.isArray(data.items)) return;
    clear(host);
    data.items.forEach(function (item) {
      var status = item.status || 'pending';
      var label = TL_TEXT[status] || status;
      var row = document.createElement('div');
      row.className = 'tl-item ' + safeToken(status);
      var time = document.createElement('span'); time.className = 'tl-time'; time.textContent = str(item.time);
      var text = document.createElement('span'); text.className = 'tl-text';
      var hide = document.createElement('span'); hide.className = 'v-hide'; hide.textContent = label + '：';
      text.appendChild(hide);
      text.appendChild(document.createTextNode(str(item.text)));
      row.appendChild(time); row.appendChild(text);
      host.appendChild(row);
    });
  }

  function findWidget(id) {
    var nodes = document.querySelectorAll('[data-id]');
    for (var i = 0; i < nodes.length; i += 1) {
      if (nodes[i].getAttribute('data-id') === id) return nodes[i];
    }
    return null;
  }

  function applyWidget(id, patch) {
    var root = findWidget(id);
    if (!root || !patch || typeof patch !== 'object') return;
    if (root.querySelector('.kpi')) updateKpi(root, patch);
    else if (root.querySelector('.metrics')) updateMetrics(root, patch);
    else if (root.querySelector('.progress')) updateProgress(root, patch);
    else if (root.querySelector('.tbl')) updateTable(root, patch);
    else if (root.querySelector('.status-grid')) updateStatus(root, patch);
    else if (root.querySelector('.rank')) updateRank(root, patch);
    else if (root.querySelector('.timeline')) updateTimeline(root, patch);
    else if (root.querySelector('.list')) updateList(root, patch);
    else if (root.querySelector('.text-block')) updateText(root, patch);
  }

  function updateDataStatus(payload) {
    var el = document.getElementById('data-status');
    var meta = payload.dataStatus;
    if (!meta && payload.asOf) meta = { asOf: payload.asOf };
    if (!el || !meta) return;
    var parts = [];
    if (meta.asOf) parts.push('数据截至 ' + meta.asOf);
    if (meta.versionLabel || meta.version) parts.push(meta.versionLabel || meta.version);
    if (!parts.length) return;
    el.hidden = false;
    el.textContent = parts.join(' · ');
    if (meta.sources && meta.sources.length) {
      el.title = '来源：' + meta.sources.map(function (source) {
        return source.name + (source.latency ? '（' + source.latency + '）' : '');
      }).join(' · ');
    }
  }

  function apply(payload) {
    if (!payload || typeof payload !== 'object') return;
    ensureLiveStyle();
    hasLive = true;
    hide();
    latest = payload;
    if (payload.asOf) lastAsOf = payload.asOf;
    else if (payload.dataStatus && payload.dataStatus.asOf) lastAsOf = payload.dataStatus.asOf;
    updateDataStatus(payload);
    var widgets = payload.widgets || {};
    Object.keys(widgets).forEach(function (id) { applyWidget(id, widgets[id]); });
    var charts = payload.charts || {};
    Object.keys(charts).forEach(function (id) {
      var nextOption = charts[id];
      var get = window.__SCREEN_GET_CHART__;
      var elId = 'chart-' + id;
      var inst = get ? get(elId) : null;
      if (!inst || !nextOption) return;
      var merge = canMergeChart(lastChartOptions[id], nextOption);
      // 同结构图表用 merge 让 ECharts 原地补间；结构变化时退回全量替换
      inst.setOption(nextOption, merge ? { notMerge: false, lazyUpdate: false } : { notMerge: true });
      lastChartOptions[id] = nextOption;
      var chartEl = document.getElementById(elId);
      if (chartEl) flashLive(chartEl, 'live-updated');
    });
    window.__SCREEN_LIVE_APPLIED__ = (window.__SCREEN_LIVE_APPLIED__ || 0) + 1;
    window.__SCREEN_LIVE_LAST_ASOF__ = lastAsOf || null;
  }

  // 300ms 防抖：多个接口/状态切换在同一刷新窗口只重绘一次
  function schedule(payload) {
    latest = payload;
    hasLive = true;
    if (applyTimer) clearTimeout(applyTimer);
    applyTimer = setTimeout(function () {
      applyTimer = null;
      // requestId 竞态保护：只应用最后一次请求的数据
      if (latest && latest.__seq >= appliedSeq) apply(latest);
    }, 300);
  }

  function poll() {
    if (busy) return;
    busy = true;
    var seq = ++requestSeq;
    var controller = window.AbortController ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, 10000) : 0;
    var headers = {};
    if (etag) headers['If-None-Match'] = etag;
    fetch(cfg.endpoint, {
      cache: 'no-store',
      credentials: cfg.credentials || 'same-origin',
      headers: headers,
      signal: controller ? controller.signal : undefined,
    })
      .then(function (res) {
        if (res.status === 304) { hide(); return null; }
        if (!res.ok) throw new Error('HTTP ' + res.status);
        etag = res.headers.get('ETag') || etag;
        return res.json();
      })
      .then(function (payload) {
        if (!payload || seq < appliedSeq) return;
        appliedSeq = seq;
        payload.__seq = seq;
        schedule(payload);
      })
      .catch(function () {
        // 失败保留 last-good（DOM 不动），只显示 stale 角标
        if (hasLive) show('实时数据不可达，显示旧数据' + (lastAsOf ? ' · ' + lastAsOf : ''));
      })
      .then(function () {
        if (timer) clearTimeout(timer);
        busy = false;
      });
  }

  // 状态切换后把最新数据重新贴到新 DOM，避免新状态沿用上一状态的旧值
  window.__SCREEN_ON_STATE__ = function () {
    if (!latest) return;
    var stale = latest;
    setTimeout(function () { apply(stale); }, 0);
  };

  // 页面不可见时暂停轮询，回到前台立即补一次
  setInterval(function () { if (!document.hidden) poll(); }, pollMs);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) poll();
  });
  poll();
})();
`
