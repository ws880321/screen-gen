#!/usr/bin/env node
/**
 * 人口大屏 BFF（零依赖）：
 * - 实现 PRD 的 8 个取数接口（/api/population/*）
 * - 提供 /api/dashboard/snapshot，把接口结果聚合成 screen-gen 的 datasets
 *
 * 用法：
 *   node server/bff.mjs [--port 9000]
 *
 * 真实上线时把 readDatasets() 换成 8 个业务接口的 fetch + 字段映射即可；
 * 下游 screen-gen live gateway 只依赖 /api/dashboard/snapshot 的 datasets 形状。
 */

import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '..')
const YEARS = Array.from({ length: 10 }, (_, i) => 2015 + i)
const METRICS = ['totalPopulation', 'naturalGrowthRate']

const FIELDS = [
  ['totalPopulation', '年末总人口', '万人'],
  ['birthRate', '人口出生率', '‰'],
  ['deathRate', '人口死亡率', '‰'],
  ['naturalGrowthRate', '人口自然增长率', '‰'],
  ['urbanizationRate', '城镇化率', '%'],
]

const REGION_CODES = {
  全国: '000000',
  北京: '110000', 天津: '120000', 河北: '130000', 山西: '140000', 内蒙古: '150000',
  辽宁: '210000', 吉林: '220000', 黑龙江: '230000', 上海: '310000', 江苏: '320000',
  浙江: '330000', 安徽: '340000', 福建: '350000', 江西: '360000', 山东: '370000',
  河南: '410000', 湖北: '420000', 湖南: '430000', 广东: '440000', 广西: '450000',
  海南: '460000', 重庆: '500000', 四川: '510000', 贵州: '520000', 云南: '530000',
  西藏: '540000', 陕西: '610000', 甘肃: '620000', 青海: '630000', 宁夏: '640000',
  新疆: '650000',
}

const DEFINITIONS = [
  ['totalPopulation', '年末总人口', '万人', '年末常住总人口'],
  ['birthRate', '人口出生率', '‰', '年内出生人口 ÷ 年平均常住人口'],
  ['deathRate', '人口死亡率', '‰', '年内死亡人口 ÷ 年平均常住人口'],
  ['naturalGrowthRate', '人口自然增长率', '‰', '出生率 − 死亡率，接口直接返回'],
  ['urbanizationRate', '城镇化率', '%', '城镇常住人口 ÷ 常住总人口，接口直接返回'],
  ['ageGroupRatio', '年龄段人口占比', '%', '该年龄段人口 ÷ 常住总人口，三段合计 100%'],
  ['ageGroupRatioChange', '年龄段占比同比增减', '百分点', '本年度占比 − 上一年度占比'],
  ['peakYear / firstNegativeYear', '总人口峰值与自然增长率转负', '年 / 万人 / ‰', '近十年序列最大值与首次小于 0 的年份'],
]

function readDatasets() {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'data.json'), 'utf8')).datasets
}

function regionList(datasets) {
  const provinces = Object.keys(datasets.indicators).filter(name => name !== '全国')
  return ['全国', ...provinces].map((region) => {
    const missingYears = YEARS.filter((year) => {
      const row = datasets.indicators[region]?.[year]
      return !row || row.totalPopulation == null
    })
    return {
      region,
      regionCode: REGION_CODES[region] || '',
      level: region === '全国' ? 'national' : 'province',
      hasData: missingYears.length < YEARS.length,
      missingYears,
    }
  })
}

function indicatorItems(datasets, region, year) {
  const row = datasets.indicators?.[region]?.[year]
  if (!row) return []
  return FIELDS.map(([field, name, unit]) => ({
    field,
    name,
    value: row[field] === undefined ? null : row[field],
    unit,
  }))
}

function trendOf(datasets, region) {
  const source = datasets.trend?.[region]
  const categories = source?.categories || []
  const pop = source?.series?.find(item => item.name === '年末总人口')?.data || []
  const rate = source?.series?.find(item => item.name === '自然增长率')?.data || []
  const series = categories.map((year, index) => ({
    year: Number(year),
    totalPopulation: pop[index] === undefined ? null : pop[index],
    naturalGrowthRate: rate[index] === undefined ? null : rate[index],
  }))
  let peak = null
  let negative = null
  for (const item of series) {
    if (item.totalPopulation != null && (!peak || item.totalPopulation > peak.totalPopulation)) peak = item
    if (negative == null && item.naturalGrowthRate != null && item.naturalGrowthRate < 0) negative = item
  }
  return {
    region,
    series,
    summary: {
      peakYear: peak ? peak.year : null,
      peakValue: peak ? peak.totalPopulation : null,
      firstNegativeYear: negative ? negative.year : null,
      firstNegativeValue: negative ? negative.naturalGrowthRate : null,
    },
  }
}

function mapOf(datasets, year, metric) {
  const entry = datasets.mapByMetric?.[year]?.[metric]
  const regions = (entry?.regions || []).map(item => ({
    region: item.name,
    totalPopulation: item.fields?.totalPopulation ?? null,
    naturalGrowthRate: item.fields?.naturalGrowthRate ?? null,
    hasData: item.value != null,
  }))
  return { year, metric, regions }
}

function ageOf(datasets, year, region) {
  const entry = datasets.age?.[region]?.[year]
  const items = (entry?.metricsItems || []).map(item => ({
    ageGroup: item.label,
    ageGroupRatio: item.value,
    ageGroupRatioChange: item.delta === undefined ? null : item.delta,
  }))
  return { year, region, items }
}

function annualOf(datasets, region) {
  return datasets.annual?.[region]?.rows || []
}

function turningOf(datasets, region) {
  const trend = trendOf(datasets, region)
  return {
    ...trend.summary,
    items: trend.series.map(item => ({
      ...item,
      isPeak: item.year === trend.summary.peakYear,
      isFirstNegative: item.year === trend.summary.firstNegativeYear,
    })),
  }
}

function rankingOf(datasets, year) {
  const regions = mapOf(datasets, year, 'totalPopulation').regions
    .filter(item => item.totalPopulation != null)
    .sort((a, b) => b.totalPopulation - a.totalPopulation)
    .slice(0, 5)
    .map((item, index) => ({ rank: index + 1, region: item.region, totalPopulation: item.totalPopulation }))
  const rates = mapOf(datasets, year, 'naturalGrowthRate').regions
    .filter(item => item.naturalGrowthRate != null)
    .sort((a, b) => b.naturalGrowthRate - a.naturalGrowthRate)
    .slice(0, 5)
    .map((item, index) => ({ rank: index + 1, region: item.region, naturalGrowthRate: item.naturalGrowthRate }))
  return { totalPopulationTop: regions, naturalGrowthRateTop: rates }
}

function definitions() {
  return DEFINITIONS.map(([field, name, unit, definition]) => ({
    field,
    name,
    unit,
    definition,
    dimensions: field.includes('age') ? ['year', 'ageGroup'] : ['year', 'region'],
    timeGranularity: '年度',
    sourceApis: field.includes('age') ? ['/api/population/age-structure']
      : field.includes('peak') ? ['/api/population/trend']
        : ['/api/population/indicators', '/api/population/annual-metrics'],
    displayComponents: [],
  }))
}

function refreshStatus() {
  return {
    refreshes: Array.from({ length: 8 }, (_, index) => {
      const time = new Date(Date.now() - index * 300000).toISOString()
      return {
        refreshTime: time,
        status: 'success',
        durationMs: 120 + index * 7,
        failedApis: [],
        message: '刷新成功',
      }
    }),
  }
}

/** 把 data.json 的 datasets 作为 mock 源，补上 sumText 后作为聚合快照返回。 */
function buildSnapshot(datasets) {
  const snapshot = JSON.parse(JSON.stringify(datasets))
  for (const [region, byYear] of Object.entries(snapshot.age || {})) {
    for (const [year, entry] of Object.entries(byYear || {})) {
      const items = entry.metricsItems || []
      if (!items.length) {
        entry.sumText = ''
        continue
      }
      const sum = items.reduce((total, item) => total + (Number(item.value) || 0), 0)
      entry.sumText = Math.abs(sum - 100) <= 0.1
        ? `占比合计 ${sum.toFixed(1)}% · 校验通过`
        : `占比合计异常：${sum.toFixed(1)}%（偏离 100% 超过 ±0.1%）`
    }
    void region
  }
  return { datasets: snapshot }
}

function sendJson(res, value, status = 200) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(value))
}

function envelope(data, meta) {
  return { code: 0, message: 'ok', data, meta }
}

export function createBff(options = {}) {
  const datasets = options.datasets || readDatasets()
  const server = http.createServer((req, res) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)
      const q = url.searchParams
      const year = Number(q.get('year')) || 2024
      const region = q.get('region') || '全国'
      const metric = METRICS.includes(q.get('metric')) ? q.get('metric') : 'totalPopulation'
      const updatedAt = new Date().toISOString()
      let data

      switch (url.pathname) {
        case '/api/dashboard/snapshot':
          sendJson(res, buildSnapshot(datasets))
          return
        case '/api/population/indicators':
          data = { year, region, items: indicatorItems(datasets, region, year) }
          break
        case '/api/population/trend':
          data = trendOf(datasets, region)
          break
        case '/api/population/map':
          data = mapOf(datasets, year, metric)
          break
        case '/api/population/age-structure':
          data = ageOf(datasets, year, region)
          break
        case '/api/population/annual-metrics':
          data = { rows: annualOf(datasets, region) }
          break
        case '/api/population/years':
          data = { defaultYear: 2024, years: YEARS.map(item => ({ year: item, available: true })) }
          break
        case '/api/population/turning-points':
          data = turningOf(datasets, region)
          break
        case '/api/population/map/ranking':
          data = rankingOf(datasets, year)
          break
        case '/api/population/regions':
          data = { regions: regionList(datasets) }
          break
        case '/api/population/metric-definitions':
          data = { items: definitions() }
          break
        case '/api/population/refresh-status':
          data = refreshStatus()
          break
        default:
          sendJson(res, { code: 404, message: 'not found', data: null }, 404)
          return
      }
      sendJson(res, envelope(data, { year, region, updatedAt }))
    }
    catch (error) {
      sendJson(res, { code: 500, message: error.message, data: null }, 500)
    }
  })
  return { server, datasets, buildSnapshot }
}

function main() {
  const args = process.argv.slice(2)
  let port = 9000
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--port') port = Number(args[++i]) || 9000
    else if (args[i] === '-h' || args[i] === '--help') {
      console.log('用法：node server/bff.mjs [--port 9000]')
      return
    }
  }
  const { server } = createBff()
  server.listen(port, '127.0.0.1', () => {
    console.log(`人口大屏 BFF：http://127.0.0.1:${port}`)
    console.log(`8 个接口：/api/population/*`)
    console.log(`聚合快照：/api/dashboard/snapshot`)
  })
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedDirectly) main()
