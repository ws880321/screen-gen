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
}


export const ICON_NAMES = Object.keys(P)

export function iconSvg(name, className = 'ui-icon') {
  const body = P[name]
  if (!body) return ''
  return `<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`
}
