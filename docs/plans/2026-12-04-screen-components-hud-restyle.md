# 大屏 skill 独立化与渲染器升级总方案（classic 2.0 / 方案 C）

状态：**已实施（2026-12-04）**，M0–M6 完成。最终自测 191 项全绿（Node 20），8 个示例 / 3 个模板 `check` 通过，`verify --screenshot` 覆盖深色、浅色与状态化大屏；源仓库、`~/.claude/skills/screen-gen` 与 `~/.workbuddy/skills/screen-gen` 已同步，平台套件（`renderer/`、`platform-render.mjs`）删除。
参考视觉：`/Users/wangshuai/Desktop/截图/screen-all.html`（`screen-all.css/js`，能源碳排大屏，1920×1080）
适用仓库：`~/.claude/skills/screen-gen`（镜像 `~/.workbuddy/skills/screen-gen`）
仓库规则：本方案**不涉及平台代码**；`anov-go-next` / `go-core` / `render-next` / `anov-screen-kit` 均不修改。

---

## 零、决策与边界（已定）

**决策：方案 C —— skill 完全独立。**

1. **渲染器**：`classic` 成为唯一默认渲染器，并在 skill 内升级为 **classic 2.0**（见第二节）。
2. **平台**：平台代码一行不改；平台风格包、物料、装饰套装只作**视觉与色板参考**。
3. **kit**：不再作为默认链路与分发资产；`--renderer platform` 进入弃用窗口（见 6.1）。
4. **组件**：不复制平台 UMD 物料（复制后是死文件，且耦合平台 runtime），改为在 skill 内以自研 HTML/CSS/ECharts 重做视觉。
5. **主题**：skill 自持 5 套调色板（静态落盘），与平台彻底解耦。
6. **既有约束不变**：零依赖、Node ≥18、离线单文件、构建期不联网、生成过程默认不截图（用户点名才截，整次 ≤2 张）、双目录同步。

**非目标**：平台编辑器改造、kit 重建、平台物料搬迁、Git LFS、引入 Vue/React 等框架运行时、手绘 SVG 区县地图。

---

## 一、现状与依据

### 1.1 classic 渲染器能力盘点

| 能力 | 现状 | 结论 |
|---|---|---|
| 布局 | `col/row/grid` 权重布局、命名网格、容量告警 | 可用，缺 minSize 粒度（见 2.3） |
| 组件 | kpi / chart(line,bar,area,pie,donut,combo…) / map / list / rank / status / timeline / progress / table / custom | 全家桶已有渲染逻辑，缺视觉层 |
| 数据 | `data` 转换、`derive`、`datasets` + `bind`、审计 | 可用，不改 |
| 交互 | `state` 轴、省市下钻、hash 深链、计数/时钟 | 可用，构建期展开变体 |
| 主题 | 9 套独立色板（`scripts/lib/themes.mjs`） | 改为 5 套（第三节） |
| 离线 | ECharts + 33 份省级边界内联 | 满足独立分发 |

结论：**渲染逻辑不推倒重来，升级的是视觉系统与模块结构**；工作量集中在样式与图表 option，不在功能。

### 1.2 为什么不能复制平台物料

平台 `public/real/@anov/*` 是 UMD Vue 组件，运行时依赖平台 `GoItem`、store、settings 与组件注册上下文。只把文件搬进 skill：

- 不会被 classic 渲染器消费（它不是 Vue 宿主）；
- 要跑起来必须连平台 runtime 一起移植，等于把平台 fork 进来，违背「独立」。

因此「组件独立资产」的落地方式是**视觉重做**（HTML/CSS/ECharts），平台物料只当参考稿。

### 1.3 kit 弃用依据

| 层 | 事实 |
|---|---|
| 运行期 | `kit.js` 自包含，`file://` 可开 |
| 构建期 | 依赖平台 vite 二进制、`vite.screen-kit.config.ts`、平台源码 import 与 9.3MB 物料扫描 |
| 现状 | skill 内 `kit.js` 未纳入仓库；且已落后于 kit 源码，`renderer/out` 为空 |

构建不可在 skill 内闭合 → 无法满足「装完即用、可维护」，弃用。历史平台侧方案见附录。

### 1.4 参考稿壳参数（作为视觉目标值）

- 页面底：`radial-gradient` 深空蓝 + 56px 网格（径向遮罩）+ 辉光 + 扫描线 + 暗角。
- 面板：圆角 12px；底 `linear-gradient(160deg, rgba(13,29,56,.72), rgba(5,13,28,.58))`；1px `rgba(110,190,255,.16)` 描边；`inset 0 1px 0 rgba(170,230,255,.12)` 顶部内高光；外阴影 `0 24px 48px -34px #000`；`backdrop-filter: blur(14px) saturate(1.15)`；顶部 hairline 渐变（左右 14px 内缩）。
- 标题栏：高 42px、padding 0 16；tick 3×12 圆角渐变（`#9ff2ff→#3fb8ff`）+ 10px 辉光；标题 13.5px/600、字距 1px；英文注记 8px、字距 2px、`rgba(120,200,255,.42)`；右侧 meta 9.5px。
- 角标（hero）：16×16 L 形，1.5px `#7fe9ff`，透明度 .2，四角错峰呼吸。
- 色板：`#02060f / #0a1c3a` 底；`#eaf3ff / #93aecb / #5d7899` 文字三级；`#4fd8ff` 青、`#9b8cff` 紫、`#3cf2c8` 薄荷、`#ffb45c` 琥珀。

---

## 二、渲染器架构（classic 2.0）

### 2.1 渲染模型

**编译式**：`spec + data` 经纯函数编译成静态 HTML，浏览器只跑极薄原生 JS（计数、时钟、状态切换、下钻、hash），不在前端跑框架。离线、可审计、可快照回归。

### 2.2 分层目录（新结构，`render.mjs` 仍是入口）

```
scripts/
├── render.mjs              # 编排入口（CLI 契约不变）
├── core/
│   ├── pipeline.mjs        # validate → derive → layout → theme → compile → emit
│   └── doc.mjs             # HTML 组装、资源内联
├── layout/solver.mjs       # 布局几何 + minSize 容量校验
├── theme/
│   ├── packs.mjs           # 5 套调色板（静态）
│   └── tokens.mjs          # 调色板 → CSS 变量 + 图表配色
├── shell/                  # 页面背景、面板框、标题栏、头部
├── components/             # 一个组件一个模块
│   ├── kpi.mjs  chart.mjs  map.mjs  list.mjs  rank.mjs
│   ├── status.mjs  timeline.mjs  progress.mjs  table.mjs
└── client/runtime.mjs      # 计数、时钟、状态、下钻、深链
```

### 2.3 组件契约

```js
// components/x.mjs
export default {
  minSize: { w: 320, h: 220 },           // 布局求解器做容量校验
  render(component, data, theme, geometry) /* → html string */,
  buildOption?(),                         // 仅图表/地图
  css?(),                                 // 组件级样式（可选）
  client?(),                              // 组件级最小脚本（可选）
}
```

- `render` 为纯函数，无全局状态；所有颜色取自 `theme` token。
- `minSize` 取代现在写死的行高阈值，容量告警更准确。

### 2.4 数据流

```
screen.json + data.json
  → validate（schema + 语义）
  → derive / datasets（筛选、分组、汇总）
  → layout（几何 + minSize）
  → theme（token 解析）
  → components（HTML / option 构建）
  → doc（内联 ECharts、地图、client runtime）
  → dist/index.html
```

`state` 轴在构建期展开为预生成变体，产物仍为单个静态 HTML。

### 2.5 组件三档

| 档 | 范围 | 性质 |
|---|---|---|
| ① 换皮 | kpi / list / rank / status / timeline / progress / table | 只改样式与排版，逻辑不动 |
| ② 主题层改造 | line / bar / area / pie / donut / combo | 保留 ECharts，重写 option 构造 |
| ③ 新做/升级 | map（光点/飞线/标签）、gauge 半圆、funnel、radar、3D 柱、流程类 | 仅在实际需求用到时做 |

### 2.6 确定性输出与快照

- 构建产物不含时间戳/随机量（时钟在客户端），键序稳定 → 同输入字节一致。
- `scripts/test.mjs` 增加快照用例：固定 fixture 渲染后比对哈希；改动视觉时显式更新基线。

---

## 三、视觉系统

### 3.1 主题（5 套，skill 自持）

| id | 名称 | 定位 | 旧 id（兼容别名） |
|---|---|---|---|
| `deep-space` | 深空科技 | 默认、运维指挥 | `tech-blue` `ocean` `crimson` `violet` |
| `gov-steady` | 政务稳重 | 政务汇报、应急 | `navy-gold` |
| `light-business` | 浅色商务 | 会议投屏、打印 | `light` |
| `industrial-energy` | 工业能源 | 产线、设备、能源 | `amber` `graphite` |
| `carbon-green-energy` | 低碳能源绿 | 碳排、能耗 | `emerald` |

- 色值以平台风格包**当前值**为基线，一次抄录为 `theme/packs.mjs` 静态数据；此后与平台无运行期依赖。
- 字段口径：`bg/bg2 ← bg-0/bg-1`；`panel/panel2 ← bg-2/bg-1`（带透明度）；`border ← line 或 primary 30%`；`accent/accent2 ← primary/accent`；`text/text2/muted ← fg-0/1/2`；`ok/warn/bad ← ok/warn/danger`；`colors ← [primary, accent, ok, warn, danger, fg-0..2]`；新增 `mode: light|dark`。
- `carbon-green-energy` 语义修正：`text2 = fg-2`、`muted = fg-1`（其 fg-2 亮于 fg-1）。
- 别名只解析不产出；新产物一律写新 id。
- 守门：id 必须在 5 套（或别名）内；**不再校验平台 stylePacks 存在性**（已解耦）；5 套过对比度/色盲检查。

### 3.2 页面背景与字体

- 背景层：深空径向渐变 + 56px 网格（径向遮罩）+ 辉光 + 扫描线 + 暗角，强度可调；浅色主题走对应亮底版本。
- 字体：保留已加的 `FONT_SERIF` / `FONT_NUM`（DIN 风格数字 + tabular-nums）；标题/数字/注记三级字阶统一为 token。

### 3.3 面板壳（`shell/`，一次实现全组件共享）

- 三种形态：**平壳**（兜底）、**玻璃卡**（默认，参数见 1.4）、**角标加强**（hero 用）。
- 统一部件：底色渐变、1px 描边、顶部内高光、hairline、外阴影、圆角 12。
- 低端性能：辉光/毛玻璃提供 `still` 降级（见 3.7）。

### 3.4 标题形态

- 默认：渐变发光 tick + 标题 + 英文注记（subtitle）+ 右侧 meta（trailing）。
- 备选：下划线式、胶囊式，由 `titleStyle` 字段选择，默认渐变 tick。
- `screen.json` 增加可选 `subtitle` / `trailing`，透传到标题栏。

### 3.5 图表主题（`chart.mjs` 重写）

- 轴：轴线弱化/隐藏；轴标签 10–11px 次要色；网格 1px、约 10% 透明度。
- 柱：顶部亮竖向渐变（accent → 透明），圆角 2；堆叠留 1px 缝。
- 折线/面积：1.5–2px 主线 + 轻发光（accent 30%），面积渐变 18% → 0。
- 饼/环：环宽按尺寸，扇区间 2px 底色描边，标签外置。
- 图例：无边框、10px、圆点 6px；tooltip 统一深色玻璃卡。
- 组合图：双轴标签不重叠，右轴弱化。

### 3.6 地图（ECharts geo，替代原平台分层方案）

- 底图：深色底、区域描边 accent 25%、按值色阶填充。
- Top-N：`effectScatter` 光点 + ripple 脉冲，点径随值缩放，颜色取 accent/warn。
- 飞线：`lines` 层，`curveness 0.2–0.3`、`trailLength 0.2`。
- 标签：默认只给 Top-N/悬停，避免满屏文字。
- 省市下钻沿用现有 `state` 树状数据，不改数据契约。
- 不做手绘 SVG 区县图与高成本轨迹动画。

### 3.7 克制与动效

- 装饰面积上限沿用质量规则；辉光只给 hero 与主强调色；强调色 ≤ 2 个。
- 统一 `?still`（或 `?static`）+ `prefers-reduced-motion`：关闭扫描线、扫光、呼吸、计数滚动、地图 ripple；截图默认带 still，保证可复现。

---

## 四、头部规范（日期 / 天气 / 去图标）

### 4.1 结构

| 位置 | 默认内容 |
|---|---|
| 左 | 日期组件 `YYYY-MM-DD 周X`（可并排 `hud.left` 状态、`hud.location`） |
| 中 | 标题 + 副标题（不被两侧挤压） |
| 右 | 天气组件 `城市 · 天气 · 温度` + 时钟 + `hud.right` |

- **去掉左侧 `.dot` 状态圆点**，保留文字状态。

### 4.2 规则

- 无特定要求时：日期固定左、天气固定右；用户显式指定则以用户为准。
- 日期取浏览器本地时间，不联网；时钟每分钟刷新，跨日自动更新日期。
- 天气不联网：默认演示值，页脚标注；支持 `hud.weather: { city, text, temp }` 或数据绑定覆盖。
- 开关：`hud.date: false` 关闭日期；`hud.weather: false` 关闭天气；缺省开启。
- 两侧单行省略（`max-width + ellipsis`），1920 下不压缩标题；状态切换/下钻只更新文字，不影响日期天气。
- 5 套主题下日期/天气文字对比度过 `checkTheme`（次要文字 ≥ 4.5:1）。

### 4.3 边界

- 只改 skill classic 渲染器与组件层；kit 头部不再存在（已弃用）。

---

## 五、组件分档与规格

### 5.1 换皮档（Tier ①）

统一规则：卡片内边距 16；标题 12px 次要色；数值 DIN 32–40px tabular；分隔线 1px 冷色 8–12%；紧凑行高；状态点必须配文字。

| 组件 | 视觉要点 | 行为 |
|---|---|---|
| kpi | 大数字层级、单位缩小、环比 ▲/▼ 语义色、计数滚动（`countUp:false` 可关） | 不变 |
| list | 两行式条目（主文 + 次要文）、时间右对齐 | 不变 |
| rank | 序号徽标、条形底衬、Top3 强调 | 排序来自数据 |
| status | 状态点 + 文字级别、网格分栏 | 状态色语义 |
| timeline | 竖线时间轴、节点圆点、时间右列 | 不变 |
| progress | 轨道 + 填充渐变、阈值变色、分段式可选 | 不变 |
| table | 斑马纹弱化、表头 sticky 样式、数值右对齐 | 不变 |

### 5.2 图表档（Tier ②）

line / bar / area / pie / donut / combo：只重写 option 构造（见 3.5），数据形状、kind 命名、`bind` 契约不变。

### 5.3 新做/升级档（Tier ③）

按需求启用，默认不建：
- map 光点/飞线/标签（3.6，M5 必做）；
- gauge 半圆指针（`variant: "half"`，需目标值）；
- funnel / radar / 3D 柱（ECharts 支持，按需）；
- 流程/设备卡类专用件（按需，成本最高）。

### 5.4 minSize 草案（M0 校准）

| 组件 | w × h | 组件 | w × h |
|---|---|---|---|
| kpi | 220 × 130 | rank | 280 × 240 |
| chart | 320 × 220 | status | 360 × 200 |
| map | 420 × 300 | timeline | 280 × 240 |
| list | 280 × 240 | progress | 260 × 180 |
| table | 420 × 260 | | |

---

## 六、CLI、兼容与文档

### 6.1 CLI

| 命令/参数 | 变化 |
|---|---|
| `render` / `check` / `verify` / `serve` / `data` / `init` | 契约不变 |
| 默认渲染器 | **`classic`**（原 `platform`） |
| `--renderer platform` | 弃用窗口：保留一版可用并打印弃用告警；M6 决定是否删除 |
| `--renderer classic` | 保留参数，等价默认 |
| `--single-file` | classic 默认即单 HTML，参数保留兼容 |
| `--cdn` / `--assets shared` | 保留（仅 classic，离线默认为内联） |

### 6.2 兼容

- 旧 `theme` id（tech-blue 等）→ 别名解析，产物写新 id。
- `hud.date` / `hud.weather` / `subtitle` / `trailing` / `titleStyle` 均为可选，缺省行为见第三、四节。
- 布局、`state`、下钻、`derive`、审计的 spec 契约不变；未知字段仍报错。
- 现网 10 屏 spec 不改即可重渲染（视觉变化属预期）。

### 6.3 文档 / 示例 / 模板

- `SKILL.md`：主题表改 5 套、默认渲染器说明、去 kit 提及、设计默认值同步。
- `references/{spec,widgets,themes,data,quality}.md`：新字段、新主题、组件分档、地图特效、头部规范、still。
- `examples/*.json`：主题 id 迁移；新增 `map-emphasis.json`、`header-demo.json`。
- `templates/hero-dock.json`：hero + 底部 dock 两图并排配方（沿用原 8.1）。

### 6.4 双目录同步

每阶段结束执行：`~/.claude/skills/screen-gen` ↔ `~/.workbuddy/skills/screen-gen`，`diff -r -x .git` 无差异；不再包含 `renderer/kit.*`。

### 6.5 删除清单（M6）

- `renderer/kit.js|kit.css` 与 kit 分发文档；
- `--renderer platform` 默认路径（保留弃用窗口后）；
- `platform-render.mjs`（若不再被任何命令引用）；
- 9 套旧主题色板（保留别名表）。

---

## 七、里程碑（M0–M6）

| 里程碑 | 内容 | 交付物 | 验收 | 估时 |
|---|---|---|---|---|
| M0 基线与骨架 | 固定 10 屏快照；抽 `layout/solver`、`theme/tokens`、`core/pipeline`，输出保持不变；校准 minSize | 快照基线 + 模块骨架 | 快照哈希一致；自测全绿 | 0.5–1 天 |
| M1 主题独立化 | 5 套色板落盘、`mode`、别名、validate/schema/state、light 判断改 `mode`；默认渲染器切 classic | `theme/packs.mjs` + 文档 | 5 主题抽屏 CSS 正确；旧 spec 通过；a11y 绿 | 1–1.5 天 |
| M2 外壳与头部 | `shell/` 面板三形态、页面背景、标题形态；头部去 dot、左日期右天气、时钟/状态合并；runtime 更新 | shell 模块 + 头部 | 5 主题头部对比度；跨日/开关/状态切换正常 | 1.5–2 天 |
| M3 图表主题层 | 重写 `chart.mjs` option 构造（轴/网格/图例/tooltip/渐变/发光/combo） | 图表主题 | 全部 kind 出图无报错；与参考并排达标 | 1–1.5 天 |
| M4 换皮档组件 | kpi/list/rank/status/timeline/progress/table 样式重构 + minSize 接入容量校验 | 组件模块 | 5 主题下一致；容量告警生效；无 breaking | 2–3 天 |
| M5 地图与新件 | 地图色阶/高亮/光点/飞线/标签；按需 gauge 半圆、funnel、radar、3D 柱 | 地图升级 | 下钻不变；性能抽测；色盲通过 | 2–3 天 |
| M6 回归与收口 | 10 屏重渲染 + score ≥95；示例/模板更新；kit 删除；双目录同步；文档收尾 | 发布包 | 第八节全过 | 1–1.5 天 |

合计约 **9–13 个工作日**。每阶段结束提交一次（用户确认后），不做大爆炸式重写。

---

## 八、验收标准

1. **功能**：`check` / `verify` 退出码 0；10 屏重渲染；旧 spec、`state`、下钻、`derive`、审计全部不变。
2. **视觉**：与 `screen-all.html` 并排核对（整次 ≤2 张截图），按 `quality.md` 清单检查层级/间距节奏/深度/字体/色彩语义。
3. **主题**：5 套全部过对比度（正文 ≥4.5:1、图表色 ≥3:1）与色觉检查；浅色主题可读。
4. **性能**：记录单 HTML 体积基线；播放盒抽测 ≥30fps；`?still` 与 `prefers-reduced-motion` 生效。
5. **可维护**：组件模块 ≤300 行；确定性快照；`scripts/test.mjs` 全绿。
6. **分发**：零依赖、干净机器（无平台仓库）`render` 成功；双目录 `diff` 无差异。

---

## 九、风险与对策

| 风险 | 对策 |
|---|---|
| 视觉重做量大超预期 | 三档推进 + 每档基线；换皮优先于新件 |
| ECharts 无法 100% 复刻手绘效果 | 明确「同一视觉语言」而非像素复刻；参考稿只定方向 |
| 主题值与平台漂移 | 已解耦，不跟平台自动同步；如需更新由维护者手动抄录 |
| 组件重写引入回归 | 快照 + 分阶段迁移；旧 spec 兼容测试先行 |
| 低端播放盒性能 | still/reduced-motion + 装饰强度上限 |
| 仓库体积 | 不再提交 kit（−12.8MB）；产物只留源码与示例 |

---

## 十、待拍板（开工前确认）

1. `--renderer platform` 弃用窗口保留一版，还是 M6 直接删除？
2. 天气演示值默认文案（如「北京 · 晴 · 22°C」+ 页脚标注），是否可接受？
3. 3D 柱 / 流程类专用件是否进 M5，还是完全按需后置？

---

## 十一、明确不做

- 修改平台任何仓库或 kit 源码/重建；
- 复制平台 UMD 物料进 skill；
- Git LFS、npm 依赖、前端框架运行时；
- 手绘 SVG 区县地图、假交互组件；
- 硬编码数据（必须走 `data`/`derive`/`bind`）。

---

## 附：历史方案存档（平台侧，仅参考）

此前一～八节描述的 L0–L6（kit 接线 `decorationKitId`、`deepSpace` 套装参数、`frameGlassCard/sectionTick/frameHudCorners` 形态、平台 CSS 覆盖、`tokenSetToEchartsTheme`、平台物料 odometer/gauge）与「kit 随 skill 分发」方案已随方案 C 退役：

- 保留价值：壳参数、色板映射、组件视觉目标、hero-dock 配方、克制与 still 规则已并入第三～六节；
- 不再执行：所有平台文件修改、kit 重建、物料迁移；
- 存档位置：本文件 git 历史（2026-12-04 之前版本）。
