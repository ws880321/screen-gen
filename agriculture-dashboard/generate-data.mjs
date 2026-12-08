/**
 * 杭州一县一品农业调度大屏 · 模拟数据生成器
 *
 * 仅用于演示：真实上线时由 12 个业务接口返回同结构数据。
 * 生成结果写入 data.json，screen.json 只保留 bind 路径。
 */
import { writeFileSync } from 'node:fs'

const OUT = new URL('./data.json', import.meta.url)

const TIME_RANGES = {
  今日: 1 / 365,
  本月: 1 / 12,
  本季: 1 / 4,
  本年: 1,
}

const DISTRICTS = [
  { name: '上城', w: 0.30, brand: 84, crop: '西湖龙井' },
  { name: '拱墅', w: 0.24, brand: 81, crop: '西湖龙井' },
  { name: '西湖', w: 0.95, brand: 97, crop: '西湖龙井' },
  { name: '滨江', w: 0.18, brand: 80, crop: '西湖龙井' },
  { name: '萧山', w: 0.72, brand: 85, crop: '建德草莓' },
  { name: '余杭', w: 0.62, brand: 88, crop: '西湖龙井' },
  { name: '临平', w: 0.38, brand: 79, crop: '建德草莓' },
  { name: '钱塘', w: 0.34, brand: 78, crop: '建德草莓' },
  { name: '富阳', w: 0.48, brand: 82, crop: '临安山核桃' },
  { name: '临安', w: 1.00, brand: 96, crop: '临安山核桃' },
  { name: '桐庐', w: 0.42, brand: 81, crop: '临安山核桃' },
  { name: '淳安', w: 0.58, brand: 94, crop: '千岛湖有机鱼' },
  { name: '建德', w: 0.55, brand: 91, crop: '建德草莓' },
]

const CROPS = [
  {
    name: '西湖龙井',
    out: 128000,
    yield: 6800,
    area: 38000,
    brands: 12,
    price: 860,
    brandBase: 94,
    season: [0.35, 0.55, 1.8, 2.3, 2.1, 1.4, 1.0, 0.9, 0.8, 0.7, 0.6, 0.45],
    brandsList: [
      ['狮峰龙井', '西湖'], ['梅家坞龙井', '西湖'], ['贡牌龙井', '西湖'], ['御牌龙井', '余杭'],
    ],
  },
  {
    name: '临安山核桃',
    out: 72000,
    yield: 21000,
    area: 62000,
    brands: 8,
    price: 42,
    brandBase: 92,
    season: [0.5, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.2, 2.2, 2.4, 1.5, 0.7],
    brandsList: [
      ['临安山核桃', '临安'], ['岛石山核桃', '临安'], ['昌化山核桃', '临安'], ['天目山核桃', '桐庐'],
    ],
  },
  {
    name: '建德草莓',
    out: 46000,
    yield: 38000,
    area: 28000,
    brands: 6,
    price: 26,
    brandBase: 89,
    season: [1.4, 1.3, 1.1, 0.8, 0.5, 0.3, 0.2, 0.3, 0.5, 0.8, 1.1, 1.4],
    brandsList: [
      ['建德草莓', '建德'], ['红颊草莓', '建德'], ['新安江草莓', '建德'], ['杨村桥草莓', '建德'],
    ],
  },
  {
    name: '千岛湖有机鱼',
    out: 38000,
    yield: 26000,
    area: 18000,
    brands: 4,
    price: 36,
    brandBase: 91,
    season: [0.8, 0.8, 0.9, 1.0, 1.1, 1.2, 1.3, 1.3, 1.1, 1.0, 0.9, 0.8],
    brandsList: [
      ['千岛湖有机鱼', '淳安'], ['淳牌有机鱼', '淳安'], ['千岛湖鲢鳙', '淳安'], ['巨网有机鱼', '淳安'],
    ],
  },
]

const CROP_BY_NAME = Object.fromEntries(CROPS.map(c => [c.name, c]))
const ALL_CROPS = CROPS.map(c => c.name)
const CROP_KEYS = ['全部', ...ALL_CROPS]
const REGION_KEYS = ['全市', ...DISTRICTS.map(d => d.name)]
const MONTHS = Array.from({ length: 12 }, (_, i) => {
  const d = new Date(2025, 11 + i, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
})
const WARNING_DAYS = ['12-09', '12-10', '12-11', '12-12', '12-13', '12-14', '12-15']
const WARNING_TYPES = ['霜冻', '霜冻', '霜冻', '霜冻', '高温', '高温', '高温']
const LEVEL_TEXT = ['无', '低', '中', '高']
const SHORT_CROP = { 西湖龙井: '龙井', 临安山核桃: '山核桃', 建德草莓: '草莓', 千岛湖有机鱼: '有机鱼' }
const SHORT_BRAND = { 西湖龙井: '狮峰', 临安山核桃: '临安', 建德草莓: '建德', 千岛湖有机鱼: '千岛湖' }
const TOTAL_WEIGHT = DISTRICTS.reduce((sum, d) => sum + d.w, 0)

function round(value, digits = 0) {
  const p = 10 ** digits
  return Math.round(Number(value) * p) / p
}

function hash(text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function jitter(key, min, max, digits = 1) {
  const r = (hash(key) % 10000) / 10000
  return round(min + (max - min) * r, digits)
}

function shareAll(district) {
  return district.w / TOTAL_WEIGHT
}

function cropShare(cropName, district) {
  const affinity = d => (d.crop === cropName ? 1 : 0.16)
  const total = DISTRICTS.reduce((sum, d) => sum + d.w * affinity(d), 0)
  return (district.w * affinity(district)) / total
}

function regionShare(cropName, region) {
  if (region === '全市') return 1
  const district = DISTRICTS.find(d => d.name === region)
  if (!district) return 0
  return cropName === '全部' ? shareAll(district) : cropShare(cropName, district)
}

function cropBase(cropName) {
  if (cropName === '全部') {
    return CROPS.reduce((acc, c) => ({
      out: acc.out + c.out,
      yield: acc.yield + c.yield,
      area: acc.area + c.area,
      brands: acc.brands + c.brands,
    }), { out: 0, yield: 0, area: 0, brands: 0 })
  }
  const c = CROP_BY_NAME[cropName]
  return { out: c.out, yield: c.yield, area: c.area, brands: c.brands }
}

function yoy(key) {
  return jitter(`yoy:${key}`, -5.8, 8.4, 1)
}

function brandCountFor(cropName, region) {
  const base = cropBase(cropName).brands
  if (region === '全市') return base
  const share = regionShare(cropName, region)
  return Math.max(1, Math.round(base * share * 2.2))
}

const datasets = {
  kpi: {},
  districts: {},
  mapDistricts: {},
  trend: {},
  cropDetail: {},
  brands: {},
  machinery: {},
  machineryRank: {},
  machineryRankAll: {},
  machineryTable: {},
  warnings: {},
  projects: {},
  meta: {},
}

for (const [timeRange, scale] of Object.entries(TIME_RANGES)) {
  datasets.kpi[timeRange] = {}
  for (const cropName of CROP_KEYS) {
    datasets.kpi[timeRange][cropName] = {}
    for (const region of REGION_KEYS) {
      const base = cropBase(cropName)
      const share = regionShare(cropName, region)
      const factor = scale * share
      const brandCount = brandCountFor(cropName, region)
      datasets.kpi[timeRange][cropName][region] = {
        outputValue: round(base.out * factor, 1),
        outputValueYoy: yoy(`${timeRange}:${cropName}:${region}:out`),
        totalYield: round(base.yield * factor, 1),
        totalYieldYoy: yoy(`${timeRange}:${cropName}:${region}:yield`),
        sownArea: round(base.area * factor, 0),
        sownAreaYoy: yoy(`${timeRange}:${cropName}:${region}:area`),
        brandCount,
        brandCountYoy: jitter(`brand:${timeRange}:${cropName}:${region}`, -1.2, 5.8, 1),
      }
    }
  }

  datasets.districts[timeRange] = {}
  datasets.mapDistricts[timeRange] = {}
  for (const cropName of CROP_KEYS) {
    const base = cropBase(cropName)
    const rows = DISTRICTS.map(d => {
      const share = cropName === '全部' ? shareAll(d) : cropShare(cropName, d)
      return {
        region: d.name,
        crop: cropName === '全部' ? d.crop : cropName,
        sownArea: round(base.area * scale * share, 0),
        totalYield: round(base.yield * scale * share, 1),
        outputValue: round(base.out * scale * share, 1),
        brandValueIndex: Math.max(0, Math.min(100, Math.round(d.brand + jitter(`brandidx:${timeRange}:${cropName}:${d.name}`, -3, 3, 1)))),
      }
    })
    datasets.districts[timeRange][cropName] = { rows }
    datasets.mapDistricts[timeRange][cropName] = {
      regions: rows.map(row => ({
        name: row.region,
        value: row.sownArea,
        fields: {
          crop: row.crop,
          totalYield: row.totalYield,
          outputValue: row.outputValue,
          brandValueIndex: row.brandValueIndex,
        },
      })),
    }
  }

  datasets.meta[timeRange] = {
    text: {
      今日: '统计区间：今日（12-08）\n数据更新：12-08 11:20',
      本月: '统计区间：本月（12-01 至 12-08）\n数据更新：12-08 11:20',
      本季: '统计区间：本季（10-01 至 12-08）\n数据更新：12-08 11:20',
      本年: '统计区间：本年（01-01 至 12-08）\n数据更新：12-08 11:20',
    }[timeRange],
  }
}

for (const cropName of CROP_KEYS) {
  datasets.trend[cropName] = {}
  for (const region of REGION_KEYS) {
    const crops = cropName === '全部' ? CROPS : [CROP_BY_NAME[cropName]]
    const share = regionShare(cropName, region)
    const yields = MONTHS.map((_, month) => {
      const total = crops.reduce((sum, c) => sum + (c.yield / 12) * c.season[month], 0)
      return round(total * share * (1 + jitter(`trend:${cropName}:${region}:${month}:y`, -0.04, 0.04, 3)), 1)
    })
    const prices = MONTHS.map((_, month) => {
      let weighted = 0
      let weight = 0
      for (const c of crops) {
        const seasonal = 1 + 0.08 * Math.sin((month / 12) * Math.PI * 2 + c.price * 0.02)
        const price = c.price * seasonal * (1 + jitter(`trend:${cropName}:${region}:${month}:${c.name}:p`, -0.03, 0.03, 3))
        const weightPart = (c.yield / 12) * c.season[month]
        weighted += price * weightPart
        weight += weightPart
      }
      return round(weight ? weighted / weight : 0, 1)
    })
    const yieldAvg = round(yields.reduce((sum, n) => sum + n, 0) / yields.length, 1)
    const riskPoints = []
    const priceYoy = prices.map((price, month) => {
      const previous = prices[month - 1] ?? prices[month]
      return round(((price - previous) / Math.max(previous, 0.01)) * 100, 1)
    })
    priceYoy.forEach((change, month) => {
      if (change > 8 || change < -8) {
        riskPoints.push({
          name: change > 0 ? '上涨过快' : '下跌过快',
          coord: [MONTHS[month], prices[month]],
          value: prices[month],
          symbolSize: 9,
          itemStyle: { color: change > 0 ? '#ff7a86' : '#ffc14d' },
          label: { show: false },
        })
      }
    })
    const lastYieldYoy = jitter(`trendyoy:${cropName}:${region}:y`, -4.8, 7.2, 1)
    const lastPriceYoy = priceYoy[priceYoy.length - 1]
    const lastRisk = lastPriceYoy > 8 ? '上涨过快' : lastPriceYoy < -8 ? '下跌过快' : '正常'
    datasets.trend[cropName][region] = {
      categories: MONTHS,
      series: [
        { name: '产量', type: 'line', axis: 0, data: yields },
        { name: '批发均价', type: 'line', axis: 1, data: prices },
      ],
      markLine: {
        symbol: 'none',
        data: [{
          yAxis: yieldAvg,
          name: '12月均值',
          lineStyle: { color: '#ffc14d', type: 'dashed', width: 1 },
          label: { show: true, formatter: '12月均值', color: '#ffc14d', fontSize: 10 },
        }],
      },
      markPoint: { series: 1, data: riskPoints },
      summaryText: `产量同比 ${lastYieldYoy > 0 ? '+' : ''}${lastYieldYoy}% · 价格同比 ${lastPriceYoy > 0 ? '+' : ''}${lastPriceYoy}% · 风险 ${lastRisk}`,
      summaryItems: [
        { label: '产量同比', value: lastYieldYoy, unit: '%' },
        { label: '价格同比', value: lastPriceYoy, unit: '%' },
      ],
    }
  }
}

const SHARE_BASE = [41.2, 27.5, 18.3, 13.0]
for (const [timeRange, scale] of Object.entries(TIME_RANGES)) {
  datasets.cropDetail[timeRange] = {}
  datasets.brands[timeRange] = {}
  for (const cropName of CROP_KEYS) {
    datasets.cropDetail[timeRange][cropName] = {}
    datasets.brands[timeRange][cropName] = {}
    for (const region of REGION_KEYS) {
      if (cropName === '全部') {
        const share = regionShare('全部', region)
        const factor = scale * share
        const area = CROPS.reduce((sum, c) => sum + c.area, 0) * factor
        const yieldTon = CROPS.reduce((sum, c) => sum + c.yield, 0) * factor
        const output = CROPS.reduce((sum, c) => sum + c.out, 0) * factor
        const price = round(CROPS.reduce((sum, c) => sum + c.price * c.yield, 0) / CROPS.reduce((sum, c) => sum + c.yield, 0), 1)
        const priceYoyRate = jitter(`priceyoy:${timeRange}:全部:${region}`, -8.5, 9.5, 1)
        const brandIndex = Math.round(CROPS.reduce((sum, c) => sum + c.brandBase, 0) / CROPS.length)
        const riskFlag = priceYoyRate > 8 ? '上涨过快' : priceYoyRate < -8 ? '下跌过快' : '正常'
        datasets.cropDetail[timeRange][cropName][region] = {
          items: [
            { label: '种植面积', value: round(area, 0), unit: '亩' },
            { label: '产量', value: round(yieldTon, 1), unit: '吨' },
            { label: '亩产', value: round((yieldTon * 1000) / Math.max(area, 1), 0), unit: '公斤/亩' },
            { label: '产值', value: round(output, 1), unit: '万元' },
            { label: '批发均价', value: price, unit: '元/公斤' },
            { label: '价格同比', value: priceYoyRate, unit: '%' },
            { label: '品牌价值', value: brandIndex, unit: '指数' },
          ],
          priceRiskText: `价格风险：${riskFlag} · 同比 ${priceYoyRate > 0 ? '+' : ''}${priceYoyRate}%`,
        }
        const totalYield = CROPS.reduce((sum, c) => sum + c.yield, 0)
        datasets.brands[timeRange][cropName][region] = {
          rows: CROPS.map(c => ({
            brand: c.brandsList[0][0],
            brandValueIndex: c.brandBase,
            region: region === '全市' ? c.brandsList[0][1] : region,
            yieldShare: round((c.yield / totalYield) * 100, 1),
            risk: riskFlag,
          })),
        }
        continue
      }
      const crop = CROP_BY_NAME[cropName]
      const share = regionShare(cropName, region)
      const factor = scale * share
      const area = crop.area * factor
      const yieldTon = crop.yield * factor
      const output = crop.out * factor
      const price = round(crop.price * (1 + jitter(`price:${timeRange}:${cropName}:${region}`, -0.04, 0.04, 3)), 1)
      const priceYoyRate = jitter(`priceyoy:${timeRange}:${cropName}:${region}`, -10.5, 11.5, 1)
      const brandIndex = Math.max(0, Math.min(100, Math.round(crop.brandBase + jitter(`detailbrand:${timeRange}:${cropName}:${region}`, -3, 3, 1))))
      const riskFlag = priceYoyRate > 8 ? '上涨过快' : priceYoyRate < -8 ? '下跌过快' : '正常'
      datasets.cropDetail[timeRange][cropName][region] = {
        items: [
          { label: '种植面积', value: round(area, 0), unit: '亩' },
          { label: '产量', value: round(yieldTon, 1), unit: '吨' },
          { label: '亩产', value: round((yieldTon * 1000) / Math.max(area, 1), 0), unit: '公斤/亩' },
          { label: '产值', value: round(output, 1), unit: '万元' },
          { label: '批发均价', value: price, unit: '元/公斤' },
          { label: '价格同比', value: priceYoyRate, unit: '%' },
          { label: '品牌价值', value: brandIndex, unit: '指数' },
        ],
        priceRiskText: `价格风险：${riskFlag} · 同比 ${priceYoyRate > 0 ? '+' : ''}${priceYoyRate}%`,
      }
      const rawShares = SHARE_BASE.map((n, i) => n + jitter(`share:${timeRange}:${cropName}:${region}:${i}`, -2.5, 2.5, 1))
      const sumShare = rawShares.reduce((a, b) => a + b, 0)
      const normalized = rawShares.map(n => round((n / sumShare) * 100, 1))
      normalized[normalized.length - 1] = round(100 - normalized.slice(0, -1).reduce((a, b) => a + b, 0), 1)
      datasets.brands[timeRange][cropName][region] = {
        rows: crop.brandsList.map(([brand, brandRegion], i) => ({
          brand,
          brandValueIndex: Math.max(0, Math.min(100, Math.round(crop.brandBase + (3 - i) + jitter(`brand:${timeRange}:${cropName}:${brand}`, -2, 2, 1)))),
          region: region === '全市' ? brandRegion : region,
          yieldShare: normalized[i],
          risk: riskFlag,
        })),
      }
    }
  }
}

for (const cropName of CROP_KEYS) {
  datasets.machinery[cropName] = {}
  datasets.machineryRank[cropName] = { items: [] }
  const base = cropBase(cropName)
  for (const region of REGION_KEYS) {
    const share = regionShare(cropName, region)
    const planned = Math.max(80, round((base.area * 0.012) * share, 0))
    const completion = jitter(`mach:${cropName}:${region}:rate`, 62, 98.5, 1)
    const actual = round(planned * (completion / 100), 0)
    const items = [
      { label: '计划作业面积', value: planned, unit: '亩' },
      { label: '实际作业面积', value: actual, unit: '亩' },
      { label: '可用农机', value: Math.max(3, Math.round(12 + share * 70 + jitter(`mach:${cropName}:${region}:num`, -4, 6, 0))), unit: '台' },
      { label: '机手在岗', value: Math.max(4, Math.round(10 + share * 95 + jitter(`mach:${cropName}:${region}:op`, -5, 8, 0))), unit: '人' },
      { label: '跨区未完成', value: Math.max(0, Math.round(40 + share * 420 + jitter(`mach:${cropName}:${region}:cross`, -20, 40, 0))), unit: '亩' },
    ]
    datasets.machinery[cropName][region] = {
      completionRate: completion,
      itemsNoCompletion: items,
      items,
    }
  }
  const allRank = DISTRICTS.map(d => ({
    name: d.name,
    value: jitter(`rank:${cropName}:${d.name}`, 55, 99, 1),
  })).sort((a, b) => b.value - a.value)
  datasets.machineryRank[cropName].items = allRank.slice(0, 4)
  datasets.machineryRankAll[cropName] = { items: allRank }
  datasets.machineryTable[cropName] = {
    rows: allRank.map(item => {
      const data = datasets.machinery[cropName][item.name]
      const items = data.itemsNoCompletion
      return {
        region: item.name,
        plannedArea: items[0].value,
        actualArea: items[1].value,
        completionRate: item.value,
        availableMachines: items[2].value,
        operatorOnDuty: items[3].value,
        crossRegionPendingArea: items[4].value,
      }
    }),
  }
}

for (const cropName of CROP_KEYS) {
  datasets.warnings[cropName] = {}
  for (const region of REGION_KEYS) {
    const heatmapData = []
    const districtNames = DISTRICTS.map(d => d.name)
    // 横轴区县、纵轴日期：619×187 的面板里 7 行比 13 行可读，区县名横排也放得下
    for (let y = 0; y < DISTRICTS.length; y++) {
      const d = DISTRICTS[y]
      for (let x = 0; x < WARNING_DAYS.length; x++) {
        const applies = cropName === '全部' || d.crop === cropName
        const selected = region === '全市' || d.name === region
        const level = applies && selected ? hash(`risk:${cropName}:${region}:${x}:${d.name}`) % 4 : 0
        heatmapData.push([y, x, level])
      }
    }
    const rows = WARNING_DAYS.map((date, x) => {
      let best = { name: '全市', level: 0 }
      for (let y = 0; y < DISTRICTS.length; y++) {
        const d = DISTRICTS[y]
        const applies = cropName === '全部' || d.crop === cropName
        const selected = region === '全市' || d.name === region
        if (!applies || !selected) continue
        const level = hash(`risk:${cropName}:${region}:${x}:${d.name}`) % 4
        if (level > best.level) best = { name: d.name, level }
      }
      const level = best.level
      if (!level) {
        return { date, region: region === '全市' ? '全市' : region, type: '无', level: '无', area: '--', crops: '--' }
      }
      const d = DISTRICTS.find(item => item.name === best.name)
      const cropText = cropName === '全部' ? d.crop : cropName
      const brand = CROP_BY_NAME[cropText]?.brandsList?.[0]?.[0] || '--'
      return {
        date,
        region: best.name,
        type: WARNING_TYPES[x],
        level: LEVEL_TEXT[level],
        area: Math.max(20, Math.round(level * (110 + hash(`area:${cropName}:${region}:${x}`) % 340))),
        crops: `${SHORT_CROP[cropText] || cropText}·${SHORT_BRAND[cropText] || brand}`,
      }
    })
    const frostData = []
    const heatData = []
    for (let y = 0; y < DISTRICTS.length; y++) {
      for (let x = 0; x < WARNING_DAYS.length; x++) {
        const level = heatmapData.find(p => p[0] === y && p[1] === x)?.[2] || 0
        frostData.push([y, x, WARNING_TYPES[x] === '霜冻' ? level : 0])
        heatData.push([y, x, WARNING_TYPES[x] === '高温' ? level : 0])
      }
    }
    const highCount = rows.filter(row => row.level === '高').length
    const affectedArea = rows.reduce((sum, row) => sum + (typeof row.area === 'number' ? row.area : 0), 0)
    datasets.warnings[cropName][region] = {
      categories: districtNames,
      yCategories: WARNING_DAYS,
      series: [{ name: '风险等级', data: heatmapData }],
      frost: { categories: districtNames, yCategories: WARNING_DAYS, series: [{ name: '霜冻', data: frostData }] },
      heat: { categories: districtNames, yCategories: WARNING_DAYS, series: [{ name: '高温', data: heatData }] },
      summaryItems: [
        { label: '预警天数', value: 7, unit: '天' },
        { label: '高风险条目', value: highCount, unit: '条' },
        { label: '预计影响', value: affectedArea, unit: '亩' },
        { label: '涉及品牌', value: new Set(rows.map(row => row.crops)).size, unit: '个' },
      ],
      dailyCategories: WARNING_DAYS,
      dailySeries: [{ name: '预计影响面积', type: 'bar', data: rows.map(row => (typeof row.area === 'number' ? row.area : 0)) }],
      rows,
    }
  }
}

const DEPTS = ['农业农村局', '财政局', '发改委', '民政局']
const PROJECT_NAMES = ['精品茶园提升', '山核桃冷库', '草莓共富工坊', '千岛湖鱼仓', '农机服务中心', '古村落农旅']
const REASONS = ['资金拨付滞后', '用地审批未完成', '招标流标', '进度数据缺失', '施工季节影响']
for (const [timeRange, scale] of Object.entries(TIME_RANGES)) {
  datasets.projects[timeRange] = {}
  for (const region of REGION_KEYS) {
    const factor = region === '全市' ? 1 : Math.max(0.16, regionShare('全部', region) * 2.2)
    const projectCount = Math.max(6, Math.round((18 + jitter(`proj:${timeRange}:${region}:count`, 0, 14, 0)) * factor))
    const delayed = Math.max(1, Math.round((2 + jitter(`proj:${timeRange}:${region}:delay`, 0, 5, 0)) * factor))
    const fundTotal = round((8800 + jitter(`proj:${timeRange}:${region}:fund`, 0, 22000, 0)) * factor, 0)
    const arrivalRate = jitter(`proj:${timeRange}:${region}:arrival`, 55, 92, 1)
    const fundArrived = round(fundTotal * arrivalRate / 100, 0)
    const image = jitter(`proj:${timeRange}:${region}:image`, 45, 86, 1)
    const plan = jitter(`proj:${timeRange}:${region}:plan`, 60, 92, 1)
    const gap = round(image - plan, 1)
    const deptRates = DEPTS.map((dept, i) => jitter(`dept:${timeRange}:${region}:${dept}:rate`, 52, 96, 1))
    const deptCounts = DEPTS.map((dept, i) => Math.max(1, Math.round(projectCount * (0.12 + i * 0.035) + jitter(`dept:${timeRange}:${region}:${dept}:n`, -1, 2, 0))))
    const rows = Array.from({ length: Math.min(4, Math.max(2, delayed)) }, (_, i) => {
      const reported = !(i === 2 && region === '全市')
      const imageValue = reported ? jitter(`row:${timeRange}:${region}:${i}:image`, 35, 82, 1) : '--'
      const planValue = reported ? jitter(`row:${timeRange}:${region}:${i}:plan`, 62, 94, 1) : '--'
      return {
        project: PROJECT_NAMES[(i + Math.floor(jitter(`row:${timeRange}:${region}:name`, 0, 5, 0))) % PROJECT_NAMES.length],
        dept: DEPTS[i % DEPTS.length],
        arrivalRate: jitter(`row:${timeRange}:${region}:${i}:arrival`, 38, 76, 1),
        progress: reported ? `${Math.round(Number(imageValue))}/${Math.round(Number(planValue))}` : '--/--',
        gap: reported ? round(Number(imageValue) - Number(planValue), 1) : '--',
        reason: reported ? REASONS[i % REASONS.length] : '进度数据缺失',
      }
    })
    rows.sort((a, b) => {
      const av = typeof a.gap === 'number' ? a.gap : Infinity
      const bv = typeof b.gap === 'number' ? b.gap : Infinity
      return av - bv
    })
    datasets.projects[timeRange][region] = {
      text: `项目 ${projectCount} · 滞后 ${delayed} · 资金 ${(fundTotal / 10000).toFixed(1)} 亿 · 已到 ${(fundArrived / 10000).toFixed(1)} 亿 (${arrivalRate}%) · 形象 ${image}% / 计划 ${plan}% · 不含作物`,
      textShort: `项目 ${projectCount} · 滞后 ${delayed} · 资金 ${(fundTotal / 10000).toFixed(1)} 亿 · 到位 ${arrivalRate}%`,
      fundArrived,
      kpiItems: [
        { label: '项目总数', value: projectCount, unit: '个' },
        { label: '滞后项目', value: delayed, unit: '个' },
        { label: '资金到位率', value: arrivalRate, unit: '%' },
        { label: '进度差值', value: gap, unit: 'pp' },
      ],
      progressCategories: rows.map(row => row.project),
      progressSeries: [
        { name: '形象进度', type: 'bar', axis: 0, data: rows.map(row => (typeof row.progress === 'string' && row.progress !== '--/--' ? Number(row.progress.split('/')[0]) : null)) },
        { name: '计划进度', type: 'line', axis: 0, data: rows.map(row => (typeof row.progress === 'string' && row.progress !== '--/--' ? Number(row.progress.split('/')[1]) : null)) },
      ],
      deptCategories: DEPTS.map(d => d.replace(/局$/, '')),
      deptSeries: [
        { name: '资金到位率', type: 'bar', axis: 0, data: deptRates },
        { name: '项目数', type: 'line', axis: 1, data: deptCounts },
      ],
      rows,
    }
  }
}

writeFileSync(OUT, JSON.stringify({ datasets }, null, 2))
console.log(`wrote ${OUT.pathname}`)
console.log(`datasets: ${Object.keys(datasets).length}, regions: ${REGION_KEYS.length}, crops: ${CROP_KEYS.length}, timeRanges: ${Object.keys(TIME_RANGES).length}`)
