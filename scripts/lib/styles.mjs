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
  background-image:linear-gradient(var(--grid) 1px, transparent 1px),linear-gradient(90deg, var(--grid) 1px, transparent 1px);
  background-size:48px 48px;
  -webkit-mask-image:radial-gradient(ellipse at 50% 42%, #000 24%, transparent 82%);
  mask-image:radial-gradient(ellipse at 50% 42%, #000 24%, transparent 82%)}
#stage::after{content:"";position:absolute;inset:0;pointer-events:none;
  background:radial-gradient(ellipse at 50% 50%, transparent 52%, rgba(0,0,0,.42) 100%)}
body[data-theme="light"] #viewport{background:#dbe6f3}
body[data-theme="light"] #stage::after{background:none}

/* ---------- 顶部 ---------- */
.screen-header{position:absolute;left:24px;right:24px;top:14px;height:80px;z-index:3}
.title-wrap{position:absolute;left:50%;top:0;width:920px;transform:translateX(-50%);text-align:center}
.title-wrap h1{margin:0;font-size:42px;line-height:1.05;font-weight:800;letter-spacing:8px;
  background:linear-gradient(180deg, #ffffff 8%, var(--accent) 92%);
  -webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 0 18px var(--glow))}
.title-wrap p{margin:8px 0 0;font-size:13px;letter-spacing:5px;color:var(--text-2);opacity:.9}
.title-wrap::after{content:"";display:block;margin:10px auto 0;width:520px;height:1px;
  background:linear-gradient(90deg, transparent, var(--accent), transparent);opacity:.8}
.hud{position:absolute;top:8px;display:flex;align-items:center;gap:10px;font-size:13px;letter-spacing:1px;color:var(--text-2)}
.hud-left{left:6px}
.hud-right{right:6px}
.hud .dot{width:7px;height:7px;border-radius:50%;background:var(--ok);box-shadow:0 0 10px var(--ok);animation:pulse 2.2s ease-in-out infinite}
.hud .sep{width:1px;height:12px;background:var(--border)}
.hud b{color:var(--text);font-weight:600;font-variant-numeric:tabular-nums}
.header-band{position:absolute;left:24px;right:24px;top:98px;height:1px;
  background:linear-gradient(90deg, transparent, var(--border) 14%, var(--accent) 50%, var(--border) 86%, transparent);opacity:.85}
.header-band::before{content:"";position:absolute;left:50%;top:-1px;transform:translateX(-50%);width:460px;height:3px;
  background:linear-gradient(90deg, transparent, var(--accent), transparent);filter:blur(1px);opacity:.9}

/* ---------- 面板 ---------- */
.w{position:absolute;border:1px solid var(--border);border-radius:4px;overflow:hidden;
  background:linear-gradient(180deg, var(--panel), var(--panel-2));
  box-shadow:inset 0 0 46px rgba(0,0,0,.18), 0 0 0 1px rgba(255,255,255,.02), 0 8px 24px rgba(0,0,0,.18);
  animation:rise .6s cubic-bezier(.16,1,.3,1) both}
.w::before{content:"";position:absolute;inset:0;pointer-events:none;
  background:linear-gradient(180deg, var(--glow), transparent 34%);opacity:.35}
.w-title{position:absolute;left:0;right:0;top:0;height:38px;display:flex;align-items:center;gap:9px;padding:0 12px;
  font-size:15px;font-weight:600;letter-spacing:1.2px;color:var(--text);
  border-bottom:1px solid var(--border);
  background:linear-gradient(90deg, rgba(255,255,255,.05), transparent 60%)}
.w-title::before{content:"";width:3px;height:14px;border-radius:1px;background:var(--accent);box-shadow:0 0 10px var(--accent)}
.w-title span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.w-body{position:absolute;left:10px;right:10px;top:46px;bottom:8px;overflow:hidden}
.w.no-title .w-body{top:10px}
.w.bare{background:none;border:0;box-shadow:none}
.w.bare::before,.w.bare .w-corner{display:none}
.w-corner{position:absolute;width:9px;height:9px;border:1px solid var(--accent);opacity:.85;pointer-events:none;z-index:2}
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
body[data-theme="light"] .w{box-shadow:0 8px 22px rgba(15,23,42,.07), 0 0 0 1px rgba(15,23,42,.03)}
body[data-theme="light"] .w-title{background:linear-gradient(90deg, rgba(37,99,235,.07), transparent 60%)}
body[data-theme="light"] .title-wrap h1{filter:none;background:linear-gradient(180deg, #0f172a 10%, var(--accent) 96%);
  -webkit-background-clip:text;background-clip:text;color:transparent}
body[data-theme="light"] .kpi-value b{text-shadow:none}
body[data-theme="light"] .kpi-delta.is-good{color:#059669}
body[data-theme="light"] .kpi-delta.is-bad{color:#dc2626}
body[data-theme="light"] .kpi.tone-danger .kpi-value b{color:#dc2626}
body[data-theme="light"] .kpi.tone-warning .kpi-value b{color:#d97706}
body[data-theme="light"] .kpi.tone-success .kpi-value b{color:#059669}
body[data-theme="light"] .rank-bar,
body[data-theme="light"] .progress-bar{background:rgba(15,23,42,.08)}
body[data-theme="light"] .status-card,
body[data-theme="light"] .list-item{background:rgba(15,23,42,.022)}
body[data-theme="light"] .tbl-row{border-bottom-color:rgba(15,23,42,.06)}
body[data-theme="light"] .tbl-row:nth-child(odd){background:rgba(15,23,42,.022)}
body[data-theme="light"] .tbl-head{background:linear-gradient(90deg, rgba(37,99,235,.07), transparent 70%)}

/* ---------- KPI ---------- */
.w-kpi .w-title{height:32px;font-size:13px;letter-spacing:.8px}
.w-kpi .w-body{top:38px;bottom:6px}
.kpi{height:100%;display:flex;flex-direction:column;justify-content:center;gap:6px;padding:0 4px}
.kpi-value{display:flex;align-items:baseline;gap:7px;line-height:1}
.kpi-value b{font-size:38px;font-weight:800;letter-spacing:1px;color:var(--accent);
  font-variant-numeric:tabular-nums;text-shadow:0 0 20px var(--glow)}
.kpi-unit{font-size:13px;color:var(--text-2);letter-spacing:1px}
.kpi-meta{display:flex;align-items:center;gap:9px;font-size:12px;color:var(--text-2);line-height:17px}
.kpi-delta{font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:.3px}
.kpi-delta.is-good{color:var(--ok)}
.kpi-delta.is-bad{color:var(--bad)}
.kpi-delta.neutral{color:var(--text-2)}
.kpi-delta-label{color:var(--muted)}
.kpi-spark{height:30px;margin-top:0}
.kpi.tone-danger .kpi-value b{color:var(--bad)}
.kpi.tone-warning .kpi-value b{color:var(--warn)}
.kpi.tone-success .kpi-value b{color:var(--ok)}
.kpi.has-spark .kpi-value b{font-size:34px}
.kpi.compact .kpi-value b{font-size:32px}

/* ---------- 排行 ---------- */
/* 行等分容器高度，避免条目少时底部留一大块空白；行高封顶后再把余量分给间距 */
.rank{height:100%;display:flex;flex-direction:column;justify-content:space-between;gap:6px;overflow:hidden}
.rank-row{display:grid;grid-template-columns:22px minmax(64px, 96px) 1fr 62px;gap:9px;align-items:center;font-size:13px;
  flex:1 1 auto;min-height:24px;max-height:52px}
.rank-no{width:20px;height:20px;line-height:20px;text-align:center;border-radius:3px;font-size:11px;font-weight:700;
  color:var(--text-2);background:rgba(255,255,255,.06);font-variant-numeric:tabular-nums}
.rank-no.top{color:#06131f;background:linear-gradient(135deg, var(--accent), var(--accent-2))}
.rank-name{color:var(--text-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rank-bar{height:8px;border-radius:4px;background:rgba(255,255,255,.06);overflow:hidden}
.rank-bar i{display:block;height:100%;border-radius:4px;background:linear-gradient(90deg, var(--accent), var(--accent-2));
  transform-origin:left center;animation:grow .8s cubic-bezier(.16,1,.3,1) both}
.rank-val{text-align:right;font-variant-numeric:tabular-nums;color:var(--text);font-weight:600}

/* ---------- 表格 ---------- */
.tbl{height:100%;display:flex;flex-direction:column;font-size:13px}
.tbl-head,.tbl-row{display:grid;grid-template-columns:var(--cols);gap:8px;padding:0 10px;align-items:center}
.tbl-head{height:32px;flex:none;color:var(--text-2);font-size:12px;letter-spacing:.6px;
  background:linear-gradient(90deg, rgba(255,255,255,.06), transparent 70%)}
.tbl-cell{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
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
.tl-time{color:var(--text-2);font-size:12px;margin-right:9px;font-variant-numeric:tabular-nums}
.tl-text{color:var(--text)}

/* ---------- 状态 ---------- */
.status-grid{display:grid;grid-template-columns:repeat(var(--cols,2), minmax(0,1fr));gap:10px;height:100%;overflow:hidden}
.status-card{border:1px solid var(--border);border-radius:4px;padding:9px 11px;display:flex;flex-direction:column;gap:5px;
  background:rgba(255,255,255,.022);overflow:hidden}
.status-line{display:flex;align-items:center;gap:8px}
.status-card .dot{width:7px;height:7px;border-radius:50%;background:var(--muted);flex:none}
.status-name{font-size:13px;color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.status-detail{font-size:11px;color:var(--text-2);padding-left:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.s-online .dot,.s-running .dot{background:var(--ok);box-shadow:0 0 8px var(--ok)}
.s-running .dot{background:var(--accent);box-shadow:0 0 8px var(--accent)}
.s-warning .dot{background:var(--warn);box-shadow:0 0 8px var(--warn)}
.s-error .dot{background:var(--bad);box-shadow:0 0 8px var(--bad)}
.s-offline .dot{background:#64748b}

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

@keyframes rise{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
@keyframes grow{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.35}}
@keyframes scrollUp{from{transform:translateY(0)}to{transform:translateY(-50%)}}

@media (prefers-reduced-motion: reduce){
  *,*::before,*::after{animation-duration:.001ms!important;animation-iteration-count:1!important;
    transition-duration:.001ms!important;scroll-behavior:auto!important}
}
`
