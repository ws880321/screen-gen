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

function anovModeLabel(mode) {
  if (mode === 'agent') return 'agent（profile 十维评分）'
  if (mode === 'heuristic') return 'heuristic（规则基线）'
  return mode || '未记录'
}

function fmtCost(value) {
  if (value === null || value === undefined || value === '') return '—'
  const n = Number(value)
  if (!Number.isFinite(n)) return '—'
  return `$${n < 0.01 && n > 0 ? n.toFixed(5) : n.toFixed(4)}`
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
  const anov = Number.isFinite(entry.anovScore) ? entry.anovScore : null
  const thumb = files.thumb
    ? `<img src="${esc(entry.files.thumb)}" alt="${esc(entry.title)} 截图" loading="lazy"/>`
    : `<div class="thumb-empty">${pending ? '待生成' : '无截图'}</div>`
  const search = [entry.id, entry.title, entry.industry, entry.themeLabel, entry.titleStyle, ...(entry.tags || []), ...(entry.patterns || [])].join(' ').toLowerCase()
  const tags = (entry.tags || []).filter(tag => tag !== entry.industry).slice(0, 3)
  const p0Count = Array.isArray(entry.probe?.p0) ? entry.probe.p0.length : 0
  const metaTags = [
    entry.themeLabel ? `<em class="tag is-theme">${esc(entry.themeLabel)}</em>` : '',
    entry.titleStyle ? `<em class="tag is-style">${esc(entry.titleStyle)}</em>` : '',
    (Number(entry.pages) || 1) > 1 ? `<em class="tag is-pages">${esc(entry.pages)} 页</em>` : '',
    entry.repairRounds > 0 ? `<em class="tag is-repair">repair ${esc(entry.repairRounds)}</em>` : '',
    entry.warningCount > 0 ? `<em class="tag is-warn">${esc(entry.warningCount)} 警告</em>` : '',
    entry.attempts > 1 ? `<em class="tag is-attempt">${esc(entry.attempts)} 次</em>` : '',
    p0Count > 0 ? `<em class="tag is-p0">P0×${esc(p0Count)}</em>` : '',
  ].filter(Boolean).join('')
  const badges = [
    entry.sample ? '<em class="tag is-sample">样例</em>' : '',
    entry.industry ? `<em class="tag">${esc(entry.industry)}</em>` : '',
    ...tags.map(tag => `<em class="tag">${esc(tag)}</em>`),
    ...(entry.patterns || []).slice(0, 3).map(pattern => `<em class="tag is-pattern">${esc(pattern)}</em>`),
    metaTags,
  ].filter(Boolean).join('')
  return `<article class="run${pending ? ' is-pending' : ''}${entry.sample ? ' is-sample' : ''}"`
    + ` data-index="${index}" data-status="${pending ? 'pending' : 'done'}"`
    + ` data-score="${score ?? ''}" data-anov="${anov ?? ''}" data-tokens="${entry.tokens ?? ''}" data-duration="${entry.durationMs ?? ''}" data-cost="${entry.costUsd ?? ''}"`
    + ` data-anov-mode="${esc(entry.anovMode || '')}" data-theme-family="${esc(entry.themeFamily || '')}" data-pages="${esc(Number(entry.pages) || 1)}"`
    + ` data-repair="${esc(entry.repairRounds || 0)}" data-warn="${esc(entry.warningCount || 0)}" data-attempts="${esc(entry.attempts || 0)}" data-p0="${esc(p0Count)}"`
    + ` data-industry="${esc(entry.industry)}" data-search="${esc(search)}"`
    + ` tabindex="0" role="button" aria-label="打开 ${esc(entry.id)} ${esc(entry.title)} 详情">`
    + `<div class="run-thumb">${thumb}`
    + `<span class="run-no"><b>${String(index + 1).padStart(3, '0')}</b><small>${esc(entry.id)}</small></span>`
    + `</div>`
    + `<div class="run-main">`
    + `<div class="run-tags">${badges}</div>`
    + `<h3>${esc(entry.title)}</h3>`
    + `<p class="run-sub">${esc(excerpt(entry))}</p>`
    + `</div>`
    + `<div class="run-foot">`
    + `<div class="run-scores">`
    + `<div class="run-score ${scoreClass(score)}">`
    + `<b>${score === null ? '—' : esc(score)}</b>`
    + `<small>screen-score${score === null ? (pending ? ' · 待完成' : ' · 未评分') : ` · ${esc(entry.grade || decisionLabel(entry.decision))}`}</small>`
    + `</div>`
    + `<div class="run-score is-anov ${scoreClass(anov)}">`
    + `<b>${anov === null ? '—' : esc(anov)}</b>`
    + `<small>Anov${anov === null ? ' · 未评分' : ` · ${esc(entry.anovGrade || '')}`}${entry.anovMode ? ` · ${esc(entry.anovMode)}` : ''}</small>`
    + `</div>`
    + `</div>`
    + `<span class="run-open">打开详情 →</span>`
    + `</div>`
    + `</article>`
}

function stat(label, value, sub = '') {
  return `<div class="stat"><span>${esc(label)}</span><b>${value}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`
}

/**
 * @param {{ root: string, bench: object, entries: Array, summary: object }} input
 * @returns {string}
 */
export function renderBenchSite({ root, bench, entries, summary, patterns = [], probeSummary = null }) {
  const withFiles = entries.map(entry => ({ entry, files: availability(root, entry) }))
  const rows = withFiles.map(({ entry, files }, index) => runCard(entry, index, files)).join('')
  const probes = probeSummary || ['SC-CLIP', 'SC-OVERLAY', 'SC-BLANK-PANEL', 'SC-CONTRAST', 'SC-NO-CONTAINER']
    .map(code => ({ code, count: entries.filter(entry => (entry.probe?.detected || []).includes(code)).length, rate: 0, top: [] }))
  const topCost = entries
    .filter(entry => Number.isFinite(entry.costUsd))
    .sort((a, b) => b.costUsd - a.costUsd)
    .slice(0, 8)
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
    anovScore: entry.anovScore,
    anovGrade: entry.anovGrade,
    anovCoverage: entry.anovCoverage,
    anovMode: entry.anovMode,
    anovModeText: anovModeLabel(entry.anovMode),
    anovDimensions: entry.anovDimensions,
    anovRecommendations: entry.anovRecommendations,
    anovReportText: entry.anovReportText,
    anovEvaluatedAt: entry.anovEvaluatedAt,
    durationMs: entry.durationMs,
    durationText: fmtDuration(entry.durationMs),
    tokens: entry.tokens,
    tokensText: fmtTokens(entry.tokens),
    tokenDetail: entry.tokenDetail,
    costUsd: entry.costUsd,
    costText: fmtCost(entry.costUsd),
    attempts: entry.attempts,
    repair: entry.repair,
    repairRounds: entry.repairRounds,
    warnings: entry.warnings || [],
    warningCount: entry.warningCount || 0,
    probe: entry.probe || null,
    theme: entry.theme,
    themeLabel: entry.themeLabel,
    themeFamily: entry.themeFamily,
    titleStyle: entry.titleStyle,
    pages: entry.pages || 1,
    pageShots: entry.pageShots || [],
    components: entry.components || 0,
    model: entry.model,
    commit: entry.commit,
    renderMs: entry.renderMs,
    requirementText: entry.requirementText,
    specText: entry.specText,
    reportText: entry.reportText,
    scoreInputText: entry.scoreInputText,
    revision: entry.revision,
    revisionText: entry.revisionText,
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
.runs{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:16px}
.run{position:relative;display:flex;flex-direction:column;padding:0;overflow:hidden;border:1px solid var(--line);border-radius:14px;
  background:linear-gradient(120deg,rgba(16,21,29,.8),rgba(10,14,20,.55));
  transition:border-color .18s ease,transform .18s ease,background .18s ease;cursor:pointer;min-width:0}
.run:hover,.run:focus-visible{border-color:var(--line-2);transform:translateY(-2px);outline:none}
.run:focus-visible{box-shadow:0 0 0 2px var(--cyan)}
.run.is-pending{opacity:.72}
.run.is-pending:hover{opacity:1}
.run.is-sample{background:linear-gradient(120deg,rgba(255,193,77,.05),rgba(10,14,20,.55))}
.run-thumb{aspect-ratio:16/9;border-bottom:1px solid var(--line);overflow:hidden;background:var(--ink-2);position:relative}
.run-thumb img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .35s var(--ease-out-expo,cubic-bezier(.16,1,.3,1))}
.run:hover .run-thumb img{transform:scale(1.03)}
.run-no{position:absolute;left:10px;top:9px;display:inline-flex;align-items:baseline;gap:6px;padding:4px 8px;border-radius:999px;
  background:rgba(4,8,13,.68);border:1px solid var(--line);backdrop-filter:blur(6px);font:10px/1 var(--mono);color:var(--muted)}
.run-no b{font:600 14px/1 var(--mono);color:var(--text);letter-spacing:-.02em}
.run-no small{font:10px/1 var(--mono);letter-spacing:.1em;color:var(--dim)}
.run-main{padding:12px 14px 0;min-width:0}
.run-tags{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}
.tag{font:10px/1.6 var(--mono);letter-spacing:.06em;color:var(--muted);border:1px solid var(--line);border-radius:999px;padding:0 8px;font-style:normal}
.tag.is-sample{color:var(--amber);border-color:rgba(255,193,77,.4)}
.tag.is-pattern{color:var(--cyan);border-color:color-mix(in srgb,var(--cyan) 38%,transparent)}
.run h3{margin:0;font:600 16px/1.4 var(--sans);letter-spacing:.01em;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.run-sub{margin:6px 0 0;color:var(--muted);font-size:12px;line-height:1.6;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.run-foot{display:flex;align-items:flex-end;justify-content:space-between;gap:10px;margin-top:auto;padding:12px 14px 14px;border-top:1px solid var(--line)}
.run-scores{display:flex;gap:18px;align-items:flex-end}
.run-score{text-align:left}
.run-score b{display:block;font:500 28px/1 var(--mono);letter-spacing:-.03em}
.run-score.high b{color:var(--acid)} .run-score.mid b{color:var(--amber)} .run-score.low b{color:var(--coral)}
.run-score.none b{color:var(--dim)}
.run-score small{display:block;margin-top:5px;color:var(--muted);font-size:10px;white-space:nowrap}
.run-scores .run-score b{font-size:24px}
.run-open{font:10px/1 var(--mono);letter-spacing:.08em;color:var(--dim);transition:color .18s ease,transform .18s ease}
.run:hover .run-open,.run:focus-visible .run-open{color:var(--cyan);transform:translateX(3px)}
.empty-queue{margin-top:26px;padding:22px;border:1px dashed var(--line-2);border-radius:14px;color:var(--muted);font-size:13px;line-height:1.8}
.empty-queue code{font-family:var(--mono);color:var(--acid);font-size:12px}
.foot{margin-top:44px;padding-top:20px;border-top:1px solid var(--line);display:flex;flex-wrap:wrap;gap:16px 30px;justify-content:space-between;color:var(--dim);font:11px/1.6 var(--mono)}
.foot b{color:var(--muted);font-weight:500}
.muted{color:var(--dim)}

.insights,.probes{margin-top:26px;border:1px solid var(--line);border-radius:16px;padding:18px 22px;background:rgba(10,14,20,.5)}
.insight-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}
.insight{border:1px solid var(--line);border-radius:11px;padding:12px 14px;background:rgba(20,27,37,.42);min-width:0}
.insight h4{margin:0 0 8px;font:600 10px/1 var(--mono);letter-spacing:.14em;color:var(--dim);text-transform:uppercase}
.insight b{display:block;font:500 20px/1.1 var(--mono);letter-spacing:-.02em}
.insight small{display:block;margin-top:7px;color:var(--muted);font:10px/1.6 var(--mono)}
.insight dl{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:6px 0 0}
.insight dt{font:9px/1 var(--mono);color:var(--dim);letter-spacing:.08em}
.insight dd{margin:4px 0 0;font:12px/1 var(--mono);color:var(--text)}
.probe-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px}
.probe-card{border:1px solid var(--line);border-radius:10px;padding:10px 12px;background:rgba(20,27,37,.42)}
.probe-card.is-hit{border-color:rgba(255,122,107,.38)}
.probe-card>span{display:flex;align-items:baseline;justify-content:space-between;gap:8px}
.probe-card>b{font:500 16px/1 var(--mono);color:var(--coral)}
.probe-card.is-clear>b{color:var(--acid)}
.probe-card small{color:var(--dim);font:10px/1 var(--mono)}
.probe-card p{margin:8px 0 0;color:var(--muted);font:11px/1.6 var(--mono);overflow:hidden;text-overflow:ellipsis}
.probe-top{border:1px solid var(--line);background:transparent;color:var(--cyan);border-radius:999px;padding:2px 7px;margin:0 4px 4px 0;font:10px/1.4 var(--mono);cursor:pointer}
.probe-top:hover{border-color:var(--cyan);color:var(--acid)}
.top-cost{margin:14px 0 0;padding:0;list-style:none;display:grid;gap:6px}
.top-cost li{display:flex;justify-content:space-between;gap:12px;padding:7px 10px;border:1px solid var(--line);border-radius:8px;font:11px/1.4 var(--mono);color:var(--muted)}
.top-cost b{color:var(--text);font-weight:500}
.tag.is-theme{color:var(--acid);border-color:color-mix(in srgb,var(--acid) 34%,transparent)}
.tag.is-style{color:var(--muted)}
.tag.is-pages{color:var(--cyan);border-color:color-mix(in srgb,var(--cyan) 28%,transparent)}
.tag.is-repair{color:var(--amber);border-color:rgba(255,193,77,.4)}
.tag.is-warn{color:var(--amber);border-color:rgba(255,193,77,.28)}
.tag.is-p0{color:var(--coral);border-color:rgba(255,122,107,.4)}
.tag.is-attempt{color:var(--muted)}
.page-shots{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;justify-content:center}
.page-shot{display:flex;flex-direction:column;align-items:center;gap:4px;border:1px solid var(--line);border-radius:8px;padding:4px;background:rgba(4,8,13,.6);color:var(--muted);text-decoration:none;font:10px/1.4 var(--mono)}
.page-shot:hover{border-color:var(--cyan);color:var(--cyan)}
.page-shot img{width:132px;height:74px;object-fit:cover;border-radius:5px;display:block}
.page-p0{font-style:normal;color:var(--coral)}
.probe-chips{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px}
.process-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:10px}
.process-grid div{border:1px solid var(--line);border-radius:8px;padding:8px 10px;background:rgba(20,27,37,.4)}
.process-grid dt{font:9px/1 var(--mono);letter-spacing:.1em;color:var(--dim)}
.process-grid dd{margin:6px 0 0;font:12px/1 var(--mono);color:var(--text)}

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
.shot-wrap{width:100%;max-height:calc(min(930px,95vh) - 330px);display:flex;justify-content:center;align-items:center;
  background:#03060a;border:1px solid var(--line);border-radius:12px;overflow:auto}
.shot-link{position:relative;display:block;line-height:0;max-width:100%;max-height:100%}
.shot-link img{display:block;max-width:100%;max-height:calc(min(930px,95vh) - 332px);object-fit:contain;margin:0 auto}
.shot-hint{position:absolute;right:12px;bottom:12px;padding:6px 10px;border-radius:999px;background:rgba(4,8,13,.78);
  border:1px solid var(--line-2);color:var(--cyan);font:10px/1.2 var(--mono);letter-spacing:.06em}
.shot-link:hover .shot-hint{background:var(--acid);color:#101400;border-color:var(--acid)}
.shot-empty{display:flex;align-items:center;justify-content:center;min-height:340px;width:100%;color:var(--dim);font:11px/1.6 var(--mono)}
.stage-note{margin:10px 0 0;color:var(--dim);font:10px/1.6 var(--mono)}
.dual-score{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:18px}
.dual-score .score-hero{margin:0;padding:14px 16px;border:1px solid var(--line);border-radius:12px;background:rgba(255,255,255,.015)}
.score-hero{display:flex;align-items:flex-end;gap:18px;margin-bottom:18px}
.score-hero b{font:500 64px/1 var(--mono);letter-spacing:-.05em}
.score-hero.high b{color:var(--acid)} .score-hero.mid b{color:var(--amber)} .score-hero.low b{color:var(--coral)} .score-hero.none b{color:var(--dim)}
.score-hero div{display:flex;flex-direction:column;gap:6px;color:var(--muted);font-size:12px}
.score-hero .score-grade{color:var(--text);font-size:15px;font-weight:600}
.score-hero.is-anov b{font-size:46px}
.dim-table{width:100%;border-collapse:collapse;font-size:11px;margin-top:6px}
.dim-table th,.dim-table td{border-bottom:1px solid var(--line);padding:7px 8px;text-align:left;vertical-align:top;color:var(--muted)}
.dim-table th{color:var(--dim);font:10px/1.4 var(--mono);letter-spacing:.08em;text-transform:uppercase}
.dim-table td:nth-child(1){color:var(--text);white-space:nowrap}
.dim-table td:nth-child(2),.dim-table td:nth-child(3),.dim-table td:nth-child(4){font-family:var(--mono);white-space:nowrap}
.dim-sub{margin-top:14px}
.modal-score .score-anov{display:block;margin-top:8px;color:var(--cyan);font:11px/1.5 var(--mono);letter-spacing:.04em}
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
  .runs{grid-template-columns:repeat(auto-fill,minmax(300px,1fr))}
}
@media(max-width:760px){
  .wrap{padding:28px 18px 70px}
  .stats{grid-template-columns:repeat(2,1fr)}
  .stat:nth-child(odd){border-left:0}
  .runs{grid-template-columns:1fr}
  .run h3{white-space:normal}
  .run-sub{-webkit-line-clamp:2}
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
    ${stat('screen-score 均分', summary.avgScore ?? '—', summary.scored ? `${summary.scored} 条已评分` : '等待评分')}
    ${stat('Anov 均分', summary.avgAnovScore ?? '—', summary.anovScored ? `${summary.anovScored} 条已评分` : '等待评分')}
    ${stat('可用率', summary.passRate == null ? '—' : `${summary.passRate}%`, `decision=pass · 阻断 ${summary.blocking}`)}
    ${stat('平均耗时', fmtDuration(summary.avgDurationMs), summary.avgDurationMs ? '模型 + 渲染' : '等待记录')}
    ${stat('平均 TOKEN', fmtTokens(summary.avgTokens), summary.avgTokens ? '输入 + 缓存 + 输出' : '等待记录')}
    ${stat('总 TOKEN', fmtTokens(summary.totalTokens), `${summary.done} 条完成`)}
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

  <section class="insights" aria-label="运行分析">
    <div class="trend-head"><span>Run analytics</span><b>Anov 口径 · Token / 耗时分布 · 并行墙钟 · 过程告警</b></div>
    <div class="insight-grid">
      <div class="insight"><h4>Anov 口径</h4><b>${summary.anovModes?.agent ?? 0} agent / ${summary.anovModes?.heuristic ?? 0} heuristic</b><small>只有存在 profile.json 才计入 agent；其余明确标注 heuristic</small></div>
      <div class="insight"><h4>Token 分布</h4><dl><div><dt>中位</dt><dd>${fmtTokens(summary.medianTokens)}</dd></div><div><dt>P90</dt><dd>${fmtTokens(summary.p90Tokens)}</dd></div><div><dt>最大</dt><dd>${fmtTokens(summary.maxTokens)}</dd></div></dl></div>
      <div class="insight"><h4>耗时分布</h4><dl><div><dt>中位</dt><dd>${fmtDuration(summary.medianDurationMs)}</dd></div><div><dt>P90</dt><dd>${fmtDuration(summary.p90DurationMs)}</dd></div><div><dt>最大</dt><dd>${fmtDuration(summary.maxDurationMs)}</dd></div></dl></div>
      <div class="insight"><h4>并行墙钟</h4><b>${fmtDuration(summary.wallClockMs)}</b><small>最早开始 → 最晚完成（所有已入账案例）</small></div>
      <div class="insight"><h4>成本 costUsd</h4><b>${fmtCost(summary.totalCostUsd)}</b><small>${summary.costCases ? `${summary.costCases} 条有成本明细 · 平均 ${fmtCost(summary.avgCostUsd)}` : '尚未记录成本明细'}</small></div>
      <div class="insight"><h4>过程告警</h4><b>${summary.repairCases ?? 0} repair · ${summary.warningCases ?? 0} warning</b><small>多页逐页截图覆盖：${summary.multiPageCaptured ?? 0}/${summary.multiPageCases ?? 0} 条多页案例</small></div>
    </div>
    ${topCost.length ? `<ol class="top-cost">${topCost.map((entry, i) => `<li><span><b>${i + 1}. ${esc(entry.id)}</b> · ${esc(entry.title)}</span><span>${fmtCost(entry.costUsd)}</span></li>`).join('')}</ol>` : ''}
  </section>

  <section class="probes" aria-label="视觉探针汇总">
    <div class="trend-head"><span>Visual probe</span><b>SC-CLIP / SC-OVERLAY / SC-BLANK-PANEL / SC-CONTRAST / SC-NO-CONTAINER 按案例统计</b></div>
    <div class="probe-grid">
      ${probes.map(item => `<div class="probe-card${item.count ? ' is-hit' : ' is-clear'}">
        <span><b>${esc(item.code)}</b><small>${item.count} 案${item.rate ? ` · ${item.rate}%` : ''}</small></span>
        <p>${item.top.length ? item.top.map(entry => `<button type="button" class="probe-top" data-open-id="${esc(entry.id)}" title="${esc(entry.title)}">${esc(entry.id)}</button>`).join('') : '未命中'}</p>
      </div>`).join('')}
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
    <select id="theme-family" aria-label="主题族筛选"><option value="">全部主题族</option><option value="dark-command">深色指挥</option><option value="light-editorial">浅色编辑</option><option value="digital-twin">数字孪生</option></select>
    <select id="anov-mode" aria-label="Anov 口径筛选"><option value="">全部 Anov 口径</option><option value="heuristic">heuristic</option><option value="agent">agent</option></select>
    <select id="page-filter" aria-label="页数筛选"><option value="">全部页数</option><option value="single">单页</option><option value="multi">多页</option></select>
    <select id="process-filter" aria-label="过程筛选"><option value="">全部过程</option><option value="warn">有 warning</option><option value="repair">有 repair</option><option value="p0">有 P0 探针</option><option value="attempts">多次尝试</option></select>
    <select id="sort" aria-label="排序"><option value="">默认顺序</option><option value="score-desc">分数 高→低</option><option value="score-asc">分数 低→高</option><option value="tokens-desc">Token 高→低</option><option value="duration-desc">耗时 高→低</option><option value="cost-desc">成本 高→低</option><option value="id-asc">案例 ID</option></select>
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
        <div class="shot-wrap" id="m-shot"></div>
        <p class="stage-note">点击截图在新窗口打开真实产物；原始 HTML 与截图在「文件」页签。</p>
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
  var themeFamily = document.getElementById('theme-family');
  var anovMode = document.getElementById('anov-mode');
  var pageFilter = document.getElementById('page-filter');
  var processFilter = document.getElementById('process-filter');
  var sortSelect = document.getElementById('sort');
  var runsContainer = document.getElementById('runs');
  var count = document.getElementById('count');
  var chips = Array.prototype.slice.call(document.querySelectorAll('[data-filter]'));
  var filter = 'all';
  var industries = [];
  data.forEach(function(item){ if (item.industry && industries.indexOf(item.industry) < 0) industries.push(item.industry); });
  industries.sort().forEach(function(name){
    var option = document.createElement('option'); option.value = name; option.textContent = name; industry.appendChild(option);
  });
  data.forEach(function(item){ (item.patterns||[]).forEach(function(pattern){ if (![...patternSelect.options].some(o=>o.value===pattern)) { var o=document.createElement('option'); o.value=pattern; o.textContent=pattern; patternSelect.appendChild(o); } }); });
  function rowNum(row, attr){ var n = Number(row.getAttribute(attr)); return Number.isFinite(n) ? n : -Infinity; }
  function applySorting(){
    var key = sortSelect.value;
    var ordered = runs.slice().sort(function(a, b){
      if (key === 'score-desc') return rowNum(b, 'data-score') - rowNum(a, 'data-score');
      if (key === 'score-asc') return rowNum(a, 'data-score') - rowNum(b, 'data-score');
      if (key === 'tokens-desc') return rowNum(b, 'data-tokens') - rowNum(a, 'data-tokens');
      if (key === 'duration-desc') return rowNum(b, 'data-duration') - rowNum(a, 'data-duration');
      if (key === 'cost-desc') return rowNum(b, 'data-cost') - rowNum(a, 'data-cost');
      if (key === 'id-asc') {
        var ia = (data[Number(a.getAttribute('data-index'))] || {}).id || '';
        var ib = (data[Number(b.getAttribute('data-index'))] || {}).id || '';
        return String(ia).localeCompare(String(ib));
      }
      return Number(a.getAttribute('data-index')) - Number(b.getAttribute('data-index'));
    });
    ordered.forEach(function(row){ runsContainer.appendChild(row); });
  }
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
      if (ok && themeFamily.value) ok = item.themeFamily === themeFamily.value;
      if (ok && anovMode.value) ok = item.anovMode === anovMode.value;
      if (ok && pageFilter.value) ok = pageFilter.value === 'multi' ? (item.pages || 1) > 1 : (item.pages || 1) <= 1;
      if (ok && processFilter.value) {
        if (processFilter.value === 'warn') ok = (item.warningCount || 0) > 0;
        else if (processFilter.value === 'repair') ok = (item.repairRounds || 0) > 0;
        else if (processFilter.value === 'p0') ok = !!(item.probe && (item.probe.p0 || []).length);
        else if (processFilter.value === 'attempts') ok = (item.attempts || 0) > 1;
      }
      if (ok && term) ok = String(row.getAttribute('data-search') || '').indexOf(term) >= 0;
      row.hidden = !ok;
      if (ok) show += 1;
    });
    applySorting();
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
  themeFamily.addEventListener('change', apply);
  anovMode.addEventListener('change', apply);
  pageFilter.addEventListener('change', apply);
  processFilter.addEventListener('change', apply);
  sortSelect.addEventListener('change', apply);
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
  var mShot = document.getElementById('m-shot');
  var tabButtons = Array.prototype.slice.call(document.querySelectorAll('.tab-btn'));
  var panels = Array.prototype.slice.call(document.querySelectorAll('.panel'));

  function tab(name){
    tabButtons.forEach(function(btn){
      var active = btn.getAttribute('data-tab') === name;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    panels.forEach(function(panel){ panel.hidden = panel.getAttribute('data-panel') !== name; });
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
    var anovCls = scoreClass(item.anovScore);
    var head = '<div class="score-hero ' + cls + '"><b>' + fmt(item.score) + '</b><div><span class="score-grade">' + escapeHtml(item.grade || '未评分') + '</span><span>screen-score · ' + escapeHtml(item.decisionLabel || '—') + '</span></div></div>';
    var anovHead = '<div class="score-hero is-anov ' + anovCls + '"><b>' + fmt(item.anovScore) + '</b><div><span class="score-grade">' + escapeHtml(item.anovGrade || '未评分') + '</span><span>Anov · 覆盖 ' + escapeHtml(item.anovCoverage == null ? '—' : item.anovCoverage + '%') + ' · ' + escapeHtml(item.anovModeText || item.anovMode || '未记录') + '</span></div></div>';
    var dual = '<div class="dual-score">' + head + anovHead + '</div>';
    var blocking = (item.blockingCodes || []).length
      ? '<div class="score-section"><h5>阻断码</h5><div class="block-codes">' + item.blockingCodes.map(function(code){ return '<span class="block-code">' + escapeHtml(code) + '</span>'; }).join('') + '</div></div>'
      : '';
    var reasons = (item.reasons || []).length
      ? '<div class="score-section"><h5>screen-score 评分理由</h5><ul>' + item.reasons.map(function(line){ return '<li>' + escapeHtml(line) + '</li>'; }).join('') + '</ul></div>'
      : '<div class="score-section"><h5>screen-score 评分理由</h5><p class="muted">暂无评分理由。</p></div>';
    var repairs = (item.repairInstructions || []).length
      ? '<div class="score-section"><h5>修复建议</h5><ol>' + item.repairInstructions.map(function(line){ return '<li><b>' + escapeHtml(line.code || '') + '</b> ' + escapeHtml(line.action || '') + (line.target ? '（' + escapeHtml(line.target) + '）' : '') + '</li>'; }).join('') + '</ol></div>'
      : '';
    var dims = (item.anovDimensions || []).length
      ? '<div class="score-section"><h5>Anov 十维评分</h5><table class="dim-table"><thead><tr><th>维度</th><th>权重</th><th>原始分</th><th>折算</th><th>依据</th></tr></thead><tbody>'
        + item.anovDimensions.map(function(dim){
          return '<tr><td>' + escapeHtml(dim.name) + '</td><td>' + escapeHtml(dim.weight) + '</td><td>' + (dim.raw == null ? 'N/A' : escapeHtml(dim.raw)) + '</td><td>' + (dim.weighted == null ? '—' : escapeHtml(dim.weighted)) + '</td><td>' + escapeHtml(dim.rationale || '') + '</td></tr>';
        }).join('')
        + '</tbody></table>'
        + ((item.anovRecommendations || []).length ? '<h5 class="dim-sub">Anov 改进建议</h5><ol>' + item.anovRecommendations.map(function(line){ return '<li>' + escapeHtml(line) + '</li>'; }).join('') + '</ol>' : '')
        + '</div>'
      : '<div class="score-section"><h5>Anov 十维评分</h5><p class="muted">尚未运行 anov-screen-evaluator。</p></div>';
    var revision = item.revision
      ? '<div class="score-section"><h5>二次修改</h5><p class="muted">screen-score ' + fmt(revision.before?.screen) + ' → ' + fmt(revision.after?.screen) + '（' + fmt(revision.delta?.screen) + '）· Anov ' + fmt(revision.before?.anov) + ' → ' + fmt(revision.after?.anov) + '（' + fmt(revision.delta?.anov) + '）</p><p class="muted">v1/v2 截图与 spec 见「文件」页签。</p></div>'
      : '';
    var warnings = item.warnings || [];
    var repairRounds = item.repair && item.repair.rounds ? item.repair.rounds : [];
    var process = '<div class="score-section"><h5>生成过程</h5><dl class="process-grid">'
      + '<div><dt>尝试次数</dt><dd>' + fmt(item.attempts) + '</dd></div>'
      + '<div><dt>REPAIR 轮次</dt><dd>' + fmt(repairRounds.length) + '</dd></div>'
      + '<div><dt>WARNING</dt><dd>' + fmt(warnings.length || item.warningCount || 0) + '</dd></div>'
      + (item.costUsd != null ? '<div><dt>成本 costUsd</dt><dd>' + escapeHtml(item.costText || fmtCost(item.costUsd)) + '</dd></div>' : '')
      + '</dl>'
      + (warnings.length ? '<p class="muted">warning：' + escapeHtml(warnings.slice(0, 6).join('；')) + '</p>' : '')
      + (repairRounds.length ? '<p class="muted">repair：' + repairRounds.map(function(r){ return '#' + escapeHtml(r.round) + ' ' + (r.after && r.after.ok ? '修复成功' : '未通过') + ' · ' + escapeHtml(((r.durationMs || 0) / 1000).toFixed(1)) + 's · ' + escapeHtml((r.tokens && r.tokens.total) || 0) + ' tokens'; }).join('；') + '</p>' : '')
      + '</div>';
    var probe = item.probe;
    var probeSection = '<div class="score-section"><h5>视觉探针</h5>'
      + (probe
        ? '<div class="probe-chips">' + (probe.detected || []).map(function(code){ return '<span class="block-code">' + escapeHtml(code) + '</span>'; }).join('') + (probe.p0 || []).map(function(hit){ return '<span class="block-code">P0 ' + escapeHtml(hit.code || hit) + '</span>'; }).join('') + '</div>'
          + '<p class="muted">来源：' + escapeHtml(probe.source || 'probe') + (probe.mode ? ' · ' + escapeHtml(probe.mode) : '') + (probe.candidateCodes && probe.candidateCodes.length ? ' · 候选码 ' + escapeHtml(probe.candidateCodes.join(' / ')) : '') + '</p>'
        : '<p class="muted">尚未采集视觉探针。</p>')
      + '</div>';
    var usage = '<div class="score-section"><h5>生成用量</h5><dl class="token-grid">'
      + '<div><dt>耗时</dt><dd>' + escapeHtml(item.durationText || '—') + '</dd></div>'
      + '<div><dt>总 TOKEN</dt><dd>' + escapeHtml(item.tokensText || '—') + '</dd></div>'
      + '<div><dt>成本</dt><dd>' + escapeHtml(item.costUsd == null ? '—' : (item.costText || fmtCost(item.costUsd))) + '</dd></div>'
      + '<div><dt>轮次</dt><dd>' + fmt((item.tokenDetail || {}).turns) + '</dd></div>'
      + '<div><dt>渲染</dt><dd>' + (item.renderMs != null ? escapeHtml(item.renderMs) + 'ms' : '—') + '</dd></div>'
      + '</dl>' + tokenGrid(item.tokenDetail) + '</div>';
    var gate = item.gateText
      ? '<details class="score-section"><summary>screen-score gate.json 原始回执</summary><pre>' + escapeHtml(item.gateText) + '</pre></details>'
      : '';
    var anovRaw = item.anovReportText
      ? '<details class="score-section"><summary>Anov evaluation-report.json 原始回执</summary><pre>' + escapeHtml(item.anovReportText) + '</pre></details>'
      : '';
    return dual + dims + revision + probeSection + process + blocking + reasons + repairs + usage + gate + anovRaw;
  }
  function fileList(item){
    var defs = [
      ['requirement', 'requirement.md', 'text', item.requirementText, '原始需求'],
      ['spec', 'screen.json', 'text', item.specText, '生成输入'],
      ['report', 'score/report.md', 'text', item.reportText, 'screen-score 报告'],
      ['scoreInput', 'score/scores.json', 'text', item.scoreInputText, 'screen-score 定分'],
      ['gate', 'score/gate.json', 'text', item.gateText, 'screen-score 回执'],
      ['anovReport', 'score-anov/report.json', 'text', item.anovReportText, 'Anov 评分报告'],
      ['anovHtml', 'score-anov/report.html', 'link', '', 'Anov HTML 报告'],
      ['revision', 'revision/revision.json', 'text', item.revisionText, '二次修改对比'],
      ['meta', 'meta.json', 'text', item.metaText, '运行元数据'],
      ['screenshot', 'screenshot.png', 'image', '', '全尺寸截图'],
      ['dist', 'dist/index.html', 'dist', '', '可交互成片'],
    ];
    var artifactKeys = { requirement: 'requirement', spec: 'spec', report: 'report', scoreInput: 'scoreInput', gate: 'gate', anovReport: 'anovReport', anovHtml: 'anovHtml', screenshot: 'screenshot', dist: 'html', revision: 'revision' };
    (item.pageShots || []).forEach(function(shot){
      defs.push(['screenshotP' + shot.page, 'screenshot-p' + shot.page + '.png', 'image', '', '逐页截图 · ' + (shot.label || ('P' + shot.page))]);
    });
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
    if (kind === 'dist') { window.open(item.files.dist, '_blank', 'noopener'); return; }
    if (kind === 'link') { window.open(item.files[key], '_blank', 'noopener'); return; }
    if (kind === 'image') {
      var imgSrc = key === 'screenshot' ? item.files.screenshot : (item.files[key] || item.files.screenshot);
      mFilePreview.innerHTML = '<img class="shot-preview" src="' + escapeHtml(imgSrc) + '" alt="截图"/>';
      return;
    }
    var map = { requirement: item.requirementText, spec: item.specText, report: item.reportText, scoreInput: item.scoreInputText, gate: item.gateText, anovReport: item.anovReportText, revision: item.revisionText, meta: item.metaText };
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
    mScore.innerHTML = '<b>' + fmt(item.score) + '</b><small>screen-score · ' + escapeHtml(item.grade || (item.status === 'done' ? '未评分' : '待完成')) + '</small>'
      + '<span class="score-anov">Anov ' + fmt(item.anovScore) + ' · ' + escapeHtml(item.anovGrade || (item.status === 'done' ? '未评分' : '待完成')) + (item.anovCoverage == null ? '' : ' · 覆盖 ' + escapeHtml(item.anovCoverage + '%')) + ' · ' + escapeHtml(item.anovModeText || '未记录') + '</span>';
    mMeta.innerHTML = [
      metaRow('耗时', item.durationText),
      metaRow('TOKEN', item.tokensText),
      metaRow('成本', item.costUsd == null ? '—' : (item.costText || fmtCost(item.costUsd))),
      metaRow('结论', item.decisionLabel),
      metaRow('模型', item.model || '—'),
      metaRow('提交', (item.skill?.commit || item.commit || '—') + (item.skill?.version ? ' · v' + item.skill.version : '')),
      metaRow('渲染', item.renderMs != null ? item.renderMs + 'ms' : '—'),
      metaRow('主题', item.themeLabel || item.theme || '—'),
      metaRow('标题风格', item.titleStyle || '—'),
      metaRow('页数 / 组件', (item.pages || 1) + ' 页 · ' + (item.components || 0) + ' 组件'),
      metaRow('尝试 / REPAIR', (item.attempts == null ? '—' : item.attempts) + ' / ' + ((item.repair && item.repair.rounds) ? item.repair.rounds.length : 0)),
      metaRow('WARNING', String(item.warningCount || 0)),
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
    if (item.available && item.available.screenshot) {
      var href = item.available.dist ? item.files.dist : item.files.screenshot;
      var hint = item.available.dist ? '点击打开真实产物 ↗' : '点击查看原图 ↗';
      var gallery = (item.pageShots || []).filter(function(shot){ return item.available && item.available['screenshotP' + shot.page]; });
      var galleryHtml = gallery.length
        ? '<div class="page-shots">' + gallery.map(function(shot){
          return '<a class="page-shot" href="' + escapeHtml(item.files['screenshotP' + shot.page]) + '" target="_blank" rel="noopener">'
            + '<img src="' + escapeHtml(item.files['screenshotP' + shot.page]) + '" alt="' + escapeHtml(shot.label || ('第 ' + shot.page + ' 页')) + '" loading="lazy"/>'
            + '<span>' + escapeHtml(shot.label || ('第 ' + shot.page + ' 页')) + (shot.probe && (shot.probe.p0 || []).length ? ' · <em class="page-p0">P0 ' + escapeHtml(shot.probe.p0.length) + '</em>' : '') + '</span></a>';
        }).join('') + '</div>'
        : '';
      mShot.innerHTML = '<a class="shot-link" href="' + escapeHtml(href) + '" target="_blank" rel="noopener">'
        + '<img src="' + escapeHtml(item.files.screenshot) + '" alt="成片截图"/>'
        + '<span class="shot-hint">' + hint + '</span></a>' + galleryHtml;
    }
    else {
      mShot.innerHTML = '<div class="shot-empty">尚未生成成片截图。</div>';
    }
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
    try { if (location.hash) history.replaceState(null, '', location.pathname + location.search); } catch (err) { /* ignore */ }
  }
  document.getElementById('m-close').addEventListener('click', close);
  modal.addEventListener('click', function(event){ if (event.target === modal) close(); });
  document.addEventListener('keydown', function(event){ if (event.key === 'Escape' && modal.classList.contains('is-open')) close(); });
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
  document.addEventListener('click', function(event){
    var target = event.target && event.target.closest ? event.target.closest('[data-open-id]') : null;
    if (target) { event.preventDefault(); openById(target.getAttribute('data-open-id')); }
  });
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
