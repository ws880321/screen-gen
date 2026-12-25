/**
 * 交付统一门禁与报告（v8 Phase 1-2）：
 * 汇总校验/审计/需求覆盖/视觉探针/缩略图评价/基线回归/交付变更，输出
 * summary.json + delivery-report.html（离线单文件可读报告）。
 */

import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { compareImages, decodePng } from './png.mjs'
import { probeImage } from './probe.mjs'
import { evaluateScreen, downsampleImage, THUMB_SIZE } from './visual-eval.mjs'
import { resolveDocLayout } from './layout.mjs'

function sha256File(file) {
  try { return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') }
  catch { return null }
}

export function classifyArtifact(name) {
  const text = String(name)
  if (text === 'index.html' || /^page-.*\.html$/.test(text) || /\.html$/.test(text) && !text.includes('/')) return 'page'
  if (text === 'screen.json') return 'spec'
  if (text === 'manifest.json') return 'manifest'
  if (text === 'summary.json') return 'report'
  if (text === 'delivery-report.html') return 'report'
  if (text === 'audit.json') return 'audit'
  if (text === 'coverage.json' || text === 'report.md') return 'requirements'
  if (text === 'README.txt') return 'readme'
  if (/\.(png|jpg|jpeg|webp|gif|svg)$/i.test(text)) return 'screenshot'
  if (/\.(woff2?|ttf|otf)$/i.test(text)) return 'font'
  if (/^assets\/(media|tiles)\//.test(text)) return 'media'
  if (/^assets\/vendor\//.test(text)) return 'vendor'
  if (/^assets\//.test(text)) return 'asset'
  if (/\.json$/.test(text)) return 'data'
  if (/\.(js|css)$/.test(text)) return 'asset'
  return 'other'
}

export function enrichArtifacts(artifacts = []) {
  return artifacts.map(item => ({ ...item, role: classifyArtifact(item.path) }))
}

function defaultMasks(width, height) {
  const f = (height || 1080) / 1080
  const w = Math.round(520 * f)
  const h = Math.round(92 * f)
  return [{ x: 0, y: 0, w, h }, { x: Math.max(0, width - w), y: 0, w, h }]
}

export function compareBaselineFile(baseFile, currentFile) {
  if (!baseFile || !fs.existsSync(baseFile)) return { ok: false, error: `基线截图不存在：${baseFile || ''}` }
  if (!currentFile || !fs.existsSync(currentFile)) return { ok: false, error: '当前截图为空，无法与基线对比' }
  const baseline = decodePng(baseFile)
  const current = decodePng(currentFile)
  const diff = compareImages(baseline, current, {
    threshold: 0.002,
    pixelThreshold: 16,
    masks: defaultMasks(baseline.width, baseline.height),
  })
  return {
    ok: diff.ok,
    baseline: path.relative(process.cwd(), baseFile),
    current: path.relative(process.cwd(), currentFile),
    ratio: diff.ratio,
    diffPixels: diff.diffPixels,
    totalPixels: diff.totalPixels,
    box: diff.box,
    sizeMismatch: !!diff.sizeMismatch,
  }
}

/** 视觉基线对比：baselineDir 里取 screen.png / index.png / 第一个 png（可按文件名候选指定） */
export function compareBaseline(baselineDir, currentFile, candidates = ['screen.png', 'index.png']) {
  if (!fs.existsSync(baselineDir)) return { ok: false, error: `基线目录不存在：${baselineDir}` }
  let baseFile = null
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(baselineDir, candidate))) { baseFile = path.join(baselineDir, candidate); break }
  }
  if (!baseFile) {
    const png = fs.readdirSync(baselineDir).find(name => name.toLowerCase().endsWith('.png'))
    if (png) baseFile = path.join(baselineDir, png)
  }
  if (!baseFile) return { ok: false, error: `基线目录没有 PNG：${baselineDir}` }
  return compareBaselineFile(baseFile, currentFile)
}

/** 交付变更对比：比较前一次交付目录里的 manifest 与当前 manifest */
export function computeDeliveryDiff(prevDir, manifest) {
  const prevManifestPath = path.join(prevDir, 'manifest.json')
  if (!fs.existsSync(prevManifestPath)) return { ok: false, error: `前一次交付缺少 manifest.json：${prevDir}` }
  let prev
  try { prev = JSON.parse(fs.readFileSync(prevManifestPath, 'utf8')) }
  catch (e) { return { ok: false, error: `前一次 manifest 解析失败：${e.message}` } }
  const prevMap = new Map((prev.artifacts || []).map(item => [item.path, item]))
  const nextMap = new Map((manifest.artifacts || []).map(item => [item.path, item]))
  const added = []
  const removed = []
  const changed = []
  let unchanged = 0
  for (const [name, item] of nextMap) {
    const old = prevMap.get(name)
    if (!old) added.push({ path: name, bytes: item.bytes, role: item.role || classifyArtifact(name) })
    else if (old.sha256 !== item.sha256 || old.bytes !== item.bytes) {
      changed.push({ path: name, beforeBytes: old.bytes, afterBytes: item.bytes, beforeSha: old.sha256, afterSha: item.sha256 })
    }
    else unchanged += 1
  }
  for (const [name, item] of prevMap) {
    if (!nextMap.has(name)) removed.push({ path: name, bytes: item.bytes })
  }
  return {
    ok: true,
    previous: path.relative(process.cwd(), prevDir),
    added,
    removed,
    changed,
    unchanged,
    titleChanged: prev.title !== manifest.title,
    requirementsBefore: prev.requirements?.pass ?? null,
    requirementsAfter: manifest.requirements?.pass ?? null,
    visualSummary: { before: prev.gate?.visual?.score ?? null, after: manifest.gate?.visual?.score ?? null },
  }
}

function readFontLicenses(spec) {
  const out = []
  for (const font of Array.isArray(spec?.fonts) ? spec.fonts : []) {
    if (!font || typeof font !== 'object') continue
    out.push({ family: font.family || '', license: font.license || '', src: font.src && /^data:/.test(font.src) ? 'data-uri' : String(font.src || '') })
  }
  return out
}

/**
 * 汇总交付门禁摘要。
 */
export function buildDeliverySummary({
  outDir,
  spec,
  doc = null,
  manifest,
  validation = { errors: [], warnings: [] },
  audit = null,
  requirements = null,
  screenshot = null,
  baseline = null,
  deliveryDiff = null,
  probe = null,
  styleEval = null,
  gateOptions = {},
}) {
  const checks = []
  const push = (id, label, ok, detail = '') => checks.push({ id, label, ok: !!ok, detail })
  push('validate', '结构校验', (validation.errors || []).length === 0, (validation.errors || []).length ? `${validation.errors.length} 个错误` : '0 error')
  if (requirements) {
    const reqParts = [requirements.pass ? '全部 must 覆盖' : `阻塞 ${requirements.blocking?.length || 0} 项`]
    if (requirements.sourceCoverage) reqParts.push(`章节 ${requirements.sourceCoverage.covered}/${requirements.sourceCoverage.total}`)
    if (requirements.dataRules) reqParts.push(`数据规则 ${requirements.dataRules.passed}/${requirements.dataRules.total}`)
    push('requirements', '需求门禁', requirements.pass !== false, reqParts.join(' · '))
    if (requirements.sourceCoverage) {
      const sc = requirements.sourceCoverage
      push('requirements-source', '源 PRD 章节覆盖', sc.pass !== false, `${sc.covered}/${sc.total} 覆盖${sc.missing ? ` · 缺口 ${sc.missing}` : ''}`)
    }
    if (requirements.dataRules) {
      const dr = requirements.dataRules
      push('data-rules', '数据规则', dr.pass !== false, `${dr.passed}/${dr.total} 通过`)
    }
  }
  if (audit) {
    const missing = Array.isArray(audit.missing) ? audit.missing.length : 0
    push('audit', '数字审计', missing === 0, missing ? `${missing} 个数字未溯源` : `已核对 ${audit.checked || 0} 项`)
  }
  if (screenshot && screenshot.ok) push('screenshot', '离线截图', true, path.basename(screenshot.file))
  else if (gateOptions.gate) push('screenshot', '离线截图', false, screenshot?.error || '未生成截图')
  if (probe) {
    const p0 = probe.p0 || []
    push('probe', '视觉探针 P0', p0.length === 0, p0.length ? p0.map(item => item.code).join(', ') : '0 P0')
  }
  if (styleEval) {
    push('style', '正向视觉评价', styleEval.score >= (gateOptions.minScore ?? 70), `得分 ${styleEval.score} · 主视觉 ${styleEval.thumbnail?.centerShare ?? '—'}`)
  }
  if (baseline) push('baseline', '视觉基线回归', baseline.ok === true, baseline.ok ? `差异 ${(baseline.ratio * 100).toFixed(3)}%` : (baseline.error || `差异 ${(baseline.ratio * 100).toFixed(3)}%`))
  if (deliveryDiff?.ok) push('diff', '交付变更对比', true, `新增 ${deliveryDiff.added.length} · 修改 ${deliveryDiff.changed.length} · 删除 ${deliveryDiff.removed.length}`)
  const failed = checks.filter(item => !item.ok)
  const artifacts = enrichArtifacts(manifest.artifacts || []).map(item => ({ ...item, role: item.role || classifyArtifact(item.path) }))
  const totalBytes = artifacts.reduce((sum, item) => sum + (item.bytes || 0), 0)
  return {
    version: '1.0',
    generatedAt: new Date().toISOString(),
    gate: {
      ok: failed.length === 0,
      strict: gateOptions.gate === true,
      failed: failed.map(item => item.id),
      checks,
    },
    spec: {
      title: manifest.title,
      theme: manifest.theme,
      widgetCount: manifest.widgetCount,
      chartCount: manifest.chartCount,
      specSha256: sha256File(path.join(outDir, 'screen.json')),
      packageVersion: manifest.packageVersion,
      dslVersion: manifest.dslVersion,
      schemaSha256: manifest.schemaSha256,
    },
    data: {
      provenance: manifest.dataProvenance,
      dataStatus: spec?.dataStatus || null,
      deriveNames: Array.isArray(spec?.derive) ? Object.keys(spec.derive) : [],
      liveMode: spec?.live?.mode || null,
    },
    validation: {
      errors: validation.errors || [],
      warnings: validation.warnings || [],
      rectIssues: validation.rectIssues || [],
    },
    audit: audit ? {
      enabled: true,
      sourceCount: audit.sourceCount,
      checked: audit.checked,
      missing: Array.isArray(audit.missing) ? audit.missing.length : 0,
      derived: Array.isArray(audit.derived) ? audit.derived.length : 0,
    } : { enabled: false },
    requirements: requirements ? {
      pass: requirements.pass,
      blocking: requirements.blocking || [],
      summary: requirements.summary || null,
      ...(requirements.sourceCoverage ? {
        sourceCoverage: {
          pass: requirements.sourceCoverage.pass,
          covered: requirements.sourceCoverage.covered,
          total: requirements.sourceCoverage.total,
          outOfScope: requirements.sourceCoverage.outOfScope,
          missing: requirements.sourceCoverage.missing,
          coverageRate: requirements.sourceCoverage.coverageRate,
          missingSections: requirements.sourceCoverage.missingSections || [],
        },
      } : {}),
      ...(requirements.dataRules ? {
        dataRules: {
          pass: requirements.dataRules.pass,
          passed: requirements.dataRules.passed,
          total: requirements.dataRules.total,
          blocking: requirements.dataRules.blocking || [],
        },
      } : {}),
    } : null,
    visual: {
      screenshot: screenshot?.ok ? { file: path.basename(screenshot.file), bytes: screenshot.bytes } : null,
      probe: probe ? {
        p0: probe.p0 || [],
        detectedChecks: probe.summary?.detectedChecks || [],
        candidateCodes: probe.candidateCodes || [],
      } : null,
      styleEval: styleEval || null,
      baseline: baseline || null,
      breakpoints: gateOptions.breakpoints || null,
    },
    delivery: {
      target: gateOptions.target || 'single',
      assetMode: gateOptions.assetMode || 'inline',
      artifacts: artifacts.map(item => ({ path: item.path, role: item.role, bytes: item.bytes, sha256: item.sha256 })),
      artifactCount: artifacts.length,
      totalBytes,
      fonts: readFontLicenses(spec),
      interaction: spec?.interaction || null,
    },
    deliveryDiff: deliveryDiff || null,
    checks,
  }
}

const ROLE_LABELS = {
  page: '页面', spec: '规格', manifest: '清单', report: '报告', audit: '审计', requirements: '需求覆盖',
  readme: '说明', screenshot: '截图', font: '字体', media: '媒体', vendor: '第三方库', asset: '资源', data: '数据', other: '其他',
}

function escapeHtml(text) {
  return String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

export function renderDeliveryReportHtml(summary) {
  const checkRows = summary.checks.map(item => `<tr><td>${item.ok ? '✅' : '❌'}</td><td>${escapeHtml(item.label)}</td><td>${escapeHtml(item.detail)}</td></tr>`).join('')
  const artifactRows = summary.delivery.artifacts.map(item => `<tr><td>${escapeHtml(item.path)}</td><td>${escapeHtml(ROLE_LABELS[item.role] || item.role)}</td><td>${item.bytes}</td><td><code>${escapeHtml(String(item.sha256 || '').slice(0, 12))}</code></td></tr>`).join('')
  const issues = [
    ...summary.validation.errors.map(line => `<li class="bad">${escapeHtml(line)}</li>`),
    ...summary.validation.warnings.map(line => `<li class="warn">${escapeHtml(line)}</li>`),
    ...(summary.visual.probe?.p0 || []).map(item => `<li class="bad">${escapeHtml(item.code)} ${escapeHtml(item.reason || '')}</li>`),
  ].join('') || '<li class="ok">无阻断问题</li>'
  const metrics = summary.visual.styleEval?.thumbnail
  const screenshot = summary.visual.screenshot
    ? `<figure><img src="./${escapeHtml(summary.visual.screenshot.file)}" alt="交付截图"/><figcaption>${escapeHtml(summary.visual.screenshot.file)}</figcaption></figure>`
    : ''
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data: file:; style-src 'unsafe-inline'; connect-src 'none'"/>
<title>${escapeHtml(summary.spec.title || '交付报告')} · 交付报告</title>
<style>
  :root{color-scheme:light;--ink:#0f172a;--muted:#64748b;--line:#e2e8f0;--ok:#047857;--warn:#b45309;--bad:#b91c1c;--accent:#4f46e5}
  *{box-sizing:border-box}body{margin:0;padding:32px clamp(16px,4vw,56px) 64px;font:14px/1.6 "HarmonyOS Sans SC","PingFang SC","Microsoft YaHei",sans-serif;color:var(--ink);background:#f8fafc}
  h1{margin:0 0 4px;font-size:26px}h2{margin:32px 0 10px;font-size:17px;color:#1e293b}.sub{color:var(--muted);font-size:12.5px}
  .cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin-top:18px}
  .card{padding:14px 16px;border:1px solid var(--line);border-radius:12px;background:#fff}.card b{display:block;font-size:22px;font-family:ui-monospace,SFMono-Regular,monospace}.card span{color:var(--muted);font-size:12px}
  table{width:100%;border-collapse:collapse;background:#fff;border:1px solid var(--line);border-radius:10px;overflow:hidden;font-size:13px}
  th,td{padding:8px 10px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}th{background:#f1f5f9;font-weight:600}
  code{font-family:ui-monospace,SFMono-Regular,monospace;font-size:12px}
  figure{margin:12px 0;border:1px solid var(--line);border-radius:12px;overflow:hidden;background:#fff}figure img{display:block;width:100%;height:auto}figcaption{padding:6px 10px;color:var(--muted);font-size:12px}
  ul{margin:0;padding:12px 18px 12px 32px;background:#fff;border:1px solid var(--line);border-radius:10px}
  li{margin:3px 0}.bad{color:var(--bad)}.warn{color:var(--warn)}.ok{color:var(--ok)}
  .badge{display:inline-block;padding:2px 9px;border-radius:999px;font-size:12px;font-weight:600}
  .badge.ok{background:#dcfce7;color:var(--ok)}.badge.fail{background:#fee2e2;color:var(--bad)}
</style></head>
<body>
<h1>${escapeHtml(summary.spec.title || '交付报告')} <span class="badge ${summary.gate.ok ? 'ok' : 'fail'}">${summary.gate.ok ? '门禁通过' : '门禁未通过'}</span></h1>
<div class="sub">生成 ${escapeHtml(summary.generatedAt)} · 主题 ${escapeHtml(summary.spec.theme)} · screen-gen ${escapeHtml(summary.spec.packageVersion)} · DSL ${escapeHtml(summary.spec.dslVersion)} · 交付目标 ${escapeHtml(summary.delivery.target)}</div>
<div class="cards">
  <div class="card"><b>${summary.spec.widgetCount}</b><span>组件</span></div>
  <div class="card"><b>${summary.spec.chartCount}</b><span>图表</span></div>
  <div class="card"><b>${(summary.delivery.totalBytes / 1024).toFixed(1)} KB</b><span>${summary.delivery.artifactCount} 个交付文件</span></div>
  <div class="card"><b>${metrics ? `${summary.visual.styleEval.score}` : '—'}</b><span>正向视觉得分</span></div>
  <div class="card"><b>${metrics ? metrics.centerShare : '—'}</b><span>中心主视觉占比</span></div>
  <div class="card"><b>${escapeHtml(summary.data.provenance)}</b><span>数据来源</span></div>
</div>
${screenshot}
<h2>门禁检查</h2>
<table><thead><tr><th>状态</th><th>检查项</th><th>说明</th></tr></thead><tbody>${checkRows}</tbody></table>
<h2>问题与提示</h2>
<ul>${issues}</ul>
<h2>交付文件（${summary.delivery.artifactCount}）</h2>
<table><thead><tr><th>文件</th><th>类型</th><th>字节</th><th>sha256</th></tr></thead><tbody>${artifactRows}</tbody></table>
${summary.delivery.fonts.length ? `<h2>字体授权</h2><table><thead><tr><th>family</th><th>license</th></tr></thead><tbody>${summary.delivery.fonts.map(f => `<tr><td>${escapeHtml(f.family)}</td><td>${escapeHtml(f.license || '未声明')}</td></tr>`).join('')}</tbody></table>` : ''}
</body></html>
`
}

export function writeDeliveryReports(outDir, summary, options = {}) {
  const summaryPath = path.join(outDir, 'summary.json')
  const reportPath = path.join(outDir, 'delivery-report.html')
  fs.writeFileSync(summaryPath, `${JSON.stringify(summary, null, 2)}\n`, 'utf8')
  fs.writeFileSync(reportPath, renderDeliveryReportHtml(summary), 'utf8')
  if (options.reportFile) {
    const target = path.resolve(options.reportFile)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, `${JSON.stringify(summary, null, 2)}\n`, 'utf8')
  }
  return [summaryPath, reportPath]
}

/** 便捷函数：对截图运行探针 + 缩略图评价 */
export function evaluateVisualDelivery(screenshotFile, options = {}) {
  if (!screenshotFile || !fs.existsSync(screenshotFile)) return { probe: null, styleEval: null }
  const image = decodePng(screenshotFile)
  let layoutRects = options.layoutRects || null
  const doc = options.doc || options.spec || null
  if (!layoutRects && doc?.layout) {
    try {
      layoutRects = resolveDocLayout(doc).map(({ node, rect }) => ({
        id: node.id, type: node.type, x: rect.x, y: rect.y, w: rect.w, h: rect.h, bare: node.bare, safe: node.safeRect || null,
      }))
    }
    catch { layoutRects = null }
  }
  const probe = probeImage(image, layoutRects ? { layoutRects } : {})
  const thumb = downsampleImage(image, THUMB_SIZE.width, THUMB_SIZE.height)
  const styleEval = evaluateScreen(probe, image, thumb)
  return { probe, styleEval }
}
