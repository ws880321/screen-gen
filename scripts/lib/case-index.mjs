/**
 * 案例总览「动画版」入口辅助。
 *
 * 不生成、也不修改任何案例目录，只做两件事：
 *   1. 扫描案例根目录，找 `index.motion.html`；
 *   2. 给已有的总览 HTML 注入一段很小的增强脚本：某张卡片的
 *      href 命中动画版时，在卡片右上角显示「动画版」入口。
 *
 * 外部总览生成脚本可以直接 import `annotateCaseIndex`，或在生成后跑：
 *   node scripts/case-index.mjs scan <caseRoot> --json
 *   node scripts/case-index.mjs annotate <overview.html> --root <caseRoot> --write
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const SKIP_DIRS = new Set(['node_modules', '.git', '.score', 'assets', 'reports', 'scores', 'screenshots'])

/** index.html → index.motion.html */
export function motionFileFor(htmlPath) {
  return /\.html?$/i.test(htmlPath)
    ? htmlPath.replace(/\.html?$/i, '.motion.html')
    : `${htmlPath}.motion.html`
}

function toPosix(value) {
  return String(value).split(path.sep).join('/')
}

function isExternal(href) {
  return !href || href.startsWith('#') || /^(?:[a-z][a-z\d+.-]*:)?\/\//i.test(href)
}

function decodeHref(href) {
  try { return decodeURIComponent(href) }
  catch { return href }
}

/**
 * 把一个总览里的 href 解析成实际文件/目录，再找对应的动画版。
 * 返回相对总览文件的 href（正斜杠）；找不到返回 null。
 */
export function resolveMotionHref(href, options = {}) {
  const overviewPath = options.overviewPath ? path.resolve(options.overviewPath) : null
  if (!overviewPath || isExternal(href)) return null
  const clean = decodeHref(String(href).split('#')[0].split('?')[0])
  if (!clean) return null
  const base = path.dirname(overviewPath)
  const target = path.isAbsolute(clean) ? clean : path.resolve(base, clean)
  let motion = null
  let stat = null
  try { stat = fs.statSync(target) }
  catch { stat = null }
  if (stat && stat.isDirectory()) {
    const candidates = [
      path.join(target, 'index.motion.html'),
      path.join(target, 'dist', 'index.motion.html'),
    ]
    motion = candidates.find(file => fs.existsSync(file)) || null
  }
  else if (/\.html?$/i.test(target)) {
    const candidate = motionFileFor(target)
    if (fs.existsSync(candidate)) motion = candidate
  }
  if (!motion) return null
  return toPosix(path.relative(base, motion)) || path.basename(motion)
}

/**
 * 扫描总览 HTML 里的 `<a href>`，返回 { 原始href: 动画版href }。
 * 同一个 href 只保留一次。
 */
export function collectMotionLinks(html, options = {}) {
  const links = {}
  const text = String(html || '')
  const re = /<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/gi
  let match
  while ((match = re.exec(text))) {
    const href = match[1] !== undefined ? match[1] : match[2]
    if (!href || Object.prototype.hasOwnProperty.call(links, href)) continue
    const motion = resolveMotionHref(href, options)
    if (motion) links[href] = motion
  }
  return links
}

const STYLE_ID = 'case-motion-css'
const DATA_ID = 'case-motion-data'
const SCRIPT_ID = 'case-motion-script'
const BLOCK_RE = /\n?<!-- case-motion:v1 -->[\s\S]*?<!-- \/case-motion:v1 -->\n?/g

const MOTION_CSS = `.has-motion{position:relative}
.case-motion-badge{position:absolute;top:10px;right:10px;z-index:3;display:inline-flex;align-items:center;gap:4px;
  padding:5px 9px;border-radius:999px;border:1px solid rgba(56,189,248,.55);background:rgba(9,20,36,.82);
  color:#e8f0ff;font:600 11px/1 "PingFang SC","Microsoft YaHei",sans-serif;letter-spacing:.5px;cursor:pointer;
  box-shadow:0 4px 14px -8px #000;backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px)}
.case-motion-badge::before{content:"▶";font-size:8px;color:#38bdf8}
.case-motion-badge:hover,.case-motion-badge:focus-visible{background:rgba(56,189,248,.24);outline:none;border-color:#38bdf8}`

const MOTION_JS = `(function(){
  var el = document.getElementById(${JSON.stringify(DATA_ID)});
  if (!el) return;
  var map = {};
  try { map = JSON.parse(el.textContent || el.innerHTML || '{}') || {}; } catch (err) { return; }
  function motionFor(href) {
    if (!href) return null;
    if (map[href]) return map[href];
    var alt = href.replace(/^\\.\\//, '');
    if (map[alt]) return map[alt];
    var withDot = './' + alt;
    return map[withDot] || null;
  }
  function openMotion(href, event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    try { window.open(href, '_blank', 'noopener'); } catch (err) { window.location.href = href; }
  }
  var anchors = document.querySelectorAll('a[href]');
  for (var i = 0; i < anchors.length; i += 1) {
    var a = anchors[i];
    var motion = motionFor(a.getAttribute('href'));
    if (!motion) continue;
    if (a.getAttribute('data-case-motion') === '1') continue;
    a.setAttribute('data-case-motion', '1');
    a.classList.add('has-motion');
    var badge = document.createElement('span');
    badge.className = 'case-motion-badge';
    badge.textContent = '动画版';
    badge.setAttribute('role', 'button');
    badge.setAttribute('tabindex', '0');
    badge.title = '打开动画版';
    (function (href) {
      badge.addEventListener('click', function (event) { openMotion(href, event); });
      badge.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') openMotion(href, event);
      });
    })(motion);
    a.appendChild(badge);
  }
})();`

/** 幂等注入；links 为空时不改动 HTML。 */
export function annotateOverview(html, links) {
  const source = String(html || '')
  const clean = source.replace(BLOCK_RE, '')
  const map = links && typeof links === 'object' ? links : {}
  const count = Object.keys(map).length
  if (!count) return { html: clean, injected: false, count: 0 }
  const block = `<!-- case-motion:v1 -->
<style id="${STYLE_ID}">${MOTION_CSS}</style>
<script id="${DATA_ID}" type="application/json">${JSON.stringify(map).replace(/</g, '\\u003c')}</script>
<script id="${SCRIPT_ID}">${MOTION_JS}</script>
<!-- /case-motion:v1 -->`
  const out = /<\/body>/i.test(clean)
    ? clean.replace(/<\/body>/i, `${block}\n</body>`)
    : `${clean}\n${block}`
  return { html: out, injected: true, count }
}

/** 读取总览 → 收集动画版 → 注入。overviewPath 决定相对路径基准。 */
export function annotateCaseIndex(html, options = {}) {
  const links = collectMotionLinks(html, options)
  return { ...annotateOverview(html, links), links }
}

/**
 * 扫描案例根目录（默认两层：case/ 与 case/dist/），返回带动画版标记的清单。
 * 只读文件系统，不写任何东西。
 */
export function scanCases(root, options = {}) {
  const base = path.resolve(root)
  const maxDepth = Number.isFinite(Number(options.maxDepth)) ? Number(options.maxDepth) : 2
  const out = []
  function walk(dir, depth) {
    if (depth > maxDepth) return
    let entries = []
    try { entries = fs.readdirSync(dir, { withFileTypes: true }) }
    catch { return }
    const html = path.join(dir, 'index.html')
    if (fs.existsSync(html)) {
      const motion = motionFileFor(html)
      out.push({
        dir: path.relative(base, dir) || '.',
        html: toPosix(path.relative(base, html)),
        motion: fs.existsSync(motion) ? toPosix(path.relative(base, motion)) : null,
        hasMotion: fs.existsSync(motion),
      })
      return
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      if (SKIP_DIRS.has(entry.name) || entry.name.startsWith('.')) continue
      walk(path.join(dir, entry.name), depth + 1)
    }
  }
  let rootEntries = []
  try { rootEntries = fs.readdirSync(base, { withFileTypes: true }) }
  catch (e) { throw new Error(`无法读取案例目录 ${base}：${e.message}`) }
  for (const entry of rootEntries) {
    if (!entry.isDirectory()) continue
    if (SKIP_DIRS.has(entry.name) || entry.name.startsWith('.')) continue
    walk(path.join(base, entry.name), 1)
  }
  out.sort((a, b) => a.html.localeCompare(b.html))
  return out
}

/* ---------------- CLI ---------------- */

function usage() {
  console.log(`案例总览「动画版」入口辅助

用法:
  node scripts/case-index.mjs scan <caseRoot> [--json] [--max-depth 2]
  node scripts/case-index.mjs annotate <overview.html> --root <caseRoot> [--write | --check] [--json]

说明:
  - scan 只读，输出每个案例是否有 index.motion.html。
  - annotate 默认把增强后的 HTML 打到 stdout；--write 原地写回，--check 仅检查是否需要更新。
  - 只根据总览里的 <a href> 匹配动画版，不修改任何案例目录。`)
}

function parseArgs(argv) {
  const opts = { maxDepth: 2, json: false, write: false, check: false, root: null, input: null, command: null }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--json') opts.json = true
    else if (arg === '--write') opts.write = true
    else if (arg === '--check') opts.check = true
    else if (arg === '--root') opts.root = argv[++i]
    else if (arg === '--max-depth') opts.maxDepth = Number(argv[++i])
    else if (arg === '-h' || arg === '--help') opts.help = true
    else if (!opts.command) opts.command = arg
    else opts.input = arg
  }
  return opts
}

function main(argv = process.argv.slice(2)) {
  const opts = parseArgs(argv)
  if (opts.help || !opts.command || !opts.input) {
    usage()
    process.exit(opts.help ? 0 : 2)
  }
  if (opts.command === 'scan') {
    const list = scanCases(opts.input, { maxDepth: opts.maxDepth })
    if (opts.json) {
      console.log(JSON.stringify({ root: path.resolve(opts.input), cases: list }, null, 2))
      return
    }
    const motionCount = list.filter(item => item.hasMotion).length
    console.log(`案例 ${list.length} 个 · 动画版 ${motionCount} 个`)
    for (const item of list) {
      console.log(`  ${item.hasMotion ? '✓' : '·'} ${item.html}${item.hasMotion ? ` → ${item.motion}` : ''}`)
    }
    return
  }
  if (opts.command === 'annotate') {
    const overviewPath = path.resolve(opts.input)
    if (!fs.existsSync(overviewPath)) {
      console.error(`找不到总览：${overviewPath}`)
      process.exit(2)
    }
    const source = fs.readFileSync(overviewPath, 'utf8')
    const result = annotateCaseIndex(source, {
      overviewPath,
      root: opts.root ? path.resolve(opts.root) : path.dirname(overviewPath),
    })
    if (opts.check) {
      const changed = result.html !== source
      if (opts.json) console.log(JSON.stringify({ changed, count: result.count, links: result.links }, null, 2))
      else console.log(changed ? `需要更新：找到 ${result.count} 个动画版入口` : '已是最新')
      process.exit(changed ? 1 : 0)
    }
    if (opts.write) {
      if (result.html !== source) fs.writeFileSync(overviewPath, result.html, 'utf8')
      if (opts.json) console.log(JSON.stringify({ written: true, count: result.count, links: result.links }, null, 2))
      else console.log(`✓ 已更新 ${overviewPath}（动画版入口 ${result.count} 个）`)
      return
    }
    process.stdout.write(result.html)
    return
  }
  usage()
  process.exit(2)
}

export function runCaseIndexCli(argv = process.argv.slice(2)) {
  return main(argv)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
