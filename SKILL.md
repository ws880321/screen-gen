---
name: screen-gen
description: 生成 1920×1080 数据可视化大屏，输出可直接运行的离线 HTML 或 Vue 单文件组件。当用户提出「大屏」「可视化大屏」「数据看板」「监控大屏」「指挥中心」「驾驶舱」「数据大屏」需求，或要求把一段业务描述/一份数据做成屏幕页面时使用。模型只写一份紧凑的 screen.json，渲染器负责 HTML/CSS/ECharts 与离线资源，不依赖任何低代码平台、不联网、不需要 API Key。
---

# screen-gen

把「一段需求」变成「一个能双击打开的大屏」。

- 输入：自然语言需求、可选的真实数据
- 输出：`index.html`（默认，离线可用）+ 可选 `Screen.vue`
- 你只负责写 `screen.json`；HTML/CSS/图表代码全部由渲染器生成

**不要手写 HTML、CSS、JavaScript 或 ECharts 配置。** 手写会绕过离线资源、缩放、主题和校验，必然出现空白图表或错位。

---

## 快速模式（默认，目标 ≤ 60 秒）

慢的从来不是渲染器（单次约 40ms），而是工具往返。默认按下面的最小路径执行，**不超过 6 次工具调用**：

1. 只读本文件。需要字段细节时最多再读 1 个 reference；**不要读 `scripts/` 源码，不要递归 `ls`**。
2. 复制最接近的示例当骨架，比从零写快：
   ```bash
   cp <skill>/examples/alarm-center.json screen.json
   ```
3. 一次 `Write` 改标题、主题、组件与数据。
4. 一条命令完成校验 + 渲染（`render` 内含校验，失败会报错并打印尺寸警告，**不要单独再跑 `check`**）：
   ```bash
   node <skill>/bin/screen-gen.mjs render screen.json --out dist
   ```
5. 直接交付。**默认不截图、不裁图、不读图片、不跑外部调色板校验**；只有用户明确要求“看下效果 / 视觉验收”时才截图。

> 需要排查布局时再单独跑 `check`；需要完整字段时再读 `references/spec.md`。常规生成不需要。

**用户给了大量真实数据时，同样遵守上面的预算**：

- 先把数据落成 `data.json`，`screen.json` 只写结构和标题；不要把整张表抄进 spec 再反复编辑。
- 只做一个布局。**不要生成 A/B 两套方案**，除非用户明确要求对比。
- 数据多不等于要多读文档：不要因此去读 `scripts/` 源码或 dataviz 等外部 skill。
- 一次 `Write` + 一次 `render`。缺数据用 `--require-data` 让渲染器报错，不要逐条手工核对。
- 用真实数据时，交付前追加一次 `audit --source <原始数据文件>`：它会抓出被改写或无法溯源的数字（约 0.1 秒）。

---

## 30 秒上手

```bash
cd <skill 目录>

# 1. 从示例起步（可选）
node bin/screen-gen.mjs init demo --example alarm-center

# 2. 改 demo/screen.json，然后校验
node bin/screen-gen.mjs check demo/screen.json

# 3. 渲染
node bin/screen-gen.mjs render demo/screen.json --out demo/dist

# 4. 本地预览
node bin/screen-gen.mjs serve demo/dist --port 8080
```

产物 `demo/dist/index.html` 可以直接双击打开，不联网也能显示图表和中国地图。

---

## 完整工作流

### 1. 先定三件事

从需求里提取，不要反问显而易见的信息：

| 要素 | 默认 |
|------|------|
| 主题 / 行业 | 从文案判断；没有线索用 `tech-blue` |
| 核心视觉 | 有地域 → 地图；否则最大的趋势图 |
| 数据 | 用户没给 → 用演示数据，并在交付时说明 |

只有这三点都无法判断时才问用户，且一次问完。

### 2. 选布局

打开 [references/layouts.md](references/layouts.md)，从 6 个配方里选一个：

- 告警/应急/运维 → 运维指挥中心
- 经营/汇报 → 经营总览
- 区域/物流/城市 → 地图中心
- 多系统并排 → 三栏监控墙
- 纯数据分析 → 纯图表矩阵
- 制造/能源/设备 → 产线监控

### 3. 写 screen.json

完整字段见 [references/spec.md](references/spec.md)，组件用法见 [references/widgets.md](references/widgets.md)。

最小可用结构：

```json
{
  "version": 1,
  "title": "智能运维告警中心",
  "subtitle": "ALARM OPERATIONS CENTER",
  "theme": "tech-blue",
  "hud": { "left": "实时监控", "location": "华东 · 上海", "right": "生产环境" },
  "layout": {
    "type": "col",
    "children": [
      { "type": "row", "weight": 0.7, "children": [
        { "type": "kpi", "id": "kpi-1", "title": "今日告警", "value": 286, "unit": "条", "delta": 12.4, "deltaGood": false, "deltaLabel": "较昨日", "tone": "danger" },
        { "type": "kpi", "id": "kpi-2", "title": "在线设备", "value": 1286, "unit": "台", "delta": 2.1, "deltaLabel": "较昨日" },
        { "type": "kpi", "id": "kpi-3", "title": "处置时长", "value": 8.6, "unit": "分钟", "delta": -6.2, "deltaGood": false, "deltaLabel": "较昨日" },
        { "type": "kpi", "id": "kpi-4", "title": "SLA 达标率", "value": 99.2, "unit": "%", "delta": 0.6, "deltaLabel": "较上周", "tone": "success" }
      ] },
      { "type": "row", "weight": 1.6, "children": [
        { "type": "list", "id": "alert-list", "title": "实时告警", "weight": 1.1 },
        { "type": "map", "id": "map-region", "title": "区域告警分布", "weight": 1.5 },
        { "type": "col", "weight": 0.95, "children": [
          { "type": "chart", "id": "chart-type", "title": "告警类型占比", "kind": "donut" },
          { "type": "progress", "id": "progress-1", "title": "核心资源水位" }
        ] }
      ] },
      { "type": "row", "weight": 1, "children": [
        { "type": "status", "id": "status-1", "title": "系统运行状态", "weight": 1.3, "columns": 3 },
        { "type": "rank", "id": "rank-1", "title": "告警类型排行", "weight": 1 },
        { "type": "chart", "id": "chart-bar", "title": "区域处置效率", "kind": "bar", "weight": 1 },
        { "type": "timeline", "id": "timeline-1", "title": "处置时间线", "weight": 1 }
      ] }
    ]
  }
}
```

没有写数据的组件会自动补演示数据，所以上面的骨架已经能出图。**但交付前尽量把关键数字换成用户给的真实数据，或在回复里明确说明是演示数据。**

### 4. 校验

```bash
node bin/screen-gen.mjs check screen.json
```

- `error` 必须修完。
- `尺寸` 警告要当成真问题：内容会被截断。调整 `weight` 或删除组件。
- `未知省份` 警告：地图名称只支持省级行政区，用简称（`广东`、`内蒙古`）。

### 5. 渲染

```bash
node bin/screen-gen.mjs render screen.json --out dist
```

常用参数：

| 参数 | 作用 |
|------|------|
| `--data data.json` | 按组件 id 覆盖数据 |
| `--vue` | 额外产出 `Screen.vue` + `china.json` |
| `--cdn` | ECharts 走 CDN，HTML 变小但需要联网 |
| `--no-demo` | 不补演示数据，缺数据的组件显示「暂无数据」 |
| `--require-data` | 只允许真实数据，缺数据直接报错（用户要求“不要编数据”时用） |
| `--audit-source <file>` | 渲染前核对数字是否来自原始数据，对不上直接失败 |
| `--audit-allow <a,b>` | 审计时明确允许的派生值 |
| `--allow-html` | 跳过 custom 组件的 HTML/SVG 净化（仅限可信内容） |
| `--json` | 机器可读输出（成功摘要或带错误码的失败） |
| `--force` | 忽略校验错误强行渲染（不建议） |

### 6. 交付

告诉用户：

- 产物路径（`dist/index.html`）
- 标题、主题、组件数量
- 是否用了演示数据
- 需要 URL 时运行 `serve`，或直接让用户双击打开

### 7. 有真实数据时

用户给 Excel / JSON / 接口数据：

1. 先把数据转成 [references/data.md](references/data.md) 里的形状。
2. 用 `--data data.json` 传入，或直接写进 spec。
3. 重新 `check` + `render`。
4. **交付前跑一次数据审计**，确认没有为了凑数而改写用户的值：
   ```bash
   node <skill>/bin/screen-gen.mjs audit screen.json --source user-data.md
   ```
   退出码非 0 时，先修掉「不在源数据中」的值，不要直接交付。
5. 页脚写上数据来源与时间。

**用户只给几个模块、且要求“只按真实数据生成”时：**

- 只为有数据的模块建组件，不要给没数据的模块编数字或留空面板。
- 渲染加 `--require-data`：缺任何组件的数据都会报错并列出 id，绝不补演示数据。
- 需要保留空模块时改用 `--no-demo`，组件显示「暂无数据」。
- **用户给的数值必须原样使用**：不要为了凑总数、凑百分比或让图表好看而改写、补算未给出的值。合计对不上时先指出差异，让用户确认；派生值（如 `60-64 岁 = 60+ − 65+`）要标明是计算值。
- KPI/stat 的 `value` 可以是 number 或已带单位的字符串（`"1.2万"`）；图表 `series` 必须是 number。
- 字段名写错会直接报错（例如 `catagories`），不会再静默回退到演示数据。

用户给接口地址：**你先取数**（curl / 脚本），转成 JSON 再传入。产物里不允许出现 `fetch`、WebSocket、Token。

---

## 设计默认值（照做就不难看）

- 画布 1920×1080，内容区 1872×938；`gap` 统一 14。
- 顶部 3–4 个 KPI，一行排开；高度 170–200。
- 中部一个视觉中心（地图或主趋势图），面积 ≥ 其它面板的 1.5 倍。
- 底部放明细：表格 / 状态墙 / 排行 / 时间轴。
- 组件 8–20 个；同一类型 ≤ 5 个；相邻面板不重复图表类型。
- 中文标题 ≤ 12 字；数字带单位；时间格式全屏统一。
- 一个主题贯穿全屏；异常红只给异常数据。
- 浅色主题用于会议室/汇报，深色用于值班室/监控。

更细的验收清单见 [references/quality.md](references/quality.md)。

---

## 参考文件

| 文件 | 内容 |
|------|------|
| [references/spec.md](references/spec.md) | 完整字段规范 |
| [references/layouts.md](references/layouts.md) | 6 个布局配方 |
| [references/widgets.md](references/widgets.md) | 组件选择与使用 |
| [references/themes.md](references/themes.md) | 9 个主题与自定义 |
| [references/data.md](references/data.md) | 数据形状与覆盖 |
| [references/quality.md](references/quality.md) | 交付前检查清单 |
| [schemas/screen.schema.json](schemas/screen.schema.json) | JSON Schema，编辑器补全用 |

示例：

- `examples/alarm-center.json` — 运维告警（地图 + 列表 + 状态墙）
- `examples/production-monitor.json` — 生产监控（堆叠柱 + 雷达 + 漏斗 + 表格）
- `examples/city-operations.json` — 城市运行（浅色主题 + 地图 + 进度）

---

## 硬性约束

- ❌ 不手写 HTML / CSS / ECharts option；只写 JSON。
- ❌ 不引入外部依赖、不执行 `npm install`。
- ❌ 不在产物或 spec 里写 API Key / Token / 密码。
- ❌ 不支持市级地图；只支持中国省级。
- ❌ 不做编辑、导入、导出、截图等平台能力；只生产屏幕代码。
- ❌ 默认不截图、不读图片、不跑外部调色板校验；视觉验收仅在用户明确要求时做。
- ❌ 不读 `scripts/` 源码（除非用户要求修改渲染器）。
- ❌ 不生成 A/B 多套方案，除非用户明确要求对比。
- ✅ 默认离线：ECharts 与中国地图内联在 HTML 里。
- ✅ 默认演示数据；真实数据必须来自用户或用户提供的接口。
- ✅ 有疑问先看 `references/`，不要猜字段名。
