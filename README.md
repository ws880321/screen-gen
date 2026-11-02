# screen-gen

把一份 `screen.json` 渲染成可离线运行的 1920×1080 数据大屏。

- 默认输出单文件 `index.html`：ECharts 与中国省级地图内联，双击即开，不联网。
- 可选输出 `Screen.vue`：Vue 3 单文件组件，接入现有前端工程。
- 零运行时依赖，只需要 Node.js ≥ 18。
- 不依赖任何低代码平台、后端服务或 API Key。

## 快速开始

```bash
# 从示例创建
node bin/screen-gen.mjs init demo --example alarm-center

# 校验
node bin/screen-gen.mjs check demo/screen.json

# 渲染到 demo/dist/index.html
node bin/screen-gen.mjs render demo/screen.json --out demo/dist

# 本地预览
node bin/screen-gen.mjs serve demo/dist
```

或者直接：

```bash
node bin/screen-gen.mjs render examples/alarm-center.json --out /tmp/screen
open /tmp/screen/index.html
```

## 命令

| 命令 | 说明 |
|------|------|
| `init <dir> [--example <name>]` | 复制示例到目标目录 |
| `check <spec> [--data <json>]` | 校验结构、数据、尺寸；0 = 通过 |
| `audit <spec> --source <file> [--data <json>]` | 核对数字是否来自原始数据；0 = 全部可溯源 |
| `render <spec> [--out <dir>] [--data <json>] [--vue] [--cdn] [--no-demo] [--require-data] [--audit-source <file>] [--json] [--force]` | 渲染 HTML / Vue |
| `serve <dir> [--port 8080]` | 本地静态预览 |
| `--version` / `version` | 输出版本号 |

示例名：`alarm-center`、`production-monitor`、`city-operations`。

## 目录结构

```
screen-gen/
├── SKILL.md                  # 给智能体看的入口说明
├── bin/screen-gen.mjs        # CLI
├── scripts/
│   ├── render.mjs            # 渲染 HTML / Vue
│   ├── check.mjs             # 校验
│   ├── audit.mjs             # 数据溯源审计
│   ├── serve.mjs             # 预览服务器
│   ├── test.mjs              # 自测
│   └── lib/
│       ├── widgets/          # 组件注册表：每类一个定义文件
│       │   ├── index.mjs     # 注册、分发（渲染/演示/校验/审计）
│       │   ├── shared.mjs    # 面板外壳、转义、图表挂载点
│       │   └── kpi.mjs ...   # kpi/stat/chart/map/.../image
│       ├── layout.mjs        # 弹性布局求解
│       ├── chart.mjs         # ECharts option
│       ├── themes.mjs        # 9 个主题
│       ├── demo.mjs          # 演示数据调度
│       ├── demo-shared.mjs   # 演示数据语料与随机工具
│       ├── checks-shared.mjs # 校验断言
│       ├── collect-shared.mjs # 审计数值取样
│       ├── styles.mjs        # 大屏 CSS
│       ├── map-names.mjs     # 省份名称归一
│       ├── numbers.mjs       # 数值/单位解析
│       ├── sanitize.mjs      # HTML/SVG 与图片地址净化
│       ├── audit.mjs         # 数字溯源与合计核对
│       └── validate.mjs      # 校验规则（字段白名单取自 schema）
├── references/               # spec / 布局 / 组件 / 主题 / 数据 / 质量
├── schemas/                  # JSON Schema（编辑器补全 / 智能体自检）
├── examples/                 # 3 个完整示例
└── assets/
    ├── echarts.min.js        # ECharts 5.6.0（Apache-2.0）
    └── china.json            # 中国省级 GeoJSON
```

## 新增组件类型

1. 新建 `scripts/lib/widgets/<type>.mjs`，默认导出一个定义对象：
   `type / aliases? / minSize / needsTitle / dataWidget / render / hasData / demo? / validate? / numbers?`。
2. 在 `scripts/lib/widgets/index.mjs` 的 `DEFS` 里 import 并加入数组。
3. 在 `schemas/screen.schema.json` 的 `widget.properties.type.enum` 补上类型。
4. 跑 `node scripts/test.mjs`；注册表与 schema 枚举不同步会直接失败。

渲染、演示数据、校验、审计都从这份定义读取，不需要再改四个 switch。

## 自测

```bash
node scripts/test.mjs
```

CI（`.gitlab-ci.yml`）在 Node 18 与 Node 20 上跑同一套自测，并逐个校验 `examples/*.json`。

覆盖：3 个示例离线渲染、主题解析、布局边界、校验规则、数据覆盖、Vue 产物结构与 CDN 模式，以及字符串数值、未知字段、HTML 净化、CSP、运行时错误边界、单位换算与数据审计。

## 安全与严格性

- 未知字段直接报错，不会静默回退到演示数据。
- `custom.html/svg` 默认净化（移除 script/iframe/事件属性/脚本协议）；确需原始可信内容时加 `--allow-html`。
- 图片地址只允许 http(s)、data:image、file、blob 和相对路径。
- 产物带 CSP：`connect-src 'none'`，页面不能发起网络请求。
- 图表初始化失败会在原位置显示错误信息，并记录到 `window.__SCREEN_ERRORS__`。
- `--audit-source` 让“数字对不上”成为渲染失败，而不是交付后才被发现。

## 产物

| 文件 | 何时生成 |
|------|----------|
| `index.html` | 总是 |
| `screen.json` | 总是（合并演示数据后的最终 spec） |
| `Screen.vue` | `--vue` |
| `china.json` | `--vue` 且包含地图 |

`Screen.vue` 需要宿主工程安装 `echarts`，并按需支持 JSON 导入（Vite 默认支持）。

## 限制

- 只支持中国省级地图，不支持市级。
- 数据是静态的；不内置轮询、WebSocket、接口请求。
- `custom` 组件的 HTML/SVG 默认净化；只有加 `--allow-html` 时才原样插入，且仅用于可信内容。
- 中国地图数据的合规说明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 许可证

本 skill 的代码可自由用于内部与商业项目。第三方资源遵循各自许可证，见 `THIRD_PARTY_NOTICES.md`。
