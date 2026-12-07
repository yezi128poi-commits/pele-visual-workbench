# Pele 可视化工作台（pele-visual-workbench）

Obsidian 插件。画布不是自己画的图，而是 **Pele 渲染出来的原生 SVG**——所见即所得，因为编辑器和笔记用的是同一个渲染器。

**当前版本 0.33.0（2026-12-06），仅桌面端**，最低 Obsidian 1.15.0。插件 id 已从 `pele-editor` 迁移为 `pele-visual-workbench`，显示名「Pele 可视化工作台」。测试：`npm test` **780 例 / 73 文件**（Node >=20，实测 26.14.0）；类型检查干净。0.33.0 新增 Wardley 核心版：阶段、锚点、组件、基础连线、evolve、note 进入专属画布与默认收起字段抽屉；坐标按 `[visibility, evolution]` 写回，只改一轴保留另一轴原 token，1.0/0.01/1.04 语义与源码写法保真；改名同步 link/evolve 引用，`+'label'>` 箭头标签改值不回退；pipeline/annotations/forces 等高级语法带行号退回源码。0.32.1 修 Journey 画布的评分对齐与空档、横向滚动重置、左右平移/边缘滚动、拖动 ghost 吸附与插入线，以及弹窗拖拽缩放：卡片严格贴 5/4/3/2/1 评分线，拖动/撤销/重做保持横向 scrollLeft，画布左右各有平移按钮，弹窗可拖右下角缩放并记忆比例；默认宽窗高度下限 800px，抽屉展开时 1 档不被裁切。0.32.0 新增 User journey 语义画布与源码重排：分段从左到右、评分 5 上 1 下、趋势线；可拖动卡片改评分/跨段、键盘完整操作；字段与任务抽屉默认收起；同段排序、跨段移动、移入空分段/未分段都能正确写回，注释随任务移动，删除分段按原顺序并入前一段。0.31.0 新增 User journey 专属编辑器：按分段列出任务，可编辑标题、无障碍标题/描述、分段名、任务名、1–5 整数评分与参与者；空分段、无分段任务、无参与者、中文与多参与者都保留；未编辑保存逐字节不变，只改实际修改行，frontmatter/注释/CRLF/行序保真；0/6/2.5/负数/非数字、名称含 `:`/`#`/`;`、额外冒号、未知指令、重复 header、未闭合 accDescr、混合行尾一律带行号退回源码，不静默 clamp。0.30.2 重做 Pie 滑块视觉：原生 range 的 `::-webkit-slider-thumb` 在 Obsidian 宿主不按自定义样式渲染，改为显式 DOM 轨道 + 进度 + thumb，透明 input 只负责指针/键盘/可访问性；进度按 `(100% - 14px) × ratio` 与 thumb 圆心逐像素对齐，拖动/撤销/保存保真不变。0.30.1 按复审修 Pie 的保真与滑块：撤销复用原始行对象与附属注释；整行注释、引号内冒号、行尾注释按字符位置解析，只有整行 `%%` 才算注释；独立标题与零数据行内标题逐字节往返；滑块改为“轨道 + 进度条”wrapper，进度终点与 thumb 圆心对齐；实时模式按住滑块只改草稿，松手 `change` 才写最终值。0.30.0 完成 Pie 阶段二：每个数据行新增数值输入与滑块联动、实时占比和色块；支持拖动排序、Alt+↑/↓ 键盘排序、按数值排序，一次滑动或一次排序只记一个撤销步，拖动中 Esc 恢复原顺序。占比按合并后的扇区计算；总量超过 100 按相对量显示，全零显示「暂无可绘制占比」且源码保留零值，同名标签按 Pele 行为合并并明确提示。Pie 序列化改为行保真：未编辑保存逐字节不变，只改数值只改目标行，排序只移动数据行及紧随的注释。0.29.2 的 Quadrant 空图零点位、0.29.1 的字段抽屉、0.29.0 的点位画布、0.28.0 的 mindmap root ⇄ id、0.25.0 的设为根、0.24.0 的形状下拉、0.23.0 的多行 Markdown 标签、0.22.0 的编辑器外观同步、0.21.2 的色序列收口仍保留。UI 设计基础层见 [docs/DESIGN.md](docs/DESIGN.md)，当前架构与契约见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)，历史宿主验收见 [docs/CHANGELOG.md](docs/CHANGELOG.md)。

## 用法

| 入口 | 说明 |
| --- | --- |
| 命令面板 → `Pele 可视化工作台: 编辑 Mermaid 结构` | 光标停在 Mermaid 代码块内即可 |
| 左侧功能区 → 模板图标 | 打开模板画廊，在光标插入新的 Mermaid 模板；弹窗右下角可拖拽，重开会记住尺寸 |
| 编辑器右键菜单 → `在 Pele 可视化工作台中打开` | 同上 |
| 阅读视图 → 图表右上角 `结构` 按钮 | 悬停图表出现 |
| 结构化编辑器 | flowchart → 结构画布；mindmap → 大纲（0.18.0 起可折叠全部/展开全部，同级可上移/下移；0.18.1 起可复制非根分支，复制子树全部换新 id、根标签追加“副本”，按钮在工具栏；0.18.2 修正复制后预览高亮：同标签/同 data-id 的节点用出现序号定位，选中副本子节点不再高亮到原分支；0.18.3 起支持多行粘贴：按缩进建层级、追加为所选节点的子分支，空行忽略、`%%` 注释跟随下一节点、列表前缀与形状前缀会映射；0.18.4 起支持 Alt+↑/↓ 同级移动，普通方向键仍留给输入框光标；折叠只改视图、不写源码；0.24.0 起每行尾部有形状下拉，可选默认/矩形/圆角/圆形/云形/爆炸/六边形，只改源码开闭符号、不改标签和层级，root 和带 id 节点共用同一套能力，多行标签固定矩形，带 id 前缀不能选“默认”；0.23.0 起支持多行 Markdown 标签：``["`…`"]`` 形式的物理多行标签在行内显示为多行编辑框，Enter 换行、Ctrl/Cmd+Enter 或失焦提交、Tab 切焦点；保存保留树层级与包装，未编辑的图逐字节不变，未闭合或缺少右方括号时提示原因并退回源码；0.25.0 起工具栏有「设为根」：把选中子级提升为根，原根沿路径反向成为它的子级，路径上的其它子级仍留在原父级，可撤销；0.28.0 起有「root 写法 / id 写法」：切换整张图的命名方式，root 写法把根改成 `root((…))` 圆形、其余节点改成裸标签；id 写法给每个节点（含根）补未占用的 `id1`、`id2`… 并全部用 `[...]` 方框；两种写法渲染不同，保留标签、层级、注释和多行标签，可撤销，不安全标签整体拒绝）；pie → 数据表单（0.30.0 起每行有数值输入与滑块联动、实时占比与色块；可拖动行或聚焦把手按 Alt+↑/↓ 排序、按数值排序，一次滑动/排序一个撤销步，拖动中 Esc 恢复原顺序；总量超过 100 按相对量、全零提示「暂无可绘制占比」、同名标签按 Pele 合并并提示；未编辑保存逐字节不变，只改数值只改目标行，排序只移动数据行及紧随注释）；gantt → 数据表单（支持 `HH:mm` 时间轴、前缀标签、无 id 两段写法、按时刻生成，以及带 frontmatter / `config` 的代码块；0.19.6 起标签单元格打开行内复选面板，可同时勾选 done/active/crit/milestone/vert，保存写回全部标签）；quadrantChart → 通用表单，可编辑标题、轴两端、四象限、点坐标与每点 `radius` / `color` / `stroke-color` / `stroke-width`；未改坐标原样保留，只改一轴另一轴不动；只填描边颜色会提示补 `stroke-width`；0.29.0 起表单上方有点位画布，可拖动点位、方向键微调、Delete 删点、Esc 取消本次拖动，画布/坐标表/预览同步，一次完整拖动只占一个撤销步；0.29.2 起没有点位行的空图保持零行，画布显示“还没有点位”与「添加点」入口，打开/预览/未修改保存/重开都不自动补点，缺 `quadrantChart` 类型行退回源码；xychart → 结构表单，可编辑标题、X 轴分类或数值范围、Y 轴标题/范围、系列类型/名称/数值并增删排序；只改对应源码行，未改保存逐字节相同；0.17.1 起表单底部还有配色方案（4 套 8 色 + 四组 16 色短路线，均按色带采样 8 色并保留首尾）和标题/图例/数值标签三态，只写 `config.themeVariables.xyChart.plotColorPalette` 与 `config.xyChart.showTitle/showLegend/showDataLabel`，内联 config 时字段禁用；journey → 专属编辑器（0.31.0 起，0.32.0 起补语义画布）：分段从左到右、评分 5 上 1 下、趋势线；可拖动卡片改评分/跨段/同段排序，支持 ↑↓ 评分、←→ 焦点、Alt+←→ 跨段、Alt+↑↓ 相邻段、Delete、Enter 打开字段、Home/End；字段与任务抽屉默认收起，开合不脏/不写源码/不进历史；拖动一次一个撤销步，Esc/pointercancel/失焦/拖动中 Ctrl+Z 恢复；标题、无障碍标题/描述、分段与任务按原顺序编辑，评分只接受 1–5 整数、参与者可空；空分段、无分段任务、中文/多参与者保留，未编辑保存逐字节不变，只改实际修改行；不支持的评分/名称/指令带行号退回源码；timeline → 通用表单，0.19.0 起可设方向（自动 / LR / TD），显式方向写回首行、自动保留源码 `timeline`；0.19.5 起事件留空会写为只有时间的 period（`2023`），不再自动补“事件”；含 `accTitle`/`accDescr` 或内部 `%%` 注释时退回源码。kanban → 通用表单。以上表单遇到未覆盖语法（如 xychart 的点标签/未知指令）时自动退回源码面板并提示。0.19.1 起窄窗打开属性栏会重新把选中节点移进可见区；mindmap 的 after 落点线画在整棵子树最后可见行下沿；flowchart 选中节点/连线时源码抽屉会显示只读行高亮条；0.19.2 起该条在 textarea 软换行时按真实行高定位、选中后自动滚到可见区，并带 140ms 淡入；0.19.3 起窗口/抽屉宽度变化后自动做最小滚动避让，定位范围高于 textarea 可视高度时锚定范围起始，不在上下越界之间来回拉扯；0.19.4 起只有滚轮/触控/指针/键盘输入才算用户滚动，选中后 200ms 内缩窗仍会自动避让，手动滚动也仍不会被抢回 |
| 其余类型 | 统一“源码 + Pele 实时预览”面板，保存前做语法与渲染双重校验 |
| 外观与导出 | 设置 → Pele 可视化工作台：5 套 CSS 变量皮肤（整窗 / 仅弹窗）、“编辑器同步皮肤”开关（默认关闭，开启后弹窗外壳同步纸感 / 墨线 / 石板 / 暖砂的 `--pg-*` token）、PNG/SVG/复制 PNG 的 1/2/3/4× 与皮肤/白底/透明背景；PDF 固定 2×。皮肤不改 `.md`。流程图、思维导图、数据/通用表单、源码面板的“导出”都按点菜单时的当前草稿重新渲染（不再依赖可能滞后的预览 SVG）；菜单末尾新增“发送到 Excalidraw（Mermaid 原生元素）”与“以 SVG 元素插入 Excalidraw”，目标是已打开且可编辑的 Excalidraw 画布。 |
| flowchart 图表外观 | 结构编辑器右侧“图表外观”：选中节点或全部节点，应用填充、首尾色序列（OKLCH 离散色）、四组 16 色短路线（紫黄夕阳 / 蓝橙时刻 / 粉紫微光 / 青柠清晨）、内置/自定义预设；16 节点逐色使用原始 16 HEX，其它数量按整条色带均匀采样并保留首尾；反转完整 stop 数组；只写受管理注释块和 `style` 行，不覆盖手写 `style`/`classDef`。0.21.2 起内置预设只剩四组短路线，旧 Outrun / Sunset / Flame / Iceberg 不再出现在列表，但已保存在设置里的两色预设仍可读取 |
| Pie 配色方案 | Pie 表单底部“配色方案”：跟随主题（默认）/ 经典 / 冷色 / 暖色 / 柔和 / 紫黄夕阳 / 蓝橙时刻 / 粉紫微光 / 青柠清晨；四组 16 色预设按整条色带采样 8 色并保留首尾，只写 `config.themeVariables.pie1–pie8`，8 个色槽循环使用，其他 frontmatter 保留。读写只认直接子键；内联/嵌套配置原样保留并显示“自定义（保留现有）”，选预设不会误改、不标脏 |
| 编辑器外观 | 0.15.0 起编辑器 UI 有自己的语义色/灰阶 token（`--pg-*`），选中态用精确蓝色外环，右侧属性面板按卡片分组；0.15.1 补按钮 hover/active/disabled 三态与全控件统一 6px 圆角（药丸、圆点、分段单元格例外）；0.15.2 保存成功后底部弹独立 Toast（“✓已保存到笔记”，2.2 秒自动消失，浅/深色跟随 token）；0.16.0 补色块 hover/active、窄窗 Toast、自定义菜单展开、2dppx 选中环、保存 spinner、输入框 hover 边框与 inspector 平滑滚动；0.16.1 补连线拖拽禁止态红色环（拖回源节点时 2px / 2dppx 1.5px，光标 `not-allowed`）。0.22.0 新增可选“编辑器同步皮肤”：开启后弹窗外壳跟随当前图表皮肤的 `--pg-*` token，关闭保持现有工作台样式；`--pg-focus-ring`、错误/成功/选中/连线/阴影等语义 token 不随皮肤变化，固定形状控件不受圆角影响。与 5 套图表皮肤（`--pele-*`）互不影响，不写 Mermaid 源码 |

## 交互

- **点选节点**：右侧出现名称、形状、id；选中框高亮。
- **双击节点**：就地改名，Enter 提交。
- **从节点拖到另一个节点**：连线（`a --> b`）；拖回源节点显示红色禁止环并拒绝，重复 A→B 合法；松手后弹出 7 个快速预设（箭头 / 实线 / 虚线 / 粗线 / 双向 / 叉端 / 圆端），每项用真实线段小样展示。选完预设会自动选中新连线并打开它的属性。
- **点选连线**：右侧顶部先给“当前连线”组合预览，再分别设置线型、端点（箭头 / 叉端 / 圆端 / 无）、方向（单向 / 双向）和单条连线颜色；选中时保留线条本色，只加描边光晕。
- **Esc 层级**：先退出文字输入焦点（只 blur，不关窗），再关浮层（快速预设等），再取消选择，最后才关闭编辑器；脏关闭仍弹“保存 / 放弃 / 继续编辑”。输入框里的 Esc 不会直接关窗。
- **连线颜色**：可选。默认继承源码里的 `linkStyle`（同名索引后写的行整体覆盖前一条，面板按生效结果计算）；选择后写成编辑器管理的 `%% pele:color` + `linkStyle`，删除或重排连线后按当前边序重新映射，清除后回到源样式。色块显示实际颜色；源码颜色不是 Hex、无法精确回填取色器时显示“源码颜色”，不拿灰色冒充。
- **右键节点**：添加子节点 / 并列节点 / 复制一份 / 打包为子图 / 删除。
- **工具栏**：撤销、重做、新建、加子节点、复制、打包子图、删除、查看代码、保存。
- **代码抽屉**：直接编辑源码，画布实时跟随。

保存只改写原位置的那段 Mermaid 文本，其余笔记内容不动。

## 架构

```
src/model.ts           flowchart 模型：解析 / 序列化 / 结构操作（节点、边、子图、raw / unknown 行）
src/mindmapModel.ts   mindmap 模型：解析 / 保格式序列化 / 形状读写 / 升降级 / 设为根 / 整图 root ⇄ id 写法转换 / 复制分支 / 多行粘贴建子树 / 多行 Markdown 标签 / 预览定位
src/mindmapModal.ts   mindmap 大纲编辑器：树、行内改名、行尾形状下拉、多行标签编辑框、折叠、同级移动、Alt+↑/↓、设为根、id 转换、复制分支、多行粘贴
src/editor/mindmapShortcuts.ts  mindmap 键盘判定：只认单独 Alt+ArrowUp/Down，排除 Ctrl/Meta/Shift/repeat
src/editor/mindmapLabelShortcuts.ts  多行标签键盘语义：Enter 换行、Ctrl/Cmd+Enter 提交、Tab 切焦点、输入法组词不触发
src/editor/            编辑器外壳：canvas / connectTarget / store / inspector / drawer / focusLineScroll / menus / shell / dirtyClose / edgePreview / color
src/editor/runtime.ts  公共弹窗运行时，管理皮肤、关闭确认、预览防抖和资源清理
src/dataEditors.ts     Pie / Gantt 弹窗入口，表单分别位于 src/editor/pieForm.ts 和 src/editor/ganttForm.ts
src/flow/              流程图操作与语法辅助
src/appearance.ts      外观层：5 套皮肤 token、零特异性 svg.pele 规则、app/editor 范围、syncEditor 与弹窗 data-skin-sync 生命周期
src/settings.ts        设置与默认值：外观、编辑器同步开关/预览、导出倍率/背景、颜色/色序列预设、语言、导出目录
src/colorSeries.ts     OKLCH 离散色序列、四组 16 色短路线、整条色带采样、反转完整 stops、色域裁切
src/flow/appearance.ts flowchart 受管理外观块：解析、序列化、冲突检测、清理
src/piePalette.ts      Pie 配色方案：8 色预设、config.themeVariables.pie1–pie8 读写
src/quadrantModel.ts   quadrantChart 逐行模型：点坐标/单点样式解析、原行保真、回退检测、0.01/0.1 微调与量化
src/journeyModel.ts    user journey 逐行模型：title/accTitle/accDescr/section/task/1–5 整数评分、原行保真、带行号回退
src/journeyModal.ts    user journey 专属编辑器：画布工作区、字段抽屉、分段卡片、任务行、撤销/重做、预览、保存/导出
src/editor/journeyCanvas.ts  user journey 语义画布：分段 lane、评分轴、趋势线、拖动/键盘、取消与焦点恢复
src/wardleyModel.ts      Wardley 逐行模型：阶段/锚点/组件/基础连线/evolve/note、`[visibility, evolution]`、原 token 保真、带行号回退
src/wardleyModal.ts      Wardley 专属编辑器：画布工作区、字段抽屉、阶段/节点/连线/趋势/note、撤销重做、预览、保存/导出
src/editor/wardleyCanvas.ts Wardley 语义画布：阶段带、节点拖动/键盘、连线 SVG、删除/取消与焦点恢复
src/editor/quadrantCanvas.ts  quadrantChart 点位画布：拖动、键盘微调、删点、Esc/pointercancel 取消
src/editor/formCanvas.ts      表单画布通用契约：mount / refresh / cancel / destroy
src/editor/snapshotHistory.ts 60 步快照撤销/重做：去重、清 redo、丢最旧
src/xychartModel.ts    xychart 逐行模型：title/band/linear/bar/line、局部改写、回退检测
src/xychartConfig.ts   xychart 配色/显示设置：plotColorPalette 与 showTitle/showLegend/showDataLabel，内联 config 回退
src/yamlBlock.ts       YAML 行级块定位与直接子键工具（Pie / xychart 共用）
src/palettePresets.ts  共用 4 套 8 色 + 四组 16 色图表配色预设（Pie / xychart 采样 8 色）
src/snapshot.ts        抓 computed style 成自包含 SVG；背景 rect 标记与透明/白底切换
src/export.ts          导出：PNG/SVG/复制 PNG 的倍率与背景，PDF 2× 位图；统一导出菜单入口
src/migration.ts      核验旧 manifest 属于本项目后才带入设置/停用旧插件，并持久化 enabledPlugins
src/excalidrawTargets.ts  收集已打开且可编辑的 Excalidraw 画布，按路径去重，active 优先
src/excalidrawBridge.ts  Excalidraw 桥接：目标选择、按画布独立实例与串行写入、写入前复核、Mermaid 原生 / SVG 两路
src/editCapability.ts  按源码类型决定编辑方式，并给出 safety = full/partial
src/editSession.ts     SaveOutcome + decideCommit：保存闸门（不处理关闭询问）
src/writeback.ts       按“第几个 Mermaid 块”写回，冲突/失败返回结构化结果
src/sourceModal.ts     统一源码面板：草稿、校验、渲染闸门、保存
src/toast.ts           保存成功 Toast：body 级 host、aria-live、自动消失、reduced-motion
src/contract.ts        Pele/Obsidian 契约常量与 SVG 选择器
src/main.ts            插件入口：命令、功能区、右键菜单、唯一分发点 openBlock、Pele 加载
src/styles/            按功能分段的样式源文件
styles.css             构建按显式顺序合并生成的 Obsidian 样式文件
```

对外依赖的公共契约集中在 `src/contract.ts`：

1. `window.pele.render(source, { idPrefix })` → `{ svg }`；可选 `parse` / `supports`
2. 渲染结果里的 `svg.pele`、`g.pele-node[data-id]`、`g.pele-edge[data-id]`、`text.pele-label`
3. 内链节点靠 `.internal-link` 类，节点文字等于笔记名

没有自有布局引擎、没有坐标持久化、没有第二个渲染器。Pele 升级、Mermaid 语法升级，这里基本不用动。宿主内实际能力由 `scripts/obsidian-pele-probe.js` 实测；npm `pele@1.13.0` 只是测试依赖。

## 已知边界

- 0.33.0 Wardley 核心版：`wardley-beta` 进入专属画布，阶段/锚点/组件/基础连线/evolve/note 可在可视化工作区编辑；坐标源码顺序是 `[visibility, evolution]`，`1.0`=100%、`0.01`=1%、`1.04`=1.04%；只改一轴时另一轴 token 原样保留；link 先按 id 再按 label 解析，`->`/`-->` 无方向、`+>`/`+<`/`+<>` 才有流向；改名同步声明与引用；pipeline/annotations/forces 等高级语法带行号退回源码。该版本验收为 **753 例 / 68 文件**，`main.js` 776,033 B / `DAAF0EE6…31C78`，`styles.css` 95,381 B / `6656AFF6…00B11`，manifest 465 B / `24BF8FA7…FD5BF`。
- 0.32.1（历史）Journey 画布修复：卡片严格贴 5/4/3/2/1 评分线；拖动 ghost 中心吸附目标评分，插入线从目标 lane 顶到底；横向 scrollLeft 在拖动、撤销、重做后保持，画布左右平移按钮与连续边缘自动滚动；弹窗右下角可拖拽缩放并写回比例，窄窗宽度 min(1080px,94vw)、高度 min(860px,100vh-36px)、不再用记住的比例压扁画布；宽窗默认高度下限 800px，抽屉展开 1 档不被裁切。全量 716 例 / 65 文件，main.js 676,629 B / 187A9EDD…E682，styles.css 89,328 B / 0474DD5A…BDAC，manifest 465 B / 0BEF34ED…9BBF。宿主验窄窗评分对齐、scrollLeft=347 拖动后不重置、缩放到 620×730 写回比例、宽窗 1192×800 抽屉无裁切。
- 0.32.0（历史）User journey 画布：画布按分段从左到右、评分 5 上 1 下、趋势线；可拖动卡片改评分/同段排序/跨段移动，拖到未分段 lane 写入首个 section 之前；同段/跨段移动只改受影响分段的任务块，行尾 `#` 与紧贴上方、无空行隔断的连续 `%%` 随任务移动；删除分段只删 header，任务按原顺序并入前一段（首个分段删除则归未分段）。键盘 ↑↓ 评分、←→ 焦点、Alt+←→ 跨段、Alt+↑↓ 相邻段、Delete、Enter 打开字段、Home/End；拖动一次一个撤销步，Esc/pointercancel/失焦/拖动中 Ctrl+Z 恢复；字段抽屉默认收起，开合不脏/不写源码/不进历史。模型验收以“保存后重新解析”为准；未编辑逐字节，只改字段只改对应行。全量 **716 例 / 65 文件**；`main.js` **669,726 B** / `7C6EF773D89189C5789E36116E7BA9A25C97E45594059CC60F72747F6A0CECE5`，`styles.css` **88,135 B** / `A03900C07B91E78A113E027E33745D457EC94135598747407688FABB6B2BAA3A`，manifest **465 B** / `3D582F7C741B49108B7D40B2109C956A267F244F895A244EFEB15A9D8A9DBAC8`。
- 0.31.0 User journey（历史）：专属编辑器只覆盖 1–5 整数评分；0/6/2.5/负数/非数字不 clamp，直接带行号退回源码；任务名含 `:`/`#`/`;`、额外冒号、未知指令、重复 header、未闭合 accDescr、混合行尾同样退回。未编辑保存逐字节不变，只改实际修改行，frontmatter/注释/CRLF/行序保留；删除分段时任务转未分段，不丢任务。空分段、无分段任务、无参与者、中文与多参与者是合法输入。`Modal.doc` 字段冲突已修（内部字段改名 `journey`）。全量 **689 例 / 63 文件**；`main.js` 638,999 B / `B859C524…`，`styles.css` 83,584 B / `42C6CA63…`，manifest 465 B / `41D02CB9…`。
- 0.30.2（历史）Pie 滑块视觉：原生 `input[type=range]` 的 `::-webkit-slider-thumb` 在 Obsidian 宿主不按自定义样式渲染（computed 宽度仍为整条），因此改为显式 DOM 轨道 + 进度 + thumb；原生 input 透明覆盖，只保留指针/键盘/可访问性。thumb 14px、2px 白边，进度终点在 `calc((100% - 14px) * ratio)` 处与 thumb 圆心逐像素对齐；拖动仍只改草稿/预览，`change` 才提交历史与实时写回。0.30.1 的稳定行身份、注释/引号内冒号解析、标题空白保留与实时松手提交继续有效。全量 **657 例 / 61 文件**；`main.js` 601,518 B / `DCE1B7AE…`，`styles.css` 81,850 B / `FD972262…`，manifest 465 B / `4AF49997…`。0.30.0 阶段二边界：每行数值输入与滑块联动，占比按合并后的扇区相对量计算，总量超过 100 合法且提示“占比按相对量计算”。全零时 Pele 不画扇区，界面显示「暂无可绘制占比」，源码保留用户填写的零值。同名标签按 Pele `Map` 行为只采用第一次出现的值；排序会按合并顺序重排整组同名行；拖动排序、Alt+↑/↓、按数值排序都只记一个撤销步，拖动中 Esc/pointercancel/失焦恢复原顺序且不进历史。
- 0.28.0 root ⇄ id 边界：切换的是整张图的命名/形状约定，不是选中节点或子树；root 写法 = `root((…))` 圆形根 + 非根裸标签，id 写法 = 每个节点（含根）`idN` + `[...]` 方框。两种写法会改变 Pele SVG（0.28.0 宿主：root `194×294` vs id `218×402`），不是只变源码；标签、层级、注释、directives 与多行标签内容不变，双向可往返。Markdown 多行标签固定矩形；裸标签不安全（空、含 `[](){}`、以 `::`/`%%` 开头）或根/方框标签含会提前闭合的字符时整体拒绝并提示，不写入。纯标签节点的 `nodeId` 就是标签文本，重复标签会得到重复 `nodeId`；id 只保证当前树内未占用。多根仍退源码。全量 **597 例 / 55 文件**；`main.js` 545,826 B / `C4F44692…`，`styles.css` 70,202 B / `DFE111B3…`，manifest 465 B / `10800898…`。
- 0.25.0 设为根边界：只重挂根→选中节点这一条路径，路径上的其它子级仍归原父级；按旧根缩进与 `doc.unit` 重新缩进，注释、directives 与 CRLF 保留；多根思维导图仍直接退源码。全量 **583 例 / 54 文件**；`main.js` 537,201 B / `D45D27ED…`，`styles.css` 69,960 B / `7FFBAEB9…`，manifest 466 B / `9A559431…`。
- 0.24.0 形状边界（历史）：只覆盖 Pele 支持的六种规范形状与默认；形状下拉只重写节点的开闭符号，多行标签固定矩形；带 id 前缀的节点不能选“默认”（Mermaid 没有保留 id 的无形状写法）；标签含 `)` `]` `}` 或引号时拒绝套形状；根节点在纵向/窄布局下只有矩形/圆角保持。全量 **577 例 / 53 文件**；`main.js` 534,011 B / `C0256AB9…`。
- 长期边界（0.33.0 Wardley 核心版后复核）：阶段三 User journey 语义画布已结项；阶段四 Wardley 已交付核心版（阶段/锚点/组件/基础连线/evolve/note），pipeline/annotations/forces 等高级语法仍回退源码，连线只在抽屉编辑；journey 只覆盖 1–5 整数评分与布局级重排，0/6/小数/负数仍退源码，不做分段整体拖动/实时写回/语法扩展；Pie 的拖动排序与滑块只覆盖当前表格行，不提供画布/扇区直接拖动，不改变 Pele 的 1% 以下不画扇区规则；图标皮肤、mindmap 方向键导航、timeline/kanban/gantt 其它字段缺口、真实触控/IME/大笔记虚拟滚动均未完成；形状只解决几何，不做逐节点颜色/图标 UI。图标皮肤下一步先拆两类：① Pele 编辑器工具栏/按钮的插件 UI 图标，属编辑器外壳 CSS，风险低；② Mermaid `::icon` 节点图标，涉及 Pele 语法/渲染/源码保真，先做能力评估再决定。
- 0.21.2 内置预设收口：`BUILTIN_SERIES_PRESETS` 只保留紫黄夕阳 / 蓝橙时刻 / 粉紫微光 / 青柠清晨四组 16 色短路线，Outrun / Sunset / Flame / Iceberg 不再内置、也不再出现在画布预设列表；旧设置与用户已保存的两色预设仍按 `{first,last}` 格式读取，`seriesPresetStops` 继续规范化小写，不迁移、不清空。全量 **544 例 / 49 文件**；`main.js` 512,898 B / `CA172EED…`，`styles.css` 61,464 B / `6936FF8C…`，manifest 465 B / `9F126CB8…`。
- 0.21.1 四组 16 色短路线与预设保存：紫黄夕阳 / 蓝橙时刻 / 粉紫微光 / 青柠清晨各 16 个固定 HEX；16 节点逐色使用原始色标，其它数量按 0→100% 均匀采样整条带、保留首尾，落在色标时返回原始 HEX，否则沿 OKLCH 短色相插值；Pie / xychart 采样 8 色。反转会反转完整 stop 数组，不再只交换首尾。宿主不支持 `window.prompt()`，0.21.1 改为 Obsidian 原生命名弹窗，多色预设完整保存全部 stops（宿主已验 16 个 stop 写入 `data.json`）。全量 **544 例 / 49 文件**；`main.js` 513,117 B / `DB7936E8…`，`styles.css` 61,464 B / `6936FF8C…`，manifest 465 B / `9FE99E68…`。Pie / xychart 仍走安全写回，保留其他配置与注释；未改 5 套皮肤。
- 0.20.2 发布前写入时序与实例释放：Flow/SVG 两条路径改用 Excalidraw 的 `view.addElements({ validateBeforePublish })`，在异步文本解析后、`updateScene` 前复核目标 leaf/view/path/只读，关闭/换文件/只读会拒绝且不写入；`getAPI(view)` 创建的独立实例在成功、转换失败或发布拒绝后都在 `finally` 中 `destroy()`，旧版共享实例不释放。新增 2 例边界测试，全量 532/48。
- 0.20.1 发布前修复：Excalidraw 写入改为按目标画布取独立 Automate 实例、同一画布串行，并在提交前再次复核；旧版迁移先核验旧 manifest 属于本项目（id `pele-editor` 且 author「本地构建」或 name「Pele 结构编辑器」），同 id 的上游 Pele Editor 不会被迁移或停用；所有导出都按点菜单时的当前草稿重新渲染，预览防抖不会再把旧 SVG 写进文件，当前草稿渲染失败会明确提示；SVG 桥接的快照沿用弹窗的 `pele-skin-*` 作用域，仅弹窗皮肤也能保留配色。
- 0.20.0 身份迁移与 Excalidraw 桥接：插件 id 改为 `pele-visual-workbench`；旧 `pele-editor` 只有在核验为本项目旧版时才会在首次加载带入设置并停用（0.20.1 起）；旧 id 的命令/快捷键不会自动迁移，笔记里的 `%% pele-editor appearance` 受管理标记仍兼容。桥接只插入已经打开且可编辑的 Excalidraw 画布：0 个提示先打开、多个先选目标、同文件多分屏按库内路径去重；写入前再次复核 leaf/view/path/只读，目标关闭或切换会取消。Mermaid 原生转换返回整图时保留图像并提示；SVG 路径由 Pele 当前草稿渲染，Excalidraw 可能做近似处理。插入会进入 Excalidraw 历史并可撤销保存，但个别情况下第一次 undo 可能只撤掉一条状态，必要时等待画布稳定或多按一次；不反向写回 Mermaid 源码。
- 结构化编辑覆盖 flowchart（结构画布）、mindmap（大纲）、pie/gantt/timeline/kanban/quadrantChart（数据表单 + 0.29.0 点位画布）与 xychart（结构表单 + 配色/显示设置）；其余类型走源码面板。甘特表单支持前缀标签、无 id 两段写法、`HH:mm` 时间轴和按时刻生成，但不推断跨天或时区；0.19.6 起标签改为行内复选面板，可多选并保留组合，插件只保证不丢标签，不改变 Pele 的状态优先级；带 frontmatter / `config` 的块可以进表单，头部逐字节保留但不在表单里编辑。
- 解析器只认识 flowchart 的常用子集；`classDef`/`click`/`style`/`%%` 等会原样保留，但**不保证**解析器没认出的高级语法在结构编辑后语义不变。出现 `unknown` 行时编辑器标“部分支持”，并给出“改用源码编辑”出口；无法映射行号时显示“N 处”而不是“N 行”。
- 空行不保留；`%%` 注释可能挪到末尾，语义不变但位置会变。
- 连线颜色是单条边的编辑器覆盖，不是任意 CSS；源码手写的 `linkStyle` 不被就地改写，清除覆盖后回落到它。
- 不再有自由摆放：Pele 会重新布局，坐标本来就没有意义。
- 阅读视图的 `结构` 按钮依赖 `getSectionInfo`；实时预览里请用命令 / 功能区 / 右键菜单打开。
- 仅桌面端；窄窗有响应式布局，但移动端触控未验收。
- 导出：PNG / SVG / 复制 PNG 可设 1/2/3/4× 与皮肤 / 白底 / 透明；PDF 固定 2×，透明背景映射白底；PDF 文字仍是位图，SVG 字体依赖系统字体。
- 外观层不改 Mermaid 源码：皮肤通过 body 或弹窗上的 CSS 变量作用于 `svg.pele`，整窗范围会影响所有笔记里的 Pele 图；换机器或换主题后回到宿主外观，只有导出会把 computed style 烘进文件。frontmatter `config.themeCSS` 在当前 Obsidian 1.15.1 未生效，不能当固定优先级层。
- 五套皮肤已做 light/dark 可读性验收：`ink` 灰阶 series 调整后 pie 白字最小对比 light 3.45、dark 4.52；paper/slate/warm 未改，light 最小约 3.36–3.42；不把 WCAG AA 4.5 当全体门槛（默认 Obsidian light 的 pie 白字本身约 2.09）。
- 图表外观当前只覆盖 flowchart 节点 fill：写入 `%% pele-editor appearance begin/end` 受管理块；手改样式行会锁定保存，只给“重置外观 / 改用源码编辑”。连线和子图没有对应外观控件，面板不显示图表外观；面板底部“源码覆盖”只读折叠区会列出当前范围 fill 可能被源码 `style` / `classDef` 覆盖的节点；`classDef` 必须定义里含**独立** `fill:` 才报告，逗号分隔名称会拆分；`fill:#f00;stroke:#333` 中间分号会被 Pele 拼成无效值，不算覆盖，尾随分号仍接受；`classDef` 不猜最终颜色。Pie、timeline/kanban/quadrant 等尚未接图表外观；甘特不做 section 分组色。
- 0.13.6 通用表单：frontmatter / `config` / 空行 / `%%` 原样保留，但 `config`/`themeCSS` 不在表单里可视化编辑；kanban 接受无 `id[...]` 的裸卡片，生成确定性 `cardN_M`，可选标题写成 `%%` 注释。
- 0.13.6 Pie 探针：`path.pele-slice[data-id]` 的 data-id 是标签文本；`style`/`classDef`/`linkStyle` 在 Pie 里都报 `PeleError`，重复标签会合并成一个扇区，所以仍不做逐扇区颜色 UI；0.13.7 的“配色方案”下拉通过 `config.themeVariables.pie1–pie8` 改 8 个色槽。timeline 的 `style` 报解析错误；kanban 的 `style` 会被当成新列污染图；quadrantChart 的 `style/linkStyle` 报解析错误、`classDef` 报 `style named fill is not supported.`，三类暂不接图表外观。
- 0.14.0–0.14.2：分屏铅笔入口按所在 leaf 打开；`Ctrl+S` 先提交聚焦输入框；实时写回是可选设置（默认关），关闭前会追完最后一笔；通用表单遇到未覆盖高级语法会退回源码并提示。
- 0.14.3：quadrantChart 表单支持每点原生 `radius` / `color` / `stroke-color` / `stroke-width`；`classDef`、`:::`、未知点样式仍退回源码；未改的点/轴/注释/frontmatter 原样保留；表单“导出”可按当前草稿导出 PNG/SVG/PDF。
- 0.14.4：四象限坐标不再统一保留两位小数——未改坐标复用原串，只改一轴时另一轴不动；只填描边颜色会提示补 `stroke-width`；表单导出按钮与菜单说明包含未保存修改；CRLF 在模型层保留，宿主 Obsidian 入口已统一 LF。
- 0.13.8 Pie 保真：配色只读写 `config` / `themeVariables` / `pieN` 的**直接子键**；内联 flow map、嵌套同名键和其他配置原样保留，下拉显示“自定义（保留现有）”，此时选预设是 no-op 且不标脏；块状手写配色切换时保留 `pieOuterStrokeWidth` 等。
- 0.15.0 UI 基础层：token 直接放在 `styles.css` 顶部（Obsidian 只自动加载它），浅色文字 ≥4.5:1、深色 ≥7:1；选中环用四向 `drop-shadow` 模拟 2px 外描边（SVG 的 `outline` 不可靠），不覆盖节点真实颜色；属性面板卡片化。对比度是 token 测试，不是逐元素运行时审计。
- 0.15.1 Phase 2a：按钮 hover/active/disabled 三态与全控件统一 6px 圆角已做；6px 例外是药丸 chip/tag/status-action（`999px`）、圆形色点（`50%`）、分段器单元格（`0`，外框仍 6px），代码编辑器与复选框等原生控件不强制。
- 0.15.2 Phase 3：保存成功 Toast 是独立组件，挂 `document.body`，只在有修改且保存成功时出现；错误仍用 Obsidian `Notice`，不替代它。
- 0.16.0 Phase 4/5：色块 hover/active、窄窗 Toast、自定义菜单展开、2dppx 选中环、保存 spinner、输入框 hover 边框、inspector 平滑滚动已做；原生 `<select>` 弹层由 OS 渲染不能动画；`dataEditors` 的 realtime `flush()` 未包 `withSaving`。
- 0.16.1 拖拽禁止态：拖回源节点显示红色四向环（1dppx 2px / 2dppx 1.5px）与 `not-allowed`；只禁止 self-loop，重复 A→B 仍合法；空白没有红环。宿主用合成 `PointerEvent` 验收，真实鼠标/触控与 1dppx 宿主未重跑。
- 0.19.5 timeline 纯时期：事件列留空时只写日期（`2023`），不再被 `row.text || "事件"` 补成 `2023 : 事件`；只填“补充”没有事件时仍写 `日期 : 事件 : 补充`，避免生成空事件段。只改生成，不改方向、回退与保存契约；见 HANDOFF §50。
- 0.19.6 甘特多标签：标签单元格显示 `首个 +N`，点开是行内 5 个复选框（done/active/crit/milestone/vert），保存写回全部合法标签、保序去重；面板打开时第 1 次 Esc 只关面板，第 2 次才关表单。标签组合仍是 Pele 原生语义，插件不改变颜色或状态优先级；见 HANDOFF §51。
- 0.19.0 timeline：方向字段只支持自动 / LR / TD；显式方向写回首行，自动保留源码 `timeline`；`accTitle`/`accDescr`、内部 `%%` 注释、`sideways` 等未知方向都退回源码，避免保存时丢行；kanban 的 `accTitle`/`accDescr` 同样不当作卡片。
- 0.19.1 UI 三修：窄窗属性栏在同断点 resize 或属性栏已开时切换选择会重新避让；mindmap 的 after 落点线跟随整棵子树最后可见行并缩进到目标层级；flowchart 源码定位增加只读高亮条。三项都只改编辑器外壳，不改 Mermaid 源码、保存与撤销契约；真实鼠标拖拽/触控未重跑。
- 0.19.4 滚动意图：0.19.3 的 textarea `scroll` 监听会把 `sync`/`settle` 写入的程序化 `scrollTop` 误记为用户滚动；0.19.4 起 `scroll` 只重绘，只有滚轮/触控/指针/键盘输入才 `markUser`。用户输入后 200ms 内仍不调整；真实触控板惯性、IME 与所有平台键盘布局未重跑。见 HANDOFF §49。
- 0.19.3 定位条自动避让：窗口/抽屉宽度变化后 160ms 防抖重测，只按条与 textarea 可视滚动范围做最小 `scrollTop` 调整；定位范围高于可视高度时固定到范围起始，避免上下越界来回拉扯；距上次用户滚动不足 200ms 或正在拖抽屉高度时不调整。见 HANDOFF §48。
- 0.19.2 软换行修复：源码定位条改用与 textarea 同字体/同宽的离屏镜像测量真实 `offsetTop/offsetHeight`，不再用“行号 × 行高”；选中后居中滚动也用同一组测量值。淡入 140ms，`prefers-reduced-motion` 下关闭；mindmap 子级投放增加 7% accent 背景与 1px 内描边。未换 CodeMirror，输入控件与保存/撤销契约不变。
- 0.18.0 mindmap：折叠全部/展开全部只改编辑器里的折叠状态，不改 Mermaid 源码、不标脏；折叠全部默认保留顶层分支，选中项被折叠时上移到第一个折叠祖先。同级上移/下移只允许同一父级内换位，移动后标脏并压历史，根/首/尾按钮原生 disabled。0.18.1 已补“复制分支”：仅非根节点可用，复制子树换新 id、根标签追加“副本”，复制根前的分区注释不复制；Mermaid prefix 保留，源码写成 `前端(前端 副本)`，同图可能出现重复 data-id。0.18.4 已补 Alt+↑/↓ 同级移动：只拦截单独 Alt+方向键，普通方向键仍移动输入框光标，带 Ctrl/Meta/Shift 或 repeat 不触发；多行粘贴由 0.18.3 补；方向键导航仍未做。0.18.2 修正复制后的预览高亮：Pele 的 `data-id` 在 prefix 保留时可能重复，改为 `previewTarget()` 计算 data-id + 同名出现序号，根节点用 `.pele-root`；源码里的重复 id 仍在，若以后要稳定唯一 id 需单独评审改写 prefix 的影响。0.18.3 起支持多行粘贴：粘贴为所选节点的子分支，按缩进建层级，空行忽略，`%%` 注释附着下一节点，Markdown 列表前缀与 `1.`/`1)` 去掉，形状前缀只在“前缀不含空白”时解析；单行粘贴仍走原生输入，不承诺 frontmatter/完整 Mermaid 源码粘贴。
- 0.17.0 xychart 结构表单：只改标题/轴/系列对应行，未改保存逐字节相同；frontmatter、`xychart-beta`、`horizontal`、`accTitle/accDescr`、注释保留；点标签、未知指令、重复 title/axis 整图退源码；分类数与系列数值数不一致只标黄提示、不阻止保存。0.17.1 起可在表单底部设置配色方案与标题/图例/数值标签三态：只写 `config.themeVariables.xyChart.plotColorPalette` 和 `config.xyChart.showTitle/showLegend/showDataLabel`，`width/height` 等同区配置保留；内联 config 整块保留、配置字段禁用；0.17.2 起 8 色值与预设一致即识别（大小写不敏感），手写 4/9 色仍回显 custom，选 custom 不改写，改配置值时保留行尾注释。

## 开发

```bash
npm ci --legacy-peer-deps
npx tsc --noEmit -skipLibCheck   # 类型
npm run check:cycles             # 模块循环依赖
npm run lint                     # Biome 静态检查
npm test                         # 780 例 / 73 文件
npm run dev                      # 开发构建 → main.js 和 styles.css
npm run build                    # tsc + 生产构建 → main.js 和 styles.css
```

产物 `main.js` / `manifest.json` / `styles.css` 复制到测试库 `E:\test\.obsidian\plugins\pele-visual-workbench\` 后 reload。**不要覆盖用户工作库** `D:\NoteALL\笔记`；宿主契约探针见 `scripts/obsidian-pele-probe.js` 与 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#本地验证)。

## 路线图

- 0.33.0（当前）：Wardley 核心版。新增 `src/wardleyModel.ts`、`src/editor/wardleyCanvas.ts`、`src/wardleyModal.ts`；阶段/锚点/组件/基础连线/evolve/note 进入专属画布，坐标按 `[visibility, evolution]` 写回，默认收起字段抽屉；改名同步 link/evolve 引用；pipeline/annotations/forces 等高级语法带行号退回源码。该版本验收为 **753 例 / 68 文件**。
- 0.32.1（历史）：Journey 画布修复。卡片严格贴 5/4/3/2/1 评分线；拖动 ghost 吸附目标评分线并显示竖向插入线；拖动/撤销/重做保持横向 `scrollLeft`，画布左右新增平移按钮和连续边缘自动滚动；弹窗右下角可拖拽缩放并写回 `modalWidthRatio`/`modalHeightRatio`，窄窗不再持久化压扁比例、宽度 `min(1080px,94vw)`、高度 `min(860px,100vh-36px)`；宽窗默认高度下限 800px，抽屉展开时 1 档可见。全量 **716 例 / 65 文件**，`main.js` 676,629 B / `187A9EDD…E682`，`styles.css` 89,328 B / `0474DD5A…BDAC`，manifest 465 B / `0BEF34ED…9BBF`。已部署 E:/test，宿主验窄窗对齐、scrollLeft 保持、缩放比例与宽窗抽屉。
- 0.32.0（历史）：User journey 语义画布与源码重排。`src/journeyModel.ts` 新增任务块分配/移动/删除分段；`src/editor/journeyCanvas.ts` 新增分段 lane、评分轴、趋势线、拖动与键盘；`src/journeyModal.ts` 改为画布工作区 + 默认收起字段抽屉。同段排序、跨段移动、移入空分段/未分段、删除分段按原顺序并入前一段都能正确写回；注释随任务移动，未编辑逐字节、只改字段只改对应行。修“显式移到未分段被误归前一段”的 `effectiveSectionId` 分支。全量 **716 例 / 65 文件**，`main.js` 669,726 B / `7C6EF773…`，`styles.css` 88,135 B / `A03900C0…`，manifest 465 B / `3D582F7C…`。已部署 `E:\test`，宿主验拖动/跨段/空分段/删分段/移回未分段、键盘、Esc/Ctrl+Z、抽屉开合与 0/6/2.5 回退，窄 780×900 与宽 1500×950 布局。
- 0.31.0（历史）：User journey 专属编辑器。新增 `src/journeyModel.ts` 行保真模型与 `src/journeyModal.ts`；支持 title、accTitle、单行/块 accDescr、空/重复分段、无分段任务、无参与者、中文/多参与者、1–5 整数评分；只改实际修改行，未编辑保存逐字节不变，frontmatter/注释/CRLF/行序保留；0/6/2.5/负数/非数字、名称含 `:`/`#`/`;`、额外冒号、未知指令、重复 header、未闭合 accDescr、混合行尾带行号回退源码。修 `JourneyModal` 字段与 Obsidian `Modal.doc` 只读 getter 冲突。全量 **689 例 / 63 文件**，`main.js` 638,999 B / `B859C524…`，`styles.css` 83,584 B / `42C6CA63…`，manifest 465 B / `41D02CB9…`。已部署 `E:\test`，宿主验官方样例、空分段/未分段/多参与者、无标题、frontmatter/块 accDescr、0/6/2.5 回退与窄宽布局。
- 0.30.2（历史）：Pie 滑块视觉重做。原生 range 的 `::-webkit-slider-thumb` 在宿主不生效，改为显式 DOM 轨道 + 进度 + thumb，透明 input 只保留指针/键盘；进度终点与 thumb 圆心逐像素对齐。新增 `pieEditor` 1 例，全量 **657 例 / 61 文件**，`main.js` 601,518 B / `DCE1B7AE…`，`styles.css` 81,850 B / `FD972262…`，manifest 465 B / `4AF49997…`。已部署 `E:\test`，宿主验 3 行 thumb 对齐、真实拖动 85→300.6、撤销/重做、只改目标行。
- 0.30.1（历史）：Pie 保真/滑块修复。撤销历史保存稳定行 id 并复用原始行对象，编辑/排序后的撤销重做恢复原始行、附属注释、缩进与格式；解析器先认整行 `%%`、只认引号外冒号、只替换数值 token；独立标题空白与零数据行内标题逐字节往返；实时模式按住滑块只改草稿，松手 `change` 后才写最终值。全量 656 例 / 61 文件。
- 0.30.0（历史）：Pie 阶段二。每行数值输入 + 滑块联动、实时占比/色块；拖动、Alt+↑/↓、按数值排序，一次滑动/排序一个撤销步，Esc 取消拖动恢复原顺序。>100 按相对量、全零提示「暂无可绘制占比」、同名标签合并并提示；排序按合并顺序移动整组，保留 pie1–pie8 色槽。`src/pieModel.ts` 改为行保真序列化，未编辑保存逐字节不变、只改数值只改目标行、排序只移动数据行及紧随注释；DataEditor 新增 Pie 历史、工具栏、滑块与拖动。全量 **648 例 / 61 文件**，`main.js` 598,582 B / `A43DF806…`，`styles.css` 80,756 B / `41CE45A9…`，manifest 465 B / `ED990D7A…`。已部署 `E:\test`；宿主验 780×900 与 1920×1080 布局、>100/全零/重复标签、拖动/键盘/排序/撤销/Esc、未编辑保存、只改目标行、实时写回最终值。
- 0.29.2（历史）：Quadrant 空图零点位修正，626 例 / 59 文件。
- 0.29.1（历史，阶段一补丁）：Quadrant 表单抽屉化。字段与点位表改为默认收起的「编辑字段」抽屉，展开/收起按钮带 `aria-expanded`/`aria-controls`；收起时画布与预览占满空间，展开后全部字段仍可编辑。开合不改源码、不进历史、不重置数据/选中点/脏状态；拖动/键盘/删除/撤销重做/保存放弃沿用 0.29.0。活动拖动时 Ctrl/Cmd+Z、Ctrl/Cmd+Shift+Z 取消本次拖动且不撤销更早一步。新增 `formDrawer` 布局、`BuilderModal` 抽屉状态与 CSS 响应式；全量 **621 例 / 59 文件**，`main.js` 571,588 B / `4EBE5D69…`，`styles.css` 77,165 B / `1B14D2C0…`，manifest 465 B / `47C6E3F5…`。已部署 `E:\test`，宿主验 780×900 与 1920×1080 的开合、拖动、精确编辑、保存/关闭重开、撤销/重做/脏状态/焦点与滚动。
- 0.29.0（历史，阶段一基础）：quadrantChart 表单新增直接操作点位画布。拖动点位同时更新坐标表与 Pele 预览；方向键每次 0.01、Shift 0.1，Delete/Backspace 删点，Esc/pointercancel/失焦恢复本次拖动；一次完整拖动只记一个撤销步，表单级撤销/重做与 `Ctrl/Cmd+Z` 同步。保存仍只重写改动行，frontmatter/config/注释/行序与点样式保留；命中 `classDef`、`:::`、未知样式仍退回源码。新增 `src/editor/formCanvas.ts`、`snapshotHistory.ts`、`quadrantCanvas.ts`，并补 `tests/snapshotHistory.test.ts`、`quadrantNudge.test.ts`、`quadrantCanvas.test.ts`、`builderQuadrantCanvas.test.ts`；全量 **615 例 / 59 文件**，`main.js` 567,966 B / `671EE21E…`，`styles.css` 74,975 B / `F79C008B…`，manifest 465 B / `262B8B1C…`。已部署 `E:\test`；宿主验拖动/键盘/删除/取消/撤销重做、窄窗与 frontmatter 保真。
- 0.28.0（历史）：mindmap 整图 root ⇄ id 写法转换按真实渲染差异重做。root 写法 = `root((…))` 圆形根 + 非根裸标签；id 写法 = 每个节点（含根）`idN` + `[...]` 方框。转换保留标签、层级、注释、directives 与多行标签，双向可往返、可撤销；不安全标签整体拒绝。新增 `rootShapePlan`、`idShapePlan`、`bareLabelIssue`、`labelCanShape`，重写 `tests/mindmapSyntax.test.ts` 13 例，并修 `drawer` 无 `localStorage` 的测试基线、补 `engines.node >=20`；全量 **597 例 / 55 文件**，`main.js` 545,826 B / `C4F44692…`，`styles.css` 70,202 B / `DFE111B3…`，manifest 465 B / `10800898…`。已部署 `E:\test`，宿主验 root→id `194×294`→`218×402`、id→root 复原、按钮状态与源码逐字节往返。
- 0.27.0（历史）：旧的「只改前缀、保留形状」方案。源码会变，但 Pele 渲染基本不变；用户复核指出这不是两种写法应有的视觉差异，0.28.0 已按形状约定重做。
- 0.26.0（历史，已撤回）：按选中子树去/加 id。这个方向被 0.27.0 的整图转换取代；`branchNodes`、`canRemoveIds`、`canAddIds`、`removeIds`、`addIds` 已删除，0.27.0 不再保留按节点改前缀的入口。
- 0.25.0（历史）：mindmap 设为根。选中任意非根节点后，工具栏「设为根」沿根→选中节点路径反向重挂，原根与路径上每一级成为子级，路径外的其它子级仍归原父级；重新缩进并保留注释、directives、CRLF，清空折叠状态，可撤销。新增 `canPromoteToRoot`、`promoteToRoot` 与 `tests/mindmapRoot.test.ts` 6 例；全量 **583 例 / 54 文件**，`main.js` 537,201 B / `D45D27ED…`，`styles.css` 69,960 B / `7FFBAEB9…`，manifest 466 B / `9A559431…`。已部署 `E:\test`，宿主验直接子级、深层重挂、撤销/重做与保存后源码。
- 0.24.0（历史）：mindmap 行内形状下拉。每行尾部可改默认/矩形/圆角/圆形/云形/爆炸/六边形，只重写源码开闭符号，保留 prefix、标签和树；root 与带 id 节点共用同一套能力，多行标签固定矩形。新增 `MIND_SHAPES`、`nodeShape`、`canSetNodeShape`、`setNodeShape` 与 `tests/mindmapShapes.test.ts` 9 例；全量 **577 例 / 53 文件**，`main.js` 534,011 B / `C0256AB9…`，`styles.css` 69,960 B / `7FFBAEB9…`，manifest 466 B / `D3148F8F…`。已部署 `E:\test`，宿主验 root/id 形状转换、默认移除、自定义归一化与不安全标签拒绝。
- 0.23.0（历史）：mindmap 多行 Markdown 标签可视化编辑。``["`…`"]`` 物理多行标签进入大纲后显示为多行编辑框，Enter 换行、Ctrl/Cmd+Enter 或失焦提交、Tab 切焦点；保存保留树层级与包装，未编辑图逐字节不变，未闭合/缺 `]` 时提示原因并退回源码。新增 `readMultilineMarkdown`、`MindmapUnsupportedError`、`mindmapLabelShortcuts`；全量 **568 例 / 52 文件**，`main.js` 524,485 B / `FE973DC8…`，`styles.css` 69,015 B / `E37A053F…`，manifest 465 B / `C130FC77…`。已部署 `E:\test`，宿主验未闭合回退、单行 Enter 新增同级、SVG/PNG 导出。
- 0.22.0（历史）：编辑器外观同步。新增 `appearance.syncEditor`（默认 false，旧数据严格按 `=== true` 才开启），开启后非 obsidian 皮肤给 Pele 编辑器容器加 `data-skin-sync`，纸感 / 墨线 / 石板 / 暖砂各一套浅/深 `--pg-*` token；`appearance.scope` 仍只管图表皮肤，`--pg-focus-ring` 与错误/成功/选中/连线/阴影 token 不参与同步，固定形状芯片/圆点/缩放条保持原圆角。设置页新增开关与静态预览，切皮肤/开关即时更新已打开弹窗，关闭弹窗清理 class/attr；导出不读取 `data-skin-sync`。新增 editorSkinSync 8 例等，全量 **552 例 / 50 文件**；`main.js` 519,235 B / `961369EF…`，`styles.css` 68,706 B / `1865A04C…`，manifest 465 B / `4CA33121…`。已部署 `E:\test`，宿主验四皮肤浅深 token、focus-visible、app/editor 独立、导出 SVG/PNG 同哈希。
- 0.21.2（历史）：移除旧四组内置两色预设。`BUILTIN_SERIES_PRESETS` 只保留四组 16 色短路线，Outrun / Sunset / Flame / Iceberg 从内置列表和画布预设中消失；旧设置/用户已保存的两色预设仍按 `{first,last}` 读取，`cleanSeriesPreset` 继续小写化。`colorRoutes` 断言旧 id 不再内置且旧数据仍可读，全量 **544 例 / 49 文件**；`main.js` 512,898 B / `CA172EED…`，`styles.css` 61,464 B / `6936FF8C…`，manifest 465 B / `9F126CB8…`。已部署 `E:\test`；宿主验“全部节点”只列四组 chip。
- 0.21.1（历史）：四组 16 色短路线 + 预设保存修复。colorSeries 增加 stops 模型与四组 16 色短路线，整条色带按位置均匀采样、保留首尾、沿 OKLCH 短色相插值；16 节点逐色、Pie/XY 8 色、反转完整 stops、多色预览与离散应用一致；`save as preset` 因宿主不支持 `window.prompt()` 改为 Obsidian 原生命名弹窗，完整保存 16 个 stop。新增 `colorRoutes` 10 例、`dataEditors` 同行 title 2 例（全量 **544 例 / 49 文件**）；`main.js` 513,117 B / `DB7936E8…`，`styles.css` 61,464 B / `6936FF8C…`，manifest 465 B / `9FE99E68…`。已部署 `E:\test`；宿主验 Flow 16 色逐色渲染、Pie/XY 8 色采样、四组首尾、反转、SVG/PNG 导出、16 stop 预设保存。
- 0.20.2（历史）：发布前写入时序与实例释放。Flow/SVG 两条路径改为调用 `view.addElements({ validateBeforePublish })`，在 Excalidraw 异步文本解析后、`updateScene` 前复核目标 leaf/view/path/只读；目标在转换期间关闭、换文件或变为只读时拒绝发布且不写入。`getAPI(view)` 的独立 Automate 实例在成功、转换失败、发布拒绝后都在 `finally` 中 `destroy()`，旧版共享实例不释放。新增“发布前失效拒绝”和“转换失败也释放”2 例，全量 **532 例 / 48 文件**；`main.js` 503,514 B / `BFED8D09…`，`styles.css` 61,464 B / `6936FF8C…`，manifest 466 B / `CA35990E…`。已部署 `E:\test`；宿主验 `view.addElements` 存在、回调内把 viewMode 置 true 后场景仍 452 且 Notice 正确、连续两次发送 `created:2/destroyed:2`。
- 0.20.1（历史）：发布前四项修复。P1 并发发送：两条插入路径不再共用一个全局 `ExcalidrawAutomate`，优先用 `getAPI(view)` 为每个目标画布建独立实例，同一画布用队列串行，写入前复核仍保留；旧版无 `getAPI` 时退回全局实例并串行所有画布。P2 身份核验：迁移/停用前先读旧 `manifest.json`，只有本项目旧版才带入设置并停用，同 id 上游 Pele Editor 不会被误伤。P2 导出旧图：普通 PNG/SVG/复制 PNG/PDF 不再优先用页面上可能是上一稿的预览 SVG，统一按当前草稿离屏渲染；失败给明确提示。P3 皮肤作用域：离屏快照复制当前弹窗的 `pele-skin-*` 类，「仅弹窗」皮肤也能保留。新增 `excalidrawBridge` 3 例、`migration` 重写、`exportSnapshot` 2 例，全量 **530 例 / 48 文件**；`main.js` 502,696 B / `BEA87539…`，`styles.css` 61,464 B / `6936FF8C…`，manifest 466 B / `2E0B52B7…`。已部署 `E:\test`，宿主验当前草稿导出、ink 仅弹窗皮肤、上游 manifest 不停用，并确认 `getAPI` 每次返回独立实例；P1 双画布 UI 并发未复现，由单测覆盖。
- 0.20.0（历史）：身份迁移与 Excalidraw 桥接。插件 id / 显示名改为 `pele-visual-workbench` / 「Pele 可视化工作台」，旧版设置带入并停用旧 id（0.20.1 起先核验旧 manifest 身份）；五类编辑器统一导出菜单，新增 Mermaid 原生与 SVG 两条 Excalidraw 插入路径，多画布先选目标，只写已打开且可编辑的画布。新增 `excalidrawTargets` 6 例、`migration` 5 例（全量 **522 例 / 46 文件**）；`main.js` 499,393 B / `7621563F…`，`styles.css` 61,464 B / `6936FF8C…`，manifest 466 B / `D62D7CD3…`。已部署 `E:\test` 并完成迁移、目标选择、关闭竞态、零画布、Extras 缺失与撤销/重开验收。
- 0.19.6（历史）：甘特多标签编辑。标签单元格改为行内复选面板，`done/active/crit/milestone/vert` 可组合，模型保序去重，保存只改目标行；面板打开时两段 Esc（先关面板、再关表单），点外部只关面板。新增 `ganttTags` 5 例（全量 **511 例 / 44 文件**）；`main.js` 482,468 B / `FDD06E36…`，`styles.css` 60,323 B / `28C11FD9…`，manifest 403 B / `BC326875…`。已部署 `E:\test` 并在宿主验 `_probe-gantt-tags.md`：第一行加 milestone 后保存为 `完成关键 :done, crit, milestone, t1, 2026-11-01, 2d`，第二行未动，重开回显 `done +2` / `active +1`。
- 0.19.5（历史）：timeline 纯时期保真。事件列留空时生成 `2023` 而不是 `2023 : 事件`，只填“补充”没有事件时仍保留“事件”占位；不新增类型列，只改 timeline 生成。`formSpec` 新增 2 例（全量 **506 例 / 43 文件**）；`main.js` 478,449 B / `BFE40BCB…`，`styles.css` 59,545 B / `A921DC87…`，manifest 403 B。已部署 `E:\test` 并在宿主验 `_probe-timeline-period.md`：改标题保存后 2023/2025 仍是裸行，预览文本 `阶段验收 0.19.5 早期 2023 2024 立项 后期 2025`。
- 0.19.4（历史）：程序化滚动不再当成用户滚动。textarea 的 `scroll` 事件只重绘，不再更新时间戳；只有 `wheel` / `touchstart` / `pointerdown` / `keydown` 才标记用户意图。选中 D→E 后立即把 modal 600→500 并 resize，等 340ms 仍自动避让（scrollTop 190、band 704–759、完全可见）；手动滚轮后缩到 450，scrollTop 保持 80 不被抢回。新增 `scrollIntent` 1 例、`drawerFocusLine` 1 例（全量 **504 例 / 43 文件**）；`main.js` 477,964 B / `BF868397…`，`styles.css` 59,545 B / `A921DC87…`，manifest 403 B。已部署 `E:\test` 并校验哈希。
- 0.19.3（历史）：源码定位条自动纵向避让。窗口/抽屉宽度变化后 160ms 防抖重测，只在条越界时做最小 `scrollTop` 调整；距上次用户滚动不足 200ms 或正在拖抽屉高度时不抢；定位范围高于 textarea 可视高度时固定到范围起始，避免上下越界来回拉扯。新增 `focusLineScroll` 7 例（全量 **502 例 / 42 文件**）；`main.js` 477,249 B / `2F205719…`，`styles.css` 59,545 B / `A921DC87…`，manifest 403 B。已部署 `E:\test`；宿主验 600px 缩窄后 scrollTop 112→132.5、band 完整可见，超高范围 band 176 > viewport 84 时 contentTop=scrollTop=43、band 锚定 textarea 顶部。
- 0.19.2（历史）：源码条软换行修复与视觉打磨。
- 0.19.1（历史）：三项 UI 修复。窄窗属性栏在同一断点 resize 或属性栏已开时切换节点/多选会重新避让，600px 下选中节点不再被面板压住；mindmap 把分支拖到目标下沿时，落点线改画在整棵子树最后可见行下沿并缩进到最终层级；flowchart 源码抽屉增加只读 `.pg-code-focus-line`，未聚焦时也能看到当前选区对应行。新增 `mindmapMoveRelative` 2 例 + `drawerFocusLine` 2 例（全量 **493 例 / 41 文件**）；`main.js` 470,836 B / `78CE64F0…`，`styles.css` 59,234 B / `2A78914E…`，manifest 402 B。已部署 `E:\test`，宿主验窄窗 600/500/450、mindmap 落点线与撤销、flowchart 第 5 行源码条。
- 0.19.0（历史）：timeline 方向与保真兜底。表单顶部新增方向（自动 / LR / TD）：显式值写回首行 `timeline LR` / `timeline TD`，自动保留源码原来的 `timeline`，不额外写方向；只有 LR/TD 能进表单，`sideways` 等未知方向退回源码。含 `accTitle`/`accDescr` 或内部 `%%` 注释的 timeline 也退回源码，避免改写时丢注释；kanban 的 `accTitle/accDescr` 同样不再被当成卡片。新增 formSpec 3 例 + editCapability 2 例（全量 489 例 / 40 文件，净增 4）；`main.js` 466,967 B / `C0ED8882…`，`styles.css` 58,493 B / `8D207293…`，manifest 402 B；已部署 `E:\test`。宿主验 `_probe-timeline-019.md`：TD 预览纵向、标题修改后首行仍 TD；LR 往返；自动回空；无修改保存 SHA256 不变；acc/内部注释/kanban acc 均回退源码。
- 0.18.4（历史）：mindmap Alt+↑/↓ 同级移动。焦点在节点输入框时，只有单独 Alt+↑/↓ 触发同级换位；普通方向键仍移动文本光标，Ctrl/Meta/Shift 组合与按住 repeat 不触发；移动后标脏、压入撤销并保持焦点。新增 `mindmapShortcuts` 5 例（全量 485 例 / 40 文件）；`main.js` 465,534 B / `7726B0DC…`，`styles.css` 58,493 B / `8D207293…`，manifest 402 B；已部署 `E:\test`，用合成事件覆盖普通方向键/Shift/repeat/根/撤销，并用真实 `SendKeys` 点验 Alt+Down/Up。
- 0.18.3（历史）：mindmap 多行粘贴。多行文本粘贴为所选节点的子分支，按缩进建层级（tab=4），空行忽略，Markdown 列表前缀与 `1.`/`1)` 去掉，`%%` 注释跟随下一节点，`::icon`/`:::class` 附着前一个节点，`前缀[标签]` 等形状前缀只在“前缀不含空白”时解析；单行粘贴仍走原生输入。新增 `mindmapPaste` 8 例（全量 480 例 / 39 文件）；`main.js` 464,567 B / `F0E4DB94…`，`styles.css` 58,493 B / `8D207293…`，manifest 402 B，已部署 `E:\test` 并完成宿主粘贴/保存验收。
- 0.18.2（历史）：mindmap 复制分支预览高亮修复。复制分支保留 Mermaid prefix 后，原节点与副本可能同标签、同 `data-id`；旧实现按标签找第一个元素，选中副本里的“构建工具”会高亮到原分支。新增 `previewTarget()`（data-id + 同名出现序号，根用 `.pele-root`），宿主已复现旧错位并复验修复。新增 `mindmapPreviewSelection` 2 例（全量 472 例 / 38 文件）；`main.js` 459,989 B / `AA504894…`，`styles.css` 58,388 B / `DB9F8D8E…`，manifest 402 B，已部署 `E:\test` 并完成宿主副本/原节点双向高亮验收。
- 0.18.1（历史）：mindmap 复制分支。选中非根分支后插入一份全部换新 id 的副本，复制根标签追加当前语言的“副本”（英文 copy），复制根前的分区注释不复制，子节点注释与 `::icon` directives 保留；Mermaid prefix 保留，源码写成 `前端(前端 副本)`，同图可能出现重复 data-id。新增 `mindmapDuplicate` 6 例（全量 470 例 / 37 文件）；`main.js` 459,188 B / `9E0AC148…`，`styles.css` 58,388 B / `DB9F8D8E…`，manifest 402 B，已部署 `E:\test` 并完成宿主选中/复制/保存验收。
- 0.18.0（历史）：mindmap 折叠全部/展开全部与同级上移/下移按钮。折叠只改视图状态、不改源码，折叠全部保留顶层分支，选中被折叠时回退到第一个折叠祖先；同级移动只允许同父级换位，根/首/尾原生 disabled；未加 Alt+↑/↓。新增 `mindmapSiblings` 8 例（全量 464 例 / 36 文件）；`main.js` 457,419 B / `C16E4B77…`，`styles.css` 58,388 B / `DB9F8D8E…`，manifest 402 B，已部署 `E:\test` 并完成宿主折叠/展开/嵌套选中/移动/撤销验收。

- 0.17.2（历史）：xychart 配置保真与预设大小写统一。改 `plotColorPalette` / `showTitle` 等配置值时保留行尾注释；8 色值与预设一致即识别为预设、大小写不敏感，4/9 色仍回显 custom；README 结构化编辑范围与路线图同步，manifest 描述补四象限与 XY 图表单。新增 `xychartConfig` 2 例（全量 456 例 / 35 文件）；`main.js` 454,250 B / `456B1E1A…`，`styles.css` 58,373 B / `DCF70518…`，manifest 402 B，已部署 `E:\test` 并完成宿主注释保留/大写预设验收。

- 0.17.1（历史）：xychart 配色与显示设置。表单底部新增配色方案（经典/冷色/暖色/柔和/跟随主题/自定义）与标题、图例、数值标签三态；只写 `config.themeVariables.xyChart.plotColorPalette` 和 `config.xyChart.showTitle/showLegend/showDataLabel`，保留 `width/height` 等同区配置；内联 config 整块保留并禁用字段；预设识别与 custom no-op 契约由 0.17.2 补齐。新增 `src/xychartConfig.ts`、`src/yamlBlock.ts`、`src/palettePresets.ts` 与 22 例测试（全量 454 例 / 35 文件）；`main.js` 453,312 B / `4221A662…`，`styles.css` 58,373 B / `DCF70518…`，已部署 `E:\test` 并完成宿主三块验收。

- 0.17.0（历史）：xychart 结构表单。标题、X 轴分类/数值范围、Y 轴标题/范围、系列类型/名称/数值、增删排序；只改对应源码行，未改保存逐字节相同；frontmatter/beta/horizontal/accTitle/注释保留；点标签/未知指令整图退源码；分类数与数值数不一致只标黄。新增 `src/xychartModel.ts`、`XYCHART_SPEC` 与 17 例测试（全量 432 例 / 34 文件）；`main.js` 440,598 B / `43B72B89…`，`styles.css` 58,373 B / `DCF70518…`，已部署 `E:\test` 并完成宿主验收。

- 0.16.1（历史）：Phase 6-1 拖拽禁止态。连线拖回源节点显示红色四向环（1dppx 2px / 2dppx 1.5px）、`cursor: not-allowed`，松手后清空；只禁止 self-loop，重复 A→B 合法。新增 `src/editor/connectTarget.ts` 与 3 例单测，`uiTokens` 12→13；全量 415 例 / 33 文件。`main.js` 413,951 B / `44FCE5CE…`，`styles.css` 58,162 B / `A4D76E0C…`，已部署 `E:\test` 并在 dpr=2 宿主验证红环 1.5px、合法目标与取消清空。

- 0.16.0（历史）：Phase 4/5 微交互与响应式。色块 hover `scale(1.12)` + 双层阴影、active `1.06`；窄窗 Toast 560/360 两档；自定义菜单 `pg-menu-in` 0.12s；2dppx 选中环 1.5px；保存按钮 `withSaving` spinner 0.65s；输入框 hover 边框与 inspector 平滑滚动。`uiTokens` 7→12 例，全量 411 例 / 32 文件；`main.js` 412,860 B / `49A47C8F…`，`styles.css` 57,311 B / `258CB7DF…`，已部署 `E:\test` 并完成宿主 computed 验收。

- 0.15.2（历史）：Phase 3 保存成功 Toast。独立 `src/toast.ts` + body 级 `.pg-toast-host`，五类编辑器接入；浅色/深色宿主截图 `_probe/toast-save.png`、`toast-save-dark.png`；`toast` 3 例 + `uiTokens` 1 例，全量 406 例 / 32 文件；`main.js` 412,411 B / `6D4F6919…`，`styles.css` 51,722 B / `FA963487…`，已部署 `E:\test`。

- 0.15.1（历史）：Phase 2a 视觉一致性。按钮统一 hover `--pg-gray-100` / active `--pg-gray-200`、主按钮只调 `brightness(0.96/0.9)`、原生 `disabled` 统一 `opacity: 0.45` 与 `not-allowed`；四类弹窗的输入框/下拉/按钮/取色器/属性卡片与弹窗外入口浮层统一 `6px`，药丸/圆点/分段单元格保留例外。`tests/uiTokens` 增 2 例（统一圆角扫描、三态与排除色块），全量 402 例 / 31 文件；`main.js` 410,022 B / `3DC9229C…`，`styles.css` 49,781 B / `0D2C2910…`，已部署 `E:\test` 并完成浅/深色宿主三态与 6px 验收。

- 0.15.0（历史）：Figma-inspired UI 基础层。新增 `--pg-*` 语义色/中性灰阶 token（浅色/深色），编辑器状态条与安全提示改走 token；选中态改为精确蓝色外环（SVG 用四向 `drop-shadow`，不用不可靠的 `outline`）；右侧属性面板按 `.pg-inspector-section` 卡片分组；补基础 `:focus-visible` 与窄窗阴影。400 例 / 31 文件；`main.js` 410,022 B / `3DC9229C…`，已部署 `E:\test` 并完成浅色/深色、卡片五态宿主验收。设计记录见 [docs/DESIGN.md](docs/DESIGN.md)。

- 0.14.4（历史）：四象限精度与提示补丁。`coordinate(raw, original)` 保留未改坐标原串，只改一轴另一轴不动，改动坐标按输入精度输出并 clamp 0–1；只填 `stroke-color` 时行级提示补 `stroke-width`；表单导出按钮/菜单说明包含未保存修改；空白 `quadrantChart` 入口完成新建/保存/重开/PNG 导出；CRLF 在序列化层往返，宿主入口已统一 LF。391 例 / 30 文件；`main.js` 409,496 B / `E306A435…`，已部署 `E:\test` 并完成宿主精度、提示、空白入口验收。

- 0.14.3（历史）：quadrantChart 端到端样板。表单字段改成任务语言（标题、轴两端、四象限、点名称/位置/大小/颜色/描边），只编辑直接点属性 `radius|color|stroke-color|stroke-width`；`classDef`、`:::`、未知样式键退源码。未修改重开保存 SHA256 不变；frontmatter/config/注释/未改点保留；表单“导出”新增 PNG/SVG/PDF。389 例 / 30 文件；`main.js` 408,448 B / `A509F54D…`，已部署 `E:\test` 并完成宿主表单、回退与导出验收。

- 0.14.2（历史）：通用表单安全回退。`src/editCapability.ts` 识别 timeline `TD`、kanban `@{}` / `:::`、quadrantChart `:::` / `classDef` / 每点 `radius|color|stroke-*`，命中即从表单退回源码面板，`safety=partial` 并提示原因，避免保存时丢掉高级语法。371 例 / 28 文件；`main.js` 391,177 B / `5703A200…`，已部署 `E:\test` 并在宿主点验普通表单仍打开、三块高级语法退回源码。新增 `docs/STABILITY.md` 与 `docs/CAPABILITY-MATRIX.md`。

- 0.14.1（历史）：修 Ctrl+S 丢最后输入——`FlowEditorModal.save()` 先 `commitFocusedField()` 把弹窗内输入框 blur，再取 store；接回被硬编码为 false 的 `settings.realtime`，`DataEditorModal` 用 revision + 串行 flush 链保证较早写回不覆盖较新草稿、关窗前追完最后一笔。宿主点验 Ctrl+S 即时落盘、realtime 自动写回与快速关闭、设置页 9 项、PNG 导出。
- 0.14.0（历史）：宿主稳定性验收——阅读视图 / Live Preview / 源码模式入口逐块命中；修分屏入口 bug（`entry.ts` 把 `EditorView` 传给 `openAtEditorLine()`，用 `containerEl.contains(view.dom)` 找到铅笔所在 leaf，不再取 active pane）；宿主验证分屏写回正确笔记、Esc 三层、草稿保存/放弃。
- 0.13.8（历史）：Pie 配色保真补丁——读、写、清理只认 `config` / `themeVariables` / `pieN` 的直接子键；内联 flow map、嵌套同名键与其他配置原样保留，下拉按实际草稿回显“自定义（保留现有）”，选预设是 no-op 且不标脏；块状手写配色切经典/主题时保留 `pieOuterStrokeWidth` 等。368 例 / 28 文件，`main.js` 386,793 B / `0FA390F7…`，已部署 `E:\test` 并点验内联、块状、嵌套三块样例。仍不做逐扇区颜色。

- 0.13.7（历史）：Pie 表单新增“配色方案”下拉（跟随主题 / 经典 / 冷色 / 暖色 / 柔和）。只写 `config.themeVariables.pie1–pie8`，8 个色槽循环，第 9 个扇区回到第 1 色；保留 title/tags/config 其他键，切回主题只删 pie 色槽。宿主已点验 frontmatter 保留、9 个 slice 颜色与第 9 个复用第 1 个；362 例 / 28 文件，`main.js` 383,828 B / `76676712…`，已部署 `E:\test`。仍不做逐扇区颜色。
- 0.13.6（历史）：右侧面板五态 DOM 回归（无选择/单选/多选/连线/子图及外观区位置）、Pie 能力探针（扇区 data-id 是标签文本；源码 `style`/`classDef`/`linkStyle` 都被 Pele 拒绝；不做颜色 UI）、timeline/kanban/quadrant 表单评估与保真修复。通用表单现在保留 frontmatter/`config`，kanban 接受 gallery 裸卡片、生成确定性 `cardN_M` id；三类仍不接图表外观。353 例 / 27 文件；`main.js` 374,807 B / `0FD18E57…`，已部署 `E:\test` 并点验三块表单写回。
- 0.13.5（历史）：五套皮肤 × light/dark 可读性验收，只修 ink 灰阶。Pele 在浅色主题给 pie 百分比固定白字、深色固定 `#111`；ink 原浅灰 `#999/#bbb` 白字只有 1.92/2.85，dark `#666` 对 `#111` 为 3.29。新 ink light series 最小 3.45、dark 最小 4.52；其它皮肤未改，也不把 WCAG AA 4.5 当全体门槛（默认 Obsidian light 的 pie 白字本身约 2.09）。新增 `skinSeries()` 仅供测试读取；`appearance` 5→6 例，总数 340/25。已构建、部署 `E:\test`，五套皮肤 light/dark 的 pie/timeline/gantt 已截图点验。
- 0.13.4（历史）：收紧 classDef 的“独立 fill”判定。`classDef foo fill:#f00;stroke:#333` 在 Pele 里会被拼成无效的 `fill:#f00stroke:#333`，不再被列为源码覆盖；尾随分号（`fill:#f00;`）无害，仍报告。`hasIndependentFill()` 按逗号拆声明、去尾随分号、拒绝内部空白/分号和括号不配对。已构建、部署 `E:\test`，5 节点宿主样例只列出 B/C，A 不出现。
- 0.13.3（历史）：修 0.13.2 复核的两个“源码覆盖”问题——只有定义里含 `fill:` 的 classDef 才报告，`classDef plain stroke:` / `fill-opacity:` 不再误报；`classDef foo,bar fill:#f00` 按逗号拆分，节点赋 `foo` 或 `bar` 都能命中。Pele 探针确认逗号分隔有效；`foo, bar`（逗号后空格）只识别第一个 token，不假装支持。已构建、部署 `E:\test` 并在 5 节点宿主样例点验 A/B 都列出、D/E 不列出。
- 0.13.2（历史）：面板内容优先——连线/子图只显示自身内容，没有对应外观控件时完全隐藏图表外观；节点面板继续“属性/结构操作在前，图表外观在后”，未选节点时外观仍在前。图表外观新增只读“源码覆盖”折叠区，只列当前范围 fill 可能被源码 `style` / `classDef` 覆盖的节点，`classDef` 不伪造最终颜色。已构建、部署 `E:\test` 并点验单选/全部/连线/子图。
- 0.13.1（历史）：右侧属性栏按“内容优先、外观辅助”排序——单选/多选节点时先显示节点属性与结构操作，再显示图表外观；未选节点时图表外观仍在前，方便“全部节点”批量应用。已构建、部署 `E:\test` 并在宿主点验未选/单选/多选三种标题顺序；连线与子图分支由 0.13.2 处理。
- 0.13.0（历史）：flowchart 图表外观——受管理注释块、节点填充、按多选顺序的 OKLCH 离散色序列、内置/自定义颜色与色序列预设、手改样式行冲突锁定、“改用源码编辑”拿原始文本。宿主已点验写入/重开、A+B 色序列、源码显式 `style` 优先、冲突/重置/源码出口、预设落盘。只覆盖 flowchart 节点 fill；不做 Pie/其他图表外观、甘特分组色、笔记内右键改样式。
- 0.12.9：修 0.12.8 复核的两个 P2——`exportPdf` 固定 2×（不再接受外部倍率，补回归测试）；外观状态切回 `obsidian` 或插件 unload 时统一清理 body 类、已打开弹窗类与注入的 style 节点。宿主已验 unload 清理；设置页切皮肤即时清理由单测覆盖。
- 0.12.8：外观独立层——5 套 CSS 变量皮肤（整窗 / 仅弹窗）、PNG/SVG/复制 PNG 的 1/2/3/4× 与皮肤/白底/透明背景。皮肤不写 Mermaid 源码；宿主已验证源码 `style`/`classDef` 优先、`paper` 在 app/editor/dark 下的计算值与导出背景。
- 0.12.7：带 frontmatter / `config` / `themeCSS` 的甘特与饼图现在能进表单；`detectKind` / `parseGantt` / `parsePie` 跳过并原样保留头部，保存只改任务行。宿主已点验表单打开、头部提示与写回保留。
- 0.12.6：甘特日期格式改成带说明的自定义下拉，选中 `HH:mm` 时坐标轴格式输入框立即显示自动补的 `%H:%M`，提示与表格占位符同步切换；新增 `ganttFormats` 纯逻辑测试。
- 0.12.5：删除重复的「编辑光标所在 Mermaid 图」功能区入口；模板弹窗可拖拽并记住尺寸；甘特解析按 Pele 的 1/2/3 段规则重写，支持前缀标签、无 id 两段、`HH:mm` + `axisFormat`、头部指令保留，并增加时刻表/固定间隔生成。
- 0.12.4：Esc 增加“输入焦点”层——输入框内第一次 Esc 只退出焦点，之后才按浮层 → 选择 → 编辑器消费，最后一次仍到脏关闭守卫；属性面板文字框的 blur 提交保持原行为。
- 0.12.3：建边后自动选中新连线；按 Pele 的“后写 `linkStyle` 整体替换”规则计算源样式并补渲染回归；取色器色块显示实际颜色，非 Hex 时标“源码颜色”；Esc 改为覆盖 `Modal.onEscapeKey`，按浮层 → 选择 → 编辑器的顺序消费；属性面板统一用小样按钮和“当前连线”预览。
- 0.12.2：左侧功能区拆成“编辑光标图”和“插入模板”两个入口；拖线快速预设改成真实线段小样；属性面板补齐叉端/圆端、方向和单条连线颜色，并保证 `linkStyle` 在删除/重排后的映射与源样式保真。
- 0.12.1：修 0.12.0 banner 原因文案重复；宿主探针单列 Electron 安装版本。
- 0.12.0：结构编辑安全边界（partial + 源码出口）、统一保存/关闭契约、Pele 契约测试与宿主探针、桌面限定。
- 下一步（0.19.x 候选）：mindmap 方向键导航（先定义焦点/光标/选中职责）；timeline 纯时期已由 0.19.5 补、甘特多标签已由 0.19.6 补，接着按实际字段缺口补 timeline/kanban/gantt 其它字段；真实触控（无设备）、设置页下拉鼠标点击、分屏 + 实时快速切色、Esc 偶发吞键、大笔记虚拟滚动继续保留。xychart 的 palette/显示设置已落地，radar 与逐系列色仍不做；不做甘特分组色、不做笔记内右键改样式、Pie 逐扇区颜色移出近期路线。

## 0.33.0 · Wardley 核心版：语义画布与源码保真（2026-12-06）

### 目标

阶段四首版只做 Wardley 核心语义：阶段、锚点、组件、基础连线、演进趋势与 note。沿用 Journey 0.32.1 的“画布 + Pele 预览 + 默认收起字段抽屉 + 弹窗缩放”工作区，不改 Pele SVG 几何，不做自有布局引擎。

### 模型与保真

- 坐标源码顺序是 `[visibility, evolution]`，内部按 0–100 编辑；`<=1` 视为比例，`1.0` 写回 100%、拖到 1% 写 `0.01`、`1.04` 写 `1.04`，不生造裸整数 `1`，也不把 1.04 舍入成 1.0。只改一轴时，另一轴原 token（小数/百分数写法）原样保留。
- `link` 解析先查 id、再按 label；`evolve` 只认 id。`->`/`-->` 没有方向，`+>`/`+<`/`+<>` 才写流向；线型与流向同时存在时写成 `+> -.->` 这类组合，Pele 1.13.0 可解析。
- 箭头标签改值保留 `+'label'>` 形式，不再退化成行尾 `; label`；节点改名同步 anchor/component 声明、link 两端与 evolve 目标，并作为单个撤销步。
- title/accTitle/accDescr 支持缩进头部；未编辑保存逐字节不变，只改字段只改对应行；frontmatter、`%%` 注释、CRLF 与最终换行保留。
- pipeline / annotations / forces / 未知指令首版不支持，带物理行号和原文退回源码，不静默丢弃。

### 画布与抽屉

- 阶段带按 evolution 从左到右，纵轴为 visibility；锚点/组件可拖动，方向键 1、Shift 5 微调，Delete 删除，Enter 打开字段；拖动一次一个撤销步，Esc/pointercancel/失焦/拖动中 Ctrl/Cmd+Z 恢复。
- 连线、演进趋势与 note 在默认收起的“字段与图”抽屉里编辑；展开后节点名称、坐标、strategy/inertia、连线端点/线型/流向/标签、evolve 与 note 都可精确输入；开合不脏、不写源码、不进历史。
- 宽窗两列，展开抽屉后画布高度收缩但 plot 不再溢出；窄窗单列，画布、预览、抽屉按行排布，抽屉内部滚动；弹窗复用 `.pg-resizer` 和比例设置。

### 构建与宿主

- `npx tsc --noEmit -skipLibCheck` 干净；`npm test -- --reporter=dot` **753 例 / 68 文件全过**（`wardleyModel` 24、`wardleyCanvas` 5、`wardleyModal` 6、`editCapability` 22）。
- `main.js` **776,033 B** / `DAAF0EE6410DD42D9DACA02A08DFB4B843E21DFFE9BD530AC60D311A22E31C78`；`styles.css` **95,381 B** / `6656AFF6658AFE3F47D6B15A8D010F63C3E4609F20487BC1585F5BA5EAC00B11`；`manifest.json` **465 B** / `24BF8FA79BAC80E952313031EFB940BB3E080695C50524C13A9677F610EFD5BF`。E:/test 三哈希一致，宿主 0.33.0。
- 宿主 1500×950：收起 canvas 629×610、plot 560×439、preview 434×610；展开 canvas 629×409、viewport 603×294、plot 560×238、drawer 629×183、form 内部滚动 2437。
- 宿主 780×900：收起 canvas 673×435、viewport 673×392、plot 603×348、preview 699×198；展开 canvas 661×324、viewport 661×280、plot 603×236、drawer 687×280、form 239（内部滚动 2437）。
- 宿主实测：拖动节点 59.9/80.2、撤销/重做；箭头标签 `主流程 2` 保存为 `+'主流程 2'>`；note 改 `标准电源 2`；1.04% 不被舍入；改名同步 link/evolve；保存只改目标行；pipeline 块带 `第4行` 回退源码。截图 `D:/AIH/OAI/_probe/wardley-033-narrow-final.png`、`wardley-033-wide-collapsed.png`、`wardley-033-wide-open.png`。

### 边界

首版不覆盖 pipeline / annotations / forces / accelerator / deaccelerator，带行号退回源码；连线只能在抽屉编辑，画布不创建新连线；label 偏移与 size 只读；阶段边界必须在字段精确输入；真实触控、IME、大笔记虚拟滚动未覆盖。

## 0.32.1（历史） · Journey 画布评分对齐、滚动保持与弹窗缩放（2026-12-06）

### 目标

0.32.0 的画布能改数据，但视觉与操作仍有明显缺陷：卡片没有贴住 5/4/3/2/1 评分线，纵向空档偏大；横向滚到最右后拖动任意卡片会把 `scrollLeft` 重置；左右没有浏览控件；弹窗是锁死尺寸。0.32.1 只修这些交互与布局，不改源码模型、保存契约或安全回退。

### 画布

- `.pg-journey-lane-plot` 固定 `clamp(216px,23vh,232px)`，卡片 110×52；5 档等距，卡片垂直中心严格落在对应评分线。
- 拖动 ghost 的垂直中心吸附目标评分线，ghost 右上评分徽标同步；目标 lane 画一条从 5 到 1 的虚线插入线。
- 拖动、撤销、重做后恢复并保持横向 `scrollLeft`；`render()` 重建后立即写回，再在 rAF 写回一次。
- 画布左右各有一枚 `‹`/`›` 平移按钮，按 `max(160, clientWidth*0.8)` 滚动；拖动靠近左右 36px 边缘时每帧自动滚 18px。

### 弹窗

- `JourneyModal` 右下角 `.pg-resizer` 可拖拽，最小 620×420，最大 `innerWidth-48`/`innerHeight-48`；松手把宽高比例写回 `modalWidthRatio`/`modalHeightRatio`，与 BuilderModal 共用设置。
- 窄窗（<900）宽度 `min(1080px,94vw)`、高度 `min(860px,100vh-36px)`，不再使用记住的比例，避免画布被压扁。
- 宽窗高度下限 800px；`is-form-open` 抽屉行 `minmax(150px,26%)`，保证画布内 5 档完整可见，表单在 120px 高度内自行滚动。

### 验证

- `npx tsc --noEmit -skipLibCheck` 干净；`npm test -- --reporter=dot` **716 例 / 65 文件全过**（`journeyCanvas` 7、`journeyModal` 11）。
- `main.js` **676,629 B** / `187A9EDD2956FFE947D6DAC23224B85C57B2ED76FF61420EC6D80780C62AE682`；`styles.css` **89,328 B** / `0474DD5A10F2ADC48F4C20B895FAC2DB554459C1D539C28BA944061E9D5DBDAC`；`manifest.json` **465 B** / `0BEF34EDBFE517B0A325E45D87C5D1B6524211EFDC0578E0F361456D5E579BBF`；package/manifest 0.32.1；E:/test 三哈希一致。
- 宿主 780×900：modal 733×860，画布 425，scroll 382（scrollHeight=clientHeight=368），卡片 top 302/356/410/464/518 对应 5/4/3/2/1；`scrollLeft=347` 拖动 `看手机` 1→3 后仍 347，撤销仍 347。
- 缩放：733×860 → 620×730，settings 写 `modalWidthRatio 0.79487`、`modalHeightRatio 0.81111`；宽 1500×950 重开 1192×800，canvas 383、scroll 339（325=325）、drawer 161、preview 617。
- 截图：`D:/AIH/OAI/_probe/journey-0321-narrow-final.png`、`journey-0321-wide-open.png`。

### 边界

不改变任务块重排、注释归属、撤销粒度与安全回退；不做分段整体拖动、实时写回、语法扩展或 Wardley。弹窗比例仍只写设置，不写入笔记。真实触控、IME、大笔记虚拟滚动未覆盖。
## 0.32.0（历史） · User journey 语义画布与源码重排（2026-12-06）

- **目标**：0.31.0 的 journey 仍只是表单 + 预览。0.32.0 先补“任务顺序/分段归属能正确写回源码”，再给同一份草稿加分段画布，沿用 Quadrant 的“画布 + Pele 预览 + 可收起字段抽屉”工作区；不扩展语法。
- **画布**：分段从左到右，未分段 lane 永远在最前；每个 lane 是 1–5 评分轴（5 上 1 下），任务卡片按评分定位，趋势线按全局任务顺序连接；空分段保留 lane。窄窗画布内部横向滚动，拖到左右 32px 边缘自动滚动。
- **拖动**：3px 阈值后才进入拖动；纵向吸附 1–5，横向插入线提示落点；支持同段排序、跨段移动、移入空分段、移到首个 section 之前成为未分段。松手才一次提交，`replaceDraft(startDraft)` + `markChanged({history:true,rebuild:true,focusTask})`，一次拖动一个撤销步；Esc/pointercancel/失焦/拖动中 Ctrl/Cmd+Z 恢复拖动前快照，焦点回卡片。
- **键盘**：↑/↓ 评分 ±1；←/→ 在当前分段内移动焦点；Alt+←/→ 同段或跨段边界移动；Alt+↑/↓ 移到上/下一分段相同序位；Delete 删除；Enter 打开字段抽屉并聚焦任务名；Home/End 当前分段首尾。
- **字段抽屉**：默认收起，按钮“编辑字段/收起字段”，带 `aria-expanded`/`aria-controls`；字段含标题、无障碍标题/描述、分段名、任务名、1–5 评分、参与者。开合只改布局，不重置草稿、不标脏、不写源码、不进历史；关闭后焦点回按钮。
- **源码重排**：`serializeJourney` 按任务块（行尾 `#` + 紧贴上方、无空行隔断的连续 `%%`）分配到目标分段槽位；同段/跨段移动只重建受影响分段的任务块，section header/frontmatter/header/其它分段逐字节保留；移动行只改缩进；删除分段只删 header，任务按原顺序并入前一段（首个分段删除则归未分段）；新增分段追加正文末尾并带任务；CRLF 与最终换行保留；未编辑保存仍逐字节不变。
- **稳定身份**：任务/分段带原始 `bodyIndex`/`blockStart` 与稳定 id，重复源码行、同名分段可分别移动/删除；模型验收以“保存后重新解析”为准，不只看草稿。
- **关键修复**：`effectiveSectionId` 原先把 `sectionId === null` 落入“删除分段回退”逻辑，导致显式移到未分段被写回前一段；现在先返回 null，再判断分段是否仍存在。另修新增分段任务缩进用错单位、插入线 2px 圆角、预览定时器在测试拆除后访问 `document`。
- **安全回退保持**：0/6/2.5/负数/非数字、名称含 `:`/`#`/`;`、额外冒号、未知指令、重复 header、未闭合 accDescr、混合行尾仍带 `第N行：原因` 退回源码，不 clamp。
- **自动化**：新增 `journeyLayout` 15 例、`journeyCanvas` 6 例、`journeyModal` 10 例；全量 **716 例 / 65 文件**，tsc 干净。
- **构建/部署**：`main.js` **669,726 B** / `7C6EF773D89189C5789E36116E7BA9A25C97E45594059CC60F72747F6A0CECE5`；`styles.css` **88,135 B** / `A03900C07B91E78A113E027E33745D457EC94135598747407688FABB6B2BAA3A`；`manifest.json` **465 B** / `3D582F7C741B49108B7D40B2109C956A267F244F895A244EFEB15A9D8A9DBAC8`。package/manifest 0.32.0；已部署 `E:/test` 三哈希一致，备份 `_backup/test-vault-0.31.0`。
- **宿主证据**：探针第 1 块拖动“起床”带注释进空分段后保存，注释与任务一起移动，其余行逐字节不变；删除空分段后任务并入前一段，撤销/重做恢复；修复后从“出门”拖到未分段，保存为未分段任务在首个 section 之前。键盘 ↑↓ 评分、Alt+→ 跨段、Enter 打开抽屉聚焦任务名、Delete 删除并撤销均通过；拖动中 Esc/Ctrl+Z 恢复且不改历史；抽屉开合不脏。0/6/2.5 三块仍打开源码并显示 `第3行：...`。窄 780×900：modal 733×792、canvas 699×323、scroll 673×224（scrollWidth 974）、preview 699×270；展开 drawer 687×260、form 219（内部滚动 910）。宽 1500×950：modal 1080×820、canvas 564×500、preview 437×637；展开 canvas 564×308、drawer 590×255、form 214（内部滚动 694），无横向溢出。截图 `_probe/journey-032-narrow.png`、`journey-032-wide-collapsed.png`、`journey-032-wide-open.png`。
- **边界**：不做分段整体拖动、实时写回、语法扩展；重复同名分段仍按 section id 区分，但 Pele 可能合并相邻同名带；空分段可保留/拖入；真实触控、IME、大笔记虚拟滚动未覆盖；阶段四 Wardley 未开始。

## 0.31.0 · User journey 首版（2026-12-06）

- **目标**：给 user journey 增加专属编辑器，不再用通用表单；只做 Pele 1.13.0 已验证的语法范围，不静默修值或 clamp。
- **模型**：`src/journeyModel.ts` 保留 frontmatter/leading、title、accTitle、单行与 `accDescr { ... }`、section（空/重复）、无分段任务、无参与者、中文/多参与者、行尾 `#` 注释、CRLF 与最终换行；未改节点复用原行，删除分段时任务转未分段。评分类型 `JourneyScore=1|2|3|4|5`。
- **安全回退**：`JourneyUnsupportedError(reason,line,text)`；0/6/2.5/负数/非数字、名称含 `:`/`#`/`;`、额外冒号、未知指令、重复 header、未闭合 accDescr、混合行尾都抛错，入口把 reason 写成 **`第N行：原因`**，打开源码面板而不进表单。
- **编辑器**：`src/journeyModal.ts` 左表单右预览；分段卡片含名称、删除、添加任务；任务行 name / score 1–5 / actors / 删除；未分段任务、添加分段/任务；`SnapshotHistory(60)` 撤销/重做；保存前 validate + `pele.render`，成功后 toast 并 `forceClose`，失败保持打开。
- **关键修复**：`JourneyModal` 原字段 `doc` 与 Obsidian `Modal.doc` 只读 getter 冲突，宿主报 `Cannot set property doc of #<ei> which has only a getter`，导致永远回退源码；字段改名 `journey`。`tests/stubs/obsidian.ts` 的 `Modal` 增加 `get doc(): Document`，测试与宿主一致。
- **布局**：窄窗（780×900）单列，表单内部滚动、预览固定底部 180–270px；宽窗（1500×950）1.15fr/1fr 两列，表单与预览各自滚动。两档都无横向溢出，footer 不被遮挡。
- **自动化**：`journeyModel` 25 例、`journeyModal` 6 例、`editCapability` 20 例（含 `第3行` 断言）；全量 **689 例 / 63 文件**，tsc 干净。
- **构建/部署**：`main.js` **638,999 B** / `B859C52425B5F4E4DDD1DC877AF2E4EC5F0A53136EFB24AFD6D49B0845EFA5B5`；`styles.css` **83,584 B** / `42C6CA639D454AA839C9E0BAEB27FB7A994D06EDC22B323B988B257F14AA31B3`；`manifest.json` **465 B** / `41D02CB9B88E944C8F700F0C8624BE42B4CBA58BD80B188DCFE5949FD2018609`。package/manifest 0.31.0；已部署 `E:\test` 三哈希一致，备份 `_backup/test-vault-0.30.2`。
- **宿主证据**：官方 `My working day` 5 行/2 分段，未改保存 SHA 不变；评分 5→4 只改目标行、撤销/重做生效；空分段加任务/删任务/撤销；无标题图 title 空；块 accDescr 改单行后 frontmatter、`%%` 注释与后续分段保留，恢复两行后 SHA 回到原文；0/6/2.5 三块都打开源码并显示 `第3行：...`。窄/宽截图 `_probe/journey-031-narrow.png`、`journey-031-narrow-tasks.png`、`journey-031-wide.png`。
- **边界**：只做 1–5 整数评分，不自动 clamp；不做参与者多选 UI、不做分段拖拽排序、不做 journey 专属外观控件；真实触控/IME/大笔记虚拟滚动未覆盖；阶段四 Wardley 尚未开始。

## 0.30.2 · Pie 滑块视觉重做（2026-12-06）

- **目标**：0.30.1 仍被用户判定“滑块样式没有修正”。宿主 `::-webkit-slider-thumb` 的 `getComputedStyle` 宽度仍是整条轨道、颜色透明，截图仍是原生白 thumb；不再依赖原生 range 伪元素。
- **实现**：`src/dataEditors.ts` 在每行滑块 wrapper 内先建 `.pg-pie-slider-thumb`，原生 input 变成 `opacity:0` 的透明覆盖层，继续承担 pointer、键盘、Home/End、`input`/`change` 与可访问性；`styles.css` 用 wrapper `::before` 画全轨道、`::after` 画进度、thumb 用绝对定位 `left:calc((100% - 14px) * ratio)`。thumb 14×14、2px 白边、info 底；wrapper `:has(.pg-pie-slider:focus-visible)` 画焦点环。
- **行为不变**：`input` 只更新草稿/预览/占比，`change` 才提交历史并 260ms 防抖写最终值；一次滑动一个撤销步；`src/pieModel.ts` 的行保真、稳定行身份、注释/引号内冒号解析、标题空白保留全部沿用 0.30.1。
- **自动化**：`tests/pieEditor.test.ts` 新增 1 例，断言每行有自定义 thumb、初始 ratio 0.5、改值后 0.25；全量 **657 例 / 61 文件**，tsc 干净。
- **构建/部署**：`main.js` **601,518 B** / `DCE1B7AE18113AE17AC4ED22E1287E86F7049326E2E152794F2335B6428B732A`；`styles.css` **81,850 B** / `FD972262CE28316DFD5EFFF81D8E8B25105117DE2FBFD36D94FA8B5EC7DF49A4`；`manifest.json` **465 B** / `4AF49997D9EF933C46BA0DDFCB264E82BEFE6A59A1AA1C6BDC0AC9BCFB3B4FFB`。manifest/package 0.30.2，已部署 `E:\test` 三哈希一致，备份 `_backup/test-vault-0.30.1`，宿主 0.30.2 enabled。
- **宿主证据**：探针 `_probe-slider-fix.md`（386/85/15）。1500×950/DPR2 下 3 个自定义 thumb，14×14、蓝底白边；三行 thumb 圆心与进度终点逐像素一致（1025.953125/1025.95275、950.6796875/950.67975、698.9375/698.93755）。CDP 真实鼠标把 85 拖到 300.6，数字框同步、thumb 与进度仍对齐；撤销/重做生效；保存只改 `"Mahimahi": 85` 为 `"Mahimahi": 300.6`，其余逐字节不变。截图 `D:/AIH/OAI/_probe/pie-0302-custom-slider-final.png`。
- **边界**：仍是表格内滑块的视觉层，不新增扇区直接拖动；不改 Pele SVG、源码模型或保存/撤销契约；真实触控、IME、虚拟滚动未覆盖；阶段三 User journey 尚未开始。

## 0.30.1（历史）· Pie 保真、滑块进度与实时提交修复（2026-12-06）

- **目标**：按用户复审修 0.30.0 的五个问题：撤销丢原始行/附属注释、注释与引号内冒号被误解析、标题空白与零数据行内标题不能逐字节往返、滑块轨道与 thumb 视觉脱节、实时模式按住滑块提前写中间值。保留 0.30.0 的表格、排序、占比、合并提示与安全回退。
- **稳定行身份**：`src/dataEditors.ts` 为每个 Pie 行分配稳定 id（`pieRowPool` + `WeakMap`），历史快照存 `{id,label,value}`；撤销/重做按 id 复用原 row 对象，`slotsByRow` 绑定不丢，恢复原始行、附属注释、缩进与格式。
- **解析与局部改写**：`findLabelColon` 逐字符扫描引号/反斜杠，只认引号外冒号；`parsePie` 先认整行 `%%` 注释，带冒号的注释不再当数据行；`PieSlot` 增 `valueEnd`，`patchSlotRow` 只替换数值 token，`"A": 1 %% note` 保留行尾注释，`"A:B": 1` 标签按 `A:B` 处理。
- **标题保真**：`renderHeader` 保留行内 `title` 前缀空白；`renderTitleLine` 保留独立 title 行的缩进、词后空格与行尾空格；零槽位且没有行内 title 时才补 title 行，`pie showData title Test` 不再多写一行。
- **滑块视觉**：CSS 改为 `.pg-pie-slider-wrap` 的轨道 + 进度条伪元素，滑块 input 绝对定位覆盖；JS 按当前值写 `--pg-pie-ratio`，进度条从 thumb 半径处开始，终点对齐 thumb 圆心。宿主几何：wrap 428.28px、值 20/max 120、ratio 0.1667、进度条 69.04px，thumb 圆心 964.77px；截图 `D:/AIH/OAI/_probe/pie-0301-slider-fill.png`。
- **实时提交**：滑块 `input` 只改草稿/预览，不排实时写回；`change` 提交历史后才 260ms 防抖写最终值。宿主按住滑块到 30、等 450ms 文件仍为 20；松手到 25 后文件最终写 25，中间值未落盘。
- **自动化**：`pieFidelity` 16 例（新增整行注释带冒号、行尾注释、引号内冒号、标题空白/零数据、排序注释与 quoted label）；`pieEditor` 14 例（新增撤销恢复附属注释、排序撤销/重做、实时按住 320ms 不写、change 后只写最终值）。全量 **656 例 / 61 文件**，tsc 干净。
- **构建/部署**：`main.js` **601,423 B** / `16242A206A084836D5F43A6850DAB7CF569FF249CE0135931D317B580AC5E1BB`；`styles.css` **82,124 B** / `E0E01DA2CBCB3990861B1AF3782621C15874D181D83B00F6CB5A2C4C40323E3A`；`manifest.json` **465 B** / `CF956711496F82EF81A5109D753F666096D0ABD65410C19FB6D3421A1B147248`。manifest/package 0.30.1，已部署 `E:\test` 三哈希一致，宿主 0.30.1 enabled。
- **宿主证据**：探针 `_probe-pie-0301.md` 六块（独立标题/附属注释、行尾注释、引号内冒号、整行注释、零数据行内标题、滑块视觉）；块1 改值后 undo/redo/再 undo 保存逐字节回到原文，重开只改目标行；块2/3/4 只改目标行并保留注释、引号、frontmatter 与行序；块5 未改保存 SHA 不变；块6 进度条与 thumb 对齐。验收后探针恢复原文并删除，截图保留。
- **边界**：仍只有表格行操作，不提供直接拖扇区；同名标签仍按 Pele `Map` 合并，不提供拆分；进度条为插件 UI，不写源码；真实触控、IME、大笔记虚拟滚动、同文件多 leaf 自动刷新未覆盖；阶段三 User journey 尚未开始。

## 0.30.0（历史）· Pie 阶段二：滑块、占比与排序（2026-12-05）

- **目标**：在现有 Pie 表单上增加逐行数值输入与滑块联动、实时占比、拖动排序、Alt+↑/↓ 键盘排序和按数值排序；保留外壳、中文、源码保真、撤销和安全回退，不新增图表类型。
- **Pele 事实**：`_pele/src/diagrams/pie/model.ts` 用 `Map<string, number>` 合并同名标签，只保留第一次出现的值；`render.ts` 的 share = value / sum，全零 sum=0 时零扇区、legend 仍在；小于 1% 且四舍五入为 0 的扇区不画。插件的占比、色块和排序都按合并后的扇区顺序计算，不自行另算一套。
- **表格交互**：每行新增“数值 / 滑块”列、占比列和色块。滑块拖动只更新草稿与预览，松手提交；数字输入支持小数与精确值，超出滑块上限时自动抬高上限。拖动把手用 pointer 事件重排 DOM，松手一次提交；Alt+↑/↓ 提供键盘路径；“按数值排序”按合并后的 slice 值降序，整组同名行一起移动。一次滑动/排序只记一个撤销步，拖动中 Esc、pointercancel、window blur 恢复原顺序且不写历史。
- **边界反馈**：总量超过 100 合法，占比按相对量计算并提示；全零显示「暂无可绘制占比」，Pele 不画扇区，源码保留零值；同名标签在后续行显示“合并”徽标并说明采用第一次出现的值；负数/非数字行显示警告且不画扇区。
- **源码保真**：新增 `src/pieModel.ts` 行槽位模型，记录标签/数值的字符区间、缩进、引号、`pie` 行、`showData`、独立/同行 title、注释附着、未知行与 CRLF。未编辑保存调用 `serializePie(parsePie(src))` 逐字节返回原文；只改数值/标题只 patch 对应行；排序按槽位输出当前行序，紧随数据行的 `%%` 注释随行移动，`accTitle` 等未知行不动；手工构造的无 layout `PieDoc` 仍走 canonical 回退。
- **实时写回**：沿用 DataEditor 的 revision + flushChain 串行化；滑块 input 只更新预览/占比，change 提交，260ms 防抖后写回并追到最新 revision。
- **自动化**：新增 `tests/pieFidelity.test.ts` 11 例（逐字节、只改目标行、注释随行、CRLF、inline title、>100、全零、重复标签、负数、1/199 不画 1% 扇区）；`tests/pieEditor.test.ts` 11 例（默认控件、滑块/数字、精确小数、排序、Alt 移动、拖动成功与 Esc、复杂源码只改目标行、重复组排序、实时 flush、全零提示）。全量 **648 例 / 61 文件**，tsc 干净。
- **构建/部署**：`main.js` **598,582 B** / `A43DF806D2FD5A8B69E81BEB852E932B9C37327EFC4BAD76DC07CDDF34205F64`；`styles.css` **80,756 B** / `41CE45A94038939257ADD026FDD6C79D5B30E3A404BF151B08A37BB9B65823CB`；`manifest.json` **465 B** / `ED990D7A867EEBA9633E794927AED015369CD0626A53C93CF4BB742C10D2082D`。备份 `_backup/test-vault-0.29.2`；三文件部署 `E:\test`，0.30.0 enabled，`dev:errors` 无错误。
- **宿主验收**：探针四块覆盖 >100、全零、重复标签+注释、块内 frontmatter+同行 title+accTitle。780×900 与 1920×1080 下表格三行、滑块轨道、预览和 footer 均可见，无横向溢出；宽窗 Pie 窗高上限提高到 860px，预览随高度放大。验过滑块 20→100 后撤销、全零未改保存 SHA 不变、重复行排序只移动 `%% 注释 B` 与 B 行、拖动成功/撤销、Esc 恢复且状态“已取消拖动，顺序已恢复。”、Alt+↓ 排序、未改复杂块保存 SHA 不变、只改 `工作` 60→70 仅目标行变化、实时模式滑动多次最终写入 30。截图 `_probe/pie-030-narrow-final3.png`、`_probe/pie-030-wide-final.png`。
- **边界**：Pie 仍只有表格行操作，不提供直接拖扇区；不改变 Pele 的 1% 阈值；同名标签只按 Pele 合并规则展示，不提供“合并/拆分”数据操作；真实触控、IME、大笔记虚拟滚动未覆盖。

## 0.29.2 · Quadrant 空图零点位修正（2026-12-05）

- **目标**：在进入 Pie 阶段二前先修一个独立缺陷——没有点位行的 quadrantChart 被表单隐式补成两个示例点，打开/预览/未修改保存/重开都可能写入源码。0.29.2 让“解析已有空图”和“新建模板带示例”彻底分开。
- **根因**：`src/builderModal.ts:311` 旧逻辑在 rows 为空时用 `field.default` 补行，而 `src/formSpec.ts:470-473` 的 QUADRANT_SPEC 默认就是“离线导出 / 云端同步”。0.29.2 新增 `FormSpec.allowEmptyRows`，QUADRANT_SPEC 设为 true，仅 `!allowEmptyRows` 时仍使用默认行；新建模板仍自带示例。
- **空状态与添加点**：画布内新增 `.pg-quad-empty` 卡片（“还没有点位。点「添加点」开始。”）和 `.pg-quad-empty-add` 按钮；点击走 `host.addRow({label:"新点",x:"0.5",y:"0.5"})`，追加一行、标脏、记一个撤销步、刷新画布与 200ms 防抖预览，并播报“已添加一个点。”。零点位时画布不再画任何点。
- **保真与提示**：完整 frontmatter、`config.quadrantChart.chartWidth/chartHeight`、x/y 轴标签、四个象限名继续逐字节保留；未修改保存不写回。缺少 `quadrantChart` 类型行的独立源码按原能力判定退回源码面板。`quadrant1TextFill` 等 `quadrantNTextFill` 键在 Pele 1.13.0 中不被读取（象限文字固定 `var(--_fg)`），插件只原样保留并显示不阻断保存的黄色提示，不显示“已应用”。
- **自动化**：`tests/quadrantCanvas.test.ts` 增空状态/按钮调用 1 例（9 例）；`tests/builderQuadrantCanvas.test.ts` 增零点位 fixture、打开/预览/未修改保存不写源码、添加点后 1 行/1 点/脏/可撤销/预览含 `新点: [0.5, 0.5]` 共 11 例；`tests/formSpec.test.ts` 增空图 parse→generate 逐字节相同 + 颜色警告（29 例）；`tests/editCapability.test.ts` 增缺类型行回退源码（19 例）。全量 **626 例 / 59 文件**，tsc 干净。
- **构建/部署**：`main.js` **573,830 B** / `4F33E94C6F5AD3E04CAC782B84103F2E43FDA71DC8C704E4E523644CBDD11BD7`；`styles.css` **77,708 B** / `47D9D23BE95F0DF9898765021FB217A9B135DE27CB88201DE67BD98326C6BFC4`；`manifest.json` **465 B** / `5203D728C685A00EE4A2C5B5EA9F97EB8F14869850FE6F2CA2AF0210265658CA`。备份 `_backup/test-vault-0.29.1`；三文件部署 `E:\test`，宿主 0.29.2 enabled。
- **宿主证据**：临时探针 `_probe-quadrant-empty-0292.md`，块1 是用户样例（frontmatter + 400×400 + `quadrant1TextFill: "ff0000"` + 四象限，零点位）。打开后 rows 0 / dots 0 / 空状态可见 / 颜色黄条；预览 SVG `viewBox="0 0 400 400"`、实际 400×400，Plan 文本 computed fill `rgb(34, 34, 34)`（`var(--_fg)`），证明颜色键未应用。未修改保存前后文件 SHA256 均 `BAEE343DC8215E759B4642B3EC86A13A00B7EDC1949C62EA63798D69372961E0`。点添加点后保存只新增 `    新点: [0.5, 0.5]` 一行，frontmatter/config/轴/象限名逐字节不变。块2 缺类型行打开源码面板。截图 `D:/AIH/OAI/_probe/quadrant-0292-empty.png`。
- **边界**：空图只在“确实没有点位行”时保持空；用户显式添加才写源码。已有长 y 轴标签在画布边缘与象限文字轻微重叠，属既有画布标签布局，未在本轮修。真实触控/IME/虚拟滚动仍未覆盖。阶段二 Pie 仍未开始。
## 0.29.1 · Quadrant 表单抽屉化（2026-12-05）

- **目标**：0.29.0 的字段与点位表常驻左下、预览被挤在右半栏；0.29.1 把字段和点位表收进默认收起的「编辑字段」抽屉，收起时画布与 Pele 预览优先，展开后仍能编辑标题、轴、四象限、点位名称/坐标/点样式。
- **不是源码编辑器**：抽屉里仍是表单字段与点位表，不改 Mermaid 源码语法；画布只改坐标，不做自由布局，也不改 Pele SVG 几何。
- **交互**：画布右上「编辑字段 / 收起字段」按钮，带 `aria-expanded` 与 `aria-controls`；默认收起，每次重新打开都收起；开合不写源码、不进撤销历史、不重置数据/选中点/脏状态；关闭抽屉时焦点回到按钮。
- **布局**：宽屏两列，收起时画布占左列全高、预览占右列全高；展开时预览仍占右列全高，抽屉在图下。≤860px 改单列，收起时画布+预览，展开后抽屉在预览下方、整体可滚动，预览 SVG 按比例缩放到可用高度，不再被 500×500 固定尺寸裁切。
- **拖动快捷键**：活动拖动期间 Ctrl/Cmd+Z、Ctrl/Cmd+Shift+Z 取消本次拖动，不撤销更早一步。宿主里 Obsidian scope 的按键处理可能先于画布捕获，最终仍走 `BuilderModal.undo/redo` 开头的 `canvas.cancel()`；单测覆盖画布侧捕获的 Ctrl/Meta/Shift 变体。
- **自动化**：`tests/quadrantCanvas.test.ts` 增 1 例，`tests/builderQuadrantCanvas.test.ts` 增 5 例（默认收起/aria、开合不脏/不改值/不改历史、展开编辑同步、开合保历史、Ctrl+Z 取消当前拖动）；全量 **621 例 / 59 文件**，tsc 干净。
- **构建/部署**：`main.js` **571,588 B** / `4EBE5D69ACEE1EEC2868C6D83CC90EDF44823B9FAD638D54077FB59BAF0B56A2`；`styles.css` **77,165 B** / `1B14D2C0296DD0808DA086CE011259ECC46BFBBC2F47861CB832A18731BC4B51`；`manifest.json` **465 B** / `47C6E3F549BE7D7EA8AE52DDE5B9A3A7ABD04A4C456BC4B27031DA2B28374DF2`。备份 `_backup/test-vault-0.29.0`；三文件部署 `E:\test`，宿主 0.29.1 enabled。
- **宿主证据**：临时探针 `_probe-quadrant-drawer-0291.md`（验收后已删除）。780×900 收起：canvas 542×299、preview 542×342、SVG 291×291；展开：body 657、canvas 530×220、preview 530×288、drawer 530×260、form 219，无横向溢出；1920×1080 收起：canvas 785×826、preview 582×826、SVG 500×500；展开：canvas 785×461、preview 582×826、drawer 785×347。开合前后 3 个点/4 行/输入值/撤销状态不变；拖动、展开、收起、撤销/重做、精确编辑保存、关闭重开均保持。截图 `D:/AIH/OAI/_probe/quadrant-drawer-0291-narrow-collapsed.png`、`quadrant-drawer-0291-narrow-open.png`、`quadrant-drawer-0291-narrow-open-scrolled.png`、`quadrant-drawer-0291-wide-collapsed.png`、`quadrant-drawer-0291-wide-open.png`。
- **边界**：抽屉状态只当前会话；不新增设置。真实触控、IME、虚拟滚动未覆盖。阶段二 Pie 尚未开始。
## 0.29.0 · Quadrant 直接操作画布（2026-12-05）

- **目标**：从“填表”升级为“直接操作”。阶段一只做 quadrantChart：在表单上方拖点改坐标，而不是只在表格里输数字；外壳、中文、源码保真、撤销、安全回退不变。阶段二 Pie、阶段三 User journey、阶段四 Wardley 尚未开始。
- **画布**：`src/editor/quadrantCanvas.ts` 用 DOM 画点，x 取 `left%`、y 取 `1-top%`，四象限固定左上计划、右上先做、左下可选、右下放弃。拖动超过 3px 才进入拖拽，过程中同步坐标表并 200ms 防抖刷新 Pele 预览；pointerup 有位移才提交并记一个撤销步。方向键每次 0.01、Shift 0.1；Delete/Backspace 删点；Esc、pointercancel、窗口失焦、关闭表单都恢复本次拖动起点。
- **契约**：`src/editor/formCanvas.ts` 定义 `FormCanvasSpec` / `FormCanvasHost` / `FormCanvasController`；`src/editor/snapshotHistory.ts` 是 60 步快照历史，相同快照不重复、新编辑清 redo。`builderModal` 在 `FormSpec.canvas` 存在时挂画布与撤销/重做按钮，`Mod+Z` / `Mod+Shift+Z` / `Mod+Y` 生效，输入框内保留原生撤销；取消回到基线后不标脏。
- **模型**：`src/quadrantModel.ts` 新增 `QUADRANT_NUDGE`、`QUADRANT_BIG_NUDGE`、`quantizeQuadrant`、`formatQuadrant`、`nudgeQuadrant`、`quadrantKeyboardDelta`；空白/无效基值从 0.5 起算，落点 clamp 0–1 并保留两位小数。保存仍走原有逐行重写，只改点位所在的 `[x, y]`，样式、frontmatter、config、注释、行序不动。
- **布局**：宽屏画布跨两列、表单与预览左右；≤860px 变三行，画布高度 `clamp(160px,20vh,190px)`，表单滚动、预览固定底部；修了预览 SVG 溢出盖住 footer 的问题。
- **测试/构建**：新增 `tests/snapshotHistory.test.ts` 4、`tests/quadrantNudge.test.ts` 3、`tests/quadrantCanvas.test.ts` 7、`tests/builderQuadrantCanvas.test.ts` 4；全量 **615 例 / 59 文件**，tsc 干净。`main.js` **567,966 B** / `671EE21EC87221E78AD6CD327A1B2AEA873BD5B4D86AF7D9BBACBDE71693DF8A`；`styles.css` **74,975 B** / `F79C008B5CD6F21B2078E5BBD8D2894ED3FD55D62164B2BB467BE711865C5304`；`manifest.json` **465 B** / `262B8B1C97F71401BA746786999E2FB51AC44FCCEB902D5756371B0CEE11AA05`。备份 `_backup/test-vault-0.28.0`，三文件部署 `E:\test`。
- **宿主证据**：`E:\test\_probe-quadrant-canvas-029.md` 两块。块1 拖 (0.2,0.9)→(0.6,0.75)，表格 60%/25%、预览与标题 ● 同步；撤销回 (0.2,0.9)、重做回 (0.6,0.75)；ArrowRight→0.61、Shift+ArrowUp→0.85；pointercancel 与拖动中 Esc 都提示已取消并恢复；Delete 第三点剩 2 行，撤销恢复。保存只有第16行变成 `离线导出: [0.61, 0.85]`，其余逐字节不变。块2 带 frontmatter/config/注释与点样式，拖到 (0.55,0.65) 后只改该行，样式原样保留。宽屏/窄窗截图 `_probe/quadrant-029-wide-final.png`、`_probe/quadrant-029-narrow-final.png`。
- **边界**：只对能进表单的 quadrantChart 生效；命中 `classDef`、`:::`、未知点样式仍退回源码。画布只改坐标，不能拖出 0–1，也不做自由布局；真实触控、指针压力、IME 未覆盖。阶段二 Pie 的滑块/占比/拖排/按数值排序/色槽反馈尚未实现。

## 0.28.0 · mindmap root ⇄ id 真实渲染差异（2026-12-04）

- **目标**：0.27.0 只改前缀、保留形状，源码变了但 Pele SVG 基本不变；0.28.0 让“root 写法”和“id 写法”真正对应两种官方视觉约定，同时保持同一棵树。root 写法 = 根 `root((…))` 圆形 + 非根裸标签；id 写法 = 每个节点（含根）`idN` + `[...]` 方框。
- **Pele 事实**：`outline.ts:102` 的 `RE_ID` 表明前缀只是 nodeId；`getType` 只按开闭符号决定形状；`mindmap/render.ts:46-52` 只有一个 draw，`fit-width.ts:44-52` 按宽度选 down，与 root/id 前缀无关；`render.ts:90` 给无形状根用 stadium，`render.ts:93` 在 down 布局下把非 rect/rounded 根强制成 stadium。因此两种写法的差异来自形状/标签约定，不是第二套布局。
- **模型**：新增 `bareLabelIssue`、`labelCanShape`、`rootShapePlan`、`idShapePlan`；`mindmapNotation` 判定 root/id/mixed；`canConvertToRoot` 全量预检；`toRootNotation` 根改 circle、非根清前缀并裸标签（安全时）或 rounded；`toIdNotation` 根也补 id 并全部改 rect；失败返回原因且一个字符都不写。`canSetNodeShape(none)` 拒绝不安全裸标签。
- **规则**：Markdown 多行标签固定 `["`…`"]` 矩形；根标签无法安全套 `((`/`))`、裸标签含 `[](){}` 或 `::`/`%%` 开头、方框标签会提前闭合时整体拒绝；不改变标签、层级、注释、directives；纯标签节点 nodeId 仍是标签文本。
- **交互**：工具栏「root 写法 / id 写法」；当前写法 disabled+active，mixed 时都可点；点击先提交输入框，成功才标脏、压撤销并刷新按钮；提示写明会改形状、多行标签保持矩形。
- **测试/构建**：`tests/mindmapSyntax.test.ts` 重写为 13 例；`drawerFocusLine` 增加无 `localStorage` 1 例；`package.json` 补 `engines.node >=20`；全量 **597 例 / 55 文件**，tsc 干净。`main.js` **545,826 B** / `C4F44692ABFE01B14D23FC5472EB866D53B0932B8E07E041EE800516BC47C2F6`；`styles.css` **70,202 B** / `DFE111B3C4FB94D9090D04FA7701F5B65D26CFD833EBB7D394F491DAFD2EB6DB`；`manifest.json` **465 B** / `108008987B3C1BDD6201C05B43E8B8B4C869E4B75727D8017C0A20295EF23CCA`。备份 `_backup/test-vault-0.27.0`，三文件部署 `E:\test`。
- **宿主证据**：`E:\test\_probe-mindmap-notation-028.md` 两块。块1 root 初始 `194×294`、rect=3；点 id 后 modal `728×158`、rect=6，保存为 `id1[Hawaiʻi]`…`id6[Culture]`，重开宿主 `218×402`、rect=6；再点 root 后 modal `641×110`、rect=2+circle=1，保存恢复 `root((Hawaiʻi))` + 裸子级，重开 `194×294`、rect=3。块2 未动；初始 root 源码与最终 root 源码逐字节一致。按钮状态随源码切换。截图 `_probe/mindmap-028-id-all.png`、`_probe/mindmap-028-both.png`。
- **边界**：只做命名/形状约定，不做“设为根”、不改颜色/图标；root 的圆形在窄/纵向布局可能被 Pele 压成 stadium；多行标签固定矩形；重复裸标签会重复 nodeId；多根仍退源码；同文件多 leaf 的自动刷新与真实触控/IME 未覆盖。
## 0.27.0 · mindmap 整图 root ⇄ id 写法（历史，已被 0.28.0 取代）

- **目标（历史）**：整张图在两种官方写法之间“翻面”：root 写法是根节点前缀为 `root`、其余节点用裸标签；id 写法是每个节点都有 `idN` 前缀。0.27.0 只换命名方式、保留形状；这条“同一套形状”的旧语义已被 0.28.0 推翻（root 圆根+裸子级 / id 全方框）。
- **模型**：`src/mindmapModel.ts` 新增 `MindmapNotation`、`mindmapNotation`、`canConvertToRoot`、`NotationResult`、`toRootNotation`、`toIdNotation`，保留 `freshId`。`mindmapNotation` 返回 `root` / `id` / `mixed`；`toRootNotation` 只把根前缀改成 `root`、清掉其余节点的前缀；`toIdNotation` 给缺前缀或 `root` 的节点按遍历顺序分配未占用 id。两者都不碰非根节点的 `open/close`、标签、`extra`。
- **旧规则（已废弃）**：非根形状完整保留，所以转换前后视觉形状不变；0.28.0 改为按写法约定改形状，因为旧做法在宿主里源码变了、渲染不变。根节点没有形状时，root 写法补 `((`/`))`；若根标签包含 `)`、`]`、`}` 或引号，自动补括号会提前闭合，函数返回 `{ok:false, reason}` 且一个字符都不写。id 写法对需要补形状的节点先整棵预检，命中不安全标签就整体拒绝；混合写法会先归一化到目标写法。
- **交互**：工具栏「设为根」之后新增「root 写法」「id 写法」两个按钮；已经是当前写法时按钮 `disabled` 且高亮，mixed 时两个都可用。点击先提交输入框草稿，转换无变化不标脏，有变化才 `markDirty + pushHistory + afterEdit`，可撤销；提示说明这是整图切换、会保留形状。
- **测试/构建**：`tests/mindmapSyntax.test.ts` 重写为 11 例：三种写法检测、root→id 编号、id→root 保形状、根形状保留、注释/directives/CRLF、根标签提前闭合拒绝、多行标签保留、id→root→id 逐字节还原、混合补 id、不安全裸标签拒绝补括号、no-op。全量 **594 例 / 55 文件**，tsc 干净。`main.js` **543,460 B** / `125FF17EF948D6F9780EB56E9523489C6C01E3C4CD714463F5910240379A5168`；`styles.css` **70,202 B** / `DFE111B3C4FB94D9090D04FA7701F5B65D26CFD833EBB7D394F491DAFD2EB6DB`；`manifest.json` **465 B** / `86D96C49545CB3833414F22226B040E015FF78FB518294C531FB0BCD0EA611D4`。备份 `_backup/test-vault-0.26.0`，三文件部署 `E:\test`。
- **宿主证据**：`E:\test\_probe-mindmap-notation-027.md` 四块。root→id 得到 `id1((Hawaiʻi))`…`id6(Ocean life)`；id→root 得到 `root((Hawaiʻi))` + `(History)`/`(Nature)`/`((Ocean life))`，形状与行内下拉一致；再点 id 写法逐字节恢复原源码。多行标签在 root 写法下保留 `["`…`"]` 包装，textarea 仍两行。mixed 块先归一化成 `root[根] / [已有 id] / (无 id 圆角)`，再补成 `id1[根] / id2[已有 id] / id3(无 id 圆角)`。截图 `_probe/mindmap-notation-027.png`。
- **边界**：切换的是命名方式，不是节点 id 的稳定映射；纯标签节点的 nodeId 仍是标签文本，重复标签会得到重复 nodeId。根节点在纵向/窄布局下只有矩形/圆角保持；不迁移树形画布，不做逐节点颜色/图标。
- **历史**：0.26.0 的“按选中子树去/加 id”方向已撤回，`branchNodes`、`canRemoveIds`、`canAddIds`、`removeIds`、`addIds` 已删除，入口不再保留。

## 0.25.0 · mindmap 设为根（2026-12-01）

- **目标**：选中任意非根节点，沿“根 → 选中节点”路径反向重挂，把它变成新根；旧根与路径上每一级成为子级，路径外的其它子级仍归原父级。
- **模型**：`src/mindmapModel.ts` 新增 `findPath`、`canPromoteToRoot`、`promoteToRoot`。先摘掉路径上的父子边，再从下往上反向接回；`doc.root` 换成选中节点，按旧根缩进与 `doc.unit` 递归重排每个节点的 `indent`、`leading` 和 `directives`，保留注释、`::icon`/`:::class`、子树顺序与 CRLF。
- **交互**：工具栏“降级”后新增「设为根」，当前根/未知节点 disabled。点击先提交输入框草稿，成功清空折叠状态并保持选中，可撤销；失败 Notice「这个节点不能设为根。」。提示说明新根保留自己的子树，原根成为它的子级。
- **测试/构建**：新增 `tests/mindmapRoot.test.ts` 6 例（直接子级、深层重挂、根/未知 id 禁用、注释/directives/缩进、CRLF、两次提升回原形）。全量 **583 例 / 54 文件**，tsc 干净。`main.js` **537,201 B** / `D45D27EDBBE22D0C8E7B2AF72A65B4FE247FBE69B9EFB7A5AD32D05228FD48EA`；`styles.css` **69,960 B** / `7FFBAEB952B829C8C636918A65F705FFF899DAA15B268EB6ADFF991AB55C612B`；`manifest.json` **466 B** / `9A559431C3EC5900D650DF3A6151645337FB6398B766367E72F27DDF5A22BF45`。备份 `_backup/test-vault-0.24.0`，三文件部署 `E:\test`。
- **宿主证据**：`E:\test\_probe-mindmap-root-025.md`。块1 `root[根]/a[甲]/b[乙]/c[丙]` 选中「乙」提升后源码变为 `b[乙]` 根、`c[丙]` 子级、`root[根]→a[甲]`；块2 深层 `丙` 提升后为 `c[丙]` 根、`a[甲]→root[根]→b[乙]` 与 `c1[丙1]` 两个子级，撤销恢复、重做再次提升；保存后源码与预览一致。
- **边界**：只支持单根树（Pele 本身不支持多根）；不重排兄弟顺序、不自动改标签；根节点不能提升；重新缩进会按 `doc.unit` 统一，极少数手写混合缩进会规范化。

## 0.24.0 · mindmap 行内形状下拉（2026-12-01）

- **目标**：Mindmap 大纲每行都能看到并修改节点形状；不改树、不改标签，只把源码里的开闭符号换掉，让 root 与带 id 的节点共用同一套表达。
- **入口**：每行输入框右侧一个原生下拉，显示当前形状；选项为默认、矩形、圆角、圆形、云形、爆炸、六边形。源码是 Pele 可解析但非规范对（如 `((半开)`）时显示“自定义（保持）”，选中后会归一化。
- **模型**：`src/mindmapModel.ts` 新增 `MIND_SHAPES`、`nodeShape`、`canSetNodeShape`、`setNodeShape`。`nodeShape` 只按 open/close 精确匹配，多行 Markdown 标签固定返回矩形；`setNodeShape` 只重写 `open/close`，保留 prefix、label、extra、indent、children、leading、directives，未改动时仍逐字节一致。
- **规则**：带 id 前缀的节点不能选“默认”（Mermaid 没有保留 id 的无形状写法）；无前缀节点可以移除形状。标签为空，或含 `)` `]` `}` `"` 时拒绝套形状并提示原因。多行标签的下拉禁用，固定矩形。根节点在纵向/窄布局下只有矩形/圆角会保持，其它形状 Pele 会强制成胶囊。
- **交互**：改形状不重建树，只 markDirty + pushHistory + schedulePreview + 保持选中；改名后刷新下拉的 disabled / title。提示新增“行尾下拉改节点形状：只改源码开闭符号，不改标签和层级；多行标签固定矩形。根节点在窄布局下只有矩形/圆角会保持。”
- **测试/构建**：新增 `tests/mindmapShapes.test.ts` 9 例（六形状识别、只改符号、root/无前缀、默认移除、多行固定、custom 归一化、危险标签、空标签、CRLF）；全量 **577 例 / 53 文件**，tsc 干净。`main.js` **534,011 B** / `C0256AB99733E533A14CE0B92285A339BA59B883E557470FBABF38381E0ADD3A`；`styles.css` **69,960 B** / `7FFBAEB952B829C8C636918A65F705FFF899DAA15B268EB6ADFF991AB55C612B`；`manifest.json` **466 B** / `D3148F8FDFFE98F497A932C612984BD2863CCBF82D05C60CA6B1B27C94094D4E`。备份 `_backup/test-vault-0.23.0`，三文件部署 `E:\test`。
- **宿主证据**：`E:\test\_probe-mindmap-shapes-024.md`。块1 `root[根]` 改圆角 → `root(根)`，`a[矩形]` 改圆形 → `a((矩形))`，无前缀 `plain` 改矩形 → `[plain]`；块2 无前缀根选默认 → 裸行 `无前缀根`；块3 标签 `x)` 改圆形被拒绝并显示“标签里含有 ) ] } 或引号…”；块4 `custom((半开)` 显示“自定义（保持）”，改六边形 → `custom{{半开}}`。9 行下拉的值、选项和 disabled 状态与源码一一对应；截图 `_probe/mindmap-shapes-024.png`。
- **边界**：只覆盖 Pele 支持的六种规范形状与默认；不处理逐节点颜色/图标；不改 Pele 布局；多行标签仍固定矩形。

## 0.23.0 · mindmap 多行 Markdown 标签（2026-12-01）

- **目标**：让 Pele 支持的 ``["`…`"]`` 物理多行 Markdown 标签进入 mindmap 可视化编辑，同时保留树语义、包装和未编辑部分的逐字节一致；不把 mindmap 转成 flowchart，也不新增第二套布局引擎。
- **模型**：`src/mindmapModel.ts` 新增 `MindmapUnsupportedError` 与 `readMultilineMarkdown`，从开头的 `["` 起拼后续物理行直到结束的 ``"]``，保留 prefix / 开闭符号 / 额外缩进 / 末行；`parseMindmap` 改为索引循环，先读多行标签再判断形状。`nodeLabelText` / `setNodeLabelText` 在包装内读写内容，内容里出现会提前结束标签的 ASCII 双引号序列时拒绝。复制分支的后缀加在 Markdown 内容里，不破坏包装。
- **交互**：`src/mindmapModal.ts` 对多行标签行渲染 `<textarea class="pg-mm-label-area">`，Enter 换行、Ctrl/Cmd+Enter 提交并失焦、Tab 切焦点、单独 Alt+↑/↓ 仍移动同级、输入法组词不触发结构快捷键；粘贴在 textarea 内保持原生。普通单行节点仍是 input，行为不变。
- **回退**：未闭合或缺少右方括号时抛 `MindmapUnsupportedError`，入口 Notice「这个思维导图的多行 Markdown 标签没有结束反引号或右方括号，暂不能结构化编辑，请直接编辑源码。」并打开源码面板，不写文件。
- **测试/构建**：新增 `tests/mindmapMultiline.test.ts` 10 例、`tests/mindmapLabelShortcuts.test.ts` 5 例；全量 **568 例 / 52 文件**，tsc 干净。`main.js` **524,485 B** / `FE973DC84AFF68FDE2697A7EBB1EE4E80E2FF614F24D5BC8F355C09F2E922586`；`styles.css` **69,015 B** / `E37A053F7E172E5A748C8CEC529A92E7E3A446CE1B853FE1CCF27AB42D54C39C`；`manifest.json` **465 B** / `C130FC77E84A9A62260106E5225478EEF4496C175F1502714AF58BB2FFF8E2A7`。备份 `_backup/test-vault-0.22.0`，三文件部署 `E:\test`。
- **宿主证据**：块3 未闭合打开源码面板并显示原因、文件不变；块4 单行标签 Enter 仍新增同级，放弃后文件不变；块1 多行标签保存后重开两行 textarea 值正确，导出 SVG 22,000 B / PNG 60,715 B（1476×309）均含三行文本与加粗/斜体/emoji。截图见 `D:/AIH/OAI/_probe/mindmap-multiline-export-023.png`。
- **边界**：首版继续现有大纲编辑器，不迁移 Flow 树形画布；只支持 Pele 已支持的 ``["`…`"]`` 形式；输入框不渲染行内 Markdown；未做真实触控、IME 全链路和大笔记虚拟滚动。

## 0.22.0 · 编辑器外观同步（2026-11-30）

- **配置**：`appearance` 新增 `syncEditor: boolean`，默认 `false`；旧 `data.json` 缺字段或值不是布尔 `true` 时按关闭处理。`appearance.scope` 继续只控制图表皮肤（app / editor），`syncEditor` 只控制编辑器外壳。
- **统一函数**：`applyEditorAppearance(el, skinId, syncEditor)` / `clearEditorAppearance(el)`；非 obsidian 皮肤加 `pele-skin-*`，仅在同步开启时加 `data-skin-sync=<skin>`；关闭或 close 时移除 attr，切换皮肤时更新值。`applyAppearance()` 仍负责图表皮肤、body 与已注入 style。
- **CSS**：`--pg-focus-ring` 浅色 `#2196f3` / 深色 `#64b5f6`；四套皮肤 × 浅/深共 8 组 `data-skin-sync` token（surface / panel / text / text-muted / border / color-info / gray 50/100/200/400/500/600/900 / radius）；[data-skin-sync] 容器把 Obsidian 的 primary/secondary/interactive/text 变量映射到 `--pg-*`；固定形状 `.pg-chip` 9999px、色块/圆点 50%、缩放条 6px。
- **生命周期**：Flow / Builder / Mindmap / Source / Templates / Help / Assist / Excalidraw 目标选择弹窗 onOpen 调统一函数，onClose 清理；设置页切皮肤/范围/开关同时更新主窗口与设置页所在文档，已打开弹窗即时更新；主题切换纯 CSS 级联。
- **设置预览**：`.pg-skin-preview` 与正式弹窗共用选择器，含示例按钮、输入框、面板、说明与 Pele 缩略图；不保存、不拖拽、不写回、无额外渲染循环。
- **测试/构建**：新增 `tests/editorSkinSync.test.ts` 8 例（默认/旧字段/字符串 true、属性显隐、即时更新、obsidian 不挂、scope 独立、四皮肤浅深 token、focus ring 与固定形状、preview）；全量 **552 例 / 50 文件**，tsc 干净。`main.js` **519,235 B** / `961369EF8ED093CABD33A1F2905077521F51F160AE4133159B73D8AA942FFF0C`；`styles.css` **68,706 B** / `1865A04C555B762CE9295A2AAD56E8B92B6567A7CB5F84E827336AB31625B3BF`；`manifest.json` **465 B** / `4CA3312137D5EDE09F44EBE23D712CF84D91215AA1937E7E1AB8DBC7951E562A`。备份 `_backup/test-vault-0.21.2`，三文件部署 `E:\test`。
- **宿主证据**：四皮肤浅/深 computed 与规范表一致（paper 4px、ink 0px、slate 6px、warm 8px）；ink 弹窗普通按钮 0px、chip 9999px、zoombar 6px；focus-visible outline `2px solid rgb(33,150,243)`（深色 `rgb(100,181,246)`）；scope editor 时 body 无皮肤类、弹窗仍有 attr；关闭同步 attr 即时移除、close 后 class/attr 均无；同源图同步开关前后 SVG SHA256 均 `52098CC0…`、PNG 均 `95479EE2…`。
- **边界**：设置页在 Obsidian popout 文档时需同时更新主窗口与 popout（0.22.0 已显式两处调用）；同步只改编辑器容器，不碰 Obsidian 原生 Modal 外壳与全局侧栏；导出仍只读源码与 `--pele-*`，snapshot 只复制 `pele-skin-*`；未做真实键盘 Tab 自动截图（用 `:focus-visible` computed 验证）。

## 0.21.2 · 移除旧四组内置两色预设（2026-11-30）

- **目标**：按用户要求把 Outrun / Sunset / Flame / Iceberg 四组内置两色预设从色序列列表移除；内置只保留紫黄夕阳 / 蓝橙时刻 / 粉紫微光 / 青柠清晨四组 16 色短路线。
- **实现**：`BUILTIN_SERIES_PRESETS` 改为 `[...COLOR_ROUTE_PRESETS]`；设置页说明改为“内置色序列只有四组 16 色短路线……旧的两色序列若已保存在设置里仍可读取”。
- **兼容**：只删内置列表，不删除设置、不迁移用户数据。旧两色预设仍按 `{first,last}` 读取：`seriesPresetStops` 返回规范化小写首尾，`seriesColors` 仍按两色插值，`cleanSeriesPreset` 仍接受。
- **测试/构建**：`tests/colorRoutes.test.ts` 改为断言四个旧 id 不在内置列表、且字面旧数据仍能读出 `#1d90d7 → #c421bf`；全量 **544 例 / 49 文件**，tsc 干净。`main.js` **512,898 B** / `CA172EEDB5E2F97ADD2FB3DDDCBBCE3D39C7825F827B6975DF40BBD75EB483BD`；`styles.css` **61,464 B** / `6936FF8C40809A9747AF0AED10001653FAAE9833C89E2B7433C8BB3209CB15F7`；`manifest.json` **465 B** / `9F126CB83908B924D19D102AF50641E56CEC795D3F09182B2A887DF66D40BB39`。备份 `_backup/test-vault-0.21.1`，三文件部署 `E:\test`。
- **宿主证据**：打开 `_probe-appearance.md` 流程图，切“全部节点”后 `.pg-preset-chip button` 只有“紫黄夕阳 / 蓝橙时刻 / 粉紫微光 / 青柠清晨”，弹窗 innerHTML 不含 Outrun；宿主 0.21.2 enabled，modals 0、presets 0。
- **边界**：本次只改内置预设展示与默认列表，不改色带算法、Pie/XY 采样、皮肤或写回格式；已保存的旧两色预设仍可用，但不会自动转成 16 色 stops。

## 0.21.1 · 四组 16 色短路线与预设保存（2026-11-30）

- **目标**：在现有首尾色序列之外，给 flowchart / Pie / xychart 提供四组 16 色短路线：紫黄夕阳（violet-sunset）、蓝橙时刻（blue-orange）、粉紫微光（pink-glow）、青柠清晨（lime-morning）。源码仍写固定 HEX，不做 CSS 渐变或自定义色标编辑器。
- **采样**：16 节点逐色使用原始 16 HEX；其它数量按位置 i * 15 / (N - 1) 均匀采样整条色带并保留首尾，落在色标上返回原始 HEX，否则相邻色标沿 OKLCH 短色相路线插值；N=1 返回首色。Pie / xychart 固定采样 8 色并保留首尾。多色预览与实际离散应用共用 seriesColorsFromStops。
- **反转与保存**：反转会反转完整 stops 数组，不再只交换首尾；seriesColorsFromStops 对“节点数 = 色标数”直接返回原数组，避免插值漂移；ManagedSeries.stops 与预设保存都保留完整 16 色，两色旧格式仍按首尾插值。
- **宿主修复**：Obsidian 的 window.prompt() 会直接抛 “prompt() is not supported.”，导致“保存为色序列预设”静默不可用。0.21.1 新增 src/editor/namePrompt.ts，用 Obsidian Modal + Setting 取名、Enter 提交、空名取消；颜色预设与色序列预设都改走它。
- **Pie 保真**：顺带修复 pie title 八段占比 这类同行标题在 Pie 表单打开再保存时丢失的问题；parsePie 现在先取 pie 后文本，识别同行 title 与 showData，并保留不相关内容。
- **测试/构建**：新增 tests/colorRoutes.test.ts 10 例、tests/dataEditors.test.ts 同行 title 2 例；全量 **544 例 / 49 文件**，tsc 干净。main.js **513,117 B** / DB7936E882DD8DDF9F4EC2625916C2E5B100304B4EC52ED11B97F809736CF83B；styles.css **61,464 B** / 6936FF8C40809A9747AF0AED10001653FAAE9833C89E2B7433C8BB3209CB15F7；manifest.json **465 B** / 9FE99E6896EDEBE4A878EEFF9A2E3F6992FC448F7BBC24A24E5FBE6193187312。备份 _backup/test-vault-0.21.0，三文件已部署 E:/test，宿主 0.21.1 enabled。
- **宿主证据**：Flow 16 节点渲染逐色等于四组预设，紫黄首 #9383ca 末 #f6e9bf；紫黄 min 对比 4.98、A16 13.6，蓝橙 6.34、青柠 7.18；粉紫反转后 A1 #8e7ad8、A16 #f7b5cd。Pie 四组均写入 pie1–pie8，青柠渲染 8 个 path.pele-slice 为 rgb(66,189,178)…rgb(244,237,175)，标题“八段占比”保留。XY 8 系列四组分别写入 8 色 plotColorPalette，渲染 8 根柱逐色一致；单系列只使用第 1 槽。预设保存弹窗成功写入 16 个 stop 到 data.json，色块 title 为“16 色 · #42bdb2 → #f4edaf”。导出 SVG 保留全部 16 个 RGB fill，PNG 3× 为 6327×192；Pie PNG 1200×1056、XY PNG 2100×1500 均正常。
- **边界**：16 色短路线相邻色标差异较小，适合表达顺序/渐变语义，不适合需要强区分的分类；Pie 的 8 个浅色扇区在浅色主题下相邻对比有限，但百分比与图例仍可读。演示色带仍是固定 HEX，不随皮肤变化；未改纸感/墨线/石板/暖砂皮肤。

## 0.20.2 · 发布前写入时序与实例释放（2026-11-29）

- **P2 发布前复核**：0.20.1 在 `addElementsToView()` 前复核，但 Excalidraw 2.29.4 会先异步处理文本再更新画布。0.20.2 改走 `view.addElements({ ..., validateBeforePublish })`，把 `assertTargetUsable()` 放进回调；回调在文本解析后、`updateScene` 前同步执行，目标关闭/换文件/只读时抛错，Excalidraw 不发布。旧版 Excalidraw 没有 `view.addElements` 时退回共享 `addElementsToView()`，仍保留写入前复核。
- **P3 实例释放**：`acquireAutomate(view)` 返回 `{ ea, owned }`；有 `getAPI` 时 `owned:true`，旧版共享实例 `owned:false`。`sendToTarget()` 在 `finally` 中只对 `owned` 实例调 `destroy()`，成功、转换失败、发布拒绝都不会留下转换元素/图像。
- **测试**：`tests/excalidrawBridge.test.ts` 的 FakeView 在 `addElements()` 中依次执行 `beforePublish`、`validateBeforePublish`、计数写入；新增“进入写入后、发布前目标失效”与“转换失败也释放实例”2 例；全量 **532 例 / 48 文件**，tsc 干净。
- **构建产物**：`main.js` 503,514 B / `BFED8D093B03FA598AEB36298C9C04C98CAD4D75C7EECB6489FE0F95193B0CAD`；`styles.css` 61,464 B / `6936FF8C40809A9747AF0AED10001653FAAE9833C89E2B7433C8BB3209CB15F7`；`manifest.json` 466 B / `CA35990EC0D2727CCEA0E201646D8A18EF0D9B9D0E53C2033AF5DC3ADF300D49`。已部署 `E:\test` 并 reload。
- **宿主证据**：宿主 0.20.2、`typeof view.addElements === "function"`；P2 在发布回调中把 `viewModeEnabled=true`，结果场景 **452→452**、`wrote:false`、Notice 为“目标画布已关闭、切换或变为只读，本次插入已取消。”；P3 连续两次 Mermaid 发送得到 `created:2 / destroyed:2`。
- **边界**：当前 Excalidraw 没有 `view.addElements` 时只能走共享实例回退；`destroy()` 只释放 `getAPI` 创建的实例，旧版共享实例由 Excalidraw 管理。真实用户键盘 Ctrl+Z 仍受合成事件限制，撤销证据以 `api.history.undo()` + 重开为准。

## 0.20.1 · 发布前修复（2026-11-29）

- **P1 并发发送**：`sendToExcalidraw` 选目标后走 `sendToTarget`；有 `getAPI(view)` 时按 view 取独立 Automate 实例，同一画布路径进 `queueCanvasWrite` 串行，写入前仍复核 leaf/view/path/只读。两个目标并发时 A 的 `addMermaid` 被挂起、B 先完成，A 的内容不会写进 B。旧版 Excalidraw 没有 `getAPI` 时退回全局实例，并用 `__pele_excalidraw_global__` 串行所有画布。
- **P2 迁移身份**：`isOurLegacyManifest()` 要求旧 manifest 的 id 为 `pele-editor`，且 author 为「本地构建」或 name 为「Pele 结构编辑器」；不满足就既不读旧 data，也不停用。宿主临时把旧 manifest 换成上游 `Pele Editor` / `Alex Hallajian` 后重载，新版启用、旧版仍启用，确认未误停。
- **P2 导出当前草稿**：`snapshotOf()` 不再优先捕获已挂页面的 `svgEl`；PNG/SVG/复制 PNG/PDF 都按 `ctx.source` 调 `captureFromSource`。源码、思维导图、通用表单的 200–240ms 预览防抖不再影响导出；当前草稿无法渲染时由导出流程报错。宿主在 XY 表单把标题改为“新标题 0201”后立即导出 SVG，文件含新标题、不含旧标题。
- **P3 皮肤作用域**：`captureFromSource(pele, source, scope)` 会把 `scope` 上的 `pele-skin-*` 复制到离屏 host；五个导出入口都传 `scopeEl: this.modalEl`。宿主 `ink` + `editor` 作用域下导出的 SVG 同时含标题、`#111111` 前景与皮肤背景。
- **测试/构建**：`excalidrawBridge` 3 例（getAPI 实例隔离、同画布串行、旧版全局锁）、`exportSnapshot` 2 例（当前草稿、皮肤作用域）、`migration` 重写；全量 **530 例 / 48 文件**，tsc 干净。`main.js` 502,696 B / `BEA87539D8AA6C27FD823E375C816AF7CB71124C0B54B18AFC8C9574EBC22C1D`；`styles.css` 61,464 B / `6936FF8C40809A9747AF0AED10001653FAAE9833C89E2B7433C8BB3209CB15F7`；`manifest.json` 466 B / `2E0B52B7E638E89068B724EF1FE8569BF554D59FD2FF5B5A8075D24FAE7D6911`。
- **边界**：宿主已确认 `ExcalidrawAutomate.getAPI` 存在且每次调用返回独立实例；跨画布 UI 并发仍由 jsdom 单测覆盖，未在宿主复现。旧版 Excalidraw 无 `getAPI` 时只能全画布串行。迁移身份只按 id + author/name 两个特征核验，若本项目未来自定义 author/name 需同步更新判定。

## 0.20.0 · 身份迁移与 Excalidraw 桥接（2026-11-29）

- **身份迁移**：插件 id `pele-visual-workbench`，显示名「Pele 可视化工作台」，作者 ZZI。首次加载若新版 data 为空，会先核验旧 `pele-editor/manifest.json` 是否属于本项目（id 为 `pele-editor` 且 author「本地构建」或 name「Pele 结构编辑器」）；只有核验通过才读取旧 `data.json` 并提示“已从旧版 Pele 结构编辑器带入设置”，旧版仍启用时再停用旧 id、把新 id 写回 `community-plugins`，避免两个入口同时生效。同 id 的上游 Pele Editor 不迁移、不停用。旧 id 的命令/快捷键需重新绑定。
- **统一导出**：流程图、思维导图、数据表单、通用表单、源码面板的“导出”都复用 `showExportMenu()`，菜单末尾固定加 Excalidraw 两项；读取的是点菜单时的当前草稿，不依赖上一次预览是否成功。
- **Mermaid 原生路径**：调用 Extras 的 `addMermaid(source)`，成功时插入框/文字/连线等独立元素；Git graph 等返回整图时插入 image 并明确提示“已作为图像插入”。
- **SVG 元素路径**：用 Pele 对当前草稿重新渲染自包含 SVG，默认透明背景，调用 `importSVG()` 后插入；成功提示可能被 Excalidraw 近似处理。
- **目标画布**：只列已打开且可编辑的 Excalidraw；active 优先，同一文件多分屏按路径去重；0 个提示“请先打开一个 Excalidraw 画布”，1 个直接写，多个先弹选择。写入前复核 leaf/view/path/只读，转换耗时后目标关闭或切换会取消并提示。
- **测试/构建**：新增 `tests/excalidrawTargets.test.ts` 6 例、`tests/migration.test.ts` 5 例；全量 **522 例 / 46 文件**，tsc 干净。`main.js` **499,393 B** / `7621563FF03A6B7F968A9ABE6474ECCFE6536E0EE7840327B9691A5AF0EF6088`；`styles.css` **61,464 B** / `6936FF8C40809A9747AF0AED10001653FAAE9833C89E2B7433C8BB3209CB15F7`；`manifest.json` **466 B** / `D62D7CD3CA9DC5EE0AA31CEEBDBAFC2C3DD4A4BA9BC2075E315F944DC510F83F`。已部署 `E:\test\.obsidian\plugins\pele-visual-workbench`。
- **宿主验收**：旧版启用状态下启用新版后，新版 enabled、旧版 disabled，设置带入；flowchart 原生路径 8 元素（3 rectangle + 3 text + 2 arrow，绑定关系正确）；xychart 先改标题再点 SVG，插入 35 元素且柱/文字独立、中文保留；gitGraph 返回 1 个 image；普通 kanban 与回退源码 kanban 入口可用；多画布选择、同文件多分屏去重（3 leaf 列 2 项）、0 画布、目标关闭竞态、Extras 缺失都通过；flowchart 插入后 undo 460→452 并重开仍 452，SVG 路径也可撤销。
- **边界**：只写已打开画布，不创建/切换文件；不反向写回 Mermaid；整图回退时不可拆成节点；SVG 外观是 Excalidraw 近似；真实用户 Ctrl+Z 的合成事件无法作为证据（Excalidraw 不处理 untrusted 事件），撤销结论来自 `api.history.undo()` + 重开；触控、Excalidraw 深色/多窗口与实际鼠标全流程未覆盖。

## v0.2 新增

- 拖拽连线后弹出箭头样式菜单：箭头 → / 实线 — / 虚线 ⤳ / 粗线 ⇒ / 双向 ↔。
- 右键连线：反转方向、编辑文字、切换线型、删除连线。
- 右键节点：添加子节点 / 并列节点 / 复制 / 打包或取消子图 / 删除。
- 形状覆盖 Pele 支持的全部 14 种：矩形、圆角、胶囊、子程序、数据库、圆形、双圆、旗帜、菱形、六边形、平行四边形、反平行四边形、梯形、反梯形。
- 节点配色：8 个预设 + 填充/描边/文字取色器 + 线宽 + 虚线边框，写入标准 style 行。
- 工具栏“插入模板”：串行流程、判断分支、组织架构、放射结构、对比两栏、状态循环。
- 选中连线按 Delete 直接删除，无需撤销兜底。

## v0.3 新增

- **可见入口**：Live Preview 里每个 Mermaid 图下方出现「结构编辑」按钮；阅读视图保留「结构」角标；另有 ribbon 图标与命令「编辑 Mermaid 结构」。
- **实时保存**：编辑过程中每次结构变化 220ms 内写回笔记（标题显示「实时保存」），取消会还原打开时的原文；不再需要点保存。
- **连线更好点**：每根连线加了 18px 的透明命中带，右键/左键不再需要精确点在 1px 的线上；选中连线会高亮成主题色。
- 写回按「第几个 Mermaid 块」定位而不是行号，增删行不会吃掉围栏。
- 单元测试覆盖围栏定位、序号稳定性、`fencedText` 换行（18 个测试）。

## 0.4.x（2026-11-05）

- 原生双链：检查器新增「笔记链接（原生）」，选笔记后自动把节点文字改成笔记名并加 `internal-link` 类，保留原有 `class xref` 等类；未找到同名笔记会提示。
- 浮动编辑按钮：只当光标落在 Mermaid 块内时，在编辑区右上角出现一个半透明「结构编辑」按钮，不再给每个块占一行。
- 围栏保护：写回前按序号重新定位代码块，写后校验围栏数量；若会破坏结构则撤销并提示，不再吞掉 ```。
- 模板画廊：编辑器工具栏「插入模板」打开卡片画廊，24 张卡片（6 个流程图模板 + 18 类其他图表）实时渲染 Pele 缩略图；流程图模板替换当前画布，其他图表以源码追加到笔记。

## 0.4.3 / 0.4.4（2026-11-05）

- 悬停入口：鼠标移到已渲染的图上，右上角浮出半透明「结构编辑」按钮（阅读视图用「结构」角标），不再常驻占位。
- 实时写回默认开启：设置里可关；关闭时工具栏出现「保存 / 还原」，打开后不改原笔记，保存才写回。
- 「还原」始终可用：丢弃本次编辑，恢复打开时的原文。
- 双击改名已移除：改名统一走右侧检查器，避免输入框乱飞。
- 代码抽屉联动：点选节点或连线，左侧代码自动选中对应那一行并滚动到视野中央。
- 检查器切换：先点连线再点节点，面板会正确切回节点（此前残留连线面板）。
- 模板画廊移到命令面板：「插入 Mermaid 模板…」，不再挤在编辑器工具栏。
- 修复「找不到编辑视图时静默失败」：现在会弹出提示，不再什么都不发生。

## 0.5.0 · 缩放、平移、多选

- 滚轮缩放（以鼠标为中心，0.25×–4×），右下角 `− 100% + 适配`，点百分比回到 100%。
- 空白处按住拖动 = 平移画布；不动就松开 = 取消选择。
- Shift+点击节点 = 加选/取消；Shift+在空白处拖框 = 框选多个节点。
- 多选后右侧属性栏变成「已选中 N 个节点」，可直接 **打包为子图** 或 **删除所选**；打包支持整组嵌套。
- 旧语法兼容：`A[未加引号的标签] --> B[另一个标签]` 这种写法现在能正确解析，B 不会再变成光秃秃的字母。
- 写回时仍然统一加引号（避免 `<br>` 与中文标点被吞）；若要保持原样式，先点「还原」再手工改。

## 0.5.3 · 方向与语法

- 工具栏新增「方向」下拉：从上到下 / 从左到右 / 从下到上 / 从右到左（写回为 `flowchart TB|LR|BT|RL`，`TD` 自动归一为 `TB`）。
- 解析器补齐常见 Mermaid 写法：链式 `A --> B --> C`、扇出 `A --> B & C`、`subgraph one["标题"]`、`A[x] --> B[y]` 行内定义、`class`/`classDef`/`style`/`click`/`%%` 原样保留。
- 代码抽屉里的改动会即时解析回画布；画布上的改动会即时写回抽屉与笔记。
- 框选结束后选框不再残留（`.pg-marquee.is-hidden` 之前漏了 `display:none`）。
- Shift 点选多个节点后右键：菜单显示「打包所选 N 个节点为子图 / 删除所选 N 个节点」，按选区处理，不再只取单个节点。

## 0.6.x · 模板画廊 2.0、导出、帮助、语言

- 模板画廊按「高频工作方式 / 决策和复盘 / 工程、产品、数据 / 策略与专门图」四类共 **32 个模板**，每张卡片：Pele 实时缩略图 + 名称 + 类型 + 一句说明 + 用途标签；顶部搜索框可按名称/类型/说明/标签过滤。
- 导出：工具栏 → 导出，支持 PNG（3× 位图）、SVG（自包含矢量）、PDF（单页无损 Flate）、复制 PNG、复制源码；默认保存到 `Pele 导出/`（设置里可改）。
- 帮助：工具栏 → 快捷键与帮助，列出全部手势、快捷键与当前语法覆盖范围。
- 语言：命令面板「切换界面语言（中文 / English）」或设置里的语言下拉；英文缺失的词条自动回落到中文。
- 语法守卫：代码抽屉里出现暂未覆盖的写法时，文本区上方提示「有 N 行写法暂未覆盖，已原样保留」，这些行会原样写回笔记，不会被吞掉。
- 版本提示：Obsidian 按 manifest 版本缓存插件代码，每次发布都要同时复制 `main.js / styles.css / manifest.json` 并 `reload`，否则看到的是旧代码。

## 0.6.5–0.6.8 · 真解析守卫 + 自包含导出

- 语法守卫改为调用 `window.pele.parse()` 真解析：`A[[[` 这类错误会显示「第 N 行语法错误（已暂停写回）」并**暂停写回**，改对后自动恢复；`class`/`classDef`/`click` 等暂未覆盖的行仍然原样保留。
- 模板卡片改用 `window.pele.supports(type)` 判断能力：当前 Obsidian 的 Pele 不支持该类型时显示「当前 Pele 不支持」并禁止插入。
- 导出重写为快照式（reverse SVG）：读取计算样式，把 `--pele-*` 与填充/描边/字体等约 23 个绘制属性内联到每个元素，剥掉 `class` 与失效的 `var()`，补背景矩形 —— 导出的 SVG 拿到任何地方都能独立打开。
- PNG 用快照按 3× 光栅化；PDF 改为无损 Flate（DeviceRGB）单页，不再是 JPEG 有损压缩。

## 0.7.x · 表单编辑器（饼图 / 甘特图）+ 中文报错

- 悬停按钮现在按图表类型分流：flowchart 进画布编辑器，`pie` / `gantt` 进表格表单编辑器，其他类型提示“还没有可视化编辑器”。
- 饼图表单：标题、显示数值开关、逐行「名称 / 数值」，右侧实时 Pele 预览，改动 260 ms 内写回笔记。
- 甘特图表单：标题、日期格式，逐行「任务 / id / 开始日期或 after 依赖 / 时长 / 分区」，自动补 id，按分区输出 `section`。
- 两个表单都有「还原」：丢弃本次改动，回到打开时的原文。
- Pele 的英文报错翻成中文：`Parse error on line 2: … Expecting … got …` → 「第 2 行解析错误：… 期望 … 却遇到 …」。

## 0.7.3 — 交互修复

- **代码抽屉不再压住属性面板**：抽屉挂到画布列（`.pg-canvas-wrap`）下，宽度与画布一致，属性面板始终可见；长行显式 `pre-wrap` + `overflow-wrap: anywhere`，不再横向溢出。
- **撤销真的能撤销**：`restore()` 现在同步代码抽屉、刷新语法提示，并在实时模式下重新写回笔记；键盘捕获层兜底 `Ctrl/Cmd+Z` / `Shift+Ctrl+Z` / `Delete`，不再依赖焦点落在哪个控件上。
- **悬浮按钮不再和 Obsidian 原生「编辑这个区块」打架**：按钮移到图表的**左下角**（原生控件在右上角），悬停自身按钮或原生按钮时不再重新定位；指针停在按钮上时不会被 240ms 定时器隐藏（消除"闪烁"循环）；代码块进入编辑态时自动隐藏。

## 0.7.4 — 抽屉真正改成上下布局

`.pg-code-drawer` 之前是 `display:flex` 但没写方向，默认是**横排**：语法提示条和代码框并排，提示条里的长 `code` 不换行，把代码框挤成一条竖缝（表现为"提示很长、看不到编辑器"）。现在显式 `flex-direction: column`，提示条 `flex: 0 0 auto` + 高度约 25px，代码框 `flex: 1 1 auto; min-height: 0` 独占剩余空间并横向铺满。

## 0.10.0 · 通用表单生成器框架（时间线 / 看板 / 四象限）

- 新增 `src/formSpec.ts`：`FormSpec` = 字段定义 + `parse`（可选，从现有源码回填）+ `generate`（值 → Mermaid 文本）。字段只有四种：`text / number / date / rows`，`rows` 用列定义描述表格。标签里的引号与换行由 `quoteLabel()` 统一处理。
- 新增 `src/builderModal.ts`：与图类型无关的通用弹窗——左侧字段/表格、右侧 Pele 实时预览、保存前先 `pele.render` 试渲染，失败就不写回并给中文提示。
- 首批接入三类：**时间线**（标题/分组/事件行）、**看板**（列 + 卡片，按列自动分组）、**四象限**（两轴/四象限/点坐标，坐标自动夹到 0–1）。
- 接入方式：`FORM_SPECS` 注册 + `detectKind()` 识别首行 + 往返测试（42/42）。新增一类约半天，不需要动弹窗代码。
- 已知边界：只做“生成/回填”，不做拖拽画布；`rows` 的列是固定定义，不支持运行时加列。

## 0.11.x · 思维导图、统一源码面板、保存闸门

- **思维导图大纲编辑器**：单根增删改、升降级带子树、注释保真、撤销边界、焦点恢复；多根时提示改用源码。
- **统一源码面板**：所有没有专用编辑器的类型共用；草稿、实时预览、语法校验、渲染闸门、未改动直接关闭。
- **保存前冲刷**：输入后 240ms 内点保存不会丢最后输入；实时校验不再抢选区。
- **parse 通过 ≠ 能渲染**：保存前补 `pele.render` 闸门；0.11.50 把判定收敛为 `decideSave`。
- **sequence 辅助**：只在源码面板追加 `participant` / 消息 / `Note`，不解析嵌套结构。

## 0.12.0 · 编辑安全、保存一致性、宿主契约（2026-11-13）

- **能力安全门槛**：`capabilityFor()` 增加 `safety: full | partial`。flowchart 用 `parseFlowchart().unknown`（解析器没认出、会原样保留的源码行），能映射时显示行号，映射不到显示“N 处”；mindmap 解析失败/多根判 partial。结构编辑器顶部出现“部分支持”横幅，可带着当前草稿转源码面板。
- **统一保存/关闭契约**：`SaveOutcome`（ok / conflict / failed）+ `decideCommit` 只负责保存闸门；`DirtyCloseGuard` 负责脏关闭询问，覆盖保存 / 放弃 / 继续编辑。五类编辑器统一失败文案，冲突或写盘失败时窗口保持打开。
- **Pele 契约可验证**：新增 `src/contract.ts`、`tests/contract.test.ts`（jsdom 只验证接口形状与 SVG 结构）和 `scripts/obsidian-pele-probe.js`（宿主内 supports/parse/render、节点与连线命中、内链、xychart）。npm `pele@1.13.0` 只是测试依赖，不代表宿主运行时版本。
- **入口加固**：源码模式与 Live Preview 两条路径都加销毁、模式切换、防重复挂载守卫；仍缺真实宿主自动化回归。
- **仅桌面端**：`manifest.json` 设 `isDesktopOnly: true`；窄窗响应式布局保留。
- **测试**：275 例 / 16 文件；新增 editSession、contract，editCapability 扩到 10 例。

## 0.12.2 · 双入口、连线状态与单条颜色（2026-11-13）

- **两个功能区入口**：`workflow` 图标只负责“编辑光标所在的 Mermaid 图”，新增 `layout-template` 图标打开模板画廊并在光标插入模板；原来的编辑入口保留。
- **快速预设与属性面板对齐**：拖线菜单从 5 个 Unicode 符号预设扩到 7 个，并改用真实线段小样（实线 / 虚线 / 粗线 / 箭头 / 双向 / 叉端 / 圆端）；每个预设都能在属性面板复现，面板不会再被菜单“少于预设”限制。
- **端点类型不再丢失**：属性面板把“线型 / 端点 / 方向”拆开，显式支持箭头、叉端、圆端和无端点；查看 `--x` / `--o` / `x--x` / `o--o` 时状态完整，改端点不再抹掉 `cross` / `circle`。
- **单条连线颜色**：属性面板新增取色器，默认继承源码 `linkStyle`；覆盖写成 `%% pele:color` + 合并后的 `linkStyle`（保留 `stroke-width` / `dash` / `fill`），删除或重排边后按当前边序重新映射，清除后回到源样式。
- **选中不遮本色**：选中连线只加描边和光晕，不再用主题强调色覆盖原 stroke；箭头 marker 不参与加粗。
- **测试**：288 例 / 18 文件；新增 `tests/edgeStyle.test.ts`（11 例）与 `tests/edgeColorRender.test.ts`（2 例，jsdom 实际渲染）。

## 0.12.3 · 建边选中、源样式、Esc 层级与面板视觉（2026-11-13）

- **建边后自动选中**：拖线并点预设后，新连线立刻成为当前选择，右侧直接显示它的线型、端点、方向和颜色，不再停留在节点属性。
- **源样式按 Pele 生效规则计算**：同一 `linkStyle` 索引后写的行会整体替换前一条；现在 `sourceStyle` / `sourceColor` 取最后一条非托管行，面板显示的颜色与画布一致，并补了“先红后线宽、先线宽后蓝、后写取消更早覆盖”的渲染回归。
- **色块显示实际颜色**：`cssColorToHex` 支持 hex、`rgb()/rgba()`、`hsl()`、百分比通道和常用命名色；能转 Hex 时色块与取色器一致，不能精确转换（如 `var()`、半透明、未知命名色）时色块仍显示实际颜色并标注“源码颜色”，不拿备用灰冒充。
- **Esc 真正的层级**：改为覆盖 Obsidian `Modal.onEscapeKey`（Modal 在构造函数里就把自己的 Esc 注册到 scope，后注册的处理不到）；0.12.3 的顺序为关浮层 → 取消选择 → 关闭编辑器，脏关闭仍走 `DirtyCloseGuard`；0.12.4 起在前面加“输入焦点”层，见下节。
- **属性面板视觉统一**：线型/端点改成与快速预设同款 SVG 小样 + 短文字；顶部增加“当前连线”组合预览；颜色区改为“默认 + 6 个常用色 + 自定义”；恢复按钮按状态显示“恢复源样式 / 恢复默认”；普通选中态用浅灰底 + accent 描边，紫色只留给“保存”等主操作。
- **测试**：295 例 / 19 文件（edgeStyle 13、edgeColorRender 3、color 4）。

## 0.12.4 · 输入框内 Esc 不再直接关窗（2026-11-13）

- **Esc 加输入焦点层**：`decideEscapeStep()` 把 Esc 定为“输入焦点 → 浮层 → 选择 → 编辑器”。焦点在 `input` / `textarea` / `contenteditable` 时，第一次 Esc 只 `blur()`，编辑器与选择都保留；后续 Esc 才关浮层、取消选择，最后一次才关闭并进入脏关闭守卫。
- **不改变提交语义**：属性面板文字框仍在 `change` / `blur` 时提交；退出焦点后这次修改进入模型并标 dirty，不会静默丢弃。
- **回归**：新增 `tests/escape.test.ts` 5 例；宿主验证输入框第一次 Esc 不关窗、脏路径第三次 Esc 弹“保存 / 放弃 / 继续编辑”、“放弃”不写盘。
- **测试**：300 例 / 20 文件。

## 0.12.5 · 精简入口、模板弹窗、甘特时间轴（2026-11-21）

- **删除重复入口**：左侧功能区只保留「插入 Mermaid 模板」；「编辑光标所在 Mermaid 图」仍可从命令面板、右键菜单和代码块铅笔进入，不再要求先把光标放进代码块。
- **模板弹窗可调大小**：默认 `min(1180px, 94vw)` × `min(820px, 88vh)`，右下角可拖到最小 620×420，松手把宽高比例写进设置，重开保持；内容区改成可滚动。
- **甘特解析按 Pele 字段规则重写**：先剥行首 `done/active/crit/milestone/vert`，再按 1/2/3 段判定“时长 / 开始+结束 / id+开始+结束”，不再把 `milestone, m1, 17:49, 2m` 解析成 id=milestone；无 id 的两段行保持两段，保存不再被补成三段。
- **时间轴与头部保留**：`dateFormat HH:mm` + `axisFormat %H:%M` 可写 `11:00`；`axisFormat`、`excludes`、`tickInterval`、`weekday`、`todayMarker` 等头部原样保留，不再被搬到最后。
- **表单辅助**：日期格式下拉含 `HH:mm`，选时间模式且 `axisFormat` 为空时自动补 `%H:%M`；表格新增“标签”列，列头区分开始 / after / 时长 / 结束；行内校验会提示时间格式不匹配。
- **按时刻生成**：可填固定间隔（起始 + 间隔分钟 + 条数）或时刻表（`12:00, 14:00`），每条给定时长，按当前分区生成多行；只负责拼行，跨天与时区不推断。
- **测试**：304 例 / 20 文件；`dataEditors` 15 例覆盖 milestone 标签、无 id `HH:mm`、单段时长、`axisFormat`/`excludes`/`todayMarker` 保留。
- **宿主状态**：当时 CLI 被沙箱挡住；甘特表单、日期格式下拉与带 frontmatter 的写回已在 0.12.6/0.12.7 宿主补验。

## 0.12.6 · 甘特日期格式下拉与坐标轴同步（2026-11-21）

- **日期格式改成自定义下拉**：保留手填，展开后每项右侧显示浅色说明（年-月-日 / 年-月-日 时:分 / 时:分（一天内排程） / 只写年份 / Unix 时间戳）。原生 `datalist` 在 Obsidian 里不显示右侧说明，所以改成“输入框 + 建议菜单”。
- **坐标轴格式即时同步**：选中 `HH:mm` 后 `axisFormat` 自动补 `%H:%M`，并立刻写回坐标轴格式输入框；提示文案与表格里“开始 / 时长 / 结束”的占位符同时切到时间制，不再需要重开表单。
- **不覆盖已有小时格式**：用户在坐标轴格式里已经写了含 `%H` 的格式时保持原样；日期制格式不自动加 `%H:%M`。
- **测试**：308 例 / 21 文件；新增 `tests/ganttFormats.test.ts` 4 例覆盖自动补 `%H:%M`、已有 `%H` 保留、日期制不补、选项值与说明齐全。
- **已知限制**：Pele 1.13 的甘特渲染器给所有任务条用同一个 `var(--_c)`，源码层没有按 `section` 改任务条颜色的语法；分组色不能靠 Mermaid 源码实现，留到外观层单独评估。

## 0.12.7 · 带 frontmatter / config 的甘特与饼图（2026-11-21）

- **识别提前**：`detectKind` 先跳过开头空行、`%%` 注释和 `---` … `---` 的 frontmatter，再读图表类型；带 `config` / `themeCSS` 的 `gantt` / `pie` 不再掉进源码面板。
- **头部原样保留**：`parseGantt` / `parsePie` 把 frontmatter 整段存进 `leading`，序列化仍放在关键字之前；保存只改任务行与顶层字段。甘特表单顶部提示“头部 frontmatter / config 原样保留；表单只编辑 gantt 任务行。”
- **测试**：310 例 / 21 文件；`dataEditors` 15 → 17，覆盖 frontmatter + gantt（标题、日期格式、milestone、themeCSS、numberSectionStyles 保留）与 frontmatter + pie。
- **宿主验收**：`E:/test/_probe-gantt.md` 的带 frontmatter 块可打开表单、提示正常；改标题保存后 frontmatter 8 行逐字节保留，任务行与 `tickInterval` 不丢。

## 0.12.8 · 外观独立层：CSS 变量皮肤与导出背景（2026-11-21）

- **皮肤不改源码**：新增 `src/appearance.ts`，5 套皮肤 `obsidian`（默认，不覆盖）/ `paper` / `ink` / `slate` / `warm`，每套 light/dark 两组 token；只写 `--pele-*` 颜色、边框、圆角和 `--pele-series-1..8`，不写字体，也不往 Mermaid 源码里加样式。
- **零特异性规则**：用 `:where(...) :where(svg.pele)` 命中 SVG，避免和 Obsidian 主题、Pele 主题 CSS 抢优先级；源码里的 `style` / `classDef` / `linkStyle` 仍然优先。
- **范围按真实影响命名**：`app` 给 body 加皮肤类，影响整个 Obsidian 窗口里所有 Pele 图；`editor` 只给插件弹窗加类。默认 `obsidian/app` 不挂类、不写变量，完全跟随宿主。
- **设置页**：新增“外观（只改 CSS 变量）”与“导出”区；皮肤、范围、PNG/SVG/复制 PNG 的 1/2/3/4×、背景（皮肤 / 白色 / 透明）。PDF 固定 2×，透明映射白底。
- **导出背景三处一致**：快照里的背景 rect 加 `data-pele-export-bg` 标记；透明时删除它并让 Canvas 用 alpha，白底时重加矩形；SVG 序列化保留 XML 声明。
- **宿主前置验收**：Obsidian 主题会给每个 `.mermaid` 容器声明 `--pele-*`，body 级变量不穿透，所以规则必须命中 `svg.pele`；宿主实测 `paper` 的 app/editor/dark 计算值、源码显式样式优先、PNG 3×/4×、透明/白底、复制 PNG 与 PDF 均通过。
- **测试**：314 例 / 22 文件；新增 `tests/appearance.test.ts` 4 例覆盖零特异性、token 白名单、范围清理、透明/白底背景与 XML 声明。
- **已知限制**：`app` 是应用级影响；皮肤不写进 `.md`，换机器/换主题后回宿主外观，只有导出会烘焙 computed style；frontmatter `themeCSS` 在当前宿主未生效；甘特仍不支持 section 分组色；节点色序列与自定义配色预设留到 0.13.0。

## 0.12.9 · 两个 P2 修复：PDF 固定 2× 与外观清理（2026-11-21）

- **PDF 固定 2×**：`src/export.ts` 新增 `PDF_SCALE = 2` 与 `PdfExportOptions`（只含背景）；`exportPdf` 不再读 `options.scale`，外部不能再传 4× 改变 PDF。新增 `tests/exportPdf.test.ts`，用旧形状 `scale: 4` 调用，断言实际仍按 2× 生成（100×50 → 200×100，MediaBox `[0 0 150 75]`）。
- **外观清理统一**：`src/appearance.ts` 新增 `EDITOR_CONTAINERS` 与 `clearAppearanceArtifacts()`，切回 `obsidian` 和 `disposeAppearance()` 都清 body 类、三类编辑器容器类与 `#pele-editor-skin-styles`，不再留下陈旧皮肤状态。
- **测试**：316 例 / 23 文件；`appearance` 4 → 5 例（切回默认与 dispose 各断言三处清理），新增 `exportPdf` 1 例；`tests/stubs/obsidian.ts` + `vitest.config.ts` alias 提供运行时 stub。
- **宿主验收**：0.12.9 已部署 `E:\test`，注入 body 类、弹窗类和 style 节点后 `plugin:reload`，三者全部清理；设置页切皮肤即时清理与宿主内 PDF 重导未点验，由单测覆盖。
- **仍待做**：5 套皮肤 × light/dark × flowchart/pie/gantt/mindmap 的宿主截图验收；`ink` 浅色系列 `#bbb` 在 `#f4f4f4` 上对比度偏低，需实际图表可读性评审。


## 0.19.6 · 甘特多标签编辑（2026-11-26）

- **缺口**：0.19.5 的标签单元格是单选（`src/dataEditors.ts:554-565`，只取 `row.tags?.[0]`，change 时替换成 `[select.value]`）。源码里的 `done, crit` 在表单里只显示 `done`，改成 `active` 保存后 `crit` 被静默丢弃。Pele 的 `D:/AIH/OAI/_pele/src/diagrams/gantt/db.ts:162-164` 会连续应用多个标签，`done/active/crit/milestone/vert` 是独立布尔；parse/serialize 本来就保留全部标签，缺的只是表单编辑层。
- **实现**：`src/dataModel.ts` 新增 `normalizeGanttTags`（trim/小写/合法/去重保序）、`toggleGanttTag`（非法忽略，有则删无则追加）、`ganttTagLabel`（空 `—`、单个标签、多个 `首个 +N`）。`src/dataEditors.ts` 把标签下拉换成按钮 + 行内 `.pg-tag-editor` 复选面板（5 个 checkbox，change 调 `toggleGanttTag`、刷新按钮并 `touch()`）；点面板外关闭，`renderTable/buildBody/onClose` 清面板。标签按钮有 `aria-haspopup`/`aria-expanded` 和完整 title。
- **Esc 分层**：document/panel 的 keydown 都抢不到 Obsidian Modal 的 scope，最终覆盖 `DataEditorModal.onEscapeKey(event)`：面板开时 `preventDefault()` 只关面板，否则 `this.close()`。宿主验证第 1 次 Esc 只关面板、第 2 次关表单；点面板外也只关面板。
- **测试/构建**：新增 `tests/ganttTags.test.ts` 5 例（normalize/toggle/label/parse+serialize 保留 `done, crit`）。全量 **511 例 / 44 文件**，tsc 干净。`main.js` **482,468 B** / `FDD06E3633FFA3D2F1B2B502DE9CF243FA1539DC032F813DD293C453525704E1`；`styles.css` **60,323 B** / `28C11FD9DCBB2C979CFDD95450A930A4E75CE45590D663F0A5F75690A827DA70`；`manifest.json` **403 B** / `BC326875CED26CAF776F9195DFB119AD48FB139BEE9FFDC3C7BA9460DEABBE87`。已部署 `E:\test`，三文件哈希一致；旧部署备份 `_backup/test-vault-0.19.5`。
- **宿主验收**：`_probe-gantt-tags.md` 第一块 `完成关键 : done, crit, t1, 2026-11-01, 2d`、第二块 `进行关键 : active, crit, t2, 2026-11-03, 2d`；按钮回显 `done +1` / `active +1`，title 为完整列表；第一行勾选 milestone 后按钮 `done +2`，保存只改该行为 `完成关键 :done, crit, milestone, t1, 2026-11-01, 2d`，第二行未动；重开回显 `done +2` / `active +1`。截图 `_probe/gantt-tags-0196.png`。
- **边界**：标签组合仍是 Pele 原生语义，多个布尔同时生效时颜色/状态优先级由 Pele 决定；插件只保证不丢标签。面板是编辑器 UI 状态，不写源码、不进撤销历史；未重跑真实触控、IME 与其他图表。

## 0.19.5 · timeline 纯时期保真（2026-11-26）

- **缺口**：Pele 的 timeline 用单独一行 `2023` 表示 period，用 `2024 : 事件` 表示事件。旧表单生成时用 `row.text || "事件"` 兜底，用户只改标题或其它行，原来的 period 会被写成 `2023 : 事件`，语义从“只有时间的节点”变成事件。
- **实现**：`D:/AIH/OAI/pele-editor/src/formSpec.ts` 的 timeline 行生成先取非空 `text` / `extra`：两者都空只写日期；有事件保留 `日期 : 事件`；只有补充没有事件时写 `日期 : 事件 : 补充`。行字段提示同步说明“事件留空时写为只有时间的节点（period）”。
- **不变**：方向字段、`accTitle`/`accDescr` 与内部 `%%` 注释回退、保存/撤销契约、其他图表都不动。
- **测试/构建**：`formSpec` 新增 2 例（裸时期往返 + Pele `parse()` 不抛；只有补充时保留事件占位）。全量 **506 例 / 43 文件**，tsc 干净。`main.js` **478,449 B** / `BFE40BCBD0BA581298A958E84D37CF45AD5A46AAE841B113FDB878429BFA6E52`；`styles.css` **59,545 B** / `A921DC87AFD16485FDD661464111CB9EECF53695F20B93428FC904A5C4677470`；`manifest.json` 403 B / `B2A6715880A9084189063194005603EC5FDD2D30CAB67FF288B626F1E070D22D`。已部署 `E:\test`，三文件哈希一致。
- **宿主验收**：`E:/test/_probe-timeline-period.md` 第一块含 `2023`、`2024 : 立项`、`2025`；只改标题保存后两个裸时期仍是裸行，没有被写成 `2023 : 事件` / `2025 : 事件`；预览 `svg.pele.pele-timeline` 文本为 `阶段验收 0.19.5 早期 2023 2024 立项 后期 2025`。
- **边界**：没有新增“时期/事件”类型列，用“事件留空”表达 period；通用表单仍会规范化缩进与区域顺序，不承诺未改保存逐字节相同；只有补充没有事件时仍写“事件”占位。

## 0.19.4 · 程序化滚动不再当成用户滚动（2026-11-26）

- **P2 根因**：0.19.3 的 textarea `scroll` 监听无条件写 `lastUserScrollAt`，但 `sync(true)` 的自动居中和 `settleFocusLine()` 的最小滚动也直接写 `area.scrollTop`，同样触发 `scroll`。选中节点后 200ms 内缩窄窗口时，延迟的 settle 可能把这次程序滚动误判成用户滚动并跳过避让，定位条仍可能被裁切；§48.4 没覆盖这个紧邻选择的时序。
- **宿主复现**：`_probe-softwrap-0192.md` 选中 D→E 后立即 600→500 + resize，等 340ms 仍是 scrollTop 173、band 721–776、area 662–766.5、`bandVisible:false`；再 resize 一次才到 190 / 704–759 / 可见，证明第一次 settle 被跳过。
- **为什么不做 expected 值匹配**：曾记录 expectedProgrammaticScrollTop 再比对，宿主仍失败；布局变化本身也会触发 `scroll`，无法可靠反推“这次是谁滚的”。最终改成只认明确用户输入。
- **实现**：新增 `src/editor/scrollIntent.ts`（`markUser()` / `lastUserAt` / `isRecentUser(200ms)`）；`drawer.ts` 的 `scroll` 只调 `positionFocusLine()`，在 `wheel`（passive）/ `touchstart`（passive）/ `pointerdown` / `keydown` 时才标记；`applyScrollTop()` 只 clamp 后赋值，不再登记预期值。
- **测试/构建**：新增 `scrollIntent` 1 例；`drawerFocusLine` 增至 4 例（scroll 不算用户、wheel 才算）。全量 **504 例 / 43 文件**，tsc 干净。`main.js` **477,964 B** / `BF8683979A182227E9DF3AB0BF3532BA4D5F4B336779AB0C4B7F3B43C9ADA1F8`；`styles.css` **59,545 B** / `A921DC87AFD16485FDD661464111CB9EECF53695F20B93428FC904A5C4677470`；manifest **403 B** / `847330BAD4700B093CBFE73A6400B3C7F2CD014A5AE908E8A403C2C2EB89A297`。已部署 `E:\test`，三文件哈希一致。
- **宿主验收**：选中 D→E 后立即 600→500 + resize，等 340ms：scrollTop 190、scrollHeight 318、clientWidth 214、band 704–759、`bandVisible:true`；手动滚轮 + scrollTop 80 后再缩到 450，scrollTop 仍 80，未被 settle 抢回。
- **边界**：用户输入后 200ms 保护窗保留；“明确输入”只覆盖 wheel / touchstart / pointerdown / keydown，真实触控板惯性、IME 与所有平台键盘布局未重跑；不改 Mermaid 源码、保存/撤销契约与定位条几何。

## 0.19.3 · 源码定位条自动纵向避让（2026-11-25）

- **边界规则**：定位范围本身高于 textarea 可视高度时无法完整展示，固定显示范围起始处，避免上、下越界调整来回拉扯；用户主动滚动或拖抽屉高度期间不抢滚动。
- **纯函数**：新增 `src/editor/focusLineScroll.ts` 的 `focusLineScrollTop()`，按 `scrollTop/clientHeight/padding/contentTop/height/maxScroll` 返回最小调整；完整可见返回 `null`，超高范围直接取 `clamp(contentTop,0,maxScroll)`，其余只处理上/下越界并夹取。
- **drawer 接入**：窗口/抽屉宽度变化后 160ms 防抖重测；拖动抽屉期间不 settle，`pointerup/pointercancel` 后按需调整；textarea `scroll` 只更新时间戳并重绘，不反向改 `scrollTop`；`focusSelection` 的居中滚动也按 viewport 计算，超高时滚到范围起始。
- **测试/构建**：新增 `focusLineScroll` 7 例；全量 **502 例 / 42 文件**，tsc 干净。`main.js` **477,249 B** / `2F2057193C0C90DDBFA10667B3B49CB7D5EB2F2BAAA9FC9DED97294E2B4667EA`；`styles.css` **59,545 B** / `A921DC87AFD16485FDD661464111CB9EECF53695F20B93428FC904A5C4677470`；manifest **403 B** / `5107D53ACFFE85860099286CFE36D6D1E22C11575081E737AFF15E6BD533A495`。已部署 `E:\test`，三文件哈希一致。
- **宿主验收**：正常选 D→E 时 band 702–737；modal 缩到 600px、textarea clientWidth 517→314 后 scrollTop 自动 112→132.5，band 701.5–736.5 完整可见。超高范围图在 400px 下 band height 176 > viewport 84，contentTop=scrollTop=43，band top 锚定 textarea top + padding 8，底部越出但不再上下调整。
- **边界**：只处理纵向滚动；用户主动滚动后 200ms 内不自动调整；拖抽屉只覆盖 pointer 事件，真实触控/IME 未重跑；不改 Mermaid 源码、保存/撤销契约与图表类型。

## 0.19.2 · 源码条软换行修复与视觉打磨（2026-11-25）

- **复现**：6 行长链流程图第 2–5 行每行 50–70 个中文字符。选中 D→E 时旧条 top 722.6，镜像实测目标行 top 786（delta -63.4px）；目标行软换行后 35px，旧条只有 20.15px；滚到底部时旧条完全移出 textarea。
- **镜像测量**：`src/editor/drawer.ts` 不再用“逻辑行号 × lineHeight”，而是复制 textarea 的字体、字距、行高、缩进与 `pre-wrap` 规则到离屏 div，用 span 包住目标逻辑行量 `offsetTop/offsetHeight`；band 的位置和高度都用这组值。`focusSelection` 的居中滚动也用同一组值，软换行下的第二行不会被裁。
- **为什么没换 CodeMirror**：独立视图会引入 focus、选区、IME、undo、关闭生命周期的新风险；镜像约 40 行，保留原 textarea，输入/保存/撤销契约不变。
- **淡入**：`pg-focus-line-in 140ms ease-out`；`prefers-reduced-motion: reduce` 下 `animation: none`。
- **mindmap**：子级投放从纯 hover 背景改成 7% accent + hover，保留 3px 左条并加 1px accent 内描边；落点判定、autoExpand 与模型不变。
- **测试/构建**：`drawerFocusLine` 3 例（新增软换行测量）、`uiTokens` 14 例（淡入 + drop tint）；全量 **495 例 / 41 文件**，tsc 干净。`main.js` **474,077 B** / `F5D2C95E6917155E44DD201F73A026E8D81A5B15A2A1829981EC772FB353E07D`；`styles.css` **59,545 B** / `A921DC87AFD16485FDD661464111CB9EECF53695F20B93428FC904A5C4677470`；manifest **404 B** / `34ACF362EF0EF63C63C5AB868425A8C79CA48C827EA49D06367FCADCBA42C836`。已部署 `E:\test`，三文件哈希一致。
- **宿主验收**：D→E 修复后 band 705–740、height 35、镜像 delta 0，`scrollTop=109`；窄抽屉 clientWidth 234 时 band 宽 210、height 55、delta 0；手动滚回顶部 band 同步下移 113px；no-preference 下淡入 0.14s、宿主 reduced-motion 下 none；深色 15% 蓝底 + 3px 蓝边。mindmap inside 连续 4 次 dragover 稳定，7% 背景 + 1px 内描边。截图 `_probe/softwrap-fixed-0192-v2.png`、`_probe/softwrap-fixed-dark-0192.png`、`_probe/mindmap-inside-0192.png`。
- **边界**：已选中后只缩窄抽屉、不重新选择时，条会重测宽度但不会自动重居中，底部可能被裁约 13px；根因是抽屉固定高度 + `overflow:hidden`，而 `scrollTop` 未随软换行后的条高同步，后续按需做最小滚动调整，不用 `scroll-margin`/`contain:layout`/宽度阈值。真实鼠标拖拽/触控、IME 未重跑，已列入 HANDOFF §47.6 的后续 P2/P3。测试笔记未保存，可留样例。

## 0.19.1 · 窄窗避让、mindmap 落点线、源码定位高亮（2026-11-25）

- **窄窗属性栏避让**：`src/editor/modal.ts` 的同一断点 resize 不再直接 return；属性栏 open 时延迟 `fitSelectionAroundInspector(true, true)` 重算。`refresh()` 在 selection 原因、属性栏 open、非 wide 布局下也走同一条 refit；refit 不覆盖首次打开的 pan 备份，关闭面板仍能恢复。
- **mindmap after 落点线**：新增纯函数 `lastVisibleInSubtree(doc, id, collapsed)`，沿可见子树找到最后一个节点。dragover 的 after 标记从目标行移到该行，并用目标输入框左边界减 marker 行左边界写 `--pg-drop-left`，线缩进到最终层级；inside 仍用整行虚线框 + 左侧内阴影。drop 仍调用 `moveNodeRelative(..., "after")`，模型不变。
- **flowchart 源码定位高亮**：`src/editor/drawer.ts` 在 textarea 后加只读 `.pg-code-focus-line`，按 anchor 的起止行、padding 与 lineHeight 定位；输入、关闭抽屉或 typing 时隐藏，textarea 滚动时重定位。选区、光标与保存逻辑不变，高亮层 `pointer-events:none`。
- **测试/构建**：`mindmapMoveRelative` 7 例（新增 2 例覆盖子树最后可见行与折叠边界）、新增 `drawerFocusLine` 2 例。全量 **493 例 / 41 文件**，tsc 干净。`main.js` **470,836 B** / `78CE64F0ACC6843AAF8F863EA28C14BA5EFD538798C7FE11700236406CA1B61D`；`styles.css` **59,234 B** / `2A78914EF6DD0FF430B0FA27FCB096E04B072FBEAA5C486BEEEA617E0200001B`；manifest 402 B / `72825E7BBCA67278E382C100D6B6DA7E398D8227D026628E5A8BD21C5A8DBCD3`。已部署 `E:\test`，三文件哈希一致；reload 前先 `await app.plugins.loadManifests()`。
- **宿主验收**：600px narrow 属性栏打开时选中节点 C 右边界 248.4 < 面板左边 268.4；切选 A 后 `overlap:false`，500px tiny 与 450×620 也完全可见。mindmap 把“文档”拖到“前端”下沿，落点线出现在最后可见行“测试”下沿、`--pg-drop-left:60px`，放下后文档在整个前端子树之后，撤销恢复。flowchart 选中边 A→B2 时 textarea 选区 66–76（第 5 行），未聚焦时高亮条 `startLine:"4"`、3px 左条 + 15% 蓝底。截图 `_probe/narrow-refit-0191.png`、`_probe/mindmap-drop-after-0191-fixed.png`、`_probe/source-band-0191-final.png`。
- **边界**：窄窗只测 600/500/450 三档；mindmap 真实鼠标拖拽仍只验合成 drag 事件；源码条只覆盖 anchor 起止范围，不解析跨多行节点定义。不改 Mermaid 源码模型、保存/撤销契约与图表类型。

## 0.19.0 · timeline 方向与保真兜底（2026-11-25）

- **方向字段**：`TIMELINE_SPEC` 顶部新增“方向”下拉：自动（默认） / LR（从左到右） / TD（从上到下）。显式 LR/TD 写回首行；自动保留源码原来的 `timeline`，不额外补方向。
- **回退边界**：只接受 `timeline`、`timeline LR`、`timeline TD`；`timeline sideways` 等未知方向退回源码。含 `accTitle`/`accDescr` 或内部 `%%` 注释的 timeline 也退回源码，因为当前模型无法安全往返这些行。
- **kanban 旁路**：解析时跳过 `accTitle`/`accDescr`，不再把它们当成卡片；遇到这类行仍走源码回退。
- **实现**：`src/formSpec.ts` 增加 direction 字段与首行生成；`src/editCapability.ts` 的 `FORM_ADVANCED_SYNTAX` 对 timeline 保留注释参与检测，并把匹配对象改成 `entry.text.trim()`，缩进的 `accTitle` 不再漏判。
- **测试/构建**：新增 formSpec 3 例、editCapability 2 例；全量 **489 例 / 40 文件**，tsc 干净。`main.js` **466,967 B** / `C0ED88821AFE657923E82734EE0C9FF457CCB5398999C7F4EB5325375EA4172B`；`styles.css` **58,493 B** / `8D2072930776ABA15B24760EE50625C300E2D86990138CB65C70685DACADFD80`；manifest 402 B / `007BB45F0E87051388BE3606984973CAF690240C574D13907824BC18EF0983F8`。已部署 `E:\test` 并校验哈希。
- **宿主验收**：`_probe-timeline-019.md` 第一块 TD 预览纵向（viewBox 528×236，日期 x 固定、y 递增），改标题后首行仍 `timeline TD`；第二块 LR 保存后首行 `timeline LR`，重开回显 LR，切回自动后首行 `timeline`；无修改直接保存，文件 SHA256 前后一致；`accTitle`、内部注释、kanban `accTitle` 三块都打开源码面板并提示。截图 `_probe/timeline-019-td.png`、`_probe/timeline-019-form-td.png`。
- **边界**：timeline 内部注释仍不能进表单；方向只支持 LR/TD/自动；真实触控、IME 未覆盖。

## 0.18.4 · mindmap Alt+↑/↓ 同级移动（2026-11-24）

- **触发**：焦点在思维导图节点输入框内，单独按 Alt+↑ / Alt+↓ 在**同一父级内**换位；普通方向键仍移动文本光标，Alt+Shift/Ctrl/Meta 组合与按住 `repeat` 都不处理。
- **判定**：新增 `src/editor/mindmapShortcuts.ts` 的 `siblingMoveDirection(key, modifiers)`，只对 `ArrowUp/ArrowDown` 且 `altKey && !ctrlKey && !metaKey && !shiftKey && !repeat` 返回 `-1/1`，其余返回 `null`。纯函数，便于把“输入框光标优先”的边界固定下来。
- **移动的是焦点节点**：`moveSelected(direction, id = this.selected)` 接受事件来源的节点 id，避免 input 还聚焦、`selected` 未同步时移错节点；移动后 `afterEdit(id)` 标脏、压历史、恢复焦点。
- **界面**：工具栏下增加第二行提示 `Alt+↑/↓ 移动同级；单独方向键仍在输入框内移动光标。`，中英文同步。
- **测试**：新增 `tests/mindmapShortcuts.test.ts` 5 例，覆盖 Alt 映射、普通方向键、Ctrl/Meta/Shift、repeat、非方向键；全量 **485 例 / 40 文件**。
- **构建**：`main.js` **465,534 B** / `7726B0DC120477FC1CB9E789FADD0F747E2CD8D7A9C9854CE8BDDA3F1B937267`；`styles.css` **58,493 B** / `8D2072930776ABA15B24760EE50625C300E2D86990138CB65C70685DACADFD80`；manifest 402 B；已部署 `E:\test` 并校验哈希。
- **宿主验收**：`_probe-mindmap-alt.md` 6 节点，合成事件下 Alt+Down 把“前端/后端”换位并保持焦点、Alt+Up 恢复；普通 ArrowDown、Alt+Shift+Down、repeat 都不移动，根节点 Alt+Up 不变，撤销恢复原顺序。真实键盘用 `AttachThreadInput` 抢回前台后 `SendKeys` 触发 Alt+Down/Up，顺序同样换位并恢复。
- **边界**：不支持方向键导航（在节点间移动焦点）；repeat 被忽略，长按不会连续移动；真实键盘只点验 Alt+Down/Up 各一次，未覆盖 IME 组合输入、不同键盘布局、真实触控；测试笔记未保存。

## 0.18.3 · mindmap 多行粘贴（2026-11-24）

- **行为**：把多行剪贴板文本粘贴成**所选节点的子分支**，追加到现有子级之后，当前节点文字不覆盖，选中移到第一个粘贴节点；单行粘贴保持浏览器原生输入。
- **映射**：缩进决定层级（tab=4，先减去所有节点行最小缩进，再按相对缩进栈挂到前一个节点，输出用当前 `doc.unit`）；空行忽略；`%%` 注释附着下一个节点、末尾注释附着最后节点；`::icon(...)`/`:::class` 附着前一个节点；Markdown 列表前缀与 `1.`/`1)` 去掉；`前缀[标签]`/`前缀((标签))`/`前缀{{标签}}` 保留 prefix 与形状，只有“前缀不含空白”才按 Mermaid 形状解析；首行 `mindmap` 跳过。
- **实现**：`src/mindmapModel.ts` 新增 `pasteOutline(doc,parentId,text)` 与 `PasteOutlineResult`，内部 `visualIndent`/`stripPastedMarker`/`parsePastedNode`；`src/mindmapModal.ts` 在每行 input 监听 `paste`，剪贴板非空行 <2 时放行原生输入，否则 `preventDefault()`、提交当前文字编辑并追加子树；工具栏下有 `.pg-mm-paste-hint`。
- **测试/构建**：新增 `tests/mindmapPaste.test.ts` 8 例，覆盖缩进/列表/tab/空行/复选框/形状前缀/`%%` 与 `::icon` 附着/跳过 `mindmap`/粘到根/无结果不改源；全量 **480 例 / 39 文件**。`main.js` **464,567 B** / `F0E4DB9449E310DC3DD141BBB145F39F0437F179A98ADE9AE6D93DCD4F45316D`；`styles.css` **58,493 B** / `8D2072930776ABA15B24760EE50625C300E2D86990138CB65C70685DACADFD80`；manifest **402 B** / `A4D3B5C21C54569E3F4FF7D5CA018003C1ACCA0E8AF19B8B25BB7753C79A74EB`。已部署 `E:\test`，旧部署备份 `_backup/test-vault-0.18.2`。
- **宿主验收**：`_probe-mindmap-paste.md` 在“前端”行粘贴六行（`%% 分支说明` / `- 小程序[小程序]` / 子项注释 / 微信 / 支付宝 / `- 移动端`），事件被 preventDefault，大纲新增“小程序（微信、支付宝）/ 移动端”作为前端子级，注释进入源码但不成为节点；保存后层级与注释位置符合预期。
- **边界**：只追加为子级，不提供“替换当前分支/插入为同级”；缩进按文本列数，不读 Markdown 列表层级；不承诺 frontmatter/完整 Mermaid 源码粘贴；宿主用合成 ClipboardEvent，未测真实系统剪贴板/触控，撤销沿用现有历史但未单独点验。

## 0.18.2 · mindmap 复制分支的预览高亮修复（2026-11-24）

- **问题**：复制分支保留 Mermaid prefix 后，原节点与副本可能同标签、同 `data-id`；`mindmapModal.ts` 的 `syncPreviewSelection()` 原先按标签文本找第一个 SVG 元素，选中副本里的“构建工具”会高亮到原分支。
- **修复**：`src/mindmapModel.ts` 新增 `previewTarget(doc,id)`，返回 `key = prefix || label` 与同名出现序号；`src/mindmapModal.ts` 改用该序号从 `g.pele-node[data-id]` 中取对应元素，根节点用 `.pele-root`。不改 Mermaid prefix，不改 Pele SVG。
- **测试/构建**：新增 `tests/mindmapPreviewSelection.test.ts` 2 例（jsdom + npm Pele），覆盖副本子节点/副本根的序号、同名 `data-id` 两组、根节点定位与未知 id；全量 **472 例 / 38 文件**。`main.js` **459,989 B** / `AA5048941DE6B885866A299B5C1F90A7619B23BF59627142B099E3B49F082F02`；`styles.css` **58,388 B** / `DB9F8D8E44DB07595EBD868BC0F8745BE723E0194AF302C8F947D7C2F400B88F`；manifest **402 B** / `C611F9727BFF2765F171EFCBFC927BA6A1CF2151F235D78C837FF8C5B698F1C7`。已部署 `E:\test`，旧部署备份 `_backup/test-vault-0.18.1`。
- **宿主验收**：0.18.1 先复现“选中副本子节点却高亮第 1 个（原节点）”；0.18.2 同一场景 `copyIndex 4 / origIndex 1`，两边都是“构建工具”，选中原节点时回第 1 个，测试笔记未保存、仍 356 B。
- **边界**：只修预览高亮；源码里的重复标签/重复 `data-id` 仍在，若以后要稳定唯一 id 需单独评审改写 prefix 的影响。多行粘贴由 0.18.3 补上；方向键导航、Alt+↑/↓ 仍未做。

## 0.18.1 · mindmap 复制分支（2026-11-24）

- **复制分支**：工具栏在“添加同级”后新增按钮；选中非根节点后可用。复制子树全部换新 id，插入原节点之后并选中副本根；复制根标签追加当前语言的“副本”（英文 copy），子节点标签保持。复制根前的分区注释不复制，子节点注释与 `::icon` directives 保留。
- **Mermaid id 保真**：复制节点保留原 prefix，因此源码写成 `前端(前端 副本)`；同一图里可能出现重复 `data-id`，Pele 不合并节点。若以后需要全局唯一 id，要单独评审改写 prefix 对内链/样式的影响。
- **边界**：只复制非根节点；不提供自定义后缀 UI，默认后缀取当前语言（中文“副本”/英文 copy）；多行粘贴、方向键导航、Alt+↑/↓ 仍未做。
- **测试/构建**：新增 `tests/mindmapDuplicate.test.ts` 6 例，全量 **470 例 / 37 文件**；`main.js` **459,188 B** / `9E0AC1487BB82157F59CEBFD57EFB4AC09ECA5821CFDD892F26B52B85A57A7F5`；`styles.css` **58,388 B** / `DB9F8D8E44DB07595EBD868BC0F8745BE723E0194AF302C8F947D7C2F400B88F`；manifest **402 B** / `D887209F2F83F47135211C2B9AA76EF221A1772324E0680EA9D9CC6A38026E43`。已部署 `E:\test`，旧部署备份 `_backup/test-vault-0.18.0`。
- **宿主验收**：`_probe-mindmap-018.md` 三层图 10 行，选中“前端”后复制，行数 10→13，副本 id m21–m23，选中 m21；保存后源码为“前端 / 前端 副本 / 后端 / 文档”。


## 0.18.0 · mindmap 折叠全部/展开全部与同级移动（2026-11-24）

- **折叠全部/展开全部**：工具栏新增两个按钮。折叠全部只收起有子级的后代，默认排除根，保留顶层分支可见；展开全部清空折叠集合。两者都只改编辑器内的视图状态，不写 Mermaid 源码、不标脏、不压历史。选中节点若被折叠隐藏，会回退到从根往下第一个被折叠的祖先；单节点小三角折叠也走同一规则。
- **同级上移/下移**：工具栏新增两个按钮，只允许在同一父级内换位；子树随节点整体移动。移动后标脏、压历史、重渲染并聚焦；根节点、首节点上移、末节点下移使用原生 `disabled`。禁用按钮不再有 hover 反馈。
- **没有 Alt+↑/↓**：节点文字在输入框里编辑，某些平台会把 Alt+方向键用于光标/文本导航；先保留可发现的按钮入口，等真实宿主按键验收后再决定是否加快捷键。
- **测试/构建**：新增 `tests/mindmapSiblings.test.ts` 8 例，覆盖根/首尾边界、上移保子树、下移换序与缩进往返、边界不产生改写、`branchIds` 根/叶子、`includeRoot`、折叠选中回退、未知 id。全量 **464 例 / 36 文件**；`main.js` **457,419 B** / `C16E4B779409C39679E20DBDEC70CF79F61F697AF205A70509991E7526E002B4`；`styles.css` **58,388 B** / `DB9F8D8E44DB07595EBD868BC0F8745BE723E0194AF302C8F947D7C2F400B88F`；manifest **402 B** / `5FC9968A346489C65CB261FDD42833D6315A89CDAA240786671E83C9A898371A`。已部署 `E:\test`，旧部署备份 `_backup/test-vault-0.18.0-pre`。
- **宿主验收**：`_probe-mindmap-018.md` 三层图打开后 10 个节点全可见；折叠全部后 6 个二级隐藏、根与 3 个顶层可见、标题无脏点；展开全部恢复；选中二级节点后折叠父级，选中上移到父级；下移“前端”后顺序变“后端 / 前端 / 文档”并出现脏点，撤销恢复顺序且文件未保存。
- **边界**：折叠状态关闭即丢失；同级移动不跨父级；Alt+↑/↓、多行粘贴、方向键导航留后续评估；分支复制已由 0.18.1 补。


## 0.17.2 · xychart 配置保真与预设大小写（2026-11-24）

- **保留行尾注释**：`xychartConfig` 新增 `splitComment()`，改 `plotColorPalette` 或 `showTitle/showLegend/showDataLabel` 时只替换键值，`# 演示时隐藏` 与 `# 手写两色` 原样保留；引号内的 `#` 不计为注释，行首或空白后的 `#` 才算。
- **预设大小写统一**：8 个颜色值与内置预设一致即识别为预设，大小写不敏感；4 色、9 色或值不一致仍回显 `custom`。实现、测试和文档统一为这一契约。
- **文档与元数据**：README 的结构化编辑范围补 xychart，路线图把 xychart 从 0.16.x 候选移出；`manifest.json` 描述补“四象限、XY 图表单”，`package.json` 描述改为通用 Pele-native Mermaid editor。
- **测试/构建**：`xychartConfig` 14→16 例，全量 **456 例 / 35 文件**；`main.js` **454,250 B** / `456B1E1A913BC694DED4B3D2C5E5679B95286F941DF8F73D770F9553EBD5DCD0`；`styles.css` 58,373 B / `DCF70518…`（未变）；manifest 402 B / `8A5D505F…`。已部署 `E:\test`，旧部署备份 `_backup/test-vault-0.17.2-pre`。
- **宿主验收**：`_probe-xychart-fidelity.md` 块 1 改经典配色与标题显示后，两处行尾注释都在；块 2 的 8 色大写列表回显 classic，未改保存前后 SHA256 一致。
- **边界**：只保留键值行尾注释，不做通用 YAML 注释搬家；内联 config 仍整块保留并禁用字段；预设颜色固定，不随五套皮肤变化。


## 0.17.1 · xychart 配色与显示设置（2026-11-24）

0.17.0 的结构表单落地后，按用户要求继续补 Pele 原生配色与显示开关；只写源码配置，不新增插件私有外观存储，不改渲染后的 SVG。

- **配色**：表单底部“配色方案”为 跟随主题（默认）/ 经典 / 冷色 / 暖色 / 柔和 / 自定义（保留现有）。预设只写 `config.themeVariables.xyChart.plotColorPalette`，值为双引号包住的 8 个颜色；Pele 渲染成 8 个 series 槽，第 9 个系列回到第 1 色。0.17.1 时手写 4 色/9 色/大小写不同都回显 custom；0.17.2 起 8 色值与预设一致即识别（大小写不敏感），4/9 色仍回显 custom，选 custom 不改写。
- **显示设置**：标题、图例、数值标签三个下拉，均为 默认 / 显示 / 隐藏；分别只写 `config.xyChart.showTitle` / `showLegend` / `showDataLabel`，默认不写键。其它 `width/height`、x/y 轴开关、`config` 其他键原样保留。
- **内联 config 回退**：遇到非空内联 `config`、内联 `themeVariables`/`xyChart` 或 flow 序列/映射时，整块保留、配色与三个显示字段禁用，状态条提示“已有 config 使用内联写法…保存会原样保留。请用源码编辑。”，不做猜测式改写。
- **直接子键**：读取/写入/清理都只认 `config` → `themeVariables` → `xyChart` → `plotColorPalette` 与 `config` → `xyChart` → 三个布尔键的直接层；嵌套同名键不误伤。需要时自动建 frontmatter 与父 map，只清理因本次操作变空的 map 和空 frontmatter。
- **代码**：新增 `src/xychartConfig.ts`（read/apply/blocked）、`src/yamlBlock.ts`（行级 YAML 工具，Pie 复用）、`src/palettePresets.ts`（4 套共用 8 色）；`serializeXychart` 增加可选 `leading`，只改 config 时也能重建；`XYCHART_SPEC` 的 select 支持函数 options、字段支持 disabled；BuilderModal 支持动态选项与禁用态。
- **测试**：新增 `xychartConfig` 14 例、`xychartModel` 3 例、`formSpec` 5 例；`tsc` 干净，全量 **454 例 / 35 文件**。
- **构建**：`main.js` **453,312 B** / `4221A662C456E71CC21043BD4507A665FD72E6DA7B9420F3389499B1E3E6F411`；`styles.css` 58,373 B / `DCF70518489EB2A533F791E593408925BF0EE2018BA4234BA6A6A386CDE051EB`（未变）；manifest 393 B / `F6710F967C7C2E0A01DDE8E51D0BCEF53DB64C8C7AE9B465B601A9DDF11100BC`。已部署 `E:\test`，旧部署备份 `_backup/test-vault-0.17.1-pre`。
- **宿主验收**：`_probe-xychart-appearance.md` 第一块无 frontmatter，选经典并开数值标签后自动写入 config，正文 6 行不变；第二块 custom 2 色 + `width: 900` + `showTitle: false`，只开 dataLabel，其他配置保留且未改保存逐字节相同；第三块内联 `config: {theme: base}` 时字段禁用、改标题后内联 config 原样保留。
- **边界**：只写三个显示布尔与 palette，不控制轴标签/刻度/轴线或宽高；颜色不随五套 CSS 皮肤变化；内联 config 不局部改写；点标签/未知指令仍整图退源码。

## 0.17.0 · xychart 结构表单（2026-11-23）

按用户 m12252 的要求，先把 xychart 从“源码 + 预览”推进到结构表单；本轮不碰配色与显示设置。

- **表单字段**：图表标题；X 轴类型（分类 / 数值范围）、X 轴标题、分类列表或最小/最大值；Y 轴标题、Y 最小值/最大值；系列表支持 type（bar / line）、名称、数值，以及增删和上下移动。X 轴切换类型时会隐藏/显示对应字段。
- **逐行改写**：新增 `src/xychartModel.ts`，解析 title / x-axis / y-axis / line / bar / accTitle / accDescr / 注释；未改的字段复用原行，只重写用户实际修改的行；没有字段变化时保存结果与原文逐字节相同。系列顺序或数量变化时按新顺序重建 series，其它 directive/注释仍保留。
- **保留**：frontmatter、`xychart-beta`、`horizontal`、`accTitle/accDescr`、注释在编辑其它字段时原样保留；这些关键字本身不在表单中切换。
- **安全回退**：点标签（`line [25 "上线", 45]`）、未知指令、重复 title/axis 无法安全对应字段，整图退回源码面板并提示“这个图包含表单暂未覆盖的语法，已改用源码编辑，避免保存时丢失。”，不做逐行猜测。
- **数量不一致**：分类数与系列数值数不一致时状态条标黄，提示 Pele 会按分类数截断或留空、笔记里的数值不会被删除；不阻止保存。
- **测试**：新增 `xychartModel` 13 例、`formSpec` 3 例、`editCapability` 1 例；`tsc` 干净，全量 **432 例 / 34 文件**。
- **构建**：`main.js` **440,598 B** / `43B72B899B846527B9AC8C9BD62D379635CC4078FF58B5931D34C10909CF5204`；`styles.css` **58,373 B** / `DCF70518489EB2A533F791E593408925BF0EE2018BA4234BA6A6A386CDE051EB`；manifest 393 B / `F50D998455E1D0508C7D9BE252300C79F5FCC20BD2524894351176B13B88B8B6`。已部署 `E:\test`，旧部署备份 `_backup/test-vault-0.17.0-pre`。
- **宿主验收**：`_probe-xychart-form.md` 第一块普通图未修改保存前后 676 B / SHA256 完全一致；只改标题只动 title 行；切数值轴只重写 x-axis；添加并上移系列后按新顺序输出；分类数不一致显示 `is-warn`；第二块 frontmatter + beta + horizontal + accTitle + 注释只改标题、其余逐字节保留；第三/四块点标签与未知指令都打开源码面板并给提示。
- **边界**：配色 `plotColorPalette` 与显示设置留到下一段；点标签不做逐点编辑；frontmatter 内部字段只保留不在表单编辑；数量不一致只是警告；系列重排会重写该图所有 series 行。

## 0.16.1 · Phase 6-1：拖拽禁止态红色环（2026-11-23）

- **判定**：连线落点分 `none` / `valid` / `forbidden`。拖回源节点为 `forbidden`；其它节点为 `valid`；空白为 `none`。合法性沿用现有编辑规则——`connect()` 只拒绝 self-loop，重复 A→B 合法。
- **实现**：新增纯函数 `src/editor/connectTarget.ts`；`canvas.ts` 的 link 手势增加 `forbidden` 状态，`pointermove` 时给源节点加 `pg-drop-forbidden`、stage 加 `is-drop-forbidden`，`pointerup` / `pointercancel` 清空目标、红环与边菜单。
- **样式**：红色四向 `drop-shadow(2px 0 0 var(--pg-color-error))`，`@media (min-resolution: 2dppx)` 下 1.5px；`cursor: not-allowed`。规则放在选中环之后，红色覆盖蓝色选中环，但不改节点真实填充/描边。
- **测试**：新增 `tests/connectTarget.test.ts` 3 例（空→none、A→A→forbidden、A→B→valid）；`uiTokens` 12→13 例。`tsc` 干净，全量 **415 例 / 33 文件**。
- **构建**：`main.js` **413,951 B** / `44FCE5CE40BBF8AF46A94C39630107E8A769F9297443E4C5032ADAB62E21D50D`；`styles.css` **58,162 B** / `A4D76E0C0DF55F0F9D744D9992569D233796822E1CED31AE1EB3D95363D0AF43`；manifest 393 B / `1AB850FB4265CA104E0BD88FB62DA948EDACEF544DF5E020F4825F0DF26B8A4D`。已部署 `E:\test`，旧部署备份 `_backup/test-vault-0.16.1-pre`。
- **宿主验收**：Obsidian 1.15.1、dpr=2，`_probe-appearance.md` 第一块。从 A 拖回 A 时 A 获红环、computed 四向 `rgb(239,68,68) 1.5px`、`cursor: not-allowed`、无合法目标；`pointerup` 后清空。A→B 时 B 获 `pg-connect-target`、A 无红环；`pointercancel` 后清空。截图 `_probe/drag-forbidden-0161.png`。
- **边界**：只禁 self-loop；空白不画红环；1dppx 的 2px 只由 CSS 保证，宿主未重跑 1dppx；宿主用合成 `PointerEvent`，真实鼠标/触控尚未重跑。

## 0.16.0 · Phase 4/5：微交互与响应式（2026-11-23）

Phase 4/5 的七项视觉细节，全部只动 UI，不改 Pele SVG、不写 Mermaid 源码。

- **色块 hover/active**：`.pg-appearance-swatch`、`.pg-color-preset`、`.pg-swatch` hover `scale(1.12)` + 双层阴影（`0 3px 10px rgb(0 0 0 / 18%)`、`0 1px 4px rgb(0 0 0 / 12%)`）、`z-index: 10`；active `scale(1.06)`、60ms；reduced-motion 只留阴影。规则必须写成弹窗作用域 `:is(.pg-modal, .pg-tpl-modal, .pg-data-modal, .pg-help-modal) button.pg-appearance-swatch`，否则会被通用按钮 `transition: ... 120ms`（特异性 0,2,1）压过。
- **窄窗 Toast**：`≤560px` 时 host `bottom: 20px`、toast `max-width: calc(100vw - 24px)`、`padding: 8px 12px`、`gap: 6px`、小字号、icon 16/10px；`≤360px` 时 `calc(100vw - 16px)`、`7px 10px`。
- **自定义菜单展开**：`pg-menu-in` 从 `translateY(-6px)` + opacity 0 到 0/1，120ms `cubic-bezier(0.16,1,0.3,1)`；`.pg-edge-menu` 与甘特格式菜单生效，深色阴影加强。原生 `<select>` 弹层由 OS 绘制，不能动画。
- **高 DPI 选中环**：`@media (min-resolution: 2dppx)` 下节点/cluster 四向环 1.5px、连线 1px；1dppx 仍 2px/1.2px。
- **保存 loading**：`src/editor/shell.ts` 的 `withSaving(button, task)` 给按钮加 `is-saving` 与 `aria-busy`；CSS `::after` 11px spinner、2px 边框、0.65s linear；reduced-motion `steps(8)` 2s。五类编辑器普通保存都接入；`dataEditors` 的 realtime `flush()` 未包。
- **输入框 hover**：未聚焦、未禁用的 input/textarea/select hover 边框 `--pg-gray-400`、120ms；焦点环优先。
- **inspector**：`scroll-behavior: smooth`、`overscroll-behavior: contain`；reduced-motion 下 auto。

验证：`uiTokens` 7→12 例；`tsc` 干净，全量 **411 例 / 32 文件**。构建：`main.js` **412,860 B** / `49A47C8F00117722429A654985B3D8D6DB718E6C9E73B413C8ACAC4DDDC65801`；`styles.css` **57,311 B** / `258CB7DFAC687EC7E50D0E7D5CB1917DB0C8F30F47DFA53D21CA312565E70DFF`；manifest 393 B / `A4030B0F958C4452F389112A878093B319D6804AD3109607DE64CD9D5C789791`。旧部署备份 `_backup/test-vault-0.16.0-pre-css`，已部署 `E:\test` 并完成宿主 computed 验收（色块 1.12/1.06、窄窗 560/360、菜单 0.12s、2dppx 1.5px、spinner 0.65s、输入 hover `rgb(163,163,163)`、inspector smooth/contain）。

边界：原生 `<select>` 弹层不能动画；realtime `flush()` 未包 loading；0.16.1 已补拖拽禁止态，全控件动效巡检仍未做；色块 `scale(1.12)` 在父容器 `overflow: hidden` 下可能被裁剪。

## 0.15.2 · Phase 3：保存成功 Toast（2026-11-23）

- **触发**：复核 0.15.1 给 95 分并批准 Phase 3；保存反馈要求作为独立 UI 组件，不阻塞其它功能。
- **组件**：新增 `src/toast.ts`，`showToast(message, kind, duration = 2200)` / `clearToasts()`；单例 `.pg-toast-host` 挂 `document.body`，`aria-live="polite"`，每条含图标与文本（`textContent`，不拼 HTML）；进场 `.is-in`，出场 `.is-out`，host 空时移除，多 toast 堆叠。
- **接入**：流程图、思维导图、通用表单、数据表单、源码面板五类编辑器保存成功且确实有修改时才弹“已保存到笔记”；未修改关闭、保存失败、冲突拒绝仍走原状态条 / Notice。错误仍用 Obsidian Notice，不改成 Toast。
- **样式**：`--pg-shadow-toast`（浅/深两套）、`.pg-toast-host` fixed 底部居中、`.pg-toast` 使用 surface/border/text token 与 6px 圆角；`prefers-reduced-motion` 下关闭过渡，四类弹窗内动效压到 0.01ms。
- **测试**：新增 `tests/toast.test.ts` 3 例（aria/图标/文本、自动消失与 host 清理、堆叠与 `clearToasts`）；`tests/uiTokens.test.ts` 6 → 7 例（toast token/结构/reduced-motion）；全量 **406 例 / 32 文件**，tsc 干净。
- **构建**：`main.js` 412,411 B / `6D4F69196E0BAE8C807C11C2D8E5F3698A4F8ECDAB1F8A2C722CEC82B0D93F81`；`styles.css` 51,722 B / `FA963487C2B07E222E116AE3A074C750063679F13807C96A957CEA2B7B01811A`；manifest 393 B / `E3B672F10358AA2CEA7157FB349B12E07EF8CF63CE660B465C175C0835B72D92`。已部署 `E:/test`，旧部署备份 `_backup/test-vault-0.15.1`。
- **宿主验收**：Obsidian 1.15.1 打开 `_probe-appearance.md` 第一块，新建节点后保存；弹窗关闭、`.pg-toast` 文本为“✓已保存到笔记”，class `pg-toast is-success is-in`，opacity 1。浅色截图 `_probe/toast-save.png`，深色截图 `_probe/toast-save-dark.png`。
- **边界**：Toast 只有成功文案，无撤销/打开笔记操作；不替代 Notice；拖拽禁止态、全控件动效巡检和其它 Phase 3 动画尚未做。

## 0.15.1 · Phase 2a：按钮三态与统一 6px 圆角（2026-11-23）

- **触发**：复核确认 0.15.0 的 token、选中环、卡片通过，指定 Phase 2 先做“按钮三态 + 全控件 6px 圆角”；拖拽禁止态等真实拖拽测试时再补，Phase 3 动画放最后。
- **圆角**：四类弹窗（结构 / 模板 / 数据 / 帮助）里的按钮、文本输入、下拉、取色器统一 `var(--pg-radius)`（6px）；弹窗外 `.pg-embed-edit`、`.pg-block-edit`、`.pg-edit-badge`、连线菜单、行内编辑、甘特格式菜单也统一 6px。保留 4 个药丸 `999px`、圆形色点 `50%`、分段单元格 `0`（外框 6px）、`.pg-code` 0 圆角。
- **按钮三态**：中性按钮 hover 灰-100、active 灰-200；主按钮 `.mod-cta` 只改 `filter: brightness(0.96/0.9)`，不改色值；原生 `disabled` 统一 `opacity: 0.45` + `not-allowed`；工具栏 `.is-disabled` 保持 0.35 并禁掉 hover 背景。
- **测试**：`tests/uiTokens.test.ts` 4 → 6 例：统一圆角扫描（过滤 `999px` 后不允许裸 px，并断言药丸恰好 4 个）与三态选择器/禁用透明度/排除色块断言；全量 **402 例 / 31 文件**，tsc 干净。
- **构建**：`main.js` 410,022 B / `3DC9229CCF2531FE1FAA6B195AE6A6B8C68BC24EA8F071A17FC839617CE77826`（CSS-only，JS 未变）；`styles.css` 49,781 B / `0D2C2910413D3A1ACA43BDF3D304B9043AFE70A94FA24A1B7289B0BF41C1D356`；manifest 393 B / `6D600669C6ACDF340D9C1F0DBF9662827FA47ADD1F8172F1B49E352D54542A23`。已部署 `E:/test`，旧部署备份 `_backup/test-vault-0.15.0`。
- **宿主验收**：浅色 `还原` hover `rgb(245,245,245)`、主按钮 `brightness(0.96/0.9)`；深色中性 hover `rgb(39,39,42)`；`.is-disabled:hover` 透明、原生 disabled 0.45；输入框/取色器/下拉/缩放/卡片/分段器外框 6px、分段单元格 0。真实指针与 CDP `CSS.forcePseudoState` 两条路径都验过；截图 `_probe/phase2-light-hover-real.png`、`phase2-light-base-final.png`、`phase2-light-active-final.png`、`phase2-dark-hover-final.png`、`phase2-dark-active-final.png`。
- **边界**：拖拽禁止态红色环、保存成功动画、全控件三态巡检未做；`.is-disabled` 不是原生 `disabled`，仍可聚焦；对比度仍是 token 测试。

## 0.15.0 · Figma-inspired UI 基础层（2026-11-23）

- **触发**：按 Figma / Linear / Notion 的工具感重做编辑器 UI 基础层，不改 Pele SVG、不写 Mermaid 源码、不动 5 套图表皮肤。
- **设计 token**：`styles.css` 顶部新增 `--pg-*` 语义色与中性灰阶（`--pg-color-info/success/warning/error`、`--pg-gray-50…900`、surface/panel/text/muted/faint/border/radius/ring）；浅色 + `body.theme-dark` 两套。token 不单独建 CSS 文件，因为 Obsidian 插件只自动加载 `styles.css`。
- **对比度**：浅色 text 17.93、muted 7.81、faint 4.74；深色 text 15.74、muted/faint 7.07；浅色语义文字 5.02–6.70，深色 8.65–11.39。达标浅色 ≥4.5、深色 ≥7，深色 panel 不用纯黑。
- **选中态**：SVG 子元素的 `outline` 在 Chromium 不可靠，改用四向无模糊 `drop-shadow(±2px 0 / 0 ±2px)` 模拟 2px info 外环；连线用 1.2px 环 + 原线宽；拖拽目标用 3px 环 + 1.05s 脉冲，并在 `prefers-reduced-motion: reduce` 下关闭动画。
- **属性面板卡片**：`Inspector` 构造改为接收 root 容器，`section()` 包出 `.pg-inspector-section`；无选择/单选/多选各 2 张卡，连线/子图各 1 张，标题顺序保持 0.13.1/0.13.2 的“内容优先、外观辅助”。
- **状态与焦点**：状态条、安全提示、面板标题/提示改用 token；三类弹窗控件补 `:focus-visible` 2px info 环；窄窗 inspector 阴影与顶边框调整。
- **测试**：新增 `tests/uiTokens.test.ts` 4 例（对比度、深色非纯黑、radius、选中/目标环与 reduced-motion）；`tests/inspectorPanel.test.ts` 7 → 12 例（五态卡片数量与标题）；全量 **400 例 / 31 文件**，tsc 干净。
- **构建**：`main.js` 410,022 B / `3DC9229CCF2531FE1FAA6B195AE6A6B8C68BC24EA8F071A17FC839617CE77826`；`styles.css` 46,692 B / `425391E154F5DA899B1F5BA78FE43A7445D086A326E23B082AF0063A06104682`；manifest 393 B / `80935073BA32E6F049D9ECAFD99BC763C9AC34B0262AEF57186B12E57E1C24EF`。已部署 `E:/test`，旧部署备份 `_backup/test-vault-0.14.4`。
- **宿主验收**：Obsidian 1.15.1 下打开 4 节点/2 连线/1 子图样例；无选择 2 卡（图表外观→属性），单选 2 卡（节点→图表外观），选中节点 computed filter 为四向 `rgb(59,130,246)`；浅色/深色截图见 `D:/AIH/OAI/_probe/ui-cards-light.png`、`ui-selected-light.png`、`ui-selected-dark.png`。
- **边界**：Phase 2/3 未做（按钮 hover/active/disabled、拖拽禁止态红色、保存成功动画、全控件 6px 圆角）；对比度是 token 测试，不是逐元素运行时审计；子图选中/批量选择/键盘焦点路径/窄窗三档/真实 reduced-motion 未逐项截图。

## 0.14.4 · 四象限精度与表单提示（2026-11-23）

- **触发**：复核指出只改颜色/名称/描边也会把 `[0.125, 0.876]` 四舍五入成 `[0.13, 0.88]`；只填描边颜色时 Pele 不画描边但表单无提示；CRLF、空白新建、导出含未保存草稿需补验收。
- **坐标保真**：`src/quadrantModel.ts` 删除 `clamp01()`，新增 `coordinate(raw, original)`——未改坐标复用原串，改动坐标按输入精度输出并 clamp 0–1。只改颜色时 X/Y 不动；只改 X 时 Y 不动，反之亦然；三位以上小数已在宿主重开与 Pele 预览验证。
- **描边提示**：QUADRANT_SPEC 的帮助文案改为“描边颜色要配合描边粗细才会显示”；`rowIssue` 在只有 `stroke-color`、没有 `stroke-width` 时标黄提示；提示不阻止保存，也不自动补默认宽度。
- **导出说明**：表单“导出”按钮 `title` 与菜单禁用首项都写明“导出当前预览，包含尚未保存的修改”。
- **CRLF 与空白入口**：`QuadrantTemplate` 记录源换行，parse/serialize 在直接调用时保留 CRLF（单测覆盖往返与单点改色）；宿主实测 Obsidian 编辑器 buffer 已统一 LF，保存后磁盘也是 LF，不能宣传为跨宿主保留 CRLF。空白 `quadrantChart` 会预填两个示例点，填写标题/轴/象限/两点后保存、重开、Pele 渲染与 PNG 导出一致。
- **测试**：`quadrantModel` 15 例、`formSpec` 15 例（含描边断言）、`quadrantExport` 2 例；全量 **391 例 / 30 文件**，tsc 干净。
- **构建**：`main.js` 409,496 B / `E306A435C81F210087B29890636A92CBBEC51BE80F8CF90FE7A1FE7E2741D140`；`styles.css` 43,051 B / `F6C72807B8BD88E4BAD11DEB6D5A2C44D88994805EEC09B82DC7073951933876`；manifest 393 B / `78BB16BF81D776560236591DA46D83B38F3B4BA4B1DDC42DDD372F23CD3783F8`。已部署 `E:\test`，旧部署备份 `_backup/test-vault-0.14.3`。
- **宿主验收**：`_probe-quadrant-precision.md` 只改颜色、只改 X、只改 Y 均按预期保留另一轴；描边警告与导出说明可见；`_probe-quadrant-new.md` 空白入口完成新建/保存/重开/PNG 导出；`_probe-quadrant-crlf.md` 确认宿主入口统一 LF。
- **边界**：不替用户补默认 `stroke-width`；空白入口的示例点只是起步内容；CRLF 仅模型层保真；真实触控、设置页下拉点击、分屏 + realtime 快速切色、Esc 偶发吞键仍未覆盖。

## 0.14.3 · quadrantChart 端到端样板（2026-11-23）

- **范围**：quadrantChart 从“通用表单 + 安全回退”升级为可新建、可反向打开、可改单点、可导出的端到端样板；不新增第二套外观存储，不改渲染后 SVG，不承诺象限背景色。
- **表单字段**：图表标题、X 轴左/右端、Y 轴下/上端、象限 1–4、点名称、X/Y 位置、点大小、点颜色、描边颜色、描边粗细；字段说明与行级校验都在表单里。
- **源码保真**：新增 `src/quadrantModel.ts` 逐行模型；未改的 directive/point 复用原始行，注释、frontmatter、空行、未知行原样输出；只改目标点行。初版漏 leading 导致 frontmatter 丢失，已修；只改轴高端也会重写整条轴，两段都空才删轴。
- **安全回退**：`classDef` 行、点上的 `:::`、未知点样式键都返回源码编辑并给物理行号；标签里的 `color:`/`radius:` 与注释不误判。
- **导出**：`BuilderModal` 底部新增“导出”，复用 `showExportMenu` 与当前预览 SVG；PNG/SVG/复制 PNG 按设置倍率/背景，PDF 固定 2×。`FooterAction.onClick` 改为接收 `MouseEvent` 以便菜单定位。
- **测试**：新增 `tests/quadrantModel.test.ts` 13 例、`tests/quadrantExport.test.ts` 2 例（jsdom，检查 `circle.pele-point` 与快照的 `r/fill/stroke/stroke-width`）；`formSpec` 15 例、`editCapability` 15 例；全量 **389 例 / 30 文件**，tsc 干净。
- **构建**：`main.js` 408,448 B / `A509F54D…`；`styles.css` 43,051 B / `F6C72807…`；manifest 0.14.3。已部署 `E:\test` 并 reload。
- **宿主验收**：普通块打开表单，单点写 `radius 9 / color #ff0000 / stroke #00aa00 / stroke-width 3px` 保存后只改该行；frontmatter/config/注释/未改点逐字节保留；无修改重开保存文件 SHA256 不变；`classDef`/`:::` 与未知样式块打开源码面板并提示；表单导出 PNG 1500×1500（红点绿描边）、SVG（`r=9`、`fill:rgb(255, 0, 0)`、`stroke:rgb(0, 170, 0)`）、PDF 28,221 B，与笔记一致。
- **边界**：只支持直接点属性；`classDef` 最终颜色不计算、`:::`/未知键退源码；不编辑象限背景、轴样式或点标签内联样式之外的内容。表单导出使用当前草稿，未保存修改也会导出。

## 0.14.2 · 通用表单安全回退（2026-11-23）

- **触发**：0.14 阶段第 3 项能力矩阵确认，通用表单只认识基础行；quadrantChart 的每点 `radius`/`color`/`stroke-*`、`:::`、`classDef`，kanban 的 `@{}` 元数据与 `:::`，timeline 的 `TD` 方向，保存时会被表单丢弃。
- **安全回退**：`src/editCapability.ts` 新增 `FORM_ADVANCED_SYNTAX`、`unsupportedFormSyntax()`；`capabilityFor()` 在普通表单命中后再检测高级语法，命中即返回 `editor: none` / `mode: source` / `safety: partial`，并给出原因。`src/main.ts` 退回源码前用 `Notice` 提示“这个图包含表单暂未覆盖的语法，已改用源码编辑，避免保存时丢失。”
- **边界**：只做“检测到就退回源码”，不尝试把高级语法搬进表单；普通 timeline/kanban/quadrant 仍走表单，frontmatter/`config`/`%%` 保留行为不变。
- **测试**：`tests/editCapability.test.ts` 新增 3 例（高级 quadrant 第 4 行、kanban `@{}` 与 timeline `TD`、普通三类仍走表单）；`npx vitest run` **371 例 / 28 文件**通过，tsc 干净。
- **构建**：`main.js` 391,177 B / `5703A20046CEC6322EE209B959FDA2DF48B9563F825F601CBBDED57A12955B44`；`styles.css` 42,981 B / `28F70D7DE07F89CE6CB68B9359AA73A5B9BDC192AAE404DE1546DBCDCABE2D2B`；manifest 393 B / `44D813EAE76F6E2DCE933A08CAFE27E66A8F5D3439CB31E58291BB4E6EB3D9E5`。已部署 `E:\test`，旧部署备份 `_backup/test-vault-0.14.1`。
- **宿主验收**：`E:/test/_probe-form-safety.md` 五块；普通 timeline、普通 quadrant 打开表单，带每点样式的 quadrant、kanban `@{}`、timeline `TD` 都打开源码面板并显示 Notice。
- **文档**：新增 `docs/STABILITY.md`（0.14 宿主稳定性矩阵、修复记录、剩余风险）与 `docs/CAPABILITY-MATRIX.md`（八类图表能力与首图建议）。

## 0.13.8 · Pie 配色保真补丁（2026-11-23）

- **触发**：0.13.7 复核发现两处源码问题：切回“跟随主题”可能把内联 `themeVariables` 整行删掉，连 `pieOuterStrokeWidth` 一起丢；内联配置写不进去时，下拉仍停在所选预设并标脏。
- **直接子键判定**：新增 `directChildIndent()` / `supportedRest()` / `hasUnsupportedConfigInline()`；`findChildKey()` 只接受与直接子项同缩进的键，避免把更深层同名 `themeVariables` / `pie1` 当目标。只处理块状 YAML 的直接子键，内联 flow map、嵌套同名键与其他配置原样保留。
- **下拉回显**：`src/dataEditors.ts` 新增 `syncCustomOption(active)`；`change` 走新的 `choosePiePalette()`，只有配置真的变化才 `touch()`。内联配置下选预设会回到“自定义（保留现有）”，文件不变、不标脏；预设成功后移除 custom 选项。
- **保留策略**：`removePalette` 不再因 theme 行没有缩进子项而删整行；只在 theme/config 无内容时删除对应行。`applyPiePalette` 只删直接层 `pieN`，嵌套 `pie1` 保留。
- **测试**：`tests/piePalette.test.ts` 9→15 例（内联/嵌套配置保留、no-op 不脏、变化才脏）；tsc 干净；`npx vitest run` **368 例 / 28 文件**通过。
- **构建**：`main.js` 386,793 B / `0FA390F7C0957FD3173360C7C29A9AD977A4F82A8C9E1E91C0BD8D5EF2E9C6CF`；`styles.css` 42,981 B / `28F70D7DE07F89CE6CB68B9359AA73A5B9BDC192AAE404DE1546DBCDCABE2D2B`；manifest 393 B / `444FF07D2A6B3B487F9B932D58B198CE4ADE4B9EC758093AA6447C14D773339E`。已部署 `E:\test`，旧部署备份 `_backup/test-vault-0.13.7`。
- **宿主验收**：`E:/test/_probe-pie-fidelity.md` 三块。内联配置回显 custom，选经典仍回 custom、无脏标、文件逐字节不变，预览红/绿；块状手写选经典保存后只新增 `pie1–pie8`，title/tags/config.theme/`pieOuterStrokeWidth` 保留，重开回显经典，切回主题只删色槽、描边宽度保留；嵌套 `pie1` 在切经典/回主题时原样保留。截图 `pie-fidelity-inline-form.png`、`pie-fidelity-block2-form.png`、`pie-fidelity-note.png`。
- **边界**：只处理块状 YAML 直接子键；内联/嵌套/无法安全改写的配置保持原样并以“自定义（保留现有）”表示；仍只做 8 槽整图配色，不做逐扇区颜色；键盘、分屏、触控未覆盖。

## 0.13.7 · Pie 表单“配色方案”下拉（2026-11-23）

- **范围**：Pie 表单底部新增“配色方案”下拉，不新增独立 UI；复用现有预览、保存、写回与关闭流程。只改块内 frontmatter 的 `config.themeVariables.pie1–pie8`，不做逐扇区颜色。
- **为什么是 8 槽**：Pele 按扇区顺序取 8 个系列色，第 9 个扇区回到第 1 色（`_pele/src/svg/theme.ts:148-151` 的 `k = ((index % 8) + 8) % 8`）。界面因此叫“方案”，不是“扇区颜色”。
- **实现**：新增 `src/piePalette.ts`——4 套固定方案（经典 / 冷色 / 暖色 / 柔和）、`piePaletteColors()` / `piePaletteId()` / `applyPiePalette()`；`applyPiePalette` 只增删 `pie1–pie8`，保留其他 frontmatter、`config` 子键、注释与空行；`config`/`themeVariables` 为非空单行 flow map 时不动。`src/dataEditors.ts` 在 Pie 表单“添加一行”之后插入 `select`，change 后 `touch()` 自动刷新预览与保存。
- **测试**：新增 `tests/piePalette.test.ts` 9 例（8 色、最小 frontmatter、保留其他键、插入 themeVariables、theme 删色槽、空 frontmatter 清理、partial→custom、重复 pieN 去重、`%%` 前置注释保留）；tsc 干净；`npx vitest run` **362 例 / 28 文件**通过。
- **构建**：`main.js` 383,828 B / `766767122A0ACACCD802FE558F966E74194C1EAB3D7991C85E78CEF95D2B0966`；`styles.css` 42,981 B / `28F70D7DE07F89CE6CB68B9359AA73A5B9BDC192AAE404DE1546DBCDCABE2D2B`；manifest 393 B / `D0A34FE6D79345793BABF5DF99941E93FA9ED048824839A2A612E3E0DF203F7A`。已部署 `E:\test`，旧部署备份 `_backup/test-vault-0.13.6`。
- **宿主验收**：`E:/test/_probe-pie-palette.md` 的 9 扇区 Pie 带 title/tags/`config.theme`/`pieOuterStrokeWidth`；下拉默认“跟随主题”，选“经典”保存后只新增 8 个 `pieN`，其余 frontmatter 逐字节保留；SVG 前 8 个 slice 为经典色，第 9 个等于第 1 个；重开回显“经典”，切回主题只删色槽。截图 `pie-palette-form.png`、`pie-palette-classic-clean.png`。
- **边界**：8 个色槽是 Pele 上限，第 9 个起循环；方案色固定，不随皮肤/主题变化；Pie 仍不做逐扇区颜色；只处理块状 YAML，非空 flow map 保持原样。

## 0.13.6 · 面板回归、Pie 探针与通用表单保真（2026-11-21）

- **范围**：按 0.13.5 复核排序，补右侧面板五态 DOM 回归、Pie 能力探针（不做扇区颜色 UI）、timeline/kanban/quadrant 外观评估；评估中发现两个实际数据问题并一并修复。不扩展新皮肤或新图表外观控件。
- **面板回归**：新增 `tests/domHelpers.ts` 与 `tests/inspectorPanel.test.ts`（7 例，jsdom）；锁定无选择 `图表外观 → 属性`、单选 `节点 → 图表外观`、多选 `已选中 N 个节点 → 图表外观`、连线/子图只有自身内容且无外观区；单选源码 `style` 的“源码覆盖”details 默认折叠、summary 与 `fill: #ff0000` 值正确。
- **Pie 探针**：`_probe-pie.mjs` / `_probe-pie-dup.mjs` 确认根 `svg.pele.pele-pie`、切片 `path.pele-slice` 的 `data-id` 是标签文本，fill 是 `var(--pele-series-N,...)`；`pie showData` 只能写在头行；`style`/`classDef`/`linkStyle` 全部报 `Lexical error`；`config.themeCSS` 不改 inline fill；重复标签合并，第 9 个扇区回到 series-1。新增 `tests/pieCapability.test.ts` 4 例。
- **三类评估**：timeline 的 section/period 有 `data-id`，但 `style/classDef/linkStyle` 报 `Parse error`；kanban 的 column/card 有 `data-id`，但 `style/classDef/linkStyle` 会被当成新列污染图；quadrantChart 的 quadrant/point 有 `data-id`，`style/linkStyle` 报解析错误、`classDef` 报 `style named fill is not supported.`。三类都先不接外观。
- **表单保真修复**：`src/formSpec.ts` 用 `leadingEnd` 保留 frontmatter/空行/%%；kanban 解析接受裸卡片；生成 id 改为确定性 `cardN_M`，重复保存不再漂移。`tests/formSpec.test.ts` 新增裸卡片与 frontmatter 2 例，12→14 例。
- **测试**：tsc 干净；`npx vitest run` **353 例 / 27 文件**通过。
- **构建**：`main.js` 374,807 B，SHA256 `0FD18E57D4643284134BED6BA45CCD9C0A6F22F2D91306144096630B3482D484`；`styles.css` 42,676 B / `170271EF38CDC5AA1068AA484CF17451F946C71E2622D480AB1BAEBB9B0C633A`；manifest 393 B / `0803A2F77DBEFFC973D58107A7F4C62F12515C5F3428ED5FE59994DB736F74D5`。已部署 `E:\test`，旧部署备份 `_backup/test-vault-0.13.5`。
- **宿主验收**：`E:/test/_probe-forms.md` 三块都带 frontmatter。timeline 改标题后 frontmatter 保留、`语法有效 · 11 行`；kanban 表单识别 3 张裸卡片，保存后输出 `%% 写作流程` + `card1_1`/`card1_2`/`card2_1`，卡片不丢；quadrantChart 改标题后 frontmatter 与其余行不变，`语法有效 · 14 行`。
- **边界**：通用表单只保证 frontmatter 保留，不编辑 `config`；Pie 不做颜色 UI；timeline/kanban/quadrant 没有可靠的源码层外观写法；面板回归是 jsdom 结构断言，不替代宿主像素/交互验收。

## 0.13.5 · 五套皮肤 light/dark 可读性验收与 ink 灰阶修正（2026-11-21）

- **验收范围**：`E:/test/_probe-skins.md` 用同一份 flowchart、pie 八系列、mindmap、timeline、gantt 样例，分别在 obsidian / paper / ink / slate / warm 五套皮肤与 light / dark 下截图检查；不光看 token，也看实际 SVG 的节点文字、扇区百分比、时间线事件与甘特任务条。
- **关键问题**：Pele 在浅色主题给 pie 百分比固定白字，在深色主题固定 `#111`。ink 原浅灰系列 `#999/#bbb` 对白字只有 2.85/1.92，dark `#666` 对 `#111` 为 3.29；这不是 CSS 皮肤规则没生效，而是系列色本身落在固定标签色附近。
- **修复**：只改 ink 的 series 色阶，保留灰阶身份。light 改为 `#111111, #3a3a3a, #5c5c5c, #707070, #8a8a8a, #2e2e2e, #666666, #4a4a4a`，白字最小 3.45；dark 改为 `#f2f2f2, #d0d0d0, #aaaaaa, #888888, #7c7c7c, #e0e0e0, #bbbbbb, #999999`，对 `#111` 最小 4.52。paper/slate/warm 未改。
- **不宣称全员 AA**：默认 Obsidian light 的 pie 白字最低约 2.09，paper/slate/warm light 最小约 3.36–3.42；本轮把 3.4–4.5 作为“可读但不承诺 AA”的区间，只修掉 ink 的不可读极端值。
- **代码与测试**：新增 `skinSeries(id, theme)` 供测试读取；`tests/appearance.test.ts` 增加 1 例 ink 系列对比度。`appearance` 5→6 例，总数 **340 例 / 25 文件**；tsc 干净。
- **构建**：`main.js` 374,910 B，SHA256 `1BF10FF5F03A48D9A7A54E73FE43C8A93B58684EC5E9A2FA4940A943A8DEAFAD`；`styles.css` 42,676 B，SHA256 `170271EF38CDC5AA1068AA484CF17451F946C71E2622D480AB1BAEBB9B0C633A`；manifest 393 B，`BA5E3DA649217A2185A3E55B26E4ABC96E34E618D11CEE91B72BE2E746AB8007`。已部署 `E:\test` 并启用 0.13.5。
- **宿主证据**：`D:/AIH/OAI/_probe/skins-ink-light-fixed.png`、`skins-ink-dark-fixed.png`；五套皮肤 contact sheet `skins-contact-light.png` / `skins-contact-dark.png` 与 `skins-low-contact-light.png` / `skins-low-contact-dark.png`。ink light 的 8 个扇区从黑到中灰、白字全部可辨；ink dark 从白到中灰、深字全部可辨。
- **边界**：只改 ink，不新增皮肤或图表外观控件；pie 标签颜色是 Pele 固定行为，插件不能配置；下一段仍是右侧面板 DOM 回归、Pie 着色探针与其他图表外观评估。

## 0.13.4 · 收紧 classDef 的独立 fill 判定（2026-11-21）

- **问题**：0.13.3 只确认 classDef 定义里出现 `fill:`，`classDef foo fill:#f00;stroke:#333` 也会被列为源码覆盖；但 Pele 将分号后的声明拼进 fill 值，渲染成无效的 `fill:#f00stroke:#333`，实际并不压住填充。
- **Pele 探针**：jsdom + npm pele 1.13.0 确认逗号分隔正常、尾随分号无害、中间分号/空白拼接无效；`fill:#f00;stroke:#333;color:#fff` 甚至直接抛解析错误。完整记录见 HANDOFF §24。
- **实现**：`src/flow/appearance.ts` 新增 `hasIndependentFill()`，按逗号拆声明、去一个尾随分号、拒绝内部空白/分号与括号不配对；`classDefNames()` 用它替代原来的 `/fill\s*:/` 搜索。
- **测试**：新增“中间分号不报告”“尾随分号仍报告”2 例；`flowAppearance` 16→18 例，总数 **339 例 / 25 文件**；tsc 干净。
- **构建**：`main.js` 374,910 B，SHA256 `E817472637FC82CED2934C2802704BB7A59C73EE234F0423D26C641A8D3677A4`；`styles.css` 42,676 B，SHA256 `170271EF38CDC5AA1068AA484CF17451F946C71E2622D480AB1BAEBB9B0C633A`；已部署 `E:\test` 并 `plugin:reload`，插件 0.13.4。
- **宿主验收**：`_probe-overrides4.md` 中 A 用中间分号的 broken classDef、B/C 用尾随分号的 ok classDef；展开“源码覆盖”只列 B/C，A 不出现，标题为“源码覆盖 2 个节点 正常、尾随分号 源码样式优先”。宿主实际渲染中 A 的 computed fill 为 `rgb(246, 246, 246)`（默认表面色），B/C 为 `rgb(0, 255, 0)`，证明中间分号版本在宿主也不生效。
- **边界**：只排除已知的无效拼接，不做完整 CSS 解析，也不改写用户源码；需要复杂声明或精确颜色时走源码编辑。本轮不扩展皮肤或新图表外观控件。

## 0.13.3 · 修正“源码覆盖”的 classDef 判定（2026-11-21）

- **P2 修复**：仅描边的 classDef 不再被误报为填充覆盖。`src/flow/appearance.ts` 的 `classDefNames()` 解析 `classDef` 名称后，还必须匹配 `/(?:^|,)\s*fill\s*:/i` 才收；`stroke:`、`fill-opacity:` 都不算 `fill`。
- **P3 修复**：`classDef foo,bar fill:#ff0000` 按第一个空白前的 token 拆分逗号，节点赋 `foo` 或 `bar` 都能匹配；`classDef foo, bar`（逗号后空格）按 Pele 实测只识别第一个 token，不假装支持。
- **Pele 探针**：jsdom + npm pele 1.13.0 确认 `classDef foo,bar` 有效、`foo, bar` 只有第一个类名可靠、分号分隔声明会把 fill 拼成无效值；这些边界写进 HANDOFF §23。
- **测试**：`tests/flowAppearance.test.ts` 把 stroke-only 用例改为“仅 stroke/fill-opacity 不报告”，新增含 fill 的 classDef 与逗号名称拆分两例；`flowAppearance` 16 例，总数 **337 例 / 25 文件**。
- **构建**：`main.js` 374,372 B，SHA256 `96C524AC9F656B8F5628C835867DC5C0E59335EEF7DF61E7766B65C5546A0367`；`styles.css` 42,676 B，SHA256 `170271EF38CDC5AA1068AA484CF17451F946C71E2622D480AB1BAEBB9B0C633A`；已部署 `E:\test` 并 `plugin:reload`，插件 0.13.3。
- **宿主验收**：`_probe-overrides2.md` 中 5 节点 A–E；A/B 使用 `classDef foo,bar fill:#ff0000` 都列出，D 仅 stroke、E 仅 fill-opacity 都不列出；C 的 `style fill:#00ff00` 正常列出。截图 `D:/AIH/OAI/_probe/overrides-classdef-133.png`、`overrides-classdef-133-details.png`。
- **边界**：仍只回答 fill 是否可能被源码压住，classDef 最终颜色不计算；本轮没有 DOM 自动化回归，宿主点验是当前证据。

## 0.13.2 · 面板内容优先与只读“源码覆盖”（2026-11-21）

- **连线/子图**：`src/editor/inspector.ts` 的 `Inspector.render()` 对 edge/group 直接返回自身面板，不再先渲染图表外观；没有对应外观控件时完全隐藏，避免出现无关的“全部节点”批量区。节点分支仍是属性/结构操作在前，未选择时图表外观在前。
- **源码覆盖**：`src/flow/appearance.ts` 新增 `sourceOverrides()`；0.13.2 初版报告 `style.fill` 或“节点被赋给已定义 classDef”的情况，按文档顺序、按当前范围过滤；0.13.3 修正为 classDef 定义里必须含 `fill:`，并支持逗号分隔名称；0.13.4 再收紧为独立 `fill:`，中间分号拼接的无效值不报告。`classDef` 只显示“存在源码覆盖（无法确定最终颜色）”，不解析最终色。
- **只读折叠区**：图表外观底部 `<details>`，标题显示“源码覆盖 N 个节点 + 前三个名称 + 源码样式优先”；展开后显示节点名称/ID、`style` 行、`classDef` 行，提示“以下节点的填充由 Mermaid style / classDef 控制，图表外观预设不会覆盖。”
- **测试**：331 → **335 例 / 25 文件**；`flowAppearance` 10 → 14 例（显式 fill + classDef、范围过滤、stroke-only 不算 fill、classDef 不猜色）。`npx tsc --noEmit -skipLibCheck` 干净。
- **构建**：`main.js` 374,197 B，SHA256 `517AF4DF323AFA65CAF58D8CCA574509A3D1696866BBDCCEA69999B1FA0FAB50`；`styles.css` 42,676 B，SHA256 `170271EF38CDC5AA1068AA484CF17451F946C71E2622D480AB1BAEBB9B0C633A`；`manifest.json` 393 B，SHA256 `8FD68FF6CF0D772CBE7B85A670CB2056359600A7EDFA8E2B58214FA0AE38AB51`。已部署 `E:\test` 并 `plugin:reload`，插件 0.13.2。
- **宿主验收**：`_probe-overrides.md` 单选 A 显示 `节点 → 图表外观`，源码覆盖默认折叠；切全部显示 A 的 `style / fill: #ff0000` 与 B/C 的 `classDef hot / 存在源码覆盖（无法确定最终颜色）`；`_probe-group.md` 连线/子图面板只有自身标题，无图表外观。截图 `D:/AIH/OAI/_probe/overrides-details.png`。
- **边界**：只回答 fill 是否可能被源码压住；显式 `style.fill` 确定，`classDef` 必须定义含 `fill:` 才标记存在；不解析 classDef 最终色；连线/子图等有专属外观控件时再把外观区放回内容操作之后；本轮无 DOM 自动化回归。

## 0.13.1 · 右侧属性栏顺序调整（2026-11-21）

- **顺序**：`src/editor/inspector.ts` 的 `Inspector.render()` 在节点分支先 `renderNode()` / `renderMany()`，再 `appearanceSection()`；无选择分支仍先图表外观再空态提示；连线、子图分支未改。
- **验证**：`npx tsc --noEmit -skipLibCheck` 干净；`npx vitest run` 331 例 / 25 文件通过。未新增该 DOM 顺序的自动化测试。
- **宿主点验**：清掉 reload 残留的旧 Modal 后重新打开 `E:\test\_probe-appearance.md`——未选节点标题 `图表外观 → 属性`；单选 A 为 `节点 → 图表外观`；Shift 多选 A+B 为 `已选中 2 个节点 → 图表外观`。截图 `D:/AIH/OAI/_probe/panel-single.png`、`D:/AIH/OAI/_probe/panel-multi.png`。
- **构建**：`main.js` 371,767 B，SHA256 `63767DCE7F18C99D623FD9AA0E5609F5216E80ED5D4E8FF9A6E2DFF4BD43940E`；`styles.css` 未改，仍为 40,875 B。已部署并 `plugin:reload`，插件版本 0.13.1。

## 0.13.0 · 图表外观：flowchart 填充、色序列与预设（2026-11-21）

- **两条外观路径**：CSS 变量皮肤（0.12.8/0.12.9，临时换环境、不写笔记）和图表外观（0.13.0，写 Mermaid 源码、随笔记保存）。图表外观优先使用 Pele 已验证的 `style`；不把 frontmatter `themeCSS` 当主路径。
- **受管理块**：在 flowchart 头后写 `%% pele-editor appearance begin`、单行 JSON 元数据、`style <id> fill:…`、`%% pele-editor appearance end`。解析时剥离、序列化时插回，并平移 source map 锚点；节点顺序、注释、未知语法保持原样。
- **冲突锁定**：样式行与元数据不一致时，顶部红条 + 面板 issue，保存按钮 disabled；只提供“重置外观”和“改用源码编辑”。源码面板拿到的是**原始源码**（含手改行），不是按元数据重建的版本。
- **色序列**：OKLCH 线性 L/C、shorter hue；超色域保持明度/色相、二分降 chroma。`seriesColors()` 含首尾，按多选顺序分配；反转不合法输入原样返回。0.13.0 当时内置 Outrun / Sunset / Flame / Iceberg；0.21.2 已从内置列表移除，只保留兼容读取。
- **预设**：颜色/色序列预设存插件设置 `data.json`，不写笔记；画布面板可保存、应用、删除，设置页也可管理。应用预设时才产生受管理块。
- **源码优先级**：用户已有的 `style`/`classDef` 仍优先；面板会列出被覆盖的节点，但不强行改写。
- **测试**：331 例 / 25 文件；新增 `colorSeries` 5 例（色域、端点、反转、离散分配）与 `flowAppearance` 10 例（块解析/序列化、锚点、冲突、部分清理、classDef 覆盖、store 集成）。
- **宿主验收**：单节点填充、A+B 色序列、显式源码 `style` 优先、手改样式行冲突、重置后保存清块、冲突时源码面板原文、色序列预设落盘均已在 E:\test 点验。**未点验**：Pie 着色、非 flowchart 外观、设置页预设删除；深色/其余皮肤可读性已由 0.13.5 覆盖。
- **已知限制**：只覆盖 flowchart 节点填充；受管理块是注释，其他 Mermaid 工具不会理解；`partial` 图不额外拦截应用；色序列是离散分配而非渐变；Pie 的 `path.pele-slice[data-id]` 已探针确认，但着色路径未解决。
