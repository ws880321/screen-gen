# 自适应布局 + 组件升级开发计划

状态：**M1–M6 已完成（2026-12-04）**。Node 18/22 全绿（251 项），examples/templates 全量 check，版本 v0.7.0；`~/.claude/skills/screen-gen` 与 `~/.workbuddy/skills/screen-gen` 双镜像已同步并冒烟通过。
定位：让 screen-gen「**按需求自动选最合适的布局**」，同时**保持万能**——不是只能出一种大屏，而是覆盖多原型、可显式覆盖、向后兼容。

---

## 零、原则与底线（不变）

1. **需求驱动布局**：给定组件集合（和可选 `--requirements` 清单），自动推断并选最贴切的布局配方；显式布局始终优先、始终可用。
2. **兼容第一**：现有 `col/row/grid` 写法一行不改照常工作；新增能力是叠加，不是替换。
3. **不做单一形态**：配方至少覆盖 7+ 种大屏原型，同一份 spec 换组件集合会换出不同布局。
4. **工程底线不变**：零依赖、Node ≥18、离线单文件、构建期不联网、生成默认不截图、双目录同步。
5. **可解释、不魔法**：自动选型必须输出「为什么选它」的 info；绝不静默丢组件。

现状基线（已核对）：
- 容器：`row` / `col` / `grid`（`scripts/lib/layout.mjs`，schema 同枚举）。
- 组件 14 类：`kpi stat chart map rank table progress timeline status list flow text custom image`。
- 图表 17 种 kind；主题 5 套；`fx` 4 档；`chrome` classic/hud。
- 需求门禁：`scripts/lib/requirements.mjs`（R1 覆盖率），可作为选型信号输入。

---

## 一、自适应布局（核心）

### 1.1 布局配方库 `recipes.mjs`

新增 `scripts/lib/recipes.mjs`，把「大屏原型」从文档里的手选建议，变成**可执行的配方**。每个配方：

```js
{ id, label, when(signals) -> score, build(signals, widgets) -> layoutTree }
```

配方清单（≥7 种，覆盖多行业）：

| id | 原型 | 触发信号（示例） | 槽位结构 |
|----|------|------------------|----------|
| `ops-command` | 运维指挥中心 | map + list/status + 告警类 | KPI 条 + 地图 hero + 告警列表 + 状态墙 + 时间轴 |
| `business-overview` | 经营总览 | 多 KPI + 趋势图 + 表格/饼 | KPI 条 + 主趋势 hero + 次图/饼 + 明细表 |
| `map-center` | 地图中心 | map 为最大件 + 配套列表/排行 | 地图 hero + 两侧列表/排行 + 底部图 |
| `monitor-wall` | 三栏监控墙 | status/flow 多、无地图 | 三列分组状态/流程 + 顶部 KPI |
| `chart-matrix` | 纯图表矩阵 | 全是 chart、无 hero | 均分图表网格（不强行造 hero） |
| `production-line` | 产线监控 | flow + 堆叠柱 + 明细 | 流程 hero + 堆叠柱 + 表格 |
| `hero-orbit` | 基座环绕（新） | 有 hero 中心件 + 多个小卡 | 中心 hero + 环形/弧形环绕卡 + 连接线 |
| `named-grid` | 命名网格 | 仅显式使用 | 透传用户 `grid`（不参与自动选型） |

`build()` 只负责生成 `row/col/grid`（或新的 `orbit`）树，并**按语义槽位**（hero / support / detail / kpi）把任意组件放进去——配方不是写死模板，而是"哪类组件该占哪个位置"的规则。

### 1.2 选型引擎 `layout-advisor.mjs`

新增 `scripts/lib/layout-advisor.mjs`：

1. **提信号** `extractSignals(doc, requirements?)`：从 `flattenWidgets` 统计 `hasMap / hasTable / hasTimeline / hasStatus / hasFlow / kpiCount / chartKinds / heroCandidate(最大图) / panelCount / hasDrill` 等；有 `--requirements` 时并入清单信号。
2. **打分选型**：遍历配方 `when(signals)` 取最高分；平局用面板数/行业线索裁决。
3. **回填槽位**：按 role 优先级把组件塞进 `build()` 的槽位；**放不下的组件进 `extra` 区**（或按配置降级到底部一行），并给 warning，不静默丢弃。
4. **拟合**：生成树后跑 `resolveLayout` + `checkRects`；若容量告警，按槽位自动调 `weight`（一次拟合），仍放不下才告警。
5. **解释**：输出 `info: 布局自动选型：检测到 map + list + status → ops-command`；`--json` 里带 `layoutRecipe`。

触发方式：
- `"layout": "auto"` → 选型；
- **`layout` 缺省 → 也走 auto**（并提示）；
- 显式 `layout`（现有任意树）→ **原样使用，跳过选型**；
- 命令行 `--layout <id>` → 强制某配方（调试/对比用）。

### 1.3 新增 `orbit` / 放射布局原语

在 `layout.mjs` 增加容器 `type: "orbit"`：`{ center: <widget>, ring: <children[]>, startAngle?, gap? }`。

- resolver：中心取最大内接方形，ring 子项按角度均分在椭圆/圆环上，轴对齐矩形、按弧长限宽，做重叠/越界收敛；放不下时**自动退化为 grid**并提示。
- 连接线：resolver 额外吐 `ctx.connectors`（中心↔各项的端点），运行时用 SVG 画虚线/流光（still 下静态）。
- schema：容器枚举加 `orbit`，`CONTAINER_TYPES`、`analyzeGrid`/`flatten`/`validate` 同步；无 center 时报警。

---

## 二、组件升级（按理解择优，不堆料）

1. **`hero` 中心件（新）**：非数据型视觉锚点，纯 CSS/SVG，离线性。
   - 变体：`ring`（同心圆+扫描）、`orb`（球体辉光）、`pedestal`（基座+悬浮核）。
   - 支持中心 `label/value` 与**弧形排列的 `tabs`**（可点 → 写 `state` 轴，复用现有交互）。
   - fx-aware：`still` / `fx=off` 降级为静态；不引入 WebGL/three.js。
2. **`map` 增强**：新增 `pulse`（告警热点脉冲点）与 `links`（城市间流光连线），复用 ECharts `effectScatter`/`lines`，`still` 下关特效；旧写法兼容。
3. **不新增**：3D 建筑/园区数字孪生（WebGL 路线，违背底线），仅在文档说明取舍。
4. **组件/主题预览页生成器**（新产出物）：`render --showcase` / `init --showcase`，从组件注册表 + 主题表**自动生成**一张控件/主题目录页（类似参考组件规格图），同时充当文档与选型演示。

---

## 三、主题扩展

新增 2 套单色高对比 preset（仅色板，跑现有 WCAG/色盲校验）：
- `red-black`（应急 / 军工）
- `violet`（发布会 / 科技）

同步 `THEME_IDS` / 别名 / `references/themes.md`。

---

## 四、兼容与防"单一产物"保证

- 显式 `layout` 树 **100% 向后兼容**；auto 仅在 `"auto"` 或缺省时介入。
- 至少 7 种配方，覆盖运维 / 经营 / 地图 / 监控墙 / 图表矩阵 / 产线 / 环绕。
- 每种配方 + 新原语都补一个 `examples/*.json`，CI 全量 `check`。
- 新字段全部进 schema 枚举，严格校验；未知字段仍报错（不静默回落）。
- 自动选型 info 必须可见，`--json` 暴露 `layoutRecipe` 便于回归断言。

---

## 五、里程碑

| 里程碑 | 内容 | 主要文件 | 验收 |
|--------|------|----------|------|
| **M0** | 信号与配方接口定稿；补 `examples` 基线 | `recipes.mjs` 骨架、测试桩 | 接口评审通过 |
| **M1** ✅ | 配方库 + 选型引擎（auto/缺省/`--layout`/解释/`extra` 回填/一次拟合） | `recipes.mjs`、`layout-advisor.mjs`、`validate.mjs`、`check/render` | 同一 spec 换组件集合能选到不同配方；显式布局不变 |
| **M2** ✅ | `orbit` 容器 + resolver + 连接线 + 退化 | `layout.mjs`、`schema`、`runtime.mjs`、`styles.mjs` | 环绕可渲染、重叠收敛、放不下退化 grid |
| **M3** ✅ | `hero` 组件（ring/orb/pedestal + 弧形 tabs） | `widgets/hero.mjs`、`registry`、`schema`、`styles` | 离线渲染、still 降级、tabs 写 state |
| **M4** ✅ | `map` pulse/links + `red-black`/`violet` 主题 | `chart.mjs`、`widgets/map.mjs`、`themes.mjs` | 对比度校验通过、旧 map 兼容 |
| **M5** ✅ | 组件/主题预览页生成器（`showcase.mjs`：index + components + 7 主题页；`render --showcase` / `init --showcase` / `showcase`） | `showcase.mjs`、`bin/screen-gen.mjs`、`package.json` | 一条命令出目录页 |
| **M6** ✅ | 回归 + 文档 + 示例 + 版本号（v0.7.0）+ 双镜像同步 | `test.mjs`、`references/*`、`README/SKILL/CLAUDE`、`package.json` | Node 18/22 全绿（251 项），examples/templates 全 check，两镜像冒烟通过 |

依赖顺序：M1 先行（布局兼容是核心），M2/M3 可并行，M4/M5 独立，M6 收口。

---

## 六、风险与对策

- **自动选型"魔法"**：始终输出原因、保留显式覆盖、绝不丢组件（进 `extra` 并告警）。
- **orbit 重叠/裁切**：角度分配 + 弧长限宽 + 拟合一次 + 失败退化 grid。
- **hero 性能**：纯 CSS/SVG + `--fx-*` 分级，`still`/`fx=off`/reduced-motion 全降级。
- **schema 严格性**：新增字段同步枚举与测试，注册表 ↔ schema 一致性由现有测试守护。
- **向后兼容**：所有现有 `examples`/`templates` 必须零改动通过。

---

## 七、交付验收（总）

- `layout` 缺省/`"auto"` 时，5 组不同组件集合分别落到合理的 5 种以上配方，且 explain 正确。
- 显式 `layout` 的现有示例全部原样通过。
- ≥7 配方、`orbit`、`hero`、map pulse、2 新主题、showcase 齐备，各有示例与测试。
- 产物仍是离线单文件、`connect-src 'none'`；Node 18/20/22 测试全绿；双镜像同步。
