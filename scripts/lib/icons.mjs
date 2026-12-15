/**
 * 内置线性图标（24×24，stroke=currentColor）。
 * 只用于 tab / 面板标题 / 指标图标，不引入外部图标库。
 */

const P = {
  home: '<path d="M4 11 12 4l8 7"/><path d="M6 10v9h12v-9"/>',
  chart: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>',
  alert: '<path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 9v5"/><circle cx="12" cy="17" r=".8" fill="currentColor" stroke="none"/>',
  cube: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="m4 7.5 8 4.5 8-4.5"/><path d="M12 12v9"/>',
  leaf: '<path d="M20 4C11 4 5 9 5 16c0 2 1 3 2 4 7 0 13-6 13-16Z"/><path d="M4 21c3-5 7-9 13-13"/>',
  factory: '<path d="M3 21V10l6 3v-3l6 3V7h6v14H3Z"/><path d="M7 17h2M12 17h2M17 17h2"/>',
  shield: '<path d="M12 3 4 6v6c0 5 4 8 8 9 4-1 8-4 8-9V6l-8-3Z"/><path d="m9 12 2 2 4-4"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3 3-5 6-5s6 2 6 5"/><path d="M17 6a3 3 0 0 1 0 6"/><path d="M18 15c2 .5 3 2 3 5"/>',
  box: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="m8 5.5 8 4.5"/><path d="M4 7.5 12 12l8-4.5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Z"/><path d="M9 3v15M15 6v15"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c3 3 3 15 0 18-3-3-3-15 0-18Z"/>',
  data: '<ellipse cx="12" cy="5" rx="7" ry="3"/><path d="M5 5v7c0 1.7 3.1 3 7 3s7-1.3 7-3V5"/><path d="M5 12v7c0 1.7 3.1 3 7 3s7-1.3 7-3v-7"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/>',
  paw: '<circle cx="7" cy="7" r="1.6"/><circle cx="12" cy="5.5" r="1.6"/><circle cx="17" cy="7" r="1.6"/><path d="M12 11c3 0 5 2 5 4.5S15 20 12 20s-5-2-5-4.5S9 11 12 11Z"/>',
  knife: '<path d="M4 20 18 6l2 2L6 22l-2-2Z"/><path d="M13 11l4 4"/>',
  truck: '<path d="M3 7h11v10H3z"/><path d="M14 10h4l3 3v4h-7"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
  finance: '<circle cx="12" cy="12" r="9"/><path d="M8 8l4 5 4-5"/><path d="M12 13v6M9 16h6"/>',
  park: '<path d="M4 21V9h6v12M14 21V5h6v16"/><path d="M7 12h1M7 16h1M17 8h1M17 12h1M17 16h1"/>',
  travel: '<path d="m3 18 6-10 4 6 3-4 5 8H3Z"/><circle cx="17" cy="6" r="2"/>',
  building: '<path d="M5 21V5h9v16M14 10h5v11"/><path d="M8 9h3M8 13h3M8 17h3M17 14h1M17 18h1"/>',
  tag: '<path d="M3 12 12 3h9v9l-9 9-9-9Z"/><circle cx="17" cy="7" r="1.4"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',

  // 领域图标：水务 / 交通 / 安全 / 能源
  drop: '<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11Z"/>',
  wave: '<path d="M3 8c3-4 6 4 9 0s6 4 9 0"/><path d="M3 15c3-4 6 4 9 0s6 4 9 0"/>',
  pipe: '<path d="M4 8h7v8H4zM13 10h7v4h-7"/><path d="M7 8V5M17 14v3"/>',
  reservoir: '<path d="M3 18c3-6 6-9 9-9s6 3 9 9"/><path d="M3 21h18"/><path d="M12 9V4"/>',
  pump: '<circle cx="12" cy="12" r="6"/><path d="M12 6v6l4 2M4 20h16"/>',
  valve: '<circle cx="12" cy="12" r="4"/><path d="M4 12h4M16 12h4M12 4v4M12 16v4"/>',
  leak: '<path d="M12 3c3 4 5 7 5 10a5 5 0 0 1-10 0c0-3 2-6 5-10Z"/><path d="M9 16h6"/>',
  quality: '<path d="M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6l-7-3Z"/><path d="m9 12 2 2 4-5"/>',
  road: '<path d="M8 21 5 3M16 21l3-18"/><path d="M12 4v3M12 11v3M12 18v3"/>',
  tunnel: '<path d="M4 21V11a8 8 0 0 1 16 0v10"/><path d="M8 21v-9a4 4 0 0 1 8 0v9"/><path d="M2 21h20"/>',
  signal: '<rect x="8" y="3" width="8" height="18" rx="3"/><circle cx="12" cy="8" r="1.4"/><circle cx="12" cy="13" r="1.4"/><circle cx="12" cy="18" r="1.4"/>',
  ship: '<path d="M4 16h16l-2 5H6l-2-5Z"/><path d="M7 16V8h10v8M12 8V4"/>',
  plane: '<path d="m3 13 8-2 3-7 2 1-1 6 5 2v2l-5-1-2 6-2-1 1-5-7 2-2-3Z"/>',
  parking: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 17V7h4a3 3 0 0 1 0 6H9"/>',
  toll: '<path d="M3 20h18M5 20V9l7-5 7 5v11"/><path d="M9 20v-6h6v6M9 10h6"/>',
  camera: '<rect x="3" y="7" width="13" height="10" rx="2"/><path d="m16 10 5-3v10l-5-3"/><circle cx="9" cy="12" r="2"/>',
  fire: '<path d="M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-2 1-4 2-6 1 2 2 3 4 4 0-3 0-6 0-9Z"/>',
  access: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M9 5V3h6v2M8 12h2M14 12h2"/><path d="M10 15h4"/>',
  patrol: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/><path d="m5 5 2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  cyber: '<rect x="4" y="5" width="16" height="12" rx="2"/><path d="M8 21h8M12 17v4"/><path d="M9 9h6M9 12h4"/>',
  solar: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1"/>',
  wind: '<path d="M3 8h11a3 3 0 1 0-3-3"/><path d="M3 12h15a3 3 0 1 1-3 3"/><path d="M3 16h8a2 2 0 1 1-2 2"/>',
  battery: '<rect x="3" y="8" width="16" height="9" rx="2"/><path d="M21 11v3"/><path d="M7 11v3M11 11v3"/>',
  plug: '<path d="M9 3v5M15 3v5M7 8h10v3a5 5 0 0 1-10 0V8Z"/><path d="M12 16v5"/>',
  oil: '<path d="M4 21V10l8-4 8 4v11"/><path d="M8 21v-6h8v6"/><path d="M12 6V3"/>',
  gas: '<path d="M4 21V8l8-4 8 4v13"/><circle cx="12" cy="14" r="3"/><path d="M12 6v3"/>',
  meter: '<circle cx="12" cy="12" r="8"/><path d="M12 12l4-3"/><path d="M6 19h12"/>',
  // 通用/设备/状态/天气/医疗图标
  server: '<rect x="3" y="4" width="18" height="6" rx="1.5"/><rect x="3" y="14" width="18" height="6" rx="1.5"/><path d="M7 7h.1M7 17h.1"/>',
  database: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  cpu: '<rect x="7" y="7" width="10" height="10" rx="1.5"/><rect x="10" y="10" width="4" height="4"/><path d="M10 2v3M14 2v3M10 19v3M14 19v3M2 10h3M2 14h3M19 10h3M19 14h3"/>',
  network: '<circle cx="12" cy="5" r="2.4"/><circle cx="5" cy="19" r="2.4"/><circle cx="19" cy="19" r="2.4"/><path d="m10.8 7.2-4 9.6M13.2 7.2l4 9.6M7.4 19h9.2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  gauge: '<path d="M4 17a8 8 0 1 1 16 0"/><path d="m12 17 4.5-5"/><circle cx="12" cy="17" r="1.2"/>',
  router: '<rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 16h.1M10 16h.1"/><path d="M12 13V8M8.5 9.5 12 6l3.5 3.5"/>',
  terminal: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3M13 15h4"/>',
  sensor: '<circle cx="12" cy="12" r="2.5"/><path d="M7.5 7.5a6.4 6.4 0 0 0 0 9M16.5 7.5a6.4 6.4 0 0 1 0 9M4.5 4.5a10.6 10.6 0 0 0 0 15M19.5 4.5a10.6 10.6 0 0 1 0 15"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.6 2.6L16 9"/>',
  close: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.1"/>',
  warn: '<path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 9v5M12 17h.1"/>',
  bell: '<path d="M6 16V10a6 6 0 0 1 12 0v6l2 2H4l2-2Z"/><path d="M10 20h4"/>',
  lock: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1"/>',
  cloud: '<path d="M7 18h10a4 4 0 0 0 .5-7.97A5.5 5.5 0 0 0 6.7 9.2 4.4 4.4 0 0 0 7 18Z"/>',
  rain: '<path d="M7 15h10a4 4 0 0 0 .5-7.97A5.5 5.5 0 0 0 6.7 6.2 4.4 4.4 0 0 0 7 15Z"/><path d="M9 18l-1 3M13 18l-1 3M17 18l-1 3"/>',
  snow: '<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/><path d="m9 5 3 2 3-2M9 19l3-2 3 2"/>',
  fog: '<path d="M4 8h16M6 12h12M4 16h16M8 20h8"/>',
  thunder: '<path d="M7 15h10a4 4 0 0 0 .5-7.97A5.5 5.5 0 0 0 6.7 6.2 4.4 4.4 0 0 0 7 15Z"/><path d="m13 14-3 5h3l-1 3 3-5h-3l1-3Z"/>',
  hospital: '<rect x="4" y="4" width="16" height="17" rx="2"/><path d="M12 8v7M8.5 11.5h7M9 21v-3h6v3"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/>',
  pill: '<rect x="3" y="9" width="18" height="6" rx="3" transform="rotate(-35 12 12)"/><path d="m9 15 6-6"/>',
  ambulance: '<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7"/><path d="M12 10v4M10 12h4"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
  flask: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3"/><path d="M8 15h8"/>',
  lamp: '<path d="M9 18h6M10 21h4"/><path d="M8 14a6 6 0 1 1 8 0c-.8.8-1 1.6-1 2H9c0-.4-.2-1.2-1-2Z"/>',
}


export const ICON_NAMES = Object.keys(P)
export const ICON_BODIES = P
export const ICON_PACKS = {
  water: ['drop', 'wave', 'pipe', 'reservoir', 'pump', 'valve', 'leak', 'quality'],
  transport: ['road', 'tunnel', 'signal', 'ship', 'plane', 'parking', 'toll', 'truck'],
  energy: ['bolt', 'solar', 'wind', 'battery', 'plug', 'oil', 'gas', 'meter'],
  security: ['shield', 'camera', 'fire', 'access', 'patrol', 'cyber', 'alert', 'bell'],
  gov: ['building', 'users', 'finance', 'home', 'info', 'lock', 'check', 'tag'],
  park: ['park', 'factory', 'box', 'truck', 'lamp', 'sensor', 'router', 'gear'],
  medical: ['hospital', 'heart', 'pill', 'ambulance', 'flask', 'users', 'clock', 'target'],
  weather: ['sun', 'cloud', 'rain', 'snow', 'fog', 'thunder', 'wind', 'bolt'],
}

export function isKnownIcon(name) {
  return Object.prototype.hasOwnProperty.call(P, name)
}

/** 线性 / 双色图标；双色用低透明度底片叠加，不引入第二套路径资源 */
export function iconSvg(name, className = 'ui-icon', options = {}) {
  const body = P[name]
  if (!body) return ''
  const duotone = options && (options.duotone === true || options.variant === 'duotone')
  const cls = duotone ? `${className} is-duotone` : className
  const underlay = duotone ? '<circle cx="12" cy="12" r="10" fill="currentColor" opacity=".13" stroke="none"/>' : ''
  const width = options?.strokeWidth || (duotone ? 1.5 : 1.7)
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${underlay}${body}</svg>`
}

/** 图标底座：统一承载线性 / 双色图标，供视觉原子与面板复用 */
export function iconPlateHtml(name, options = {}) {
  if (!isKnownIcon(name)) return ''
  const variant = options.variant === 'duotone' ? 'duotone' : 'linear'
  const tone = ['accent', 'ok', 'warn', 'bad'].includes(options.tone) ? ` is-${options.tone}` : ''
  const cls = `atom-icon-plate${variant === 'duotone' ? ' is-duotone' : ''}${tone}`
  return `<span class="${cls}" aria-hidden="true">${iconSvg(name, 'atom-icon', { variant })}</span>`
}
