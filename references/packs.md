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

完整示例：`examples/flagship-command.json`。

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

显式写了 `theme` / `header.style` / `fx` / `decor` / `motion` 时保留显式值；例如 `theme:{preset:"light-paper"}` 只覆盖主题 preset，其余材质仍来自风格包。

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
