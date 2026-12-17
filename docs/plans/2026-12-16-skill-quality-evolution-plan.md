# screen-gen 质量、流程与持续成长规划（2026-12-16）

## 1. 背景与目标

`screen-gen` 已经具备完整的声明式大屏编译能力：schema 单一事实源、23 类组件、主题/StylePack/ScenePack、状态轴与下钻、实时网关、画笔动画、巡演、二次修改、交付门禁与 114 案例评测体系。

但元景 R002 暴露了一个系统性问题：**结构校验通过 ≠ 需求覆盖正确**。长自由文本 PRD 会落入通用组件模板兜底，基础 `check` 无法发现业务语义缺失；同时默认快速流程允许跳过需求理解与覆盖确认。

目标：在不牺牲简单场景效率的前提下，把 `screen-gen` 升级为“**需求可追溯、覆盖可机检、反馈可沉淀、质量可持续度量**”的可靠生成系统。

---

## 2. 问题清单

| 问题 | 现状 | 影响 |
|---|---|---|
| 需求理解不落地 | `plan` 只能拆页/解析表格，长 PRD 语义不解析 | 像 R002 一样套通用模板也能 0 告警 |
| 门禁可被绕过 | 默认 `render` 不要求 requirements | 快速路径与正式交付没有区分 |
| 覆盖只查清单内部 | requirements 门禁不检查 PRD 章节是否漏映射 | 清单漏写的章节完全无法发现 |
| 校验层次不全 | check 偏结构/布局，缺数据公式、交互、语义覆盖 | 视觉看不出错、数据不守恒也能通过 |
| 评测/生成器混杂 | `v8-114/tools/generate.mjs` 含启发式与专用 builder | 容易针对案例打补丁，而非提升公共能力 |
| 反馈闭环未固化 | 53 条反馈已收集，但未全部转成回归用例 | 同类问题可能重复出现 |
| 大状态产物膨胀 | R002 128 个状态组合约 6.8MB | 渲染、预览、加载成本高 |
| 面板级交互受限 | 能力生态类目下钻需全局 state，成本高 | 只能省略或组合爆炸 |
| 长 PRD 遗留风险 | R001/R010/R011/S11 仍走 `buildLongDocSpec` 兜底 | 存在同类语义不准确风险 |

---

## 3. 总体方案

### 3.1 两档流程 + 三道硬门禁 + 一条追溯链

```text
                 ┌─────────────────────────────┐
用户需求 ──┬─────▶│ A. 快速档 Lite              │
           │      │ 短需求 / 单屏 / 无 PRD      │
           │      │ 写 spec → render → 交付      │
           │      │ 声明：未过需求门禁            │
           │      └─────────────────────────────┘
           │
           │      ┌──────────────────────────────────────────┐
           └─────▶│ B. 标准档 Standard（PRD/多页/真实数据）   │
                  │ Gate 0 需求标准化理解                     │
                  │   PRD → requirements.json + coverage.md   │
                  │   + assumptions.md + open-questions.md    │
                  │   ↓ 章节覆盖率 100% / must 有检查项        │
                  │ Gate 1 需求→实现映射确认（唯一确认点）      │
                  │   requirements-map.json                   │
                  │   ↓                                      │
                  │ Gate 2 screen.json / brief                │
                  │   ↓                                      │
                  │ Gate 3 verify 硬门禁（不通过不渲染/交付）   │
                  │   check + requirements + source-prd        │
                  │   + data audit + dataRules + render        │
                  │   ↓                                      │
                  │ Gate 4 render / 截图 / deliver --gate     │
                  └──────────────────────────────────────────┘
```

**追溯链**：

```text
PRD 章节/原文
  → 需求 ID（must/should）
  → 页面 / 组件 id / 字段 / 状态轴 / 数据规则
  → verify 验收证据（coverage.json / report.md / manifest）
```

---

## 4. 详细设计

### 4.1 需求标准化与覆盖门禁

#### artifacts

- `requirements.json`
  ```json
  {
    "version": "1.0",
    "source": { "file": "prd.md", "headings": ["3.1 ...", "3.2 ..."] },
    "requirements": [
      {
        "id": "R-3-6",
        "severity": "must",
        "source": { "file": "prd.md", "section": "3.6", "quote": "..." },
        "statement": "展示各模型 Token 用量与占比",
        "acceptance": "浏览器可见且检查通过",
        "pages": ["main"],
        "checks": [
          { "type": "component", "types": ["progress"], "titleAny": ["模型", "Token"], "min": 1 }
        ]
      }
    ],
    "outOfScope": [{ "section": "5.3", "reason": "..." }],
    "dataRules": [
      { "id": "D-1", "expr": "免费活跃 + 付费活跃 == 总活跃" }
    ]
  }
  ```
- `coverage.md`：PRD 章节 → 需求 ID → 检查项 → 状态（full/partial/none/outOfScope）
- `assumptions.md`：默认假设（数据为 mock、屏幕 16:9 等）
- `open-questions.md`：歧义/缺失，存在时必须停下确认，不进入 Gate 1
- `requirements-map.json`：需求 → 页面/组件/字段/状态/交互/数据

#### 检查类型扩展

现有：`component / field / text / textExact / slot / boundTitle / source / state / manual`  
新增：

- `page`：页面/option 存在与布局
- `layout`：布局容器、主视觉区域、地图区域
- `interaction`：下钻/筛选/联动/切页
- `series`：图表系列顺序/数量（如户均三序列）
- `columns`：表格列、排行字段
- `rule`：数据守恒/公式约束
- `manual`：只提示，**永远不算 full**

#### 章节覆盖校验

- 解析 PRD 标题树（Markdown `#` 级标题 + 编号小节）
- 每个章节必须对应至少一条 requirement，或在 `outOfScope` 说明原因
- 未映射、must 无机检项、manual 企图充当 full → 直接阻断
- 适配无标题的自由文本：按段落/编号/列表切块并要求至少一条映射

#### CLI

```bash
# Gate 0：自动抽取章节/表格/指标口径，生成草稿；strict 有缺口就非零退出
node bin/screen-gen.mjs plan prd.md --strict --out docs/plan

# Gate 3：同时校验需求清单 + 源 PRD 章节覆盖 + 数据规则 + 审计 + 渲染
node bin/screen-gen.mjs verify screen.json \
  --requirements requirements.json \
  --source-prd prd.md \
  --audit-source data.md \
  --out dist

# 交付：记录门禁证据
node bin/screen-gen.mjs deliver screen.json --out dist --gate --check
```

### 4.2 通用 PRD 解析与生成能力

- 在公共 skill 增加 `lib/prd-intake.mjs`：
  - 章节/小节抽取
  - 表格抽取（FR/组件/指标口径/交互/数据来源）
  - 指标公式、守恒规则抽取
  - 生成 requirements 草稿（未覆盖章节显式标 TODO / open question）
- 生成器（本地 `v8-114`）只做 adapter/编排，不在公共运行时塞入 case-specific 逻辑。
- R002 专用 builder 降级为回归 fixture，并逐步用通用 PRD 解析 + 布局/状态能力表达。

### 4.3 交互与性能补齐

- **面板级局部状态**：支持面板内 `panelState` / 局部 drill，不参与全屏 state 笛卡尔积；运行时负责返回、选中态和 hash/deepLink（可选）。
- **状态体积治理**：
  - 状态组合预算告警：组合数 × 预计体积阈值
  - 共享状态池/压缩 chart diff
  - 超大状态屏按需加载（懒渲染）
- 元景“能力生态点击类目展开 TOP 明细/返回类目”用面板级状态实现，避免把状态组合从 128 涨到 640。

### 4.4 校验分层

```text
L1 结构校验  check / lint / rects / 对比度 / 尺寸
L2 需求校验  requirements + source-prd 章节覆盖
L3 数据校验  audit-source + dataRules（守恒、占比、公式）
L4 交互/视觉 verify --screenshot / 浏览器回归 / 视觉基线
L5 交付校验  deliver --gate（CSP/外链/manifest/报告）
```

每层结果分开报告，不再用一句“可以交付”覆盖未做的步骤。

---

## 5. 评测体系与持续成长机制

### 5.1 四层评测

1. **单元/结构**：`scripts/test.mjs`（当前 503 项）+ golden 哈希
2. **需求覆盖**：requirements 门禁 + `source-prd` 章节覆盖率；114 案例全部生成 coverage 摘要
3. **交互浏览器**：切页/下钻/筛选/动画/返回/hash 深链；扩展现有 `test-*-browser.mjs`
4. **视觉/性能**：关键案例截图基线 + 差异阈值；`style-eval`；render 耗时与产物体积预算

### 5.2 反馈飞轮

```text
评审画廊/用户反馈（feedback.jsonl）
  → 问题标签库（布局/配色/需求覆盖/交互/性能/数据/动效/文档）
  → 最小复现案例（需求原文 + spec + 截图 + 产物）
  → 判断归属：公共 skill / 生成器解析 / 用例特化
  → 修复 + 添加回归测试
  → 重跑 114 + 100 需求台账 + style-eval
  → 更新 CHANGELOG / 文档 / 反模式库
```

- 每条有效反馈必须有 `issue id → 复现 → 根因 → 修复 commit → 测试` 记录。
- 反模式库：标题小背景、地图压缩、多地图、组件堆砌、假 KPI、长 PRD 漏章节等，逐条变成检查项/设计规则。
- 公共 skill 修改必须通过回归测试后同步到 `~/.claude/skills/screen-gen`。

### 5.3 指标看板

| 指标 | 目标 |
|---|---|
| PRD 案例章节覆盖率 | 100% |
| must 需求 full 覆盖率 | 100% |
| 结构 check/render 通过率 | 100% |
| 用户反馈均分（5 分制） | 持续上升，目标 ≥4.3 |
| 高优缺陷逃逸数 | 每轮 ≤1 且必须进回归 |
| 0 告警案例占比 | 排除需求本身密集提醒后持续提升 |
| 渲染耗时 / 产物体积 | 建立基线并守住预算 |
| 回归测试数量 | 每条修复至少 +1 用例 |

---

## 6. 分阶段实施计划

### Phase 0：需求门禁闭环（P0，先做）
- 扩展 `lib/requirements.mjs`：源章节引用、章节覆盖、新增检查类型、manual 不计 full
- 扩展 `plan`：`--strict` 生成 requirements 草稿/coverage/open-questions
- `verify --source-prd` 硬门禁；`deliver --gate` 写入覆盖证据
- 更新 `SKILL.md` 两档流程；`CHANGELOG` / references / docs 更新
- R002 作为回归 fixture；体检 R001/R010/R011/S11
- 验收：R002 以旧通用模板无法通过 Gate 3；新实现可 100% 覆盖；现有测试全绿

### Phase 1：通用 PRD 解析与数据规则（P1）
- 抽取 `lib/prd-intake.mjs`，支持章节/表格/公式/交互提取
- `dataRules` 校验（守恒、占比合计、峰值规律、户均公式）
- 长 PRD 通用生成能力增强，逐步移除 case-specific 兜底
- 验收：新增任意中等 PRD，无需手写每个 case 的专用 builder 也能生成合规屏幕草稿

### Phase 2：交互与性能（P1）
- 面板级局部状态（panelState）/ 局部下钻
- 状态组合预算 + 大状态体积优化 / 懒渲染
- 浏览器交互测试常规化（切页、下钻、筛选、动画、返回）
- 验收：R002 128 状态屏体积/加载达标；能力生态下钻可交互且状态组合不膨胀

### Phase 3：评测与治理常态化（P2）
- 视觉回归基线（关键案例/主题/头部/组件）
- 反馈台账与 issue 自动统计；评测仪表盘（章节覆盖、评分趋势、耗时、体积）
- 贡献清单：新组件/主题/模板必须带 schema、describe、docs、showcase、测试、示例
- 发布节奏：semver + CHANGELOG + release-check + 兼容迁移说明

---

## 7. 效率与风险控制

- **快速档不被拖慢**：短需求继续 ≤ 分钟级；标准档才走 Gate 0。
- **减少工具往返**：`plan --strict` 一次生成需求草稿；`verify` 合并检查/审计/需求/渲染；确认点最多 1 次。
- **渲染前失败**：需求缺口在 Gate 0/3 失败，不浪费 5s 渲染和反复截图。
- **避免过度门禁**：简单单屏/明确短需求不强制 requirements；PRD/多页/真实数据强制。
- **避免过拟合**：本地评测生成器与公共 skill 严格分层；R002 等先抽通用解析再考虑专用逻辑。
- **向后兼容**：requirements 新字段可选；现有 `check/verify/deliver` 行为默认不变，仅 `--strict/--source-prd` 启用新门禁。

---

## 8. 近期一周行动清单

1. `lib/requirements.mjs`：章节覆盖 + 新检查类型 + 章节引用校验（含单测）
2. `scripts/plan.mjs`：`--strict` 输出 requirements/coverage/open-questions
3. `verify`/`deliver`：`--source-prd` 与 gate 证据
4. `SKILL.md` 两档流程 + 汇报口径（结构/需求/数据分列）
5. R002 回归用例入库；逐一审计 R001/R010/R011/S11
6. 更新 `docs/plans/2026-12-15-v8-progress.md` 与 `CHANGELOG`
