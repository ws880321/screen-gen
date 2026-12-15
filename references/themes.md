# 主题

主题只控制颜色与字体；排版由布局决定。默认 `deep-space`。

## 预设

| id | 名称 | 模式 | 适合 |
|----|------|------|------|
| `deep-space` | 深空科技 | 深色 | 通用大屏、运维、数据中台（默认） |
| `deep-sea-cyan` | 深海青 | 深色 | 水务、海洋、物流、需要青蓝+橙红告警的科技屏 |
| `gov-steady` | 政务稳重 | 深色 | 政务、统计、汇报、正式场合 |
| `industrial-energy` | 工业能源 | 深色 | 制造、能源、设备、夜间监控 |
| `carbon-green-energy` | 低碳能源绿 | 深色 | 环保、双碳、新能源、生产 |
| `red-black` | 红黑应急 | 深色 | 应急、军工、告警指挥（红只做强调） |
| `violet` | 紫曜科技 | 深色 | 发布会、科技产品、品牌总览 |
| `graphite-green` | 石墨灰绿 | 深色 | 极简科技、设计系统、低装饰多面板 |
| `deep-blue-gold` | 深蓝鎏金 | 深色 | 行业套屏、金色选中态、模块导航 |
| `light-business` | 浅色商务 | 浅色 | 白天会议室、政务、汇报投屏 |
| `light-ocean` | 浅海蓝 | 浅色 | 水务、海洋、物流、清新浅蓝大屏 |
| `light-paper` | 纸感编辑 | 浅色 | 汇报、编辑风、结论优先的浅色屏 |
| `light-industrial` | 浅灰工业 | 浅色 | 工业、制造、设备、浅色监控 |

选择原则：

- **按行业选底色**，不要所有大屏都用深空蓝；行业与预设的速查表见 `SKILL.md` 的「先定主题」。
- **连续生成时换主题**：同一次任务做多张屏、或复制上一张屏的 spec 起步时，除非行业完全相同，不要沿用同一个 `preset`。
- 告警类不要整屏红；红色只留给异常指标，用作点缀色。
- 会议室投屏优先 `light-business` 或 `gov-steady`；值班室优先深色。
- 一个屏只用一个主题，不要混搭。

## 视觉语言（chrome）

主题对象可附加 `chrome`，只换面板骨架，不改配色：

```json
{ "theme": { "preset": "deep-space", "chrome": "hud" } }
```

- `classic`（默认）：圆角玻璃面板 + 静态内框，四角标只在主面板出现。
- `hud`：顶部斜切翼板、中央梯形光台；面板切角、四角括号、斜切编号铭牌、菱形标题锚点与右侧刻度轨；KPI 带底部光台基座。全部是 CSS 伪元素，不增加 DOM；浅色主题自动降强度。

字符串形式的 `theme`（如 `"deep-space"`）固定为 `classic`；要 `hud` 时写成主题对象。

## 旧 id 别名

旧版主题 id 仍可写入 spec，校验会接受，但产物一律写新 id：

| 旧 id | 解析到 |
|-------|--------|
| `tech-blue` / `ocean` / `crimson` | `deep-space` |
| `navy-gold` | `gov-steady` |
| `amber` / `graphite` | `industrial-energy` |
| `emerald` | `carbon-green-energy` |
| `light` | `light-business` |

新写的 spec 直接用上表的 13 个 id；`violet` 已是独立预设，不再解析到 `deep-space`。

## 主题 token 2.0

v7 起每套预设都带成套视觉 token：

- 图表色板 10 色（`colors`），语义色 `ok / bad / warn / info / neutral` 独立于系列色。
- `family`：`dark-command` / `light-editorial` / `digital-twin`。
- `mapSkin`：默认地图皮肤（`neon` / `terrain` / `glass` / `light` / `paper` / `industrial` / `hologram` / `alert`）。
- `titleBar`：该主题推荐的标题栏风格（`banner-wing` / `bevel-ribbon` / `line-glow` / `metal` / `light-clean` / `twin-overlay`）。默认渲染保持经典头部；写 `header.style:"auto"` 跟随主题推荐，或显式写 `header.style` / `titleStyle` 风格包启用（左标题布局会自动收紧为紧凑块，不抢页签）。
- `panelFrame`：`glass` / `hud` / `minimal` / `print` / `industrial`，写入舞台 `data-panel-frame`。
- `iconColors`：`primary` / `secondary` / `warn` / `muted`，供图标与图标底座消费。
- `motion`：`calm` / `standard` / `intense`，对应 `--motion-level`。
- `material`：`glass`（玻璃高光）/ `metal`（金属拉丝边）/ `paper`（纸张柔影）/ `organic`（有机径向光）/ `minimal`（极简平面），写入舞台 `data-material` 并生成 CSS 变量 `--mat-bg` / `--mat-edge`。
- 字体成套：`titleFont` 决定标题/面板标题用宋体或展示体；`numFont` 决定数字字体——`gov-steady` / `light-business` / `light-paper` 用衬线数字（Baskerville / Songti），`graphite-green` 用等宽数字，其余用 DIN 窄体；并统一 `font-variant-numeric: tabular-nums`。
- 离线材质颗粒：`--grain-image` 内联 SVG 噪点，`--grain-opacity` 按材质取值，`stage-grain` 位于内容下层，不影响文字对比度；`fx:"off"` / `decor:"none"` 自动隐藏。
- `chartSkin`：由艺术指导派生（`space/ocean/violet`→`tech`，`paper/print`→`editorial`，`industrial/emergency/banner`→`industrial`，`organic`→`organic`，`minimal`→`minimal`），写入舞台 `data-chart-skin`，统一控制图表发光、柱圆角、线宽、面积强度、曲线曲率、网格线型、图例形状与 tooltip 圆角。
- `data-art`：舞台同时输出 `data-art`（`space/paper/print/industrial/organic/emergency/violet/minimal/banner`），驱动标题字重/序号形状/标题锚点/芯片圆角等版式细节差异。
- 浅色主题主视觉：`light` / `glass` 地图皮肤加深底色与色阶（`#dce9fa` / `#dbeafe` 起，蓝到橙高对比）；浅色地球使用 `#e6f2ff → #a9c9e8` 球体并加深陆地与城市标签描边；影像 hero 叠层保持深色玻璃卡与暗角，避免白底发灰。

地图组件可用 `mapSkin` 单独换肤；标题栏可加 `header.brand` / `header.logo` / `header.titleEn` 做品牌分层——但只能使用需求原文给出的机构名/品牌名，不要自行虚构。默认保持 `classic` 头部，风格包的背景装饰会自动铺满整条头部宽度。

## 自定义主题

```json
{
  "theme": {
    "preset": "deep-space",
    "accent": "#22d3ee",
    "accent2": "#818cf8",
    "bg": "#040b16",
    "panel": "rgba(6, 22, 42, 0.8)",
    "text": "#eaf6ff",
    "colors": ["#22d3ee", "#818cf8", "#34d399", "#fbbf24", "#f472b6", "#38bdf8"]
  }
}
```

可覆盖字段：

| 字段 | 用途 |
|------|------|
| `mode` | `dark` / `light`；不写时按 `bg` 亮度推断 |
| `bg` / `bg2` | 舞台渐变的两端 |
| `glow` | 顶部光晕（rgba） |
| `grid` | 背景网格线（rgba） |
| `panel` / `panel2` | 面板渐变 |
| `border` | 面板边框 |
| `accent` | 主强调色（标题、KPI、进度条） |
| `accent2` | 次强调色（渐变末端） |
| `text` / `text2` / `muted` | 主文字 / 次文字 / 弱文字 |
| `ok` / `bad` / `warn` | 语义色：正常 / 异常 / 警告 |
| `colors` | 图表系列色，按顺序取，至少 5 个 |
| `font` | 字体族 |

未覆盖的字段继承 `preset`。

## 颜色语义

语义色属于主题的一部分，可用 `ok` / `bad` / `warn` 覆盖：

| 语义 | 深色主题默认 | 浅色主题 | 使用位置 |
|------|--------------|----------|----------|
| 正常 / 上升好 | 绿 `#34e5b0` | `#047857` | KPI 环比、status `online` |
| 异常 / 下降坏 | 红 `#ff7a86` | `#dc2626` | KPI 环比、status `error`、list `critical` |
| 警告 | 黄 `#ffc14d` | `#b45309` | status `warning`、list `minor` |
| 进行中 | 主题强调色 | 主题强调色 | timeline `active`、status `running` |

浅色主题的语义色会换成更深的色值，保证白底上仍达到 4.5:1。

自定义主题对象如果只改了底色、没写 `ok` / `bad` / `warn`，会按最终 `mode` 选深色或浅色默认值；显式写了的字段不会被覆盖。

## 可访问性校验

`check` 和 `render` 都会计算主题对比度，不需要额外命令：

| 检查项 | 阈值 | 级别 |
|--------|------|------|
| `text` / `text2` / `muted` / `ok` / `bad` / `warn` vs 面板 | ≥ 4.5:1 | 低于 3:1 报错，3–4.5 警告 |
| `accent` / `accent2` vs 面板 | ≥ 3:1 | 低于 3 报错 |
| 图表系列色 vs 面板 | ≥ 3:1 | 低于 3 警告（细线/小色块看不清） |
| 色觉障碍下的系列色 | 最近色对 ΔE | 只给提示，不阻断 |

实现要点：

- 面板是半透明渐变，按**最不利**的一端叠在 `bg2` 上计算；不是简单比较两个 hex。
- 色觉障碍用 Machado 2009 矩阵模拟红色盲、绿色盲、蓝色盲；ΔE 为 CIE76。
- 红色盲/绿色盲下红绿会接近，所以涨跌必须同时有 ▲/▼ 或文字，不能只靠颜色。
- `light-business` 预设的文字与系列色按上述阈值调过；自定义浅色主题最容易在 `muted` 和系列色上翻车。

## 字体

默认使用系统中文字体栈：

```
"HarmonyOS Sans SC", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif
```

标题用宋体（`"Songti SC", "Noto Serif SC", "STSong", "SimSun", serif`）拉开层次，数字用窄体等宽。离线环境不加载网络字体。需要品牌字体时，在产物 HTML 的 `<style>` 里加 `@font-face`，并把字体文件放到输出目录（或改用 data URI）。
