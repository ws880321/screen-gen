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
  const search = [entry.id, entry.title, entry.industry, ...(entry.tags || [])].join(' ').toLowerCase()
  const tags = (entry.tags || []).filter(tag => tag !== entry.industry).slice(0, 3)
  const badges = [
    entry.sample ? '<em class="tag is-sample">样例</em>' : '',
    entry.industry ? `<em class="tag">${esc(entry.industry)}</em>` : '',
    ...tags.map(tag => `<em class="tag">${esc(tag)}</em>`),
  ].filter(Boolean).join('')
  return `<article class="run${pending ? ' is-pending' : ''}${entry.sample ? ' is-sample' : ''}"`
    + ` data-index="${index}" data-status="${pending ? 'pending' : 'done'}"`
    + ` data-score="${score ?? ''}" data-industry="${esc(entry.industry)}" data-search="${esc(search)}"`
    + ` tabindex="0" role="button" aria-label="打开 ${esc(entry.id)} ${esc(entry.title)} 详情">`
    + `<div class="run-no"><span>${String(index + 1).padStart(3, '0')}</span><small>${esc(entry.id)}</small></div>`
    + `<div class="run-thumb">${thumb}</div>`
    + `<div class="run-main">`
    + `<div class="run-tags">${badges}</div>`
    + `<h3>${esc(entry.title)}</h3>`
    + `<p class="run-sub">${esc(excerpt(entry))}</p>`
    + `</div>`
    + `<div class="run-score ${scoreClass(score)}">`
    + `<b>${score === null ? '—' : esc(score)}</b>`
    + `<small>${score === null ? (pending ? '待完成' : '未评分') : esc(entry.grade || decisionLabel(entry.decision))}</small>`
    + `</div>`
    + `<span class="run-open">打开详情 →</span>`
    + `</article>`
}

function stat(label, value, sub = '') {
  return `<div class="stat"><span>${esc(label)}</span><b>${value}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`
}

/**
 * @param {{ root: string, bench: object, entries: Array, summary: object }} input
 * @returns {string}
 */
export function renderBenchSite({ root, bench, entries, summary, patterns = [] }) {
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
    patterns: entry.patterns || [],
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
    specText: entry.specText,
    reportText: entry.reportText,
    gateText: entry.gateText,
    metaText: entry.metaText,
    files: entry.files,
    available: availability(root, entry),
    artifacts: entry.artifacts || {},
    skill: entry.skill || null,
    sealedAt: entry.sealedAt || null,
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
.patterns{margin-top:26px;border:1px solid var(--line);border-radius:16px;padding:18px 22px;background:rgba(10,14,20,.5)}
.pattern-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px}
.pattern-card{border:1px solid var(--line);border-radius:10px;padding:10px 12px;background:rgba(20,27,37,.42)}
.pattern-card>b{font:600 16px/1 var(--mono);color:var(--cyan)}
.pattern-count{display:inline-block;margin-left:8px;color:var(--dim);font:10px/1 var(--mono)}
.pattern-card dl{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:10px 0 0}
.pattern-card dt{font:9px/1 var(--mono);letter-spacing:.08em;color:var(--dim)}
.pattern-card dd{margin:4px 0 0;font:12px/1 var(--mono)}
.tag.is-pattern{color:var(--cyan);border-color:color-mix(in srgb,var(--cyan) 40%,transparent)}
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
.run{position:relative;display:grid;grid-template-columns:78px 196px minmax(0,1fr) 108px;gap:18px;align-items:center;
  padding:14px 18px 14px 14px;border:1px solid var(--line);border-radius:14px;background:linear-gradient(120deg,rgba(16,21,29,.8),rgba(10,14,20,.55));
  transition:border-color .18s ease,transform .18s ease,background .18s ease;cursor:pointer}
.run:hover,.run:focus-visible{border-color:var(--line-2);transform:translateY(-1px);outline:none}
.run:focus-visible{box-shadow:0 0 0 2px var(--cyan)}
.run.is-pending{opacity:.72}
.run.is-pending:hover{opacity:1}
.run.is-sample{background:linear-gradient(120deg,rgba(255,193,77,.05),rgba(10,14,20,.55))}
.run-no{font:500 22px/1 var(--mono);color:var(--dim);display:flex;flex-direction:column;gap:6px}
.run-no small{font:10px/1 var(--mono);letter-spacing:.12em;color:var(--dim)}
.run-thumb{aspect-ratio:16/9;border-radius:9px;overflow:hidden;background:var(--ink-2);border:1px solid var(--line);position:relative}
.run-thumb img{width:100%;height:100%;object-fit:cover;display:block}
.thumb-empty{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--dim);font:10px/1 var(--mono);letter-spacing:.12em;background:repeating-linear-gradient(135deg,rgba(148,178,205,.05) 0 8px,transparent 8px 16px)}
.run-main{min-width:0;padding-right:70px}
.run-tags{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}
.tag{font:10px/1.6 var(--mono);letter-spacing:.08em;color:var(--muted);border:1px solid var(--line);border-radius:999px;padding:0 8px;font-style:normal}
.tag.is-sample{color:var(--amber);border-color:rgba(255,193,77,.4)}
.run h3{margin:0;font:600 17px/1.35 var(--sans);letter-spacing:.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.run-sub{margin:5px 0 0;color:var(--muted);font-size:12px;line-height:1.6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.run-score{text-align:right;border-left:1px solid var(--line);padding-left:16px}
.run-score b{display:block;font:500 34px/1 var(--mono);letter-spacing:-.03em}
.run-score.high b{color:var(--acid)} .run-score.mid b{color:var(--amber)} .run-score.low b{color:var(--coral)}
.run-score.none b{color:var(--dim)}
.run-score small{display:block;margin-top:7px;color:var(--muted);font-size:11px}
.run-open{position:absolute;right:16px;bottom:10px;font:10px/1 var(--mono);letter-spacing:.08em;color:var(--dim);opacity:0;transform:translateX(-4px);transition:opacity .18s ease,transform .18s ease}
.run:hover .run-open,.run:focus-visible .run-open{opacity:1;transform:none;color:var(--cyan)}
.empty-queue{margin-top:26px;padding:22px;border:1px dashed var(--line-2);border-radius:14px;color:var(--muted);font-size:13px;line-height:1.8}
.empty-queue code{font-family:var(--mono);color:var(--acid);font-size:12px}
.foot{margin-top:44px;padding-top:20px;border-top:1px solid var(--line);display:flex;flex-wrap:wrap;gap:16px 30px;justify-content:space-between;color:var(--dim);font:11px/1.6 var(--mono)}
.foot b{color:var(--muted);font-weight:500}
.muted{color:var(--dim)}

/* 全屏详情弹窗：所有原始材料、成片、评分、文件都在弹窗内切换 */
.modal{position:fixed;inset:0;z-index:40;display:flex;align-items:center;justify-content:center;padding:24px;
  background:rgba(2,4,8,.74);backdrop-filter:blur(7px);opacity:0;pointer-events:none;transition:opacity .22s ease}
.modal.is-open{opacity:1;pointer-events:auto}
.modal-shell{width:min(1500px,97vw);height:min(930px,95vh);display:flex;flex-direction:column;min-height:0;
  background:linear-gradient(180deg,#0e141c,#080b10);border:1px solid var(--line-2);border-radius:18px;
  box-shadow:0 40px 120px rgba(0,0,0,.6);overflow:hidden;transform:translateY(12px) scale(.99);
  transition:transform .24s cubic-bezier(.2,.8,.2,1)}
.modal.is-open .modal-shell{transform:none}
.modal-head{display:flex;justify-content:space-between;align-items:flex-start;gap:24px;padding:20px 24px 16px;border-bottom:1px solid var(--line)}
.modal-head h2{margin:4px 0 0;font:600 24px/1.3 var(--sans);letter-spacing:.01em}
.modal-head .eyebrow{margin:0 0 2px}
.modal-tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:9px}
.modal-score{text-align:right;flex:0 0 auto}
.modal-score b{display:block;font:500 46px/1 var(--mono);letter-spacing:-.04em}
.modal-score.high b{color:var(--acid)} .modal-score.mid b{color:var(--amber)} .modal-score.low b{color:var(--coral)} .modal-score.none b{color:var(--dim)}
.modal-score small{display:block;margin-top:6px;color:var(--muted);font-size:11px}
.modal-close{border:1px solid var(--line);background:var(--panel);color:var(--muted);border-radius:9px;width:36px;height:36px;cursor:pointer;font-size:15px;line-height:1;flex:0 0 auto}
.modal-close:hover{color:var(--text);border-color:var(--line-2)}
.modal-meta{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px;padding:14px 24px;border-bottom:1px solid var(--line)}
.modal-meta div{border:1px solid var(--line);border-radius:9px;padding:8px 10px;background:rgba(20,27,37,.42);min-width:0}
.modal-meta dt{font:9px/1 var(--mono);letter-spacing:.12em;color:var(--dim)}
.modal-meta dd{margin:6px 0 0;font:11px/1.3 var(--mono);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tabs{display:flex;gap:4px;padding:0 24px;border-bottom:1px solid var(--line);flex:0 0 auto}
.tab-btn{border:0;background:none;color:var(--muted);font:11px/1 var(--mono);letter-spacing:.08em;padding:13px 14px 12px;cursor:pointer;border-bottom:2px solid transparent}
.tab-btn:hover{color:var(--text)}
.tab-btn.is-active{color:var(--acid);border-bottom-color:var(--acid)}
.panels{flex:1;min-height:0;overflow:auto;padding:20px 24px 28px}
.panel[hidden]{display:none}
.panel-head{display:flex;justify-content:space-between;align-items:baseline;gap:16px;margin:0 0 10px}
.panel-head h4{margin:0;font:600 10px/1 var(--mono);letter-spacing:.18em;color:var(--cyan);text-transform:uppercase}
.panel-head span{color:var(--dim);font:10px/1 var(--mono)}
.panel pre{white-space:pre-wrap;word-break:break-word;margin:0;padding:16px;border:1px solid var(--line);border-radius:11px;
  background:rgba(6,9,13,.86);color:var(--muted);font:11px/1.7 var(--mono);max-height:100%;overflow:auto}
.stage-tools{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin:0 0 10px}
.seg-view{display:inline-flex;border:1px solid var(--line);border-radius:8px;overflow:hidden}
.seg-view button{border:0;background:none;color:var(--muted);padding:7px 12px;cursor:pointer;font:10px/1 var(--mono);letter-spacing:.08em}
.seg-view button:hover{color:var(--text)}
.seg-view button.is-active{background:var(--acid);color:#101400;font-weight:700}
#m-stage-hint{color:var(--dim);font:10px/1.5 var(--mono)}
.stage-wrap{position:relative;width:100%;height:calc(min(930px,95vh) - 370px);min-height:300px;margin:0 auto;background:#03060a;
  border:1px solid var(--line);border-radius:12px;overflow:hidden}
.stage-shot{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#03060a}
.stage-wrap iframe{position:absolute;top:0;left:0;width:1920px;height:1080px;border:0;transform-origin:0 0;background:#04070c}
.stage-fallback[hidden]{display:none}
.stage-fallback{display:flex;align-items:center;justify-content:center;height:100%;color:var(--dim);font:11px/1.6 var(--mono)}
.stage-fallback img{width:100%;height:100%;object-fit:contain}
.stage-note{margin:10px 0 0;color:var(--dim);font:10px/1.6 var(--mono)}
.score-hero{display:flex;align-items:flex-end;gap:18px;margin-bottom:18px}
.score-hero b{font:500 64px/1 var(--mono);letter-spacing:-.05em}
.score-hero.high b{color:var(--acid)} .score-hero.mid b{color:var(--amber)} .score-hero.low b{color:var(--coral)} .score-hero.none b{color:var(--dim)}
.score-hero div{display:flex;flex-direction:column;gap:6px;color:var(--muted);font-size:12px}
.score-hero .score-grade{color:var(--text);font-size:15px;font-weight:600}
.block-codes{margin:0 0 16px}
.block-code{display:inline-block;margin:0 6px 6px 0;padding:4px 9px;border-radius:6px;background:rgba(255,122,107,.12);color:var(--coral);font:10px/1.4 var(--mono)}
.score-section{margin:0 0 20px}
.score-section h5{margin:0 0 8px;font:600 10px/1 var(--mono);letter-spacing:.16em;color:var(--cyan);text-transform:uppercase}
.score-section ul,.score-section ol{margin:0;padding-left:18px;color:var(--muted);font-size:12px;line-height:1.75}
.score-section li{margin-bottom:6px}
.token-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:12px 0 3px}
.token-grid div{border:1px solid var(--line);border-radius:8px;padding:8px 10px;background:rgba(20,27,37,.4)}
.token-grid dt{font:9px/1 var(--mono);letter-spacing:.1em;color:var(--dim)}
.token-grid dd{margin:6px 0 0;font:12px/1 var(--mono);color:var(--text)}
.files-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:14px}
.file-card{border:1px solid var(--line);border-radius:10px;padding:12px;background:rgba(20,27,37,.4);cursor:pointer;text-align:left}
.file-card:hover,.file-card.is-active{border-color:var(--cyan)}
.file-card b{display:block;font:11px/1.3 var(--mono);color:var(--text)}
.file-card small{display:block;margin-top:5px;color:var(--dim);font:10px/1.4 var(--mono);word-break:break-all}
.file-card .file-hash{margin-top:6px;color:var(--dim);font-size:9px;letter-spacing:.04em}
.file-card.is-disabled{opacity:.4;cursor:not-allowed}
.file-preview{margin-top:2px}
.file-preview .empty{color:var(--dim);font:11px/1.7 var(--mono);padding:14px;border:1px dashed var(--line);border-radius:10px}
.shot-preview{width:100%;border:1px solid var(--line);border-radius:10px;display:block}
@media(max-width:1180px){
  .modal-meta{grid-template-columns:repeat(3,minmax(0,1fr))}
  .files-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media(max-width:1080px){
  .mast{grid-template-columns:1fr}
  .stats{grid-template-columns:repeat(3,1fr)}
  .stat:nth-child(4){border-left:0}
  .run{grid-template-columns:60px 150px minmax(0,1fr) 92px}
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
  .modal{padding:0}
  .modal-shell{width:100vw;height:100vh;border-radius:0}
  .modal-head{padding:16px}
  .modal-meta{grid-template-columns:repeat(2,minmax(0,1fr));padding:12px 16px}
  .tabs,.panels{padding-left:16px;padding-right:16px}
  .modal-score b{font-size:34px}
  .token-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
  .files-grid{grid-template-columns:1fr}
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

  <section class="patterns" aria-label="模式效果">
    <div class="trend-head"><span>Pattern effect</span><b>同一模式的平均分 / 耗时 / token</b></div>
    <div class="pattern-grid">
      ${patterns.map(item => `<div class="pattern-card" data-pattern="${esc(item.pattern)}">
        <b>${esc(item.pattern)}</b>
        <span class="pattern-count">${item.count} 条</span>
        <dl><div><dt>平均分</dt><dd>${item.avgScore ?? '—'}</dd></div><div><dt>耗时</dt><dd>${fmtDuration(item.avgDurationMs)}</dd></div><div><dt>TOKEN</dt><dd>${fmtTokens(item.avgTokens)}</dd></div></dl>
      </div>`).join('') || '<p class="trend-empty">先给记录打模式标签，这里会出现模式效果。</p>'}
    </div>
  </section>

  <section class="controls" aria-label="筛选">
    <input id="q" type="search" placeholder="搜索需求 ID / 标题 / 行业 / 标签…" autocomplete="off"/>
    <button class="chip is-active" data-filter="all" type="button">全部</button>
    <button class="chip" data-filter="done" type="button">已完成</button>
    <button class="chip" data-filter="pending" type="button">待完成</button>
    <button class="chip" data-filter="high" type="button">90+</button>
    <button class="chip" data-filter="block" type="button">阻断</button>
    <select id="industry" aria-label="行业筛选"><option value="">全部行业</option></select>
    <select id="pattern" aria-label="模式筛选"><option value="">全部模式</option></select>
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

<div class="modal" id="modal" aria-hidden="true">
  <div class="modal-shell" role="dialog" aria-modal="true" aria-labelledby="m-title">
    <header class="modal-head">
      <div>
        <p class="eyebrow" id="m-id"></p>
        <h2 id="m-title"></h2>
        <div class="modal-tags" id="m-tags"></div>
      </div>
      <div class="modal-score" id="m-score"></div>
      <button class="modal-close" id="m-close" type="button" aria-label="关闭">✕</button>
    </header>
    <div class="modal-meta" id="m-meta"></div>
    <nav class="tabs" role="tablist" aria-label="详情页签">
      <button class="tab-btn is-active" type="button" data-tab="brief" role="tab">需求原文</button>
      <button class="tab-btn" type="button" data-tab="screen" role="tab">成片</button>
      <button class="tab-btn" type="button" data-tab="score" role="tab">评分</button>
      <button class="tab-btn" type="button" data-tab="files" role="tab">文件</button>
    </nav>
    <div class="panels">
      <section class="panel" data-panel="brief" role="tabpanel">
        <div class="panel-head"><h4>Requirement</h4><span id="m-brief-len"></span></div>
        <pre id="m-brief"></pre>
      </section>
      <section class="panel" data-panel="screen" role="tabpanel" hidden>
        <div class="stage-tools">
          <div class="seg-view" role="group" aria-label="成片视图">
            <button type="button" data-view="live" class="is-active">交互成片</button>
            <button type="button" data-view="shot">静态截图</button>
          </div>
          <span id="m-stage-hint"></span>
        </div>
        <div class="stage-wrap" id="m-stage">
          <iframe id="m-iframe" title="成片预览"></iframe>
          <img id="m-stage-shot" class="stage-shot" alt="成片静态截图" hidden/>
          <div class="stage-fallback" id="m-stage-fallback"></div>
        </div>
        <p class="stage-note">弹窗内按容器等比缩放 1920×1080 成片；交互视图带 <code>?still</code> 关闭入场动效。原始 HTML 在「文件」页签。</p>
      </section>
      <section class="panel" data-panel="score" role="tabpanel" hidden>
        <div id="m-score-body"></div>
      </section>
      <section class="panel" data-panel="files" role="tabpanel" hidden>
        <div class="files-grid" id="m-files"></div>
        <div class="file-preview" id="m-file-preview"><div class="empty">选择上方文件，在弹窗内预览。</div></div>
      </section>
    </div>
  </div>
</div>
<script type="application/json" id="bench-data">${json}</script>
<script>
(function(){
  var data = JSON.parse(document.getElementById('bench-data').textContent || '[]');
  var runs = Array.prototype.slice.call(document.querySelectorAll('.run'));
  var q = document.getElementById('q');
  var industry = document.getElementById('industry');
  var patternSelect = document.getElementById('pattern');
  var count = document.getElementById('count');
  var chips = Array.prototype.slice.call(document.querySelectorAll('[data-filter]'));
  var filter = 'all';
  var industries = [];
  data.forEach(function(item){ if (item.industry && industries.indexOf(item.industry) < 0) industries.push(item.industry); });
  industries.sort().forEach(function(name){
    var option = document.createElement('option'); option.value = name; option.textContent = name; industry.appendChild(option);
  });
  data.forEach(function(item){ (item.patterns||[]).forEach(function(pattern){ if (![...patternSelect.options].some(o=>o.value===pattern)) { var o=document.createElement('option'); o.value=pattern; o.textContent=pattern; patternSelect.appendChild(o); } }); });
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
      if (ok && patternSelect.value) ok = (item.patterns || []).includes(patternSelect.value);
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
  patternSelect.addEventListener('change', apply);
  apply();

  function escapeHtml(value){
    return String(value == null ? '' : value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
  function scoreClass(score){ return !Number.isFinite(score) ? 'none' : score >= 90 ? 'high' : score >= 70 ? 'mid' : 'low'; }
  function fmt(value, suffix){ return value == null || value === '' ? '—' : String(value) + (suffix || ''); }

  var modal = document.getElementById('modal');
  var shell = modal.querySelector('.modal-shell');
  var mId = document.getElementById('m-id');
  var mTitle = document.getElementById('m-title');
  var mTags = document.getElementById('m-tags');
  var mScore = document.getElementById('m-score');
  var mMeta = document.getElementById('m-meta');
  var mBrief = document.getElementById('m-brief');
  var mBriefLen = document.getElementById('m-brief-len');
  var mScoreBody = document.getElementById('m-score-body');
  var mFiles = document.getElementById('m-files');
  var mFilePreview = document.getElementById('m-file-preview');
  var mStage = document.getElementById('m-stage');
  var mIframe = document.getElementById('m-iframe');
  var mStageShot = document.getElementById('m-stage-shot');
  var mStageFallback = document.getElementById('m-stage-fallback');
  var mStageHint = document.getElementById('m-stage-hint');
  var viewButtons = Array.prototype.slice.call(document.querySelectorAll('[data-view]'));
  var tabButtons = Array.prototype.slice.call(document.querySelectorAll('.tab-btn'));
  var panels = Array.prototype.slice.call(document.querySelectorAll('.panel'));
  var current = null;

  function fitStage(){
    if (!mIframe.getAttribute('src') || mStage.clientWidth === 0) return;
    var w = mStage.clientWidth;
    var h = mStage.clientHeight;
    var scale = Math.min(w / 1920, h / 1080);
    var x = Math.max(0, (w - 1920 * scale) / 2);
    var y = Math.max(0, (h - 1080 * scale) / 2);
    mIframe.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')';
  }
  function setView(mode){
    var item = current;
    if (!item) return;
    var live = item.available && item.available.dist;
    var shot = item.available && item.available.screenshot;
    if (mode === 'live' && !live) mode = 'shot';
    if (mode === 'shot' && !shot) mode = live ? 'live' : 'none';
    viewButtons.forEach(function(btn){
      var active = btn.getAttribute('data-view') === mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    mIframe.hidden = mode !== 'live';
    mStageShot.hidden = mode !== 'shot';
    mStageFallback.hidden = mode !== 'none';
    if (mode === 'live') {
      mStageShot.removeAttribute('src');
      if (!mIframe.getAttribute('src') || mIframe.getAttribute('src') === 'about:blank') {
        mIframe.setAttribute('src', item.files.dist + '?still');
      }
      requestAnimationFrame(fitStage);
    }
    else if (mode === 'shot') {
      mIframe.setAttribute('src', 'about:blank');
      mStageShot.setAttribute('src', item.files.screenshot);
    }
    else {
      mIframe.setAttribute('src', 'about:blank');
      mStageShot.removeAttribute('src');
      mStageFallback.innerHTML = '<span>尚未生成成片。</span>';
    }
  }
  function tab(name){
    tabButtons.forEach(function(btn){
      var active = btn.getAttribute('data-tab') === name;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    panels.forEach(function(panel){ panel.hidden = panel.getAttribute('data-panel') !== name; });
    if (name === 'screen') requestAnimationFrame(fitStage);
  }
  tabButtons.forEach(function(btn){ btn.addEventListener('click', function(){ tab(btn.getAttribute('data-tab')); }); });

  function metaRow(label, value, title){
    return '<div><dt>' + escapeHtml(label) + '</dt><dd title="' + escapeHtml(title || value) + '">' + escapeHtml(value == null ? '—' : value) + '</dd></div>';
  }
  function tagHtml(item){
    var tags = (item.tags || []).filter(function(tag){ return tag !== item.industry; }).slice(0, 4);
    var list = [item.industry].concat(tags).filter(Boolean);
    return list.map(function(tag){ return '<em class="tag">' + escapeHtml(tag) + '</em>'; }).join('');
  }
  function tokenGrid(detail){
    detail = detail || {};
    return '<div class="token-grid">'
      + '<div><dt>INPUT</dt><dd>' + fmt(detail.input) + '</dd></div>'
      + '<div><dt>CACHE READ</dt><dd>' + fmt(detail.cacheRead) + '</dd></div>'
      + '<div><dt>CACHE WRITE</dt><dd>' + fmt(detail.cacheCreate) + '</dd></div>'
      + '<div><dt>OUTPUT</dt><dd>' + fmt(detail.output) + '</dd></div>'
      + '</div>';
  }
  function scoreBody(item){
    var cls = scoreClass(item.score);
    var head = '<div class="score-hero ' + cls + '"><b>' + fmt(item.score) + '</b><div><span class="score-grade">' + escapeHtml(item.grade || '未评分') + '</span><span>' + escapeHtml(item.decisionLabel || '—') + ' · provisional</span></div></div>';
    var blocking = (item.blockingCodes || []).length
      ? '<div class="score-section"><h5>阻断码</h5><div class="block-codes">' + item.blockingCodes.map(function(code){ return '<span class="block-code">' + escapeHtml(code) + '</span>'; }).join('') + '</div></div>'
      : '';
    var reasons = (item.reasons || []).length
      ? '<div class="score-section"><h5>评分理由</h5><ul>' + item.reasons.map(function(line){ return '<li>' + escapeHtml(line) + '</li>'; }).join('') + '</ul></div>'
      : '<div class="score-section"><h5>评分理由</h5><p class="muted">暂无评分理由。</p></div>';
    var repairs = (item.repairInstructions || []).length
      ? '<div class="score-section"><h5>修复建议</h5><ol>' + item.repairInstructions.map(function(line){ return '<li><b>' + escapeHtml(line.code || '') + '</b> ' + escapeHtml(line.action || '') + (line.target ? '（' + escapeHtml(line.target) + '）' : '') + '</li>'; }).join('') + '</ol></div>'
      : '';
    var usage = '<div class="score-section"><h5>生成用量</h5><dl class="token-grid">'
      + '<div><dt>耗时</dt><dd>' + escapeHtml(item.durationText || '—') + '</dd></div>'
      + '<div><dt>总 TOKEN</dt><dd>' + escapeHtml(item.tokensText || '—') + '</dd></div>'
      + '<div><dt>轮次</dt><dd>' + fmt((item.tokenDetail || {}).turns) + '</dd></div>'
      + '<div><dt>渲染</dt><dd>' + (item.renderMs != null ? escapeHtml(item.renderMs) + 'ms' : '—') + '</dd></div>'
      + '</dl>' + tokenGrid(item.tokenDetail) + '</div>';
    var gate = item.gateText
      ? '<details class="score-section"><summary>gate.json 原始回执</summary><pre>' + escapeHtml(item.gateText) + '</pre></details>'
      : '';
    return head + blocking + reasons + repairs + usage + gate;
  }
  function fileList(item){
    var defs = [
      ['requirement', 'requirement.md', 'text', item.requirementText, '原始需求'],
      ['spec', 'screen.json', 'text', item.specText, '生成输入'],
      ['report', 'score/report.md', 'text', item.reportText, '评分报告'],
      ['gate', 'score/gate.json', 'text', item.gateText, '评分回执'],
      ['meta', 'meta.json', 'text', item.metaText, '运行元数据'],
      ['screenshot', 'screenshot.png', 'image', '', '全尺寸截图'],
      ['dist', 'dist/index.html', 'dist', '', '可交互成片'],
    ];
    var artifactKeys = { requirement: 'requirement', spec: 'spec', report: 'report', gate: 'gate', screenshot: 'screenshot', dist: 'html' };
    return defs.map(function(def){
      var key = def[0], name = def[1], kind = def[2], text = def[3], note = def[4];
      var ok = item.available && item.available[key];
      var art = item.artifacts && item.artifacts[artifactKeys[key]];
      var hash = art
        ? '<small class="file-hash">' + Math.round(art.bytes / 1024) + ' KB · ' + escapeHtml(String(art.sha256).slice(0, 10)) + '…</small>'
        : '';
      return '<button type="button" class="file-card' + (ok ? '' : ' is-disabled') + '" data-file="' + key + '" data-kind="' + kind + '"' + (ok ? '' : ' disabled') + '>'
        + '<b>' + escapeHtml(name) + '</b><small>' + escapeHtml(note) + '</small>' + hash + '</button>';
    }).join('');
  }
  function showFile(key, kind, item){
    if (kind === 'dist') { tab('screen'); return; }
    if (kind === 'image') {
      mFilePreview.innerHTML = '<img class="shot-preview" src="' + escapeHtml(item.files.screenshot) + '" alt="全尺寸截图"/>';
      return;
    }
    var map = { requirement: item.requirementText, spec: item.specText, report: item.reportText, gate: item.gateText, meta: item.metaText };
    var text = map[key] || '';
    mFilePreview.innerHTML = text
      ? '<pre>' + escapeHtml(text) + '</pre>'
      : '<div class="empty">该文件尚未生成。</div>';
  }
  function open(index){
    var item = data[index]; if (!item) return;
    current = item;
    mId.textContent = item.id;
    mTitle.textContent = item.title;
    mTags.innerHTML = tagHtml(item) + (item.patterns || []).map(function(pattern){ return '<em class="tag is-pattern">' + escapeHtml(pattern) + '</em>'; }).join('');
    mScore.className = 'modal-score ' + scoreClass(item.score);
    mScore.innerHTML = '<b>' + fmt(item.score) + '</b><small>' + escapeHtml(item.grade || (item.status === 'done' ? '未评分' : '待完成')) + '</small>';
    mMeta.innerHTML = [
      metaRow('耗时', item.durationText),
      metaRow('TOKEN', item.tokensText),
      metaRow('结论', item.decisionLabel),
      metaRow('模型', item.model || '—'),
      metaRow('提交', (item.skill?.commit || item.commit || '—') + (item.skill?.version ? ' · v' + item.skill.version : '')),
      metaRow('渲染', item.renderMs != null ? item.renderMs + 'ms' : '—'),
    ].join('');
    mBrief.textContent = item.requirementText || '（未登记原文）';
    mBriefLen.textContent = item.requirementText ? item.requirementText.length + ' 字' : '缺少原文';
    mScoreBody.innerHTML = scoreBody(item);
    mFiles.innerHTML = fileList(item);
    mFilePreview.innerHTML = '<div class="empty">选择上方文件，在弹窗内预览。</div>';
    mFiles.querySelectorAll('.file-card').forEach(function(card){
      card.addEventListener('click', function(){
        mFiles.querySelectorAll('.file-card').forEach(function(other){ other.classList.remove('is-active'); });
        card.classList.add('is-active');
        showFile(card.getAttribute('data-file'), card.getAttribute('data-kind'), item);
      });
    });
    mIframe.setAttribute('src', 'about:blank');
    mStageShot.removeAttribute('src');
    mStageFallback.innerHTML = '';
    mStageHint.textContent = location.protocol === 'file:'
      ? 'file:// 下交互视图可能被浏览器拦截，可切「静态截图」或运行 bench serve'
      : '交互视图在弹窗内运行，可缩放地图';
    setView(item.available && item.available.dist ? 'live' : (item.available && item.available.screenshot ? 'shot' : 'none'));
    tab('brief');
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    try { history.replaceState(null, '', '#' + encodeURIComponent(item.id)); } catch (err) { /* file:// 限制 */ }
  }
  function close(){
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    mIframe.setAttribute('src', 'about:blank');
    current = null;
    try { if (location.hash) history.replaceState(null, '', location.pathname + location.search); } catch (err) { /* ignore */ }
  }
  viewButtons.forEach(function(btn){
    btn.addEventListener('click', function(){ setView(btn.getAttribute('data-view')); });
  });
  document.getElementById('m-close').addEventListener('click', close);
  modal.addEventListener('click', function(event){ if (event.target === modal) close(); });
  document.addEventListener('keydown', function(event){ if (event.key === 'Escape' && modal.classList.contains('is-open')) close(); });
  window.addEventListener('resize', fitStage);
  runs.forEach(function(row){
    row.addEventListener('click', function(){ open(Number(row.getAttribute('data-index'))); });
    row.addEventListener('keydown', function(event){
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(Number(row.getAttribute('data-index'))); }
    });
  });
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
