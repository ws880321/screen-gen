#!/usr/bin/env node
/**
 * 把 DataV GeoAtlas 的省级地市边界（window.__PROVINCE_GEO__["<adcode>"]=...）
 * 精简成 screen-gen 内置的 assets/provinces/<adcode>.json + index.json。
 *
 * 精简只做三件事：坐标压到 4 位小数（约 11m 精度）、properties 只留
 * name/adcode/level/cp、输出紧凑 JSON。地名与层级不改，下钻时仍按全称匹配。
 *
 * Usage:
 *   node scripts/tools/prepare-geo.mjs --src ../aiTest/yuanjing-compare/handmade/geo
 *   node scripts/tools/prepare-geo.mjs --src <dir> --out assets/provinces
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PROVINCE_ADCODES, cityShortName, normalizeProvince } from '../lib/map-names.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const DEFAULT_OUT = path.resolve(HERE, '../../assets/provinces')
const SHORT_BY_ADCODE = Object.fromEntries(
  Object.entries(PROVINCE_ADCODES).map(([short, adcode]) => [adcode, short]),
)

function parseArgs(argv) {
  const out = { src: null, out: DEFAULT_OUT }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--src') out.src = argv[++i]
    else if (arg === '--out') out.out = path.resolve(argv[++i])
    else if (arg === '--help' || arg === '-h') {
      console.log('Usage: node scripts/tools/prepare-geo.mjs --src <geo dir> [--out <dir>]')
      process.exit(0)
    }
  }
  if (!out.src) {
    console.error('缺少 --src（存放 <adcode>.js 的目录）')
    process.exit(2)
  }
  return out
}

function roundNumbers(value) {
  if (typeof value === 'number') return Math.round(value * 1e4) / 1e4
  if (Array.isArray(value)) return value.map(roundNumbers)
  return value
}


function readGeoFile(file) {
  const text = fs.readFileSync(file, 'utf8')
  const marker = text.match(/__PROVINCE_GEO__\["(\d+)"\]=/)
  if (!marker) throw new Error(`${path.basename(file)}: 没找到 __PROVINCE_GEO__ 赋值`)
  let raw = text.slice(marker.index + marker[0].length).trim()
  if (raw.endsWith(';')) raw = raw.slice(0, -1)
  return { adcode: marker[1], geo: JSON.parse(raw) }
}

function compactGeo(geo, adcode) {
  const features = (geo.features || []).map(feature => {
    const props = feature.properties || {}
    const center = Array.isArray(props.centroid)
      ? props.centroid
      : Array.isArray(props.center) ? props.center : null
    return {
      type: 'Feature',
      properties: {
        name: props.name,
        adcode: props.adcode,
        level: props.level,
        ...(center ? { cp: roundNumbers(center) } : {}),
      },
      geometry: {
        type: feature.geometry?.type,
        coordinates: roundNumbers(feature.geometry?.coordinates),
      },
    }
  })
  return { type: 'FeatureCollection', features, adcode: Number(adcode) }
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  const srcDir = path.resolve(args.src)
  const files = fs.readdirSync(srcDir).filter(name => /^\d{6}\.js$/.test(name)).sort()
  if (!files.length) {
    console.error(`${srcDir} 下没有 <adcode>.js 文件`)
    process.exit(2)
  }
  fs.mkdirSync(args.out, { recursive: true })

  const index = {}
  const problems = []
  let features = 0

  for (const file of files) {
    const { adcode, geo } = readGeoFile(path.join(srcDir, file))
    const short = SHORT_BY_ADCODE[adcode]
    if (!short) {
      problems.push(`${file}: 未知 adcode ${adcode}，已跳过`)
      continue
    }
    const provinceFull = normalizeProvince(short)
    const compact = compactGeo(geo, adcode)
    if (!compact.features.length) {
      problems.push(`${file}: 没有 feature，已跳过`)
      continue
    }
    const level = compact.features[0].properties.level === 'district' ? 'district' : 'city'
    const seen = new Map()
    const cities = compact.features.map(feature => {
      const name = feature.properties.name
      const cityShort = cityShortName(name)
      if (seen.has(cityShort)) {
        problems.push(`${file}: 简称「${cityShort}」重复（${seen.get(cityShort)} / ${name}）`)
      }
      seen.set(cityShort, name)
      return { adcode: feature.properties.adcode, name, short: cityShort }
    })
    fs.writeFileSync(path.join(args.out, `${adcode}.json`), JSON.stringify(compact))
    index[adcode] = {
      adcode,
      name: short,
      full: provinceFull,
      level,
      features: compact.features.length,
      cities,
    }
    features += compact.features.length
  }

  fs.writeFileSync(path.join(args.out, 'index.json'), JSON.stringify(index, null, 2))
  const size = fs.readdirSync(args.out)
    .reduce((sum, name) => sum + fs.statSync(path.join(args.out, name)).size, 0)
  console.log(`已生成 ${Object.keys(index).length} 个省级地市包，${features} 个 feature，共 ${(size / 1024 / 1024).toFixed(2)} MB`)
  if (problems.length) {
    console.warn(`\n需要注意：\n- ${problems.join('\n- ')}`)
  }
}

main()
