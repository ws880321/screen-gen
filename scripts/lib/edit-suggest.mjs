/**
 * 根据校验错误生成可执行的修改建议（v8 Phase 2）。
 */

import { flattenWidgets } from './layout.mjs'

function quoteArg(value) {
  const text = String(value)
  return /[\s"'{}[\]]/.test(text) ? `'${text.replace(/'/g, "'\\''")}'` : text
}

function allowedFrom(message, marker) {
  const idx = message.indexOf(marker)
  if (idx < 0) return []
  const tail = message.slice(idx + marker.length).split('，当前')[0]
  return tail.split('/').map(item => item.trim()).filter(item => item && !item.startsWith('当前'))
}

/** @returns {{code:string,message:string,command:string,reason:string}[]} */
export function suggestFromValidation(errors = [], spec = null, options = {}) {
  const file = options.file || 'screen.json'
  const suggestions = []
  const seen = new Set()
  const push = (code, message, command, reason) => {
    const key = `${code}|${command}`
    if (seen.has(key)) return
    seen.add(key)
    suggestions.push({ code, message, command, reason })
  }
  const widgets = spec ? flattenWidgets(spec.layout).concat(Array.isArray(spec.widgets) ? spec.widgets : []) : []
  for (const raw of errors) {
    const message = String(raw)
    let m = message.match(/未知顶层字段 "([^"]+)"/)
    if (m) {
      push('DSL001', message, `node bin/screen-gen.mjs edit ${quoteArg(file)} --unset ${quoteArg(m[1])}`, `移除不存在/不支持的顶层字段 ${m[1]}`)
      continue
    }
    m = message.match(/未知字段 "([^"]+)"(?:.*是否想写 "([^"]+)")?/)
    if (m) {
      const target = message.match(/^([\w-]+):/) ? `${m[0]}` : ''
      const widgetMatch = message.match(/^DSL002: ([^:]+): 未知字段 "([^"]+)"(?:.*是否想写 "([^"]+)")?/)
      if (widgetMatch) {
        const id = widgetMatch[1]
        const wrong = widgetMatch[2]
        const right = widgetMatch[3]
        if (right) push('DSL002', message, `node bin/screen-gen.mjs edit ${quoteArg(file)} --unset widgets.${quoteArg(id)}.${quoteArg(wrong)} --set widgets.${quoteArg(id)}.${quoteArg(right)}=<值>`, `字段名疑似笔误：${wrong} → ${right}`)
        else push('DSL002', message, `node bin/screen-gen.mjs edit ${quoteArg(file)} --unset widgets.${quoteArg(id)}.${quoteArg(wrong)}`, `删除未知字段 widgets.${id}.${wrong}`)
        continue
      }
      if (m[2]) push('DSL002', message, `node bin/screen-gen.mjs edit ${quoteArg(file)} --set ${quoteArg(m[1])}=${quoteArg(m[2])}`, `字段名疑似笔误：${m[1]} → ${m[2]}`)
      continue
    }
    m = message.match(/header\.style 只能是 auto \/ ([^，]+)，当前 "([^"]+)"/)
    if (m) {
      const optionsList = m[1].split('/').map(s => s.trim())
      const pick = optionsList.includes('wing') ? 'wing' : optionsList[0]
      push('HEADER_STYLE', message, `node bin/screen-gen.mjs edit ${quoteArg(file)} --op restyle --header-style ${pick}`, `改为合法头部风格（可选：${optionsList.join(' / ')}）`)
      continue
    }
    m = message.match(/theme\.surface 只能是 ([^，]+)，当前/)
    if (m) {
      push('THEME_SURFACE', message, `node bin/screen-gen.mjs edit ${quoteArg(file)} --op restyle --surface solid`, `surface 可选：${m[1]}；先改为 solid`)
      continue
    }
    m = message.match(/未知主题 "([^"]+)"，可选：([^\n]+)/)
    if (m) {
      const pick = m[2].split(',')[0].trim()
      push('THEME', message, `node bin/screen-gen.mjs edit ${quoteArg(file)} --op restyle --theme ${pick}`, `改用合法主题 ${pick}`)
      continue
    }
    m = message.match(/stylePack 未知："([^"]+)"，可选：([^\n，]+)/)
    if (m) {
      const pick = m[2].split(',')[0].trim()
      push('STYLE_PACK', message, `node bin/screen-gen.mjs edit ${quoteArg(file)} --op restyle --stylePack ${pick}`, `改用合法风格包 ${pick}`)
      continue
    }
    m = message.match(/scene 未知："([^"]+)"，可选：([^\n，]+)/)
    if (m) {
      const pick = m[2].split(',')[0].trim()
      push('SCENE_PACK', message, `node bin/screen-gen.mjs edit ${quoteArg(file)} --op relayout --scene ${pick}`, `改用合法场景包 ${pick}`)
      continue
    }
    m = message.match(/brandKit\.font 只能是 ([^或，]+).*当前/)
    if (m) {
      const pick = m[1].split('/')[0].trim()
      push('BRAND_FONT', message, `node bin/screen-gen.mjs edit ${quoteArg(file)} --op brand --font ${pick}`, `字体预设可选：${m[1].trim()}；先改为 ${pick}`)
      continue
    }
    m = message.match(/fonts\[(\d+)\]\.src 只支持/)
    if (m) {
      push('FONTS_SRC', message, `node bin/screen-gen.mjs edit ${quoteArg(file)} --set fonts[${m[1]}].src=<本地woff2路径或data URI>`, '把 fonts[].src 换成离线本地路径或 data URI')
      continue
    }
    m = message.match(/fonts\[(\d+)\].*?license/)
    if (m) {
      push('FONTS_LICENSE', message, `node bin/screen-gen.mjs edit ${quoteArg(file)} --set fonts[${m[1]}].license=OFL-1.1`, '补充字体授权标识（如 OFL-1.1）')
      continue
    }
    m = message.match(/(?:缺少 title|title 必须)/)
    if (m) {
      push('TITLE', message, `node bin/screen-gen.mjs edit ${quoteArg(file)} --op set-copy --title "新标题"`, '补充大屏标题')
      continue
    }
    m = message.match(/^([\w-]+): (?:未知组件类型|type 只能|组件类型) "([^"]+)"/)
    if (m) {
      push('WIDGET', message, `node bin/screen-gen.mjs edit ${quoteArg(file)} --op remove-widget --id ${m[1]}`, `删除或替换为合法组件（当前类型 ${m[2]}）`)
      continue
    }
    m = message.match(/^([\w-]+):.*(?:path|路径|bind).*不存在/)
    if (m) {
      push('BIND', message, `node bin/screen-gen.mjs edit ${quoteArg(file)} --op rebind --widget ${m[1]} --bind '<正确路径>'`, '检查该组件 bind 路径与 datasets 名称')
      continue
    }
    m = message.match(/^([\w-]+):.*(?:未知状态轴|未在 state\.axes 中声明)/)
    if (m) {
      push('STATE_AXIS', message, `node bin/screen-gen.mjs edit ${quoteArg(file)} --op relayout --layout auto`, '检查 state.axes 声明；或重排为自动布局')
      continue
    }
    m = message.match(/^([\w-]+): 主题 .*对比度/)
    if (m) {
      push('CONTRAST', message, `node bin/screen-gen.mjs edit ${quoteArg(file)} --op restyle --theme deep-space`, '换用已通过对比度校验的主题，或调亮/调暗对应颜色')
      continue
    }
    // 其他：如果是某组件报错，给出移除该组件的通用兜底
    m = message.match(/^([\w-]+): /)
    if (m && widgets.some(widget => widget && widget.id === m[1])) {
      push('GENERIC', message, `node bin/screen-gen.mjs edit ${quoteArg(file)} --op remove-widget --id ${m[1]}`, `如无法定位问题，可先移除组件 ${m[1]} 再逐步加回`)
    }
  }
  return suggestions
}
