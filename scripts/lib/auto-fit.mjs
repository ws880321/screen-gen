/**
 * 布局自动拟合：在显式 row/col 布局上，依据 checkRects 的尺寸/容量/主次比诊断迭代调整权重。
 * 只改 weight，不改变组件顺序、样式与数据；返回调整前后的问题列表与变更记录。
 */
import { resolveDocLayout } from './layout.mjs'
import { checkRects } from './validate.mjs'
import { measureWidget } from './measure.mjs'

const CONTAINER_KEYS = ['children', 'overlay']

function walkLayout(node, visit, chain = []) {
  if (!node || typeof node !== 'object') return
  visit(node, chain)
  const nextChain = [...chain, node]
  if (node.type === 'stage') {
    if (node.base) walkLayout(node.base, visit, nextChain)
    for (const item of node.overlay || []) walkLayout(item, visit, nextChain)
    return
  }
  if (node.type === 'orbit') {
    if (node.center) walkLayout(node.center, visit, nextChain)
    for (const item of node.ring || []) walkLayout(item, visit, nextChain)
    return
  }
  if (node.type === 'hero-rails') {
    for (const key of ['top', 'left', 'right', 'bottom']) {
      for (const item of node[key] || []) walkLayout(item, visit, nextChain)
    }
    if (node.hero) walkLayout(node.hero, visit, nextChain)
    return
  }
  if (node.type === 'rail') {
    for (const item of node.rail || []) walkLayout(item, visit, nextChain)
  }
  for (const child of node.children || []) walkLayout(child, visit, nextChain)
}

function findChainById(layout, id) {
  let found = null
  walkLayout(layout, (node, chain) => {
    if (!found && node.id === id) found = [...chain, node]
  })
  return found
}

function parentOf(chain) {
  if (!chain || chain.length < 2) return null
  return { parent: chain[chain.length - 2], node: chain[chain.length - 1] }
}

function directParentAdjustable(chain) {
  if (!chain || chain.length < 2) return null
  const parent = chain[chain.length - 2]
  const child = chain[chain.length - 1]
  if (!parent || !['row', 'col'].includes(parent.type)) return null
  const idx = (parent.children || []).indexOf(child)
  if (idx < 0) return null
  return { parent, child, idx }
}

/** 在 chain 上找到可以调整尺寸的最近 row/col 父级 */
function adjustableAncestor(chain, prefer) {
  for (let i = chain.length - 2; i >= 0; i -= 1) {
    const parent = chain[i]
    if (!parent) continue
    if (parent.type === prefer) {
      const child = chain[i + 1]
      const idx = (parent.children || []).indexOf(child)
      if (idx >= 0) return { parent, child, idx }
    }
  }
  return null
}

function bumpWeight(parent, idx, factor) {
  const child = parent.children?.[idx]
  if (!child) return false
  const current = Number.isFinite(Number(child.weight)) ? Number(child.weight) : 1
  const next = Math.min(100000, Math.max(0.05, Math.round(current * factor * 1000) / 1000))
  if (next === current) return false
  child.weight = next
  return true
}

function issuesScore(issues, priorityById = null) {
  let score = 0
  const priorityWeight = (id) => {
    if (!priorityById || !id) return 1
    const p = priorityById.get(id)
    return Number.isFinite(p) ? 0.4 + (p / 5) * 0.6 : 1
  }
  for (const issue of issues || []) {
    const msg = String(issue?.message || '')
    const cap = msg.match(/有 (\d+) 条数据，当前尺寸最多显示 (\d+) 条/)
    if (cap) { score += Math.max(1, Number(cap[1]) - Number(cap[2])) * priorityWeight(issue.id); continue }
    const ratio = msg.match(/主次面板面积比仅 ([\d.]+)/)
    if (ratio) { score += Math.max(1, (1.5 - Number(ratio[1])) * 10); continue }
    const aspect = msg.match(/长宽比 ([\d.]+):1/)
    if (aspect) { score += Math.max(1, Math.abs(Number(aspect[1]) - 1.4) * 3) * priorityWeight(issue.id); continue }
    const min = msg.match(/实际尺寸 (\d+)×(\d+) 小于建议最小值 (\d+)×(\d+)/)
    if (min) { score += Math.max(1, (Number(min[3]) - Number(min[1])) / 60 + (Number(min[4]) - Number(min[2])) / 60) * priorityWeight(issue.id); continue }
    score += 1
  }
  return Math.round(score * 100) / 100
}

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function issueAllowed(issue, track) {
  return issue?.id && track.has(issue.id)
}

/**
 * @param {object} spec screen.json（含显式 layout；auto 布局请先展开）
 * @param {{ maxIterations?: number }} options
 */
export function autoFitSpec(spec, options = {}) {
  const maxIterations = Math.max(1, Math.min(20, Number(options.maxIterations) || 12))
  const working = clone(spec)
  const layoutIdSet = new Set()
  walkLayout(working.layout, node => { if (node?.id) layoutIdSet.add(node.id) })
  const priorityById = new Map()
  walkLayout(working.layout, node => {
    if (node?.id && Number.isInteger(node.priority)) priorityById.set(node.id, node.priority)
  })
  const before = checkRects(resolveDocLayout(working), { spec: working })
  const track = new Set(before.map(item => item.id).filter(Boolean))
  let best = clone(working)
  let bestIssues = before
  let bestScore = issuesScore(before, priorityById)
  let iterations = 0
  const changes = []
  let stale = 0

  for (let iter = 0; iter < maxIterations && bestIssues.length; iter += 1) {
    iterations += 1
    const current = clone(working)
    const resolved = resolveDocLayout(current)
    const issues = checkRects(resolved, { spec: current })
    if (!issues.length) break
    const rectById = new Map(resolved.map(({ node, rect }) => [node.id, { node, rect }]))
    let touched = false
    const touchedIds = new Set()

    for (const issue of issues) {
      if (!issue?.id || touchedIds.has(issue.id)) continue
      const message = String(issue.message || '')
      const chain = findChainById(current.layout, issue.id)
      if (!chain) continue

      // 主次面板面积比：提高主面板权重、压低同父级的次大面板
      if (message.includes('主次面板面积比')) {
        const match = message.match(/最大「([^」]+)」.*?次大「([^」]+)」/)
        const primaryId = match?.[1] || issue.id
        const secondId = match?.[2]
        const primaryChain = findChainById(current.layout, primaryId)
        const secondChain = secondId ? findChainById(current.layout, secondId) : null
        let changed = false
        if (primaryChain) {
          const anc = directParentAdjustable(primaryChain) || adjustableAncestor(primaryChain, 'col') || adjustableAncestor(primaryChain, 'row')
          if (anc) changed = bumpWeight(anc.parent, anc.idx, 1.22) || changed
        }
        if (secondChain) {
          const anc = directParentAdjustable(secondChain) || adjustableAncestor(secondChain, 'col') || adjustableAncestor(secondChain, 'row')
          if (anc) changed = bumpWeight(anc.parent, anc.idx, 0.9) || changed
        }
        if (changed) {
          touched = true
          touchedIds.add(issue.id)
          changes.push({ iteration: iterations, id: primaryId, issue: '主次面板面积比', action: '主面板权重 ×1.22，次大面板 ×0.9' })
        }
        continue
      }

      // 地图长宽比：根据所在父容器调整宽/高
      if (message.includes('地图面板') && message.includes('长宽比')) {
        const tooWide = message.includes('过扁')
        const direct = directParentAdjustable(chain)
        let changed = false
        if (direct) {
          if (direct.parent.type === 'row') {
            changed = bumpWeight(direct.parent, direct.idx, tooWide ? 0.88 : 1.18)
          }
          else changed = bumpWeight(direct.parent, direct.idx, 1.18)
        }
        else {
          const ancRow = adjustableAncestor(chain, 'row')
          const ancCol = adjustableAncestor(chain, 'col')
          if (tooWide && ancRow) changed = bumpWeight(ancRow.parent, ancRow.idx, 0.88)
          else if (!tooWide && ancRow) changed = bumpWeight(ancRow.parent, ancRow.idx, 1.18)
          else if (ancCol) changed = bumpWeight(ancCol.parent, ancCol.idx, 1.18)
        }
        if (changed) {
          touched = true
          touchedIds.add(issue.id)
          changes.push({ iteration: iterations, id: issue.id, issue: tooWide ? '地图过扁' : '地图过窄', action: tooWide ? '降低宽度或提高高度权重' : '提高宽度/高度权重' })
        }
        continue
      }

      // 尺寸/容量不足：优先增高（col），其次加宽（row）
      const needHeight = /最多显示|小于建议最小值|过小/.test(message)
      const direct = directParentAdjustable(chain)
      const ancCol = adjustableAncestor(chain, 'col')
      const ancRow = adjustableAncestor(chain, 'row')
      // 内容测量：按组件固有尺寸与当前 rect 的差距一步拟合，而不是固定倍率慢慢逼近
      const rectInfo = rectById.get(issue.id)
      const measured = rectInfo ? measureWidget(rectInfo.node) : null
      // priority 1–9（默认 5）：高优先级组件在同等缺口下拿到更大权重倍率，低优先级让位
      const priority = Number.isInteger(rectInfo?.node?.priority) ? rectInfo.node.priority : 5
      const priorityScale = 1 + (priority - 5) * 0.04
      const heightFactor = rectInfo && measured
        ? Math.max(1.05, Math.min(2.4, (measured.preferred.h / Math.max(1, rectInfo.rect.h)) * priorityScale))
        : Math.max(1.05, Math.min(2.4, 1.22 * priorityScale))
      const widthFactor = rectInfo && measured
        ? Math.max(1.05, Math.min(2.2, (measured.preferred.w / Math.max(1, rectInfo.rect.w)) * priorityScale))
        : Math.max(1.05, Math.min(2.2, 1.18 * priorityScale))
      let changed = false
      if (direct?.parent.type === 'col') {
        changed = bumpWeight(direct.parent, direct.idx, heightFactor)
      }
      else if (needHeight && ancCol) {
        changed = bumpWeight(ancCol.parent, ancCol.idx, heightFactor)
      }
      else if (direct?.parent.type === 'row') {
        changed = bumpWeight(direct.parent, direct.idx, widthFactor)
      }
      else if (ancRow) {
        changed = bumpWeight(ancRow.parent, ancRow.idx, widthFactor)
      }
      else if (ancCol) {
        changed = bumpWeight(ancCol.parent, ancCol.idx, heightFactor)
      }
      if (changed) {
        touched = true
        touchedIds.add(issue.id)
        changes.push({
          iteration: iterations,
          id: issue.id,
          issue: '尺寸/容量不足',
          action: needHeight
            ? `提高所在行/列高度权重（内容建议高度 ≥ ${measured?.preferred.h ?? '—'}px，当前 ${Math.round(rectInfo?.rect.h ?? 0)}px）`
            : `提高所在容器权重（内容建议宽度 ≥ ${measured?.preferred.w ?? '—'}px，当前 ${Math.round(rectInfo?.rect.w ?? 0)}px）`,
        })
      }
    }

    if (!touched) break
    working.layout = current.layout
    const nextResolved = resolveDocLayout(working)
    const nextIssues = checkRects(nextResolved, { spec: working })
    const nextScore = issuesScore(nextIssues, priorityById)
    const improved = nextScore < bestScore - 0.001 || (Math.abs(nextScore - bestScore) <= 0.001 && nextIssues.length < bestIssues.length)
    if (improved) {
      best = clone(working)
      bestIssues = nextIssues
      bestScore = nextScore
    }
    if (!nextIssues.length) break
    // 允许连续几次持平尝试（例如容量阈值需要多轮增高），连续无改善再停止
    stale = improved ? 0 : stale + 1
    if (stale >= 3) break
  }

  const changes_ = changes.slice()
  return {
    spec: best,
    before,
    after: bestIssues,
    changed: changes_.length,
    iterations,
    changes: changes_,
  }
}
