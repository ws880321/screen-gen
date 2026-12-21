# 贡献与发布清单（screen-gen）

本文件是新增组件/主题/模板与发布版本的统一检查表。原则：**schema 是唯一事实源，所有派生产物自动生成，每个新能力都带示例、测试与文档，不把本地案例/临时产物带进发布包。**

## 1. 新增组件类型

1. `schemas/screen.schema.json`：在 `$defs.widget<Type>` 定义字段（继承 `widgetBase`，`unevaluatedProperties:false`），并加入 `$defs.widget.oneOf` 与 `widget.type.enum`。
2. `scripts/lib/widgets/<type>.mjs`：实现 `type / aliases / minSize / needsTitle / dataWidget / render / hasData / demo / validate / numbers`，注册到 `scripts/lib/widgets/index.mjs` 的 `DEFS`。
3. 若组件产生数据/数字：实现 `numbers()` 供数据审计使用；需要演示数据时在 `demo()` 内补齐，绑定数据不得补随机涨跌。
4. 样式统一放 `scripts/lib/styles.mjs`，动效走 `--fx-*` token，不在组件内写死时长/透明度。
5. 交互/状态：需要状态轴、`panelTabs`、`localState` 或 `interaction` 能力时，同步 `references/spec.md` 与 `lib/state.mjs` / `runtime.mjs`。
6. 重新生成文档与目录：
   ```bash
   node bin/screen-gen.mjs describe --out catalog.json
   node bin/screen-gen.mjs docs --out docs/dsl.md
   ```
7. 补齐：
   - `examples/<name>.json` 或 `templates/<name>.json` 至少一个真实示例；
   - `references/widgets.md` 字段与用法；
   - `scripts/test.mjs` 渲染/校验/数值检查用例（至少 1 条）；
   - `scripts/showcase.mjs` 能自动纳入新组件（组件目录测试会渲染全部 23+ 类型）；
   - 如影响示例字节：`UPDATE_GOLDEN=1 node scripts/test.mjs` 更新 `fixtures/golden.json`；
   - `CHANGELOG.md` 记录。

## 2. 新增主题 / StylePack / ScenePack

1. 主题：`scripts/lib/themes.mjs` 定义颜色 token（背景/面板/主色/语义色/图表色），对比度必须通过 `checkTheme`：正文≥3:1 硬性、3–4.5:1 警告；不要只堆颜色不加语义。
2. StylePack：`scripts/lib/packs.mjs` 定义 `id / label / theme / surface / fx / header / decor / hero` 等；新增后展示页自动生成。
3. ScenePack / 场景预设：`scene.mjs` 预设与 `references/packs.md` 同步；镜头/光照/材质走配置，避免破坏其他预设。
4. 同步文档：`references/themes.md` / `references/packs.md`；`showcase` 必须能渲染该主题/风格包且 `check` 0 error。
5. 测试：主题可解析 + 对比度 + showcase 预览校验至少各 1 条。

## 3. 新增模板 / 示例

- 用 `screen.json` 写，不手写 HTML/CSS/JS。
- 不虚构真实业务数字；演示数据页脚标注。
- 运行 `node bin/screen-gen.mjs check examples/<name>.json` 0 error；截图验收（最多 2 张）。
- 作为旗舰/关键示例时加入 `scripts/visual-baseline.mjs snapshot` 的案例清单并提交基线（fixtures/visual-baseline 仅本地保留，不进发布包）。
- 默认视觉基线除 5 个关键案例外，还覆盖组件目录（`components`）、浅色主题（`theme:light-bi`）与 3 种头部风格（`header:wing` / `header:hud-frame` / `header:chevron`）；合成案例语法为 `components` / `theme:<id>` / `header:<style>`，可直接写进 `--cases`。
- 视觉基线已接入 `.gitlab-ci.yml` 的 `visual` job（Linux 字体差异可能造成像素偏差，当前为非阻断 `allow_failure`）；改 CSS/头部/地图/主题时先跑 `npm run visual:baseline`。

## 4. 需求门禁 / PRD 解析变更

- 新检查类型：`scripts/lib/requirements.mjs` + `references/brief.md` 检查类型表 + `scripts/test.mjs` 单测。
- 新 PRD 抽取规则：`scripts/lib/prd-intake.mjs` + `scripts/lib/prd-source.mjs`，并用 R001/R002/R010/R011/S11 等真实 PRD 回归。
- 章节覆盖/数据规则逻辑改动必须跑 `fixtures/requirements/*.json` 回归用例（`yuanjing-r002`、`r001-cold-chain`、`r010-hangzhou-agri`、`r011-energy-twin`、`s11-suzhou-property`）；`eval-dashboard` 会按 `caseId` / `source.file` 自动加载对应 `v8-114/cases/<id>` 规格评估。

## 5. 发布前检查（每次版本）

```bash
node scripts/test.mjs                       # 全量自测（含浏览器交互）
node scripts/visual-baseline.mjs check      # 关键案例/组件/主题/头部视觉回归（需 Chrome，基线存在时）
node scripts/feedback-ledger.mjs check      # 反馈闭环台账（文字反馈 100% 映射 + 修复/测试可追溯）
node scripts/eval-dashboard.mjs             # 本地评测仪表盘（有 v8-114/bench 数据时）
node scripts/release-check.mjs              # 发布包白名单/版本/文档同步
node ~/.claude/skills/screen-gen/scripts/test.mjs  # 同步后的安装目录回归
```

发布节奏：
1. `package.json` 版本按 semver 递增（功能新增 minor，修复 patch）。
2. `CHANGELOG.md` 顶部增加同版本标题；保留历史版本段落。
3. `catalog.json` / `docs/dsl.md` 由脚本生成，禁止手改。
4. 同步安装目录 `~/.claude/skills/screen-gen`（只同步公共文件；不复制 `v8-114`、bench 项目和本地产物）。
5. `release-check` 必须通过：版本号合法、必需文件齐全、发布白名单未混入本地/tmp/日志/zip、文档与 schema 同步、CHANGELOG 含当前版本标题。

## 6. 反馈闭环

1. 来自评审画廊/用户的反馈写入 `feedback.jsonl`（tags + 评价/提问）。
2. 在 `fixtures/feedback-ledger.json` 登记 issue：`id`（`FB-001`）、`title`、`category`、`status`（`fixed / in_progress / known / deferred`）、`signals`（匹配反馈原文的正则）、`rootCause`、`repro`、`fix:{commit,files,summary}`、`tests:[{file,name}]`、`antiPattern`。
3. 运行 `node scripts/feedback-ledger.mjs check`：校验每条带文字反馈至少命中一个 issue、`fixed` 的修复 commit 在 git 中存在、回归测试文件与用例名真实存在；缺口直接非零退出。
4. `node scripts/eval-dashboard.mjs --out v8-114/dashboard.html --json v8-114/dashboard.json` 自动归类问题、汇总评分与 bench 趋势，并在仪表盘展示「反馈闭环台账」（命中反馈数/根因/修复/回归测试）。
5. 每条高优反馈转成最小复现 → 定位公共 skill 或本地生成器 → 修复 → 添加回归测试（结构/需求/浏览器/视觉四类至少一类）→ 重生成关键案例 → 更新台账与 CHANGELOG。
6. 反模式（标题小背景、地图压缩、多地图、组件堆砌、长 PRD 漏章节等）沉淀到 `references/quality.md` 与需求/校验规则，不重复犯。
