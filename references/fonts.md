# Brand Kit 与可选字体子集（v8）

两件事：**品牌套件**把品牌元素映射到现有字段；**字体子集**让离线产物带上可控体积的品牌字体。

## Brand Kit（`brandKit`）

```json
{
  "brandKit": {
    "name": "星河能源",
    "nameEn": "STELLAR ENERGY",
    "logo": "./assets/brand/logo.svg",
    "mode": "dark",
    "colors": {
      "primary": "#22d3ee",
      "secondary": "#818cf8",
      "success": "#10b981",
      "warning": "#f59e0b",
      "danger": "#f43f5e",
      "surface": "rgba(6, 22, 42, 0.68)"
    },
    "font": "hud"
  }
}
```

- 只做**填空**：显式写的 `theme.*` / `header.brand` / `header.logo` / `header.titleEn` 永远优先。
- `colors` 别名：`primary→accent`、`secondary→accent2`、`success→ok`、`danger→bad`、`warning→warn`、`background→bg`、`surface→panel`、`surface2→panel2`；也可以直接写 `accent/accent2/bg/bg2/panel/panel2/border/text/text2/muted/grid/glow/ok/warn/bad/info/neutral`。
- `name` / `nameEn` / `logo` 只补 `header.brand` / `header.titleEn` / `header.logo` 的空缺；Logo 只能来自需求/品牌资料，不要自行编造。
- `mode` 仅在未写 `theme` / `theme.preset` / `theme.mode` 时用作深浅提示。
- `font` 预设（全部是本地字体栈，离线可用）：
  - `modern` 现代无衬线
  - `editorial` 编辑衬线（标题/数字走宋体/衬线）
  - `industrial` 工业窄体 + 等宽数字
  - `hud` HUD 等宽数字
  - `humanist` 人文无衬线 + IBM Plex Mono 数字
- `font` 也可以直接写字体栈对象：`{ "body": "...", "heading": "...", "numeric": "...", "display": "..." }`，映射到 `--font / --font-body / --font-title / --font-panel-title / --font-display / --font-num`。

## 字体子集（`fonts[]`）

```json
{
  "fonts": [
    {
      "family": "Stellar Display",
      "src": "./assets/fonts/StellarDisplay-subset.woff2",
      "weight": 700,
      "style": "normal",
      "license": "OFL-1.1",
      "unicodeRange": "U+0000-00FF, U+2000-206F"
    }
  ]
}
```

- `src` 支持本地相对路径（相对运行目录）或 `data:font/woff2;base64,...`；渲染时转成 data URI 内联进 `<style>`，产物仍是单文件离线 HTML，CSP 已允许 `font-src data:`。
- 远程 URL（`https://…`）会被校验拒绝；离线产物不加载网络字体。
- 最多 8 个字体面；`license` 建议必填（缺失只告警），渲染器把授权写入 `<meta name="screen-fonts" content="Family (OFL-1.1)"/>`，便于交付溯源。
- 子集化建议（本地工具，不引入依赖）：

```bash
# 只保留拉丁 + 数字 + 常用符号，体积通常 15–40 KB/weight
pyftsubset ./BarlowCondensed-SemiBold.ttf \
  --unicodes=U+0020-007E,U+00A0-00FF,U+2000-206F,U+2190-21FF,U+25A0-25FF \
  --flavor=woff2 --output-file=assets/fonts/BarlowCondensed-subset.woff2
```

- 中文字体体积大：建议只对内嵌的标题/数字做子集，或使用系统字体栈回退；需要中文品牌字体时提供子集文件 + `unicodeRange`，并在 `brandKit.font` 里把对应 family 放到字体栈首位。
- 常见开源授权：OFL-1.1（Inter / Barlow / IBM Plex / Noto Sans SC / JetBrains Mono 等）、Apache-2.0（Roboto / Noto 部分字体）。分发产物时请一并保留授权文本。

## 验证

- `node bin/screen-gen.mjs check <spec>`：校验 `brandKit` / `fonts` 字段、远程字体报错、缺 `license` 告警、品牌色对比度按合成后主题继续检查。
- `body { font-family: var(--font); }`、标题 `--font-title`、面板标题 `--font-panel-title`、数字 `--font-num` 全部由品牌字体变量接管，无需改组件。
