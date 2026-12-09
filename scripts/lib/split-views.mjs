/**
 * 分视图构建（F 方案 B）。
 *
 * 把「每个视图选项都换一套 layout」的 segment 轴从构建期状态矩阵里拆出来：
 * 每个 view 只构建其余数据轴的组合，单独产出一个 HTML；再生成一个入口页负责
 * 跨视图跳转与旧深链兼容。这样 4 视图 × 280 数据状态不再一次性展开成 1120 个。
 */

import { analyzeState, defaultValues, resolveStateDoc, stateValueKey } from './state.mjs'

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

/** 找出承载布局切换的视图轴；优先用户指定的 --view-axis */
export function findViewAxis(analysis, preferred) {
  const axes = analysis?.axes || []
  if (preferred) {
    const hit = axes.find(axis => axis.name === preferred)
    if (!hit) {
      throw new Error(`找不到视图轴 "${preferred}"；可用轴：${axes.map(axis => axis.name).join(', ') || '无'}`)
    }
    return hit
  }
  const withLayout = axes.filter(axis => (axis.options || []).some(option => isPlainObject(option?.layout)))
  if (!withLayout.length) {
    throw new Error('--split-views 需要一个「选项带 layout」的 segment 轴；请在 state.axes 中配置视图轴，或用 --view-axis 指定')
  }
  return withLayout[0]
}

function viewSlug(index) {
  return `view-${index + 1}`
}

function stripViewAxis(doc, axisName, viewValue) {
  const state = doc?.state
  if (!isPlainObject(state)) return
  if (isPlainObject(state.axes)) delete state.axes[axisName]
  if (Array.isArray(state.scenes)) {
    const kept = []
    for (const scene of state.scenes) {
      if (!isPlainObject(scene?.when) || !Object.prototype.hasOwnProperty.call(scene.when, axisName)) {
        if (scene) kept.push(scene)
        continue
      }
      if (stateValueKey(scene.when[axisName]) !== stateValueKey(viewValue)) continue
      delete scene.when[axisName]
      // 只依赖视图轴的场景已经在基线 doc 里应用过，去掉后不再需要
      if (Object.keys(scene.when).length) kept.push(scene)
    }
    state.scenes = kept
  }
}

/**
 * 生成每个视图的独立 spec。
 * @returns {{ axis: object, views: Array<{ value: any, label: string, file: string, spec: object }> }}
 */
export function buildViewSpecs(spec, preferredAxis) {
  const analysis = analyzeState(spec)
  if (analysis.errors?.length) {
    const err = new Error(`state 校验失败：\n- ${analysis.errors.join('\n- ')}`)
    err.code = 'E_STATE'
    throw err
  }
  const axis = findViewAxis(analysis, preferredAxis)
  const base = defaultValues(analysis.axes)
  const views = (axis.options || []).map((option, index) => {
    const value = option?.value !== undefined ? option.value : (option?.label ?? index)
    const values = { ...base, [axis.name]: value }
    const doc = resolveStateDoc(spec, analysis, values)
    stripViewAxis(doc, axis.name, value)
    return {
      value,
      label: option?.label !== undefined ? String(option.label) : String(value),
      file: `${viewSlug(index)}.html`,
      spec: doc,
    }
  })
  if (!views.length) throw new Error(`视图轴 "${axis.name}" 没有可用的选项`)
  return { axis: { name: axis.name, label: axis.label || axis.name }, views }
}

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** 入口页：无参数时列出视图；带旧深链 #view=... 时跳到对应文件并保留其余参数 */
export function renderViewIndex({ axis, views }, options = {}) {
  const title = options.title || '视图入口'
  const links = views.map(view => (
    `<a class="view-card" href="${esc(view.file)}">`
    + `<b>${esc(view.label)}</b><small>${esc(view.file)}</small></a>`
  )).join('')
  const map = JSON.stringify(Object.fromEntries(views.map(view => [String(view.value), view.file])))
    .replace(/</g, '\\u003c')
  const axisName = JSON.stringify(axis.name)
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'"/>
<title>${esc(title)}</title>
<style>
:root{color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px;
  background:radial-gradient(circle at 50% 0%,#0c1c3a 0%,#040811 60%);color:#dce8f8;
  font:14px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif}
h1{margin:0;font-size:22px;letter-spacing:.24em;font-weight:600}
p{margin:0;color:#7f95b4;font-size:12px;letter-spacing:.06em}
.views{display:flex;flex-wrap:wrap;justify-content:center;gap:14px;max-width:900px}
.view-card{min-width:180px;padding:18px 22px;border-radius:12px;text-decoration:none;color:inherit;
  background:rgba(20,38,66,.6);border:1px solid rgba(79,216,255,.28);transition:transform .18s ease,border-color .18s ease}
.view-card:hover{transform:translateY(-2px);border-color:#4fd8ff}
.view-card b{display:block;font-size:16px;letter-spacing:.04em}
.view-card small{display:block;margin-top:6px;color:#7f95b4;font-size:11px}
</style>
</head>
<body>
<h1>${esc(title)}</h1>
<p>选择视图，或直接使用 view-*.html#${esc(axis.name)}=… 深链</p>
<div class="views">${links}</div>
<script>
(function(){
  var files = ${map};
  var axisName = ${axisName};
  function redirect(){
    var raw = String(location.hash || '').slice(1);
    if (!raw) return;
    var rest = [];
    var view = null;
    raw.split('&').forEach(function(pair){
      if (!pair) return;
      var idx = pair.indexOf('=');
      var key = idx < 0 ? pair : pair.slice(0, idx);
      var value = idx < 0 ? '' : pair.slice(idx + 1);
      var decodedKey = key;
      try { decodedKey = decodeURIComponent(key); } catch (err) {}
      if (decodedKey === axisName) {
        try { view = decodeURIComponent(value); } catch (err) { view = value; }
      }
      else rest.push(pair);
    });
    var file = view == null ? null : files[view];
    if (!file) return;
    location.replace(file + (rest.length ? '#' + rest.join('&') : ''));
  }
  redirect();
  window.addEventListener('hashchange', redirect);
})();
</script>
</body>
</html>
`
}

/** 在视图页里注入视图切换条；保留当前深链参数 */
export function injectViewNav(html, { axis, views }, currentValue) {
  const buttons = views.map(view => {
    const active = String(view.value) === String(currentValue)
    return `<button type="button" data-file="${esc(view.file)}"${active ? ' aria-current="page"' : ''}>${esc(view.label)}</button>`
  }).join('')
  const nav = `<div id="split-view-nav" role="navigation" aria-label="视图切换">`
    + `<span class="sv-label">视图</span>${buttons}</div>`
  const script = `<script>(function(){var nav=document.getElementById('split-view-nav');if(!nav)return;`
    + `nav.addEventListener('click',function(event){var btn=event.target.closest('[data-file]');if(!btn)return;`
    + `location.href=btn.getAttribute('data-file')+(location.hash||'');});})();</script>`
  const css = `<style>#split-view-nav{position:fixed;left:16px;bottom:18px;z-index:2147483646;display:flex;`
    + `align-items:center;gap:6px;padding:5px 10px;border-radius:999px;background:color-mix(in srgb,var(--bg) 78%,transparent);`
    + `border:1px solid var(--border);box-shadow:0 8px 24px rgba(0,0,0,.28);font:12px/1 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif}`
    + `#split-view-nav .sv-label{color:var(--text-2);letter-spacing:.08em;margin-right:2px}`
    + `#split-view-nav button{border:0;background:none;color:var(--text-2);padding:5px 9px;border-radius:999px;cursor:pointer;font:inherit}`
    + `#split-view-nav button:hover{color:var(--text);background:rgba(255,255,255,.06)}`
    + `#split-view-nav button[aria-current]{color:var(--on-accent);background:var(--accent)}</style>`
  const headEnd = html.lastIndexOf('</head>')
  if (headEnd >= 0) html = html.slice(0, headEnd) + css + html.slice(headEnd)
  const bodyEnd = html.lastIndexOf('</body>')
  if (bodyEnd >= 0) return html.slice(0, bodyEnd) + nav + script + html.slice(bodyEnd)
  return html + nav + script
}
