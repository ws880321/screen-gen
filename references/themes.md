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
| `indigo-orange` | 蓝紫橙光 | 深色 | 2.5D 沙盘/数字孪生、紫白橙蓝科技屏（904 配色） |
| `teal-violet` | 蓝绿淡紫 | 深色 | 园区/能源/综合态势，蓝绿 + 淡紫柔和科技感（905 配色） |
| `navy-cyan` | 暗蓝青紫 | 深色 | 密集图表的暗蓝科技屏，暗蓝底 + 青 + 紫（906 配色） |
| `light-bi` | 浅色 BI | 浅色 | 白底卡片 + 蓝紫图表 + 细灰描边的正式汇报 / 园区 BI（2569 启发） |
| `editorial-ink` | 墨韵编辑 | 浅色 | 暖纸底 + 衬线大标题 + 墨红/墨绿强调 + 极轻阴影的杂志/特刊式汇报 |
| `swiss-grid` | 瑞士网格 | 浅色 | 白底硬边 + Helvetica 系无衬线 + 红黑强调 + 零圆角零模糊的国际主义数据海报 |
| `ink-wash` | 东方水墨 | 浅色 | 宣纸底 + 朱砂印章红 + 墨绿 + 衬线标题 + 纸感极简（东方文化/政务/文旅） |
| `dark-luxury` | 深色奢华 | 深色 | 黑曜石底 + 鎏金强调 + 衬线标题 + 金属材质（高端汇报/品牌/金融） |
| `blueprint` | 技术蓝图 | 深色 | 蓝图网格 + 等宽数字 + 虚线边框 + 青白标注（工程/研发/技术方案） |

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

新写的 spec 直接用上表的 22 个 id；`violet` 已是独立预设，不再解析到 `deep-space`。

## 主题 token 2.0

v7 起每套预设都带成套视觉 token：

- 图表色板 10 色（`colors`），语义色 `ok / bad / warn / info / neutral` 独立于系列色。
- `family`：`dark-command` / `light-editorial` / `digital-twin`。
- `mapSkin`：默认地图皮肤（`neon` / `terrain` / `glass` / `light` / `paper` / `industrial` / `hologram` / `alert` / `dots` 浅色点阵 / `sandbox` 斜视沙盘 / `neon-grid` 霓虹路网）。
- `titleBar`：该主题推荐的标题栏风格（`banner-wing` / `bevel-ribbon` / `line-glow` / `metal` / `light-clean` / `twin-overlay` / `wing` / `hud-frame` / `chevron`）。默认渲染保持经典头部；写 `header.style:"auto"` 跟随主题推荐，或显式写 `header.style` / `titleStyle` 风格包启用（左标题布局会自动收紧为紧凑块，不抢页签）。v8 新增 3 种纯 CSS 变体：`wing` 切角徽章 + 两侧对称翼/刻度、`hud-frame` HUD 框 + 切角外框 + 刻度轨、`chevron` 斜切底板 + 底部双线刻度条；只在显式选用时注入，经典头部与既有风格包字节不变。
- `panelFrame`：`glass` / `hud` / `minimal` / `print` / `industrial`，写入舞台 `data-panel-frame`。
- `surface`：透明度阶梯 `solid` / `translucent` / `glass`（v8）：统一驱动 `panel` / `panel2` / `border` / `grid` / `glow` 的 alpha。暗色下 translucent 面板 alpha 0.55–0.75、glass 更通透（0.55/0.40），实色 0.94；浅色主题面板 alpha 保持 ≥0.9 防止底纹污染文字。未设置时不改变主题原色；对比度校验会把 `panel2` 叠在 `panel` 上的嵌套有效 alpha 合成后再算 WCAG。
- `iconColors`：`primary` / `secondary` / `warn` / `muted`，供图标与图标底座消费。
- `motion`：`calm` / `standard` / `intense`，对应 `--motion-level`。
- `material`：`glass`（玻璃高光）/ `metal`（金属拉丝边）/ `paper`（纸张柔影）/ `organic`（有机径向光）/ `minimal`（极简平面），写入舞台 `data-material` 并生成 CSS 变量 `--mat-bg` / `--mat-edge`。
- 字体成套：`titleFont` 决定标题/面板标题用宋体或展示体；`numFont` 决定数字字体——`gov-steady` / `light-business` / `light-paper` 用衬线数字（Baskerville / Songti），`graphite-green` 用等宽数字，其余用 DIN 窄体；并统一 `font-variant-numeric: tabular-nums`。
- 离线材质颗粒：`--grain-image` 内联 SVG 噪点，`--grain-opacity` 按材质取值，`stage-grain` 位于内容下层，不影响文字对比度；`fx:"off"` / `decor:"none"` 自动隐藏。
- `chartSkin`：由艺术指导派生（`space/ocean/violet`→`tech`，`paper/print`→`editorial`，`industrial/emergency/banner`→`industrial`，`organic`→`organic`，`minimal`→`minimal`），写入舞台 `data-chart-skin`，统一控制图表发光、柱圆角、线宽、面积强度、曲线曲率、网格线型、图例形状与 tooltip 圆角。
- `data-art`：舞台同时输出 `data-art`（`space/paper/print/industrial/organic/emergency/violet/minimal/banner`），驱动标题字重/序号形状/标题锚点/芯片圆角等版式细节差异。
- 浅色主题主视觉：`light` / `glass` 地图皮肤加深底色与色阶（`#dce9fa` / `#dbeafe` 起，蓝到橙高对比）；浅色地球使用 `#e6f2ff → #a9c9e8` 球体并加深陆地与城市标签描边；影像 hero 叠层保持深色玻璃卡与暗角，避免白底发灰。

地图组件可用 `mapSkin` 单独换肤；v8 新增 `dots`（浅色点阵，浅底 + 点阵网格，适合浅色 BI）、`sandbox`（斜视沙盘，透视地面网格 + 金属边框）、`neon-grid`（霓虹路网，青紫路网 + 透视地面）。标题栏可加 `header.brand` / `header.logo` / `header.titleEn` 做品牌分层——但只能使用需求原文给出的机构名/品牌名，不要自行虚构。默认保持 `classic` 头部，风格包的背景装饰会自动铺满整条头部宽度。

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
| 色觉障碍下的系列色 | 最近色对 ΔE | 只给提示，不阻断；附带建议替换色 |

实现要点：

- 面板是半透明渐变，按**最不利**的一端叠在 `bg2` 上计算；不是简单比较两个 hex。
- 色觉障碍用 Machado 2009 矩阵模拟红色盲、绿色盲、蓝色盲；ΔE 为 CIE76。
- 红色盲/绿色盲下红绿会接近，所以涨跌必须同时有 ▲/▼ 或文字，不能只靠颜色。
- **CVD-safe 自动建议与约束**：`a11y.mjs` 导出 `cvdMinDeltaE(color, others)`、`suggestCvdSafeColor(color, others, { targetDeltaE, surfaces, minContrast })` 与 `suggestCvdSafePalette(themeOrColors, { targetDeltaE, colorCount })`；在色相/饱和度/亮度网格中搜索满足目标 CVD ΔE（默认 8）且对面板对比度 ≥3:1 的最小改动色。`checkTheme` 的提示会附带「建议将 X 调整为 Y（ΔE a→b）」并写入 `metrics.cvdSuggestion`；整屏用 `npm run cvd:palette`（`node scripts/cvd-palette.mjs [--theme id] [--target 8] [--json]`）列出每套主题的过近色对与替换建议，从后往前替换以保留靠前的主色/品牌色。内置主题（22 套）已按建议替换系列色（新增两套主题初始即满足 CVD 约束），全部满足任意 CVD 下色对 ΔE ≥ 8 且对比度 ≥ 3:1；测试会拦截新增/修改主题重新出现的过近色对（`auditThemeCvd(...).conflicts.length === 0`）。
- `light-business` 预设的文字与系列色按上述阈值调过；自定义浅色主题最容易在 `muted` 和系列色上翻车。

## Design Token 内核

`scripts/lib/tokens.mjs` 是视觉样式的 token 事实源（第一阶段已接入 `styles.mjs`）：

- **基础色**：`--white` / `--black` / `--page-bg` / `--page-bg-2` / `--page-bg-light` / `--ink-900`。
- **中性透明度阶梯**：`rgba(255,255,255,a)` / `rgba(15,23,42,a)` / `rgba(0,0,0,a)` 统一收敛为 `--white-<alpha×1000>` / `--ink-*` / `--black-*`（3 位补零，例如 `.03` → `--white-030`，`.035` → `--white-035`，`.1` 与 `.10` 共用 `--white-100`）。样式里不再直接写这三族 rgba。
- **语义尺度**：`--space-1..7`（8px 基线）、`--radius-xs..pill`、`--text-xs..2xl`、`--duration-fast/normal/slow`、`--ease-standard`、`--z-*`，供新组件与新样式直接引用。
- **工具**：`npm run tokens:audit`（`node scripts/tokens-audit.mjs [--json]`）统计 `styles.mjs` 剩余颜色字面量（当前 163/预算 200）、中性透明度残留（必须为 0）与变量引用；测试内置同样断言，防止回退。
- 后续阶段：把主题色/材质/图表 token 并入同一体系，并继续把剩余组件专属字面量（地图皮肤、金属/工业材质等）迁成语义 token。

## 字体

默认使用系统中文字体栈：

```
"HarmonyOS Sans SC", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif
```

标题用宋体（`"Songti SC", "Noto Serif SC", "STSong", "SimSun", serif`）拉开层次，数字用窄体等宽。离线环境不加载网络字体。v8 起可用顶层 `brandKit.font`（预设 `modern/editorial/industrial/hud/humanist` 或自定义字体栈）+ `fonts[]` 内联本地/data URI 字体子集，自动生成 `@font-face` 并写授权 meta；详见 [fonts.md](fonts.md)。
