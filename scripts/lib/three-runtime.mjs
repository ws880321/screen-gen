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
  var fallbackState = {};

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

  /* ---------- 2D 矢量降级：WebGL 不可用 / three 加载或创建失败时，用 SVG 画出同一份区县与点位 ---------- */

  function supportsWebGL() {
    try {
      if (!window.WebGLRenderingContext) return false;
      var canvas = document.createElement('canvas');
      return !!(canvas.getContext('webgl') || canvas.getContext('experimental-webgl'));
    }
    catch (err) { return false; }
  }

  function parseHexColor(value) {
    var text = String(value || '').trim().replace('#', '');
    if (text.length === 3) text = text[0] + text[0] + text[1] + text[1] + text[2] + text[2];
    if (text.length !== 6 || !/^[0-9a-fA-F]{6}$/.test(text)) return null;
    return [parseInt(text.slice(0, 2), 16), parseInt(text.slice(2, 4), 16), parseInt(text.slice(4, 6), 16)];
  }

  function fallbackColor(value, data, min, max, maxAbs) {
    var cfg = data.three || {};
    var mode = data.mode === 'delta' ? 'delta' : 'value';
    var palette = mode === 'delta'
      ? ['#38bdf8', '#0f3b66', '#f97316']
      : ((cfg.colors && cfg.colors.length >= 2) ? cfg.colors : ['#0f3b66', '#1d6fa5', '#38bdf8', '#a5f3fc', '#fbbf24']);
    var t;
    if (mode === 'delta') t = maxAbs > 0 ? (value + maxAbs) / (2 * maxAbs) : 0.5;
    else t = max > min ? (value - min) / (max - min) : 0.5;
    t = Math.max(0, Math.min(1, t));
    var pos = t * (palette.length - 1);
    var i0 = Math.floor(pos);
    var i1 = Math.min(palette.length - 1, i0 + 1);
    var f = pos - i0;
    var c0 = parseHexColor(palette[i0]) || [30, 110, 170];
    var c1 = parseHexColor(palette[i1]) || c0;
    return 'rgb(' + Math.round(c0[0] + (c1[0] - c0[0]) * f) + ',' +
      Math.round(c0[1] + (c1[1] - c0[1]) * f) + ',' +
      Math.round(c0[2] + (c1[2] - c0[2]) * f) + ')';
  }

  function eachCoord(geometry, fn) {
    if (!geometry || !geometry.coordinates) return;
    var walk = function (node) {
      if (!node || !node.length) return;
      if (typeof node[0] === 'number') { fn(node); return; }
      for (var i = 0; i < node.length; i += 1) walk(node[i]);
    };
    walk(geometry.coordinates);
  }

  function ringToPath(ring, project) {
    if (!ring || !ring.length) return '';
    var d = '';
    for (var i = 0; i < ring.length; i += 1) {
      var p = project(ring[i]);
      d += (i === 0 ? 'M' : 'L') + p[0].toFixed(1) + ' ' + p[1].toFixed(1);
    }
    return d + 'Z';
  }

  function geometryToPath(geometry, project) {
    if (!geometry || !geometry.coordinates) return '';
    var type = geometry.type;
    if (type === 'Polygon') return geometry.coordinates.map(function (ring) { return ringToPath(ring, project); }).join('');
    if (type === 'MultiPolygon') {
      return geometry.coordinates.map(function (poly) {
        return poly.map(function (ring) { return ringToPath(ring, project); }).join('');
      }).join('');
    }
    if (type === 'LineString') return ringToPath(geometry.coordinates, project);
    if (type === 'MultiLineString') return geometry.coordinates.map(function (line) { return ringToPath(line, project); }).join('');
    return '';
  }

  function regionRowOf(data, name) {
    var rows = data.regions || [];
    var short = shortName(name);
    for (var i = 0; i < rows.length; i += 1) {
      if (String(rows[i].name) === String(name)) return rows[i];
    }
    for (var j = 0; j < rows.length; j += 1) {
      if (shortName(rows[j].name) === short) return rows[j];
    }
    return null;
  }

  function fallbackMarkup(data) {
    var rawGeo = geoJsonOf(data && data.mapName);
    if (!rawGeo || !Array.isArray(rawGeo.features) || !rawGeo.features.length) return '';
    var minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity;
    for (var i = 0; i < rawGeo.features.length; i += 1) {
      eachCoord(rawGeo.features[i] && rawGeo.features[i].geometry, function (pt) {
        var lng = Number(pt[0]);
        var lat = Number(pt[1]);
        if (!isFinite(lng) || !isFinite(lat)) return;
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      });
    }
    if (!isFinite(minLng) || !isFinite(minLat)) return '';
    var W = 1000, H = 720;
    var midLat = (minLat + maxLat) / 2;
    var cos = Math.cos(midLat * Math.PI / 180) || 1;
    var spanX = Math.max(1e-6, (maxLng - minLng) * cos);
    var spanY = Math.max(1e-6, maxLat - minLat);
    var scale = Math.min(W / spanX, H / spanY) * 0.92;
    var offX = (W - spanX * scale) / 2;
    var offY = (H - spanY * scale) / 2;
    var project = function (pt) {
      var lng = Number(pt[0]);
      var lat = Number(pt[1]);
      return [offX + (lng - minLng) * cos * scale, offY + (maxLat - lat) * scale];
    };
    var mode = data.mode === 'delta' ? 'delta' : 'value';
    var field = mode === 'delta' ? 'delta' : (data.colorField || 'value');
    var min = Infinity, max = -Infinity, maxAbs = 0;
    var rows = data.regions || [];
    for (var r = 0; r < rows.length; r += 1) {
      var rv = valueOf(rows[r], field);
      if (rv === null) continue;
      if (rv < min) min = rv;
      if (rv > max) max = rv;
      if (Math.abs(rv) > maxAbs) maxAbs = Math.abs(rv);
    }
    if (!isFinite(min)) { min = 0; max = 1; }
    var cfg = data.three || {};
    var border = cfg.borderColor || '#7fd4ff';
    var parts = [];
    for (var f = 0; f < rawGeo.features.length; f += 1) {
      var feature = rawGeo.features[f];
      var name = (feature && feature.properties && feature.properties.name) || '';
      if (!name) continue;
      var d = geometryToPath(feature.geometry, project);
      if (!d) continue;
      var row = regionRowOf(data, name);
      var value = row ? valueOf(row, field) : null;
      var fill = value === null ? 'rgba(120,160,200,.18)' : fallbackColor(value, data, min, max, maxAbs);
      var title = name + (value === null ? '' : '：' + value.toFixed(1));
      parts.push('<path class="fb-region" data-name="' + escapeHtml(name) + '" d="' + d + '" fill="' + fill + '" stroke="' + escapeHtml(border) + '" stroke-width="0.9"><title>' + escapeHtml(title) + '</title></path>');
    }
    var pointList = data.points || [];
    for (var p = 0; p < pointList.length; p += 1) {
      var point = pointList[p];
      if (!point || !isFinite(Number(point.lng)) || !isFinite(Number(point.lat))) continue;
      var xy = project([point.lng, point.lat]);
      var props = point.properties || {};
      var pv = Number(props.value);
      var ptitle = (props.name || '点位') + (isFinite(pv) ? '：' + pv.toFixed(1) : '');
      parts.push('<circle class="fb-point" cx="' + xy[0].toFixed(1) + '" cy="' + xy[1].toFixed(1) + '" r="5" fill="' + escapeHtml(cfg.hoverColor || '#fbbf24') + '"><title>' + escapeHtml(ptitle) + '</title></circle>');
    }
    var linkList = data.links || [];
    for (var l = 0; l < linkList.length; l += 1) {
      var link = linkList[l];
      if (!link || !Array.isArray(link.from) || !Array.isArray(link.to)) continue;
      var la = project(link.from);
      var lb = project(link.to);
      var mx = (la[0] + lb[0]) / 2;
      var my = (la[1] + lb[1]) / 2 - Math.abs(lb[0] - la[0]) * 0.16 - 12;
      parts.push('<path class="fb-link" d="M' + la[0].toFixed(1) + ' ' + la[1].toFixed(1) + ' Q' + mx.toFixed(1) + ' ' + my.toFixed(1) + ' ' + lb[0].toFixed(1) + ' ' + lb[1].toFixed(1) + '" fill="none" stroke="' + escapeHtml(data.accent2 || '#7dd3fc') + '" stroke-width="1.6" stroke-dasharray="5 5" stroke-opacity=".75"/>');
    }
    var pulseList = data.pulse || [];
    for (var pu = 0; pu < pulseList.length; pu += 1) {
      var pp = pulseList[pu];
      if (!pp || !isFinite(Number(pp.lng)) || !isFinite(Number(pp.lat))) continue;
      var pxy = project([pp.lng, pp.lat]);
      parts.push('<circle class="fb-pulse" cx="' + pxy[0].toFixed(1) + '" cy="' + pxy[1].toFixed(1) + '" r="10" fill="none" stroke="' + escapeHtml(data.bad || '#ff4d5e') + '" stroke-width="2" stroke-opacity=".85"/>');
    }
    var heatList = data.heatmap || [];
    for (var h = 0; h < heatList.length; h += 1) {
      var hp = heatList[h];
      if (!Array.isArray(hp) || !isFinite(Number(hp[0])) || !isFinite(Number(hp[1]))) continue;
      var hxy = project([hp[0], hp[1]]);
      parts.push('<circle class="fb-heat" cx="' + hxy[0].toFixed(1) + '" cy="' + hxy[1].toFixed(1) + '" r="22" fill="' + escapeHtml(data.bad || '#f97316') + '" fill-opacity=".24"/>');
    }
    var calloutList = data.callout || [];
    for (var c = 0; c < calloutList.length; c += 1) {
      var co = calloutList[c];
      if (!co || !isFinite(Number(co.lng)) || !isFinite(Number(co.lat))) continue;
      var cxy = project([co.lng, co.lat]);
      var cprops = co.properties || {};
      var ctext = cprops.text || cprops.label || ((cprops.name || '') + (cprops.value !== undefined && cprops.value !== null ? ' ' + cprops.value + (cprops.unit || '') : ''));
      parts.push('<circle class="fb-callout-dot" cx="' + cxy[0].toFixed(1) + '" cy="' + cxy[1].toFixed(1) + '" r="4" fill="' + escapeHtml(data.accent || '#4fd8ff') + '"/>');
      parts.push('<text class="fb-callout-text" x="' + (cxy[0] + 9).toFixed(1) + '" y="' + (cxy[1] - 7).toFixed(1) + '" fill="#eaf3ff" font-size="14" font-weight="600">' + escapeHtml(ctext) + '</text>');
    }
    return '<style>.three-fallback{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}.three-fallback svg{width:100%;height:100%;display:block}.three-fallback .fb-region{cursor:pointer;transition:filter .15s ease}.three-fallback .fb-region:hover{filter:brightness(1.28)}.three-fallback .fb-callout-text{paint-order:stroke;stroke:#04101d;stroke-width:4px;stroke-linejoin:round}.three-fallback .fb-link{animation:fbDash 1.6s linear infinite}@keyframes fbDash{to{stroke-dashoffset:-20}}</style>'
      + '<div class="three-fallback" role="img" aria-label="' + escapeHtml(data.mapName || '2D 地图') + '"><svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet">' + parts.join('') + '</svg></div>';
  }

  function bindFallback(host) {
    var regions = host.querySelectorAll ? host.querySelectorAll('.fb-region') : [];
    for (var i = 0; i < regions.length; i += 1) {
      (function (node) {
        var name = node.getAttribute('data-name') || '';
        node.addEventListener('click', function () { if (name) handleClick(host, name); });
        node.addEventListener('mouseenter', function () { hoverLink(host, name); });
        node.addEventListener('mouseleave', function () { hoverLink(host, ''); });
      })(regions[i]);
    }
  }

  function activateFallback(host, data, message) {
    if (!host || !data || data.__error) return false;
    var html = fallbackMarkup(data);
    if (!html) { showError(host, message); return false; }
    clearLabelTimers(host.id);
    if (instances[host.id]) {
      rememberCamera(host.id, instances[host.id]);
      try { instances[host.id].dispose(); } catch (err) { /* ignore */ }
      delete instances[host.id];
    }
    host.innerHTML = html;
    host.removeAttribute('data-three-ready');
    host.setAttribute('data-three-fallback', '1');
    host.classList.add('is-three-fallback');
    fallbackState[host.id] = { data: data };
    mapData[host.id] = data;
    window.__SCREEN_FALLBACKS__ = window.__SCREEN_FALLBACKS__ || [];
    var recorded = false;
    for (var i = 0; i < window.__SCREEN_FALLBACKS__.length; i += 1) {
      if (window.__SCREEN_FALLBACKS__[i].el === host.id) { recorded = true; break; }
    }
    if (!recorded) window.__SCREEN_FALLBACKS__.push({ el: host.id, message: message });
    console.warn('[screen-gen] 3D 地图已降级为 2D 矢量图', host.id, message);
    bindFallback(host);
    window.__SCREEN_THREE_FALLBACK_READY__ = Math.round(performance.now());
    return true;
  }

  function refreshFallback(host, data) {
    if (!host || !data || data.__error) return false;
    var html = fallbackMarkup(data);
    if (!html) return false;
    clearLabelTimers(host.id);
    host.innerHTML = html;
    fallbackState[host.id] = { data: data };
    mapData[host.id] = data;
    bindFallback(host);
    return true;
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

  /** points / pulse / callout → three-map-3d POI；three.poi 可覆盖 shape/plane/size/label 等。 */
  function poiOption(data) {
    var cfg = data.three && data.three.poi;
    if (cfg === false) return null;
    var list = (data.points || []).slice();
    var pulseCfg = data.three && data.three.pulse;
    if (pulseCfg !== false) {
      var pulseList = data.pulse || [];
      for (var i = 0; i < pulseList.length; i += 1) {
        var pp = pulseList[i];
        var opts = pulseCfg && typeof pulseCfg === 'object' ? pulseCfg : {};
        list.push({
          lng: pp.lng,
          lat: pp.lat,
          properties: pp.properties || {},
          shape: opts.shape || 'ring',
          size: Number(opts.size) > 0 ? Number(opts.size) : 20,
          color: opts.color || data.bad || '#ff4d5e',
        });
      }
    }
    var calloutCfg = data.three && data.three.callout;
    if (calloutCfg !== false) {
      var calloutList = data.callout || [];
      for (var j = 0; j < calloutList.length; j += 1) {
        var cp = calloutList[j];
        var props = cp.properties || {};
        var text = props.text || props.label || '';
        if (!text) {
          text = String(props.name || '');
          if (props.value !== undefined && props.value !== null) {
            text += (text ? ' ' : '') + props.value + (props.unit || '');
          }
        }
        var copt = calloutCfg && typeof calloutCfg === 'object' ? calloutCfg : {};
        list.push({
          lng: cp.lng,
          lat: cp.lat,
          properties: props,
          shape: copt.shape || 'pin',
          size: Number(copt.size) > 0 ? Number(copt.size) : 16,
          color: copt.color || data.accent || '#4fd8ff',
          label: text || (props.name || ''),
        });
      }
    }
    if (!list.length) return null;
    var overlayLabels = (data.three && data.three.overlayLabels !== false)
    var base = {
      data: list,
      idField: 'name',
      shape: 'circle',
      plane: 'billboard',
      size: { field: 'value', range: [0, 100], min: 8, max: 20 },
      colorHeat: { field: 'value', colors: data.three.colors, legend: false },
      label: overlayLabels ? false : { text: '{name}', position: 'top', fontSize: 12 },
      hover: { color: '#fbbf24', scale: 1.4 },
    };
    var merged = Object.assign(base, cfg && typeof cfg === 'object' ? cfg : {});
    if (overlayLabels) merged.label = false;
    return merged;
  }

  /** links → flyline；three.flyline 可覆盖颜色/宽度/尾迹/时长/曲率等。 */
  function flylineOption(data) {
    var cfg = data.three && data.three.flyline;
    if (cfg === false) return null;
    var list = data.links || [];
    if (!list.length) return null;
    var height = data.three && Number.isFinite(Number(data.three.height)) ? Number(data.three.height) : 4;
    var base = {
      data: list,
      baseColor: (cfg && typeof cfg === 'object' && cfg.baseColor) || 'rgba(56,189,248,0.34)',
      headColor: (cfg && typeof cfg === 'object' && cfg.headColor) || data.accent2 || '#7dd3fc',
      baseWidth: 1.4,
      headWidth: 2.8,
      trailLength: 0.32,
      duration: 2.6,
      curvature: 0.28,
      segments: 64,
      altitude: height + 0.6,
    };
    return Object.assign(base, cfg && typeof cfg === 'object' ? cfg : {});
  }

  /** effects + 点热力图（heatmap）；three.heatmap 可配 radius/opacity/colors/resolution。 */
  function effectsOption(data) {
    var cfg = data.three && data.three.heatmap;
    var base = data.three && data.three.effects;
    if (base === false) return false;
    var effects = base && typeof base === 'object' ? Object.assign({}, base) : {};
    var heat = data.heatmap || [];
    if (cfg !== false && heat.length) {
      var hopt = cfg && typeof cfg === 'object' ? cfg : {};
      effects.heatmap = Object.assign({
        data: heat,
        colors: data.three && data.three.colors,
        opacity: 0.72,
      }, hopt);
    }
    return effects;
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

  /* ---------- DOM 标注层：屏幕空间投影 + 边缘收边 + 碰撞避让，解决 3D 精灵标签遮挡与裁切 ---------- */

  var labelTimers = {};
  var labelDataRev = {};

  function overlayLabelCfg(data) {
    if (!data) return null;
    var cfg = data.three || {};
    if (cfg.overlayLabels === false) return null;
    var poiCfg = cfg.poi;
    if (poiCfg === false) return null;
    if (poiCfg && typeof poiCfg === 'object' && Object.prototype.hasOwnProperty.call(poiCfg, 'label')) {
      if (poiCfg.label === false) return null;
      return typeof poiCfg.label === 'object' && poiCfg.label ? poiCfg.label : {};
    }
    return { text: '{name}', position: 'top', fontSize: 12 };
  }

  function overlayLabelText(props, forced, tpl) {
    if (forced) return String(forced);
    var p = props || {};
    if (p.label || p.text) return String(p.label || p.text);
    var t = typeof tpl === 'string' && tpl ? tpl : '{name}';
    var value = p.value;
    if ((value === undefined || value === null || value === '') && p.fields) value = p.fields.value;
    return t.replace(/\{name\}/g, p.name == null ? '' : String(p.name))
      .replace(/\{value\}/g, value == null ? '' : String(value))
      .replace(/\{unit\}/g, p.unit ? String(p.unit) : '')
      .trim();
  }

  function overlayLabelItems(data) {
    var cfg = overlayLabelCfg(data);
    if (!cfg) return [];
    var tpl = typeof cfg.text === 'string' && cfg.text ? cfg.text : '{name}';
    var items = [];
    var points = data.points || [];
    for (var i = 0; i < points.length; i += 1) {
      var p = points[i];
      var pprops = p.properties || p;
      var ptext = overlayLabelText(pprops, pprops.label || pprops.text, tpl);
      if (!ptext) continue;
      var plng = Number(p.lng);
      var plat = Number(p.lat);
      if (!isFinite(plng) || !isFinite(plat)) continue;
      items.push({ lng: plng, lat: plat, text: ptext, priority: 1000 - i, kind: 'point' });
    }
    var pulseCfg = data.three && data.three.pulse;
    if (pulseCfg !== false) {
      var pulseList = data.pulse || [];
      for (var j = 0; j < pulseList.length; j += 1) {
        var pp = pulseList[j];
        var qprops = pp.properties || pp;
        var qtext = overlayLabelText(qprops, qprops.label || qprops.text, tpl);
        if (!qtext) continue;
        var qlng = Number(pp.lng);
        var qlat = Number(pp.lat);
        if (!isFinite(qlng) || !isFinite(qlat)) continue;
        items.push({ lng: qlng, lat: qlat, text: qtext, priority: 600 - j, kind: 'pulse' });
      }
    }
    var calloutCfg = data.three && data.three.callout;
    if (calloutCfg !== false) {
      var calloutList = data.callout || [];
      for (var k = 0; k < calloutList.length; k += 1) {
        var cp = calloutList[k];
        var cprops = cp.properties || {};
        var forced = cprops.text || cprops.label || '';
        if (!forced) {
          forced = String(cprops.name || '');
          if (cprops.value !== undefined && cprops.value !== null) {
            forced += (forced ? ' ' : '') + cprops.value + (cprops.unit || '');
          }
        }
        if (!forced) continue;
        var clng = Number(cp.lng);
        var clat = Number(cp.lat);
        if (!isFinite(clng) || !isFinite(clat)) continue;
        items.push({ lng: clng, lat: clat, text: String(forced), priority: 2000 + (calloutList.length - k), kind: 'callout' });
      }
    }
    return items;
  }

  function labelKey(lng, lat) {
    return Number(lng).toFixed(5) + ',' + Number(lat).toFixed(5);
  }

  function styleOverlaySpan(span, cfg) {
    var fontSize = Number(cfg.fontSize) > 0 ? Number(cfg.fontSize) : 12;
    var light = document.body && document.body.getAttribute('data-mode') === 'light';
    var color = cfg.color || (light ? '#0f172a' : '#f8fafc');
    var bg = cfg.backgroundColor;
    if (bg === undefined) bg = light ? 'rgba(255,255,255,.9)' : 'rgba(6,16,32,.82)';
    if (bg === null) bg = 'transparent';
    var maxWidth = Number(cfg.maxWidth) > 0 ? Number(cfg.maxWidth) : 150;
    var radius = Number.isFinite(Number(cfg.borderRadius)) ? Number(cfg.borderRadius) : 4;
    var pad = Array.isArray(cfg.padding) ? cfg.padding : (cfg.padding !== undefined ? [cfg.padding, cfg.padding] : [2, 6]);
    var padX = Number(Array.isArray(pad) ? pad[1] : 6);
    var padY = Number(Array.isArray(pad) ? pad[0] : 2);
    span.style.cssText = 'position:absolute;left:0;top:0;display:none;pointer-events:none;white-space:nowrap;overflow:hidden;'
      + 'text-overflow:ellipsis;box-sizing:border-box;font-family:system-ui,-apple-system,"Segoe UI",Roboto,"PingFang SC","Microsoft YaHei",sans-serif;'
      + 'font-weight:' + (cfg.fontWeight || 600) + ';font-size:' + fontSize + 'px;line-height:' + (Number(cfg.lineHeight) > 0 ? Number(cfg.lineHeight) : 1.35) + ';'
      + 'color:' + color + ';background:' + bg + ';border-radius:' + radius + 'px;padding:' + padY + 'px ' + padX + 'px;max-width:' + maxWidth + 'px;'
      + (bg === 'transparent' ? 'text-shadow:0 1px 2px rgba(2,6,23,.95),0 0 4px rgba(2,6,23,.9);' : '');
  }

  function ensureLabelLayer(host) {
    var layer = host.querySelector('.three-labels');
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'three-labels';
      layer.setAttribute('aria-hidden', 'true');
      layer.style.cssText = 'position:absolute;inset:0;z-index:4;pointer-events:none;overflow:hidden;';
      host.appendChild(layer);
    }
    return layer;
  }

  function updateOverlayLabels(host, inst) {
    if (!host || !inst || fallbackState[host.id] || instances[host.id] !== inst) return;
    var data = mapData[host.id];
    var cfg = overlayLabelCfg(data);
    var oldLayer = host.querySelector('.three-labels');
    if (!cfg) {
      if (oldLayer) oldLayer.style.display = 'none';
      return;
    }
    var items = overlayLabelItems(data);
    var nodes = inst.poiLayer && inst.poiLayer.nodes ? inst.poiLayer.nodes : [];
    if (!items.length || !nodes.length) {
      if (oldLayer) oldLayer.style.display = 'none';
      window.__SCREEN_THREE_LABELS__ = window.__SCREEN_THREE_LABELS__ || {};
      window.__SCREEN_THREE_LABELS__[host.id] = { total: items.length, shown: 0, clamped: 0, hidden: items.length, enabled: true };
      return;
    }
    var layer = ensureLabelLayer(host);
    layer.style.display = '';
    var spans = layer.__labelSpans || (layer.__labelSpans = []);
    while (spans.length < items.length) {
      var span = document.createElement('span');
      span.className = 'three-label';
      layer.appendChild(span);
      spans.push(span);
    }
    var byKey = {};
    for (var n = 0; n < nodes.length; n += 1) {
      var nd = nodes[n];
      var it = nd.item || {};
      var key = labelKey(it.lng, it.lat);
      if (!byKey[key]) byKey[key] = [];
      byKey[key].push(nd);
    }
    for (var m = 0; m < items.length; m += 1) {
      var sp = spans[m];
      sp.style.display = 'none';
      sp.removeAttribute('data-clamped');
    }
    var box = host.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) return;
    var position = cfg.position || 'top';
    var gap = Number.isFinite(Number(cfg.gap)) ? Number(cfg.gap) : 6;
    var offset = Array.isArray(cfg.offset) ? cfg.offset : [0, 0];
    var padEdge = 4;
    var order = items.map(function (_item, idx) { return idx; }).sort(function (a, b) { return items[b].priority - items[a].priority; });
    var placed = [];
    var shown = 0;
    var clamped = 0;
    var vec = new window.THREE.Vector3();
    for (var o = 0; o < order.length; o += 1) {
      var idx = order[o];
      var item = items[idx];
      var sp2 = spans[idx];
      if (sp2.textContent !== item.text) sp2.textContent = item.text;
      sp2.className = 'three-label three-label-' + item.kind;
      styleOverlaySpan(sp2, cfg);
      var bucket = byKey[labelKey(item.lng, item.lat)];
      var node = bucket && bucket.length ? bucket.shift() : null;
      if (!node || !node.group || !inst.camera) { sp2.style.display = 'none'; continue; }
      vec.copy(node.group.position).project(inst.camera);
      if (!isFinite(vec.x) || !isFinite(vec.y) || vec.z < -1 || vec.z > 1) { sp2.style.display = 'none'; continue; }
      var px = (vec.x + 1) / 2 * box.width + Number(offset[0] || 0);
      var py = (1 - vec.y) / 2 * box.height + Number(offset[1] || 0);
      sp2.style.display = '';
      var w = sp2.offsetWidth || 48;
      var h = sp2.offsetHeight || 20;
      var x = px - w / 2;
      var y = py - h - gap;
      if (position === 'bottom') y = py + gap;
      else if (position === 'left') { x = px - w - gap - 4; y = py - h / 2; }
      else if (position === 'right') { x = px + gap + 4; y = py - h / 2; }
      else if (position === 'center') { y = py - h / 2; }
      if (w > box.width - padEdge * 2 || h > box.height - padEdge * 2) { sp2.style.display = 'none'; continue; }
      // 边缘收边：把标签整体约束在地图容器内，不能被 canvas 裁切
      var cx = Math.max(padEdge, Math.min(box.width - w - padEdge, x));
      var cy = Math.max(padEdge, Math.min(box.height - h - padEdge, y));
      // 碰撞避让：高优先级（callout > point > pulse）先占位，重叠的低优先级标签隐藏
      var rect = { l: cx - 2, t: cy - 2, r: cx + w + 2, b: cy + h + 2 };
      var overlap = false;
      for (var q = 0; q < placed.length; q += 1) {
        var pr = placed[q];
        if (rect.l < pr.r && rect.r > pr.l && rect.t < pr.b && rect.b > pr.t) { overlap = true; break; }
      }
      if (overlap) {
        sp2.style.display = 'none';
        sp2.setAttribute('data-hidden', 'overlap');
        continue;
      }
      sp2.removeAttribute('data-hidden');
      if (Math.abs(cx - x) > 0.5 || Math.abs(cy - y) > 0.5) {
        sp2.setAttribute('data-clamped', '1');
        clamped += 1;
      }
      sp2.style.left = Math.round(cx) + 'px';
      sp2.style.top = Math.round(cy) + 'px';
      placed.push(rect);
      shown += 1;
    }
    for (var z = items.length; z < spans.length; z += 1) spans[z].style.display = 'none';
    window.__SCREEN_THREE_LABELS__ = window.__SCREEN_THREE_LABELS__ || {};
    window.__SCREEN_THREE_LABELS__[host.id] = { total: items.length, shown: shown, clamped: clamped, hidden: items.length - shown, enabled: true };
  }

  function clearLabelTimers(id) {
    if (labelTimers[id]) {
      try { window.clearTimeout(labelTimers[id]); } catch (err) { /* ignore */ }
      delete labelTimers[id];
    }
  }

  /** 事件驱动的标注刷新：相机拖动/缩放/程序化飞行后，在有限时间内跟进投影位置，空闲时不占用帧循环 */
  function settleLabels(host, inst, durationMs) {
    if (!host || !inst) return;
    clearLabelTimers(host.id);
    updateOverlayLabels(host, inst);
    var duration = Number(durationMs) || 0;
    if (duration <= 0) return;
    var elapsed = 0;
    function tick() {
      if (!host || instances[host.id] !== inst || fallbackState[host.id] || !document.body.contains(host)) {
        clearLabelTimers(host.id);
        return;
      }
      updateOverlayLabels(host, inst);
      elapsed += 80;
      if (elapsed < duration) labelTimers[host.id] = window.setTimeout(tick, 80);
      else delete labelTimers[host.id];
    }
    labelTimers[host.id] = window.setTimeout(tick, 80);
  }

  function bindLabelEvents(host, inst) {
    if (!host || host.__labelInst === inst) return;
    host.__labelInst = inst;
    function onMove() { settleLabels(host, inst, 0); }
    function onEnd() { settleLabels(host, inst, 700); }
    function onClick() { settleLabels(host, inst, 1000); }
    var types = ['pointermove', 'pointerdown', 'touchmove'];
    for (var i = 0; i < types.length; i += 1) host.addEventListener(types[i], onMove, { passive: true });
    host.addEventListener('wheel', onEnd, { passive: true });
    var ends = ['pointerup', 'pointercancel', 'touchend'];
    for (var j = 0; j < ends.length; j += 1) host.addEventListener(ends[j], onEnd, { passive: true });
    host.addEventListener('click', onClick, { passive: true });
  }

  /* ---------- 实例生命周期 ---------- */

  function init(host, key) {
    if (!host || !host.id || instances[host.id]) return instances[host.id] || null;
    var data = resolveData(host, key);
    if (data && data.__error) { showError(host, data.__error); return null; }
    if (!data || !data.mapName) { showError(host, '缺少 three-data 数据载荷（产物可能被裁剪）'); return null; }
    if (fallbackState[host.id] || host.getAttribute('data-three-fallback') === '1') {
      refreshFallback(host, data);
      return null;
    }
    if (!window.THREE || !window.ThreeMap3D) {
      activateFallback(host, data, '缺少 three 运行库，已降级为 2D 矢量地图');
      return null;
    }
    var geoJson = geoJsonOf(data.mapName);
    if (!geoJson) {
      showError(host, '缺少底图边界 ' + data.mapName + '：请检查 province/geo 与 --assets 资源');
      return null;
    }
    if (!supportsWebGL()) {
      activateFallback(host, data, '当前环境不支持 WebGL，已降级为 2D 矢量地图');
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
    var flyline = flylineOption(data);
    var effects = effectsOption(data);
    if (poi) option.poi = poi;
    if (flyline) option.flyline = flyline;
    if (bar) {
      option.bar = bar;
      if (typeof bar === 'object' && !bar.onClick) {
        bar.onClick = function (ev) {
          var name = ev && ((ev.properties && ev.properties.name) || ev.id || ev.name) || '';
          if (name) handleClick(host, name);
        };
      }
    }
    if (effects && (typeof effects !== 'object' || Object.keys(effects).length)) option.effects = effects;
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
      var freshInst = instances[host.id];
      var canvas = freshInst && typeof freshInst.getCanvas === 'function' ? freshInst.getCanvas() : host.querySelector('canvas');
      if (canvas && canvas.addEventListener) {
        canvas.addEventListener('webglcontextlost', function (ev) {
          if (ev && ev.preventDefault) ev.preventDefault();
          var latest = mapData[host.id] || data;
          if (instances[host.id]) {
            try { instances[host.id].dispose(); } catch (err) { /* ignore */ }
            delete instances[host.id];
          }
          activateFallback(host, latest, 'WebGL 上下文丢失，已降级为 2D 矢量地图');
        }, false);
      }
      host.setAttribute('data-three-ready', '1');
      labelDataRev[host.id] = (labelDataRev[host.id] || 0) + 1;
      bindLabelEvents(host, freshInst);
      settleLabels(host, freshInst, 600);
      window.__SCREEN_THREE_READY__ = Math.round(performance.now());
      return freshInst;
    }
    catch (err) {
      var reason = String(err && err.message ? err.message : err);
      activateFallback(host, data, '3D 渲染初始化失败（' + reason + '），已降级为 2D 矢量地图');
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
    if (fallbackState[host.id]) return refreshFallback(host, data);
    var inst = instances[host.id];
    if (!inst) return init(host, key);
    var prev = mapData[host.id];
    var cfg = data.three || {};
    var heat = heatOf(data);
    var poi = poiOption(data);
    var bar = barOption(data);
    var flyline = flylineOption(data);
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
        flyline: flyline || null,
        effects: effectsOption(data),
      };
      if (!heat) next.color = (cfg.colors && cfg.colors[Math.floor(cfg.colors.length / 2)]) || '#1d6fa5';
      try {
        inst.setOption(next);
        applyHeights(inst, data, cfg);
        mapData[host.id] = data;
        labelDataRev[host.id] = (labelDataRev[host.id] || 0) + 1;
        updateOverlayLabels(host, inst);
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
    var patch = { heat: heat, poi: poi || null, bar: bar || null, flyline: flyline || null, effects: effectsOption(data) };
    if (!heat) patch.color = (cfg.colors && cfg.colors[Math.floor(cfg.colors.length / 2)]) || '#1d6fa5';
    try {
      inst.setOption(patch);
    }
    catch (err) { /* 老版本库没有增量能力时保持原色 */ }
    applyHeights(inst, data, cfg);
    mapData[host.id] = data;
    labelDataRev[host.id] = (labelDataRev[host.id] || 0) + 1;
    updateOverlayLabels(host, inst);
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
      clearLabelTimers(host.id);
      if (inst) {
        rememberCamera(host.id, inst);
        try { inst.dispose(); } catch (err2) { /* ignore */ }
        delete instances[host.id];
      }
      delete mapData[host.id];
      delete fallbackState[host.id];
      delete labelDataRev[host.id];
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
      if (fallbackState[host.id] || host.getAttribute('data-three-fallback') === '1') {
        refreshFallback(host, data);
        continue;
      }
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
    window.addEventListener('resize', function () {
      for (var id in instances) {
        var el = document.getElementById(id);
        if (el) settleLabels(el, instances[id], 0);
      }
    });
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
