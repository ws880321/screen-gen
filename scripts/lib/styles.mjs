/**
 * 大屏样式。所有颜色走 CSS 变量，由主题注入到 :root。
 * 尺寸按设计舞台坐标写；默认 1920×1080，stage.design 可放大设计基准，
 * 输出分辨率由 stage.output 控制，外部只按视口整体缩放。
 */

const RAW_SCREEN_CSS = `
:root{
  --tab-active-bg:linear-gradient(135deg,var(--accent),var(--accent-2));
  --tab-hover-bg:var(--white-055);
  --tab-disabled-opacity:.42;
  --icon-primary:var(--accent);
  --icon-secondary:var(--accent-2);
  --icon-warn:var(--warn);
  --icon-muted:var(--muted);
}
*{box-sizing:border-box}
html,body{margin:0;width:100%;height:100%;background:var(--page-bg);overflow:hidden}
body{font-family:var(--font);color:var(--text);-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}
#viewport{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:radial-gradient(120% 120% at 50% 0%, var(--page-bg-2) 0%, var(--page-bg) 60%)}
#stage{position:relative;flex:none;width:var(--stage-w,1920px);height:var(--stage-h,1080px);transform-origin:center center;overflow:hidden;
  background:
    radial-gradient(1100px 620px at 50% -8%, var(--glow), transparent 62%),
    radial-gradient(900px 600px at 8% 110%, var(--glow), transparent 55%),
    linear-gradient(150deg, var(--bg) 0%, var(--bg-2) 48%, var(--bg) 100%)}
#stage::before{content:"";position:absolute;inset:0;pointer-events:none;
  background-image:
    radial-gradient(circle, var(--fx-star-dot) 0 .6px, transparent 1.4px),
    linear-gradient(var(--grid) 1px, transparent 1px),
    linear-gradient(90deg, var(--grid) 1px, transparent 1px),
    repeating-linear-gradient(0deg, var(--fx-scan-lines) 0 1px, transparent 1px 4px);
  background-size:150px 150px, 56px 56px, 56px 56px, auto;
  opacity:var(--fx-star-opacity);
  animation:starDrift var(--fx-star-dur) linear infinite;
  -webkit-mask-image:radial-gradient(ellipse at 50% 42%, var(--black) 24%, transparent 82%);
  mask-image:radial-gradient(ellipse at 50% 42%, var(--black) 24%, transparent 82%)}
#stage::after{content:"";position:absolute;inset:0;pointer-events:none;
  background:radial-gradient(ellipse at 50% 50%, transparent 52%, var(--black-420) 100%)}
body[data-mode="light"] #viewport{background:var(--page-bg-light)}
body[data-mode="light"] #stage::after{background:none}
body[data-mode="light"] #stage::before{animation:none;background-image:
  linear-gradient(var(--grid) 1px, transparent 1px),
  linear-gradient(90deg, var(--grid) 1px, transparent 1px);
  background-size:56px 56px, 56px 56px}
/* ---------- 效果档位 token：所有装饰动效的强度与节奏都在这里调 ---------- */
:root,#stage[data-fx="intense"]{
  --fx-glow:1;
  --fx-spin-dur:40s;
  --fx-scan-dur:6.4s;
  --fx-scan-opacity:1;
  --fx-star-dur:90s;
  --fx-star-opacity:1;
  --fx-orb-dur:18s;
  --fx-orb-opacity:1;
  --fx-frame-opacity:1;
  --fx-frame-dur:6s;
  --fx-edge-dur:7.5s;
  --fx-edge-opacity:1;
  --fx-title-dur:6.5s;
  --fx-band-dur:6.5s}
#stage[data-fx="standard"]{
  --fx-glow:.78;--fx-spin-dur:56s;--fx-scan-dur:8s;--fx-scan-opacity:.6;
  --fx-star-dur:110s;--fx-star-opacity:.8;--fx-orb-dur:22s;--fx-orb-opacity:.7;
  --fx-frame-opacity:.8;--fx-frame-dur:7.5s;--fx-edge-dur:9.5s;--fx-edge-opacity:.9;
--fx-title-dur:8s;--fx-band-dur:8s}
#stage[data-fx="calm"]{
  --fx-glow:.5;--fx-spin-dur:84s;--fx-scan-dur:11s;--fx-scan-opacity:.18;
  --fx-star-dur:150s;--fx-star-opacity:.55;--fx-orb-dur:30s;--fx-orb-opacity:.45;
  --fx-frame-opacity:.55;--fx-frame-dur:12s;--fx-edge-dur:16s;--fx-edge-opacity:.7;
--fx-title-dur:12s;--fx-band-dur:12s}
#stage[data-fx="off"]{
  --fx-glow:0;--fx-scan-opacity:0;--fx-star-opacity:0;--fx-orb-opacity:0;
  --fx-frame-opacity:0;--fx-edge-opacity:0}
#stage[data-fx="off"] *,#stage[data-fx="off"] *::before,#stage[data-fx="off"] *::after,
#stage[data-fx="off"]::before,#stage[data-fx="off"]::after{
  animation:none!important}
/* fx=off 直接去掉氛围层与面板磨砂，低端设备省下合成开销 */
#stage[data-fx="off"] .stage-fx{display:none}
#stage[data-fx="off"] .w{-webkit-backdrop-filter:none;backdrop-filter:none}
/* calm 档关掉高频小动效，保留缓慢的环境光，会议室投屏不抢注意力 */
#stage[data-fx="calm"] .kpi::after,#stage[data-fx="calm"] .rank-bar i::after,
#stage[data-fx="calm"] .progress-bar i::after,#stage[data-fx="calm"] .tbl-scroll::after{
  animation:none!important}
/* 状态切换可以整块换布局，组件统一挂在这一层里；尺寸与舞台一致，绝对坐标不变 */
.screen-widgets{position:absolute;inset:0}
/* 环绕容器的连接线：在面板下方，沿虚线缓慢流动 */
.orbit-links{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:0;overflow:visible}
.orbit-links line{stroke:var(--accent);stroke-width:1.4;stroke-dasharray:6 9;
  opacity:calc(.45 * var(--fx-edge-opacity));animation:orbitDash 3.6s linear infinite}
/* 氛围层：缓慢旋转的辉光 + 周期扫描带；?still 与 reduced-motion 会自动停 */
.stage-fx{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:0}
.stage-fx::before{content:"";position:absolute;left:50%;top:50%;width:1600px;height:1600px;margin:-800px 0 0 -800px;
  background:conic-gradient(from 0deg, transparent 0 64%, var(--glow) 74%, transparent 86%);
  opacity:calc(.48 * var(--fx-glow));filter:blur(64px);animation:fxSpin var(--fx-spin-dur) linear infinite}
.stage-fx::after{content:"";position:absolute;left:0;right:0;top:-260px;height:260px;
  background:linear-gradient(180deg, transparent, var(--fx-scan-beam) 55%, transparent);
  opacity:var(--fx-scan-opacity);animation:fxScan var(--fx-scan-dur) linear infinite}
/* 两团缓慢漂移的光晕，和旋转锥形光互补，避免画面只有一个方向的动 */
.stage-fx .fx-orb{position:absolute;border-radius:50%;filter:blur(72px);opacity:calc(.4 * var(--fx-orb-opacity));
  mix-blend-mode:screen;animation:fxFloat var(--fx-orb-dur) ease-in-out infinite}
.stage-fx .fx-orb.a{left:-9%;top:58%;width:540px;height:540px;
  background:radial-gradient(circle, var(--glow), transparent 68%)}
.stage-fx .fx-orb.b{right:-7%;top:6%;width:620px;height:620px;opacity:calc(.2 * var(--fx-orb-opacity));animation-duration:calc(var(--fx-orb-dur) * 1.33);animation-direction:reverse;
  background:radial-gradient(circle, var(--accent-2), transparent 68%)}
body[data-mode="light"] .stage-fx::before{opacity:calc(.14 * var(--fx-glow))}
body[data-mode="light"] .stage-fx .fx-orb{opacity:calc(.1 * var(--fx-orb-opacity));mix-blend-mode:multiply}

/* ---------- 顶部 ---------- */
.screen-header{position:absolute;left:24px;right:24px;top:14px;height:80px;z-index:3}
.title-wrap{position:absolute;left:50%;top:0;width:920px;transform:translateX(-50%);text-align:center}
.title-wrap h1{margin:0;font-family:var(--font-title,var(--font-serif));font-size:var(--title-size,42px);line-height:1.05;font-weight:700;letter-spacing:var(--title-spacing,6px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.title-wrap h1.is-long{font-size:calc(var(--title-size,42px)*.74);letter-spacing:calc(var(--title-spacing,6px)*.55)}
  background:linear-gradient(100deg, var(--white) 0%, var(--accent) 26%, var(--white) 42%, var(--accent) 64%, var(--white) 100%);
  background-size:240% auto;-webkit-background-clip:text;background-clip:text;color:transparent;
  filter:drop-shadow(0 0 18px var(--glow));animation:titleShimmer var(--fx-title-dur) linear infinite}
.title-wrap p{margin:8px 0 0;font-size:13px;letter-spacing:5px;color:var(--text-2);opacity:.72}
.hud{position:absolute;top:9px;display:flex;align-items:center;gap:8px;max-width:560px;font-size:13px;
  letter-spacing:1px;color:var(--text-2);white-space:nowrap;overflow:hidden}
.hud-left{left:6px}
.hud-right{right:6px;justify-content:flex-end}
.hud-action{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:6px;
  border:1px solid var(--border);color:var(--icon-secondary);background:var(--white-040);transition:.18s}
.hud-action:hover,.hud-action:focus-visible{color:var(--accent);border-color:var(--accent)}
.hud-action-icon{width:15px;height:15px}
.screen-header.is-compact .title-wrap h1{font-size:calc(var(--title-size,42px)*.78)}
.screen-header.is-compact .title-wrap p{margin-top:4px;font-size:11px}
.screen-header.is-compact .hud{top:12px}
.hud-date{color:var(--text-2);font-variant-numeric:tabular-nums;letter-spacing:.6px}
.hud-weather{display:inline-flex;align-items:center;gap:8px;min-width:0}
#hud-left,#hud-location,#hud-right,#hud-weather{overflow:hidden;text-overflow:ellipsis;min-width:0}
.hud .sep{width:1px;height:12px;flex:none;background:var(--border)}
.hud b{color:var(--text);font-weight:600;font-variant-numeric:tabular-nums}
#clock{color:var(--accent);text-shadow:0 0 12px var(--glow);animation:clockPulse 2.4s ease-in-out infinite}
.header-band{position:absolute;left:24px;right:24px;top:98px;height:1px;
  background:linear-gradient(90deg, transparent, var(--border) 14%, var(--accent) 50%, var(--border) 86%, transparent);opacity:.85}

/* ---------- 状态控件 ---------- */
[hidden]{display:none!important}
.state-controls{position:absolute;left:6px;top:42px;display:flex;align-items:center;flex-wrap:wrap;row-gap:6px;
  gap:10px;max-width:min(700px, calc(50% - 80px));z-index:4}
.state-nav{position:absolute;right:6px;top:42px;display:flex;align-items:center;gap:10px;z-index:4}
.state-nav.is-center{left:50%;right:auto;transform:translateX(-50%)}
/* 页签在 header 内部，bottom 相对 header 无效；用 stage 高度换算成 header 顶部坐标 */
.state-nav.is-bottom{left:50%;right:auto;top:calc(var(--stage-h,1080px) - 80px);bottom:auto;transform:translateX(-50%);z-index:6}
/* v6 A1–A3：页签由 header.mjs 解析出固定槽位，CSS 只消费位置变量，不再各自算 620px */
.screen-header[data-tabs-pos="right-of-title"] .state-nav.is-center{left:var(--header-tabs-left,440px);right:auto;transform:none;top:var(--header-tabs-top,17px)}
.screen-header[data-tabs-pos="below-title"] .state-nav.is-center{left:50%;right:auto;transform:translateX(-50%);top:var(--header-tabs-top,86px)}
.screen-header.is-left[data-tabs-pos="below-title"] .state-nav.is-center{left:24px;right:auto;transform:none}
.screen-header[data-tabs-pos="split"] .state-nav.is-split-left{left:auto;right:calc(50% + var(--header-title-half,280px) + 18px);top:var(--header-tabs-top,18px)}
.screen-header[data-tabs-pos="split"] .state-nav.is-split-right{right:auto;left:calc(50% + var(--header-title-half,280px) + 18px);top:var(--header-tabs-top,18px)}
.screen-header[data-tabs-pos="header-right"] .state-nav.is-center{right:6px;left:auto;transform:none;top:var(--header-tabs-top,42px)}
.screen-header.is-tabs-header-right .slot-tabs-secondary .state-nav{right:6px;left:auto;transform:none;top:46px}
.i18n-switch{display:inline-flex;align-items:center;gap:2px;margin-left:4px}.i18n-switch .seg-btn{height:22px;padding:0 8px;font-size:11px;line-height:22px}
.screen-header[data-tabs-pos="split"] .title-wrap h1{font-size:calc(var(--title-size,42px) * .86)}
.screen-header[data-tabs-pos="below-title"] .title-wrap h1{font-size:calc(var(--title-size,42px) * .8)}
.screen-header.is-left[data-tabs-pos="below-title"] .title-wrap h1{font-size:calc(var(--title-size,42px) * .82)}
#stage.has-bottom-nav .screen-footer{display:none}
.state-nav .seg{background:var(--white-035)}
.seg-btn{display:inline-flex;align-items:center;gap:6px}
.seg-btn>span{max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.seg-icon,.seg-icon svg{width:14px;height:14px;display:inline-block;flex:none}
/* 斜切页签：参考行业套屏的 banner tab；选中态带一条发光底座 */
.seg.is-bevel{background:none;border:0;padding:0;gap:5px}
.seg.is-bevel .seg-btn{height:30px;padding:0 20px;border-radius:0;border:1px solid var(--border);
  clip-path:polygon(9px 0,100% 0,calc(100% - 9px) 100%,0 100%);
  background:linear-gradient(180deg,var(--white-070),var(--white-015))}
.seg.is-bevel .seg-btn.is-active{color:var(--on-accent);border-color:transparent;
  background:linear-gradient(135deg,var(--accent),var(--accent-2));
  box-shadow:0 0 18px color-mix(in srgb,var(--accent) 38%,transparent)}
.seg.is-bevel .seg-btn.is-active::after{content:"";position:absolute;left:18%;right:18%;bottom:-5px;height:2px;border-radius:2px;
  background:linear-gradient(90deg,transparent,var(--accent),transparent)}
.seg.is-bevel .seg-btn{position:relative}
/* 极简下划线页签：底部导航和灰绿风格 */
.seg.is-underline{background:none;border:0;padding:0;gap:20px}
.seg.is-underline .seg-btn{height:30px;padding:0 2px;border-radius:0;border-bottom:2px solid transparent;background:none}
.seg.is-underline .seg-btn.is-active{background:none;color:var(--accent);border-bottom-color:var(--accent)}
/* v6 A5：紧凑 chip，默认用于 below-title；小方块、等距、激活整块填充 */
.seg.is-chip{background:none;border:0;padding:0;gap:6px;border-radius:0}
.seg.is-chip .seg-btn{height:26px;padding:0 12px;border-radius:6px;border:1px solid var(--border);background:var(--white-035)}
.seg.is-chip .seg-btn.is-active{color:var(--on-accent);border-color:transparent;background:linear-gradient(135deg,var(--accent),var(--accent-2));box-shadow:0 0 14px var(--glow)}
/* 居中标题 + 居中视图页签：标题缩一档、页签落到副标题下方，避免叠字 */
.screen-header.has-state:not(.is-left) .title-wrap h1{font-size:calc(var(--title-size,42px) * .8)}
.screen-header.has-state:not(.is-left) .title-wrap h1.is-long{font-size:calc(var(--title-size,42px) * .62)}
.screen-header.is-tabs-side .state-nav .seg-btn{height:22px;padding:0 10px;font-size:11px}
/* 左标题头：标题/副标题左对齐，中间留给视图页签，右侧时钟 */
.screen-header.is-left .title-wrap{left:24px;transform:none;width:auto;max-width:min(640px, calc(50% - 120px));text-align:left;padding:8px 18px 10px 10px;border-left:0;border-radius:14px;background:linear-gradient(90deg, var(--white-045), transparent 88%)}
.screen-header.is-left .title-wrap h1{font-size:calc(var(--title-size,42px) * .82);letter-spacing:calc(var(--title-spacing,6px) * .7)}
.screen-header.is-left .title-wrap p{letter-spacing:3px}
.screen-header.is-left .hud-left{top:54px;left:6px;max-width:none}
.screen-header.is-left .hud-left .hud-date,
.screen-header.is-left .hud-left #hud-left,
.screen-header.is-left .hud-left #hud-location,
.screen-header.is-left .hud-left #hud-location-sep{display:none}
.screen-header.is-left .hud-left .sep{display:none}
.hud-chip{display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;
  border:1px solid color-mix(in srgb,var(--accent) 42%,transparent);background:color-mix(in srgb,var(--accent) 10%,transparent);
  color:var(--accent);font-size:10px;line-height:1.5;letter-spacing:.06em;white-space:nowrap;max-width:220px;overflow:hidden;text-overflow:ellipsis}
.hud-chip::before{content:"";width:5px;height:5px;border-radius:50%;background:currentColor;flex:none}
.hud-chip.is-ok{color:var(--ok);border-color:color-mix(in srgb,var(--ok) 45%,transparent);background:color-mix(in srgb,var(--ok) 10%,transparent)}
.hud-chip.is-warn{color:var(--warn);border-color:color-mix(in srgb,var(--warn) 45%,transparent);background:color-mix(in srgb,var(--warn) 10%,transparent)}
.hud-chip.is-bad{color:var(--bad);border-color:color-mix(in srgb,var(--bad) 45%,transparent);background:color-mix(in srgb,var(--bad) 10%,transparent)}
/* 左标题 + inline 页签：页签与标题同一行，右侧状态/时钟保持顶部 */
.seg-wrap{display:inline-flex;align-items:center;gap:6px;min-width:0}
.seg-more{position:relative;display:inline-flex;align-items:center;flex:none}
.seg-more>summary{list-style:none;display:inline-flex;align-items:center;height:26px;padding:0 10px;border:1px solid var(--border);
  border-radius:999px;background:var(--white-035);color:var(--text-2);font-size:11px;letter-spacing:.3px;cursor:pointer;white-space:nowrap}
.seg-more>summary::-webkit-details-marker{display:none}
.seg-more>summary::after{content:"";width:0;height:0;margin-left:6px;border-left:4px solid transparent;border-right:4px solid transparent;border-top:5px solid currentColor;opacity:.7}
.seg-more[open]>summary{color:var(--accent);border-color:var(--accent)}
.seg-more[open]>summary::after{transform:rotate(180deg)}
.seg-more-menu{position:absolute;z-index:30;top:calc(100% + 6px);right:0;display:flex;flex-wrap:wrap;align-items:center;gap:6px;
  padding:8px;min-width:150px;max-width:min(420px,70vw);background:color-mix(in srgb,var(--panel) 94%,var(--black));
  border:1px solid var(--border);border-radius:8px;box-shadow:0 12px 30px var(--black-380)}
.seg-more-menu .seg{background:var(--white-040)}
.seg-more.is-filter>summary{padding:0 12px}
.seg{display:flex;gap:2px;padding:3px;border:1px solid var(--border);border-radius:999px;background:var(--white-100)}
.seg-btn{height:26px;padding:0 12px;border:0;border-radius:999px;background:transparent;color:var(--text-2);
  font-family:inherit;font-size:12px;letter-spacing:.4px;cursor:pointer;white-space:nowrap;
  transition:color .2s ease, background .2s ease, box-shadow .2s ease}
.seg-btn:hover{color:var(--text);background:var(--tab-hover-bg)}
.seg-btn:disabled{opacity:var(--tab-disabled-opacity);cursor:not-allowed}
.seg-btn.is-active{color:var(--on-accent);font-weight:700;background:var(--tab-active-bg);
  box-shadow:0 0 16px var(--glow)}
.scope-chip{display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 10px;border:1px solid var(--border);
  border-radius:999px;color:var(--accent);font-size:12px;letter-spacing:.4px;background:var(--white-040);white-space:nowrap}
.scope-chip::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--accent);box-shadow:0 0 8px var(--accent)}
.state-back{height:24px;padding:0 10px;border:1px solid var(--border);border-radius:4px;background:var(--white-030);
  color:var(--accent);font-family:inherit;font-size:11.5px;letter-spacing:.3px;cursor:pointer;white-space:nowrap}
.state-back:hover{background:var(--white-090)}
.w.is-hidden{display:none}
.rank-row[data-drill-value],.tbl-row[data-drill-value],.status-card[data-drill-value],.list-item[data-drill-value]{cursor:pointer;border-radius:4px;transition:background .2s ease,border-color .2s ease}
.rank-row[data-drill-value]:hover,.tbl-row[data-drill-value]:hover,.status-card[data-drill-value]:hover,.list-item[data-drill-value]:hover{background:var(--white-045)}
.rank-row[data-drill-value]:hover .rank-name{color:var(--text)}
.tbl-row[data-drill-value]:focus-visible,.status-card[data-drill-value]:focus-visible,.list-item[data-drill-value]:focus-visible{outline:2px solid var(--focus);outline-offset:-2px}
.rank-row.is-linked{background:color-mix(in srgb,var(--accent) 14%,transparent);
  box-shadow:inset 2px 0 0 var(--accent)}
.rank-row.is-linked .rank-name{color:var(--accent);font-weight:600}
.rank-row[data-drill-value]:focus-visible{outline:2px solid var(--focus);outline-offset:-2px;background:var(--white-055)}
.seg-btn:focus-visible,.state-back:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
.w-map.is-drillable canvas{cursor:pointer}

.w-map .w-body::before{content:"";position:absolute;inset:0;pointer-events:none;
  background:radial-gradient(ellipse at 50% 42%,var(--white-045),transparent 62%),
  repeating-linear-gradient(0deg,transparent 0 59px,var(--white-030) 60px),
  repeating-linear-gradient(90deg,transparent 0 59px,var(--white-030) 60px);opacity:.65}
.w-map .echart{position:relative;z-index:1}
.w-map.is-three canvas{filter:brightness(.86) contrast(1.06) saturate(.9)}
.map-ctl{position:absolute;right:10px;bottom:10px;z-index:3;display:flex;flex-direction:column;gap:4px}
.map-ctl button{width:24px;height:24px;padding:0;border-radius:5px;border:1px solid var(--border);
  background:color-mix(in srgb, var(--panel) 70%, transparent);color:var(--text);font-size:14px;
  line-height:1;cursor:pointer;font-variant-numeric:tabular-nums}
.map-ctl button:hover{border-color:var(--accent);color:var(--accent)}
/* 地图内竖向分类栏：图标 + 名称，选中项高亮 */
.map-rail{position:absolute;left:12px;top:50%;transform:translateY(-50%);z-index:3;display:flex;flex-direction:column;gap:8px;max-width:42%}
.map-rail-btn{display:flex;align-items:center;gap:8px;max-width:100%;padding:6px 12px 6px 7px;border-radius:999px;
  border:1px solid var(--border);background:color-mix(in srgb,var(--panel) 82%,transparent);color:var(--text-2);
  font:inherit;font-size:12px;cursor:pointer;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.map-rail-btn:hover{border-color:var(--accent);color:var(--text)}
.map-rail-btn.is-active{color:var(--on-accent);border-color:transparent;background:linear-gradient(135deg,var(--accent),var(--accent-2));
  box-shadow:0 0 18px color-mix(in srgb,var(--accent) 32%,transparent)}
.map-rail-icon{flex:none;display:inline-flex;width:22px;height:22px;align-items:center;justify-content:center;border-radius:50%;
  background:var(--white-080)}
.map-rail-icon svg{width:14px;height:14px}
.map-popover{position:absolute;z-index:4;min-width:150px;max-width:240px;transform:translate(-50%,-100%);
  padding:8px 10px;border:1px solid color-mix(in srgb,var(--accent) 42%,var(--border));border-radius:6px;
  background:color-mix(in srgb,var(--panel) 92%,transparent);box-shadow:0 12px 28px -18px var(--black);
  backdrop-filter:blur(8px);animation:popIn .5s ease both;animation-delay:var(--pop-delay,0s)}
.map-popover::after{content:"";position:absolute;left:50%;bottom:-7px;width:10px;height:10px;transform:translateX(-50%) rotate(45deg);
  border-right:1px solid color-mix(in srgb,var(--accent) 42%,var(--border));border-bottom:1px solid color-mix(in srgb,var(--accent) 42%,var(--border));
  background:color-mix(in srgb,var(--panel) 92%,transparent)}
.map-popover-title{font-size:12px;font-weight:700;color:var(--accent);padding-bottom:5px;margin-bottom:4px;border-bottom:1px solid var(--border)}
.map-popover-row{display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:11px;line-height:19px;color:var(--text-2)}
.map-popover-row b{color:var(--text);font-family:var(--font-num);font-weight:600}
.map-ring{position:absolute;inset:0;z-index:2;pointer-events:none;--ring-color:var(--accent-2);--ring-step:5deg}
.map-ring .ring-edge{position:absolute;inset:2.2%;border-radius:50%;border:1px solid var(--ring-color);opacity:.3;
  box-shadow:0 0 26px -6px var(--ring-color)}
.map-ring .ring-edge::after{content:"";position:absolute;inset:7%;border-radius:50%;border:1px dashed var(--ring-color);
  opacity:.55}
.map-ring .ring-ticks{position:absolute;inset:4.2%;border-radius:50%;color:var(--ring-color);opacity:.5;
  background:repeating-conic-gradient(from -90deg,currentColor 0 .7deg,transparent .7deg var(--ring-step));
  -webkit-mask:radial-gradient(circle at 50% 50%,transparent 0 76%,var(--black) 76% 78.5%,transparent 78.5%);
  mask:radial-gradient(circle at 50% 50%,transparent 0 76%,var(--black) 76% 78.5%,transparent 78.5%)}
.map-ring .ring-readout{position:absolute;left:50%;top:1.6%;transform:translateX(-50%);display:inline-flex;
  align-items:baseline;gap:5px;padding:3px 12px;border-radius:999px;border:1px solid var(--ring-color);
  background:color-mix(in srgb,var(--bg) 80%,transparent);white-space:nowrap;opacity:.94}
.map-ring .ring-readout b{font-family:var(--font-num);font-size:15px;font-weight:600;color:var(--ring-color);
  font-variant-numeric:tabular-nums}
.map-ring .ring-readout em{font-style:normal;font-size:10px;color:var(--text-2)}
.map-ring .ring-readout small{font-size:10px;color:var(--text-2);letter-spacing:.06em}
/* B3 地图基座：椭圆平台 + 多层环 + 底部倒影 */
.map-pedestal{position:absolute;left:50%;bottom:4%;transform:translateX(-50%);width:var(--pedestal-w,68%);height:26%;z-index:0;pointer-events:none;--pedestal-color:var(--accent)}
.map-pedestal.is-ok{--pedestal-color:var(--ok)}.map-pedestal.is-warn{--pedestal-color:var(--warn)}.map-pedestal.is-bad{--pedestal-color:var(--bad)}
.map-pedestal .pedestal-base{position:absolute;left:0;right:0;bottom:0;height:44%;border-radius:50%;
  border:1px solid color-mix(in srgb,var(--pedestal-color) 38%,transparent);
  background:radial-gradient(ellipse at 50% 26%,color-mix(in srgb,var(--pedestal-color) 22%,transparent),transparent 68%);
  box-shadow:0 18px 48px -18px color-mix(in srgb,var(--pedestal-color) 45%,transparent)}
.map-pedestal .pedestal-ring{position:absolute;left:calc(6% + var(--ring-i) * 7%);right:calc(6% + var(--ring-i) * 7%);
  bottom:calc(14% + var(--ring-i) * 5%);height:26%;border-radius:50%;border:1px solid color-mix(in srgb,var(--pedestal-color) calc(34% - var(--ring-i) * 6%),transparent);
  opacity:calc(.9 - var(--ring-i) * .18);transform:rotateX(62deg)}
.map-pedestal.has-reflection::after{content:"";position:absolute;left:12%;right:12%;bottom:-38%;height:42%;border-radius:50%;
  background:radial-gradient(ellipse at 50% 0%,color-mix(in srgb,var(--pedestal-color) 18%,transparent),transparent 70%);filter:blur(2px);opacity:.55}
.w-map .echart{position:relative;z-index:1}

body[data-mode="light"] .seg{background:var(--ink-030)}
body[data-mode="light"] .seg-btn.is-active{color:var(--on-accent)}
body[data-mode="light"] .scope-chip,
body[data-mode="light"] .state-back{background:var(--ink-030)}

/* ---------- 面板 ---------- */
.w{position:absolute;border:1px solid var(--border);border-radius:var(--panel-radius,12px);overflow:hidden;
  background:var(--mat-bg,linear-gradient(160deg, color-mix(in srgb, var(--panel) 92%, var(--accent) 3%), var(--panel-2)));
  box-shadow:
    inset 0 1px 0 var(--panel-inset-glow-08),
    inset 0 0 40px var(--black-120),
    0 18px 40px -32px var(--black);
  -webkit-backdrop-filter:blur(var(--panel-blur,12px)) saturate(1.12);
  backdrop-filter:blur(var(--panel-blur,12px)) saturate(1.12);
  transition:border-color .25s ease, box-shadow .25s ease;
  animation:rise .6s cubic-bezier(.16,1,.3,1) both}
.w.frame-technical{border-radius:2px;border-color:color-mix(in srgb,var(--accent) 30%,var(--border));
  box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--accent) 12%,transparent),0 18px 40px -34px var(--black)}
.w.frame-technical::after{content:"";position:absolute;inset:4px;border:1px solid color-mix(in srgb,var(--accent) 14%,transparent);pointer-events:none}
.w.frame-minimal{border-radius:0;border:0;border-top:1px solid var(--border);
  background:linear-gradient(180deg,color-mix(in srgb,var(--panel) 46%,transparent),transparent 70%);
  box-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none}
.w.frame-minimal::after{content:"";position:absolute;left:0;top:-1px;width:42px;height:1px;background:var(--accent)}
.w.frame-hud{border-radius:0;border-color:color-mix(in srgb,var(--accent) 46%,var(--border));
  background:linear-gradient(180deg,color-mix(in srgb,var(--panel) 78%,transparent),color-mix(in srgb,var(--panel2) 88%,transparent))}
.w.frame-hud::after{content:"";position:absolute;inset:5px;pointer-events:none;border:1px solid color-mix(in srgb,var(--accent) 20%,transparent);clip-path:polygon(10px 0,calc(100% - 10px) 0,100% 10px,100% calc(100% - 10px),calc(100% - 10px) 100%,10px 100%,0 calc(100% - 10px),0 10px)}
.w.frame-hud .w-corner{width:14px;height:14px;border-color:var(--accent);opacity:.95}
.w:hover{border-color:color-mix(in srgb, var(--accent) 62%, var(--border));box-shadow:
  inset 0 1px 0 var(--panel-inset-glow-12),
  inset 0 0 40px var(--black-120),
  0 0 18px var(--glow),
  0 8px 20px var(--black-180)}
.w::before{content:"";position:absolute;inset:0;pointer-events:none;
  background:linear-gradient(180deg, var(--glow), transparent 32%);opacity:var(--panel-glow-opacity,.22)}
.w::after{content:"";position:absolute;left:0;right:0;top:0;height:1px;pointer-events:none;
  background:linear-gradient(90deg, transparent 0 36%, var(--accent) 50%, transparent 64% 100%);
  background-size:240% 100%;opacity:var(--panel-sheen,.14);animation:edgeSweep 9s linear infinite}
.w-title{position:absolute;left:0;right:0;top:0;height:38px;display:flex;align-items:center;gap:9px;padding:0 14px;
  font-family:var(--font-title,var(--font-serif));font-size:15px;font-weight:600;letter-spacing:1.3px;color:var(--text);
  border-bottom:1px solid var(--border);
  background:linear-gradient(90deg, var(--white-045), transparent 62%)}
.w-title::before{content:"";width:3px;height:14px;flex:none;border-radius:1px;
  background:linear-gradient(180deg, var(--accent), var(--accent-2));box-shadow:0 0 12px var(--accent)}
#stage[data-title-style="underline"] .w-title::before{width:22px;height:2px;border-radius:2px;box-shadow:none;
  background:linear-gradient(90deg, var(--accent), transparent)}
#stage[data-title-style="capsule"] .w-title::before{display:none}
#stage[data-title-style="capsule"] .w-title span{padding:2px 10px;border:1px solid var(--border);border-radius:999px;
  background:var(--white-045);font-size:13px;letter-spacing:1px}
.w-title span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.w-index{flex:none;font-family:var(--font-num);font-style:normal;font-size:10px;font-weight:600;
  letter-spacing:1px;color:var(--muted);padding:1px 5px;border:1px solid var(--border);border-radius:2px;
  background:var(--white-035);font-variant-numeric:tabular-nums}
/* 面板标题图标：六边形铭牌，只有组件写了 icon 才出现 */
.w-ic{color:var(--icon-primary);flex:none;width:20px;height:20px;display:inline-flex;align-items:center;justify-content:center;
  color:var(--text);filter:drop-shadow(0 0 6px var(--glow));
  background:linear-gradient(160deg, color-mix(in srgb, var(--accent) 34%, transparent), color-mix(in srgb, var(--accent) 10%, transparent));
  clip-path:polygon(50% 0,100% 26%,100% 74%,50% 100%,0 74%,0 26%)}
.w-ic svg{width:12px;height:12px;display:block}
#stage[data-chrome="hud"] .w-ic{color:var(--icon-primary);width:22px;height:22px}
.w-body{position:absolute;left:10px;right:10px;top:46px;bottom:8px;overflow:hidden}
.w.no-title .w-body{top:10px}
.w.bare{background:none;border:0;box-shadow:none}
.w.bare::before,.w.bare::after,.w.bare .w-corner{display:none}
.w-corner{display:none;position:absolute;width:12px;height:12px;border:1px solid var(--accent);opacity:.9;pointer-events:none;z-index:2}
.w-corner.tl{left:0;top:0;border-right:0;border-bottom:0}
.w-corner.tr{right:0;top:0;border-left:0;border-bottom:0}
.w-corner.bl{left:0;bottom:0;border-right:0;border-top:0}
.w-corner.br{right:0;bottom:0;border-left:0;border-top:0}
/* 主面板（面积最大）启用角标：四角错峰呼吸，作为全屏视觉锚点 */
.w.is-hero .w-corner{display:block;animation:cornerBreath 3.6s ease-in-out infinite}
.w.is-hero .w-corner.tr{animation-delay:.9s}
.w.is-hero .w-corner.br{animation-delay:1.8s}
.w.is-hero .w-corner.bl{animation-delay:2.7s}
.w.is-hero{
  border-color:color-mix(in srgb, var(--accent) 42%, var(--border));
  background:
    radial-gradient(120% 100% at 50% 0%, color-mix(in srgb, var(--accent) 11%, transparent), transparent 62%),
    linear-gradient(160deg, color-mix(in srgb, var(--panel) 86%, var(--accent) 8%), var(--panel-2));
  box-shadow:
    inset 0 1px 0 var(--panel-inset-glow-16),
    inset 0 0 60px var(--black-120),
    0 0 34px color-mix(in srgb, var(--accent) 16%, transparent),
    0 14px 34px -18px var(--black)}
.w.is-hero .w-title{font-size:16px;letter-spacing:1.5px;
  background:linear-gradient(90deg, color-mix(in srgb, var(--accent) 10%, transparent), transparent 68%)}
.w.is-hero .w-title::before{height:16px;box-shadow:0 0 16px var(--accent)}
.w.is-hero::after{opacity:calc(var(--panel-sheen,.14) * 2.2)}
/* 小面积支撑面板降为 quiet 表面：保留可读性，但不再和 hero 抢边框与光 */
.w.is-quiet{border-color:color-mix(in srgb, var(--border) 64%, transparent);
  background:linear-gradient(160deg, color-mix(in srgb, var(--panel) 78%, transparent), color-mix(in srgb, var(--panel-2) 88%, transparent));
  box-shadow:inset 0 1px 0 var(--panel-inset-glow-04)}
.w.is-quiet::before{opacity:calc(var(--panel-glow-opacity,.22) * .45)}
.w.is-quiet::after{opacity:calc(var(--panel-sheen,.14) * .35)}
.w.is-quiet:hover{border-color:color-mix(in srgb, var(--accent) 42%, var(--border));box-shadow:0 0 12px color-mix(in srgb, var(--accent) 10%, transparent)}
.w.is-quiet .w-title{font-size:14px;letter-spacing:1.1px;background:transparent}
.echart{width:100%;height:100%;position:relative}
.tile-layer{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:0}
.tile-layer img{position:absolute;display:block;opacity:.92}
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
.placeholder{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;color:var(--muted);font-size:13px}
.placeholder.is-ok{color:var(--ok)}
.placeholder.is-warn{color:var(--warn)}
.placeholder.is-bad{color:var(--bad)}
.placeholder.is-info{color:var(--accent-2)}
.empty-hint{margin-top:6px;color:var(--text-2);font-size:11px;opacity:.82}
.placeholder[class*=" is-"] .empty-hint{color:inherit;opacity:.78}
.chart-note{position:absolute;right:10px;bottom:6px;z-index:2;padding:1px 8px;border-radius:999px;
  font-size:10px;letter-spacing:.03em;color:var(--text-2);background:color-mix(in srgb,var(--bg) 78%,transparent);
  border:1px solid var(--border);pointer-events:none;opacity:.9}
.kpi-empty{color:var(--muted);font-size:11px}
.metric-delta.is-empty{color:var(--muted);font-size:10px;letter-spacing:.02em}
.metric-cell.is-empty .metric-value{color:var(--muted)}
body[data-mode="light"] .w{box-shadow:
  inset 0 1px 0 var(--white-850),
  0 24px 48px -34px var(--ink-320),
  0 8px 22px var(--ink-070),
  0 0 0 1px var(--ink-030)}
body[data-mode="light"] .w:hover{box-shadow:inset 0 1px 0 var(--white-950), 0 0 18px var(--light-hover-glow-16), 0 8px 22px var(--ink-090)}
body[data-mode="light"] .w-index{background:var(--ink-040)}
body[data-mode="light"] .w-kpi{background:linear-gradient(150deg, var(--white), var(--white-680))}
body[data-mode="light"] .w-kpi:hover{background:linear-gradient(150deg, color-mix(in srgb, var(--accent) 10%, var(--white)), var(--white))}
body[data-mode="light"] .rank-row[data-drill-value]:hover{background:var(--ink-050)}
body[data-mode="light"] .rank-row[data-drill-value]:focus-visible{background:var(--ink-060)}
body[data-mode="light"] .w-title{background:linear-gradient(90deg, var(--light-title-glow-07), transparent 60%)}
body[data-mode="light"] .title-wrap h1{filter:none;
  background:linear-gradient(100deg, var(--ink-900) 0%, var(--accent) 30%, var(--ink-900) 46%, var(--accent) 68%, var(--ink-900) 100%);
  background-size:240% auto;-webkit-background-clip:text;background-clip:text;color:transparent}
body[data-mode="light"] .kpi-value b{text-shadow:none;animation:none}
body[data-mode="light"] .kpi-delta.is-good{color:var(--status-good-light)}
body[data-mode="light"] .kpi-delta.is-bad{color:var(--status-bad-light)}
body[data-mode="light"] .kpi.tone-danger .kpi-value b{color:var(--status-bad-light)}
body[data-mode="light"] .kpi.tone-warning .kpi-value b{color:var(--status-warn-light)}
body[data-mode="light"] .kpi.tone-success .kpi-value b{color:var(--status-good-light)}
body[data-mode="light"] .rank-row:nth-child(1) .rank-no{color:var(--on-accent)}
body[data-mode="light"] .rank-row:nth-child(2) .rank-no,
body[data-mode="light"] .rank-row:nth-child(3) .rank-no{background:var(--ink-060)}
body[data-mode="light"] .tl-time{background:var(--ink-050)}
body[data-mode="light"] .rank-bar,
body[data-mode="light"] .progress-bar{background:var(--ink-080)}
body[data-mode="light"] .status-card,
body[data-mode="light"] .list-item{background:var(--ink-022)}
body[data-mode="light"] .flow-node{background:linear-gradient(160deg, var(--white), var(--white-700))}
body[data-mode="light"] /* C4 成对列：相邻两列同底色，中间加分隔，适合供给-需求 / 本期-同期 */
.tbl.is-paired .tbl-head .tbl-cell:nth-child(4n+1),
.tbl.is-paired .tbl-head .tbl-cell:nth-child(4n+2),
.tbl.is-paired .tbl-row .tbl-cell:nth-child(4n+1),
.tbl.is-paired .tbl-row .tbl-cell:nth-child(4n+2){background:color-mix(in srgb,var(--accent) 5%,transparent)}
.tbl.is-paired .tbl-head .tbl-cell:nth-child(4n+3),
.tbl.is-paired .tbl-row .tbl-cell:nth-child(4n+3){box-shadow:inset 2px 0 0 color-mix(in srgb,var(--accent) 22%,transparent)}
.tbl-row{border-bottom-color:var(--ink-060)}
body[data-mode="light"] .tbl-row:nth-child(odd){background:var(--ink-022)}
body[data-mode="light"] .tbl-head{background:linear-gradient(90deg, var(--light-title-glow-07), transparent 70%)}

/* ---------- KPI（对齐手写版：标签置顶 + 大号数字 + 涨跌胶囊 + 左侧强调条） ---------- */
.w-kpi{border-radius:6px;
  background:linear-gradient(150deg, var(--white-055), var(--white-012));
  transition:border-color .25s ease, box-shadow .25s ease, background .25s ease}
.w-kpi:hover{border-color:color-mix(in srgb, var(--accent) 45%, transparent);
  background:linear-gradient(150deg, color-mix(in srgb, var(--accent) 13%, transparent), var(--white-020))}
.w-kpi .w-body{left:0;right:0;top:0;bottom:0}
.kpi{position:relative;height:100%;display:flex;flex-direction:column;justify-content:center;gap:7px;
  padding:12px 16px 11px 20px}
.kpi::before{content:"";position:absolute;left:0;top:0;bottom:0;width:2px;
  background:linear-gradient(180deg, var(--accent), transparent);opacity:.85;transition:box-shadow .25s ease}
.w-kpi:hover .kpi::before{box-shadow:0 0 12px var(--glow)}
.kpi-label{font-size:12.5px;color:var(--muted);letter-spacing:1px;white-space:nowrap;
  overflow:hidden;text-overflow:ellipsis}
.kpi-value{display:flex;align-items:baseline;gap:6px;line-height:1;margin-top:1px}
.kpi-value b{font-family:var(--font-num);font-size:var(--kpi-value-size,40px);font-weight:600;letter-spacing:.2px;color:var(--text);
  font-variant-numeric:tabular-nums;text-shadow:0 0 22px color-mix(in srgb, var(--accent) 25%, transparent);
  animation:kpiGlow 4.6s ease-in-out infinite}
.kpi-unit{font-size:11.5px;color:var(--muted);letter-spacing:.4px}
.kpi-meta{display:flex;align-items:center;gap:8px;font-size:11.5px;color:var(--muted);line-height:16px}
.kpi-delta{padding:1px 6px;border-radius:3px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:.3px}
.kpi-delta.is-good{color:var(--ok);background:color-mix(in srgb, var(--ok) 12%, transparent)}
.kpi-delta.is-bad{color:var(--bad);background:color-mix(in srgb, var(--bad) 12%, transparent)}
.kpi-delta.neutral{color:var(--text-2);background:color-mix(in srgb, var(--text-2) 10%, transparent)}
.kpi-delta-label{color:var(--muted)}
.kpi-spark{height:24px;margin-top:1px;border-radius:3px}
.kpi.compact .kpi-spark{height:18px;margin-top:0}
.kpi.tone-danger .kpi-value b{color:var(--bad)}
.kpi.tone-warning .kpi-value b{color:var(--warn)}
.kpi.tone-success .kpi-value b{color:var(--ok)}
.kpi.tone-danger::before{background:linear-gradient(180deg, var(--bad), transparent)}
.kpi.tone-warning::before{background:linear-gradient(180deg, var(--warn), transparent)}
.kpi.tone-success::before{background:linear-gradient(180deg, var(--ok), transparent)}
.kpi.has-spark .kpi-value b{font-size:calc(var(--kpi-value-size,40px) * .88)}
.kpi.compact .kpi-value b{font-size:calc(var(--kpi-value-size,40px) * .78)}
/* KPI 变体：环 / 异形底板 / 分格数字 / 目标对比 */
.kpi.is-plate{overflow:hidden}
.kpi.is-plate .kpi-plate{position:absolute;inset:3px 4px;z-index:0;border:1px solid color-mix(in srgb,var(--accent) 42%,transparent);
  background:linear-gradient(135deg,color-mix(in srgb,var(--panel) 86%,transparent),color-mix(in srgb,var(--accent) 10%,transparent));
  clip-path:polygon(9% 0,100% 0,100% 76%,91% 100%,0 100%,0 24%);
  filter:drop-shadow(0 0 12px color-mix(in srgb,var(--accent) 24%,transparent))}
.kpi.is-plate .kpi-label,.kpi.is-plate .kpi-value,.kpi.is-plate .kpi-meta{position:relative;z-index:1;padding-left:10px;padding-right:10px}
.kpi.is-plate .kpi-label{padding-top:8px}
.kpi.is-plate .kpi-meta{padding-bottom:8px}
.kpi.is-odometer .kpi-value{gap:4px}
.kpi-odometer{font-variant-numeric:tabular-nums}
.kpi-digit{display:inline-flex;align-items:center;justify-content:center;min-width:.72em;height:1.32em;padding:0 .06em;
  border-radius:4px;border:1px solid color-mix(in srgb,var(--accent) 34%,transparent);
  background:linear-gradient(180deg,color-mix(in srgb,var(--panel) 92%,transparent),color-mix(in srgb,var(--bg) 86%,transparent));
  font-family:var(--font-num);font-size:calc(var(--kpi-value-size,40px) * .9);font-weight:600;
  color:var(--text);box-shadow:inset 0 1px 0 var(--white-080)}
.kpi-odometer-sep{font-family:var(--font-num);font-size:calc(var(--kpi-value-size,40px) * .6);color:var(--muted);align-self:flex-end;margin-bottom:.18em}
/* 液位圆柱 KPI：参考屠宰页的四个圆柱指标 */
.kpi.is-cylinder{justify-content:center}
.kpi-cyl{position:relative;width:72px;height:min(132px,calc(100% - 52px));margin:0 auto;display:flex;flex-direction:column;
  align-items:center;justify-content:flex-end;gap:2px;border-radius:9px;overflow:hidden;
  border:1px solid color-mix(in srgb,var(--cyl-color) 46%,transparent);
  background:linear-gradient(180deg,var(--white-070),var(--white-015))}
.kpi-cyl-fill{position:absolute;left:0;right:0;bottom:0;height:var(--cyl-pct);background:linear-gradient(180deg,color-mix(in srgb,var(--cyl-color) 70%,transparent),color-mix(in srgb,var(--cyl-color) 26%,transparent));opacity:.75}
.kpi-cyl b{position:relative;z-index:1;font-family:var(--font-num);font-size:calc(var(--kpi-value-size,40px) * .5);line-height:1}
.kpi-cyl .kpi-unit{position:relative;z-index:1}
/* 中央翻牌 KPI：无卡片底板，适合放在 hero 中间 */
.kpi.is-ticker .kpi-value b{font-size:calc(var(--kpi-value-size,40px) * 1.35);letter-spacing:1px}
.kpi.is-ticker{gap:2px;text-align:center;align-items:center}
.kpi.is-ticker .kpi-meta{justify-content:center}
.kpi.is-ring{justify-content:center;gap:4px}
.kpi-ring{position:relative;height:min(132px,calc(100% - 48px));max-width:52%;aspect-ratio:1;margin:2px auto;display:grid;place-items:center}
.kpi-ring::before{content:"";position:absolute;inset:0;border-radius:50%;
  background:conic-gradient(var(--ring-color) calc(var(--ring-pct) * 1%),color-mix(in srgb,var(--text) 12%,transparent) 0);
  -webkit-mask:radial-gradient(circle at 50% 50%,transparent 0 61%,var(--black) 61% 73%,transparent 73%);
  mask:radial-gradient(circle at 50% 50%,transparent 0 61%,var(--black) 61% 73%,transparent 73%)}
.kpi-ring::after{content:"";position:absolute;inset:12%;border-radius:50%;border:1px solid color-mix(in srgb,var(--ring-color) 22%,transparent)}
.kpi-ring-center{position:relative;z-index:1;display:flex;align-items:baseline;gap:3px}
.kpi-ring-center b{font-family:var(--font-num);font-size:calc(var(--kpi-value-size,40px) * .62);font-weight:600;color:var(--text);line-height:1}
.kpi.is-compare{gap:5px}
.kpi-compare{display:flex;flex-direction:column;gap:4px}
.kpi-compare-row{display:flex;align-items:baseline;justify-content:space-between;gap:8px;font-size:11px;color:var(--muted)}
.kpi-compare-row b{font-family:var(--font-num);font-size:calc(var(--kpi-value-size,40px) * .56);color:var(--text);font-weight:600;line-height:1}
.kpi-compare-bar{height:5px;border-radius:999px;background:color-mix(in srgb,var(--text) 10%,transparent);overflow:hidden}
.kpi-compare-bar i{display:block;height:100%;border-radius:999px}
.kpi-compare-bar.is-target i{background:color-mix(in srgb,var(--muted) 55%,transparent)}
.kpi.compact{gap:5px;padding:9px 14px 8px 17px}

/* ---------- 排行 ---------- */
/* 行等分容器高度，避免条目少时底部留一大块空白；行高封顶后再把余量分给间距 */
.rank{height:100%;display:flex;flex-direction:column;justify-content:space-between;gap:6px;overflow:hidden}
.rank.rank-cols{display:grid;grid-template-columns:repeat(var(--rank-cols,2),minmax(0,1fr));gap:18px;align-items:start}
.rank-group{display:flex;flex-direction:column;gap:6px;min-width:0}
.rank-group-title{font-size:12px;color:var(--text-2);letter-spacing:1px;padding-bottom:4px;border-bottom:1px solid var(--border)}
.rank-row{display:grid;grid-template-columns:22px minmax(64px, 96px) 1fr 62px;gap:9px;align-items:center;font-size:13px;
  flex:1 1 auto;min-height:24px;max-height:52px}
.rank-no{width:20px;height:20px;line-height:20px;text-align:center;border-radius:4px;font-size:11px;font-weight:700;
  flex:none;color:var(--text-2);background:var(--white-060);font-family:var(--font-num);font-variant-numeric:tabular-nums}
.rank-row:nth-child(1) .rank-no{color:var(--on-accent);background:linear-gradient(135deg, var(--accent), var(--accent-2));
  box-shadow:0 0 12px var(--glow)}
.rank-row:nth-child(2) .rank-no,.rank-row:nth-child(3) .rank-no{color:var(--text);background:var(--white-080);
  border:1px solid var(--border)}
.rank-no.is-badge{border-radius:50%;width:22px;height:22px;line-height:22px;font-size:11px}
.rank-row:nth-child(1) .rank-no.is-badge{background:linear-gradient(135deg,var(--accent),var(--accent-2));color:var(--on-accent);box-shadow:0 0 14px var(--glow)}
.rank-row:nth-child(2) .rank-no.is-badge{background:color-mix(in srgb,var(--accent-2) 38%,transparent);color:var(--text);border:1px solid color-mix(in srgb,var(--accent-2) 55%,transparent)}
.rank-row:nth-child(3) .rank-no.is-badge{background:color-mix(in srgb,var(--warn) 30%,transparent);color:var(--text);border:1px solid color-mix(in srgb,var(--warn) 48%,transparent)}
.rank-name{color:var(--text-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rank-bar{height:8px;border-radius:4px;background:var(--white-060);overflow:hidden}
.rank-bar i{display:block;height:100%;border-radius:4px;background:linear-gradient(90deg, var(--accent), var(--accent-2));
  transform-origin:left center;animation:grow .8s cubic-bezier(.16,1,.3,1) both}
.rank-val{text-align:right;font-family:var(--font-num);font-variant-numeric:tabular-nums;color:var(--text);font-weight:600}

/* ---------- 表格 ---------- */
.w-table .w-body{display:flex;flex-direction:column}
.w-table .tbl{flex:1;min-height:0;height:auto}
.tbl-caption{flex:none;display:flex;align-items:baseline;gap:6px;padding:2px 2px 8px;margin-bottom:6px;border-bottom:1px solid var(--border)}
.tbl-caption span{font-size:11px;color:var(--text-2);letter-spacing:1px}
.tbl-caption b{font-family:var(--font-num);font-size:24px;color:var(--text)}
.tbl-caption small{font-size:11px;color:var(--text-2)}
.tbl.is-risk .tbl-row{border-left:2px solid color-mix(in srgb,var(--warn) 55%,transparent)}
.tbl.is-risk .tbl-row:nth-child(1){border-left-color:var(--bad)}
.tbl{height:100%;display:flex;flex-direction:column;font-size:13px}
.tbl-head,.tbl-row{display:grid;grid-template-columns:var(--cols);gap:8px;padding:0 10px;align-items:center}
.tbl-head{height:32px;flex:none;color:var(--text-2);font-size:12px;letter-spacing:.6px;
  background:linear-gradient(90deg, var(--white-060), transparent 70%)}
.tbl-cell{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tbl-head .is-sortable{cursor:pointer}
.tbl-head .is-sortable::after{content:'⇅';margin-left:4px;color:var(--muted);font-size:10px}
.tbl-head .is-sortable.is-sorted[data-sort-dir="asc"]::after{content:'▲';color:var(--accent)}
.tbl-head .is-sortable.is-sorted[data-sort-dir="desc"]::after{content:'▼';color:var(--accent)}
.tbl-cell.is-num{font-family:var(--font-num);font-variant-numeric:tabular-nums}
.tbl-bar-cell{display:flex;align-items:center;gap:var(--space-2);justify-content:flex-end}
.tbl-bar{position:relative;flex:1;min-width:24px;height:6px;border-radius:var(--radius-pill);background:var(--white-040);overflow:hidden}
.tbl-bar i{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,var(--accent),var(--accent-2));box-shadow:0 0 8px var(--glow)}
.tbl-bar-val{flex:none;min-width:2em;text-align:right;font-family:var(--font-num);font-variant-numeric:tabular-nums}
body[data-mode="light"] .tbl-bar{background:var(--ink-060)}
html.is-still .tbl-bar i,.is-still .tbl-bar i{transition:none}
.cal{--cal-tone:var(--accent);height:100%;display:flex;flex-direction:column;gap:var(--space-2);justify-content:center;font-family:var(--font-num)}
.cal-head{display:flex;align-items:baseline;justify-content:space-between;gap:var(--space-2);min-width:0}
.cal-month{font-size:var(--text-md);font-weight:600;color:var(--text);letter-spacing:.4px;white-space:nowrap}
.cal-summary{font-size:var(--text-xs);color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-family:var(--font)}
.cal-grid{flex:1;display:grid;grid-template-columns:repeat(7,minmax(0,1fr));grid-auto-rows:minmax(24px,1fr);gap:4px}
.cal-dow{display:flex;align-items:center;justify-content:center;font-size:10px;color:var(--muted);letter-spacing:.4px}
.cal-cell{position:relative;display:flex;flex-direction:column;justify-content:space-between;min-height:24px;padding:3px 4px;border-radius:var(--radius-xs);border:1px solid var(--white-040);background:var(--white-030);color:var(--text-2);font-size:10px;line-height:1;overflow:hidden}
.cal-cell.is-empty{background:transparent;border-color:transparent}
.cal-cell.is-on{border-color:color-mix(in srgb,var(--cal-tone) 38%,var(--border));color:var(--text)}
.cal-cell.cal-l1{background:color-mix(in srgb,var(--cal-tone) 16%,var(--white-030))}
.cal-cell.cal-l2{background:color-mix(in srgb,var(--cal-tone) 34%,var(--white-030))}
.cal-cell.cal-l3{background:color-mix(in srgb,var(--cal-tone) 56%,var(--white-030))}
.cal-cell.cal-l4{background:color-mix(in srgb,var(--cal-tone) 82%,var(--white-030));box-shadow:inset 0 0 0 1px var(--cal-tone),0 0 10px var(--glow)}
.cal-cell[data-peak="1"]{box-shadow:inset 0 0 0 1px var(--cal-tone),0 0 12px var(--glow)}
.cal-d{font-variant-numeric:tabular-nums}
.cal-v{margin-top:auto;text-align:right;font-size:9px;opacity:.9;font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cal.is-ok{--cal-tone:var(--ok)}
.cal.is-warn{--cal-tone:var(--warn)}
.cal.is-bad{--cal-tone:var(--bad)}
body[data-mode="light"] .cal-cell{background:var(--ink-020);border-color:var(--ink-060)}
body[data-mode="light"] .cal-cell.cal-l1{background:color-mix(in srgb,var(--cal-tone) 16%,var(--white))}
body[data-mode="light"] .cal-cell.cal-l2{background:color-mix(in srgb,var(--cal-tone) 32%,var(--white))}
body[data-mode="light"] .cal-cell.cal-l3{background:color-mix(in srgb,var(--cal-tone) 52%,var(--white))}
body[data-mode="light"] .cal-cell.cal-l4{background:color-mix(in srgb,var(--cal-tone) 76%,var(--white))}
body[data-mode="light"] .cal-cell.is-empty{background:transparent;border-color:transparent}
.gantt{--gantt-tone:var(--accent);height:100%;display:flex;flex-direction:column;gap:6px;font-family:var(--font)}
.gantt-axis{display:grid;grid-template-columns:var(--gantt-label,120px) 1fr;align-items:center;gap:8px;font-family:var(--font-num);font-size:10px;color:var(--muted);flex:none}
.gantt-range{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gantt-ticks{position:relative;height:16px}
.gantt-tick{position:absolute;top:0;transform:translateX(-50%);white-space:nowrap;font-variant-numeric:tabular-nums}
.gantt-tick:first-child{transform:none}
.gantt-tick:last-child{transform:translateX(-100%)}
.gantt-body{flex:1;min-height:0;display:flex;flex-direction:column;gap:5px;overflow:hidden}
.gantt-row{display:grid;grid-template-columns:var(--gantt-label,120px) 1fr;align-items:center;gap:8px;min-height:20px;flex:1;max-height:34px}
.gantt-name{font-size:var(--text-sm);color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gantt-track{position:relative;height:14px;border-radius:var(--radius-pill);background:var(--white-030);overflow:hidden}
.gantt-bar{position:absolute;top:2px;bottom:2px;min-width:6px;border-radius:var(--radius-pill);background:linear-gradient(90deg,var(--gantt-tone),color-mix(in srgb,var(--gantt-tone) 62%,transparent));box-shadow:0 0 10px var(--glow);overflow:hidden}
.gantt-bar i{position:absolute;inset:0 auto 0 0;display:block;height:100%;border-radius:inherit;background:var(--white-220);border-right:1px solid var(--white-500)}
.gantt-bar.is-ok{--gantt-tone:var(--ok)}
.gantt-bar.is-warn{--gantt-tone:var(--warn)}
.gantt-bar.is-bad{--gantt-tone:var(--bad)}
.gantt-bar.is-info{--gantt-tone:var(--accent-2)}
.gantt-mark{position:absolute;top:0;bottom:0;width:1px;background:var(--warn);box-shadow:0 0 6px var(--warn);opacity:.85}
body[data-mode="light"] .gantt-track{background:var(--ink-060)}
html.is-still .gantt-bar,html.is-still .gantt-mark{animation:none}
.tbl-scroll{flex:1;overflow:hidden;position:relative}
/* 色觉障碍/读屏用：隐藏但保留在无障碍树里 */
.v-hide{position:absolute!important;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;
  clip:rect(0 0 0 0);white-space:nowrap;border:0}
.tbl-track{animation:scrollUp var(--dur, 12s) linear infinite}
.tbl-row{height:var(--row-h,30px);border-bottom:1px solid var(--white-045);color:var(--text)}
.tbl-row:nth-child(odd){background:var(--white-015)}
.tbl-track:hover{animation-play-state:paused}
.tbl-group{height:30px;display:flex;align-items:center;justify-content:space-between;padding:0 10px;
  color:var(--accent);font-size:12px;letter-spacing:.5px;background:var(--white-035)}
.tbl-group i{font-style:normal;color:var(--muted);font-variant-numeric:tabular-nums}
.tbl-row.hl-bad{background:var(--bad-soft);box-shadow:inset 2px 0 0 var(--bad)}
.tbl-row.hl-warn{background:color-mix(in srgb, var(--warn) 8%, transparent);box-shadow:inset 2px 0 0 var(--warn)}
.tbl-row.hl-ok{background:color-mix(in srgb, var(--ok) 8%, transparent);box-shadow:inset 2px 0 0 var(--ok)}
.tbl-row.is-selected{outline:1px solid color-mix(in srgb,var(--accent) 55%,transparent);outline-offset:-1px}
.tbl-row.is-clickable{cursor:pointer}
.tbl-row.is-clickable:hover{background:var(--white-070)}
body[data-mode="light"] .tbl-row.is-clickable:hover{background:var(--ink-050)}
.tbl-data{display:none}

/* ---------- 面板标题涨跌标 / 状态胶囊 ---------- */
.w-tools{margin-left:auto;display:flex;align-items:center;gap:8px;flex:none}
.w-tools + .w-actions{margin-left:8px}
/* v6 A7/A8：面板标题栏内的页签与下拉，空间不够时省略 */
.w-title>span{min-width:0}
.w-title-en{flex:none;font-size:9.5px;line-height:1;letter-spacing:1.2px;color:var(--muted);opacity:.8;text-transform:uppercase;white-space:nowrap}
.w-title-actions{display:inline-flex;align-items:center;gap:4px;flex:none;margin-left:6px}
.w-title-action{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 7px;border:1px solid var(--border);border-radius:4px;background:var(--white-035);color:var(--text-2);font-family:inherit;font-size:10.5px;cursor:pointer;white-space:nowrap}
.w-title-action:hover,.w-title-action:focus-visible{color:var(--accent);border-color:var(--accent);outline:none}
.w-title-action .w-ic{color:var(--icon-primary);width:12px;height:12px}
.w-title-actions + .w-tools{margin-left:6px}
.w-panel-controls{margin-left:auto;display:flex;align-items:center;gap:6px;flex:none;max-width:58%}
.w-panel-controls + .w-tools{margin-left:8px}
.w-panel-controls + .w-actions{margin-left:8px}
.w-panel-tabs{display:inline-flex;align-items:center;gap:4px;min-width:0;overflow:hidden}
.w-panel-tab{height:22px;padding:0 8px;border:1px solid var(--border);border-radius:4px;background:var(--white-035);
  color:var(--text-2);font-family:inherit;font-size:10.5px;line-height:1;letter-spacing:.2px;white-space:nowrap;cursor:pointer;
  display:inline-flex;align-items:center;gap:4px;transition:color .18s ease,background .18s ease,border-color .18s ease}
.w-panel-tab:hover{color:var(--text);border-color:var(--accent)}
.w-panel-tab.is-active{color:var(--on-accent);border-color:transparent;background:linear-gradient(135deg,var(--accent),var(--accent-2))}
.w-panel-tab .w-ic{color:var(--icon-primary);width:12px;height:12px}
.w-panel-select{height:22px;max-width:150px;padding:0 22px 0 8px;border:1px solid var(--border);border-radius:4px;
  background:var(--white-035);color:var(--text-2);font-family:inherit;font-size:10.5px;cursor:pointer;appearance:none;
  background-image:linear-gradient(45deg,transparent 50%,var(--text-2) 50%),linear-gradient(135deg,var(--text-2) 50%,transparent 50%);
  background-position:calc(100% - 11px) 9px,calc(100% - 7px) 9px;background-size:4px 4px,4px 4px;background-repeat:no-repeat}
.w-panel-select:hover,.w-panel-select:focus-visible{color:var(--text);border-color:var(--accent);outline:none}
.w-trend{font-family:var(--font-num);font-size:11.5px;font-weight:600;line-height:1;white-space:nowrap;letter-spacing:.2px}
.w-trend.is-good{color:var(--ok)}
.w-trend.is-bad{color:var(--bad)}
.w-chip{font-style:normal;font-size:10.5px;line-height:1;padding:3px 7px;border-radius:999px;white-space:nowrap;
  border:1px solid color-mix(in srgb, var(--accent) 45%, transparent);color:var(--accent);
  background:color-mix(in srgb, var(--accent) 12%, transparent);letter-spacing:.4px}
.w-chip.is-ok{border-color:color-mix(in srgb, var(--ok) 45%, transparent);color:var(--ok);background:color-mix(in srgb, var(--ok) 12%, transparent)}
.w-chip.is-warn{border-color:color-mix(in srgb, var(--warn) 45%, transparent);color:var(--warn);background:color-mix(in srgb, var(--warn) 12%, transparent)}
.w-chip.is-bad{border-color:color-mix(in srgb, var(--bad) 45%, transparent);color:var(--bad);background:color-mix(in srgb, var(--bad) 12%, transparent)}
#stage[data-chrome="hud"] .w-title.has-tools::after{display:none}

/* ---------- 面板标题动作（表格导出） ---------- */
.w-actions{margin-left:auto;display:flex;align-items:center;gap:6px}
.w-action{border:1px solid var(--border);background:var(--white-050);color:var(--text-2);
  font:inherit;font-size:11px;line-height:1;padding:5px 9px;border-radius:6px;cursor:pointer;
  letter-spacing:.5px;transition:background .15s,color .15s,border-color .15s}
.w-action:hover{border-color:var(--accent);color:var(--text);background:var(--white-100)}
.map-metric.is-active{border-color:var(--accent);color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,transparent)}

/* ---------- 行详情抽屉 ---------- */
.screen-drawer{position:absolute;inset:0;z-index:60;display:flex;justify-content:flex-end}
.screen-drawer[hidden]{display:none}
.drawer-mask{position:absolute;inset:0;background:var(--overlay-drawer-mask);backdrop-filter:blur(2px)}
body[data-mode="light"] .drawer-mask{background:var(--ink-300)}
.drawer-panel{position:relative;width:480px;height:100%;display:flex;flex-direction:column;
  background:var(--bg-2);border-left:1px solid var(--border);
  box-shadow:-30px 0 80px var(--black-350);animation:drawerIn .28s cubic-bezier(.16,1,.3,1) both}
.drawer-head{display:flex;align-items:center;justify-content:space-between;gap:12px;
  padding:18px 22px;border-bottom:1px solid var(--border)}
.drawer-head h2{margin:0;font-size:17px;font-weight:600;color:var(--text);letter-spacing:.5px}
.drawer-close{border:0;background:transparent;color:var(--muted);font-size:22px;line-height:1;
  cursor:pointer;padding:2px 6px;border-radius:6px}
.drawer-close:hover{color:var(--text);background:var(--white-080)}
.drawer-body{padding:18px 22px;overflow:auto;display:flex;flex-direction:column;gap:14px}
.drawer-context{margin:0;font-size:12px;color:var(--muted);letter-spacing:.4px}
.drawer-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 16px;margin:0}
.drawer-grid > div{display:flex;flex-direction:column;gap:3px;padding:8px 10px;border-radius:8px;
  background:var(--white-035);border:1px solid var(--border)}
body[data-mode="light"] .drawer-grid > div{background:var(--ink-020)}
.drawer-grid dt{font-size:11px;color:var(--muted);letter-spacing:.4px}
.drawer-grid dd{margin:0;font-size:14px;color:var(--text);font-variant-numeric:tabular-nums;word-break:break-all}
.drawer-note{margin:0;font-size:12px;line-height:1.6;color:var(--text-2);padding:10px 12px;
  border-left:2px solid var(--accent);background:var(--white-030)}
.drawer-actions{margin-top:auto;display:flex;justify-content:flex-end}
.drawer-copy{border:1px solid var(--border);background:var(--white-050);color:var(--text);
  font:inherit;font-size:12px;padding:8px 14px;border-radius:8px;cursor:pointer}
.drawer-copy:hover{border-color:var(--accent);background:var(--white-100)}
@keyframes drawerIn{from{transform:translateX(28px);opacity:0}to{transform:translateX(0);opacity:1}}

/* ---------- 底部 Ticker ---------- */
.ticker{height:100%;display:flex;align-items:center;overflow:hidden;position:relative}
.ticker::before,.ticker::after{content:"";position:absolute;top:0;bottom:0;width:24px;z-index:2;pointer-events:none}
.ticker::before{left:0;background:linear-gradient(90deg,var(--panel),transparent)}
.ticker::after{right:0;background:linear-gradient(270deg,var(--panel),transparent)}
.ticker-track{display:flex;align-items:center;gap:28px;white-space:nowrap;animation:tickerMove var(--ticker-speed,28s) linear infinite;will-change:transform;padding-left:18px}
.ticker-item{display:inline-flex;align-items:center;gap:8px;font-size:12px;color:var(--text-2);letter-spacing:.3px}
.ticker-item time{font-family:var(--font-num);font-size:11px;color:var(--muted);font-variant-numeric:tabular-nums}
.ticker-item b{font-weight:500;color:var(--text)}
.ticker-item.is-warn b{color:var(--warn)}.ticker-item.is-bad b{color:var(--bad)}.ticker-item.is-ok b{color:var(--ok)}.ticker-item.is-accent b{color:var(--accent)}
.ticker-item::before{content:"";width:5px;height:5px;border-radius:50%;background:currentColor;opacity:.8;flex:none}
@keyframes tickerMove{from{transform:translateX(0)}to{transform:translateX(-50%)}}
@media (prefers-reduced-motion: reduce){.ticker-track{animation:none}}
#stage[data-fx="off"] .ticker-track{animation:none}

/* ---------- C7 环形仪表组 ---------- */
.ring-group{height:100%;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;align-items:center}
.ring-cell{--ring-color:var(--accent);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-width:0}
.ring-gauge{position:relative;width:min(118px,72%);aspect-ratio:1;display:grid;place-items:center}
.ring-gauge::before{content:"";position:absolute;inset:0;border-radius:50%;
  background:conic-gradient(var(--ring-color) var(--ring-pct,0%),var(--white-070) 0);
  mask:radial-gradient(circle,transparent 57%,var(--black) 59%);-webkit-mask:radial-gradient(circle,transparent 57%,var(--black) 59%)}
.ring-gauge::after{content:"";position:absolute;inset:16%;border-radius:50%;border:1px solid color-mix(in srgb,var(--ring-color) 16%,transparent)}
.ring-gauge span{position:relative;z-index:1;display:flex;align-items:baseline;gap:3px;color:var(--text)}
.ring-gauge b{font-family:var(--font-num);font-size:24px;line-height:1;font-variant-numeric:tabular-nums}
.ring-gauge small{font-size:11px;color:var(--text-2)}
.ring-label{font-size:12px;color:var(--text-2);letter-spacing:.4px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ring-cell.is-ok{--ring-color:var(--ok)}.ring-cell.is-warn{--ring-color:var(--warn)}.ring-cell.is-bad{--ring-color:var(--bad)}.ring-cell.is-accent{--ring-color:var(--accent)}
/* ---------- C8 圆柱液位组 ---------- */
.cylinder-group{height:100%;display:grid;grid-template-columns:repeat(var(--cyl-count,3),minmax(0,1fr));gap:14px;align-items:center;justify-items:center}
.cylinder-cell{--cyl-color:var(--accent);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;min-width:0;width:100%;height:100%}
.cylinder-cell.is-ok{--cyl-color:var(--ok)}.cylinder-cell.is-warn{--cyl-color:var(--warn)}.cylinder-cell.is-bad{--cyl-color:var(--bad)}
.cylinder{position:relative;width:min(64px,58%);height:min(150px,70%);border-radius:26px/18px;
  border:1px solid color-mix(in srgb,var(--cyl-color) 42%,var(--border));background:var(--white-035);
  box-shadow:inset 0 0 18px color-mix(in srgb,var(--cyl-color) 10%,transparent);overflow:hidden}
.cylinder::before{content:"";position:absolute;left:0;right:0;bottom:0;height:var(--level,0%);
  background:linear-gradient(180deg,color-mix(in srgb,var(--cyl-color) 78%,transparent),color-mix(in srgb,var(--cyl-color) 32%,transparent));
  box-shadow:0 -6px 18px color-mix(in srgb,var(--cyl-color) 32%,transparent)}
.cylinder::after{content:"";position:absolute;left:18%;right:18%;top:6%;height:1px;background:color-mix(in srgb,var(--cyl-color) 55%,transparent);opacity:.8;box-shadow:0 12px 0 color-mix(in srgb,var(--cyl-color) 30%,transparent),0 24px 0 color-mix(in srgb,var(--cyl-color) 20%,transparent)}
.cylinder span{position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);z-index:1;display:flex;align-items:baseline;justify-content:center;gap:2px;color:var(--text);text-shadow:0 1px 6px var(--black-600)}
.cylinder b{font-family:var(--font-num);font-size:18px;line-height:1}
.cylinder small{font-size:10px;color:var(--text-2)}
.cylinder-label{font-size:12px;color:var(--text-2);letter-spacing:.3px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* ---------- C9–C11 行业剖面 ---------- */
.w-profile .w-body{position:relative}
.profile-water,.profile-pipe{position:relative;height:100%;min-height:0}
.profile-water svg,.profile-pipe svg{width:100%;height:100%;display:block;overflow:visible}
.profile-badge{position:absolute;right:10px;top:8px;z-index:2;display:flex;align-items:baseline;gap:5px;padding:5px 9px;border-radius:6px;
  background:var(--black-280);border:1px solid var(--border);font-size:10px;color:var(--text-2)}
.profile-badge b{font-family:var(--font-num);font-size:16px;color:var(--text)}
.profile-badge small{font-size:10px;color:var(--text-2)}
.profile-badge + .profile-badge{right:auto;left:10px}
.wl-label{position:absolute;right:16px;transform:translateY(-50%);display:inline-flex;align-items:baseline;gap:5px;font-size:11px;letter-spacing:.2px;white-space:nowrap;text-shadow:0 1px 6px var(--black-550)}
.wl-label b{font-weight:600;color:currentColor}
.wl-label em{font-style:normal;font-family:var(--font-num);font-size:14px;color:currentColor}
.wl-label.is-current{left:16px;right:auto;color:var(--text);background:color-mix(in srgb,var(--panel) 72%,transparent);padding:3px 7px;border-radius:4px;border:1px solid color-mix(in srgb,var(--accent) 28%,transparent)}
.wl-label.is-current em{font-size:20px;color:var(--accent)}
.pipe-label{position:absolute;transform:translate(-50%,-135%);font-size:11px;color:var(--text-2);white-space:nowrap;text-shadow:0 1px 6px var(--black-550);letter-spacing:.2px}
.profile-empty{display:grid;place-items:center;height:100%;color:var(--muted);font-size:12px}
.supply-demand{height:100%;display:grid;grid-template-columns:1fr 26px 1fr 26px 1fr;align-items:center;gap:6px}
.sd-col{display:flex;flex-direction:column;gap:7px;min-width:0}
.sd-title{font-size:10px;letter-spacing:1px;color:var(--muted);text-transform:uppercase;border-bottom:1px solid var(--border);padding-bottom:4px}
.sd-node{display:flex;flex-direction:column;gap:2px;padding:7px 9px;border-radius:6px;border:1px solid var(--border);
  background:color-mix(in srgb,var(--accent) 5%,transparent);min-width:0}
.sd-node b{font-size:11px;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sd-node span{font-family:var(--font-num);font-size:15px;color:var(--accent);line-height:1}
.sd-node small{font-size:9px;color:var(--text-2);margin-left:2px}
.sd-col.is-plant .sd-node{background:color-mix(in srgb,var(--accent-2) 8%,transparent)}
.sd-col.is-user .sd-node{background:color-mix(in srgb,var(--ok) 7%,transparent)}
.sd-col.is-user .sd-node span{color:var(--ok)}
.sd-arrow{display:block;height:1px;background:linear-gradient(90deg,transparent,var(--accent),transparent);position:relative}
.sd-arrow::after{content:"";position:absolute;right:-1px;top:-3px;border-left:5px solid var(--accent);border-top:3.5px solid transparent;border-bottom:3.5px solid transparent}
.sd-empty{font-size:11px;color:var(--muted);text-align:center}
/* ---------- C13 Top3 卡片 ---------- */
.top3{height:100%;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;align-items:stretch;padding:2px}
.top3-card{position:relative;display:flex;align-items:center;gap:10px;padding:12px 14px;border-radius:10px;
  border:1px solid var(--border);background:linear-gradient(160deg,var(--white-050),var(--white-015));overflow:hidden}
.top3-card::after{content:"";position:absolute;right:-18px;bottom:-22px;width:70px;height:70px;border-radius:50%;background:currentColor;opacity:.08}
.top3-no{flex:none;display:grid;place-items:center;width:26px;height:26px;border-radius:50%;font-family:var(--font-num);font-size:13px;font-weight:800;color:var(--muted);background:var(--white-060);border:1px solid var(--border)}
.top3-main{min-width:0;display:flex;flex-direction:column;gap:3px}
.top3-main b{font-size:13px;color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.top3-main strong{font-family:var(--font-num);font-size:24px;line-height:1;color:var(--accent);font-variant-numeric:tabular-nums}
.top3-main small{font-size:11px;color:var(--text-2);margin-left:3px}
.top3-card.is-rank-1{border-color:color-mix(in srgb,var(--accent) 52%,var(--border));background:linear-gradient(160deg,color-mix(in srgb,var(--accent) 18%,transparent),var(--white-020))}
.top3-card.is-rank-1 .top3-no{color:var(--on-accent);background:linear-gradient(135deg,var(--accent),var(--accent-2));border-color:transparent;box-shadow:0 0 14px var(--glow)}
.top3-card.is-rank-2 .top3-no{color:var(--text);background:color-mix(in srgb,var(--accent-2) 34%,transparent)}
.top3-card.is-rank-3 .top3-no{color:var(--text);background:color-mix(in srgb,var(--warn) 28%,transparent)}
/* ---------- 进度 ---------- */
.progress{height:100%;display:flex;flex-direction:column;gap:8px;overflow:hidden;padding:2px 2px 0}
.progress.is-sparse{justify-content:space-evenly}
.rank.is-sparse .rank-row{flex:1 1 auto;max-height:none}
.metrics.is-sparse{align-content:space-evenly}
.status-grid.is-sparse{grid-auto-rows:minmax(64px,1fr);align-content:space-evenly}
.progress-row{display:flex;flex-direction:column;gap:4px}
.progress-top{display:flex;align-items:center;gap:6px}
.progress-top span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.progress-icon{flex:none;display:inline-flex;width:18px;height:18px;align-items:center;justify-content:center;border-radius:4px;
  color:var(--accent);background:color-mix(in srgb,var(--accent) 10%,transparent)}
.progress-icon svg{width:12px;height:12px}
.progress-top b{margin-left:auto;font-family:var(--font-num)}
.progress-pct{font-style:normal;font-family:var(--font-num);color:var(--accent);font-size:12px;min-width:38px;text-align:right}
.progress-top{display:flex;justify-content:space-between;font-size:12px;line-height:16px;color:var(--text-2)}
.progress-top b{color:var(--text);font-weight:600;font-variant-numeric:tabular-nums}
.progress-bar{height:6px;border-radius:4px;background:var(--white-060);overflow:hidden}
.progress-bar i{display:block;height:100%;border-radius:4px;background:linear-gradient(90deg, var(--accent), var(--accent-2));
  transform-origin:left center;animation:grow .9s cubic-bezier(.16,1,.3,1) both}

/* ---------- 舞台装饰档位 ---------- */
#stage[data-decor="none"] .stage-fx,#stage[data-decor="none"] .stage-frame{display:none}
/* 机械边框：内嵌双层描边 + 四角切板 */
#stage[data-decor="mechanical"]::after{content:"";position:absolute;inset:14px;pointer-events:none;z-index:2;border:1px solid color-mix(in srgb,var(--accent) 38%,transparent);clip-path:polygon(18px 0,calc(100% - 18px) 0,100% 18px,100% calc(100% - 18px),calc(100% - 18px) 100%,18px 100%,0 calc(100% - 18px),0 18px);box-shadow:inset 0 0 0 4px var(--black-280),inset 0 0 28px color-mix(in srgb,var(--accent) 10%,transparent)}
#stage[data-decor="mechanical"] .stage-frame .corner{width:34px;height:34px;border-color:var(--accent);opacity:.85}
#stage[data-decor="mechanical"] .screen-header{filter:drop-shadow(0 0 18px color-mix(in srgb,var(--accent) 24%,transparent))}
/* 六边形 KPI：无卡片边框时形成六角铭牌 */
.kpi.is-hex{clip-path:polygon(12% 0,88% 0,100% 50%,88% 100%,12% 100%,0 50%);background:color-mix(in srgb,var(--panel) 82%,transparent);border:1px solid color-mix(in srgb,var(--accent) 45%,transparent);padding:10px 22px;min-height:88%;display:flex;flex-direction:column;justify-content:center}
#stage[data-decor="hex-grid"]::after{content:"";position:absolute;inset:0;pointer-events:none;z-index:1;opacity:.45;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='56' height='96' viewBox='0 0 56 96'%3E%3Cpath d='M28 2 52 16v28L28 58 4 44V16Z' fill='none' stroke='%2300aeff' stroke-opacity='.22'/%3E%3Cpath d='M28 58 52 72v22M28 58 4 72v22' fill='none' stroke='%2300aeff' stroke-opacity='.22'/%3E%3C/svg%3E");background-size:56px 96px;mix-blend-mode:screen}
#stage[data-decor="grid"]{background-image:
  linear-gradient(var(--grid) 1px, transparent 1px),
  linear-gradient(90deg, var(--grid) 1px, transparent 1px);
  background-size:48px 48px, 48px 48px}
#stage[data-decor="radar"]::after{content:"";position:absolute;left:50%;top:56%;width:min(78vh,74vw);aspect-ratio:1;transform:translate(-50%,-50%);
  pointer-events:none;z-index:0;border-radius:50%;
  background:repeating-radial-gradient(circle,color-mix(in srgb,var(--accent) 16%,transparent) 0 1px,transparent 1px 64px);
  -webkit-mask:radial-gradient(circle,var(--black) 0 58%,transparent 74%);mask:radial-gradient(circle,var(--black) 0 58%,transparent 74%);opacity:.55}
#stage[data-decor="radar"]::before{content:"";position:absolute;left:50%;top:56%;width:min(78vh,74vw);aspect-ratio:1;transform:translate(-50%,-50%);
  pointer-events:none;z-index:0;border-radius:50%;border:1px solid color-mix(in srgb,var(--accent) 18%,transparent);opacity:.6}
#stage[data-decor="star"]::after{content:"";position:absolute;inset:0;pointer-events:none;z-index:1;
  background-image:radial-gradient(circle, var(--white-350) 1px, transparent 1.4px);
  background-size:97px 83px;opacity:.35}

/* ---------- stage 满屏叠层 ---------- */
#stage .w.bleed{background:transparent;border:none;box-shadow:none;border-radius:0}
#stage .w.bleed .w-body{left:0;right:0;top:0;bottom:0}
#stage .w.bleed .w-title{background:transparent}
#stage .w.panel-translucent{background:color-mix(in srgb, var(--panel) 42%, transparent);
  backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}

/* ---------- 紧凑密度 ---------- */
#stage[data-density="compact"] .w-title,.w.is-compact .w-title{height:32px;padding:0 10px;font-size:12px}
#stage[data-density="compact"] .w-body,.w.is-compact .w-body{top:40px;left:8px;right:8px;bottom:6px}
#stage[data-density="compact"] .w.no-title .w-body,.w.is-compact.no-title .w-body{top:8px}
#stage[data-density="compact"] .metrics,.w.is-compact .metrics{gap:5px;padding:0}
#stage[data-density="compact"] .metric-cell,.w.is-compact .metric-cell{padding:5px 7px}
#stage[data-density="compact"] .metric-value,.w.is-compact .metric-value{font-size:18px}
#stage[data-density="compact"] .progress,.w.is-compact .progress{gap:5px}
#stage[data-density="compact"] .rank-row,.w.is-compact .rank-row{height:26px}

/* ---------- 迷你指标格 ---------- */
.metrics{height:100%;display:grid;grid-template-columns:repeat(var(--metric-columns,2),minmax(0,1fr));
  grid-auto-rows:minmax(0,1fr);gap:8px;overflow:hidden;padding:2px}
.metric-cell{display:flex;flex-direction:column;justify-content:center;gap:3px;min-width:0;
  padding:8px 10px;border-radius:6px;background:var(--white-035);
  border:1px solid var(--white-050)}
.metrics.is-icon .metric-cell{flex-direction:row;align-items:center;gap:10px;padding:9px 10px}
.metric-icon{flex:none;display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:50%;
  color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,transparent);
  border:1px solid color-mix(in srgb,var(--accent) 32%,transparent)}
.metric-icon-svg{width:18px;height:18px}
.metric-main{display:flex;flex-direction:column;gap:2px;min-width:0}
.metric-main .metric-value{font-size:19px}
.metrics.is-strip{gap:0;padding:0;border:0;background:none}
.metrics.is-strip .metric-cell{border:0;border-radius:0;background:none;border-right:1px solid var(--border);padding:2px 12px}
.metrics.is-strip .metric-cell:last-child{border-right:0}
.metrics.is-strip .metric-value{font-size:26px}
.metrics.is-hex .metric-cell{clip-path:polygon(12% 0,88% 0,100% 50%,88% 100%,12% 100%,0 50%);border:1px solid color-mix(in srgb,var(--accent) 26%,var(--border));background:linear-gradient(160deg,color-mix(in srgb,var(--accent) 10%,transparent),var(--white-020));padding:12px 20px;align-items:center;text-align:center}
.metrics.is-hex .metric-label{font-size:10px;letter-spacing:.4px}
.metrics.is-hex .metric-value{font-size:22px}
.metric-label{font-size:11px;line-height:15px;color:var(--text-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.metric-value{display:flex;align-items:baseline;gap:4px;font-family:var(--font-num);font-size:22px;
  font-weight:700;line-height:1.1;color:var(--text);font-variant-numeric:tabular-nums}
.metric-value small{font-size:11px;font-weight:400;color:var(--text-2)}
.metric-delta{font-size:11px;line-height:15px;font-variant-numeric:tabular-nums;color:var(--muted)}
.metric-delta.is-ok{color:var(--ok)}
.metric-delta.is-bad{color:var(--bad)}
body[data-mode="light"] .metric-cell{background:var(--ink-030);border-color:var(--ink-060)}
.metric-cell.is-linked{background:color-mix(in srgb,var(--accent) 14%,transparent);border-color:color-mix(in srgb,var(--accent) 45%,var(--border))}

/* ---------- 时间轴 ---------- */
.timeline{height:100%;overflow:hidden;position:relative;padding-left:15px}
.timeline::before{content:"";position:absolute;left:4px;top:8px;bottom:8px;width:1px;background:var(--border)}
.tl-item{position:relative;padding:0 0 14px 0;font-size:13px;line-height:1.5}
.tl-item::before{content:"";position:absolute;left:-15px;top:5px;width:7px;height:7px;border-radius:50%;
  background:var(--muted);box-shadow:0 0 0 3px var(--white-030)}
.tl-item.done::before{background:var(--accent)}
.tl-item.active::before{background:var(--accent-2);box-shadow:0 0 12px var(--accent-2)}
.tl-item.error::before{background:var(--bad);box-shadow:0 0 12px var(--bad-glow)}
.tl-time{display:inline-block;color:var(--text-2);font-size:11px;margin-right:9px;padding:0 6px;line-height:16px;
  border-radius:3px;background:var(--white-045);font-variant-numeric:tabular-nums}
.tl-text{color:var(--text)}

/* ---------- 状态 ---------- */
.status-grid{display:grid;grid-template-columns:repeat(var(--cols,2), minmax(0,1fr));grid-auto-rows:minmax(0,1fr);
  gap:10px;height:100%;overflow:hidden}
.status-card{--state-color:var(--muted);position:relative;border:1px solid var(--border);border-radius:8px;padding:9px 12px;
  display:flex;flex-direction:column;justify-content:center;gap:5px;background:var(--white-022);overflow:hidden}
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
.s-offline,.s-idle{--state-color:var(--muted)}

/* ---------- 列表 ---------- */
.list{height:100%;overflow:hidden;display:flex;flex-direction:column;gap:8px}
.list.is-sparse{justify-content:space-between}
.list.is-sparse .list-item{flex:1;max-height:96px}
.list-item{display:grid;grid-template-columns:58px 1fr;gap:9px;align-items:center;font-size:13px;
  padding:7px 10px;border-left:2px solid var(--accent);border-radius:0 4px 4px 0;
  background:var(--white-022)}
.list-item .t{color:var(--text-2);font-size:11px;font-variant-numeric:tabular-nums}
.list-item .x{color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.list-item.critical{border-left-color:var(--bad);background:var(--bad-soft)}
.list-item.major{border-left-color:color-mix(in srgb, var(--warn) 60%, var(--bad));
  background:color-mix(in srgb, var(--warn) 8%, transparent)}
.list-item.minor{border-left-color:var(--warn)}
.list-item.info{border-left-color:var(--accent)}

/* ---------- 流程 ---------- */
.flow{height:100%;overflow:hidden}
.flow.is-horizontal{display:flex;align-items:center;justify-content:center;gap:26px}
.flow.is-vertical{display:flex;flex-direction:column;gap:22px}
.flow-node{--state-color:var(--accent);position:relative;min-width:0;min-height:78px;
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding:11px 10px;
  border:1px solid var(--border);border-radius:9px;text-align:center;
  background:linear-gradient(160deg, var(--white-050), var(--white-012))}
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
.flow-node.s-pending{--state-color:var(--flow-state-pending)}
.flow-node.s-warn{--state-color:var(--warn)}
.flow-node.s-bad{--state-color:var(--bad)}

/* ---------- 文本 / 自定义 / 图片 ---------- */
.text-block{height:100%;display:flex;flex-direction:column;justify-content:center;line-height:1.65;color:var(--text);overflow:hidden;overflow-wrap:anywhere;word-break:break-word}.text-block.is-tight{font-size:12.5px!important;line-height:1.48}.text-block.is-xlong{font-size:11px!important;line-height:1.4;justify-content:flex-start}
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
  background:linear-gradient(135deg, var(--white-030), transparent)}

/* ---------- 底部 ---------- */
.screen-footer{position:absolute;left:24px;right:24px;bottom:12px;height:16px;display:flex;align-items:center;
  justify-content:space-between;font-size:11px;letter-spacing:1px;color:var(--muted);z-index:2}
.data-status{flex:none;margin-right:12px;padding:1px 7px;border:1px solid color-mix(in srgb,var(--accent) 32%,var(--border));border-radius:999px;color:var(--accent);font-size:10px;letter-spacing:.4px;white-space:nowrap;background:color-mix(in srgb,var(--accent) 6%,transparent)}
#footer-left{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.screen-footer::before{content:"";position:absolute;left:0;right:0;top:-6px;height:1px;
  background:linear-gradient(90deg, transparent, var(--border) 20%, var(--border) 80%, transparent);opacity:.6}

/* 首屏之后切状态：只跳过入场动画（面板上升、条状增长），表格滚动等常驻动效保留 */
#stage.is-live .w{animation:none!important;opacity:1!important;transform:none!important}
#stage.is-live .rank-bar i,#stage.is-live .progress-bar i{animation:none!important;transform:none!important}

@keyframes rise{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
@keyframes popIn{from{opacity:0;transform:translate(-50%,-96%) scale(.96)}to{opacity:1;transform:translate(-50%,-100%) scale(1)}}
@keyframes starDrift{to{background-position:150px 150px, 0 0, 0 0, 0 0}}
@keyframes fxSpin{to{transform:rotate(360deg)}}
@keyframes orbitDash{to{stroke-dashoffset:-60}}
@keyframes fxScan{0%{transform:translateY(0)}100%{transform:translateY(1520px)}}
@keyframes fxFloat{0%,100%{transform:translate3d(0,0,0) scale(1)}50%{transform:translate3d(60px,-40px,0) scale(1.12)}}
@keyframes cornerBreath{0%,100%{opacity:.22}50%{opacity:.9}}
@keyframes titleShimmer{0%{background-position:0% center}100%{background-position:240% center}}
@keyframes clockPulse{0%,100%{text-shadow:0 0 10px var(--glow)}50%{text-shadow:0 0 20px var(--accent)}}
@keyframes edgeSweep{0%{background-position:220% 0}100%{background-position:-20% 0}}
@keyframes kpiGlow{0%,100%{text-shadow:0 0 16px color-mix(in srgb, var(--accent) 20%, transparent)}
  50%{text-shadow:0 0 30px color-mix(in srgb, var(--accent) 58%, transparent)}}
@keyframes grow{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.35}}
@keyframes scrollUp{from{transform:translateY(0)}to{transform:translateY(-50%)}}

/* ---------- 整屏驾驶舱外框：角标与侧轨只落在面板外的边距里 ---------- */
.stage-frame{position:absolute;inset:6px 10px 18px;pointer-events:none;z-index:0}
.stage-frame .corner{position:absolute;width:46px;height:46px;opacity:calc(.4 * var(--fx-frame-opacity));
  border:1.5px solid color-mix(in srgb, var(--accent) 60%, transparent);
  filter:drop-shadow(0 0 8px var(--glow));animation:frameBreath var(--fx-frame-dur) ease-in-out infinite}
.stage-frame .corner.tl{left:0;top:0;border-right:0;border-bottom:0}
.stage-frame .corner.tr{right:0;top:0;border-left:0;border-bottom:0;animation-delay:1.5s}
.stage-frame .corner.bl{left:0;bottom:0;border-right:0;border-top:0;animation-delay:3s}
.stage-frame .corner.br{right:0;bottom:0;border-left:0;border-top:0;animation-delay:4.5s}
.stage-frame .rail{position:absolute;top:70px;bottom:40px;width:1px;opacity:calc(.3 * var(--fx-frame-opacity));
  background:linear-gradient(180deg, transparent, color-mix(in srgb, var(--accent) 40%, transparent) 18%,
    color-mix(in srgb, var(--accent) 40%, transparent) 82%, transparent)}
.stage-frame .rail.l{left:0}
.stage-frame .rail.r{right:0}
@keyframes frameBreath{0%,100%{opacity:.22}50%{opacity:.62}}
body[data-mode="light"] .stage-frame .corner,body[data-mode="light"] .stage-frame .rail{opacity:calc(.28 * var(--fx-frame-opacity))}

/* ---------- HUD 2.0：面板描边流光 / 四角标 / 扫光 / 组件辉光 ---------- */
@property --w-edge-angle{syntax:"<angle>";inherits:false;initial-value:0deg}
.w{animation-fill-mode:backwards;border-color:color-mix(in srgb, var(--accent) 18%, var(--border));
  transition:border-color .25s ease, box-shadow .3s ease}
.w:hover{border-color:color-mix(in srgb, var(--accent) 55%, var(--border))}
.w:not(.w-kpi):not(.bare){background-image:
  radial-gradient(120% 90% at 15% 0%, color-mix(in srgb, var(--accent) 9%, transparent), transparent 62%),
  linear-gradient(160deg, var(--panel), var(--panel-2))}
/* 环形渐变描边，绕面板转一圈的高光 */
.w-edge{position:absolute;inset:0;border-radius:inherit;padding:1px;pointer-events:none;z-index:3;opacity:calc(.9 * var(--fx-edge-opacity));
  background:conic-gradient(from var(--w-edge-angle), transparent 0 60%, var(--accent) 74%, var(--accent-2) 82%, transparent 92% 100%);
  -webkit-mask:linear-gradient(var(--black) 0 0) content-box, linear-gradient(var(--black) 0 0);
  -webkit-mask-composite:xor;
  mask:linear-gradient(var(--black) 0 0) content-box, linear-gradient(var(--black) 0 0);
  mask-composite:exclude;
  animation:wEdgeSpin var(--fx-edge-dur) linear infinite}
.w:nth-child(2n) .w-edge{animation-duration:calc(var(--fx-edge-dur) * 1.27);animation-delay:-2.2s}
.w:nth-child(3n) .w-edge{animation-duration:calc(var(--fx-edge-dur) * 1.53);animation-delay:-5s}
.w:nth-child(4n+1) .w-edge{animation-delay:-1.4s}
@keyframes wEdgeSpin{to{--w-edge-angle:360deg}}
/* 四角标改为所有面板常显，悬停点亮 */
.w .w-corner{display:block;opacity:.5;transition:opacity .3s ease, box-shadow .3s ease}
.w:hover .w-corner{opacity:1;box-shadow:0 0 10px var(--glow)}
.w-kpi .w-corner{display:block;width:9px;height:9px;opacity:.45;
  border-color:color-mix(in srgb, var(--accent) 75%, transparent)}
.w.is-hero .w-corner{opacity:.9}
/* 面板内只保留静态内框；斜向扫光已移除（视觉太乱） */
.w-sheen{position:absolute;inset:0;border-radius:inherit;overflow:hidden;pointer-events:none;z-index:2}
/* 内嵌细框：在面板里再收一圈，形成双层科技边框 */
.w-sheen::after{content:"";position:absolute;inset:5px;border-radius:8px;pointer-events:none;
  border:1px solid color-mix(in srgb, var(--accent) 15%, transparent);
  box-shadow:inset 0 0 20px -10px var(--glow)}
.w-kpi .w-sheen::after,.w.no-title .w-sheen::after{display:none}
/* 标题栏：渐变底 + 文字辉光 + 底部扫描光 */
.w-title{border-bottom-color:color-mix(in srgb, var(--accent) 22%, var(--border));
  background:linear-gradient(90deg, color-mix(in srgb, var(--accent) 12%, transparent), var(--white-020) 46%, transparent 70%)}
.w-title span{text-shadow:0 0 14px color-mix(in srgb, var(--accent) 45%, transparent)}
.w-title::after{content:"";position:absolute;left:12px;right:12px;bottom:-1px;height:1px;pointer-events:none;
  background:linear-gradient(90deg, transparent 0 20%, var(--accent) 45%, var(--accent-2) 55%, transparent 80%);
  opacity:.75}

.w-index{color:var(--accent);border-color:color-mix(in srgb, var(--accent) 40%, transparent);
  box-shadow:0 0 10px -2px var(--glow)}
/* KPI 卡：描边更亮，右上角加一段光条 */
.w-kpi{border-color:color-mix(in srgb, var(--accent) 26%, var(--border));
  box-shadow:inset 0 1px 0 var(--panel-inset-glow-12), inset 0 0 40px var(--black-160),
    0 0 22px -12px var(--glow), 0 8px 24px var(--black-180)}
.w-kpi:hover{box-shadow:inset 0 1px 0 var(--panel-inset-glow-16-2), inset 0 0 40px var(--black-120),
    0 0 30px -10px var(--glow), 0 10px 26px var(--black-200)}
.kpi::after{content:"";position:absolute;right:12px;top:10px;width:30px;height:2px;pointer-events:none;
  background:linear-gradient(90deg, transparent, var(--accent));opacity:.55;
  transform-origin:right center;animation:kpiAccent 3.6s ease-in-out infinite}
@keyframes kpiAccent{0%,100%{opacity:.3;transform:scaleX(.65)}50%{opacity:.9;transform:scaleX(1)}}
/* 排行 / 进度条：流动高光 + 冠军辉光 */
.rank-bar i,.progress-bar i{position:relative;overflow:hidden}
.rank-bar i::after,.progress-bar i::after{content:"";position:absolute;inset:0;
  background:linear-gradient(100deg, transparent 34%, var(--white-550) 50%, transparent 66%);
  transform:translateX(-130%);animation:barShine 3.6s ease-in-out infinite}
@keyframes barShine{0%,55%{transform:translateX(-130%)}88%,100%{transform:translateX(130%)}}
.rank-row:nth-child(1) .rank-bar i{box-shadow:0 0 14px var(--glow)}
/* 状态卡：悬停按状态色发光，在线点脉冲 */
.status-card{transition:border-color .25s ease, box-shadow .25s ease}
.status-card:hover{border-color:color-mix(in srgb, var(--state-color) 55%, transparent);
  box-shadow:0 0 20px -10px var(--state-color)}
.s-online .dot,.s-running .dot,.s-warning .dot,.s-error .dot{animation:dotPulse 2.2s ease-in-out infinite}
@keyframes dotPulse{0%,100%{opacity:.7;transform:scale(.9)}50%{opacity:1;transform:scale(1.25)}}
/* 告警列表：严重条目边缘呼吸 */
.list-item{transition:background .25s ease, box-shadow .25s ease}
.list-item:hover{background:var(--white-060)}
.list-item.critical{animation:critPulse 2.6s ease-in-out infinite}
@keyframes critPulse{0%,100%{box-shadow:0 0 0 0 transparent}50%{box-shadow:0 0 18px -8px var(--bad-glow)}}
/* 表格：表头点亮 + 数据区下移扫描光 */
.tbl-head{color:var(--text);text-shadow:0 0 10px color-mix(in srgb, var(--accent) 30%, transparent);
  background:linear-gradient(90deg, color-mix(in srgb, var(--accent) 16%, transparent), transparent 72%)}
.tbl-scroll::after{content:"";position:absolute;left:0;right:0;top:0;height:42%;pointer-events:none;
  background:linear-gradient(180deg, transparent, var(--panel-sheen-glow-06) 78%, var(--panel-sheen-glow-14) 100%);
  animation:tblScan 5.5s linear infinite}
@keyframes tblScan{0%{transform:translateY(-100%)}100%{transform:translateY(340%)}}
/* 时间轴激活节点 / 流程当前节点：脉冲光晕 */
.tl-item.active::before{animation:nodePulse 2.2s ease-in-out infinite}
@keyframes nodePulse{0%,100%{box-shadow:0 0 0 3px var(--white-050),0 0 10px var(--accent-2)}
  50%{box-shadow:0 0 0 7px var(--white-000),0 0 18px var(--accent-2)}}
.flow-node.s-active{animation:flowPulse 3s ease-in-out infinite}
@keyframes flowPulse{0%,100%{box-shadow:0 0 0 1px color-mix(in srgb, var(--accent) 30%, transparent),0 0 16px -10px var(--accent)}
  50%{box-shadow:0 0 0 1px color-mix(in srgb, var(--accent) 65%, transparent),0 0 30px -8px var(--accent)}}


.w-selector .w-body{height:100%}
.selector{height:100%;display:flex;align-items:center;gap:8px;overflow:hidden}
.selector-item{flex:1;min-width:0;height:34px;border:1px solid color-mix(in srgb,var(--accent) 28%,transparent);background:color-mix(in srgb,var(--accent) 6%,transparent);color:var(--text-2);display:flex;align-items:center;justify-content:center;gap:6px;font:inherit;font-size:12px;cursor:pointer}
.selector-item b{color:var(--text);font-weight:600}
.selector-item.is-active{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 18%,transparent);color:var(--text)}
/* ---------- Globe / Media / Dock ---------- */
.w-globe .w-body{overflow:hidden}
.globe-wrap{height:100%;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 50% 42%,color-mix(in srgb,var(--accent) 16%,transparent),transparent 58%),radial-gradient(circle at 50% 52%,color-mix(in srgb,var(--accent-2) 8%,transparent),transparent 64%)}
.globe-svg{position:relative;z-index:1;width:100%;height:100%;display:block;filter:drop-shadow(0 0 calc(22px * var(--fx-glow)) color-mix(in srgb,var(--accent) 24%,transparent))}
.globe-base{position:absolute;left:50%;bottom:2%;width:72%;height:22%;transform:translateX(-50%);pointer-events:none;z-index:0}
.globe-base i{position:absolute;left:50%;top:50%;border-radius:50%;border:1px solid color-mix(in srgb,var(--accent) 34%,transparent);Transform:translate(-50%,-50%) rotateX(64deg)}
.globe-base .r1{width:100%;height:100%;opacity:.35}
.globe-base .r2{width:72%;height:72%;opacity:.55}
.globe-base .r3{width:44%;height:44%;opacity:.8;background:radial-gradient(ellipse at 50% 40%,color-mix(in srgb,var(--accent) 18%,transparent),transparent 70%)}
.globe-hud{position:absolute;left:50%;bottom:4%;transform:translateX(-50%);z-index:2;display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:center;max-width:92%}
.globe-hud-item{display:inline-flex;align-items:center;gap:7px;padding:6px 12px;border-radius:999px;border:1px solid color-mix(in srgb,var(--accent) 36%,var(--border));background:color-mix(in srgb,var(--panel) 88%,transparent);font-size:11px;color:var(--text-2);white-space:nowrap;box-shadow:0 8px 20px -14px var(--black-500)}
.globe-hud-item i{width:5px;height:5px;border-radius:50%;background:var(--accent);flex:none}
.globe-hud-item b{color:var(--text);font-weight:500}.globe-hud-item em{font-style:normal;font-family:var(--font-num);font-size:13px;font-weight:600;color:var(--accent)}
.globe-hud-item.is-ok i{background:var(--ok)}.globe-hud-item.is-ok em{color:var(--ok)}
.globe-hud-item.is-warn i{background:var(--warn)}.globe-hud-item.is-warn em{color:var(--warn)}
.globe-hud-item.is-bad i{background:var(--bad)}.globe-hud-item.is-bad em{color:var(--bad)}
.globe-svg.globe-rotate .globe-grid{animation:globeSpin 80s linear infinite;transform-origin:500px 500px}
@keyframes globeSpin{to{transform:rotate(360deg)}}
.globe-arc{stroke-dasharray:7 8;animation:globeArc 2.8s ease-in-out infinite}
.globe-orbits circle,.globe-orbits ellipse{fill:none;stroke:color-mix(in srgb,var(--accent) 26%,transparent);stroke-width:1.2;stroke-dasharray:5 9;opacity:calc(.55 * var(--fx-glow))}
.globe-star{fill:var(--accent-2)}
.globe-land{filter:drop-shadow(0 0 2px color-mix(in srgb,var(--accent-2) 50%,transparent))}
.globe-point-label{fill:var(--text);font-family:var(--font);font-size:15px;font-weight:600;paint-order:stroke;stroke:var(--bg);stroke-width:4px;stroke-linejoin:round}
@keyframes globeArc{0%,100%{stroke-opacity:.25}50%{stroke-opacity:.9}}
/* 等距生态场景：中心平台 + 节点 + 连线 */
.w-scene .w-body{overflow:hidden}
.scene{position:relative;height:100%;overflow:hidden;background:radial-gradient(ellipse at 50% 56%,color-mix(in srgb,var(--accent) 12%,transparent),transparent 62%),linear-gradient(color-mix(in srgb,var(--accent) 6%,transparent) 1px,transparent 1px),linear-gradient(90deg,color-mix(in srgb,var(--accent) 6%,transparent) 1px,transparent 1px);background-size:auto,44px 44px,44px 44px;border-radius:inherit}
.scene-platform{position:absolute;left:50%;top:54%;width:66%;aspect-ratio:1.85;transform:translate(-50%,-50%);border-radius:50%;
  background:radial-gradient(ellipse at 50% 46%,color-mix(in srgb,var(--accent) 20%,transparent),transparent 62%)}
.scene-platform .ring{position:absolute;left:50%;top:50%;border-radius:50%;border:1px solid color-mix(in srgb,var(--accent) 34%,transparent);
  transform:translate(-50%,-50%) rotateX(62deg);box-shadow:0 0 18px color-mix(in srgb,var(--accent) 20%,transparent)}
.scene-platform .r1{width:100%;height:100%;opacity:.55}
.scene-platform .r2{width:76%;height:76%;opacity:.75}
.scene-platform .r3{width:52%;height:52%;opacity:.9}
.scene-platform .core{position:absolute;left:50%;top:50%;width:26%;height:26%;transform:translate(-50%,-50%);border-radius:50%;
  background:radial-gradient(circle,color-mix(in srgb,var(--accent) 34%,transparent),transparent 70%);filter:blur(2px)}
.scene-links{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.scene-links line{stroke:color-mix(in srgb,var(--accent) 52%,transparent);stroke-width:.35;stroke-dasharray:2 2;
  animation:sceneFlow 2.6s linear infinite}
@keyframes sceneFlow{to{stroke-dashoffset:-8}}
.scene-center{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2;display:flex;flex-direction:column;
  align-items:center;gap:3px;text-align:center;pointer-events:none}
.scene-center{isolation:isolate}
.scene-center-icon{display:inline-flex;width:48px;height:48px;align-items:center;justify-content:center;color:var(--accent);filter:drop-shadow(0 0 14px color-mix(in srgb,var(--accent) 45%,transparent));background:radial-gradient(circle,color-mix(in srgb,var(--accent) 18%,transparent),transparent 70%);border-radius:50%}
.scene-center-icon svg{width:34px;height:34px}
.scene-center b{font-size:20px;letter-spacing:2.5px;color:var(--text);text-shadow:0 0 20px color-mix(in srgb,var(--accent) 45%,transparent)}
.scene-center-sub{font-size:10.5px;letter-spacing:3.5px;color:var(--text-2)}
.scene-hub-ring{position:absolute;left:50%;top:50%;width:150px;height:150px;transform:translate(-50%,-50%);border-radius:50%;border:1px dashed color-mix(in srgb,var(--accent) 42%,transparent);box-shadow:0 0 24px color-mix(in srgb,var(--accent) 18%,transparent);z-index:-1;animation:heroSpin calc(var(--fx-spin-dur,40s)*1.8) linear infinite}
.scene-floor{position:absolute;left:50%;top:55%;width:86%;height:62%;transform:translate(-50%,-50%) perspective(640px) rotateX(60deg);background:linear-gradient(color-mix(in srgb,var(--accent) 10%,transparent) 1px,transparent 1px),linear-gradient(90deg,color-mix(in srgb,var(--accent) 10%,transparent) 1px,transparent 1px);background-size:40px 40px;-webkit-mask-image:radial-gradient(ellipse at 50% 50%,var(--black) 32%,transparent 78%);mask-image:radial-gradient(ellipse at 50% 50%,var(--black) 32%,transparent 78%);opacity:.75;pointer-events:none}
.scene-platform .beam{position:absolute;left:50%;top:50%;width:18%;height:120%;transform-origin:50% 100%;background:linear-gradient(180deg,transparent,color-mix(in srgb,var(--accent) 16%,transparent));clip-path:polygon(45% 0,55% 0,100% 100%,0 100%);opacity:.45;pointer-events:none}
.scene-platform .beam.b1{transform:translate(-50%,-100%) rotate(-24deg)}
.scene-platform .beam.b2{transform:translate(-50%,-100%) rotate(24deg)}
.scene-links .scene-link-glow{stroke:color-mix(in srgb,var(--accent) 32%,transparent);stroke-width:1.5;filter:blur(1px)}
.scene-links .scene-link-line{stroke:color-mix(in srgb,var(--accent) 72%,transparent);stroke-width:.42;stroke-dasharray:2.4 1.8;animation:sceneFlow 2.6s linear infinite}
.scene-packet{fill:var(--accent-2);filter:drop-shadow(0 0 3px var(--accent-2))}
.scene-node{position:absolute;transform:translate(-50%,-50%);z-index:3;display:flex;flex-direction:column;align-items:stretch;gap:4px;
  min-width:104px;max-width:150px;padding:8px 11px 7px;border-radius:8px;border:1px solid color-mix(in srgb,var(--accent) 34%,var(--border));
  background:linear-gradient(180deg,color-mix(in srgb,var(--panel) 94%,transparent),color-mix(in srgb,var(--bg) 86%,transparent));
  box-shadow:0 12px 26px -18px var(--black),inset 0 1px 0 var(--white-080);animation:rise .55s ease both;animation-delay:var(--scene-delay,0s)}
.scene-node-idx{position:absolute;right:7px;top:5px;font-family:var(--font-num);font-size:9px;letter-spacing:.5px;color:var(--muted);opacity:.75}
.scene-node-top{display:flex;align-items:center;gap:6px;min-width:0}
.scene-node-value{font-family:var(--font-num);font-size:16px;line-height:1.05;color:var(--text);padding-left:34px}
.scene-node-bar{display:block;height:3px;margin:0 0 0 34px;border-radius:999px;background:color-mix(in srgb,var(--accent) 14%,transparent);overflow:hidden}
.scene-node-bar i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,var(--accent),var(--accent-2))}
.scene-node.is-active{border-color:var(--accent);box-shadow:0 0 26px color-mix(in srgb,var(--accent) 34%,transparent),inset 0 0 0 1px color-mix(in srgb,var(--accent) 28%,transparent)}
.scene-node-icon{display:inline-flex;flex:none;width:26px;height:26px;align-items:center;justify-content:center;border-radius:0;
  color:var(--accent);background:color-mix(in srgb,var(--accent) 14%,transparent);
  clip-path:polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--accent) 34%,transparent)}
.scene-node-icon svg{width:15px;height:15px}
.scene-node-label{font-size:11.5px;color:var(--text-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

/* 人物轮廓 + 四周指标 */
.w-figure .w-body{overflow:hidden}
.figure{position:relative;height:100%;--figure-color:var(--accent)}
.figure-body{position:absolute;left:50%;top:50%;height:82%;transform:translate(-50%,-50%);
  fill:none;stroke:color-mix(in srgb,var(--figure-color) 60%,transparent);stroke-width:1.4;
  filter:drop-shadow(0 0 14px color-mix(in srgb,var(--figure-color) 30%,transparent))}
.figure-point{position:absolute;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:1px;
  padding:4px 8px;border-radius:6px;border:1px solid color-mix(in srgb,var(--figure-color) 26%,var(--border));
  background:color-mix(in srgb,var(--panel) 82%,transparent);animation:rise .5s ease both;animation-delay:var(--figure-delay,0s)}
.figure-point span{font-size:10px;color:var(--text-2);white-space:nowrap}
.figure-point b{font-family:var(--font-num);font-size:14px;color:var(--text)}
.w-media .w-body{overflow:hidden}
.media-card{height:100%;display:flex;gap:12px;min-width:0}
.media-card.is-right{flex-direction:row-reverse}
.media-thumb{flex:0 0 42%;min-width:0;overflow:hidden;border-radius:6px;background:var(--media-thumb-bg)}
.media-thumb img{width:100%;height:100%;object-fit:cover;display:block}
.media-body{min-width:0;display:flex;flex-direction:column;justify-content:center;gap:6px}
.media-title{font-size:14px;font-weight:600;color:var(--text);line-height:1.35;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.media-meta{font-size:11px;color:var(--muted)}
.media-text{font-size:12px;line-height:1.65;color:var(--text-2);margin:0;display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical;overflow:hidden}
/* 视频墙：2×2 / 3×2 监控画面 */
.media-more{position:absolute;right:10px;bottom:10px;z-index:3;display:inline-flex;align-items:center;height:22px;padding:0 9px;border-radius:999px;background:color-mix(in srgb,var(--accent) 18%,var(--black-550));border:1px solid color-mix(in srgb,var(--accent) 48%,transparent);color:var(--accent);font-size:11px;font-weight:700;backdrop-filter:blur(6px)}
.media-wall.is-paged{display:block}
.media-page{display:none;height:100%;grid-template-columns:repeat(var(--media-cols,2),minmax(0,1fr));grid-auto-rows:minmax(0,1fr);gap:8px}
.media-page.is-active{display:grid}
.media-pager{position:absolute;right:10px;bottom:8px;z-index:4;display:flex;gap:4px;padding:3px 5px;border-radius:999px;background:var(--black-350);border:1px solid var(--border);backdrop-filter:blur(6px)}
.media-page-btn{width:20px;height:20px;border:0;border-radius:50%;background:transparent;color:var(--text-2);font:inherit;font-size:10px;cursor:pointer}
.media-page-btn.is-active{background:var(--accent);color:var(--on-accent);font-weight:700}
.media-wall{position:relative;height:100%;display:grid;grid-template-columns:repeat(var(--media-cols,2),minmax(0,1fr));grid-auto-rows:minmax(0,1fr);gap:8px}
.media-tile{position:relative;margin:0;border:1px solid var(--border);border-radius:6px;overflow:hidden;background:var(--media-tile-bg);min-height:0}
.media-tile img{width:100%;height:100%;object-fit:cover;display:block}
.media-placeholder{display:block;width:100%;height:100%;background:linear-gradient(135deg,var(--white-050),transparent)}
.media-tile figcaption{position:absolute;left:0;right:0;bottom:0;display:flex;align-items:center;gap:6px;padding:5px 8px;
  font-size:11px;color:var(--text);background:linear-gradient(180deg,transparent,var(--black-720))}
.media-live{margin-left:auto;font-style:normal;font-size:9px;letter-spacing:.08em;color:var(--bad);
  border:1px solid color-mix(in srgb,var(--bad) 50%,transparent);border-radius:999px;padding:0 5px;line-height:14px;
  background:color-mix(in srgb,var(--bad) 12%,transparent)}
.w-dock .w-body{height:100%}
.dock{height:100%;display:flex;align-items:center;justify-content:center;gap:26px}
.dock-item{display:flex;flex-direction:column;align-items:center;gap:7px;background:none;border:0;color:var(--muted);cursor:pointer;font:inherit;padding:0}
.dock-icon{width:46px;height:46px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:1px solid color-mix(in srgb,var(--accent) 45%,transparent);background:color-mix(in srgb,var(--accent) 10%,transparent);color:var(--accent);font-size:13px;box-shadow:0 0 18px color-mix(in srgb,var(--accent) 18%,transparent)}
.dock-item.is-active .dock-icon,.dock-item:hover .dock-icon{background:color-mix(in srgb,var(--accent) 24%,transparent);color:var(--white)}
.dock-label{font-size:11px;letter-spacing:.08em}
/* 地图氛围：雷达环 + 扫描 */
.w-map[data-atmosphere="true"] .w-body::after{content:"";position:absolute;left:50%;top:50%;width:62%;aspect-ratio:1;transform:translate(-50%,-50%);border-radius:50%;pointer-events:none;background:repeating-radial-gradient(circle,color-mix(in srgb,var(--accent) 18%,transparent) 0 1px,transparent 1px 44px);opacity:.35;animation:mapRadar 12s linear infinite}
@keyframes mapRadar{to{transform:translate(-50%,-50%) rotate(360deg)}}

/* ---------- HUD 视觉语言（theme.chrome = "hud"） ---------- */
/* 顶部：两侧斜切翼板 + 中央梯形光台；全部用伪元素实现，不增加 DOM *//* 左侧信息改成带切角的铭牌 */
#stage[data-chrome="hud"] .hud-left{top:10px;height:28px;padding:0 18px 0 14px;
  background:linear-gradient(90deg, color-mix(in srgb, var(--accent) 13%, transparent), transparent 88%);
  border-left:2px solid var(--accent);
  clip-path:polygon(0 0,100% 0,calc(100% - 12px) 100%,0 100%)}
/* 面板：切角边框 + 四角括号 + 斜切编号铭牌 + 菱形标题锚点 + 右侧刻度轨 */
#stage[data-chrome="hud"] .w{border-radius:2px}
#stage[data-chrome="hud"] .w:not(.bare):not(.w-kpi) .w-corner{display:block;opacity:.6}
#stage[data-chrome="hud"] .w-corner{width:10px;height:10px}
#stage[data-chrome="hud"] .w-index{border:0;border-radius:0;padding:2px 9px;color:var(--text);
  background:color-mix(in srgb, var(--accent) 20%, transparent);
  clip-path:polygon(18% 0,100% 0,82% 100%,0 100%);letter-spacing:1.4px}
#stage[data-chrome="hud"] .w-title{border-bottom-color:color-mix(in srgb, var(--accent) 32%, var(--border))}
#stage[data-chrome="hud"] .w-title::before{width:9px;height:9px;border:1px solid var(--accent);border-radius:0;
  background:transparent;transform:rotate(45deg);box-shadow:0 0 8px color-mix(in srgb, var(--accent) 55%, transparent)}
#stage[data-chrome="hud"] .w-title::after{left:auto;right:14px;bottom:50%;width:58px;height:6px;margin-bottom:-3px;
  background:repeating-linear-gradient(90deg, var(--accent) 0 1px, transparent 1px 5px);
  background-size:auto;opacity:.55;animation:none}
/* KPI：底部光台基座 + 顶部菱形刻度，数字区域不变 */
#stage[data-chrome="hud"] .w-kpi{border-radius:2px;
  background:linear-gradient(180deg, color-mix(in srgb, var(--accent) 8%, transparent), transparent 42%, color-mix(in srgb, var(--accent) 5%, transparent))}
#stage[data-chrome="hud"] .w-kpi::before{inset:auto 8% 5px 8%;height:22px;border-radius:50%;
  background:radial-gradient(ellipse at 50% 100%, color-mix(in srgb, var(--accent) 34%, transparent), transparent 76%);
  opacity:calc(.9 * var(--fx-glow, 1));filter:blur(1px)}
#stage[data-chrome="hud"] .w-kpi::after{top:8px;left:50%;right:auto;width:7px;height:7px;margin-left:-3.5px;
  border:0;transform:rotate(45deg);background:var(--accent);box-shadow:0 0 10px var(--accent);opacity:.85;animation:none}
body[data-mode="light"] #stage[data-chrome="hud"] .w:not(.w-kpi) .w-corner{opacity:.4}
body[data-mode="light"] #stage[data-chrome="hud"] .w-index{background:color-mix(in srgb, var(--accent) 12%, var(--white))}
body[data-mode="light"] #stage[data-chrome="hud"] .w-kpi::before{opacity:calc(.55 * var(--fx-glow, 1))}

/* 浅色主题降噪 */
body[data-mode="light"] .w{border-color:color-mix(in srgb, var(--accent) 16%, var(--ink-140))}
body[data-mode="light"] .w:hover{border-color:color-mix(in srgb, var(--accent) 42%, transparent)}
body[data-mode="light"] .w-edge{opacity:calc(.4 * var(--fx-edge-opacity))}
body[data-mode="light"] .w-title span,body[data-mode="light"] .tbl-head{text-shadow:none}
body[data-mode="light"] .w-kpi{box-shadow:inset 0 1px 0 var(--white-850), 0 10px 26px -18px var(--ink-300)}

/* ---------- hero 中心件：纯 CSS 视觉锚点，尺寸由 --hero-size 驱动 ---------- */
.w-hero{overflow:visible}
.w-hero .w-body{left:0;right:0;top:0;bottom:0;overflow:visible}
.hero{overflow:visible!important}
.w-hero:not(.no-title) .w-body{top:39px}
.hero{position:relative;width:100%;height:100%;overflow:hidden;isolation:isolate}
.hero-visual{position:absolute;left:50%;top:50%;width:var(--hero-size);height:var(--hero-size);
  transform:translate(-50%,-50%);pointer-events:none}
.hero-core{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2;width:72%;
  display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;pointer-events:none}
.hero-value{display:flex;align-items:baseline;justify-content:center;gap:6px;line-height:1;
  font-family:var(--font-num);font-weight:700;letter-spacing:.5px;color:var(--text);
  text-shadow:0 0 calc(20px * var(--fx-glow)) color-mix(in srgb,var(--accent) 50%,transparent)}
.hero-value b{font-size:var(--hero-value-size);font-weight:700}
.hero-unit{font-size:calc(var(--hero-value-size) * .34);font-weight:600;color:var(--text-2)}
.hero-label{font-size:var(--hero-label-size);font-weight:600;letter-spacing:.12em;color:var(--text);white-space:nowrap}
.hero-hint{font-size:var(--hero-hint-size);color:var(--text-2);white-space:nowrap;padding:3px 11px;border-radius:999px;border:1px solid color-mix(in srgb,var(--accent) 30%,var(--border));background:color-mix(in srgb,var(--panel) 68%,transparent)}
/* ring：同心环 + 旋转扫描 */
.hv-glow{position:absolute;inset:12%;border-radius:50%;opacity:calc(.9 * var(--fx-glow));
  background:radial-gradient(circle, color-mix(in srgb,var(--accent) 30%,transparent) 0%, transparent 68%);
  filter:blur(12px);animation:heroPulse calc(var(--fx-scan-dur) * 1.7) ease-in-out infinite}
.hv-ring-line{position:absolute;border-radius:50%;border:1px solid color-mix(in srgb,var(--accent) 34%,transparent);
  box-shadow:0 0 calc(12px * var(--fx-glow)) color-mix(in srgb,var(--accent) 22%,transparent)}
.hv-ring-line.l1{inset:0}
.hv-ring-line.l2{inset:9%;border-style:dashed;opacity:.68}
.hv-ring-line.l3{inset:20%;border-color:color-mix(in srgb,var(--accent-2) 42%,transparent)}
.hv-ticks{position:absolute;inset:-4%;border-radius:50%;background:repeating-conic-gradient(from 0deg,color-mix(in srgb,var(--accent) 62%,transparent) 0deg 1.2deg,transparent 1.2deg 9deg);opacity:calc(.6*var(--fx-glow));-webkit-mask:radial-gradient(circle,transparent 0 87%,var(--black) 88% 93%,transparent 94%);mask:radial-gradient(circle,transparent 0 87%,var(--black) 88% 93%,transparent 94%);animation:heroSpin calc(var(--fx-spin-dur)*2.2) linear infinite}
.hv-orbit{position:absolute;left:50%;top:50%;width:120%;height:42%;border-radius:50%;border:1px solid color-mix(in srgb,var(--accent) 36%,transparent);transform:translate(-50%,-50%) rotate(-18deg);opacity:calc(.65*var(--fx-glow));box-shadow:0 0 16px color-mix(in srgb,var(--accent) 18%,transparent)}
.hv-orbit.o2{width:138%;height:58%;border-color:color-mix(in srgb,var(--accent-2) 30%,transparent);transform:translate(-50%,-50%) rotate(26deg);opacity:calc(.42*var(--fx-glow))}
.hv-sat{position:absolute;width:8px;height:8px;border-radius:50%;background:var(--accent-2);box-shadow:0 0 14px var(--accent-2);opacity:calc(.9*var(--fx-glow))}
.hv-sat.s1{left:7%;top:36%}.hv-sat.s2{right:8%;bottom:31%;background:var(--accent);box-shadow:0 0 14px var(--accent)}
.hv-ring-line.ped{inset:14%;border-style:dashed;opacity:.45}
.hv-sweep{position:absolute;inset:0;border-radius:50%;opacity:calc(.85 * var(--fx-scan-opacity));
  background:conic-gradient(from 0deg, transparent 0 76%, color-mix(in srgb,var(--accent) 46%,transparent) 92%, transparent 100%);
  -webkit-mask:radial-gradient(circle, transparent 60%, var(--black) 61%);
  mask:radial-gradient(circle, transparent 60%, var(--black) 61%);
  animation:heroSpin var(--fx-spin-dur) linear infinite}
.hv-node{position:absolute;left:50%;top:0;width:7px;height:7px;border-radius:50%;background:var(--accent);
  box-shadow:0 0 12px var(--accent);transform:translate(-50%,-50%)}
/* orb：球体辉光 */
.hv-halo{position:absolute;inset:5%;border-radius:50%;border:1px solid color-mix(in srgb,var(--accent) 40%,transparent);
  opacity:calc(.6 * var(--fx-orb-opacity));animation:heroPulse calc(var(--fx-scan-dur) * 1.5) ease-in-out infinite}
.hv-sphere{position:absolute;inset:19%;border-radius:50%;
  background:radial-gradient(circle at 34% 30%, color-mix(in srgb,var(--accent) 88%, white 12%) 0%,
    var(--accent) 26%, color-mix(in srgb,var(--accent-2) 72%, var(--black) 28%) 64%,
    color-mix(in srgb,var(--bg) 62%, var(--black) 38%) 100%);
  box-shadow:inset 0 0 34px color-mix(in srgb,var(--accent) 52%,transparent),
    0 0 calc(46px * var(--fx-glow)) color-mix(in srgb,var(--accent) 44%,transparent);
  animation:heroFloat calc(var(--fx-orb-dur) * 1.2) ease-in-out infinite}
.hv-spark{position:absolute;width:4px;height:4px;border-radius:50%;background:var(--white);
  opacity:calc(.85 * var(--fx-glow));box-shadow:0 0 8px var(--accent)}
.hv-spark.spark-a{left:16%;top:30%;animation:heroPulse 3.4s ease-in-out infinite}
.hv-spark.spark-b{right:14%;bottom:26%;animation:heroPulse 4.1s ease-in-out infinite reverse}
/* pedestal：基座 + 光束 + 悬浮核 */
.hv-base{position:absolute;left:12%;right:12%;bottom:7%;height:18%;border-radius:50%;filter:blur(6px);
  background:radial-gradient(ellipse at 50% 40%, color-mix(in srgb,var(--accent) 55%,transparent), transparent 72%)}
.hv-beam{position:absolute;left:50%;bottom:17%;width:36%;height:58%;transform:translateX(-50%);
  clip-path:polygon(38% 0,62% 0,100% 100%,0 100%);opacity:calc(.8 * var(--fx-scan-opacity));
  background:linear-gradient(180deg, transparent, color-mix(in srgb,var(--accent) 24%,transparent) 54%, transparent)}
.hv-core{position:absolute;left:50%;top:24%;width:26%;height:26%;border-radius:14%;
  transform:translate(-50%,0) rotate(45deg);
  border:1px solid color-mix(in srgb,var(--accent) 62%,transparent);
  background:linear-gradient(135deg, color-mix(in srgb,var(--accent) 40%,transparent), color-mix(in srgb,var(--accent-2) 26%,transparent));
  box-shadow:0 0 calc(30px * var(--fx-glow)) color-mix(in srgb,var(--accent) 45%,transparent),
    inset 0 0 18px color-mix(in srgb,var(--accent) 30%,transparent);
  animation:heroCoreFloat calc(var(--fx-orb-dur)) ease-in-out infinite}
/* 下弧 tabs：复用 .seg-btn 的选中同步与键盘行为 */
.hero-tabs{position:absolute;inset:0;z-index:3;pointer-events:none}
.hero-tab{position:absolute;transform:translate(-50%,-50%);pointer-events:auto;
  height:24px;padding:0 11px;border:1px solid var(--border);border-radius:999px;
  background:var(--chip-scrim-dark);color:var(--text-2);font-size:11.5px;line-height:22px;
  letter-spacing:.4px;white-space:nowrap;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);
  transition:color .18s ease,border-color .18s ease,background .18s ease}
.hero-tab:hover{color:var(--text);border-color:color-mix(in srgb,var(--accent) 46%,var(--border))}
.hero-tab.is-active{color:var(--on-accent);border-color:transparent;font-weight:700;
  background:linear-gradient(135deg, var(--accent), var(--accent-2));
  box-shadow:0 0 calc(14px * var(--fx-glow)) color-mix(in srgb,var(--accent) 45%,transparent)}
body[data-mode="light"] .hero-tab{background:var(--white-740)}
body[data-mode="light"] .hero-value b{text-shadow:none}
@keyframes heroSpin{to{transform:rotate(360deg)}}
@keyframes heroPulse{0%,100%{transform:scale(1);opacity:.5}50%{transform:scale(1.06);opacity:.9}}
@keyframes heroFloat{0%,100%{transform:translate3d(0,0,0)}50%{transform:translate3d(0,-7%,0)}}
@keyframes heroCoreFloat{0%,100%{transform:translate(-50%,0) rotate(45deg)}50%{transform:translate(-50%,-8%) rotate(45deg)}}

/* ---------- 快捷皮肤面板（默认隐藏，Shift+T 呼出） ---------- */
.skin-backdrop[hidden],.skin-panel[hidden]{display:none}
.skin-backdrop{position:absolute;inset:0;z-index:64;background:var(--media-overlay);
  -webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px)}
.skin-panel{position:absolute;right:28px;bottom:58px;z-index:65;width:352px;max-height:72%;
  display:flex;flex-direction:column;overflow:hidden;padding:16px 16px 12px;border-radius:14px;
  border:1px solid color-mix(in srgb,var(--accent) 38%,var(--border));
  background:linear-gradient(160deg,var(--panel),var(--panel-2));
  box-shadow:0 24px 60px -24px var(--black), inset 0 0 0 1px var(--white-030);
  animation:skinIn .18s cubic-bezier(.16,1,.3,1)}
@keyframes skinIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.skin-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;
  font-size:14px;letter-spacing:1px;color:var(--text)}
.skin-close{width:26px;height:26px;border-radius:8px;border:1px solid var(--border);
  background:transparent;color:var(--muted);font-size:16px;line-height:1;cursor:pointer}
.skin-close:hover{color:var(--text);border-color:var(--accent);background:var(--white-060)}
.skin-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;overflow:auto;padding:2px}
.skin-swatch{display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:10px;
  border:1px solid var(--border);background:var(--white-020);color:var(--text);
  text-align:left;cursor:pointer;transition:border-color .2s ease,background .2s ease}
.skin-swatch:hover{border-color:color-mix(in srgb,var(--accent) 55%,var(--border));background:var(--white-050)}
.skin-swatch.is-active{border-color:var(--accent);
  box-shadow:0 0 0 1px color-mix(in srgb,var(--accent) 55%,transparent), 0 0 16px -4px var(--glow)}
.skin-chip{position:relative;flex:none;width:34px;height:34px;border-radius:9px;overflow:hidden;
  background:linear-gradient(140deg,var(--sw-bg,var(--panel)),var(--sw-panel,var(--border)));
  border:1px solid color-mix(in srgb,var(--accent) 30%,transparent)}
.skin-chip::after{content:"";position:absolute;left:5px;right:5px;bottom:6px;height:5px;border-radius:3px;
  background:linear-gradient(90deg,var(--sw-accent,var(--accent)),var(--sw-accent-2,var(--accent-2)))}
.skin-text{display:flex;flex-direction:column;gap:2px;min-width:0}
.skin-name{font-size:12.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.skin-meta{font-size:10.5px;color:var(--muted);letter-spacing:.5px}
.skin-foot{margin-top:10px;padding-top:9px;border-top:1px solid var(--border);
  font-size:10.5px;color:var(--muted);letter-spacing:.6px;text-align:center}
body[data-mode="light"] .skin-backdrop{background:var(--ink-280)}
body[data-mode="light"] .skin-swatch{background:var(--white-600)}
.skin-swatch:focus-visible,.skin-close:focus-visible{outline:2px solid var(--focus);outline-offset:2px}

.screen-header .title-heading{display:flex;align-items:baseline;justify-content:center;gap:12px;min-width:0}.screen-header.is-left .title-heading{justify-content:flex-start}.screen-header .title-heading h1{min-width:0}.title-en{flex:none;font-family:var(--font-num);font-size:11px;letter-spacing:2.4px;color:var(--text-2);opacity:.7;text-transform:uppercase;white-space:nowrap}.header-brand{display:inline-flex;align-items:center;justify-content:center;gap:7px;margin-bottom:5px;padding:2px 10px;border-radius:999px;border:1px solid color-mix(in srgb,var(--accent) 34%,var(--border));background:color-mix(in srgb,var(--accent) 8%,transparent);font-size:11px;letter-spacing:1.6px;color:var(--text-2);line-height:1.5;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.header-brand img{width:16px;height:16px;object-fit:contain;flex:none}.screen-header.is-left .header-brand{justify-content:flex-start}.screen-header[data-header-style="banner-wing"] .title-wrap{width:min(960px,calc(100% - 240px));padding:6px 92px 8px;background:linear-gradient(180deg,color-mix(in srgb,var(--accent) 16%,transparent),transparent 82%);border-top:1px solid color-mix(in srgb,var(--accent) 42%,transparent)}.screen-header[data-header-style="banner-wing"] .title-wrap::before,.screen-header[data-header-style="banner-wing"] .title-wrap::after{content:"";position:absolute;top:0;bottom:0;width:78px;pointer-events:none;background:linear-gradient(135deg,color-mix(in srgb,var(--accent) 58%,transparent),color-mix(in srgb,var(--accent-2) 18%,transparent));border:1px solid color-mix(in srgb,var(--accent) 46%,transparent)}.screen-header[data-header-style="banner-wing"] .title-wrap::before{left:0;clip-path:polygon(0 0,100% 0,72% 100%,0 100%)}.screen-header[data-header-style="banner-wing"] .title-wrap::after{right:0;clip-path:polygon(0 0,100% 0,100% 100%,28% 100%)}.screen-header[data-header-style="banner-wing"] .title-wrap h1{font-family:var(--font-display);letter-spacing:calc(var(--title-spacing,6px)*1.1)}.screen-header[data-header-style="bevel-ribbon"] .title-wrap{padding:7px 46px 9px;background:linear-gradient(135deg,color-mix(in srgb,var(--accent) 88%,var(--black) 12%),color-mix(in srgb,var(--accent-2) 76%,var(--black) 24%));clip-path:polygon(26px 0,calc(100% - 26px) 0,100% 50%,calc(100% - 26px) 100%,26px 100%,0 50%);box-shadow:0 10px 28px -12px color-mix(in srgb,var(--accent) 70%,transparent)}.screen-header[data-header-style="bevel-ribbon"] .title-wrap::after{content:"";position:absolute;inset:3px 30px;pointer-events:none;border-top:1px solid var(--white-320);border-bottom:1px solid var(--white-220);clip-path:polygon(20px 0,calc(100% - 20px) 0,100% 50%,calc(100% - 20px) 100%,20px 100%,0 50%)}.screen-header[data-header-style="bevel-ribbon"] .title-wrap h1,body[data-mode="light"] .screen-header[data-header-style="bevel-ribbon"] .title-wrap h1{background:none;color:var(--on-accent);-webkit-text-fill-color:var(--on-accent);filter:none;animation:none;font-family:var(--font-display)}.screen-header[data-header-style="bevel-ribbon"] .title-wrap p{color:color-mix(in srgb,var(--on-accent) 78%,transparent)}.screen-header[data-header-style="line-glow"] .title-wrap::after{content:"";position:absolute;left:12%;right:12%;bottom:-9px;height:2px;pointer-events:none;background:linear-gradient(90deg,transparent,var(--accent) 30%,var(--white) 50%,var(--accent) 70%,transparent);box-shadow:0 0 18px var(--accent)}.screen-header[data-header-style="line-glow"] .title-wrap{background:radial-gradient(60% 120% at 50% 0%,color-mix(in srgb,var(--accent) 16%,transparent),transparent 72%)}.screen-header[data-header-style="metal"] .title-wrap{padding:5px 28px 8px;border-top:1px solid color-mix(in srgb,var(--header-metal) 50%,var(--border));border-bottom:1px solid color-mix(in srgb,var(--header-metal) 42%,var(--border));background:linear-gradient(180deg,color-mix(in srgb,var(--header-metal) 10%,transparent),transparent 65%)}.screen-header[data-header-style="metal"] .title-wrap h1,body[data-mode="light"] .screen-header[data-header-style="metal"] .title-wrap h1{background:linear-gradient(180deg,var(--header-metal-2) 0%,var(--header-metal) 38%,var(--header-metal-3) 68%,var(--header-metal-4) 100%);-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent;filter:drop-shadow(0 1px 0 var(--black-400));animation:none;letter-spacing:calc(var(--title-spacing,6px)*1.15)}.screen-header[data-header-style="light-clean"] .title-wrap{padding:4px 18px 8px;background:none}.screen-header[data-header-style="light-clean"] .title-wrap::after{content:"";position:absolute;left:8px;right:8px;bottom:-4px;height:1px;background:linear-gradient(90deg,transparent,var(--border) 20%,var(--accent) 50%,var(--border) 80%,transparent)}.screen-header[data-header-style="light-clean"] .title-wrap h1,body[data-mode="light"] .screen-header[data-header-style="light-clean"] .title-wrap h1{background:none;color:var(--text);-webkit-text-fill-color:var(--text);filter:none;animation:none;font-family:var(--font-serif);letter-spacing:calc(var(--title-spacing,6px)*.7)}body[data-mode="dark"] .screen-header[data-header-style="light-clean"] .title-wrap h1{color:var(--text)}.screen-header[data-header-style="twin-overlay"] .title-wrap{padding:7px 34px 9px;border-radius:12px;border:1px solid color-mix(in srgb,var(--accent) 36%,var(--white-240));background:linear-gradient(180deg,var(--header-twin-overlay),var(--header-twin-overlay-2));-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);box-shadow:0 12px 36px -18px var(--black-700),inset 0 1px 0 var(--white-160)}.screen-header[data-header-style="twin-overlay"] .title-wrap h1,body[data-mode="light"] .screen-header[data-header-style="twin-overlay"] .title-wrap h1{background:none;color:var(--white);-webkit-text-fill-color:var(--white);filter:drop-shadow(0 2px 10px var(--black-550));animation:none;font-family:var(--font-display)}#stage[data-panel-frame="minimal"] .w{background:linear-gradient(160deg,color-mix(in srgb,var(--panel) 86%,transparent),color-mix(in srgb,var(--panel-2) 70%,transparent));box-shadow:none;border-radius:4px}#stage[data-panel-frame="minimal"] .w-edge,#stage[data-panel-frame="minimal"] .w-sheen{display:none}#stage[data-panel-frame="hud"] .w{border-radius:2px;clip-path:polygon(12px 0,100% 0,100% calc(100% - 12px),calc(100% - 12px) 100%,0 100%,0 12px)}#stage[data-panel-frame="hud"] .w .w-title{border-bottom-color:color-mix(in srgb,var(--accent) 34%,var(--border))}#stage[data-panel-frame="industrial"] .w{border-color:color-mix(in srgb,var(--industrial-accent) 28%,var(--border));border-radius:5px}#stage[data-panel-frame="industrial"] .w-title{border-bottom-color:color-mix(in srgb,var(--industrial-accent) 32%,var(--border))}#stage[data-panel-frame="print"] .w{border-radius:7px;box-shadow:0 8px 22px -14px var(--ink-220),0 0 0 1px var(--ink-040)}.w{isolation:isolate}.w-map .w-body{overflow:hidden}.w-map .echart{position:relative;z-index:1}.map-skin-fx{position:absolute;inset:0;z-index:0;pointer-events:none;overflow:hidden;border-radius:inherit}.map-skin-fx i{position:absolute;inset:0;display:block}.map-skin-fx .ms-top{background:radial-gradient(90% 55% at 50% 0%,var(--white-160),transparent 72%);opacity:.9}.map-skin-fx .ms-side{box-shadow:inset 0 0 110px var(--black-500),inset 0 -1px 0 var(--white-060)}.map-skin-fx .ms-ground{background:radial-gradient(72% 38% at 50% 80%,color-mix(in srgb,var(--accent) 28%,transparent),transparent 72%);opacity:.8}.map-skin-fx .ms-cloud{background:radial-gradient(34% 24% at 20% 28%,var(--white-100),transparent 72%),radial-gradient(42% 28% at 78% 20%,var(--white-080),transparent 72%);animation:msCloud 26s ease-in-out infinite alternate}@keyframes msCloud{from{transform:translate3d(-2%,0,0);opacity:.65}to{transform:translate3d(2%,1%,0);opacity:.95}}.is-skin-neon .ms-ground{background:radial-gradient(75% 40% at 50% 82%,var(--skin-neon-ground),transparent 70%),linear-gradient(var(--skin-neon-ground-2) 1px,transparent 1px),linear-gradient(90deg,var(--skin-neon-ground-2) 1px,transparent 1px);background-size:auto,44px 44px,44px 44px}.is-skin-terrain .ms-ground{background:repeating-linear-gradient(118deg,var(--skin-terrain-ground) 0 2px,transparent 2px 22px),radial-gradient(70% 42% at 50% 78%,var(--skin-terrain-ground-2),transparent 72%)}.is-skin-terrain .ms-cloud{background:radial-gradient(36% 26% at 26% 22%,var(--white-140),transparent 70%),radial-gradient(44% 30% at 72% 30%,var(--skin-terrain-cloud),transparent 72%)}.is-skin-glass .ms-top{background:radial-gradient(80% 50% at 50% 0%,var(--white-750),transparent 70%)}.is-skin-glass .ms-side{box-shadow:inset 0 0 70px var(--skin-glass-side);}.is-skin-glass .ms-ground{background:radial-gradient(72% 38% at 50% 84%,var(--skin-glass-ground),transparent 72%)}.is-skin-light .ms-top{background:radial-gradient(80% 46% at 48% 0%,var(--white-900),transparent 70%)}.is-skin-light .ms-side{box-shadow:inset 0 0 80px var(--skin-light-side)}.is-skin-light .ms-ground{background:radial-gradient(72% 40% at 50% 84%,var(--skin-light-ground),transparent 72%),linear-gradient(var(--skin-light-ground-2) 1px,transparent 1px),linear-gradient(90deg,var(--skin-light-ground-2) 1px,transparent 1px);background-size:auto,52px 52px,52px 52px}.is-skin-paper .ms-top{background:radial-gradient(80% 48% at 50% 0%,var(--white-550),transparent 70%)}.is-skin-paper .ms-side{box-shadow:inset 0 0 80px var(--skin-paper-side)}.is-skin-paper .ms-ground{background:repeating-linear-gradient(0deg,var(--skin-paper-ground) 0 1px,transparent 1px 6px),radial-gradient(70% 38% at 50% 82%,var(--skin-paper-ground-2),transparent 72%)}.is-skin-industrial .ms-top{background:radial-gradient(76% 46% at 50% 0%,var(--skin-industrial-top),transparent 70%)}.is-skin-industrial .ms-side{box-shadow:inset 0 0 110px var(--black-620),inset 0 0 0 1px var(--skin-industrial-side)}.is-skin-industrial .ms-ground{background:repeating-linear-gradient(90deg,var(--skin-industrial-ground) 0 1px,transparent 1px 26px),radial-gradient(72% 38% at 50% 82%,var(--skin-industrial-top),transparent 70%)}.is-skin-hologram .ms-top{background:radial-gradient(80% 46% at 50% 0%,var(--skin-hologram-top),transparent 70%)}.is-skin-hologram .ms-ground{background:linear-gradient(var(--skin-hologram-top) 1px,transparent 1px),linear-gradient(90deg,var(--skin-hologram-top) 1px,transparent 1px);background-size:38px 38px;transform:perspective(520px) rotateX(58deg) scale(1.6);transform-origin:50% 100%;opacity:.5;-webkit-mask-image:linear-gradient(transparent,var(--black) 55%);mask-image:linear-gradient(transparent,var(--black) 55%)}.is-skin-alert .ms-top{background:radial-gradient(80% 50% at 50% 0%,var(--skin-alert-top),transparent 70%)}.is-skin-alert .ms-side{box-shadow:inset 0 0 120px var(--black-650),inset 0 0 60px var(--skin-alert-side)}.is-skin-alert .ms-ground{background:radial-gradient(72% 38% at 50% 82%,var(--skin-alert-ground),transparent 70%)}.w-map.is-map-hero{background:transparent;border:0;box-shadow:none;-webkit-backdrop-filter:none;backdrop-filter:none}.w-map.is-map-hero .w-body{padding:0}.w-map.is-map-hero .w-title{background:transparent;border-bottom:0}.atom-badge{display:inline-flex;align-items:center;gap:4px;padding:1px 8px;border-radius:5px;font-size:10px;line-height:1.6;letter-spacing:.5px;color:var(--accent);border:1px solid color-mix(in srgb,var(--accent) 42%,transparent);background:color-mix(in srgb,var(--accent) 10%,transparent)}.atom-badge.is-ok{color:var(--ok);border-color:color-mix(in srgb,var(--ok) 44%,transparent);background:color-mix(in srgb,var(--ok) 10%,transparent)}.atom-badge.is-warn{color:var(--warn);border-color:color-mix(in srgb,var(--warn) 44%,transparent);background:color-mix(in srgb,var(--warn) 10%,transparent)}.atom-badge.is-bad{color:var(--bad);border-color:color-mix(in srgb,var(--bad) 44%,transparent);background:color-mix(in srgb,var(--bad) 12%,transparent)}.w-title .atom-badge{flex:none;margin-left:4px}
/* ---------- v7 头部修正：默认经典头部、内联品牌、紧凑副标题、筛选页签自动排布、返回按钮 ---------- */
.screen-header .title-heading{display:flex;align-items:center;justify-content:center;gap:10px;min-width:0;max-width:100%}
.screen-header.is-left .title-heading{justify-content:flex-start}
.screen-header .title-heading h1{flex:0 1 auto;min-width:0}
.title-wrap p{margin:3px 0 0;font-size:11px;line-height:1.2;letter-spacing:2.4px;color:var(--text-2);opacity:.68;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.header-brand{margin:0;padding:2px 8px;font-size:10px;line-height:1.35;letter-spacing:1.2px;border-radius:999px;border:1px solid color-mix(in srgb,var(--accent) 26%,var(--border));background:color-mix(in srgb,var(--accent) 7%,transparent);color:var(--text-2);flex:none;align-self:center;white-space:nowrap;max-width:160px;overflow:hidden;text-overflow:ellipsis}
.title-en{flex:none;font-size:10.5px;letter-spacing:1.8px;color:var(--text-2);opacity:.6;align-self:center;white-space:nowrap;margin:0}
.screen-header.is-left .title-wrap{left:24px;top:0;width:auto;max-width:min(var(--header-title-block-w,640px),calc(50% - 80px));transform:none;text-align:left;padding:2px 14px 4px 10px;border-radius:12px;background:linear-gradient(90deg,color-mix(in srgb,var(--panel) 44%,transparent),transparent 90%)}
.screen-header.is-left .title-wrap h1{font-size:calc(var(--title-size,42px)*.78);letter-spacing:calc(var(--title-spacing,6px)*.65)}
.screen-header.is-left .title-wrap p{letter-spacing:2px;margin-top:2px;font-size:10.5px}
.screen-header.is-left .header-brand{justify-content:flex-start}
.screen-header .header-breadcrumb{margin:0 0 1px}
/* 无 nav 的筛选轴在没有主页面 tab 时作为主 tab 组，按标题宽度放到标题右侧或下方 */
.screen-header.is-filters-main[data-tabs-pos="right-of-title"] .state-controls{left:var(--header-tabs-left,480px);right:auto;top:var(--header-tabs-top,10px);transform:none;max-width:calc(100% - var(--header-tabs-left,480px) - var(--header-hud-right-w,250px) - 26px);flex-wrap:wrap;row-gap:4px}
.screen-header.is-filters-main[data-tabs-pos="below-title"] .state-controls{left:50%;right:auto;top:var(--header-tabs-top,86px);transform:translateX(-50%);max-width:calc(100% - 48px);justify-content:center}
.screen-header.is-filters-main.is-left[data-tabs-pos="below-title"] .state-controls{left:24px;transform:none;justify-content:flex-start}
.screen-header:not(.is-filters-main) .state-controls{left:6px;top:42px;max-width:min(700px,calc(50% - var(--header-title-half,280px) - 30px))}
.screen-header.is-left.is-filters-inline .state-controls{left:calc(var(--header-tabs-left,480px) + var(--header-tabs-primary-w,240px) + 16px);right:auto;top:var(--header-tabs-top,10px);transform:none;max-width:calc(100% - var(--header-tabs-left,480px) - var(--header-tabs-primary-w,240px) - var(--header-hud-right-w,250px) - 40px);flex-wrap:wrap;row-gap:4px}
.screen-header.is-left.is-filters-below .state-controls{left:24px;right:auto;top:86px;transform:none;max-width:calc(100% - 48px);flex-wrap:wrap;row-gap:4px}
/* 风格包在左标题布局下收紧为紧凑块，不抢标题/页签空间 */
.screen-header[data-header-style="banner-wing"] .title-wrap{width:min(1080px,calc(100% - 220px));padding:4px 72px 6px}
.screen-header[data-header-style="banner-wing"] .title-wrap::before,.screen-header[data-header-style="banner-wing"] .title-wrap::after{width:60px}
.screen-header[data-header-style="banner-wing"] .title-wrap h1{font-size:calc(var(--title-size,42px)*.9);letter-spacing:calc(var(--title-spacing,6px)*.85)}
.screen-header[data-header-style="bevel-ribbon"] .title-wrap{padding:5px 40px 7px}
.screen-header[data-header-style="metal"] .title-wrap{padding:3px 20px 5px}
.screen-header[data-header-style="light-clean"] .title-wrap{padding:2px 10px 4px}
.screen-header[data-header-style="twin-overlay"] .title-wrap{padding:5px 24px 7px}
.screen-header.is-left[data-header-style="banner-wing"] .title-wrap{width:auto;max-width:min(var(--header-title-block-w,640px),calc(50% - 80px));padding:2px 10px 4px 12px;background:linear-gradient(90deg,color-mix(in srgb,var(--accent) 13%,transparent),transparent 86%);border-top:0;border-left:3px solid color-mix(in srgb,var(--accent) 68%,transparent);border-radius:0 10px 10px 0}
.screen-header.is-left[data-header-style="banner-wing"] .title-wrap::before,.screen-header.is-left[data-header-style="banner-wing"] .title-wrap::after{display:none}
.screen-header.is-left[data-header-style="banner-wing"] .title-wrap h1{font-size:calc(var(--title-size,42px)*.74);letter-spacing:calc(var(--title-spacing,6px)*.5)}
.screen-header.is-left[data-header-style="bevel-ribbon"] .title-wrap{width:auto;max-width:min(var(--header-title-block-w,640px),calc(50% - 80px));clip-path:none;border-radius:8px;padding:3px 14px 5px;box-shadow:none}
.screen-header.is-left[data-header-style="bevel-ribbon"] .title-wrap::after{display:none}
.screen-header.is-left[data-header-style="metal"] .title-wrap{width:auto;max-width:min(var(--header-title-block-w,640px),calc(50% - 80px));padding:2px 14px 4px}
.screen-header.is-left[data-header-style="light-clean"] .title-wrap{width:auto;max-width:min(var(--header-title-block-w,640px),calc(50% - 80px));padding:2px 10px 4px;background:none}
.screen-header.is-left[data-header-style="twin-overlay"] .title-wrap{width:auto;max-width:min(var(--header-title-block-w,640px),calc(50% - 80px));padding:4px 16px 6px}
/* 下钻返回按钮：放入右侧 HUD，保证不被标题/页签遮挡且点击区域足够 */
.hud .state-back{flex:none;margin-left:2px}
.state-back{height:30px;padding:0 14px;border-radius:6px;border:1px solid color-mix(in srgb,var(--accent) 58%,var(--border));background:color-mix(in srgb,var(--accent) 14%,var(--panel));color:var(--text);font-family:inherit;font-size:12px;font-weight:500;letter-spacing:.3px;cursor:pointer;white-space:nowrap;pointer-events:auto;position:relative;z-index:8}
.state-back:hover,.state-back:focus-visible{background:color-mix(in srgb,var(--accent) 24%,var(--panel));border-color:var(--accent);color:var(--text);outline:none}
body[data-mode="light"] .state-back{background:var(--white);border-color:color-mix(in srgb,var(--accent) 42%,var(--ink-160));color:var(--text)}
.hud .scope-chip{flex:none}

/* ---------- v7 头部修正 2：单行垂直居中、内容区上移、风格包全宽装饰、标题两侧分列页签 ---------- */
.screen-header{top:10px;height:74px}
.header-band{top:88px}
.screen-header.is-tabs-below + .header-band{top:116px}
.title-wrap{top:50%;transform:translate(-50%,-50%)}
.screen-header.is-left .title-wrap{top:50%;transform:translateY(-50%)}
.hud{top:8px}
.state-controls{top:22px}
.screen-header:not(.is-filters-main) .state-controls{top:22px}
.screen-header.is-left.is-filters-inline .state-controls{top:var(--header-tabs-top,22px)}
.screen-header .state-nav{top:22px}
.screen-header .state-nav.is-bottom{top:calc(var(--stage-h,1080px) - 80px)}
.screen-header[data-tabs-pos="right-of-title"] .state-nav.is-center{top:var(--header-tabs-top,22px)}
.screen-header[data-tabs-pos="split"] .state-nav.is-split-left,
.screen-header[data-tabs-pos="split"] .state-nav.is-split-right{top:var(--header-tabs-top,22px)}
.screen-header[data-tabs-pos="below-title"] .state-nav.is-center{top:var(--header-tabs-top,74px)}
/* 风格包的装饰改为整条全宽头部背景，标题容器不再单独套框 */
.screen-header[data-header-style="banner-wing"]::before,
.screen-header[data-header-style="bevel-ribbon"]::before,
.screen-header[data-header-style="line-glow"]::before,
.screen-header[data-header-style="metal"]::before,
.screen-header[data-header-style="light-clean"]::before,
.screen-header[data-header-style="twin-overlay"]::before{content:"";position:absolute;left:-24px;right:-24px;top:-10px;height:84px;pointer-events:none;z-index:0}
.screen-header[data-header-style="banner-wing"]::before{background:linear-gradient(90deg,color-mix(in srgb,var(--accent) 28%,transparent) 0,color-mix(in srgb,var(--accent) 12%,transparent) 15%,transparent 34%,transparent 66%,color-mix(in srgb,var(--accent) 12%,transparent) 85%,color-mix(in srgb,var(--accent) 28%,transparent) 100%),linear-gradient(180deg,color-mix(in srgb,var(--accent) 16%,transparent),transparent 88%);border-top:1px solid color-mix(in srgb,var(--accent) 44%,transparent);border-bottom:1px solid color-mix(in srgb,var(--accent) 36%,transparent)}
.screen-header[data-header-style="bevel-ribbon"]::before{left:-10px;right:-10px;top:-10px;height:88px;background:linear-gradient(135deg,color-mix(in srgb,var(--accent) 85%,var(--black) 15%),color-mix(in srgb,var(--accent-2) 72%,var(--black) 28%));clip-path:polygon(16px 0,calc(100% - 16px) 0,100% 50%,calc(100% - 16px) 100%,16px 100%,0 50%);box-shadow:0 10px 28px -14px color-mix(in srgb,var(--accent) 70%,transparent)}
.screen-header[data-header-style="line-glow"]::before{background:radial-gradient(52% 120% at 50% 0%,color-mix(in srgb,var(--accent) 20%,transparent),transparent 72%),linear-gradient(180deg,color-mix(in srgb,var(--accent) 6%,transparent),transparent);border-bottom:1px solid color-mix(in srgb,var(--accent) 54%,transparent);box-shadow:0 6px 24px -18px var(--accent)}
.screen-header[data-header-style="metal"]::before{background:linear-gradient(90deg,transparent,color-mix(in srgb,var(--header-metal) 14%,transparent) 18%,color-mix(in srgb,var(--header-metal) 20%,transparent) 50%,color-mix(in srgb,var(--header-metal) 14%,transparent) 82%,transparent),linear-gradient(180deg,color-mix(in srgb,var(--header-metal) 12%,transparent),transparent 82%);border-top:1px solid color-mix(in srgb,var(--header-metal) 52%,var(--border));border-bottom:1px solid color-mix(in srgb,var(--header-metal) 44%,var(--border))}
.screen-header[data-header-style="light-clean"]::before{background:linear-gradient(180deg,color-mix(in srgb,var(--panel) 72%,transparent),transparent);border-bottom:1px solid var(--border)}
.screen-header[data-header-style="twin-overlay"]::before{background:linear-gradient(180deg,var(--header-twin-overlay-3),var(--header-twin-overlay-2));-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);border-bottom:1px solid color-mix(in srgb,var(--accent) 34%,var(--white-180))}
.screen-header[data-header-style="banner-wing"] .title-wrap,
.screen-header[data-header-style="bevel-ribbon"] .title-wrap,
.screen-header[data-header-style="line-glow"] .title-wrap,
.screen-header[data-header-style="metal"] .title-wrap,
.screen-header[data-header-style="light-clean"] .title-wrap,
.screen-header[data-header-style="twin-overlay"] .title-wrap{background:none;border:0;box-shadow:none;clip-path:none;padding:2px 8px 4px;width:920px;max-width:calc(100% - 520px);left:50%;transform:translate(-50%,-50%)}
.screen-header.is-left[data-header-style] .title-wrap{width:auto;max-width:min(var(--header-title-block-w,720px),calc(50% - 80px));left:24px;transform:translateY(-50%);border-radius:0}
.screen-header[data-header-style] .title-wrap::before,
.screen-header[data-header-style] .title-wrap::after{display:none}
.screen-header[data-header-style="metal"] .title-wrap h1,
body[data-mode="light"] .screen-header[data-header-style="metal"] .title-wrap h1{background:linear-gradient(180deg,var(--header-metal-2) 0%,var(--header-metal) 36%,var(--header-metal-3) 68%,var(--header-metal-4) 100%);-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent}
.screen-header[data-header-style="bevel-ribbon"] .title-wrap h1,
body[data-mode="light"] .screen-header[data-header-style="bevel-ribbon"] .title-wrap h1{color:var(--on-accent);-webkit-text-fill-color:var(--on-accent)}
.screen-header[data-header-style="twin-overlay"] .title-wrap h1,
body[data-mode="light"] .screen-header[data-header-style="twin-overlay"] .title-wrap h1{color:var(--white);-webkit-text-fill-color:var(--white)}
/* 标题两侧分列页签时与标题保持呼吸距离 */
.screen-header[data-tabs-pos="split"] .state-nav.is-split-left{right:calc(50% + var(--header-title-half,280px) + 26px)}
.screen-header[data-tabs-pos="split"] .state-nav.is-split-right{left:calc(50% + var(--header-title-half,280px) + 26px)}
/* 折叠筛选下拉与主 tab 同排紧凑呈现 */
.screen-header.is-left.is-filters-inline .state-controls{gap:6px}
.screen-header.is-left.is-filters-inline .seg-more.is-filter>summary{height:30px;display:inline-flex;align-items:center;padding:0 12px;border:1px solid var(--border);border-radius:999px;font-size:12px}
.screen-header[data-header-style="banner-wing"] .title-wrap h1{font-family:var(--font-display);font-size:calc(var(--title-size,42px)*.92);letter-spacing:calc(var(--title-spacing,6px)*.85)}
.screen-header.is-left[data-header-style="banner-wing"] .title-wrap h1{font-size:calc(var(--title-size,42px)*.78);letter-spacing:calc(var(--title-spacing,6px)*.55)}

/* ---------- v7 视觉精修：面板头统一、图标铭牌、主次层级 ---------- */
.w-title{gap:8px;padding:0 13px;font-size:14.5px;letter-spacing:1.15px}
.w-title>span{font-weight:600}
.w-title .w-ic{width:18px;height:18px}
.w-title .w-ic svg{width:11px;height:11px}
.w-index{font-size:9.5px;padding:1px 4px;letter-spacing:.8px;opacity:.9}
.w-chip{border-radius:4px;padding:3px 7px;font-weight:600;letter-spacing:.3px}
.w-title-en{letter-spacing:1.5px;opacity:.62}
.w-title-action{border-radius:5px;height:23px}
.w.is-hero .w-title{background:linear-gradient(90deg,color-mix(in srgb,var(--accent) 13%,transparent),transparent 72%)}
.w.is-hero .w-title::before{width:4px;border-radius:2px}
.w.is-hero .w-ic{width:21px;height:21px;filter:drop-shadow(0 0 9px color-mix(in srgb,var(--accent) 55%,transparent))}
.w.is-hero .w-title>span{letter-spacing:1.35px}
.w.is-quiet .w-title{color:var(--text-2)}
.w.is-quiet .w-title>span{font-weight:500}
.w.is-quiet .w-index{opacity:.68}
body[data-mode="light"] .w-ic{background:linear-gradient(160deg,color-mix(in srgb,var(--accent) 18%,var(--white)),color-mix(in srgb,var(--accent) 7%,var(--white)));filter:none}
body[data-mode="light"] .w.is-hero .w-ic{filter:drop-shadow(0 1px 3px color-mix(in srgb,var(--accent) 25%,transparent))}
body[data-mode="light"] .w-title{background:linear-gradient(90deg,color-mix(in srgb,var(--accent) 6%,transparent),transparent 62%)}
body[data-mode="light"] .w.is-quiet .w-title{background:transparent}

/* ---------- v7 字体系统与主题材质包 ---------- */
.stage-grain{position:absolute;inset:0;z-index:0;pointer-events:none;background-image:var(--grain-image);background-size:170px 170px;opacity:var(--grain-opacity,.03);mix-blend-mode:overlay}
body[data-mode="light"] .stage-grain{mix-blend-mode:multiply;opacity:calc(var(--grain-opacity,.04)*1.1)}
#stage[data-decor="none"] .stage-grain,#stage[data-fx="off"] .stage-grain{display:none}
.kpi-value b,.metric-value,.w-index,.tbl-cell,.rank-val,.progress-val,.w-trend{font-variant-numeric:tabular-nums;font-feature-settings:"tnum" 1}
.kpi-value b{letter-spacing:var(--num-spacing,.2px)}
.metric-value,.insight-value,.kpi-ring-center b{font-family:var(--font-num)}
.w-title{font-family:var(--font-panel-title,var(--font-title,var(--font-serif)))}
#stage[data-material="glass"]{--mat-bg:linear-gradient(160deg,var(--white-060),transparent 44%),linear-gradient(160deg,color-mix(in srgb,var(--panel) 92%,var(--accent) 3%),var(--panel-2))}
#stage[data-material="metal"]{--mat-bg:linear-gradient(160deg,var(--white-075),transparent 36%),repeating-linear-gradient(90deg,var(--white-018) 0 1px,transparent 1px 5px),linear-gradient(160deg,color-mix(in srgb,var(--panel) 94%,var(--accent) 2%),var(--panel-2));--mat-edge:color-mix(in srgb,var(--accent) 34%,var(--border))}
#stage[data-material="paper"]{--mat-bg:linear-gradient(160deg,var(--white-550),transparent 48%),linear-gradient(160deg,var(--panel),var(--panel-2))}
#stage[data-material="organic"]{--mat-bg:radial-gradient(130% 100% at 0% 0%,color-mix(in srgb,var(--accent) 9%,transparent),transparent 56%),linear-gradient(160deg,color-mix(in srgb,var(--panel) 92%,var(--accent) 2%),var(--panel-2))}
#stage[data-material="minimal"]{--mat-bg:linear-gradient(180deg,color-mix(in srgb,var(--panel) 94%,transparent),var(--panel-2))}
body[data-mode="light"] #stage[data-material="paper"]{--mat-bg:linear-gradient(160deg,var(--white-900),transparent 55%),linear-gradient(160deg,var(--panel),var(--panel-2))}
body[data-mode="light"] #stage[data-material="glass"]{--mat-bg:linear-gradient(160deg,var(--white-750),transparent 46%),linear-gradient(160deg,var(--panel),var(--panel-2))}
.w{border-top-color:var(--mat-edge,var(--border))}

/* ---------- v7 动效与交互微交互 ---------- */
@keyframes headerIn{from{opacity:0}to{opacity:1}}
@keyframes stateSwap{from{opacity:.42;transform:translateY(5px)}to{opacity:1;transform:none}}
.title-wrap,.hud,.state-nav,.state-controls,.screen-shell-nav,.screen-shell-bottom{animation:headerIn .6s cubic-bezier(.16,1,.3,1) both}
.hud,.state-nav,.state-controls{animation-delay:.08s}
#stage.is-state-swap .screen-widgets{animation:stateSwap .34s cubic-bezier(.16,1,.3,1) both}
#stage button:focus-visible,#stage a:focus-visible,#stage select:focus-visible,#stage [tabindex]:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
.seg-btn,.w-panel-tab,.w-title-action,.map-ctl button,.shell-nav-btn,.state-back,.map-rail-btn{transition:background-color .18s ease,border-color .18s ease,color .18s ease,box-shadow .18s ease,transform .12s ease}
.seg-btn:active,.w-panel-tab:active,.w-title-action:active,.map-ctl button:active,.shell-nav-btn:active{transform:translateY(1px)}
.map-ctl button:hover{background:color-mix(in srgb,var(--accent) 20%,transparent);border-color:var(--accent);color:var(--text)}
.tbl-row,.list-item,.status-card,.rank-row,.tl-item,.flow-node,.metric-card,.insight-item{transition:background-color .18s ease,border-color .18s ease,box-shadow .18s ease}
.tbl-row:hover{background:color-mix(in srgb,var(--accent) 7%,transparent)}
.list-item:hover,.status-card:hover,.tl-item:hover,.metric-card:hover{background:color-mix(in srgb,var(--accent) 6%,transparent);border-color:color-mix(in srgb,var(--accent) 32%,var(--border))}
.rank-row:hover{background:color-mix(in srgb,var(--accent) 6%,transparent)}
.flow-node:hover,.status-card:hover{box-shadow:inset 2px 0 0 var(--accent)}
.w-kpi:hover .kpi-value b{filter:brightness(1.08)}
.w-kpi:hover .kpi::before{width:3px}
body[data-mode="light"] .tbl-row:hover{background:color-mix(in srgb,var(--accent) 6%,var(--white))}
body[data-mode="light"] .list-item:hover,body[data-mode="light"] .status-card:hover,body[data-mode="light"] .tl-item:hover,body[data-mode="light"] .metric-card:hover{background:color-mix(in srgb,var(--accent) 5%,var(--white))}
body[data-mode="light"] .rank-row:hover{background:color-mix(in srgb,var(--accent) 5%,transparent)}

/* ---------- 主题艺术指导差异：版式骨架细节 ---------- */
#stage[data-art="minimal"] .w::after{display:none}
#stage[data-art="minimal"] .w-title::after{display:none}
#stage[data-art="minimal"] .w-index{border-radius:0}
#stage[data-art="industrial"] .w-index{border-radius:0}
#stage[data-art="industrial"] .w-title::before{width:2px}
#stage[data-art="industrial"] .w-chip{border-radius:2px}
#stage[data-art="paper"] .w-title{font-weight:500;letter-spacing:1.3px}
#stage[data-art="paper"] .w-title::before{width:2px;height:16px;border-radius:0}
#stage[data-art="print"] .w-title{font-weight:500;letter-spacing:1.3px}
#stage[data-art="print"] .w-title::before{width:2px;height:16px;border-radius:0}
#stage[data-art="organic"] .w-title::before{width:4px;border-radius:999px}
#stage[data-art="organic"] .w-chip{border-radius:999px}
#stage[data-art="banner"] .w-title{font-weight:600;letter-spacing:1.6px}

/* ---------- v7 动效编排：头部 → KPI → 主视觉 → 内容，状态切换逐块补间 ---------- */
@keyframes contentIn{from{opacity:0}to{opacity:1}}
@keyframes swapBody{from{opacity:.38;transform:translateY(3px)}to{opacity:1;transform:none}}
.w .w-body{animation:contentIn .48s cubic-bezier(.16,1,.3,1) both;animation-delay:var(--choreo-delay,0ms)}
.w.is-swap-in .w-body{animation:swapBody .3s cubic-bezier(.16,1,.3,1) both!important;animation-delay:0ms!important}
#stage.is-live .w .w-body{animation:none!important;opacity:1!important;transform:none!important}
#stage.is-state-swap .screen-widgets{animation:stateSwap .28s ease both}
#stage.is-live .w.is-swap-in .w-body{animation:swapBody .3s cubic-bezier(.16,1,.3,1) both!important;animation-delay:0ms!important}
.title-wrap{animation-delay:.04s}
.hud{animation-delay:.12s}
.state-nav,.state-controls{animation-delay:.16s}



/* ---------- 主视觉完善：裸 hero 中心件 + 入场/呼吸动效 ---------- */
.w-hero.bare,.w-hero.bare.is-hero{background:none!important;border:0!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
.w-hero.bare::before,.w-hero.bare::after{display:none!important}
.w-hero.bare .w-body{background:none!important}
.hv-orbit.o1{animation:heroOrbit calc(var(--fx-orb-dur,18s)*2.6) linear infinite}
.hv-orbit.o2{animation:heroOrbit calc(var(--fx-orb-dur,18s)*3.4) linear infinite reverse}
.hv-sat{animation:heroPulse 3.2s ease-in-out infinite}
.hv-sat.s2{animation-delay:1.1s}
.hero-core{animation:heroCoreIn .8s cubic-bezier(.16,1,.3,1) both}
.scene-node.is-active .scene-node-icon{animation:sceneNodePulse 2.8s ease-in-out infinite}
.scene-platform .core{animation:heroPulse calc(var(--fx-scan-dur)*1.4) ease-in-out infinite}
.scene-floor{animation:contentIn 1s ease both}
.image-hero-stage .image{animation:imageHeroZoom 22s ease-in-out infinite alternate}
.hero-card,.hero-progress,.hero-alert{animation:heroCardIn .55s cubic-bezier(.16,1,.3,1) both}
.hero-hotspot-dot{animation:hotspotPulse 2.4s ease-in-out infinite}
@keyframes heroOrbit{to{transform:translate(-50%,-50%) rotate(342deg)}}
@keyframes heroCoreIn{from{opacity:0;transform:translate(-50%,-46%) scale(.94)}to{opacity:1;transform:translate(-50%,-50%) scale(1)}}
@keyframes sceneNodePulse{0%,100%{box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--accent) 34%,transparent)}50%{box-shadow:inset 0 0 0 1px var(--accent),0 0 18px color-mix(in srgb,var(--accent) 45%,transparent)}}
@keyframes imageHeroZoom{from{transform:scale(1.02)}to{transform:scale(1.07)}}
@keyframes heroCardIn{from{opacity:0;transform:translate(-50%,-42%) scale(.96)}to{opacity:1;transform:translate(-50%,-50%) scale(1)}}
.hv-ring-line.l1{animation:contentIn 1.1s ease both}
.hv-ticks{transform-origin:50% 50%}

/* stage / hero 浮层使用实色面板底，避免全屏地图/影像透出降低文字对比度 */
#stage[data-layout="stage"] .w:not(.bare):not(.w-map):not(.w-image){background-color:var(--panel-solid,var(--panel))!important}
#stage[data-layout="stage"] .w:not(.bare):not(.w-map):not(.w-image)::before{opacity:calc(var(--panel-glow-opacity,.22) * .55)}

/* 截图/低端设备：URL 加 ?still（或 ?static）关闭全部装饰动效，保证可复现 */
html.is-still *,html.is-still *::before,html.is-still *::after{
  animation:none!important;transition:none!important}
/* 静态模式去掉氛围层与磨砂合成，截图更干净、也更快 */
html.is-still .stage-fx{display:none}
html.is-still .w{-webkit-backdrop-filter:none;backdrop-filter:none}
html.is-still .tbl-track,html.is-still .tbl-track:hover{animation:none!important}
/* 动效关了以后表格改为可手动滚动，重复副本只保留第一份 */
html.is-still .tbl-scroll,
html.is-still .tbl-scroll .tbl-paged{overflow-y:auto}
html.is-still .tbl-copy[aria-hidden="true"]{display:none}
@media (prefers-reduced-motion: reduce){
  *,*::before,*::after{animation-duration:.001ms!important;animation-iteration-count:1!important;
    transition-duration:.001ms!important;scroll-behavior:auto!important}
  .tbl-track{animation:none!important}
  .tbl-scroll,.tbl-scroll .tbl-paged{overflow-y:auto}
  .tbl-copy[aria-hidden="true"]{display:none}
  .stage-fx{display:none}
  .w{-webkit-backdrop-filter:none;backdrop-filter:none}
}

.local-state{position:relative;height:100%;display:flex;flex-direction:column;min-height:0}
.local-state-bar{display:flex;align-items:center;gap:6px;min-height:22px;margin-bottom:4px;flex:none}
.local-state-tabs{display:flex;align-items:center;gap:4px;flex-wrap:wrap;min-width:0}
.local-state-tab{height:22px;padding:0 9px;border-radius:999px;border:1px solid var(--border);background:var(--white-030);color:var(--text-2);font:11px/1 var(--font-body,inherit);cursor:pointer;white-space:nowrap}
.local-state-tab:hover{border-color:color-mix(in srgb,var(--accent) 55%,var(--border));color:var(--text)}
.local-state-tab.is-active{color:var(--on-accent,var(--ui-on-accent-dark));background:var(--accent);border-color:var(--accent);font-weight:600}
.local-state-back{margin-left:auto;height:22px;padding:0 9px;border-radius:6px;border:1px solid color-mix(in srgb,var(--accent) 48%,var(--border));background:color-mix(in srgb,var(--accent) 10%,transparent);color:var(--accent);font:11px/1 var(--font-body,inherit);cursor:pointer;white-space:nowrap}
.local-state-back:hover{background:color-mix(in srgb,var(--accent) 20%,transparent)}
.local-state-back[hidden]{display:none}
.local-state-panes{position:relative;flex:1;min-height:0}
.local-state-pane{position:absolute;inset:0;display:flex;visibility:hidden;opacity:0;pointer-events:none;transform:translateY(4px);transition:opacity .18s ease,transform .18s ease}
.local-state-pane.is-active{visibility:visible;opacity:1;pointer-events:auto;transform:none}
.local-state-pane .echart{width:100%;height:100%}
.local-state-pane[data-ls-triggers] .echart{cursor:pointer}
html.is-still .local-state-pane{transition:none}
/* 运行时 priority 降级：低优先级内容溢出时隐藏/滚动降级 */
.w[data-overflow="true"] .w-body{overflow:auto;scrollbar-width:thin}
.w.is-degraded .w-body{overflow:auto!important;scrollbar-width:thin}
.w.is-auto-hidden{display:none!important}

`

/** 轻量 CSS 压缩：去注释、换行与多余空白，减小每个单文件产物的内联样式体积 */
export function minifyCss(css) {
  return String(css)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s*\n\s*/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s*([{};,:>])\s*/g, '$1')
    .trim()
}

/** 按标记区间拆 CSS：[startMarker, endMarker) 内的规则移入 extra */
function extractCssRanges(raw, pairs) {
  const cuts = []
  for (const [startMarker, endMarker] of pairs) {
    const a = raw.indexOf(startMarker)
    if (a < 0) throw new Error(`CSS split marker missing: ${startMarker}`)
    const b = raw.indexOf(endMarker, a)
    if (b < 0) throw new Error(`CSS split end missing: ${endMarker}`)
    cuts.push([a, b])
  }
  cuts.sort((x, y) => x[0] - y[0])
  let base = ''
  let extra = ''
  let pos = 0
  for (const [a, b] of cuts) {
    if (a < pos) throw new Error('CSS split ranges overlap')
    base += raw.slice(pos, a)
    extra += raw.slice(a, b)
    pos = b
  }
  base += raw.slice(pos)
  return { base, extra }
}

/** 仅标题栏风格包使用的 CSS 拆出，默认经典头部页面不内联这些字节 */
function splitHeaderStyleCss(raw) {
  return extractCssRanges(raw, [
    // 早期风格包规则与 #stage 面板框规则共用一行
    ['.screen-header[data-header-style="banner-wing"] .title-wrap{width:min(960px', '#stage[data-panel-frame="minimal"]'],
    ['/* 风格包在左标题布局下收紧为紧凑块', '/* 下钻返回按钮'],
    ['/* 风格包的装饰改为整条全宽头部背景', '/* 标题两侧分列页签'],
    ['.screen-header[data-header-style="banner-wing"] .title-wrap h1{font-family:var(--font-display);font-size:calc(var(--title-size,42px)*.92)', '/* ---------- v7 视觉精修'],
  ])
}

/** 有状态轴/页签/面板控件的页面才需要的状态控件 CSS */
function splitStateCss(raw) {
  return extractCssRanges(raw, [
    ['.state-controls{position:absolute;left:6px;top:42px;', '.screen-header.is-left .title-wrap{left:24px;transform:none;width:auto;'],
    ['.seg-wrap{display:inline-flex;align-items:center;gap:6px;min-width:0}', '.w-map.is-drillable canvas{cursor:pointer}'],
    ['body[data-mode="light"] .seg{background:var(--ink-030)}', '/* ---------- 面板 ---------- */'],
  ])
}

/** globe / media / dock / hero 专属 CSS：只在页面用到对应组件时内联 */
function splitExtraWidgetCss(raw) {
  return extractCssRanges(raw, [
    ['/* ---------- Globe / Media / Dock ---------- */', '/* ---------- HUD 视觉语言（theme.chrome = "hud"） ---------- */'],
    ['/* ---------- hero 中心件：纯 CSS 视觉锚点，尺寸由 --hero-size 驱动 ---------- */', '/* ---------- 快捷皮肤面板（默认隐藏，Shift+T 呼出） ---------- */'],
  ])
}

const HEADER_CSS_PARTS = splitHeaderStyleCss(RAW_SCREEN_CSS)
const STATE_CSS_PARTS = splitStateCss(HEADER_CSS_PARTS.base)
const EXTRA_CSS_PARTS = splitExtraWidgetCss(STATE_CSS_PARTS.base)
export const SCREEN_CSS = minifyCss(EXTRA_CSS_PARTS.base)
export const EXTRA_WIDGET_CSS = minifyCss(EXTRA_CSS_PARTS.extra)
export const STATE_CSS = minifyCss(STATE_CSS_PARTS.extra)
export const HEADER_STYLE_CSS = minifyCss(HEADER_CSS_PARTS.extra)
const RAW_LIGHT_CSS = `/* ---------- v7 Phase 2：浅色主题组件适配 ---------- */
body[data-mode="light"] .map-skin-fx .ms-top{background:radial-gradient(90% 55% at 50% 0%,var(--white-900),transparent 72%);opacity:.7}
body[data-mode="light"] .map-skin-fx .ms-side{box-shadow:inset 0 0 90px var(--ink-080)}
body[data-mode="light"] .map-skin-fx .ms-cloud{opacity:.5}
body[data-mode="light"] .w-map .w-body::before{opacity:.35}
body[data-mode="light"] .scene-node{background:var(--white-860);border-color:var(--ink-120);box-shadow:0 8px 18px -12px var(--ink-280)}
body[data-mode="light"] .scene-node.is-active{background:var(--white);border-color:var(--accent);box-shadow:0 0 0 1px color-mix(in srgb,var(--accent) 30%,transparent),0 10px 22px -12px var(--ink-300)}
body[data-mode="light"] .scene-center b{text-shadow:none;color:var(--text)}
body[data-mode="light"] .scene-node-label{color:var(--text-2)}
body[data-mode="light"] .scene-platform .core{box-shadow:0 10px 26px -12px color-mix(in srgb,var(--accent) 45%,transparent)}
body[data-mode="light"] .globe-wrap{background:radial-gradient(circle at 50% 42%,color-mix(in srgb,var(--accent) 16%,transparent),transparent 58%),radial-gradient(circle at 50% 52%,color-mix(in srgb,var(--accent-2) 8%,transparent),transparent 64%)}
body[data-mode="light"] .globe-hud-item{background:var(--white-920);box-shadow:0 6px 16px -10px var(--ink-300)}
body[data-mode="light"] .globe-point-label{fill:var(--globe-label-light);stroke:var(--white);stroke-width:5px}
body[data-mode="light"] .globe-orbits circle,body[data-mode="light"] .globe-orbits ellipse{stroke:color-mix(in srgb,var(--accent) 38%,transparent)}
body[data-mode="light"] .globe-base .r3{background:radial-gradient(ellipse at 50% 40%,color-mix(in srgb,var(--accent) 14%,transparent),transparent 70%)}
body[data-mode="light"] .media-thumb,body[data-mode="light"] .media-tile{background:var(--media-thumb-bg-2)}
body[data-mode="light"] .media-pager{background:var(--white-780);border-color:var(--ink-120)}
body[data-mode="light"] .media-page-btn{color:var(--text-2)}
body[data-mode="light"] .media-tile figcaption{background:linear-gradient(180deg,transparent,var(--ink-620))}
body[data-mode="light"] .w-profile .profile-badge,body[data-mode="light"] .w-profile .wl-label,body[data-mode="light"] .w-profile .pipe-label{background:var(--white-860);border-color:var(--ink-120)}
body[data-mode="light"] .ticker::before{background:linear-gradient(90deg,var(--panel),transparent)}
body[data-mode="light"] .ticker::after{background:linear-gradient(270deg,var(--panel),transparent)}
body[data-mode="light"] .w-hero .hero-tab{color:var(--text-2)}
body[data-mode="light"] .w-hero .hero-tab.is-active{color:var(--on-accent)}

`
export const LIGHT_CSS = minifyCss(RAW_LIGHT_CSS)

const RAW_IMAGE_HERO_CSS = `/* ---------- v7 Phase 2：实景 / 视频 hero 叠层 ---------- */
.image-hero-stage{position:absolute;inset:0;overflow:hidden}
.image-hero-stage::before{content:"";position:absolute;inset:0;z-index:2;pointer-events:none;background:radial-gradient(ellipse at 56% 46%,transparent 0 24%,var(--media-overlay-2) 58%,var(--media-overlay-3) 100%)}
.image-hero-stage .image{filter:saturate(1.06) contrast(1.03)}
.w-image .w-body{overflow:hidden}
.image-hero-stage .image{position:absolute;inset:0;width:100%;height:100%}
.image-scrim{position:absolute;inset:0;z-index:2;pointer-events:none;--scrim-opacity:.6}
.image-scrim.is-left{background:linear-gradient(90deg,rgba(var(--scrim-rgb),var(--scrim-opacity)) 0%,var(--media-overlay-5) 46%,transparent 74%)}
.image-scrim.is-right{background:linear-gradient(270deg,rgba(var(--scrim-rgb),var(--scrim-opacity)) 0%,var(--media-overlay-5) 46%,transparent 74%)}
.image-scrim.is-bottom{background:linear-gradient(0deg,rgba(var(--scrim-rgb),var(--scrim-opacity)) 0%,var(--media-overlay-6) 44%,transparent 72%)}
.image-scrim.is-top{background:linear-gradient(180deg,rgba(var(--scrim-rgb),var(--scrim-opacity)) 0%,var(--media-overlay-6) 44%,transparent 72%)}
.image-scrim.is-full{background:radial-gradient(ellipse at 44% 42%,rgba(var(--scrim-rgb),calc(var(--scrim-opacity)*.55)) 0%,rgba(var(--scrim-rgb),var(--scrim-opacity)) 100%)}
.hero-overlays{position:absolute;inset:0;z-index:3;pointer-events:none}
.hero-overlay{--tone:var(--accent);position:absolute;transform:translate(-50%,-50%);pointer-events:auto;border:1px solid color-mix(in srgb,var(--tone) 58%,var(--white-220));background:linear-gradient(160deg,var(--hero-overlay),var(--hero-overlay-2));color:var(--hero-overlay-3);font-family:inherit;font-size:11px;text-align:left;border-radius:10px;padding:8px 12px;backdrop-filter:blur(12px);box-shadow:0 16px 38px -20px var(--black-850),inset 0 1px 0 var(--white-120);white-space:nowrap}
.hero-overlay.is-ok{--tone:var(--ok)}.hero-overlay.is-warn{--tone:var(--warn)}.hero-overlay.is-bad{--tone:var(--bad)}.hero-overlay.is-info{--tone:var(--info)}
.hero-overlay.is-clickable{cursor:pointer;transition:transform .18s ease,border-color .18s ease,box-shadow .18s ease}
.hero-overlay.is-clickable:hover,.hero-overlay.is-clickable:focus-visible{outline:none;transform:translate(-50%,-50%) scale(1.04);border-color:var(--tone);box-shadow:0 0 0 2px color-mix(in srgb,var(--tone) 30%,transparent),0 16px 36px -18px var(--black)}
.hero-overlay.is-active{border-color:var(--tone);box-shadow:0 0 0 2px color-mix(in srgb,var(--tone) 42%,transparent),0 0 22px -6px var(--tone)}
.hero-overlay-icon{width:13px;height:13px;flex:none;display:inline-block;vertical-align:middle}
.hero-hotspot{display:flex;align-items:center;gap:9px;padding:0;border:0;background:none;box-shadow:none;backdrop-filter:none;overflow:visible}
.hero-hotspot.is-clickable:hover,.hero-hotspot.is-clickable:focus-visible,.hero-hotspot.is-active{box-shadow:none;border:0;transform:translate(-50%,-50%)}
.hero-hotspot-dot{position:relative;flex:none;width:14px;height:14px;border-radius:50%;background:var(--tone);box-shadow:0 0 0 5px color-mix(in srgb,var(--tone) 26%,transparent),0 0 20px var(--tone);animation:hotspotPulse 2.4s ease-in-out infinite}
.hero-hotspot-dot::before,.hero-hotspot-dot::after{content:"";position:absolute;left:50%;top:50%;width:38px;height:38px;margin:-19px 0 0 -19px;border-radius:50%;border:1px solid color-mix(in srgb,var(--tone) 58%,transparent);opacity:.6;animation:hotspotRing 2.8s ease-out infinite}
.hero-hotspot-dot::after{animation-delay:1.4s}
@keyframes hotspotRing{0%{transform:scale(.35);opacity:.75}100%{transform:scale(1.25);opacity:0}}
@keyframes hotspotPulse{0%,100%{box-shadow:0 0 0 4px color-mix(in srgb,var(--tone) 28%,transparent),0 0 14px var(--tone)}50%{box-shadow:0 0 0 9px color-mix(in srgb,var(--tone) 10%,transparent),0 0 24px var(--tone)}}
.hero-hotspot-label{display:inline-flex;align-items:center;gap:7px;padding:6px 12px;border-radius:8px;background:linear-gradient(160deg,var(--hero-overlay-4),var(--hero-overlay-2));border:1px solid color-mix(in srgb,var(--tone) 58%,transparent);border-left-width:3px;color:var(--hero-overlay-3);font-size:12px;line-height:1.3;backdrop-filter:blur(10px);box-shadow:0 12px 30px -18px var(--black-800)}
.hero-hotspot-label b{font-family:var(--font-num);color:var(--tone);font-weight:700;font-size:15px}
.hero-alert{display:flex;flex-direction:column;gap:3px;min-width:118px;padding:7px 10px;border-color:color-mix(in srgb,var(--tone) 72%,transparent);background:color-mix(in srgb,var(--tone) 18%,var(--hero-overlay-5))}
.hero-alert-head{display:flex;align-items:center;gap:5px;font-size:10.5px;font-weight:600;color:var(--tone);letter-spacing:.4px}
.hero-alert b{font:600 16px/1.05 var(--font-num);color:var(--white)}
.hero-alert small{font-size:10px;color:var(--hero-overlay-6);white-space:normal}
.hero-label{display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:4px;background:var(--hero-overlay-7)}
.hero-label-dot{flex:none;width:6px;height:6px;border-radius:50%;background:var(--tone);box-shadow:0 0 8px var(--tone)}
.hero-label b{font-family:var(--font-num);color:var(--tone);font-weight:600}
.hero-card{display:flex;flex-direction:column;gap:4px;min-width:190px;max-width:260px;padding:12px 14px 11px;border-left-width:3px}
.hero-card::after{content:"";position:absolute;right:8px;top:8px;width:10px;height:10px;border-top:1px solid var(--tone);border-right:1px solid var(--tone);opacity:.7}
.hero-card-head{display:flex;align-items:center;gap:6px;font-size:11px;color:var(--hero-overlay-8);letter-spacing:.8px}
.hero-card-value{font:700 24px/1.05 var(--font-num);color:var(--white);letter-spacing:.2px}
.hero-card-text{font-size:11.5px;line-height:1.45;color:var(--hero-overlay-9);white-space:normal}
.hero-card-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 10px;margin-top:2px;padding-top:5px;border-top:1px solid var(--white-120);white-space:normal}
.hero-card-fields small{display:block;font-size:9.5px;color:var(--hero-overlay-10)}
.hero-card-fields b{display:block;font:600 13px/1.2 var(--font-num);color:var(--white)}
.hero-progress{display:flex;flex-direction:column;gap:7px;width:196px;padding:10px 13px;border-radius:10px}
.hero-progress-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px;color:var(--hero-overlay-8)}
.hero-progress-head b{font-family:var(--font-num);color:var(--tone);font-weight:700;font-size:15px}
.hero-progress-track{display:block;height:6px;border-radius:999px;background:var(--white-140);overflow:hidden}
.hero-progress-track i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,var(--tone),color-mix(in srgb,var(--tone) 45%,var(--white)))}

`
export const IMAGE_HERO_CSS = minifyCss(RAW_IMAGE_HERO_CSS)

const RAW_SHELL_CSS = `/* ---------- v7 Phase 2：多页 Shell 与面包屑 ---------- */
.header-breadcrumb{margin:0 0 2px;font-size:10px;letter-spacing:1.4px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.3}
.screen-header.is-left .header-breadcrumb{text-align:left}
.screen-shell-nav{position:absolute;z-index:4;display:flex;flex-direction:column;gap:5px;padding:10px 8px;border-radius:12px;border:1px solid var(--border);background:linear-gradient(160deg,color-mix(in srgb,var(--panel) 92%,transparent),var(--panel-2));-webkit-backdrop-filter:blur(var(--panel-blur,12px));backdrop-filter:blur(var(--panel-blur,12px));box-shadow:inset 0 1px 0 var(--shell-nav-surface),0 18px 40px -32px var(--black);overflow:hidden}
.shell-nav-head{padding:2px 8px 6px;font-size:10px;letter-spacing:1.6px;color:var(--muted);text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.shell-nav-btn{position:relative;display:flex;align-items:center;gap:8px;width:100%;padding:9px 9px;border-radius:8px;border:1px solid transparent;background:transparent;color:var(--text-2);font:inherit;font-size:12px;line-height:1.3;text-align:left;cursor:pointer;transition:background .18s ease,border-color .18s ease,color .18s ease}
.shell-nav-btn:hover,.shell-nav-btn:focus-visible{outline:none;border-color:var(--border);color:var(--text);background:var(--white-045)}
.shell-nav-btn:focus-visible{box-shadow:0 0 0 2px color-mix(in srgb,var(--accent) 45%,transparent)}
.shell-nav-btn.is-active{color:var(--on-accent);border-color:transparent;background:linear-gradient(135deg,var(--accent),var(--accent-2));box-shadow:0 0 18px -5px var(--glow)}
.shell-nav-btn .ui-icon{width:15px;height:15px;flex:none}
.shell-nav-btn>span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500}
.shell-nav-btn em{flex:none;font-style:normal;font-family:var(--font-num);font-size:9.5px;opacity:.62;letter-spacing:.6px}
.screen-shell-bottom{position:absolute;z-index:4;display:flex;align-items:center;gap:14px;padding:0 14px;border-radius:10px;border:1px solid var(--border);background:linear-gradient(90deg,color-mix(in srgb,var(--panel) 88%,transparent),var(--panel-2));-webkit-backdrop-filter:blur(var(--panel-blur,12px));backdrop-filter:blur(var(--panel-blur,12px));overflow:hidden;box-shadow:0 14px 30px -24px var(--black);font-size:11px;color:var(--text-2)}
.shell-bottom-left,.shell-bottom-right{flex:none;white-space:nowrap;font-family:var(--font-num);letter-spacing:.5px}
.shell-bottom-right{color:var(--muted)}
.shell-bottom-spacer{flex:1}
.shell-bottom-ticker{flex:1;min-width:0;height:100%;overflow:hidden;position:relative}
.shell-bottom-ticker::before,.shell-bottom-ticker::after{content:"";position:absolute;top:0;bottom:0;width:22px;z-index:2;pointer-events:none}
.shell-bottom-ticker::before{left:0;background:linear-gradient(90deg,var(--panel),transparent)}
.shell-bottom-ticker::after{right:0;background:linear-gradient(270deg,var(--panel),transparent)}
.shell-bottom-track{display:flex;align-items:center;gap:26px;height:100%;width:max-content;white-space:nowrap;animation:tickerMove var(--shell-speed,32s) linear infinite;will-change:transform}
.shell-bottom-item{display:inline-flex;align-items:center;gap:6px;color:var(--text-2)}
.shell-bottom-item::before{content:"";width:5px;height:5px;border-radius:50%;background:currentColor;opacity:.8;flex:none}
.shell-bottom-item time{font-family:var(--font-num);font-size:10px;color:var(--muted)}
.shell-bottom-item b{font-weight:500;color:var(--text)}
.shell-bottom-item.is-warn b{color:var(--warn)}.shell-bottom-item.is-bad b{color:var(--bad)}.shell-bottom-item.is-ok b{color:var(--ok)}.shell-bottom-item.is-accent b{color:var(--accent)}.shell-bottom-item.is-info b{color:var(--text)}
body[data-mode="light"] .shell-nav-btn:hover,body[data-mode="light"] .shell-nav-btn:focus-visible{background:var(--ink-040)}
body[data-mode="light"] .screen-shell-nav,body[data-mode="light"] .screen-shell-bottom{box-shadow:0 10px 24px -18px var(--ink-280)}
body[data-mode="light"] .shell-bottom-ticker::before{background:linear-gradient(90deg,var(--panel),transparent)}
body[data-mode="light"] .shell-bottom-ticker::after{background:linear-gradient(270deg,var(--panel),transparent)}
html.is-still .shell-bottom-track{animation:none}

`
export const SHELL_CSS = minifyCss(RAW_SHELL_CSS)

const RAW_INSIGHT_CSS = `/* ---------- v7 Phase 2：数据叙事组件 insight ---------- */
.w-insight .w-body{overflow:hidden}
.insight-list{display:flex;flex-direction:column;gap:8px;height:100%;justify-content:center}
.insight-item{--insight-tone:var(--accent);display:flex;align-items:center;gap:10px;min-width:0;padding:8px 12px;border-radius:9px;border:1px solid color-mix(in srgb,var(--insight-tone) 28%,var(--border));background:linear-gradient(90deg,color-mix(in srgb,var(--insight-tone) 10%,transparent),transparent 70%);border-left:3px solid var(--insight-tone)}
.insight-item.is-ok{--insight-tone:var(--ok)}.insight-item.is-warn{--insight-tone:var(--warn)}.insight-item.is-bad{--insight-tone:var(--bad)}.insight-item.is-info{--insight-tone:var(--info)}
.insight-icon{flex:none;display:inline-flex;width:22px;height:22px;align-items:center;justify-content:center;border-radius:6px;color:var(--insight-tone);background:color-mix(in srgb,var(--insight-tone) 14%,transparent)}
.insight-icon .ui-icon{width:14px;height:14px}
.insight-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.insight-label{font-size:10px;letter-spacing:1.2px;color:var(--insight-tone);text-transform:uppercase;font-weight:600}
.insight-text{margin:0;font-size:12.5px;line-height:1.5;color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.insight-value{flex:none;font-family:var(--font-num);font-weight:600;font-size:21px;line-height:1;color:var(--insight-tone);white-space:nowrap}
.insight-value small{margin-left:3px;font-size:10px;color:var(--text-2);font-weight:400}
.insight-list.is-alert .insight-item{border-radius:4px;border-left-width:4px;background:color-mix(in srgb,var(--insight-tone) 16%,var(--black-160))}
.insight-list.is-quote .insight-item{align-items:flex-start;background:none;border:0;border-left:2px solid var(--insight-tone);border-radius:0;padding:4px 12px}
.insight-list.is-quote .insight-text{font-family:var(--font-serif);font-size:16px;line-height:1.55;white-space:normal}
.insight-list.is-quote .insight-value{font-size:28px}
body[data-mode="light"] .insight-list.is-alert .insight-item{background:color-mix(in srgb,var(--insight-tone) 12%,var(--white))}
.insight-list.is-dense{gap:4px;justify-content:space-between}
.insight-list.is-dense .insight-item{padding:4px 8px;gap:6px;border-radius:6px}
.insight-list.is-dense .insight-icon{width:17px;height:17px;border-radius:4px}
.insight-list.is-dense .insight-icon .ui-icon{width:11px;height:11px}
.insight-list.is-dense .insight-main{flex-direction:row;align-items:baseline;gap:6px}
.insight-list.is-dense .insight-label{flex:none;font-size:9px;letter-spacing:.6px}
.insight-list.is-dense .insight-text{flex:1;min-width:0;font-size:11px;line-height:1.35}
.insight-list.is-dense .insight-value{font-size:15px}
.insight-list.is-dense .insight-value small{font-size:9px}

`
export const INSIGHT_CSS = minifyCss(RAW_INSIGHT_CSS)

const RAW_TOUR_CSS = `/* ---------- Director 自动巡演控制条 ---------- */
.tour-bar{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);z-index:80;display:flex;align-items:center;gap:8px;min-width:360px;max-width:min(860px,82%);padding:10px 14px 12px;border-radius:14px;border:1px solid color-mix(in srgb,var(--accent) 48%,var(--border));background:color-mix(in srgb,var(--panel) 94%,var(--black));color:var(--text);box-shadow:0 18px 46px -22px var(--black-650),inset 0 1px 0 var(--white-120);backdrop-filter:blur(14px);font-family:var(--font)}
.tour-bar[hidden]{display:none}
.tour-bar::before{content:"";position:absolute;left:14px;right:14px;bottom:5px;height:2px;border-radius:2px;background:color-mix(in srgb,var(--accent) 16%,transparent)}
.tour-bar::after{content:"";position:absolute;left:14px;bottom:5px;height:2px;border-radius:2px;width:calc((100% - 28px) * var(--tour-progress,.0));background:linear-gradient(90deg,var(--accent),var(--accent-2));transition:width .35s ease}
.tour-bar button{flex:none;height:30px;min-width:30px;padding:0 9px;border-radius:8px;border:1px solid var(--border);background:var(--white-050);color:var(--text);font:inherit;font-size:13px;cursor:pointer;line-height:1}
.tour-bar button:hover,.tour-bar button:focus-visible{border-color:var(--accent);color:var(--accent);outline:none}
.tour-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
.tour-caption{font-size:13.5px;font-weight:600;letter-spacing:.4px;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tour-count{font-family:var(--font-num);font-size:10px;letter-spacing:.8px;color:var(--text-2)}
#stage.is-touring .w{transition:box-shadow .35s ease,filter .35s ease}
.screen-widgets::after{content:"";position:absolute;inset:0;z-index:5;pointer-events:none;opacity:0;background:var(--overlay-widget-scrim);transition:opacity .35s ease}
#stage.is-touring .screen-widgets::after{opacity:1}
body[data-mode="light"] .screen-widgets::after{background:var(--overlay-widget-scrim-2)}
#stage.is-touring .w.is-tour-target{z-index:6;border-color:var(--accent);box-shadow:0 0 0 2px color-mix(in srgb,var(--accent) 46%,transparent),0 0 36px color-mix(in srgb,var(--accent) 30%,transparent)}
body[data-mode="light"] .tour-bar{background:var(--white-960);box-shadow:0 18px 42px -24px var(--ink-450)}
html.is-still .tour-bar{display:none}
`

export const TOUR_CSS = minifyCss(RAW_TOUR_CSS)

/** v8 头部风格变体（wing / hud-frame / chevron）：只在显式选用时注入，经典头部与既有风格包字节不变 */
const RAW_HEADER_VARIANT_CSS = `/* ---------- v8 头部变体：切角翼 / HUD 框 / 刻度条 ---------- */
/* 统一头部底板：标题落在连续的全宽背景上，延伸到内容区上沿，避免徽章孤立漂浮 */
.screen-header[data-header-style="wing"]::before,
.screen-header[data-header-style="hud-frame"]::before,
.screen-header[data-header-style="chevron"]::before{content:"";position:absolute;left:-24px;right:-24px;top:-10px;height:84px;pointer-events:none;z-index:0;background:radial-gradient(58% 150% at 50% 0%,color-mix(in srgb,var(--accent) 15%,transparent),transparent 72%),linear-gradient(180deg,color-mix(in srgb,var(--panel) 94%,transparent) 0%,color-mix(in srgb,var(--panel) 72%,transparent) 62%,color-mix(in srgb,var(--bg2,var(--bg)) 28%,transparent) 100%);border-top:1px solid color-mix(in srgb,var(--accent) 30%,var(--border));border-bottom:1px solid color-mix(in srgb,var(--accent) 34%,var(--border));-webkit-backdrop-filter:blur(10px) saturate(1.08);backdrop-filter:blur(10px) saturate(1.08)}
body[data-mode="light"] .screen-header[data-header-style="wing"]::before,
body[data-mode="light"] .screen-header[data-header-style="hud-frame"]::before,
body[data-mode="light"] .screen-header[data-header-style="chevron"]::before{background:radial-gradient(58% 150% at 50% 0%,color-mix(in srgb,var(--accent) 9%,transparent),transparent 72%),linear-gradient(180deg,color-mix(in srgb,var(--white) 96%,var(--accent)) 0%,color-mix(in srgb,var(--white) 86%,transparent) 68%,color-mix(in srgb,var(--bg) 40%,transparent) 100%);border-top-color:color-mix(in srgb,var(--accent) 20%,var(--border));border-bottom-color:color-mix(in srgb,var(--accent) 22%,var(--border));box-shadow:0 10px 24px -22px var(--ink-280)}
.screen-header[data-header-style="wing"] + .header-band,
.screen-header[data-header-style="hud-frame"] + .header-band,
.screen-header[data-header-style="chevron"] + .header-band{display:none}
.screen-header[data-header-style="wing"]::after{content:"";position:absolute;left:calc(50% - var(--header-title-half,300px) - 152px);right:calc(50% - var(--header-title-half,300px) - 152px);top:16px;height:42px;pointer-events:none;z-index:0;opacity:.62;background:repeating-linear-gradient(90deg,color-mix(in srgb,var(--accent) 58%,transparent) 0 1px,transparent 1px 9px) left/128px 100% no-repeat,linear-gradient(90deg,transparent,color-mix(in srgb,var(--accent) 34%,transparent)) left/128px 100% no-repeat,repeating-linear-gradient(270deg,color-mix(in srgb,var(--accent) 58%,transparent) 0 1px,transparent 1px 9px) right/128px 100% no-repeat,linear-gradient(270deg,transparent,color-mix(in srgb,var(--accent) 34%,transparent)) right/128px 100% no-repeat}
.screen-header[data-header-style="wing"] .title-wrap{width:auto;max-width:calc(100% - 560px);padding:4px 52px 6px;background:none;clip-path:none;box-shadow:none;border:0}
.screen-header[data-header-style="wing"] .title-wrap h1,body[data-mode="light"] .screen-header[data-header-style="wing"] .title-wrap h1{background:none;color:var(--text);-webkit-text-fill-color:var(--text);filter:none;animation:none;font-family:var(--font-display);letter-spacing:calc(var(--title-spacing,6px)*.9)}
.screen-header[data-header-style="wing"] .title-wrap p{margin-top:2px;font-size:10.5px;letter-spacing:4px;color:var(--text-2);opacity:.8}
.screen-header[data-header-style="wing"] .title-en{font-size:10px;letter-spacing:3px;opacity:.78}
.screen-header[data-header-style="hud-frame"]::after{content:"";position:absolute;left:0;right:0;top:4px;bottom:0;pointer-events:none;z-index:0;border:1px solid color-mix(in srgb,var(--accent) 24%,var(--border));clip-path:polygon(14px 0,calc(100% - 14px) 0,100% 14px,100% calc(100% - 14px),calc(100% - 14px) 100%,14px 100%,0 calc(100% - 14px),0 14px)}
.screen-header[data-header-style="hud-frame"] .title-wrap{width:min(860px,calc(100% - 560px));padding:5px 44px 8px;background:none;clip-path:none;box-shadow:none;border:0}
.screen-header[data-header-style="hud-frame"] .title-wrap h1,body[data-mode="light"] .screen-header[data-header-style="hud-frame"] .title-wrap h1{background:none;color:var(--text);-webkit-text-fill-color:var(--text);filter:none;animation:none;font-family:var(--font-display);letter-spacing:calc(var(--title-spacing,6px)*.85)}
.screen-header[data-header-style="hud-frame"] .title-wrap::before{display:block;content:"";position:absolute;left:22px;right:22px;bottom:4px;height:4px;pointer-events:none;background:repeating-linear-gradient(90deg,color-mix(in srgb,var(--accent) 65%,transparent) 0 1px,transparent 1px 8px);opacity:.55}
.screen-header[data-header-style="hud-frame"] .title-wrap::after{display:none}
.screen-header[data-header-style="hud-frame"] .title-wrap p{margin-top:2px;font-size:10.5px;letter-spacing:3px}
.screen-header[data-header-style="chevron"]::after{content:"";position:absolute;left:0;right:0;bottom:0;height:9px;pointer-events:none;z-index:1;background:linear-gradient(90deg,transparent,color-mix(in srgb,var(--accent) 55%,transparent) 18%,color-mix(in srgb,var(--accent) 55%,transparent) 82%,transparent) 0 0/100% 1px no-repeat,repeating-linear-gradient(90deg,color-mix(in srgb,var(--accent) 42%,transparent) 0 1px,transparent 1px 12px) 0 4px/100% 5px no-repeat;-webkit-mask-image:linear-gradient(90deg,transparent,var(--black) 18%,var(--black) 82%,transparent);mask-image:linear-gradient(90deg,transparent,var(--black) 18%,var(--black) 82%,transparent)}
.screen-header[data-header-style="chevron"] .title-wrap{width:min(820px,calc(100% - 560px));padding:4px 48px 9px;background:none;clip-path:none;box-shadow:none;border:0}
.screen-header[data-header-style="chevron"] .title-wrap h1,body[data-mode="light"] .screen-header[data-header-style="chevron"] .title-wrap h1{background:none;color:var(--text);-webkit-text-fill-color:var(--text);filter:none;animation:none;font-family:var(--font-display);letter-spacing:calc(var(--title-spacing,6px)*.8)}
.screen-header[data-header-style="chevron"] .title-wrap p{margin-top:2px;font-size:10.5px;letter-spacing:4px}
.screen-header.is-left[data-header-style="wing"]::after,.screen-header.is-left[data-header-style="hud-frame"]::after,.screen-header.is-left[data-header-style="chevron"]::after{display:none}
.screen-header.is-left[data-header-style="wing"] .title-wrap{clip-path:none;padding:5px 42px 7px 16px;max-width:min(var(--header-title-block-w,640px),calc(50% - 80px));left:24px;transform:translateY(-50%)}
.screen-header.is-left[data-header-style="hud-frame"] .title-wrap{max-width:min(var(--header-title-block-w,640px),calc(50% - 80px));left:24px;transform:translateY(-50%);padding:5px 34px 8px 28px}
.screen-header.is-left[data-header-style="chevron"] .title-wrap{max-width:min(var(--header-title-block-w,640px),calc(50% - 80px));left:24px;transform:translateY(-50%);padding:5px 34px 7px 28px;clip-path:none}
`
export const HEADER_VARIANT_CSS = minifyCss(RAW_HEADER_VARIANT_CSS)

/** v8 面板装饰（widget.decor:"wing-frame"）：切角包边 + 侧向光带 + 底部收边，仅显式使用时注入 */
const RAW_PANEL_DECOR_CSS = `/* ---------- v8 面板 wing-frame ---------- */
.w.decor-wing-frame{--wing-size:16px;border-radius:0;border-color:color-mix(in srgb,var(--accent) 34%,var(--border));clip-path:polygon(var(--wing-size) 0,100% 0,100% calc(100% - var(--wing-size)),calc(100% - var(--wing-size)) 100%,0 100%,0 var(--wing-size));box-shadow:inset 0 -1px 0 color-mix(in srgb,var(--accent) 30%,transparent),0 18px 40px -32px var(--black)}
.w.decor-wing-frame>.w-wing{position:absolute;inset:0;pointer-events:none;z-index:2}
.w.decor-wing-frame>.w-wing::before{content:"";position:absolute;left:0;right:0;top:0;height:38px;background:linear-gradient(90deg,color-mix(in srgb,var(--accent) 16%,transparent),transparent 46%),linear-gradient(180deg,color-mix(in srgb,var(--accent) 10%,transparent),transparent);border-bottom:1px solid color-mix(in srgb,var(--accent) 22%,transparent);clip-path:polygon(16px 0,100% 0,100% 100%,0 100%)}
.w.decor-wing-frame>.w-wing::after{content:"";position:absolute;left:0;top:0;bottom:16px;width:3px;background:linear-gradient(180deg,var(--accent),color-mix(in srgb,var(--accent-2) 60%,transparent) 46%,transparent);box-shadow:0 0 14px var(--accent);opacity:.75}
.w.decor-wing-frame .w-title{border-bottom-color:color-mix(in srgb,var(--accent) 26%,var(--border));background:linear-gradient(90deg,color-mix(in srgb,var(--accent) 10%,transparent),transparent 64%)}
.w.decor-wing-frame.no-title>.w-wing::before{height:100%;background:linear-gradient(90deg,color-mix(in srgb,var(--accent) 10%,transparent),transparent 46%)}
`
export const PANEL_DECOR_CSS = minifyCss(RAW_PANEL_DECOR_CSS)

/** v8 地图皮肤变体（dots / sandbox / neon-grid）：仅显式使用时注入 */
const RAW_MAP_SKIN_VARIANT_CSS = `/* ---------- v8 地图皮肤：浅色点阵 / 斜视沙盘 / 霓虹路网 ---------- */
.is-skin-dots .ms-top{background:radial-gradient(80% 46% at 48% 0%,var(--white-950),transparent 70%)}
.is-skin-dots .ms-side{box-shadow:inset 0 0 80px var(--skin-dots-side)}
.is-skin-dots .ms-ground{background:radial-gradient(circle,var(--skin-dots-ground) 0 1.2px,transparent 1.8px) 0 0/14px 14px,radial-gradient(70% 40% at 50% 84%,var(--skin-dots-ground-2),transparent 72%),linear-gradient(180deg,var(--white-500),transparent 60%);opacity:.9}
.is-skin-dots .ms-cloud{background:radial-gradient(36% 24% at 22% 26%,var(--skin-dots-cloud),transparent 72%),radial-gradient(42% 28% at 76% 22%,var(--skin-dots-cloud-2),transparent 72%)}
.is-skin-sandbox .ms-top{background:radial-gradient(80% 46% at 50% 0%,var(--skin-sandbox-top),transparent 70%)}
.is-skin-sandbox .ms-side{box-shadow:inset 0 0 120px var(--black-600),inset 0 -14px 40px var(--skin-sandbox-side)}
.is-skin-sandbox .ms-ground{background:repeating-linear-gradient(28deg,var(--skin-sandbox-side) 0 1px,transparent 1px 26px),repeating-linear-gradient(-28deg,var(--skin-sandbox-ground) 0 1px,transparent 1px 26px),radial-gradient(72% 40% at 50% 82%,var(--skin-sandbox-ground-2),transparent 72%);transform:perspective(620px) rotateX(52deg) scale(1.35);transform-origin:50% 100%;opacity:.62;-webkit-mask-image:linear-gradient(transparent,var(--black) 52%);mask-image:linear-gradient(transparent,var(--black) 52%)}
.is-skin-neon-grid .ms-top{background:radial-gradient(78% 46% at 50% 0%,var(--skin-neon-grid-top),transparent 70%)}
.is-skin-neon-grid .ms-side{box-shadow:inset 0 0 120px var(--black-660),inset 0 0 60px var(--skin-neon-grid-side)}
.is-skin-neon-grid .ms-ground{background:linear-gradient(var(--skin-neon-grid-ground) 1px,transparent 1px),linear-gradient(90deg,var(--skin-neon-grid-ground-2) 1px,transparent 1px),radial-gradient(72% 38% at 50% 84%,var(--skin-neon-grid-ground-3),transparent 72%);background-size:32px 32px,32px 32px,auto;transform:perspective(560px) rotateX(54deg) scale(1.5);transform-origin:50% 100%;opacity:.55;-webkit-mask-image:linear-gradient(transparent,var(--black) 55%);mask-image:linear-gradient(transparent,var(--black) 55%)}
`
export const MAP_SKIN_VARIANT_CSS = minifyCss(RAW_MAP_SKIN_VARIANT_CSS)

/** v8 统一聚焦压暗：map→rank / 联动高亮时压暗非命中项（filter 不改文字 opacity） */
const RAW_LINK_DIM_CSS = `/* ---------- v8 联动聚焦：统一 dim 规则 ---------- */
.rank:has(.rank-row.is-linked) .rank-row:not(.is-linked),
.metrics:has(.metric-cell.is-linked) .metric-cell:not(.is-linked),
[data-link-group]:has([data-link-key].is-linked) [data-link-key]:not(.is-linked),
.tbl:has(.tbl-row.is-linked) .tbl-row:not(.is-linked),
.list:has(.list-item.is-linked) .list-item:not(.is-linked),
.status-grid:has(.status-card.is-linked) .status-card:not(.is-linked){filter:brightness(.66) saturate(.72);transition:filter .18s ease}
.tbl-row.is-linked,.list-item.is-linked,.status-card.is-linked{background:color-mix(in srgb,var(--accent) 14%,transparent);box-shadow:inset 2px 0 0 var(--accent)}
`
export const LINK_DIM_CSS = minifyCss(RAW_LINK_DIM_CSS)

/** v8 stage 主视觉页：贴边浮层面板更通透，避免主视觉被洗白；浅色主题保持高 alpha 保证可读 */
const RAW_STAGE_PANEL_CSS = `/* ---------- v8 stage 浮层面板透明度 ---------- */
#stage[data-layout="stage"] .w:not(.bleed):not(.is-map-hero):not(.w-globe):not(.w-hero):not(.w-image){background:linear-gradient(160deg,color-mix(in srgb,var(--panel) 86%,transparent),color-mix(in srgb,var(--panel-2) 80%,transparent));-webkit-backdrop-filter:blur(calc(var(--panel-blur,12px)*.7)) saturate(1.08);backdrop-filter:blur(calc(var(--panel-blur,12px)*.7)) saturate(1.08)}
body[data-mode="light"] #stage[data-layout="stage"] .w:not(.bleed):not(.is-map-hero):not(.w-globe):not(.w-hero):not(.w-image){background:linear-gradient(160deg,color-mix(in srgb,var(--panel) 95%,transparent),color-mix(in srgb,var(--panel-2) 92%,transparent))}
`
export const STAGE_PANEL_CSS = minifyCss(RAW_STAGE_PANEL_CSS)

/** v8 2.5D 沙盘场景（scene.preset / scene.camera）：斜视底座 + 白模体块 + 发光描边 */
const RAW_SCENE_SANDBOX_CSS = `/* ---------- v8 2.5D 沙盘场景 ---------- */
.scene.is-sandbox .scene{background:radial-gradient(ellipse at 50% 63%,color-mix(in srgb,var(--accent) 15%,transparent),transparent 64%)}
.scene-sandbox{position:absolute;left:50%;top:57%;width:68%;aspect-ratio:1.9;transform:translate(-50%,-50%) perspective(860px) rotateX(var(--scene-tilt,58deg)) rotateZ(var(--scene-yaw,-6deg)) scale(var(--scene-scale,1));transform-style:preserve-3d;pointer-events:none;z-index:0}
.scene-sandbox .scene-pad{position:absolute;inset:0;border-radius:16%;background:linear-gradient(160deg,color-mix(in srgb,var(--panel) 82%,transparent),color-mix(in srgb,var(--accent) 9%,transparent));border:1px solid color-mix(in srgb,var(--accent) 36%,var(--border));box-shadow:0 28px 60px -28px var(--black-700),0 0 42px -12px color-mix(in srgb,var(--accent) 32%,transparent),inset 0 0 40px color-mix(in srgb,var(--accent) 8%,transparent);overflow:hidden}
.scene-sandbox .scene-pad::before{content:"";position:absolute;inset:0;background:linear-gradient(color-mix(in srgb,var(--accent) 20%,transparent) 1px,transparent 1px),linear-gradient(90deg,color-mix(in srgb,var(--accent) 20%,transparent) 1px,transparent 1px);background-size:32px 32px;opacity:.55;-webkit-mask-image:radial-gradient(ellipse at 50% 50%,var(--black) 32%,transparent 82%);mask-image:radial-gradient(ellipse at 50% 50%,var(--black) 32%,transparent 82%)}
.scene-sandbox .scene-outline{position:absolute;inset:-9px;border:1px solid color-mix(in srgb,var(--accent) 24%,transparent);border-radius:18%;box-shadow:0 0 26px color-mix(in srgb,var(--accent) 20%,transparent)}
.scene-sandbox .scene-block{position:absolute;background:linear-gradient(170deg,color-mix(in srgb,var(--white) 34%,var(--accent) 14%),color-mix(in srgb,var(--panel) 74%,var(--black)));clip-path:polygon(20% 0,100% 0,100% 100%,0 100%,0 20%);filter:drop-shadow(0 10px 10px var(--black-500)) drop-shadow(0 0 8px color-mix(in srgb,var(--accent) 32%,transparent));opacity:.88}
.scene-sandbox .scene-block.b1{left:16%;top:16%;width:16%;height:22%}
.scene-sandbox .scene-block.b2{left:38%;top:10%;width:11%;height:16%;opacity:.7}
.scene-sandbox .scene-block.b3{left:66%;top:20%;width:18%;height:26%}
.scene-sandbox .scene-block.b4{left:24%;top:56%;width:13%;height:20%;opacity:.72}
.scene-sandbox .scene-block.b5{left:56%;top:58%;width:15%;height:22%;opacity:.78}
.scene-sandbox .scene-block.b6{left:78%;top:52%;width:9%;height:15%;opacity:.6}
.scene.is-cam-iso{--scene-tilt:58deg;--scene-yaw:-6deg;--scene-scale:1}
.scene.is-cam-oblique{--scene-tilt:52deg;--scene-yaw:-18deg;--scene-scale:1.04}
.scene.is-cam-front{--scene-tilt:68deg;--scene-yaw:0deg;--scene-scale:.98}
.scene.is-cam-top{--scene-tilt:16deg;--scene-yaw:0deg;--scene-scale:1.05}
.scene.is-sandbox .scene-platform{top:57%;width:58%;transform:translate(-50%,-50%) rotateX(var(--scene-tilt,58deg)) scale(1.02)}
.scene.is-sandbox .scene-floor{top:58%;height:64%;opacity:.6}
.scene.is-sandbox .scene-node{background:color-mix(in srgb,var(--panel) 86%,transparent);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);box-shadow:0 14px 30px -18px var(--black-700),inset 0 1px 0 var(--white-100)}
body[data-mode="light"] .scene-sandbox .scene-pad{background:linear-gradient(160deg,var(--white-950),color-mix(in srgb,var(--accent) 8%,var(--white)));border-color:color-mix(in srgb,var(--accent) 30%,var(--ink-120))}
body[data-mode="light"] .scene-sandbox .scene-block{background:linear-gradient(170deg,var(--white),color-mix(in srgb,var(--accent) 12%,var(--scene-sandbox-light)));filter:drop-shadow(0 8px 10px var(--ink-180))}
body[data-mode="light"] .scene.is-sandbox .scene-node{background:var(--white-920)}
`
export const SCENE_SANDBOX_CSS = minifyCss(RAW_SCENE_SANDBOX_CSS)

/** v8 地球主视觉增强：边缘放射光柱 / 轨道弧线 / POI 圆环 */
const RAW_GLOBE_FX_CSS = `/* ---------- v8 地球边缘放射光柱与轨道弧线 ---------- */
.globe-beams line{filter:drop-shadow(0 0 5px color-mix(in srgb,var(--accent-2) 45%,transparent));opacity:calc(.85 * var(--fx-glow,1))}
.globe-orbit-spin{transform-origin:500px 500px;animation:globeSpin 22s linear infinite;opacity:calc(.85 * var(--fx-glow,1))}
.globe-orbit-spin.reverse{animation-direction:reverse;animation-duration:30s}
.globe-orbit-spin.slow{animation-duration:44s;opacity:calc(.6 * var(--fx-glow,1))}
.globe-ring-outer{opacity:calc(.75 * var(--fx-glow,1))}
#stage[data-fx="off"] .globe-beams,#stage[data-fx="off"] .globe-orbit-arcs,#stage[data-fx="off"] .globe-ring-outer{display:none}
`
export const GLOBE_FX_CSS = minifyCss(RAW_GLOBE_FX_CSS)

/** 视觉原子完整样式（showcase atoms.html 使用）；screen 只内联面板徽章的最小样式 */
export const ATOMS_CSS = `.atom-pill{display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border-radius:999px;font-size:12px;color:var(--text-2);border:1px solid var(--border);background:linear-gradient(135deg,color-mix(in srgb,var(--accent) 12%,transparent),transparent)}.atom-status-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--ok);box-shadow:0 0 0 3px color-mix(in srgb,var(--ok) 20%,transparent)}.atom-status-dot.is-warn{background:var(--warn);box-shadow:0 0 0 3px color-mix(in srgb,var(--warn) 20%,transparent)}.atom-status-dot.is-bad{background:var(--bad);box-shadow:0 0 0 3px color-mix(in srgb,var(--bad) 20%,transparent)}.atom-status-dot.is-muted{background:var(--muted);box-shadow:0 0 0 3px color-mix(in srgb,var(--muted) 20%,transparent)}.atom-icon-plate{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:10px;flex:none;color:var(--icon-primary);border:1px solid color-mix(in srgb,var(--icon-primary) 32%,var(--border));background:linear-gradient(145deg,color-mix(in srgb,var(--icon-primary) 16%,transparent),transparent)}.atom-icon-plate.is-duotone{background:linear-gradient(145deg,color-mix(in srgb,var(--icon-primary) 22%,transparent),color-mix(in srgb,var(--icon-secondary) 14%,transparent))}.atom-icon-plate svg{width:18px;height:18px}.atom-divider{display:flex;align-items:center;gap:10px;color:var(--muted);font-size:11px;letter-spacing:1.4px;text-transform:uppercase}.atom-divider::before,.atom-divider::after{content:"";height:1px;flex:1;background:linear-gradient(90deg,transparent,var(--border),transparent)}.atom-legend-chip{display:inline-flex;align-items:center;gap:6px;font-size:11px;color:var(--text-2)}.atom-legend-chip i{width:10px;height:10px;border-radius:3px;display:inline-block}.atom-progress-capsule{display:flex;align-items:center;gap:8px;font-size:11px;color:var(--text-2)}.atom-progress-capsule .apc-track{position:relative;flex:1;height:7px;border-radius:999px;background:color-mix(in srgb,var(--text-2) 16%,transparent);overflow:hidden}.atom-progress-capsule .apc-fill{position:absolute;inset:0 auto 0 0;width:var(--pct,60%);border-radius:999px;background:linear-gradient(90deg,var(--accent),var(--accent-2));box-shadow:0 0 10px var(--glow)}.atom-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;padding:6px 4px}.atom-cell{display:flex;flex-direction:column;gap:10px;padding:16px;border:1px solid var(--border);border-radius:10px;background:color-mix(in srgb,var(--panel) 78%,transparent)}.atom-cell h4{margin:0;font-size:11px;letter-spacing:1.4px;color:var(--muted);font-weight:500;text-transform:uppercase}`



/** 非卡片表面 + 自由画布图形层（仅当 spec 使用 surface / art 时注入） */
export const SURFACE_CSS = `
.w.surface-none{background:transparent!important;border:0!important;box-shadow:none!important;border-radius:0!important;clip-path:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
.w.surface-none>.w-corner,.w.surface-none>.w-edge,.w.surface-none>.w-sheen,.w.surface-none>.w-wing{display:none!important}
.w.surface-none .w-title{padding-left:0;color:var(--text-2);border-bottom-color:transparent;background:none}
.w.surface-none .w-body{padding:0;overflow:visible}
.w.surface-flat{background:var(--panel)!important;border:1px solid var(--border)!important;border-radius:8px!important;box-shadow:none!important;clip-path:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
.w.surface-flat>.w-corner,.w.surface-flat>.w-edge,.w.surface-flat>.w-sheen,.w.surface-flat>.w-wing{display:none!important}
.w.surface-edge{background:linear-gradient(90deg,color-mix(in srgb,var(--panel) 80%,transparent),color-mix(in srgb,var(--panel) 30%,transparent) 70%,transparent)!important;border:0!important;border-left:2px solid var(--accent)!important;border-radius:0!important;box-shadow:none!important;clip-path:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
.w.surface-edge>.w-corner,.w.surface-edge>.w-edge,.w.surface-edge>.w-sheen,.w.surface-edge>.w-wing{display:none!important}
.w.surface-edge .w-title{padding-left:12px;border-bottom-color:color-mix(in srgb,var(--accent) 22%,transparent)}
.w.surface-floating{background:color-mix(in srgb,var(--panel) 78%,transparent)!important;border:1px solid color-mix(in srgb,var(--accent) 24%,var(--border))!important;box-shadow:0 24px 52px -26px var(--black-780),inset 0 1px 0 var(--white-080)!important;clip-path:none!important;-webkit-backdrop-filter:blur(16px) saturate(1.16)!important;backdrop-filter:blur(16px) saturate(1.16)!important}
body[data-mode="light"] .w.surface-floating{background:var(--white-840)!important;box-shadow:0 18px 42px -28px var(--ink-340),inset 0 1px 0 var(--white-850)!important}
.w.w-art{background:transparent!important;border:0!important;box-shadow:none!important;border-radius:0!important;clip-path:none!important;padding:0!important;overflow:visible!important}
.w.w-art>.w-corner,.w.w-art>.w-edge,.w.w-art>.w-sheen,.w.w-art>.w-wing{display:none!important}
.w.w-art .w-title{padding-left:0;background:none;border-bottom-color:transparent}
.w.w-art .w-body{padding:0;height:100%;overflow:visible}
.art-layer{position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center}
.art-layer svg{width:100%;height:100%;display:block;overflow:visible}
.art-layer .art-fallback{font:12px/1.5 var(--font);color:var(--muted)}
.art-layer .art-dash{animation:artDash 22s linear infinite}
.art-layer .art-spin{transform-box:fill-box;transform-origin:center;animation:artSpin 40s linear infinite}
.art-layer .art-spin-rev{transform-box:fill-box;transform-origin:center;animation:artSpin 56s linear infinite reverse}
.art-layer .art-pulse{animation:artPulse 3.8s ease-in-out infinite}
@keyframes artDash{to{stroke-dashoffset:-280}}
@keyframes artSpin{to{transform:rotate(360deg)}}
@keyframes artPulse{0%,100%{opacity:.35}50%{opacity:.92}}
html.is-still .art-layer .art-dash,html.is-still .art-layer .art-spin,html.is-still .art-layer .art-spin-rev,html.is-still .art-layer .art-pulse{animation:none!important}
@media (prefers-reduced-motion:reduce){.art-layer .art-dash,.art-layer .art-spin,.art-layer .art-spin-rev,.art-layer .art-pulse{animation:none}}
`


/** 舞台氛围层（仅当 spec 使用 atmosphere 时注入） */
export const ATMOSPHERE_CSS = `
#stage[data-atmosphere="beam"]::before{content:"";position:absolute;inset:-6% -4% auto;height:78%;z-index:0;pointer-events:none;background:radial-gradient(52% 68% at 50% 0%,color-mix(in srgb,var(--accent) 20%,transparent),transparent 72%),conic-gradient(from 248deg at 50% -8%,transparent 0 9%,color-mix(in srgb,var(--accent-2) 13%,transparent) 14%,transparent 19% 31%,color-mix(in srgb,var(--accent) 10%,transparent) 36%,transparent 42% 56%,color-mix(in srgb,var(--accent-2) 9%,transparent) 62%,transparent 68%);opacity:calc(.9*var(--atmo-intensity,.85));mix-blend-mode:screen}
#stage[data-atmosphere="vignette"]::before{content:"";position:absolute;inset:0;z-index:1;pointer-events:none;background:radial-gradient(120% 95% at 50% 44%,transparent 48%,color-mix(in srgb,var(--bg) 70%,var(--black)) 100%);opacity:var(--atmo-intensity,.85)}
#stage[data-atmosphere="grid"]::before{content:"";position:absolute;left:-10%;right:-10%;bottom:-4%;height:52%;z-index:0;pointer-events:none;background:linear-gradient(color-mix(in srgb,var(--accent) 34%,transparent) 1px,transparent 1px) 0 0/44px 44px,linear-gradient(90deg,color-mix(in srgb,var(--accent) 28%,transparent) 1px,transparent 1px) 0 0/44px 44px;transform:perspective(520px) rotateX(64deg);transform-origin:50% 100%;-webkit-mask-image:linear-gradient(transparent,var(--black) 42%,var(--black) 100%);mask-image:linear-gradient(transparent,var(--black) 42%,var(--black) 100%);opacity:calc(.55*var(--atmo-intensity,.85))}
#stage[data-atmosphere="aurora"]::before{content:"";position:absolute;inset:-20%;z-index:0;pointer-events:none;background:radial-gradient(38% 34% at 18% 24%,color-mix(in srgb,var(--accent) 24%,transparent),transparent 70%),radial-gradient(42% 36% at 82% 18%,color-mix(in srgb,var(--accent-2) 22%,transparent),transparent 72%),radial-gradient(48% 40% at 62% 92%,color-mix(in srgb,var(--glow) 30%,transparent),transparent 74%);filter:blur(30px) saturate(1.15);opacity:calc(.7*var(--atmo-intensity,.85))}
#stage[data-atmosphere="editorial"]::before{content:"";position:absolute;inset:0;z-index:0;pointer-events:none;background:repeating-linear-gradient(0deg,transparent 0 47px,color-mix(in srgb,var(--border) 18%,transparent) 47px 48px),radial-gradient(80% 70% at 50% 30%,transparent 55%,color-mix(in srgb,var(--bg) 55%,var(--black)) 100%);opacity:var(--atmo-intensity,.85)}
`

/** 艺术指导主题专属规则（仅当主题为 editorial-ink / swiss-grid 时注入） */
const RAW_ART_DIRECTION_CSS = `
/* ---------- 艺术指导：editorial-ink（墨韵报刊）/ swiss-grid（瑞士网格） ---------- */
body[data-theme="editorial-ink"] .w{border-radius:2px;box-shadow:0 1px 0 var(--border),0 10px 24px -22px var(--black-600)}
body[data-theme="editorial-ink"] .w-title{font-family:var(--font-serif);font-weight:600;letter-spacing:.6px}
body[data-theme="editorial-ink"] .w-title::before{width:18px;height:2px;border-radius:0}
body[data-theme="editorial-ink"] .w-edge,body[data-theme="editorial-ink"] .w-sheen,body[data-theme="editorial-ink"] .w-corner{display:none}
body[data-theme="editorial-ink"] .w-kpi{background:linear-gradient(160deg,var(--white-960),color-mix(in srgb,var(--panel) 86%,transparent))}
body[data-theme="editorial-ink"] .title-wrap h1,body[data-theme="editorial-ink"] .title-wrap h1.is-long{font-family:var(--font-serif);letter-spacing:1px;background:none;color:var(--text);-webkit-text-fill-color:currentColor;text-shadow:none;animation:none;filter:none}
body[data-theme="editorial-ink"] #stage::before{opacity:calc(var(--fx-star-opacity) * .45)}
body[data-theme="swiss-grid"] .w{border-radius:0;border-color:var(--border);box-shadow:none;background:var(--white);-webkit-backdrop-filter:none;backdrop-filter:none}
body[data-theme="swiss-grid"] .w::before,body[data-theme="swiss-grid"] .w-edge,body[data-theme="swiss-grid"] .w-sheen,body[data-theme="swiss-grid"] .w-corner,body[data-theme="swiss-grid"] .w-wing{display:none!important}
body[data-theme="swiss-grid"] .w-title{border-bottom:2px solid var(--accent);background:none;letter-spacing:0;text-transform:uppercase}
body[data-theme="swiss-grid"] .w-index{border-radius:0;background:var(--accent);color:var(--white)}
body[data-theme="swiss-grid"] .w-kpi{border-radius:0;background:var(--white)}
body[data-theme="swiss-grid"] .kpi-value b{font-weight:800;letter-spacing:-1px}
body[data-theme="swiss-grid"] .kpi-delta{border-radius:0}
body[data-theme="swiss-grid"] .title-wrap h1,body[data-theme="swiss-grid"] .title-wrap h1.is-long{font-family:var(--font-display);font-weight:800;letter-spacing:-.5px;background:none;color:var(--text);-webkit-text-fill-color:currentColor;text-shadow:none;animation:none;filter:none}
body[data-theme="swiss-grid"] .title-wrap p{letter-spacing:2px;text-transform:uppercase}
body[data-theme="swiss-grid"] .screen-header .title-wrap{background:none;border:0}
body[data-theme="swiss-grid"] #stage::before{opacity:calc(var(--fx-star-opacity) * .35)}
body[data-theme="ink-wash"] .w{border-radius:1px;box-shadow:0 1px 0 var(--border);background:var(--panel)}
body[data-theme="ink-wash"] .w-title{font-family:var(--font-serif);letter-spacing:2px;border-bottom-color:var(--border);background:none}
body[data-theme="ink-wash"] .w-edge,body[data-theme="ink-wash"] .w-sheen,body[data-theme="ink-wash"] .w-corner{display:none}
body[data-theme="ink-wash"] .w-index{border-radius:0;background:var(--accent);color:var(--white)}
body[data-theme="ink-wash"] .title-wrap h1,body[data-theme="ink-wash"] .title-wrap h1.is-long{font-family:var(--font-serif);letter-spacing:3px;background:none;color:var(--text);-webkit-text-fill-color:currentColor;text-shadow:none;filter:none;animation:none}
body[data-theme="dark-luxury"] .w{border-color:var(--border);border-radius:3px;box-shadow:0 14px 34px -24px var(--black)}
body[data-theme="dark-luxury"] .w-title{font-family:var(--font-serif);letter-spacing:1px;background:linear-gradient(90deg,color-mix(in srgb,var(--accent) 12%,transparent),transparent 70%)}
body[data-theme="dark-luxury"] .title-wrap h1,body[data-theme="dark-luxury"] .title-wrap h1.is-long{font-family:var(--font-serif);letter-spacing:5px;background:linear-gradient(180deg,var(--white),var(--accent) 70%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:none;animation:none}
body[data-theme="dark-luxury"] .w-index{background:var(--accent);color:var(--black)}
body[data-theme="blueprint"] .w{border-radius:0;border-style:dashed;background:color-mix(in srgb,var(--panel) 90%,transparent);box-shadow:none;-webkit-backdrop-filter:none;backdrop-filter:none}
body[data-theme="blueprint"] .w::before,body[data-theme="blueprint"] .w-edge,body[data-theme="blueprint"] .w-sheen,body[data-theme="blueprint"] .w-corner,body[data-theme="blueprint"] .w-wing{display:none!important}
body[data-theme="blueprint"] .w-title{border-bottom:1px dashed var(--border);font-family:var(--font-num);letter-spacing:1px;text-transform:uppercase;background:none}
body[data-theme="blueprint"] .w-index{border-radius:0;background:transparent;border:1px solid var(--accent);color:var(--accent)}
body[data-theme="blueprint"] .title-wrap h1,body[data-theme="blueprint"] .title-wrap h1.is-long{font-family:var(--font-num);letter-spacing:2px;background:none;color:var(--text);-webkit-text-fill-color:currentColor;text-shadow:none;filter:none;animation:none}
body[data-theme="blueprint"] .title-wrap p{font-family:var(--font-num);letter-spacing:3px}

`
/** 驾驶舱外框 + 地图外环（按需注入，不进共享基础 CSS） */
const RAW_BEZEL_RING_CSS = `
.map-ring .ring-orbit{position:absolute;inset:calc((1 - var(--ring-scale,1)) * 50%)}
.map-ring.is-circle{container-type:size}
.map-ring.is-circle .ring-orbit{inset:auto;left:50%;top:50%;width:min(calc(100cqw * var(--ring-scale,1)),calc(100cqh * var(--ring-scale,1)));height:min(calc(100cqw * var(--ring-scale,1)),calc(100cqh * var(--ring-scale,1)));transform:translate(-50%,-50%)}
@supports not (width:1cqw){.map-ring.is-circle .ring-orbit{inset:calc((1 - var(--ring-scale,1)) * 50%)}}
.map-ring.is-spin .ring-ticks{animation:mapRingSpin 36s linear infinite}
@keyframes mapRingSpin{to{transform:rotate(360deg)}}
html.is-still .map-ring.is-spin .ring-ticks,#stage[data-fx="off"] .map-ring.is-spin .ring-ticks{animation:none}
@media (prefers-reduced-motion:reduce){.map-ring.is-spin .ring-ticks{animation:none}}
/* 驾驶舱外框（bezel）：切角双线包边 + 四角加厚角标 + 两侧刻度轨 + 顶中导航缺口 */
#stage[data-decor="bezel"]{background-image:linear-gradient(var(--grid) 1px,transparent 1px),linear-gradient(90deg,var(--grid) 1px,transparent 1px);background-size:48px 48px,48px 48px}
#stage[data-decor="bezel"] .stage-frame{inset:8px 10px 14px;z-index:3}
#stage[data-decor="bezel"] .stage-frame::before{content:"";position:absolute;inset:0;pointer-events:none;
  border:1px solid color-mix(in srgb,var(--accent) 34%,transparent);
  clip-path:polygon(26px 0,calc(100% - 26px) 0,100% 26px,100% calc(100% - 26px),calc(100% - 26px) 100%,26px 100%,0 calc(100% - 26px),0 26px);
  box-shadow:inset 0 0 0 3px color-mix(in srgb,var(--accent) 7%,transparent),inset 0 0 34px color-mix(in srgb,var(--accent) 9%,transparent)}
#stage[data-decor="bezel"] .stage-frame::after{content:"";position:absolute;left:50%;top:-1px;width:180px;height:5px;
  transform:translateX(-50%);pointer-events:none;clip-path:polygon(10px 0,calc(100% - 10px) 0,100% 100%,0 100%);
  background:linear-gradient(90deg,transparent,var(--accent) 18%,var(--accent) 82%,transparent);
  box-shadow:0 0 18px color-mix(in srgb,var(--accent) 55%,transparent)}
#stage[data-decor="bezel"] .stage-frame .corner{width:56px;height:56px;border-width:1.5px;border-color:var(--accent);
  opacity:calc(.8 * var(--fx-frame-opacity));filter:drop-shadow(0 0 8px color-mix(in srgb,var(--accent) 40%,transparent))}
#stage[data-decor="bezel"] .stage-frame .rail{top:84px;bottom:52px;width:5px;opacity:calc(.4 * var(--fx-frame-opacity));
  background:repeating-linear-gradient(180deg,var(--accent) 0 1px,transparent 1px 16px);
  -webkit-mask:linear-gradient(180deg,transparent,var(--black) 12%,var(--black) 88%,transparent);
  mask:linear-gradient(180deg,transparent,var(--black) 12%,var(--black) 88%,transparent)}
body[data-mode="light"] #stage[data-decor="bezel"] .stage-frame .corner{opacity:calc(.65 * var(--fx-frame-opacity))}
`
export const BEZEL_RING_CSS = minifyCss(RAW_BEZEL_RING_CSS)

export const ART_DIRECTION_CSS = minifyCss(RAW_ART_DIRECTION_CSS)

/** 主题专属画布 CSS（按实际主题按需注入；经典基础样式仍在 SCREEN_CSS） */
const RAW_THEME_CANVAS = {
  'deep-space': `
body[data-theme="deep-space"] #stage{
  background:
    radial-gradient(1000px 620px at 50% -10%, var(--theme-deep-space-canvas), transparent 62%),
    radial-gradient(900px 680px at 10% 112%, var(--theme-deep-space-canvas-2), transparent 58%),
    linear-gradient(155deg,var(--theme-deep-space-canvas-3) 0%,var(--theme-deep-space-canvas-4) 46%,var(--theme-deep-space-canvas-3) 100%)}
body[data-theme="deep-space"] #stage::before{
  background-image:
    radial-gradient(circle, var(--theme-deep-space-pattern) 0 .6px, transparent 1.4px),
    linear-gradient(var(--grid) 1px, transparent 1px),
    linear-gradient(90deg,var(--grid) 1px,transparent 1px);
  background-size:160px 160px,64px 64px,64px 64px;opacity:.7}
`,
  'gov-steady': `
body[data-theme="gov-steady"] #stage{
  background:
    radial-gradient(980px 560px at 50% -12%, var(--theme-gov-steady-canvas), transparent 64%),
    radial-gradient(900px 620px at 92% 108%, var(--theme-gov-steady-canvas-2), transparent 58%),
    linear-gradient(160deg,var(--theme-gov-steady-canvas-3) 0%,var(--theme-gov-steady-canvas-4) 52%,var(--theme-gov-steady-canvas-3) 100%)}
body[data-theme="gov-steady"] #stage::before{
  background-image:linear-gradient(var(--grid) 1px,transparent 1px),linear-gradient(90deg,var(--grid) 1px,transparent 1px);
  background-size:88px 88px,88px 88px;opacity:.48;animation:none}
body[data-theme="gov-steady"] .title-wrap h1{color:var(--theme-gov-steady-title);text-shadow:0 0 24px var(--theme-gov-steady-title-2)}
`,
  'light-business': `
body[data-theme="light-business"] .title-wrap h1{color:var(--theme-light-business-title);text-shadow:0 0 20px var(--theme-light-business-title-2)}
body[data-theme="light-business"] #stage{
  background:
    radial-gradient(900px 520px at 50% -14%, var(--theme-light-business-canvas), transparent 62%),
    linear-gradient(160deg,var(--theme-light-business-canvas-2) 0%,var(--theme-light-business-canvas-3) 48%,var(--theme-light-business-canvas-4) 100%)}
body[data-theme="light-business"] #stage::before{
  background-image:linear-gradient(var(--theme-light-business-pattern) 1px,transparent 1px),linear-gradient(90deg,var(--theme-light-business-pattern) 1px,transparent 1px);
  background-size:80px 80px,80px 80px;opacity:.55;animation:none}
body[data-theme="light-business"] #stage::after{background:none}
`,
  'industrial-energy': `
body[data-theme="industrial-energy"] #stage{
  background:
    radial-gradient(960px 620px at 50% -12%, var(--theme-industrial-energy-canvas), transparent 62%),
    linear-gradient(155deg,var(--theme-industrial-energy-canvas-2) 0%,var(--theme-industrial-energy-canvas-3) 50%,var(--theme-industrial-energy-canvas-4) 100%)}
body[data-theme="industrial-energy"] #stage::before{
  background-image:
    repeating-linear-gradient(135deg,transparent 0 34px,var(--theme-industrial-energy-pattern) 34px 36px),
    linear-gradient(var(--grid) 1px,transparent 1px),
    linear-gradient(90deg,var(--grid) 1px,transparent 1px);
  background-size:auto,72px 72px,72px 72px;opacity:.6}
`,
  'carbon-green-energy': `
body[data-theme="carbon-green-energy"] #stage{
  background:
    radial-gradient(900px 600px at 50% -10%, var(--theme-carbon-green-energy-canvas), transparent 62%),
    radial-gradient(800px 700px at 8% 110%, var(--theme-carbon-green-energy-canvas-2), transparent 58%),
    linear-gradient(155deg,var(--theme-carbon-green-energy-canvas-3) 0%,var(--theme-carbon-green-energy-canvas-4) 52%,var(--theme-carbon-green-energy-canvas-3) 100%)}
body[data-theme="carbon-green-energy"] #stage::before{
  background-image:
    repeating-radial-gradient(ellipse at 22% 76%, transparent 0 40px, var(--theme-carbon-green-energy-pattern) 41px 42px),
    linear-gradient(var(--grid) 1px,transparent 1px),
    linear-gradient(90deg,var(--grid) 1px,transparent 1px);
  background-size:auto,72px 72px,72px 72px;opacity:.55}
`,
  'red-black': `
body[data-theme="red-black"] #stage{
  background:
    radial-gradient(900px 560px at 50% -14%, var(--theme-red-black-canvas), transparent 60%),
    linear-gradient(155deg,var(--theme-red-black-canvas-2) 0%,var(--theme-red-black-canvas-3) 52%,var(--theme-red-black-canvas-4) 100%)}
body[data-theme="red-black"] #stage::before{
  background-image:
    repeating-linear-gradient(0deg,var(--theme-red-black-pattern) 0 1px,transparent 1px 5px),
    linear-gradient(var(--grid) 1px,transparent 1px),
    linear-gradient(90deg,var(--grid) 1px,transparent 1px);
  background-size:auto,80px 80px,80px 80px;opacity:.65}
body[data-theme="red-black"] #stage::after{background:radial-gradient(ellipse at 50% 50%,transparent 44%,var(--black-580) 100%)}
`,
  'violet': `
body[data-theme="violet"] #stage{
  background:
    radial-gradient(920px 560px at 18% -8%, var(--theme-violet-canvas), transparent 62%),
    radial-gradient(780px 620px at 92% 106%, var(--theme-violet-canvas-2), transparent 58%),
    linear-gradient(155deg,var(--theme-violet-canvas-3) 0%,var(--theme-violet-canvas-4) 52%,var(--theme-violet-canvas-5) 100%)}
body[data-theme="violet"] #stage::before{
  background-image:
    radial-gradient(circle at 24% 30%, var(--theme-violet-pattern), transparent 30%),
    linear-gradient(var(--grid) 1px,transparent 1px),
    linear-gradient(90deg,var(--grid) 1px,transparent 1px);
  background-size:auto,72px 72px,72px 72px;opacity:.6}
`,
}
export const THEME_CANVAS_CSS = Object.fromEntries(Object.entries(RAW_THEME_CANVAS).map(([k, v]) => [k, minifyCss(v)]))
const RAW_THEME_CANVAS_COMMON = `
body[data-theme="gov-steady"] .title-wrap h1,
body[data-theme="light-business"] .title-wrap h1{
  background:none;-webkit-text-fill-color:currentColor;filter:none;animation:none;color:var(--text)}
`
export const THEME_CANVAS_COMMON_CSS = minifyCss(RAW_THEME_CANVAS_COMMON)
