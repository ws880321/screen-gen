#!/usr/bin/env node
/**
 * screen-gen gallery — 从案例目录生成离线总览页（总览/检索/预览/标准版 + 动画版入口）。
 *
 * 用法：screen-gen gallery <案例根目录> [--out <html>] [--title <标题>] [--json]
 * 支持两类输入：
 *   1. 根目录有 manifest.json（results[{id,title,html,motion,warnings,featureNotes...}]）
 *   2. 目录下直接有 screen.json 或 cases/<id>/screen.json（自动扫描 dist/index.html / index.motion.html）
 * 输出默认 <root>/overview.html，离线可用，相对路径链接可直接 file:// 打开。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'assets', '.screen-cache', 'thumbs'])

function parseArgs(argv) {
  const out = { root: null, outFile: null, title: null, json: false }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--out') out.outFile = argv[++i]
    else if (arg.startsWith('--out=')) out.outFile = arg.slice(6)
    else if (arg === '--title') out.title = argv[++i]
    else if (arg.startsWith('--title=')) out.title = arg.slice(8)
    else if (arg === '--json') out.json = true
    else if (arg === '-h' || arg === '--help') out.help = true
    else if (!arg.startsWith('-')) out.root = arg
  }
  return out
}

function toPosix(value) {
  return String(value || '').split(path.sep).join('/')
}

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return null }
}

function walkScreenFiles(dir, depth = 0, out = []) {
  if (depth > 4) return out
  let entries = []
  try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return out }
  entries.sort((a, b) => a.name.localeCompare(b.name))
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue
    if (entry.isFile() && entry.name === 'screen.json') out.push(path.join(dir, entry.name))
  }
  for (const entry of entries) {
    if (!entry.isDirectory() || SKIP_DIRS.has(entry.name)) continue
    walkScreenFiles(path.join(dir, entry.name), depth + 1, out)
  }
  return out
}

function featureNotesFromSpec(spec) {
  const f = spec?.featureNotes || {}
  return {
    theme: f.theme || (typeof spec?.theme === 'string' ? spec.theme : (spec?.theme?.preset || spec?.stylePack || 'deep-space')),
    header: f.header || spec?.header?.style || 'classic',
    widgets: f.widgets ?? undefined,
    pages: f.pages ?? (spec?.state?.axes?.page?.options?.length || 1),
    layoutType: f.layoutType || spec?.layout?.type || 'auto',
    mapCount: f.mapCount,
    motionPreset: spec?.motion?.preset || 'auto',
    penStyle: spec?.motion?.penStyle || '',
  }
}

function collectCases(root) {
  const absRoot = path.resolve(root)
  const manifest = readJson(path.join(absRoot, 'manifest.json'))
  const cases = []
  const seen = new Set()
  if (manifest && Array.isArray(manifest.results)) {
    for (const row of manifest.results) {
      if (!row || !row.id) continue
      const htmlRel = row.html || `cases/${row.id}/dist/index.html`
      const motionRel = row.motion || htmlRel.replace(/index\.html$/i, 'index.motion.html')
      const specPath = path.join(absRoot, row.spec || `cases/${row.id}/screen.json`)
      const spec = readJson(specPath) || {}
      const notes = featureNotesFromSpec({ ...spec, featureNotes: row.featureNotes })
      const htmlAbs = path.join(absRoot, htmlRel)
      const motionAbs = path.join(absRoot, motionRel)
      seen.add(row.id)
      cases.push({
        id: row.id,
        title: row.title || spec.title || row.id,
        type: row.type || '',
        spec: row.spec || '',
        html: htmlRel,
        motion: motionRel,
        hasHtml: fs.existsSync(htmlAbs),
        hasMotion: fs.existsSync(motionAbs),
        warningCount: Array.isArray(row.warnings) ? row.warnings.length : (Number(row.warningCount) || 0),
        warnings: Array.isArray(row.warnings) ? row.warnings : [],
        htmlBytes: fs.existsSync(htmlAbs) ? fs.statSync(htmlAbs).size : (row.htmlBytes || 0),
        motionBytes: fs.existsSync(motionAbs) ? fs.statSync(motionAbs).size : (row.motionBytes || 0),
        featureNotes: notes,
      })
    }
  }
  for (const specFile of walkScreenFiles(absRoot)) {
    const id = path.basename(path.dirname(specFile)) || path.basename(absRoot)
    if (seen.has(id)) continue
    const spec = readJson(specFile) || {}
    const baseDir = toPosix(path.relative(absRoot, path.dirname(specFile))) || '.'
    const htmlRel = baseDir === '.' ? 'dist/index.html' : `${baseDir}/dist/index.html`
    const motionRel = baseDir === '.' ? 'dist/index.motion.html' : `${baseDir}/dist/index.motion.html`
    const htmlAbs = path.join(absRoot, htmlRel)
    const motionAbs = path.join(absRoot, motionRel)
    seen.add(id)
    cases.push({
      id,
      title: spec.title || id,
      type: '',
      spec: toPosix(path.relative(absRoot, specFile)),
      html: htmlRel,
      motion: motionRel,
      hasHtml: fs.existsSync(htmlAbs),
      hasMotion: fs.existsSync(motionAbs),
      warningCount: 0,
      warnings: [],
      htmlBytes: fs.existsSync(htmlAbs) ? fs.statSync(htmlAbs).size : 0,
      motionBytes: fs.existsSync(motionAbs) ? fs.statSync(motionAbs).size : 0,
      featureNotes: featureNotesFromSpec(spec),
    })
  }
  return { absRoot, manifest, cases }
}

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function renderGalleryHtml({ title = '案例总览', cases = [] }) {
  const total = cases.length
  const withHtml = cases.filter(c => c.hasHtml).length
  const withMotion = cases.filter(c => c.hasMotion).length
  const warned = cases.filter(c => c.warningCount > 0).length
  const themes = [...new Set(cases.map(c => c.featureNotes?.theme).filter(Boolean))].sort()
  const layouts = [...new Set(cases.map(c => c.featureNotes?.layoutType).filter(Boolean))].sort()
  const types = [...new Set(cases.map(c => c.type).filter(Boolean))].sort()
  const cards = cases.map(c => {
    const f = c.featureNotes || {}
    const tags = [
      f.theme ? `<span class="tag theme">${esc(f.theme)}</span>` : '',
      f.layoutType ? `<span class="tag">${esc(f.layoutType)}</span>` : '',
      f.pages ? `<span class="tag">${esc(f.pages)} 页</span>` : '',
      f.widgets ? `<span class="tag">${esc(f.widgets)} 组件</span>` : '',
      c.type ? `<span class="tag">${esc(c.type)}</span>` : '',
      c.warningCount ? `<span class="tag warn">${c.warningCount} 告警</span>` : '<span class="tag ok">0 告警</span>',
      c.hasMotion ? `<span class="tag brush">✎ 画笔动画${f.motionPreset ? ` · ${esc(f.motionPreset)}` : ''}</span>` : '<span class="tag muted">无动画版</span>',
    ].filter(Boolean).join('')
    const search = `${c.id} ${c.title} ${f.theme || ''} ${f.layoutType || ''} ${c.type || ''} ${(c.warnings || []).join(' ')}`.toLowerCase()
    const preview = c.hasHtml
      ? `<iframe loading="lazy" src="${esc(c.html)}?still=1" title="${esc(c.title)} 预览" tabindex="-1"></iframe>`
      : '<div class="no-preview">未找到 dist/index.html</div>'
    const links = [
      c.hasHtml ? `<a class="link-btn" href="${esc(c.html)}" target="_blank" rel="noopener">标准版 ↗</a>` : '',
      c.hasMotion ? `<a class="link-btn motion" href="${esc(c.motion)}" target="_blank" rel="noopener">✎ 画笔动画版 ↗</a>` : '',
    ].filter(Boolean).join('')
    return `<article class="card" data-id="${esc(c.id)}" data-theme="${esc(f.theme || '')}" data-layout="${esc(f.layoutType || '')}" data-type="${esc(c.type || '')}" data-warn="${c.warningCount || 0}" data-search="${esc(search)}">
      <a class="preview" href="${esc(c.hasHtml ? c.html : '#')}" ${c.hasHtml ? 'target="_blank" rel="noopener"' : ''} aria-label="打开 ${esc(c.title)}">
        ${preview}
        <span class="preview-mask"><span>打开标准版 ↗</span></span>
      </a>
      <div class="body">
        <div class="head"><span class="cid">${esc(c.id)}</span><h2>${esc(c.title || c.id)}</h2></div>
        <div class="card-links">${links}</div>
        <div class="tags">${tags}</div>
        ${c.warnings?.length ? `<details class="warn-box"><summary>查看 ${c.warnings.length} 条告警</summary><ul>${c.warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul></details>` : ''}
      </div>
    </article>`
  }).join('\n')
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
  :root { color-scheme: dark; --bg:#070b12; --panel:#0d1625; --panel2:#111e33; --line:#24354f; --text:#e9f2ff; --muted:#8fa7c6; --accent:#4fd8ff; --ok:#34d399; --warn:#fbbf24; --brush:#f0a35e; }
  * { box-sizing:border-box; }
  body { margin:0; background:radial-gradient(900px 500px at 8% -5%, #132746 0, transparent 60%), radial-gradient(800px 440px at 95% 0, #241a52 0, transparent 55%), var(--bg); color:var(--text); font:14px/1.55 "PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC",sans-serif; }
  header.top { position:sticky; top:0; z-index:30; border-bottom:1px solid var(--line); background:rgba(7,11,18,.88); backdrop-filter:blur(14px); }
  .top-inner { max-width:1840px; margin:0 auto; padding:16px 26px 12px; display:flex; flex-wrap:wrap; gap:12px 24px; align-items:flex-end; }
  .brand h1 { margin:0; font-size:22px; letter-spacing:.02em; } .brand p { margin:4px 0 0; color:var(--muted); font-size:12px; }
  .stats { display:flex; flex-wrap:wrap; gap:8px; margin-left:auto; }
  .stat { border:1px solid var(--line); background:rgba(13,22,37,.82); border-radius:10px; padding:6px 10px; font-size:12px; color:var(--muted); white-space:nowrap; }
  .stat b { color:var(--text); font-size:13px; font-family:ui-monospace,SFMono-Regular,Menlo,monospace; } .stat.ok b { color:var(--ok); } .stat.brush b { color:var(--brush); }
  .toolbar { max-width:1840px; margin:0 auto; padding:0 26px 12px; display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
  .toolbar input[type=search], .toolbar select { height:34px; border-radius:8px; border:1px solid var(--line); background:var(--panel); color:var(--text); padding:0 10px; font:12.5px inherit; outline:none; }
  .toolbar input[type=search] { width:min(320px,46vw); } .toolbar input:focus, .toolbar select:focus { border-color:var(--accent); }
  .toolbar label { font-size:12px; color:var(--muted); display:inline-flex; align-items:center; gap:5px; white-space:nowrap; }
  .toolbar .hint { margin-left:auto; color:var(--muted); font-size:12px; }
  main { max-width:1840px; margin:0 auto; padding:20px 26px 70px; }
  .grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(360px,1fr)); gap:18px; }
  .card { display:flex; flex-direction:column; border:1px solid var(--line); border-radius:13px; overflow:hidden; background:linear-gradient(165deg,var(--panel2),var(--panel)); transition:transform .16s ease, border-color .16s ease, box-shadow .16s ease; }
  .card:hover { transform:translateY(-2px); border-color:rgba(79,216,255,.5); box-shadow:0 16px 38px -24px #000; } .card.hidden { display:none; }
  .preview { position:relative; display:block; aspect-ratio:16/9; background:#03070f; border-bottom:1px solid var(--line); overflow:hidden; }
  .preview iframe { position:absolute; left:0; top:0; width:1920px; height:1080px; border:0; transform:scale(.25); transform-origin:0 0; pointer-events:none; }
  .no-preview { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; color:var(--muted); font-size:12px; }
  .preview-mask { position:absolute; inset:0; display:flex; align-items:flex-end; justify-content:flex-end; padding:10px; background:linear-gradient(180deg,transparent 58%,rgba(3,7,15,.68)); opacity:0; transition:opacity .16s ease; font-size:12px; font-weight:600; }
  .card:hover .preview-mask { opacity:1; }
  .body { padding:12px 14px 14px; display:flex; flex-direction:column; gap:10px; }
  .head { display:flex; align-items:baseline; gap:8px; min-width:0; } .head h2 { margin:0; font-size:15.5px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .cid { flex:none; font:700 10.5px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace; color:#04101e; background:var(--accent); padding:2px 6px; border-radius:4px; }
  .card-links { display:flex; flex-wrap:wrap; gap:7px; }
  .link-btn { text-decoration:none; font-size:12px; padding:6px 10px; border-radius:7px; border:1px solid var(--line); color:var(--text); background:rgba(255,255,255,.03); }
  .link-btn:hover { border-color:var(--accent); color:var(--accent); }
  .link-btn.motion { border-color:rgba(240,163,94,.55); color:#ffe1c4; background:linear-gradient(135deg, rgba(240,163,94,.2), rgba(167,139,250,.16)); }
  .tags { display:flex; flex-wrap:wrap; gap:5px; }
  .tag { font-size:10.5px; padding:2px 7px; border-radius:999px; border:1px solid var(--line); color:var(--muted); }
  .tag.theme { color:var(--accent); border-color:rgba(79,216,255,.35); } .tag.ok { color:var(--ok); border-color:rgba(52,211,153,.35); } .tag.warn { color:var(--warn); border-color:rgba(251,191,36,.4); } .tag.brush { color:#ffd9b0; border-color:rgba(240,163,94,.5); background:rgba(240,163,94,.12); }
  .warn-box { font-size:11.5px; color:var(--muted); border-top:1px solid var(--line); padding-top:8px; } .warn-box summary { cursor:pointer; } .warn-box ul { margin:6px 0 0; padding-left:16px; }
  .empty { display:none; text-align:center; color:var(--muted); padding:60px 0; } .empty.show { display:block; }
  footer { max-width:1840px; margin:0 auto; padding:14px 26px 40px; color:var(--muted); font-size:12px; display:flex; flex-wrap:wrap; gap:10px; justify-content:space-between; border-top:1px solid var(--line); }
</style>
</head>
<body>
<header class="top">
  <div class="top-inner">
    <div class="brand"><h1>${esc(title)}</h1><p>screen-gen gallery · 离线总览 · 点击卡片打开标准版 / 画笔动画版</p></div>
    <div class="stats">
      <span class="stat"><b>${total}</b> 案例</span>
      <span class="stat ok"><b>${withHtml}/${total}</b> 标准版</span>
      <span class="stat brush"><b>${withMotion}/${total}</b> 画笔动画</span>
      <span class="stat"><b>${total - warned}</b> 零告警</span>
    </div>
  </div>
  <div class="toolbar">
    <input id="search" type="search" placeholder="搜索案例 ID / 标题 / 主题 / 告警…" aria-label="搜索案例">
    <select id="themeFilter" aria-label="主题筛选"><option value="">全部主题</option>${themes.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('')}</select>
    <select id="layoutFilter" aria-label="布局筛选"><option value="">全部布局</option>${layouts.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('')}</select>
    <select id="typeFilter" aria-label="类型筛选"><option value="">全部类型</option>${types.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('')}</select>
    <label><input id="warnOnly" type="checkbox"> 仅看有告警</label>
    <label><input id="hidePreview" type="checkbox"> 隐藏预览（加速）</label>
    <span class="hint"><span id="shownCount">${total}</span> / ${total}</span>
  </div>
</header>
<main>
  <div class="grid" id="grid">${cards}</div>
  <div class="empty" id="empty">没有匹配的案例</div>
</main>
<footer><span>由 <code>screen-gen gallery</code> 生成 · 单文件离线 · 预览为静态首帧（?still=1）</span><span>直接双击打开即可</span></footer>
<script>
(function () {
  var cards = Array.prototype.slice.call(document.querySelectorAll('.card'));
  var search = document.getElementById('search');
  var theme = document.getElementById('themeFilter');
  var layout = document.getElementById('layoutFilter');
  var type = document.getElementById('typeFilter');
  var warnOnly = document.getElementById('warnOnly');
  var hidePreview = document.getElementById('hidePreview');
  var empty = document.getElementById('empty');
  var shownCount = document.getElementById('shownCount');
  function apply() {
    var q = search.value.trim().toLowerCase();
    var shown = 0;
    cards.forEach(function (card) {
      var ok = (!q || card.getAttribute('data-search').indexOf(q) >= 0)
        && (!theme.value || card.getAttribute('data-theme') === theme.value)
        && (!layout.value || card.getAttribute('data-layout') === layout.value)
        && (!type.value || card.getAttribute('data-type') === type.value)
        && (!warnOnly.checked || Number(card.getAttribute('data-warn')) > 0);
      card.classList.toggle('hidden', !ok);
      if (ok) shown += 1;
    });
    empty.classList.toggle('show', shown === 0);
    shownCount.textContent = String(shown);
  }
  [search, theme, layout, type, warnOnly].forEach(function (el) { el.addEventListener('input', apply); el.addEventListener('change', apply); });
  hidePreview.addEventListener('change', function () {
    var hide = hidePreview.checked;
    document.querySelectorAll('.preview iframe').forEach(function (frame) {
      if (hide) { if (frame.getAttribute('src')) frame.setAttribute('data-src', frame.getAttribute('src')); frame.removeAttribute('src'); }
      else if (frame.getAttribute('data-src')) { frame.setAttribute('src', frame.getAttribute('data-src')); frame.removeAttribute('data-src'); }
    });
  });
})();
</script>
</body>
</html>`
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help || !args.root) {
    console.log('用法：screen-gen gallery <案例根目录> [--out <overview.html>] [--title <标题>] [--json]')
    process.exit(args.help ? 0 : 2)
  }
  if (!fs.existsSync(args.root)) {
    console.error(`案例目录不存在：${args.root}`)
    process.exit(2)
  }
  const { absRoot, manifest, cases } = collectCases(args.root)
  const title = args.title || `${path.basename(absRoot)} 案例总览`
  const outFile = path.resolve(args.outFile || path.join(absRoot, 'overview.html'))
  const outDir = path.dirname(outFile)
  if (outDir !== absRoot) {
    for (const item of cases) {
      const fix = rel => toPosix(path.relative(outDir, path.join(absRoot, rel))) || rel
      item.html = fix(item.html)
      item.motion = fix(item.motion)
    }
  }
  const html = renderGalleryHtml({ title, cases })
  fs.writeFileSync(outFile, html, 'utf8')
  const summary = {
    ok: true,
    root: path.relative(process.cwd(), absRoot) || '.',
    out: path.relative(process.cwd(), outFile) || path.basename(outFile),
    title,
    total: cases.length,
    withHtml: cases.filter(c => c.hasHtml).length,
    withMotion: cases.filter(c => c.hasMotion).length,
    warnings: cases.filter(c => c.warningCount > 0).length,
    source: manifest ? 'manifest' : 'scan',
    bytes: Buffer.byteLength(html, 'utf8'),
  }
  if (args.json) console.log(JSON.stringify(summary, null, 2))
  else console.log(`✓ 总览页已生成：${summary.out}（${summary.total} 个案例 · 标准版 ${summary.withHtml} · 动画版 ${summary.withMotion}）`)
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
