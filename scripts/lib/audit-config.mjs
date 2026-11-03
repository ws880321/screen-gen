/**
 * 审计配置：CLI 参数优先于 spec.audit。
 *
 * spec 里可以写：
 *   "audit": {
 *     "source": "data/source.md",
 *     "allow": [123, 45.6],
 *     "allowFile": "audit-allow.txt"
 *   }
 * 路径都相对 screen.json 所在目录。
 */

import fs from 'node:fs'
import path from 'node:path'

function parseAllowList(text) {
  const numbers = []
  for (const part of String(text).split(/[\s,，]+/)) {
    if (!part) continue
    const number = Number(part)
    if (Number.isFinite(number)) numbers.push(number)
  }
  return numbers
}

/**
 * @param {object} spec
 * @param {string} specPath
 * @param {{sourceFile?:string, allow?:number[]}} [options]
 * @returns {{sourcePath:string|null, sourceText:string|null, allow:number[]}}
 */
export function loadAuditConfig(spec, specPath, options = {}) {
  const dir = path.dirname(path.resolve(specPath))
  const config = spec?.audit && typeof spec.audit === 'object' ? spec.audit : {}

  const sourcePath = options.sourceFile
    ? path.resolve(options.sourceFile)
    : (typeof config.source === 'string' ? path.resolve(dir, config.source) : null)

  let sourceText = null
  if (sourcePath) {
    try {
      sourceText = fs.readFileSync(sourcePath, 'utf8')
    }
    catch (e) {
      throw new Error(`原始数据读取失败（${sourcePath}）：${e.message}`)
    }
  }

  const allow = [...(options.allow || []).map(Number).filter(Number.isFinite)]
  if (Array.isArray(config.allow)) {
    allow.push(...config.allow.map(Number).filter(Number.isFinite))
  }
  if (typeof config.allowFile === 'string') {
    const allowPath = path.resolve(dir, config.allowFile)
    try {
      allow.push(...parseAllowList(fs.readFileSync(allowPath, 'utf8')))
    }
    catch (e) {
      throw new Error(`审计白名单读取失败（${allowPath}）：${e.message}`)
    }
  }

  return { sourcePath, sourceText, allow }
}
