# 主题

主题只控制颜色与字体；排版由布局决定。默认 `tech-blue`。

## 预设

| id | 名称 | 适合 |
|----|------|------|
| `tech-blue` | 科技蓝 | 通用大屏、运维、数据中台（默认） |
| `emerald` | 翡翠绿 | 制造、能源、环保、生产 |
| `crimson` | 告警红 | 应急、安全、告警指挥（谨慎使用） |
| `violet` | 星云紫 | 互联网、营销、品牌活动 |
| `amber` | 琥珀金 | 金融、能源、夜间监控 |
| `ocean` | 深海青 | 物流、交通、水务 |
| `graphite` | 石墨灰 | 工业、设备、低调专业风 |
| `navy-gold` | 藏蓝金 | 政务、汇报、正式场合 |
| `light` | 浅色商务 | 白天会议室、政务、汇报投屏 |

选择原则：

- **按行业选底色**，不要所有大屏都用科技蓝。
- 告警类不要整屏红；红色只留给异常指标，`crimson` 只做点缀色更安全。
- 会议室投屏优先 `light` 或 `navy-gold`；值班室优先深色。
- 一个屏只用一个主题，不要混搭。

## 自定义主题

```json
{
  "theme": {
    "preset": "tech-blue",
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
| `bg` / `bg2` | 舞台渐变的两端 |
| `glow` | 顶部光晕（rgba） |
| `grid` | 背景网格线（rgba） |
| `panel` / `panel2` | 面板渐变 |
| `border` | 面板边框 |
| `accent` | 主强调色（标题、KPI、进度条） |
| `accent2` | 次强调色（渐变末端） |
| `text` / `text2` / `muted` | 主文字 / 次文字 / 弱文字 |
| `colors` | 图表系列色，按顺序取，至少 5 个 |
| `font` | 字体族 |

未覆盖的字段继承 `preset`。

## 颜色语义

组件内置了语义色，不随主题改变：

| 语义 | 颜色 | 使用位置 |
|------|------|----------|
| 正常 / 上升好 | 绿 `#34d399` | KPI 环比、status `online` |
| 异常 / 下降坏 | 红 `#f87171` | KPI 环比、status `error`、list `critical` |
| 警告 | 黄 `#fbbf24` | status `warning`、list `minor` |
| 进行中 | 主题强调色 | timeline `active`、status `running` |

浅色主题下绿色/红色会自动换成更深的色值（`#059669` / `#dc2626`），保证对比度。

## 字体

默认使用系统中文字体栈：

```
"HarmonyOS Sans SC", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif
```

离线环境不加载网络字体。需要品牌字体时，在产物 HTML 的 `<style>` 里加 `@font-face`，并把字体文件放到输出目录（或改用 data URI）。
