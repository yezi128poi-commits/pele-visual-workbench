# Wardley Map 阶段四：实现前设计（0.33.0 草案）

> 状态：设计稿，未实现，等待确认。本文只定义范围、模型、交互与验收；不改版本、不改源码。

## 0. 结论摘要

- 推荐做专属 `WardleyModal`：语义画布 + Pele 预览 + 可收起字段抽屉，沿用 Journey 0.32.1 的工作区/缩放/抽屉模式。
- 首版只覆盖 Wardley 的核心价值图：title/acc、阶段、anchor/component、基础连线、evolve、note；pipeline、annotations、accelerator/deaccelerator 首版安全回退源码。
- 画布是 0–100 语义坐标，不是 Pele SVG 的复刻；预览才是 Pele 的权威结果。
- 源码保真是硬约束：未编辑保存逐字节不变；只改目标行；frontmatter/config/注释/行序/CRLF/最终换行保留。
- 节点改名必须同步所有 link/evolve 引用；重名、未知引用、部分阶段边界一律回退源码，不能猜。

## 1. 目标与非目标

### 1.1 目标

1. 让 Wardley 从“只能写源码”升级为可拖节点、可精确改坐标、可维护连线的编辑器。
2. 保留现有插件契约：笔记里持久保存 Mermaid 源码，Pele 负责最终渲染。
3. 复用已有的保存/关闭/撤销/导出/错误提示基础设施，不另造一套。
4. 对 Pele 1.13.0 的真实语法和渲染限制做出显式取舍，不静默丢语义。

### 1.2 非目标（首版）

- 不把 Pele SVG 当作可拖画布，不改 Pele 的布局算法。
- 不做第二套 Wardley 渲染引擎；画布只表达语义坐标和可编辑对象。
- 不做 pipeline、annotations、accelerator/deaccelerator 的画布编辑。
- 不做阶段边界的画布拖拽；首版在字段抽屉里精确输入。
- 不做实时写回；保存仍是显式动作。
- 不做自动布局、自动避让、节点分组、多人协作。

## 2. Pele 1.13.0 事实核对

### 2.1 识别与入口

- 检测：`<pele-upstream>/src/detect.ts:72` 使用正则 `/^\s*wardley-beta/i`。
- 插件现有 `gallery2.ts:261-267` 的模板已经是合法的最小 `wardley-beta` 示例，坐标顺序为 `[visibility, evolution]`。
- 插件当前没有 `wardley` 的 `DataKind`、`EditorKind`、`detectKind` 和入口分发；这是阶段四要补的接入点。

### 2.2 语法面

`<pele-upstream>/src/diagrams/wardley/parser.ts:89-137` 的词法包含：

- `size [w, h]`，整数。
- `title`、`accTitle:`、`accDescr:`/块 `accDescr {}`。
- `evolution A -> B@0.5 / Second -> C`，阶段名可带 `@boundary` 和 `/secondName`。
- `anchor Name [visibility, evolution]`、`component Name [visibility, evolution]`。
- `label [x, y]`、`(build|buy|outsource|market)`、`inertia` 或 `(inertia)`。
- `note "text" [visibility, evolution]`。
- `evolve Name target`。
- 连线：`A -> B`、`A --> B`、`A -.-> B`、`A +> B`、`A +< B`、`A +<> B`、`A +'label'> B`，以及行尾 `; label`。
- `pipeline Parent { component Child [evolution] }`。
- `annotations [x, y]`、`annotation n,[x, y] "text"`。
- `accelerator Name [x, y]`、`deaccelerator Name [x, y]`。

坐标必须是 `[0-9]+\.[0-9]+`，整数不合法；名字含中文/空格时必须加引号，裸名只接受 Pele 的 `NAME_WITH_SPACES` 规则。

### 2.3 坐标语义

`<pele-upstream>/src/diagrams/wardley/model.ts:12-25`：

- 源码顺序是 `[visibility, evolution]`。
- 内部 `x = evolution`、`y = visibility`。
- `value <= 1` 按比例乘 100；`value > 1` 按百分数。`1.0` 等于 100%，`0.01` 等于 1%，`1.01` 等于 1.01%；裸整数 `1` 被词法拒绝。
- 超过 100 或小于 0 报 semantic error。
- 画布必须把 `y` 反过来：`top = 100 - visibility`。
- 写回后必须用 Pele 重新解析并比较语义：1% 不能写成 `1.0`（会变 100%），1.04% 不能舍入成 `1.0`。

### 2.4 阶段边界

- `model.ts:49-55` 把阶段映射为 `name` 或 `name / secondName`，并只收集声明了 `@boundary` 的阶段。
- `render.ts:104` 只有 `boundaries.length === stages.length` 才使用自定义边界。
- 部分阶段带边界时，Pele 不报错，而是退回等宽阶段；这是最危险的静默降级。
- 因此首版规则：要么全部阶段都有边界且严格递增、最后为 `1.0`，要么全部没有边界；部分边界直接源码回退。

### 2.5 pipeline 与引用

- `model.ts:84-109`：pipeline 父节点必须已存在且有坐标；子节点 `id = Parent_Child`，`x = evolution`，`y` 继承父节点。
- `render.ts:139-168`：pipeline 父节点会被强制放到管线框顶部中央，源码里的父坐标会被覆盖。
- `model.ts:112-123`：**link** 先用 id、再用 label 解析；重复 label 取第一个。
- `model.ts:125-130`：**evolve** 直接按 id 查找，引用缺失时 Pele 静默省略趋势，不报错。
- 结论：首版不编辑 pipeline；节点改名必须同步 link 两端和 evolve 引用，且不能有重名，否则改名会断链或命中错误节点。

### 2.6 连线类型与流向

`parser.ts:396-403` 与 `model.ts:112-123`：

- `A -> B`、`A --> B`：实线、**无方向标记**；不能把它们当成“显示箭头”的写法。
- `A -.-> B`：虚线、无方向标记。
- `A +> B`、`A +< B`、`A +<> B`：实线，分别表达正向、反向、双向流向，Pele 才画箭头。
- `A +'label'> B`：带 `label` 的正向流向；`A -> B; label` 把标签写在目标之后。
- 线型和流向可同时存在（例如虚线 + 双向）；模型必须分别保存 `dashed` 与 `flow`，不能只有一个枚举。
- 首版只接受“至多一个流向载体”（`fromPort`、`toPort`、`+` 箭头三选一）；同一行出现多个且不一致时回退源码，避免序列化后语义改变。
- 同一行同时有 `+'label'>` 和 `; label` 时 Pele 以前者为准；首版回退源码，不猜作者意图。

### 2.7 渲染与配置

- `render.ts:64-67` 读取 `size` 或 `config` 下 `wardley-beta` 的 `width`，默认 900；高度默认 600，并按宽度缩放，最小 0.75。
- `render.ts:78` 只有 `config` 下 `wardley-beta` 的 `showGrid === true` 才画网格。
- 主色 `var(--_c)`，线色 `var(--_l)`；Wardley 不读 `themeVariables`，只读 `config` 下 `wardley-beta` 的 `showGrid/width/height`。
- 因此首版只保留 frontmatter/config，不提供 grid/width/height 表单；要改这些继续用源码。

## 3. 首版范围

### 3.1 支持

| 能力 | 首版 | 说明 |
| --- | --- | --- |
| `title` / `accTitle` / `accDescr` | 编辑 | 单行和块 `accDescr` 都保留原风格 |
| `size` | 只读保留 | 不在表单中出现，避免把渲染尺寸当语义 |
| `evolution` 阶段名 / secondName | 编辑 | 有阶段行时编辑；没有时可新增一条 |
| 阶段边界 | 编辑 | 全有或全无；严格递增且最后 `1.0` |
| `anchor` / `component` | 编辑 | 名称、visibility、evolution、strategy、inertia |
| `label [x, y]` | 只读保留 | 首版不改标签偏移，避免画布与 Pele 的偏移语义分叉 |
| `note` | 编辑 | 文本 + 坐标 |
| `evolve` | 编辑 | 组件 + target；画布画趋势线 |
| 基础连线 | 编辑 | 线型（实线/虚线）与流向（无/正向/反向/双向）分开保存；`->`/`-->` 不产生方向标记 |
| `%%` 注释、空行、frontmatter、CRLF | 保留 | 不主动重排 |

### 3.2 回退源码

命中任一条就整块回退源码，并给出“第 N 行：原因”：

- `pipeline`、`annotations`、`annotation`、`accelerator`、`deaccelerator`。
- 阶段边界只写了一部分。
- 节点重名（解析后的名字相同，`A` 和 `"A"` 也算重名）。
- link 引用无法解析（先 id 后 label），或 evolve 引用不是已有 id；两者分别校验。
- 坐标不是合法的 decimal，或超出 0–100。
- 无法识别的语句、重复的 `evolution`、重复的 `size`。
- 连线词法无法稳定往返的写法（首版只接受列出的基础形式；多流向载体或双重标签直接回退）。
- `size`、`label` 偏移、frontmatter/config 不参与编辑，但必须保留。

回退不是“少支持一点”，而是保证不会把作者的高级语法保存坏。

## 4. 数据模型

新增 `src/wardleyModel.ts`，不要把 Wardley 塞进 `formSpec` 的扁平 rows。

### 4.1 文档

```ts
interface WardleyDoc {
  source: string;
  leading: string[];          // frontmatter 与关键字前注释/空行
  keyword: string;            // wardley-beta
  header: WardleyHeader;      // title/acc/size/evolution
  rows: WardleyRow[];         // 正文每一行的原始记录
  nodes: WardleyNode[];
  links: WardleyLink[];
  evolves: WardleyEvolve[];
  notes: WardleyNote[];
  stages: WardleyStage[];
  eol: "\n" | "\r\n";
  finalNewline: boolean;
}
```

每一条语句都保留 `line`、`raw`、`indent`、`trailingComment` 和字段 span；未编辑时直接复用 `raw`。

### 4.2 节点

```ts
interface WardleyNode {
  id: string;
  kind: "anchor" | "component";
  name: string;
  visibility: number;   // 0–100
  evolution: number;    // 0–100
  visibilityStyle: "fraction" | "percent";
  evolutionStyle: "fraction" | "percent";
  strategy?: "build" | "buy" | "outsource" | "market";
  inertia: boolean;
  labelOffset?: { x: number; y: number }; // 只读保留
  line: number;
  nameSpan: Span;
  visibilitySpan: Span;
  evolutionSpan: Span;
  raw: string;
}
```

### 4.3 连线、演化、注释

```ts
interface WardleyLink {
  from: string; to: string;
  dashed: boolean;
  flow: "none" | "forward" | "backward" | "both";
  label?: string;
  line: number; raw: string;
}
interface WardleyEvolve { component: string; target: number; line: number; raw: string; }
interface WardleyNote { text: string; visibility: number; evolution: number; line: number; raw: string; }
```

### 4.4 阶段

```ts
interface WardleyStage { name: string; secondName?: string; boundary?: number; }
```

`boundary` 是阶段右边界，不是左边界；与 Pele `render.ts:109-112` 的 `start/end` 对齐。

### 4.5 错误

`WardleyUnsupportedError extends Error`，携带 `reason`、`line`、`text`；`capabilityFor` 直接把它转成用户可见的“第 N 行：原因”。

## 5. 序列化与保真

### 5.1 未编辑

- `serializeWardley(doc)` 在没有任何 dirty 字段时返回原始 `source`，逐字节一致。
- 解析后立刻序列化必须等于输入；当前上游 Wardley corpus 为 **19** 份，全部纳入语料测试。
- 其中首版支持的样例验证逐字节回环与局部修改；含 pipeline/annotations/forces 等高级语法的样例只验证回退原因、物理行号和原文完整。若后续补到第 20 份，必须在测试里注明来源与预期行为。

### 5.2 只改目标

- 拖动节点只替换该行 `visibilitySpan` / `evolutionSpan`，保留缩进、空格、`label`、strategy、inertia、行尾注释。
- 改 title 只替换 title 行；改 acc 只替换 acc 行；改阶段只替换 `evolution` 行。
- 改 link 只替换该 link 行；改 evolve/note 同理。
- 新增行插到同类最后一行之后；删除行只删该语句及其紧贴的 `%%` 注释块。

### 5.3 改名

- 节点名是 Pele 的 id，也是 link/evolve 的引用名。
- 改名时，同一次提交内重写该节点行、所有 `from/to` 等于旧名的 link 行、所有 `component` 等于旧名的 evolve 行。
- 引用行只替换名字 token，保留箭头、标签、缩进和注释。
- link 先按 id 再按 label 解析；evolve 只按 id 解析。改名后要分别重新解析并校验，evolve 引用缺失会静默丢趋势，不能只靠 link 校验。
- 官方示例的合法裸名（如 `Cup of Tea`）和带引号的中文名都必须有往返/改名测试。
- 改名后名字不能为空、不能与现有节点重名；任何引用无法安全替换就整体拒绝，不写半套。

### 5.4 坐标格式

- 内部统一用 0–100 的百分数，量化到 0.01；写回时再按原 token 风格格式化。
- 原轴是比例：写 `value / 100`，最多 4 位小数，至少保留一位，例如 1% → `0.01`、1.04% → `0.0104`、63% → `0.63`、100% → `1.0`。
- 原轴是百分数：只有新值 `> 1.0` 才写百分数，最多 2 位小数，例如 1.04 → `1.04`、63 → `63.0`；新值 `<= 1.0` 必须改用比例，1% → `0.01`，绝不写 `1.0`（会被 Pele 当成 100%）。
- 只改一轴时，另一轴复用原始 token，不重新格式化，避免制造无意义 diff。
- 新节点默认比例，写 `0.50`；绝不输出整数坐标，Pele 的 `WARDLEY_NUMBER` 要求小数点。
- 每次写回后重新 `parse`，比较两轴内部值；坐标语义不一致就拒绝保存。

### 5.5 名称与引号

- 原名字带引号就保留引号风格；裸名可安全解析就继续裸写。
- 中文、空格、括号、逗号、`@`、`/`、`:`、`#`、`;`、`%` 等一律用双引号包裹。
- 名字内的反斜杠和双引号按 Pele `stringValue` 的转义规则写回。
- 改名后名字不能为空，不能与现有节点重名。

## 6. 能力判定与入口

1. `src/dataModel.ts`：`DataKind` 增加 `"wardley"`，`detectKind` 增加 `/^wardley-beta\b/i`。
2. `src/editCapability.ts`：`EditorKind` 增加 `"wardley"`；新增 wardley 分支，解析成功返回 `{editor:"wardley", mode:"structure", kind:"wardley", safety:"full"}`，失败返回 `editor:"none"` + `source` + 带行号的 reason。
3. `src/main.ts`：在 journey 分支后、builder 分支前接 `WardleyModal`；异常 Notice 后打开 `SourceModal`。
4. `src/gallery2.ts`：保留现有模板，但补一条阶段和一条 `evolve`，让新用户一打开就能看到画布的核心对象。

## 7. 画布交互

### 7.1 视图

- 0–100 双轴：x=evolution 从左到右，y=visibility 从下到上。
- 背景画阶段列、四等分网格、轴标题；阶段名和边界来自 `evolution`。
- anchor 用粗体标签、component 用圆点；strategy 用外环，inertia 用短竖线。
- 节点标签可读性优先，重叠时允许换行/省略，不复制 Pele 的自动避让。
- 画布最小宽度 560px；窄窗内部横向滚动，不挤压到不可读。

### 7.2 拖动

- `pointerdown` 记录起点，移动超过 3px 才进入拖动。
- 实时更新草稿坐标、画布和预览；`pointerup` 才提交一次撤销步。
- `Esc`、`pointercancel`、窗口失焦、拖动中 `Ctrl/Cmd+Z` 都恢复拖动前快照，不写历史。
- 坐标 clamp 0–100；落点按 0.01 比例量化，显示按原坐标风格格式化。
- 拖动时给目标节点焦点环，并在底部 live 区播报当前 visibility/evolution。

### 7.3 键盘

- 方向键：每次 1 个百分点；`Shift` + 方向键：5 个百分点。
- `Tab`/`Shift+Tab` 在节点间移动焦点；`Enter` 打开抽屉并聚焦该节点名称。
- `Delete`/`Backspace` 删除选中节点；被引用时拒绝并提示先改连线/演化。
- `Home`/`End` 在阶段内移到最左/最右。
- 所有快捷键在输入框内不拦截。

### 7.4 选择

- 单选节点；`Shift` 点击暂不做多选，首版只做单节点编辑。
- 选中节点在画布和字段抽屉双向同步。
- 选中 link 首版只通过抽屉列表，不在画布做细线命中。

## 8. 字段抽屉

抽屉默认收起，按钮文案 `编辑字段` / `收起字段`，带 `aria-expanded` 和 `aria-controls`。开合不写源码、不标脏、不进历史。

抽屉内容按顺序：

1. 标题、无障碍标题、无障碍描述。
2. 阶段：名称、第二名称、右边界；没有阶段行时显示“添加自定义阶段”。
3. 节点：类型、名称、visibility、evolution、strategy、inertia、删除；表单选中与画布选中同步。
4. 连线：起点、终点、类型、标签、删除、添加。
5. 演化：组件、目标、删除、添加。
6. 注释：文本、visibility、evolution、删除、添加。
7. 只读区：`size`、`label` 偏移、frontmatter/config 提示。

新增节点/连线/演化/注释都用按钮显式触发，不靠空行自动补。

## 9. 预览、保存与撤销

### 9.1 预览

- 右侧（宽窗）或底部（窄窗）显示 Pele 预览，和 Journey 0.32.1 的布局一致。
- 每次提交后 180–250ms 防抖重建预览；预览失败显示错误条并禁用保存。
- 预览使用 `pele.render`，不自己拼 SVG。

### 9.2 保存

- 保存前重新 parse + render；失败保持打开并提示具体行。
- 保存成功走 `showToast`；关闭走 `DirtyCloseGuard`。
- 保存只写回当前块；目标块变化检测和代码块数量守卫沿用 `writeback.ts`。

### 9.3 撤销

- 用 `SnapshotHistory(60)` 保存整个 `WardleyDraft`。
- 拖动一次一个撤销步；字段编辑在 `change`/失焦时一个撤销步；连续输入不按每个字符记历史。
- 撤销/重做前先 `canvas.cancel()`，确保活动拖动优先被取消，不撤销更早一步。

## 10. 布局与可访问性

- 弹窗 `min(1180px, 94vw)` × `min(860px, 88vh)`，可拖拽缩放，复用 `.pg-resizer` 和 `modalWidthRatio/modalHeightRatio`。
- 宽窗：画布左、预览右；抽屉展开时占满底部一行，画布/预览上移。
- 窄窗：画布、预览、抽屉三行；抽屉内部滚动；不允许横向溢出。
- 画布节点使用可聚焦元素，`aria-label` 包含节点名、类型、visibility/evolution。
- 抽屉按钮、删除、添加、排序都有可访问名称；焦点在关闭抽屉后回到触发按钮。

## 11. 测试计划

### 11.1 模型

- 上游 corpus 19 例：首版支持的样例 parse → serialize 逐字节一致；高级语法样例验证回退原因、物理行号、原文完整。
- 拖坐标只改目标行；改 title/acc/stage/link/evolve/note 只改对应行。
- CRLF、最终换行、frontmatter、`%%` 注释、`label`/strategy/inertia 保留。
- 坐标：1% 写 `0.01`、1.04 不变成 `1.0`、只改一轴另一轴 token 不动；写回后重新 parse，两轴语义一致。
- 整数坐标、无法解析的坐标被拒绝；比例/百分数混写逐轴保留风格。
- link 与 evolve 分别校验：link 先 id 后 label，evolve 只按 id；缺失、重名、双重标签、多流向载体回退源码。
- 改名同步声明、link 两端、evolve 引用；用 `Cup of Tea` 和带引号中文名测试，一次撤销整体恢复。
- 重名、未知引用、越界、部分阶段边界、pipeline/annotations/forces 回退。
- 删除节点/连线/演化的引用保护。
- 写回结果交给 Pele parse/render：`->`/`-->` 无方向标记，`+>`/`+<`/`+<>` 才产生对应箭头；虚线+双向可同时保留。

### 11.2 画布

- 0/100 边界、y 反转、阶段列。
- 拖动一次一个撤销步；Esc/pointercancel/blur/Ctrl+Z 恢复。
- 方向键/Shift 步长、Tab 焦点、Enter 开抽屉、Delete 保护。
- 窄窗滚动保持、选中滚动进入视野。

### 11.3 弹窗

- 打开不写源码；未修改保存不调用 onSave。
- 开合抽屉不改数据/脏/历史。
- 预览失败禁用保存；保存成功后关闭。
- 关闭时 dirty guard。

### 11.4 能力判定

- wardley 识别成功进 `wardley`。
- pipeline/部分边界/重名/未知引用给带行号 reason 并回退 source。

## 12. <test-vault> 宿主验收

只在 `<test-vault>` 验收，不动 `<work-vault>`。

1. **官方 Tea Shop**：打开不变、拖动 Kettle、保存只改 Kettle 行、重开值持久、预览无报错。
2. **阶段 + 策略 + 惯性 + 标签偏移 + 连线 + evolve + note**：改 title、拖节点、改 strategy/inertia、改 link 标签；保存后检查未改行逐字节一致。
3. **改名引用**：用中文/带空格节点，改名后检查所有 link/evolve 引用同步，重开渲染正确。
4. **安全回退**：pipeline、annotations、accelerator、部分阶段边界、重名、未知引用分别打开源码并显示行号。
5. **frontmatter/CRLF**：`config` 下 `wardley-beta` 与注释、CRLF 保留；未修改保存字节不变。
6. **布局**：780×900 与 1500×950 各验收起/展开、无横向溢出、抽屉内部滚动、预览可读、弹窗可缩放。
7. **撤销/脏/关闭**：拖动后 undo/redo、开合抽屉不脏、未保存关闭确认、保存后 toast。

记录版本、测试数、三哈希、宿主错误。

## 13. 实施顺序

1. `wardleyModel`：解析、span、错误、序列化、改名引用。
2. 模型测试 + 官方 corpus 回环。
3. `editCapability` / `dataModel` / `main` / 模板接入。
4. `wardleyCanvas`：绘制、选择、拖动、键盘、取消。
5. `WardleyModal`：画布 + 预览 + 抽屉 + 保存/关闭/导出。
6. 画布/弹窗测试。
7. 0.33.0 构建部署、<test-vault> 窄宽验收。
8. README/HANDOFF/DESIGN/CAPABILITY 更新。

## 14. 风险与待确认

### 14.1 已识别风险

- 坐标精度和源码风格：比例/百分数混写时，必须逐轴保留风格，否则会制造无意义 diff。
- 改名引用：Pele 先 id 后 label，重名会命中第一个；首版必须拒绝重名。
- 阶段边界：部分边界在 Pele 里静默退等宽，必须由插件拦截。
- pipeline 父坐标被覆盖：不做 pipeline 编辑，避免画布与 Pele 不一致。
- 中文/空格名字必须引号；序列化要覆盖 Pele 的转义规则。
- 画布不是 Pele：标签避让/阶段宽度会有差异，必须在 UI 说明“预览为准”。

### 14.2 需要确认的取舍

1. **首版是否接受 pipeline/annotations/forces 回退源码**。推荐接受；全语法会显著扩大范围。
2. **节点改名是否自动同步引用**。推荐自动同步；否则改名会断链，不能算安全编辑。
3. **是否在画布上创建连线**。推荐首版只做抽屉列表；画布创建连线留到 0.34。
4. **是否支持 label 偏移编辑**。推荐首版只读保留；画布不复制 Pele 偏移算法。
5. **阶段边界是否允许画布拖拽**。推荐首版只做字段输入；边界拖拽涉及全有或全无和视觉误导。

## 15. 验收门槛

- `npx tsc --noEmit -skipLibCheck` 通过。
- `npm test -- --reporter=dot` 全绿，新增模型/画布/弹窗/能力判定测试。
- 0.33.0 三哈希与 <test-vault> 部署一致，宿主 `dev:errors` 干净。
- 官方 Tea Shop 和阶段/策略/连线/evolve/note 样例在宿主可编辑、可保存、可重开。
- 所有未支持语法都回退源码并给行号，不出现“保存后源码变短/丢注释”。
