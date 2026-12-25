# cockpit / 中间全屏地图：表现力与视觉优化计划（下周执行）

> 记录时间：2026-12-25。前置状态：cockpit 槽位布局、宽屏 `side-expand` / `stage-expand`、`decor:"bezel"`、地图外环 `shape:"circle"` / `spin` / `scale`、自动布局条件优先 `map-hero` 已落地并推送。
> 目标：在不改变 cockpit 信息架构的前提下，重点提升**表现力**与**视觉层次**；先改 `examples/center-fullscreen-map.json` 验证效果，再把可复用部分沉淀为 cockpit 默认视觉规则。

## 1. 中央主视觉层（最高收益）

现状：中心地图偏平面填色，安全区内留白较大，视觉焦点与数据叙事不够强。

- **地图立体化**：在 `map3d:"extrude"`（静态 2.5D）与 `engine:"three"`（真 3D）之间做对比试验；重点评估体积、离线体积增量与投影/标签清晰度。
- **氛围与光照**：试用 `map.atmosphere:true`、`mapSkin`（`neon-grid` / `hologram`）、`atmosphere`（beam / vignette / aurora / grid）与 `fx:"intense"`，保持对比度与探针 P0=0。
- **数据表现力**：
  - `regions` 用 `pieces` 分档（高/中/低负载），替代单一连续色阶，提升叙事性；
  - `points` 按 `category` 分色（枢纽/边缘），`pulse` 用 `bad` 色标出过载节点；
  - `links[].curve` 弧线飞线加强存在感；
  - `callout` 卡片按 `tone` 分级，突出顶部枢纽；
  - 地图图例与缩放控制条（`+ − ⤢`）HUD 胶囊/刻度化，贴合安全区内侧。
- **舞台装饰**：环形刻度、`pedestal`、中心十字准星/坐标刻度与四角小标注（经纬度/状态/LIVE 等），做到“有内容但不抢数据”。

## 2. 侧栏与面板层级

- **主次区分**：主图表（趋势/排行）给更大权重或强调边框/标题；次要信息用 `density:"compact"`。
- **修复截断**：当前 `map-insight` 文案在 320 宽下被省略号截断（“建议错峰调度”“已自动切换”）；通过缩短文案、增加高度或调整 `variant` 解决。
- **面板质感**：`panel:"translucent"` 让侧栏与网格背景产生穿透/层次；按主题优化切角、角标、扫描高光。
- **KPI 行**：4 张纯数字卡改为 1 个主 KPI（`ring` / `compare` / 带 sparkline）+ 3 个普通 KPI，避免平均主义。
- **表格/排行**：表格突出当前行、增加 `captionStat`；排行前 3 名强调色或 `indexStyle:"badge"`。

## 3. 外框、底部导航与头部

- **bezel 打磨**：
  - 左右刻度轨与面板边缘之间增加小刻线/连接感；
  - 四角微标签（如 `NODE 01` / `LIVE` / 坐标）；
  - 顶中标题与底中 dock 的轴线呼应。
- **dock 强化**：active 项外环发光/底部高亮光带，hover 抬升；当前纯编号圆钮的 active 态不够明显。
- **头部**：评估 `header.style:"hud-frame"` / `line-glow` 与 bezel 外框的风格统一。

## 4. 动效与交互表现力

- 飞线流动、POI 脉冲、外环旋转（已有 `ring.spin`）组合；
- 地图 hover ↔ 排行/表格联动高亮（`linkGroup` / map-hover rank）；
- 点击枢纽/省份联动侧栏筛选或下钻（state drill）；
- 入场：KPI 数字递增 + 侧栏错峰滑入 + 地图水波纹展开；
- `director` 巡演：按“总览 → 重点枢纽 → 告警节点”切换视角，用于汇报演示。

## 5. 沉淀为 cockpit 默认视觉规则

让所有 cockpit 屏默认更出彩，而不仅优化单个示例：

- cockpit 布局下侧栏默认带轻微玻璃/切角/边缘连接线；
- 地图主视觉默认外环氛围/基座建议；
- 底部 dock active 状态增强；
- 宽屏 `side-expand` / `stage-expand` 的配套视觉规则与示例。

## 6. 数据饱满度：无真实数据时按区域铺满（Demo 自适应）

现状：列表类组件在较高的面板里填不满区域，典型如 `list` 演示数据固定 6 条、`table` 固定 8 行、`timeline` 5 条、`progress` 4 条、`status` 6 条；`center-fullscreen-map` 右侧表格 6 行数据只占上半区，下方大片留白。CSS 已有 `is-sparse`（rank/status/progress 拉伸行高），但表格/列表仍会空。

可行性：**可行**。演示数据本来就是占位数据，在未绑定真实数据/未传 `--data` 时按面板实际高度补齐条目是安全的；关键是只补“演示生成”的组件，绝不改动真实/绑定数据。

建议做法：

- 在布局求解后（拿到真实 `rect`）增加一次 **demo 铺满 pass**：仅对走 `fillDemo` 生成演示数据的组件补条目，按组件实际容量计算目标条数（复用 `measure.mjs` 的容量估算与组件渲染的 `slice` 规则）。
- 覆盖组件：`list`、`rank`（含 `groups`）、`status`、`timeline`、`progress`、`table`（`scroll:"none"` 按可见行数；其它滚动模式按最小可读行数）、`metrics`、`calendar`/`gantt` 视需要；`kpi`/`chart` 等不铺条目，只保证占位曲线/类目数量合理。
- 生成内容：复用各组件 `demo()` 模板 + 确定性种子（按组件 id/条数播种），不足部分循环扩展并去重编号（如“订单中心-09”），保证重复渲染字节一致。
- 安全边界：
  - 只补演示数据：`bind`/`datasets`/`--data`/`--require-data`/`--no-demo` 场景完全不补；绑定为空仍走空态，不伪造业务对象；
  - 设上限（如 list/rank/status ≤ 12 条、table ≤ 16 行、timeline ≤ 10 条、progress ≤ 8 条），超出容量仍交给滚动/分页/容量告警；
  - 提供显式开关（如顶层 `demoFill:"auto"` 默认开启；`false` 保持旧固定条数），方便需求方要求固定示例数据时关闭；
  - 补齐后仍要过 `checkRects` 容量检查与 `verify --probe`，避免为“铺满”制造溢出/裁切；审计口径只针对真实数据，demo 填充不进入 `audit`。
- 影响与验收：会改变含列表/表格/时间线等演示数据的示例字节与视觉基线（golden 与基线按预期更新）；需新增铺满/不铺满（绑定空数据、`--no-demo`、`demoFill:false`）回归测试；`center-fullscreen-map` 表格、insight 与高面板列表填写后应无明显空白区。

## 建议执行顺序

1. **示例级先改（纯配置即可）**：地图 3D/氛围、`pieces` 分档与飞线、insight 截断修复、KPI 主次、dock/表格强调。
2. **框架级补充**：cockpit 默认侧栏/外框/地图舞台视觉变量 + 宽屏样例；**无真实数据时的 demo 数据自适应铺满**（见第 6 节）。
3. **交互与动效**：联动高亮、下钻、director 视角（组合现有能力）。

## 验收要点

- `node scripts/test.mjs` 全量通过；`check` 0 error / 0 warning；
- `verify --probe` 示例 P0 = 0，styleScore 不下降；
- 视觉基线仅更新预期变化的案例；目标 CSS/JS 不显著增加共享产物体积（保持共享 HTML 预算）；
- 文档（`references/layouts.md` / `references/widgets.md` / `SKILL.md` / `CHANGELOG.md`）与本地 skill 同步。
