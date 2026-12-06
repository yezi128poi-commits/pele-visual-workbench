# 图表能力矩阵（0.33.0）

- 依据：Pele 实际解析/渲染行为，插件 0.33.0 源码与测试，Obsidian 1.15.1 宿主验收。0.33.0 新增 Wardley 核心版（阶段/锚点/组件/基础连线/evolve/note、`[visibility, evolution]`、默认收起字段抽屉、高级语法带行号回退），不新增图表类型，也不改变其它图的源码支持范围。0.32.0 只补 User journey 语义画布与布局级源码重排（分段 lane、1–5 轴、趋势线、拖动/键盘、默认收起字段抽屉；按任务块重排，注释随任务，未编辑逐字节，只改字段只改对应行），不新增图表类型，也不改任何图的源码语法支持范围。0.31.0 新增 User journey 专属表单（标题/无障碍描述/分段/任务/1–5 整数评分），仍不新增图表类型、不改任何图的字段/源码支持范围；0.30.2 只重做 Pie 滑块的视觉层（显式 DOM thumb、进度终点对齐），0.30.1 只修 Pie 的保真、滑块进度与实时提交，均不新增图表类型、不改任何图的字段/源码支持范围。0.19.1–0.19.6 只改编辑器外壳、timeline 纯时期、甘特多标签，不改变图表能力判定；0.20.0 只改插件身份、统一导出并新增 Excalidraw 输出桥接；0.20.1 只修桥接并发隔离、旧版身份核验、导出取图时机与皮肤作用域；0.20.2 只把目标复核移入 Excalidraw 的 `validateBeforePublish` 并释放 `getAPI` 实例。两者都不新增图表类型、不改任何图的源码支持范围。0.21.0/0.21.1 只新增四组 16 色短路线与完整 stops 保存/反转，把 Flow 色序列、Pie、xychart 配色下拉从 4 套扩到 8 套，并修复 Pie 同行 title 与 Obsidian window.prompt 命名；0.21.2 只从内置预设列表移除 Outrun / Sunset / Flame / Iceberg，旧两色用户预设仍兼容读取；0.22.0 只新增编辑器外壳的 `data-skin-sync` 与 `--pg-*` token 同步，既不新增图表类型、也不改任何图的源码支持范围或图表皮肤 `--pele-*`。0.23.0 只新增 mindmap 多行 Markdown 标签的可视化编辑（textarea、键盘语义、未闭合回退），不新增图表类型、不改其它图的源码支持范围或导出内容。0.24.0 只新增 mindmap 行内形状下拉（默认 + 六种规范形状），只改节点的 open/close 符号，不新增形状语法、不改布局、配色或其它图能力。0.25.0 只新增 mindmap「设为根」重挂路径；0.26.0 的按子树去/加 id 已撤回；0.27.0 曾新增 mindmap 整图 root ⇄ id 命名切换，但只改 prefix、渲染不变；0.28.0 按 Pele 真实渲染差异重做：root 写法为圆形根 + 裸标签子级，id 写法为每节点 idN + 方框，转换会改变形状与源码并保持同一棵树、双向可往返，仍不新增图表类型、不改布局引擎或其它图能力。0.29.0 进入“直接操作”阶段一：只在 quadrantChart 通用表单上方新增点位画布（拖动、方向键 0.01/Shift 0.1、Delete、Esc/pointercancel 取消、一次拖动一个撤销步），画布、坐标表与预览同步；不改 quadrantChart 的源码语法支持范围，不新增图表类型，也不改变其它图的字段能力或布局引擎。0.29.1 只把象限表单的字段与点位表收进默认收起的抽屉：抽屉开合不改数据/脏/历史/源码，拖动中 Ctrl/Cmd+Z 取消当前拖动。0.30.0 进入“直接操作”阶段二：Pie 专用表单改为 6 列数据编辑器，每行数值输入与滑块联动、实时占比/色块、拖动排序、Alt+↑/↓ 与按数值排序；一次滑动/排序一个撤销步，拖动中 Esc/pointercancel/失焦恢复原顺序。`src/pieModel.ts` 改用行保真序列化，未编辑保存逐字节不变、只改数值/标题只 patch 目标行、排序只移动数据行及紧随注释；>100 按相对量、全零提示「暂无可绘制占比」、同名标签按 Pele `Map` 合并并提示。仍不新增图表类型，不改变 pie 的源码语法范围或 Pele 的 1% 扇区阈值。0.29.2 只修象限空图：没有点位行的图保持零行，画布显示空状态与「添加点」，打开/预览/未修改保存/重开都不自动补示例点；只有显式添加点才写一行 `新点: [0.5, 0.5]`，frontmatter/尺寸/轴/象限名保真，`quadrantNTextFill` 只保留不生效；不新增图表类型，也不改任何图的源码支持范围。
- 原则：Mermaid 源码是持久数据；表单只编辑它认识的字段；不能安全往返的语法退回源码。
- 图例：**结构** = 画布/大纲；**专用表单** = 为某类图写的表格/字段；**通用表单** = FormSpec；**源码** = 源码 + Pele 预览。

## 1. 总表

| 图类型 | 新建方式 | 已有图反向编辑 | 可编辑结构 | 外观能力 | Pele 原生配置（实测） | 不往返 / 需保留 | 源码出口 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| flowchart | 模板画廊、源码、结构画布 | 结构画布（full / partial） | 节点、连线、子图、方向、文字、内链、形状、颜色、线宽 | 节点填充、8 色序列、受管理外观块、CSS 皮肤 | `style`、`classDef`、`class`、`linkStyle`、节点/边 `data-id` | 新版 `A@{ shape: ... }`、多行引号标签等→partial | 顶部 banner“部分支持”+ 改用源码 |
| mindmap | 模板画廊、源码 | 大纲编辑器 | 增删节点、升降级、拖拽排序、文字、折叠全部/展开全部、同级上移/下移、复制非根分支、多行粘贴为所选节点的子分支（0.18.3）、Alt+↑/↓ 同级移动（0.18.4）、预览高亮按 data-id + 同名序号定位（0.18.2）、多行 Markdown 标签多行编辑框（0.23.0）、行内形状下拉（0.24.0，默认 + 六种规范形状）、整图 root ⇄ id 写法切换（0.28.0，root 圆根+裸子级 / id 每节点 idN+方框，转换改变形状与渲染） | 形状下拉只改几何开闭符号；图标/颜色仍无 UI；CSS series | Mindmap 语法；多根不支持 | 多根、`::icon` 非单独行、`title/classDef`；方向键导航未做（Alt+↑/↓ 已由 0.18.4 补）；复制根/自定义后缀未做；多行标签未闭合或缺右方括号退源码；多行标签固定矩形、带 id 不能选默认、危险标签拒绝套形状；整图转换按目标写法重设形状，不保证 nodeId 稳定；多行 Markdown 标签固定矩形；标签为空、含方括号/圆括号/花括号、以 :: 或 %% 开头，或含右圆括号/右方括号/右花括号/引号/反引号时无法套目标形状，整体拒绝并提示改用源码 | 多根直接源码 |
| pie | 模板画廊、专用表单 | 专用表单（0.21.1 配色，0.30.0 滑块/占比/排序，0.30.1 保真/进度条/实时，0.30.2 DOM thumb） | 标题、显示数值、名称/数值行；0.30.0 每行数值输入+滑块联动、实时占比/色块、拖动排序、Alt+↑/↓ 与按数值排序，一次滑动/排序一个撤销步，Esc 取消拖动；0.30.1 稳定行身份修复撤销丢原始行/附属注释，整行注释/引号外冒号/只替换数值 token，title 空白保留，滑块进度条对齐 thumb，实时 input 不写、change 后才写最终值；0.30.2 原生 `::-webkit-slider-thumb` 在宿主不生效，改为显式 DOM 轨道+进度+thumb、透明 input 只负责指针/键盘，进度终点与 thumb 圆心逐像素对齐 | 配色方案（8 套 × 8 槽：4 套经典 + 4 组 16 色短路线采样，写 `config.themeVariables.pie1–8`）；色槽按合并后扇区顺序分配，第 9 扇区回第 1 色 | `pie1–pie8` 固定色；`path.pele-slice[data-id]` 是标签文本；同名标签只采用第一次出现的值并合并 | 内联/嵌套 `themeVariables` 原样保留不编辑；逐扇区颜色不做；不提供直接拖扇区、不改变 Pele 的 1% 阈值；同名“合并”只读，无拆分操作 | 表单内 custom / 源码 |
| gantt | 模板画廊、专用表单 | 专用表单 | 标题、日期格式、坐标轴、任务/标签/id/开始/时长/结束/分区；0.19.6 起标签行内复选、可多选组合 | 仅 `--pele-critical` 与通用 accent；无 section 分组色 | `done/active/crit/milestone/vert` 标签；`after`；section；frontmatter/config 保留 | frontmatter/config 只保留不在表单编辑；section 不能给任务条上色 | 表单 + 源码 |
| timeline | 模板画廊、通用表单 | 通用表单 | 标题、方向（自动 / LR / TD，0.19.0）、分组、时间、事件、补充；事件留空写 period（0.19.5） | 无源码级块色（`cScale0/1` 实测不生效）；CSS series 可改整体 | 事件/period 使用 `--pele-series-1/2`；首行 `timeline LR/TD` | `accTitle`/`accDescr`、内部 `%%` 注释、未知方向；事件级高级属性 | 0.19.0 起方向进表单；其它高级语法自动源码 |
| journey | 模板画廊、专用表单 + 语义画布 | 专用表单 + 语义画布（0.31.0 起；0.32.0 画布；0.32.1 修评分对齐/滚动保持/弹窗缩放） | 标题、无障碍标题/描述（单行或块）、分段（含空分段/重复名）、分段内任务名称/1–5 整数评分/参与者、无分段任务；画布拖动改评分/同段排序/跨段/空分段/未分段、键盘完整、字段与任务抽屉；撤销/重做、导出、保存/放弃 | 无原生块色；预览用 Pele 原生 SVG；CSS 皮肤；语义画布复用表单 token；评分只显示数字，不做情绪图标 | 首行 `journey`；`section`、任务行 `名称: 评分: 参与者`、`accTitle/accDescr` | 评分 0/6/2.5/负数/非数字、名称含 `:` `#` `;`、额外冒号、未知指令、重复 header、未闭合块 accDescr、混合行尾→带行号回退源码；删除分段时任务转未分段；跨段移动后保存重解析归属一致 | 安全回退源码；不能安全往返的语法不静默 clamp；画布只改评分/顺序/分段归属，不改变 Pele SVG；0.32.1 卡片贴 5/4/3/2/1 评分线、拖动 ghost 吸附与插入线、scrollLeft 保持、左右平移/边缘滚动、弹窗可拖拽缩放 |
| kanban | 模板画廊、通用表单 | 通用表单 | 列、卡片、标题注释 | 无原生块级颜色；列用 surface，卡片用 bg/border；CSS 皮肤 | 列/卡片结构；`@{ticket/assigned/priority}` | `@{...}`、`:::`；裸卡可读但写回会规范化为 `colN[...]` | 0.14.2 起元数据自动源码 |
| quadrantChart | 模板画廊、通用表单 | 端到端表单（0.14.3，0.14.4 精度/提示）+ 点位画布（0.29.0）+ 表单抽屉（0.29.1）+ 空图零点位（0.29.2） | 标题、四轴标签、象限名、点名称/x/y、每点 `radius/color/stroke-color/stroke-width`；0.29.0 起可拖点/方向键微调 0.01、Shift 0.1/Delete 删点/Esc 取消，画布与表格、预览同步；0.29.1 字段与点位表默认收起，按钮“编辑字段/收起字段”带 aria-expanded，展开可编辑全部字段；0.29.2 零点位保持零行，空状态「添加点」显式追加 `新点: [0.5, 0.5]` | 点默认 series-1；每点 `color/radius/stroke` 表单可编辑；CSS 皮肤；抽屉与空状态无新增 token | 每点 `radius/color/stroke-color/stroke-width`、`:::`、`classDef`（jsdom 实测 circle r/style）；`chartWidth/chartHeight` 只读保留；`quadrantNTextFill` 实测不生效 | `classDef`、`:::`、未知点样式、象限背景 `quadrantNFill`；画布只改坐标、不做自由布局，坐标 clamp 0–1；抽屉开合不改数据/脏/历史/源码，状态不持久化；零点位不自动补点；`quadrantNTextFill` 只保留不提示为已应用 | `classDef`/`:::`/未知样式或缺失 `quadrantChart` 类型行退源码；普通结构进表单 |
| xychart | 模板画廊、源码、结构表单 | 结构表单（0.17.0）+ 配色/显示（0.17.1，0.17.2 保真补丁） | 标题、X 轴分类/数值范围、Y 轴标题/范围、系列类型/名称/数值、增删排序 | 配色方案（8 套 × 8 槽：4 套经典 + 4 组 16 色短路线采样，写 `config.themeVariables.xyChart.plotColorPalette`）；标题/图例/数值标签三态（写 `config.xyChart`）；不改标题/轴文字色 | `plotColorPalette` 8 槽循环、`showTitle/showLegend/showDataLabel`、宽高、轴 show*（探针） | 点标签、未知指令、重复 title/axis；内联 `config` 整块保留；`titleColor` 未生效 | 结构表单 + 配色/显示；点标签/未知指令整图退源码；内联 config 配置字段禁用 |
| wardley-beta | 模板画廊、源码、专属画布 | 专用画布 + 字段抽屉（0.33.0 起） | 阶段名称/第二名称/边界、锚点/组件名称与可见性/演化、基础连线 from/to/线型/流向/标签、evolve 趋势、note；拖动节点、方向键 1/Shift 5、Delete、Enter；改名同步声明与引用 | 无原生块色；画布复用 `--pg-*` surface/border/info；Pele 预览原生 SVG；`size`/label 偏移只读 | `wardley-beta`；`[visibility, evolution]`；`1.0`=100%、`0.01`=1%；`->`/`-->`、`+>`/`+<`/`+<>`；pipeline/annotations/forces | pipeline、annotations、forces、accelerator/deaccelerator、未知指令 | 0.33.0 起带 `第N行` 回退源码 |
| radar | 模板画廊、源码 | 暂无表单 | 轴、曲线、数值（源码） | 暂无插件控件；`cScale0–2` 探针未生效，仍用 series | 曲线 `path.pele-curve`；series 变量 | 无通用表单；高级配置保留 | 源码 + 预览 |

## 2. 逐类说明

### 2.1 flowchart

- 最强的一类：结构画布、节点/连线/子图、属性面板、撤销、源码抽屉、受管理外观块。
- 外观写源码 `style`，受管理块只覆盖插件写入的节点，源码 `style/classDef` 优先；CSS 皮肤是环境外观，不改 `.md`。
- 已知边界：解析器只懂常用子集；`A@{ shape: ... }` 与多行引号标签会进 `unknown`，顶部标“部分支持”，不阻止编辑但提示改用源码。

### 2.2 mindmap

- 大纲式结构编辑，不是自由画布；适合增删/层级/排序。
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
- 多根思维导图直接提示并打开源码。

### 2.3 pie

- 表单编辑标题、showData、名称/数值；预览实时。
- 配色走 Pele 原生 8 槽：第 9 个扇区回到第 1 色；预设写 `config.themeVariables.pie1–pie8`，其他 frontmatter/config 原样保留。
- 内联 `themeVariables: {...}` 或嵌套同名键只读保留，不强行改写；逐扇区颜色仍不做（Pele 的 `data-id` 是标签文本，重复标签会合并）。
- 0.30.0 起每行有数值输入 + 滑块，实时显示占比与色块；总量 >100 合法、按相对量提示，全零显示「暂无可绘制占比」，负数/非数字行内警告。
- 拖动把手、Alt+↑/↓、按数值排序都按 Pele 合并后的 slice 顺序工作；同名组整体移动，避免后续同名行抢到第一次出现的值。一次滑动/排序只记一个撤销步，拖动中 Esc/pointercancel/失焦恢复原顺序且不进历史。
- `src/pieModel.ts` 逐行保真：未编辑保存逐字节不变，只改数值/标题只 patch 目标行，排序只移动数据行及紧随 `%%` 注释，frontmatter/config/`accTitle`/未知行保留。
- 0.30.2 只重做滑块视觉：每行显式 `.pg-pie-slider-thumb`（14px、2px 白边、info 底），wrapper `::before` 全轨道、`::after` 进度宽 `calc((100% - 14px) * ratio)`，透明 input 继续负责指针/键盘/焦点；不改行保真、排序、撤销或实时提交。
- 0.30.1 修五项：稳定行 id 让撤销/重做复用原 row（原始行、附属 `%%` 注释、缩进与格式不丢）；`findLabelColon` 只认引号外冒号，整行 `%%` 注释先于数据判断，`PieSlot.valueEnd` 只替换数值 token；独立/行内 title 保留空白，零数据行内标题不再多写 title；滑块改用 wrapper 轨道+`--pg-pie-ratio` 进度条，终点对齐 14px thumb；实时模式 `input` 只预览，`change` 提交历史后才 260ms 防抖写最终值。

### 2.4 gantt

- 表单覆盖大多数日常排程；快速生成器支持起始/间隔/条数/每条/名称/分区/时刻表。
- 时间制 `HH:mm` 会自动补 `axisFormat %H:%M`；任务标签支持 `milestone/done/active/crit/vert`。0.19.6 起标签单元格打开行内 5 个复选框，按钮回显 `首个 +N`，保存写回全部合法标签并保序去重；组合仍按 Pele 原生布尔语义生效。
- 限制：Pele 甘特任务条统一 `var(--_c)`，section 只影响背景；没有 section 分组色；frontmatter/config 只保留、不进入表单字段。

### 2.5 timeline

- 通用表单：标题、方向、分组、时间、事件、补充；能覆盖常见“年份/阶段 + 事件”场景。
- 0.19.0 起方向进入表单：自动（保留源码 `timeline`，不额外写方向）、LR、TD（写回首行 `timeline LR/TD`）。只接受这两种显式方向，`sideways` 等未知方向退回源码。
- 0.19.5 起事件留空写为 period（单独一行 `2023`），不再自动补“事件”；只填“补充”没有事件时仍写 `日期 : 事件 : 补充`。没有新增类型列，period 用“事件留空”表达。
- 含 `accTitle`/`accDescr` 或内部 `%%` 注释的 timeline 退回源码：当前模型无法安全往返这些行，宁可不改。
- 外观：`config.themeVariables.cScale0/1` 在 Pele 1.13 探针中未生效，事件仍用 `--pele-series-1/2`；因此不能把 Timeline 作为“源码级块色”样板。

### 2.6 kanban

- 通用表单：列 + 卡片；标题写成 `%%` 注释。
- 无原生块级颜色配置；列用 surface，卡片用 bg/border，只能通过 CSS 皮肤整体影响。
- `@{ ticket, assigned, priority }` 等元数据表单无法往返，0.14.2 起退源码；裸卡能读，但写回会规范化为 `colN[...]`。

### 2.7 quadrantChart

- 端到端表单（0.14.3，0.14.4 精度）：标题、x/y 轴、四个象限名、点名称、点 x/y、点大小、点颜色、描边颜色、描边粗细；未改坐标复用原串，改动坐标按输入精度输出并 clamp 0–1，不再统一保留两位小数。
- Pele 原生支持每点 `radius/color/stroke-color/stroke-width` 与 `classDef`，jsdom 实测 `circle.pele-point` 得到 `r=9`、`style=fill:#ff0000;stroke:#00ff00;stroke-width:3px`。
- 0.14.3 起表单直接编辑每点 `radius/color/stroke-color/stroke-width`；`classDef`、`:::`、未知点样式仍退源码，不计算 classDef 最终颜色。
- 0.14.4 起只填描边颜色、不填 `stroke-width` 会标黄提示（Pele 此时不画描边）；表单“导出”按钮与菜单说明导出的是当前草稿，包含未保存修改。
- 象限背景 `quadrant1Fill` 未体现在 inline fill，探针显示仍用 `--_s`；不要承诺源码或表单能改象限底色。
- 0.29.0 起表单上方有点位画布：拖点同时改 `[x, y]` 与坐标表，并 200ms 防抖刷新 Pele 预览；方向键 0.01、Shift 0.1，Delete/Backspace 删点，Esc/pointercancel/失焦恢复本次拖动起点；一次完整拖动只压一个撤销步，取消回基线不标脏。画布只写选中点所在行，样式/frontmatter/config/注释/行序保留；坐标 clamp 0–1、量化两位小数，不做自由布局。只对能进表单的 quadrantChart 生效；`classDef`、`:::`、未知点样式仍退源码。
- 0.29.2 起没有点位行的图保持零行：画布显示“还没有点位 / 添加点”的空状态，点击后才追加 `新点: [0.5, 0.5]`；打开、预览、未修改保存、关闭重开都不自动补点，示例点只由新建模板显式提供。`FormSpec.allowEmptyRows` 把“已有空图”和“模板默认行”分开；完整 frontmatter/`chartWidth/chartHeight`/轴/象限名逐字节保留，缺 `quadrantChart` 类型行退源码。`quadrant1TextFill` 等键在 Pele 1.13.0 中不被读取（象限文字固定 `var(--_fg)`），插件只保留并给不阻断保存的提示。
- 0.29.1 起字段与点位表默认收进抽屉：画布 actions 右侧按钮“编辑字段/收起字段”，`aria-expanded` 同步；收起时画布与预览占满，展开时抽屉在画布下方（宽屏）或第三行（窄窗）。抽屉开合只改布局，不调用 `markChanged`，因此不写源码、不标脏、不改撤销历史；状态只当前会话，不持久化。拖动中 Ctrl/Cmd+Z / Ctrl/Cmd+Shift+Z 取消当前拖动，不撤销更早一步。
- 表单底部“导出”按当前草稿实时 SVG 导出 PNG/SVG/PDF，与笔记预览一致（0.14.3 宿主已验）。

### 2.8 xychart 与 radar

- xychart 0.17.0 起有结构表单：图表标题；X 轴类型（分类/数值范围）、分类或最小/最大值、X 轴标题；Y 轴标题与范围；系列表 type（bar/line）、名称、数值，支持增删和上下移动。
- 源码按行局部改写：只重写用户实际修改的 title/x-axis/y-axis/series 行，未改行保留原始写法；没有任何字段变化时保存结果与原文逐字节相同。frontmatter、`xychart-beta`、`horizontal`、`accTitle/accDescr`、注释都原样保留。
- 点标签（`line [25 "上线", 45]`）、未知指令、重复 title/axis 无法安全对应到表单字段，整图退源码并提示，不做逐行猜测。
- 分类数与系列数值数不一致时状态条标黄，说明 Pele 会按分类数截断或留空、笔记里的数值不会被删除；不阻止保存。
- xychart 0.14.4 外观探针（Obsidian 1.15.1 + npm pele 1.13.0）：`plotColorPalette` 输入列表不限长度；渲染时扩展成 8 个系列色槽（短列表循环补齐，超过 8 项只取前 8 项），系列数超过 8 后再循环这 8 个槽。它只影响 bar fill / line stroke 与点 / legend，不影响 title、axis labels、data labels；`titleColor` 未生效。`config.xyChart.width/height/showDataLabel/showTitle/showLegend` 与 xAxis/yAxis 的 `showTitle/showTick/showLabel/showAxisLine` 生效。
- 0.17.1 起表单底部有配色方案（跟随主题/经典/冷色/暖色/柔和/自定义）与标题、图例、数值标签三态。只写 `config.themeVariables.xyChart.plotColorPalette` 与 `config.xyChart.showTitle/showLegend/showDataLabel`；`width/height`、轴 show*、其他 config 键原样保留。
- 配色读写只认 `config`/`themeVariables`/`xyChart` 的直接子键；内联 config、内联子 map 或 flow 写法整块保留并禁用字段，界面提示改用源码。0.17.2 起 8 色值与预设一致即识别（大小写不敏感），手写 4/9 色仍回显 custom，选 custom 不改写；改配置值时保留行尾注释。颜色是源码固定值，不随 CSS 皮肤变化；仍不承诺逐系列颜色或 `titleColor`。
- radar：`cScale0–2` 在当前 Pele 探针中未生效，曲线仍用 `--pele-series-1`；仍只有源码 + 预览，外观能力弱于 xychart。

### 2.9 journey（User journey）

- 0.31.0 首版专用表单：标题、无障碍标题、无障碍描述（单行或块 `accDescr { ... }`）、分段（含空分段/重复名）、分段内任务、无分段任务、参与者（中文/多参与者）。
- 0.32.0 语义画布：分段 lane 从左到右，未分段 lane 永远在最前，5 上 1 下，SVG 趋势线按全局任务顺序；空分段保留 lane。卡片可拖到同段/其它段/空分段/首个 section 之前（未分段），纵向吸附 1–5、横向插入线提示落点，一次拖动一个撤销步；Esc/pointercancel/失焦/拖动中 Ctrl/Cmd+Z 恢复。键盘 ↑↓ 评分、←→ 焦点、Alt+←→ 跨段、Alt+↑↓ 相邻段、Delete、Enter 打开字段抽屉、Home/End 分段首尾。字段与任务抽屉默认收起，开合不重置草稿、不标脏、不写源码、不进历史。
- 0.32.0 源码重排：`serializeJourney` 按任务块（行尾 `#` + 紧贴上方、无空行隔断的连续 `%%`）分配到目标分段槽位，只重建受影响分段；section header/frontmatter/header/其它分段逐字节保留，移动行只改缩进；删除分段只删 header，任务按原顺序并入前一段（首个分段删除则归未分段）；CRLF/最终换行保留。`effectiveSectionId` 先判 `sectionId === null`，修复显式移到未分段被写回前一段。
- 评分只接受 1–5 整数。Pele 渲染会把越界值 clamp 到 1–5，但插件不静默 clamp：0/6/2.5/负数/非数字、名称含 `:` `#` `;`、额外冒号、未知指令、重复 header、未闭合块 accDescr、混合行尾都带行号回退源码，并保留原文。
- `src/journeyModel.ts` 逐行保真：未编辑保存逐字节不变，只改任务/标题/accDescr 只 patch 目标行；frontmatter、`%%` 注释、行序、最终换行保留；删除分段时任务转未分段，不丢任务。
- 编辑器窄窗宽 `min(1080px,94vw)` 高 `min(860px,100vh-36px)`，宽窗高度下限 800px、可拖拽缩放并记忆比例，左表单右预览；窄窗单列，预览固定底部、表单内部滚动，不横向溢出。撤销/重做复用 `SnapshotHistory`，保存/放弃复用 `SaveOutcome` / `DirtyCloseGuard`。
- 0.31.0 修复 `JourneyModal` 的 `doc` 字段与 Obsidian `Modal.doc` 只读 getter 冲突（宿主 `Cannot set property doc of #<ei> which has only a getter`），改名 `journey` 并让测试 stub 与宿主一致。
- 测试：`journeyModel` 25、`journeyLayout` 15、`journeyCanvas` 6、`journeyModal` 10、`editCapability` 20；全量 **753 例 / 68 文件**（0.33.0；0.32.1 为 716/65）。宿主验官方样例、空分段/无分段/无参与者/中文多参与者、frontmatter+块 accDescr、无标题、带注释跨段/空分段/移回未分段/删分段，以及评分 0/6/2.5 的源码回退与行号。窄 780×900 与宽 1500×950 均无横向溢出，宽窄截图见 HANDOFF §70.5。
- 边界：不做分段整体拖动、实时写回、语法扩展；重复同名分段按 section id 区分，但 Pele 可能合并相邻同名带；不做情绪图标/评分滑杆/自定义主题；真实触控/IME/大笔记虚拟滚动未覆盖；阶段三画布 0.32.1 已修评分对齐/滚动保持/缩放，用户已复审结项；阶段四 Wardley 核心版 0.33.0 已落地，见 §2.10。

- 0.32.1 画布修复：卡片 110×52、评分轴 5 档等距，卡片中心贴 5/4/3/2/1 线；拖动 ghost 吸附目标评分并画虚线插入线；拖动/撤销/重做保持横向 `scrollLeft`，左右平移按钮与 36px 边缘自动滚动；弹窗可拖拽缩放并写回 `modalWidthRatio`/`modalHeightRatio`，窄窗全高、宽窗高度下限 800px，抽屉 `minmax(150px,26%)` 保证 5 档可见。不改源码模型、任务块重排、注释归属、撤销粒度与安全回退；全量 716 例 / 65 文件，main.js 676,629 B，styles.css 89,328 B，manifest 465 B。

### 2.10 wardley-beta（Wardley Map）

- 0.33.0 首版核心版：标题、无障碍标题/描述、阶段（名称/第二名称/边界）、锚点与组件（名称、strategy/inertia）、基础连线（from/to、实线/虚线、`->`/`+>`/`+<`/`+<>`、标签）、`evolve` 趋势、`note`。
- 坐标源码顺序是 `[visibility, evolution]`，内部 0–100；`1.0` 是 100%，`0.01` 是 1%，`1.04` 是 1.04%；只改一轴时另一轴原 token 原样保留，拖到 1% 写 `0.01`，不把 1.04 舍入成 1.0，也不生造裸整数 `1`。阶段边界只在字段精确输入，必须全有或全无、递增、末项 1.0。
- `link` 解析先查 id、再按 label；`evolve` 只认 id。`->`/`-->` 无方向，`+>`/`+<`/`+<>` 才有流向；线型与流向可同时存在。改名同步 anchor/component 声明、link 两端与 evolve 目标，作为一个撤销步。
- 箭头标签保留 `+'label'>` 写法；节点行、阶段行、note 行只改目标 token；未编辑保存逐字节不变，frontmatter/`%%` 注释/CRLF/最终换行保留。`src/wardleyModel.ts` 为行保真模型，`src/editor/wardleyCanvas.ts` 为语义画布，`src/wardleyModal.ts` 为默认收起字段抽屉的专属编辑器。
- 画布阶段带从左到右、纵轴 visibility；节点拖动 3px 阈值、0.1 量化，一次 pointerup 一个撤销步，Esc/pointercancel/失焦/拖动中 Ctrl/Cmd+Z 恢复；方向键 1、Shift 5，Delete、Enter、Home/End。`.pg-wardley-links` 与 plot 同尺寸，连线端点按百分比落到节点中心。
- 测试：`wardleyModel` 24、`wardleyCanvas` 5、`wardleyModal` 6、`editCapability` 22；全量 **753 例 / 68 文件**。宿主验拖动/撤销/重做、改名同步、箭头标签、note、1.04% 保真、阶段边界、pipeline 回退；宽 1500×950 与窄 780×900 均无横向溢出。
- 边界：pipeline、annotations、forces、accelerator/deaccelerator、未知指令首版回退源码；连线只在抽屉编辑，画布不创建新连线；label 偏移与 size 只读；真实触控/IME/大笔记虚拟滚动未覆盖。
## 3. 选择建议

按 m09237 的“先做一个端到端样板”：

1. **quadrantChart 已完成首版端到端样板（0.14.3，0.14.4 补精度/提示，0.29.0 补直接操作画布，0.29.1 补表单抽屉，0.29.2 补空图零点位）**：Pele 原生每点颜色/半径/描边可往返，表单字段任务化，高级语法安全回退，导出与预览一致；0.29.0 起拖点、方向键微调、删点与表单撤销/重做已进宿主验收，0.29.1 起字段默认收起、拖动中 Ctrl/Cmd+Z 只取消拖动，0.29.2 起零点位不自动补点、打开/预览/未修改保存/重开不写源码；0.30.0 已完成阶段二 Pie：滑块/数值联动、实时占比、拖动/Alt/按数值排序、行保真序列化与 >100/全零/合并反馈；0.30.1 补保真/滑块/实时五项，0.30.2 重做滑块视觉，0.31.0 完成 User journey 首版，0.32.0 补语义画布、拖动/键盘与布局级源码重排（任务块重排、注释随任务、未分段/删分段规则）；0.32.1 修画布评分对齐、scrollLeft 保持、左右平移/边缘滚动与弹窗缩放；阶段三交互体验待用户确认，阶段四 Wardley 尚未开始。
2. **Timeline 暂不作为外观样板**：`cScale` 实测不生效，能做的只有 CSS series 整体换色，价值有限；表单已覆盖基础结构。
3. **Kanban 暂不作为外观样板**：没有原生块级颜色；先把 `@{...}` 元数据安全回退做好即可。
4. **xychart 结构表单 0.17.0 + 配色/显示 0.17.1 + 保真补丁 0.17.2 已落地**：按行局部改写、frontmatter/注释/beta/horizontal 保留、分类数与数值数不一致只警告不阻止；点标签与未知指令整图退源码；配色与三个显示开关只写 Pele 原生 config，内联 config 整块保留；8 色预设大小写不敏感，改配置值时保留行尾注释。0.18.0 已补 mindmap 折叠全部/展开全部与同级上移/下移；0.18.1 已补复制分支；0.18.2 已修复制后的预览高亮；0.18.3 已补多行粘贴；0.18.4 已补 Alt+↑/↓；0.19.0 已补 timeline 方向（自动/LR/TD）与 acc/注释回退；0.29.0 阶段一已补 quadrantChart 点位画布，0.29.1 补表单抽屉（开合不改数据/脏/历史/源码，拖动中撤销键只取消拖动），0.30.0 补 Pie 阶段二（滑块/占比/拖排/按数值排序/色槽反馈、行保真），阶段三 User journey 0.31.0 首版、0.32.0 语义画布与源码重排、0.32.1 画布修复，下一步评估阶段四 Wardley（先验证 Pele 语法/渲染能力）；timeline/kanban/gantt 字段缺口继续按实际需求补，方向键导航单独评估。
5. **mindmap 基础操作 0.18.0 已补折叠全部/展开全部与同级上移/下移，0.18.1 已补复制分支，0.18.2 已修预览高亮，0.18.3 已补多行粘贴**：只改视图状态的折叠、同父级排序、非根分支复制、稳定高亮与按缩进粘子树都已落地并有宿主验收；0.18.4 已补 Alt+↑/↓ 同级移动（只拦单独 Alt，普通方向键留给光标）；0.23.0 已支持多行 Markdown 标签的可视化编辑（多行 textarea、Enter 换行/Ctrl+Enter 提交/未闭合回退），仍不迁移树形画布；0.24.0 已补行内形状下拉（默认 + 六种规范形状，只改开闭符号）；0.25.0 已补「设为根」；0.28.0 已按真实渲染差异重做整图 root ⇄ id 转换（root 圆根+裸子级 / id 全 id 方框），0.27.0 只改前缀的方案已废弃；方向键导航后续单独评估。
6. 0.19.0 已补 timeline 方向与高级语法回退；0.19.1 补编辑器外壳三项（窄窗避让、mindmap 落点线、源码定位高亮）；0.19.2 只修源码条软换行几何、淡入与 mindmap 投放内阴影；0.19.3 补定位条自动纵向避让；0.19.4 修程序化滚动误判；0.19.5 补 timeline 事件留空写 period 的生成保真；0.19.6 补甘特多标签行内复选面板与两段 Esc，同样不改变图表能力边界；之后继续 timeline/kanban/gantt 其它字段缺口；真实触控留 Beta，不阻塞图表扩展。 0.20.0 只增加“发送到 Excalidraw / 以 SVG 元素插入”输出路径；0.20.1 只修该输出路径的并发目标隔离、旧版迁移身份核验、导出始终按当前草稿、仅弹窗皮肤作用域；0.20.2 只把目标复核放到发布前并释放独立实例。三者都不改变本矩阵的图表能力判定；0.21.0/0.21.1 只扩配色预设与命名弹窗，0.21.2 只收口内置预设列表；0.22.0 只同步编辑器外壳 token，仍不改变图表能力、Pele 源码支持范围或导出内容。

7. **Wardley 核心版 0.33.0 已落地**：阶段/锚点/组件/基础连线/evolve/note 进入专属画布与默认收起字段抽屉；坐标 `[visibility, evolution]`、百分比/比例 token 保真、改名同步引用、箭头标签保真；pipeline/annotations/forces 等高级语法带 `第N行` 回退源码。下一步不急着扩全语法，先按真实使用决定 pipeline/annotations 是否值得做。

## 4. 统一约束

- 表单只写它认识的字段；检测到不能往返的语法就退源码，不静默重写。
- frontmatter、注释、未知配置原样保留。
- 保存前由宿主 Pele 验证；渲染失败不写回。
- 外观优先写标准 Mermaid 配置（`style/classDef/config.themeVariables`），CSS 皮肤只做环境外观、不改 `.md`。
- 每次新增/深化图表至少覆盖：新建可渲染、已有图反向打开、未编辑保存不产生无意义改写、只改操作范围、重开验证、导出与笔记一致。


## 5. Excalidraw 输出桥接（0.20.0–0.20.2）

**这不是新的图表类型，也不改变任何图的编辑能力。** 它只把当前编辑器的草稿交给 Excalidraw，导出能力仍由 Pele 与 Excalidraw Extras 的交集决定：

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

## 6. 色带预设（0.21.0 到 0.21.2）

**这不是新的图表类型，也不改变任何图的字段支持范围。** 它只是把现有配色能力的预设集合从“两色首尾 + 4 套 8 槽”扩成“两色首尾 + 4 套 8 槽 + 4 组 16 色短路线”，源码仍写固定 HEX。

- **四组短路线**：紫黄夕阳（violet-sunset）、蓝橙时刻（blue-orange）、粉紫微光（pink-glow）、青柠清晨（lime-morning）。每组 16 个色标，0% 到 100%。
- **Flow 色序列**：16 个节点逐色使用原始 16 HEX；其它节点数按位置 i * 15 / (N - 1) 在整条带均匀采样并保留首尾；落在色标返回原始 HEX，否则相邻色标沿 OKLCH 短色相插值；N=1 返回首色。反转反转完整 stops，不只交换首尾。应用后写 style 行 fill，受管理块同时记录完整 stops。
- **Pie / xychart**：从同一条带均匀采样 8 色并保留首尾；Pie 写 config.themeVariables.pie1 到 pie8，xychart 写 config.themeVariables.xyChart.plotColorPalette。仍只写安全子键，保留其它 frontmatter、注释、内联 config 与未覆盖字段。
- **预设保存**：多色预设保存完整 stops，不降级成首尾两色；旧两色预设与用户已有预设继续读取。Obsidian 宿主不支持 window.prompt()，0.21.1 改为「预设名称」Modal（Enter 提交、空名取消）。
- **Pie 标题保真（0.21.1）**：pie title 八段占比 这类同行标题在表单打开再保存后不再丢失；showData 同行写法同样保留。
- **内置列表收口（0.21.2）**：内置色序列只保留四组 16 色短路线；Outrun / Sunset / Flame / Iceberg 不再出现在画布预设与设置页内置列表。只删内置项，不删除设置、不迁移用户数据；旧两色预设仍按 {first,last} 读取并按两色插值，不会自动转成 16 色 stops。
- **能力边界**：颜色固定 HEX，不随五套皮肤/明暗主题变化；浅色短路线相邻色差小，适合顺序/渐变语义，不适合强区分分类；16 节点逐色是特例；未改五套皮肤，图标皮肤留到下一阶段。

## 7. 编辑器外观同步（0.22.0，0.23.0–0.33.0 未改）

**这不是新的图表类型，也不改变任何图的字段支持范围、源码支持范围或导出内容。0.23.0–0.32.0 未改本节内容；0.32.0 的 Journey 语义画布/字段抽屉复用既有 surface/border/info、6px 圆角与卡片阴影，不新增图表皮肤 token；0.31.0 的 User journey 专属表单只复用既有 surface/border/6px 与表格行，不新增图表皮肤 token；0.33.0 的 Wardley 画布/阶段带/节点/note/连线与字段抽屉复用既有 surface/border/info、6px 圆角与卡片阴影，不新增图表皮肤 token；0.30.1 的 Pie 进度条只用既有 info/border 色与 14px thumb，0.30.2 的 DOM thumb 仍用同一组 info/border 色与 14px 尺寸，0.30.0 的 Pie 滑块/占比/排序只在数据编辑表格内使用既有 token，不新增图表皮肤 token；0.29.0 的 Quadrant 点位画布、0.29.1 的表单抽屉与 0.29.2 的空状态都只发生在表单内部，不新增图表皮肤 token，也不改本节同步规则，见 §2.7。** 它只让 Pele 编辑器弹窗的外壳（按钮、输入、面板、状态条等）可选地跟随当前图表皮肤的工作台 token。

- **配置**：`appearance.syncEditor` 默认 `false`；旧 `data.json` 缺字段或值不是布尔 `true` 时保持关闭。`appearance.scope` 仍只控制图表皮肤（app / editor），两者独立。
- **作用对象**：只有 Pele 编辑器容器（`.pg-modal / .pg-tpl-modal / .pg-data-modal / .pg-source-modal / .pg-help-modal / .pg-skin-preview`）在非 `obsidian` 皮肤且同步开启时获得 `data-skin-sync`；`obsidian` 不挂属性，直接保留现有工作台样式。
- **Token**：四套皮肤 × 浅/深各一组 `--pg-surface/panel/text/text-muted/border/color-info/gray-50/100/200/400/500/600/900/radius`；新增 `--pg-focus-ring`（浅 `#2196f3` / 深 `#64b5f6`），focus-visible 统一 2px。错误/成功/弱化文本/选中环/连线环/阴影不参与同步。
- **固定形状**：chip 9999px、色块/圆点 50%、缩放条 6px，不跟随 `--pg-radius`。
- **导出**：仍只读 Mermaid 源文本与 `--pele-*`，不读 `data-skin-sync`、不复制 `--pg-*`；同源图在同步开/关时导出 SVG/PNG 结果一致（宿主 SHA256 相同）。
- **能力边界**：同步只改编辑器外壳，不改 Obsidian 原生 Modal 外壳、全局侧栏或笔记正文；不改变 Flow/Pie/XY/Gantt 等任何图的解析、编辑或写回能力；设置页在 popout 文档时需同时更新主窗口与 popout。
