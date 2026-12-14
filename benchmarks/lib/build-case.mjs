#!/usr/bin/env node
/**
 * 通用案例 → screen-gen 产物：读取「需求库/<案例>/数据/*.json」的指标表，
 * 生成 data.json + screen.json。只写 DSL，不生成 HTML。
 *
 * 用法：node benchmarks/lib/build-case.mjs <案例目录> <项目目录> [标题]
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildFamily, FAMILIES } from './layouts.mjs'

const THEMES = ['deep-space', 'gov-steady', 'red-black', 'violet']

function pickFile(dir, re) {
  const files = fs.readdirSync(dir).filter(name => re.test(name))
  if (!files.length) throw new Error(`没有匹配 ${re} 的文件：${dir}`)
  return path.join(dir, files[0])
}

function readCase(caseDir) {
  const dataDir = path.join(caseDir, '数据')
  const reqDir = path.join(caseDir, '需求')
  const dataFile = pickFile(dataDir, /\.json$/i)
  const reqFile = pickFile(reqDir, /\.md$/i)
  return {
    raw: JSON.parse(fs.readFileSync(dataFile, 'utf8')),
    requirement: fs.readFileSync(reqFile, 'utf8'),
    dataFile,
    reqFile,
  }
}

function findKeys(columns) {
  const find = (re) => columns.find(key => re.test(String(key)))
  return {
    date: find(/日期|date/i),
    area: find(/区域|area/i),
    indicator: find(/指标|indicator/i),
    value: find(/数值|value/i),
    unit: find(/单位|unit/i),
  }
}

function domainFor(name, unit) {
  if (unit === '%') return [0, 150]
  if (/km\/h/i.test(unit)) return [0, 120]
  if (/分钟/.test(unit)) return [0, 1440]
  if (/次\/日/.test(unit)) return [0, 40]
  if (/天/.test(unit)) return [0, 365]
  if (/小时/.test(unit)) return [0, 1000]
  if (/指数|无量纲/.test(unit) || /指数/.test(name)) return [0, 10]
  if (/笔均|户均|人均/.test(name)) return [0, 1000]
  return null
}

function normalize(value, domain) {
  if (domain === null || !Number.isFinite(value)) return value
  let v = value
  let guard = 0
  while (Math.abs(v) > domain[1] && Math.abs(v) >= 10 && guard < 6) {
    v /= 10
    guard += 1
  }
  return Math.round(v * 10) / 10
}

const RATE_RE = /平均|日均|户均|笔均|人均|单对象|单位|率|占比|指数|速度|时长|天数|小时|周转/
const BAD_HIGH_RE = /拥堵|事故|时长|延迟|故障|占比|指数|超时/
const GOOD_HIGH_RE = /准点|自给|完成|达标|覆盖|在线/

function shortLabel(name) {
  return String(name)
    .replace(/门诊接诊量/g, '接诊')
    .replace(/住院收治量/g, '收治')
    .replace(/门诊住院转化率/g, '转化率')
    .replace(/疫苗接种剂次/g, '疫苗')
    .replace(/健康档案新建档人数/g, '建档')
    .replace(/平均住院日/g, '住院日')
    .replace(/日均放款笔数/g, '日均笔数')
    .replace(/笔均放款金额/g, '笔均金额')
    .replace(/户均贷款余额/g, '户均余额')
    .replace(/活跃客户占比/g, '活跃占比')
    .replace(/不良贷款率/g, '不良率')
    .replace(/贷款余额/g, '余额')
    .replace(/发电设备利用小时/g, '利用小时')
    .replace(/保供库存可用天数/g, '库存天数')
    .replace(/电力自给率/g, '自给率')
    .replace(/最大用电负荷/g, '最大负荷')
    .replace(/城镇调查失业率/g, '失业率')
    .replace(/重点企业用工缺口人数/g, '用工缺口')
    .replace(/重点企业用工监测覆盖率/g, '监测覆盖')
    .replace(/失业人员再就业率/g, '再就业率')
    .replace(/就业补助资金支出进度/g, '补助进度')
    .replace(/高校毕业生就业去向落实率/g, '去向落实')
    .replace(/^(路段|路网|高峰|交通事件|停车场|公交到站|事故致堵|区域|全市)/, '')
    .replace(/平均|总|合计|里程|事件|泊位|到站/g, '')
    .replace(/延时/g, '')
    .trim()
    .slice(0, 7) || String(name)
}

const FAMILY_KEYWORDS = {
  ops: /告警|应急|事件|处置|救援|值守|调度|值班|预案|监控/,
  executive: /总览|经营|驾驶舱|综合|态势|运行|决策|汇报/,
  comparison: /对比|排行|排名|结构|占比|差距|竞争|同比|环比/,
  detail: /台账|明细|核验|溯源|审计|清单|档案|质量|治理|监管/,
  hero: /指数|一张图|主视觉|数字孪生|双碳|碳排|大屏/,
}

export function classifyFamily({ requirement, indicators, unitOf, events, areaIds, caseName }) {
  const scores = Object.fromEntries(FAMILIES.map(family => [family, 0]))
  for (const [family, pattern] of Object.entries(FAMILY_KEYWORDS)) {
    const matches = String(requirement).match(new RegExp(pattern.source, 'g'))
    scores[family] += (matches ? matches.length : 0)
  }
  if (events.length >= 12) scores.ops += 2
  if (indicators.length >= 9) scores.detail += 1
  const rateCount = indicators.filter(ind => unitOf[ind] === '%' || /率|占比/.test(ind)).length
  if (rateCount >= 4) scores.comparison += 1
  if (areaIds.length >= 8) scores.comparison += 1
  if (indicators.filter(ind => !(unitOf[ind] === '%' || /率|占比/.test(ind))).length >= 4) scores.executive += 1
  const hash = [...caseName].reduce((sum, ch) => sum + ch.charCodeAt(0), 0)
  FAMILIES.forEach((family, index) => { scores[family] += (hash >> index) % 2 })
  return FAMILIES.reduce((best, family) => (scores[family] > scores[best] ? family : best), FAMILIES[0])
}

export function build(caseDir, outDir, titleOverride, familyArg, variantArg) {
  const { raw, requirement } = readCase(caseDir)
  const caseName = path.basename(caseDir)
  const areaList = raw.dimensions?.areas || []
  const areaName = Object.fromEntries(areaList.map(a => [a.area_id, a.area_name]))
  let areaIds = areaList.map(a => a.area_id)
  const table = raw.tables?.['指标数据'] || raw.tables?.[Object.keys(raw.tables || {}).find(k => /指标/.test(k))]
  const unitOf = {}
  let rawRows = []
  if (table) {
    const keys = findKeys(table.columns)
    if (!keys.date || !keys.area || !keys.indicator || !keys.value) {
      throw new Error(`${caseName}: 指标数据表字段无法识别：${table.columns.join(', ')}`)
    }
    for (const row of table.rows) unitOf[row[keys.indicator]] = row[keys.unit] || ''
    rawRows = table.rows.map(row => ({
      date: row[keys.date],
      area: row[keys.area],
      indicator: row[keys.indicator],
      value: Number(row[keys.value]),
      unit: row[keys.unit] || unitOf[row[keys.indicator]] || '',
    }))
  }
  else if (raw.facts?.daily_metrics?.length) {
    for (const item of raw.dictionary || []) unitOf[item['指标'] || item.metric] = item['单位'] || item.unit || ''
    const metrics = raw.facts.daily_metrics
    const skip = /^(date|area_id|area|日期|区域)/i
    for (const record of metrics) {
      const date = record.date || record['日期']
      const area = record.area_id || record['区域ID']
      for (const [name, rawValue] of Object.entries(record)) {
        if (skip.test(name)) continue
        const value = Number(rawValue)
        if (!Number.isFinite(value)) continue
        let unit = unitOf[name] || ''
        if (!unit) unit = /率|占比/.test(name) ? '%' : /速度/.test(name) ? 'km/h' : ''
        rawRows.push({ date, area, indicator: name, value, unit })
        unitOf[name] = unit
      }
    }
  }
  else {
    throw new Error(`${caseName}: 没有指标数据表或 facts.daily_metrics`)
  }
  if (!areaIds.length) {
    areaIds = [...new Set(rawRows.map(row => row.area))].filter(Boolean)
    for (const id of areaIds) areaName[id] = id
  }

  // 模拟数据量级校正：速度 / 周转率 / 指数等超出业务上限时按 10 的幂降档
  const domains = Object.fromEntries(Object.entries(unitOf).map(([name, unit]) => [name, domainFor(name, unit)]))
  const rows = rawRows.map(row => ({
    ...row,
    value: normalize(row.value, domains[row.indicator]),
  })).filter(row => Number.isFinite(row.value))

  const dates = [...new Set(rows.map(r => r.date))].sort()
  const indicators = [...new Set(rows.map(r => r.indicator))]
  const latest = dates[dates.length - 1]
  const prevDates = dates.slice(-8, -1)
  const valueAt = (date, area, ind) => rows.find(r => r.date === date && r.area === area && r.indicator === ind)?.value ?? null
  const valuesOf = (date, ind) => areaIds.map(a => valueAt(date, a, ind)).filter(v => v !== null)
  const isRate = (ind) => RATE_RE.test(ind) || unitOf[ind] === '%'
  const aggregate = (date, ind) => {
    const values = valuesOf(date, ind)
    if (!values.length) return null
    return isRate(ind)
      ? values.reduce((s, v) => s + v, 0) / values.length
      : values.reduce((s, v) => s + v, 0)
  }
  const avgPrev = (ind) => {
    const values = prevDates.map(d => aggregate(d, ind)).filter(v => v !== null)
    return values.length ? values.reduce((s, v) => s + v, 0) / values.length : null
  }
  const round = (v, d = 1) => v === null || v === undefined ? null : Math.round(v * 10 ** d) / 10 ** d
  const kpiCount = Math.min(7, indicators.length)
  const completeness = areaIds.length && indicators.length
    ? Math.round(areaIds.reduce((sum, area) => sum + indicators.filter(ind => valueAt(latest, area, ind) !== null).length, 0) / (areaIds.length * indicators.length) * 1000) / 10
    : 100
  const kpis = indicators.slice(0, kpiCount).map((ind) => {
    const value = aggregate(latest, ind)
    const before = avgPrev(ind)
    const rate = isRate(ind)
    const percentPoint = unitOf[ind] === '%'
    const delta = percentPoint ? round(value - before) : round(before ? (value - before) / before * 100 : null)
    const badHigh = BAD_HIGH_RE.test(ind) && !GOOD_HIGH_RE.test(ind)
    return {
      name: ind,
      value: round(value, rate ? 1 : 0),
      unit: unitOf[ind] || '',
      hint: `${caseName} · ${latest}`,
      delta,
      deltaLabel: '较 7 日均值',
      deltaUnit: percentPoint ? 'pt' : '%',
      deltaTone: badHigh ? 'bad' : 'good',
      variant: unitOf[ind] === '%' && value <= 100 ? 'ring' : 'number',
      max: unitOf[ind] === '%' ? 100 : undefined,
    }
  })

  const areas = areaIds.map((area) => {
    const values = {}
    for (const ind of indicators) values[ind] = valueAt(latest, area, ind)
    return { id: area, name: areaName[area] || area, values }
  })

  const additive = indicators.filter(ind => !isRate(ind))
  const compareInds = (additive.length ? additive : indicators).slice(0, 2)
  const areaCompare = {
    categories: areas.map(a => a.name),
    series: [{
      name: shortLabel(compareInds[0]),
      type: 'bar',
      data: areas.map(a => a.values[compareInds[0]]),
    }],
  }
  const trendInds = indicators.slice(0, 2)
  const trend = {
    categories: dates.slice(-30).map(d => String(d).slice(5)),
    series: trendInds.map((ind, i) => ({
      name: shortLabel(ind), type: i === 0 ? 'line' : 'bar', axis: i === 0 ? 0 : 1, smooth: i === 0,
      data: dates.slice(-30).map(d => round(aggregate(d, ind), 1)),
    })),
  }
  const areaTable = {
    columns: [
      { key: 'name', label: '区域' },
      ...indicators.slice(0, kpiCount).map(ind => ({
        key: ind,
        label: shortLabel(ind),
        align: 'right',
      })),
    ],
    rows: areas.map((a) => {
      const row = { name: a.name }
      for (const ind of indicators.slice(0, kpiCount)) row[ind] = a.values[ind]
      return row
    }),
  }
  const rankInd = (additive[0] || indicators[0])
  const topAreas = {
    items: areas
      .map(a => ({ name: a.name, value: round(a.values[rankInd], isRate(rankInd) ? 1 : 0) }))
      .filter(item => Number.isFinite(item.value))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8),
  }
  const rateInd = indicators.find(ind => unitOf[ind] === '%' || /率|占比/.test(ind)) || indicators[0]
  const rateValues = areas.map(a => a.values[rateInd]).filter(v => v !== null)
  const mean = rateValues.reduce((s, v) => s + v, 0) / (rateValues.length || 1)
  const areaStatus = {
    items: areas.map(a => {
      const value = a.values[rateInd]
      const dev = value === null || !mean ? 0 : (value - mean) / mean
      return {
        name: a.name,
        status: Math.abs(dev) > 0.25 ? 'error' : Math.abs(dev) > 0.1 ? 'warning' : 'online',
        detail: `${shortLabel(rateInd)} ${value === null ? '--' : value}${unitOf[rateInd] || ''} · 偏离 ${round(dev * 100, 0)}%`,
      }
    }),
  }

  const events = []
  const eventSource = raw.events || raw.facts?.events || []
  for (const ev of eventSource) {
    const areaId = ev['区域ID'] || ev.area_id
    const area = areaName[areaId] || areaId || ''
    const type = ev['事件类型'] || ev.event_type || ev['类型'] || '事件'
    const status = ev['状态'] || ev.status || ''
    const date = String(ev['日期'] || ev.date || latest)
    const rawLevel = ev['等级'] || ev.level
    const level = rawLevel === '重大' ? 'critical' : rawLevel === '较大' ? 'major' : 'minor'
    events.push({ text: `${type} · ${area}${status ? ` · ${status}` : ''}`, time: date.slice(5), level })
  }
  if (!events.length) {
    for (const ind of indicators.slice(0, 4)) {
      const sorted = areas
        .map(a => ({ name: a.name, value: a.values[ind] }))
        .filter(a => a.value !== null)
        .sort((a, b) => b.value - a.value)
      if (!sorted.length) continue
      const top = sorted[0]
      const bottom = sorted[sorted.length - 1]
      events.push({
        text: `${top.name} · ${shortLabel(ind)}最高 ${top.value}${unitOf[ind] || ''}`,
        time: String(latest).slice(5),
        level: 'minor',
      })
      if (bottom !== top) {
        events.push({
          text: `${bottom.name} · ${shortLabel(ind)}最低 ${bottom.value}${unitOf[ind] || ''}`,
          time: String(latest).slice(5),
          level: 'info',
        })
      }
    }
  }
  const listItems = events.slice(0, 8)

  const datasets = {
    overview: Object.fromEntries(kpis.map((k, i) => [`kpi${i}`, {
      value: k.value, unit: k.unit, hint: k.hint, delta: k.delta,
      deltaLabel: k.deltaLabel, deltaUnit: k.deltaUnit, deltaTone: k.deltaTone,
    }])),
    areaCompare,
    trend,
    areaTable,
    topAreas,
    topAreasTop: { items: topAreas.items.slice(0, 5) },
    events: { items: listItems },
    eventsTop: { items: listItems.slice(0, 5) },
    areaStatus,
    areaStatusTop: { items: areaStatus.items.slice(0, 5) },
    heroData: { value: kpis[0].value, unit: kpis[0].unit, label: kpis[0].name, hint: kpis[0].hint },
    structure: {
      items: areas
        .map(a => ({ name: a.name, value: a.values[compareInds[0]] }))
        .filter(item => Number.isFinite(item.value)),
    },
    meta: { latest, period: raw.meta?.period || `${dates[0]} ~ ${latest}` },
  }

  datasets.overview.completeness = { value: completeness, unit: '%', hint: '最新时点非空指标占比' }
  datasets.overview.regions = { value: areaIds.length, unit: '个', hint: '监测区域' }
  datasets.overview.indicatorCount = { value: indicators.length, unit: '项', hint: '核心指标数' }
  const h1 = (requirement.match(/^#\s+(.+)$/m)?.[1] || '').replace(/大屏.*$/, '').trim()
  const archetype = String(raw.meta?.archetype || '').replace(/案例.*/, '')
  const base = /监管|综合|通用|市级|区级/.test(archetype) && h1 ? h1 : (archetype || h1 || caseName)
  const title = titleOverride || (/运行|运营|指挥$/.test(base) ? `${base}中心` : `${base}运行指挥中心`)
  const hash = [...caseName].reduce((s, c) => s + c.charCodeAt(0), 0)
  const theme = THEMES[hash % THEMES.length]
  const family = familyArg && FAMILIES.includes(familyArg) ? familyArg : classifyFamily({
    requirement, indicators, unitOf, events, areaIds, caseName,
  })
  const familySpec = buildFamily(family, {
    kpis, kpiCount, shortLabel, compareInds, trendInds, rankInd, unitOf, shortEvents: family === 'hero',
    stageVariant: family === 'stage' ? (variantArg === undefined ? hash % 2 : Number(variantArg)) : 0,
  })
  const spec = {
    version: '1.0',
    title,
    subtitle: 'DATA COMMAND CENTER',
    theme: { preset: theme, chrome: 'hud' },
    fx: 'standard',
    hud: { left: '实时监测', location: `${areaIds.length} 个区域`, right: '模拟数据' },
    header: {
      layout: 'left',
      chips: [{ label: String(latest).slice(5), tone: 'accent' }, { label: '模拟', tone: 'ok' }],
    },
    footer: `统计周期 ${datasets.meta.period} · ${indicators.length} 项核心指标 · 模拟数据`,
    footerRight: `DATA SOURCE · ${caseName}`,
    layout: familySpec.layout.type === 'grid'
      ? { ...familySpec.layout, children: familySpec.children }
      : familySpec.layout,
  }

  fs.mkdirSync(outDir, { recursive: true })
  fs.writeFileSync(path.join(outDir, 'data.json'), `${JSON.stringify({ datasets }, null, 2)}\n`)
  fs.writeFileSync(path.join(outDir, 'screen.json'), `${JSON.stringify(spec, null, 2)}\n`)
  return { title, theme, family, indicators, latest, areas: areaIds.length, kpis, outDir }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [caseDir, outDir, title, family] = process.argv.slice(2)
  if (!caseDir || !outDir) {
    console.error('用法：node benchmarks/lib/build-case.mjs <案例目录> <项目目录> [标题]')
    process.exit(2)
  }
  const result = build(path.resolve(caseDir), path.resolve(outDir), title, family)
  console.log(JSON.stringify({
    title: result.title,
    theme: result.theme,
    family: result.family,
    latest: result.latest,
    areas: result.areas,
    indicators: result.indicators,
    kpis: result.kpis.map(k => `${k.name}=${k.value}${k.unit}`),
  }, null, 2))
}
