/**
 * 大屏样式。所有颜色走 CSS 变量，由主题注入到 :root。
 * 尺寸全部按 1920×1080 的舞台坐标写死，外部只做整体缩放。
 */

export const SCREEN_CSS = `
*{box-sizing:border-box}
html,body{margin:0;width:100%;height:100%;background:#02060e;overflow:hidden}
body{font-family:var(--font);color:var(--text);-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}
#viewport{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:radial-gradient(120% 120% at 50% 0%, #071223 0%, #02060e 60%)}
#stage{position:relative;flex:none;width:1920px;height:1080px;transform-origin:center center;overflow:hidden;
  background:
    radial-gradient(1100px 620px at 50% -8%, var(--glow), transparent 62%),
    radial-gradient(900px 600px at 8% 110%, var(--glow), transparent 55%),
    linear-gradient(150deg, var(--bg) 0%, var(--bg-2) 48%, var(--bg) 100%)}
#stage::before{content:"";position:absolute;inset:0;pointer-events:none;
  background-image:
    linear-gradient(var(--grid) 1px, transparent 1px),
    linear-gradient(90deg, var(--grid) 1px, transparent 1px),
    repeating-linear-gradient(0deg, rgba(160,220,255,.022) 0 1px, transparent 1px 4px);
  background-size:56px 56px, 56px 56px, auto;
  -webkit-mask-image:radial-gradient(ellipse at 50% 42%, #000 24%, transparent 82%);
  mask-image:radial-gradient(ellipse at 50% 42%, #000 24%, transparent 82%)}
#stage::after{content:"";position:absolute;inset:0;pointer-events:none;
  background:radial-gradient(ellipse at 50% 50%, transparent 52%, rgba(0,0,0,.42) 100%)}
body[data-mode="light"] #viewport{background:#dbe6f3}
body[data-mode="light"] #stage::after{background:none}
body[data-mode="light"] #stage::before{background-image:
  linear-gradient(var(--grid) 1px, transparent 1px),
  linear-gradient(90deg, var(--grid) 1px, transparent 1px)}
/* 状态切换可以整块换布局，组件统一挂在这一层里；尺寸与舞台一致，绝对坐标不变 */
.screen-widgets{position:absolute;inset:0}

/* ---------- 顶部 ---------- */
.screen-header{position:absolute;left:24px;right:24px;top:14px;height:80px;z-index:3}
.title-wrap{position:absolute;left:50%;top:0;width:920px;transform:translateX(-50%);text-align:center}
.title-wrap h1{margin:0;font-family:var(--font-serif);font-size:42px;line-height:1.05;font-weight:700;letter-spacing:6px;
  background:linear-gradient(180deg, #ffffff 8%, var(--accent) 92%);
  -webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 0 18px var(--glow))}
.title-wrap p{margin:8px 0 0;font-size:13px;letter-spacing:5px;color:var(--text-2);opacity:.9}
.title-wrap::after{content:"";display:block;margin:10px auto 0;width:520px;height:1px;
  background:linear-gradient(90deg, transparent, var(--accent), transparent);opacity:.8}
.hud{position:absolute;top:9px;display:flex;align-items:center;gap:10px;max-width:440px;font-size:13px;
  letter-spacing:1px;color:var(--text-2);white-space:nowrap;overflow:hidden}
.hud-left{left:6px}
.hud-right{right:6px;justify-content:flex-end}
.hud-date{color:var(--text-2);font-variant-numeric:tabular-nums;letter-spacing:.6px}
.hud-weather{display:inline-flex;align-items:center;gap:8px;min-width:0}
#hud-left,#hud-location,#hud-right,#hud-weather{overflow:hidden;text-overflow:ellipsis;min-width:0}
.hud .sep{width:1px;height:12px;flex:none;background:var(--border)}
.hud b{color:var(--text);font-weight:600;font-variant-numeric:tabular-nums}
.header-band{position:absolute;left:24px;right:24px;top:98px;height:1px;
  background:linear-gradient(90deg, transparent, var(--border) 14%, var(--accent) 50%, var(--border) 86%, transparent);opacity:.85}
.header-band::before{content:"";position:absolute;left:50%;top:-1px;transform:translateX(-50%);width:460px;height:3px;
  background:linear-gradient(90deg, transparent, var(--accent), transparent);filter:blur(1px);opacity:.9}

/* ---------- 状态控件 ---------- */
[hidden]{display:none!important}
.state-controls{position:absolute;left:6px;top:42px;display:flex;align-items:center;flex-wrap:wrap;row-gap:6px;
  gap:10px;max-width:560px;z-index:4}
.seg{display:flex;gap:2px;padding:3px;border:1px solid var(--border);border-radius:999px;background:rgba(255,255,255,.03)}
.seg-btn{height:26px;padding:0 12px;border:0;border-radius:999px;background:transparent;color:var(--text-2);
  font-family:inherit;font-size:12px;letter-spacing:.4px;cursor:pointer;white-space:nowrap;
  transition:color .2s ease, background .2s ease, box-shadow .2s ease}
.seg-btn:hover{color:var(--text)}
.seg-btn.is-active{color:#06131f;font-weight:700;background:linear-gradient(135deg, var(--accent), var(--accent-2));
  box-shadow:0 0 16px var(--glow)}
.scope-chip{display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 10px;border:1px solid var(--border);
  border-radius:999px;color:var(--accent);font-size:12px;letter-spacing:.4px;background:rgba(255,255,255,.04);white-space:nowrap}
.scope-chip::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--accent);box-shadow:0 0 8px var(--accent)}
.state-back{height:24px;padding:0 10px;border:1px solid var(--border);border-radius:4px;background:rgba(255,255,255,.03);
  color:var(--accent);font-family:inherit;font-size:11.5px;letter-spacing:.3px;cursor:pointer;white-space:nowrap}
.state-back:hover{background:rgba(255,255,255,.09)}
.w.is-hidden{display:none}
.rank-row[data-drill-value]{cursor:pointer;border-radius:4px;transition:background .2s ease}
.rank-row[data-drill-value]:hover{background:rgba(255,255,255,.045)}
.rank-row[data-drill-value]:hover .rank-name{color:var(--text)}
.rank-row[data-drill-value]:focus-visible{outline:2px solid var(--focus);outline-offset:-2px;background:rgba(255,255,255,.055)}
.seg-btn:focus-visible,.state-back:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
.w-map.is-drillable canvas{cursor:pointer}
body[data-mode="light"] .seg{background:rgba(15,23,42,.03)}
body[data-mode="light"] .seg-btn.is-active{color:#fff}
body[data-mode="light"] .scope-chip,
body[data-mode="light"] .state-back{background:rgba(15,23,42,.03)}

/* ---------- 面板 ---------- */
.w{position:absolute;border:1px solid var(--border);border-radius:12px;overflow:hidden;
  background:linear-gradient(160deg, var(--panel), var(--panel-2));
  box-shadow:
    inset 0 1px 0 rgba(170,230,255,.10),
    inset 0 0 46px rgba(0,0,0,.16),
    0 24px 48px -34px #000,
    0 8px 24px rgba(0,0,0,.18);
  -webkit-backdrop-filter:blur(14px) saturate(1.15);
  backdrop-filter:blur(14px) saturate(1.15);
  transition:border-color .25s ease, box-shadow .25s ease;
  animation:rise .6s cubic-bezier(.16,1,.3,1) both}
.w:hover{border-color:var(--accent);box-shadow:
  inset 0 1px 0 rgba(170,230,255,.14),
  inset 0 0 46px rgba(0,0,0,.16),
  0 0 22px var(--glow),
  0 8px 24px rgba(0,0,0,.22)}
.w::before{content:"";position:absolute;inset:0;pointer-events:none;
  background:linear-gradient(180deg, var(--glow), transparent 34%);opacity:.35}
.w::after{content:"";position:absolute;left:14px;right:14px;top:0;height:1px;pointer-events:none;
  background:linear-gradient(90deg, transparent, var(--accent), transparent);opacity:.32}
.w-title{position:absolute;left:0;right:0;top:0;height:38px;display:flex;align-items:center;gap:9px;padding:0 14px;
  font-family:var(--font-serif);font-size:15px;font-weight:600;letter-spacing:1.2px;color:var(--text);
  border-bottom:1px solid var(--border);
  background:linear-gradient(90deg, rgba(255,255,255,.05), transparent 60%)}
.w-title::before{content:"";width:3px;height:12px;flex:none;border-radius:1px;
  background:linear-gradient(180deg, var(--accent), var(--accent-2));box-shadow:0 0 10px var(--accent)}
#stage[data-title-style="underline"] .w-title::before{width:22px;height:2px;border-radius:2px;box-shadow:none;
  background:linear-gradient(90deg, var(--accent), transparent)}
#stage[data-title-style="capsule"] .w-title::before{display:none}
#stage[data-title-style="capsule"] .w-title span{padding:2px 10px;border:1px solid var(--border);border-radius:999px;
  background:rgba(255,255,255,.045);font-size:13px;letter-spacing:1px}
.w-title span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.w-index{flex:none;font-family:var(--font-num);font-style:normal;font-size:10px;font-weight:600;
  letter-spacing:1px;color:var(--muted);padding:1px 5px;border:1px solid var(--border);border-radius:2px;
  background:rgba(255,255,255,.035);font-variant-numeric:tabular-nums}
.w-body{position:absolute;left:10px;right:10px;top:46px;bottom:8px;overflow:hidden}
.w.no-title .w-body{top:10px}
.w.bare{background:none;border:0;box-shadow:none}
.w.bare::before,.w.bare .w-corner{display:none}
.w-corner{display:none;position:absolute;width:12px;height:12px;border:1px solid var(--accent);opacity:.9;pointer-events:none;z-index:2}
.w-corner.tl{left:0;top:0;border-right:0;border-bottom:0}
.w-corner.tr{right:0;top:0;border-left:0;border-bottom:0}
.w-corner.bl{left:0;bottom:0;border-right:0;border-top:0}
.w-corner.br{right:0;bottom:0;border-left:0;border-top:0}
.echart{width:100%;height:100%}
.pie-wrap{height:100%;display:flex;align-items:center;gap:6px}
.pie-wrap .echart{flex:1;min-width:0;height:100%}
.pie-wrap.is-stacked{flex-direction:column;align-items:stretch;gap:4px}
.pie-wrap.is-stacked .echart{flex:1;width:100%;height:auto;min-height:56px}
.pie-wrap.is-stacked .pie-legend{width:100%;flex:none;max-height:calc(100% - 56px);overflow-y:auto;
  display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2px 10px;justify-content:stretch}
/* 126px 固定宽会把「基础平台研发交付团队」这类长名截断成「基础平台研…」，
   看起来像数据缺失；随面板放宽，窄面板仍保留最小可用宽度 */
.pie-legend{list-style:none;margin:0;padding:0 2px 0 0;width:clamp(126px, 34%, 200px);flex:none;max-height:100%;overflow-y:auto;
  display:flex;flex-direction:column;justify-content:center;justify-content:safe center;gap:8px;font-size:11px;color:var(--text-2)}
.pie-legend li{display:flex;align-items:center;gap:7px;min-width:0}
.pie-legend i{width:8px;height:8px;border-radius:2px;flex:none}
.pie-legend span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pie-legend b{margin-left:auto;color:var(--text);font-weight:600;font-variant-numeric:tabular-nums}
.placeholder{height:100%;display:flex;align-items:center;justify-content:center;color:var(--muted);font-size:13px}
body[data-mode="light"] .w{box-shadow:
  inset 0 1px 0 rgba(255,255,255,.85),
  0 24px 48px -34px rgba(15,23,42,.32),
  0 8px 22px rgba(15,23,42,.07),
  0 0 0 1px rgba(15,23,42,.03)}
body[data-mode="light"] .w:hover{box-shadow:inset 0 1px 0 rgba(255,255,255,.95), 0 0 18px rgba(37,99,235,.16), 0 8px 22px rgba(15,23,42,.09)}
body[data-mode="light"] .w-index{background:rgba(15,23,42,.04)}
body[data-mode="light"] .w-kpi{background:linear-gradient(150deg, #fff, rgba(255,255,255,.68))}
body[data-mode="light"] .w-kpi:hover{background:linear-gradient(150deg, color-mix(in srgb, var(--accent) 10%, #fff), #fff)}
body[data-mode="light"] .rank-row[data-drill-value]:hover{background:rgba(15,23,42,.05)}
body[data-mode="light"] .rank-row[data-drill-value]:focus-visible{background:rgba(15,23,42,.06)}
body[data-mode="light"] .w-title{background:linear-gradient(90deg, rgba(37,99,235,.07), transparent 60%)}
body[data-mode="light"] .title-wrap h1{filter:none;background:linear-gradient(180deg, #0f172a 10%, var(--accent) 96%);
  -webkit-background-clip:text;background-clip:text;color:transparent}
body[data-mode="light"] .kpi-value b{text-shadow:none}
body[data-mode="light"] .kpi-delta.is-good{color:#059669}
body[data-mode="light"] .kpi-delta.is-bad{color:#dc2626}
body[data-mode="light"] .kpi.tone-danger .kpi-value b{color:#dc2626}
body[data-mode="light"] .kpi.tone-warning .kpi-value b{color:#d97706}
body[data-mode="light"] .kpi.tone-success .kpi-value b{color:#059669}
body[data-mode="light"] .rank-row:nth-child(1) .rank-no{color:#fff}
body[data-mode="light"] .rank-row:nth-child(2) .rank-no,
body[data-mode="light"] .rank-row:nth-child(3) .rank-no{background:rgba(15,23,42,.06)}
body[data-mode="light"] .tl-time{background:rgba(15,23,42,.05)}
body[data-mode="light"] .rank-bar,
body[data-mode="light"] .progress-bar{background:rgba(15,23,42,.08)}
body[data-mode="light"] .status-card,
body[data-mode="light"] .list-item{background:rgba(15,23,42,.022)}
body[data-mode="light"] .flow-node{background:linear-gradient(160deg, #fff, rgba(255,255,255,.7))}
body[data-mode="light"] .tbl-row{border-bottom-color:rgba(15,23,42,.06)}
body[data-mode="light"] .tbl-row:nth-child(odd){background:rgba(15,23,42,.022)}
body[data-mode="light"] .tbl-head{background:linear-gradient(90deg, rgba(37,99,235,.07), transparent 70%)}

/* ---------- KPI（对齐手写版：标签置顶 + 大号数字 + 涨跌胶囊 + 左侧强调条） ---------- */
.w-kpi{border-radius:6px;
  background:linear-gradient(150deg, rgba(255,255,255,.055), rgba(255,255,255,.012));
  transition:border-color .25s ease, box-shadow .25s ease, background .25s ease}
.w-kpi:hover{border-color:color-mix(in srgb, var(--accent) 45%, transparent);
  background:linear-gradient(150deg, color-mix(in srgb, var(--accent) 13%, transparent), rgba(255,255,255,.02))}
.w-kpi .w-corner{display:none}
.w-kpi .w-body{left:0;right:0;top:0;bottom:0}
.kpi{position:relative;height:100%;display:flex;flex-direction:column;justify-content:center;gap:7px;
  padding:12px 16px 11px 20px}
.kpi::before{content:"";position:absolute;left:0;top:0;bottom:0;width:2px;
  background:linear-gradient(180deg, var(--accent), transparent);opacity:.85;transition:box-shadow .25s ease}
.w-kpi:hover .kpi::before{box-shadow:0 0 12px var(--glow)}
.kpi-label{font-size:12.5px;color:var(--muted);letter-spacing:.4px;white-space:nowrap;
  overflow:hidden;text-overflow:ellipsis}
.kpi-value{display:flex;align-items:baseline;gap:6px;line-height:1;margin-top:1px}
.kpi-value b{font-family:var(--font-num);font-size:38px;font-weight:700;letter-spacing:.5px;color:var(--text);
  font-variant-numeric:tabular-nums;text-shadow:0 0 22px color-mix(in srgb, var(--accent) 25%, transparent)}
.kpi-unit{font-size:11.5px;color:var(--muted);letter-spacing:.4px}
.kpi-meta{display:flex;align-items:center;gap:8px;font-size:11.5px;color:var(--muted);line-height:16px}
.kpi-delta{padding:1px 6px;border-radius:3px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:.3px}
.kpi-delta.is-good{color:var(--ok);background:color-mix(in srgb, var(--ok) 12%, transparent)}
.kpi-delta.is-bad{color:var(--bad);background:color-mix(in srgb, var(--bad) 12%, transparent)}
.kpi-delta.neutral{color:var(--text-2);background:color-mix(in srgb, var(--text-2) 10%, transparent)}
.kpi-delta-label{color:var(--muted)}
.kpi-spark{height:24px;margin-top:1px;border-radius:3px}
.kpi.tone-danger .kpi-value b{color:var(--bad)}
.kpi.tone-warning .kpi-value b{color:var(--warn)}
.kpi.tone-success .kpi-value b{color:var(--ok)}
.kpi.tone-danger::before{background:linear-gradient(180deg, var(--bad), transparent)}
.kpi.tone-warning::before{background:linear-gradient(180deg, var(--warn), transparent)}
.kpi.tone-success::before{background:linear-gradient(180deg, var(--ok), transparent)}
.kpi.has-spark .kpi-value b{font-size:34px}
.kpi.compact .kpi-value b{font-size:30px}
.kpi.compact{gap:5px;padding:9px 14px 8px 17px}

/* ---------- 排行 ---------- */
/* 行等分容器高度，避免条目少时底部留一大块空白；行高封顶后再把余量分给间距 */
.rank{height:100%;display:flex;flex-direction:column;justify-content:space-between;gap:6px;overflow:hidden}
.rank-row{display:grid;grid-template-columns:22px minmax(64px, 96px) 1fr 62px;gap:9px;align-items:center;font-size:13px;
  flex:1 1 auto;min-height:24px;max-height:52px}
.rank-no{width:20px;height:20px;line-height:20px;text-align:center;border-radius:4px;font-size:11px;font-weight:700;
  color:var(--text-2);background:rgba(255,255,255,.06);font-family:var(--font-num);font-variant-numeric:tabular-nums}
.rank-row:nth-child(1) .rank-no{color:#06131f;background:linear-gradient(135deg, var(--accent), var(--accent-2));
  box-shadow:0 0 12px var(--glow)}
.rank-row:nth-child(2) .rank-no,.rank-row:nth-child(3) .rank-no{color:var(--text);background:rgba(255,255,255,.08);
  border:1px solid var(--border)}
.rank-name{color:var(--text-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rank-bar{height:8px;border-radius:4px;background:rgba(255,255,255,.06);overflow:hidden}
.rank-bar i{display:block;height:100%;border-radius:4px;background:linear-gradient(90deg, var(--accent), var(--accent-2));
  transform-origin:left center;animation:grow .8s cubic-bezier(.16,1,.3,1) both}
.rank-val{text-align:right;font-family:var(--font-num);font-variant-numeric:tabular-nums;color:var(--text);font-weight:600}

/* ---------- 表格 ---------- */
.tbl{height:100%;display:flex;flex-direction:column;font-size:13px}
.tbl-head,.tbl-row{display:grid;grid-template-columns:var(--cols);gap:8px;padding:0 10px;align-items:center}
.tbl-head{height:32px;flex:none;color:var(--text-2);font-size:12px;letter-spacing:.6px;
  background:linear-gradient(90deg, rgba(255,255,255,.06), transparent 70%)}
.tbl-cell{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tbl-cell.is-num{font-family:var(--font-num);font-variant-numeric:tabular-nums}
.tbl-scroll{flex:1;overflow:hidden;position:relative}
.tbl-track{animation:scrollUp var(--dur, 12s) linear infinite}
.tbl-row{height:30px;border-bottom:1px solid rgba(255,255,255,.045);color:var(--text)}
.tbl-row:nth-child(odd){background:rgba(255,255,255,.015)}
.tbl-track:hover{animation-play-state:paused}
.tbl-group{height:30px;display:flex;align-items:center;justify-content:space-between;padding:0 10px;
  color:var(--accent);font-size:12px;letter-spacing:.5px;background:rgba(255,255,255,.035)}
.tbl-group i{font-style:normal;color:var(--muted);font-variant-numeric:tabular-nums}
.tbl-row.hl-bad{background:var(--bad-soft);box-shadow:inset 2px 0 0 var(--bad)}
.tbl-row.hl-warn{background:rgba(251,191,36,.08);box-shadow:inset 2px 0 0 var(--warn)}
.tbl-row.hl-ok{background:rgba(52,211,153,.08);box-shadow:inset 2px 0 0 var(--ok)}

/* ---------- 进度 ---------- */
.progress{height:100%;display:flex;flex-direction:column;gap:8px;overflow:hidden;padding:2px 2px 0}
.progress-row{display:flex;flex-direction:column;gap:4px}
.progress-top{display:flex;justify-content:space-between;font-size:12px;line-height:16px;color:var(--text-2)}
.progress-top b{color:var(--text);font-weight:600;font-variant-numeric:tabular-nums}
.progress-bar{height:6px;border-radius:4px;background:rgba(255,255,255,.06);overflow:hidden}
.progress-bar i{display:block;height:100%;border-radius:4px;background:linear-gradient(90deg, var(--accent), var(--accent-2));
  transform-origin:left center;animation:grow .9s cubic-bezier(.16,1,.3,1) both}

/* ---------- 时间轴 ---------- */
.timeline{height:100%;overflow:hidden;position:relative;padding-left:15px}
.timeline::before{content:"";position:absolute;left:4px;top:8px;bottom:8px;width:1px;background:var(--border)}
.tl-item{position:relative;padding:0 0 14px 0;font-size:13px;line-height:1.5}
.tl-item::before{content:"";position:absolute;left:-15px;top:5px;width:7px;height:7px;border-radius:50%;
  background:var(--muted);box-shadow:0 0 0 3px rgba(255,255,255,.03)}
.tl-item.done::before{background:var(--accent)}
.tl-item.active::before{background:var(--accent-2);box-shadow:0 0 12px var(--accent-2)}
.tl-item.error::before{background:var(--bad);box-shadow:0 0 12px var(--bad-glow)}
.tl-time{display:inline-block;color:var(--text-2);font-size:11px;margin-right:9px;padding:0 6px;line-height:16px;
  border-radius:3px;background:rgba(255,255,255,.045);font-variant-numeric:tabular-nums}
.tl-text{color:var(--text)}

/* ---------- 状态 ---------- */
.status-grid{display:grid;grid-template-columns:repeat(var(--cols,2), minmax(0,1fr));gap:10px;height:100%;overflow:hidden}
.status-card{--state-color:var(--muted);position:relative;border:1px solid var(--border);border-radius:8px;padding:9px 12px;
  display:flex;flex-direction:column;gap:5px;background:rgba(255,255,255,.022);overflow:hidden}
.status-card::before{content:"";position:absolute;left:0;top:10%;bottom:10%;width:2px;border-radius:2px;
  background:var(--state-color);box-shadow:0 0 10px var(--state-color);opacity:.9}
.status-line{display:flex;align-items:center;gap:8px;min-width:0}
.status-card .dot{width:7px;height:7px;border-radius:50%;background:var(--state-color);box-shadow:0 0 8px var(--state-color);flex:none}
.status-name{font-size:13px;color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.status-pill{margin-left:auto;flex:none;font-size:10px;letter-spacing:.3px;padding:0 6px;line-height:16px;border-radius:999px;
  color:var(--state-color);border:1px solid color-mix(in srgb, var(--state-color) 38%, transparent);
  background:color-mix(in srgb, var(--state-color) 10%, transparent)}
.status-detail{font-size:11px;color:var(--text-2);padding-left:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.s-online,.s-running{--state-color:var(--ok)}
.s-running{--state-color:var(--accent)}
.s-warning{--state-color:var(--warn)}
.s-error{--state-color:var(--bad)}
.s-offline,.s-idle{--state-color:#64748b}

/* ---------- 列表 ---------- */
.list{height:100%;overflow:hidden;display:flex;flex-direction:column;gap:8px}
.list-item{display:grid;grid-template-columns:58px 1fr;gap:9px;align-items:center;font-size:13px;
  padding:7px 10px;border-left:2px solid var(--accent);border-radius:0 4px 4px 0;
  background:rgba(255,255,255,.022)}
.list-item .t{color:var(--text-2);font-size:11px;font-variant-numeric:tabular-nums}
.list-item .x{color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.list-item.critical{border-left-color:var(--bad);background:var(--bad-soft)}
.list-item.major{border-left-color:#fb923c;background:rgba(251,146,60,.07)}
.list-item.minor{border-left-color:var(--warn)}
.list-item.info{border-left-color:var(--accent)}

/* ---------- 流程 ---------- */
.flow{height:100%;overflow:hidden}
.flow.is-horizontal{display:flex;align-items:center;justify-content:center;gap:26px}
.flow.is-vertical{display:flex;flex-direction:column;gap:22px}
.flow-node{--state-color:var(--accent);position:relative;min-width:0;min-height:78px;
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding:11px 10px;
  border:1px solid var(--border);border-radius:9px;text-align:center;
  background:linear-gradient(160deg, rgba(255,255,255,.05), rgba(255,255,255,.012))}
.flow.is-horizontal .flow-node{flex:1 1 0}
.flow.is-vertical .flow-node{min-height:44px;flex-direction:row;justify-content:flex-start;text-align:left;padding:8px 12px}
.flow-node::before{content:"";position:absolute;left:50%;top:0;width:38%;height:2px;border-radius:2px;
  transform:translateX(-50%);background:var(--state-color);box-shadow:0 0 10px var(--state-color);opacity:.9}
.flow.is-vertical .flow-node::before{left:0;top:14%;bottom:14%;width:2px;height:auto;transform:none}
.flow.is-horizontal .flow-node:not(:last-child)::after{content:"";position:absolute;right:-19px;top:50%;width:9px;height:9px;
  border-top:1.5px solid var(--muted);border-right:1.5px solid var(--muted);transform:translateY(-50%) rotate(45deg);opacity:.75}
.flow.is-vertical .flow-node:not(:last-child)::after{content:"";position:absolute;left:22px;bottom:-16px;width:9px;height:9px;
  border-right:1.5px solid var(--muted);border-bottom:1.5px solid var(--muted);transform:rotate(45deg);opacity:.75}
.flow-idx{flex:none;font-family:var(--font-num);font-size:10px;line-height:16px;padding:0 6px;border-radius:999px;
  color:var(--state-color);background:color-mix(in srgb, var(--state-color) 12%, transparent)}
.flow-text{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1}
.flow.is-horizontal .flow-text{align-items:center;flex:none;width:100%}
.flow-name{font-size:13px;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.flow-meta{font-size:11px;color:var(--text-2);font-variant-numeric:tabular-nums;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.flow.is-vertical .flow-meta{margin-left:auto;color:var(--text);font-weight:600;font-size:12px}
.flow-node.s-ok{--state-color:var(--ok)}
.flow-node.s-active{--state-color:var(--accent);
  box-shadow:0 0 0 1px color-mix(in srgb, var(--accent) 35%, transparent), 0 12px 28px -18px var(--accent)}
.flow-node.s-active .flow-idx{animation:pulse 2s ease-in-out infinite}
.flow-node.s-pending{--state-color:#64748b}
.flow-node.s-warn{--state-color:var(--warn)}
.flow-node.s-bad{--state-color:var(--bad)}

/* ---------- 文本 / 自定义 / 图片 ---------- */
.text-block{height:100%;display:flex;flex-direction:column;justify-content:center;line-height:1.65;color:var(--text)}
.text-block.sm{font-size:13px}
.text-block.md{font-size:16px}
.text-block.lg{font-size:21px}
.text-block.xl{font-size:30px;font-weight:700;letter-spacing:2px}
.custom,.custom > svg{width:100%;height:100%;display:block}
.chart-error{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;
  color:var(--muted);font-size:12px;text-align:center;border:1px dashed var(--border);border-radius:4px;padding:8px}
.chart-error small{font-size:10px;color:var(--bad);word-break:break-word;max-width:90%}
.image{width:100%;height:100%;display:block}
.image-placeholder{width:100%;height:100%;display:flex;align-items:center;justify-content:center;letter-spacing:6px;
  color:var(--muted);font-size:12px;border:1px dashed var(--border);border-radius:4px;
  background:linear-gradient(135deg, rgba(255,255,255,.03), transparent)}

/* ---------- 底部 ---------- */
.screen-footer{position:absolute;left:24px;right:24px;bottom:12px;height:16px;display:flex;align-items:center;
  justify-content:space-between;font-size:11px;letter-spacing:1px;color:var(--muted);z-index:2}
.screen-footer::before{content:"";position:absolute;left:0;right:0;top:-6px;height:1px;
  background:linear-gradient(90deg, transparent, var(--border) 20%, var(--border) 80%, transparent);opacity:.6}

/* 首屏之后切状态：只跳过入场动画（面板上升、条状增长），表格滚动等常驻动效保留 */
#stage.is-live .w{animation:none!important;opacity:1!important;transform:none!important}
#stage.is-live .rank-bar i,#stage.is-live .progress-bar i{animation:none!important;transform:none!important}

@keyframes rise{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
@keyframes grow{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.35}}
@keyframes scrollUp{from{transform:translateY(0)}to{transform:translateY(-50%)}}

/* 截图/低端设备：URL 加 ?still（或 ?static）关闭全部装饰动效，保证可复现 */
html.is-still *,html.is-still *::before,html.is-still *::after{
  animation:none!important;transition:none!important}
html.is-still .tbl-track,html.is-still .tbl-track:hover{animation:none!important}
@media (prefers-reduced-motion: reduce){
  *,*::before,*::after{animation-duration:.001ms!important;animation-iteration-count:1!important;
    transition-duration:.001ms!important;scroll-behavior:auto!important}
}
`
