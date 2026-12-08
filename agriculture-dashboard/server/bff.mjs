/**
 * 杭州一县一品农业调度 · 本地 BFF（零依赖）
 *
 * 把 data.json 的模拟数据按详细设计的 12 个接口路径暴露出来，
 * 并提供 /api/dashboard/snapshot 供 screen-gen live 网关整体重建。
 * 真实上线时把 readDatasets() 换成业务接口 fetch + 字段映射即可。
 */
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = path.dirname(fileURLToPath(import.meta.url))
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, '..', 'data.json'), 'utf8'))
const DATASETS = DATA.datasets || {}
const AS_OF = '2026-12-08 11:20'
const DEFAULTS = { timeRange: '本月', crop: '全部', region: '全市' }

function query(url) {
  const q = new URL(url, 'http://localhost').searchParams
  return {
    timeRange: q.get('timeRange') || DEFAULTS.timeRange,
    crop: q.get('crop') || DEFAULTS.crop,
    region: q.get('region') || DEFAULTS.region,
  }
}

function at(obj, keys, fallback = null) {
  let cur = obj
  for (const key of keys) {
    if (cur == null || typeof cur !== 'object' || !(key in cur)) return fallback
    cur = cur[key]
  }
  return cur
}

function json(res, status, body) {
  const text = JSON.stringify(body)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(text),
  })
  res.end(text)
}

export function createBff() {
  return http.createServer((req, res) => {
    try {
      if (req.method !== 'GET') return json(res, 405, { error: 'method_not_allowed' })
      const pathname = new URL(req.url, 'http://localhost').pathname
      const { timeRange, crop, region } = query(req.url)

      if (pathname === '/api/screen/filters/options') {
        return json(res, 200, {
          timeRanges: Object.keys(DATASETS.kpi || {}),
          crops: Object.keys(at(DATASETS.kpi, [timeRange], {})),
          regions: Object.keys(at(DATASETS.kpi, [timeRange, crop], {})),
          dataUpdatedAt: AS_OF,
        })
      }
      if (pathname === '/api/screen/overview/kpi') {
        return json(res, 200, { ...at(DATASETS.kpi, [timeRange, crop, region], {}), dataUpdatedAt: AS_OF })
      }
      if (pathname === '/api/screen/overview/region-map') {
        return json(res, 200, { ...at(DATASETS.mapDistricts, [timeRange, crop], { regions: [] }), dataUpdatedAt: AS_OF })
      }
      if (pathname === '/api/screen/crop/detail') {
        return json(res, 200, { ...at(DATASETS.cropDetail, [timeRange, crop, region], { items: [] }), dataUpdatedAt: AS_OF })
      }
      if (pathname === '/api/screen/crop/brands') {
        return json(res, 200, { ...at(DATASETS.brands, [timeRange, crop, region], { rows: [] }), dataUpdatedAt: AS_OF })
      }
      if (pathname === '/api/screen/trend/yield-price') {
        return json(res, 200, { ...at(DATASETS.trend, [crop, region], {}), dataUpdatedAt: AS_OF })
      }
      if (pathname === '/api/screen/machinery/daily') {
        return json(res, 200, { ...at(DATASETS.machinery, [crop, region], {}), dataUpdatedAt: AS_OF })
      }
      if (pathname === '/api/screen/machinery/ranking') {
        return json(res, 200, { ...at(DATASETS.machineryRankAll, [crop], { items: [] }), dataUpdatedAt: AS_OF })
      }
      if (pathname === '/api/screen/weather/warnings') {
        return json(res, 200, { ...at(DATASETS.warnings, [crop, region], { rows: [] }), dataUpdatedAt: AS_OF })
      }
      if (pathname === '/api/screen/projects/overview') {
        return json(res, 200, { ...at(DATASETS.projects, [timeRange, region], {}), dataUpdatedAt: AS_OF })
      }
      if (pathname === '/api/screen/projects/fund-by-dept') {
        const p = at(DATASETS.projects, [timeRange, region], {})
        return json(res, 200, { categories: p.deptCategories || [], series: p.deptSeries || [], dataUpdatedAt: AS_OF })
      }
      if (pathname === '/api/screen/projects/delay-list') {
        return json(res, 200, { items: at(DATASETS.projects, [timeRange, region, 'rows'], []), total: at(DATASETS.projects, [timeRange, region, 'rows'], []).length, dataUpdatedAt: AS_OF })
      }
      if (pathname === '/api/dashboard/snapshot') {
        return json(res, 200, { datasets: DATASETS, dataUpdatedAt: AS_OF, dataStatus: { asOf: AS_OF, versionLabel: '模拟数据', sources: ['杭州市农业农村局（模拟）'] } })
      }
      return json(res, 404, { error: 'not_found', path: pathname })
    }
    catch (error) {
      return json(res, 500, { error: String(error?.message || error) })
    }
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const portIndex = process.argv.indexOf('--port')
  const port = Number(portIndex >= 0 ? process.argv[portIndex + 1] : process.env.PORT || 9000)
  createBff().listen(port, '127.0.0.1', () => {
    console.log(`agriculture BFF listening on http://127.0.0.1:${port}`)
    console.log('  GET /api/screen/filters/options?timeRange=本月&crop=全部&region=全市')
    console.log('  GET /api/dashboard/snapshot')
  })
}
