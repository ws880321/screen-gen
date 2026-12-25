# StylePack × ScenePack 与 Director 巡演

高层策展预设：用两个字段选完整风格和构图，用 `director` 编排演示节奏。所有预设只映射到现有字段，不写 CSS/JS，显式字段始终优先。

## 1. 推荐写法

```json
{
  "version": "1.0",
  "title": "华东区域综合运行指挥中心",
  "stylePack": "hologram-command",
  "scene": "city-command-hero",
  "director": { "dwell": 3200, "loop": true },
  "layout": "auto",
  "widgets": [...]
}
```

完整示例：`examples/flagship-command.json`（全息指挥 + 巡演）、`examples/flagship-command-2.json`（`navy-cyan-grid` + `layers` 自由构图 + `art` 数据艺术层 + 2.5D 场景 + 光束氛围 + 导览，旗舰 2.0）、`examples/flagship-hud.json`（`navy-cyan-grid + city-command-hero`，自动布局）、`examples/flagship-light.json`（`light-bi-clean + executive-bento`，浅色 BI 简报）。

## 2. StylePack（怎么长）

| id | 名称 | 主题/材质 | 头部 | 舞台/动效 |
|---|---|---|---|---|
| `hologram-command` | 全息指挥中心 | deep-space + hologram + hud | classic 经典头部 | grid + scan |
| `orbit-core` | 深空轨道中枢 | violet + neon + glass | line-glow | star + scan |
| `industrial-twin` | 工业数字孪生 | industrial-energy + industrial + industrial | auto（metal） | mechanical + brush |
| `city-one-map` | 城市一张图 | carbon-green-energy + terrain + glass | line-glow | grid + brush |
| `launch-stage` | 科技发布会 | graphite-green + neon + minimal | line-glow | none + scan |
| `editorial-paper` | 轻奢数据编辑风 | light-paper + paper + print | light-clean | none + fade |
| `gov-blue` | 政务蓝（2456） | light-business + light + glass | wing | grid + fade |
| `mech-tech-blue` | 机械科技蓝（2456） | deep-space + sandbox + industrial | hud-frame | mechanical + scan |
| `stage-violet-gold` | 舞台紫金（2456） | violet + neon-grid + glass | chevron | star + scan |
| `biz-amber-gold` | 商务琥珀金（2456） | deep-blue-gold + industrial + hud | bevel-ribbon | grid + brush |
| `eco-scene-teal` | 环保实景青（2456） | carbon-green-energy + terrain + glass | line-glow | grid + brush |
| `hud-cyan-linear` | 线性 HUD 青（2456） | deep-sea-cyan + hologram + hud | hud-frame | grid + scan |
| `twin-indigo` | 2.5D 智算孪生 | indigo-orange + sandbox + hud | hud-frame | mechanical + scan |
| `twin-teal-violet` | 2.5D 能源孪生 | teal-violet + hologram + glass | chevron | grid + scan |
| `light-bi-clean` | 浅色 BI 简报 | light-bi + dots + print | chevron | grid + fade |
| `navy-cyan-grid` | 暗蓝青紫网格 | navy-cyan + neon-grid + hud | hud-frame | grid + scan |
| `editorial-ink` | 墨韵报刊 | editorial-ink + paper + print | light-clean | none + fade |
| `swiss-grid` | 瑞士网格 | swiss-grid + light + minimal | light-clean | none + fade |
| `ink-wash` | 东方水墨 | ink-wash + paper + minimal | light-clean | none + fade |
| `dark-luxury` | 深色奢华 | dark-luxury + industrial + minimal | metal | none + fade |
| `blueprint` | 技术蓝图 | blueprint + neon + minimal | line-glow | grid + scan |

显式写了 `theme` / `header.style` / `fx` / `decor` / `motion` 时保留显式值；例如 `theme:{preset:"light-paper"}` 只覆盖主题 preset，其余材质仍来自风格包。

**模板已迁移到 StylePack × ScenePack**：`templates/` 下 17 个模板现在通过 `stylePack` / `scene` 驱动主题、头部、材质、地图皮肤与动效（`bento`/`group-command` → `gov-blue`，`carbon-command` → `eco-scene-teal`，`comparison` → `editorial-paper`，`datacenter-2.5d` → `twin-indigo`，`energy-station-2.5d` → `twin-teal-violet`，`light-bi-park` → `light-bi-clean`，`detail`/`rail` → `industrial-twin`，`operations`/`hero-rails`/`video-panel` → `hologram-command`，`hero-media` → `launch-stage`，`tech-command`/`three-command` → `mech-tech-blue`，`three-stage-hud` → `hud-cyan-linear`，`twin-overlay` → `editorial-paper`）；需要局部覆写时再写显式字段。

## 3. ScenePack（怎么排）

| id | 名称 | 优先自动布局配方 | 默认头部 |
|---|---|---|---|
| `city-command-hero` | 城市指挥主视觉 | map-hero → map-center → ops-command | center |
| `regional-command` | 区域运行指挥 | ops-command → map-center → business-overview | center |
| `executive-bento` | 经营总览便当格 | bento → business-overview → chart-matrix | left |
| `editorial-report` | 编辑风汇报 | editorial-split → business-overview | left |
| `digital-twin-stage` | 数字孪生舞台 | isometric → map-hero → hero-orbit | center |
| `globe-stage` | 全球业务舞台 | globe-hero → hero-orbit | center |
| `image-stage` | 影像主视觉舞台 | image-hero → hero-orbit | center |
| `launch-reveal` | 发布会揭示 | hero-orbit → image-hero → isometric → editorial-split → business-overview | center |
| `chart-briefing` | 图表简报 | chart-matrix → business-overview | center |

ScenePack 只在 `layout:"auto"` / 省略 layout 时给优先配方加权；显式 `layout` 对象与 `--layout <id>` 仍然优先。组件集合与优先配方不匹配时按现有配方得分兜底。

## 3.5 氛围层与字体角色

- 顶层 `atmosphere: { preset: "beam" | "vignette" | "grid" | "aurora" | "editorial", intensity?: number }` 注入纯 CSS 舞台氛围层（仅配置时注入，不影响旧产物字节）。
- 主题对象可选 `fontDisplay` / `fontNum` / `fontBody` / `fontSerif` 覆盖字体族 CSS 变量；离线自定义字体仍用 `fonts[]` 内联 WOFF/TTF 子集。

## 4. Director / 巡演

```json
{
  "director": {
    "dwell": 3600,
    "loop": true,
    "autoStart": false,
    "beats": [
      { "state": { "view": "overview" }, "caption": "区域总览", "highlight": "map-main" },
      { "state": { "view": "alert" }, "caption": "告警聚焦", "highlight": "list-alerts" }
    ]
  }
}
```

- 不写 `beats` 时按主 state 轴（优先 `nav:"center"` / `page`）自动生成节拍；也可显式写 `beats[].state` 指定轴取值。
- 每拍字段：`state`（轴名→值）、`caption`/`title`（字幕）、`highlight`/`focus`（高亮组件 id）、`dwell`（800–30000ms）。
- 触发方式：`index.html?tour`、`index.reel.html`，或 `director.autoStart:true`；`render --reel` 自动产出 `<name>.reel.html`（默认 `index.reel.html`），不改变 `index.html`。
- 运行控制：控制条支持上一节/播放暂停/下一节/退出；键盘 `←` / `→` 切换、空格暂停、`Esc` 退出；退出恢复进入巡演前的状态。
- 静态屏也可写 `beats`（只用 `caption` + `highlight`，不需要 state）。
- `?still`、`prefers-reduced-motion` 下不创建/不播放巡演；普通页面不内联巡演运行时与样式。

## 设计导演（多候选）

同一份 `screen.json` 可用 `node scripts/director.mjs <screen.json> --out dist/director --packs hologram-command,editorial-ink,swiss-grid`（或 `npm run director -- ...`）本地生成多套风格候选：布局/数据不变，按 StylePack 覆盖主题/动效/装饰/头部；自动布局屏可加 `--layouts ops-command,bento,chart-matrix` 按配方轮换产生多布局候选。`--no-screenshot` 只出 HTML；默认有 Chrome 时截图并用探针 P0 + 正向视觉分排序。外部视觉评审为可插拔适配器：设置 `SCREEN_VISION_REVIEW_URL`（可选 `SCREEN_VISION_REVIEW_TOKEN` / `SCREEN_VISION_REVIEW_MODEL`）或 `--vision-review` 后每张候选截图 POST 一次，响应支持 `{score,issues,notes}` 或 OpenAI chat content JSON；未配置/失败/超时回退本地评分并在 `summary.json` 标注 `vision.source=local|external|local-fallback`。候选生成由本地编译器完成，不重复消耗模型文本 token。
