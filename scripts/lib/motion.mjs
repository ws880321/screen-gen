/**
 * --motion 动画版产物的构建期配置与浏览器端编排器。
 *
 * 设计约束：
 * - 只有显式 `render --motion` 才会写出 `index.motion.html`；默认 `index.html`
 *   不注入任何这里的 CSS/JS，字节与行为保持不变。
 * - 动画版完全离线、零依赖，不引 GSAP / CDN；所有代码内联在 motion 文件里。
 * - 自动播放一次，没有播放/暂停/重播/倍速/配置控制条。
 * - `?still` / `prefers-reduced-motion` 直接到终态；状态切换不重播。
 * - ECharts 的折线优先用 zrender 的 lineDashOffset 手绘，能力不足时回退到
 *   ECharts 自带入场动画；柱状 / 饼环走 setOption 重新入场。
 */

import { resolveTheme } from './themes.mjs'

export const PEN_STYLES = ['brush', 'nib', 'marker', 'cursor', 'none']
export const TEXT_MODES = ['none', 'line', 'word', 'char', 'typewriter']
export const GRANULARITIES = ['coarse', 'normal', 'fine']
export const MOTION_ORDERS = ['reading', 'value', 'importance']
export const MOTION_SEQUENCES = ['reveal', 'dashboard', 'brush']

export const MOTION_DEFAULTS = {
  preset: 'brush',
  pen: true,
  penStyle: 'brush',
  trail: true,
  trailLength: 100,
  text: 'none',
  textMaxChars: 24,
  textSpeed: 1,
  granularity: 'normal',
  maxNodes: 600,
  order: 'reading',
  sequence: 'reveal',
  rough: true,
  charts: true,
  map: true,
  stagger: 70,
}

/** 主题动效预设：笔触 brush / 科技扫描 scan / 轻淡入 fade；只影响 --motion 动画版 */
export const MOTION_PRESETS = {
  brush: {},
  scan: {
    penStyle: 'nib',
    trail: true,
    trailLength: 64,
    rough: false,
    charts: true,
    map: true,
    sequence: 'dashboard',
    stagger: 55,
  },
  fade: {
    pen: false,
    trail: false,
    rough: false,
    charts: true,
    map: true,
    sequence: 'reveal',
    stagger: 90,
  },
}
export const MOTION_PRESET_NAMES = Object.keys(MOTION_PRESETS)

/** 主题默认动效预设：浅色/克制 → fade；全息/孪生/深海 → scan；其余 → brush */
export function presetForTheme(doc) {
  const value = doc?.theme
  if (!value) return 'brush'
  let theme = null
  try {
    const preset = typeof value === 'string' ? value : (value.preset || value.id || 'deep-space')
    theme = resolveTheme(preset)
  }
  catch { return 'brush' }
  if (theme.mode === 'light' || theme.motion === 'calm') return 'fade'
  if (theme.family === 'digital-twin' || theme.mapSkin === 'hologram' || theme.id === 'deep-sea-cyan') return 'scan'
  return 'brush'
}

function boolValue(value, fallback) {
  return typeof value === 'boolean' ? value : fallback
}

function textSpeedValue(value, fallback) {
  const number = Number(value)
  if (!Number.isFinite(number) || number <= 0) return fallback
  return Math.min(3, Math.max(0.25, number))
}

function intValue(value, fallback, min, max) {
  if (value === null || value === undefined || value === '') return fallback
  const number = Number(value)
  if (!Number.isFinite(number)) return fallback
  return Math.min(max, Math.max(min, Math.round(number)))
}

/**
 * motion 配置在 `spec.motion` 里；`countUp` 仍由静态运行时消费，
 * 这里只解析动画版专用字段，保证旧 spec 不需要改动。
 */
export function resolveMotionConfig(doc) {
  const raw = doc && doc.motion && typeof doc.motion === 'object' && !Array.isArray(doc.motion)
    ? doc.motion
    : {}
  const themePreset = presetForTheme(doc)
  const preset = raw.preset === 'auto' || raw.preset === undefined
    ? themePreset
    : (MOTION_PRESET_NAMES.includes(raw.preset) ? raw.preset : themePreset)
  const base = { ...MOTION_DEFAULTS, ...(MOTION_PRESETS[preset] || {}) }
  return {
    preset,
    pen: boolValue(raw.pen, base.pen),
    penStyle: PEN_STYLES.includes(raw.penStyle) ? raw.penStyle : base.penStyle,
    trail: boolValue(raw.trail, base.trail),
    trailLength: intValue(raw.trailLength, base.trailLength, 40, 160),
    text: TEXT_MODES.includes(raw.text) ? raw.text : base.text,
    textMaxChars: intValue(raw.textMaxChars, base.textMaxChars, 4, 80),
    textSpeed: textSpeedValue(raw.textSpeed, base.textSpeed),
    granularity: GRANULARITIES.includes(raw.granularity) ? raw.granularity : base.granularity,
    maxNodes: intValue(raw.maxNodes, base.maxNodes, 50, 5000),
    order: MOTION_ORDERS.includes(raw.order) ? raw.order : base.order,
    sequence: MOTION_SEQUENCES.includes(raw.sequence) ? raw.sequence : base.sequence,
    rough: boolValue(raw.rough, base.rough),
    charts: boolValue(raw.charts, base.charts),
    map: boolValue(raw.map, base.map),
    stagger: intValue(raw.stagger, base.stagger, 0, 300),
  }
}

/** index.html → index.motion.html；没有 .html 后缀时追加。 */
export function motionHtmlName(name) {
  const text = String(name || 'index.html')
  return /\.html?$/i.test(text)
    ? text.replace(/\.html?$/i, '.motion.html')
    : `${text}.motion.html`
}

export const MOTION_CSS = `
/* ---------- --motion 动画版：只注入 index.motion.html ---------- */
.motion-overlay{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:90;overflow:visible}
.motion-overlay .motion-line{fill:none;stroke:var(--accent);stroke-width:1.25;stroke-linecap:round;stroke-linejoin:round;opacity:.92}
.motion-overlay .motion-line.is-frame{stroke:var(--accent-2);stroke-width:1.5;opacity:.78}
.motion-overlay .motion-line.is-title{stroke:var(--accent);stroke-width:2;opacity:.95}
.motion-overlay .motion-pen{opacity:0}
.motion-overlay .motion-pen *{vector-effect:non-scaling-stroke}
.motion-overlay .motion-pen .pen-tip{fill:var(--accent)}
.motion-overlay .motion-pen .pen-body{fill:color-mix(in srgb,var(--text) 16%,transparent);stroke:var(--accent);stroke-width:1.2;stroke-linejoin:round}
.motion-overlay .motion-pen .pen-ferrule{fill:var(--accent-2);stroke:var(--accent);stroke-width:.8}
.motion-overlay .motion-pen .pen-bristle{fill:none;stroke:var(--accent);stroke-width:.9;opacity:.72}
.motion-overlay .pen-trail{fill:none;stroke:var(--accent);stroke-width:4;stroke-linecap:round;stroke-linejoin:round;opacity:.24}
.motion-armed .motion-seg{opacity:0}
.motion-seg{display:inline-block;will-change:opacity,transform}
.motion-seg.is-space{white-space:pre}
/* 播放前：先隐藏需要编排的元素，避免静态 rise 动画抢跑 */
.motion-armed .w{animation:none!important;opacity:0;transform:translateY(12px)}
.motion-armed .stage-frame{opacity:0}
.motion-armed .stage-frame .corner{opacity:0}
.motion-armed .stage-frame .rail{opacity:0}
.motion-armed .title-wrap h1{opacity:0;clip-path:inset(0 100% 0 0)}
.motion-armed .title-wrap p,
.motion-armed .header-band,
.motion-armed .hud-left,
.motion-armed .hud-right,
.motion-armed .state-controls,
.motion-armed .state-nav,
.motion-armed .data-status,
.motion-armed .screen-footer,
.motion-armed .orbit-links{opacity:0}
.motion-armed .header-band{transform:scaleX(0);transform-origin:left center}
.motion-armed .w-title,
.motion-armed .w-tools,
.motion-armed .w-corner{opacity:0}
.motion-armed .w .echart{opacity:0}
.motion-armed .kpi-values,
.motion-armed .kpi-value b,
.motion-armed .kpi-unit,
.motion-armed .kpi-meta,
.motion-armed .kpi-label{opacity:0;transform:translateY(6px)}
.motion-armed .kpi-ring{opacity:0;transform:scale(.68)}
.motion-armed .kpi-plate{opacity:0}
.motion-armed .kpi-compare-bar i{transform:scaleX(0);transform-origin:left center}
.motion-armed .rank-row,
.motion-armed .list-item,
.motion-armed .status-card,
.motion-armed .tbl-row,
.motion-armed .tl-item,
.motion-armed .flow-node,
.motion-armed .metric-card,
.motion-armed .progress-row{opacity:0;transform:translateX(-8px)}
.motion-armed .rank-bar i,
.motion-armed .progress-bar i{animation:none!important;transform:scaleX(0);transform-origin:left center}
/* 播放完成后停在终态；状态切换替换的新 DOM 也不会再次入场 */
.motion-done .w{animation:none!important;opacity:1;transform:none}
.motion-done .stage-frame,
.motion-done .w .echart{opacity:1;transform:none}
.motion-done .stage-frame .corner,
.motion-done .stage-frame .rail,
.motion-done .w-title,
.motion-done .w-tools,
.motion-done .w-corner,
.motion-done .title-wrap h1,
.motion-done .title-wrap p,
.motion-done .header-band,
.motion-done .hud-left,
.motion-done .hud-right,
.motion-done .state-controls,
.motion-done .state-nav,
.motion-done .data-status,
.motion-done .screen-footer,
.motion-done .orbit-links,
.motion-done .kpi-value b,
.motion-done .kpi-unit,
.motion-done .kpi-meta,
.motion-done .kpi-label,
.motion-done .kpi-ring,
.motion-done .kpi-plate{opacity:1;transform:none;clip-path:none}
.motion-done .kpi-compare-bar i,
.motion-done .rank-bar i,
.motion-done .progress-bar i{animation:none!important;transform:none}
.motion-done .rank-row,
.motion-done .list-item,
.motion-done .status-card,
.motion-done .tbl-row,
.motion-done .tl-item,
.motion-done .flow-node,
.motion-done .metric-card,
.motion-done .progress-row{opacity:1;transform:none}
@media (prefers-reduced-motion: reduce){
  .motion-armed .w,.motion-armed .stage-frame,.motion-armed .w .echart,
  .motion-armed .title-wrap h1,.motion-armed .w-title,.motion-armed .w-corner,
  .motion-armed .kpi-value b,.motion-armed .kpi-ring,.motion-armed .kpi-meta,
  .motion-armed .rank-row,.motion-armed .list-item,.motion-armed .status-card,
  .motion-armed .tbl-row,.motion-armed .tl-item,.motion-armed .flow-node,
  .motion-armed .metric-card,.motion-armed .progress-row{
    opacity:1!important;transform:none!important;clip-path:none!important;animation:none!important}
}
`

/**
 * 浏览器端编排器。作为普通字符串内联，避免再引一次构建步骤。
 * 只读 DOM / ECharts 实例，不修改组件 HTML 与状态机。
 */
export const MOTION_SCRIPT = `(function () {
  'use strict';
  var doc = document;
  var root = doc.documentElement;
  var stage = doc.getElementById('stage');
  var cfg = window.__SCREEN_MOTION__ || {};
  var motionStats = { panels: 0, fineNodes: 0, textSegments: 0 };
  try { window.__SCREEN_MOTION_STATS__ = motionStats; } catch (err) { /* ignore */ }
  if (!stage) return;
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var reduced = false;
  try {
    reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (err) { reduced = false; }
  var stillQuery = false;
  try {
    stillQuery = /(^|[?&])(still|static)(=1|=true)?(&|$)/.test(String(window.location.search || ''));
  } catch (err) { stillQuery = false; }

  var finished = false;
  var animations = [];
  var timers = [];
  var rafId = 0;
  var overlay = null;
  var pen = null;
  var trailPath = null;
  var trailPoints = [];
  var trailStep = null;
  var penSteps = [];
  // 笔尖固定在 (0,0)，笔身向后展开；运行时按路径切线旋转
  var PEN_PATHS = {
    brush: 'M0 0 L-5 -3 L-9 -4 L-11 -8 L-38 -12 L-44 -7 L-46 0 L-44 7 L-38 12 L-11 8 L-9 4 L-5 3 Z',
    nib: 'M0 0 L-7 -2.4 L-24 -2 L-34 0 L-24 2 L-7 2.4 Z',
    marker: 'M0 0 L-6 -5 L-30 -9 L-38 -4 L-38 5 L-30 9 L-6 5 Z',
    cursor: 'M0 1 L-10 16 L-2 18 L-7 29 L-2 31 L4 20 L11 27 Z',
  };
  var stageMeta = window.__SCREEN_STAGE__ || {};
  var STAGE_W = Number(stageMeta.width) || stage.offsetWidth || 1920;
  var STAGE_H = Number(stageMeta.height) || stage.offsetHeight || 1080;
  var panels = [];
  var EASE = 'cubic-bezier(.16,1,.3,1)';

  function requestFrame(fn) {
    if (window.requestAnimationFrame) return window.requestAnimationFrame(fn);
    return setTimeout(function () { fn(Date.now()); }, 16);
  }
  function cancelFrame(id) {
    if (!id) return;
    if (window.cancelAnimationFrame) window.cancelAnimationFrame(id);
    else clearTimeout(id);
  }
  function addTimer(fn, ms) {
    var id = setTimeout(function () {
      if (finished) return;
      try { fn(); } catch (err) { /* 动画失败不影响页面 */ }
    }, Math.max(0, ms));
    timers.push(id);
    return id;
  }
  function visible(el) {
    if (!el || el.hidden) return false;
    if (el.getClientRects && el.getClientRects().length === 0) return false;
    return true;
  }
  function easeOut(p) {
    var t = Math.max(0, Math.min(1, p));
    return 1 - Math.pow(1 - t, 3);
  }
  function animate(el, frames, options) {
    if (!el || !el.animate) return null;
    try {
      var anim = el.animate(frames, options);
      animations.push(anim);
      return anim;
    } catch (err) { return null; }
  }
  function removeOverlay() {
    if (!overlay) return;
    var node = overlay;
    overlay = null;
    pen = null;
    penSteps = [];
    try {
      node.style.transition = 'opacity .18s ease';
      node.style.opacity = '0';
    } catch (err) { /* ignore */ }
    setTimeout(function () {
      if (node.parentNode) node.parentNode.removeChild(node);
    }, 220);
  }
  function finishAll() {
    if (finished) return;
    finished = true;
    if (rafId) { cancelFrame(rafId); rafId = 0; }
    for (var t = 0; t < timers.length; t += 1) clearTimeout(timers[t]);
    timers = [];
    for (var a = 0; a < animations.length; a += 1) {
      try { animations[a].finish(); } catch (err) { /* 已取消或 detached */ }
    }
    root.classList.add('motion-done');
    try { root.setAttribute('data-motion-nodes', String(motionStats.fineNodes + motionStats.textSegments + motionStats.panels)); } catch (err) { /* ignore */ }
    root.classList.remove('motion-armed');
    root.classList.remove('motion-running');
    window.__SCREEN_MOTION_DONE__ = true;
    removeOverlay();
    // 让所有图表容器停在终态，避免动画中断后仍透明
    var charts = doc.querySelectorAll('#stage .echart');
    for (var c = 0; c < charts.length; c += 1) charts[c].style.opacity = '';
  }
  function useStill() {
    if (stillQuery || reduced) return true;
    try {
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (err) { return false; }
  }
  if (useStill()) {
    finishAll();
    return;
  }
  // 页面运行时如果先跑到这里（例如脚本被提前执行），等 DOM 就绪再编排
  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', function () { start(); });
  }
  else {
    start();
  }

  function start() {
    if (finished) return;
    root.classList.remove('motion-done');
    root.classList.add('motion-running');
    collectPanels();
    var scaleInfo = stage.getBoundingClientRect();
    var scale = stage.offsetWidth ? scaleInfo.width / stage.offsetWidth : 1;
    if (!isFinite(scale) || scale <= 0) scale = 1;
    function boxOf(el) {
      var rect = el.getBoundingClientRect();
      return {
        x: (rect.left - scaleInfo.left) / scale,
        y: (rect.top - scaleInfo.top) / scale,
        w: rect.width / scale,
        h: rect.height / scale,
      };
    }
    try { buildOverlay(boxOf); } catch (err) { /* 装饰层失败时继续 DOM 动画 */ }
    try { prepareTextAnimation(); } catch (err) { /* ignore */ }
    try { animateDom(); } catch (err) { /* ignore */ }
    try { scheduleCharts(); } catch (err) { /* ignore */ }
    if (overlay) rafId = requestFrame(penFrame);
    var lastPanel = panels.length ? 260 + (panels.length - 1) * staggerMs() : 0;
    var lastBorder = 0;
    for (var s = 0; s < penSteps.length; s += 1) {
      var end = penSteps[s].start + penSteps[s].dur;
      if (end > lastBorder) lastBorder = end;
    }
    var endAt = Math.max(lastPanel + 900, lastBorder + 260, 1600);
    addTimer(finishAll, endAt + 220);
  }

  function staggerMs() {
    var value = Number(cfg.stagger);
    return isFinite(value) ? Math.min(300, Math.max(0, value)) : 70;
  }

  function panelPriority(el) {
    if (el.classList.contains('w-kpi')) return 0;
    if (el.classList.contains('w-map') || el.classList.contains('w-globe') || el.classList.contains('w-scene') || el.classList.contains('w-hero')) return 1;
    if (el.classList.contains('w-chart')) return 2;
    if (el.classList.contains('w-metrics') || el.classList.contains('w-progress') || el.classList.contains('w-rank')) return 3;
    if (el.classList.contains('w-table') || el.classList.contains('w-list') || el.classList.contains('w-timeline') || el.classList.contains('w-status') || el.classList.contains('w-flow')) return 4;
    return 5;
  }
  function panelArea(el) {
    try { var r = el.getBoundingClientRect(); return r.width * r.height; } catch (err) { return 0; }
  }
  function collectPanels() {
    panels = [];
    var nodes = doc.querySelectorAll('#stage .w');
    for (var i = 0; i < nodes.length; i += 1) {
      if (visible(nodes[i])) panels.push(nodes[i]);
    }
    var mode = cfg.order || 'reading';
    var dashboard = cfg.sequence === 'dashboard';
    if (mode === 'reading' && !dashboard) {
      motionStats.panels = panels.length;
      return;
    }
    panels.sort(function (a, b) {
      var pa = panelPriority(a), pb = panelPriority(b);
      if (dashboard) { if (pa !== pb) return pa - pb; }
      if (mode === 'importance' && pa !== pb) return pa - pb;
      if (mode === 'importance') return panelArea(b) - panelArea(a);
      if (mode === 'value') { if (pa !== pb) return pa - pb; }
      return 0;
    });
    motionStats.panels = panels.length;
  }

  function panelStart(index) {
    return 260 + index * staggerMs();
  }

  function rectPath(x, y, w, h, radius) {
    var r = Math.max(0, Math.min(Number(radius) || 0, w / 2, h / 2));
    if (!r) return 'M' + x + ' ' + y + 'H' + (x + w) + 'V' + (y + h) + 'H' + x + 'Z';
    return 'M' + (x + r) + ' ' + y
      + 'H' + (x + w - r)
      + 'Q' + (x + w) + ' ' + y + ' ' + (x + w) + ' ' + (y + r)
      + 'V' + (y + h - r)
      + 'Q' + (x + w) + ' ' + (y + h) + ' ' + (x + w - r) + ' ' + (y + h)
      + 'H' + (x + r)
      + 'Q' + x + ' ' + (y + h) + ' ' + x + ' ' + (y + h - r)
      + 'V' + (y + r)
      + 'Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y
      + 'Z';
  }

  function buildOverlay(boxOf) {
    overlay = doc.createElementNS(SVG_NS, 'svg');
    overlay.setAttribute('class', 'motion-overlay');
    overlay.setAttribute('viewBox', '0 0 ' + STAGE_W + ' ' + STAGE_H);
    overlay.setAttribute('preserveAspectRatio', 'none');
    overlay.setAttribute('aria-hidden', 'true');
    var defs = doc.createElementNS(SVG_NS, 'defs');
    if (cfg.rough !== false) {
      var filter = doc.createElementNS(SVG_NS, 'filter');
      filter.setAttribute('id', 'motion-rough');
      filter.setAttribute('x', '-4%');
      filter.setAttribute('y', '-4%');
      filter.setAttribute('width', '108%');
      filter.setAttribute('height', '108%');
      var noise = doc.createElementNS(SVG_NS, 'feTurbulence');
      noise.setAttribute('type', 'fractalNoise');
      noise.setAttribute('baseFrequency', '0.012 0.021');
      noise.setAttribute('numOctaves', '1');
      noise.setAttribute('seed', '11');
      noise.setAttribute('result', 'motion-noise');
      var displacement = doc.createElementNS(SVG_NS, 'feDisplacementMap');
      displacement.setAttribute('in', 'SourceGraphic');
      displacement.setAttribute('in2', 'motion-noise');
      displacement.setAttribute('scale', '3.2');
      displacement.setAttribute('xChannelSelector', 'R');
      displacement.setAttribute('yChannelSelector', 'G');
      filter.appendChild(noise);
      filter.appendChild(displacement);
      defs.appendChild(filter);
    }
    overlay.appendChild(defs);
    var lines = doc.createElementNS(SVG_NS, 'g');
    lines.setAttribute('class', 'motion-lines');
    overlay.appendChild(lines);
    trailPath = doc.createElementNS(SVG_NS, 'path');
    trailPath.setAttribute('class', 'pen-trail');
    overlay.appendChild(trailPath);
    pen = doc.createElementNS(SVG_NS, 'g');
    pen.setAttribute('class', 'motion-pen');
    var tip = doc.createElementNS(SVG_NS, 'circle');
    tip.setAttribute('class', 'pen-tip');
    tip.setAttribute('cx', '0');
    tip.setAttribute('cy', '0');
    tip.setAttribute('r', '2.6');
    var style = cfg.penStyle || 'brush';
    var body = doc.createElementNS(SVG_NS, 'path');
    body.setAttribute('class', 'pen-body');
    body.setAttribute('d', PEN_PATHS[style] || PEN_PATHS.brush);
    pen.appendChild(body);
    if (style === 'brush') {
      var ferrule = doc.createElementNS(SVG_NS, 'path');
      ferrule.setAttribute('class', 'pen-ferrule');
      ferrule.setAttribute('d', 'M-11 -4 L-17 -5 L-18 5 L-11 4 Z');
      pen.appendChild(ferrule);
      for (var b = 0; b < 3; b += 1) {
        var bristle = doc.createElementNS(SVG_NS, 'path');
        bristle.setAttribute('class', 'pen-bristle');
        bristle.setAttribute('d', 'M-5 ' + (-2 + b * 2) + ' L-1 ' + (-1 + b * 1) + ' L2 ' + (-0.5 + b * 0.5));
        pen.appendChild(bristle);
      }
    }
    pen.appendChild(tip);
    overlay.appendChild(pen);
    stage.appendChild(overlay);

    if (cfg.pen === false || cfg.penStyle === 'none') return;
    // 外框拆成四条边，rough 滤镜只覆盖细长区域，避免整屏 feTurbulence
    var frameEl = doc.querySelector('.stage-frame');
    var frameBox = frameEl && visible(frameEl)
      ? boxOf(frameEl)
      : { x: 8, y: 8, w: STAGE_W - 16, h: STAGE_H - 16 };
    var fx0 = frameBox.x + 1;
    var fy0 = frameBox.y + 1;
    var fx1 = frameBox.x + frameBox.w - 1;
    var fy1 = frameBox.y + frameBox.h - 1;
    addPenStep(lines, 'M' + fx0 + ' ' + fy0 + 'H' + fx1, 30, 300, 'is-frame');
    addPenStep(lines, 'M' + fx1 + ' ' + fy0 + 'V' + fy1, 90, 380, 'is-frame');
    addPenStep(lines, 'M' + fx1 + ' ' + fy1 + 'H' + fx0, 160, 320, 'is-frame');
    addPenStep(lines, 'M' + fx0 + ' ' + fy1 + 'V' + fy0, 210, 380, 'is-frame');
    // 标题下划线
    var title = doc.querySelector('.title-wrap h1');
    if (title && visible(title)) {
      var tb = boxOf(title);
      addPenStep(lines, 'M' + (tb.x + tb.w * 0.16) + ' ' + (tb.y + tb.h + 5)
        + 'H' + (tb.x + tb.w * 0.84), cfg.text && cfg.text !== 'none' ? 320 : 140, 420, 'is-title');
    }
    // 面板边框：和面板淡入同步
    for (var i = 0; i < panels.length; i += 1) {
      var pb = boxOf(panels[i]);
      var radius = 12;
      try {
        radius = parseFloat(window.getComputedStyle(panels[i]).borderTopLeftRadius) || 12;
      } catch (err) { radius = 12; }
      addPenStep(lines, rectPath(pb.x + 0.6, pb.y + 0.6, pb.w - 1.2, pb.h - 1.2, radius - 0.6),
        panelStart(i) + 30, 400, '');
    }
  }

  function addPenStep(group, d, start, dur, extraClass) {
    var path = doc.createElementNS(SVG_NS, 'path');
    path.setAttribute('class', 'motion-line' + (extraClass ? ' ' + extraClass : ''));
    path.setAttribute('d', d);
    group.appendChild(path);
    var len = 0;
    try { len = path.getTotalLength(); } catch (err) { len = 0; }
    if (!isFinite(len) || len <= 0) len = 600;
    try {
      path.style.strokeDasharray = len + ' ' + len;
      path.style.strokeDashoffset = String(len);
    } catch (err) { /* ignore */ }
    penSteps.push({ el: path, len: len, start: start, dur: dur, done: false });
  }

  var roughActive = null;
  function penFrame(now) {
    if (finished) return;
    if (startTime < 0) startTime = now;
    var elapsed = now - startTime;
    var active = null;
    for (var i = 0; i < penSteps.length; i += 1) {
      var step = penSteps[i];
      if (step.done) continue;
      var p = (elapsed - step.start) / step.dur;
      if (p <= 0) continue;
      if (p >= 1) {
        step.done = true;
        step.el.style.strokeDashoffset = '0';
        if (roughActive === step.el) {
          step.el.removeAttribute('filter');
          roughActive = null;
        }
        // 画完的描边立即移除：真正的面板边框仍在 CSS 里，
        // 叠加层只保留“正在画”的几条，避免整屏 SVG 长时间压在 canvas 上。
        (function (path) {
          setTimeout(function () {
            if (path.parentNode) path.parentNode.removeChild(path);
          }, 140);
        })(step.el);
        continue;
      }
      step.el.style.strokeDashoffset = String(step.len * (1 - easeOut(p)));
      if (!active || step.start >= active.start) active = step;
    }
    // 手绘抖动同一时刻只挂一条路径：feTurbulence 只重算正在画的那条，
    // 多条同时开滤镜会在软件光栅化下明显掉帧。
    if (active && cfg.rough !== false) {
      if (roughActive !== active.el) {
        if (roughActive) roughActive.removeAttribute('filter');
        active.el.setAttribute('filter', 'url(#motion-rough)');
        roughActive = active.el;
      }
    }
    else if (roughActive) {
      roughActive.removeAttribute('filter');
      roughActive = null;
    }
    if (pen) {
      if (active && cfg.pen !== false && cfg.penStyle !== 'none') {
        var ap = Math.max(0, Math.min(1, (elapsed - active.start) / active.dur));
        var point = null;
        try { point = active.el.getPointAtLength(active.len * easeOut(ap)); } catch (err) { point = null; }
        if (point) {
          var jx = cfg.rough === false ? 0 : Math.sin(elapsed / 73) * 0.7 + Math.sin(elapsed / 31) * 0.35;
          var jy = cfg.rough === false ? 0 : Math.cos(elapsed / 61) * 0.7;
          var angle = 0;
          try {
            var look = active.el.getPointAtLength(Math.min(active.len, active.len * easeOut(ap) + 6));
            angle = Math.atan2(look.y - point.y, look.x - point.x) * 180 / Math.PI + (cfg.penStyle === 'cursor' ? 45 : 0);
          } catch (err) { angle = 0; }
          pen.setAttribute('transform', 'translate(' + (point.x + jx) + ' ' + (point.y + jy) + ') rotate(' + angle + ')');
          pen.style.opacity = '1';
          if (cfg.trail !== false && trailPath) {
            if (trailStep !== active.el) { trailStep = active.el; trailPoints = []; }
            trailPoints.push({ x: point.x, y: point.y });
            var dist = 0;
            for (var t = trailPoints.length - 1; t > 0; t -= 1) {
              dist += Math.hypot(trailPoints[t].x - trailPoints[t - 1].x, trailPoints[t].y - trailPoints[t - 1].y);
              if (dist > (cfg.trailLength || 100)) { trailPoints = trailPoints.slice(t - 1); break; }
            }
            if (trailPoints.length > 1) {
              var d = '';
              for (var q = 0; q < trailPoints.length; q += 1) d += (q ? 'L' : 'M') + trailPoints[q].x.toFixed(1) + ' ' + trailPoints[q].y.toFixed(1);
              trailPath.setAttribute('d', d);
              trailPath.style.opacity = '1';
            }
          }
        }
      }
      else {
        pen.style.opacity = '0';
        trailPoints = [];
        trailStep = null;
        if (trailPath) { trailPath.setAttribute('d', ''); trailPath.style.opacity = '0'; }
      }
    }
    var lastEnd = 0;
    for (var s = 0; s < penSteps.length; s += 1) lastEnd = Math.max(lastEnd, penSteps[s].start + penSteps[s].dur);
    if (elapsed < lastEnd + 80) rafId = requestFrame(penFrame);
    else {
      rafId = 0;
      if (pen) pen.style.opacity = '0';
      if (trailPath) { trailPath.setAttribute('d', ''); trailPath.style.opacity = '0'; }
      removeOverlay();
    }
  }
  var startTime = -1;


  var fineLeft = 0;
  var textSpeed = 1;

  function splitText(text, mode) {
    if (mode === 'char' || mode === 'typewriter') return Array.from(String(text));
    try {
      if (window.Intl && window.Intl.Segmenter) {
        var segmenter = new window.Intl.Segmenter('zh', { granularity: 'word' });
        var parts = [];
        var it = segmenter.segment(String(text));
        for (var part of it) parts.push(part.segment);
        if (parts.length) return parts;
      }
    } catch (err) { /* fall through */ }
    return String(text).split(/(\\s+)/).filter(Boolean);
  }

  function prepareTextAnimation() {
    var mode = cfg.text || 'none';
    if (mode === 'none' || mode === 'line') return;
    var max = Number(cfg.textMaxChars) || 24;
    textSpeed = Math.max(.25, Number(cfg.textSpeed) || 1);
    var els = [];
    var title = doc.querySelector('.title-wrap h1');
    var subtitle = doc.querySelector('.title-wrap p');
    if (title) els.push(title);
    if (subtitle) els.push(subtitle);
    var panelTitles = doc.querySelectorAll('.w-title > span');
    for (var p = 0; p < panelTitles.length; p += 1) els.push(panelTitles[p]);
    for (var i = 0; i < els.length; i += 1) {
      var el = els[i];
      var text = el.textContent || '';
      if (!text.trim() || el.getAttribute('data-motion-mode')) continue;
      var use = text.length > max ? 'line' : mode;
      if (use === 'line') continue;
      var parts = splitText(text, use);
      if (parts.length < 2) continue;
      el.setAttribute('aria-label', text);
      el.setAttribute('data-motion-mode', use);
      el.classList.add('motion-split');
      el.innerHTML = '';
      var frag = doc.createDocumentFragment();
      for (var k = 0; k < parts.length; k += 1) {
        var span = doc.createElement('span');
        span.className = 'motion-seg' + (/^\\s+$/.test(parts[k]) ? ' is-space' : '');
        span.textContent = parts[k];
        span.setAttribute('aria-hidden', 'true');
        frag.appendChild(span);
      }
      el.appendChild(frag);
      motionStats.textSegments += parts.length;
      el.style.opacity = '1';
      el.style.clipPath = 'none';
      el.style.transform = 'none';
      var wrap = el.closest ? el.closest('.w-title') : null;
      if (wrap) {
        wrap.style.opacity = '1';
        wrap.style.transform = 'none';
        wrap.setAttribute('data-motion-split', '');
      }
    }
  }

  function animateText(el, base) {
    if (!el) return;
    var mode = el.getAttribute('data-motion-mode');
    if (!mode) return;
    var segs = el.querySelectorAll('.motion-seg');
    var step = (mode === 'char' ? 32 : mode === 'typewriter' ? 42 : 58) / textSpeed;
    var duration = mode === 'typewriter' ? 1 : Math.round(320 / textSpeed);
    for (var i = 0; i < segs.length; i += 1) {
      animate(segs[i], mode === 'typewriter'
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [{ opacity: 0, transform: 'translateY(.35em)' }, { opacity: 1, transform: 'none' }],
      { duration: duration, delay: base + i * step, easing: EASE, fill: 'both' });
    }
  }

  function animateDom() {
    fineLeft = Math.max(0, Number(cfg.maxNodes) || 600);
    var stageFrame = doc.querySelector('.stage-frame');
    if (stageFrame) {
      animate(stageFrame, [{ opacity: 0 }, { opacity: 1 }], { duration: 520, delay: 0, easing: EASE, fill: 'both' });
    }
    var corners = doc.querySelectorAll('.stage-frame .corner');
    for (var c = 0; c < corners.length; c += 1) {
      animate(corners[c], [
        { opacity: 0, transform: 'scale(.25)' },
        { opacity: 1, transform: 'scale(1)' },
      ], { duration: 420, delay: 110 + c * 70, easing: EASE, fill: 'both' });
    }
    var rails = doc.querySelectorAll('.stage-frame .rail');
    for (var r = 0; r < rails.length; r += 1) {
      animate(rails[r], [
        { opacity: 0, transform: 'scaleY(.3)' },
        { opacity: 1, transform: 'scaleY(1)' },
      ], { duration: 520, delay: 160 + r * 80, easing: EASE, fill: 'both' });
    }
    var title = doc.querySelector('.title-wrap h1');
    if (title) {
      if (title.getAttribute('data-motion-mode')) animateText(title, 110);
      else animate(title, [
        { opacity: 0, clipPath: 'inset(0 100% 0 0)' },
        { opacity: 1, clipPath: 'inset(0 0 0 0)' },
      ], { duration: 720, delay: 80, easing: EASE, fill: 'both' });
    }
    var subtitle = doc.querySelector('.title-wrap p');
    if (subtitle) {
      if (subtitle.getAttribute('data-motion-mode')) animateText(subtitle, 320);
      else animate(subtitle, [
        { opacity: 0, transform: 'translateY(5px)' },
        { opacity: 0.9, transform: 'none' },
      ], { duration: 480, delay: 320, easing: EASE, fill: 'both' });
    }
    var band = doc.querySelector('.header-band');
    if (band) {
      animate(band, [{ opacity: 0, transform: 'scaleX(0)' }, { opacity: 0.85, transform: 'scaleX(1)' }],
        { duration: 620, delay: 180, easing: EASE, fill: 'both' });
    }
    var headBits = doc.querySelectorAll('.hud-left,.hud-right,.state-controls,.state-nav');
    for (var h = 0; h < headBits.length; h += 1) {
      animate(headBits[h], [{ opacity: 0 }, { opacity: 1 }],
        { duration: 420, delay: 130 + h * 55, easing: EASE, fill: 'both' });
    }
    var footer = doc.querySelector('.screen-footer');
    if (footer) {
      animate(footer, [{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: 560, easing: EASE, fill: 'both' });
    }
    var orbit = doc.querySelector('.orbit-links');
    if (orbit) {
      animate(orbit, [{ opacity: 0 }, { opacity: 1 }], { duration: 620, delay: 430, easing: EASE, fill: 'both' });
    }

    for (var i = 0; i < panels.length; i += 1) {
      var panel = panels[i];
      var start = panelStart(i);
      animate(panel, [
        { opacity: 0, transform: 'translateY(12px)' },
        { opacity: 1, transform: 'none' },
      ], { duration: 540, delay: start, easing: EASE, fill: 'both' });
      var titleEl = panel.querySelector('.w-title');
      var splitTitle = titleEl ? titleEl.querySelector('span[data-motion-mode]') : null;
      if (titleEl && !titleEl.hasAttribute('data-motion-split')) {
        animate(titleEl, [{ opacity: 0 }, { opacity: 1 }],
          { duration: 380, delay: start + 80, easing: EASE, fill: 'both' });
      }
      if (splitTitle) animateText(splitTitle, start + 80);
      var tools = panel.querySelectorAll('.w-tools,.w-corner');
      for (var t = 0; t < tools.length; t += 1) {
        animate(tools[t], [{ opacity: 0 }, { opacity: 1 }],
          { duration: 360, delay: start + 110 + t * 60, easing: EASE, fill: 'both' });
      }
      if (cfg.granularity !== 'coarse') {
        animateRows(panel, start);
        animateKpi(panel, start);
      }
      var charts = panel.querySelectorAll('.echart');
      for (var ch = 0; ch < charts.length; ch += 1) {
        animate(charts[ch], [{ opacity: 0 }, { opacity: 1 }],
          { duration: 430, delay: start + 130 + ch * 60, easing: EASE, fill: 'both' });
      }
    }
  }

  function animateRows(panel, start) {
    var rows = panel.querySelectorAll('.rank-row,.list-item,.status-card,.tbl-row,.tl-item,.flow-node,.scene-node,.globe-hud-item,.metric-card,.progress-row');
    for (var i = 0; i < rows.length; i += 1) {
      var delay = start + 130 + Math.min(i * 42, 520);
      animate(rows[i], [
        { opacity: 0, transform: 'translateX(-8px)' },
        { opacity: 1, transform: 'none' },
      ], { duration: 380, delay: delay, easing: EASE, fill: 'both' });
    }
    var bars = panel.querySelectorAll('.rank-bar i,.progress-bar i');
    for (var b = 0; b < bars.length; b += 1) {
      animate(bars[b], [
        { transform: 'scaleX(0)' },
        { transform: 'scaleX(1)' },
      ], { duration: 520, delay: start + 170 + Math.min(b * 45, 520), easing: EASE, fill: 'both' });
    }
    if (cfg.granularity === 'fine' && fineLeft > 0) {
      var cells = panel.querySelectorAll('.tbl-cell,.rank-no,.rank-name,.metric-cell,.list-item>span,.status-card>span,.tl-item>span,.progress-row>span');
      for (var x = 0; x < cells.length; x += 1) {
        if (fineLeft <= 0) break;
        fineLeft -= 1;
        motionStats.fineNodes += 1;
        animate(cells[x], [
          { opacity: 0, transform: 'translateY(5px)' },
          { opacity: 1, transform: 'none' },
        ], { duration: 260, delay: start + 150 + Math.min(x * 22, 420), easing: EASE, fill: 'both' });
      }
    }
  }

  function animateKpi(panel, start) {
    var kpi = panel.querySelector('.kpi');
    if (!kpi) return;
    var values = panel.querySelectorAll('.kpi-value b,.kpi-unit,.kpi-meta,.kpi-label');
    for (var i = 0; i < values.length; i += 1) {
      animate(values[i], [
        { opacity: 0, transform: 'translateY(6px)' },
        { opacity: 1, transform: 'none' },
      ], { duration: 360, delay: start + 100 + Math.min(i * 45, 260), easing: EASE, fill: 'both' });
    }
    var ring = panel.querySelector('.kpi-ring');
    if (ring) {
      animate(ring, [
        { opacity: 0, transform: 'scale(.68)' },
        { opacity: 1, transform: 'scale(1)' },
      ], { duration: 620, delay: start + 150, easing: EASE, fill: 'both' });
    }
    var plate = panel.querySelector('.kpi-plate');
    if (plate) {
      animate(plate, [{ opacity: 0 }, { opacity: 1 }],
        { duration: 460, delay: start + 120, easing: EASE, fill: 'both' });
    }
    var bars = panel.querySelectorAll('.kpi-compare-bar i');
    for (var b = 0; b < bars.length; b += 1) {
      animate(bars[b], [
        { transform: 'scaleX(0)' },
        { transform: 'scaleX(1)' },
      ], { duration: 560, delay: start + 160 + b * 90, easing: EASE, fill: 'both' });
    }
    var group = panel.getAttribute('data-link-group');
    if (group && cfg.granularity !== 'coarse') {
      var linked = doc.querySelectorAll('[data-link-group="' + group + '"]');
      for (var l = 0; l < linked.length; l += 1) {
        if (linked[l] === panel) continue;
        animate(linked[l], [
          { filter: 'brightness(1)' },
          { filter: 'brightness(1.16)' },
          { filter: 'brightness(1)' },
        ], { duration: 620, delay: start + 240, easing: EASE, fill: 'both' });
      }
    }
  }

  /* ---------------- ECharts ---------------- */

  function scheduleCharts() {
    for (var i = 0; i < panels.length; i += 1) {
      var panel = panels[i];
      var charts = panel.querySelectorAll('.echart');
      for (var c = 0; c < charts.length; c += 1) {
        var el = charts[c];
        if (cfg.granularity === 'coarse') continue;
        var isThree = el.classList.contains('three-map') || panel.classList.contains('is-three');
        if (isThree) {
          if (cfg.map !== false) scheduleThree(el, panelStart(i) + 180);
          continue;
        }
        if (cfg.charts === false) continue;
        scheduleChart(el.id, panelStart(i) + 160);
      }
    }
  }

  function scheduleThree(el, at) {
    addTimer(function () {
      var target = el.querySelector('canvas') || el;
      try {
        if (!el.getAttribute('data-three-ready')) {
          var wait = 0;
          var iv = setInterval(function () {
            wait += 1;
            if (finished || el.getAttribute('data-three-ready') || wait > 60) {
              clearInterval(iv);
              if (finished) return;
              animate(el, [{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }],
                { duration: 700, delay: 0, easing: EASE, fill: 'both' });
            }
          }, 50);
          timers.push(iv);
          return;
        }
        animate(el, [{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }],
          { duration: 700, delay: 0, easing: EASE, fill: 'both' });
      } catch (err) { /* ignore */ }
    }, at);
  }

  function scheduleChart(elId, at) {
    if (!elId) return;
    addTimer(function () {
      animateChartWhenReady(elId, 0);
    }, at);
  }

  function animateChartWhenReady(elId, tries) {
    if (finished) return;
    var inst = null;
    try {
      inst = window.__SCREEN_GET_CHART__ ? window.__SCREEN_GET_CHART__(elId) : null;
    } catch (err) { inst = null; }
    if (!inst) {
      if (tries < 40) {
        var id = setTimeout(function () { animateChartWhenReady(elId, tries + 1); }, 50);
        timers.push(id);
      }
      return;
    }
    animateChart(inst);
  }

  function seriesDelay(base, step) {
    return function (index) {
      return base + Math.min((Number(index) || 0) * step, 460);
    };
  }

  function hasMapOption(option) {
    if (option && option.geo) return true;
    var series = (option && option.series) || [];
    for (var i = 0; i < series.length; i += 1) {
      if (series[i] && (series[i].type === 'map' || series[i].type === 'geo')) return true;
    }
    return false;
  }

  function animateChart(inst) {
    if (finished || inst.__motionDone) return;
    var option = null;
    try { option = inst.getOption(); } catch (err) { return; }
    var series = (option && option.series) || [];
    if (!series.length) return;
    inst.__motionDone = true;
    if (cfg.granularity === 'fine') {
      try {
        var patch = [];
        for (var ps = 0; ps < series.length; ps += 1) {
          patch.push({ animation: true, animationDuration: 700, animationDelay: seriesDelay(0, 34) });
        }
        if (patch.length) inst.setOption({ series: patch });
      } catch (err) { /* ignore */ }
    }
    var zr = null;
    try { zr = inst.getZr && inst.getZr(); } catch (err) { zr = null; }
    var canZrender = !!(zr && zr.storage && typeof zr.storage.getDisplayList === 'function');
    var lineSeries = false;
    var mapChart = hasMapOption(option);
    var next = [];
    for (var i = 0; i < series.length; i += 1) {
      var s = series[i];
      if (!s) continue;
      var type = s.type;
      if (type === 'line') {
        lineSeries = true;
        if (canZrender) {
          s.animation = false;
          s.animationDuration = 0;
        }
        else {
          s.animation = true;
          s.animationDuration = 760;
          s.animationEasing = 'cubicOut';
          s.animationDelay = seriesDelay(i * 60, 18);
        }
      }
      else if (type === 'bar') {
        s.animation = true;
        s.animationDuration = 760;
        s.animationEasing = 'cubicOut';
        s.animationDelay = seriesDelay(i * 80, 16);
      }
      else if (type === 'pie' || type === 'funnel') {
        s.animation = true;
        s.animationDuration = 880;
        s.animationEasing = 'cubicOut';
        s.animationType = 'scale';
        s.animationDelay = i * 80;
      }
      else if (type === 'scatter' || type === 'effectScatter') {
        s.animation = true;
        s.animationDuration = 620;
        s.animationEasing = 'cubicOut';
        s.animationDelay = seriesDelay(i * 60, 14);
      }
      else if (type === 'lines') {
        s.animation = true;
        s.animationDuration = 820;
        s.animationEasing = 'cubicOut';
      }
      else if (type === 'map') {
        s.animation = true;
        s.animationDuration = 900;
        s.animationEasing = 'cubicOut';
      }
      next.push(s);
    }
    if (!next.length) return;
    try {
      inst.setOption({ series: next }, { replaceMerge: ['series'], lazyUpdate: false });
    } catch (err) {
      // replaceMerge 不可用时保持页面现状，不冒险整表覆盖
      return;
    }
    if (lineSeries && canZrender) addTimer(function () { drawLines(inst); }, 34);
    if (mapChart && cfg.map !== false) addTimer(function () { drawMap(inst); }, 46);
  }

  function pathLength(el) {
    var points = el && el.shape && el.shape.points;
    var total = 0;
    if (points && points.length >= 4) {
      for (var i = 0; i + 3 < points.length; i += 2) {
        var dx = points[i + 2] - points[i];
        var dy = points[i + 3] - points[i + 1];
        total += Math.sqrt(dx * dx + dy * dy);
      }
    }
    if (total > 1) return total;
    try {
      var rect = el.getBoundingRect();
      if (rect) return Math.max(120, rect.width + rect.height);
    } catch (err) { /* ignore */ }
    return 640;
  }

  function dirty(el) {
    try {
      if (el.dirtyStyle) el.dirtyStyle();
      else if (el.dirty) el.dirty();
    } catch (err) { /* ignore */ }
  }

  function drawLines(inst, attempt) {
    if (finished) return;
    var tries = Number(attempt) || 0;
    var zr = null;
    try { zr = inst.getZr(); } catch (err) { return; }
    if (!zr || !zr.storage || !zr.storage.getDisplayList) return;
    var list = [];
    try { list = zr.storage.getDisplayList() || []; } catch (err) { return; }
    var paths = [];
    for (var i = 0; i < list.length; i += 1) {
      if (list[i] && list[i].type === 'ec-polyline') paths.push(list[i]);
    }
    if (!paths.length) {
      // setOption 到 zrender 真正出路径之间可能隔一两帧，先重试再降级
      if (tries < 5) {
        addTimer(function () { drawLines(inst, tries + 1); }, 40);
        return;
      }
      // zrender 内部拿不到折线路径：回退到 ECharts 自带入场，避免线直接出现
      try {
        var option = inst.getOption();
        var series = (option && option.series) || [];
        for (var s = 0; s < series.length; s += 1) {
          if (series[s] && series[s].type === 'line') {
            series[s].animation = true;
            series[s].animationDuration = 760;
            series[s].animationEasing = 'cubicOut';
          }
        }
        inst.setOption({ series: series }, { replaceMerge: ['series'] });
      } catch (err) { /* ignore */ }
      return;
    }
    var meta = [];
    for (var p = 0; p < paths.length; p += 1) {
      var el = paths[p];
      var len = pathLength(el);
      var saved = {
        dash: el.style ? el.style.lineDash : null,
        offset: el.style ? el.style.lineDashOffset : 0,
      };
      meta.push({ el: el, len: len, saved: saved, start: p * 58 });
      try {
        if (el.style) {
          el.style.lineDash = [len, len];
          el.style.lineDashOffset = len;
        }
        dirty(el);
      } catch (err) { /* ignore */ }
    }
    var t0 = 0;
    var total = 700 + (paths.length - 1) * 58;
    function tick(now) {
      if (finished) return;
      if (!t0) t0 = now;
      var elapsed = now - t0;
      for (var m = 0; m < meta.length; m += 1) {
        var item = meta[m];
        var progress = (elapsed - item.start) / 680;
        if (progress <= 0) continue;
        try {
          item.el.style.lineDashOffset = progress >= 1 ? 0 : item.len * (1 - easeOut(progress));
          dirty(item.el);
        } catch (err) { /* ignore */ }
      }
      try { zr.refresh(); } catch (err) { /* ignore */ }
      if (elapsed < total) rafId = requestFrame(tick);
      else {
        for (var n = 0; n < meta.length; n += 1) {
          try {
            meta[n].el.style.lineDash = meta[n].saved.dash;
            meta[n].el.style.lineDashOffset = meta[n].saved.offset;
            dirty(meta[n].el);
          } catch (err) { /* ignore */ }
        }
        try { zr.refresh(); } catch (err) { /* ignore */ }
      }
    }
    rafId = requestFrame(tick);
  }

  function drawMap(inst) {
    if (finished || cfg.map === false) return;
    var zr = null;
    try { zr = inst.getZr(); } catch (err) { return; }
    if (!zr || !zr.storage || !zr.storage.getDisplayList) return;
    var list = [];
    try { list = zr.storage.getDisplayList() || []; } catch (err) { return; }
    var paths = [];
    for (var i = 0; i < list.length; i += 1) {
      var el = list[i];
      if (el && el.type === 'ec-polygon') paths.push(el);
    }
    if (!paths.length) return;
    var meta = [];
    for (var p = 0; p < paths.length; p += 1) {
      var node = paths[p];
      var len = pathLength(node);
      var saved = {
        fillOpacity: node.style && node.style.fillOpacity !== undefined ? node.style.fillOpacity : 1,
        dash: node.style ? node.style.lineDash : null,
        offset: node.style ? node.style.lineDashOffset : 0,
      };
      meta.push({ el: node, len: len, saved: saved, start: Math.min(p * 7, 300) });
      try {
        if (node.style) {
          node.style.fillOpacity = 0;
          node.style.lineDash = [len, len];
          node.style.lineDashOffset = len;
        }
        dirty(node);
      } catch (err) { /* ignore */ }
    }
    var t0 = 0;
    var total = 900 + Math.min(paths.length * 7, 300);
    function tick(now) {
      if (finished) return;
      if (!t0) t0 = now;
      var elapsed = now - t0;
      for (var m = 0; m < meta.length; m += 1) {
        var item = meta[m];
        var progress = (elapsed - item.start) / 820;
        if (progress <= 0) continue;
        var eased = easeOut(progress);
        try {
          item.el.style.fillOpacity = progress >= 1 ? item.saved.fillOpacity : item.saved.fillOpacity * eased;
          item.el.style.lineDashOffset = progress >= 1 ? 0 : item.len * (1 - eased);
          dirty(item.el);
        } catch (err) { /* ignore */ }
      }
      try { zr.refresh(); } catch (err) { /* ignore */ }
      if (elapsed < total) rafId = requestFrame(tick);
      else {
        for (var n = 0; n < meta.length; n += 1) {
          try {
            meta[n].el.style.fillOpacity = meta[n].saved.fillOpacity;
            meta[n].el.style.lineDash = meta[n].saved.dash;
            meta[n].el.style.lineDashOffset = meta[n].saved.offset;
            dirty(meta[n].el);
          } catch (err) { /* ignore */ }
        }
        try { zr.refresh(); } catch (err) { /* ignore */ }
      }
    }
    rafId = requestFrame(tick);
  }

  /* ---------------- 交互保护 ---------------- */

  // 状态切换默认不再演一遍：用户一旦操作，立即让动画版进入终态
  doc.addEventListener('click', function (event) {
    var target = event && event.target;
    if (!target || !target.closest) return;
    if (target.closest('[data-axis],[data-drill-axis],[data-drill-value],#state-back,[data-map-metric]')) finishAll();
  }, true);
  window.addEventListener('hashchange', finishAll, false);
  try {
    var previousHook = window.__SCREEN_ON_STATE__;
    window.__SCREEN_ON_STATE__ = function (key) {
      finishAll();
      if (typeof previousHook === 'function') {
        try { previousHook(key); } catch (err) { /* 外部钩子失败不影响 */ }
      }
    };
  } catch (err) { /* ignore */ }
  try {
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      var onChange = function () { if (useStill()) finishAll(); };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }
  } catch (err) { /* ignore */ }
})();`

function injectHtmlClass(html) {
  return html.replace(/<html\b([^>]*)>/i, (match, attrs) => {
    if (/\bclass\s*=\s*(["']).*?\1/i.test(attrs)) {
      return `<html${attrs.replace(/\bclass\s*=\s*(["'])(.*?)\1/i, (m, quote, value) => (
        `class=${quote}${value} motion-armed${quote}`
      ))}>`
    }
    return `<html${attrs} class="motion-armed">`
  })
}

function safeJson(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c')
}

/**
 * 在文档真正的结束标签前插入。内联 ECharts 压缩代码里也有 '<body style=...'
 * 这类字符串，不能用首次匹配；最后一个 </head> / </body> 才是文档边界。
 */
function insertBeforeLast(html, tag, insertion) {
  const index = html.toLowerCase().lastIndexOf(tag)
  if (index < 0) return `${html}\n${insertion}`
  return `${html.slice(0, index)}${insertion}\n${html.slice(index)}`
}

const EARLY_STILL_SCRIPT = `(function(){var d=document.documentElement;var still=false;try{still=/(^|[?&])(still|static)(=1|=true)?(&|$)/.test(String(location.search||''))||!!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches)}catch(e){}if(still){d.classList.remove('motion-armed');d.classList.add('motion-done')}setTimeout(function(){if(d.classList.contains('motion-armed')){d.classList.remove('motion-armed');d.classList.add('motion-done')}},9000)})();`

const NOSCRIPT_CSS = `.motion-armed .w,.motion-armed .stage-frame,.motion-armed .w .echart,.motion-armed .title-wrap h1,.motion-armed .title-wrap p,.motion-armed .header-band,.motion-armed .hud-left,.motion-armed .hud-right,.motion-armed .state-controls,.motion-armed .state-nav,.motion-armed .data-status,.motion-armed .screen-footer,.motion-armed .orbit-links,.motion-armed .w-title,.motion-armed .w-tools,.motion-armed .w-corner,.motion-armed .kpi-value b,.motion-armed .kpi-unit,.motion-armed .kpi-meta,.motion-armed .kpi-label,.motion-armed .kpi-ring,.motion-armed .kpi-plate,.motion-armed .rank-row,.motion-armed .list-item,.motion-armed .status-card,.motion-armed .tbl-row,.motion-armed .tl-item,.motion-armed .flow-node,.motion-armed .metric-card,.motion-armed .progress-row{opacity:1!important;transform:none!important;clip-path:none!important;animation:none!important}.motion-armed .rank-bar i,.motion-armed .progress-bar i,.motion-armed .kpi-compare-bar i{transform:none!important;animation:none!important}`

/**
 * 把静态产物复制成动画版：只追加 motion 专用 style/script/overlay 入口，
 * 不修改原有 DOM 与内联 ECharts 数据，因此 tooltip / 交互 / resize 仍由原运行时接管。
 */
export function buildMotionHtml(html, options = {}) {
  const doc = options.doc || null
  const config = resolveMotionConfig(doc)
  const headExtra = `<style id="screen-motion-css">${MOTION_CSS}</style>`
    + `<script id="screen-motion-early">${EARLY_STILL_SCRIPT}</script>`
    + `<noscript><style>${NOSCRIPT_CSS}</style></noscript>`
  const bodyExtra = `<script id="screen-motion-config">window.__SCREEN_MOTION__=${safeJson(config)};</script>`
    + `<script id="screen-motion-runtime">${MOTION_SCRIPT}</script>`
  let out = injectHtmlClass(html)
  out = insertBeforeLast(out, '</head>', headExtra)
  out = insertBeforeLast(out, '</body>', bodyExtra)
  return { html: out, config }
}
