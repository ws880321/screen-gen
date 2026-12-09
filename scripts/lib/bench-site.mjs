/**
 * 100 需求验证页生成：把 bench.json + projects/ 渲染成单文件 index.html。
 *
 * 页面不依赖网络；缩略图、产物、评分报告都走相对路径，file:// 可直接打开。
 */

import fs from 'node:fs'
import path from 'node:path'

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function fmtDuration(ms) {
  if (ms === null || ms === undefined || ms === '') return '—'
  if (!Number.isFinite(Number(ms))) return '—'
  const value = Number(ms)
  if (value < 1000) return `${Math.round(value)}ms`
  const seconds = value / 1000
  if (seconds < 60) return `${seconds.toFixed(1)}s`
  const minutes = Math.floor(seconds / 60)
  const rest = Math.round(seconds % 60)
  if (minutes < 60) return `${minutes}m ${rest}s`
  return `${(minutes / 60).toFixed(1)}h`
}

function fmtTokens(value) {
  if (value === null || value === undefined || value === '') return '—'
  if (!Number.isFinite(Number(value))) return '—'
  const n = Number(value)
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}k`
  return String(n)
}

function scoreClass(score) {
  if (!Number.isFinite(Number(score))) return 'none'
  if (Number(score) >= 90) return 'high'
  if (Number(score) >= 70) return 'mid'
  return 'low'
}

function fmtDateTime(iso) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return String(iso)
  return date.toLocaleString('zh-CN', { hour12: false })
}

function decisionLabel(decision) {
  return ({ pass: '可交付', repair: '需修复', block: '阻断' })[decision] || (decision || '未评分')
}

function availability(root, entry) {
  const hit = {}
  for (const [key, rel] of Object.entries(entry.files)) {
    hit[key] = fs.existsSync(path.join(root, rel))
  }
  return hit
}

function trendBars(entries) {
  const scored = entries
    .filter(entry => Number.isFinite(entry.score) && entry.status === 'done')
    .sort((a, b) => String(a.completedAt || '').localeCompare(String(b.completedAt || '')))
  if (!scored.length) return '<p class="trend-empty">完成第一条评分后，这里会出现分数趋势。</p>'
  return `<div class="trend-bars" role="img" aria-label="按完成顺序的评分趋势">`
    + scored.map(entry => {
      const height = Math.max(4, Math.min(100, Number(entry.score)))
      return `<span class="trend-bar" style="--h:${height}%" title="${esc(entry.id)} ${esc(entry.score)} 分 ${esc(entry.title)}">`
        + `<i class="${scoreClass(entry.score)}"></i><b>${esc(Math.round(entry.score))}</b></span>`
    }).join('')
    + `</div><p class="trend-note">按完成时间排序 · 虚线为 70 分可用线</p>`
}

function excerpt(entry) {
  const lines = String(entry.requirementText || '')
    .split('\n')
    .map(line => line.replace(/^#+\s*/, '').trim())
    .filter(Boolean)
  if (!lines.length) return entry.status === 'done' ? '' : '已登记，等待生成与评分。'
  return lines[0] === entry.title ? (lines[1] || '') : lines[0]
}

function runCard(entry, index, files) {
  const pending = entry.status !== 'done'
  const score = Number.isFinite(entry.score) ? entry.score : null
  const thumb = files.thumb
    ? `<img src="${esc(entry.files.thumb)}" alt="${esc(entry.title)} 截图" loading="lazy"/>`
    : `<div class="thumb-empty">${pending ? '待生成' : '无截图'}</div>`
  const links = [
    files.requirement ? `<a href="${esc(entry.files.requirement)}" target="_blank" rel="noopener">原文</a>` : '',
    files.spec ? `<a href="${esc(entry.files.spec)}" target="_blank" rel="noopener">screen.json</a>` : '',
    files.dist ? `<a href="${esc(entry.files.dist)}" target="_blank" rel="noopener">产物</a>` : '',
    files.report ? `<a href="${esc(entry.files.report)}" target="_blank" rel="noopener">评分报告</a>` : '',
    files.gate ? `<a href="${esc(entry.files.gate)}" target="_blank" rel="noopener">gate.json</a>` : '',
  ].filter(Boolean).join('')
  const search = [entry.id, entry.title, entry.industry, ...(entry.tags || [])].join(' ').toLowerCase()
  const tags = (entry.tags || []).filter(tag => tag !== entry.industry).slice(0, 3)
  const badges = [
    entry.sample ? '<em class="tag is-sample">样例</em>' : '',
    entry.industry ? `<em class="tag">${esc(entry.industry)}</em>` : '',
    ...tags.map(tag => `<em class="tag">${esc(tag)}</em>`),
  ].filter(Boolean).join('')
  return `<article class="run${pending ? ' is-pending' : ''}${entry.sample ? ' is-sample' : ''}"`
    + ` data-index="${index}" data-status="${pending ? 'pending' : 'done'}"`
    + ` data-score="${score ?? ''}" data-industry="${esc(entry.industry)}" data-search="${esc(search)}">`
    + `<div class="run-no"><span>${String(index + 1).padStart(3, '0')}</span><small>${esc(entry.id)}</small></div>`
    + `<div class="run-thumb">${thumb}</div>`
    + `<div class="run-main">`
    + `<div class="run-tags">${badges}</div>`
    + `<h3>${esc(entry.title)}</h3>`
    + `<p class="run-sub">${esc(excerpt(entry))}</p>`
    + `<nav class="run-links">${links || '<span class="muted">暂无产物</span>'}</nav>`
    + `</div>`
    + `<div class="run-score ${scoreClass(score)}">`
    + `<b>${score === null ? '—' : esc(score)}</b>`
    + `<small>${score === null ? '未评分' : esc(entry.grade || decisionLabel(entry.decision))}</small>`
    + `</div>`
    + `<dl class="run-meta">`
    + `<div><dt>耗时</dt><dd>${fmtDuration(entry.durationMs)}</dd></div>`
    + `<div><dt>TOKEN</dt><dd>${fmtTokens(entry.tokens)}</dd></div>`
    + `<div><dt>结论</dt><dd>${esc(decisionLabel(entry.decision))}</dd></div>`
    + `</dl>`
    + `</article>`
}

function stat(label, value, sub = '') {
  return `<div class="stat"><span>${esc(label)}</span><b>${value}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`
}

/**
 * @param {{ root: string, bench: object, entries: Array, summary: object }} input
 * @returns {string}
 */
export function renderBenchSite({ root, bench, entries, summary }) {
  const withFiles = entries.map(entry => ({ entry, files: availability(root, entry) }))
  const rows = withFiles.map(({ entry, files }, index) => runCard(entry, index, files)).join('')
  const done = summary.done
  const target = summary.target || 100
  const pct = Math.min(100, Math.round((done / target) * 1000) / 10)
  const data = entries.map(entry => ({
    id: entry.id,
    title: entry.title,
    industry: entry.industry,
    tags: entry.tags,
    status: entry.status,
    score: entry.score,
    grade: entry.grade,
    decision: entry.decision,
    decisionLabel: decisionLabel(entry.decision),
    blockingCodes: entry.blockingCodes,
    reasons: entry.reasons,
    repairInstructions: entry.repairInstructions,
    durationMs: entry.durationMs,
    durationText: fmtDuration(entry.durationMs),
    tokens: entry.tokens,
    tokensText: fmtTokens(entry.tokens),
    tokenDetail: entry.tokenDetail,
    model: entry.model,
    commit: entry.commit,
    renderMs: entry.renderMs,
    requirementText: entry.requirementText,
    files: entry.files,
    available: availability(root, entry),
  }))
  const json = JSON.stringify(data).replace(/</g, '\\u003c')

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>${esc(bench.title || 'Screen-Gen 100 需求验证')}</title>
<style>
:root{
  --ink:#07090c; --ink-2:#0c1016; --panel:#10151d; --panel-2:#141b25;
  --line:rgba(148,178,205,.16); --line-2:rgba(148,178,205,.3);
  --text:#e7eef8; --muted:#8ea2ba; --dim:#5d7089;
  --acid:#c8f56a; --cyan:#66d9ff; --coral:#ff7a6b; --amber:#ffc14d;
  --mono:"SFMono-Regular",ui-monospace,Menlo,Consolas,"Liberation Mono",monospace;
  --sans:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;
  --serif:"Iowan Old Style","Palatino Linotype","Songti SC","Noto Serif CJK SC",serif;
}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;background:
  radial-gradient(70rem 38rem at 82% -10%,rgba(102,217,255,.1),transparent 60%),
  radial-gradient(52rem 30rem at 0% 0%,rgba(200,245,106,.055),transparent 55%),
  linear-gradient(180deg,#07090c,#080c12 22rem,#07090c);
  color:var(--text);font-family:var(--sans);-webkit-font-smoothing:antialiased}
body::before{content:"";position:fixed;inset:0;pointer-events:none;z-index:0;opacity:.35;
  background-image:linear-gradient(rgba(148,178,205,.05) 1px,transparent 1px),
    linear-gradient(90deg,rgba(148,178,205,.05) 1px,transparent 1px);
  background-size:64px 64px;mask-image:radial-gradient(80% 60% at 50% 0%,#000 20%,transparent 100%)}
a{color:inherit}
.wrap{position:relative;z-index:1;max-width:1360px;margin:0 auto;padding:44px 44px 96px}
.mast{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(280px,.6fr);gap:40px;align-items:end;
  padding-bottom:34px;border-bottom:1px solid var(--line)}
.eyebrow{font:600 11px/1 var(--mono);letter-spacing:.24em;color:var(--cyan);text-transform:uppercase;margin:0 0 18px}
h1{font:500 clamp(38px,5.2vw,72px)/1.02 var(--serif);letter-spacing:-.02em;margin:0}
h1 em{font-style:italic;color:var(--acid)}
.lede{max-width:52ch;margin:20px 0 0;color:var(--muted);font-size:15px;line-height:1.75}
.progress-card{padding:22px 24px;border:1px solid var(--line);background:linear-gradient(160deg,rgba(20,27,37,.92),rgba(12,16,22,.6));border-radius:16px}
.progress-top{display:flex;justify-content:space-between;align-items:baseline;font:600 11px/1 var(--mono);letter-spacing:.18em;color:var(--muted)}
.progress-top b{font:500 34px/1 var(--mono);letter-spacing:-.02em;color:var(--text)}
.progress-rail{height:12px;margin:18px 0 12px;border-radius:999px;background:rgba(148,178,205,.12);overflow:hidden;position:relative}
.progress-rail i{position:absolute;inset:0 auto 0 0;width:${pct}%;background:linear-gradient(90deg,var(--cyan),var(--acid));border-radius:999px;box-shadow:0 0 18px rgba(200,245,106,.35)}
.progress-foot{display:flex;justify-content:space-between;color:var(--dim);font:11px/1.4 var(--mono)}
.stats{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:0;margin:30px 0 0;border:1px solid var(--line);border-radius:16px;overflow:hidden;background:rgba(10,14,20,.6)}
.stat{padding:18px 20px;border-left:1px solid var(--line)}
.stat:first-child{border-left:0}
.stat span{display:block;font:600 10px/1 var(--mono);letter-spacing:.16em;color:var(--dim);text-transform:uppercase}
.stat b{display:block;margin-top:10px;font:500 26px/1 var(--mono);letter-spacing:-.02em}
.stat small{display:block;margin-top:6px;color:var(--muted);font-size:11px}
.trend{margin-top:26px;border:1px solid var(--line);border-radius:16px;padding:18px 22px;background:rgba(10,14,20,.5)}
.trend-head{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px}
.trend-head span{font:600 10px/1 var(--mono);letter-spacing:.16em;color:var(--dim);text-transform:uppercase}
.trend-head b{font:500 13px/1.4 var(--sans);color:var(--muted)}
.trend-bars{display:flex;align-items:flex-end;gap:5px;height:84px;padding-top:8px;
  background:repeating-linear-gradient(to top,transparent 0 calc(100% - 1px),rgba(148,178,205,.12) calc(100% - 1px))}
.trend-bar{position:relative;flex:1;min-width:4px;max-width:34px;height:100%;display:flex;align-items:flex-end}
.trend-bar i{display:block;width:100%;height:var(--h);border-radius:3px 3px 0 0;background:var(--cyan);opacity:.8}
.trend-bar i.high{background:var(--acid)} .trend-bar i.low{background:var(--coral)}
.trend-bar b{position:absolute;top:-18px;left:50%;transform:translateX(-50%);font:10px/1 var(--mono);color:var(--muted)}
.trend-empty,.trend-note{margin:0;color:var(--dim);font:11px/1.5 var(--mono)}
.trend-note{margin-top:8px}
.controls{position:sticky;top:0;z-index:8;display:flex;flex-wrap:wrap;align-items:center;gap:10px;
  margin:32px 0 16px;padding:12px 0;background:linear-gradient(180deg,rgba(7,9,12,.96),rgba(7,9,12,.82) 80%,transparent)}
.controls input,.controls select{appearance:none;border:1px solid var(--line);background:var(--panel);color:var(--text);
  border-radius:9px;padding:9px 12px;font:12px/1.2 var(--sans);outline:none;min-width:0}
.controls input{flex:1 1 260px}
.controls input:focus,.controls select:focus{border-color:var(--cyan)}
.chip{border:1px solid var(--line);background:transparent;color:var(--muted);border-radius:999px;
  padding:8px 13px;font:11px/1 var(--mono);letter-spacing:.05em;cursor:pointer}
.chip:hover{border-color:var(--line-2);color:var(--text)}
.chip.is-active{background:var(--acid);border-color:var(--acid);color:#101400;font-weight:700}
.controls .spacer{flex:1}
.controls .count{font:11px/1 var(--mono);color:var(--dim)}
.runs{display:flex;flex-direction:column;gap:10px}
.run{display:grid;grid-template-columns:78px 196px minmax(0,1fr) 108px 168px;gap:18px;align-items:center;
  padding:14px;border:1px solid var(--line);border-radius:14px;background:linear-gradient(120deg,rgba(16,21,29,.8),rgba(10,14,20,.55));
  transition:border-color .18s ease,transform .18s ease,background .18s ease;cursor:pointer}
.run:hover{border-color:var(--line-2);transform:translateY(-1px)}
.run.is-pending{opacity:.72}
.run.is-pending:hover{opacity:1}
.run.is-sample{background:linear-gradient(120deg,rgba(255,193,77,.05),rgba(10,14,20,.55))}
.run-no{font:500 22px/1 var(--mono);color:var(--dim);display:flex;flex-direction:column;gap:6px}
.run-no small{font:10px/1 var(--mono);letter-spacing:.12em;color:var(--dim)}
.run-thumb{aspect-ratio:16/9;border-radius:9px;overflow:hidden;background:var(--ink-2);border:1px solid var(--line);position:relative}
.run-thumb img{width:100%;height:100%;object-fit:cover;display:block}
.thumb-empty{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--dim);font:10px/1 var(--mono);letter-spacing:.12em;background:repeating-linear-gradient(135deg,rgba(148,178,205,.05) 0 8px,transparent 8px 16px)}
.run-main{min-width:0}
.run-tags{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}
.tag{font:10px/1.6 var(--mono);letter-spacing:.08em;color:var(--muted);border:1px solid var(--line);border-radius:999px;padding:0 8px;font-style:normal}
.tag.is-sample{color:var(--amber);border-color:rgba(255,193,77,.4)}
.run h3{margin:0;font:600 17px/1.35 var(--sans);letter-spacing:.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.run-sub{margin:5px 0 0;color:var(--muted);font-size:12px;line-height:1.6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.run-links{display:flex;flex-wrap:wrap;gap:10px;margin-top:10px;font:11px/1 var(--mono)}
.run-links a{color:var(--cyan);text-decoration:none;border-bottom:1px solid transparent}
.run-links a:hover{border-bottom-color:var(--cyan)}
.muted{color:var(--dim)}
.run-score{text-align:right;border-left:1px solid var(--line);padding-left:16px}
.run-score b{display:block;font:500 34px/1 var(--mono);letter-spacing:-.03em}
.run-score.high b{color:var(--acid)} .run-score.mid b{color:var(--amber)} .run-score.low b{color:var(--coral)}
.run-score.none b{color:var(--dim)}
.run-score small{display:block;margin-top:7px;color:var(--muted);font-size:11px}
.run-meta{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;border-left:1px solid var(--line);padding-left:16px;margin:0}
.run-meta div{display:flex;flex-direction:column;gap:5px}
.run-meta dt{font:9px/1 var(--mono);letter-spacing:.14em;color:var(--dim)}
.run-meta dd{margin:0;font:12px/1.2 var(--mono);color:var(--text)}
.empty-queue{margin-top:26px;padding:22px;border:1px dashed var(--line-2);border-radius:14px;color:var(--muted);font-size:13px;line-height:1.8}
.empty-queue code{font-family:var(--mono);color:var(--acid);font-size:12px}
.foot{margin-top:44px;padding-top:20px;border-top:1px solid var(--line);display:flex;flex-wrap:wrap;gap:16px 30px;justify-content:space-between;color:var(--dim);font:11px/1.6 var(--mono)}
.foot b{color:var(--muted);font-weight:500}
.drawer{position:fixed;top:0;right:0;bottom:0;width:min(560px,94vw);z-index:30;background:linear-gradient(180deg,#0d1219,#080b10);
  border-left:1px solid var(--line-2);box-shadow:-30px 0 80px rgba(0,0,0,.55);transform:translateX(102%);transition:transform .28s cubic-bezier(.2,.8,.2,1);
  overflow:auto;padding:26px 28px 40px;overscroll-behavior:contain}
.drawer.is-open{transform:none}
.scrim{position:fixed;inset:0;z-index:29;background:rgba(2,4,8,.66);backdrop-filter:blur(3px);opacity:0;pointer-events:none;transition:opacity .2s ease}
.scrim.is-open{opacity:1;pointer-events:auto}
.drawer-head{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;padding-bottom:16px;border-bottom:1px solid var(--line)}
.drawer-head h2{margin:6px 0 0;font:600 22px/1.3 var(--sans)}
.drawer-head .eyebrow{margin-bottom:4px}
.drawer-close{border:1px solid var(--line);background:var(--panel);color:var(--muted);border-radius:8px;width:34px;height:34px;cursor:pointer;font-size:16px;line-height:1}
.drawer-close:hover{color:var(--text);border-color:var(--line-2)}
.drawer-score{display:flex;align-items:baseline;gap:14px;margin:20px 0 6px}
.drawer-score b{font:500 56px/1 var(--mono);letter-spacing:-.04em}
.drawer-score.high b{color:var(--acid)} .drawer-score.mid b{color:var(--amber)} .drawer-score.low b{color:var(--coral)} .drawer-score.none b{color:var(--dim)}
.drawer-score span{color:var(--muted);font-size:12px}
.drawer-meta{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:18px 0 0}
.drawer-meta div{border:1px solid var(--line);border-radius:10px;padding:10px 12px;background:rgba(20,27,37,.45)}
.drawer-meta dt{font:9px/1 var(--mono);letter-spacing:.12em;color:var(--dim)}
.drawer-meta dd{margin:7px 0 0;font:12px/1.3 var(--mono)}
.drawer h4{margin:26px 0 10px;font:600 10px/1 var(--mono);letter-spacing:.18em;color:var(--cyan);text-transform:uppercase}
.drawer pre{white-space:pre-wrap;word-break:break-word;margin:0;padding:14px;border:1px solid var(--line);border-radius:10px;background:rgba(7,10,14,.8);
  color:var(--muted);font:11px/1.65 var(--mono);max-height:260px;overflow:auto}
.drawer ol,.drawer ul{margin:0;padding-left:18px;color:var(--muted);font-size:12px;line-height:1.7}
.drawer li{margin-bottom:6px}
.drawer-links{display:flex;flex-wrap:wrap;gap:8px;margin-top:26px;padding-top:18px;border-top:1px solid var(--line)}
.drawer-links a{display:inline-block;padding:8px 12px;border:1px solid var(--line);border-radius:8px;color:var(--cyan);
  font:11px/1 var(--mono);text-decoration:none}
.drawer-links a:hover{border-color:var(--cyan)}
.block-code{display:inline-block;margin:0 6px 6px 0;padding:3px 8px;border-radius:6px;background:rgba(255,122,107,.12);color:var(--coral);font:10px/1.4 var(--mono)}
@media(max-width:1080px){
  .mast{grid-template-columns:1fr}
  .stats{grid-template-columns:repeat(3,1fr)}
  .stat:nth-child(4){border-left:0}
  .run{grid-template-columns:60px 150px minmax(0,1fr) 92px}
  .run-meta{display:none}
}
@media(max-width:760px){
  .wrap{padding:28px 18px 70px}
  .stats{grid-template-columns:repeat(2,1fr)}
  .stat:nth-child(odd){border-left:0}
  .run{grid-template-columns:44px minmax(0,1fr) 82px;gap:12px;padding:12px}
  .run-thumb{display:none}
  .run h3{white-space:normal}
  .run-sub{display:none}
  .run-no{font-size:15px}
  .run-score b{font-size:26px}
}
</style>
</head>
<body>
<div class="wrap">
  <header class="mast">
    <div>
      <p class="eyebrow">Screen-Gen / Benchmark Lab</p>
      <h1>100 个需求，<br/><em>从原文到成片。</em></h1>
      <p class="lede">每条记录保留原始需求、生成产物、评分、耗时与 token。统一页面用来观察 skill 的稳定性、退化点和优化收益。</p>
    </div>
    <div class="progress-card">
      <div class="progress-top"><span>COMPLETION</span><b>${done}<small style="font:11px/1 var(--mono);color:var(--dim)"> / ${target}</small></b></div>
      <div class="progress-rail"><i></i></div>
      <div class="progress-foot"><span>${summary.registered} 条已登记</span><span>${summary.pending} 条待完成</span></div>
    </div>
  </header>

  <section class="stats" aria-label="汇总指标">
    ${stat('平均分', summary.avgScore ?? '—', summary.scored ? `${summary.scored} 条已评分` : '等待评分')}
    ${stat('可用率', summary.passRate == null ? '—' : `${summary.passRate}%`, 'decision=pass')}
    ${stat('平均耗时', fmtDuration(summary.avgDurationMs), summary.avgDurationMs ? '模型 + 渲染' : '等待记录')}
    ${stat('平均 TOKEN', fmtTokens(summary.avgTokens), summary.avgTokens ? '输入 + 缓存 + 输出' : '等待记录')}
    ${stat('总 TOKEN', fmtTokens(summary.totalTokens), `${summary.done} 条完成`)}
    ${stat('阻断', summary.blocking, 'blockingCodes')}
  </section>

  <section class="trend" aria-label="评分趋势">
    <div class="trend-head"><span>Score trend</span><b>${summary.done} / ${target} 已完成</b></div>
    ${trendBars(entries)}
  </section>

  <section class="controls" aria-label="筛选">
    <input id="q" type="search" placeholder="搜索需求 ID / 标题 / 行业 / 标签…" autocomplete="off"/>
    <button class="chip is-active" data-filter="all" type="button">全部</button>
    <button class="chip" data-filter="done" type="button">已完成</button>
    <button class="chip" data-filter="pending" type="button">待完成</button>
    <button class="chip" data-filter="high" type="button">90+</button>
    <button class="chip" data-filter="block" type="button">阻断</button>
    <select id="industry" aria-label="行业筛选"><option value="">全部行业</option></select>
    <span class="spacer"></span>
    <span class="count" id="count">${entries.length} 条</span>
  </section>

  <main class="runs" id="runs">
    ${rows || '<div class="empty-queue">还没有登记需求。先运行 <code>node scripts/bench.mjs add --id R001 --title "…" --requirement requirement.md</code>。</div>'}
  </main>

  ${entries.length >= target ? '' : `<div class="empty-queue">目标 ${target} 条，当前已登记 ${summary.registered} 条。剩余 ${Math.max(0, target - summary.registered)} 条可以用 <code>bench add</code> 继续登记；生成完成后用 <code>bench finish</code> 入账。</div>`}

  <footer class="foot">
    <span><b>工作流</b> bench add → bench start → screen-gen 生成 → bench finish → bench score → bench build</span>
    <span><b>生成时间</b> ${esc(fmtDateTime(new Date().toISOString()))}</span>
  </footer>
</div>

<div class="scrim" id="scrim"></div>
<aside class="drawer" id="drawer" aria-hidden="true" aria-label="需求详情"></aside>
<script type="application/json" id="bench-data">${json}</script>
<script>
(function(){
  var data = JSON.parse(document.getElementById('bench-data').textContent || '[]');
  var runs = Array.prototype.slice.call(document.querySelectorAll('.run'));
  var q = document.getElementById('q');
  var industry = document.getElementById('industry');
  var count = document.getElementById('count');
  var chips = Array.prototype.slice.call(document.querySelectorAll('[data-filter]'));
  var filter = 'all';
  var industries = [];
  data.forEach(function(item){ if (item.industry && industries.indexOf(item.industry) < 0) industries.push(item.industry); });
  industries.sort().forEach(function(name){
    var option = document.createElement('option'); option.value = name; option.textContent = name; industry.appendChild(option);
  });
  function apply(){
    var term = (q.value || '').trim().toLowerCase();
    var show = 0;
    runs.forEach(function(row){
      var index = Number(row.getAttribute('data-index'));
      var item = data[index] || {};
      var ok = true;
      if (filter === 'done') ok = row.getAttribute('data-status') === 'done';
      else if (filter === 'pending') ok = row.getAttribute('data-status') === 'pending';
      else if (filter === 'high') ok = Number(row.getAttribute('data-score')) >= 90;
      else if (filter === 'block') ok = (item.blockingCodes || []).length > 0;
      if (ok && industry.value) ok = item.industry === industry.value;
      if (ok && term) ok = String(row.getAttribute('data-search') || '').indexOf(term) >= 0;
      row.hidden = !ok;
      if (ok) show += 1;
    });
    count.textContent = show + ' / ' + runs.length + ' 条';
  }
  chips.forEach(function(chip){
    chip.addEventListener('click', function(){
      chips.forEach(function(other){ other.classList.remove('is-active'); });
      chip.classList.add('is-active');
      filter = chip.getAttribute('data-filter');
      apply();
    });
  });
  q.addEventListener('input', apply);
  industry.addEventListener('change', apply);
  apply();

  var drawer = document.getElementById('drawer');
  var scrim = document.getElementById('scrim');
  function close(){
    drawer.classList.remove('is-open'); drawer.setAttribute('aria-hidden','true'); scrim.classList.remove('is-open');
    try { if (location.hash) history.replaceState(null, '', location.pathname + location.search); } catch (err) { /* ignore */ }
  }
  function open(index){
    var item = data[index]; if (!item) return;
    var scoreClass = !Number.isFinite(item.score) ? 'none' : item.score >= 90 ? 'high' : item.score >= 70 ? 'mid' : 'low';
    var tokenDetail = item.tokenDetail || {};
    var meta = [
      ['耗时', item.durationText],
      ['TOKEN', item.tokensText],
      ['结论', item.decisionLabel],
      ['模型', item.model || '—'],
      ['提交', item.commit || '—'],
      ['渲染', item.renderMs != null ? item.renderMs + 'ms' : '—']
    ].map(function(pair){ return '<div><dt>' + pair[0] + '</dt><dd>' + escapeHtml(pair[1]) + '</dd></div>'; }).join('');
    var tokenLine = tokenDetail.total
      ? '<p class="trend-note">输入 ' + tokenDetail.input + ' · 缓存读 ' + tokenDetail.cacheRead + ' · 缓存写 ' + tokenDetail.cacheCreate + ' · 输出 ' + tokenDetail.output + ' · ' + (tokenDetail.turns || 0) + ' 轮</p>'
      : '';
    var reasons = (item.reasons || []).length ? '<h4>评分理由</h4><ul>' + item.reasons.map(function(line){ return '<li>' + escapeHtml(line) + '</li>'; }).join('') + '</ul>' : '';
    var blocking = (item.blockingCodes || []).length ? '<h4>阻断码</h4>' + item.blockingCodes.map(function(code){ return '<span class="block-code">' + escapeHtml(code) + '</span>'; }).join('') : '';
    var repairs = (item.repairInstructions || []).length ? '<h4>修复建议</h4><ol>' + item.repairInstructions.map(function(line){ return '<li><b>' + escapeHtml(line.code || '') + '</b> ' + escapeHtml(line.action || '') + '</li>'; }).join('') + '</ol>' : '';
    var links = [
      ['原文', 'requirement'], ['screen.json','spec'], ['产物','dist'], ['截图','screenshot'], ['评分报告','report'], ['gate.json','gate']
    ].filter(function(pair){ return item.available && item.available[pair[1]]; }).map(function(pair){
      return '<a href="' + escapeAttr(item.files[pair[1]]) + '" target="_blank" rel="noopener">' + pair[0] + '</a>';
    }).join('');
    drawer.innerHTML = '<div class="drawer-head"><div><p class="eyebrow">' + escapeHtml(item.id) + '</p><h2>' + escapeHtml(item.title) + '</h2></div>'
      + '<button class="drawer-close" type="button" aria-label="关闭">✕</button></div>'
      + '<div class="drawer-score ' + scoreClass + '"><b>' + (item.score == null ? '—' : escapeHtml(item.score)) + '</b><span>' + escapeHtml(item.grade || item.decisionLabel) + '</span></div>'
      + tokenLine
      + '<div class="drawer-meta">' + meta + '</div>'
      + blocking + reasons + repairs
      + '<h4>需求原文</h4><pre>' + escapeHtml(item.requirementText || '（未登记原文）') + '</pre>'
      + '<div class="drawer-links">' + (links || '<span class="muted">暂无产物</span>') + '</div>';
    drawer.classList.add('is-open'); drawer.setAttribute('aria-hidden','false'); scrim.classList.add('is-open');
    drawer.querySelector('.drawer-close').addEventListener('click', close);
    try { history.replaceState(null, '', '#' + encodeURIComponent(item.id)); } catch (err) { /* file:// 限制 */ }
  }
  function escapeHtml(value){
    return String(value == null ? '' : value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
  function escapeAttr(value){ return escapeHtml(value); }
  runs.forEach(function(row){
    row.addEventListener('click', function(event){
      if (event.target.closest('a')) return;
      open(Number(row.getAttribute('data-index')));
    });
  });
  scrim.addEventListener('click', close);
  document.addEventListener('keydown', function(event){ if (event.key === 'Escape') close(); });
  function openById(id){
    for (var i = 0; i < data.length; i += 1) {
      if (String(data[i].id).toLowerCase() === String(id).toLowerCase()) { open(i); return; }
    }
  }
  if (location.hash.length > 1) {
    try { openById(decodeURIComponent(location.hash.slice(1))); } catch (err) { /* ignore */ }
  }
  window.addEventListener('hashchange', function(){
    var id = location.hash.slice(1);
    if (!id) close();
    else { try { openById(decodeURIComponent(id)); } catch (err) { /* ignore */ } }
  });
})();
</script>
</body>
</html>
`
}
