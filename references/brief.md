# brief.json：契约模式

`brief.json` 是 PRD 与 `screen.json` 之间的可评审契约。它只描述内容、槽位、数据绑定和状态，不描述自由布局。

```bash
node bin/screen-gen.mjs brief brief.json --out screen.json --requirements requirements.json
node bin/screen-gen.mjs check screen.json --data data.json --requirements requirements.json
```

## 模式

- `contract`：固定模板 + 固定槽位，默认。
- `guided`：`template: "custom"` + `brief.layout`，保留自定义布局；槽位检查可退化。
- `free`：不经过 brief，直接写 `screen.json`；不属于契约模式。

## 顶层字段

| 字段 | 说明 |
|---|---|
| `version` | 固定 `"1.0"` |
| `mode` | `contract` / `guided`；缺省 `contract` |
| `template` | `operations` / `map-center` / `comparison` / `detail` / `custom` |
| `title` / `subtitle` | 标题原文 |
| `theme` / `stage` / `hud` / `footer` | 与 screen.json 同义 |
| `dataStatus` | 数据截至/版本/来源；会渲染成页脚口径胶囊 |
| `datasets` / `derive` / `state` | 与 screen.json 同义 |
| `slots` | 槽位数组；见下 |
| `layout` | 仅 `template:"custom"` 时使用 |

## 槽位

```json
"slots": {
  "kpi": [],
  "main.left": [],
  "main.center": [],
  "main.right": [],
  "bottom": []
}
```

- 数组顺序就是组件顺序。
- 组件未写 `id` 时，编译器稳定生成 `kpi-1` / `left-1` / `center-1` / `bottom-1`。
- 每个组件自动写入 `slot` 字段，供 `slot` 门禁检查。
- 槽位只锁位置，不锁组件类型；`main.center` 可以是 chart、map、table、hero。

## 自动需求门禁

`--requirements` 会从 brief 生成：

- 每个槽位的 `slot` 检查；
- 每个组件标题的 `textExact` 检查；
- 标题里含 `{axis}` 的 `boundTitle` 检查；
- 有 `dataStatus` 时的 `source` 检查。

这让“KPI 简写、KPI 放错栏、标题不跟状态切、没有数据口径”在 `check` 阶段直接失败。

## 标题随状态切换

```json
{ "title": "{system} 用户发展态势" }
```

状态渲染时会把 `{system}` 替换为轴选项的 `label`。也可以在每个 state option 的 `widgets` 里显式覆盖标题。

## 与 Free 模式的关系

Contract 适合重复交付、多人评审、跨 agent 对齐的屏；Free 保留给一次性视觉探索、GIS、异形屏。  
不要强制所有需求走 brief，否则会限制结构上限。
