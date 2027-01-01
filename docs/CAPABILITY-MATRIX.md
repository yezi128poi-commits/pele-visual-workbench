# 图表能力矩阵（0.35.0）

模板画廊 2.0 覆盖 **32 类图**，包含 48 个模板变体，中英文源码去重后共 **88 份**。勾选「插入时附带 %% 语法提示注释」会在图种声明下方加入当前语言的格式说明和注意事项。双语模板与片段由 `pele@1.13.0` 解析、渲染测试覆盖。

## 1. 可视化编辑器（11 类）

下表按 `src/editCapability.ts` 的正常分派列出 7 类结构编辑器和 4 类表单编辑器。具体入口取决于当前源码能否安全往返。所有可视化编辑器均提供「源码」入口，切换时先提交聚焦字段，再将草稿和最近一次保存成功的版本交给源码工作台。

| 图种 | 模式 | 可编辑内容 | 保真与边界 |
| --- | --- | --- | --- |
| `flowchart` | 结构 | 原生 SVG 画布、节点、连线、嵌套子图、属性与源码抽屉 | 部分支持时列出未知行，保留原文 |
| `mindmap` | 结构 | 大纲、分支、层级、形状、根节点与标签 | 多根导图转源码 |
| `gantt` | 结构 | 任务条与名称快速编辑、日期、依赖、里程碑、标签 | 保存时提交正在编辑的任务，复杂语法转源码 |
| `timeline` | 结构 | 分组、时间点、事件与续行，方向可选自动、LR、TD | 支持只有时间的条目，孤立续行转源码 |
| `kanban` | 结构 | 列和卡片排序，编辑 `ticket`、`assigned`、`priority` | 保留未知元数据 |
| `quadrantChart` | 结构 | 原生 SVG 单画布、点位拖动、就地编辑与检查器 | `Fail-Partial` 保留高级语法，几何识别失败时可用检查器 |
| `treeView-beta` | 结构 | 多根大纲与原生 SVG 双向选中、重命名、折叠和层级调整 | 支持缩进和树线写法，结构核对失败时仍可操作大纲 |
| `pie` | 表单 | 标题、数据、占比、滑块、排序与配色 | 同名数据按 Pele 合并顺序移动 |
| `xychart` | 表单 | 坐标轴、柱形与折线系列、配色和显示选项 | 无法对应表单的点标签或重复轴定义转源码 |
| `journey` | 表单 | 分段、任务、参与者、评分，语义画布支持双击或 Enter 快速编辑 | 评分限 1–5 整数，任务重排时保留随行注释 |
| `wardley-beta` | 表单 | 语义画布、阶段、锚点、组件、演进、注释与连线创建 | `pipeline` 等未覆盖指令转源码 |

### 四象限单画布

- 拖点时透明叠层和原生 SVG 共用坐标系，以 60fps 为目标更新准星和坐标。移动期间 Pele 渲染次数为零。松手且位置改变时提交一次、重绘一次、记录一个撤销步。按 Esc 可取消拖动。
- 双击点位、象限名或轴标签就地编辑，双击绘图区空白处按坐标反算加点。方向键微调 0.01，按住 Shift 微调 0.1。按 `Ctrl/Cmd+/` 开关源码抽屉。
- 遇到 `classDef`、`:::` 和未识别的点样式时显示保留提示。未修改的行逐字节保留，编辑已知样式时保留未知片段。

### 目录树双模工作台

- 大纲支持多个根。Enter 新增同级节点，Tab / Shift+Tab 调整层级，Alt+↑/↓ 调序，F2 重命名。点选原生 SVG 可定位大纲，双击可改名。按 `Ctrl/Cmd+/` 打开智能源码抽屉。
- 支持目录后缀 `/`、`##` 注释、`icon(...)` 和 `:::` 样式。树线写法会随增删和移序重算 `├──`、`└──`、`│`。绑定 SVG 时按先序核对节点名与类型，区分不同目录下的同名节点。

## 2. 智能源码与填空向导

全部 **32 类** 提供中英文语法速查、插入片段与 `%%` 注释。下列 **21 类** 默认打开源码工作台，其中前 20 类使用 Quicker 式声明式填空向导。时序图另有 3 项专用向导。

| 图种 | 可插入的结构与校验 |
| --- | --- |
| `eventmodeling` | 新增或重置时间框时避开已有编号。新增数据卡时预填光标上方首个尚未定义的 `[[名称]]` |
| `sankey` | 新增流向，支持中文和 Unicode 节点名，如 `广告,访问,100`。来源、去向必填，流量为正数，含英文逗号的名称自动加引号 |
| `stateDiagram-v2` | 状态转换、状态备注 |
| `erDiagram` | 实体关系、基数和实体字段 |
| `classDiagram` | 类成员、方法与类间关系 |
| `requirementDiagram` | 新增需求时自动取号，选择风险和验证方式，插入需求关系或实现元素 |
| `gitGraph` | 提交记录、分支、合并 |
| `packet` | 新增位段，默认从当前最大位之后接续 |
| `venn-beta` | 集合、交集 |
| `radar-beta` | 维度、曲线 |
| `C4Context` | 系统、容器与调用关系，C4 系列共用指南 |
| `usecase-beta` | 角色与用例连线 |
| `architecture-beta` | 服务与连线 |
| `block-beta` | 布局块 |
| `cynefin-beta` | 情境条目 |
| `agentflow-beta` | 任务流程组 |
| `railroad-ebnf-beta` | 文法规则，`railroad-beta` 使用函数写法 |
| `ishikawa-beta` | 原因分组 |
| `treemap-beta` | 带权叶子 |
| `swimlane-beta` | 泳道分组 |
| `sequenceDiagram` | 专用向导插入参与者、消息、备注 |

### 编辑与预览

- 源码工作台与目录树抽屉复用宿主 CM6，零新增运行时依赖。Flexoki 七色词法区分关键字、常量、标识符、标签、标点、数字和注释。空行根据所在区块或邻近语句提示格式。CM6 加载失败时使用纯文本框。
- 插入向导和片段时，空行直接填入，非空行在下方另起一行，保留缩进和换行符。语法错误时淡化保留上次成功的预览并禁用保存，首次渲染失败时显示错误占位。
- **源码行 ↔ 原生 SVG** 适用于源码工作台中可识别的节点。先匹配 `data-id`，再用语义节点的明确标签定位。移动光标只更新聚光，Pele 渲染次数为零。连续点击同一节点按定义行、引用行循环跳转。例如事件建模的 `AddItem` 可关联时间框中的 `[[AddItem01]]` 和 `data AddItem01 {`。
- 旧图淡化或命中不明确时跳过联动。导出按当前草稿独立渲染，临时聚光不会进入产物。

## 3. 定位、保存和写回

- 识别 Mermaid 块时按 CommonMark 围栏规则跳过外层代码示例，闭合围栏须与开围栏同字符且长度足够。
- 预览随草稿更新。保存修改前由宿主 Pele 执行 `parse` 与 `render` 双重校验，失败时保留草稿。未修改保存保留原始源码。
- 同文件分屏优先选择发起编辑的窗格，核对视图仍存活、文件路径一致且处于源码模式。失效后查找同文件的其他源码视图，再回退到磁盘写回。

## 4. 各图种的编辑细节

### 流程图

- 外观写源码 `style`，受管理块只覆盖插件写入的节点，源码 `style/classDef` 优先；CSS 皮肤是环境外观，不改 `.md`。
- 已知边界：解析器只懂常用子集；`A@{ shape: ... }` 与多行引号标签会进 `unknown`，顶部标“部分支持”，不阻止编辑但提示改用源码。

### 思维导图

- 0.18.0 起工具栏有“折叠全部 / 展开全部”和同级“上移 / 下移”。折叠全部只收起有子级的后代、默认保留顶层分支，是编辑器视图状态，不改源码、不标脏；选中项被折叠时上移到第一个折叠祖先。同级移动只允许同一父级内换位，根/首/尾按钮原生 disabled。
- 0.18.1 起非根节点可“复制分支”：复制子树全部换新 id，插入原节点之后并选中副本根；复制根标签追加当前语言的“副本”（英文 copy），子节点注释与 `::icon` directives 保留，复制根前的分区注释不复制。Mermaid prefix 保留，因此源码写成 `前端(前端 副本)`，同图可能出现重复 `data-id`。
- 0.18.2 修正复制后的预览高亮：原节点与副本可能同标签、同 `data-id`，旧实现按标签找第一个，会把副本子节点高亮到原分支；现用 `previewTarget()` 计算 data-id + 同名出现序号，根节点用 `.pele-root`。源码里的重复 id 仍在，未改写 prefix。
- 0.18.4 起支持 Alt+↑/↓ 同级移动：焦点在节点输入框时，只有单独 Alt+方向键触发；普通方向键仍移动文本光标，Ctrl/Meta/Shift 组合与 repeat 不触发。移动后标脏、压撤销并保持焦点。方向键导航（在节点间移动焦点）仍未做。
- 0.18.3 起支持多行粘贴：粘贴为所选节点的子分支，按缩进建层级（tab=4），空行忽略，Markdown 列表前缀与 `1.`/`1)` 去掉，`%%` 注释附着下一节点、末尾注释附着最后节点，`::icon`/`:::class` 附着前一个节点；`前缀[标签]` 等形状前缀只在“前缀不含空白”时解析，避免把 `研究 [A]` 误判。单行粘贴仍走原生输入，不承诺 frontmatter/完整 Mermaid 源码粘贴。
- 0.23.0 起支持 Pele 的多行 Markdown 标签：节点写成 <code>["`</code> + 物理换行 + <code>`"]</code>，解析器把后续物理行拼成一个标签，树层级不变；未编辑时 parse→serialize 逐字节一致。编辑框为 <code>&lt;textarea rows="2"&gt;</code>，Enter 换行、Ctrl/Cmd+Enter 提交并失焦、Tab 切焦点、输入法组词中不触发结构快捷键，textarea 内粘贴保持原生。未闭合或缺少右方括号时抛 <code>MindmapUnsupportedError</code>，入口 Notice 具体原因并打开源码面板；输入框不渲染行内 Markdown，首版继续现有大纲、不迁移树形画布。
- 0.24.0 起每行有形状下拉：默认/矩形/圆角/圆形/云形/爆炸/六边形，只重写源码 `open/close`，保留 prefix、标签、children 与 directives；root 与带 id 前缀节点共用同一套能力，多行标签固定矩形。带 id 前缀不能选“默认”（Mermaid 没有保留 id 的无形状写法）；标签为空或含 `)` `]` `}` 或双引号时拒绝套形状并提示。Pele 可解析但不是规范对的写法显示“自定义（保持）”，选中规范形状后归一化；根节点在纵向/窄布局下只有矩形/圆角保持。
- 0.25.0 起工具栏有「设为根」：选中非根节点后沿根→节点路径反向重挂，旧根与路径上每一级成为新根的子级；保留注释、directives、子树顺序与 CRLF，可撤销。多根仍退源码。
- 0.28.0 起工具栏「root 写法 / id 写法」按 Pele 真实渲染差异切换整张图：root 写法把根写成 `root((...))` 圆形根，非根去掉 id 前缀并用裸标签（多行 Markdown 标签保持方框）；id 写法给每个节点补 `id1`、`id2`… 并把所有节点改成 `idN[...]` 方框。转换保留层级、注释、directives、多行标签内容与 CRLF，转换前后是同一棵树；标签为空、含括号/方括号/花括号、以 `::`/`%%` 开头，或含右括号/引号/反引号时无法安全套目标形状，整体拒绝并提示改用源码。按钮按当前写法 disabled/active；混合写法可归一化；不保证纯标签 nodeId 稳定。
- 图标与逐节点颜色仍没有 UI；需要时回源码。

### 饼图

- 配色走 Pele 原生 8 槽：第 9 个扇区回到第 1 色；预设写 `config.themeVariables.pie1–pie8`，其他 frontmatter/config 原样保留。
- 内联 `themeVariables: {...}` 或嵌套同名键只读保留，不强行改写；逐扇区颜色仍不做（Pele 的 `data-id` 是标签文本，重复标签会合并）。
- 0.30.0 起每行有数值输入 + 滑块，实时显示占比与色块；总量 >100 合法、按相对量提示，全零显示「暂无可绘制占比」，负数/非数字行内警告。
- 拖动把手、Alt+↑/↓、按数值排序都按 Pele 合并后的 slice 顺序工作；同名组整体移动，避免后续同名行抢到第一次出现的值。一次滑动/排序只记一个撤销步，拖动中 Esc/pointercancel/失焦恢复原顺序且不进历史。
- `src/pieModel.ts` 逐行保真：未编辑保存逐字节不变，只改数值/标题只 patch 目标行，排序只移动数据行及紧随 `%%` 注释，frontmatter/config/`accTitle`/未知行保留。

### XY 图

- xychart 0.17.0 起有结构表单：图表标题；X 轴类型（分类/数值范围）、分类或最小/最大值、X 轴标题；Y 轴标题与范围；系列表 type（bar/line）、名称、数值，支持增删和上下移动。
- 源码按行局部改写：只重写用户实际修改的 title/x-axis/y-axis/series 行，未改行保留原始写法；没有任何字段变化时保存结果与原文逐字节相同。frontmatter、`xychart-beta`、`horizontal`、`accTitle/accDescr`、注释都原样保留。
- 点标签（`line [25 "上线", 45]`）、未知指令、重复 title/axis 无法安全对应到表单字段，整图退源码并提示，不做逐行猜测。
- 分类数与系列数值数不一致时状态条标黄，说明 Pele 会按分类数截断或留空、笔记里的数值不会被删除；不阻止保存。
- xychart 0.14.4 外观探针（Obsidian 1.15.1 + npm pele 1.13.0）：`plotColorPalette` 输入列表不限长度；渲染时扩展成 8 个系列色槽（短列表循环补齐，超过 8 项只取前 8 项），系列数超过 8 后再循环这 8 个槽。它只影响 bar fill / line stroke 与点 / legend，不影响 title、axis labels、data labels；`titleColor` 未生效。`config.xyChart.width/height/showDataLabel/showTitle/showLegend` 与 xAxis/yAxis 的 `showTitle/showTick/showLabel/showAxisLine` 生效。
- 配色读写只认 `config`/`themeVariables`/`xyChart` 的直接子键；内联 config、内联子 map 或 flow 写法整块保留并禁用字段，界面提示改用源码。0.17.2 起 8 色值与预设一致即识别（大小写不敏感），手写 4/9 色仍回显 custom，选 custom 不改写；改配置值时保留行尾注释。颜色是源码固定值，不随 CSS 皮肤变化；仍不承诺逐系列颜色或 `titleColor`。

### 用户旅程

- 0.32.0 源码重排：`serializeJourney` 按任务块（行尾 `#` + 紧贴上方、无空行隔断的连续 `%%`）分配到目标分段槽位，只重建受影响分段；section header/frontmatter/header/其它分段逐字节保留，移动行只改缩进；删除分段只删 header，任务按原顺序并入前一段（首个分段删除则归未分段）；CRLF/最终换行保留。`effectiveSectionId` 先判 `sectionId === null`，修复显式移到未分段被写回前一段。
- 评分只接受 1–5 整数。Pele 渲染会把越界值 clamp 到 1–5，但插件不静默 clamp：0/6/2.5/负数/非数字、名称含 `:` `#` `;`、额外冒号、未知指令、重复 header、未闭合块 accDescr、混合行尾都带行号回退源码，并保留原文。
- `src/journeyModel.ts` 逐行保真：未编辑保存逐字节不变，只改任务/标题/accDescr 只 patch 目标行；frontmatter、`%%` 注释、行序、最终换行保留；删除分段时任务转未分段，不丢任务。

### Wardley 地图

- 坐标源码顺序是 `[visibility, evolution]`，内部 0–100；`1.0` 是 100%，`0.01` 是 1%，`1.04` 是 1.04%；只改一轴时另一轴原 token 原样保留，拖到 1% 写 `0.01`，不把 1.04 舍入成 1.0，也不生造裸整数 `1`。阶段边界只在字段精确输入，必须全有或全无、递增、末项 1.0。
- `link` 解析先查 id、再按 label；`evolve` 只认 id。`->`/`-->` 无方向，`+>`/`+<`/`+<>` 才有流向；线型与流向可同时存在。改名同步 anchor/component 声明、link 两端与 evolve 目标，作为一个撤销步。
- 箭头标签保留 `+'label'>` 写法；节点行、阶段行、note 行只改目标 token；未编辑保存逐字节不变，frontmatter/`%%` 注释/CRLF/最终换行保留。`src/wardleyModel.ts` 为行保真模型，`src/editor/wardleyCanvas.ts` 为语义画布，`src/wardleyModal.ts` 为默认收起字段抽屉的专属编辑器。
- 画布阶段带从左到右、纵轴 visibility；节点拖动 3px 阈值、0.1 量化，一次 pointerup 一个撤销步，Esc/pointercancel/失焦/拖动中 Ctrl/Cmd+Z 恢复；方向键 1、Shift 5，Delete、Enter、Home/End。`.pg-wardley-links` 与 plot 同尺寸，连线端点按百分比落到节点中心。

## 5. Excalidraw 输出桥接

- **Mermaid 原生元素**：`ExcalidrawAutomate.addMermaid(source)`。Extras 能拆时得到框/文字/连线等独立元素；只能整图时插入 image 并明确提示。flowchart 实测 3 框 + 3 文字 + 2 箭头，框与箭头有 binding；gitGraph 实测整图。
- **SVG 元素**：Pele 对点菜单时的当前草稿渲染自包含 SVG（默认透明背景），`importSVG()` 后 `addElementsToView()`。文本/柱/线可独立选取；xychart 实测 35 个元素、中文保留，但颜色/曲线可能被 Excalidraw 近似处理。
- **目标画布**：只列已打开且非只读的 Excalidraw；0 个提示、1 个直写、多个先选；同文件多分屏按库内路径去重。写入前复核 leaf/view/path/只读，目标关闭或切换则取消。
- **可撤销**：插入进入 Excalidraw 历史，宿主用 `api.history.undo()` + 重开验证；个别情况下第一次 undo 可能只撤掉一条状态，需要等画布稳定或多按一次。
- **并发与目标隔离（0.20.1）**：每次写入按目标画布取独立 `getAPI(view)` 实例，同一画布串行；旧版 Excalidraw 无 `getAPI` 时退回全局实例并串行所有画布。两次发送重叠时不会把 A 的内容写进 B，写入前仍复核 leaf/view/path/只读。
- **导出取图（0.20.1）**：普通 PNG/SVG/复制 PNG/PDF 不依赖页面上可能滞后的预览 SVG，统一按点菜单时的当前草稿离屏渲染；源码/思维导图/通用表单的 200–240ms 防抖不再导致导出旧图。
- **皮肤作用域（0.20.1）**：SVG 桥接的离屏快照会继承当前弹窗的 `pele-skin-*`，「仅弹窗」皮肤也能保留配色；整窗皮肤仍由 body 类生效。
- **迁移身份（0.20.1）**：只有旧 manifest 的 id 为 `pele-editor` 且 author「本地构建」或 name「Pele 结构编辑器」时才带入设置/停用；同 id 上游 Pele Editor 不受影响。
- **发布前复核（0.20.2）**：目标复核不再只发生在提交前，而是作为 `validateBeforePublish` 传进 Excalidraw 的 `view.addElements`，在异步文本解析之后、`updateScene` 之前同步执行。目标在这段时间关闭/换文件/只读时抛错，场景不发布并提示「目标画布已关闭、切换或变为只读，本次插入已取消。」。
- **实例释放（0.20.2）**：`getAPI(view)` 得到的独立 Automate 实例在成功、转换失败、发布拒绝后都在 `finally` 中 `destroy()`；旧版共享实例由 Excalidraw 管理，不释放。
- **旧版回退（0.20.2）**：没有 `view.addElements` 的旧版 Excalidraw 只能走提交前复核并回退 `addElementsToView`，仍无法覆盖异步解析窗口；这是兼容边界，不改变图表能力。
- **边界**：不创建/切换画布、不反向写回 Mermaid、不复制 Extras 转换器；Mermaid 原生能否拆分、SVG 近似程度都由 Excalidraw/Extras 决定。各图仍以 Pele 里的 Mermaid 源码为持久数据；宿主已确认 `getAPI` 每次调用返回独立实例；P1 双画布 UI 并发未复现，由单测覆盖。

## 6. 色带预设

- **四组短路线**：紫黄夕阳（violet-sunset）、蓝橙时刻（blue-orange）、粉紫微光（pink-glow）、青柠清晨（lime-morning）。每组 16 个色标，0% 到 100%。
- **Flow 色序列**：16 个节点逐色使用原始 16 HEX；其它节点数按位置 i * 15 / (N - 1) 在整条带均匀采样并保留首尾；落在色标返回原始 HEX，否则相邻色标沿 OKLCH 短色相插值；N=1 返回首色。反转完整 stops，不只交换首尾。应用后写 style 行 fill，受管理块同时记录完整 stops。
- **Pie / xychart**：从同一条带均匀采样 8 色并保留首尾；Pie 写 config.themeVariables.pie1 到 pie8，xychart 写 config.themeVariables.xyChart.plotColorPalette。仍只写安全子键，保留其它 frontmatter、注释、内联 config 与未覆盖字段。
- **预设保存**：多色预设保存完整 stops，不降级成首尾两色；旧两色预设与用户已有预设继续读取。Obsidian 宿主不支持 window.prompt()，0.21.1 改为「预设名称」Modal（Enter 提交、空名取消）。
- **Pie 标题保真（0.21.1）**：pie title 八段占比 这类同行标题在表单打开再保存后不再丢失；showData 同行写法同样保留。
- **内置列表收口（0.21.2）**：内置色序列只保留四组 16 色短路线；Outrun / Sunset / Flame / Iceberg 不再出现在画布预设与设置页内置列表。只删内置项，不删除设置、不迁移用户数据；旧两色预设仍按 {first,last} 读取并按两色插值，不会自动转成 16 色 stops。
- **能力边界**：颜色固定 HEX，不随五套皮肤/明暗主题变化；浅色短路线相邻色差小，适合顺序/渐变语义，不适合强区分分类；16 节点逐色是特例；未改五套皮肤，图标皮肤留到下一阶段。

## 7. 编辑器外观同步

默认使用 `obsidian` 原生外观。Air Bloom 提供冰川薄雾（`mist`）、紫藤空气（`wisteria`）、抹茶晨露（`matcha`）和珊瑚晨曦（`coral`），均有亮暗主题。

- **配置**：`appearance.syncEditor` 默认 `false`；旧 `data.json` 缺字段或值不是布尔 `true` 时保持关闭。`appearance.scope` 仍只控制图表皮肤（app / editor），两者独立。
- **作用对象**：只有 Pele 编辑器容器（`.pg-modal / .pg-tpl-modal / .pg-data-modal / .pg-source-modal / .pg-help-modal / .pg-skin-preview`）在非 `obsidian` 皮肤且同步开启时获得 `data-skin-sync`；`obsidian` 不挂属性，直接保留现有工作台样式。
- **导出**：仍只读 Mermaid 源文本与 `--pele-*`，不读 `data-skin-sync`、不复制 `--pg-*`；同源图在同步开/关时导出 SVG/PNG 结果一致（宿主 SHA256 相同）。
- **能力边界**：同步只改编辑器外壳，不改 Obsidian 原生 Modal 外壳、全局侧栏或笔记正文；不改变 Flow/Pie/XY/Gantt 等任何图的解析、编辑或写回能力；设置页在 popout 文档时需同时更新主窗口与 popout。
