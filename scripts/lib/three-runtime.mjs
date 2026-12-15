/**
 * three 引擎地图的浏览器运行时。
 *
 * 只在产物里出现 `map.engine:"three"` 时由 render 内联（或落到 shared assets），
 * 不进入默认运行时，保证关闭 three 的旧产物字节与哈希完全不变。
 *
 * 自包含：不依赖 bootScreen 的闭包。通过 MutationObserver 接管组件 HTML 的替换，
 * 点击写 location.hash，复用现有运行时的 hashchange → applyState 管线。
 *
 * 有状态屏的数据放在 `__SCREEN_STATE__.threeBase / states[key].three`：
 * 组件 HTML 在各状态间保持一致，切页时只 setOption 更新颜色/高度，实例和相机常驻。
 */

export const THREE_RUNTIME_FN = `(function () {
  var instances = {};
  var mapData = {};
  var cameraMemory = {};

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function geoJsonOf(name) {
    if (!name || name === 'china') return window.__CHINA_GEO__ || null;
    var province = /^prov-(\\d+)$/.exec(String(name));
    if (province) return (window.__GEO_PROVINCES__ || {})[province[1]] || null;
    if (String(name).indexOf('custom-') === 0) {
      var custom = window.__THREE_GEO_CUSTOM__ || window.__GEO_CUSTOM__ || {};
      return custom[String(name).slice(7)] || null;
    }
    return null;
  }

  function showError(host, message) {
    host.innerHTML = '<div class="chart-error">3D 地图渲染失败<br/><small>' + escapeHtml(message) + '</small></div>';
    window.__SCREEN_ERRORS__ = window.__SCREEN_ERRORS__ || [];
    window.__SCREEN_ERRORS__.push({ el: host.id, message: message });
    console.error('[screen-gen] 3D 地图渲染失败', host.id, message);
  }

  function valueOf(row, field) {
    if (!row) return null;
    var raw = field === 'value' || !field
      ? row.value
      : (row.fields && Object.prototype.hasOwnProperty.call(row.fields, field) ? row.fields[field] : null);
    if (raw === null || raw === undefined || raw === '') return null;
    var n = Number(raw);
    return isFinite(n) ? n : null;
  }

  function formatField(raw, field) {
    var text = String(raw);
    if (field.digits !== null && field.digits !== undefined && isFinite(Number(raw))) {
      text = Number(raw).toFixed(Math.max(0, Math.min(6, field.digits)));
    }
    return field.unit ? text + field.unit : text;
  }

  function tooltipHtml(data, event) {
    if (!data) return '';
    var name = event && event.properties && event.properties.name
      ? event.properties.name
      : (event && event.id) || '';
    var row = null;
    var rows = data.regions || [];
    for (var i = 0; i < rows.length; i += 1) {
      if (String(rows[i].name) === String(name)) { row = rows[i]; break; }
    }
    var lines = ['<strong>' + escapeHtml(name) + '</strong>'];
    if (event && event.value !== null && event.value !== undefined) {
      lines.push('数值：' + escapeHtml(Number(event.value).toFixed(1)));
    }
    var fields = data.tooltip || [];
    for (var f = 0; f < fields.length; f += 1) {
      var field = fields[f];
      if (!row || !row.fields || row.fields[field.key] === undefined || row.fields[field.key] === null) continue;
      lines.push(escapeHtml(field.label) + '：' + escapeHtml(formatField(row.fields[field.key], field)));
    }
    return lines.join('<br/>');
  }

  /* ---------- state：点击写 hash，交给现有运行时切换 ---------- */

  function shortName(name) {
    return String(name || '').replace(/(壮族自治区|回族自治区|维吾尔自治区|特别行政区|自治区|自治州|地区|盟|省|市)$/, '');
  }

  function highlight(name) {
    var short = shortName(name);
    var rows = document.querySelectorAll('[data-drill-value]');
    for (var i = 0; i < rows.length; i += 1) {
      rows[i].classList.toggle('is-linked', !!short && shortName(rows[i].getAttribute('data-drill-value')) === short);
    }
  }

  /** 联动同 linkGroup 的面板条目（与 2D 地图/图表悬停联动一致） */
  function linkPanel(host, name, on) {
    var owner = host && host.closest ? host.closest('[data-link-group]') : null;
    if (!owner) return;
    var group = owner.getAttribute('data-link-group');
    if (!group) return;
    var short = shortName(name);
    var cells = document.querySelectorAll('[data-link-key]');
    for (var i = 0; i < cells.length; i += 1) {
      var cell = cells[i];
      var parent = cell.closest('[data-link-group]');
      if (!parent || parent.getAttribute('data-link-group') !== group) continue;
      var key = String(cell.getAttribute('data-link-key') || '');
      var hit = !!short && (key === String(name) || shortName(key) === short);
      cell.classList.toggle('is-linked', on && hit);
    }
  }

  function hoverLink(host, name) {
    highlight(name);
    linkPanel(host, name, !!name);
  }

  function bindThreeLinks(host, inst) {
    if (!inst || inst.__linkBound) return;
    inst.__linkBound = true;
    if (typeof inst.on !== 'function') return;
    var eventName = function (ev) {
      return ev && ((ev.properties && ev.properties.name) || ev.id || ev.name) || '';
    };
    inst.on('hover', function (ev) { hoverLink(host, eventName(ev)); });
    inst.on('mouseleave', function () { hoverLink(host, ''); });
    inst.on('poiHover', function (ev) { hoverLink(host, eventName(ev)); });
    inst.on('poiLeave', function () { hoverLink(host, ''); });
    inst.on('poiClick', function (ev) {
      var name = eventName(ev);
      if (name) handleClick(host, name);
    });
  }

  function parseHash() {
    var out = {};
    var raw = String(location.hash || '').slice(1);
    if (!raw) return out;
    raw.split('&').forEach(function (pair) {
      if (!pair) return;
      var idx = pair.indexOf('=');
      var key = idx < 0 ? pair : pair.slice(0, idx);
      var value = idx < 0 ? '' : pair.slice(idx + 1);
      try { out[decodeURIComponent(key)] = decodeURIComponent(value.replace(/\\+/g, ' ')); }
      catch (err) { out[key] = value; }
    });
    return out;
  }

  function axisValue(axis, rawName) {
    if (!axis || rawName === undefined || rawName === null) return null;
    var text = String(rawName);
    var values = (axis.values || []).map(String);
    if (values.indexOf(text) >= 0) return text;
    if (axis.labelToValue && axis.labelToValue[text] !== undefined) return String(axis.labelToValue[text]);
    if (axis.fulls && axis.fulls[text]) return String(axis.fulls[text]);
    var short = shortName(text);
    if (values.indexOf(short) >= 0) return short;
    var labels = axis.labels || {};
    for (var label in labels) {
      if (label === text) return String(axis.labelToValue && axis.labelToValue[label] !== undefined ? axis.labelToValue[label] : label);
      if (text.indexOf(label) === 0 || label.indexOf(text) === 0) {
        return String(axis.labelToValue && axis.labelToValue[label] !== undefined ? axis.labelToValue[label] : label);
      }
    }
    return null;
  }

  function navigate(axisName, value) {
    var payload = window.__SCREEN_STATE__;
    if (!payload) return;
    var axes = payload.axes || [];
    var params = parseHash();
    params[axisName] = String(value);
    var clear = function (parent) {
      axes.forEach(function (axis) {
        if (axis.parent !== parent) return;
        delete params[axis.name];
        clear(axis.name);
      });
    };
    clear(axisName);
    var parts = axes.map(function (axis) {
      var current = Object.prototype.hasOwnProperty.call(params, axis.name)
        ? params[axis.name]
        : (payload.defaults && payload.defaults[axis.name] !== undefined
          ? payload.defaults[axis.name]
          : (axis.default !== undefined ? axis.default : (axis.values || [])[0]));
      return axis.name + '=' + encodeURIComponent(String(current));
    });
    var next = '#' + parts.join('&');
    if (location.hash !== next) location.hash = next;
  }

  function handleClick(host, name) {
    highlight(name);
    var data = mapData[host.id];
    if (!data || !data.drill) return;
    var payload = window.__SCREEN_STATE__;
    if (!payload) return;
    var axes = payload.axes || [];
    var rootAxis = null;
    for (var i = 0; i < axes.length; i += 1) if (axes[i].name === data.drill.axis) rootAxis = axes[i];
    if (!rootAxis) return;
    var params = parseHash();
    var current = Object.prototype.hasOwnProperty.call(params, rootAxis.name)
      ? params[rootAxis.name]
      : (payload.defaults && payload.defaults[rootAxis.name] !== undefined ? payload.defaults[rootAxis.name] : rootAxis.default);
    var allKey = rootAxis.allKey !== undefined && rootAxis.allKey !== null ? rootAxis.allKey : rootAxis.default;
    if (data.drill.child && String(current) !== String(allKey)) {
      var childAxis = null;
      for (var j = 0; j < axes.length; j += 1) if (axes[j].name === data.drill.child) childAxis = axes[j];
      if (!childAxis) return;
      var city = axisValue(childAxis, name);
      if (city !== null) navigate(childAxis.name, city);
      return;
    }
    var province = axisValue(rootAxis, name);
    if (province !== null) navigate(rootAxis.name, province);
  }

  /* ---------- 数据解析 ---------- */

  function currentStateKey() {
    var payload = window.__SCREEN_STATE__;
    if (!payload || !payload.axes) return null;
    var parsed = parseHash();
    return payload.axes.map(function (axis) {
      var current = Object.prototype.hasOwnProperty.call(parsed, axis.name)
        ? parsed[axis.name]
        : (payload.defaults && payload.defaults[axis.name] !== undefined
          ? payload.defaults[axis.name]
          : (axis.default !== undefined ? axis.default : (axis.values || [])[0]));
      return axis.name + '=' + encodeURIComponent(String(current));
    }).join('&');
  }

  function dataFromPayload(host, key) {
    var payload = window.__SCREEN_STATE__;
    if (!payload) return null;
    var state = key && payload.states ? payload.states[key] : null;
    if (state && state.three && state.three[host.id]) return state.three[host.id];
    if (payload.threeBase && payload.threeBase[host.id]) return payload.threeBase[host.id];
    return null;
  }

  function dataFromScript(host) {
    var body = host.parentNode;
    var script = body && body.querySelector ? body.querySelector('script.three-data') : null;
    if (!script) return null;
    try { return JSON.parse(script.textContent || script.innerHTML || 'null'); }
    catch (err) { return { __error: 'three-data 解析失败：' + (err && err.message ? err.message : err) }; }
  }

  function resolveData(host, key) {
    return dataFromPayload(host, key) || dataFromScript(host);
  }

  /* ---------- 着色 / 高度 ---------- */

  function heatOf(data) {
    var cfg = data.three || {};
    var mode = data.mode === 'delta' ? 'delta' : 'value';
    var field = mode === 'delta' ? 'delta' : data.colorField;
    var heatData = {};
    var hasHeat = false;
    var maxAbs = 0;
    var rows = data.regions || [];
    for (var i = 0; i < rows.length; i += 1) {
      var value = valueOf(rows[i], field);
      if (value === null) continue;
      heatData[rows[i].name] = value;
      if (Math.abs(value) > maxAbs) maxAbs = Math.abs(value);
      hasHeat = true;
    }
    if (!hasHeat) return null;
    return {
      data: heatData,
      colors: mode === 'delta' ? ['#38bdf8', '#0f3b66', '#f97316'] : cfg.colors,
      range: mode === 'delta' && maxAbs > 0 ? [-maxAbs, maxAbs] : undefined,
      legend: cfg.legend !== false,
      legendTitle: cfg.legendTitle || (mode === 'delta' ? '同比变化' : '数值'),
      formatter: (function (deltaMode) {
        return function (v) {
          var n = Number(v);
          if (deltaMode) return (n > 0 ? '+' : '') + n.toFixed(1);
          return n.toFixed(1);
        };
      })(mode === 'delta'),
    };
  }

  /** heightField：把字段值映射成每个区县的挤出高度（默认全局 height 的 0.25–1.6 倍，可配 heightRange）。 */
  function applyHeights(inst, data, cfg) {
    cfg = cfg || {};
    if (!data.heightField || !inst || !inst.layer || !inst.layer.regions) return;
    var values = {};
    var min = Infinity;
    var max = -Infinity;
    var rows = data.regions || [];
    for (var i = 0; i < rows.length; i += 1) {
      var v = valueOf(rows[i], data.heightField);
      if (v === null) continue;
      values[rows[i].name] = v;
      if (v < min) min = v;
      if (v > max) max = v;
    }
    if (!isFinite(min)) return;
    var base = Number(cfg.height) > 0 ? Number(cfg.height) : 4;
    var range = cfg.heightRange;
    var useRange = range && range.length === 2 && isFinite(range[0]) && isFinite(range[1]) ? range : null;
    for (var r = 0; r < inst.layer.regions.length; r += 1) {
      var region = inst.layer.regions[r];
      var value = values[region.id];
      if (value === undefined) continue;
      var t = max > min ? (value - min) / (max - min) : 0.5;
      var height = useRange
        ? Number(useRange[0]) + t * (Number(useRange[1]) - Number(useRange[0]))
        : base * (0.25 + t * 1.35);
      region.baseHeight = height;
      region.hoverHeight = height * 1.6;
      region.currentHeight = height;
      region.targetHeight = height;
      region.group.scale.y = height;
    }
  }

  /** points → three-map-3d POI；three.poi 可覆盖 shape/plane/size/label 等。 */
  function poiOption(data) {
    var cfg = data.three && data.three.poi;
    if (cfg === false) return null;
    var list = data.points || [];
    if (!list.length) return null;
    var base = {
      data: list,
      idField: 'name',
      shape: 'circle',
      plane: 'billboard',
      size: { field: 'value', range: [0, 100], min: 8, max: 20 },
      colorHeat: { field: 'value', colors: data.three.colors, legend: false },
      label: { text: '{name}', position: 'top', fontSize: 12 },
      hover: { color: '#fbbf24', scale: 1.4 },
    };
    return Object.assign(base, cfg && typeof cfg === 'object' ? cfg : {});
  }

  /** bars → three-map-3d 3D 柱图；three.bar 可覆盖 heightField/heightRange/shape 等。 */
  function barOption(data) {
    var cfg = data.three && data.three.bar;
    if (!cfg || cfg === false) return null;
    var list = data.bars || [];
    if (!list.length) return null;
    var base = {
      data: list,
      idField: 'name',
      heightField: 'value',
      heightRange: [2, 20],
      shape: 'cylinder',
      width: 1.6,
      color: '#38bdf8',
      topColor: '#67e8f9',
    };
    return Object.assign(base, cfg);
  }

  /* ---------- 实例生命周期 ---------- */

  function init(host, key) {
    if (!host || !host.id || instances[host.id]) return instances[host.id] || null;
    var data = resolveData(host, key);
    if (data && data.__error) { showError(host, data.__error); return null; }
    if (!data || !data.mapName) { showError(host, '缺少 three-data 数据载荷（产物可能被裁剪）'); return null; }
    if (!window.THREE || !window.ThreeMap3D) {
      showError(host, '缺少 three 运行库：engine:"three" 需要 --assets inline 或 shared');
      return null;
    }
    var geoJson = geoJsonOf(data.mapName);
    if (!geoJson) {
      showError(host, '缺少底图边界 ' + data.mapName + '：请检查 province/geo 与 --assets 资源');
      return null;
    }
    var cfg = data.three || {};
    var camera = { tilt: cfg.tilt };
    var remembered = cameraMemory[host.id];
    if (remembered) {
      camera = { tilt: remembered.tilt, position: remembered.position, target: remembered.target };
    }
    var controls = cfg.controls === 'none' ? false : {
      rotate: cfg.controls !== 'zoom',
      zoom: cfg.controls !== 'rotate',
      pan: false,
    };
    var option = {
      geoJson: geoJson,
      height: cfg.height,
      material: cfg.material === 'standard' ? false : { preset: cfg.material },
      borderColor: cfg.borderColor || '#7fd4ff',
      borderOpacity: Number.isFinite(Number(cfg.borderOpacity)) ? Number(cfg.borderOpacity) : 0.55,
      camera: camera,
      controls: controls,
      hover: { color: cfg.hoverColor || '#7dd3fc', heightScale: 1.6 },
      tooltip: {
        enabled: true,
        formatter: function (event) { return tooltipHtml(mapData[host.id], event); },
      },
      onClick: function (event) {
        var name = event && event.properties && event.properties.name
          ? event.properties.name
          : (event && event.id) || '';
        handleClick(host, name);
      },
    };
    var heat = heatOf(data);
    if (heat) option.heat = heat;
    else option.color = (cfg.colors && cfg.colors[Math.floor(cfg.colors.length / 2)]) || '#1d6fa5';
    var poi = poiOption(data);
    var bar = barOption(data);
    if (poi) option.poi = poi;
    if (bar) {
      option.bar = bar;
      if (typeof bar === 'object' && !bar.onClick) {
        bar.onClick = function (ev) {
          var name = ev && ((ev.properties && ev.properties.name) || ev.id || ev.name) || '';
          if (name) handleClick(host, name);
        };
      }
    }
    if (cfg.effects) option.effects = cfg.effects;
    if (typeof cfg.background === 'string' && cfg.background && cfg.background !== 'transparent') option.background = cfg.background;
    if (Number.isFinite(Number(cfg.ambientLight))) option.ambientLight = Number(cfg.ambientLight);
    if (Number.isFinite(Number(cfg.directionalLight))) option.directionalLight = Number(cfg.directionalLight);
    if (cfg.shadow === true) option.shadow = true;
    if (Number.isFinite(Number(cfg.pixelRatio))) option.pixelRatio = Number(cfg.pixelRatio);
    if (Number.isFinite(Number(cfg.maxFps))) option.maxFps = Number(cfg.maxFps);
    mapData[host.id] = data;
    try {
      instances[host.id] = window.ThreeMap3D.createMap(host, option);
      applyHeights(instances[host.id], data, cfg);
      bindThreeLinks(host, instances[host.id]);
      host.setAttribute('data-three-ready', '1');
      window.__SCREEN_THREE_READY__ = Math.round(performance.now());
      return instances[host.id];
    }
    catch (err) {
      showError(host, String(err && err.message ? err.message : err));
      return null;
    }
  }

  function rememberCamera(id, inst) {
    try {
      cameraMemory[id] = {
        position: inst.camera.position.toArray(),
        target: inst.controls && inst.controls.target ? inst.controls.target.toArray() : null,
        tilt: inst.currentTilt,
      };
    }
    catch (err) { /* 相机读取失败就退回默认视角 */ }
  }

  /** 同一张底图的数据切换：只更新热力/高度/POI/柱图，不重建实例与相机。 */
  function update(host, data, key) {
    var inst = instances[host.id];
    if (!inst) return init(host, key);
    var prev = mapData[host.id];
    var cfg = data.three || {};
    var heat = heatOf(data);
    var poi = poiOption(data);
    var bar = barOption(data);
    if (!prev || prev.mapName !== data.mapName) {
      // 换底图（省 → 市）：复用实例，用 setOption 重建几何，相机按记忆恢复
      var geoJson = geoJsonOf(data.mapName);
      if (!geoJson) {
        rememberCamera(host.id, inst);
        try { inst.dispose(); } catch (err) { /* ignore */ }
        delete instances[host.id];
        delete mapData[host.id];
        return init(host, key);
      }
      var camera = cameraMemory[host.id] || { tilt: cfg.tilt };
      var next = {
        geoJson: geoJson,
        camera: { tilt: camera.tilt, position: camera.position, target: camera.target },
        heat: heat || null,
        poi: poi || null,
        bar: bar || null,
      };
      if (!heat) next.color = (cfg.colors && cfg.colors[Math.floor(cfg.colors.length / 2)]) || '#1d6fa5';
      try {
        inst.setOption(next);
        applyHeights(inst, data, cfg);
        mapData[host.id] = data;
        return;
      }
      catch (err) {
        rememberCamera(host.id, inst);
        try { inst.dispose(); } catch (err2) { /* ignore */ }
        delete instances[host.id];
        delete mapData[host.id];
        return init(host, key);
      }
    }
    var patch = { heat: heat, poi: poi || null, bar: bar || null };
    if (!heat) patch.color = (cfg.colors && cfg.colors[Math.floor(cfg.colors.length / 2)]) || '#1d6fa5';
    try {
      inst.setOption(patch);
    }
    catch (err) { /* 老版本库没有增量能力时保持原色 */ }
    applyHeights(inst, data, cfg);
    mapData[host.id] = data;
  }

  function initAll(root, key) {
    if (!root || !root.querySelectorAll) return;
    var maps = root.querySelectorAll('.three-map');
    for (var i = 0; i < maps.length; i += 1) init(maps[i], key);
  }

  /** 组件被整段替换前保存相机，避免切状态后视角跳回默认。 */
  function snapshot(root) {
    if (!root || !root.querySelectorAll) return;
    var maps = root.querySelectorAll('.three-map');
    for (var i = 0; i < maps.length; i += 1) {
      var host = maps[i];
      var inst = instances[host.id];
      if (!inst) continue;
      rememberCamera(host.id, inst);
      try { inst.dispose(); } catch (err2) { /* ignore */ }
      delete instances[host.id];
      delete mapData[host.id];
    }
  }

  /** 状态切换后按 payload 更新现存实例；被替换掉的组件交给 MutationObserver 重建。 */
  function refresh(key) {
    var scope = document.getElementById('screen-widgets')
      || document.getElementById('stage')
      || document.body;
    if (!scope) return;
    var maps = scope.querySelectorAll('.three-map');
    for (var i = 0; i < maps.length; i += 1) {
      var host = maps[i];
      if (!document.body.contains(host)) continue;
      var inst = instances[host.id];
      // 组件刚被替换时旧 canvas 已脱离文档，交给 MutationObserver 重建
      if (inst && inst.getCanvas && !document.body.contains(inst.getCanvas())) continue;
      var data = resolveData(host, key);
      if (!data) continue;
      if (inst) update(host, data, key);
      else init(host, key);
    }
  }

  function boot() {
    var scope = document.getElementById('screen-widgets')
      || document.getElementById('stage')
      || document.body;
    if (!scope) return;
    initAll(scope, currentStateKey());
    // 接在既有 __SCREEN_ON_STATE__（client-live）之后，保证两条钩子都执行
    var previous = window.__SCREEN_ON_STATE__;
    window.__SCREEN_ON_STATE__ = function (key) {
      if (typeof previous === 'function') {
        try { previous(key); } catch (err) { /* ignore */ }
      }
      refresh(key || currentStateKey());
    };
    if (typeof window.MutationObserver !== 'function') return;
    new window.MutationObserver(function (records) {
      var i;
      for (i = 0; i < records.length; i += 1) {
        var removed = records[i].removedNodes || [];
        for (var r = 0; r < removed.length; r += 1) {
          if (removed[r] && removed[r].nodeType === 1) snapshot(removed[r]);
        }
      }
      for (i = 0; i < records.length; i += 1) {
        var added = records[i].addedNodes || [];
        for (var a = 0; a < added.length; a += 1) {
          if (added[a] && added[a].nodeType === 1) initAll(added[a], currentStateKey());
        }
      }
    }).observe(scope, { childList: true, subtree: true });
  }

  window.__SCREEN_THREE__ = { get: function (id) { return instances[id] || null; } };
  // 等 bootScreen 的首屏 applyState 完成后再接管，避免同一次任务里重复创建实例
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 0); });
  }
  else {
    setTimeout(boot, 0);
  }
})();`
