/**
 * 浏览器运行时。
 *
 * 普通大屏：注册地图 → 初始化图表 → 缩放 / 时钟 / 双击全屏。
 * 有 state 的大屏：额外接管状态切换（顶栏控件、地图/排行下钻、Esc、hash 深链），
 * 每次切换只替换变化的组件 HTML 并 setOption 图表补丁。
 *
 * 以函数源码形式内联到 HTML / Vue 产物，因此这里避免模板字符串和箭头函数。
 */
/**
 * KPI 数字滚动。单独导出，Vue 产物（不跑 bootScreen）也能复用。
 * 数值和前后缀在构建期拆好写进 data-*，这里只做缓动；
 * prefers-reduced-motion 下直接保留 HTML 里的最终值。
 */
export const COUNTUP_FN = `function animateCounts(root) {
  if (!root || !root.querySelectorAll) return;
  if (document.documentElement && document.documentElement.classList.contains('is-still')) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var fx = window.__SCREEN_FX__;
  if (fx && fx.countUp === false) return;
  var raf = window.requestAnimationFrame || function (fn) { setTimeout(function () { fn(Date.now()); }, 16); };
  var nodes = root.querySelectorAll('[data-countup]');
  for (var i = 0; i < nodes.length; i += 1) {
    (function (el) {
      var target = parseFloat(el.getAttribute('data-countup'));
      if (!isFinite(target)) return;
      var dec = parseInt(el.getAttribute('data-decimals'), 10) || 0;
      var prefix = el.getAttribute('data-prefix') || '';
      var suffix = el.getAttribute('data-suffix') || '';
      var duration = 620;
      var start = null;
      function frame(now) {
        if (start === null) start = now;
        var progress = Math.min(1, (now - start) / duration);
        var eased = 1 - Math.pow(1 - progress, 3);
        el.textContent = prefix + (target * eased).toFixed(dec) + suffix;
        if (progress < 1) raf(frame);
        else el.textContent = prefix + target.toFixed(dec) + suffix;
      }
      el.textContent = prefix + (0).toFixed(dec) + suffix;
      raf(frame);
    })(nodes[i]);
  }
}`

/**
 * 地图多字段 Tooltip。
 * option 会被 JSON.stringify 序列化，函数 formatter 留不住；构建期把字段写成
 * series[].data[].__tip 字符串数组，这里在 setOption 前补上真正的 formatter。
 * 单独导出，无状态 Vue 产物也能复用。
 */
export const MAP_TOOLTIP_FN = `function installMapTooltip(option) {
  if (!option || !option.series) return option;
  var hasTip = false;
  for (var i = 0; i < option.series.length; i += 1) {
    var data = option.series[i] && option.series[i].data;
    if (!data) continue;
    for (var j = 0; j < data.length; j += 1) {
      if (data[j] && data[j].__tip && data[j].__tip.length) { hasTip = true; break; }
    }
    if (hasTip) break;
  }
  if (!hasTip) return option;
  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  option.tooltip = option.tooltip || {};
  option.tooltip.formatter = function (params) {
    if (!params) return '';
    if (params.seriesType === 'effectScatter') {
      var weight = params.value && params.value.length > 2 ? params.value[2] : '';
      return esc(params.name) + '<br/>' + (weight == null ? '' : esc(weight));
    }
    if (params.data && params.data.__tip && params.data.__tip.length) {
      var html = '<strong>' + esc(params.name) + '</strong>';
      for (var k = 0; k < params.data.__tip.length; k += 1) {
        html += '<br/>' + esc(params.data.__tip[k]);
      }
      return html;
    }
    return esc(params.name) + '<br/>' + (params.value == null ? '' : esc(params.value));
  };
  return option;
}`

export const RUNTIME_FN = COUNTUP_FN + MAP_TOOLTIP_FN + `
function bootScreen(options) {
  var opts = options || {};
  var payload = opts.payload || null;
  // 构建期写死的效果开关：carouselMs=0 关闭自动轮播，countUp=false 时 KPI 直接显示终值
  var FX = (payload && payload.fxConfig) || window.__SCREEN_FX__
    || { level: 'standard', carouselMs: 3600, countUp: true };
  var echarts = opts.echarts || window.echarts;
  var doc = document;
  var stage = doc.getElementById('stage');
  // ?still / ?static：关掉进场、扫光、表格滚动等装饰动效，便于截图与低端设备
  if (/(^|[?&])(still|static)(=1|=true)?(&|$)/.test(String(window.location.search || ''))) {
    doc.documentElement.classList.add('is-still');
  }
  var cleanupTasks = [];
  var charts = {};
  var carouselTimers = {};
  var mapMetricState = {};
  var tableSortState = {};
  // 客户端 live 模式通过这个钩子取图表实例做增量 setOption
  window.__SCREEN_GET_CHART__ = function (elId) { return charts[elId] || null; };

  function stopCarousel(elId) {
    if (carouselTimers[elId]) {
      clearInterval(carouselTimers[elId]);
      delete carouselTimers[elId];
    }
  }

  // 环形图切片、地图点位自动轮播高亮，静态画面也持续有焦点流动
  function startCarousel(elId, inst, option) {
    stopCarousel(elId);
    if (!FX || !FX.carouselMs) return;
    if (doc.documentElement.classList.contains('is-still')) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var series = (option && option.series) || [];
    var target = null;
    for (var i = 0; i < series.length; i += 1) {
      var s = series[i] || {};
      var count = (s.data || []).length;
      if (s.type === 'pie' && count > 1) { target = { seriesIndex: i, count: count, tip: true }; break; }
      if (s.type === 'effectScatter' && count > 1) { target = { seriesIndex: i, count: count, tip: false }; break; }
    }
    if (!target) return;
    var index = -1;
    carouselTimers[elId] = setInterval(function () {
      try {
        if (index >= 0) inst.dispatchAction({ type: 'downplay', seriesIndex: target.seriesIndex, dataIndex: index });
        index = (index + 1) % target.count;
        inst.dispatchAction({ type: 'highlight', seriesIndex: target.seriesIndex, dataIndex: index });
        if (target.tip) inst.dispatchAction({ type: 'showTip', seriesIndex: target.seriesIndex, dataIndex: index });
      } catch (err) { /* 实例销毁后忽略 */ }
    }, FX.carouselMs);
  }

  var baseCharts = {};
  var chartDrill = {};
  var chartStateAxis = {};
  var listeners = [];
  var tourController = null;

  // 大状态屏按需加载：非默认状态 / 图表补丁池 / 非基线组件池在构建期压成 gzip+b64，
  // 首次切到非默认状态时再异步解压并合并，首屏只解析默认状态
  var lazyStateLoaded = !(payload && payload.lazyState);
  var lazyStatePromise = null;

  function hasState(key) {
    if (!payload || !key) return false;
    if (payload.states && payload.states[key]) return true;
    return !!(payload.lazyState && Array.isArray(payload.stateKeys) && payload.stateKeys.indexOf(key) >= 0);
  }

  function loadLazyState() {
    if (lazyStateLoaded) return Promise.resolve(true);
    if (lazyStatePromise) return lazyStatePromise;
    var cfg = payload && payload.lazyState;
    if (!cfg) { lazyStateLoaded = true; return Promise.resolve(true); }
    if (typeof DecompressionStream === 'undefined' || typeof Blob === 'undefined' || typeof Response === 'undefined' || typeof atob === 'undefined') {
      return Promise.reject(new Error('当前浏览器不支持 DecompressionStream，无法加载大屏状态数据'));
    }
    var bin = atob(cfg.data || '');
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    lazyStatePromise = new Response(
      new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    ).text().then(function (text) {
      var blob = JSON.parse(text);
      var extraStates = blob.states || {};
      for (var key in extraStates) payload.states[key] = extraStates[key];
      if (blob.chartPool) payload.chartPool = blob.chartPool;
      var extraWidgets = blob.widgetPool || {};
      for (var idx in extraWidgets) payload.widgetPool[Number(idx)] = extraWidgets[idx];
      lazyStateLoaded = true;
      lazyStatePromise = null;
      window.__SCREEN_STATE_LAZY__ = { loaded: true, count: cfg.count || 0 };
      return true;
    }, function (err) {
      lazyStatePromise = null;
      console.error('[screen-gen] 状态数据按需加载失败', err);
      throw err;
    });
    return lazyStatePromise;
  }

  function add(target, type, handler) {
    if (!target) return;
    target.addEventListener(type, handler);
    listeners.push([target, type, handler]);
  }

  // 快捷皮肤面板：默认隐藏，按键呼出；按钮复用 data-axis 委托切状态
  var skinCfg = payload && payload.skin;
  var skinPanel = skinCfg ? doc.getElementById(skinCfg.panelId || 'skin-panel') : null;
  var skinBackdrop = skinCfg ? doc.getElementById(skinCfg.backdropId || 'skin-backdrop') : null;
  var skinShortcut = null;
  var skinReturnFocus = null;

  function parseShortcut(text) {
    var parts = String(text || 'Shift+T').split('+').map(function (part) { return part.trim().toLowerCase(); }).filter(Boolean);
    var combo = { key: parts.length ? parts[parts.length - 1] : 't', shift: false, ctrl: false, alt: false, meta: false };
    for (var i = 0; i < parts.length - 1; i += 1) {
      if (parts[i] === 'shift') combo.shift = true;
      else if (parts[i] === 'ctrl' || parts[i] === 'control') combo.ctrl = true;
      else if (parts[i] === 'alt' || parts[i] === 'option') combo.alt = true;
      else if (parts[i] === 'meta' || parts[i] === 'cmd' || parts[i] === 'command') combo.meta = true;
    }
    return combo;
  }

  function shortcutMatches(event) {
    if (!skinShortcut) return false;
    var key = String(event.key || '').toLowerCase();
    var code = String(event.code || '').toLowerCase();
    var keyOk = key === skinShortcut.key || code === skinShortcut.key
      || (skinShortcut.key.length === 1 && key === skinShortcut.key);
    return keyOk
      && !!event.shiftKey === skinShortcut.shift
      && !!event.ctrlKey === skinShortcut.ctrl
      && !!event.altKey === skinShortcut.alt
      && !!event.metaKey === skinShortcut.meta;
  }

  function skinOpen() {
    if (!skinPanel || !skinPanel.hidden) return false;
    skinReturnFocus = doc.activeElement;
    skinPanel.hidden = false;
    if (skinBackdrop) skinBackdrop.hidden = false;
    var first = skinPanel.querySelector('.skin-swatch');
    if (first && first.focus) {
      try { first.focus(); } catch (err) { /* ignore */ }
    }
    return true;
  }

  function skinClose() {
    if (!skinPanel || skinPanel.hidden) return false;
    skinPanel.hidden = true;
    if (skinBackdrop) skinBackdrop.hidden = true;
    if (skinReturnFocus && skinReturnFocus.focus) {
      try { skinReturnFocus.focus(); } catch (err) { /* ignore */ }
    }
    skinReturnFocus = null;
    return true;
  }

  function skinToggle() {
    if (!skinPanel) return false;
    return skinPanel.hidden ? skinOpen() : skinClose();
  }

  if (skinCfg) skinShortcut = parseShortcut(skinCfg.shortcut);

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fail(elId, err) {
    var message = String(err && err.message ? err.message : err);
    window.__SCREEN_ERRORS__ = window.__SCREEN_ERRORS__ || [];
    window.__SCREEN_ERRORS__.push({ el: elId, message: message });
    console.error('[screen-gen] 图表渲染失败', elId, err);
    var el = doc.getElementById(elId);
    if (el) {
      el.innerHTML = '<div class="chart-error">图表渲染失败<br/><small>' + escapeHtml(message) + '</small></div>';
    }
  }

  // ?still / 系统「减少动态效果」下，ECharts 的入场、仪表指针、涟漪与飞线也要停，
  // 只靠 CSS 管不到 canvas 内部
  function prefersStill() {
    if (doc.documentElement.classList.contains('is-still')) return true;
    try {
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (err) { return false; }
  }

  function quiesceOption(option) {
    if (!option || !prefersStill()) return option;
    option.animation = false;
    option.animationDuration = 0;
    option.animationDurationUpdate = 0;
    var series = option.series || [];
    for (var i = 0; i < series.length; i += 1) {
      var s = series[i];
      if (!s) continue;
      // 特效散点默认渲染即持续涟漪，改为仅悬停时出现
      if (s.type === 'effectScatter') s.showEffectOn = 'emphasis';
      // 飞线效果层会一直流动，直接去掉
      if (s.type === 'lines') delete s.effect;
    }
    return option;
  }

  window.__SCREEN_ERRORS__ = window.__SCREEN_ERRORS__ || [];
  add(window, 'error', function (event) {
    window.__SCREEN_ERRORS__.push({ message: String(event.message || 'unknown error') });
  });

  function registerProvinceMap(adcode, geo) {
    if (!echarts) return false;
    try { echarts.registerMap('prov-' + adcode, geo); return true; }
    catch (err) {
      console.error('[screen-gen] 地市地图注册失败', adcode, err);
      return false;
    }
  }
  if (echarts && window.__CHINA_GEO__) {
    try { echarts.registerMap('china', window.__CHINA_GEO__); }
    catch (err) { console.error('[screen-gen] 地图注册失败', err); }
  }
  if (window.__GEO_PROVINCES__) {
    Object.keys(window.__GEO_PROVINCES__).forEach(function (adcode) {
      registerProvinceMap(adcode, window.__GEO_PROVINCES__[adcode]);
    });
  }
  if (window.__GEO_CUSTOM__) {
    Object.keys(window.__GEO_CUSTOM__).forEach(function (name) {
      try { echarts.registerMap('custom-' + name, window.__GEO_CUSTOM__[name]); }
      catch (err) { console.error('[screen-gen] 自定义地图注册失败', name, err); }
    });
  }

  var chartList = Array.isArray(window.__SCREEN_CHARTS__) ? window.__SCREEN_CHARTS__ : [];
  chartList.forEach(function (item) {
    baseCharts[item.el] = item.option;
    if (item.drill) chartDrill[item.el] = item.drill;
    if (item.stateAxis) chartStateAxis[item.el] = item.stateAxis;
  });

  function optionFor(stateKey, elId) {
    var base = baseCharts[elId];
    if (base === undefined) return undefined;
    var option = JSON.parse(JSON.stringify(base));
    var ops = stateKey && payload && payload.states[stateKey]
      && payload.states[stateKey].charts
      && payload.states[stateKey].charts[elId];
    if (typeof ops === 'string' && ops.charAt(0) === '@' && payload && Array.isArray(payload.chartPool)) {
      ops = payload.chartPool[Number(ops.slice(1))];
    }
    if (Array.isArray(ops)) {
      for (var i = 0; i < ops.length; i += 1) {
        var op = ops[i];
        var node = option;
        for (var p = 0; p < op.p.length - 1; p += 1) {
          if (node[op.p[p]] == null) node[op.p[p]] = {};
          node = node[op.p[p]];
        }
        var last = op.p[op.p.length - 1];
        if (op.d) delete node[last];
        else node[last] = op.v;
      }
    }
    return option;
  }

  var mapLoads = {};
  function ensureMap(mapName) {
    if (!mapName || mapName === 'china' || mapName.indexOf('prov-') !== 0) return Promise.resolve();
    var adcode = mapName.slice(5);
    var store = window.__GEO_PROVINCES__ || {};
    if (store[adcode]) {
      registerProvinceMap(adcode, store[adcode]);
      return Promise.resolve();
    }
    var geo = payload && payload.geo;
    if (!geo || geo.mode !== 'shared' || !geo.assetBase) {
      return Promise.reject(new Error('缺少地图数据 ' + mapName + '（内联模式未收录该省）'));
    }
    if (mapLoads[adcode]) return mapLoads[adcode];
    mapLoads[adcode] = new Promise(function (resolve, reject) {
      var script = doc.createElement('script');
      script.async = true;
      script.src = geo.assetBase + '/province-' + adcode + '.js';
      script.addEventListener('load', function () {
        var provided = window.__GEO_PROVINCES__ && window.__GEO_PROVINCES__[adcode];
        if (provided && registerProvinceMap(adcode, provided)) resolve();
        else reject(new Error('地图脚本未提供 ' + mapName));
      });
      script.addEventListener('error', function () {
        reject(new Error('地图脚本加载失败 ' + script.src));
      });
      doc.head.appendChild(script);
    });
    return mapLoads[adcode];
  }

  function mapNamesOf(option) {
    var names = [];
    if (!option) return names;
    if (option.series) {
      for (var i = 0; i < option.series.length; i += 1) {
        if (option.series[i] && option.series[i].map) names.push(option.series[i].map);
      }
    }
    if (Array.isArray(option.geo)) {
      for (var g = 0; g < option.geo.length; g += 1) {
        if (option.geo[g] && option.geo[g].map) names.push(option.geo[g].map);
      }
    }
    else if (option.geo && option.geo.map) names.push(option.geo.map);
    return names;
  }

  function ensureOptionMaps(option) {
    var names = mapNamesOf(option);
    if (!names.length) return Promise.resolve();
    var jobs = [];
    for (var i = 0; i < names.length; i += 1) jobs.push(ensureMap(names[i]));
    return Promise.all(jobs);
  }

  function bindChartDrill(elId, inst) {
    var drill = chartDrill[elId];
    // 状态切换可能替换地图组件 HTML 并重建实例；记实例而不是布尔值，
    // 否则新实例拿不到 click，切换系统后地图下钻会静默失效
    if (!drill || !inst || drill.bound === inst) return;
    drill.bound = inst;
    inst.on('click', function (params) {
      if (!payload) return;
      if (params.seriesType !== 'map') return;
      var rootAxis = axisByName[drill.axis];
      if (!rootAxis) return;
      // 已经切到省内底图时，点击的是城市；否则点是省份
      if (drill.child && String(values[rootAxis.name]) !== String(aggregateOf(rootAxis))) {
        var childAxis = axisByName[drill.child];
        if (!childAxis) return;
        var city = drillFromName(childAxis, params.name, values);
        if (city != null) setAxis(childAxis.name, city);
        return;
      }
      var province = drillFromName(rootAxis, params.name, values);
      if (province != null) setAxis(rootAxis.name, province);
    });
  }

  function shortRegionName(name) {
    return String(name || '').replace(/(壮族自治区|回族自治区|维吾尔自治区|特别行政区|自治区|自治州|地区|盟|省|市)$/, '')
  }

  function linkHighlight(name) {
    var short = shortRegionName(name)
    var rows = doc.querySelectorAll('[data-drill-value]')
    for (var i = 0; i < rows.length; i += 1) {
      var value = rows[i].getAttribute('data-drill-value')
      rows[i].classList.toggle('is-linked', !!short && shortRegionName(value) === short)
    }
  }

  function bindMapHover(inst) {
    if (!inst || inst.__mapHoverBound) return;
    inst.__mapHoverBound = true;
    inst.on('mouseover', function (params) {
      if (!params || params.seriesType !== 'map' || !params.name) return;
      linkHighlight(params.name);
    });
    inst.on('mouseout', function (params) {
      if (params && params.seriesType === 'map') linkHighlight('');
    });
    if (inst.getZr) {
      inst.getZr().on('globalout', function () { linkHighlight(''); });
    }
  }

  function linkGroupOf(el) {
    var section = el && el.closest ? el.closest('[data-link-group]') : null;
    return section ? section.getAttribute('data-link-group') : '';
  }

  function markLinkedCells(group, key, on) {
    var cells = doc.querySelectorAll('[data-link-key]');
    for (var i = 0; i < cells.length; i += 1) {
      var cell = cells[i];
      var owner = cell.closest('[data-link-group]');
      if (!owner || owner.getAttribute('data-link-group') !== group) continue;
      if (on && cell.getAttribute('data-link-key') === key) cell.classList.add('is-linked');
      else cell.classList.remove('is-linked');
    }
  }

  function highlightChartByKey(group, key, on) {
    var sections = doc.querySelectorAll('[data-link-group]');
    for (var i = 0; i < sections.length; i += 1) {
      var section = sections[i];
      if (section.getAttribute('data-link-group') !== group) continue;
      var el = section.querySelector('.echart');
      if (!el) continue;
      var inst = window.__SCREEN_GET_CHART__ ? window.__SCREEN_GET_CHART__(el.id) : null;
      if (!inst) continue;
      var option = inst.getOption();
      var data = (option.series && option.series[0] && option.series[0].data) || [];
      var index = -1;
      for (var j = 0; j < data.length; j += 1) {
        if (String(data[j].name) === String(key)) { index = j; break; }
      }
      if (index < 0) continue;
      inst.dispatchAction(on
        ? { type: 'highlight', seriesIndex: 0, dataIndex: index }
        : { type: 'downplay', seriesIndex: 0, dataIndex: index });
    }
  }

  function bindChartLink(el, inst) {
    var group = linkGroupOf(el);
    if (!group) return;
    inst.on('mouseover', function (params) {
      if (!params || params.name == null) return;
      markLinkedCells(group, params.name, true);
    });
    inst.on('mouseout', function () { markLinkedCells(group, '', false); });
    if (inst.getZr) inst.getZr().on('globalout', function () { markLinkedCells(group, '', false); });
  }

  function bindChartState(elId, inst) {
    var axisName = chartStateAxis[elId];
    if (!axisName || !inst || !payload || inst.__stateClickBound) return;
    if (!axisByName[axisName]) return;
    inst.__stateClickBound = true;
    inst.on('click', function (params) {
      var axis = axisByName[axisName];
      if (!axis) return;
      var value = axisValueOf(axis, params && params.name);
      if (value === null) return;
      // 再次点击当前类目回到聚合态（全部）
      if (String(values[axisName]) === String(value)) setAxis(axisName, aggregateOf(axis));
      else setAxis(axisName, value);
    });
  }

  /* ---------- 本地 XYZ 瓦片底图（G4） ---------- */
  var tileLayers = {};

  function tileLng(x, z) {
    return (x / Math.pow(2, z)) * 360 - 180;
  }

  function tileLat(y, z) {
    var n = Math.PI - (2 * Math.PI * y) / Math.pow(2, z);
    return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  }

  function tileRange(config) {
    var bounds = config.bounds || [73, 135, 18, 54];
    var zoom = config.zoom || 4;
    var size = 256 * Math.pow(2, zoom);
    var lonToX = function (lng) { return ((lng + 180) / 360) * size; };
    var latToY = function (lat) {
      var rad = (lat * Math.PI) / 180;
      return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * size;
    };
    var range = {
      z: zoom,
      x0: Math.floor(lonToX(bounds[0]) / 256),
      x1: Math.floor(lonToX(bounds[1]) / 256),
      y0: Math.floor(latToY(bounds[3]) / 256),
      y1: Math.floor(latToY(bounds[2]) / 256),
    };
    // 控制单次渲染的瓦片数，过大时降一级
    while ((range.x1 - range.x0 + 1) * (range.y1 - range.y0 + 1) > 240 && range.z > 2) {
      range.z -= 1
      size = 256 * Math.pow(2, range.z)
      range.x0 = Math.floor(lonToX(bounds[0]) / 256)
      range.x1 = Math.floor(lonToX(bounds[1]) / 256)
      range.y0 = Math.floor(latToY(bounds[3]) / 256)
      range.y1 = Math.floor(latToY(bounds[2]) / 256)
    }
    return range
  }

  function drawTiles(elId) {
    var state = tileLayers[elId];
    if (!state) return;
    var inst = state.inst;
    var layer = state.layer;
    var config = state.config;
    var project = function (lng, lat) {
      try {
        var point = inst.convertToPixel({ geoIndex: 0 }, [lng, lat]);
        return point && isFinite(point[0]) && isFinite(point[1]) ? point : null;
      }
      catch (err) { return null; }
    };
    var range = tileRange(config);
    var html = '';
    for (var x = range.x0; x <= range.x1; x += 1) {
      for (var y = range.y0; y <= range.y1; y += 1) {
        var nw = project(tileLng(x, range.z), tileLat(y, range.z));
        var se = project(tileLng(x + 1, range.z), tileLat(y + 1, range.z));
        if (!nw || !se) continue;
        var left = Math.min(nw[0], se[0]);
        var top = Math.min(nw[1], se[1]);
        var width = Math.abs(se[0] - nw[0]);
        var height = Math.abs(se[1] - nw[1]);
        if (!(width > 0) || !(height > 0)) continue;
        var src = config.template
          .replace('{z}', range.z)
          .replace('{x}', x)
          .replace('{y}', y);
        html += '<img src="' + src + '" style="left:' + (left - 0.6) + 'px;top:' + (top - 0.6)
          + 'px;width:' + (width + 1.2) + 'px;height:' + (height + 1.2) + 'px" alt="" loading="eager">';
      }
    }
    layer.innerHTML = html;
    Array.prototype.forEach.call(layer.querySelectorAll('img'), function (img) {
      img.addEventListener('error', function () { img.style.display = 'none'; });
    });
  }

  var raf = window.requestAnimationFrame
    ? function (fn) { return window.requestAnimationFrame(fn); }
    : function (fn) { return setTimeout(fn, 16); };

  function refreshTiles(elId) {
    var state = tileLayers[elId];
    if (!state) return;
    if (state.raf) return;
    state.raf = raf(function () {
      state.raf = 0;
      drawTiles(elId);
    });
  }

  function mountTiles(elId, inst, config) {
    var el = doc.getElementById(elId);
    if (!el || !config || !config.template) return;
    var layer = el.querySelector('.tile-layer');
    if (!layer) {
      layer = doc.createElement('div');
      layer.className = 'tile-layer';
      el.insertBefore(layer, el.firstChild);
    }
    tileLayers[elId] = { layer: layer, inst: inst, config: config, raf: 0 };
    inst.on('georoam', function () { refreshTiles(elId); });
    refreshTiles(elId);
  }

  function localStateRoots(scope) {
    var out = [];
    if (!scope) return out;
    if (scope.closest) {
      var own = scope.closest('.local-state');
      if (own) out.push(own);
    }
    if (scope.querySelectorAll) {
      var list = scope.querySelectorAll('.local-state');
      for (var i = 0; i < list.length; i += 1) {
        if (out.indexOf(list[i]) < 0) out.push(list[i]);
      }
    }
    return out;
  }

  function setLocalState(rootEl, value) {
    if (!rootEl) return;
    var panes = rootEl.querySelectorAll('[data-ls-pane]');
    var found = false;
    for (var i = 0; i < panes.length; i += 1) {
      if (panes[i].getAttribute('data-ls-pane') === String(value)) { found = true; break; }
    }
    if (!found) return;
    rootEl.setAttribute('data-ls-active', String(value));
    var def = rootEl.getAttribute('data-ls-default');
    for (var p = 0; p < panes.length; p += 1) {
      var on = panes[p].getAttribute('data-ls-pane') === String(value);
      panes[p].classList.toggle('is-active', on);
      panes[p].setAttribute('aria-hidden', on ? 'false' : 'true');
      if (on) {
        var chartNode = panes[p].querySelector('.echart');
        if (chartNode) {
          var inst = window.__SCREEN_GET_CHART__ ? window.__SCREEN_GET_CHART__(chartNode.id) : null;
          if (inst && inst.resize) { try { inst.resize(); } catch (err) { /* ignore */ } }
        }
      }
    }
    var buttons = rootEl.querySelectorAll('[data-ls-go]');
    for (var b = 0; b < buttons.length; b += 1) {
      var active = buttons[b].getAttribute('data-ls-go') === String(value);
      buttons[b].classList.toggle('is-active', active);
      buttons[b].setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    var back = rootEl.querySelector('[data-ls-back]');
    if (back) back.hidden = String(value) === String(def);
  }

  function bindLocalStateCharts(rootEl) {
    var panes = rootEl.querySelectorAll('[data-ls-pane][data-ls-triggers]');
    for (var i = 0; i < panes.length; i += 1) {
      var pane = panes[i];
      if (pane.__lsChartBound) continue;
      var chartNode = pane.querySelector('.echart');
      if (!chartNode) continue;
      var inst = window.__SCREEN_GET_CHART__ ? window.__SCREEN_GET_CHART__(chartNode.id) : null;
      if (!inst) continue;
      pane.__lsChartBound = true;
      (function (paneEl, chartInst) {
        var triggers = {};
        try { triggers = JSON.parse(paneEl.getAttribute('data-ls-triggers') || '{}'); } catch (err) { triggers = {}; }
        chartInst.on('click', function (params) {
          var name = params && params.name;
          if (name === undefined || name === null) return;
          var target = triggers[String(name)];
          if (target) setLocalState(rootEl, target);
        });
      })(pane, inst);
    }
  }

  function initLocalStates(scope) {
    var roots = localStateRoots(scope || doc);
    for (var i = 0; i < roots.length; i += 1) {
      var rootEl = roots[i];
      if (!rootEl.__lsBound) {
        rootEl.__lsBound = true;
        (function (boundRoot) {
          boundRoot.addEventListener('click', function (event) {
            var target = event.target;
            var go = target && target.closest ? target.closest('[data-ls-go]') : null;
            if (go && boundRoot.contains(go)) { setLocalState(boundRoot, go.getAttribute('data-ls-go')); return; }
            var back = target && target.closest ? target.closest('[data-ls-back]') : null;
            if (back && boundRoot.contains(back)) setLocalState(boundRoot, boundRoot.getAttribute('data-ls-default'));
          });
        })(rootEl);
        var active = rootEl.getAttribute('data-ls-active') || rootEl.getAttribute('data-ls-default');
        if (active) setLocalState(rootEl, active);
      }
      bindLocalStateCharts(rootEl);
    }
  }

  function initChart(elId, stateKey, presetOption) {
    var el = doc.getElementById(elId);
    if (!el || !echarts) return null;
    try {
      var stageMeta = window.__SCREEN_STAGE__ || {};
      var dpr = Math.min(3, Math.max(window.devicePixelRatio || 1, (stageMeta.scale || 1) * (window.devicePixelRatio || 1)));
      var inst = echarts.init(el, null, { renderer: 'canvas', devicePixelRatio: dpr });
      var option = presetOption !== undefined ? presetOption : optionFor(stateKey, elId);
      var tileConfig = option && option.__tiles;
      if (option && option.__tiles) delete option.__tiles;
      quiesceOption(option);
      installMapTooltip(option);
      inst.setOption(option);
      if (tileConfig) mountTiles(elId, inst, tileConfig);
      startCarousel(elId, inst, option);
      charts[elId] = inst;
      bindChartDrill(elId, inst);
      bindChartState(elId, inst);
      bindMapHover(inst);
      bindChartLink(el, inst);
      initLocalStates(el);
      return inst;
    }
    catch (err) {
      fail(elId, err);
      return null;
    }
  }

  // 组件 HTML 会被整段替换，KPI 迷你图这类不在 .echart 里的实例也要一并销毁，
  // 否则 charts 里还留着指向旧 DOM 的实例，新节点永远不会重新初始化
  function disposeChartsIn(root) {
    if (!root || !root.contains) return;
    Object.keys(charts).forEach(function (id) {
      var el = doc.getElementById(id);
      if (el && root.contains(el)) {
        stopCarousel(id);
        try { charts[id].dispose(); } catch (err) { /* ignore */ }
        delete charts[id];
        delete tileLayers[id];
      }
    });
  }

  /* ---------------- 舞台 ---------------- */

  /**
   * 运行时 priority 降级：检查带 data-priority 的组件内容是否溢出。
   * - priority 1–2：自动隐藏（.is-auto-hidden，data-degraded="hidden"）
   * - priority 3–4：降级为可滚动（.is-degraded，data-degraded="compact"）
   * - priority 5+：仅标记 data-overflow，不改变展示
   * 统计写入 window.__SCREEN_PRIORITY_DEGRADE__。
   */
  function applyPriorityDegrade(scope) {
    var root = scope || stage;
    if (!root || !root.querySelectorAll) return;
    var nodes = root.querySelectorAll('.w[data-priority]');
    var stats = { checked: nodes.length, overflow: 0, degraded: 0, hidden: 0 };
    for (var i = 0; i < nodes.length; i += 1) {
      var node = nodes[i];
      node.classList.remove('is-degraded', 'is-auto-hidden');
      node.removeAttribute('data-degraded');
      if (node.hidden || node.classList.contains('is-hidden')) continue;
      var body = node.querySelector('.w-body');
      if (!body || body.clientHeight <= 0 || body.clientWidth <= 0) continue;
      var overflow = body.scrollHeight > body.clientHeight + 3 || body.scrollWidth > body.clientWidth + 3;
      if (!overflow) { node.removeAttribute('data-overflow'); continue; }
      stats.overflow += 1;
      node.setAttribute('data-overflow', 'true');
      var priority = parseInt(node.getAttribute('data-priority'), 10);
      if (!isFinite(priority)) priority = 5;
      if (priority <= 2) {
        node.classList.add('is-auto-hidden');
        node.setAttribute('data-degraded', 'hidden');
        stats.hidden += 1;
      }
      else if (priority <= 4) {
        node.classList.add('is-degraded');
        node.setAttribute('data-degraded', 'compact');
        stats.degraded += 1;
      }
    }
    try { window.__SCREEN_PRIORITY_DEGRADE__ = stats; } catch (err) { /* ignore */ }
  }

  function fitStage() {
    if (!stage) return;
    var stageW = stage.offsetWidth || 1920;
    var stageH = stage.offsetHeight || 1080;
    var scale = Math.min(window.innerWidth / stageW, window.innerHeight / stageH);
    stage.style.transform = 'scale(' + scale + ')';
  }
  add(window, 'resize', function () { fitStage(); applyPriorityDegrade(); });
  fitStage();

  var clock = doc.getElementById('clock');
  var dateEl = doc.getElementById('hud-date');
  var WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function tickClock() {
    var d = new Date();
    if (clock) clock.textContent = pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
    // 跨日自动更新日期；每分钟刷新一次即可，和时钟共用定时器
    if (dateEl) {
      dateEl.textContent = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
        + ' 周' + WEEKDAYS[d.getDay()];
    }
  }
  tickClock();
  var clockTimer = setInterval(tickClock, 1000);
  cleanupTasks.push(function () { clearInterval(clockTimer); });

  add(doc, 'dblclick', function () {
    var el = doc.documentElement;
    if (!doc.fullscreenElement) {
      if (el.requestFullscreen) el.requestFullscreen();
    }
    else if (doc.exitFullscreen) {
      doc.exitFullscreen();
    }
  });

  /* ---------------- 表格导出 / 行详情抽屉 ---------------- */

  var drawerEl = doc.getElementById('screen-drawer');
  var drawerTitle = doc.getElementById('drawer-title');
  var drawerBody = doc.getElementById('drawer-body');
  var drawerCopyText = '';

  function closeDrawer() {
    if (!drawerEl || drawerEl.hidden) return false;
    drawerEl.hidden = true;
    if (drawerBody) drawerBody.innerHTML = '';
    drawerCopyText = '';
    return true;
  }

  function tableDataOf(node) {
    if (!node || !node.querySelector) return null;
    var script = node.querySelector('script.tbl-data');
    if (!script) return null;
    try { return JSON.parse(script.textContent || script.innerHTML || 'null'); }
    catch (err) { return null; }
  }

  function contextText() {
    if (!payload || !values) return '';
    var parts = [];
    payload.axes.forEach(function (axis) {
      var value = values[axis.name];
      if (value === undefined || value === null) return;
      var label = axis.labels && axis.labels[String(value)];
      parts.push(String(axis.label) + '：' + (label === undefined ? String(value) : label));
    });
    return parts.join(' · ');
  }

  function drawerLines(data, row) {
    var columns = data.columns || [];
    var seen = {};
    var lines = [];
    columns.forEach(function (col) {
      if (!Object.prototype.hasOwnProperty.call(row, col.key)) return;
      seen[col.key] = true;
      lines.push({ label: col.label || col.key, value: row[col.key] });
    });
    Object.keys(row).forEach(function (key) {
      if (seen[key] || key === '__proto__') return;
      lines.push({ label: key, value: row[key] });
    });
    return lines;
  }

  function openDrawer(data, index) {
    if (!drawerEl || !drawerBody || !data || !Array.isArray(data.rows)) return;
    var row = data.rows[index];
    if (!row || typeof row !== 'object') return;
    var detail = data.detail && typeof data.detail === 'object' ? data.detail : {};
    var title = detail.title || data.name || '详情';
    var context = [detail.subtitle || '', contextText()].filter(Boolean).join(' · ');
    var lines = drawerLines(data, row);
    if (drawerTitle) drawerTitle.textContent = title;
    var html = '';
    if (context) html += '<p class="drawer-context">' + escapeHtml(context) + '</p>';
    html += '<dl class="drawer-grid">' + lines.map(function (item) {
      return '<div><dt>' + escapeHtml(item.label) + '</dt><dd>'
        + escapeHtml(item.value == null ? '' : item.value) + '</dd></div>';
    }).join('') + '</dl>';
    if (detail.note) html += '<p class="drawer-note">' + escapeHtml(detail.note) + '</p>';
    html += '<div class="drawer-actions"><button type="button" class="drawer-copy" data-drawer-copy>复制口径</button></div>';
    drawerBody.innerHTML = html;
    drawerCopyText = title + (context ? '\\n' + context : '')
      + '\\n' + lines.map(function (item) {
        return item.label + '：' + (item.value == null ? '' : item.value);
      }).join('\\n')
      + (detail.note ? '\\n' + detail.note : '');
    drawerEl.hidden = false;
  }

  function fallbackCopy(text) {
    var area = doc.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    doc.body.appendChild(area);
    area.select();
    try { doc.execCommand('copy'); } catch (err) { /* ignore */ }
    doc.body.removeChild(area);
  }

  function copyText(text) {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(null, function () { fallbackCopy(text); });
      return;
    }
    fallbackCopy(text);
  }

  function csvCell(value) {
    var text = value == null ? '' : String(value);
    if (/[",\\n\\r]/.test(text)) return '"' + text.replace(/"/g, '""') + '"';
    return text;
  }

  function downloadCsv(data) {
    var columns = data.columns || [];
    var lines = [columns.map(function (col) { return csvCell(col.label || col.key); }).join(',')];
    (data.rows || []).forEach(function (row) {
      lines.push(columns.map(function (col) { return csvCell(row[col.key]); }).join(','));
    });
    var blob = new Blob(['\\uFEFF' + lines.join('\\r\\n')], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var link = doc.createElement('a');
    link.href = url;
    link.download = String(data.name || 'table').replace(/[\\/:*?"<>|]/g, '_') + '.csv';
    doc.body.appendChild(link);
    link.click();
    doc.body.removeChild(link);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  add(doc, 'mouseover', function (event) {
    var cell = event.target && event.target.closest ? event.target.closest('[data-link-key]') : null;
    if (!cell) return;
    var group = linkGroupOf(cell);
    if (!group) return;
    highlightChartByKey(group, cell.getAttribute('data-link-key'), true);
  });
  add(doc, 'mouseout', function (event) {
    var cell = event.target && event.target.closest ? event.target.closest('[data-link-key]') : null;
    if (!cell) return;
    var group = linkGroupOf(cell);
    if (!group) return;
    highlightChartByKey(group, cell.getAttribute('data-link-key'), false);
  });
  add(doc, 'click', function (event) {
    var target = event.target;
    if (!target || !target.closest) return;
    if (target.closest('[data-drawer-close]')) { closeDrawer(); return; }
    if (target.closest('[data-drawer-copy]')) { copyText(drawerCopyText); return; }
    var mapBtn = target.closest('[data-map-action]');
    if (mapBtn) {
      var mapWrap = mapBtn.closest('[data-map-for]');
      var mapId = mapWrap && mapWrap.getAttribute('data-map-for');
      var mapChart = mapId && charts[mapId];
      if (mapChart) {
        try {
          var mapOption = mapChart.getOption();
          var geoOption = Array.isArray(mapOption.geo) ? mapOption.geo[0] : mapOption.geo;
          var baseZoom = parseFloat(mapWrap.getAttribute('data-map-base-zoom')) || 1.04;
          var zoom = geoOption && typeof geoOption.zoom === 'number' ? geoOption.zoom : baseZoom;
          var action = mapBtn.getAttribute('data-map-action');
          if (action === 'in') zoom = Math.min(8, zoom * 1.25);
          else if (action === 'out') zoom = Math.max(0.5, zoom / 1.25);
          else zoom = baseZoom;
          var geoPatch = { zoom: zoom };
          if (action === 'reset') geoPatch.center = null;
          mapChart.setOption({ geo: geoPatch });
          refreshTiles(mapId);
        }
        catch (err) { /* 地图尚未初始化时忽略 */ }
      }
      return;
    }
    var exportBtn = target.closest('[data-export]');
    if (exportBtn) {
      var data = tableDataOf(exportBtn.closest('[data-id]'));
      if (data) downloadCsv(data);
      return;
    }
    var rowEl = target.closest('.tbl-row[data-row]');
    if (!rowEl || !rowEl.closest('.tbl[data-row-click]')) return;
    var owner = rowEl.closest('[data-id]');
    var rowData = tableDataOf(owner);
    var index = parseInt(rowEl.getAttribute('data-row'), 10);
    if (rowData && isFinite(index)) openDrawer(rowData, index);
  });

  add(doc, 'keydown', function (event) {
    if (event.key !== 'Escape') return;
    if (closeDrawer()) event.stopImmediatePropagation();
  });

  /* ---------------- Director / 自动巡演 ---------------- */

  function copyValues(source) {
    var out = {};
    if (!source) return out;
    for (var key in source) if (Object.prototype.hasOwnProperty.call(source, key)) out[key] = source[key];
    return out;
  }

  function createTour(director, hooks, bindKeys) {
    if (!director || !Array.isArray(director.beats) || !director.beats.length) return null;
    if (prefersStill()) return null;
    var cfg = hooks || {};
    var search = String(window.location.search || '');
    var queryStart = /(^|[?&])(tour|reel)(=1|=true)?(&|$)/.test(search);
    var autoStart = director.autoStart === true || queryStart || window.__SCREEN_TOUR_AUTO__ === true;
    var beats = director.beats;
    var dwellDefault = Number(director.dwell) || 3600;
    var index = 0;
    var playing = false;
    var active = false;
    var timer = null;
    var bar = doc.createElement('div');
    bar.className = 'tour-bar';
    bar.hidden = true;
    bar.innerHTML = '<button type="button" data-tour-action="prev" aria-label="上一节">‹</button>'
      + '<button type="button" data-tour-action="play" aria-label="暂停">❚❚</button>'
      + '<div class="tour-text"><b class="tour-caption"></b><span class="tour-count"></span></div>'
      + '<button type="button" data-tour-action="next" aria-label="下一节">›</button>'
      + '<button type="button" data-tour-action="exit" aria-label="退出巡演">退出</button>';
    if (stage) stage.appendChild(bar);
    var captionEl = bar.querySelector('.tour-caption');
    var countEl = bar.querySelector('.tour-count');
    var playBtn = bar.querySelector('[data-tour-action="play"]');

    function clearTimer() {
      if (timer) { clearTimeout(timer); timer = null; }
    }
    function updatePlay() {
      if (!playBtn) return;
      playBtn.textContent = playing ? '❚❚' : '▶';
      playBtn.setAttribute('aria-label', playing ? '暂停' : '播放');
    }
    function clearTarget() {
      if (!stage) return;
      var marked = stage.querySelectorAll('.is-tour-target');
      for (var i = 0; i < marked.length; i += 1) marked[i].classList.remove('is-tour-target');
    }
    function markTarget(id) {
      clearTarget();
      if (!id || !stage) return;
      var list = stage.querySelectorAll('[data-id]');
      for (var i = 0; i < list.length; i += 1) {
        if (list[i].getAttribute('data-id') === id) { list[i].classList.add('is-tour-target'); break; }
      }
    }
    function renderBeat(i) {
      var beat = beats[i] || {};
      if (typeof cfg.applyBeat === 'function') {
        try { cfg.applyBeat(beat); } catch (err) { /* 单拍失败不中断巡演 */ }
      }
      markTarget(beat.highlight || '');
      if (captionEl) captionEl.textContent = beat.caption || beat.title || '';
      if (countEl) countEl.textContent = (i + 1) + ' / ' + beats.length;
      bar.style.setProperty('--tour-progress', String((i + 1) / beats.length));
    }
    function schedule() {
      clearTimer();
      if (!playing || !active) return;
      var beat = beats[index] || {};
      var dwell = Math.max(800, Number(beat.dwell) || dwellDefault);
      timer = setTimeout(function () { advance(1); }, dwell);
    }
    function advance(dir) {
      if (!active) return;
      var next = index + dir;
      if (next >= beats.length) {
        if (director.loop === false) {
          index = beats.length - 1;
          renderBeat(index);
          playing = false;
          updatePlay();
          return;
        }
        next = 0;
      }
      if (next < 0) next = beats.length - 1;
      index = next;
      renderBeat(index);
      schedule();
    }
    function play() {
      if (!active) return;
      playing = true;
      updatePlay();
      schedule();
    }
    function pause() {
      playing = false;
      clearTimer();
      updatePlay();
    }
    function start() {
      if (active) return;
      active = true;
      if (typeof cfg.onStart === 'function') {
        try { cfg.onStart(); } catch (err) { /* ignore */ }
      }
      if (stage) stage.classList.add('is-touring');
      bar.hidden = false;
      index = 0;
      renderBeat(index);
      play();
    }
    function stop() {
      if (!active) { bar.hidden = true; if (stage) stage.classList.remove('is-touring'); return; }
      active = false;
      pause();
      if (stage) stage.classList.remove('is-touring');
      clearTarget();
      bar.hidden = true;
      if (typeof cfg.onStop === 'function') {
        try { cfg.onStop(); } catch (err) { /* ignore */ }
      }
    }
    add(bar, 'click', function (event) {
      var target = event.target;
      var btn = target && target.closest ? target.closest('[data-tour-action]') : null;
      if (!btn) return;
      var action = btn.getAttribute('data-tour-action');
      event.stopPropagation();
      if (action === 'prev') { pause(); advance(-1); }
      else if (action === 'next') { pause(); advance(1); }
      else if (action === 'play') { if (playing) pause(); else play(); }
      else if (action === 'exit') { stop(); }
    });
    function handleKey(event) {
      if (!active) return false;
      var key = event.key;
      if (key === 'Escape') { event.preventDefault(); stop(); return true; }
      if (key === 'ArrowRight') { event.preventDefault(); pause(); advance(1); return true; }
      if (key === 'ArrowLeft') { event.preventDefault(); pause(); advance(-1); return true; }
      if (key === ' ' || key === 'Spacebar') {
        var tag = event.target && event.target.tagName ? String(event.target.tagName) : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (event.target && event.target.closest && event.target.closest('.tour-bar'))) return false;
        event.preventDefault();
        if (playing) pause(); else play();
        return true;
      }
      return false;
    }
    if (bindKeys || !payload) add(doc, 'keydown', function (event) { handleKey(event); });
    function destroy() {
      clearTimer();
      if (bar && bar.parentNode) bar.parentNode.removeChild(bar);
      clearTarget();
      if (stage) stage.classList.remove('is-touring');
    }
    return {
      autoStart: autoStart,
      start: start,
      stop: stop,
      destroy: destroy,
      isActive: function () { return active; },
      handleKey: handleKey
    };
  }

  /* ---------------- 无状态：直接初始化 ---------------- */

  if (!payload) {
    chartList.forEach(function (item) { initChart(item.el); });
    initLocalStates(doc);
    if (stage) animateCounts(stage);
    applyPriorityDegrade();
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(function () { applyPriorityDegrade(); });
    var staticDirector = window.__SCREEN_DIRECTOR__ || null;
    if (staticDirector) {
      tourController = createTour(staticDirector, {}, true);
      if (tourController && tourController.autoStart) {
        setTimeout(function () { if (tourController) tourController.start(); }, 160);
      }
    }
    return function cleanup() {
      if (tourController) { try { tourController.destroy(); } catch (err) { /* ignore */ } tourController = null; }
      listeners.forEach(function (pair) { pair[0].removeEventListener(pair[1], pair[2]); });
      cleanupTasks.forEach(function (fn) { fn(); });
      Object.keys(charts).forEach(function (id) {
        stopCarousel(id);
        try { charts[id].dispose(); } catch (err) { /* ignore */ }
      });
      charts = {};
    };
  }

  /* ---------------- 有状态 ---------------- */

  var axisByName = {};
  payload.axes.forEach(function (axis) {
    axisByName[axis.name] = axis;
    axis.depth = axis.depth || 0;
    axis.valueSet = {};
    axis.values.forEach(function (value) { axis.valueSet[String(value)] = true; });
  });
  var drillAxes = payload.axes.filter(function (axis) { return axis.control === 'drill'; });
  drillAxes.sort(function (a, b) { return a.depth - b.depth; });
  var drillAxis = drillAxes[drillAxes.length - 1] || null;

  function aggregateOf(axis) {
    return axis.allKey !== undefined && axis.allKey !== null ? axis.allKey : axis.default;
  }

  function axisApplies(axis, current) {
    if (!axis || !axis.appliesTo) return true;
    for (var dep in axis.appliesTo) {
      if (!Object.prototype.hasOwnProperty.call(axis.appliesTo, dep)) continue;
      var allowed = axis.appliesTo[dep] || [];
      var value = current ? current[dep] : undefined;
      if (value === undefined) return false;
      var hit = false;
      for (var i = 0; i < allowed.length; i += 1) {
        if (String(allowed[i]) === String(value)) { hit = true; break; }
      }
      if (!hit) return false;
    }
    return true;
  }

  function clampScopedAxes(next) {
    for (var pass = 0; pass <= payload.axes.length; pass += 1) {
      var changed = false;
      for (var i = 0; i < payload.axes.length; i += 1) {
        var axis = payload.axes[i];
        if (axis.appliesTo && !axisApplies(axis, next)) {
          if (String(next[axis.name]) !== String(axis.default)) {
            next[axis.name] = axis.default;
            changed = true;
          }
        }
      }
      if (!changed) break;
    }
    return next;
  }

  function deepestDrilled(current) {
    for (var i = drillAxes.length - 1; i >= 0; i -= 1) {
      if (String(current[drillAxes[i].name]) !== String(aggregateOf(drillAxes[i]))) return drillAxes[i];
    }
    return null;
  }

  function axisValueOf(axis, raw) {
    if (raw === undefined || raw === null) return null;
    var text = String(raw);
    if (axis.valueSet[text]) return text;
    // 图表点击回传的是类目名（label），按 label→value 反查
    if (axis.labelToValue && axis.labelToValue[text] !== undefined) return String(axis.labelToValue[text]);
    if (axis.fulls && axis.fulls[text]) return axis.fulls[text];
    var short = text.replace(/(壮族自治区|回族自治区|维吾尔自治区|特别行政区|自治区|自治州|地区|盟|省|市)$/, '');
    if (axis.valueSet[short]) return short;
    return null;
  }

  function childAllowed(axis, current, value) {
    if (!axis.parent) return true;
    if (!axis.optionsByParent) return false;
    var list = axis.optionsByParent[String(current[axis.parent])];
    if (!list) return false;
    for (var i = 0; i < list.length; i += 1) {
      if (String(list[i]) === String(value)) return true;
    }
    return false;
  }

  function resolveAxisValue(axis, current, candidate) {
    if (!axisApplies(axis, current)) return axis.default;
    var value = axisValueOf(axis, candidate);
    if (value === null) value = aggregateOf(axis);
    if (!childAllowed(axis, current, value)) value = aggregateOf(axis);
    return value;
  }

  function drillFromName(axis, rawName, current) {
    var value = axisValueOf(axis, rawName);
    if (value === null) return null;
    if (!childAllowed(axis, current, value)) return null;
    return value;
  }

  /** 名称可能是根轴的省，也可能是当前省下的市：先试自己，再试子轴 */
  function resolveDrillClick(axis, rawName) {
    var own = drillFromName(axis, rawName, values);
    if (own !== null) return { axis: axis, value: own };
    for (var i = 0; i < drillAxes.length; i += 1) {
      var child = drillAxes[i];
      if (child.parent !== axis.name) continue;
      var value = drillFromName(child, rawName, values);
      if (value !== null) return { axis: child, value: value };
    }
    return null;
  }

  function valuesFromHash() {
    var values = {};
    var parsed = {};
    var raw = String(location.hash || '').slice(1);
    raw.split('&').forEach(function (pair) {
      if (!pair) return;
      var idx = pair.indexOf('=');
      var key = idx < 0 ? pair : pair.slice(0, idx);
      var value = idx < 0 ? '' : pair.slice(idx + 1);
      try { parsed[decodeURIComponent(key)] = decodeURIComponent(value.replace(/\\+/g, ' ')); }
      catch (err) { parsed[key] = value; }
    });
    // 先解析浅层轴，子轴才能校验「这个城市属于当前省」
    payload.axes.slice().sort(function (a, b) { return a.depth - b.depth; }).forEach(function (axis) {
      var candidate = Object.prototype.hasOwnProperty.call(parsed, axis.name)
        ? parsed[axis.name]
        : payload.defaults[axis.name];
      values[axis.name] = resolveAxisValue(axis, values, candidate);
    });
    return clampScopedAxes(values);
  }

  function stateKeyOf(values) {
    return payload.axes.map(function (axis) {
      return axis.name + '=' + encodeURIComponent(String(values[axis.name]));
    }).join('&');
  }

  function writeHash(values) {
    if (!window.history || !history.replaceState) return;
    var parts = payload.axes.map(function (axis) {
      return axis.name + '=' + encodeURIComponent(String(values[axis.name]));
    });
    try { history.replaceState(null, '', '#' + parts.join('&')); }
    catch (err) { /* file:// 某些浏览器限制，忽略 */ }
  }

  function setText(id, value) {
    var el = doc.getElementById(id);
    if (el) el.textContent = value == null ? '' : String(value);
  }

  function updateDataStatus(meta) {
    var el = doc.getElementById('data-status');
    if (!el) return;
    var parts = [];
    if (meta && meta.asOf) parts.push('数据截至 ' + meta.asOf);
    if (meta && (meta.versionLabel || meta.version)) parts.push(meta.versionLabel || meta.version);
    if (!parts.length) { el.hidden = true; return; }
    el.hidden = false;
    el.textContent = parts.join(' · ');
    if (Array.isArray(meta.sources) && meta.sources.length) {
      el.title = '来源：' + meta.sources.map(function (source) {
        return source.name + (source.latency ? '（' + source.latency + '）' : '');
      }).join(' · ');
    }
    else el.removeAttribute('title');
  }

  function applyTheme(theme) {
    if (!theme) return;
    var style = doc.getElementById('state-theme-vars');
    if (!style) {
      style = doc.createElement('style');
      style.id = 'state-theme-vars';
      doc.head.appendChild(style);
    }
    style.textContent = ':root{' + theme.vars + '}';
    doc.body.setAttribute('data-mode', theme.mode || (theme.light ? 'light' : 'dark'));
    if (theme.id) doc.body.setAttribute('data-theme', theme.id);
    if (stage) {
      if (theme.fx) stage.setAttribute('data-fx', theme.fx);
      if (theme.chrome) stage.setAttribute('data-chrome', theme.chrome);
    }
  }

  // 环绕连接线：构建期算好端点，切状态时按当前布局重画
  function renderOrbitLinks(list) {
    var svg = doc.getElementById('orbit-links');
    if (!svg) return;
    var html = '';
    for (var i = 0; i < (list || []).length; i += 1) {
      var c = list[i];
      html += '<line x1="' + c[0] + '" y1="' + c[1] + '" x2="' + c[2] + '" y2="' + c[3] + '"></line>';
    }
    svg.innerHTML = html;
  }

  var appliedWidgets = {};
  var currentKey = null;
  var currentLayout = [];
  var applySeq = 0;
  var stateSwapTimer = null;
  var pageEnterTimer = null;

  // 整块换布局：组件集合变化时只能重建容器，逐组件 diff 无法删除多出来的节点
  function swapLayout(ids, state) {
    var host = doc.getElementById('screen-widgets');
    if (!host) return;
    Object.keys(charts).forEach(function (id) {
      stopCarousel(id);
      try { charts[id].dispose(); } catch (err) { /* ignore */ }
    });
    charts = {};
    var html = [];
    for (var i = 0; i < ids.length; i += 1) {
      var idx = state.widgets && Object.prototype.hasOwnProperty.call(state.widgets, ids[i])
        ? state.widgets[ids[i]]
        : payload.baseWidgets[ids[i]];
      if (idx !== undefined) html.push(payload.widgetPool[idx]);
    }
    host.innerHTML = html.join('');
    appliedWidgets = {};
    for (var j = 0; j < ids.length; j += 1) {
      appliedWidgets[ids[j]] = state.widgets && Object.prototype.hasOwnProperty.call(state.widgets, ids[j])
        ? state.widgets[ids[j]]
        : payload.baseWidgets[ids[j]];
    }
    currentLayout = ids.slice();
  }

  /** 切状态时 KPI 数值从旧值滚到新值；首屏由 animateCounts 统一处理 */
  function tweenCountEl(el, from, to) {
    if (!el || !isFinite(from) || !isFinite(to) || from === to) return;
    if (prefersStill() || (FX && FX.countUp === false)) return;
    var dec = parseInt(el.getAttribute('data-decimals'), 10) || 0;
    var prefix = el.getAttribute('data-prefix') || '';
    var suffix = el.getAttribute('data-suffix') || '';
    var raf = window.requestAnimationFrame || function (fn) { setTimeout(function () { fn(Date.now()); }, 16); };
    var duration = 460;
    var start = null;
    function frame(now) {
      if (start === null) start = now;
      var progress = Math.min(1, (now - start) / duration);
      var eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = prefix + (from + (to - from) * eased).toFixed(dec) + suffix;
      if (progress < 1) raf(frame);
      else el.textContent = prefix + to.toFixed(dec) + suffix;
    }
    raf(frame);
  }

  /* ---------------- 轻量 Tween：页面进出场时间线（无依赖，参考 GSAP 的 to / stagger / ease） ---------------- */
  var pageTransitionSeq = 0;
  var activePanelTween = null;

  function panelRoleOf(el) {
    var cls = ' ' + String(el.className || '').replace(/  +/g, ' ') + ' ';
    if (cls.indexOf(' w-kpi ') >= 0 || cls.indexOf(' w-metrics ') >= 0) return 0;
    if (cls.indexOf(' is-hero ') >= 0 || cls.indexOf(' w-hero ') >= 0 || cls.indexOf(' w-map ') >= 0 ||
      cls.indexOf(' w-globe ') >= 0 || cls.indexOf(' w-scene ') >= 0 || cls.indexOf(' w-figure ') >= 0) return 1;
    return 2;
  }

  function tweenEase(ease, t) {
    if (ease === 'inQuad') return t * t;
    if (ease === 'inCubic') return t * t * t;
    if (ease === 'power3Out') return 1 - Math.pow(1 - t, 3);
    if (ease === 'expoOut') return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
    return 1 - Math.pow(1 - t, 4);
  }

  function tweenWrite(el, st) {
    if (!el || !el.style) return;
    if (st.o !== undefined) el.style.opacity = String(st.o);
    if (st.x !== undefined || st.y !== undefined || st.s !== undefined) {
      el.style.transform = 'translate3d(' + (st.x || 0) + 'px,' + (st.y || 0) + 'px,0)' +
        (st.s !== undefined ? ' scale(' + st.s + ')' : '');
    }
  }

  function tweenClearStyles(tracks) {
    for (var i = 0; i < tracks.length; i += 1) {
      var el = tracks[i].el;
      if (!el || !el.style) continue;
      el.style.opacity = '';
      el.style.transform = '';
    }
  }

  function cancelPanelTween(restore) {
    if (!activePanelTween) return;
    var cur = activePanelTween;
    activePanelTween = null;
    if (cur.caf) { try { cur.caf(); } catch (err) { /* ignore */ } }
    if (restore !== false) tweenClearStyles(cur.tracks);
  }

  function runPanelTween(tracks, options) {
    cancelPanelTween(true);
    var opts = options || {};
    if (!tracks.length) {
      if (opts.onComplete) opts.onComplete();
      return;
    }
    var raf = window.requestAnimationFrame || function (fn) { return setTimeout(function () { fn(Date.now()); }, 16); };
    var caf = window.cancelAnimationFrame || clearTimeout;
    var state = { tracks: tracks, raf: 0, timer: 0, caf: null };
    state.caf = function () { caf(state.raf); clearTimeout(state.timer); };
    activePanelTween = state;
    for (var ti = 0; ti < tracks.length; ti += 1) tweenWrite(tracks[ti].el, tracks[ti].from);
    var start = null;
    var startWall = Date.now();
    var frameCount = 0;
    var total = 0;
    for (var tt = 0; tt < tracks.length; tt += 1) {
      var tEnd = (tracks[tt].delay || 0) + tracks[tt].duration;
      if (tEnd > total) total = tEnd;
    }
    var finished = false;
    function finishTween() {
      if (finished || activePanelTween !== state) return;
      finished = true;
      if (window.cancelAnimationFrame) { try { caf(state.raf); } catch (err) { /* ignore */ } }
      else clearTimeout(state.raf);
      clearTimeout(state.timer);
      for (var fi = 0; fi < tracks.length; fi += 1) tweenWrite(tracks[fi].el, tracks[fi].to);
      activePanelTween = null;
      if (!opts.keep) tweenClearStyles(tracks);
      if (opts.onComplete) opts.onComplete();
    }
    // 后台标签页 / headless 虚拟时间下 rAF 可能不推进：用定时器兜底收尾
    state.timer = setTimeout(finishTween, total + 40);
    function frame(now) {
      if (activePanelTween !== state) return;
      frameCount += 1;
      if (typeof now !== 'number' || !isFinite(now)) now = Date.now();
      if (start === null) start = now;
      var elapsed = Math.max(now - start, Date.now() - startWall);
      // 无头/后台环境下 rAF 时间戳与系统时钟都可能被冻结：连续多帧没有时间推进时按完成收尾，避免死循环
      if (frameCount > 90 && elapsed < 1) elapsed = total;
      var pending = false;
      for (var i = 0; i < tracks.length; i += 1) {
        var tr = tracks[i];
        var local = tr.duration > 0 ? (elapsed - (tr.delay || 0)) / tr.duration : 1;
        if (local <= 0) { tweenWrite(tr.el, tr.from); pending = true; continue; }
        if (local >= 1) { tweenWrite(tr.el, tr.to); continue; }
        pending = true;
        var k = tweenEase(tr.ease || 'power4Out', local);
        var fo = tr.from.o !== undefined ? tr.from.o : 1;
        var to = tr.to.o !== undefined ? tr.to.o : fo;
        var fx = tr.from.x !== undefined ? tr.from.x : 0;
        var tx = tr.to.x !== undefined ? tr.to.x : fx;
        var fy = tr.from.y !== undefined ? tr.from.y : 0;
        var ty = tr.to.y !== undefined ? tr.to.y : fy;
        var fs = tr.from.s !== undefined ? tr.from.s : 1;
        var ts = tr.to.s !== undefined ? tr.to.s : fs;
        tweenWrite(tr.el, {
          o: fo + (to - fo) * k,
          x: fx + (tx - fx) * k,
          y: fy + (ty - fy) * k,
          s: fs + (ts - fs) * k
        });
      }
      if (pending) state.raf = raf(frame);
      else finishTween();
    }
    state.raf = raf(frame);
  }

  function syncAxisControls() {
    payload.axes.forEach(function (axis) {
      var value = values[axis.name];
      var applies = axisApplies(axis, values);
      var btns = doc.querySelectorAll('[data-axis="' + axis.name + '"][data-value]');
      for (var b = 0; b < btns.length; b += 1) {
        var on = String(btns[b].getAttribute('data-value')) === String(value);
        btns[b].classList.toggle('is-active', on);
        btns[b].setAttribute('aria-pressed', on ? 'true' : 'false');
        btns[b].hidden = !applies;
      }
      var sels = doc.querySelectorAll('select[data-axis="' + axis.name + '"]');
      for (var s = 0; s < sels.length; s += 1) {
        if (String(sels[s].value) !== String(value)) sels[s].value = value;
        sels[s].hidden = !applies;
      }
    });
  }

  function pageHeaderNodes() {
    var out = [];
    var h1 = doc.querySelector('.screen-header .title-wrap h1');
    if (h1) out.push(h1);
    var p = doc.querySelector('.screen-header .title-wrap p');
    if (p) out.push(p);
    var huds = doc.querySelectorAll('.screen-header .hud');
    for (var i = 0; i < huds.length; i += 1) out.push(huds[i]);
    return out;
  }

  function pageDirectionOf(opts) {
    if (!opts || !opts.axis || opts.fromValue === undefined || opts.toValue === undefined) return 0;
    var axis = axisByName[opts.axis];
    if (!axis || !axis.values) return 0;
    var fromIdx = -1;
    var toIdx = -1;
    for (var i = 0; i < axis.values.length; i += 1) {
      if (String(axis.values[i]) === String(opts.fromValue)) fromIdx = i;
      if (String(axis.values[i]) === String(opts.toValue)) toIdx = i;
    }
    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return 0;
    return toIdx > fromIdx ? 1 : -1;
  }

  function playPageExit(nodes, dir, done) {
    var tracks = [];
    for (var i = 0; i < nodes.length; i += 1) {
      tracks.push({
        el: nodes[i],
        delay: Math.min(i * 8, 64),
        duration: 160,
        ease: 'inCubic',
        from: { o: 1, x: 0, y: 0, s: 1 },
        to: dir ? { o: 0, x: -dir * 36, y: 0, s: 0.985 } : { o: 0, x: 0, y: -14, s: 0.985 }
      });
    }
    var hdr = pageHeaderNodes();
    for (var h = 0; h < hdr.length; h += 1) {
      tracks.push({
        el: hdr[h],
        delay: 0,
        duration: 150,
        ease: 'inQuad',
        from: { o: 1, x: 0, y: 0 },
        to: { o: 0, x: dir ? -dir * 14 : 0, y: dir ? 0 : -6 }
      });
    }
    runPanelTween(tracks, { keep: true, onComplete: done });
  }

  function playPageEnter(dir, skipIds) {
    if (!stage) return;
    var nodes = stage.querySelectorAll('.w');
    var tracks = [];
    var kpiCount = 0;
    var otherCount = 0;
    var maxDelay = 0;
    for (var i = 0; i < nodes.length; i += 1) {
      // 共享部件已由 FLIP 接管位移/缩放，不再参与错峰入场
      if (skipIds && skipIds[nodes[i].getAttribute('data-id')]) continue;
      var role = panelRoleOf(nodes[i]);
      var delay;
      if (role === 0) { delay = 20 + Math.min(kpiCount * 26, 140); kpiCount += 1; }
      else if (role === 1) { delay = 70; }
      else { delay = 110 + Math.min(otherCount * 28, 220); otherCount += 1; }
      if (delay > maxDelay) maxDelay = delay;
      tracks.push({
        el: nodes[i],
        delay: delay,
        duration: 520,
        ease: 'power4Out',
        from: dir ? { o: 0, x: dir * 42, y: 8, s: 0.988 } : { o: 0, x: 0, y: 24, s: 0.985 },
        to: { o: 1, x: 0, y: 0, s: 1 }
      });
    }
    var hdr = pageHeaderNodes();
    for (var h = 0; h < hdr.length; h += 1) {
      tracks.push({
        el: hdr[h],
        delay: h === 0 ? 20 : 40,
        duration: 440,
        ease: 'power3Out',
        from: { o: 0, x: dir ? -dir * 14 : 0, y: dir ? 0 : -8 },
        to: { o: 1, x: 0, y: 0 }
      });
    }
    runPanelTween(tracks, { keep: false });
    stage.classList.add('is-page-enter');
    if (pageEnterTimer) clearTimeout(pageEnterTimer);
    pageEnterTimer = setTimeout(function () {
      if (stage) stage.classList.remove('is-page-enter');
      pageEnterTimer = null;
    }, maxDelay + 520 + 80);
  }

  var pendingFlipRects = null;

  function captureWidgetRects() {
    var out = {};
    if (!stage) return out;
    var nodes = stage.querySelectorAll('[data-id]');
    for (var i = 0; i < nodes.length; i += 1) {
      var id = nodes[i].getAttribute('data-id');
      if (!id) continue;
      var rect = nodes[i].getBoundingClientRect();
      if (rect.width > 2 && rect.height > 2) out[id] = { x: rect.left, y: rect.top, w: rect.width, h: rect.height };
    }
    return out;
  }

  /**
   * 共享元素 FLIP：切页/换布局时，同一组件 id 若在新旧布局中位置/尺寸变化，
   * 用 WAAPI 从旧矩形平移到新矩形（小幅缩放可接受，大幅变化只做位移避免内容变形）。
   * 返回已接管的 id 集合，供 playPageEnter 跳过重复入场动画。
   */
  function playSharedFlip(oldRects) {
    var flipped = {};
    if (!stage || !oldRects || prefersStill()) return flipped;
    var nodes = stage.querySelectorAll('[data-id]');
    for (var i = 0; i < nodes.length; i += 1) {
      var node = nodes[i];
      var id = node.getAttribute('data-id');
      var old = id && oldRects[id];
      if (!old) continue;
      var rect = node.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) continue;
      var dx = old.x - rect.left;
      var dy = old.y - rect.top;
      var sx = old.w / rect.width;
      var sy = old.h / rect.height;
      var moved = Math.abs(dx) > 2 || Math.abs(dy) > 2;
      var scaled = Math.abs(sx - 1) > 0.03 || Math.abs(sy - 1) > 0.03;
      if (!moved && !scaled) continue;
      if (typeof node.animate !== 'function') continue;
      var scaleOk = sx > 0.72 && sx < 1.38 && sy > 0.72 && sy < 1.38;
      var fromTransform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)'
        + (scaleOk && scaled ? ' scale(' + sx.toFixed(3) + ',' + sy.toFixed(3) + ')' : '');
      try {
        node.animate(
          [{ transform: fromTransform, opacity: 0.86 }, { transform: 'none', opacity: 1 }],
          { duration: 520, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'both' }
        );
        flipped[id] = true;
      }
      catch (err) { /* 旧浏览器不支持 WAAPI 时直接落终态 */ }
    }
    var count = Object.keys(flipped).length;
    if (count) {
      try { window.__SCREEN_FLIP__ = (window.__SCREEN_FLIP__ || 0) + count; } catch (err) { /* ignore */ }
    }
    return flipped;
  }

  function applyState(key, options) {
    var opts2 = options || {};
    if (payload && payload.lazyState && !lazyStateLoaded && key !== payload.base) {
      loadLazyState().then(function () {
        applyState(hasState(key) ? key : payload.base, options);
      }, function () { /* 错误已在 loadLazyState 中记录 */ });
      return;
    }
    if (!hasState(key)) key = payload.base;
    if (!payload.states[key]) payload.states[key] = {};
    var preState = payload.states[key] || {};
    var preIds = preState.ids || payload.widgetIds;
    var preSame = preIds.length === currentLayout.length;
    if (preSame) {
      for (var ps = 0; ps < preIds.length; ps += 1) {
        if (preIds[ps] !== currentLayout[ps]) { preSame = false; break; }
      }
    }
    var pageSwitch = opts2.initial !== true && (opts2.axis === 'page' || opts2.page === true || !preSame);
    var pageDir = pageDirectionOf(opts2);
    if (opts2.initial !== true && pageSwitch && stage && !prefersStill()) {
      if (opts2.skipExit !== true) pendingFlipRects = captureWidgetRects();
      else if (!pendingFlipRects) pendingFlipRects = captureWidgetRects();
    }
    if (pageSwitch && opts2.skipExit !== true && stage && !prefersStill()) {
      var exitNodes = stage.querySelectorAll('.w');
      if (exitNodes.length) {
        var exitSeq = ++pageTransitionSeq;
        cancelPanelTween(true);
        syncAxisControls();
        var exitList = Array.prototype.slice.call(exitNodes);
        playPageExit(exitList, pageDir, function () {
          if (exitSeq !== pageTransitionSeq) return;
          var nextOpts = {};
          for (var ok in opts2) nextOpts[ok] = opts2[ok];
          nextOpts.skipExit = true;
          applyState(key, nextOpts);
        });
        return;
      }
    }
    if (opts2.skipExit !== true) {
      pageTransitionSeq += 1;
      cancelPanelTween(true);
    }
    // 首屏之后不再重放入场动画：切状态时每个面板重新 rise 一次会拖到 1 秒以上
    if (opts2.initial !== true && stage) stage.classList.add('is-live');
    if (opts2.initial !== true) closeDrawer();
    var state = payload.states[key] || {};
    currentKey = key;
    var token = ++applySeq;

    var mergedDoc = {};
    var baseDoc = payload.doc || {};
    for (var k in baseDoc) mergedDoc[k] = baseDoc[k];
    var stateDoc = state.doc || {};
    for (var k2 in stateDoc) mergedDoc[k2] = stateDoc[k2];
    if (stateDoc.hud) {
      mergedDoc.hud = {};
      for (var h in baseDoc.hud || {}) mergedDoc.hud[h] = baseDoc.hud[h];
      for (var h2 in stateDoc.hud) mergedDoc.hud[h2] = stateDoc.hud[h2];
    }

    setText('screen-title', mergedDoc.title);
    setText('screen-subtitle', mergedDoc.subtitle);
    var crumb = mergedDoc.breadcrumb;
    if (Array.isArray(crumb)) crumb = crumb.join(' / ');
    var crumbEl = doc.getElementById('header-breadcrumb');
    if (crumbEl) { crumbEl.textContent = crumb || ''; crumbEl.hidden = !crumb; }
    setText('hud-left', mergedDoc.hud && mergedDoc.hud.left);
    setText('hud-location', mergedDoc.hud && mergedDoc.hud.location);
    setText('hud-right', mergedDoc.hud && mergedDoc.hud.right);
    setText('footer-left', mergedDoc.footer);
    setText('footer-right', mergedDoc.footerRight);
    updateDataStatus(mergedDoc.dataStatus);
    var subtitle = doc.getElementById('screen-subtitle');
    if (subtitle) subtitle.hidden = !mergedDoc.subtitle;
    var locationSep = doc.getElementById('hud-location-sep');
    if (locationSep) locationSep.hidden = !(mergedDoc.hud && mergedDoc.hud.location);

    applyTheme(state.theme || payload.theme);

    var targetIds = state.ids || payload.widgetIds;
    var sameLayout = targetIds.length === currentLayout.length;
    if (sameLayout) {
      for (var t = 0; t < targetIds.length; t += 1) {
        if (targetIds[t] !== currentLayout[t]) { sameLayout = false; break; }
      }
    }
    if (!sameLayout) swapLayout(targetIds, state);

    var host = doc.getElementById('screen-widgets') || stage;
    var nodeMap = {};
    if (host) {
      var sections = host.querySelectorAll('[data-id]');
      for (var s = 0; s < sections.length; s += 1) {
        nodeMap[sections[s].getAttribute('data-id')] = sections[s];
      }
    }
    var oldCountTargets = {};
    var changedIds = [];
    for (var w = 0; w < payload.widgetIds.length; w += 1) {
      var id = payload.widgetIds[w];
      var targetIndex = state.widgets && Object.prototype.hasOwnProperty.call(state.widgets, id)
        ? state.widgets[id]
        : payload.baseWidgets[id];
      if (targetIndex === undefined || appliedWidgets[id] === targetIndex) continue;
      var node = nodeMap[id];
      if (!node) continue;
      var oldCount = node.querySelector ? node.querySelector('[data-countup]') : null;
      if (oldCount) {
        var oldVal = parseFloat(oldCount.getAttribute('data-countup'));
        if (isFinite(oldVal)) oldCountTargets[id] = oldVal;
      }
      disposeChartsIn(node);
      node.outerHTML = payload.widgetPool[targetIndex];
      appliedWidgets[id] = targetIndex;
      changedIds.push(id);
    }
    if (changedIds.length && opts2.initial !== true && !prefersStill() && pageSwitch) {
      setTimeout(function () {
        var hostNow = doc.getElementById('screen-widgets') || stage;
        if (!hostNow) return;
        var current = hostNow.querySelectorAll('[data-id]');
        for (var c = 0; c < current.length; c += 1) {
          var cid = current[c].getAttribute('data-id');
          if (changedIds.indexOf(cid) >= 0) current[c].classList.remove('is-swap-in');
        }
      }, 620);
    }
    if (changedIds.length && host) {
      var fresh = host.querySelectorAll('[data-id]');
      for (var f = 0; f < fresh.length; f += 1) {
        var fid = fresh[f].getAttribute('data-id');
        if (changedIds.indexOf(fid) < 0) continue;
        if (opts2.initial !== true && !prefersStill() && pageSwitch) fresh[f].classList.add('is-swap-in');
        if (Object.prototype.hasOwnProperty.call(oldCountTargets, fid)) {
          var newCount = fresh[f].querySelector('[data-countup]');
          if (newCount) {
            var newTarget = parseFloat(newCount.getAttribute('data-countup'));
            var oldTarget = oldCountTargets[fid];
            if (isFinite(newTarget) && isFinite(oldTarget) && newTarget !== oldTarget) {
              tweenCountEl(newCount, oldTarget, newTarget);
            }
          }
        }
      }
    }

    Object.keys(baseCharts).forEach(function (elId) {
      var el = doc.getElementById(elId);
      if (!el) return;
      var option = optionFor(key, elId);
      // shared 模式下省内底图按需加载；加载完成后才 init，避免 ECharts 报「地图不存在」
      ensureOptionMaps(option).then(function () {
        if (token !== applySeq) return;
        if (el !== doc.getElementById(elId)) return;
        var inst = charts[elId];
        if (!inst) initChart(elId, key, option);
        else {
          try {
            // 切状态用更短的补间，避免每次切换都等一遍 900ms 的入场动画
            var quick = {};
            for (var qk in option) quick[qk] = option[qk];
            if (quick.__tiles) delete quick.__tiles;
            quick.animationDuration = 420;
            quick.animationDurationUpdate = 420;
            quiesceOption(quick);
            installMapTooltip(quick);
            inst.setOption(quick, true);
            refreshTiles(elId);
          }
          catch (err) { fail(elId, err); }
        }
      }).catch(function (err) {
        if (token !== applySeq) return;
        fail(elId, err);
      });
    });

    payload.axes.forEach(function (axis) {
      var value = values[axis.name];
      var btns = doc.querySelectorAll('[data-axis="' + axis.name + '"][data-value]');
      for (var b = 0; b < btns.length; b += 1) {
        var on = String(btns[b].getAttribute('data-value')) === String(value);
        btns[b].classList.toggle('is-active', on);
        btns[b].setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      var sels = doc.querySelectorAll('select[data-axis="' + axis.name + '"]');
      for (var s = 0; s < sels.length; s += 1) {
        if (String(sels[s].value) !== String(value)) sels[s].value = String(value);
      }
    });

    var drilledAxis = deepestDrilled(values);
    var chip = doc.getElementById('scope-chip');
    var back = doc.getElementById('state-back');
    if (drilledAxis) {
      setText('scope-label', drilledAxis.labels[String(values[drilledAxis.name])] || values[drilledAxis.name]);
      if (back) back.textContent = drilledAxis.backLabel || '返回';
    }
    if (chip) chip.hidden = !drilledAxis;
    if (back) back.hidden = !drilledAxis;

    renderOrbitLinks(state.connectors || payload.baseConnectors || []);

    doc.title = mergedDoc.title || doc.title;
    if (payload.i18n) {
      var locale = String(values[payload.i18n.axis] || payload.i18n.default);
      doc.documentElement.lang = locale === 'zh' ? 'zh-CN' : locale;
      doc.documentElement.setAttribute('data-locale', locale);
      try { window.__SCREEN_LOCALE__ = locale; } catch (localeErr) { /* ignore */ }
    }
    if (opts2.updateHash !== false) writeHash(values);
    // 只有首屏滚动数字；切状态时直接换值，避免每次都从 0 数一遍
    if (stage && opts2.initial === true) animateCounts(stage);
    requestAnimationFrame(function () {
      Object.keys(charts).forEach(function (id) {
        try { charts[id].resize(); } catch (err) { /* ignore */ }
      });
    });
    restoreMapMetrics();
    restoreTableSorts();
    // 切页/换布局：先离场（旧面板淡出位移），换完状态后按 KPI → 主视觉 → 其余面板错峰入场；
    // 普通筛选切换保留轻量淡入，避免每次筛选都整屏重排
    if (stage && opts2.initial !== true && !prefersStill()) {
      if (pageSwitch) {
        stage.classList.remove('is-state-swap');
        var flipIds = playSharedFlip(pendingFlipRects);
        pendingFlipRects = null;
        playPageEnter(pageDir, flipIds);
        animateCounts(stage);
      }
      else {
        // 非页面切换（周期/筛选/品种等 tab）：原地更新，不加整屏入场/位移动画，避免页面晃动
        stage.classList.remove('is-page-enter');
        stage.classList.remove('is-state-swap');
        if (stateSwapTimer) {
          clearTimeout(stateSwapTimer);
          stateSwapTimer = null;
        }
      }
    }
    if (prefersStill() || !pageSwitch) pendingFlipRects = null;
    applyPriorityDegrade();
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(function () { applyPriorityDegrade(); });
    // client-live 等外部运行时可在状态切换后把最新数据重新贴到新 DOM
    if (typeof window.__SCREEN_ON_STATE__ === 'function') {
      try { window.__SCREEN_ON_STATE__(key) } catch (err) { /* 外部钩子失败不影响状态切换 */ }
    }
  }

  var values = valuesFromHash();

  function resetDescendants(next, axisName) {
    payload.axes.forEach(function (other) {
      if (other.parent === axisName) {
        next[other.name] = aggregateOf(other);
        resetDescendants(next, other.name);
      }
    });
  }

  function setAxis(axisName, value) {
    var axis = axisByName[axisName];
    if (!axis) return;
    var resolved = axisValueOf(axis, value);
    if (resolved === null) return;
    if (!childAllowed(axis, values, resolved)) return;
    if (String(values[axisName]) === String(resolved)) return;
    var next = {};
    for (var k in values) next[k] = values[k];
    next[axisName] = resolved;
    if (axis.control !== 'drill') {
      // 切换 segment 时默认把所有下钻轴复位；resetDrill:false 可保留当前省份
      if (axis.resetDrill !== false) {
        for (var i = 0; i < drillAxes.length; i += 1) next[drillAxes[i].name] = aggregateOf(drillAxes[i]);
      }
    }
    else {
      // 换到另一个省/市时，子轴回到「全部」，避免沿用上一个父级的城市
      resetDescendants(next, axisName);
    }
    clampScopedAxes(next);
    var key = stateKeyOf(next);
    if (!hasState(key)) return;
    var previousValue = values[axisName];
    values = next;
    applyState(key, { updateHash: true, axis: axisName, fromValue: previousValue, toValue: resolved });
  }

  function applyMapMetric(widget, field) {
    var id = widget.getAttribute('data-id');
    var script = widget.querySelector('script.map-metric-data');
    if (!script) return false;
    var config;
    try { config = JSON.parse(script.textContent || '{}'); }
    catch (e) { return false; }
    var metric = null;
    for (var i = 0; i < (config.metrics || []).length; i += 1) {
      if (config.metrics[i] && config.metrics[i].field === field) { metric = config.metrics[i]; break; }
    }
    if (!metric) return false;
    var inst = window.__SCREEN_GET_CHART__ ? window.__SCREEN_GET_CHART__('chart-' + id) : null;
    if (!inst) return false;
    var fields = config.tooltipFields || [];
    function fmt(value, digits, unit) {
      if (value == null || value === '') return '—';
      var num = Number(value);
      if (!isFinite(num)) return String(value);
      var places = Number.isInteger(digits) ? digits : 1;
      var text = num.toLocaleString('en-US', { minimumFractionDigits: places, maximumFractionDigits: places });
      return unit ? (unit === '%' ? text + '%' : text + ' ' + unit) : text;
    }
    var data = (config.regions || []).map(function (region) {
      var value = field === 'value' ? region.value : (region.fields ? region.fields[field] : null);
      var tip = [];
      if (metric.label) tip.push(metric.label + '：' + fmt(value, metric.digits, metric.unit));
      for (var j = 0; j < fields.length; j += 1) {
        var f = fields[j];
        if (!f || f.key === field) continue;
        var other = f.key === 'value' ? region.value : (region.fields ? region.fields[f.key] : null);
        if (other == null) continue;
        tip.push(f.label + '：' + fmt(other, f.digits, f.unit));
      }
      var item = { name: region.name, value: value, __tip: tip };
      if (config.focusName && region.name !== config.focusName) item.itemStyle = { opacity: 0.2 };
      return item;
    });
    var option = inst.getOption();
    var vm = Array.isArray(option.visualMap) ? option.visualMap[0] : option.visualMap;
    var pieces = metric.pieces && metric.pieces.length ? metric.pieces : null;
    var nextVm = {
      show: vm ? vm.show : true,
      left: vm ? vm.left : 12,
      bottom: vm ? vm.bottom : 10,
      orient: vm ? vm.orient : 'vertical',
      textStyle: vm ? vm.textStyle : undefined,
      inRange: vm ? vm.inRange : undefined,
    };
    if (pieces) {
      nextVm.type = 'piecewise';
      nextVm.pieces = pieces;
      nextVm.itemWidth = 14;
      nextVm.itemHeight = 14;
    }
    else {
      nextVm.type = 'continuous';
      nextVm.min = metric.min;
      nextVm.max = metric.max;
      nextVm.itemWidth = 9;
      nextVm.itemHeight = 70;
      if (vm && vm.text) nextVm.text = vm.text;
    }
    inst.setOption({ visualMap: nextVm, series: [{ data: data }] }, { replaceMerge: ['visualMap'] });
    var titleEl = widget.querySelector('.w-title > span');
    if (titleEl && metric.title) titleEl.textContent = metric.title;
    var buttons = widget.querySelectorAll('[data-map-metric]');
    for (var k = 0; k < buttons.length; k += 1) {
      if (buttons[k].getAttribute('data-map-metric') === field) buttons[k].classList.add('is-active');
      else buttons[k].classList.remove('is-active');
    }
    return true;
  }

  function switchMapMetric(button) {
    var widget = button.closest('[data-id]');
    if (!widget) return;
    var field = button.getAttribute('data-map-metric');
    if (applyMapMetric(widget, field)) mapMetricState[widget.getAttribute('data-id')] = field;
  }

  function restoreMapMetrics() {
    var scripts = doc.querySelectorAll('script.map-metric-data');
    for (var i = 0; i < scripts.length; i += 1) {
      var widget = scripts[i].closest('[data-id]');
      if (!widget) continue;
      var field = mapMetricState[widget.getAttribute('data-id')];
      if (field) applyMapMetric(widget, field);
    }
  }

  function applyTableSort(widget, header, index, dir) {
    var track = widget.querySelector('.tbl-scroll .tbl-track');
    if (!track) return false;
    var rows = Array.prototype.slice.call(track.querySelectorAll('.tbl-row'));
    rows.sort(function (a, b) {
      var ac = a.children[index];
      var bc = b.children[index];
      var av = ac ? ac.getAttribute('data-sort-value') : '';
      var bv = bc ? bc.getAttribute('data-sort-value') : '';
      var an = Number(av);
      var bn = Number(bv);
      var aNum = av !== '' && av != null && isFinite(an);
      var bNum = bv !== '' && bv != null && isFinite(bn);
      if (aNum && bNum) return dir === 'asc' ? an - bn : bn - an;
      var cmp = String(av).localeCompare(String(bv), 'zh-Hans-CN');
      return dir === 'asc' ? cmp : -cmp;
    });
    rows.forEach(function (row) { track.appendChild(row); });
    var heads = widget.querySelectorAll('[data-sort-key]');
    for (var i = 0; i < heads.length; i += 1) {
      heads[i].classList.remove('is-sorted');
      heads[i].removeAttribute('data-sort-dir');
    }
    if (header) {
      header.classList.add('is-sorted');
      header.setAttribute('data-sort-dir', dir);
    }
    return true;
  }

  function sortTable(header) {
    var widget = header.closest('[data-id]');
    if (!widget) return;
    var index = Number(header.getAttribute('data-sort-index'));
    if (!isFinite(index)) return;
    var dir = header.getAttribute('data-sort-dir') === 'asc' ? 'desc' : 'asc';
    if (!applyTableSort(widget, header, index, dir)) return;
    tableSortState[widget.getAttribute('data-id')] = { index: index, dir: dir };
  }

  function restoreTableSorts() {
    var widgets = doc.querySelectorAll('[data-id]');
    for (var i = 0; i < widgets.length; i += 1) {
      var widget = widgets[i];
      var saved = tableSortState[widget.getAttribute('data-id')];
      if (!saved) continue;
      var header = widget.querySelector('[data-sort-index="' + saved.index + '"]');
      if (header) applyTableSort(widget, header, saved.index, saved.dir);
    }
  }

  function drillBack() {
    var axis = deepestDrilled(values);
    if (!axis) return false;
    setAxis(axis.name, aggregateOf(axis));
    return true;
  }

  add(doc, 'click', function (event) {
    var target = event.target;
    if (!target || !target.closest) return;
    if (target.closest('[data-skin-close]') || (skinBackdrop && target === skinBackdrop)) {
      skinClose();
      return;
    }
    var seg = target.closest('.seg-btn, .skin-swatch, .w-panel-tab, .w-title-action, .hero-overlay, .shell-nav-btn');
    if (seg) {
      var axis = seg.getAttribute('data-axis');
      var value = seg.getAttribute('data-value');
      if (axis) setAxis(axis, value);
      var more = seg.closest('.seg-more');
      if (more) more.removeAttribute('open');
      if (seg.classList.contains('skin-swatch')) skinClose();
      return;
    }
    var back = target.closest('#state-back');
    if (back) {
      drillBack();
      return;
    }
    var metricBtn = target.closest('[data-map-metric]');
    if (metricBtn) {
      switchMapMetric(metricBtn);
      return;
    }
    var sortHead = target.closest('[data-sort-key]');
    if (sortHead) {
      sortTable(sortHead);
      return;
    }
    var pageBtn = target.closest('[data-media-page]');
    if (pageBtn) {
      var wall = pageBtn.closest('.media-wall');
      if (wall) {
        var page = pageBtn.getAttribute('data-media-page');
        var pages = wall.querySelectorAll('.media-page');
        var pageBtns = wall.querySelectorAll('[data-media-page]');
        for (var pi = 0; pi < pages.length; pi += 1) {
          pages[pi].classList.toggle('is-active', pages[pi].getAttribute('data-page') === page);
        }
        for (var pb = 0; pb < pageBtns.length; pb += 1) {
          pageBtns[pb].classList.toggle('is-active', pageBtns[pb] === pageBtn);
        }
      }
      return;
    }
    var item = target.closest('[data-drill-value]');
    if (item) activateDrillItem(item);
  });

  add(doc, 'change', function (event) {
    var target = event.target;
    if (!target || !target.closest) return;
    var select = target.closest('select[data-axis]');
    if (!select) return;
    setAxis(select.getAttribute('data-axis'), select.value);
  });

  function activateDrillItem(item) {
    var itemAxisName = item.getAttribute('data-drill-axis') || (drillAxis && drillAxis.name);
    var itemAxis = itemAxisName ? axisByName[itemAxisName] : null;
    if (!itemAxis) return;
    var hit = resolveDrillClick(itemAxis, item.getAttribute('data-drill-value'));
    if (hit) setAxis(hit.axis.name, hit.value);
  }

  add(doc, 'keydown', function (event) {
    if (tourController && tourController.handleKey(event)) return;
    if (event.key === 'Escape') {
      if (skinClose()) return;
      drillBack();
      return;
    }
    if (shortcutMatches(event)) {
      var tag = event.target && event.target.tagName ? String(event.target.tagName) : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      event.preventDefault();
      skinToggle();
      return;
    }
    // rank 等带 tabindex 的下钻条目支持 Enter / 空格
    if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar') return;
    var target = event.target;
    if (!target || !target.closest) return;
    var item = target.closest('[data-drill-value]');
    if (!item) return;
    event.preventDefault();
    activateDrillItem(item);
  });

  add(window, 'hashchange', function () {
    var next = valuesFromHash();
    var key = stateKeyOf(next);
    if (!hasState(key)) return;
    values = next;
    applyState(key, { updateHash: false });
  });

  // 初始状态：base 的 DOM 已在 HTML 里；图表交给 applyState 统一初始化，
  // 这样才能在 shared 模式下先等省内底图加载完成
  appliedWidgets = {};
  payload.widgetIds.forEach(function (id) {
    appliedWidgets[id] = payload.baseWidgets[id];
  });
  currentLayout = payload.widgetIds.slice();
  applyState(stateKeyOf(values), { updateHash: false, initial: true });

  var stateDirector = payload.director || window.__SCREEN_DIRECTOR__ || null;
  if (stateDirector) {
    var tourInitialKey = null;
    var tourInitialValues = null;
    tourController = createTour(stateDirector, {
      onStart: function () { tourInitialKey = currentKey; tourInitialValues = copyValues(values); },
      applyBeat: function (beat) {
        if (beat && beat.key && hasState(beat.key) && beat.values) {
          values = copyValues(beat.values);
          applyState(beat.key, { updateHash: false });
        }
      },
      onStop: function () {
        if (tourInitialKey && payload && currentKey !== tourInitialKey) {
          values = copyValues(tourInitialValues);
          applyState(tourInitialKey, { updateHash: false });
        }
      }
    }, false);
    if (tourController && tourController.autoStart) {
      setTimeout(function () { if (tourController) tourController.start(); }, 180);
    }
  }

  return function cleanup() {
    if (tourController) { try { tourController.destroy(); } catch (err) { /* ignore */ } tourController = null; }
    listeners.forEach(function (pair) { pair[0].removeEventListener(pair[1], pair[2]); });
    cleanupTasks.forEach(function (fn) { fn(); });
    Object.keys(charts).forEach(function (id) {
      stopCarousel(id);
      try { charts[id].dispose(); } catch (err) { /* ignore */ }
    });
    charts = {};
  };
}`



const TOUR_SNIPPETS = [
  "  var tourController = null;\n",
  `    var staticDirector = window.__SCREEN_DIRECTOR__ || null;
    if (staticDirector) {
      tourController = createTour(staticDirector, {}, true);
      if (tourController && tourController.autoStart) {
        setTimeout(function () { if (tourController) tourController.start(); }, 160);
      }
    }
`,
  "    if (tourController && tourController.handleKey(event)) return;\n",
  `  var stateDirector = payload.director || window.__SCREEN_DIRECTOR__ || null;
  if (stateDirector) {
    var tourInitialKey = null;
    var tourInitialValues = null;
    tourController = createTour(stateDirector, {
      onStart: function () { tourInitialKey = currentKey; tourInitialValues = copyValues(values); },
      applyBeat: function (beat) {
        if (beat && beat.key && hasState(beat.key) && beat.values) {
          values = copyValues(beat.values);
          applyState(beat.key, { updateHash: false });
        }
      },
      onStop: function () {
        if (tourInitialKey && payload && currentKey !== tourInitialKey) {
          values = copyValues(tourInitialValues);
          applyState(tourInitialKey, { updateHash: false });
        }
      }
    }, false);
    if (tourController && tourController.autoStart) {
      setTimeout(function () { if (tourController) tourController.start(); }, 180);
    }
  }
`,
  "      if (tourController) { try { tourController.destroy(); } catch (err) { /* ignore */ } tourController = null; }\n",
  "    if (tourController) { try { tourController.destroy(); } catch (err) { /* ignore */ } tourController = null; }\n",
]

/** 按是否启用 director / 大状态按需加载输出运行时源码，未启用的页面保持原有字节 */
export function runtimeFn(withTour = false, withLazy = false) {
  let out = RUNTIME_FN
  if (withTour) return withLazy ? out : stripLazyRuntime(out)
  const a = out.indexOf('  /* ---------------- Director / 自动巡演 ---------------- */')
  const b = out.indexOf('  /* ---------------- 无状态：直接初始化 ---------------- */')
  if (a >= 0 && b > a) out = out.slice(0, a) + out.slice(b)
  for (const snippet of TOUR_SNIPPETS) out = out.split(snippet).join('')
  // 移除状态巡演初始化后留下的多余空行，保证无 director 页面与旧运行时逐字节一致
  out = out.replace("initial: true });\n\n\n  return function cleanup()", "initial: true });\n\n  return function cleanup()")
  return withLazy ? out : stripLazyRuntime(out)
}

function stripLazyRuntime(out) {
  const a = out.indexOf('  // 大状态屏按需加载：')
  const b = out.indexOf('  function add(target, type, handler) {', a)
  if (a >= 0 && b > a) out = out.slice(0, a) + out.slice(b)
  const guard = "    if (payload && payload.lazyState && !lazyStateLoaded && key !== payload.base) {\n"
    + "      loadLazyState().then(function () {\n"
    + "        applyState(hasState(key) ? key : payload.base, options);\n"
    + "      }, function () { /* 错误已在 loadLazyState 中记录 */ });\n"
    + "      return;\n"
    + "    }\n"
  out = out.replace(guard, '')
  out = out.replace(
    "    if (!hasState(key)) key = payload.base;\n    if (!payload.states[key]) payload.states[key] = {};\n",
    "    if (!payload.states[key]) key = payload.base;\n",
  )
  out = out.split('if (!hasState(key)) return;').join('if (!payload.states[key]) return;')
  out = out.split('beat && beat.key && hasState(beat.key) && beat.values').join('beat && beat.key && payload.states[beat.key] && beat.values')
  return out
}
