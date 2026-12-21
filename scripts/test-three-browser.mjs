#!/usr/bin/env node
/**
 * three 引擎浏览器回归：hover tooltip、点击下钻写 state、切页实例/相机保持。
 *
 * 零依赖：通过 CDP 真实时间等待页面脚本结果（独立 profile），避免虚拟时间在 WebGL 场景下抖动。
 * 找不到浏览器时跳过（退出码 0），不影响纯 Node 环境/CI。
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { renderHtml } from './render.mjs'
import { findChromes } from './verify.mjs'
import { withCdpPage } from './lib/cdp-shot.mjs'

const INLINE_TEST = `
<script>
(async function () {
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }) }
  function write(value) {
    var pre = document.getElementById('three-test-result');
    if (pre) pre.textContent = JSON.stringify(value);
  }
  try {
    var mapId = 'chart-map-main';
    for (var i = 0; i < 120; i += 1) {
      if (window.__SCREEN_THREE__ && window.__SCREEN_THREE__.get(mapId)) break;
      await sleep(100);
    }
    var host = document.querySelector('.three-map');
    var inst = window.__SCREEN_THREE__ && window.__SCREEN_THREE__.get(mapId);
    var ready = !!(host && host.getAttribute('data-three-ready') === '1' && inst);

    function regionPoint(name) {
      var region = inst.layer.regions.find(function (r) { return String(r.id).indexOf(name) >= 0; });
      if (!region) return null;
      var rect = host.getBoundingClientRect();
      var v = region.center.clone();
      v.y = (inst.manager.get().height || 0) * 0.5;
      v.project(inst.camera);
      return { x: (v.x + 1) / 2 * rect.width + rect.left, y: (-v.y + 1) / 2 * rect.height + rect.top };
    }
    function fire(type, point, buttons) {
      var canvas = host.querySelector('canvas');
      canvas.dispatchEvent(new PointerEvent(type, {
        clientX: point.x, clientY: point.y, bubbles: true, cancelable: true,
        pointerId: 1, pointerType: 'mouse', button: 0, buttons: buttons || 0, view: window,
      }));
    }

    var result = { ready: ready, mode: document.getElementById('three-test-mode').textContent };
    if (!ready) { write(result); return; }

    if (result.mode === 'labels') {
      await sleep(400);
      var layer = host.querySelector('.three-labels');
      var spans = host.querySelectorAll('.three-labels .three-label');
      var visible = [];
      for (var s = 0; s < spans.length; s += 1) {
        if (window.getComputedStyle(spans[s]).display !== 'none') visible.push(spans[s]);
      }
      var hostRect = host.getBoundingClientRect();
      result.labels = {
        hasLayer: !!layer,
        total: spans.length,
        visible: visible.length,
        texts: visible.map(function (el) { return el.textContent; }),
        within: visible.every(function (el) {
          var r = el.getBoundingClientRect();
          return r.left >= hostRect.left - 1 && r.right <= hostRect.right + 1 && r.top >= hostRect.top - 1 && r.bottom <= hostRect.bottom + 1;
        }),
        stats: (window.__SCREEN_THREE_LABELS__ || {})[mapId] || null,
        builtinSprites: ((inst.poiLayer && inst.poiLayer.nodes) || []).filter(function (node) { return !!node.labelMesh; }).length,
        layerPointer: layer ? window.getComputedStyle(layer).pointerEvents : '',
      };
    }
    else if (result.mode === 'drill') {
      var point = regionPoint('广东');
      if (!point) { write({ error: '找不到广东区域' }); return; }
      fire('pointermove', point, 0);
      await sleep(400);
      var tip = document.querySelector('.tm3d-tooltip');
      result.tooltip = !!(tip && tip.textContent.trim() && tip.offsetWidth > 0);
      fire('pointerdown', point, 1);
      fire('pointerup', point, 0);
      await sleep(900);
      result.hash = location.hash;
      result.drilled = /province=/.test(location.hash) && decodeURIComponent(location.hash).indexOf('广东') >= 0;
    }
    else {
      var inst0 = inst;
      var cam0 = inst.camera.position.toArray().join(',');
      var value0 = inst.getRegions().find(function (r) { return String(r.id).indexOf('朝阳') >= 0; }).value;
      var btn = document.querySelector('[data-axis=page][data-value=b]');
      if (!btn) { write({ error: '找不到切页按钮' }); return; }
      btn.click();
      await sleep(500);
      var inst1 = window.__SCREEN_THREE__.get(mapId);
      var value1 = inst1.getRegions().find(function (r) { return String(r.id).indexOf('朝阳') >= 0; }).value;
      result.sameInstance = inst0 === inst1;
      result.cameraStable = inst1.camera.position.toArray().join(',') === cam0;
      result.valueBefore = value0;
      result.valueAfter = value1;
    }
    result.errors = (window.__SCREEN_ERRORS__ || []).slice(0, 3);
    write(result);
  }
  catch (err) {
    write({ error: String(err && err.stack ? err.stack : err) });
  }
})();
</script>`

function threeSpecs() {
  const drill = {
    version: '1.0',
    title: '3D 浏览器测试',
    theme: 'deep-space',
    state: {
      axes: {
        province: { control: 'drill', label: '省', default: '全国', allKey: '全国', fromGeo: true },
      },
    },
    layout: { type: 'row', children: [{
      type: 'map', id: 'map-main', title: '', engine: 'three', drill: 'province',
      three: { height: 3, tilt: 50 },
      regions: [{ name: '广东', value: 90 }, { name: '江苏', value: 70 }, { name: '浙江', value: 60 }],
    }] },
  }
  const segment = {
    version: '1.0',
    title: '3D 切页测试',
    theme: 'deep-space',
    datasets: {
      pages: {
        a: { map: [{ name: '朝阳区', value: 1 }] },
        b: { map: [{ name: '朝阳区', value: 2 }] },
      },
    },
    state: {
      axes: {
        page: { control: 'segment', label: '页', default: 'a', options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] },
      },
    },
    layout: { type: 'row', children: [{
      type: 'map', id: 'map-main', title: '', engine: 'three',
      scope: 'province', province: '北京', bind: { regions: 'pages.{page}.map' },
      three: { height: 3, tilt: 50 },
    }] },
  }
  const label = {
    version: '1.0',
    title: '3D 标注测试',
    theme: 'deep-space',
    layout: { type: 'row', children: [{
      type: 'map', id: 'map-main', title: '', engine: 'three', scope: 'province', province: '北京',
      three: { height: 3, tilt: 50, poi: { label: { text: '{name}', fontSize: 12 } } },
      regions: [{ name: '朝阳区', value: 88 }, { name: '海淀区', value: 84 }],
      points: [
        { name: '延庆', lng: 115.97, lat: 40.46, value: 74 },
        { name: '密云', lng: 116.84, lat: 40.38, value: 86 },
        { name: '朝阳', lng: 116.48, lat: 39.92, value: 81 },
      ],
      callout: [{ name: '朝阳重点', lng: 116.48, lat: 39.92, text: '重点区域', value: 72 }],
    }] },
  }
  return { drill, segment, label }
}

async function runPage(chrome, dir, name, mode) {
  const html = renderHtml(threeSpecs()[name])
  const body = html.html.replace('</body>',
    `<div id="three-test-mode" hidden>${mode}</div><pre id="three-test-result" hidden></pre>${INLINE_TEST}</body>`)
  const file = path.join(dir, `${name}.html`)
  fs.writeFileSync(file, body)
  const url = pathToFileURL(file).href
  const raw = await withCdpPage({ chrome, url, width: 1600, height: 900, timeoutMs: 30000 }, async ({ evaluate, sleep }) => {
    const deadline = Date.now() + 28000
    while (Date.now() < deadline) {
      const text = await evaluate(`(document.getElementById('three-test-result') || {}).textContent || ''`)
      if (text && String(text).trim()) return String(text)
      await sleep(100)
    }
    throw new Error(`${name}: 交互测试结果为空（页面脚本未执行完）`)
  })
  return JSON.parse(raw)
}

async function main() {
  const chromes = findChromes()
  if (!chromes.length) {
    console.log('· 跳过 three 浏览器交互测试（未找到 Chrome/Chromium，可用 CHROME_PATH 指定）')
    return 0
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'screen-three-browser-'))
  try {
    let lastError = null
    for (const chrome of chromes) {
      try {
        const drill = await runPage(chrome, dir, 'drill', 'drill')
        if (!drill.ready) throw new Error(`drill: 地图未就绪 ${JSON.stringify(drill)}`)
        if (!drill.tooltip) throw new Error(`drill: hover tooltip 未出现 ${JSON.stringify(drill)}`)
        if (!drill.drilled) throw new Error(`drill: 点击未写入 state ${JSON.stringify(drill)}`)

        const segment = await runPage(chrome, dir, 'segment', 'segment')
        if (!segment.ready) throw new Error(`segment: 地图未就绪 ${JSON.stringify(segment)}`)
        if (!segment.sameInstance) throw new Error(`segment: 切页重建了地图实例 ${JSON.stringify(segment)}`)
        if (!segment.cameraStable) throw new Error(`segment: 切页后相机变化 ${JSON.stringify(segment)}`)
        if (Number(segment.valueAfter) === Number(segment.valueBefore)) {
          throw new Error(`segment: 切页后数据未更新 ${JSON.stringify(segment)}`)
        }

        const label = await runPage(chrome, dir, 'label', 'labels')
        if (!label.ready) throw new Error(`label: 地图未就绪 ${JSON.stringify(label)}`)
        if (!label.labels?.hasLayer || label.labels?.visible < 2) {
          throw new Error(`label: DOM 标注层未渲染 ${JSON.stringify(label.labels)}`)
        }
        if (!label.labels.texts.includes('延庆') || !label.labels.texts.includes('重点区域')) {
          throw new Error(`label: 标注文案缺失 ${JSON.stringify(label.labels.texts)}`)
        }
        if (label.labels.builtinSprites !== 0) {
          throw new Error(`label: 内置 3D 精灵标签未关闭（会与 DOM 标注重叠）${label.labels.builtinSprites}`)
        }
        if (!label.labels.within) throw new Error('label: 标注越出地图容器（未做边缘收边）')
        if (label.labels.layerPointer !== 'none') throw new Error(`label: 标注层应不拦截交互 ${label.labels.layerPointer}`)
        if (!label.labels.stats || Number(label.labels.stats.hidden) < 1) {
          throw new Error(`label: 同位置标签未做碰撞避让 ${JSON.stringify(label.labels.stats)}`)
        }
        console.log(`✓ three 浏览器交互（hover / 点击下钻 / 切页相机保持 / DOM 标注收边避让）· ${path.basename(chrome)}`)
        return 0
      }
      catch (e) {
        lastError = e
      }
    }
    throw lastError || new Error('浏览器测试失败')
  }
  finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

main()
  .then((code) => process.exit(code))
  .catch((e) => {
    console.error(`✗ three 浏览器交互：${e.message}`)
    process.exit(1)
  })
