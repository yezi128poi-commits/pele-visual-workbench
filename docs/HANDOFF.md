# Pele 可视化工作台 · 项目交接文档

> 面向接手重构的同事。读完应当能：跑起来、看懂数据流、知道哪些坑已经踩过、知道下一步先动哪里。
> 版本：**0.33.0**（2026-12-06）。0.33.0 新增 Wardley 核心版：`wardley-beta` 进入专属语义画布与默认收起字段抽屉，阶段/锚点/组件/基础连线/evolve/note 可编辑；坐标按 `[visibility, evolution]` 写回，`1.0`=100%、`0.01`=1%、`1.04`=1.04%，只改一轴保留另一轴原 token；link 先按 id 再按 label，`+>`/`+<`/`+<>` 才有流向；改名同步 link/evolve 引用，`+'label'>` 箭头标签保真；pipeline/annotations/forces 等高级语法带 `第N行` 回退源码。0.32.1 修 Journey 画布的评分对齐、纵向空档、横向 scrollLeft 重置、左右浏览与弹窗锁死尺寸：卡片严格贴 5/4/3/2/1 评分线，拖动 ghost 吸附目标评分并画插入线，拖动/撤销/重做保持 scrollLeft，画布左右平移按钮与边缘自动滚动，弹窗可拖拽缩放并记忆比例，宽窗高度下限 800px、抽屉展开 1 档不被裁切。0.32.0 给 User journey 补语义画布与布局级源码重排：分段从左到右、评分 5 上 1 下、趋势线；可拖动卡片改评分/同段排序/跨段移动，键盘完整操作；字段与任务抽屉默认收起；同段排序、跨段移动、移入空分段/未分段都能正确写回，注释随任务移动，删除分段按原顺序并入前一段。模型验收以“保存后重新解析”为准；未编辑逐字节，只改字段只改对应行。0.31.0 新增 User journey 专属编辑器：title/accTitle/单行与块 accDescr、空/重复 section、无分段任务、无参与者、中文/多参与者、1–5 整数评分；未编辑保存逐字节不变，只改实际修改行，frontmatter/注释/CRLF/行序保真；0/6/2.5/负数/非数字、名称含 `:`/`#`/`;`、额外冒号、未知指令、重复 header、未闭合 accDescr、混合行尾带行号退回源码，不静默 clamp。0.30.2 把 Pie 滑块从原生 range 伪元素改为显式 DOM 轨道+进度+thumb，透明 input 只负责指针/键盘/可访问性，进度终点与 thumb 圆心逐像素对齐；不改行保真、排序、撤销与实时提交。插件 id：`pele-visual-workbench`。显示名「Pele 可视化工作台」。最低 Obsidian：**1.15.0**。仅桌面端。0.30.0 完成 **Pie 阶段二**：每行数值输入与滑块联动、实时占比/色块、拖动排序、Alt+↑/↓ 键盘排序、按数值排序；一次滑动/排序只记一个撤销步，拖动中 Esc/pointercancel/失焦恢复原顺序。>100 合法且按相对量提示，全零显示「暂无可绘制占比」，同名标签按 Pele 合并并提示。`src/pieModel.ts` 改为行保真序列化：未编辑保存逐字节不变、只改数值只 patch 目标行、排序只移动数据行及紧随 `%%` 注释。0.29.2 的 Quadrant 空图零点位、0.29.1 抽屉、0.29.0 画布与 0.28.0 mindmap root ⇄ id 仍保留。
>
> 0.32.0 详见 §70：`src/journeyModel.ts` 增加任务块分配与 `moveJourneyTask`/`deleteJourneySection`，`src/editor/journeyCanvas.ts` 提供分段 lane/评分轴/趋势线/拖动/键盘，`src/journeyModal.ts` 改为画布工作区 + 默认收起字段抽屉；修显式移到未分段被误归前一段、新增分段缩进与预览定时器。0.31.0（历史）详见 §69：`src/journeyModel.ts` 行保真模型、`src/journeyModal.ts` 专属编辑器、入口 `editCapability` 带行号回退、`JourneyModal.doc` 与 Obsidian `Modal.doc` 只读 getter 冲突修复。0.30.2 重做 Pie 滑块的视觉层：原生 `::-webkit-slider-thumb` 在 Obsidian 宿主不生效，改为每行显式 `.pg-pie-slider-thumb`，wrapper `::before` 全轨道、`::after` 进度、thumb 绝对定位；透明 input 继续负责指针/键盘/焦点；宿主三行 thumb 圆心与进度终点逐像素一致。详见 §68。0.30.1 修 Pie 阶段二的保真与交互缺口：撤销通过稳定行身份恢复原始行与附属注释；整行注释、引号外冒号、只替换数值 token；独立/行内 title 保留空白；实时模式只在 change 后写最终值。详见 §67。0.30.0 的行保真序列化、排序与合并提示保留。

---

## 0. 当前状态（先读这一页）

> 这一页只写**现在**。下面 §4 起是历史验收记录，数字和结论按各自日期封存，不要拿旧数字当现状。
>
> **0.30.2 文档完整性**：0.30.2 文档整理时误删了原 §12–§66 的详细正文。§4.25–4.28 与 §12–§28 已从 `_backup/0.13.8-project/docs/HANDOFF.md` 原样恢复；§29–§66 目前是按 README、DESIGN、CAPABILITY 与当次实现摘要重建的版本，保留版本、能力、边界、测试与哈希口径，但逐条宿主表和截图清单不再完整。当前状态、§67、§68 未受影响。

| 项目 | 当前值 |
| --- | --- |
| 版本 / 日期 | **0.33.0**（2026-12-06） |
| 身份 | id `pele-visual-workbench`，显示名「Pele 可视化工作台」，作者 ZZI；只有核验为本项目旧版的 `pele-editor` 才首次加载带入设置并停用 |
| 平台 | Obsidian **1.15.0+**，`manifest.json` 已设 `isDesktopOnly: true`；移动端不承诺可用 |
| 测试 | `npx vitest run`：**753 例 / 68 文件**（Node **v26.14.0**、npm 11.7.0、vitest 2.1.9、jsdom 25.0.1；0.33.0 新增 `wardleyModel` 24、`wardleyCanvas` 5、`wardleyModal` 6，`editCapability` 22；0.32.1 新增 journeyCanvas 1、journeyModal 1；0.32.0 为 714/65，新增 `journeyLayout` 15、`journeyCanvas` 6、`journeyModal` 10；0.31.0 为 689/63，`journeyModel` 25、`journeyModal` 6、`editCapability` 20；0.30.2 为 657/61；0.30.0 为 648/61；0.29.2 为 626/59，0.29.1 为 621/59，0.29.0 为 615/59，0.28.0 为 597/55，0.27.0 为 594/55） |
| 类型 / 构建 | `npx tsc --noEmit -skipLibCheck` 干净；`main.js` **776,033 B** / `DAAF0EE6…31C78`；`styles.css` **95,381 B** / `6656AFF6…00B11`；`manifest.json` **465 B** / `24BF8FA7…FD5BF` |
| 宿主验收 | Obsidian 1.15.1 / 测试库 **E:/test**；0.33.0 已部署到 `plugins/pele-visual-workbench`，宿主 version 0.33.0、enabled true；宽 1500×950 验收起/展开、plot 不溢出、抽屉内部滚动；窄 780×900 验单列、plot/SVG 对齐、无横向溢出；宿主拖动/撤销/重做、改名同步、箭头标签、note、1.04% 保真、阶段边界、pipeline 回退。0.32.1 已部署到 `plugins/pele-visual-workbench`，宿主 version 0.32.1、enabled true；窄 780×900 验卡片 5/4/3/2/1 对齐、`scrollLeft=347` 拖动/撤销不重置、缩放到 620×730 写回比例；宽 1500×950 modal 1192×800、canvas 383、scroll 325=325、drawer 161、preview 617；探针 `_probe-journey-canvas-0321.md`。0.32.0 探针 `_probe-journey-canvas-032.md` 第 1 块验拖动/跨段/空分段/删分段/移回未分段、键盘、拖动中 Esc/Ctrl+Z、抽屉开合，第 2–4 块 0/6/2.5 均带 `第3行` 回退源码；窄 780×900 与宽 1500×950 布局已测。0.31.0 见 §69.7，0.30.2 见 §68.5 |
| Pele 版本 | npm `pele@1.13.0` **只是测试依赖**；不探测、也不代表 Obsidian 内嵌 Pele 的运行时版本 |
| 兼容契约 | `src/contract.ts` 集中写选择器 / 最低 Obsidian / 测试依赖；宿主内由 `scripts/obsidian-pele-probe.js` 实测；Excalidraw 依赖 `window.ExcalidrawAutomate` + Extras Mermaid 能力 |

**已知未解决 / 仍在观察**
- 0.33.0 Wardley 核心版边界：`wardley-beta` 首版只覆盖阶段/锚点/组件/基础连线/evolve/note；坐标源码顺序 `[visibility, evolution]`，`1.0`=100%、`0.01`=1%、`1.04`=1.04%，只改一轴保留另一轴原 token，拖到 1% 写 `0.01`，不把 1.04 舍入成 1.0；link 先按 id 再按 label，`->`/`-->` 无方向、`+>`/`+<`/`+<>` 才有流向；改名同步声明与引用，箭头标签保留 `+'label'>`。pipeline/annotations/forces/accelerator/deaccelerator/未知指令带 `第N行` 回退源码；连线只在抽屉编辑，画布不创建新连线；label 偏移与 size 只读；阶段边界字段精确输入；真实触控/IME/大笔记虚拟滚动未覆盖。全量 **753 例 / 68 文件**，`main.js` 776,033 B / `DAAF0EE6…`，`styles.css` 95,381 B / `6656AFF6…`。见 §72。
- 0.32.1（历史）Journey 画布修复边界：卡片 110×52、评分轴 5 档等距，ghost 吸附目标评分线；拖动/撤销/重做保持横向 `scrollLeft`；左右平移按钮与 36px 边缘自动滚动；弹窗右下角可拖拽缩放，最小 620×420、最大窗口-48，比例写回 settings；窄窗宽度 `min(1080px,94vw)`、高度 `min(860px,100vh-36px)`，宽窗高度下限 800px，`is-form-open` 抽屉 `minmax(150px,26%)`。不改源码模型、任务块重排、撤销粒度与安全回退；弹窗比例不写入笔记；真实触控/IME/虚拟滚动未覆盖。全量 **716 例 / 65 文件**，`main.js` 676,629 B / `187A9EDD…`，`styles.css` 89,328 B / `0474DD5A…`，manifest 465 B / `0BEF34ED…`。见 §71。
- 0.32.0（历史）User journey 画布边界：画布按分段从左到右、评分轴 5 上 1 下、趋势线；支持拖动卡片改评分/同段排序/跨段移动/移入空分段/移到首个 section 之前成为未分段，键盘 ↑↓ 评分、←→ 焦点、Alt+←→ 跨段、Alt+↑↓ 相邻段、Delete、Enter、Home/End。拖动一次一个撤销步，Esc/pointercancel/失焦/拖动中 Ctrl/Cmd+Z 恢复；字段抽屉默认收起，开合不脏/不写源码/不进历史。源码重排只重建受影响分段的任务块，行尾 `#` 与紧贴上方、无空行隔断的连续 `%%` 随任务移动；删除分段只删 header，任务按原顺序并入前一段（首个分段删除则归未分段）；未编辑逐字节，只改字段只改对应行。模型验收以保存后重新解析为准。仍不做分段整体拖动、实时写回、语法扩展；重复同名分段按 section id 区分但 Pele 可能合并相邻同名带；真实触控/IME/大笔记虚拟滚动未覆盖；阶段四 Wardley 未开始。全量 **714 例 / 65 文件**，`main.js` 669,726 B / `7C6EF773…`，`styles.css` 88,135 B / `A03900C0…`，manifest 465 B / `3D582F7C…`。见 §70。
- 0.31.0（历史）User journey 边界：专属编辑器只接受 1–5 整数评分；0/6/2.5/负数/非数字不 clamp，带 `第N行` 原因退回源码。任务名含 `:`/`#`/`;`、额外冒号、未知指令、重复 header、未闭合 accDescr、混合行尾同样回退。空分段、无分段任务、无参与者、中文/多参与者合法。未编辑保存逐字节不变，只改实际修改行，frontmatter/注释/CRLF/行序保留；删除分段时任务转未分段。`JourneyModal` 内部字段改名 `journey`，避免与 Obsidian `Modal.doc` 只读 getter 冲突。仍不做参与者多选 UI、分段拖拽排序、journey 专属外观控件；真实触控/IME/大笔记虚拟滚动未覆盖。阶段四 Wardley 尚未开始。见 §69。
- 0.30.2（历史）Pie 滑块边界：滑块视觉改为显式 DOM thumb 后，原生 input 透明覆盖仍负责指针/键盘/Home/End；拖动只改草稿/预览，`change` 才提交历史与实时写回。仍只有表格行操作，不提供直接拖扇区；真实触控/IME/大笔记虚拟滚动/同文件多 leaf 自动刷新未覆盖；阶段三 User journey 尚未开始。见 §68.6。
- 0.30.1 Pie 补丁边界：撤销恢复依赖稳定行 id，源码中重复/合并标签仍按 Pele `Map` 规则只采用第一次值；进度条是插件 UI，不写源码。标题、注释、引号标签、行序与 frontmatter 已按目标行局部改写保真。仍只有表格行操作，不提供直接拖扇区；真实触控/IME/大笔记虚拟滚动/同文件多 leaf 自动刷新未覆盖。见 §67.6。
- 0.30.0 Pie 阶段二边界：每行数值输入与滑块联动，滑块拖动只更新草稿/预览、松手提交；数字输入支持小数，占比按合并后的扇区相对量计算，总量超过 100 合法且提示“占比按相对量计算”。全零时 Pele 不画扇区，界面显示「暂无可绘制占比」，源码保留用户填写的零值。同名标签按 Pele `Map` 行为只采用第一次出现的值，后续行不占色槽；界面在重复行显示“合并”徽标并提示，占比与色块按合并后的顺序。排序按该合并顺序重排整组同名行，避免后续同名行抢到采用值；拖动、Alt+↑/↓、按数值排序都只记一个撤销步，拖动中 Esc/pointercancel/失焦恢复原顺序且不进历史。源码保真：`src/pieModel.ts` 用行槽位记录标签/数值区间、缩进、引号、标题行、`showData`、注释附着与 CRLF；未编辑保存逐字节不变，只改数值/标题只 patch 目标行，排序只移动数据行及紧随注释，未知行与 `accTitle` 留在原位。全量 **648 例 / 61 文件**，`main.js` 598,582 B / `A43DF806…`，`styles.css` 80,756 B / `41CE45A9…`，manifest 465 B / `ED990D7A…`。见 §66。
- 0.29.2 Quadrant 空图边界：没有点位行的图打开后表单保持零行，画布显示空状态与「添加点」，打开/预览/未修改保存/重开都不自动增点或写源码；只有点击「添加点」才追加 `新点: [0.5, 0.5]` 并标脏、可撤销。示例点只由新建模板显式提供，不再由 `field.default` 隐式补行。完整 frontmatter、`chartWidth/chartHeight`、轴与象限名原样保留；缺 `quadrantChart` 类型行退回源码；`quadrant1TextFill` 等键在 Pele 1.13.0 中不被读取，只保留并给不阻断保存的提示。抽屉、拖动、撤销/重做与画布边界仍同 0.29.1。全量 **626 例 / 59 文件**，`main.js` 573,830 B / `4F33E94C…`，`styles.css` 77,708 B / `47D9D23B…`，manifest 465 B / `5203D728…`。见 §65。
- 0.28.0 写法边界：切换的是整张图的命名约定，不是选中节点/子树，而且**会改变渲染形状**。root 写法要求根是 `root((…))` 圆形、其余节点用裸标签；id 写法要求每个节点都有 `idN` 前缀且全部 `[...]` 方框（根也矩形）。Pele 的布局只有一种，前缀只是 nodeId；视觉差异来自形状与标签写法，不是另一种布局。转换保留标签、层级、关系、注释、directives 与多行标签内容；多行 Markdown 标签在两种写法下都固定矩形。裸标签不安全（空、含 `[](){}`、以 `::`/`%%` 开头）或根标签无法套圆括号时原子拒绝、不写文件。纯标签 nodeId 仍是标签文本，重复标签会重复；混合写法可归一化，多根仍退源码。全量 **597 例 / 55 文件**，`main.js` 545,826 B / `C4F44692…`，`styles.css` 70,202 B / `DFE111B3…`，manifest 465 B / `10800898…`。见 §62。
- 0.26.0（历史，已撤回）按选中子树去/加 id：这个方向被 0.27.0 的整图转换取代，`branchNodes`、`canRemoveIds`、`canAddIds`、`removeIds`、`addIds` 已删除；保留记录见 §61。
- 0.25.0 设为根边界：只重挂根→选中节点这一条路径，路径上的其它子级仍归原父级；按旧根缩进与 `doc.unit` 重新缩进，注释、directives、CRLF 与子树顺序保留；多根思维导图仍直接退源码。全量 **583 例 / 54 文件**，`main.js` 537,201 B / `D45D27ED…`，`styles.css` 69,960 B / `7FFBAEB9…`，manifest 466 B / `9A559431…`。见 §60。
- 0.24.0 形状边界（历史）：只覆盖 Pele 支持的六种规范形状与默认；行尾下拉只重写节点的开闭符号，多行 Markdown 标签固定矩形；带 id 前缀的节点不能选“默认”；标签含 `)` `]` `}` 或引号时拒绝套形状；根节点在纵向/窄布局下只有矩形/圆角保持。全量 **577 例 / 53 文件**，`main.js` 534,011 B / `C0256AB9…`。见 §59。
- 长期边界（0.33.0 Wardley 核心版后复核）：阶段三 User journey 语义画布已结项；阶段四 Wardley 已交付核心版（pipeline/annotations/forces 等高级语法仍回退源码）；journey 只覆盖 1–5 整数评分与布局级重排，0/6/小数/负数仍退源码，不做分段整体拖动/实时写回/语法扩展；图标皮肤、mindmap 方向键导航、timeline/kanban/gantt 其它字段缺口、真实触控/IME/大笔记虚拟滚动仍未完成。图标皮肤下一步先拆两类：① Pele 编辑器工具栏/按钮的插件 UI 图标，属编辑器外壳 CSS，风险低；② Mermaid `::icon` 节点图标，涉及 Pele 语法/渲染/源码保真，先做能力评估再决定。
- 0.23.0（历史）多行标签边界：只支持 Pele 的 ``["`…`"]`` 物理多行 Markdown 标签；首版继续现有大纲编辑器，不迁移 Flow 树形画布；输入框只编辑文本、不渲染行内 Markdown；未闭合/缺右方括号时 Notice + 源码面板，不改文件。全量 **568 例 / 52 文件**，`main.js` 524,485 B / `FE973DC8…`，`styles.css` 69,015 B / `E37A053F…`，manifest 465 B / `C130FC77…`。见 §58。
- 0.22.0（历史）编辑器外观同步：`appearance.syncEditor` 默认 false，旧设置缺字段或不是布尔 `true` 时一律关闭；开启后只在非 obsidian 皮肤下给编辑器容器加 `data-skin-sync`。`appearance.scope` 仍只负责图表皮肤，`--pg-focus-ring`、错误/成功/弱化文本/选中环/连线环/阴影不参与同步。四套皮肤 × 浅/深各 16 个 `--pg-*` token；ink 普通控件 0px、chip 9999px、圆点 50%、缩放条 6px。设置页在 Obsidian popout 文档时，0.22.0 显式同时更新主窗口与 popout，否则切皮肤只改设置页。关闭同步即时移除 attr，close 清 class+attr；导出仍只读源码和 `--pele-*`。全量 **552 例 / 50 文件**，`main.js` 519,235 B / `961369EF…`，`styles.css` 68,706 B / `1865A04C…`，manifest 465 B / `4CA33121…`。见 §57。
- 0.21.2 内置预设收口：`BUILTIN_SERIES_PRESETS` 只保留四组 16 色短路线，Outrun / Sunset / Flame / Iceberg 不再内置、也不再出现在画布预设列表；只删内置列表，不删除设置、不迁移用户数据。旧两色预设仍按 `{first,last}` 读取，`seriesPresetStops` 规范化小写，`seriesColors` 仍按两色插值。全量 **544 例 / 49 文件**，`main.js` 512,898 B / `CA172EED…`，`styles.css` 61,464 B / `6936FF8C…`，manifest 465 B / `9F126CB8…`。见 §56。
- 0.21.1 四组 16 色短路线：紫黄夕阳 / 蓝橙时刻 / 粉紫微光 / 青柠清晨各 16 个固定 HEX；16 节点逐色、其它数量按 0→100% 均匀采样并保留首尾、落在色标返回原始 HEX，否则沿 OKLCH 短色相插值；Pie/XY 8 色。反转完整 stop 数组；多色预览与实际离散应用共用 `seriesColorsFromStops`。宿主 `window.prompt()` 会抛 “prompt() is not supported.”，0.21.1 改为 Obsidian 原生命名弹窗，多色预设完整保存 16 个 stop（宿主已验写入 `data.json`）。Pie 同行 `title` 在表单往返中保留。全量 **544 例 / 49 文件**。见 §55。
- 0.20.2 发布前写入时序与实例释放：Flow/SVG 两条路径改走 `view.addElements({ validateBeforePublish })`，在 Excalidraw 异步文本解析后、`updateScene` 前复核目标 leaf/view/path/只读；`getAPI(view)` 创建的独立 Automate 实例在成功、转换失败、发布拒绝后都在 `finally` 中 `destroy()`，旧版共享实例不释放。宿主已验发布回调内 `viewModeEnabled=true` 时场景 452→452、Notice 正确，连续两次发送 `created:2/destroyed:2`；真实用户 Ctrl+Z 仍受合成事件限制，撤销证据以 `api.history.undo()` + 重开为准。见 §54。
- 0.20.1 发布前四项修复：P1 两条插入路径改为按目标画布取独立 `ExcalidrawAutomate`、同画布串行、提交前复核；旧版 Excalidraw 无 `getAPI` 时退回全局实例并串行所有画布。P2 迁移先核验旧 manifest 属于本项目（id + author「本地构建」或 name「Pele 结构编辑器」），同 id 上游 Pele Editor 不迁移/不停用。P2 所有导出按当前草稿离屏渲染，不再用防抖旧预览。P3 离屏快照继承弹窗 `pele-skin-*`。跨画布 UI 并发未在宿主复现，P1 证据为 jsdom 单测；见 §53。
- 0.20.0 身份迁移与 Excalidraw 桥接：插件 id 改为 `pele-visual-workbench`；0.20.0 当时对旧 `pele-editor` 直接带入设置并停用，0.20.1 起改为先核验旧 manifest 属于本项目才执行（见上一条）。旧 id 的命令/快捷键不会自动迁移，笔记里的 `%% pele-editor appearance` 受管理标记仍兼容。桥接只插入已打开且可编辑的 Excalidraw 画布：0 个提示、多个先选、同文件多分屏按路径去重；写入前复核 leaf/view/path/只读。Mermaid 原生转换可能返回整图；SVG 路径可能被 Excalidraw 近似处理。插入进入 Excalidraw 历史，`api.history.undo()` + 重开已验证可撤销可保存，但个别情况下第一次 undo 可能只撤掉一条状态；不反向写回 Mermaid。见 §52。
- 0.12.6 的甘特日期格式下拉已在宿主点验：右侧说明可见，选中 `HH:mm` 会把 `%H:%M` 立即写进坐标轴格式输入框；键盘上下键/Enter 选中仍未做。
- 0.12.7 支持带 frontmatter / `config` / `themeCSS` 的甘特与饼图进入表单：头部逐字节保留，表单只编辑任务行；但 frontmatter 里的 `themeCSS`、`gantt` 设置目前不在表单里可视化编辑。
- 0.12.8 的外观层只改 CSS 变量，不改 Mermaid 源码。`app` 范围是**应用级**：皮肤类挂在 `body`，会影响整个 Obsidian 窗口里所有 Pele SVG（笔记、编辑器、分屏），设置页按这个真实影响命名；`editor` 范围只影响插件自己的弹窗。默认 `obsidian` 不覆盖任何变量。
- 宿主实测：Obsidian 主题会给每个 `.mermaid` 容器自己声明 `--pele-*`，所以**把变量挂在 body 上不会穿透**；皮肤规则必须命中 `svg.pele`。当前实现用零特异性 `:where(...)` 规则，源码 `style` / `classDef` / `linkStyle` 仍优先。不能承诺“源码 > themeCSS > 皮肤 > 主题”的固定层级：块内 frontmatter `themeCSS` 在当前宿主与直接 `pele.render()` 路径都没有生效，不能当已验证能力宣传。
- 0.12.9 修复了 0.12.8 复核提出的两个 P2：`exportPdf` 不再接受外部倍率，固定 `PDF_SCALE = 2` 并有回归测试；外观状态切回 `obsidian` 或插件 unload 时会统一清理 body 类、已打开编辑器容器类与 `#pele-editor-skin-styles`。宿主已验 unload 清理，设置页切皮肤即时清理由单测覆盖。
- 0.12.8 导出：PNG/SVG/复制 PNG 支持 1/2/3/4× 与皮肤/白底/透明；PDF 固定 2× 且透明映射白底。皮肤只影响导出快照，不改 `.md`；换机器/主题后源码仍回到宿主主题。节点色序列写源码 `style`，不属于零源码改动层；已在 **0.13.0** 单独评审并实现为图表外观的受管理块（见 §21）。
- 0.13.0 的图表外观只覆盖 **flowchart 节点填充**。色序列按多选顺序写进受管理注释块里的 `style <id> fill:…`，范围切换是“选中节点 / 全部节点”；连线颜色仍走 0.12.3 的单条覆盖，不在图表外观面板里。
- 受管理块是 `%% pele-editor appearance begin` … `end`，紧跟 flowchart 头；元数据记录 entries 与 series，样式行必须与元数据一致。手改样式行会触发“保存已锁定”，只给“重置外观 / 改用源码编辑”两个出口；块缺失结束标记时**不改源码**。
- 色序列与自定义预设只服务 flowchart 当前版本；Pie 的 `path.pele-slice[data-id]` 已探针确认存在，但 Pele 源码层没有可靠的扇区着色写法，0.13.0 不做逐扇区 Pie 颜色；0.13.7 改为在 Pie 表单里提供“配色方案”下拉，只写 `config.themeVariables.pie1–pie8`。timeline/kanban/quadrant 等仍未接图表外观。
- 自定义颜色/色序列预设存插件设置（`data.json`），不写进笔记；笔记里只存应用后的受管理块。不选节点时用“全部节点”批量应用，应用后仍可再单选改色。
- 0.13.2 起（0.13.3 修正判定、0.13.4 收紧）的“源码覆盖”只读区只列 **fill 会被源码覆盖** 的节点：显式 `style` 带 `fill:`，或节点被赋给一个**定义里含独立 `fill:`** 的 `classDef`。`classDef` 名称按第一段空白前的 token 拆分逗号（`classDef foo,bar fill:#f00` 同时覆盖 foo/bar）；只设 `stroke:` 或 `fill-opacity:` 的 classDef 不报告。`classDef` 用分号把多个声明写在一起（如 `fill:#f00;stroke:#333`）时，Pele 会拼成无效 fill，因此不算覆盖；尾随分号无害。`classDef` 的最终颜色不计算（多 class 与 CSS 顺序可能变化），只显示“存在源码覆盖（无法确定最终颜色）”。连线/子图当前没有图表外观控件，面板只显示内容。
- 0.13.5 只调整 `ink` 皮肤的 series 色阶：Pele 在浅色主题给 pie 百分比固定白字、深色固定 `#111`，原 ink light `#999/#bbb` 的白字对比只有 1.92/2.85，dark `#666` 对 `#111` 为 3.29；现 ink light 最小 3.45、dark 最小 4.52。其它皮肤未改，也不把 WCAG AA 4.5 当全体门槛：默认 Obsidian light 的 pie 白字本身最低约 2.09。
- 0.13.6 修掉通用表单的两个实际数据问题：timeline/kanban/quadrantChart 现在用 `leadingEnd` 跳过并原样保留 frontmatter/`config`/空行/`%%`；kanban 解析接受 gallery 的裸卡片（无 `id[...]`），不再把卡片丢掉；生成 id 改为确定性的 `cardN_M`，重复保存不再产生无意义 diff。表单仍不可视化编辑 frontmatter 内部字段，kanban 的可选标题写成 `%%` 注释。
- 0.13.6 已确认 Pie 的扇区身份只能用标签文本（`path.pele-slice[data-id]`），源码 `style`/`classDef`/`linkStyle` 在 Pie 里都会被 Pele 拒绝；重复标签会合并成一个扇区。因此 Pie 仍不做逐扇区颜色 UI；0.13.7 的配色方案走 `config.themeVariables` 的 8 个色槽，不改变扇区身份。
- 0.13.8 起 Pie 配色的读写只认 `config` / `themeVariables` / `pieN` 的**直接子键**；内联 flow map、嵌套同名键和无法安全改写的配置一律原样保留，界面显示“自定义（保留现有）”。在这种情况下选预设是 no-op，下拉会回到“自定义”，不标脏；只有配置真的变化才触发修改。
- 0.13.6 已确认 timeline 的 `style/classDef/linkStyle` 报 `Parse error`；kanban 的 `style/classDef/linkStyle` 不被拒绝，而会被当成新列污染图；quadrantChart 的 `style/linkStyle` 报解析错误、`classDef` 报 `style named fill is not supported.`。三者暂不接图表外观。
- 0.12.5 的甘特表单改动较大：解析器现在区分“前缀标签 / id / 开始或 after / 结束或时长”，并保留 `axisFormat`、`excludes`、`todayMarker` 等头部指令；模板弹窗拖拽与尺寸记忆仍待人工验收。
- 甘特“按时间生成”目前只做前端拼行：固定间隔、时刻表、每条时长三种输入；不推断跨天、不处理时区，也不替代 Pele 自己的渲染校验。
- 结构编辑的“部分支持”只覆盖两类可判定来源：flowchart 的 `parseFlowchart().unknown`（解析器没认出、会原样保留的**源码行**），以及 mindmap 解析失败 / 多根。`classDef`、`click` 属已知保留，不降级。未知语法若无法映射回行号，界面显示“N 处”而不是“N 行”。
- 流程图的部分支持会给出顶部提示和“改用源码编辑”出口；它仍不能证明“任意高级语法经结构编辑后语义不变”，回归只覆盖现有夹具。
- 入口层仍是 CM6 装饰 + Live Preview DOM 追加两条路径，观察器与按钮的生命周期已加销毁/防重入/模式切换守卫，但**没有自动化测试**覆盖真实 Obsidian 的虚拟滚动与模式切换；靠 §9 宿主探针和人工切换验收。
- PDF 导出仍是位图文字；SVG 字体依赖系统字体。
- jsdom 契约测试只证明 npm Pele 的 SVG 形状与选择器，不证明宿主内命中、内链跳转和导出。
- 单条连线颜色是**编辑器覆盖**，不是任意 CSS：在源码里写成带 `%% pele:color` 标记的 `linkStyle`，清除后回落到手写 `linkStyle` 的颜色；手写行不被就地改写。宿主验收只覆盖一条边的覆盖/清除，删除/重排后的索引映射由单测覆盖。
- 端点已覆盖箭头/叉端/圆端/无，方向覆盖单向/双向；拖线菜单是 7 个**快速预设**，属性面板能组合出更多状态，两者不要求一一对应。
- Esc 层级靠**覆盖 `Modal.onEscapeKey`** 实现：Obsidian 在 Modal 构造函数里就把自己的 Esc 处理注册进 scope，后注册的 scope handler 与 window 捕获监听都抢不到。顺序固定为“输入焦点 → 关浮层 → 取消选择 → 关闭编辑器”：输入框内第一次 Esc 只 blur，不关窗；最后一层仍交给 `DirtyCloseGuard`。
- 0.14.0 修复了分屏入口：铅笔在 `mousedown` 阻止默认行为，所在 leaf 不会成为 active；入口回调现在带 `EditorView`，用 `markdownForEditor(view)` 从 `containerEl.contains(view.dom)` 反查笔记，找不到才回退 active。
- 0.14.1 修复了 Ctrl+S 保存旧值：`FlowEditorModal.save()` 先 blur 弹窗内 input/textarea，让 `change` 提交到 store。实时写回不再是死配置：设置页可开，`revision + flushChain` 串行化，旧 flush 不能覆盖新草稿，关闭时追到最新 revision。
- 0.14.2 给通用表单加安全回退：timeline 的未知方向 / `accTitle` / 内部 `%%` 注释、kanban `@{...}`/`:::`/`accTitle`、quadrant 每点 `radius/color/stroke-color/stroke-width` 或 `classDef` 曾会被表单丢掉，因此检测到即返回 `source + safety: partial`，打开源码面板并给 Notice；普通字段仍走表单。0.19.0 起 `timeline LR/TD` 作为受支持方向进入表单，不再回退。
- 0.14.3 起 quadrantChart 进入表单：只编辑直接写在点上的 `radius` / `color` / `stroke-color` / `stroke-width`；`classDef`、`:::`、未知样式键和 `classDef` 行仍退回源码。表单字段是任务语言（标题、X/Y 两端、四象限、点名称、位置、大小、颜色、描边），不承诺象限背景色，也不改渲染后 SVG。
- 0.14.3 的表单导出与流程图共用同一套快照：PNG/SVG/复制 PNG 按设置倍率与背景，PDF 固定 2×；导出的是当前草稿的实时 SVG，未保存的修改也会体现在文件里。
- 0.14.4 修复四象限坐标精度：只改颜色/名称/描边时 X/Y 原串保留；只改一轴时另一轴不动；新输入按输入精度输出并 clamp 0–1，不再统一四舍五入到两位。三位以上小数已在宿主重开与 Pele 预览验证。
- 0.14.4 的描边提示是**表单校验**，不是渲染闸门：只填 `stroke-color` 没有 `stroke-width` 时会标黄提示，保存仍允许；Pele 此时不会画描边。用户需补描边粗细才可见。
- 0.19.0 的 timeline 方向进入表单：只接受自动 / `LR` / `TD`；显式方向写回首行，自动保留源码原来的 `timeline`，不额外补方向。`sideways` 等未知方向、`accTitle`/`accDescr`、内部 `%%` 注释都退回源码，因为当前模型无法安全往返这些行。kanban 的 `accTitle/accDescr` 也不再被当成卡片。
- 0.14.4 的 CRLF：`quadrantModel` 的 parse/serialize 保留源换行（直接调用时 `\r\n` 往返）；宿主实测 Obsidian 编辑器 buffer 已统一为 `\n`，写回磁盘也是 `\n`。因此“CRLF 保真”只在模型层成立，实际入口由宿主统一换行，不能宣传为插件跨宿主保留 CRLF。
- 0.14.4 的空白入口：只有 `quadrantChart` 的块会预填两个示例点（离线导出/云端同步），轴与象限名为空；用户可直接改或删。表单默认行只用于空白起步，不写回源码除非保存。
- 0.15.0 的 UI token 层直接放在 `styles.css` 顶部（`:root` 浅色 / `body.theme-dark` 深色），没有新建 `src/appearance-tokens.css`：Obsidian 插件只自动加载 `styles.css`，独立文件需要额外构建/复制步骤，收益不足。五套图表皮肤仍用各自的 `--pele-*`，两套 token 不混用。
- 0.15.0 的选中环没有用 CSS `outline`：`outline` 在 Chromium 的 SVG 子元素上不可靠；当前用四向无模糊 `drop-shadow` 模拟 2px 外描边，保留节点真实填充/描边颜色。连线目标态是 3px 四向环 + `pg-target-pulse`，`prefers-reduced-motion` 关闭动画。宿主只目视了节点选中，子图/批量选择/边缘裁剪未逐个截图。
- 0.15.0 只做了用户列的三个高优先改动（token、选中态、属性面板卡片）以及基础 focus-visible/窄窗阴影。0.15.1 已补 Phase 2a：按钮 hover/active/disabled 与全控件统一 6px 圆角。0.15.2 已补 Phase 3 的保存成功 Toast；0.16.1 已补拖拽禁止态红色环。0.16.0 已补 Phase 4/5：色块 1.12/1.06 缩放、窄窗 Toast、自定义菜单 120ms 展开、2dppx 选中环 1.5px、保存 spinner、输入 hover、inspector 平滑滚动。色块规则必须通过弹窗作用域提高特异性，才能压过通用按钮的 120ms transition；原生 `<select>` 的弹层由系统渲染，不能套动画。
- 0.16.1 完成拖拽禁止态：从节点拖线回到源节点自身时，源节点加 `pg-drop-forbidden`、stage 加 `is-drop-forbidden`，用 `--pg-color-error` 四向环（1dppx 2px / 2dppx 1.5px）和 `not-allowed` 光标提示；合法节点仍是 `pg-connect-target`，空白不画环。`connect()` 只拒绝 self-loop，重复 A→B 仍允许，因此不能把“已存在同名连线”标成禁止。
- 0.18.0 的 mindmap 折叠全部/展开全部是**编辑器视图状态**，不改 Mermaid 源码，也不写历史；“折叠全部”默认排除根节点，只收起有子级的后代，保留顶层分支可见；选中项若被折叠，会移动到从根往下第一个被折叠的祖先。同级上移/下移只允许在同一父级内换位，移动后标脏并压入历史；根、首、尾用原生 `disabled`。0.18.4 已补 Alt+↑/↓ 同级移动：只拦截单独 Alt+ArrowUp/Down，普通方向键仍留给输入框光标，Alt+Shift/Ctrl/Meta 与按住 repeat 不触发，见 §44；此前“没有加”的顾虑已由真实宿主按键验收覆盖。0.18.1 已补“复制分支”：仅非根节点可用；复制子树全部换新 id，复制根标签追加当前语言的“副本”（英文 copy），复制根前的分区注释不复制；Mermaid id/prefix 保留，因此源码写成 `前端(前端 副本)`，同一图里可能出现重复 data-id，但 Pele 不合并。多行粘贴由 0.18.3 补上（见 §43）；方向键导航仍未做；Alt+↑/↓ 已由 0.18.4 补（见 §44）。
- 0.18.2 修正 mindmap 预览高亮的定位：复制分支保留 prefix，原节点与副本可能同标签、同 `data-id`；旧实现按标签找第一个，会把副本子节点高亮到原分支。现改为 `previewTarget()` 计算“data-id + 同名出现序号”，选中非根时按该序号取匹配组，根节点用 `.pele-root` 定位；仍不改 Mermaid prefix，也不改 Pele SVG。
- 0.18.3 已补 mindmap 多行粘贴：多行文本粘贴为**所选节点的子分支**，当前节点文字不覆盖；单行仍走浏览器原生输入。缩进决定层级（tab 按 4 列，先减去所有节点行的最小缩进，再按相对缩进栈挂到前一个节点），空行忽略，Markdown 列表前缀与 `1.`/`1)` 去掉，`%%` 注释附着下一个节点、末尾注释附着最后节点，`::icon`/`:::class` 附着前一个节点；`前缀[标签]` 等只在“前缀不含空白”时按 Mermaid 形状解析，普通 `研究 [A]` 不误判。不承诺 frontmatter/完整 Mermaid 源码粘贴。见 §43。
- 0.19.2 的源码定位条改为**镜像测量**：不再用“逻辑行号 × lineHeight”，而是用与 textarea 同字体/同宽/同 `pre-wrap` 的离屏 div 包住目标逻辑行，读 `offsetTop/offsetHeight`；soft wrap 下逻辑行变成 2–3 个视觉行时，条高与真实位置一致，`focusSelection` 的居中滚动也用同一组测量值。没有替换成 CodeMirror 独立视图：那会引入 focus/选区/IME/undo/关闭生命周期的新风险，而镜像约 40 行、输入控件不变。窗口 resize 或抽屉宽度变化会重测；但如果已选中后只缩窄、不重新选择，条可能被抽屉底部裁掉约 13px。根因不是 CSS 的滚动留白或布局 containment：`.pg-code-drawer` 固定高度且 `overflow:hidden`，`positionFocusLine()` 只按 `area.scrollTop` 重算绝对定位；宽度变窄后软换行增多、条变高，`scrollTop` 没有同步增加，条的底部落到 textarea 可视区之下。后续应在宽度变化重测后，只在条超出 `scrollTop..scrollTop+clientHeight` 时做最小 `scrollTop` 调整；用户主动滚动或拖动抽屉高度期间不抢滚动，见 §47.6。`scroll-margin`、`contain:layout` 或按宽度阈值隐藏条都不针对这个垂直裁切。
- 0.19.6 的甘特标签编辑改为**行内复选面板**：标签单元格显示 `首个 +N`，点开勾选 `done/active/crit/milestone/vert`，模型用 `normalizeGanttTags`/`toggleGanttTag` 保序去重，保存由已有 `serializeGantt` 写回全部合法标签，不再只保留第一个。标签组合仍是 Pele 原生语义（多个布尔同时生效，状态优先级由 Pele 决定），插件只保证不丢标签，不改变颜色/语义。面板打开时 Esc 由 `DataEditorModal.onEscapeKey` 先消费，避免 Obsidian Modal scope 直接关整个表单。
- 0.19.5 保留 timeline 纯时期：表单里“事件”和“补充”都留空时，生成只写日期（period），不再自动补“事件”；补充有值但事件为空时仍写 `日期 : 事件 : 补充`，避免出现空事件。只影响 timeline 生成，不改方向、acc/注释回退或其他图表。见 §50。
- 0.19.4 修了 0.19.3 的 P2：用户滚动意图不再由 `scroll` 事件推断（`sync`/`settle` 的程序化 `scrollTop` 也会触发 `scroll`），只有 `wheel` / `touchstart` / `pointerdown` / `keydown` 才调 `markUser()`；`scroll` 只重绘。因此“选中自动定位后 200ms 内缩窗”仍会 settle；“手动滚动后不被抢回”也保持。见 §49。
- 0.19.3 已补源码定位条的自动纵向避让：窗口/抽屉宽度变化后在 160ms 防抖里重测并只做最小 `scrollTop` 调整；若定位范围本身高于 textarea 可视高度，固定到范围起始处，不做上下越界来回拉扯。距上次用户滚动不足 200ms 或正在拖抽屉高度时不调整；用户主动滚动只重绘。见 §48。
- 0.19.2 的 mindmap 子级投放只是视觉层：`inside` 背景从纯 `--background-modifier-hover` 改成 `7% accent + hover`，再加 1px accent 内描边和原有 3px 左侧条；落点判定、autoExpand 与 `moveNodeRelative` 模型都没改。源码条淡入 140ms，`prefers-reduced-motion` 下关闭；不做画布平移动效。
- 0.19.1 的三项 UI 修复只动编辑器外壳，不改 Mermaid 源码模型：窄窗属性栏在同断点 resize 或属性栏已开时切换选择会重新把选中节点移进可见区；mindmap 的 after 落点线画在子树最后一个可见行下沿，模型仍是“整个子树之后”；flowchart 源码条只是视觉层，textarea 选区与保存不变。未做真实鼠标拖拽/触控的回归，窄窗只测 600/500/450 三档。
- 0.18.4 的 mindmap Alt+↑/↓ 只在单独 Alt+方向键触发：节点文字仍在 `<input>` 中编辑，单独方向键必须留给文本光标；带 Ctrl/Meta/Shift 或 `repeat` 的组合不处理。宿主已用合成事件覆盖边界，真实键盘只点验 Alt+Down/Up 各一次（`SendKeys` + `AttachThreadInput` 抢前台），没有覆盖 IME 组合、真实触控与所有平台键盘布局。方向键导航（在节点间移动焦点）仍未做，见 §44。
- 0.17.0 的 xychart 结构表单按行局部改写：没有字段变化时保存结果与原文逐字节相同，只改标题/轴/系列时才重写对应行；frontmatter、`xychart-beta`、`horizontal`、`accTitle/accDescr`、注释原样保留。点标签、未知指令、重复 title/axis 整图退源码（不逐行猜），分类数与数值数不一致只标黄提示、不阻止保存。0.17.1 已补 `plotColorPalette` 配色与 `config.xyChart` 的 `showTitle/showLegend/showDataLabel` 三态：只写这三个键，保留 `width/height` 等同区其他配置；内联 `config` 整块保留并把配置字段置灰。0.17.2 已补改配置值时保留行尾注释，并把 8 色预设识别统一为大小写不敏感。见 §38、§39。
- 0.15.1 的 6px 圆角有意保留三类例外：药丸 chip/tag/status-action 为 `999px`，圆形色点为 `50%`，分段器单元格为 `0`（外层容器 6px）。`.pg-code` 代码编辑器保持 0 圆角；复选框/单选框/滑块保留原生形状。
- 0.15.1 的禁用态分两种：原生 `disabled` 按钮统一 `opacity: 0.45` + `not-allowed`，工具栏自定义 `.is-disabled` 仍用原有 `0.35` 并禁掉 hover 背景；前者由浏览器阻止点击，后者仍可聚焦，只能靠事件处理器拦截。
- 0.15.2 的保存反馈改为独立 `.pg-toast-host`（挂 `document.body`、fixed 底部居中），只在保存成功且草稿确实有修改时出现；错误仍走 Obsidian `Notice`，不用 Toast。Toast 不随编辑器弹窗关闭而消失，2.2 秒后自动淡出；多条纵向堆叠；`clearToasts()` 在插件 unload 时清理。`prefers-reduced-motion` 下关闭过渡。
- 0.15.2 的 Toast 只做“已保存到笔记”一种成功文案，没有撤销/打开笔记等操作按钮；sourceModal 未修改关闭时不弹，避免“什么都没改也提示已保存”。
- 0.15.0 的对比度测试读取 `styles.css` 的 token 值计算，浅色文字 ≥4.5:1、深色 ≥7:1；它不是对每个实际元素（状态条背景、按钮、Obsidian 主题覆盖）的运行时审计。
- `docs/DESIGN.md` 记录 token 表、三阶段路线和本轮验收；后续改 UI 先改 token，再改组件，不要把颜色硬编码回组件样式。
- 稳定性验收仍未覆盖真实触控（无设备）、设置页下拉鼠标点击、分屏 + 实时快速切色、Esc 偶发吞键；导出只重跑 PNG，SVG/PDF/复制 PNG 沿用 0.12.8 结论。详见 `docs/STABILITY.md`。
- 能力矩阵依据 Pele 探针：Timeline 的 `cScale0/1` 不生效，事件仍用 `--pele-series-1/2`；Kanban 没有原生块级颜色；Quadrant 每点 `radius/color/stroke-*` 已在 0.14.3/0.14.4 端到端支持。xychart 0.17.0 已有结构表单（标题、X 轴分类/数值范围、Y 轴标题/范围、系列类型/名称/数值、增删排序），按行局部改写、未改保存逐字节相同，frontmatter/beta/horizontal/accTitle/注释保留；点标签/未知指令整图退源码，分类数不一致只标黄。`plotColorPalette` 输入不限长度、渲染扩展为 8 个色槽（短列表循环、超过 8 只取前 8），只影响系列/图例，`titleColor` 未生效；0.17.1 已补 `plotColorPalette` 配色与 `config.xyChart` 的 `showTitle/showLegend/showDataLabel` 三态，仍只写这三个键、不猜内联配置；0.17.2 补行尾注释保留与大小写不敏感预设识别；见 §38、§39。详见 `docs/CAPABILITY-MATRIX.md`。

**文档地图**
- §1–§3：定位、交付路径、边界。
- §4：历史验收（0.9–0.11），**历史快照**；§4.25–4.28 是 §11 之后的历史附记（0.30.2 从备份恢复）。
- §5–§8：架构、实现细节、坑、技术债。
- §8.5：2026-11-07 的性能/窄窗基线，**历史数据**。
- §9：当前验证命令与宿主探针。
- §10–§11：路线图与交接清单。
- §12：0.12.0–0.12.1 的变更与验收。
- §13：0.12.2 的连线入口/端点/颜色变更与宿主验收。
- §14：0.12.3 的建边自动选中、源样式、Esc 层级、面板视觉与宿主验收。
- §15：0.12.4 的输入框内 Esc 分层修正与宿主验收。
- §16：0.12.5 的冗余入口清理、模板弹窗尺寸、甘特解析/表单辅助与待验收项。
- §17：0.12.6 的甘特日期格式下拉、坐标轴同步与 Pele 分组色限制。
- §18：0.12.7 的 frontmatter / config 甘特与饼图适配、宿主写回验收。
- §19：0.12.8 的外观独立层（CSS 变量皮肤、应用范围、导出倍率/背景）与宿主验收。
- §20：0.12.9 的两个 P2 修复（PDF 固定 2×、外观状态清理）、回归测试与宿主清理验收。
- §21：0.13.0 的图表外观（受管理样式块、flowchart 节点填充、OKLCH 色序列、自定义预设、冲突锁定）与宿主验收。
- §22：0.13.2 的连线/子图内容优先、隐藏无对应控件的外观区、只读“源码覆盖”折叠区。
- §23：0.13.3 的 classDef fill 判定修正与逗号名称拆分。
- §24：0.13.4 的独立 fill 判定（中间分号拼接的无效 fill 不报告）。
- §25：0.13.5 的五套皮肤 light/dark 可读性验收与 ink 灰阶修正。
- §26：0.13.6 的右侧面板五态 DOM 回归、Pie 能力探针、timeline/kanban/quadrant 表单 frontmatter 与看板裸卡片修复。
- §27：0.13.7 的 Pie 表单“配色方案”下拉（`config.themeVariables.pie1–pie8`、8 槽循环）与宿主验收。
- §28：0.13.8 的 Pie 配色保真补丁（直接子键判定、内联/嵌套配置保留、下拉回显与脏标记）与宿主验收。
- §29：0.14.0–0.14.2 的宿主稳定性验收、入口/写回/键盘/实时写回修复、通用表单安全回退、能力矩阵与首图选择。
- §30：0.14.3 的 quadrantChart 端到端样板（点样式表单、直接子键/未知样式回退、无修改往返、表单导出与宿主验收）。
- §31：0.14.4 的四象限精度修复、描边提示、导出说明、空白入口与 CRLF 实测。
- §32：0.15.0 的 Figma-inspired UI 基础层（token、选中环、属性面板卡片、对比度与宿主验收）。
- §33：0.15.1 的 Phase 2a（按钮 hover/active/disabled、全控件统一 6px 圆角、宿主浅/深色验收）。
- §34：0.15.2 的保存成功 Toast（独立组件、五类编辑器接入、浅/深色宿主截图、402→406 测试口径）。
- §35：0.16.0 的 Phase 4/5 微交互与响应式（色块 hover/active、窄窗 Toast、菜单展开、2dppx 选中环、保存 spinner、输入 hover、inspector 平滑滚动）。
- §36：0.16.1 的拖拽禁止态红色环（`connectDropState`、canvas 类切换、2dppx 与宿主验证）。
- §37：0.17.0 的 xychart 结构表单（按行局部改写、frontmatter/beta/horizontal 保留、分类数警告、点标签/未知指令回退、宿主验收）。
- §38：0.17.1 的 xychart 配色与显示设置（`plotColorPalette`、`showTitle/showLegend/showDataLabel`、内联 config 回退、动态 custom 选项、宿主验收）。
- §39：0.17.2 的 xychart 配置保真（改值时保留行尾注释、8 色预设大小写不敏感、README/manifest 同步、宿主验收）。
- §40：0.18.0 的 mindmap 折叠全部/展开全部、同级上移/下移按钮（视图态不写源码、选中回退、撤销/边界与宿主验收；Alt 快捷键留后续）。
- §41：0.18.1 的 mindmap 复制分支（非根可用、子树换新 id、复制根标签加“副本”、prefix 保留与重复 data-id 边界、宿主验收）。
- §42：0.18.2 的 mindmap 预览高亮定位修复（同标签/同 data-id 用出现序号、根用 `.pele-root`、宿主复现与复验）。
- §43：0.18.3 的 mindmap 多行粘贴（缩进层级、空行/注释/列表前缀/形状前缀映射、子分支追加、宿主粘贴与保存验收）。
- §44：0.18.4 的 mindmap Alt+↑/↓ 同级移动（只拦单独 Alt、普通方向键留给光标、repeat 忽略、合成与真实按键验收）。
- §45：0.19.0 的 timeline 方向（自动/LR/TD）与保真兜底（accTitle/内部注释/未知方向退源码、kanban acc 旁路、宿主验收）。
- §46：0.19.1 的窄窗属性栏避让、mindmap after 落点线、flowchart 源码定位高亮（三项宿主验收与边界）。
- §47：0.19.2 的源码定位条软换行修复（镜像测量、滚动居中）、140ms 淡入与 reduced-motion、mindmap 子级投放内阴影（复现数字与宿主验收）。
- §48：0.19.3 的源码定位条自动纵向避让（160ms 防抖、最小滚动、超高范围锚定起始、拖动/用户滚动不抢）。
- §49：0.19.4 的 P2 修复（区分程序化滚动与用户滚动意图、滚轮/触控/指针/键盘才标记用户、宿主回归与边界）。
- §50：0.19.5 的 timeline 纯时期保真（事件留空写 period、补充单独填写时的占位规则、宿主验收与边界）。
- §51：0.19.6 的甘特多标签编辑（行内复选面板、保序去重、只改目标行、两段 Esc、宿主验收与边界）。
- §52：0.20.0 的插件身份迁移与 Excalidraw 桥接（旧设置带入/停用旧版、统一导出、Mermaid 原生与 SVG 两路、目标画布选择与写入前复核、宿主验收与边界）。
- §53：0.20.1 的发布前四项修复（并发目标隔离与串行、旧版身份核验、当前草稿导出、皮肤作用域）。
- §54：0.20.2 的写入时序与实例释放（`validateBeforePublish` 发布前复核、独立 Automate 实例 `destroy()`、失败路径测试、宿主证据与边界）。
- §55：0.21.1 的四组 16 色短路线与预设保存（整条色带采样、16 节点逐色、Pie/XY 8 色、完整 stop 反转/保存、Obsidian 命名弹窗、Pie 同行 title 修复、宿主证据与边界）。
- §56：0.21.2 移除旧四组内置两色预设（内置只留四组短路线、旧数据兼容读取、宿主预设列表证据与边界）。
- §57：0.22.0 的编辑器外观同步（`syncEditor` 默认关闭、四皮肤浅深 token、scope 与同步独立、设置预览、弹窗生命周期、focus ring、宿主与导出证据、边界）。
- §58：0.23.0 的 mindmap 多行 Markdown 标签（标签模型、textarea 交互、键盘语义、未闭合回退、测试构建、宿主保存/导出证据、画布复用评估与边界）。
- §59：0.24.0 的 mindmap 行内形状下拉（形状模型与开闭符号表、root/id/多行规则、行尾 select 交互、拒绝路径、测试构建、宿主证据与边界）。
- §60：0.25.0 的 mindmap 设为根（路径反向重挂、缩进/注释/directives 保留、按钮禁用与撤销、测试构建、宿主证据与边界）。
- §61：0.26.0 的 mindmap id ⇄ 纯标签写法转换（已撤回，保留为历史）。
- §62：0.28.0 的 mindmap 整图 root ⇄ id 写法转换（Pele 语法事实、root=圆根+裸子级 / id=全方框、真实渲染差异、双向宿主证据、测试构建与边界）。
- §63：0.29.0 的 Quadrant 直接操作画布（拖动、键盘、删点、取消、单撤销步、布局与宿主证据）。
- §64：0.29.1 的 Quadrant 表单抽屉化（默认收起、开合不改数据/脏/历史/源码、拖动中撤销键、宽窄窗测量与边界）。
- §65：0.29.2 的 Quadrant 空图零点位修正（`allowEmptyRows`、空状态添加点、frontmatter/尺寸/颜色键保真、缺类型行回退、测试与宿主证据）。
- §66：0.30.0 的 Pie 阶段二（滑块/占比/拖动/键盘/按数值排序、一次操作一个撤销步、行保真序列化、>100/全零/合并、测试与宿主证据）。
- §67：0.30.1 的 Pie 保真/滑块/实时补丁（稳定行身份、整行注释/引号外冒号、title 空白、进度条对齐、change 后写回、测试与宿主证据）。
- §68：0.30.2 的 Pie 滑块视觉重做（原生伪元素失效、显式 DOM 轨道/进度/thumb、透明 input、逐像素对齐、真实拖动与保存保真）。
- §69：0.31.0 的 User journey 首版（行保真模型、专属编辑器、1–5 整数评分、带行号回退、`Modal.doc` 冲突修复、窄宽布局、测试与宿主证据）。
- §70：0.32.0 的 User journey 语义画布与源码重排（任务块分配、跨段/空分段/未分段/删分段、注释随任务、拖动与键盘、抽屉、714 测试、宿主证据与边界）。
- §71：0.32.1 的 Journey 画布修复（评分线对齐、拖动 ghost/插入线、横向滚动保持、左右平移与边缘自动滚动、弹窗拖拽缩放、716 测试与宿主证据）。
- §72：0.33.0 的 Wardley 核心版（坐标 `[visibility, evolution]` 与 1%/1.04% 保真、link/evolve 引用、箭头标签、阶段/节点/连线/note、画布与抽屉、753 测试与宿主证据）。
- `docs/DESIGN.md`：UI token 表、三阶段路线、对比度与宿主验收记录。
- `docs/STABILITY.md`：0.14 宿主稳定性验收矩阵与复现步骤。
- `docs/CAPABILITY-MATRIX.md`：八类目标图的能力矩阵与下一类选择建议。

---

## 1. 一句话定位

Obsidian 1.15 把 Mermaid 换成了自家的 **Pele** 渲染库（纯预渲染、不支持执行代码、约 1 ms 级出图）。
本项目不再自带 Mermaid 渲染器，而是**把 Pele 渲染出来的 SVG 当作画布**，在其上叠交互层：选中、改文字、拖拽连线、改形状/配色、打包子图、缩放平移；所有改动最终只输出**标准 Mermaid 文本**写回笔记。

一句话：**Pele 负责画，我们负责改，笔记里存的永远是可移植的 Mermaid 源码。**

---

## 2. 交付物与路径

| 内容 | 路径 |
| --- | --- |
| 源码（正在维护） | `D:\AIH\OAI\pele-editor` |
| 用户工作库（不要覆盖） | `D:\NoteALL\笔记\.obsidian\plugins\pele-visual-workbench\`；旧 `pele-editor` 目录可保留作回滚 |
| 插件验收测试库 | `E:\test\.obsidian\plugins\pele-visual-workbench\` |
| 产物 | `main.js`（776,033 B）、`styles.css`（95,381 B）、`manifest.json`（465 B） |
| 旧一代中文化 fork（可复用部件） | `D:\AIH\OAI\_mfbuild`、`D:\AIH\OAI\mermaid-flow-zh` |
| 0.10.0 存档（回滚用） | `D:\AIH\OAI\_pe_backup\src-0.10.0\`、`_pe_backup\plugin-0.10.0\`（可直接回装） |
| Pele 上游源码（研究用） | `D:\AIH\OAI\_pele` |
| 测试 | `tests/*.test.ts`（vitest，0.33.0 共 **753 例 / 68 个文件**，含夹具守卫 24 例；0.32.0 为 `journeyLayout` 15、`journeyCanvas` 6、`journeyModal` 10；0.31.0 为 689/63、`journeyModel` 25、`journeyModal` 6；0.30.2 为 657/61、`pieFidelity` 16、`pieEditor` 15；0.30.1 为 656/61；0.30.0 为 648/61；0.29.2 为 626/59、0.29.1 为 621/59、0.29.0 为 615/59、0.28.0 为 597/55、0.27.0 为 594/55；更早版本见 §4 与各版本 §41–§66） |

安装：把三个文件放进 `vault/.obsidian/plugins/pele-visual-workbench/`，在 Obsidian 设置里启用。旧 `pele-editor` 目录可保留作回滚，但不要同时启用两个入口。
**每次改动必须 bump `manifest.json` 的 `version`**，否则 Obsidian 会继续用缓存的旧 `main.js`（这个坑害过我们多次）。

---

## 3. 目的与边界

**要解决的问题**
- Obsidian 1.15 之后，`click X "[[笔记]]"` 不再能跳转（Pele 不认 wikilink），必须写成「节点文字 = 笔记名 + `internal-link` class」。
- Mermaid 源码对非程序员不友好：改一个节点要记住 `A["文本"]` 的语法、`class`、`style`。
- 复杂图（流程图）需要**结构级**编辑：加子节点、连线、打包子图，而不是拖坐标。

**明确不做**
- 不做自由布局/坐标持久化：Pele 会把源码重新排版，坐标存了也没用（这是本项目最重要的产品判断）。
- 不自己实现渲染器、布局引擎、Mermaid 解析器全量。
- 不做实时写回（0.9.4 已移除）：草稿模式 + 一次写入，Obsidian 原生撤销一步到位，实际使用没有差别。
- 不追求覆盖全部 30+ 图类型的可视化编辑：流程图走画布，饼图/甘特走表单，其余走模板 + 源码。
- **不做显示层 SVG 后处理**（拉直线、改节点坐标、重排连线）：正文说过「靠修改显示 SVG 拉直线，会让编辑器、笔记和导出三者不一致」——布局是 Pele 的职责，我们只读它暴露的 `data-id` 做命中，不做几何改写。

---

## 4. 现状（历史快照，0.9–0.11）

> **这一节是历史验收记录，不是当前状态。** 版本、测试数和性能数字按各小节日期封存；当前状态只看 §0。§4.25–4.28 保留在 §11 之后（0.30.2 从备份恢复），编号保留，不表示它们属于 §4.3–4.24 的同一时间线。

### 4.1 功能清单（已实测）

**入口**
- 实时预览：每个渲染出的 Mermaid 图右下角出现铅笔按钮（`.pg-embed-edit`），点开即编辑。
- 源码模式：围栏下方一行出现「结构编辑」装饰按钮（`.pg-block-edit`）。
- 命令面板：`编辑 Mermaid 结构`、`插入 Mermaid 模板…`、`撤销上一次结构编辑`、`切换界面语言`、`显示快捷键与帮助`。
- 编辑器右键菜单：`在 Pele 结构编辑器中打开`。

**画布（flowchart）**
- 选中（单击 / Shift 多选 / Shift 框选）、属性面板、14 种形状、8 套配色、填充/描边/文字色/线宽/虚线边框。
- 拖拽节点边缘到另一节点连线，松手弹出 5 种线型（箭头/实线/虚线/粗线/双向）。
- 右键节点：加子节点、加并列节点、复制、打包子图、取消子图、删除。
- 右键连线：反转方向、编辑文字、实线/虚线/粗线、删除连线（命中区 18 px 透明描边，且带几何兜底）。
- 打包/取消子图（多选批量）、方向切换 TB/LR、缩放（滚轮 / 按钮 / 适配）、平移。
- 撤销/重做：80 步快照；`Ctrl+Z` / `Ctrl+Shift+Z`；输入框内走浏览器原生文本撤销。
- 双击节点/连线/子图标题原位改名（新建节点不再弹框，改名在右侧面板）。
- 代码抽屉：实时显示生成的 Mermaid，可编辑；选中节点/连线时把对应源码行设为 `textarea` 选区并滚动到位（`serializeWithAnchors` 提供字符偏移）。注意这是**选区**不是高亮：抽屉没聚焦时看不见，属于有意取舍（见 §4.4 末尾）。

**其它图类型**
- 饼图（含 `pie showData`）、甘特图：专用表单编辑器 + 实时预览。
- 时间线、看板、四象限：走**通用表单生成器框架**（`formSpec.ts` + `builderModal.ts`），同一套 UI，新增类型只写一份 `FormSpec`。
- 32 个模板（4 大类），卡片带 Pele 实时缩略图；按 `pele.supports()` 标记不支持的模板。
- 其他类型：模板插入源码 + 语法守卫提示。

**写入与守卫**
- 草稿模式：编辑期间不动笔记，点「保存」一次性写回（单次 `replaceRange`，一次 `Ctrl+Z` 可整体回退）。
- 写回前用 `window.pele.parse()` 真解析；失败则红条 + 暂停写回（不会把坏语法写进笔记）。
- 写回前后校验围栏数量，异常自动 `editor.undo()` 回滚。

**导出**
- SVG：把 `getComputedStyle` 全部内联成独立文件（不依赖 Obsidian 的 CSS 变量）。
- PNG：3× 光栅化。
- PDF：无损 Flate RGB（无字体嵌入，文字为位图）。
- 导出目录可配置（默认 `可视化`）。

**i18n**：中文为源语言，英文词典 93 条，命令可切换，缺失条目回退中文；无运行时开销（只在字符串构造时查表）。

### 4.2 验证口径

- `npx vitest run` → **275 条 / 16 个文件**（`blocks 9` / `dataEditors 11` / `editSession 7` / `contract 6` / `fixtures 24` / `formSpec 12` / `mindmap 22` / `mindmapAutoExpand 7` / `mindmapMoveRelative 5` / `editCapability 10` / `sourceSession 13` / `sourceAssist 17` / `model 18` / `links 4` / `roundtrip 58` / `syntaxMatrix 52`；`roundtrip.test.ts` 用 npm `pele@1.13.0` 做语义裁判，语料自动展开；`fixtures.test.ts` 守卫手动验收夹具；`contract.test.ts` 只验证 npm Pele 的 SVG 形状与选择器，不替代宿主验收）。
- `npx tsc --noEmit -skipLibCheck` → 干净。
- 真实 vault 内用 `obsidian "vault=test" eval code=...` 做 DOM 级断言（节点数、SVG 数、选区、写回后 md5、`editor.undo()` 后的 md5）；测试库为 `E:\test`，不要动 `D:\NoteALL\笔记`。
- 已知环境限制：窗口最小化（`document.hidden === true`）时 Chromium 会节流，编辑器的自动落盘会延迟，测试要用「缓冲区内容」判断而不是立刻看磁盘。

### 4.3 0.11.1 / 0.11.2 修复记录（表单窗口、表单排版、双击行为）

- 表单类窗口（quadrant / kanban / timeline）现在可拖拽右下角改变大小，比例与流程图窗口共用 `modalWidthRatio / modalHeightRatio`，下次打开沿用：
  - `src/builderModal.ts`：`BuilderOptions` 增加 `sizeRatio` 与 `onResize`；`onOpen()` 调 `applySize()` + `installResizer()`（620×420 起，最大视口 −48px，松手写回比例）。
  - `src/main.ts`：构造 `BuilderModal` 时传入 `sizeRatio` / `onResize`（原先只传了 5 个参数，所以表格类图表没有把手）。
- 表单排版收紧，长中文不再挤进边框：
  - `styles.css` 末尾新增一段：`.pg-builder .pg-field{margin:0}`、`.pg-field>.pg-label{margin:0 0 6px}`、`.pg-builder-form{gap:14px}`、`.pg-input{box-sizing:border-box}`、`.pg-data-row{grid-template-columns:repeat(auto-fit,minmax(96px,1fr)) 32px}`，并把两栏比例调成 `1.15fr / 1fr`（≥861px 生效）。
  - 饼图/甘特窗补上 `min(720px,86vh)` 固定高度与右下角把手（`src/dataEditors.ts`），表格区 `flex:1 1 auto`、预览区最多 40%。
- **0.11.2：取消“双击空白处新建节点”**（`src/editor/modal.ts:72-77`）。0.11.0 的 `onDoubleClick` 在空白处调用 `addNodeAndEdit()`，每双击一次就追加一个「新节点」并在节点位置弹出改名框，Pele 重排后框会跳位，连点两次会叠出多个框，体感像“弹窗乱飞”。现在双击只对节点/连线/子图改名；新建节点走工具栏 `+`、Tab（子节点）、Enter（并列节点）。
- 未改变的部分：代码抽屉里“选中节点 → 源码选区”的高亮仍是 textarea 选区，**没有重新引入 `focus()`**（见 7. 已知坑：抢焦点会让 Delete/Tab 落进文本框）。若需要可见高亮，建议加行背景层而不是聚焦。
- 0.10.0 存档（用于回滚对比）：`D:\AIH\OAI\_pe_backup\` 下有 `src-0.10.0\`（完整源码）、`plugin-0.10.0\{main.js,manifest.json,styles.css,data.json}`（可直接回装的构建产物）、`styles.0.10.0.css` 以及关键组件 `modal.ts` / `view.ts` / `model.old.ts`。

### 4.4 0.11.4 修复记录（属性面板、新建节点、浮层漂移）

用户在真实笔记里发现三处交互问题，逐条定位、修复并实测（截图见对话记录）。

**① 属性面板不刷新**
- 现象：在右侧「文字」输入框里改字，不按回车直接点另一个节点，面板仍显示上一个节点。
- 根因：画布 `pointerdown` 调了 `preventDefault()`，输入框不会失焦；而 `Inspector.render()`（`src/editor/inspector.ts:17-18`）有一条“焦点还在输入框里就直接 return”的保护。两个行为叠加 → 面板永远不重绘。
- 修法：新增 `Inspector.blurActiveField()`；`modal.refresh()` 在 `reason === "selection"` 时先失焦（`change` 事件会先提交文字），再 `inspector.render()`。
- 实测：在 `apply` 的输入框里填「草稿没回车」→ 点 `review`，`.pg-id` 由 `apply` 变为 `review`，旧输入框失焦。

**② 新建节点仍弹改名框**
- 现象：点击工具栏 `+`、Tab、Enter 新建节点后，节点旁弹出改名框，Pele 重排后框会跳位。
- 根因：`addNodeAndEdit()`、`addRelative()` 末尾都调用了 `editText()`。
- 修法：两处都删掉 `editText`，只做「新建 + 选中」；改名统一走右侧属性面板，或双击已有节点原位改。
- 实测：点 `+` 后节点数 +1，`.pg-inline-edit` 数量为 0。

**③ 连线样式菜单漂移**
- 现象：从节点拖到另一个节点后，5 个线型按钮出现在远离鼠标的位置（截图里跑到窗口右下角）。
- 根因：浮层用 `position: fixed; left: clientX`，但 Obsidian 的 modal 创建了包含块——不是靠 `transform`（实测 `getComputedStyle` 一路都是 `none`），于是 fixed 相对 modal 定位，整体偏移 modal 左上角。探针实测：`left:100px; top:100px` 落在 `(436, 221)`，而 modal 在 `(336, 121)`。
- 修法：新增 `src/editor/floating.ts`——`fixedOrigin()` 在同一父容器插入 1×1 的 fixed 探针，量出真实原点；`placeFixed()` 用 `client − origin` 定位并夹取视口；`editText()`（`modal.ts`）与 `openEdgeMenu()`（`canvas.ts`）都改用它。
- 实测：菜单落点与鼠标距离 **1 px**，且完全在视口内。

**验证与产物**
- `tsc` 干净；`vitest` **107/107**；`main.js` 208.8 KB。
- 已部署到 `D:\NoteALL\笔记\.obsidian\plugins\pele-editor\`（manifest 0.11.4），`obsidian "vault=笔记" reload` 后版本确认 0.11.4。
- 用户笔记 md5 `b4b2c114…` 前后一致：测试只开弹窗、未保存，没有任何写回。（**该哈希属于后来发现的已损坏版本，见 §4.9 基线表，不能再用作判据**）

**关于“代码高亮强调色”**
- 0.10 靠 `codeArea.focus()` + `setSelectionRange` 显示选区；0.11 去掉了 `focus()`（避免抢焦点：否则点完节点紧接着按 Delete/Tab 会落进文本框改字），所以 textarea 失焦时选区不可见。这是有意的取舍，**不要为了高亮把 focus 加回来**。若需要可见高亮，做行背景层而不是聚焦。

---

### 4.5 0.11.5 → 0.11.11 响应式布局改造（2026-11-08）

**背景**：750–800 px 的真实 Obsidian 窗口下，旧版按“记住的弹窗比例”开窗（用户的比例是 0.6505），弹窗只有 480 px，画布被属性栏挤到 **160 px**，工具栏拆成 3 行，状态条与代码抽屉（160 px）都读不了。用户给出的验收标准：712×866 真实窗口下节点可读、连线可点、源码可读、缩放条完整；560–820 用覆盖层属性栏；<560 再试上下布局，**若画布高度不可用就不算通过**。

**方案（P0 + A/B）**
- **P0 小窗忽略记忆比例**：`applySize()` 只在 `vw ≥ 900` 时用 `sizeRatio.width`，`vh ≥ 700` 时才用高度比例；否则用 `min(1180px, 94vw) / min(820px, 88vh)`。**只影响显示，不回写 settings**（用户的 0.6505 仍保留，宽窗时恢复）。
- **A 覆盖层（560–899）**：`layoutMode()` 返回 `narrow`，弹窗加 `is-narrow`；属性栏 `position:absolute; right:0; width:min(300px,78%)`，默认 `visibility:hidden`（屏外），由工具栏 `panel-right` 开关切换 `.is-open`。画布始终占满整宽。
- **B 上下堆叠（<560）**：~~`is-tiny` 下 `.pg-main` 改列方向，属性栏在画布下方（`max-height:40%`）~~ —— **此方案已在 0.11.17 废弃**，tiny 改为“底部覆盖层”，见 §4.6 第 3 条与 §4.7。
- **抽屉**：窄/小窗下 `width:100%`（弹窗整宽）；打开抽屉时自动收起属性覆盖层，避免二者争同一块画布（`.drawer-open`）。
- **工具栏**：窄窗 `gap:2px`、隐藏「方向」文字标签、`select` 限宽 112 px、图标 28 px，使「保存/还原」留在一行（实测 45 px 单行）。
- **缩放**：布局切换后自动 `zoomFit()`；tiny 下保底 62%，避免“适配”把图缩到看不清，超出部分靠拖拽看。

**实测（0.11.11，真实窗口 712×866，内容区 699）**

| 检查项 | 结果 |
| --- | --- |
| 弹窗尺寸 | 668×628（不再被 0.6505 压成 480） |
| 画布 | **620×470**，节点可读 |
| 属性栏（默认） | `visibility:hidden`，x=672（屏外）；画布不被压缩 |
| 属性栏（开） | 300×498 覆盖层，x=366；画布仍 620 宽 |
| 代码抽屉 | 620×90，textarea 620 宽，首行 `behavior["行为"]` 可直接读词 |
| 工具栏 | 单行 45 px；保存按钮在行内（x≈596） |
| 缩放条 | 137 px 完整显示（57%），左端「−」不再被裁 |
| 连线操作 | 拖 `behavior → normal`：目标节点出现高亮、松开弹出 5 种样式菜单、边 13→14 |
| 放弃修改 | 「还原」后边回到 13，主图 md5 `B4B2C114…` 不变（**注意：该 md5 是 2026-11-05 已损坏版本的基线，不是现在的基线**；现行基线见 §4.9） |

**实测（519×820，tiny，已过时——见 §4.6/§4.7）**：0.11.11 时 tiny 还是上下堆叠（画布 440×248、属性 440×196 常驻）；0.11.17 起改为底部覆盖层（画布保持整高 432，属性按需覆盖、最高 62%），0.11.18 起打开覆盖层会自动平移让选中对象可见。当前行为以 §4.7 为准。

**踩坑（新增）**
- Chromium 在窗口被其它应用遮挡时会**冻结 CSS 过渡**：`transform: translateX(102%) → none` 会停在半开位置，看起来“开关没反应”。属性覆盖层因此改成 `transition:none` + `visibility` 瞬时切换（0.11.8）。
- `obsidian dev:screenshot` 在窗口被遮挡时会返回**旧帧**（两次截图 md5 相同），验收前必须 `ShowWindow(SW_RESTORE)` + `SetForegroundWindow`；`window.resizeTo()` 只能在非最大化窗口生效。
- 布局断点用 `window.innerWidth`，不是弹窗宽度——弹窗宽度受 `sizeRatio` 影响，不能当断点依据。

### 4.6 0.11.12 → 0.11.17 复查修复（resize 重置、抽屉适配、tiny 覆盖层 —— 取代 §4.5 的上下堆叠）

代码审查发现 0.11.11 有两处“状态被无故重置”，已修并复测：

1. **同一断点内 resize 会重置属性栏与缩放**（`applyLayout()` 直接绑 `window.resize`，每次都清 `is-open` 并 `zoomFit()`）。修：记 `layout` 字段，**只有断点真正变化才重置属性栏并重新适配**；同断点内的尺寸变化只更新 CSS 类。
2. **抽屉开合不重算视口**（画布高度变了，图可能被裁）。修：`Canvas.adjustToViewport()`——装不下才缩小、绝不放大，并修正平移；打开抽屉时记录 `drawerZoomBackup`，关闭时**若用户没在抽屉里手动改过缩放**才还原（新增 `Canvas.setZoomLevel()`），改过就尊重用户比例。
3. **tiny 不再常驻 40% 属性的上下堆叠**：堆叠时画布只剩 269 px，62% 下图表仍被裁。改为**底部覆盖层**（默认 `visibility:hidden`，开关点开才覆盖，最高 62%），画布保持 432 px 整高；适配保底 0.55（439×432 画布下 55% 可完整显示 345×416 的图）。属性开关在 narrow/tiny 都可见。

复测（0.11.17，真实窗口）：

| 场景 | 结果 |
| --- | --- |
| 712 narrow：属性打开 + 手动放大到 96% | 96% 保持 |
| 同断点 resize 760 → 711 | 属性仍开、`aria-expanded=true`、缩放仍 96%（0.11.12 前会掉回 fit） |
| 712 抽屉打开（无手动缩放） | 61% → 50%，图 312×376 完整落在 619×409 画布内 |
| 同上，关闭抽屉 | 还原 61%，图 386×464 完整落在 619×505 内 |
| 抽屉内手动放大到 78% 再关闭 | **保持 78%**，不被强制缩回 fit |
| 519 tiny 默认 | 画布 439×432，55%，图 345×416 完整可见；属性层隐藏 |
| 519 tiny 打开属性 | 覆盖层 439×212 浮在画布底部（画布尺寸不变）；图下半被遮住，关闭即恢复 |

**已知取舍**：tiny 的属性覆盖层会遮住画布下半部分（覆盖层本来如此）；如果后续觉得碍事，可在打开属性时自动把画布平移（pan）到上半区，而不是改布局。

### 4.7 0.11.18 → 0.11.21 属性面板避让选中对象（tiny/窄窗）

问题：tiny 把属性面板改成底部覆盖层后，面板会盖住正在编辑的节点（尤其选中图下半区时），不符合“选中对象始终可见”的体验要求。

实现（`src/editor/canvas.ts` + `src/editor/modal.ts`）：

- `Canvas.panOffset` / `setPanOffset()` —— 允许上层记录与还原视图平移。
- `Canvas.selectionScreenRect()` —— 当前选中节点/连线/子图的屏幕矩形。
- `Canvas.bringSelectionInto(bounds, margin)` —— **只在被遮住时做最小幅度平移**，不改缩放、不整图上推。
- `Modal.fitSelectionAroundInspector(open)` —— 打开时按布局算“可用区域”：tiny 取面板上沿以上、narrow 取面板左沿以左；必要时平移；关闭时若用户期间没自己平移/缩放（比对打开后的 pan/zoom），把视图恢复原样；用户动过就尊重用户视图。

另一个必须记的坑：**窗口被遮挡（后台）时 `requestAnimationFrame` 会被节流/暂停**，原先用 rAF 包裹的 auto-pan 在评测环境里静默不执行。已改为 `setTimeout(…, 0)`（不依赖绘制帧）。

复测（0.11.21，519×820 真实窗口，缩放 55%）：

| 场景 | 选中对象 | 打开面板后 | 关闭面板后 |
| --- | --- | --- | --- |
| 选中上半区节点 `behavior` | y 268–295 | 仍可见（不越界），pan y 12 → 15.6 | 还原 pan y = 12 |
| 选中下半区节点 `med_causes` | y 579–672 | 自动上移，落在面板上沿（423）之上，pan y = −203.9 | 还原 pan y = 12 |
| 打开面板后用户手动横向平移 | — | pan x 46.8 → −73.2 | **保持 −73.2**（不强制回退） |

缩放始终 0.55（避让不缩放）；测试结束 `还原` + Esc，主图笔记 md5 仍为 `B4B2C114…`。

### 4.8 0.11.22 → 0.11.23 入口稳定性回归 + 多选避让 + 视觉区分

**入口回归（4 块测试笔记：flowchart / pie / gantt / timeline，中间 16 段填充制造虚拟滚动）**

| 场景 | 结果 |
| --- | --- |
| Live Preview：每个渲染块 | 恰好 1 个 `.pg-embed-edit`，1 个 `svg.pele` |
| 逐块点击铅笔 | flowchart → 结构编辑器（3 节点 甲/乙/丙）；pie → 「编辑饼图」；gantt → 「编辑甘特图」；timeline → 时间线表单（预览 2024/起步/2025） |
| 滚到底（虚拟滚动新挂载的块） | 2 个 embed / 2 个铅笔，点击打开对应 gantt/timeline |
| 切到源码模式 | `.pg-block-edit` 出现在闭合围栏下一行（2 个可见块），点击打开对应块；`.pg-embed-edit` 归 0 |
| 再切回 Live Preview | 铅笔回到每个 embed（1:1），`.pg-block-edit` 归 0 |
| 上下滚动 6 次 | 每次 embed/pill 均 1:1，孤儿铅笔 0（无重复挂载、无泄漏） |
| 在第 1 块上方插入 3 行后再点铅笔 | 仍打开第 1 块（点击时按 `posAtDOM` 重新定位），撤销后恢复 |
| 阅读视图（长文懒渲染） | 视口内的每个 `.mermaid` 各 1 个 `.pg-edit-badge`；滚到底部后 gantt/timeline 也各 1 个 |

**未覆盖 / 已知边界（记录在案，非本轮阻塞）**：触摸/手写笔事件、移动端弹出软键盘后的视口变化、两个叶子同时打开同一笔记时的铅笔归属、块内嵌套 code fence 的极端写法。

**多选避让修复（0.11.22）**：`Canvas.selectionScreenRect()` 从 `querySelector` 取第一个改成**取所有 `.pg-selected/.pg-edge-selected` 的并集**，多选跨面板边界时整组一起让位。519 实测：选 2 个节点（中段 + 底部）→ 打开属性面板后两者都落在面板上沿之上（bottom 254 / 403 ≤ 421），缩放不变（1.5516），关闭后视图还原（translate y 17.27 保持）。

**视觉区分（0.11.23）**：选中态保持主题强调色常亮光晕；连线目标态改为**蓝色 + 呼吸动画**（`--color-blue`，1.05s ease-in-out，`prefers-reduced-motion` 关闭动画）。519 与 712 两档截图确认两态不再混淆。

### 4.9 0.11.24 语法矩阵阶段（2026-11-08）

**目标**（用户口径）：先列清“已支持 / 原样保留 / Pele 不接受 / 会丢”，再为每类准备旧写法、常见写法、Pele 写法的真实语料；每种语法必须同时满足五项：能打开、能渲染、未修改逐字节保格式、改相关对象不丢 raw、保存后 Pele 语义一致。

**新增交付物**

| 文件 | 内容 |
| --- | --- |
| `docs/SYNTAX-MATRIX.md` | 状态定义 + flowchart 八张分表（头部/方向/节点/连线/子图/样式/交互/分隔）+ 其它图表类型表 + 五项验证命令 + 已知写回行为 + P0/P1/P2 清单 |
| `tests/syntaxMatrix.test.ts` | 52 例：`SUPPORTED` 41（五项断言）、`RAW` 2（原样保留）、`REJECTED` 7（Pele 拒绝时我们不崩不改）、标签引号风格 3（0.11.25 新增） |
| `src/model.ts` | `flowchart-elk` 头、`GraphNode.markdown`（反引号标签保真）、`GraphEdge.eid`（`e1@-->` 保真）、`accDescr { … }` 块整体保留 |
| `src/flow/syntax.ts` | `EdgeOp.eid` |

**P0 补的四种写法（实测）**

| 写法 | 之前 | 现在 |
| --- | --- | --- |
| `flowchart-elk TD` | 当 unknown 头，编辑后可能出现重复头 | 正常解析，编辑只改节点行 |
| `` A["`**粗体**`"] `` | 改名后 Pele `Lexical error` | 保持反引号包裹，改名后仍合法 |
| `A e1@--> B` | 整行 unknown（改别处不丢，但不可编辑） | 解析成边并保留 `e1@` |
| `accDescr {\n…\n}` | 块内文本被当节点，编辑会造出假节点 | 整块原样保留，不再进入模型 |

**验证**：`npx tsc` 干净；`vitest` **156/156**（0.11.24 当时口径：原 107 + 矩阵 49；0.11.25 后矩阵 52、总计 159）；`main.js` 223,830 B；0.11.24 部署到 `D:\NoteALL\笔记\.obsidian\plugins\pele-editor\`。Obsidian 实测（临时笔记）：`flowchart-elk` + markdown 标签 + `e1@` 三节点图打开、改名保存后头/反引号/边 id 全部保真；`accDescr {}` 块与 `` `code` `` 标签原样写回。

**已知未覆盖（写进矩阵 §5 的 P1/P2）**：`A@{ shape: rect, label: … }`（Pele 新语法，原样保留）、多行引号标签（Pele 接受但当前按行切分，原样保留）、内联定义节点首次改名会补一行显式定义（语义等价）、子图内建边会移到子图外（语义等价）。是否实现按真实使用频率决定，见 `docs/SYNTAX-MATRIX.md` §5.0。

**测试基线（务必区分新旧）**

| 基线 | md5 | 含义 |
| --- | --- | --- |
| 旧基线 | `B4B2C1146637A51B3B17D00E2BCFE2CD` | 2026-11-05 16:20 之后**已损坏**的版本（只剩第 1 块），早期多轮“md5 未变”的检查都是拿它当基准，结论无效 |
| 恢复基线 | `D8C83D2B5DED56FA17D03C377B508C1C` | 2026-11-08 11:21 从 16:19 快照恢复后的 10 块版本（3561 字符），曾作为回归基线 |
| **现行（2026-11-08 11:50 起）** | `34EBD44C4B9DC6397BF01246ED184D54` | 作者本人精简后的版本（2026-11-08 已确认）：只剩 1 个 flowchart 块（44 行 / 1453 字符，无 sankey 与 `graph TD`）。此后不要再按“10 块完整版”做验收，改用 §4.12 的夹具 |

每次测试前先 `vault.adapter.read(path)` 取当前内容并现算 md5，不要复用记忆里的哈希；测试后重新读盘再比对。

**进度附注（事故与恢复）**：本轮排查时发现主图笔记在第 1 块之后丢失了 sankey / `graph TD` 等块（当时只剩 1 块 + 一段测试图内容，md5 `846AC844…`）。已从 Obsidian 文件恢复快照（2026-11-05 16:19，4.33 KB）取回全部 10 个块并写回：现为 3561 字符、10 个 mermaid 块、全部通过 `window.pele.parse`，md5 `D8C83D2B…`。损坏版本另存为 `…-图1-….damaged-20261108.md` 供比对。教训：**任何对真实笔记的运行期测试都必须先备份并核对 md5，且测试后要重新读盘确认**。

---

### 4.10 0.11.25 文档清理 + 引号风格保真（2026-11-08）

**文档清理（针对 0.11.24 之前的过期记录）**

1. §4.5 / §4.6 的 tiny 上下堆叠已标为“0.11.17 废弃”，现行方案见 §4.6 覆盖层与 §4.7 避让。
2. §8.5 视觉状态更新：选中 = accent 双层 glow；连线目标 = 蓝色 + 1.05s 呼吸；测试数改为 159（0.11.25 实测）。
3. §8 P2 解析器债务更新：`id@-->`、markdown 标签、`flowchart-elk`、`accDescr {}` 已完成（0.11.24）；按真实频次剩余项见下。
4. 文末版本号统一为 **0.11.25**。
5. §4.9 增加“测试基线（务必区分新旧）”表：旧 `B4B2C1146637A51B3B17D00E2BCFE2CD` 是已损坏版本，早期 md5 结论不复用；现行基线 `D8C83D2B5DED56FA17D03C377B508C1C`（3561 字符、10 块）。每次测试现读现算。

**用法频次（决定后续是否扩语法）**

扫描两个 vault 的 5430 个 Markdown：mermaid 块 48、flowchart 块 39、内联定义边 154、子图 4（子图内边 9）、`A@{ shape }` 0、多行引号标签 0、`e1@` 0、`flowchart-elk` 0、`accDescr` 块 0。

结论：语法覆盖只按“笔记里真的写了什么”扩张。`A@{ shape }`、多行标签保持原样保留（🟡），不建模；子图内边留原位（9 处）与“纯提及改名补定义”降为可选 P1/P2。

**P0.1 引号风格保真**

- 无引号源 `a[开始]` 改名后仍是 `a[开始改]`；带引号源 `a["开始"]` 改名后仍是 `a["开始改"]`；新插入节点默认带引号。
- 覆盖 154 处内联定义边的最高频场景。
- `tests/syntaxMatrix.test.ts` 新增 3 条专项断言；全仓 **159/159（7 个文件）**。注：此前一次记录里的 162 是当时包含临时探针测试文件 `tests/_inline_probe.test.ts` 的数字，该文件已删除，正确口径为 159。
- 实测（Obsidian 1.15，临时笔记）：两种风格双向验证通过，写回只改标签本身。
### 4.11 0.11.26 响应式 CSS 收敛（2026-11-08）

**背景**：窄窗规则从 0.11.5 一路打到 0.11.15，`styles.css` 尾部同时存在多套覆盖——
`.pg-modal.is-narrow .pg-inspector` 先写 `transition: transform 140ms`，0.11.8 又补一条 `transition: none`；
两条重复的 `transform: none !important`；tiny 的旧“上下堆叠”块（`flex-direction: column` + `max-height: 40%`）
与后来的“底部浮层”块并存，靠后者覆盖前者生效。级联太长，改一个断点要看三处。

**改法**：把 984 行之后整段重写为按模式分组（基础 / 窄窗 560–899 / 极窄 <560），
每个选择器只出现一次；去掉过渡与 `!important`，覆盖层统一 `visibility + transform` 瞬时切换
（窗口被遮挡时 Chromium 会冻结 transform 过渡，动画会停在半开位置，见 §7 第 13 条）；
`.pg-status-host` / `.pg-code-drawer` 的整宽合并进各自模式。

**结果**：`styles.css` 1079 → 1054 行（24 179 → 23 360 字符），窄窗相关规则 18 组 → 11 组；
全文件 `!important` 只剩 `:238` 那处既有的焦点描边。

**验证（0.11.26，真实 Obsidian）**

| 窗口 | 模式 | 关键量 |
| --- | --- | --- |
| 1518×909 | 常驻 | inspector `position:static` 272×657，属性开关 `display:none` |
| 712×866 | 窄窗 | canvas 649×633；属性层收起 `visibility:hidden + translateX(306px)`，展开 `transform:none`、`aria-expanded=true`；抽屉 649×119；工具栏单行 45px；缩放条 143px |
| 519×820 | 极窄 | canvas 461×591（整高）；属性层收起 `translateY(216px)`，展开 `transform:none`、`max-height:62%`、落点 y=576；开关高亮 |

`tsc` 干净、159/159（加入夹具守卫前的口径；现为 183）、`main.js` 224 181 B、manifest **0.11.26**；临时笔记 `zz-rwd.md` 已删，
主图笔记本轮未写入（见 §4.9 基线表：该文件 11:50 起已是单块版本 `34EBD44C…`）。

**守则**：以后加断点或调审美，只改对应模式那一组，不要在文件尾部追加覆盖块；覆盖层只用
`visibility + transform`（瞬时），不要再引入过渡动画。

---

## 4.12 手动验收夹具（0.11.26 起）

**背景**：此前直接拿作者的主图笔记当验收对象，先后出现过两次误写（见 §4.9）。现改为
“仓库里维护夹具 → 同步到专用目录 → 只在该目录里验收”。

| 夹具 | 覆盖 | 打开后应看到 |
| --- | --- | --- |
| `01-flowchart-core.md` | 方向、内联/独立定义、`([" "])`/`{" "}` 形状、边标签与三种线型、子图、classDef/class、style、原生内链、`%%` 注释 | 结构编辑器 9 节点 / 10 边，状态条 `结构有效` |
| `02-syntax-edges.md` | `flowchart-elk`、反引号 markdown 标签、`e1@` 边 id、`accDescr {}`、`;` 单行、`--x` / `--o` | 结构编辑器可开、可保存，头与 `e1@` 原样保留 |
| `03-data-forms.md` | pie `showData`、gantt（section + after）、timeline、kanban、quadrantChart | pie/gantt 打开 `pg-data-modal`（pie：标题「每周时间分配」、showData 勾选、4 行；gantt：4 行），kanban 打开 `pg-builder`（2 列 2 卡，标题为空） |
| `04-perf-120.md` | 由脚本生成的大图（当前 120 节点 / 125 边） | 用于拖拽、缩放、命中与全量重渲染耗时 |

**同步与清理**

```bash
node scripts/vault-fixtures.mjs --vault "D:\NoteALL\笔记"          # 复制到 <vault>/_pele-editor-test/
node scripts/vault-fixtures.mjs --vault "D:\NoteALL\笔记" --clean   # 验收完删掉整个目录
node scripts/gen-perf-fixture.mjs                                  # 重新生成 04（120 节点）
```

**四条铁律**

1. 验收只动 `<vault>/_pele-editor-test/`，不要用真实笔记（尤其主图与病历类笔记）。
2. 夹具顶部 frontmatter 带 `fixture:` 字段，便于识别和批量清理。
3. 改完夹具先跑 `npm test`：`fixtures.test.ts` 会用 npm `pele` 解析每个块，并对流程图做
   `parse → serialize` 的逐字节校验，漂移即红。
4. 新增/删除夹具时，同步更新 `tests/fixtures/vault/README.md` 和测试里的文件清单。

---

### 4.13 0.11.27 表单类正确性修复（2026-11-08）

**触发**：用户用夹具 03 验收时发现——`%% fixture:` 注释写在关键字之前，pie 的 `showData` 丢失、
gantt 把真正的头当成尾随行，序列化后 Pele 报语法错误；同时草稿模式在表单编辑器里没有生效、
通用表单保存后不等写回结果就关窗。

**修复**

1. **前导注释保留**（`src/dataModel.ts`）：`PieDoc` / `GanttDoc` 增加 `leading?: string[]`；
   `parsePie` / `parseGantt` 先收集关键字之前的空行与 `%%` 注释，再从真正的头行解析；
   序列化时原样放回块首。`showData` 仍认 `pie showData` 这一行。
2. **表单生成器同样保留前导注释**（`src/formSpec.ts`）：新增 `splitLeading()` 与 `startWith()`；
   timeline / kanban / quadrant 的 `generate` 前置 `values.leading`。kanban 的 `%%` 行只在“还没有列”
   且不以 `fixture:` 开头时才当标题；列/卡片 id 正则放宽到 `/^[^\s[\]]+\[(.*)\]$/`，支持 `待办[待办]`。
3. **草稿模式生效**（`src/dataEditors.ts`）：`realtime === false` 时 `touch()` 只刷新预览、不排定时写回；
   底栏给「还原 / 放弃 / 保存」，实时模式保留「还原 / 关闭」。
4. **保存等写回结果**（`src/dataEditors.ts`、`src/builderModal.ts`）：`onSave` 返回 `Promise<boolean> | boolean`；
   先 `pele.render` 试渲染，再 `await onSave`，只有 `ok !== false` 才 `close()`，被拒时保留窗口与修改。
   `src/main.ts` 的 `onSave` 直接返回 `void save(next)`。
5. **夹具元数据不再进图**：`03-data-forms.md` 里的 `%% fixture:` 改成普通说明注释；夹具身份只由文件名表达。
6. **`docs/SYNTAX-MATRIX.md` 能力表纠偏**：sequence / mindmap / ER / state / class 标为「🟡 仅源码」，
   与实际入口一致；表单类补注“关键字前注释保留”。

**新增守卫**：`tests/fixtures.test.ts` 对 pie / gantt / timeline / kanban / quadrant 逐块做
`parse → generate → pele.parse` 往返，并断言 pie 的 title/showData/4 行、gantt 的 title/dateFormat/4 行/`after a1`；
`tests/dataEditors.test.ts` 增 4 条前导注释用例。

**验证**：`tsc` 干净；**183/183**；`main.js` 226 900 B；manifest **0.11.27**，部署到
`D:\NoteALL\笔记\.obsidian\plugins\pele-editor`（md5 `4442F647E23447779C7EA030E785ECCA` 两端一致）。
真实 Obsidian：pie 打开标题/开关/4 行/预览正确；改标题等 1.4 s 磁盘不变（草稿）；「放弃」不写且关窗；
「保存」后缓冲区与磁盘都保留前导注释、`pie showData` 与新标题，后续 gantt 块未受影响；
kanban 夹具带 `%% fixture: kanban` 时标题为空、正文无该标记，保存后标记只出现一次。

**余项**：表单类与画布类的视觉统一（标题层级、字段间距、预览底色、按钮位置）尚未做，留给下一轮
“统一编辑器行为与外观”；mindmap 结构化编辑也未开始。

---

### 4.14 0.11.28 → 0.11.31 三类编辑器统一外壳（2026-11-08）

目标只统一**外壳**（标题、状态、间距、预览、操作区），各类型保留自己的画布 / 表格 / 层级布局。

**新增共享层** `src/editor/shell.ts`

| 导出 | 作用 |
| --- | --- |
| `setEditorTitle(modal, chip)` / `updateEditorTitle(modal, chip, dirty)` | 标题固定「Pele 结构编辑器」，`chip` 是类型标签（流程图 / 饼图 / 甘特图 / 看板 / 时间线 / 四象限），有未保存修改时 chip 后出现 `●` |
| `createStatusBar(host)` | 顶部一行状态：`is-ok`「结构有效 · N 节点 · M 连线」、`is-warn`「有 N 行写法暂未覆盖」、`is-error`（中文报错首行） |
| `createPreviewPanel(host, label)` | 统一「预览」面板：`.pg-preview` + head + body，body 内自适应缩放 |
| `createFooter(host, actions)` | 底部操作区：`{ label, primary?, cls?, onClick }`，主按钮统一绿色 |

**接入**
- `src/editor/modal.ts`（画布）：标题走 `setEditorTitle`，状态条取代原先内嵌在抽屉里的提示；保存/还原从工具栏移到底部 footer，工具栏只保留动作；抽出 `revertToOriginal()`。
- `src/dataEditors.ts`（饼图/甘特）：去掉 body 里的 `<h2>`，标题 + chip 由 shell 提供；预览换成 `createPreviewPanel`；状态条与 footer 同画布；`revertAll()` 一并复位字段。
- `src/builderModal.ts`（时间线/看板/四象限）：同样接 shell，`spec.title` 作 chip；重复的 `<h3>` 删除，描述改为 `.pg-lead`。
- `styles.css`：新增“共享外壳”段；另加一条 `.pg-modal:not(.drawer-open) .pg-syntax-warn { display: none }`，避免抽屉关闭时底部还残留一条旧状态。

**验证（0.11.31，真实 Obsidian）**

| 检查 | 结果 |
| --- | --- |
| 画布标题 / chip | `Pele 结构编辑器` + `流程图`，有改动时 chip 显示 `●` |
| 画布状态 | `结构有效 · 9 节点 · 10 连线`（错误时显示中文首行，保存禁用） |
| 画布 footer | 底栏 `(783,51,850)`，还原 / 保存可见；工具栏图标 10 个 |
| 饼图 | chip `饼图`、状态 `语法有效 · 7 行`、预览头「预览」、底栏 还原 / 放弃 / 保存 |
| 看板 | chip `看板`、状态 `语法有效 · 9 行`、引导文案置顶、底栏 还原 / 关闭 / 保存 |
| 底栏行为 | 新增→10 节点、`还原`→9、再新增→`保存`后关窗且文件写入 `新节点`（随后恢复夹具） |
| 712×866 窄窗 | 状态条 588×25、画布 620×542、底栏 620×49，无横向溢出 |

**约定**：新增编辑器只接 `shell.ts` 的四个函数，不要自己写标题/状态/预览/底栏；类型差异放在内容区。
`tsc` 干净；**183/183**；`main.js` 223.5 KB；manifest **0.11.31**，部署到 `D:\NoteALL\笔记\.obsidian\plugins\pele-editor`。

---

### 4.15 0.11.34 / 0.11.35 思维导图大纲编辑器（2026-11-08）

**范围**：只做 `mindmap`，单根、大纲树 + 右侧实时预览；不改 Pele 布局。

| 项 | 行为 |
| --- | --- |
| 结构 | 树形缩进；文件名不变；`root((…))` / `A[标签]` / `A(标签)` / `A((标签))` 等形状原样保留 |
| 编辑 | 行内改名（`input` 即时预览）、`Enter` 加同级、`Tab` 加子级、`Shift+Tab` 升级、`Backspace`（空文本、非输入法组词）删叶子、工具栏 撤销/重做/加子级/加同级/提升/降级/删除分支 |
| 保护 | 单根（多顶层**拒绝**并退回源码编辑，不再自动折叠）；禁止删除根；`::icon(...)` / `:::class` 作为指令行挂在节点后，改名不丢；折叠按钮只影响显示 |
| 外壳 | 复用 `shell.ts`：标题 + `思维导图` chip、顶部 `结构有效 · N 个节点`、底栏 还原/保存、200ms 防抖预览、保存前 `pele.parse` 校验 |
| 不做 | 拖拽换父级（下一版）、`title`（Pele 当节点）、`classDef/class`（Pele 不支持）、多根 |

**验证**（真实 Obsidian，夹具 `05-mindmap.md`）

| 用例 | 结果 |
| --- | --- |
| 打开 | chip `思维导图`、10 行、右侧预览有 svg |
| 改名「后端→服务端」 | 输入即时生效、标题出现 `●`、预览同步 |
| Tab 加子级 / 提升 / 降级 | 行缩进与预览同步；删除分支后撤销恢复 |
| 保存 | 磁盘出现 `后端(服务端)`、`::icon(fa fa-server)` 保留、新节点层级正确（`adapter.read` 有约 2 s 落盘延迟） |
| 重开 | 显示改名后的「学习路线」，证明写回生效 |

**踩坑**：`private doc` 与 Obsidian `Modal.doc` getter 冲突（`TypeError: Cannot set property doc of #<Jt> which has only a getter`），字段改名 `tree`。

`tsc` 干净；**197/197**；`main.js` 240.9 KB；manifest **0.11.35**，部署到 `D:\NoteALL\笔记\.obsidian\plugins\pele-editor`（md5 `CD36BC9F1EA10541D758BDE3806B42A1`）。

---

### 4.16 0.11.36 思维导图四项评审修复（2026-11-08）

评审提出 4 项，全部修复；**保存重开结构不变**重新作为扩展前提。

| # | 问题 | 修法 | 验证 |
| --- | --- | --- | --- |
| 1 | 降级/升级只改当前节点缩进，子节点变同级 | `indentNode` / `outdentNode` 调 `shiftSubtree()`，整棵子树 + `leading` 注释 + `directives` 一起重定基准 | 夹具里把「后端」降到「前端」下，输出 `后端` 6 空格、`::icon` 8、`数据库` 8、`PostgreSQL` 10；重开仍是父子 |
| 2 | 正文注释/空行在解析时丢失，多顶层被静默重组 | 注释与空行按“出现在哪个节点之前”存进 `node.leading`，结尾存 `trailing`；多顶层抛 `MindmapMultiRootError`，入口 `Notice`「多个顶层节点…请直接编辑源码」不再改结构 | 含 3 处注释的夹具往返逐字节一致；改名/降级保存后注释原位保留；多顶层单测断言抛错 |
| 3 | 改名不进撤销历史；改名+新增会一起回退 | 输入框 `focus` 记快照，`blur` / `Enter` / `Tab` / 结构操作前 `commitTextEdit()` 单独压一条历史；结构操作各自压栈 | 改名→撤销回原名；改名→新增→撤销只退新增 |
| 4 | 键盘新增后焦点丢失，不能连续输入 | `afterEdit()` / `afterHistory()` 渲染后 `focusRow(id)`（`setTimeout 0` + `select()`） | `Enter` 后 `document.activeElement` 是新节点输入框且文本选中 |

**校验记录**：`tsc` 干净、**203/203**（mindmap 16 例：新增子树降级/升级、注释往返、注释随子树移动、多顶层抛错、改名+新增+降级链路）。

**md5 口径更正**：评审看到的 `16A16B7A8C2C2DCB6A44D4D555705E68` 是 0.11.35 的构建；此前报告里的 `CD36…` 是 0.11.34。当前 **0.11.36 = `47118949553A33118227AB5AB852C915`**（仓库与部署端一致）。以后一律以“版本号 + 当场 `Get-FileHash`”为准，不引用历史哈希。

---

### 4.17 0.11.37 思维导图两处格式保真边界（2026-11-08）

评审在“主体通过”后打回两处保真问题，均已修，并补两条回归测试。

| # | 问题 | 根因 | 修法 | 验证 |
| --- | --- | --- | --- | --- |
| 1 | `mindmap` 关键字之前的注释/空行不能逐字节往返 | 解析时把关键字前的注释放进 `header`，而序列化 `["mindmap", ...header]` 总是先写关键字 | `MindDoc` 增加 `prologue`（关键字前的行），解析按“是否见过关键字”分流；序列化 `[...prologue, "mindmap", ...header]` | 夹具新增 `%% 夹具 05…` / `%% 第二行说明` / 空行在 `mindmap` 前；未改动直接保存 → 398 字节完全一致 |
| 2 | 节点与 `::icon` 之间的注释会换位 | 注释被塞进“下一节点的 `leading`”，而 `::icon` 直接挂到当前节点，序列化顺序变成 icon → 注释 → 下一节点 | 注释/空行按缩进判定归属：缩进比当前节点更深 → 进当前节点 `directives`（与 icon 同一有序数组）；同级 → 留给下一节点 `leading` | 夹具在 `后端` 与 `::icon(fa fa-server)` 之间加 `%% 后端图标`；改名保存后注释仍在 icon 之前，`pele.parse` 通过 |

**校验记录**：`tsc` 干净、**205/205**（mindmap 18 例：新增“关键字前注释往返”“注释先于 icon 保序”）；Obsidian 实测：夹具打开 10 行、未改保存字节相同、改名「后端→服务端」后磁盘为 `后端(服务端)` 且 `%% 后端图标` 仍在 `::icon` 之前。`main.js` 243.7 KB，md5 `C46ACF9E251D4D2B5A4DFBA108F50A5C`（部署端一致）。

---

### 4.18 0.11.38 换行符保真与 Obsidian 的归一化边界（2026-11-08）

**模型层**：`MindDoc` 增加 `eol`，`detectEol()` 取源码里第一种换行符（`\r\n` 或 `\n`），`serializeMindmap` 用 `lines.join(doc.eol)`；CRLF 源码未修改往返逐字节一致，改名后也不会混入单独 `\n`。`tests/mindmap.test.ts` 新增 1 例（`mindmap 19`）。

**宿主限制（实测，必须写清）**：Obsidian 的编辑器（CodeMirror 6）在**载入时就把整篇文档归一化为 LF**，缓冲区里没有 `\r`。实测一个 CRLF 笔记：

| 操作 | 结果 |
| --- | --- |
| 只打开、不改、不保存 | 磁盘仍是 CRLF，字节数 85 → 85 |
| 只 `editor.save()`（无任何编辑） | 磁盘变成 LF（`crlfCount: 0`） |
| 打开插件并保存（哪怕没改动） | 磁盘变成 LF |

也就是说：**只要发生一次保存，CRLF 就会变成 LF**，这与插件无关，是 Obsidian 编辑器自身的行为；插件只在“保存”时写块，所以“打开→取消”不会动文件。因此“CRLF 未修改逐字节往返”只能在模型/API 层保证，进入 Obsidian 编辑流程后不成立。

**验收口径（0.11.39 起）**：模型层对给定换行符保真；进入 Obsidian 编辑器并保存后，宿主可能把整篇文档归一化为 LF（实测 `editor.getValue()` 无 `\r`，空保存也会变 LF）。插件不做 adapter 级 CRLF 回写，避免磁盘与缓冲区不一致。

**若确需文件级 CRLF**：只能在 `writeBlock` 前后用 `vault.adapter.read` 记录磁盘换行，写回后再把整篇 LF 转回 CRLF；代价是与编辑器缓冲区（LF）不一致，用户下次在 Obsidian 里保存又会翻回 LF。默认不做，等明确需求再评估。

---

### 4.19 0.11.39 思维导图拖拽换父级（2026-11-08）

**范围**：拖到目标节点 → 成为该节点的**最后一个子级**；禁止拖到自身、后代；不允许移动根；拖出树外不处理。

| 层 | 实现 |
| --- | --- |
| 模型 | `canMoveNode(doc,id,targetId)` + `moveNode(doc,id,targetId)`：先校验（根/自身/后代/不存在），再从原父级摘除、`shiftSubtree()` 整棵子树重定缩进、追加为目标的最后一个子级 |
| UI | 行首 `.pg-mm-grip`（`draggable`）作为拖拽把手；`dragstart` 记 `dragId` + `dataTransfer`；`dragover` 实时 `canMoveNode()` 判定并给 `.is-drop-target` / `.is-drop-forbidden`；`drop` 调 `moveNode()`，失败 `Notice("不能把节点拖到自身或它的子级里")`；成功后选中并聚焦被移动节点 |
| 样式 | 虚线 accent 落点框、红色禁止框、拖动行半透明 |

**验收（操作 → 序列化 → 重解析 → 比较父子关系）**
- 把「学习路径」拖到「前端」：`is-drop-target`，树顺序变为 `前端 → 构建工具 → Vite → 学习路径`，保存后源码为 `      学习路径`（6 空格，前端 4），`pele.parse` 通过，prologue/注释原样。
- 把「前端」拖到它的子级「构建工具」：`is-drop-forbidden`，drop 后树完全不变（`badUnchanged: true`）。
- 单测 3 条：移动到新父级的最后、移动到根且带注释/icon 的子树保持、拒绝自身/后代/根。

**校验记录**：`tsc` 干净、**209/209**；`main.js` 246.9 KB，md5 `5975DEFC242563BAC38E9AFDFD710FE9`（部署端一致），版本 0.11.39。

---

### 4.20 0.11.40 拖拽悬停自动展开折叠节点（2026-11-08）

**问题**：拖到折叠节点时看不到它的子级，无法继续往里拖，只剩“先手动展开再拖”这条绕路。

**修法**：折叠不再靠“不渲染子行”，改为**全量渲染 + `is-hidden` 隐藏**；`applyCollapseVisibility()` 只切换行的隐藏状态与折叠符号，不重建 DOM（重建会把拖拽源节点删掉，HTML5 拖拽会中断）。`dragover` 落在允许的折叠节点上时 `scheduleExpand(id)`：420ms 后自动展开并只更新可见性；`dragleave` / `drop` / `dragend` 都会清掉计时器。

**验收**（夹具 05）：
- 折叠「前端」→ 2 行隐藏；拖动「学习路径」悬停其 700ms → 隐藏行 0、符号变 `▾`、落点框仍是 `is-drop-target`；松手后「学习路径」成为「前端」的最后一个子级，保存后 `pele.parse` 通过。
- 手动点折叠按钮仍即时生效（走同一个 `applyCollapseVisibility()`）。

**校验记录**：`tsc` 干净、**209/209**；`main.js` 248.7 KB，md5 `3A44F1B6DD6E083766439CE482334AC2`（部署端一致），版本 0.11.40。`SYNTAX-MATRIX.md` 的 mindmap 行已删掉“不做拖拽换父级”的过期说法。

---

### 4.21 0.11.42 / 0.11.43 同级拖拽排序 + 自动展开计时器提取（2026-11-08）

**① 自动展开的计时器抽成可单测模块**：新增 `src/mindmapAutoExpand.ts` 的 `AutoExpander`（`hover(id)` / `cancel()` / `pending`，可注入 `setTimeoutFn` / `clearTimeoutFn`）。modal 只负责把 `isCollapsed` / `isAllowed` / `expand` 三个回调接上，DOM 仍由 `applyCollapseVisibility()` 处理。`tests/mindmapAutoExpand.test.ts` 7 例用假计时器覆盖：到时展开、提前取消、非法目标不安排、已展开不安排、同目标不重置计时、换目标只展开最后一个、到点前状态变化则不展开。DOM 是否保留、原生拖拽是否中断仍以 Obsidian 实测验收。

**② 同级拖拽排序**：`src/mindmapModel.ts` 新增 `canMoveNodeRelative()` / `moveNodeRelative(doc,id,targetId,"before"|"after")`。规则：目标不能是根（根没有同级）、不能是自身或后代；原本已相邻时返回成功但不改内容（避免无意义 dirty）；移动后整棵子树跟着换缩进。UI 把行的上下 28% 作为“插到前面/后面”，中间 44% 仍是“成为最后一个子级”；落点用 `is-drop-before` / `is-drop-after` 画 2px 强调色线，非法目标红框。

**③ 顺带修的 bug**：拖拽落点原来直接 `markDirty()` 而没有 `pushHistory()`，导致拖完按撤销没反应；改为走 `afterEdit()`（改名、结构操作、拖拽都进同一撤销栈）。

**验收**（夹具 05，真实 Obsidian）：
- 拖「Vite」到「后端」下缘 → `Vite` 变根级、紧跟「后端」子树；撤销一步完全复原。
- 拖「学习路径」到「前端」上缘 → 顺序变 `学习路径 → 先读文档 → 再做夹具 → 前端[前端]`；保存后块内 `pele.parse` 通过，缩进 4 空格，注释与 `::icon` 原位；撤销同样复原。
- 拖到自身/后代 → `is-drop-forbidden`，树不变并提示「不能把节点拖到自身、它的子级或根上」。

**校验记录**：`tsc` 干净、**221/221**（11 文件）；`main.js` 251.7 KB，md5 `3B701EF1B8AEAFAAB0242950E230A335`（部署端一致），版本 0.11.43。

---

### 4.22 0.11.44 表单行新增保留空白草稿（2026-11-08）

**问题**：看板“添加卡片”和四象限“添加点”点击后没有新输入行；timeline 等共用行表格也有同样风险。

**根因**：`BuilderModal` 用 `rowsValue()` 读取编辑态行，而该函数会过滤全空行；新建空行在重绘时因此消失。

**修法**：新增 `editableRows()` 保留编辑态空白草稿，行表格绘制、新增、输入和删除都使用它；生成器继续使用 `rowsValue()`，不把全空草稿序列化到 Mermaid。默认行复制后再放入编辑态，避免修改默认值对象。

**回归**：验证空白行留在编辑态，而 kanban / quadrant 生成结果不包含空卡片或空坐标点。

**校验记录**：`tsc` 干净、**222/222**（11 文件）；0.11.44 已构建并部署，Obsidian 实测「添加卡片 / 添加点」可新增并保留空白行。

---

### 4.23 0.11.45 模板画廊补“编辑方式”标记（2026-11-08）

**需求**：插入模板界面要说明“插入后点铅笔会进入哪种编辑”，且不能靠维护第二份类型名单。

**做法**：新增 `src/editCapability.ts`，`capabilityFor(source)` 只调用模型自己的谓词（`isFlowchartSource` / `isMindmapSource` / `detectKind` + `specForKind`），返回 `{editor, mode, kind}`；`mode` 为 `structure | form | source`。`main.ts` 的 `openBlock()` 改成按同一个 `capabilityFor()` 分发（行为不变），模板卡片用 `editModeOf(item.source)` 打标 —— 两边不可能各说各话。

**UI**：卡片底部原来只有用途标签，现在加一组 `.pg-tpl-badges`：用途标签 + 编辑方式徽标（`.pg-tpl-mode.is-structure/is-form/is-source`，实线描边=结构、蓝色=表单、虚线=源码）。头部副标题同步改为“标记说明插入后点铅笔会进入哪种编辑：结构 / 表单 / 源码”。徽标 `max-width:100% + ellipsis`，卡片 `flex-wrap`，窄窗不溢出。

**验收**（真实 Obsidian，32 张模板）：
- 32 张卡片 / 32 个徽标；结构编辑 2（flowchart、mindmap）、表单编辑 5（pie、gantt、timeline、kanban、quadrantChart）、源码编辑 25，无“其他”。
- 徽标 `scrollWidth <= clientWidth`（0 溢出），卡片本身也 0 横向溢出。
- 一致性实测：mindmap 模板标注“结构编辑”→ 插入后点铅笔打开 `思维导图` 编辑器；pie 模板标注“表单编辑”→ 打开 `饼图` 表单窗。临时笔记已删。

**测试**：`tests/editCapability.test.ts` 6 例——全覆盖（每张图都有三种之一）、只有 flowchart/mindmap 是结构、表单集合精确等于五类、其余只能是源码、多根 mindmap 仍判结构（入口再拦截）、带前导注释也能判。

**校验记录**：`tsc` 干净、**228/228**（12 文件）；`main.js` 253.2 KB，md5 `D03F061B9E0980774CEEB6C3E875EF2F`，`styles.css` `0D17830E9B2C3053E678DFDE0C8C60B4`，仓库与部署端一致，版本 0.11.45。

---

### 4.24 0.11.46 / 0.11.47 统一「源码 + Pele 实时预览」面板（2026-11-08）

**背景**：sequence / ER / state / class 以及 sankey、C4 等类型没有专用编辑器，铅笔只会弹「还没有可视化编辑器」——确定的死路。四类的真实使用量各只有 2 篇（5440 个 md 统计），不值得为每类单独做结构化编辑器；于是做一个统一面板，覆盖所有 `editor: none` 的类型。

**分层**：
- `src/sourceSession.ts`（纯逻辑，可在 node 里用 `pele` 包直接测）：`update()` 重新校验并返回 `{valid, dirty, line, message}`；`savePayload()` 三态——无效→`null`、未改→`null`、改过→新文本。未改返回 `null` 是“打开 + 取消/保存”零字节变化的根据。
- `src/sourceModal.ts`（只碰 DOM）：`createStatusBar` 显示 `源码有效 · N 行` 或 `第 N 行：…`；`createPreviewPanel` 承载 `pele.render` 结果；`createFooter` 提供 取消 / 保存；`updateEditorTitle` 在改动后加 `●`。错误时把光标移到出错行、禁用保存，并在预览区显示错误框。
- 刻意**不复用** `editor/drawer.ts`：那个抽屉是流程图 `EditorContext` 的附属视图，主体是图模型；这里的唯一事实来源是源码。

**与写回层的约定**：保存走 `main.ts` 现成的 `save` → `writeBlock()`，块内容在打开后被别处改过就拒绝写入（冲突检测原样保留）；块外内容一律不碰。

**验收（真实 Obsidian，`zz-types-review.md` 四段样例）**：
| 检查 | 结果 |
| --- | --- |
| 铅笔打开面板 | chip `sequenceDiagram`，状态 `源码有效 · 16 行`，右侧有 svg |
| 改动 → 标题 | `Pele 结构编辑器 ●sequenceDiagram`，预览随输入更新 |
| 制造语法错误 | 状态 `第 17 行：第 17 行解析错误…`，预览区错误框，保存按钮禁用 |
| 取消（改过） | 文件 md5 与 mtime 均未变 |
| 保存（未改） | 不写盘、直接关闭，md5 与 mtime 均未变 |
| 保存（改过） | md5 变化，只有第 1 块变（257 vs 254 字节），第 2–4 块与仓库样例逐字节一致 |
| 块外内容 | 4 个块数量与其余 3 块内容均未变 |

**测试**：`tests/sourceSession.test.ts` 9 例（未改不脏、改动可写、改回不写、无效带行号、还原清脏、逐字节一致、flush 时序 3 例）。全量 **237/237（13 文件）**。

**边界**：面板只做“改源码 + 看预览”，不做结构化编辑、不做 SVG 后处理；ER 属性名加引号这类 Pele 本身不接受的写法，面板会照实报错（不猜测修正）。旧的“B 方案”（铅笔退化为跳到源码）已被本面板取代。

**校验记录**：`tsc` 干净；`main.js` 259.8 KB，md5 `8918F3B2B4578FB948E8D3C5D445692C`，`styles.css` `CBBE4DDA04C986637DE9C581E597D24C`，`manifest.json` 两端一致，版本 0.11.48。

---

## 5. 架构总览（0.11 重构后）

```
笔记.md ──blocks.ts（按序号定位围栏，支持 ``` / ~~~ / callout）──▶ model.ts parseFlowchart
                                                                     │  GraphDoc + SourceMap（每行来自哪里）
  editor/store.ts（doc + selection + history，apply(fn) 唯一改动入口）◀─┘
      │ subscribe
      ├─ editor/canvas.ts   Pele SVG + 交互层（hitAt 单一命中测试）
      ├─ editor/inspector.ts / menus.ts / drawer.ts
      ▼
  serializeWithAnchors：只重写改动过的行 → sameMeaning 复核 → 失败才整体重排
      ▼
  writeback.ts：编辑器内单次 replaceRange（一次 Ctrl+Z 回退）/ 未打开时 vault.process
               写前核对块内容未被他处改动，块数不变
```

### 5.1 模块职责

| 文件 | 职责 |
| --- | --- |
| `src/main.ts` | 插件入口：命令、三种入口（LP 铅笔 / 源码按钮 / 阅读视图角标）全部汇到 `openBlock(file, index)` |
| `src/appearance.ts` | 外观层：5 套皮肤（obsidian/paper/ink/slate/warm）的 light/dark token、零特异性 `:where(svg.pele)` 规则、app/editor 范围应用与清理 |
| `src/settings.ts` | 设置页：语言、导出目录、外观皮肤/范围、导出倍率/背景、自定义颜色/色序列预设；默认值集中在 `DEFAULT_SETTINGS` |
| `src/colorSeries.ts` | 图表外观的纯颜色逻辑：hex 规范化、sRGB↔OKLCH、色域内降 chroma、首尾离散色、反转 |
| `src/flow/appearance.ts` | flowchart 受管理外观块：`parseAppearance` / `composeAppearance` / 冲突检测 / 节点清理 / 源码覆盖检测；不负责 UI |
| `src/snapshot.ts` `src/export.ts` | 导出：抓取 computed style 成自包含 SVG；PNG/SVG/复制 PNG 的倍率与皮肤/白底/透明背景；PDF 2× 位图 |
| `src/writeback.ts` | 唯一的写回实现 + 笔记级撤销日志 |
| `src/blocks.ts` | 围栏定位、`replaceBlock`（内容核对 + 块数守卫） |
| `src/entry.ts` | CM6 入口按钮；点击时才解析行号（不缓存） |
| `src/model.ts` | 流程图解析 / 保格式序列化 / 语义复核（纯函数） |
| `src/flow/syntax.ts` | 语句词法：节点引用、形状、`:::class`、全部连线算子与两种连线文字写法 |
| `src/flow/ops.ts` | 纯编辑操作；连线按 `key` 寻址（允许重复 A→B） |
| `src/editor/store.ts` | 状态 + 撤销/重做（80 步，快照不含 SourceMap） |
| `src/editor/canvas.ts` | 渲染（`autoDirection:false`）、命中、选择环、拖拽连线、框选、缩放平移；连线拖拽时区分合法目标与禁止目标 |
| `src/editor/connectTarget.ts` | 连线落点的唯一判定：`none` / `valid` / `forbidden`（只禁止 self-loop；重复 A→B 合法） |
| `src/editor/modal.ts` | 窗口装配、快捷键、行内文字编辑、未保存提示 |
| `src/editor/shell.ts` | 三类编辑器共用外壳：标题 + 类型 chip、顶部状态条、预览面板、底部操作区 |
| `src/editor/inspector.ts` `menus.ts` `drawer.ts` | 属性面板（含 0.13.0“图表外观”区）/ 右键菜单 / 代码抽屉 + Pele 语法状态条；0.19.1 起 drawer 另有 `.pg-code-focus-line` 只看不写，把当前选区对应行画出来；0.19.2 改为离屏镜像测量软换行后的真实 top/height，并同步 focusSelection 的居中滚动；0.19.3 抽出 `focusLineScroll.ts` 做最小 `scrollTop` 调整（超高范围锚定起始，拖动/用户滚动不抢）；0.19.4 用 `scrollIntent.ts` 只把滚轮/触控/指针/键盘当用户滚动，程序化 `scrollTop` 不再阻塞 settle |
| `src/editor/scrollIntent.ts` | 用户滚动意图的唯一判定：`markUser()` / `lastUserAt` / `isRecentUser(200ms)`；`scroll` 事件不写入 |
| `src/editor/floating.ts` | 浮层定位：测量 `position: fixed` 的真实包含块（modal 会改锚点），`placeFixed()` 统一给行内改名框、连线样式菜单用 |
| `formSpec.ts` `builderModal.ts` `dataEditors.ts` | 表单型图（timeline/kanban/quadrant/xychart、pie/gantt）；`XYCHART_SPEC` 支持 select 字段、可见性、系列增删与上下移动 |
| `src/xychartModel.ts` | xychart 逐行解析/序列化：title、band/linear x 轴、y 轴范围、bar/line 系列；只重写改动行，点标签/未知指令/重复 title 进 issues 并触发整图回退；`serializeXychart` 支持可选 `leading`，只改 frontmatter/config 时也能重建 |
| `src/xychartConfig.ts` | xychart 配色与显示设置：只读写 `config.themeVariables.xyChart.plotColorPalette` 与 `config.xyChart.showTitle/showLegend/showDataLabel`；内联 config 整块 blocked；保留同区其他键 |
| `src/yamlBlock.ts` | YAML 行级块定位与直接子键工具，供 Pie / xychart 配置共用 |
| `src/palettePresets.ts` | 共用 4 套 8 色图表配色预设（Pie / xychart） |
| `src/piePalette.ts` | Pie 配色方案：4 套 8 色预设、读取/写回 `config.themeVariables.pie1–pie8`、保留其他 frontmatter；不负责 UI |
| `editCapability.ts` | 编辑能力唯一判定处：模板标记与 `openBlock()` 分发共用 |
| `sourceModal.ts` `sourceSession.ts` | 统一源码面板：原文 / 实时预览 / 错误行 / 只写目标块 |
| `sourceAssist.ts` `assistModal.ts` | sequenceDiagram 的源码辅助插入（参与者 / 消息 / Note）；只追加，不重写已有行 |
| `src/toast.ts` | 保存成功 Toast：body 级 host、aria-live、图标+文本、自动消失、堆叠与清理 |
| `styles.css` | `--pg-*` UI token、选中环、属性卡片、按钮三态、Toast 样式；五套图表皮肤仍走 `--pele-*`，两层不混用 |
| `mindmapModel.ts` | 思维导图解析 / 保格式序列化（含关键字前注释与节点后注释保序）/ 多根拒绝 / 增删改与升降级 / 复制分支 / 多行粘贴建子树（`pasteOutline`：缩进层级、列表前缀、注释与形状前缀映射）/ 预览定位（`previewTarget`：data-id + 同名序号，纯函数）/ `lastVisibleInSubtree`（0.19.1，after 落点线取整棵子树最后可见行） |
| `mindmapModal.ts` | 思维导图大纲编辑器：树 + 行内改名 + 键盘快捷键 + 多行粘贴子分支 + Alt+↑/↓ 同级移动 + 预览高亮（复用 `shell.ts`）；0.19.1 的 after 落点线画在最后可见行并缩进到目标层级 |
| `src/editor/mindmapShortcuts.ts` | mindmap 键盘判定：只认单独 Alt+ArrowUp/Down（-1/1），排除 Ctrl/Meta/Shift/repeat；纯函数，便于测边界 |

**序列化策略**：没改动 → 原文逐字返回；有改动 → 只重写受影响的行（新内容插在最后一个顶层语句之后、class/style 块之前），`linkStyle` 序号按新连线顺序重映射；结果再解析一遍与模型比对，不一致才退回整体重排（同样经过比对）。
**测试**：`tests/roundtrip.test.ts` 用 npm 版 `pele@1.13.0` 作语义裁判（只在测试里用，不进包）。

### 5.2 对外契约（只依赖这两样，升级风险最低）

1. `window.pele.render(source, opts?) → { svg }`、`window.pele.parse(source)`、`window.pele.supports(type)`
2. 渲染结果里的 `g.pele-node[data-id]`、`g.pele-edge[data-id="L_from_to_n"]`、`text.pele-label`
3. Obsidian 侧：`internal-link` class 才是内链；节点文字必须等于笔记名（别名不可用）

### 5.3 表单生成器框架（新增图类型的入口）

一种图 = 一份 `FormSpec`，不需要改 `builderModal.ts`：

```ts
export const MY_SPEC: FormSpec = {
  id: "mytype", kind: "mytype", title: "我的图",
  fields: [
    { key: "title", type: "text", label: "标题" },
    { key: "rows", type: "rows", label: "条目", columns: [
      { key: "name", label: "名称", type: "text" },
      { key: "value", label: "数值", type: "number" },
    ], default: [{ name: "示例", value: "10" }], emptyRow: { name: "", value: "" } },
  ],
  parse(source) { /* 可选：从现有源码回填 */ return {}; },
  generate(v) { return ["mytype", "    " + String(v.title ?? "")].join(String.fromCharCode(10)); },
};
```

接入三步：
1. 在 `src/formSpec.ts` 的 `FORM_SPECS` 里注册；
2. 在 `src/dataModel.ts` 的 `detectKind()` 里识别首行关键字（返回同一个 `kind`）；
3. 跑 `tests/formSpec.test.ts` 风格的往返测试（generate → parse → 再 generate 相等），再用 `pele.render()` 试渲染一次。

字段类型只有四种：`text / number / date / rows`；`rows` 用列定义描述表格。标签里的双引号与换行由 `quoteLabel()` 处理。

---

## 6. 关键实现细节（重构时别踩丢）

1. **坐标**：所有几何换算走 `svg.getScreenCTM().inverse()` + `DOMPoint`；不要用 `getBBox()`（那是节点局部坐标，会飞）。
2. **缩放**：对 `svg.pele` 设 `transform: translate() scale()`，`transform-origin: 0 0`；overlay 必须同步同一变换。
3. **边命中**：Pele 的线只有 1.4 px，给每条边加一条 18 px 透明 `path.pg-edge-hit`；右键再叠一层 `isPointInStroke` 几何兜底。
4. **写回**：永远用「第 N 个 mermaid 块」定位（`fenceIndexAt`），不要缓存行号——写回本身会改变行数。
5. **锚点**：`serializeWithAnchors` 同时产出文本与 `node:id` / `edge:from>to` 的字符区间，代码抽屉高亮靠它。
6. **解析**：支持 quoted / unquoted 标签、inline 边（`A[x] --> B[y]`）、`<br/>`、`class`/`classDef`/`style`、subgraph。未识别行原样保留在 `raw`，所以「看不懂也不会丢」。
7. **守卫**：`pele.parse` 有行号；写回前解析失败就暂停，并给中文错误。
8. **导出**：必须内联 computed style，否则独立 SVG 里 `var(--_fg)` 无定义 → 空白。
9. **外壳**：标题 / 状态条 / 预览面板 / 底部操作区一律走 `src/editor/shell.ts`；不要在各类编辑器里各写一套，否则同一个功能会出现两种位置和两种文案。

---

## 7. 已经踩过的坑（血泪，按重要性）

**Obsidian / Pele 侧**
1. `livePreview` 关闭时源码模式根本不内联渲染；改这个设置**必须完整重启 App**，`reload` 不生效。
2. 插件代码按 `manifest.version` 缓存：不 bump 版本，测试跑的是旧代码。
3. CM6 装饰**不能落在被替换的代码块区间内**，否则 LP 里的 Mermaid 会退回显示原始代码（我们就这么把用户的图「弄没」过一次）。
4. Obsidian 1.15 内嵌的 Pele 与 pele.run playground 不是同一构建：**sankey 字段只接受 ASCII**，playground 却能显示中文。
5. `click X "[[笔记]]"` 在 1.15 不再是内链；内链 = 节点文字等于文件名 + `internal-link` class，别名无效。
6. CLI `plugin:enable` 常常静默失败；要 `app.plugins.enablePlugin()` 或用 `community-plugins.json`。
7. 窗口隐藏（最小化）时编辑器不自动落盘，别误判为「没写入」。

**Mermaid 语法侧**
8. 围栏丢失会让下一个块被吞进上一个块（我们修过用户笔记的这类损坏）。
9. `pie showData` 必须写在同一行；treemap 叶子必须带数值；wardley 中文名要引号；eventmodeling 需要 ASCII id + 尾部中文标签。

**工程侧**
10. bash heredoc / python 写 TS 时会吃掉 `\n`、`\\n`、反引号；改代码优先用编辑器工具，或用 `String.fromCharCode(10)`。
11. `obsidian eval` 不 await Promise：异步结果先塞 `window.__x`，再第二次读。
12. 弹窗叠加：测试前先关掉所有 `.modal-container`，否则 `querySelector('.pg-modal')` 命中旧的。
13. `position: fixed` 在 modal 里不是相对视口：Obsidian 的弹窗容器会创建包含块（实测其祖先链上 `transform` 为 none，仍然会偏移），所以浮层一律走 `src/editor/floating.ts` 的 `placeFixed()`，不要直接用 `clientX/clientY` 当 `left/top`。症状就是“菜单/改名框整体飘到窗口另一边”。
14. 输入框里的未提交文字会挡住面板重绘：`Inspector.render()` 有焦点保护，切换选中对象时必须先 `blurActiveField()`，否则面板停在旧对象上（0.11.4 已修，改这里时别把保护删了）。
15. 响应式样式不要在文件尾部“追加覆盖”：`is-narrow` / `is-tiny` 的规则一旦分多轮追加，会出现 `transition` 与 `transition: none` 并存、旧堆叠块与覆盖层块同时命中，靠顺序取胜——改一个断点要读三处，且容易把 `transform` 卡在半开位置。现行做法：每个模式一组，覆盖层只 `visibility + transform`（见 §4.11）。

---

## 8. 技术债与重构建议（按优先级）

**~~P0 · 拆分 `modal.ts`~~（0.11 已完成，见 `src/editor/`）**
- 抽出 `InspectorPanel`、`CodeDrawer`、`Toolbar`、`ContextMenus`、`HistoryStore`、`ExportMenu`。
- 现在 `modal.ts` 同时管布局、事件、历史、导出、i18n、模板，任何改动都容易碰坏别的。

**~~P0 · 状态管理统一~~（0.11 已完成：`EditorStore.apply`）**
- 现状：`model` 是可变对象，`commit()` 负责 render+inspector+drawer+warn+history 五件事，靠调用顺序保证一致性。
- 建议：单一 `EditorStore`（`doc` + `selection` + `history`），所有变更走 `apply(op)`，渲染由订阅驱动。撤销/写回天然一致。

**P1 · 入口层（`entry.ts`）**（0.12.0 部分加固）
- 两条挂载路径仍在：源码模式用 CM6 `Decoration.widget`（闭合围栏下一行），Live Preview 用 `MutationObserver` + 80 ms 去抖（旧文档写的 120 ms 与代码不符）往 `.cm-embed-block.cm-lang-mermaid` 追加按钮。
- 0.12.0 已加：`destroyed` 标记、`syncMode()` 捕获阅读/源码/LP 切换、离开 LP 时移除按钮、`:scope > .pg-embed-edit` 防重复挂载、`posAtDOM` try/catch、`destroy()` 断开 observer 与定时器。
- **仍缺**：真实 Obsidian 虚拟滚动/大笔记/模式切换/重复挂载的自动化回归；目前只有人工验收与 §9 探针。
- 建议后续评估 CM6 `WidgetType` + `Decoration.replace` 的稳定写法，或直接复用 Obsidian 的 `.edit-block-button` 容器。

**P1 · Pele 契约与宿主验收（0.12.0 新增）**
- `src/contract.ts` 集中 `MIN_OBSIDIAN`、`TESTED_PELE_VERSION`、必需方法、SVG 选择器；`tests/contract.test.ts` 用 npm Pele + jsdom 只验证接口形状与 SVG 结构。
- `scripts/obsidian-pele-probe.js` 负责宿主内 `supports/parse/render`、节点/连线命中、内链 class、xychart root；**jsdom 通过不等于宿主通过**。
- npm `pele@1.13.0` 只是测试依赖，不能据此声称检测到 Obsidian 内嵌 Pele 的运行时版本；宿主版本只能由探针记录。

**P1 · 保存/关闭契约（0.12.0 已统一）**
- 五类编辑器统一 `onSave: (source) => Promise<SaveOutcome>`；`decideCommit` 只决定保存动作，脏关闭询问独立在 `DirtyCloseGuard`。
- 冲突（`conflict`）与写盘失败（`failed`）窗口保持打开，由 `saveFailureMessage` 统一文案；流程图/思维导图/表单/数据表单/源码面板都走这一套。
- 仍需补：`DataEditorModal` realtime 模式下并发 flush 的时序保护（当前一次成功后清 dirty，若 flush 期间又有输入，存在误清脏的可能）。

**~~P1 · 单条连线颜色与端点表达~~（0.12.2 已完成）**
- 端点拆成 `setEdgeHead`（箭头 / 叉端 / 圆端 / 无）和 `setEdgeBidirectional`（单向 / 双向）；`cross`/`circle` 不再被“双向”覆盖，无头线不能设双向。
- 颜色是单条边覆盖：`GraphEdge.color`、`sourceColor`、`sourceStyle`；序列化时用 `%% pele:color` 标记 + `linkStyle` 表达，清除后回落到手写 `linkStyle`，删除/重排按当前 `edgeOrder` 重映射。
- 选中边只加粗 + 强调色 `drop-shadow`，不覆盖原 `stroke`，所以颜色功能不会把线本身改色。
- 已知边界：颜色只支持单条边（不是任意 CSS）；宿主只验证了一条边的覆盖/清除，索引映射由 `tests/edgeStyle.test.ts` 覆盖。

**~~P1 · 边/节点命中~~（0.11 已收敛为 `canvas.hitAt`）**
- 目前三条路径（DOM closest、透明 hit path、`isPointInStroke` 兜底）。重构时收敛成一个 `hitTest(point)`。

**P2 · 解析器（0.11 已改为语句级词法 + 保格式补丁；0.11.24 补齐 `id@-->` 连线 id、markdown 字符串标签、`flowchart-elk` 头、`accDescr {}` 块；0.11.25 补齐内联定义的引号风格保真。按真实使用频次，剩余 `A@{ shape }`（0 次）与多行引号标签（0 次）只做原样保留，子图内边留原位（9 处、纯格式）降为可选）**
- 当前是「够用子集 + raw 透传」。若要支持完整 flowchart 语法（`&` 并行、`:::class` 链、`linkStyle` 索引、HTML 标签、注释位置），建议改为词法/语法分层，raw 行数会显著下降。

**P2 · 导出**
- PDF 是位图。若要矢量文字，需要把 `<text>` 转 path（opentype.js）或用 headless Chromium 打印；代价是包体 + 依赖。
- SVG 的字体依赖系统字体，跨机器可能字形不同；可考虑嵌入子集字体。

**P3 · 其它图类型**
- 表单型（timeline/journey/kanban/quadrant/xychart/sankey/venn/radar/ishikawa/treemap）每类 0.5–1 天；层级型 1.5–3 天；序列型 3–5 天。建议按使用频率做，不要铺开。

**P3 · 设置面**
- 现在只有语言/导出目录。可加：默认方向、默认配色、模板收藏、导出倍率。

---

## 8.5 性能与布局基线（历史快照：2026-11-07 实测，非估算）

> **这是 2026-11-07 的历史数据，不是 0.12.0 的现状。** 之后的响应式布局、入口加固、保存契约都改过代码；窄窗尺寸只用于理解当时的取舍，不要当当前验收阈值。

测试图：当时的临时笔记，**120 节点 / 179 条边**，源码 4,379 字符；Obsidian 1.15，主题默认。数据都是在 `obsidian eval` 里用 `performance.now()` 量的，量的是**同步段**，不含 Obsidian 自身调度。

| 项目 | 实测 | 结论 |
| --- | --- | --- |
| Pele 纯渲染（同图） | 5.7 / 6.0 / 6.1 / 7.1 ms | 渲染不是瓶颈 |
| 改文字→全量刷新（`change` 提交） | 12.5 / 12.5 / 15.4 / 15.5 / 18.6 / 23.3 ms | 单次提交可接受；**输入过程不重渲染** |
| 拖拽连线每帧 `pointermove` | 平均 **1.21 ms**，最大 1.7 ms（24 帧） | 远低于 16.7 ms 帧预算 |
| 边命中几何兜底（`isPointInStroke` × 537 条 path） | 200 点共 **308.4 ms → ≈1.54 ms/点** | 唯一随边数线性增长的热点；1000 边约 3 ms/点，仍在预算内但接近“需要空间索引”的区间 |
| 窄窗（弹窗宽 1000/900/760/640/560） | 画布 680/580/440/**320**/**240** px；属性栏固定 272 px | ≤640 时画布明显过窄，**没有断点**；工具栏会换行（640 起高度 49→81），不溢出 |
| 模板画廊 | 32 卡 / 34 缩略图；搜索「根因」后可见 1 张 | 密度与搜索正常 |
| 入口稳定性 | 2 embed / 2 pill（每个 embed 恰好 1 个）、孤儿 0；滚动虚拟化后 1/1；连续 6 次改围栏行后仍 1/1 | 重复挂载未复现 |

视觉状态（计算样式）：
- 选中：`drop-shadow(accent 0 0 3px) + drop-shadow(accent 0 0 8px)`（双圈）
- 连线目标：**蓝色 + 呼吸动画**（`--color-blue`，双层 `drop-shadow`，1.05s ease-in-out；`prefers-reduced-motion` 关闭动画）。0.11.23 之前是绿色单圈，已废弃。
- 在强调色本身偏绿的主题里两者几乎同色，**辨识度依赖光晕层数**，建议目标态改成虚线描边或加箭头提示。
- 语法错误：红色状态条 + 图标，辨识度足够。

**未测（别当结论）**：真实指针路径下几何兜底是否真的每帧触发（`elementFromPoint` 通常先命中 18 px 透明描边，实测拖拽 1.21 ms/帧说明没走全量遍历）；长文滚动时入口观察器的开销；移动端触控。



## 9. 验证命令（当前）

以下命令在 `D:\AIH\OAI\pele-editor` 运行；单测需要 Node 子进程，若在受限沙箱里跑会报 `spawn EPERM`，应在本机普通终端或放开权限后运行。

```bash
cd D:\AIH\OAI\pele-editor
npx tsc --noEmit -skipLibCheck     # 类型，应干净
npx vitest run                     # 单测：753 例 / 68 文件
npm run build                      # esbuild → main.js（production）
```

部署到**插件验收测试库** `E:\test`（不要把测试产物覆盖到用户工作库 `D:\NoteALL\笔记`）：
```bash
cp main.js manifest.json styles.css "E:/test/.obsidian/plugins/pele-visual-workbench/"
obsidian vault=test plugin:reload id=pele-visual-workbench
obsidian vault=test eval code="(function(){return window.app.plugins.plugins['pele-visual-workbench'].manifest.version;})()"
```

宿主内 Pele 契约探针（只读，不改笔记；覆盖 supports/parse/render、节点与连线命中、内链 class、xychart root）：

```powershell
# 脚本 4 KB+，直接塞进 eval 参数会被 CLI 截断；先放进测试库再 eval。
Copy-Item scripts/obsidian-pele-probe.js E:\test\_pele_test\probe.js -Force
obsidian vault=test eval code="(async()=>{const s=await app.vault.adapter.read('_pele_test/probe.js');return await (0,eval)(s)})()"
```

> 返回值里 `pluginVersion` 是插件 manifest 版本；`obsidianVersion` 目前为 `null`（Obsidian 没有稳定 API），`electronAppVersion` 是 Electron 安装版本，可能与 Obsidian 自身版本不同，不能当运行时 Pele 版本。探针通过只证明宿主内接口形状与 SVG 结构，**不等价于**导出、内链跳转和真实鼠标命中的完整验收。

在真实 vault 里断言（示例）：
```js
// 打开编辑器并数节点
document.querySelector('.pg-embed-edit').click();
// 选中节点 → 改文字 → 撤销
// 写回后比对 md5：以 E:\test 中该次测试笔记的写前值为基线，不要沿用旧 vault 的 md5
```

**注意**：CLI eval 里不要用反引号（会被 shell 命令替换）；长脚本先写进 vault，再用上面的 `app.vault.adapter.read` + `eval` 方式执行。

---

## 10. 路线图（建议顺序）

1. ~~`modal.ts` 拆分 + `EditorStore`~~（0.11 已完成，见 `src/editor/`、`src/flow/`）。
2. 入口层：0.11 已交付（embed 铅笔 + 源码模式装饰 + 命令），0.12.0 补了生命周期守卫；0.14.0 修了分屏下打开/写回错笔记，并完成阅读视图/Live Preview/源码模式 8 类入口与分屏验收（见 §29、docs/STABILITY.md）；大笔记虚拟滚动与重复挂载的自动化回归仍未做。
3. ~~能力安全门槛~~（0.12.0 已完成：flowchart `unknown` + mindmap 解析失败/多根 → `partial`，顶部提示 + 源码出口）。
4. ~~统一保存/关闭契约~~（0.12.0 已完成：`decideCommit` + `DirtyCloseGuard` + `SaveOutcome`）。
5. ~~Pele 契约与宿主探针~~（0.12.0 已完成：`src/contract.ts` + jsdom 契约测试 + `scripts/obsidian-pele-probe.js`）。
6. 命中测试收敛 + 右键菜单统一（0.5 天）。
7. ~~表单型图类型按频率补 3–5 个~~ → 框架已就绪（0.10.0：timeline/kanban/quadrant），每补一类只需一份 spec + 一条 `detectKind` 分支 + 3 条测试（约 0.5 天）。
8. ~~思维导图大纲编辑器~~（0.11.35/0.11.36 已完成：单根、增删改、升降级带子树、注释保真、撤销边界、焦点恢复）。
9. ~~统一源码面板（原 0 类入口的死路）~~（0.11.46 已完成：所有 `editor: none` 类型共用）。
10. 导出：矢量 PDF / 字体嵌入评估（1 天 spike）。
11. 模板画廊接生成器（借 merchart 的 22 类生成器思路）：先从 `gallery2.ts` 里挑 8 类高频的接进 `FORM_SPECS`，每类 0.5–1 天。
12. 0.12.x 收尾：0.12.2 已完成双 ribbon 入口、连线端点/方向拆分、单条连线颜色与 `linkStyle` 保真；0.12.3 已完成建边自动选中、`linkStyle` 后写覆盖语义、取色器实际颜色、Esc 三层顺序、面板小样与“当前连线”预览；0.12.4 已完成“输入焦点 → 浮层 → 选择 → 编辑器”的 Esc 分层（输入框第一次 Esc 只 blur）；0.12.5 已删除重复的“编辑光标所在图”功能区入口、模板弹窗可拖拽并记忆尺寸、甘特解析与表单支持标签/无 id/`HH:mm`/`axisFormat`/时刻表生成；0.12.6 已完成甘特日期格式说明下拉与坐标轴 `%H:%M` 同步；0.12.7 已让带 frontmatter / `config` 的甘特与饼图进入表单并原样保留头部；0.12.8 已补外观皮肤与导出倍率/背景；0.12.9 已补 PDF 固定 2× 与外观状态统一清理（见下条）。剩余 `DataEditorModal` realtime 并发 flush 时序保护；入口自动化回归；把 §4.25–4.28 移回 §4 时间线（纯文档整理）。
13. ~~外观独立层~~（0.12.8 已完成 5 套 CSS 变量皮肤 + app/editor 范围 + PNG/SVG/复制 PNG 的 1/2/3/4× 与皮肤/白底/透明 + PDF 2×；0.12.9 已补 PDF 固定 2× 契约与外观状态统一清理；**0.13.0 已完成 flowchart 图表外观**：受管理注释块、节点填充、OKLCH 色序列、自定义颜色/色序列预设、冲突锁定与“改用源码编辑”原文出口，见 §21；0.13.1 按编辑反馈把节点属性/结构操作放到图表外观之前，见 §21.8；0.13.2 已把连线/子图面板改为内容优先并隐藏无对应控件的外观区，并在图表外观增加只读“源码覆盖”折叠区，见 §22；0.13.3 修正源码覆盖的 classDef fill 判定与逗号名称拆分，见 §23；0.13.4 进一步收紧为独立 fill 判定，中间分号拼接的无效 fill 不再报告，见 §24；0.13.5 完成五套皮肤 light/dark 与 pie/timeline/gantt 可读性验收，并修正 ink 灰阶 series，见 §25）。**不做**笔记内右键直接改样式（用户明确要求把样式风险留在编辑器里）。0.13.6 已完成右侧面板五态 DOM 回归、Pie 能力探针（不做颜色 UI）、timeline/kanban/quadrant 表单 frontmatter 与看板裸卡片修复，见 §26；0.13.7 已在 Pie 表单加入“配色方案”下拉，通过 `config.themeVariables.pie1–pie8` 上色，仍不做逐扇区颜色，见 §27；0.13.8 已补 Pie 内联/嵌套配置保真与下拉回显，见 §28。下一段候选：Pie 逐扇区颜色若要按 `[data-id]` 走渲染层 CSS 需单独评审；timeline/kanban/quadrant 暂无可靠的源码层外观写法；入口自动化回归、realtime 并发 flush、导出矢量文字继续保留。0.14.0 已完成分屏入口/写回、Ctrl+S、Esc、草稿关闭与设置/导出宿主验收；0.14.1 已接回并修复实时写回（revision 队列）；0.14.2 已给通用表单加高级语法安全回退。0.14.3 已完成 quadrantChart 端到端样板：表单字段、每点 `radius/color/stroke-color/stroke-width`、`classDef`/`:::`/未知样式退源码、无修改往返、表单 PNG/SVG/PDF 导出，见 §30。0.14.4 已修坐标精度、描边提示、导出说明，并补空白入口与 CRLF 实测，见 §31。0.15.0 已完成 UI 基础层：`--pg-*` 语义色/灰阶 token（浅色/深色）、SVG 选中环、属性面板卡片化、基础 focus-visible 与窄窗阴影，见 §32 与 `docs/DESIGN.md`。0.15.1 已完成 Phase 2a：按钮 hover/active/disabled 与全控件统一 6px 圆角，宿主浅/深色已验收，见 §33。0.15.2 已完成 Phase 3 的保存成功 Toast（独立组件、五类编辑器、浅/深色宿主），见 §34；0.16.0 已完成 Phase 4/5 微交互与响应式（色块 hover/active、窄窗 Toast、自定义菜单展开、2dppx 选中环、保存 spinner、输入 hover、inspector 平滑滚动），见 §35；0.16.1 已补拖拽禁止态红色环（1dppx 2px / 2dppx 1.5px，仅 self-loop 非法，重复 A→B 仍合法），见 §36。0.17.0 已完成 xychart 结构表单：标题、X 轴分类/数值范围、Y 轴标题/范围、系列类型/名称/数值、增删排序；按行局部改写，未改保存逐字节相同，frontmatter/beta/horizontal/accTitle/注释保留，点标签/未知指令整图退源码，分类数不一致只标黄提示，见 §37。0.17.1 已完成 xychart 配色 `plotColorPalette` 与显示设置：只写 `config.themeVariables.xyChart.plotColorPalette` 和 `config.xyChart.showTitle/showLegend/showDataLabel`，内联 config 整块保留并禁用字段，custom 原样不改，8 色槽循环；见 §38。0.17.2 已补 xychart 配置保真：改值时保留行尾注释，8 色预设识别统一为大小写不敏感，README/manifest 同步；见 §39。0.18.0 已完成 mindmap 折叠全部/展开全部与同级上移/下移按钮：折叠只改视图状态、不改源码，选中被折叠时回退到第一个折叠祖先；同级移动只允许同父级换位，根/首/尾原生 disabled，未加 Alt+↑/↓；见 §40。0.18.1 已补 mindmap“复制分支”：选中非根分支后插入一份全部换新 id 的副本，复制根标签追加当前语言的“副本”（英文 copy），保留 Mermaid prefix，见 §41。下一段候选：mindmap 多行粘贴/方向键导航/Alt+↑/↓，timeline/kanban/gantt 字段缺口；Phase 6-2 全控件动效巡检、Phase 6-3 真实触控（可留 Beta）继续保留；不并行铺开八套 UI。

14. 0.18.2 修正 mindmap 预览高亮：复制分支保留 prefix 时，原节点与副本可能同标签、同 `data-id`；`previewTarget()` 用 data-id + 同名序号定位，根节点用 `.pele-root`。宿主已复现旧高亮错位并复验修复。0.18.3 已补 mindmap 多行粘贴：按缩进建层级、空行忽略、`%%` 注释跟随下一节点、列表前缀与形状前缀映射，粘贴为所选节点的子分支；宿主已验粘贴与保存，见 §43。0.18.4 已补 Alt+↑/↓ 同级移动（只拦单独 Alt，普通方向键留给光标，见 §44），该候选已完成。0.19.0 已补 timeline 方向（自动 / LR / TD）与保真兜底：`accTitle/accDescr`、内部 `%%` 注释、未知方向都退回源码，kanban 的 acc 不再当卡片，见 §45。0.19.1 已补三项 UI：窄窗属性栏避让、mindmap after 落点线跟随整棵子树最后可见行、flowchart 源码定位只读高亮条，见 §46。0.19.2 修了高亮条在软换行下的位置/高度并同步居中滚动，另加 140ms 淡入与 mindmap inside 内阴影，见 §47。0.19.3 已补定位条自动纵向避让：160ms 防抖、最小滚动、超高范围锚定起始，拖动或用户滚动时不抢，见 §48；0.19.4 修了程序化滚动被误记为用户滚动的 P2，只认滚轮/触控/指针/键盘，见 §49。0.19.5 已补 timeline 纯时期保真（见 §50）。0.19.6 已补甘特多标签编辑：行内复选面板、保序去重、只改目标行、两段 Esc，见 §51。下一段继续 timeline/kanban/gantt 字段缺口；方向键导航需先明确焦点/光标/节点选择职责，单独评估。

15. 0.20.0（历史）已完成插件身份迁移与 Excalidraw 桥接：id/显示名改为 `pele-visual-workbench` / 「Pele 可视化工作台」，旧 `pele-editor` 设置首次加载带入并停用旧版；五类编辑器统一导出菜单，新增 Mermaid 原生与 SVG 元素两条插入路径；只写已打开且可编辑的 Excalidraw 画布，多画布先选、同文件多屏去重、写入前复核 leaf/view/path/只读。新增 `excalidrawTargets` 6 例、`migration` 5 例（全量 522/46）。宿主已验迁移、flowchart/xychart/gitGraph/kanban 入口、多画布/去重/零画布/关闭竞态/Extras 缺失与撤销重开。见 §52。

16. 0.20.1（历史）已完成发布前四项修复：P1 并发发送按目标画布取独立 `getAPI(view)` 实例、同画布串行、提交前复核，旧版无 `getAPI` 时全局串行；P2 迁移先核验旧 manifest 属于本项目，同 id 上游插件不迁移/不停用；P2 导出统一按点菜单时的当前草稿离屏渲染，不再用防抖旧预览；P3 离屏快照继承弹窗 `pele-skin-*`。新增 `excalidrawBridge` 3 例、`exportSnapshot` 2 例、重写 `migration`（全量 530/48）；宿主已验当前草稿 SVG、ink 仅弹窗皮肤、上游 manifest 不停用与 getAPI 独立实例，P1 双画布 UI 并发未复现、由单测覆盖。见 §53。

17. 0.20.2（历史）已完成发布前写入时序与实例释放：Flow/SVG 两条路径改走 `view.addElements({ validateBeforePublish })`，在 Excalidraw 异步文本解析后、`updateScene` 前复核目标 leaf/view/path/只读；`getAPI(view)` 的独立 Automate 实例在成功、转换失败、发布拒绝后都在 `finally` 中 `destroy()`，旧版共享实例不释放。新增 2 例边界测试（全量 532/48）；宿主已验发布回调内 `viewModeEnabled=true` 时场景 452→452、Notice 正确，连续两次发送 `created:2/destroyed:2`。见 §54。

18. 0.21.1（历史）已完成四组 16 色短路线与预设保存：紫黄夕阳 / 蓝橙时刻 / 粉紫微光 / 青柠清晨各 16 个固定 HEX，16 节点逐色、其它数量按 0→100% 均匀采样并保留首尾、沿 OKLCH 短色相插值，Pie/XY 8 色；反转完整 stop 数组，多色预览与离散应用一致。宿主 `window.prompt()` 不支持，新增 `src/editor/namePrompt.ts` 用 Obsidian Modal 取名，多色预设完整保存 16 个 stop；`parsePie` 修复同行 `title` 丢失。新增 `colorRoutes` 10 例、Pie title 2 例（全量 544/49）；宿主已验 Flow 16 色、Pie/XY 四组、反转、SVG/PNG 导出与 16 stop 预设保存。见 §55。

19. 0.21.2（历史）移除旧四组内置两色预设：`BUILTIN_SERIES_PRESETS` 只保留四组 16 色短路线，Outrun / Sunset / Flame / Iceberg 不再出现在内置列表与画布预设；只删内置列表，不删除设置、不迁移用户数据，旧两色预设仍按 `{first,last}` 读取。`colorRoutes` 改为断言四个旧 id 不再内置、且字面旧数据仍可读（全量 544/49，不增例）；宿主已验“全部节点”只剩四组 chip。见 §56。
20. 0.33.0（当前）Wardley 核心版：新增 `src/wardleyModel.ts`、`src/editor/wardleyCanvas.ts`、`src/wardleyModal.ts`；阶段/锚点/组件/基础连线/evolve/note 进入专属画布，坐标 `[visibility, evolution]`、只改一轴保留原 token、改名同步 link/evolve、箭头标签保真；pipeline/annotations/forces 带行号回退源码；全量 753/68。0.32.0（历史）User journey 语义画布与源码重排：`src/journeyModel.ts` 增加任务块分配、`moveJourneyTask`/`deleteJourneySection` 与 `effectiveSectionId` 修复，`src/editor/journeyCanvas.ts` 提供分段 lane、评分轴、趋势线、拖动与键盘，`src/journeyModal.ts` 改为画布工作区 + 默认收起字段抽屉；同段排序、跨段移动、移入空分段/未分段、删除分段并入前一段都能正确写回，注释随任务移动，未编辑逐字节、只改字段只改对应行。全量 714/65；宿主验拖动/跨段/空分段/删分段/移回未分段、键盘、Esc/Ctrl+Z、抽屉开合与 0/6/2.5 回退，见 §70。0.31.0（历史）User journey 专属编辑器：新增 `src/journeyModel.ts` 行保真模型与 `src/journeyModal.ts`，支持 title/accTitle/单行与块 accDescr、空/重复 section、无分段任务、无参与者、中文/多参与者、1–5 整数评分；未编辑保存逐字节不变，只改实际修改行，frontmatter/注释/CRLF/行序保留；0/6/2.5/负数/非数字、名称含 `:`/`#`/`;`、额外冒号、未知指令、重复 header、未闭合 accDescr、混合行尾带 `第N行` 回退源码。修 `JourneyModal` 字段与 Obsidian `Modal.doc` 只读 getter 冲突。`journeyModel` 25 例、`journeyModal` 6 例、`editCapability` 20 例（全量 689/63）；宿主验官方样例、空分段/未分段/多参与者、无标题、frontmatter/块 accDescr、0/6/2.5 回退与窄宽布局，见 §69。0.30.2（历史）Pie 滑块视觉重做：`::-webkit-slider-thumb` 在宿主不生效，改为显式 DOM 轨道/进度/thumb，透明 input 只负责指针/键盘，进度终点与 thumb 圆心逐像素对齐；`pieEditor` 新增 1 例（全量 657/61），宿主验 3 行对齐、真实拖动 85→300.6、撤销/重做与只改目标行，见 §68。0.30.1（历史）Pie 保真/滑块/实时补丁：Pie 行分配稳定 id，历史快照只存 `{id,label,value}`，撤销/重做按 id 复用原 row，修复原始行与附属注释丢失；解析先认整行 `%%`、再在引号外找标签冒号，`PieSlot.valueEnd` 使改值只替换数值 token，`"A": 1 %% note`、`"A:B": 1`、`%% Note: preserve this` 均按目标行局部改写；独立/行内 title 保留缩进、词后空格与行尾空格，零数据行内标题不再补 title。滑块改为 wrapper 轨道+进度条，`--pg-pie-ratio` 使终点对齐 14px thumb 圆心；`input` 只预览，`change` 才提交历史并 260ms 防抖写最终值。新增 8 例（全量 656/61），main.js 601,423 B / `16242A20…`，styles.css 82,124 B / `E0E01DA2…`，manifest 465 B / `CF956711…`。见 §67。0.30.0（历史）Pie 阶段二：每行数值输入+滑块联动、实时占比/色块、拖动/Alt+↑↓/按数值排序；一次滑动/排序一个撤销步，拖动中 Esc/pointercancel/失焦恢复原顺序。>100 按相对量提示，全零显示「暂无可绘制占比」，同名标签按 Pele Map 合并并提示；排序按合并顺序移动整组，保留 pie1–pie8 色槽。`src/pieModel.ts` 改为行保真序列化：未编辑保存逐字节不变、只改数值/标题只 patch 目标行、排序只移动数据行及紧随 `%%` 注释。新增 `tests/pieFidelity.test.ts` 11 例、`tests/pieEditor.test.ts` 11 例（全量 648/61），宿主验 >100/全零/重复+注释、frontmatter/同行 title、窄宽布局、拖动/键盘/排序/撤销/Esc、未改保存、只改目标行、实时写回最终值，见 §66。0.29.2（历史，阶段一补丁）Quadrant 空图零点位修正：没有点位行的图打开后保持零行，画布显示空状态与「添加点」；打开/预览/未修改保存/重开都不自动增点或写源码，点击添加点只追加一行 `新点: [0.5, 0.5]` 并标脏、可撤销。`FormSpec` 新增 `allowEmptyRows`，示例点只由新建模板显式提供；`BuilderModal.canvasHost()` 新增 `addRow()`。完整 frontmatter/`chartWidth/chartHeight`/轴/象限名保真；缺 `quadrantChart` 类型行退回源码；`quadrantNTextFill` 只保留并提示 Pele 当前未应用（全量 626/59）。宿主验零点位、未修改保存 SHA 不变、添加点只增一行、400×400 与颜色键不生效、缺类型行回退，见 §65。0.29.1（历史，阶段一补丁）Quadrant 表单抽屉化：字段与点位表收进默认收起的「编辑字段」抽屉，收起时画布与预览优先，展开后全部字段仍可编辑；开合不写源码、不进撤销历史、不重置数据/选中点/脏状态，抽屉状态只在当前会话；活动拖动时 Ctrl/Cmd+Z、Ctrl/Cmd+Shift+Z 取消本次拖动且不撤销更早一步。新增 `formDrawer` 契约、`BuilderModal` 抽屉状态与 CSS 响应式（全量 621/59）。宿主验 780×900 与 1920×1080 开合、拖动、精确编辑、保存/关闭重开、撤销/重做/脏状态/焦点与滚动，见 §64。0.29.0（历史，阶段一基础）阶段一 Quadrant 直接操作画布：表单上方新增点位画布，拖动同步坐标表与实时预览；方向键 0.01、Shift 0.1、Delete 删点、Esc 取消本次拖动；一次完整拖动只记一个撤销步，撤销/重做按钮与 Mod+Z/Shift+Z/Y 覆盖画布/表格修改；`pointercancel`、`window.blur`、关闭弹窗都恢复起点。新增 `src/editor/formCanvas.ts` 通用画布契约、`src/editor/snapshotHistory.ts`、`src/editor/quadrantCanvas.ts`、`src/quadrantModel.ts` 的 `quantizeQuadrant/nudgeQuadrant/quadrantKeyboardDelta`，`BuilderModal` 增加画布挂载与历史（全量 615/59）。宿主验拖动/键盘/取消/Delete/撤销重做/保存保真与 780×900 窄窗、1500×950 宽屏，见 §63。0.28.0（历史）mindmap 整图 root ⇄ id 写法转换：root 写法 = `root((…))` 圆形根 + 非根裸标签；id 写法 = 每个节点补 `id1`、`id2`… 且全部 `[...]` 方框（根也矩形）。两种写法产生真实不同的 Pele SVG，不只是前缀；保留标签、层级、关系、注释、directives 与多行标签内容。新增 `bareLabelIssue`、`labelCanShape`、`rootShapePlan`、`idShapePlan`、`mindmapNotation`、`canConvertToRoot`、`toRootNotation`、`toIdNotation` 与重写的 `tests/mindmapSyntax.test.ts` 13 例（全量 597/55）。宿主用 `_probe-mindmap-notation-028.md` 验 root→id 由 `194×294` 变 `218×402`、id→root 变回 `194×294`，源码双向对应。见 §62。
21. 0.26.0（历史，已撤回）按选中子树去/加 id：方向错误，已被 0.27.0 取代；相关函数删除，见 §61。
22. 0.25.0（历史）mindmap 设为根：选中任意非根节点可把路径反向重挂，新根保留自己的子树，原根成为其子级；保留注释、`::icon`/`:::class`、子树顺序与 CRLF，可撤销。新增 `findPath`、`canPromoteToRoot`、`promoteToRoot` 与 `tests/mindmapRoot.test.ts` 6 例（全量 583/54）；宿主验直接子级、深层 re-root、按钮禁用与两次提升回原形。见 §60。
23. 0.24.0（历史）mindmap 行内形状下拉：每行输入框右侧一个原生 select，可选默认/矩形/圆角/圆形/云形/爆炸/六边形；只重写源码 open/close 符号，保留 prefix、标签、children 与 directives，未改行逐字节不变。root 与带 id 节点共用同一套能力；带 id 前缀不能选“默认”，多行 Markdown 标签固定矩形，标签含 `)` `]` `}` 或引号时拒绝。新增 `MIND_SHAPES`、`nodeShape`、`canSetNodeShape`、`setNodeShape` 与 `tests/mindmapShapes.test.ts` 9 例（全量 577/53）；宿主验 9 行下拉状态、root/无前缀/custom 转换、危险标签拒绝与文件差异。见 §59。
24. 0.23.0（历史）mindmap 多行 Markdown 标签：``["`…`"]`` 物理多行标签进入大纲后显示为多行编辑框，Enter 换行、Ctrl/Cmd+Enter 或失焦提交、Tab 切焦点；保存保留树层级与包装，未编辑图逐字节不变，未闭合/缺 `]` 时 Notice 原因并退回源码。新增 `readMultilineMarkdown`、`MindmapUnsupportedError`、`mindmapLabelShortcuts`；新增 15 例（全量 568/52）。宿主验未闭合回退、单行 Enter 新增同级、SVG/PNG 导出。见 §58。
25. 0.22.0（历史）编辑器外观同步：`appearance.syncEditor` 默认 false，旧数据严格 `=== true` 才开启；非 obsidian 皮肤给 Flow/Builder/Mindmap/Source/Templates/Help/Assist/Excalidraw 目标选择弹窗加 `data-skin-sync`，四套皮肤 × 浅/深各 16 个 `--pg-*` token；`scope` 仍只管图表皮肤，`--pg-focus-ring` 与错误/成功/选中/连线/阴影不参与同步，固定形状 chip/圆点/缩放条保持原圆角。设置页新增开关与静态预览，切皮肤/开关同时更新主窗口与 popout 文档，已开弹窗即时更新、close 清 class+attr；导出不读取 `data-skin-sync`。新增 `editorSkinSync` 8 例（全量 552/50）；宿主验四皮肤浅深、ink 固定形状、focus-visible、app/editor 独立、开关即时更新、preview 一致、同源图开关前后 SVG/PNG 同哈希。见 §57。

---

## 11. 交接清单

- [ ] 先读 §0「当前状态」，不要拿 §4/§8.5 的历史数字当现状
- [ ] 读第 5、6 节，跑通第 9 节命令（tsc / vitest 753 例 / build；Node >=20，实测 26.14.0）
- [ ] 部署与宿主验收只用测试库 `E:\test`，不要覆盖用户工作库 `D:\NoteALL\笔记`
- [ ] 在测试库打开一个 flowchart，点铅笔，改一个节点、撤销、保存；再跑 `scripts/obsidian-pele-probe.js`
- [ ] 记住第 7 节的 15 条坑（尤其 1、2、3、4、13、15）
- [ ] 重构前先给 `model.ts` / `blocks.ts` / `validate.ts` 加回归用例（这些是正确性地基）
- [ ] 不要动 `manifest.version` 以外的缓存假设；每次部署都 bump

---

### 4.25 0.11.48：源码面板的「保存前冲刷」与「不抢选区」

复核打回两条，都发生在 DOM 与会话的衔接处，`SourceSession` 的六条单测覆盖不到。

| 问题 | 根因 | 修法 |
| --- | --- | --- |
| 输入后 240ms 内点保存会丢最后输入，甚至误判未修改直接关窗 | `save()` 直接读会话，而会话只在防抖回调里 `update()` | 新增 `SourceSession.flush(next)`：更新 + 取 payload 的原子操作；`save()` 先清计时器、再用 textarea 当前值 flush，校验失败就拒绝，成功才写 |
| 实时校验失败会自动聚焦并整行选中错误行，继续输入会覆盖整行 | `refresh()` 里调 `selectLine(check.line)` | 实时校验只更新提示；错误条尾部给「定位第 N 行」按钮，点击才跳转；组词期间不动选区 |

**验收数据（0.11.48，真实 Obsidian 1.15 + 临时笔记）**

| 场景 | 结果 |
| --- | --- |
| 输入后立刻保存（防抖未跑） | 写入「快速保存A」，md5 变化，块外内容不变 |
| 预览已跟上 A，再输入 B 立刻保存 | 文件为「立即B」，A 未残留 |
| 先有效（保存可用）再输入错误并立刻保存 | 未写盘、弹窗保持打开、状态条 `第 6 行：… 期望 'ACTOR'，却遇到 'TXT'` |
| 报错后停顿 600ms | `selectionStart/End` 12/18 不变、焦点仍在 textarea |
| 点「定位第 5 行」 | 选区跳到 70–83（该行范围） |
| 组词期间（compositionstart → input → 600ms） | 选区 84/84 全程不变，compositionend 后仍不变 |

新增 3 条单测覆盖“输入后立刻保存 / 无效拒绝 / 未改零字节”（`tests/sourceSession.test.ts`，共 9 条）。

> 写源码时语法短暂不完整是常态；自动跳选区等于替用户做了一次破坏性编辑，这条不做“体验优化”回退。

---

### 4.26 0.11.49：保存前补渲染闸门（parse 通过 ≠ 能画出来）

**问题**：`save()` 只判断 `check.valid`（Pele.parse）。像 `block-beta` + `columns 0` 这种源码 parse 通过、render 抛错，`applyCheck()` 已经禁用保存按钮，但保存逻辑仍继续 `onSave` 并关窗——用户会得到一个渲染不出来的块。

**修法**
- 0.11.49 曾引入 `checkRenderable(render, source)` 与 `canWrite(payload, gate)`：把“能否渲染”和“是否允许写盘”做成可单测的纯函数。
- **0.11.50 起这两者已合并进 `decideSave`（见 §4.27）**：`applyCheck()` 返回布尔（是否渲染成功），`decideSave(check, renderable, payload)` 决定四个动作；保存不再二次渲染。

**验收（0.11.49，真实 Obsidian 1.15）**

| 场景 | 结果 |
| --- | --- |
| 预览有效后输入 `block-beta` + `columns 0`（parse ok / render 抛错），240ms 内点保存 | 未写盘、弹窗保留、保存按钮禁用、状态条与预览区都显示渲染错误 |
| 同一源码等预览刷新后再保存 | 同样拒绝（闸门与防抖无关） |
| 正常源码快速保存 | 照常写入（回归 §4.25 的三条时序） |

测试：`tests/sourceSession.test.ts` +2（闸门拒绝、`canWrite` 真值表），全量 **239/239**。

---

### 4.27 0.11.50：保存动作判定抽成 decideSave（修未改动关不掉）

**问题**：0.11.49 的 `save()` 先调 `canWrite(payload, gate)`；未改动时 `payload === null` → `canWrite` 为假 → 先弹「渲染失败」并 return，永远走不到「未改动直接关闭」那一支。未修改源码点保存，面板关不掉。

**修法**：把优先级写成纯函数，Modal 只负责执行动作：

```ts
export type SaveAction = "reject-invalid" | "close" | "reject-render" | "write";
decideSave(check, renderable, payload)
// ① 语法无效 → reject-invalid ② 未改动 → close（不看渲染）
// ③ 有改动但渲染失败 → reject-render ④ 其余 → write
```

同时去掉重复渲染：`applyCheck()` 已同步渲染并返回布尔，保存直接复用，不再额外调一次 `pele.render`。

**验收（0.11.50，真实 Obsidian 1.15）**

| 场景 | 结果 |
| --- | --- |
| 打开有效源码、不做修改、点保存 | 面板关闭、文件逐字节不变、无任何失败提示（`.notice` 里只有无关的插件延迟启动） |
| 输入 `block-beta` + `columns 0` 后立刻保存 | 不写盘、面板保留、保存禁用 |
| 有改动且正常源码 | 照常写入（回归 §4.25） |

测试：`decideSave` 4 条真值表用例替换旧的 `canWrite/checkRenderable` 两条，全量 **241/241**。

---

### 4.28 0.11.51：sequenceDiagram 的源码辅助插入（tier 1）

**背景**：sequence / state / class / ER 四类在 5440 篇笔记里各只有 2 处，暂时不做专用编辑器。按三档路线先做 tier 1：在统一源码面板里加“插入标准片段”，不引入模型、不重写已有行。

**边界**

- 支持：追加 `participant` / `actor`（含 `as` 别名）、消息（`->>` / `-->>` / `->` / `-->`）、`Note over / left of / right of`。
- 原样保留：alt / par / loop / critical / box / rect 等嵌套块、注释、空行、已有缩进风格——只 append，不 rewrite。
- 不做：调整消息顺序、编辑嵌套块结构、删除/移动已有消息；这些留给 tier 2 的“参与者 + 消息”列表。

**实现**

- `src/sourceAssist.ts`（纯逻辑，node 可直接测）：`detectKind`、`detectIndent`（沿用现有缩进，默认 4 空格）、`sequenceActions()`、`applySequenceAction(source, id, values)`；名字含空格/引号/冒号时自动加引号。
- `src/assistModal.ts`：小表单，复用 shell 标题；校验失败就地显示，不关窗。
- `src/sourceModal.ts`：只在 `detectKind === "sequence"` 时渲染 `.pg-source-assist` 工具条；插入后光标置末尾、立即刷新预览与脏标记。

**验收（0.11.51，真实 Obsidian 1.15）**

| 场景 | 结果 |
| --- | --- |
| 打开 sequence 样例 | 工具条三键「参与者 / 消息 / Note」，chip `sequenceDiagram` |
| 插入消息 | 末尾追加 `  医生->>检验科: 追加一条测试消息`，预览含该文字，状态 `源码有效 · 17 行`，标题出现 `●` |
| 保存并重开 | 17 行、末行保留、无 `●`；其余三个块（state / class / ER）逐字节不变，块数仍 4 |
| 插入参与者 / Note | `  participant 新角色`、`  Note over 医生,检验科: 测试 Note`，预览含 Note |
| 空字段点插入 | 就地提示「发送方与接收方都不能为空」，弹窗保留 |
| 取消面板 | 文件仍与样例 md5 一致（未写盘） |

测试：`tests/sourceAssist.test.ts` 17 例（嵌套块原样保留、CRLF、引号、四类箭头、必填校验），全量 **258/258（14 文件）**。

> 这是“源码辅助”而不是“编辑器”：不解析结构、不承诺理解 alt/par 的嵌套语义，只保证追加行是合法 Mermaid，且不碰其它字节。

**后续决策（2026-11-09，用户裁定：暂不扩展）**

- 维持 `0.11.51` 范围。sequence 辅助先观察是否真的减少源码编辑摩擦，再决定是否复制模式；不为低频类型继续增加维护面。
- 若要做小试点，**stateDiagram 优先**，范围限定为「追加状态声明」与「追加转移」；复合状态、并发区（`--`）、注释等复杂结构原样保留。
- **插入位置统一为代码块末尾**，不跟随选中行——行为可预期，也符合“只追加、不重排”的边界。
- `erDiagram` 排在后面：实体属性块与关系语句是两种结构，且要先定义「已存在实体如何处理」「关系引用未定义实体是否允许」，不能当成普通插入按钮。

---

---

## 12. 0.12.0–0.12.1 变更（2026-11-13）

0.12.0 不加图表类型，只做四件事：编辑安全边界、保存/关闭一致性、Pele 契约可验证、平台与文档定位。0.12.1 是收尾补丁：去掉 banner 与 `Capability.reason` 的重复文案，并让宿主探针单列 `electronAppVersion`。

### 12.1 代码变更

| 模块 | 变更 |
| --- | --- |
| `src/editCapability.ts` | `Capability` 增加 `safety: "full" \| "partial"`、`unknown: UnknownSyntax[]`、`reason`；flowchart 用 `parseFlowchart().unknown`，并按 `doc.src.lines` 的 `kind === "keep"` 顺序映射回源码行号；mindmap 解析异常 / 多根判 `partial`；表单/源码恒 `full` |
| `src/editSession.ts`（新） | `SaveOutcome`（`ok` / `conflict` / `failed`）、`decideCommit`、`saveFailureMessage`；只负责保存闸门，不处理关闭询问 |
| `src/editor/dirtyClose.ts`（新） | `DirtyCloseGuard` + `askDirtyClose`：保存 / 放弃 / 继续编辑；覆盖 Esc、点遮罩、标题栏关闭，`forceClose` 供保存成功后调用 |
| `src/writeback.ts` | `writeBlock` 返回 `SaveOutcome`，不再自己弹 Notice；捕获 `vault.process` 异常；成功仍写 journal 并更新 `target.original`；`undoLast` 保持原行为 |
| 五类编辑器 | 流程图 / 思维导图 / builder / data / 源码面板统一 `onSave: (source) => Promise<SaveOutcome>`、统一失败文案、统一脏关闭确认；保存成功后由调用方 `forceClose()` |
| `src/editor/modal.ts` | 顶部 `.pg-safety-banner`：部分支持说明、原因、最多 3 个样例、「改用源码编辑」出口；先关结构编辑器再开源码面板 |
| `src/main.ts` | 唯一分发点传 `safety/unknown/reason/onOpenSource`；mindmap 多根捕获后转源码；`loadPele` 增加 `missingPeleMethods` 预检 |
| `src/contract.ts`（新） | `MIN_OBSIDIAN`、`TESTED_PELE_VERSION`、必需方法、SVG 选择器；注释明确 npm 版本只是测试依赖 |
| `src/entry.ts` | `destroyed` 标记、`syncMode()`、离开 LP 移除按钮、防重复挂载、`destroy` 断开 observer/定时器、`posAtDOM` try/catch |
| `manifest.json` | `isDesktopOnly: false → true`；版本 0.12.0 → 0.12.1 |

### 12.2 测试与构建

| 项 | 结果 |
| --- | --- |
| `npx tsc --noEmit -skipLibCheck` | 干净 |
| `npx vitest run` | **275 例 / 16 文件** 全部通过（新增 editSession 7、contract 6；editCapability 6→10） |
| `npm run build` | 见 §9；构建产物部署到 `E:\test` 后做宿主验收 |

`tests/contract.test.ts` 用 npm `pele@1.13.0` + jsdom 验证 `svg.pele`、`g.pele-node[data-id]`、`g.pele-edge[data-id]`、`text.pele-label`、`.internal-link` 与 xychart root class；它**不**证明宿主内 Pele 的运行时版本、真实命中、内链跳转或导出。

### 12.3 宿主验收（E:\test）

| 场景 | 结果 |
| --- | --- |
| 安装 0.12.1 并 reload，manifest 显示 0.12.1 | **通过**：`app.plugins.plugins['pele-editor'].manifest.version === "0.12.1"` |
| `scripts/obsidian-pele-probe.js`：supports/parse/render、节点/边命中、内链、xychart | **通过**：2 节点 / 1 边 / 2 label；`nodeHit`、`edgeHitTarget` 为 true；内链节点 1；flowchart 与 xychart root class 正确。`obsidianVersion` 为 null，`electronAppVersion` 为 1.15.0；CLI `version` 为 1.15.1 |
| 含未知语法的 flowchart：出现“部分支持”横幅，能转源码且草稿不丢 | **通过**：banner 1 条，显示“部分支持 · 1 行…第 3 行：C@{…}”，无重复 reason；点“改用源码编辑”后源码面板 textarea 保留 3 行草稿 |
| 五类编辑器：未改动关闭、无效拒绝、渲染失败拒绝、写回冲突、保存成功 | **部分通过**：源码面板实测“未改动关闭不写盘 / 有效改动保存成功 / 语法错误保存按钮禁用 / 放弃不写盘”；流程图实测“继续编辑 / 放弃 / 保存”，保存后未知语法行原样保留。mindmap / builder / data 未逐一手工跑，共用 `decideCommit` + `DirtyCloseGuard`，由 7 条 `editSession` 单测覆盖；**渲染失败拒绝、写回冲突未在宿主内构造** |
| 源码 / Live Preview / 阅读模式来回切换，按钮不重复、不残留 | **通过**：source↔LP 连续 3 轮，按钮数稳定为 1→0（LP 时 embed 1→0），无重复挂载；阅读视图出现 1 个 `.pg-edit-badge`，点击能打开源码面板 |

**明确未覆盖**：真实鼠标/触控点击、Esc 与点遮罩单独按键路径（与已测的 × 共用 `close()`）、虚拟滚动与超大笔记、移动端、PDF/SVG 导出、写回冲突的宿主构造。

### 12.4 0.12.1 补丁

- `src/editCapability.ts`：flowchart 判 `partial` 时 `reason` 置空，避免与 `unknown` 拼出的“N 行/N 处 + 样例”重复；`tests/editCapability.test.ts` 增一条断言。
- `scripts/obsidian-pele-probe.js`：新增 `electronAppVersion`（`window.electron.remote.app.getVersion()`），并注明它是 Electron 安装版本，不是 Obsidian 或 Pele 的运行时版本。
- `package.json` / `manifest.json`：0.12.0 → 0.12.1；重新构建并部署到 `E:\test` 后复测。

---

## 13. 0.12.2 变更（2026-11-13）

0.12.2 不加图表类型，只修三处连线体验：ribbon 双入口、拖线菜单与属性面板的端点/方向表达、单条连线颜色的源码保真。

### 13.1 代码变更

| 模块 | 变更 |
| --- | --- |
| `src/main.ts` | ribbon 拆成两个：`workflow` = “编辑光标所在 Mermaid 图”，新增 `layout-template` = “插入 Mermaid 模板”；后者调用 `openTemplatesAtCursor()`，无活动笔记时给提示 |
| `src/editor/canvas.ts` | 拖线菜单改为 7 个快速预设，并用真实 SVG 线段小样（`pg-edge-sample`）展示实线/虚线/粗线/箭头/双向/叉端/圆端；末尾提示“更多组合可在右侧属性面板调整” |
| `src/flow/ops.ts` | 删除会无条件清 `head` 的旧 `setEdgeArrow`；拆成 `setEdgeHead`（箭头/叉端/圆端/无）与 `setEdgeBidirectional`；`connect` 透传 `head`；新增 `setEdgeColor` |
| `src/editor/inspector.ts` | 端点与方向分开渲染，`cross`/`circle` 能正确回显；新增“连线颜色”，支持“默认/源样式”和“恢复默认/源样式” |
| `src/model.ts` | `GraphEdge` 增加 `color` / `sourceColor` / `sourceStyle`；解析 `%% pele:color` 标记与手写 `linkStyle`；`edgeSig` 纳入颜色；序列化时按当前边序生成带标记的 `linkStyle`，并用 `withStroke` 合并手写样式，避免丢掉线宽/虚线 |
| `tests/edgeStyle.test.ts`（新） | 11 例：端点组合、叉/圆不丢、无头线不能双向、颜色写入/清除/重映射、手写 `linkStyle` 保真 |
| `tests/edgeColorRender.test.ts`（新） | 2 例：jsdom + npm Pele 下确认颜色覆盖保留 `stroke-width` |
| `styles.css` | 选中边只加粗 + 强调色 `drop-shadow`，不再覆盖原 `stroke`；新增线段样张、颜色行、菜单标题/提示样式 |

### 13.2 测试与构建

| 项 | 结果 |
| --- | --- |
| `npx tsc --noEmit -skipLibCheck` | 干净 |
| `npx vitest run` | **288 例 / 18 文件** 全部通过 |
| `npm run build` | `main.js` **297,020 B**，SHA256 `8B4B47696A8EDEF06C5087E82E9BA77F5CD86044417B787286B233CD99CC42DE` |
| 部署 | 三个文件复制到 `E:\test\.obsidian\plugins\pele-editor\`，`plugin:reload` 后 manifest 为 **0.12.2** |

### 13.3 宿主验收（E:\test）

| 场景 | 结果 |
| --- | --- |
| 双 ribbon 入口 | **通过**：aria-label 为“编辑光标所在 Mermaid 图”“插入 Mermaid 模板” |
| 打开 flowchart | **通过**：3 节点 / 2 连线，属性面板显示“连线 / 乙 → 丙” |
| 选中边的颜色显示 | **通过**：源样式 `#ff0000`；选中后边仍为 `rgb(255,0,0)`，只加 3.2px 宽和强调色光晕，不再被强调色覆盖 |
| 快速预设 | **通过**：菜单标题“快速预设”，7 项各带真实线段样张，末尾有“更多组合可在右侧属性面板调整” |
| 端点/方向 | **通过**：面板有箭头/叉端/圆端/无，方向仅在有头时出现；端点与方向不再互相覆盖 |
| 改颜色为 `#00ff00` | **通过**：边变绿，面板变“自定义 · #00ff00”，代码抽屉生成 `%% pele:color` + `linkStyle 1 stroke:#00ff00,stroke-width:2`，原手写行保留 |
| 保存后重开 | **通过**：重开显示“自定义 · #00ff00”，恢复按钮可用 |
| 清除颜色并保存 | **通过**：面板回到“源样式 · #ff0000”，保存后文件恢复为只有原手写 `linkStyle`（Obsidian 经 editor 写回，磁盘落盘有延迟，需等待后再读） |
| 脏关闭 | **通过**：Esc 弹“保存 / 放弃 / 继续编辑”，点“放弃”后弹窗关闭且原笔记未变 |
| 宿主 Pele 契约探针 | **通过**：2 节点 / 1 边 / 2 label；`nodeHit`、`edgeHitTarget` true；内链节点 1；flowchart 与 xychart root class 正确；`pluginVersion` 0.12.2；`obsidianVersion` 为 null，`electronAppVersion` 1.15.0 |

### 13.4 边界与未覆盖

- 连线颜色是**单条边覆盖**，不是任意 CSS；颜色写成带标记的 `linkStyle`，不就地改写用户手写行。删除/重排的索引映射由单测覆盖，宿主只验证了一条边。
- 快速预设与属性面板不是一一对应：预设是常用组合，面板可组合出更多状态；两边都覆盖箭头/叉端/圆端/无 + 单向/双向。
- 保存瞬间直接读 `vault.adapter.read` 可能仍是旧内容：源码模式走 `editor.replaceRange`，Obsidian 随后落盘；验收要等 editor buffer 与磁盘同步后再判断。
- 仍未覆盖：真实鼠标拖线（测试用合成 PointerEvent 并临时绕过 pointer capture）、移动端、触控、超大笔记虚拟滚动。

---

## 14. 0.12.3：建边选中、源样式、Esc 层级与面板视觉（2026-11-13）

> 这一节记录 0.12.3 的改动与宿主验收。上面的 §0 是当前状态；§4/§8.5 仍是历史快照。

### 14.1 代码变更

| 文件 | 改动 |
| --- | --- |
| `src/model.ts` | 修正手写 `linkStyle` 的继承规则：同一索引后写的行会**整体替换**前一条，因此 `sourceStyle` / `sourceColor` 取最后一条非托管行；后写非托管行同时清掉更早的托管 `color`。`edgeSig` 继续纳入 `color` / `sourceColor` / `sourceStyle`，未修改时仍逐字节保真 |
| `src/editor/color.ts`（新） | `cssColorToHex()`：支持 `#rgb/#rgba/#rrggbb/#rrggbbaa`、`rgb()/rgba()`、`hsl()/hsla()`、空格或逗号语法、百分比通道与常用命名色；alpha 非 1、`transparent`、`var()` 返回 null，取色器不拿备用灰冒充 |
| `src/editor/edgePreview.ts`（新） | `edgeSample()` 从 `canvas.ts` 搬出，统一生成 56×18 的真实 SVG 线段小样（实线/虚线/粗线、箭头/双向、叉端/圆端） |
| `src/editor/canvas.ts` | 快速预设复用 `edgeSample`；`closeEdgeMenu(): boolean` 让 Esc 能先关浮层并返回是否消费了本次按键 |
| `src/editor/modal.ts` | `onConnect` 在 `ops.connect` 成功后立即 `store.select({ kind: "edge", key: created })`；覆盖 `Modal.onEscapeKey`。0.12.3 的顺序是关浮层 → 取消选择 → 关闭编辑器；0.12.4 起在最前面加“输入焦点”层，见 §15。原 window 捕获监听与 scope Escape 均已删除 |
| `src/editor/inspector.ts` | 连线属性顶部增加“当前连线”组合预览；线型/端点改为与快速预设同款 SVG 小样按钮；颜色区改为“默认 + 6 个常用色 + 自定义”，恢复按钮按状态显示“恢复源样式/恢复默认”；非 Hex 颜色标注“源码颜色” |
| `styles.css` | 普通选中态改为浅灰底 + 1px accent 描边，紫色只留给“保存”等主操作；新增预览卡、小样按钮、色块/常用色/自定义样式 |
| `tests/edgeStyle.test.ts` | 13 例：新增“只有最后一条非托管 `linkStyle` 生效”“后写非托管取消更早托管颜色” |
| `tests/edgeColorRender.test.ts` | 3 例：新增“后写线宽不渲染前一条红色；再后写蓝色渲染蓝色” |
| `tests/color.test.ts`（新） | 4 例：hex 短/长/alpha、rgb/rgba/百分比、hsl/命名色、transparent/var()/未知 |

**Esc 根因（供后续维护）**：Obsidian 的 `Modal` 构造函数里执行 `this.scope.register([], "Escape", this.onEscapeKey.bind(this))`，且 `onEscapeKey` 直接 `preventDefault()` + `close()`。后注册的 scope handler 和 window 捕获监听都在它之后，抢不到这次按键；窗口关闭后监听器还会被 `onClose` 移除。因此唯一稳定的钩子是**覆盖 `onEscapeKey` 方法**，而不是再加监听。

### 14.2 测试与构建

| 项 | 结果 |
| --- | --- |
| `npx tsc --noEmit -skipLibCheck` | 干净 |
| `npx vitest run` | **295 例 / 19 文件** 全部通过 |
| `npm run build` | `main.js` **305,928 B**，SHA256 `2D3429B48FCD0300BAC3421EE007FC3F4EE5BE28A20B417A63EE82E9095157EE` |
| 部署 | 三个文件复制到 `E:\test\.obsidian\plugins\pele-editor\`，`plugin:reload` 后 manifest 为 **0.12.3**，宿主文件哈希与构建一致 |

### 14.3 宿主验收（E:\test）

| 场景 | 结果 |
| --- | --- |
| 建边后自动选中 | **通过**：从甲拖到丙、点“箭头”后，唯一选中的是 `g.pg-edge-selected[data-id=L_A_C_0]`，右侧标题“连线 甲 → 丙”，直接显示线型/端点/方向/颜色 |
| 面板视觉 | **通过**：顶部“当前连线”卡含 SVG 小样与“实线 · 箭头 / 默认颜色”；线型 3 枚、端点 4 枚均为小样按钮；普通选中态浅灰底 + accent 描边，保存仍是紫色主按钮 |
| 源样式（托管） | **通过**：`%% pele:color` + `linkStyle 1 stroke:#20796a` 显示“自定义 · #20796a”，画布青色不被选中态覆盖，端点“叉端”正确回显 |
| 源样式（非托管） | **通过**：新建 `_pele_test/0.12.3-source-style.md`（`linkStyle 1 stroke:#20796a,stroke-width:2`，无标记），面板显示“源样式 · #20796a”“恢复源样式”，并提示选择新颜色会新增覆盖、恢复后回到源样式 |
| Esc 第一次 | **通过**：`.pg-edge-menu` 0、`.pg-modal` 1、`.pg-selected` 1（只关浮层，保留选择） |
| Esc 第二次 | **通过**：`.pg-modal` 1、`.pg-selected` 0（只取消选择） |
| Esc 第三次 | **通过**：`.pg-modal` 0（无改动直接关闭） |
| 脏关闭 | **通过**：改色后按 Esc 弹出“有未保存的修改 / 保存 / 放弃 / 继续编辑”；“继续编辑”保持编辑器与 dirty；“放弃”关闭且文件 SHA256 前后都是 `0FA557E079EEE8E1DB13336DF762A34D117C23677C94AC5593712F453CB7A66C` |
| 快速预设 | **通过**：7 项（箭头/实线/虚线/粗线/双向/叉端/圆端），每项真实线段小样，末尾提示“更多组合可在右侧属性面板调整” |
| 宿主 Pele 契约探针 | **通过**：2 节点 / 1 边 / 2 label；`nodeHit`、`edgeHitTarget` true；内链节点 1；flowchart 与 xychart root class 正确；`pluginVersion` 0.12.3 |

### 14.4 边界与未覆盖

- 取色器只接受能无损转成 Hex 的颜色；`rgb()`/`hsl()`/常用命名色可转换，`var()`、半透明、未知命名色只显示实际色块并标“源码颜色”，不会改写源码里的写法。
- `linkStyle` 的“后写整体替换”规则按 Pele 实测实现；如果未来 Pele 改成合并语义，`sourceStyle` 的计算和对应渲染回归需要一起改。
- Esc 覆盖的是插件自己的 `Modal` 子类；Obsidian 若改动 `Modal.onEscapeKey` 的签名或调用时机，这一层需要重新验收（宿主已实测 1.15.0）。
- 仍未覆盖：移动端/触控、高 DPI/系统缩放下的命中、超大笔记虚拟滚动、导出。0.12.3 的拖线用 CDP `Input.dispatchMouseEvent` 发送真实鼠标按压/移动/松开，不是合成 PointerEvent。

---

## 15. 0.12.4：输入框内 Esc 不再直接关窗（2026-11-13）

> 这一节记录 0.12.4 的改动与宿主验收。上面的 §0 是当前状态；§14 保留 0.12.3 当时的 Esc 记录。

### 15.1 问题与决策

外部复核指出：0.12.3 的 `onEscapeKey` 先判断焦点是否在输入框，是则直接 `close()`；光标在属性面板文字框时按 Esc，不会按文档承诺先关浮层、再取消选择，未修改时会直接关窗。

0.12.4 把 Esc 定为四层，**输入焦点是第一层，但不是关闭快捷方式**：

| 顺序 | 条件 | 动作 |
| --- | --- | --- |
| 1 | 焦点在 `input` / `textarea` / `contenteditable` | 只 `blur()`，编辑器保持打开、选择保持 |
| 2 | 快速预设等画布浮层打开 | 只关浮层 |
| 3 | 有节点 / 连线 / 子图选中 | 只取消选择 |
| 4 | 以上都没有 | 关闭编辑器；有未保存修改时进入 `DirtyCloseGuard` |

这样输入时不会误关窗，同时后续每一次 Esc 仍按原文档层级消费，最后一次一定到达脏关闭守卫。

### 15.2 代码变更

| 文件 | 改动 |
| --- | --- |
| `src/editor/escape.ts`（新） | 纯函数 `decideEscapeStep(state)`：`EscapeStep = "blur-input" \| "close-overlay" \| "clear-selection" \| "close-editor"`；`EscapeState = { typing, overlayOpen, hasSelection }`；顺序即上表 |
| `src/editor/modal.ts` | `onEscapeKey` 先算 `decideEscapeStep({ typing: this.isTyping(), overlayOpen: this.canvas?.edgeMenuOpen ?? false, hasSelection: this.store.selection.kind !== "none" })`；`typing` 只 blur 当前 `HTMLElement`；`close-overlay` 调 `canvas.closeEdgeMenu()`；`clear-selection` 调 `store.select({ kind: "none" })`；否则 `this.close()` |
| `src/editor/canvas.ts` | 新增 `get edgeMenuOpen(): boolean { return this.edgeMenu !== null; }`，让 Esc 先判定再关，避免“关了菜单又误判没有浮层” |
| `tests/escape.test.ts`（新） | 5 例：输入焦点优先（浮层+选择同时存在也先 blur）、无其它层时也 blur、浮层先于选择、选择先于关闭、无层才关闭 |

`isTyping()` 仍按 `HTMLInputElement` / `HTMLTextAreaElement` / `isContentEditable` 判断，没有扩大范围；行内改名输入框自己 `stopPropagation()` 并在 Esc 时 `finish(false)` 的行为未改。

### 15.3 测试与构建

| 项 | 结果 |
| --- | --- |
| `npx tsc --noEmit -skipLibCheck` | 干净 |
| `npx vitest run` | **300 例 / 20 文件** 全部通过 |
| `npm run build` | `main.js` **306,623 B**，SHA256 `216F298990B95ED1CBBB5C898C96B57869B80A76CB497DC024788E31C761258C` |
| 部署 | 三个文件复制到 `E:\test\.obsidian\plugins\pele-editor\`，`plugin:reload` 后 manifest 为 **0.12.4**，宿主文件哈希与构建一致 |

改动前 `main.js` 仍是 0.12.3 的 305,928 B / `2D3429B4…5157EE`，与 0.12.3 交付记录一致，说明外部复核那次 `npm run build` 生成的内容与运行前逐字节相同，没有污染产物。

### 15.4 宿主验收（E:\test）

测试笔记：`_pele_test/0.12.3-source-style.md`；`openBlock(file, 0)` 打开 3 节点 / 2 连线流程图。

| 场景 | 结果 |
| --- | --- |
| 选中连线乙→丙，聚焦“连线文字”输入框，按第 1 次 Esc | **通过**：`.pg-modal` 1、选中 1、`document.activeElement` 为 BODY、浮层 0 —— 只退出输入焦点，不关窗、不清选择 |
| 第 2 次 Esc | **通过**：`.pg-modal` 1、选中 0 —— 只取消选择 |
| 第 3 次 Esc（干净序列） | **通过**：`.pg-modal` 0、`.modal-container` 0 —— 关闭编辑器 |
| 拖甲→丙打开快速预设（7 项）后按 Esc | **通过**：浮层 0、`.pg-modal` 1、选中 0 —— 只关浮层 |
| 脏路径：选中乙→丙，把连线文字改为“ 测试”，保持输入框焦点 | **通过**：dirty 为 true；第 1 次 Esc 仍保持选中与 dirty，第 2 次取消选择、dirty 仍 true，第 3 次弹出“有未保存的修改 / 保存 / 放弃 / 继续编辑” |
| 脏路径点“继续编辑” | **通过**：`.pg-modal` 1、dirty true、编辑器保持打开 |
| 脏路径再按 Esc → 点“放弃” | **通过**：`.pg-modal` 0、`.modal-container` 0；读回笔记不含“测试”，未写盘 |
| 宿主 Pele 契约探针 | **通过**：2 节点 / 1 边 / 2 label；`nodeHit`、`edgeHitTarget` true；内链节点 1；flowchart 与 xychart root class 正确；`pluginVersion` 0.12.4；`obsidianVersion` 为 null，`electronAppVersion` 1.15.0 |

注意：浮层关闭后的下一次 Esc 有时会被吞掉（多次复现，需再按一次才关编辑器；当时 `selected` 为 0，已不在“清除选择”层，`activeElement` 是 `BUTTON.clickable-icon.pg-icon.is-disabled`，并非输入框，`isTyping()` 为 false），重开做“输入→选择→关闭”干净序列后 3 次稳定；原因未定位，疑似浮层关闭后的焦点/按键时序。需要区分：如果浮层关闭时仍有选中项，下一次 Esc 先清除选择，属于四层设计的预期行为；只有浮层和选择都已清空而仍未关闭，才是这条异常。

### 15.5 边界与未覆盖

- 输入框内 Esc 的语义是“退出输入焦点”，不是“提交并关闭”；属性面板文字框在 `change` / `blur` 时提交，blur 后这次修改仍会进入模型并标 dirty，不会静默丢弃。
- 只处理插件自己的 `Modal` 子类；Obsidian 若改 `Modal.onEscapeKey` 的签名或调用时机，需要重新验收（宿主已验证 1.15.0 / 1.15.1 CLI）。
- 仍未覆盖：移动端/触控、高 DPI/系统缩放下的命中、超大笔记虚拟滚动、导出。
- Esc 的宿主键盘路径没有自动化回归：现有 5 例只测 `decideEscapeStep` 纯函数，不覆盖 Obsidian `Modal` 收到真实 `keydown`、焦点变化和连续按键的过程。复现浮层边角时需逐次记录 `edgeMenuOpen`、`selection.kind`、`activeElement`、事件是否 `defaultPrevented` / 重复，以及实际选出的步骤，才能判断是按键未到处理器、仍在清选择层，还是最终关闭交给了脏关闭守卫。


---

## 16. 0.12.5：精简入口、模板弹窗尺寸、甘特时间轴（2026-11-21）

> 0.12.5 不增加图表类型，只处理三个实际使用中暴露的问题：重复入口、模板弹窗不能调大小、甘特图的时间写法与语法辅助。§0 是当前状态；这一节记录改动、Pele 实测规则、测试与待验收项。

### 16.1 问题与决策

| 问题 | 决策 |
| --- | --- |
| 左侧功能区「编辑光标所在 Mermaid 图」要求先把光标放进代码块，而代码块铅笔、Live Preview 按钮、右键菜单已经能直接进入编辑 | 删除这个 ribbon；命令面板与右键入口保留，避免入口只剩鼠标一条路 |
| 「插入 Mermaid 模板」弹窗固定宽度，宽屏下内容挤在中间 | 复用结构编辑器的拖拽思路：默认 `min(1180px, 94vw)` × `min(820px, 88vh)`，右下角可拖，记住宽高比例；最小 620×420 |
| 甘特解析把 `Initial milestone : milestone, m1, 17:49, 2m` 当成 id=milestone / start=m1 / duration=17:49，序列化后 Pele 报 `Invalid date: m1`；无 id 的两段写法也被补成三段 | 按 Pele 的真实字段规则重写解析：先剥前缀标签，再按 1/2/3 段判定；保留 `axisFormat`/`excludes` 等头部 |
| `HH:mm` 时间轴需要同时写 `dateFormat HH:mm` 与 `axisFormat %H:%M`，手写容易漏 | 表单提供日期格式下拉与 axisFormat 输入；选 HH:mm 且 axisFormat 为空时自动补 `%H:%M`；增加时刻表/固定间隔生成 |
| 用户日程是「11:00 滴一轮，12:00/14:00 冰敷…」这种不连续时刻 | 「按时间生成」支持时刻表和固定间隔两种；只生成行，渲染仍由 Pele 校验 |

### 16.2 代码变更

| 模块 | 变更 |
| --- | --- |
| `src/main.ts` | 删除 `workflow` ribbon，只保留 `layout-template`；`openTemplates` 第四参传 `sizeRatio` 与 `onResize`，写回 settings 并 `saveSettings()` |
| `src/templatesModal.ts` | 新增 `TemplatesModalLayout`、`applySize()`、`installResizer()`；右下角 `.pg-resizer` 拖拽，限制 620×420 到 window-48，松手回写比例 |
| `src/settings.ts` | 新增 `templateModalWidthRatio` / `templateModalHeightRatio` |
| `src/dataModel.ts` | 新增 `GANTT_TAGS`、`GANTT_DIRECTIVES`、`isGanttDuration()`、`isTimeOnlyFormat()`；`GanttRow` 增加 `tags`，`GanttDoc` 增加 `axisFormat`/`header`；`parseGantt` 先剥标签再按段数判定；`serializeGantt` 保留头部，并按有无 id 输出 1/2/3 段；删除未使用的 `ganttAutoId` |
| `src/dataEditors.ts` | 甘特头部增加 dateFormat 下拉与 axisFormat 输入；时间模式提示；时刻表/固定间隔生成；表格列为 任务 / 标签 / id / 开始 / after / 时长 / 结束 / 分区；行内校验时间格式 |
| `src/validate.ts` | `Invalid date:` / `Invalid time:` 翻成「日期无效 / 时间无效」 |
| `styles.css` | 模板弹窗改为 flex + 可滚动内容区；甘特快速生成面板；`is-gantt` 列宽；行内告警红边 |
| `manifest.json` / `package.json` | 版本 0.12.5 |

### 16.3 甘特字段规则（按 Pele 实测）

- 任务行是「名称 : 字段, 字段…」。行首可以叠 `done` / `active` / `crit` / `milestone` / `vert`，Pele 会循环剥离，直到遇到第一个不是标签的字段。
- 剥完标签后：**3 段** = id / 开始或 `after` / 结束或时长；**2 段** = 开始或 `after` / 结束或时长（Pele 自动编号 `taskN`）；**1 段** = 时长。超过 3 段 Pele 报 too many fields，表单只做行内提示，不自动改写。
- 两段行不补 id：补 id 也合法，但会改动用户源码，而且 `after` 可能依赖自动编号，所以序列化保持两段。
- `dateFormat HH:mm` + `axisFormat %H:%M` 下 `11:00` 是合法开始；`dateFormat YYYY-MM-DD` 下写 `11:00` 会报 `Invalid date:11:00`。表单会提示改日期格式。
- 时长单位：表单校验认 `ms` / `s` / `m` / `h` / `d` / `w` / `M` / `y`（如 `30m`、`0.5h`、`2d`）；结束日期也允许直接写日期。以 Pele 实际渲染为准。
- `axisFormat`、`excludes`、`includes`、`tickInterval`、`weekday`、`todayMarker`、`inclusiveEndDates`、`topAxis` 原样保留在 `header`，序列化顺序为 title → dateFormat → axisFormat → header → section/rows → trailing。

### 16.4 测试与构建

| 项 | 结果 |
| --- | --- |
| `npx tsc --noEmit -skipLibCheck` | 干净 |
| `npx vitest run` | **304 例 / 20 文件** 全部通过；`dataEditors` 从 11 增至 15 |
| `npm run build` | `main.js` **319,255 B**，SHA256 `E65F411C14419618CC4A10D977609D9709F7B398E7B5D225AFC2D7A78A021B80` |
| `styles.css` | **37,086 B**，SHA256 `1B81B90A4C8D60AD99F1AA5FC986E23DC450D089B57349B3F5817FD7774EAD12` |
| 部署 | 三个文件复制到 `E:\test\.obsidian\plugins\pele-editor\`，源与目标逐字节一致；未改 `data.json`；旧插件备份在 `_backup/test-vault-0.12.4` |

新增/修改的甘特单测覆盖：milestone 标签 + id 三段、无 id 的 `HH:mm` 两段、单段时长、`axisFormat`/`excludes`/`todayMarker` 保留；原有解析、往返和自动编号用例仍通过。另外用 jsdom + npm Pele 复跑了「一天用药与冰敷」8 行（4 次滴药 + 4 次冰敷、`dateFormat HH:mm` + `axisFormat %H:%M`），解析→序列化后 `render` 成功（SVG 4281 B）；这只证明语法与渲染路径，不替代宿主 UI。

### 16.5 宿主验收（`E:\test`）— 待跑

本次会话的 Obsidian CLI 被 Windows 沙箱挡住本地 socket（Obsidian 已在运行，但 CLI 始终返回 unable to find Obsidian；直接 spawn 也 EACCES），因此没有在宿主内点 UI。产物已部署，需要人工 reload 后复验：

```bash
obsidian vault=test plugin:reload id=pele-editor
```

| 场景 | 预期 | 结果 |
| --- | --- | --- |
| 左侧功能区 | 只剩「插入 Mermaid 模板」一个 Pele 入口 | 待跑 |
| 模板弹窗 | 宽屏默认约 1180×820；右下角可拖；缩到最小约 620×420 后不再缩；重开保持上次比例 | 待跑 |
| 甘特 `HH:mm` | 任务 `滴一轮 :11:00, 30m` 配合 `dateFormat HH:mm` + `axisFormat %H:%M` 正常渲染，轴显示 11:00 起 | 待跑 |
| 官方 milestone 行 | `Initial milestone : milestone, m1, 17:49, 2m` 不再报 `Invalid date: m1`，标签与时长保留 | 待跑 |
| 无 id 两段行 | 打开后不改动直接保存，源码仍是两段，不被补成 `id, start, 1d` | 待跑 |
| 按时刻生成 | 时刻表 `11:00, 14:00, 17:00, 20:00` + 每条 10 分钟，生成的行保存后能渲染；`section` 正确 | 待跑 |
| 回归 | 既有 flowchart / mindmap / 源码面板入口与保存不受影响 | 待跑 |

### 16.6 边界

- 「按时间生成」只做前端拼行：固定间隔、时刻表、每条时长三种输入；不推断跨天、不处理时区，也不替代 Pele 的渲染校验。
- 不自动迁移旧甘特源码：已有 `dateFormat` 与开始时间必须匹配；时间轴要用户显式选 `HH:mm` 并确认 `axisFormat`。
- 表单的标签列是单选。源码里一行可以叠多个标签，解析会全部保留；但一旦在表单里改这一行的标签，只会保留选中的那个。需要多标签时请走源码。
- 头部指令按遇到顺序输出在 dateFormat/axisFormat 之后；第一行任务之前与之后的 `%%` 注释仍可能在 header/trailing 之间换位置，语义不变但位置可能变。
- 0.12.5 当时不包含外观层；0.12.8 已补 CSS 变量皮肤与导出倍率/背景（详见 §19），仍不做甘特分组色与笔记内右键改样式。

---

## 17. 0.12.6：甘特日期格式下拉与坐标轴同步（2026-11-21）

> 0.12.6 只修甘特表单的两个反馈：选 `HH:mm` 后坐标轴格式输入框看不到自动补的 `%H:%M`；日期格式下拉只有值、没有一句人话说明。§0 是当前状态。

### 17.1 问题与判断

| 反馈 | 原因 | 处理 |
| --- | --- | --- |
| 选 `HH:mm` 后 `axisFormat` 没有自动出现 `%H:%M`，但坐标轴格式里又能看到底层值 | `dateFormatField` 的 input 事件已经改了模型，坐标轴格式却由 `headField` 在 `buildBody` 时一次性创建，模型变了 DOM 不刷新 | 坐标轴格式单独建字段并保存 input 引用；`applyGanttDateFormat()` 同步 `value` 与 placeholder |
| 日期格式下拉的选项记不住，希望右侧有浅色说明 | 原实现用原生 `<datalist>`，option 只有 `value`，Electron/Chromium 不渲染右侧说明 | 改成“输入框 + 自定义建议菜单”，每项左侧等宽值、右侧 `--text-faint` 说明；仍可手填 |
| 时间制下提示和表格占位符不跟着变 | `ganttHint` 与 `renderTable` 只在 `buildBody` 时按当时的 dateFormat 生成 | 保存 hint 引用；应用日期格式时更新 hint 文案并 `renderTable()` |

### 17.2 代码变更

| 模块 | 变更 |
| --- | --- |
| `src/ganttFormats.ts`（新增） | `GanttDateFormatOption { value, description }`；`GANTT_DATE_FORMAT_OPTIONS` 五项：`YYYY-MM-DD` 年-月-日、`YYYY-MM-DD HH:mm` 年-月-日 时:分、`HH:mm` 时:分（一天内排程）、`YYYY` 只写年份、`X` Unix 时间戳（秒）；`autoAxisFormat(dateFormat, axisFormat)` 只在时间制且 axis 为空或不含 `%H` 时返回 `%H:%M` |
| `src/dataEditors.ts` | `DataEditorModal` 新增 `axisFormatInput`、`ganttHintEl`、`closeFormatMenu`；`buildBody` 先关闭旧菜单并清引用；甘特头部改为 `dateFormatField()` + `axisFormatField()`；日期格式改成组合框（input + ▾ + 菜单），支持键盘 Escape / ArrowDown、失焦 120 ms 关闭、外部 pointerdown 关闭；`applyGanttDateFormat()` 同步模型、坐标轴 input、提示和表格；`ganttHintText()` 按时间制/日期制返回不同提示 |
| `styles.css` | 新增 `.pg-gantt-format`（relative，min-width 260）、`.pg-gantt-format-menu`（绝对定位、z-index 60、阴影）、`.pg-gantt-format-option`（两端对齐、hover/选中背景）、`.pg-gantt-format-value`（等宽）、`.pg-gantt-format-desc`（faint、右对齐） |
| `manifest.json` / `package.json` | 版本 0.12.6 |

### 17.3 测试与构建

| 项 | 结果 |
| --- | --- |
| `npx tsc --noEmit -skipLibCheck` | 干净 |
| `npx vitest run` | **308 例 / 21 文件** 全部通过；新增 `tests/ganttFormats.test.ts` 4 例 |
| `npm run build` | `main.js` **323,842 B**，SHA256 `6ECFBE35E3828093D1552B5354E6B722BA41E2970DAD96FA591B967718466E58` |
| `styles.css` | **38,559 B**，SHA256 `7542E462868BD0CC5C934082F84AAF047E3DF2C358C1AA5952C12BE0F28F6D44` |
| 部署 | `main.js` / `manifest.json` / `styles.css` 复制到 `E:\test\.obsidian\plugins\pele-editor\`，源与目标逐字节一致；旧 0.12.5 备份在 `_backup/test-vault-0.12.5` |

`tests/ganttFormats.test.ts` 覆盖：`HH:mm` + 空 axis 得 `%H:%M`；`HH:mm` + 已有 `%H:%M` / `%H时` 不覆盖；日期制 `YYYY-MM-DD` / `YYYY-MM-DD HH:mm` 不补；`YYYY` + `%Y` 原样；五个选项的值非空、说明非空、值不重复且含 `HH:mm`。

### 17.4 宿主验收（`E:\test`）— 已跑（2026-11-21）

之前 CLI 连不上管理员权限运行的 Obsidian；本轮用提升权限的持久 watcher（`Start-Process powershell -Verb RunAs` → `_probe/watch.ps1` → `_probe/run.ps1`）打通 `Obsidian.com vault=test`，插件 reload 与 DOM 点击均可用。截图在 `D:/AIH/OAI/_probe/`。

| 场景 | 预期 | 结果 |
| --- | --- | --- |
| 日期格式下拉 | 点输入框或 ▾ 展开；每项左侧等宽值、右侧浅灰说明；点一项后输入框更新且菜单关闭 | **通过**（`gantt-menu3.png`：五项值与说明均显示） |
| 选 `HH:mm` | 坐标轴格式输入框立即出现 `%H:%M`；提示变成“时间模式…会自动用 %H:%M”；表格占位符变成 `11:00` / `30m` | **通过**（先选 `YYYY-MM-DD` 清空轴，再选 `HH:mm` 得到 `%H:%M`） |
| 手填日期格式 | 输入 `YYYY-MM-DD` 时坐标轴格式不被自动改；输入 `HH:mm` 时同样补 `%H:%M` | 逻辑已有单测；宿主未逐键手输 |
| 键盘 | 打开菜单后 Escape 只关菜单、不关编辑器；ArrowDown 可打开 | 未跑 |
| 用户 8 行样例 | 滴药 11:00/11:30/15:00/19:00、冰敷 12:00/14:00/17:00/20:00 正常渲染，轴从 11:00 到 20:00 | **通过**（表单 14 行、预览正常；`gantt-form.png`） |

### 17.5 边界与下一步

- 下拉菜单是轻量组合框，不是完整 ARIA listbox：支持 Escape / ArrowDown / 失焦关闭，暂不支持上下键在选项间移动、Enter 选中；输入框本身始终可手填。
- `autoAxisFormat()` 只处理“时间制 + axis 为空或不含 `%H`”；用户已经写了 `%H:%M:%S` 等含 `%H` 的格式时保持原样，不强行改成 `%H:%M`。
- **分组色不在 0.12.6**：Pele 1.13 的甘特渲染器给所有任务条统一用 `var(--_c)`，`section` 只影响背景条（`.pele-section-0/1`）和分区文字，源码层没有按 section 给任务条上色的语法，也没有 `classDef`/`class` 入口。能做的只有渲染后给 `.pele-task` 注入颜色，这属于外观层且会造成“编辑器里彩色、笔记里单色”的不一致，所以先不做。
- 下一版 **0.12.8** 再评估外观层：CSS 变量皮肤、节点/连线色序列、自定义配色预设、导出倍率/背景；仍不做笔记内右键改样式。

---

## 18. 0.12.7 · 带 frontmatter / config 的甘特与饼图（2026-11-21）

### 18.1 问题

Pele 支持在 Mermaid 代码块开头写 frontmatter / `config`，例如：

```mermaid
---
config:
  themeCSS: |
    #item36 { fill: #888; }
  gantt:
    useWidth: 400
    topAxis: true
    numberSectionStyles: 2
---
gantt
  title Timeline - Gantt Sampler
  ...
```

0.12.6 的 `detectKind(source)` 只看第一个非空且非 `%%` 的行；首行是 `---` 时返回 `null`，能力判定落到 `none/source`，表单根本不打开。`parseGantt` / `parsePie` 又把首行当作图表关键字，即使绕过入口也无法把 frontmatter 放回原位。

### 18.2 实现

- `src/dataModel.ts` 新增 `leadingEnd(lines)`：跳过开头空行与 `%%`；首行是 `---` 时向后找闭合 `---`（找不到就不当 frontmatter），闭合后继续跳过空行/注释，返回真正的图表关键字下标。
- 新增 `hasFrontmatter(source)`，供表单判断是否显示提示。
- `detectKind` 改用 `lines[leadingEnd(lines)]`，带 frontmatter 的 `gantt` / `pie` 能被识别。
- `parseGantt` / `parsePie` 删除原来逐行收集 leading 的循环，改为 `doc.leading = lines.slice(0, leadingEnd(lines))`；序列化本来就把 `leading` 放回关键字之前，所以 frontmatter、`config`、`themeCSS` 逐字节保留。
- `src/dataEditors.ts` 在甘特表单顶部加提示：“头部 frontmatter / config 原样保留；表单只编辑 gantt 任务行。”

### 18.3 测试与构建

| 项 | 结果 |
| --- | --- |
| `npx tsc --noEmit -skipLibCheck` | 干净 |
| `npx vitest run` | **310 例 / 21 文件** 全部通过；`dataEditors` 15 → 17 |
| `npm run build` | `main.js` **324,307 B**，SHA256 `0A0D42B5FE96DDBCCEF9A8F6D6ED5B25EBC1CA38B83198E5724F70C542F84ACF` |
| `styles.css` | **38,559 B**，SHA256 `7542E462868BD0CC5C934082F84AAF047E3DF2C358C1AA5952C12BE0F28F6D44`（本轮未改） |
| 部署 | 三个文件复制到 `E:\test\.obsidian\plugins\pele-editor\`，源与目标哈希一致；`plugin:reload id=pele-editor` 成功，manifest 0.12.7 |

新增 `dataEditors` 两例：

1. 8 行 frontmatter 的 Gantt Sampler：`hasFrontmatter` 为 true、`detectKind` 为 `gantt`、`leading` 等于 frontmatter 原文、任务 id 依次为 `item71`、`item36`、`item0`、空（第四条没有 id）、milestone 行的标签/开始/时长正确、序列化以 frontmatter + `gantt` 开头、`themeCSS` 与 `numberSectionStyles` 保留、4 行往返一致。
2. frontmatter + pie：`detectKind` 为 `pie`、行值正确、序列化 frontmatter 原样。

### 18.4 宿主验收（`E:\test`）

测试笔记 `E:\test\_probe-gantt.md` 第二块（1-based 行 24–50）就是带 frontmatter 的 Gantt Sampler。

| 场景 | 预期 | 结果 |
| --- | --- | --- |
| 打开表单 | 光标放在块内执行 `pele-editor:edit-mermaid-structure`，应打开甘特表单而不是源码面板 | **通过**（`frontmatter-form.png`） |
| 头部提示 | 表单顶部显示“头部 frontmatter / config 原样保留” | **通过** |
| 任务表 | 标题 `Timeline - Gantt Sampler`、日期格式 `YYYY`、坐标轴 `%y`，行显示 `item71/item36/item94` 等 | **通过** |
| 保存 | 只改标题为 `Timeline - Gantt Sampler X`，frontmatter 8 行逐字节保留、关键字仍在头部之后、任务行与 `tickInterval` 不丢 | **通过**（写回后读文件核对） |

写回后源码里的任务行会按序列化规范化（例如 `71 :item71, 1900, 1930`），这是既有行为，不是本次回归。

### 18.5 边界与下一步

- 表单只编辑 gantt 任务行与几个顶层字段；frontmatter 里的 `themeCSS`、`gantt` 设置目前只保证原样保留，不能在表单里可视化编辑。
- 带 frontmatter 的 pie 同样支持；其它数据表单类型若将来需要，可复用 `leadingEnd`。
- **甘特分组色仍不做**：Pele 1.13 的任务条统一用 `var(--_c)`，`section` 只影响背景条和分区文字；源码层没有按 section 改任务条颜色的语法，也没有 `classDef`/`class` 入口。任务 `<g>` 有 `class="pele-task ..."` 与 `data-id`，但没有 `data-section`，也没有 HTML `id`（宿主 DOM 实测 `id=null`，`document.querySelectorAll("#item36")` 为 0）；官方 CSS 只单列了 `--pele-critical`（crit）与通用 `--pele-accent`。按 section 上色只能渲染后注入 SVG，会造成“编辑器彩色、笔记单色”的不一致，留到外观层统一评估。
- 菱形是 `milestone` 标签的官方语义：Pele 在任务开始时间画一个菱形，不想要就去掉该标签。
- 外观独立层（CSS 变量皮肤、色序列、自定义配色、导出倍率/背景）顺延到 **0.12.8**；仍不做笔记内右键改样式。

---

## 19. 0.12.8 · 外观独立层：CSS 变量皮肤与导出背景（2026-11-21）

### 19.1 范围

这一版把“外观”和“源码”分开：

- **皮肤只改 CSS 变量**，不往 Mermaid 源码里写任何样式；源码仍是笔记的唯一持久数据。
- 5 套皮肤：`obsidian`（默认，不覆盖）、`paper`、`ink`、`slate`、`warm`；每套有 light/dark 两组 token。
- 应用范围两档：`app`（整个 Obsidian 窗口，body 级）与 `editor`（只影响插件弹窗）。
- 导出增加倍率与背景：PNG / SVG / 复制 PNG 支持 1/2/3/4× 与“跟随外观 / 白底 / 透明”；PDF 仍固定 2×，透明映射白底。
- **不做**：甘特按 section 分组色、字体替换、按选择顺序的节点色序列、笔记内右键直接改样式。色序列会写源码 `style`，留到 0.13.0 单独评审。

### 19.2 实现

| 文件 | 变更 |
| --- | --- |
| `src/appearance.ts`（新） | `SkinId` / `AppearanceScope` / `AppearanceSettings`；`SKIN_IDS`、`DEFAULT_APPEARANCE`；`skinCss()` 生成 5 套 × light/dark 的变量规则；`applyAppearance()`、`decorateEditorSkin()`、`disposeAppearance()`、`skinIdOf/isSkinId/isAppearanceScope/skinClass` |
| `src/settings.ts` | `appearance`、`exportScale`、`exportBackground` 默认值与设置页“外观 / 导出”区；改动即应用 + 保存 |
| `src/snapshot.ts` | `Snapshot.background`；补的背景 rect 加 `data-pele-export-bg="1"`；`withoutSnapshotBackground()` / `withSnapshotBackground()`；序列化保留 XML 声明 |
| `src/export.ts` | `ExportBackground` / `ExportOptions` / `ExportDefaults`；`snapshotFor()`；`drawToCanvas(snapshot, scale, background)`；`exportSvg/exportPng/copyPng/exportPdf` 接收选项；菜单按当前默认值生成 |
| `src/main.ts` | onload 合并旧 data、规范化外观/导出设置并 `applyAppearance`；onunload 清理；把导出默认值传给 FlowEditorModal |
| `src/editor/modal.ts` 等 | 五类编辑器 onOpen 调 `decorateEditorSkin(modalEl)`，editor 范围才能命中弹窗；FlowEditorModal 透传导出默认值 |

皮肤规则用零特异性选择器，避免和 Obsidian 主题、Pele 主题 CSS 抢优先级：

```css
:where(body.theme-light.pele-skin-paper) :where(svg.pele) { --pele-surface:#f2ede2; ... }
:where(body.theme-light) :where(.pele-skin-paper) :where(svg.pele) { ... }
```

`obsidian` 皮肤不挂类、不写变量，所以默认完全跟随宿主。皮肤只覆盖颜色、边框、圆角和 `--pele-series-1..8`；**不覆盖 `--pele-font`**，因为 Pele 先测量文字再排版，运行后换字体会裁字。

### 19.3 宿主前置验收（Obsidian 1.15.1，E:\test）

在实施皮肤前先验证变量穿透与级联，结论如下：

1. **body 级变量不穿透**。Obsidian 主题给每个 `.mermaid` 容器自己声明 `--pele-*`（映射到 `--mermaid-*`），所以只在 `document.body` 上设变量，SVG 计算值仍是主题默认。必须让规则命中 `svg.pele` 本身。
2. **零特异性 svg 规则有效**。用 `:where(...) svg.pele` 注入 `--pele-surface:#00ff00` 后，默认节点 fill 变绿、边 stroke 变蓝、label fill 变品红、pie 首片取 `--pele-series-1`；源码 `style` / `classDef` / `linkStyle` 仍保持红/黄/品红，证明显式源码样式优先。
3. **不能承诺固定级联顺序**。块内 frontmatter `config.themeCSS` 在当前宿主和直接 `window.pele.render()` 路径都没有生效：渲染结果没有内嵌 `<style>`，计算值仍是默认。因此文档只写“皮肤零特异性、源码显式样式优先”，不把 themeCSS 当成已验证的优先级层。
4. **app 范围是应用级**。皮肤类挂 `body`，会影响整个 Obsidian 窗口里所有 Pele SVG；`editor` 范围只给插件弹窗加类，笔记正文不变。设置文案按这个真实影响命名。
5. **默认 `obsidian` 无变化**。不挂类、不写变量，宿主计算值仍是 `--pele-surface:#f3efe7`、节点 fill `rgb(243,239,231)`、stroke `rgb(218,218,218)`、边/文字 `rgb(34,34,34)`。
6. 宿主 SVG 实际引用的 token：`accent,bg,border,fg,font,font-mono,line,muted,radius,series-1,series-2,series-3,surface,surface-alt,title-weight`；甘特另有 `--pele-critical`。皮肤只写这些，不宣传未使用的 token。

### 19.4 测试与构建

| 项 | 结果 |
| --- | --- |
| `npx tsc --noEmit -skipLibCheck` | 干净 |
| `npx vitest run` | **314 例 / 22 文件** 全部通过（0.12.8 当时口径；0.12.9 已增至 316/23）；新增 `tests/appearance.test.ts` 4 例 |
| `npm run build` | `main.js` **338,866 B**，SHA256 `99FA605339C341B8CE3658D42F6A67F18073C13C515369820F524DD264C10E5F` |
| `styles.css` | **38,559 B**，SHA256 `7542E462868BD0CC5C934082F84AAF047E3DF2C358C1AA5952C12BE0F28F6D44`（本轮未改） |
| 部署 | 三个文件复制到 `E:\test\.obsidian\plugins\pele-editor\`，源与目标哈希一致；`plugin:reload id=pele-editor` 成功，manifest 0.12.8 |

`appearance.test.ts` 覆盖：零特异性规则、只含已验证 token（不含 `--pele-font`）、app/editor 范围与清理、未知 id/scope 规范化、透明背景只删标记 rect、白底重加 rect、两者都保留 XML 声明。

### 19.5 宿主验收（0.12.8）

| 场景 | 结果 |
| --- | --- |
| 默认 `obsidian/app` | body 无皮肤类；surface `#f3efe7`、node fill `rgb(243,239,231)`、stroke `rgb(218,218,218)`、edge/label `rgb(34,34,34)` |
| `paper/app` | body 含 `pele-skin-paper`；surface `#f2ede2`、node fill `rgb(242,237,226)`、stroke `rgb(214,205,188)`、edge `rgb(91,86,77)`、label `rgb(43,42,38)`；pie 前三片 `rgb(47,111,143)/rgb(63,138,110)/rgb(183,121,31)` |
| 源码样式 | 同一笔记里 A `fill #ff0000 / stroke #00ff00`、B classDef `fill #ffff00 / stroke #ff00ff`、`linkStyle` 边 `#ff00ff` 均未被皮肤覆盖 |
| `paper/editor` | body 无皮肤类、笔记 surface 仍 `#f3efe7`；打开插件弹窗后 modal class 含 `pele-skin-paper`，弹窗内 surface `#f2ede2` |
| dark | 临时切 `theme-dark` 后 paper modal surface `#2a2824`、fill `rgb(42,40,36)`，恢复 light 正常 |
| PNG 3× 皮肤 | `300×768`、RGB、角落 `rgb(251,247,239)`（paper `--pele-bg`），文件名 `_probe-appearance.png` |
| PNG 3× 透明 | `300×768`、RGBA、角落 alpha 0，文件名 `_probe-appearance-1.png` |
| PNG 4× 白底 | `400×1024`、RGB、角落 `rgb(255,255,255)`，文件名 `_probe-appearance-2.png` |
| SVG 皮肤 | 自包含，含 `data-pele-export-bg` 背景 rect，fill `#fbf7ef` |
| SVG 透明 | 无 `data-pele-export-bg`；重建后保留 `<?xml ...?>` 声明 |
| SVG 白底 | 背景 rect fill `#ffffff` |
| 复制 PNG | 剪贴板图片 `400×1024`（与当前 4× 白底一致） |
| PDF 2× | `%PDF-1.4`，MediaBox `[0 0 150 384]`，透明按白底处理 |

导出产物在 `E:\test\可视化\` 下，命名按 `_probe-appearance[-n].{png,svg,pdf}` 递增；这些是验收临时文件，不是插件数据。

### 19.6 边界与下一步

- `app` 范围是 **body 级**，会影响整个窗口所有 Pele 图；设置页已按“整个 Obsidian 窗口（笔记 + 编辑器）”命名。分屏、多窗格、多个笔记视图的实际表现仍待人工验收。
- 皮肤不改 `.md`；只有导出时通过 `captureSvg` 把 computed style 烘进 SVG/PNG/PDF。换机器或换主题后，笔记仍回到宿主主题；要在笔记里跨机器固定外观，必须写源码 `style` / `classDef` / `themeCSS`，那不属于“零源码改动”的皮肤层。
- 透明背景同时处理三处：快照里的背景 rect、Canvas 的 `alpha`、PDF 的白色兜底；只开 Canvas alpha 不够。
- 设置页的下拉点击、复制 PNG 的权限提示、分屏/多窗口、真实触控仍未自动化；宿主键盘路径也没有自动化。
- 甘特仍只有 `--pele-critical` / 通用 `--pele-accent`，**不做** section 分组色；节点色序列与自定义配色预设顺延到 **0.13.0**，且因为会写源码 `style`，需单独评审，不能包装成纯外观设置。

---

## 20. 0.12.9 · 两个 P2 修复：PDF 固定 2× 与外观状态清理（2026-11-21）

### 20.1 背景

0.12.8 复核（m06273）接受外观独立层与导出背景，但指出两个 P2：

1. `exportPdf` 仍读 `options.scale`；菜单没传倍率所以宿主表现为 2×，但函数本身允许外部调用改成别的倍率。
2. 外观状态清理不完整：切回 `obsidian` 只移除 class，不删已注入的 `#pele-editor-skin-styles`；`disposeAppearance()` 只清 body，不清已打开编辑器弹窗上的皮肤 class。

这一版只修这两项，并补回归测试；节点色序列仍留给 0.13.0。

### 20.2 PDF 固定 2×

| 位置 | 变更 |
| --- | --- |
| `src/export.ts` | 新增 `PDF_SCALE = 2` 与 `PdfExportOptions`（只含 `background`）；`exportPdf(ctx, options: PdfExportOptions = {})` 内固定 `const scale = PDF_SCALE`，不再读 `options.scale` |
| 菜单 | 仍调用 `exportPdf(ctx, { background: defaults.background })`，菜单项、默认 2× 与透明转白底行为都不变 |
| 类型 | `ExportOptions` 只用于 PNG / 复制 PNG；PDF 的调用方不能再通过类型传入倍率 |

回归测试 `tests/exportPdf.test.ts`（jsdom）故意用 `scale: 4` 的旧形状调用，断言：

- `PDF_SCALE === 2`；
- 输出含 `%PDF-1.4`、`/Width 200 /Height 100`、`/MediaBox [0 0 150 75]`，即 100×50 的 SVG 按 **2×** 生成 200×100 的图像；
- 旧 `scale: 4` 被忽略。

测试用挂在 body 的 100×50 SVG，并 override `getBoundingClientRect`。第一版直接依赖 `viewBox.baseVal` 在 jsdom 下不可用，`captureFromSource` 落到 1200×1200 容器，PDF 变成 1600×1200；修复夹具后才通过。

### 20.3 外观状态统一清理

`src/appearance.ts` 新增：

```ts
const EDITOR_CONTAINERS = ".pg-modal, .pg-tpl-modal, .pg-data-modal";
function clearAppearanceArtifacts(doc: Document): void { /* body 类 + 弹窗类 + style 节点 */ }
```

- `applyAppearance()` 在 `current.skin === "obsidian"` 时调用 `clearAppearanceArtifacts()`，不再只清 body；非默认皮肤仍 `ensureStyle()` + 按 scope 加类，再给已打开弹窗 `decorateEditorSkin()`。
- `disposeAppearance()` 改为只调 `clearAppearanceArtifacts()` 并重置 `current`；插件 unload 与切回默认皮肤走同一套清理。
- 清理范围：`document.body`、三类编辑器容器、`#pele-editor-skin-styles`。

`tests/appearance.test.ts` 增到 5 例：切回 `obsidian` 后断言 body 类、modal 类、style 节点都消失；新增 dispose 用例一次性清三处。

### 20.4 测试与构建

| 项 | 结果 |
| --- | --- |
| `npx tsc --noEmit -skipLibCheck` | 干净 |
| `npx vitest run` | **316 例 / 23 文件** 全部通过（appearance 5、exportPdf 1） |
| `npm run build` | `main.js` **339,099 B**，SHA256 `31969E83611B19CF7A1BAFE266332E2F9E5DFFCA135A2FC9A76C18C761D982D0` |
| `styles.css` | **38,559 B**，SHA256 `7542E462868BD0CC5C934082F84AAF047E3DF2C358C1AA5952C12BE0F28F6D44`（本轮未改） |
| `manifest.json` | **393 B**，SHA256 `89ED6F3931238D2E417E40C994686FB96EF2AEE4877D0810E0954B981361A543`；manifest / package 均为 0.12.9 |

新增 `tests/stubs/obsidian.ts`（`Notice` / `Menu` / `normalizePath` 空实现），并在 `vitest.config.ts` 把 `obsidian` alias 到它，因为 npm `obsidian` 包只有类型、没有运行时入口。

### 20.5 部署与宿主清理验收

- 旧插件先备份到 `D:\AIH\OAI\pele-editor\_backup\test-vault-0.12.8`；`main.js` / `manifest.json` / `styles.css` 复制到 `E:\test\.obsidian\plugins\pele-editor\`，源与目标哈希一致。
- `plugin:reload id=pele-editor` 后 `plugin id=pele-editor` 返回 version **0.12.9**、enabled true。
- 在宿主 eval 注入 `div.pg-modal.pele-skin-paper#probe-modal`、`body.pele-skin-paper`、`style#pele-editor-skin-styles`，当时返回 `{modal:true,style:true,body:true}`；再次 `plugin:reload` 后返回 `{modal:false,style:false,body:false}`，确认 unload 清理生效。
- **未点验**：设置页切皮肤时的即时清理（由 appearance 单测覆盖）；宿主内重新导出 PDF（由 exportPdf 单测覆盖固定 2×）。

### 20.6 边界与下一步

- 0.12.9 是补丁版，不新增图表类型、不改皮肤色值、不改导出菜单结构。
- 五套皮肤的宿主证据仍以 paper 为主：ink / slate / warm 目前只有纯逻辑测试。复核建议的“5 套 × light/dark × flowchart/pie/gantt/mindmap”截图验收仍未做；`ink` 浅色系列里的 `#bbb` 在 `#f4f4f4` 上对比度偏低，需要一次实际图表可读性评审后再决定是否调灰阶或加少量高辨识度色相。
- 节点色序列、自定义配色预设已由 **§21 的 0.13.0** 承接：显式源码编辑动作，只在用户主动执行时写 `style`，清除时恢复原样式，应用/清除/撤销各一步，删除/重排后仍对应节点；预设存设置，应用时才产生源码变化。**仍未做**：`partial`/`unknown` 图的额外拦截（目前沿用顶部“部分支持”提示，不阻止应用外观）、Pie 颜色、非 flowchart 图表外观。



---

## 21. 0.13.0 · 图表外观：受管理样式块、flowchart 填充与色序列（2026-11-21）

### 21.1 范围与两条路径

这一版只做 **flowchart 节点填充**，且只在用户主动点“应用”时改 Mermaid 源码；CSS 皮肤层保持 0.12.8/0.12.9 的行为不变。

| 路径 | 数据放哪 | 适合 | 边界 |
| --- | --- | --- | --- |
| CSS 变量皮肤 | 不写源码，变量挂在 body / 弹窗 | 临时换环境、整窗统一观感 | 换机器/换主题回到宿主外观；导出才烘进快照 |
| 图表外观（本版） | 源码里的受管理注释块 + `style` 行 | 随笔记保存、精确到节点 | 只覆盖 flowchart 节点 fill；用户手写 `style`/`classDef` 仍优先 |

**不做**：甘特 section 分组色、笔记内右键直接改样式、Pie 着色、非 flowchart 图表外观。Pie 的 `path.pele-slice[data-id]` 已探针确认存在，但 Pele 源码层没有可靠的按扇区着色写法，不能硬写成“已支持”。

### 21.2 受管理样式块

写回格式（紧跟 flowchart 头，位于节点/连线之前）：

```mermaid
flowchart TB
%% pele-editor appearance begin
%% pele-editor appearance v1 {"version":1,"entries":{"A":{"fill":"#e7f5ff"}}}
style A fill:#e7f5ff
%% pele-editor appearance end
    A[甲] --> B[乙]
```

- 元数据是单行 JSON，`%` 转义为 `\u0025`；样式行必须与元数据期望完全一致（排序后逐行比较）。
- 块由 `parseAppearance()` 在解析 flowchart 前剥离；`composeAppearance()` 在序列化后插回，并按插入文本长度平移 source map 锚点。
- 闭合块即使格式错误也会被剥离，保证“重置”能清掉坏块；缺结束标记时**不剥离、不改源码**，只锁定保存。
- 手改 `style` 行会触发 `appearanceIssue`：顶部红条 + 面板 issue + 保存按钮 disabled，出口只有“重置外观”和“改用源码编辑”。
- 冲突时“改用源码编辑”交给源码面板的是**原始源码**（含用户手改的 `style` 行），不是按元数据重建后的源码；面板里可直接修或删坏块。
- 删除节点会 `pruneAppearance()`；撤销/重做保存外观状态；清空条目时 series 的 `ids` 同步过滤。

### 21.3 色序列与预设

| 项 | 实现 |
| --- | --- |
| 颜色空间 | OKLCH，L/C 线性插值，hue 走 shorter path；超 sRGB 时保持 L/h、二分把 C 降到色域内（24 次） |
| 离散色 | `seriesColors(first,last,count)` 含首尾；`count=1` 返回首色；无效输入返回空数组 |
| 反转 | `reverseSeries()` 有效时交换；任一端无效原样返回，不生成“看起来合法”的颜色 |
| 内置预设 | Outrun / Sunset / Flame / Iceberg |
| 分配顺序 | 按当前多选顺序（`editor/store.ts` 的 `applySeries(ids,...)`），不是按节点 id 排序 |
| 覆盖行为 | 写入受管理块，不碰用户原有 `style` 行；面板会列出被源码 `style`/`classDef` 覆盖的节点 |
| 自定义预设 | 存插件设置 `colorPresets` / `seriesPresets`，不写笔记；应用时才产生源码变化 |

固定 8 个填充快色在 `src/editor/inspector.ts`，用户可用原生取色器选任意颜色。`src/settings.ts` 增加颜色/色序列预设；`src/main.ts` 加载时用 `normalizeHex` 过滤非法值。

### 21.4 测试与构建

| 项 | 结果 |
| --- | --- |
| `npx tsc --noEmit -skipLibCheck` | 干净 |
| `npx vitest run` | **331 例 / 25 文件** 全部通过（新增 `colorSeries` 5、`flowAppearance` 10） |
| `npm run build` | `main.js` **371,569 B**，SHA256 `D8EB7595E040CD31C7ABE27C68A73C290F802A167D321314928AD17CE3FF8D50` |
| `styles.css` | **40,875 B**，SHA256 `C3CEA5ADE3C1E0739DC8A8D6742A50CFC183E729AFB2ACCB036BC52C39A9B64F` |
| `manifest.json` | 393 B，SHA256 `A55C4FDB75BA1B5E5FB0AABD11F1A977864BEF027C80EB1C928B479D2A0E7B71`；manifest/package 均为 0.13.0 |

### 21.5 宿主验收（Obsidian 1.15.1，E:\test）

测试笔记：`E:\test\_probe-appearance.md`；截图在 `D:\AIH\OAI\_probe\appearance-*.png`。

| 场景 | 结果 |
| --- | --- |
| 单节点 A 应用 `#e7f5ff` → 保存 | 文件写入 begin/meta/style/end 块；重开编辑器恢复 managed 状态 |
| A+B 多选应用 Outrun | meta series 记录 `first/last/ids`；`style A #1d90d7`、`style B #c421bf`；画布蓝/洋红，文字自动对比色 |
| 第二块 X 有显式 `style X fill:#ff0000,stroke:#00ff00` | 范围“全部节点”应用浅蓝后 X 仍红、Y 变浅蓝，显式源码样式优先 |
| 手改第一块 `style A` 为红色 | 重开显示红条“受管理外观块被手动修改…保存已锁定”，右侧同 issue + “重置外观 / 改用源码编辑”，保存 disabled；画布仍按 meta 显示 |
| 冲突时点“改用源码编辑” | 源码面板拿到原始文本，包含手改的 `style A fill:#ff0000`，不是按 meta 重建的蓝色 |
| 冲突时点“重置外观”再保存 | 画布回默认，保存后文件中的受管理块被清除，节点行保留 |
| 保存色序列预设 | `data.json` 出现 `seriesPresets[{id,name,first,last}]`；面板立即出现同名 chip，带删除按钮 |
| 插件版本 | `plugin id=pele-editor` 返回 0.13.0，enabled true |

**未点验**：Pie 着色（当前无实现）、非 flowchart 图表外观（当前无实现）、设置页里的预设删除/添加（宿主只点了画布面板保存预设）、深色/ink/slate/warm 下的外观可读性、分屏/多窗格、真实触控。测试库的临时预设已从 `data.json` 移除，外观恢复 `obsidian/app`、导出 `3×/skin`。

### 21.6 边界与下一步

- 受管理块是普通 Mermaid 注释，Pele 会忽略；但其他 Mermaid 工具可能原样显示这些行，不会理解其语义。
- 用户若删掉 begin/end 或改 meta，保存会被锁；这是有意的，避免静默覆盖用户修改。
- 源码 `style`/`classDef` 优先于受管理填充，编辑器只提示不强行改写。
- `partial`（有 `unknown` 行）的流程图目前**不阻止**应用外观；顶部仍有“部分支持”提示，但外观块本身只写节点 `style`，不碰未知行。
- 色序列是离散分配，不是渐变；不生成额外 classDef，不写入 CSS。
- 下一段：Pie 扇区身份已探针确认（`path.pele-slice[data-id]`），但着色路径未解决；timeline/kanban/quadrant 等通用表单外观；五套皮肤 × 各图可读性；入口自动化回归。

Open objectives: 0.13.0 交付；Pie 扇区颜色、非 flowchart 外观、五套皮肤可读性验收、入口自动化回归仍待做。

### 21.7 交付后复核：节点属性优先于图表外观

0.13.0 部署后，实际编辑反馈指出：选中节点时，图表外观控件排在节点编辑控件之前，导致常用的节点内容操作需要在右侧属性栏向下滚动。产品优先级确认如下：

- 单选或多选节点时，先显示节点属性和结构操作，再显示图表外观；外观是辅助能力，不应挤占内容编辑的首屏位置。
- 未选择节点时，仍保留图表外观区在属性栏前部，以便“全部节点”批量应用。
- 已移除命令轮盘方向，后续不再把命令轮盘列入设计候选。

源码改动位于 `src/editor/inspector.ts` 的 `Inspector.render()`：节点分支先渲染 `renderNode()` / `renderMany()`，随后渲染 `appearanceSection()`；连线、子图和无选择分支在 0.13.1 维持原先顺序（0.13.2 已把连线/子图改为隐藏外观，见 §22）。`npx tsc --noEmit -skipLibCheck` 干净；`npx vitest run` 331 例 / 25 文件通过。记录此复核时尚未构建；0.13.1 已完成构建、部署与宿主点验，见 §21.8。

### 21.8 0.13.1 复核补丁：面板顺序的构建与宿主验收

- **版本**：0.13.0 → **0.13.1**。只调整右侧属性栏顺序，不新增图表能力；按项目规则 bump `manifest.json` 与 `package.json`。
- **代码**：`src/editor/inspector.ts` 的 `Inspector.render()`。节点分支先 `renderNode()` / `renderMany()`，再 `appearanceSection()`；未选中分支仍先 `appearanceSection()` 再 `renderEmpty()`；连线、子图分支未改。
- **验证**：`npx tsc --noEmit -skipLibCheck` 干净；`npx vitest run` **331 例 / 25 文件**通过。没有为该 DOM 顺序新增自动化测试，宿主点验是当前唯一证据。
- **构建**：`main.js` **371,767 B**，SHA256 `63767DCE7F18C99D623FD9AA0E5609F5216E80ED5D4E8FF9A6E2DFF4BD43940E`；`styles.css` **40,875 B**，SHA256 `C3CEA5ADE3C1E0739DC8A8D6742A50CFC183E729AFB2ACCB036BC52C39A9B64F`；`manifest.json` 393 B / `01F38BCA3A9A77A3176F4EF58E4C84AEBB37919573ED792737A48E9D69BEE426`。
- **部署**：复制到 `E:\test\.obsidian\plugins\pele-editor`，源/目标哈希一致；`plugin:reload id=pele-editor` 后 `plugin id=pele-editor` 返回 0.13.1、enabled true。旧部署备份在 `_backup/test-vault-0.13.0`。
- **宿主 UI 点验**（Obsidian 1.15.1，重新打开 `_probe-appearance.md` 第一块）：
  - 未选节点：属性栏标题顺序为 `图表外观` → `属性`，符合“未选中时外观在前”。
  - 单选 A：标题顺序为 `节点` → `图表外观`，节点文字、笔记链接、形状、配色、线宽均在首屏。
  - Shift 多选 A+B：标题顺序为 `已选中 2 个节点` → `图表外观`，形状/配色/打包/删除在首屏。
  - 截图：`D:/AIH/OAI/_probe/panel-single.png`、`D:/AIH/OAI/_probe/panel-multi.png`。
- **未覆盖**：连线/子图分支在 0.13.1 仍把图表外观放在前面；该问题已由 0.13.2 处理（见 §22）。面板顺序的 DOM 自动化回归未做；移动端/触控仍不承诺。
---

## 22. 0.13.2 · 面板内容优先与只读“源码覆盖”

### 22.1 反馈与语义

- 连线和子图面板改为**内容优先**：连线先显示文字/线型/端点/方向/颜色/删除，子图先显示标题/选中成员/取消子图。当前图表外观只编辑节点填充，对连线和子图没有对应控件，因此这两个选择**完全隐藏**图表外观，避免出现无关的“全部节点”面板。
- 节点面板继续保持 0.13.1 的顺序：节点属性/结构操作在上，图表外观在下；未选择节点时图表外观仍在前，方便“全部节点”批量应用。
- 图表外观内新增只读“源码覆盖”折叠区，只列当前范围（选中节点或全部节点）内 fill 可能被源码覆盖的节点。折叠标题显示数量与前三个名称，展开后显示节点名称/ID、来源 `style` 或 `classDef`、可读摘要；`classDef` 不计算最终颜色，只显示“存在源码覆盖（无法确定最终颜色）”。
- 语义区分保持不变：Mermaid 源码 `style` / `classDef` 是作者样式，优先级最高；受管理块里的 `style` 是插件可重置的图表外观；CSS 皮肤是临时环境外观，不进入笔记。

### 22.2 实现

- `src/editor/inspector.ts` 的 `Inspector.render()`：`edge` 直接 `return this.renderEdge(...)`，`group` 直接 `return this.renderGroup(...)`，不再先调用 `appearanceSection()`。
- 同一个文件的 `appearanceSection()` 在清除/恢复按钮之后调用 `sourceOverrideSection(ids)`；新增 `sourceOverrideSection()` 与 `sourceOverrideRow()`，用原生 `<details>` 默认折叠，标题为“源码覆盖 + N 个节点 + 前三个名称 + 源码样式优先”。
- `src/flow/appearance.ts` 新增 `SourceOverride`、`classDefNames()`、`readableStyle()`、`sourceOverrides(doc, ids?)`；`explicitOverrideIds()` 改为复用 `sourceOverrides(doc)` 再按受管理 entries 过滤。`sourceOverrides()` 只收 `style.fill` 或“节点被赋给一个**定义里含 `fill:`** 的 `classDef`”的情况，按 `doc.nodes` 顺序返回，不解析 classDef 最终色。0.13.2 初版只确认 classDef 被定义、未确认含 fill，0.13.3 修正、0.13.4 再收紧为独立 fill（见 §23/§24）。
- `styles.css` 新增 `.pg-source-overrides-*` 与 `.pg-source-override-*`，沿用 Obsidian 文本/边框变量，行内值使用等宽字体并允许换行。

### 22.3 测试与构建

- 0.13.2 时 `tests/flowAppearance.test.ts` 新增 4 例：同时报告显式 fill 与已定义 classDef；按当前范围过滤；stroke-only 的源码 style 不算 fill 覆盖；只有 classDef、没有 fill 时报告 classDef 但不伪造颜色。0.13.3 把 classDef 用例修正为“只设 stroke 或 fill-opacity 的 classDef 不报告”，新增“含 fill 的 classDef 只报来源、不猜色”与逗号分隔名称拆分两例；`flowAppearance` 最终 16 例。0.13.4 再把中间分号拼接的 classDef 排除，新增 2 例，`flowAppearance` 最终 18 例（见 §24）。
- `npx tsc --noEmit -skipLibCheck` 干净；`npx vitest run` **335 例 / 25 文件**全部通过（`flowAppearance` 从 10 例增至 14 例）。
- `npm run build`：`main.js` **374,197 B**，SHA256 `517AF4DF323AFA65CAF58D8CCA574509A3D1696866BBDCCEA69999B1FA0FAB50`；`styles.css` **42,676 B**，SHA256 `170271EF38CDC5AA1068AA484CF17451F946C71E2622D480AB1BAEBB9B0C633A`；`manifest.json` 393 B / `8FD68FF6CF0D772CBE7B85A670CB2056359600A7EDFA8E2B58214FA0AE38AB51`。
- 部署到 `E:\test\.obsidian\plugins\pele-editor`，源/目标哈希一致；`plugin:reload id=pele-editor` 后插件版本 0.13.2、enabled true。旧部署备份在 `_backup/test-vault-0.13.1`。

### 22.4 宿主验收（Obsidian 1.15.1）

- `E:/test/_probe-overrides.md`：`flowchart TB`，A 有 `style A fill:#ff0000`，B/C 赋给 `classDef hot`。
  - 单选 A：面板标题为 `节点` → `图表外观`；“源码覆盖”默认折叠，标题含“1 个节点 / 甲 / 源码样式优先”，展开后行内容为 `甲 A style fill: #ff0000`。
  - 范围切“全部节点”：折叠标题为“源码覆盖 3 个节点 甲、乙、丙”；展开后 A 为 `style / fill: #ff0000`，B/C 为 `classDef hot / 存在源码覆盖（无法确定最终颜色）`。
  - 截图：`D:/AIH/OAI/_probe/overrides-details.png`。
- `E:/test/_probe-group.md`：连线选中时属性栏只有 `连线` 标题，没有“图表外观”，也没有源码覆盖区；子图标签选中时只有 `子图` 标题，内容为标题/2 个成员/选中成员/取消子图。

### 22.5 边界

- “源码覆盖”只回答 **fill 是否可能被源码压住**：显式 `style.fill` 是确定覆盖；`classDef` 还必须在其定义里含 `fill:` 才标记“存在覆盖”，且不判定最终颜色。源码只设 stroke/color 不会触发这一行，因为图表外观当前也只编辑 fill。
- `classDef` 的最终颜色可能受多个 class、CSS 顺序和 Pele 内部规则影响，因此不计算、不展示猜测色；需要精确颜色时走源码编辑。
- 连线/子图尚未有专属图表外观控件；等有对应控件时再把外观区放回内容操作之后，而不是恢复当前这个只针对节点的面板。
- 本轮没有 DOM 自动化回归，宿主点验是当前证据；分屏/多窗格、触控、Esc 边界仍按 §0 的未覆盖项处理。

---

## 23. 0.13.3 · 修正“源码覆盖”的 classDef 判定

### 23.1 复核反馈

- **P2：描边 classDef 被误报为填充覆盖。** 0.13.2 的 `classDefNames()` 只确认节点被赋给源码中定义过的 classDef，没有确认定义里是否含 `fill:`；`classDef plain stroke:#333333` 也会进入“源码覆盖”，用户会以为填充被压住。`tests/flowAppearance.test.ts` 当时还把这一行为写成期望，属于产品语义错误。
- **P3：逗号分隔 classDef 名称漏报。** 旧实现把 `classDef` 后第一个空白前的整段当一个类名，`classDef foo,bar fill:#f00` 被记成 `foo,bar`；节点只赋 `foo` 时匹配不到，源码覆盖区漏项。要求先确认 Pele 是否接受，再补拆分与回归。
- 其他复核项通过：连线/子图隐藏无关的节点外观、节点属性优先、源码覆盖折叠区的范围与宿主记录一致；tsc 干净，vitest 335/335。

### 23.2 Pele 行为探针（jsdom + npm pele 1.13.0）

- `classDef foo,bar fill:#ff0000` 后 `class A foo`、`class B bar` 都实际得到 `fill:#ff0000`，证明 Pele 接受逗号分隔的 classDef 名称。
- `classDef foo, bar fill:#ff0000`（逗号后带空格）解析不报错，但只有 `foo` 可靠拿到样式、`bar` 没有；因此只按**第一个空白前的 token** 拆分，不把空格后的词当第二个类名。
- `classDef foo,bar fill:#ff0000;stroke:#333333` 的 fill 值会被拼成无效的 `#ff0000stroke:#333333`；不把分号当声明分隔符，也不为这种写法做特殊解析。
- `classDef plain stroke:#333333` 与 `classDef soft fill-opacity:0.5` 都不影响 fill；`fill-opacity` 不是 `fill`。重复 classDef 会合并样式；`class A plain` + `class A hot` 会得到两个 class。

### 23.3 代码与测试

- `src/flow/appearance.ts` 的 `classDefNames(doc)`：用 `/^\s*classDef\s+(\S+)(.*)$/` 取名称 token 与声明余文；只有 `/(?:^|,)\s*fill\s*:/i.test(match[2])` 才收；`match[1].split(",")` 逐个 trim 后加入 Set。只认 `fill:` 精确属性，避开 `fill-opacity`；逗号后空格不拆分（与 Pele 实际行为一致）。
- `SourceOverride` 注释改为 “assigned classDef that sets fill”；`sourceOverrides()` 注释改为 “classDef whose definitions include a `fill:` declaration”。
- `tests/flowAppearance.test.ts`：原 stroke-only classDef 用例改为 `ignores classDefs that only set stroke or fill-opacity`，断言 `sourceOverrides(doc)` 为 `[]`；新增 `reports a fill-setting classDef without inventing a final colour`；新增 `splits comma-separated classDef names without dropping the second class`，断言 A 得到 `foo`、B 得到 `bar`。
- `npx tsc --noEmit -skipLibCheck` 干净；`npx vitest run` **337 例 / 25 文件**全部通过（`flowAppearance` 14→16 例）。

### 23.4 构建与部署

- `manifest.json` / `package.json` 均为 **0.13.3**。
- `npm run build`：`main.js` **374,372 B**，SHA256 `96C524AC9F656B8F5628C835867DC5C0E59335EEF7DF61E7766B65C5546A0367`；`styles.css` **42,676 B**，SHA256 `170271EF38CDC5AA1068AA484CF17451F946C71E2622D480AB1BAEBB9B0C633A`；`manifest.json` 393 B / `ABE356187964B6AB6B8552F518CD1DCFDD93311281FDEA5D27E0952457D41440`。
- 旧部署备份在 `D:/AIH/OAI/pele-editor/_backup/test-vault-0.13.2`，新产物复制到 `E:/test/.obsidian/plugins/pele-editor`，源/目标哈希一致；`plugin:reload id=pele-editor` 后宿主版本 0.13.3、enabled true。

### 23.5 宿主验收（Obsidian 1.15.1）

- `E:/test/_probe-overrides2.md`：5 个节点 A–E；`classDef foo,bar fill:#ff0000`；`classDef plain stroke:#333333`；`classDef soft fill-opacity:0.5`；A→foo、B→bar、D→plain、E→soft；C 使用 `style fill:#00ff00`。
- 打开结构编辑器，清掉 reload 残留的旧 `.pg-modal`，等 900 ms 后点“全部节点”，等 400 ms，展开“源码覆盖”。DOM 查询返回：标题“源码覆盖 3 个节点 甲、乙、丙”；行 `甲 A classDef foo`、`乙 B classDef bar`、`丙 C style fill: #00ff00`。D/E 均未出现，A/B 都出现，分别证明 P2 与 P3 已修。
- 截图：`D:/AIH/OAI/_probe/overrides-classdef-133.png`（2834×1478）与 `overrides-classdef-133-details.png`；展开后 inspector `scrollTop=633.5`、`scrollHeight=1194`、`clientHeight=560`。

### 23.6 边界

- “源码覆盖”仍只回答 fill 是否可能被源码压住：`style.fill` 是确定覆盖；classDef 必须定义含 `fill:` 才报告，最终颜色仍不计算。
- 逗号后带空格的 `classDef foo, bar` 不保证第二个类名生效，按 Pele 实测只识别第一个 token；需要可靠多类名时写成 `classDef foo,bar`。
- 分号分隔声明不被支持（会把两个声明拼成无效 fill）；这是 Pele 语法限制，不在插件里改写用户源码。
- 本轮仍没有 DOM 自动化回归；宿主点验是当前证据。Pie 着色、非 flowchart 图表外观、五套皮肤可读性、入口自动化回归仍未做。

---

## 24. 0.13.4 · 收紧 classDef 的独立 fill 判定

### 24.1 复核边界

- 0.13.3 的检测用 `/fill\s*:/` 搜索 classDef 余文，`classDef foo fill:#f00;stroke:#333` 仍会被列为源码覆盖；但 Pele 实际把分号后的声明拼进 fill 值，渲染成 `fill:#f00stroke:#333`（无效），并不压住填充。
- 要求先确认 Pele 实际渲染，再决定排除或标“疑似无效”。本轮选择**排除**，不新增“疑似无效”UI，避免暗示它确实覆盖了填充。

### 24.2 Pele 行为探针（jsdom + npm pele 1.13.0）

- `classDef foo fill:#f00`：rect style `rx:var(--_r);fill:#f00;`，label 正常取 `var(--pele-fg-on-light,#1f1f1f)`。
- `classDef foo fill:#f00;stroke:#333`：parse/render 不抛错；rect style `rx:var(--_r);fill:#f00stroke:#333;`，label fill 为 null，填充实际无效。
- `classDef foo fill:#f00;stroke:#333;color:#fff`：parse 抛 `PeleError: Parse error on line 3 ... Expecting 'SEMI', 'NEWLINE', 'EOF', got 'UNICODE_TEXT'`。
- `classDef foo stroke:#333;fill:#f00`：rect style `rx:var(--_r);stroke:#333fill:#f00;`，同样无效。
- `classDef foo fill:#f00,stroke:#333` 与 `fill:#f00, stroke:#333`：rect style 正常 `fill:#f00;stroke:#333;`。
- `classDef foo fill:#f00;` 与 `fill:#f00; `：rect style 正常 `fill:#f00;`，尾随分号无害。
- `classDef foo fill:#f00 stroke:#333`：rect style `fill:#f00 stroke:#333;`，无效。
- 结论：Pele 以逗号分隔声明，不把分号当分隔符；中间分号让 fill 无效，尾随分号无害。函数值里的逗号会被拆散，不属可靠写法。

### 24.3 代码与测试

- `src/flow/appearance.ts` 新增 `hasIndependentFill(body)`：按逗号拆 declaration，取 `fill:`；trim 后去掉一个尾随 `;`；值空、含 `;` 或空白、括号不配对则跳过；找到有效独立 fill 返回 true。
- `classDefNames(doc)` 改为 `if (!hasIndependentFill(match[2])) continue;`，名称 token 与逗号拆分逻辑不变。
- `tests/flowAppearance.test.ts` 新增 2 例：中间分号拼接的 classDef 不报告；尾随分号的 classDef 仍报告。`flowAppearance` 16→18 例。
- `npx tsc --noEmit -skipLibCheck` 干净；`npx vitest run` **339 例 / 25 文件**全部通过。

### 24.4 构建与部署

- `manifest.json` / `package.json` 均为 **0.13.4**。
- `npm run build`：`main.js` **374,910 B**，SHA256 `E817472637FC82CED2934C2802704BB7A59C73EE234F0423D26C641A8D3677A4`；`styles.css` **42,676 B**，SHA256 `170271EF38CDC5AA1068AA484CF17451F946C71E2622D480AB1BAEBB9B0C633A`；`manifest.json` 393 B / `4AF449BB0F937BB2D4B3CD44FB5C2E432029D81C8299B5EE734148651ADE5814`。
- 旧部署备份在 `D:/AIH/OAI/pele-editor/_backup/test-vault-0.13.3`，新产物复制到 `E:/test/.obsidian/plugins/pele-editor`，源/目标哈希一致；`plugin:reload id=pele-editor` 后宿主版本 0.13.4、enabled true。

### 24.5 宿主验收（Obsidian 1.15.1）

- `E:/test/_probe-overrides4.md`：A 使用 `classDef broken fill:#f00;stroke:#333`，B/C 使用 `classDef ok fill:#00ff00;`；A→broken，B/C→ok。
- 清掉 reload 残留的 `.pg-modal`，把光标放到 flowchart 行并执行 `pele-editor:edit-mermaid-structure`；等 1200 ms，点“全部节点”，展开“源码覆盖”。
- 结果：标题“源码覆盖 2 个节点 正常、尾随分号 源码样式优先”；行只有 `正常 B classDef ok` 与 `尾随分号 C classDef ok`，A 不出现。证明中间分号拼接的无效 fill 已被排除，尾随分号仍被识别。
- 宿主实际渲染核对：A 的 rect inline fill 为空、computed fill 为 `rgb(246, 246, 246)`（默认表面色）；B/C 的 inline 与 computed fill 都是 `rgb(0, 255, 0)`。宿主 Pele 同样没有让中间分号的声明生效，与 npm pele 1.13.0 探针一致。
- 无选择时属性栏仍是“图表外观 / 属性”，与 0.13.1 的无选择态一致；本轮没有新增面板顺序测试。

### 24.6 边界

- “源码覆盖”仍只回答 fill 是否可能被源码压住：`style.fill` 是确定覆盖；classDef 必须定义里含**独立** `fill:` 才报告，最终颜色仍不计算。
- 只排除中间分号、空白拼接和括号不配对这些已知无效写法；不尝试做完整 CSS 解析，也不改写用户源码。需要精确颜色或复杂声明时走源码编辑。
- 本轮不扩展皮肤，也不增加 Pie/timeline/kanban/quadrant 外观控件；五套皮肤可读性已由 0.13.5 完成，右侧面板 DOM 回归、Pie 能力探针、其他图表外观评估已由 0.13.6 完成，见 §25/§26。

---

## 25. 0.13.5 · 五套皮肤 light/dark 可读性验收与 ink 灰阶修正

### 25.1 范围与结论

- 0.13.4 复核确认两处 classDef 修复后，要求先做五套皮肤（obsidian/paper/ink/slate/warm）× light/dark × 代表性图表的可读性验收，尤其 ink 灰阶与文字对比；不扩展新皮肤或新图表外观控件。
- 验收样例集中在 `E:/test/_probe-skins.md`：flowchart、pie 八系列、mindmap、timeline、gantt 各一块，避免为每套皮肤复制不同源码。
- 结论：flowchart 节点文字、timeline 事件文字、gantt 任务文字在五套皮肤 light/dark 下均可读；真正的问题是 **pie 的百分比标签**。Pele 在浅色主题给百分比固定白字，在深色主题固定 `rgb(17,17,17)`；ink 原来的浅灰系列让白字落到 1.92，dark 的中灰也让深字落到 3.29。0.13.5 只改 ink 的 series 色阶，其它皮肤不动。
- 不把 WCAG AA 4.5 当全体门槛：默认 Obsidian light 的 pie 白字本身最低约 2.09；paper/slate/warm light 的最小值约 3.36–3.42；ink 修复后 light 最小 3.45、dark 最小 4.52。该门槛用于指出“不可读的极端值”，不是宣称所有皮肤达到 AA。

### 25.2 测量与视觉证据

- 计算方式：从宿主 SVG 取每个扇区的 computed fill、百分比文字 computed fill，按相对亮度算对比度；任务/节点文字同理。百分比文字与扇区的顺序一一对应。
- 宿主 Obsidian 1.15.1；切皮肤必须直接改 `document.body` 的 `theme-light` / `theme-dark` 与 `pele-skin-*` 类。`app.changeTheme('dark')` 只改配置，不会立即切 body 类；只改配置就截图会得到同一张图。
- ink light 修复后实测 slices：`rgb(17), rgb(58), rgb(92), rgb(112), rgb(138), rgb(46), rgb(102), rgb(74)`，pct 全白；对比度 `18.88, 11.37, 6.69, 4.95, 3.45, 13.58, 5.74, 8.86`，最小 3.45。旧版最差 1.92。
- ink dark 修复后 slices 含 `rgb(124)`，pct 全 `rgb(17)`；对比度最小 4.52。旧版最差 3.29。
- 截图：`D:/AIH/OAI/_probe/skins-ink-light-fixed.png`、`skins-ink-dark-fixed.png`；五套皮肤完整截图与两张 contact sheet：`skins-contact-light.png`、`skins-contact-dark.png`（pie 区域）、`skins-low-contact-light.png`、`skins-low-contact-dark.png`（timeline/gantt 区域）。
- 五套皮肤代码：`skins-paper-light/dark.png`、`skins-slate-light/dark.png`、`skins-warm-light/dark.png`、`skins-obsidian-light/dark.png`。paper/slate/warm 只做视觉与 token/对比度核对，没有改色。

### 25.3 实现

- `src/appearance.ts` 的 ink light series 改为 `["#111111","#3a3a3a","#5c5c5c","#707070","#8a8a8a","#2e2e2e","#666666","#4a4a4a"]`；ink dark series 改为 `["#f2f2f2","#d0d0d0","#aaaaaa","#888888","#7c7c7c","#e0e0e0","#bbbbbb","#999999"]`。保留灰阶身份，只把最浅/最深几档压到标签可读范围。
- 新增导出 `skinSeries(id: SkinId, theme: "light" | "dark"): readonly string[] | null`：`obsidian` 返回 null，其余返回该主题的 series，供测试读取；不改变运行时行为。
- `tests/appearance.test.ts` 新增 1 例 `keeps ink series readable with Pele's fixed slice label color`：用相对亮度计算，断言 ink light 每个 series 对白字 >= 3.4、ink dark 每个 series 对 `#111` >= 4.5、obsidian 为 null。`appearance` 5→6 例。
- 没有新增 UI 控件，也没有改 pie 的渲染或标签颜色；这是皮肤 token 层的修正。

### 25.4 测试、构建与部署

- `npx tsc --noEmit -skipLibCheck` 干净；`npx vitest run` **340 例 / 25 文件**通过。
- `manifest.json` / `package.json` 均为 **0.13.5**。
- `npm run build`：`main.js` **374,910 B**，SHA256 `1BF10FF5F03A48D9A7A54E73FE43C8A93B58684EC5E9A2FA4940A943A8DEAFAD`；`styles.css` 42,676 B，SHA256 `170271EF38CDC5AA1068AA484CF17451F946C71E2622D480AB1BAEBB9B0C633A`；`manifest.json` 393 B / `BA5E3DA649217A2185A3E55B26E4ABC96E34E618D11CEE91B72BE2E746AB8007`。
- 旧部署备份 `D:/AIH/OAI/pele-editor/_backup/test-vault-0.13.4`；新产物复制到 `E:/test/.obsidian/plugins/pele-editor`，源/目标哈希一致；禁用/启用后宿主插件 0.13.5、enabled true。

### 25.5 宿主验收与证据

- `_probe-skins.md` 的 pie 八系列在 ink light 下：8 个扇区从黑到中灰，白字全部可辨；ink dark 下扇区从白到中灰，深字全部可辨。
- flowchart：节点填充与文字在所有皮肤 light/dark 下保持高对比；timeline：事件框文字可读；gantt：任务条文字可读，`--pele-accent` 随皮肤变化符合预期。
- 第一批批量截图出现过“所有皮肤截图哈希相同”的假象，原因是切类 eval 没生效；后续改为每套皮肤显式设置并先读回 `body.className` 与 `--pele-series-1` 再截图。宿主验收不要只信截图，要先确认类与变量。
- 右侧面板 DOM 回归、Pie 能力探针、timeline/kanban/quadrant 表单评估已在 **0.13.6** 补齐，见 §26；Pie 扇区颜色 UI 与非 flowchart 图表外观仍未做。

### 25.6 边界

- 0.13.5 只修 ink 的 series 色阶，不改其他皮肤的设计，也不承诺所有图表/主题达到 WCAG AA。
- Pele 的 pie 百分比固定色是宿主行为；插件只能调整系列色，不能把标签改成可配置颜色。
- `skinSeries` 是测试/诊断入口，不是新的用户 API；没有暴露到设置页。
- 皮肤仍只改 CSS 变量，不写 Mermaid 源码；换机器/主题会回到宿主外观，只有导出快照会烘焙 computed style。

---

## 26. 0.13.6 · 面板回归、Pie 探针与通用表单 frontmatter/裸卡片修复

### 26.1 触发与范围

- 0.13.5 复核后确定的顺序：右侧面板 DOM 自动化回归（无选择、单选/多选、连线、子图五态及外观区位置）→ Pie 能力探针（暂不做扇区颜色 UI）→ timeline/kanban/quadrant 外观评估。明确不扩展新皮肤或新控件。
- 0.13.6 只做这三项，加上评估过程中发现的两个实际数据问题：通用表单丢 frontmatter、kanban 裸卡片被丢弃；不新增图表类型，不做 Pie 颜色 UI，也不把 timeline/kanban/quadrant 接进图表外观。

### 26.2 右侧面板 DOM 回归

- 新增 `tests/domHelpers.ts`：jsdom 下补齐 Obsidian 的 `empty/createEl/createDiv/createSpan/addClass/removeClass/setText/setCssStyles/setAttr`，只给测试用，不进入 `src`。
- 新增 `tests/inspectorPanel.test.ts`（7 例，jsdom）：
  * 无选择：h4 顺序 `["图表外观", "属性"]`，有 `.pg-appearance-head`、无 `.pg-appearance-swatches`；点“全部节点”后仍是外观在前，并出现 8 个色块与“源码覆盖”。
  * 单选 A：h4 `["节点", "图表外观"]`，首屏含“笔记链接（原生）”；用 `compareDocumentPosition` 断言外观 head 在节点内容之后。
  * 多选 A+B：h4 `["已选中 2 个节点", "图表外观"]`，8 个 `.pg-appearance-swatch`，含“打包为子图 / 删除所选”。
  * 连线：h4 只有 `["连线"]`，无 appearance/overview，含 `.pg-edge-preview`。
  * 子图：h4 只有 `["子图"]`，无 appearance，含“取消子图 / 个成员”。
  * 单选 A 的源码 `style`：`details.pg-source-overrides` 默认 closed，summary 含“源码覆盖 / 1 个节点 / 源码样式优先”，值 `fill: #ff0000`。
- `tests/stubs/obsidian.ts` 补了 `FuzzySuggestModal` 最小类，因为 Inspector 运行时 import 它。
- 测试锁定的是当前 DOM 结构，不是像素；宿主人工截图仍见 §21.8/§22.4。

### 26.3 Pie 能力探针

- 探针脚本 `_probe-pie.mjs`、`_probe-pie-dup.mjs`（jsdom + npm pele 1.13.0，临时脚本）：基础 `pie title 占比 / "甲" : 40 / "乙" : 60` 的根是 `svg.pele.pele-pie`；切片是 `path.pele-slice`，**`data-id` 是标签文本**（甲/乙），不是索引；fill 为 `var(--pele-series-1,#4c78a8)`、`var(--pele-series-2,#f58518)`。标题是 `text.pele-title`，百分比是 `40%`/`60%`，图例是 `pele-legend-item`。
- `pie showData title 占比` 有效，图例文字变为 `甲 [40]`；单独一行 `showData` 报 `PeleError: Parse error on line 2`，所以表单必须把 `showData` 写在 `pie` 头行。
- `style 0 fill:#ff0000`、`classDef hot fill:#ff0000`、`linkStyle 0 stroke:#ff0000` 在 Pie 里都报 `PeleError: Lexical error on line 4. Unrecognized text.`；块内 frontmatter `config.themeCSS` / `config.pie.textPosition` 能被 parse/render 接受，但不改 slice 的 inline fill。
- 重复标签会合并成 1 个 slice（两行 40/60 → 100%）；9 个 slice 时第 9 个回到 `--pele-series-1`。
- 新增 `tests/pieCapability.test.ts` 4 例（jsdom，stub canvas）：data-id/标签与 series 变量；showData 只能写头部；style/classDef/linkStyle 抛错；themeCSS 不改 inline fill 且重复标签合并。
- 结论：Pie 暂不做扇区颜色 UI。源码层无法逐扇区上色，只能 CSS 变量 `--pele-series-1..8` 或外部 CSS 按 `[data-id]`；后者属于渲染层覆盖，需单独评审。

### 26.4 timeline / kanban / quadrantChart 评估

- 模板在 `src/gallery2.ts:75-109`，表单在 `src/formSpec.ts:145-422`。
- `_probe-forms.mjs`（jsdom + pele）：
  * timeline 根 `pele-timeline`；section 是 `g.pele-cluster.pele-section[data-id="2024"]`；period 是 `g.pele-node.pele-period[data-id="Q1"]`；`style/classDef/linkStyle` 都报 `PeleError: Parse error on line 8`。
  * kanban 根 `pele-kanban`；column 是 `g.pele-cluster.pele-column[data-id="todo"]`；card 是 `g.pele-node.pele-card[data-id="选题池"]`；`style/classDef/linkStyle` 不被拒绝，而被当成新列（data-id 变成 `style 0 fill:#ff0000` 等），会污染图。
  * quadrantChart 根 `pele-quadrantChart`；quadrant 是 `g.pele-quadrant[data-id="1"]`；point 是 `circle.pele-point[data-id="需求A"]`；`style/linkStyle` 报 line 11 parse error，`classDef` 报 `PeleError: style named fill is not supported.`。
- `_probe-formspec.mjs` + `_probe-formspec-run.mjs`（esbuild 打包后跑）：timeline/quadrant 基础往返稳定；kanban 原模板的裸卡片被旧解析器丢弃（只认 `id[...]`），生成结果只剩 `kanban`，是实际数据丢失缺陷；三类都丢 frontmatter（旧 `splitLeading` 只跳空行/%%）；kanban 生成 id 用 `lines.length`，每次保存都变。
- 结论：三类都没有可靠的源码层外观写法，0.13.6 不接图表外观；先把表单的数据保真修好。

### 26.5 代码修复

- `src/formSpec.ts` 顶部引入 `leadingEnd`；`splitLeading` 改为 `const end = leadingEnd(lines); return { leading: lines.slice(0,end), rest: lines.slice(end).join(NEWLINE) }`；`startWith` 直接用原始 `values.leading`（不 trim），保留 frontmatter/空行/%% 。
- KANBAN `parse`：列行必须匹配 bracket；更深缩进时 `card = bracket ? bracket[1] : trimmed`，接受裸卡片；列判断不再因裸行提前 continue。
- KANBAN `generate`：卡片 id 改为确定性 `cardN_M`（列序号_卡片序号），替换 `lines.length`，避免每次保存变化。
- `tests/formSpec.test.ts` 新增“parses gallery bare-text cards”（3 张卡、往返行一致、生成字符串稳定）与“leading frontmatter”（三类 spec 均保留 `--- config ---` + 空行 + `%% 来源`）。formSpec 12→14 例。

### 26.6 测试、构建与部署

- `npx tsc --noEmit -skipLibCheck` 干净；`npx vitest run` **353 例 / 27 文件**通过。
- `manifest.json` / `package.json` 均为 **0.13.6**。
- `npm run build`：`main.js` **374,807 B**，SHA256 `0FD18E57D4643284134BED6BA45CCD9C0A6F22F2D91306144096630B3482D484`；`styles.css` **42,676 B**，SHA256 `170271EF38CDC5AA1068AA484CF17451F946C71E2622D480AB1BAEBB9B0C633A`；`manifest.json` 393 B / `0803A2F77DBEFFC973D58107A7F4C62F12515C5F3428ED5FE59994DB736F74D5`。
- 旧部署备份 `D:/AIH/OAI/pele-editor/_backup/test-vault-0.13.5`；新产物复制到 `E:/test/.obsidian/plugins/pele-editor`，源/目标哈希一致；`plugin:reload` 后宿主插件 0.13.6、enabled true。

### 26.7 宿主验收

- 测试笔记 `E:/test/_probe-forms.md`：timeline、kanban、quadrantChart 三块都带 `--- config: theme: base ---` 头。
- timeline：表单显示“语法有效 · 11 行”，标题“产品复盘”、section 2024/2025、Q1/Q2/Q3；把标题改成“产品复盘 X”保存后，frontmatter 8 行逐字节保留，只有标题变化。
- kanban：表单显示“语法有效 · 10 行”，3 张裸卡片（选题池/大纲/初稿）分到待写/写作中两列；把可选标题填“写作流程”保存后，frontmatter 保留，输出为 `%% 写作流程` + `col1[待写]` / `card1_1` / `card1_2` / `col2[写作中]` / `card2_1`，卡片不再丢失、id 稳定。
- quadrantChart：表单显示“语法有效 · 14 行”，标题、两轴、四个象限、两个点都在；把标题改成“需求价值 vs 成本 X”保存后，frontmatter 与 config 保留，其余行不变。
- 未点验：这三类表单在宿主里连续多次保存、键盘操作、分屏；设置页预设删除仍只有单测/旧验收。

### 26.8 边界

- 0.13.6 没有给 timeline/kanban/quadrant 增加外观控件；它们的 Pele 源码层要么拒绝 style，要么把 style 当数据（kanban），不能当稳定样式入口。
- Pie 仍不做扇区颜色 UI；标签重复会合并，颜色身份只能靠标签文本或渲染层 CSS。
- 通用表单只保证“frontmatter 原样保留”，不在表单里可视化编辑 `config`/`themeCSS`；kanban 的可选标题仍写成 `%%` 注释。
- 面板回归是 jsdom DOM 结构断言，不替代宿主像素/交互验收；宿主截图仍以 §21.8/§22.4 为准。

---

## 27. 0.13.7 · Pie 表单“配色方案”下拉

### 27.1 触发与范围

- 0.13.6 已确认 Pie 无法用源码 `style` / `classDef` / `linkStyle` 逐扇区上色，但可以用块内 `config.themeVariables.pie1–pie8` 改变 8 个系列色槽。
- 0.13.7 在现有 Pie 表单底部加一个“配色方案”下拉，不新增独立 UI；复用现有预览、保存、写回与关闭流程。
- 只做 8 个色槽的方案切换，不做逐扇区颜色绑定。Pele 按扇区顺序取色，第 9 个扇区回到第 1 色，所以界面叫“配色方案”而不是“扇区颜色”。

### 27.2 Pele 事实

- `D:/AIH/OAI/_pele/src/svg/theme.ts:145` 的 `SERIES` 是 8 色回退；`:148-151` 的 `seriesColor(index)` 使用 `var(--pele-series-${k+1},…)`，其中 `k = ((index % 8) + 8) % 8`，因此第 9 个扇区复用第 1 色。
- `D:/AIH/OAI/_pele/src/svg/palette.ts:9-17` 定义 `pie: { prefix: "pie", first: 1 }`；`:89` 读取 `vars[prefix + (first + i)]` 共 8 槽。
- `E:/test/pele-插件工程/examples/pie.md:13-22` 的官方例子允许 `config:` 下同时写 `pie:` 与 `themeVariables:`；`CSS.md:162-188` 说明 `pie1–pie8` 写入后固定，不随主题变化。
- Pie 的 `path.pele-slice[data-id]` 是标签文本，不是索引；重复标签会合并成同一个扇区。源码 `style/classDef/linkStyle` 在 Pie 里被 Pele 拒绝。

### 27.3 实现

- 新增 `src/piePalette.ts`：
  * `PIE_PALETTE_SLOTS = 8`、`PIE_PALETTE_THEME = "theme"`、`PIE_PALETTE_CUSTOM = "custom"`。
  * 4 套固定方案：经典 `#4c78a8,#f58518,#54a24b,#e45756,#72b7b2,#eeca3b,#b279a2,#9d755d`；冷色 `#2f6f8f,#3b6ea5,#5b6fa8,#4f7f7f,#3f8a6e,#6b8eb0,#416b8a,#7f8fa8`；暖色 `#b35c2e,#c2703d,#b7791f,#a34d6b,#8f4f5f,#d08a4a,#8a5a9e,#7a5a3f`；柔和 `#8f8a80,#a79a88,#7f8c8d,#9c8aa5,#8a9a7b,#b0a08f,#7d8fa1,#a58c8c`。
  * `piePaletteColors(leading)` 读取 `config.themeVariables` 下的 `pie1–pie8`；`piePaletteId(leading)` 返回 `theme` / 预设 id / `custom`。
  * `applyPiePalette(leading, id)`：`theme` 只删除 `pie1–pie8`；预设会新建或补齐 `--- / config: / themeVariables: / pie1–pie8 / ---`，只改这些节点，保留其他 frontmatter、`config` 子键、注释与空行。`config` 或 `themeVariables` 写成非空单行 flow map 时直接不动，避免误伤。
- `src/dataEditors.ts`：Pie 表单在“添加一行”之后、预览之前插入 `piePaletteField()`；原生 `select` 选项为“跟随主题（默认）”、4 个方案，以及当前为 `custom` 时的“自定义（保留现有）”；`change` 后写 `this.pie.leading` 并 `touch()`，自动刷新预览并走现有保存/flush。
- `styles.css`：新增 `.pg-pie-palette`、`.pg-pie-palette-select`、`.pg-pie-palette-hint`，保持与现有数据表单一致的 Obsidian 变量。

### 27.4 测试、构建与部署

- 新增 `tests/piePalette.test.ts` 9 例：每个方案恰 8 色；从空 leading 创建最小 frontmatter 且 Pie 正文不变；保留 title/tags/config.theme/themeVariables.pieOuterStrokeWidth/config.pie.textPosition；已有 config 无 themeVariables 时插入；theme 只删 pieN；theme 后删除空 frontmatter；partial/unknown → custom 且 custom 不改；重复 pieN 去重并在 slot 顺序重建；frontmatter 前有 `%%` 注释时保留。
- `npx tsc --noEmit -skipLibCheck` 干净；`npx vitest run` **362 例 / 28 文件**通过。
- `npm run build`：`main.js` **383,828 B**，SHA256 `766767122A0ACACCD802FE558F966E74194C1EAB3D7991C85E78CEF95D2B0966`；`styles.css` **42,981 B**，SHA256 `28F70D7DE07F89CE6CB68B9359AA73A5B9BDC192AAE404DE1546DBCDCABE2D2B`；`manifest.json` 393 B / `D0A34FE6D79345793BABF5DF99941E93FA9ED048824839A2A612E3E0DF203F7A`。
- 旧部署备份 `D:/AIH/OAI/pele-editor/_backup/test-vault-0.13.6`；新产物复制到 `E:/test/.obsidian/plugins/pele-editor`，源/目标哈希一致；`plugin:reload` 后宿主插件 0.13.7。

### 27.5 宿主验收

- 测试笔记 `E:/test/_probe-pie-palette.md`：9 个扇区，块内 frontmatter 含 `title`、`tags`、`config.theme: base`、`themeVariables.pieOuterStrokeWidth: 5px`。
- 打开 Pie 表单：状态“语法有效 · 20 行”，底部“配色方案”下拉默认值为“跟随主题（默认）”，选项为 theme/classic/cool/warm/soft；预览正常。
- 选“经典”保存后读文件：原有 frontmatter 与 `config.theme` / `pieOuterStrokeWidth` 保留，只新增 `pie1–pie8`；除 Pie 行缩进按序列化器规范化外，非配色行逐字节一致。
- 读宿主 SVG：前 8 个 `path.pele-slice` 的 computed fill 依次为 `rgb(76,120,168)`、`rgb(245,133,24)`、`rgb(84,162,75)`、`rgb(228,87,86)`、`rgb(114,183,178)`、`rgb(238,202,59)`、`rgb(178,121,162)`、`rgb(157,117,93)`；第 9 个为 `rgb(76,120,168)`，与第 1 个相同。
- 重新打开表单时下拉回显“经典”；切回“跟随主题”保存后，文件里 `pie1–pie8` 被删除，`title`/tags/`config.theme`/`pieOuterStrokeWidth` 保留。
- 截图：`D:/AIH/OAI/_probe/pie-palette-form.png`、`pie-palette-classic-clean.png`。

### 27.6 边界

- 8 个色槽是 Pele 的固定上限；第 9 个扇区起循环复用，不提供逐扇区覆盖。
- 方案色值固定，不随皮肤或 Obsidian 主题变化；要环境级颜色仍用 0.12.8 的 CSS 皮肤层。
- 只处理块状 YAML；`config`/`themeVariables` 写成非空 flow map 时不改，界面会显示为“自定义（保留现有）”，避免破坏现有配置。
- 现有部分 `pieN` 或不匹配任何预设时显示“自定义（保留现有）”，选择它不会改文件；表单仍不编辑其他 frontmatter 字段。
---

## 28. 0.13.8 · Pie 配色保真补丁（内联/嵌套配置与下拉回显）

### 28.1 触发

- 0.13.7 复核提出两个源码问题：切回“跟随主题”可能把内联 `themeVariables` 整行删掉，连 `pieOuterStrokeWidth` 一起丢；内联配置写不进去时，下拉仍停在所选预设并标脏。
- 同一路径识别问题还会把更深层的同名 `themeVariables` / `pie1` 当成目标。
- 0.13.8 只做保真补丁，不扩展 Pie 配色能力：沿用现有下拉，读、写、清理统一按直接子键判定，超出支持范围的配置原样保留。

### 28.2 直接子键与保留策略

- 新增 `directChildIndent(lines, from, to, parentIndent)`：跳过空行/注释，返回第一个直接子项的缩进；若第一个非空行缩进不大于父级则返回 -1。
- `findChildKey(lines, from, to, parentIndent, key)` 只接受与直接子项同缩进的键；更深层同名键跳过。这样 `config -> themeVariables` 与 `themeVariables -> pieN` 两层都只看直接子键。
- 新增 `supportedRest(value)`：只有空串、`{}` 或 `#` 行尾注释算可安全改成块状；其他内联 map/标量不碰。
- `hasUnsupportedConfigInline(lines)` 在顶层 `config` 的 rest 不支持时返回 true；`piePaletteId` 先判它，直接返回 `custom`。
- `removePalette`：theme 行 rest 不支持时原样返回；只删直接子项中的 `pieN`；只有 theme/config 无内容时才删对应行，空 frontmatter 才删。嵌套同名键、注释、其他配置保留。
- `applyPiePalette`：config/theme 的 rest 统一走 `supportedRest`；`{}` 规范化为空块；只删直接层 `pieN`；嵌套同名 `pie1` 保留。
- 新增 `choosePiePalette(leading, requested): { leading, changed, active }`：`requested === custom` 原样返回；否则 apply 后逐行比较，只有真的变化才 `changed=true`，`active` 用 `piePaletteId(next)` 回读实际状态。

### 28.3 下拉回显

- `src/dataEditors.ts` 的 `piePaletteField` 初始仍按 `piePaletteId` 生成选项；新增 `syncCustomOption(active)`：需要时补上“自定义（保留现有）”，非 custom 时移除，最后 `select.value = active`。
- `change` 调 `choosePiePalette`，把返回的 leading 写回模型；下拉按 `active` 回显，只有 `changed` 时才 `touch()`。内联配置写不进去时回到“自定义”，文件不变、不标脏；预设成功后 custom 选项消失。

### 28.4 测试、构建与部署

- `tests/piePalette.test.ts` 9→15 例：内联 `themeVariables` 原样保留且 custom；内联 `config` 原样保留；嵌套 `themeVariables` 不被当直接子键；嵌套 `pie1` 不被当直接色槽；内联配置选预设 `changed=false / active=custom / leading 不变`；预设真正变化才 `changed=true`，同预设再次选择 false，切回主题 true。
- `npx tsc --noEmit -skipLibCheck` 干净；`npx vitest run` **368 例 / 28 文件**通过。
- `npm run build`：`main.js` **386,793 B**，SHA256 `0FA390F7C0957FD3173360C7C29A9AD977A4F82A8C9E1E91C0BD8D5EF2E9C6CF`；`styles.css` **42,981 B**，SHA256 `28F70D7DE07F89CE6CB68B9359AA73A5B9BDC192AAE404DE1546DBCDCABE2D2B`；`manifest.json` 393 B / `444FF07D2A6B3B487F9B932D58B198CE4ADE4B9EC758093AA6447C14D773339E`。
- 旧部署备份 `D:/AIH/OAI/pele-editor/_backup/test-vault-0.13.7`；新产物复制到 `E:/test/.obsidian/plugins/pele-editor`，源/目标哈希一致；`plugin:reload` 后宿主插件 0.13.8。

### 28.5 宿主验收

- 测试笔记 `E:/test/_probe-pie-fidelity.md` 三块：① 内联 `themeVariables: {pie1:#ff0000, pie2:#00aa00, pieOuterStrokeWidth:5px}`；② 块状手写 `pie1:#123456`、`pie2:#654321`、`pieOuterStrokeWidth:6px`，并带 title/tags/config.theme；③ 嵌套 `config.pie.themeVariables.pie1` 与外层 `themeVariables.pieOuterStrokeWidth`。
- 块①：下拉回显“自定义（保留现有）”；选“经典”后仍回 custom、包含 custom 选项、标题无脏标，文件逐字节不变；预览扇区为 `rgb(255,0,0)` / `rgb(0,170,0)`。
- 块②：初始 custom；选“经典”后 custom 选项消失、标题出现脏标，预览为 `rgb(76,120,168)` / `rgb(245,133,24)`；保存后文件只新增 `pie1–pie8`，`pieOuterStrokeWidth` / title / tags / config.theme 保留。重开回显“经典”。切“跟随主题”保存后只删 `pie1–pie8`，`pieOuterStrokeWidth` 等保留；预览回主题色 `rgb(8,109,221)` / `rgb(236,117,0)`。
- 块③：初始 theme；选“经典”保存后在外层 `themeVariables` 下新增 `pie1–pie8`，嵌套 `config.pie.themeVariables.pie1:#ff00ff` 与外层 `pieOuterStrokeWidth:4px` 原样保留；切回主题后只删外层 `pie1–pie8`，嵌套键与描边宽度仍保留。
- 截图：`D:/AIH/OAI/_probe/pie-fidelity-inline-form.png`、`pie-fidelity-block2-form.png`、`pie-fidelity-note.png`。

### 28.6 边界

- 只处理块状 YAML 的直接子键；内联 flow map、嵌套同名键、无法安全改写的配置原样保留，界面用“自定义（保留现有）”表示，不尝试猜测。
- 内联配置下选预设是 no-op，不标脏；这是有意的保真边界，不是写入失败。
- 仍只做 8 个色槽的整图配色，不做逐扇区颜色；第 9 个扇区继续循环第 1 色。
- 宿主验收覆盖下拉点击、预览与写回；键盘上下键、设置页预设删除、分屏/触控仍未覆盖。

---

> **重建说明（0.30.2 文档整理）**：原 §29–§66 的详细正文在 0.30.2 文档整理时丢失（原 HANDOFF.md 292,843 字符 → 86,746 字符，§12–§66 被误删）。§4.25–4.28 与 §12–§28 已从 _backup/0.13.8-project/docs/HANDOFF.md **原样恢复**；以下 §29–§66 按 README、DESIGN、CAPABILITY 与当次实现摘要重建，保留版本、能力、关键边界、测试数与哈希口径，但逐条宿主表与截图清单不再完整。当前状态只看 §0；§67/§68 仍是 0.30.1/0.30.2 原始记录。

---

## 29. 0.14.0–0.14.2 的宿主稳定性验收、入口/写回/键盘/实时写回修复、通用表单安全回退、能力矩阵与首图选择。

- **0.14.0 分屏入口与写回**：entry.ts 的 OpenAt 带 EditorView，main.ts 用 markdownForEditor(view) / containerEl.contains(view.dom) 反查分屏里的笔记，写回正确 pane；阅读/Live Preview/源码三入口各 8 次验收通过。产物 main.js 387,793 B / 26A35102…。
- **0.14.1 提交时序**：FlowEditorModal.save() 先 blur 焦点输入框；DataEditorModal 的 realtime 写回用 revision + flushChain 串行化，关闭前追最后一笔；设置页 realtime 真正接上。产物 389,728 B / 7DFB39DE…。
- **0.14.2 通用表单安全回退**：editCapability.ts 新增 FORM_ADVANCED_SYNTAX 与 unsupportedFormSyntax()；quadrant 每点样式/:::/classDef、kanban @{}/:::/、timeline 显式方向命中即 editor:none + mode:source + safety:partial，Notice 后打开源码，避免表单保存丢语法。全量 371 例 / 28 文件；main.js 391,177 B / 5703A200…，styles.css 42,981 B / 28F70D7D…。新增 docs/STABILITY.md、docs/CAPABILITY-MATRIX.md。

---

## 30. 0.14.3 的 quadrantChart 端到端样板（点样式表单、直接子键/未知样式回退、无修改往返、表单导出与宿主验收）。

- **版本 0.14.3（重建摘要）**
- **范围**：quadrantChart 从“通用表单 + 安全回退”升级为可新建、可反向打开、可改单点、可导出的端到端样板；不新增第二套外观存储，不改渲染后 SVG，不承诺象限背景色。
- **表单字段**：图表标题、X 轴左/右端、Y 轴下/上端、象限 1–4、点名称、X/Y 位置、点大小、点颜色、描边颜色、描边粗细；字段说明与行级校验都在表单里。
- **源码保真**：新增 `src/quadrantModel.ts` 逐行模型；未改的 directive/point 复用原始行，注释、frontmatter、空行、未知行原样输出；只改目标点行。初版漏 leading 导致 frontmatter 丢失，已修；只改轴高端也会重写整条轴，两段都空才删轴。
- **安全回退**：`classDef` 行、点上的 `:::`、未知点样式键都返回源码编辑并给物理行号；标签里的 `color:`/`radius:` 与注释不误判。
- **导出**：`BuilderModal` 底部新增“导出”，复用 `showExportMenu` 与当前预览 SVG；PNG/SVG/复制 PNG 按设置倍率/背景，PDF 固定 2×。`FooterAction.onClick` 改为接收 `MouseEvent` 以便菜单定位。
- **测试**：新增 `tests/quadrantModel.test.ts` 13 例、`tests/quadrantExport.test.ts` 2 例（jsdom，检查 `circle.pele-point` 与快照的 `r/fill/stroke/stroke-width`）；`formSpec` 15 例、`editCapability` 15 例；全量 **389 例 / 30 文件**，tsc 干净。
- **构建**：`main.js` 408,448 B / `A509F54D…`；`styles.css` 43,051 B / `F6C72807…`；manifest 0.14.3。已部署 `E:\test` 并 reload。
- **宿主验收**：普通块打开表单，单点写 `radius 9 / color #ff0000 / stroke #00aa00 / stroke-width 3px` 保存后只改该行；frontmatter/config/注释/未改点逐字节保留；无修改重开保存文件 SHA256 不变；`classDef`/`:::` 与未知样式块打开源码面板并提示；表单导出 PNG 1500×1500（红点绿描边）、SVG（`r=9`、`fill:rgb(255, 0, 0)`、`stroke:rgb(0, 170, 0)`）、PDF 28,221 B，与笔记一致。
- **边界**：只支持直接点属性；`classDef` 最终颜色不计算、`:::`/未知键退源码；不编辑象限背景、轴样式或点标签内联样式之外的内容。表单导出使用当前草稿，未保存修改也会导出。

---

## 31. 0.14.4 的四象限精度修复、描边提示、导出说明、空白入口与 CRLF 实测。

- **版本 0.14.4（重建摘要）**
- **触发**：复核指出只改颜色/名称/描边也会把 `[0.125, 0.876]` 四舍五入成 `[0.13, 0.88]`；只填描边颜色时 Pele 不画描边但表单无提示；CRLF、空白新建、导出含未保存草稿需补验收。
- **坐标保真**：`src/quadrantModel.ts` 删除 `clamp01()`，新增 `coordinate(raw, original)`——未改坐标复用原串，改动坐标按输入精度输出并 clamp 0–1。只改颜色时 X/Y 不动；只改 X 时 Y 不动，反之亦然；三位以上小数已在宿主重开与 Pele 预览验证。
- **描边提示**：QUADRANT_SPEC 的帮助文案改为“描边颜色要配合描边粗细才会显示”；`rowIssue` 在只有 `stroke-color`、没有 `stroke-width` 时标黄提示；提示不阻止保存，也不自动补默认宽度。
- **导出说明**：表单“导出”按钮 `title` 与菜单禁用首项都写明“导出当前预览，包含尚未保存的修改”。
- **CRLF 与空白入口**：`QuadrantTemplate` 记录源换行，parse/serialize 在直接调用时保留 CRLF（单测覆盖往返与单点改色）；宿主实测 Obsidian 编辑器 buffer 已统一 LF，保存后磁盘也是 LF，不能宣传为跨宿主保留 CRLF。空白 `quadrantChart` 会预填两个示例点，填写标题/轴/象限/两点后保存、重开、Pele 渲染与 PNG 导出一致。
- **测试**：`quadrantModel` 15 例、`formSpec` 15 例（含描边断言）、`quadrantExport` 2 例；全量 **391 例 / 30 文件**，tsc 干净。
- **构建**：`main.js` 409,496 B / `E306A435C81F210087B29890636A92CBBEC51BE80F8CF90FE7A1FE7E2741D140`；`styles.css` 43,051 B / `F6C72807B8BD88E4BAD11DEB6D5A2C44D88994805EEC09B82DC7073951933876`；manifest 393 B / `78BB16BF81D776560236591DA46D83B38F3B4BA4B1DDC42DDD372F23CD3783F8`。已部署 `E:\test`，旧部署备份 `_backup/test-vault-0.14.3`。
- **宿主验收**：`_probe-quadrant-precision.md` 只改颜色、只改 X、只改 Y 均按预期保留另一轴；描边警告与导出说明可见；`_probe-quadrant-new.md` 空白入口完成新建/保存/重开/PNG 导出；`_probe-quadrant-crlf.md` 确认宿主入口统一 LF。
- **边界**：不替用户补默认 `stroke-width`；空白入口的示例点只是起步内容；CRLF 仅模型层保真；真实触控、设置页下拉点击、分屏 + realtime 快速切色、Esc 偶发吞键仍未覆盖。

---

## 32. 0.15.0 的 Figma-inspired UI 基础层（token、选中环、属性面板卡片、对比度与宿主验收）。

- **版本 0.15.0（重建摘要）**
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

---

## 33. 0.15.1 的 Phase 2a（按钮 hover/active/disabled、全控件统一 6px 圆角、宿主浅/深色验收）。

- **版本 0.15.1（重建摘要）**
- **触发**：复核确认 0.15.0 的 token、选中环、卡片通过，指定 Phase 2 先做“按钮三态 + 全控件 6px 圆角”；拖拽禁止态等真实拖拽测试时再补，Phase 3 动画放最后。
- **圆角**：四类弹窗（结构 / 模板 / 数据 / 帮助）里的按钮、文本输入、下拉、取色器统一 `var(--pg-radius)`（6px）；弹窗外 `.pg-embed-edit`、`.pg-block-edit`、`.pg-edit-badge`、连线菜单、行内编辑、甘特格式菜单也统一 6px。保留 4 个药丸 `999px`、圆形色点 `50%`、分段单元格 `0`（外框 6px）、`.pg-code` 0 圆角。
- **按钮三态**：中性按钮 hover 灰-100、active 灰-200；主按钮 `.mod-cta` 只改 `filter: brightness(0.96/0.9)`，不改色值；原生 `disabled` 统一 `opacity: 0.45` + `not-allowed`；工具栏 `.is-disabled` 保持 0.35 并禁掉 hover 背景。
- **测试**：`tests/uiTokens.test.ts` 4 → 6 例：统一圆角扫描（过滤 `999px` 后不允许裸 px，并断言药丸恰好 4 个）与三态选择器/禁用透明度/排除色块断言；全量 **402 例 / 31 文件**，tsc 干净。
- **构建**：`main.js` 410,022 B / `3DC9229CCF2531FE1FAA6B195AE6A6B8C68BC24EA8F071A17FC839617CE77826`（CSS-only，JS 未变）；`styles.css` 49,781 B / `0D2C2910413D3A1ACA43BDF3D304B9043AFE70A94FA24A1B7289B0BF41C1D356`；manifest 393 B / `6D600669C6ACDF340D9C1F0DBF9662827FA47ADD1F8172F1B49E352D54542A23`。已部署 `E:/test`，旧部署备份 `_backup/test-vault-0.15.0`。
- **宿主验收**：浅色 `还原` hover `rgb(245,245,245)`、主按钮 `brightness(0.96/0.9)`；深色中性 hover `rgb(39,39,42)`；`.is-disabled:hover` 透明、原生 disabled 0.45；输入框/取色器/下拉/缩放/卡片/分段器外框 6px、分段单元格 0。真实指针与 CDP `CSS.forcePseudoState` 两条路径都验过；截图 `_probe/phase2-light-hover-real.png`、`phase2-light-base-final.png`、`phase2-light-active-final.png`、`phase2-dark-hover-final.png`、`phase2-dark-active-final.png`。
- **边界**：拖拽禁止态红色环、保存成功动画、全控件三态巡检未做；`.is-disabled` 不是原生 `disabled`，仍可聚焦；对比度仍是 token 测试。

---

## 34. 0.15.2 的保存成功 Toast（独立组件、五类编辑器接入、浅/深色宿主截图、402→406 测试口径）。

- **版本 0.15.2（重建摘要）**
- **触发**：复核 0.15.1 给 95 分并批准 Phase 3；保存反馈要求作为独立 UI 组件，不阻塞其它功能。
- **组件**：新增 `src/toast.ts`，`showToast(message, kind, duration = 2200)` / `clearToasts()`；单例 `.pg-toast-host` 挂 `document.body`，`aria-live="polite"`，每条含图标与文本（`textContent`，不拼 HTML）；进场 `.is-in`，出场 `.is-out`，host 空时移除，多 toast 堆叠。
- **接入**：流程图、思维导图、通用表单、数据表单、源码面板五类编辑器保存成功且确实有修改时才弹“已保存到笔记”；未修改关闭、保存失败、冲突拒绝仍走原状态条 / Notice。错误仍用 Obsidian Notice，不改成 Toast。
- **样式**：`--pg-shadow-toast`（浅/深两套）、`.pg-toast-host` fixed 底部居中、`.pg-toast` 使用 surface/border/text token 与 6px 圆角；`prefers-reduced-motion` 下关闭过渡，四类弹窗内动效压到 0.01ms。
- **测试**：新增 `tests/toast.test.ts` 3 例（aria/图标/文本、自动消失与 host 清理、堆叠与 `clearToasts`）；`tests/uiTokens.test.ts` 6 → 7 例（toast token/结构/reduced-motion）；全量 **406 例 / 32 文件**，tsc 干净。
- **构建**：`main.js` 412,411 B / `6D4F69196E0BAE8C807C11C2D8E5F3698A4F8ECDAB1F8A2C722CEC82B0D93F81`；`styles.css` 51,722 B / `FA963487C2B07E222E116AE3A074C750063679F13807C96A957CEA2B7B01811A`；manifest 393 B / `E3B672F10358AA2CEA7157FB349B12E07EF8CF63CE660B465C175C0835B72D92`。已部署 `E:/test`，旧部署备份 `_backup/test-vault-0.15.1`。
- **宿主验收**：Obsidian 1.15.1 打开 `_probe-appearance.md` 第一块，新建节点后保存；弹窗关闭、`.pg-toast` 文本为“✓已保存到笔记”，class `pg-toast is-success is-in`，opacity 1。浅色截图 `_probe/toast-save.png`，深色截图 `_probe/toast-save-dark.png`。
- **边界**：Toast 只有成功文案，无撤销/打开笔记操作；不替代 Notice；拖拽禁止态、全控件动效巡检和其它 Phase 3 动画尚未做。

---

## 35. 0.16.0 的 Phase 4/5 微交互与响应式（色块 hover/active、窄窗 Toast、菜单展开、2dppx 选中环、保存 spinner、输入 hover、inspector 平滑滚动）。

- **版本 0.16.0（重建摘要）**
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

---

## 36. 0.16.1 的拖拽禁止态红色环（`connectDropState`、canvas 类切换、2dppx 与宿主验证）。

- **版本 0.16.1（重建摘要）**
- **判定**：连线落点分 `none` / `valid` / `forbidden`。拖回源节点为 `forbidden`；其它节点为 `valid`；空白为 `none`。合法性沿用现有编辑规则——`connect()` 只拒绝 self-loop，重复 A→B 合法。
- **实现**：新增纯函数 `src/editor/connectTarget.ts`；`canvas.ts` 的 link 手势增加 `forbidden` 状态，`pointermove` 时给源节点加 `pg-drop-forbidden`、stage 加 `is-drop-forbidden`，`pointerup` / `pointercancel` 清空目标、红环与边菜单。
- **样式**：红色四向 `drop-shadow(2px 0 0 var(--pg-color-error))`，`@media (min-resolution: 2dppx)` 下 1.5px；`cursor: not-allowed`。规则放在选中环之后，红色覆盖蓝色选中环，但不改节点真实填充/描边。
- **测试**：新增 `tests/connectTarget.test.ts` 3 例（空→none、A→A→forbidden、A→B→valid）；`uiTokens` 12→13 例。`tsc` 干净，全量 **415 例 / 33 文件**。
- **构建**：`main.js` **413,951 B** / `44FCE5CE40BBF8AF46A94C39630107E8A769F9297443E4C5032ADAB62E21D50D`；`styles.css` **58,162 B** / `A4D76E0C0DF55F0F9D744D9992569D233796822E1CED31AE1EB3D95363D0AF43`；manifest 393 B / `1AB850FB4265CA104E0BD88FB62DA948EDACEF544DF5E020F4825F0DF26B8A4D`。已部署 `E:\test`，旧部署备份 `_backup/test-vault-0.16.1-pre`。
- **宿主验收**：Obsidian 1.15.1、dpr=2，`_probe-appearance.md` 第一块。从 A 拖回 A 时 A 获红环、computed 四向 `rgb(239,68,68) 1.5px`、`cursor: not-allowed`、无合法目标；`pointerup` 后清空。A→B 时 B 获 `pg-connect-target`、A 无红环；`pointercancel` 后清空。截图 `_probe/drag-forbidden-0161.png`。
- **边界**：只禁 self-loop；空白不画红环；1dppx 的 2px 只由 CSS 保证，宿主未重跑 1dppx；宿主用合成 `PointerEvent`，真实鼠标/触控尚未重跑。

---

## 37. 0.17.0 的 xychart 结构表单（按行局部改写、frontmatter/beta/horizontal 保留、分类数警告、点标签/未知指令回退、宿主验收）。

- **版本 0.17.0（重建摘要）**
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

---

## 38. 0.17.1 的 xychart 配色与显示设置（`plotColorPalette`、`showTitle/showLegend/showDataLabel`、内联 config 回退、动态 custom 选项、宿主验收）。

- **版本 0.17.1（重建摘要）**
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

---

## 39. 0.17.2 的 xychart 配置保真（改值时保留行尾注释、8 色预设大小写不敏感、README/manifest 同步、宿主验收）。

- **版本 0.17.2（重建摘要）**
- **保留行尾注释**：`xychartConfig` 新增 `splitComment()`，改 `plotColorPalette` 或 `showTitle/showLegend/showDataLabel` 时只替换键值，`# 演示时隐藏` 与 `# 手写两色` 原样保留；引号内的 `#` 不计为注释，行首或空白后的 `#` 才算。
- **预设大小写统一**：8 个颜色值与内置预设一致即识别为预设，大小写不敏感；4 色、9 色或值不一致仍回显 `custom`。实现、测试和文档统一为这一契约。
- **文档与元数据**：README 的结构化编辑范围补 xychart，路线图把 xychart 从 0.16.x 候选移出；`manifest.json` 描述补“四象限、XY 图表单”，`package.json` 描述改为通用 Pele-native Mermaid editor。
- **测试/构建**：`xychartConfig` 14→16 例，全量 **456 例 / 35 文件**；`main.js` **454,250 B** / `456B1E1A913BC694DED4B3D2C5E5679B95286F941DF8F73D770F9553EBD5DCD0`；`styles.css` 58,373 B / `DCF70518…`（未变）；manifest 402 B / `8A5D505F…`。已部署 `E:\test`，旧部署备份 `_backup/test-vault-0.17.2-pre`。
- **宿主验收**：`_probe-xychart-fidelity.md` 块 1 改经典配色与标题显示后，两处行尾注释都在；块 2 的 8 色大写列表回显 classic，未改保存前后 SHA256 一致。
- **边界**：只保留键值行尾注释，不做通用 YAML 注释搬家；内联 config 仍整块保留并禁用字段；预设颜色固定，不随五套皮肤变化。

---

## 40. 0.18.0 的 mindmap 折叠全部/展开全部、同级上移/下移按钮（视图态不写源码、选中回退、撤销/边界与宿主验收；Alt 快捷键留后续）。

- **版本 0.18.0（重建摘要）**
- **折叠全部/展开全部**：工具栏新增两个按钮。折叠全部只收起有子级的后代，默认排除根，保留顶层分支可见；展开全部清空折叠集合。两者都只改编辑器内的视图状态，不写 Mermaid 源码、不标脏、不压历史。选中节点若被折叠隐藏，会回退到从根往下第一个被折叠的祖先；单节点小三角折叠也走同一规则。
- **同级上移/下移**：工具栏新增两个按钮，只允许在同一父级内换位；子树随节点整体移动。移动后标脏、压历史、重渲染并聚焦；根节点、首节点上移、末节点下移使用原生 `disabled`。禁用按钮不再有 hover 反馈。
- **没有 Alt+↑/↓**：节点文字在输入框里编辑，某些平台会把 Alt+方向键用于光标/文本导航；先保留可发现的按钮入口，等真实宿主按键验收后再决定是否加快捷键。
- **测试/构建**：新增 `tests/mindmapSiblings.test.ts` 8 例，覆盖根/首尾边界、上移保子树、下移换序与缩进往返、边界不产生改写、`branchIds` 根/叶子、`includeRoot`、折叠选中回退、未知 id。全量 **464 例 / 36 文件**；`main.js` **457,419 B** / `C16E4B779409C39679E20DBDEC70CF79F61F697AF205A70509991E7526E002B4`；`styles.css` **58,388 B** / `DB9F8D8E44DB07595EBD868BC0F8745BE723E0194AF302C8F947D7C2F400B88F`；manifest **402 B** / `5FC9968A346489C65CB261FDD42833D6315A89CDAA240786671E83C9A898371A`。已部署 `E:\test`，旧部署备份 `_backup/test-vault-0.18.0-pre`。
- **宿主验收**：`_probe-mindmap-018.md` 三层图打开后 10 个节点全可见；折叠全部后 6 个二级隐藏、根与 3 个顶层可见、标题无脏点；展开全部恢复；选中二级节点后折叠父级，选中上移到父级；下移“前端”后顺序变“后端 / 前端 / 文档”并出现脏点，撤销恢复顺序且文件未保存。
- **边界**：折叠状态关闭即丢失；同级移动不跨父级；Alt+↑/↓、多行粘贴、方向键导航留后续评估；分支复制已由 0.18.1 补。

---

## 41. 0.18.1 的 mindmap 复制分支（非根可用、子树换新 id、复制根标签加“副本”、prefix 保留与重复 data-id 边界、宿主验收）。

- **版本 0.18.1（重建摘要）**
- **复制分支**：工具栏在“添加同级”后新增按钮；选中非根节点后可用。复制子树全部换新 id，插入原节点之后并选中副本根；复制根标签追加当前语言的“副本”（英文 copy），子节点标签保持。复制根前的分区注释不复制，子节点注释与 `::icon` directives 保留。
- **Mermaid id 保真**：复制节点保留原 prefix，因此源码写成 `前端(前端 副本)`；同一图里可能出现重复 `data-id`，Pele 不合并节点。若以后需要全局唯一 id，要单独评审改写 prefix 对内链/样式的影响。
- **边界**：只复制非根节点；不提供自定义后缀 UI，默认后缀取当前语言（中文“副本”/英文 copy）；多行粘贴、方向键导航、Alt+↑/↓ 仍未做。
- **测试/构建**：新增 `tests/mindmapDuplicate.test.ts` 6 例，全量 **470 例 / 37 文件**；`main.js` **459,188 B** / `9E0AC1487BB82157F59CEBFD57EFB4AC09ECA5821CFDD892F26B52B85A57A7F5`；`styles.css` **58,388 B** / `DB9F8D8E44DB07595EBD868BC0F8745BE723E0194AF302C8F947D7C2F400B88F`；manifest **402 B** / `D887209F2F83F47135211C2B9AA76EF221A1772324E0680EA9D9CC6A38026E43`。已部署 `E:\test`，旧部署备份 `_backup/test-vault-0.18.0`。
- **宿主验收**：`_probe-mindmap-018.md` 三层图 10 行，选中“前端”后复制，行数 10→13，副本 id m21–m23，选中 m21；保存后源码为“前端 / 前端 副本 / 后端 / 文档”。

---

## 42. 0.18.2 的 mindmap 预览高亮定位修复（同标签/同 data-id 用出现序号、根用 `.pele-root`、宿主复现与复验）。

- **版本 0.18.2（重建摘要）**
- **问题**：复制分支保留 Mermaid prefix 后，原节点与副本可能同标签、同 `data-id`；`mindmapModal.ts` 的 `syncPreviewSelection()` 原先按标签文本找第一个 SVG 元素，选中副本里的“构建工具”会高亮到原分支。
- **修复**：`src/mindmapModel.ts` 新增 `previewTarget(doc,id)`，返回 `key = prefix || label` 与同名出现序号；`src/mindmapModal.ts` 改用该序号从 `g.pele-node[data-id]` 中取对应元素，根节点用 `.pele-root`。不改 Mermaid prefix，不改 Pele SVG。
- **测试/构建**：新增 `tests/mindmapPreviewSelection.test.ts` 2 例（jsdom + npm Pele），覆盖副本子节点/副本根的序号、同名 `data-id` 两组、根节点定位与未知 id；全量 **472 例 / 38 文件**。`main.js` **459,989 B** / `AA5048941DE6B885866A299B5C1F90A7619B23BF59627142B099E3B49F082F02`；`styles.css` **58,388 B** / `DB9F8D8E44DB07595EBD868BC0F8745BE723E0194AF302C8F947D7C2F400B88F`；manifest **402 B** / `C611F9727BFF2765F171EFCBFC927BA6A1CF2151F235D78C837FF8C5B698F1C7`。已部署 `E:\test`，旧部署备份 `_backup/test-vault-0.18.1`。
- **宿主验收**：0.18.1 先复现“选中副本子节点却高亮第 1 个（原节点）”；0.18.2 同一场景 `copyIndex 4 / origIndex 1`，两边都是“构建工具”，选中原节点时回第 1 个，测试笔记未保存、仍 356 B。
- **边界**：只修预览高亮；源码里的重复标签/重复 `data-id` 仍在，若以后要稳定唯一 id 需单独评审改写 prefix 的影响。多行粘贴由 0.18.3 补上；方向键导航、Alt+↑/↓ 仍未做。

---

## 43. 0.18.3 的 mindmap 多行粘贴（缩进层级、空行/注释/列表前缀/形状前缀映射、子分支追加、宿主粘贴与保存验收）。

- **版本 0.18.3（重建摘要）**
- **行为**：把多行剪贴板文本粘贴成**所选节点的子分支**，追加到现有子级之后，当前节点文字不覆盖，选中移到第一个粘贴节点；单行粘贴保持浏览器原生输入。
- **映射**：缩进决定层级（tab=4，先减去所有节点行最小缩进，再按相对缩进栈挂到前一个节点，输出用当前 `doc.unit`）；空行忽略；`%%` 注释附着下一个节点、末尾注释附着最后节点；`::icon(...)`/`:::class` 附着前一个节点；Markdown 列表前缀与 `1.`/`1)` 去掉；`前缀[标签]`/`前缀((标签))`/`前缀{{标签}}` 保留 prefix 与形状，只有“前缀不含空白”才按 Mermaid 形状解析；首行 `mindmap` 跳过。
- **实现**：`src/mindmapModel.ts` 新增 `pasteOutline(doc,parentId,text)` 与 `PasteOutlineResult`，内部 `visualIndent`/`stripPastedMarker`/`parsePastedNode`；`src/mindmapModal.ts` 在每行 input 监听 `paste`，剪贴板非空行 <2 时放行原生输入，否则 `preventDefault()`、提交当前文字编辑并追加子树；工具栏下有 `.pg-mm-paste-hint`。
- **测试/构建**：新增 `tests/mindmapPaste.test.ts` 8 例，覆盖缩进/列表/tab/空行/复选框/形状前缀/`%%` 与 `::icon` 附着/跳过 `mindmap`/粘到根/无结果不改源；全量 **480 例 / 39 文件**。`main.js` **464,567 B** / `F0E4DB9449E310DC3DD141BBB145F39F0437F179A98ADE9AE6D93DCD4F45316D`；`styles.css` **58,493 B** / `8D2072930776ABA15B24760EE50625C300E2D86990138CB65C70685DACADFD80`；manifest **402 B** / `A4D3B5C21C54569E3F4FF7D5CA018003C1ACCA0E8AF19B8B25BB7753C79A74EB`。已部署 `E:\test`，旧部署备份 `_backup/test-vault-0.18.2`。
- **宿主验收**：`_probe-mindmap-paste.md` 在“前端”行粘贴六行（`%% 分支说明` / `- 小程序[小程序]` / 子项注释 / 微信 / 支付宝 / `- 移动端`），事件被 preventDefault，大纲新增“小程序（微信、支付宝）/ 移动端”作为前端子级，注释进入源码但不成为节点；保存后层级与注释位置符合预期。
- **边界**：只追加为子级，不提供“替换当前分支/插入为同级”；缩进按文本列数，不读 Markdown 列表层级；不承诺 frontmatter/完整 Mermaid 源码粘贴；宿主用合成 ClipboardEvent，未测真实系统剪贴板/触控，撤销沿用现有历史但未单独点验。

---

## 44. 0.18.4 的 mindmap Alt+↑/↓ 同级移动（只拦单独 Alt、普通方向键留给光标、repeat 忽略、合成与真实按键验收）。

- **版本 0.18.4（重建摘要）**
- **触发**：焦点在思维导图节点输入框内，单独按 Alt+↑ / Alt+↓ 在**同一父级内**换位；普通方向键仍移动文本光标，Alt+Shift/Ctrl/Meta 组合与按住 `repeat` 都不处理。
- **判定**：新增 `src/editor/mindmapShortcuts.ts` 的 `siblingMoveDirection(key, modifiers)`，只对 `ArrowUp/ArrowDown` 且 `altKey && !ctrlKey && !metaKey && !shiftKey && !repeat` 返回 `-1/1`，其余返回 `null`。纯函数，便于把“输入框光标优先”的边界固定下来。
- **移动的是焦点节点**：`moveSelected(direction, id = this.selected)` 接受事件来源的节点 id，避免 input 还聚焦、`selected` 未同步时移错节点；移动后 `afterEdit(id)` 标脏、压历史、恢复焦点。
- **界面**：工具栏下增加第二行提示 `Alt+↑/↓ 移动同级；单独方向键仍在输入框内移动光标。`，中英文同步。
- **测试**：新增 `tests/mindmapShortcuts.test.ts` 5 例，覆盖 Alt 映射、普通方向键、Ctrl/Meta/Shift、repeat、非方向键；全量 **485 例 / 40 文件**。
- **构建**：`main.js` **465,534 B** / `7726B0DC120477FC1CB9E789FADD0F747E2CD8D7A9C9854CE8BDDA3F1B937267`；`styles.css` **58,493 B** / `8D2072930776ABA15B24760EE50625C300E2D86990138CB65C70685DACADFD80`；manifest 402 B；已部署 `E:\test` 并校验哈希。
- **宿主验收**：`_probe-mindmap-alt.md` 6 节点，合成事件下 Alt+Down 把“前端/后端”换位并保持焦点、Alt+Up 恢复；普通 ArrowDown、Alt+Shift+Down、repeat 都不移动，根节点 Alt+Up 不变，撤销恢复原顺序。真实键盘用 `AttachThreadInput` 抢回前台后 `SendKeys` 触发 Alt+Down/Up，顺序同样换位并恢复。
- **边界**：不支持方向键导航（在节点间移动焦点）；repeat 被忽略，长按不会连续移动；真实键盘只点验 Alt+Down/Up 各一次，未覆盖 IME 组合输入、不同键盘布局、真实触控；测试笔记未保存。

---

## 45. 0.19.0 的 timeline 方向（自动/LR/TD）与保真兜底（accTitle/内部注释/未知方向退源码、kanban acc 旁路、宿主验收）。

- **版本 0.19.0（重建摘要）**
- **方向字段**：`TIMELINE_SPEC` 顶部新增“方向”下拉：自动（默认） / LR（从左到右） / TD（从上到下）。显式 LR/TD 写回首行；自动保留源码原来的 `timeline`，不额外补方向。
- **回退边界**：只接受 `timeline`、`timeline LR`、`timeline TD`；`timeline sideways` 等未知方向退回源码。含 `accTitle`/`accDescr` 或内部 `%%` 注释的 timeline 也退回源码，因为当前模型无法安全往返这些行。
- **kanban 旁路**：解析时跳过 `accTitle`/`accDescr`，不再把它们当成卡片；遇到这类行仍走源码回退。
- **实现**：`src/formSpec.ts` 增加 direction 字段与首行生成；`src/editCapability.ts` 的 `FORM_ADVANCED_SYNTAX` 对 timeline 保留注释参与检测，并把匹配对象改成 `entry.text.trim()`，缩进的 `accTitle` 不再漏判。
- **测试/构建**：新增 formSpec 3 例、editCapability 2 例；全量 **489 例 / 40 文件**，tsc 干净。`main.js` **466,967 B** / `C0ED88821AFE657923E82734EE0C9FF457CCB5398999C7F4EB5325375EA4172B`；`styles.css` **58,493 B** / `8D2072930776ABA15B24760EE50625C300E2D86990138CB65C70685DACADFD80`；manifest 402 B / `007BB45F0E87051388BE3606984973CAF690240C574D13907824BC18EF0983F8`。已部署 `E:\test` 并校验哈希。
- **宿主验收**：`_probe-timeline-019.md` 第一块 TD 预览纵向（viewBox 528×236，日期 x 固定、y 递增），改标题后首行仍 `timeline TD`；第二块 LR 保存后首行 `timeline LR`，重开回显 LR，切回自动后首行 `timeline`；无修改直接保存，文件 SHA256 前后一致；`accTitle`、内部注释、kanban `accTitle` 三块都打开源码面板并提示。截图 `_probe/timeline-019-td.png`、`_probe/timeline-019-form-td.png`。
- **边界**：timeline 内部注释仍不能进表单；方向只支持 LR/TD/自动；真实触控、IME 未覆盖。

---

## 46. 0.19.1 的窄窗属性栏避让、mindmap after 落点线、flowchart 源码定位高亮（三项宿主验收与边界）。

- **版本 0.19.1（重建摘要）**
- **窄窗属性栏避让**：`src/editor/modal.ts` 的同一断点 resize 不再直接 return；属性栏 open 时延迟 `fitSelectionAroundInspector(true, true)` 重算。`refresh()` 在 selection 原因、属性栏 open、非 wide 布局下也走同一条 refit；refit 不覆盖首次打开的 pan 备份，关闭面板仍能恢复。
- **mindmap after 落点线**：新增纯函数 `lastVisibleInSubtree(doc, id, collapsed)`，沿可见子树找到最后一个节点。dragover 的 after 标记从目标行移到该行，并用目标输入框左边界减 marker 行左边界写 `--pg-drop-left`，线缩进到最终层级；inside 仍用整行虚线框 + 左侧内阴影。drop 仍调用 `moveNodeRelative(..., "after")`，模型不变。
- **flowchart 源码定位高亮**：`src/editor/drawer.ts` 在 textarea 后加只读 `.pg-code-focus-line`，按 anchor 的起止行、padding 与 lineHeight 定位；输入、关闭抽屉或 typing 时隐藏，textarea 滚动时重定位。选区、光标与保存逻辑不变，高亮层 `pointer-events:none`。
- **测试/构建**：`mindmapMoveRelative` 7 例（新增 2 例覆盖子树最后可见行与折叠边界）、新增 `drawerFocusLine` 2 例。全量 **493 例 / 41 文件**，tsc 干净。`main.js` **470,836 B** / `78CE64F0ACC6843AAF8F863EA28C14BA5EFD538798C7FE11700236406CA1B61D`；`styles.css` **59,234 B** / `2A78914EF6DD0FF430B0FA27FCB096E04B072FBEAA5C486BEEEA617E0200001B`；manifest 402 B / `72825E7BBCA67278E382C100D6B6DA7E398D8227D026628E5A8BD21C5A8DBCD3`。已部署 `E:\test`，三文件哈希一致；reload 前先 `await app.plugins.loadManifests()`。
- **宿主验收**：600px narrow 属性栏打开时选中节点 C 右边界 248.4 < 面板左边 268.4；切选 A 后 `overlap:false`，500px tiny 与 450×620 也完全可见。mindmap 把“文档”拖到“前端”下沿，落点线出现在最后可见行“测试”下沿、`--pg-drop-left:60px`，放下后文档在整个前端子树之后，撤销恢复。flowchart 选中边 A→B2 时 textarea 选区 66–76（第 5 行），未聚焦时高亮条 `startLine:"4"`、3px 左条 + 15% 蓝底。截图 `_probe/narrow-refit-0191.png`、`_probe/mindmap-drop-after-0191-fixed.png`、`_probe/source-band-0191-final.png`。
- **边界**：窄窗只测 600/500/450 三档；mindmap 真实鼠标拖拽仍只验合成 drag 事件；源码条只覆盖 anchor 起止范围，不解析跨多行节点定义。不改 Mermaid 源码模型、保存/撤销契约与图表类型。

---

## 47. 0.19.2 的源码定位条软换行修复（镜像测量、滚动居中）、140ms 淡入与 reduced-motion、mindmap 子级投放内阴影（复现数字与宿主验收）。

- **版本 0.19.2（重建摘要）**
- **复现**：6 行长链流程图第 2–5 行每行 50–70 个中文字符。选中 D→E 时旧条 top 722.6，镜像实测目标行 top 786（delta -63.4px）；目标行软换行后 35px，旧条只有 20.15px；滚到底部时旧条完全移出 textarea。
- **镜像测量**：`src/editor/drawer.ts` 不再用“逻辑行号 × lineHeight”，而是复制 textarea 的字体、字距、行高、缩进与 `pre-wrap` 规则到离屏 div，用 span 包住目标逻辑行量 `offsetTop/offsetHeight`；band 的位置和高度都用这组值。`focusSelection` 的居中滚动也用同一组值，软换行下的第二行不会被裁。
- **为什么没换 CodeMirror**：独立视图会引入 focus、选区、IME、undo、关闭生命周期的新风险；镜像约 40 行，保留原 textarea，输入/保存/撤销契约不变。
- **淡入**：`pg-focus-line-in 140ms ease-out`；`prefers-reduced-motion: reduce` 下 `animation: none`。
- **mindmap**：子级投放从纯 hover 背景改成 7% accent + hover，保留 3px 左条并加 1px accent 内描边；落点判定、autoExpand 与模型不变。
- **测试/构建**：`drawerFocusLine` 3 例（新增软换行测量）、`uiTokens` 14 例（淡入 + drop tint）；全量 **495 例 / 41 文件**，tsc 干净。`main.js` **474,077 B** / `F5D2C95E6917155E44DD201F73A026E8D81A5B15A2A1829981EC772FB353E07D`；`styles.css` **59,545 B** / `A921DC87AFD16485FDD661464111CB9EECF53695F20B93428FC904A5C4677470`；manifest **404 B** / `34ACF362EF0EF63C63C5AB868425A8C79CA48C827EA49D06367FCADCBA42C836`。已部署 `E:\test`，三文件哈希一致。
- **宿主验收**：D→E 修复后 band 705–740、height 35、镜像 delta 0，`scrollTop=109`；窄抽屉 clientWidth 234 时 band 宽 210、height 55、delta 0；手动滚回顶部 band 同步下移 113px；no-preference 下淡入 0.14s、宿主 reduced-motion 下 none；深色 15% 蓝底 + 3px 蓝边。mindmap inside 连续 4 次 dragover 稳定，7% 背景 + 1px 内描边。截图 `_probe/softwrap-fixed-0192-v2.png`、`_probe/softwrap-fixed-dark-0192.png`、`_probe/mindmap-inside-0192.png`。
- **边界**：已选中后只缩窄抽屉、不重新选择时，条会重测宽度但不会自动重居中，底部可能被裁约 13px；根因是抽屉固定高度 + `overflow:hidden`，而 `scrollTop` 未随软换行后的条高同步，后续按需做最小滚动调整，不用 `scroll-margin`/`contain:layout`/宽度阈值。真实鼠标拖拽/触控、IME 未重跑，已列入 HANDOFF §47.6 的后续 P2/P3。测试笔记未保存，可留样例。

---

## 48. 0.19.3 的源码定位条自动纵向避让（160ms 防抖、最小滚动、超高范围锚定起始、拖动/用户滚动不抢）。

- **版本 0.19.3（重建摘要）**
- **边界规则**：定位范围本身高于 textarea 可视高度时无法完整展示，固定显示范围起始处，避免上、下越界调整来回拉扯；用户主动滚动或拖抽屉高度期间不抢滚动。
- **纯函数**：新增 `src/editor/focusLineScroll.ts` 的 `focusLineScrollTop()`，按 `scrollTop/clientHeight/padding/contentTop/height/maxScroll` 返回最小调整；完整可见返回 `null`，超高范围直接取 `clamp(contentTop,0,maxScroll)`，其余只处理上/下越界并夹取。
- **drawer 接入**：窗口/抽屉宽度变化后 160ms 防抖重测；拖动抽屉期间不 settle，`pointerup/pointercancel` 后按需调整；textarea `scroll` 只更新时间戳并重绘，不反向改 `scrollTop`；`focusSelection` 的居中滚动也按 viewport 计算，超高时滚到范围起始。
- **测试/构建**：新增 `focusLineScroll` 7 例；全量 **502 例 / 42 文件**，tsc 干净。`main.js` **477,249 B** / `2F2057193C0C90DDBFA10667B3B49CB7D5EB2F2BAAA9FC9DED97294E2B4667EA`；`styles.css` **59,545 B** / `A921DC87AFD16485FDD661464111CB9EECF53695F20B93428FC904A5C4677470`；manifest **403 B** / `5107D53ACFFE85860099286CFE36D6D1E22C11575081E737AFF15E6BD533A495`。已部署 `E:\test`，三文件哈希一致。
- **宿主验收**：正常选 D→E 时 band 702–737；modal 缩到 600px、textarea clientWidth 517→314 后 scrollTop 自动 112→132.5，band 701.5–736.5 完整可见。超高范围图在 400px 下 band height 176 > viewport 84，contentTop=scrollTop=43，band top 锚定 textarea top + padding 8，底部越出但不再上下调整。
- **边界**：只处理纵向滚动；用户主动滚动后 200ms 内不自动调整；拖抽屉只覆盖 pointer 事件，真实触控/IME 未重跑；不改 Mermaid 源码、保存/撤销契约与图表类型。

---

## 49. 0.19.4 的 P2 修复（区分程序化滚动与用户滚动意图、滚轮/触控/指针/键盘才标记用户、宿主回归与边界）。

- **版本 0.19.4（重建摘要）**
- **P2 根因**：0.19.3 的 textarea `scroll` 监听无条件写 `lastUserScrollAt`，但 `sync(true)` 的自动居中和 `settleFocusLine()` 的最小滚动也直接写 `area.scrollTop`，同样触发 `scroll`。选中节点后 200ms 内缩窄窗口时，延迟的 settle 可能把这次程序滚动误判成用户滚动并跳过避让，定位条仍可能被裁切；§48.4 没覆盖这个紧邻选择的时序。
- **宿主复现**：`_probe-softwrap-0192.md` 选中 D→E 后立即 600→500 + resize，等 340ms 仍是 scrollTop 173、band 721–776、area 662–766.5、`bandVisible:false`；再 resize 一次才到 190 / 704–759 / 可见，证明第一次 settle 被跳过。
- **为什么不做 expected 值匹配**：曾记录 expectedProgrammaticScrollTop 再比对，宿主仍失败；布局变化本身也会触发 `scroll`，无法可靠反推“这次是谁滚的”。最终改成只认明确用户输入。
- **实现**：新增 `src/editor/scrollIntent.ts`（`markUser()` / `lastUserAt` / `isRecentUser(200ms)`）；`drawer.ts` 的 `scroll` 只调 `positionFocusLine()`，在 `wheel`（passive）/ `touchstart`（passive）/ `pointerdown` / `keydown` 时才标记；`applyScrollTop()` 只 clamp 后赋值，不再登记预期值。
- **测试/构建**：新增 `scrollIntent` 1 例；`drawerFocusLine` 增至 4 例（scroll 不算用户、wheel 才算）。全量 **504 例 / 43 文件**，tsc 干净。`main.js` **477,964 B** / `BF8683979A182227E9DF3AB0BF3532BA4D5F4B336779AB0C4B7F3B43C9ADA1F8`；`styles.css` **59,545 B** / `A921DC87AFD16485FDD661464111CB9EECF53695F20B93428FC904A5C4677470`；manifest **403 B** / `847330BAD4700B093CBFE73A6400B3C7F2CD014A5AE908E8A403C2C2EB89A297`。已部署 `E:\test`，三文件哈希一致。
- **宿主验收**：选中 D→E 后立即 600→500 + resize，等 340ms：scrollTop 190、scrollHeight 318、clientWidth 214、band 704–759、`bandVisible:true`；手动滚轮 + scrollTop 80 后再缩到 450，scrollTop 仍 80，未被 settle 抢回。
- **边界**：用户输入后 200ms 保护窗保留；“明确输入”只覆盖 wheel / touchstart / pointerdown / keydown，真实触控板惯性、IME 与所有平台键盘布局未重跑；不改 Mermaid 源码、保存/撤销契约与定位条几何。

---

## 50. 0.19.5 的 timeline 纯时期保真（事件留空写 period、补充单独填写时的占位规则、宿主验收与边界）。

- **版本 0.19.5（重建摘要）**
- **缺口**：Pele 的 timeline 用单独一行 `2023` 表示 period，用 `2024 : 事件` 表示事件。旧表单生成时用 `row.text || "事件"` 兜底，用户只改标题或其它行，原来的 period 会被写成 `2023 : 事件`，语义从“只有时间的节点”变成事件。
- **实现**：`D:/AIH/OAI/pele-editor/src/formSpec.ts` 的 timeline 行生成先取非空 `text` / `extra`：两者都空只写日期；有事件保留 `日期 : 事件`；只有补充没有事件时写 `日期 : 事件 : 补充`。行字段提示同步说明“事件留空时写为只有时间的节点（period）”。
- **不变**：方向字段、`accTitle`/`accDescr` 与内部 `%%` 注释回退、保存/撤销契约、其他图表都不动。
- **测试/构建**：`formSpec` 新增 2 例（裸时期往返 + Pele `parse()` 不抛；只有补充时保留事件占位）。全量 **506 例 / 43 文件**，tsc 干净。`main.js` **478,449 B** / `BFE40BCBD0BA581298A958E84D37CF45AD5A46AAE841B113FDB878429BFA6E52`；`styles.css` **59,545 B** / `A921DC87AFD16485FDD661464111CB9EECF53695F20B93428FC904A5C4677470`；`manifest.json` 403 B / `B2A6715880A9084189063194005603EC5FDD2D30CAB67FF288B626F1E070D22D`。已部署 `E:\test`，三文件哈希一致。
- **宿主验收**：`E:/test/_probe-timeline-period.md` 第一块含 `2023`、`2024 : 立项`、`2025`；只改标题保存后两个裸时期仍是裸行，没有被写成 `2023 : 事件` / `2025 : 事件`；预览 `svg.pele.pele-timeline` 文本为 `阶段验收 0.19.5 早期 2023 2024 立项 后期 2025`。
- **边界**：没有新增“时期/事件”类型列，用“事件留空”表达 period；通用表单仍会规范化缩进与区域顺序，不承诺未改保存逐字节相同；只有补充没有事件时仍写“事件”占位。

---

## 51. 0.19.6 的甘特多标签编辑（行内复选面板、保序去重、只改目标行、两段 Esc、宿主验收与边界）。

- **版本 0.19.6（重建摘要）**
- **缺口**：0.19.5 的标签单元格是单选（`src/dataEditors.ts:554-565`，只取 `row.tags?.[0]`，change 时替换成 `[select.value]`）。源码里的 `done, crit` 在表单里只显示 `done`，改成 `active` 保存后 `crit` 被静默丢弃。Pele 的 `D:/AIH/OAI/_pele/src/diagrams/gantt/db.ts:162-164` 会连续应用多个标签，`done/active/crit/milestone/vert` 是独立布尔；parse/serialize 本来就保留全部标签，缺的只是表单编辑层。
- **实现**：`src/dataModel.ts` 新增 `normalizeGanttTags`（trim/小写/合法/去重保序）、`toggleGanttTag`（非法忽略，有则删无则追加）、`ganttTagLabel`（空 `—`、单个标签、多个 `首个 +N`）。`src/dataEditors.ts` 把标签下拉换成按钮 + 行内 `.pg-tag-editor` 复选面板（5 个 checkbox，change 调 `toggleGanttTag`、刷新按钮并 `touch()`）；点面板外关闭，`renderTable/buildBody/onClose` 清面板。标签按钮有 `aria-haspopup`/`aria-expanded` 和完整 title。
- **Esc 分层**：document/panel 的 keydown 都抢不到 Obsidian Modal 的 scope，最终覆盖 `DataEditorModal.onEscapeKey(event)`：面板开时 `preventDefault()` 只关面板，否则 `this.close()`。宿主验证第 1 次 Esc 只关面板、第 2 次关表单；点面板外也只关面板。
- **测试/构建**：新增 `tests/ganttTags.test.ts` 5 例（normalize/toggle/label/parse+serialize 保留 `done, crit`）。全量 **511 例 / 44 文件**，tsc 干净。`main.js` **482,468 B** / `FDD06E3633FFA3D2F1B2B502DE9CF243FA1539DC032F813DD293C453525704E1`；`styles.css` **60,323 B** / `28C11FD9DCBB2C979CFDD95450A930A4E75CE45590D663F0A5F75690A827DA70`；`manifest.json` **403 B** / `BC326875CED26CAF776F9195DFB119AD48FB139BEE9FFDC3C7BA9460DEABBE87`。已部署 `E:\test`，三文件哈希一致；旧部署备份 `_backup/test-vault-0.19.5`。
- **宿主验收**：`_probe-gantt-tags.md` 第一块 `完成关键 : done, crit, t1, 2026-11-01, 2d`、第二块 `进行关键 : active, crit, t2, 2026-11-03, 2d`；按钮回显 `done +1` / `active +1`，title 为完整列表；第一行勾选 milestone 后按钮 `done +2`，保存只改该行为 `完成关键 :done, crit, milestone, t1, 2026-11-01, 2d`，第二行未动；重开回显 `done +2` / `active +1`。截图 `_probe/gantt-tags-0196.png`。
- **边界**：标签组合仍是 Pele 原生语义，多个布尔同时生效时颜色/状态优先级由 Pele 决定；插件只保证不丢标签。面板是编辑器 UI 状态，不写源码、不进撤销历史；未重跑真实触控、IME 与其他图表。

---

## 52. 0.20.0 的插件身份迁移与 Excalidraw 桥接（旧设置带入/停用旧版、统一导出、Mermaid 原生与 SVG 两路、目标画布选择与写入前复核、宿主验收与边界）。

- **版本 0.20.0（重建摘要）**
- **身份迁移**：插件 id `pele-visual-workbench`，显示名「Pele 可视化工作台」，作者 ZZI。首次加载若新版 data 为空，会先核验旧 `pele-editor/manifest.json` 是否属于本项目（id 为 `pele-editor` 且 author「本地构建」或 name「Pele 结构编辑器」）；只有核验通过才读取旧 `data.json` 并提示“已从旧版 Pele 结构编辑器带入设置”，旧版仍启用时再停用旧 id、把新 id 写回 `community-plugins`，避免两个入口同时生效。同 id 的上游 Pele Editor 不迁移、不停用。旧 id 的命令/快捷键需重新绑定。
- **统一导出**：流程图、思维导图、数据表单、通用表单、源码面板的“导出”都复用 `showExportMenu()`，菜单末尾固定加 Excalidraw 两项；读取的是点菜单时的当前草稿，不依赖上一次预览是否成功。
- **Mermaid 原生路径**：调用 Extras 的 `addMermaid(source)`，成功时插入框/文字/连线等独立元素；Git graph 等返回整图时插入 image 并明确提示“已作为图像插入”。
- **SVG 元素路径**：用 Pele 对当前草稿重新渲染自包含 SVG，默认透明背景，调用 `importSVG()` 后插入；成功提示可能被 Excalidraw 近似处理。
- **目标画布**：只列已打开且可编辑的 Excalidraw；active 优先，同一文件多分屏按路径去重；0 个提示“请先打开一个 Excalidraw 画布”，1 个直接写，多个先弹选择。写入前复核 leaf/view/path/只读，转换耗时后目标关闭或切换会取消并提示。
- **测试/构建**：新增 `tests/excalidrawTargets.test.ts` 6 例、`tests/migration.test.ts` 5 例；全量 **522 例 / 46 文件**，tsc 干净。`main.js` **499,393 B** / `7621563FF03A6B7F968A9ABE6474ECCFE6536E0EE7840327B9691A5AF0EF6088`；`styles.css` **61,464 B** / `6936FF8C40809A9747AF0AED10001653FAAE9833C89E2B7433C8BB3209CB15F7`；`manifest.json` **466 B** / `D62D7CD3CA9DC5EE0AA31CEEBDBAFC2C3DD4A4BA9BC2075E315F944DC510F83F`。已部署 `E:\test\.obsidian\plugins\pele-visual-workbench`。
- **宿主验收**：旧版启用状态下启用新版后，新版 enabled、旧版 disabled，设置带入；flowchart 原生路径 8 元素（3 rectangle + 3 text + 2 arrow，绑定关系正确）；xychart 先改标题再点 SVG，插入 35 元素且柱/文字独立、中文保留；gitGraph 返回 1 个 image；普通 kanban 与回退源码 kanban 入口可用；多画布选择、同文件多分屏去重（3 leaf 列 2 项）、0 画布、目标关闭竞态、Extras 缺失都通过；flowchart 插入后 undo 460→452 并重开仍 452，SVG 路径也可撤销。
- **边界**：只写已打开画布，不创建/切换文件；不反向写回 Mermaid；整图回退时不可拆成节点；SVG 外观是 Excalidraw 近似；真实用户 Ctrl+Z 的合成事件无法作为证据（Excalidraw 不处理 untrusted 事件），撤销结论来自 `api.history.undo()` + 重开；触控、Excalidraw 深色/多窗口与实际鼠标全流程未覆盖。

---

## 53. 0.20.1 的发布前四项修复（并发目标隔离与串行、旧版身份核验、当前草稿导出、皮肤作用域）。

- **版本 0.20.1（重建摘要）**
- **P1 并发发送**：`sendToExcalidraw` 选目标后走 `sendToTarget`；有 `getAPI(view)` 时按 view 取独立 Automate 实例，同一画布路径进 `queueCanvasWrite` 串行，写入前仍复核 leaf/view/path/只读。两个目标并发时 A 的 `addMermaid` 被挂起、B 先完成，A 的内容不会写进 B。旧版 Excalidraw 没有 `getAPI` 时退回全局实例，并用 `__pele_excalidraw_global__` 串行所有画布。
- **P2 迁移身份**：`isOurLegacyManifest()` 要求旧 manifest 的 id 为 `pele-editor`，且 author 为「本地构建」或 name 为「Pele 结构编辑器」；不满足就既不读旧 data，也不停用。宿主临时把旧 manifest 换成上游 `Pele Editor` / `Alex Hallajian` 后重载，新版启用、旧版仍启用，确认未误停。
- **P2 导出当前草稿**：`snapshotOf()` 不再优先捕获已挂页面的 `svgEl`；PNG/SVG/复制 PNG/PDF 都按 `ctx.source` 调 `captureFromSource`。源码、思维导图、通用表单的 200–240ms 预览防抖不再影响导出；当前草稿无法渲染时由导出流程报错。宿主在 XY 表单把标题改为“新标题 0201”后立即导出 SVG，文件含新标题、不含旧标题。
- **P3 皮肤作用域**：`captureFromSource(pele, source, scope)` 会把 `scope` 上的 `pele-skin-*` 复制到离屏 host；五个导出入口都传 `scopeEl: this.modalEl`。宿主 `ink` + `editor` 作用域下导出的 SVG 同时含标题、`#111111` 前景与皮肤背景。
- **测试/构建**：`excalidrawBridge` 3 例（getAPI 实例隔离、同画布串行、旧版全局锁）、`exportSnapshot` 2 例（当前草稿、皮肤作用域）、`migration` 重写；全量 **530 例 / 48 文件**，tsc 干净。`main.js` 502,696 B / `BEA87539D8AA6C27FD823E375C816AF7CB71124C0B54B18AFC8C9574EBC22C1D`；`styles.css` 61,464 B / `6936FF8C40809A9747AF0AED10001653FAAE9833C89E2B7433C8BB3209CB15F7`；`manifest.json` 466 B / `2E0B52B7E638E89068B724EF1FE8569BF554D59FD2FF5B5A8075D24FAE7D6911`。
- **边界**：宿主已确认 `ExcalidrawAutomate.getAPI` 存在且每次调用返回独立实例；跨画布 UI 并发仍由 jsdom 单测覆盖，未在宿主复现。旧版 Excalidraw 无 `getAPI` 时只能全画布串行。迁移身份只按 id + author/name 两个特征核验，若本项目未来自定义 author/name 需同步更新判定。

---

## 54. 0.20.2 的写入时序与实例释放（`validateBeforePublish` 发布前复核、独立 Automate 实例 `destroy()`、失败路径测试、宿主证据与边界）。

- **版本 0.20.2（重建摘要）**
- **P2 发布前复核**：0.20.1 在 `addElementsToView()` 前复核，但 Excalidraw 2.29.4 会先异步处理文本再更新画布。0.20.2 改走 `view.addElements({ ..., validateBeforePublish })`，把 `assertTargetUsable()` 放进回调；回调在文本解析后、`updateScene` 前同步执行，目标关闭/换文件/只读时抛错，Excalidraw 不发布。旧版 Excalidraw 没有 `view.addElements` 时退回共享 `addElementsToView()`，仍保留写入前复核。
- **P3 实例释放**：`acquireAutomate(view)` 返回 `{ ea, owned }`；有 `getAPI` 时 `owned:true`，旧版共享实例 `owned:false`。`sendToTarget()` 在 `finally` 中只对 `owned` 实例调 `destroy()`，成功、转换失败、发布拒绝都不会留下转换元素/图像。
- **测试**：`tests/excalidrawBridge.test.ts` 的 FakeView 在 `addElements()` 中依次执行 `beforePublish`、`validateBeforePublish`、计数写入；新增“进入写入后、发布前目标失效”与“转换失败也释放实例”2 例；全量 **532 例 / 48 文件**，tsc 干净。
- **构建产物**：`main.js` 503,514 B / `BFED8D093B03FA598AEB36298C9C04C98CAD4D75C7EECB6489FE0F95193B0CAD`；`styles.css` 61,464 B / `6936FF8C40809A9747AF0AED10001653FAAE9833C89E2B7433C8BB3209CB15F7`；`manifest.json` 466 B / `CA35990EC0D2727CCEA0E201646D8A18EF0D9B9D0E53C2033AF5DC3ADF300D49`。已部署 `E:\test` 并 reload。
- **宿主证据**：宿主 0.20.2、`typeof view.addElements === "function"`；P2 在发布回调中把 `viewModeEnabled=true`，结果场景 **452→452**、`wrote:false`、Notice 为“目标画布已关闭、切换或变为只读，本次插入已取消。”；P3 连续两次 Mermaid 发送得到 `created:2 / destroyed:2`。
- **边界**：当前 Excalidraw 没有 `view.addElements` 时只能走共享实例回退；`destroy()` 只释放 `getAPI` 创建的实例，旧版共享实例由 Excalidraw 管理。真实用户键盘 Ctrl+Z 仍受合成事件限制，撤销证据以 `api.history.undo()` + 重开为准。

---

## 55. 0.21.1 的四组 16 色短路线与预设保存（整条色带采样、16 节点逐色、Pie/XY 8 色、完整 stop 反转/保存、Obsidian 命名弹窗、Pie 同行 title 修复、宿主证据与边界）。

- **版本 0.21.1（重建摘要）**
- **目标**：在现有首尾色序列之外，给 flowchart / Pie / xychart 提供四组 16 色短路线：紫黄夕阳（violet-sunset）、蓝橙时刻（blue-orange）、粉紫微光（pink-glow）、青柠清晨（lime-morning）。源码仍写固定 HEX，不做 CSS 渐变或自定义色标编辑器。
- **采样**：16 节点逐色使用原始 16 HEX；其它数量按位置 i * 15 / (N - 1) 均匀采样整条色带并保留首尾，落在色标上返回原始 HEX，否则相邻色标沿 OKLCH 短色相路线插值；N=1 返回首色。Pie / xychart 固定采样 8 色并保留首尾。多色预览与实际离散应用共用 seriesColorsFromStops。
- **反转与保存**：反转会反转完整 stops 数组，不再只交换首尾；seriesColorsFromStops 对“节点数 = 色标数”直接返回原数组，避免插值漂移；ManagedSeries.stops 与预设保存都保留完整 16 色，两色旧格式仍按首尾插值。
- **宿主修复**：Obsidian 的 window.prompt() 会直接抛 “prompt() is not supported.”，导致“保存为色序列预设”静默不可用。0.21.1 新增 src/editor/namePrompt.ts，用 Obsidian Modal + Setting 取名、Enter 提交、空名取消；颜色预设与色序列预设都改走它。
- **Pie 保真**：顺带修复 pie title 八段占比 这类同行标题在 Pie 表单打开再保存时丢失的问题；parsePie 现在先取 pie 后文本，识别同行 title 与 showData，并保留不相关内容。
- **测试/构建**：新增 tests/colorRoutes.test.ts 10 例、tests/dataEditors.test.ts 同行 title 2 例；全量 **544 例 / 49 文件**，tsc 干净。main.js **513,117 B** / DB7936E882DD8DDF9F4EC2625916C2E5B100304B4EC52ED11B97F809736CF83B；styles.css **61,464 B** / 6936FF8C40809A9747AF0AED10001653FAAE9833C89E2B7433C8BB3209CB15F7；manifest.json **465 B** / 9FE99E6896EDEBE4A878EEFF9A2E3F6992FC448F7BBC24A24E5FBE6193187312。备份 _backup/test-vault-0.21.0，三文件已部署 E:/test，宿主 0.21.1 enabled。
- **宿主证据**：Flow 16 节点渲染逐色等于四组预设，紫黄首 #9383ca 末 #f6e9bf；紫黄 min 对比 4.98、A16 13.6，蓝橙 6.34、青柠 7.18；粉紫反转后 A1 #8e7ad8、A16 #f7b5cd。Pie 四组均写入 pie1–pie8，青柠渲染 8 个 path.pele-slice 为 rgb(66,189,178)…rgb(244,237,175)，标题“八段占比”保留。XY 8 系列四组分别写入 8 色 plotColorPalette，渲染 8 根柱逐色一致；单系列只使用第 1 槽。预设保存弹窗成功写入 16 个 stop 到 data.json，色块 title 为“16 色 · #42bdb2 → #f4edaf”。导出 SVG 保留全部 16 个 RGB fill，PNG 3× 为 6327×192；Pie PNG 1200×1056、XY PNG 2100×1500 均正常。
- **边界**：16 色短路线相邻色标差异较小，适合表达顺序/渐变语义，不适合需要强区分的分类；Pie 的 8 个浅色扇区在浅色主题下相邻对比有限，但百分比与图例仍可读。演示色带仍是固定 HEX，不随皮肤变化；未改纸感/墨线/石板/暖砂皮肤。

---

## 56. 0.21.2 移除旧四组内置两色预设（内置只留四组短路线、旧数据兼容读取、宿主预设列表证据与边界）。

- **版本 0.21.2（重建摘要）**
- **目标**：按用户要求把 Outrun / Sunset / Flame / Iceberg 四组内置两色预设从色序列列表移除；内置只保留紫黄夕阳 / 蓝橙时刻 / 粉紫微光 / 青柠清晨四组 16 色短路线。
- **实现**：`BUILTIN_SERIES_PRESETS` 改为 `[...COLOR_ROUTE_PRESETS]`；设置页说明改为“内置色序列只有四组 16 色短路线……旧的两色序列若已保存在设置里仍可读取”。
- **兼容**：只删内置列表，不删除设置、不迁移用户数据。旧两色预设仍按 `{first,last}` 读取：`seriesPresetStops` 返回规范化小写首尾，`seriesColors` 仍按两色插值，`cleanSeriesPreset` 仍接受。
- **测试/构建**：`tests/colorRoutes.test.ts` 改为断言四个旧 id 不在内置列表、且字面旧数据仍能读出 `#1d90d7 → #c421bf`；全量 **544 例 / 49 文件**，tsc 干净。`main.js` **512,898 B** / `CA172EEDB5E2F97ADD2FB3DDDCBBCE3D39C7825F827B6975DF40BBD75EB483BD`；`styles.css` **61,464 B** / `6936FF8C40809A9747AF0AED10001653FAAE9833C89E2B7433C8BB3209CB15F7`；`manifest.json` **465 B** / `9F126CB83908B924D19D102AF50641E56CEC795D3F09182B2A887DF66D40BB39`。备份 `_backup/test-vault-0.21.1`，三文件部署 `E:\test`。
- **宿主证据**：打开 `_probe-appearance.md` 流程图，切“全部节点”后 `.pg-preset-chip button` 只有“紫黄夕阳 / 蓝橙时刻 / 粉紫微光 / 青柠清晨”，弹窗 innerHTML 不含 Outrun；宿主 0.21.2 enabled，modals 0、presets 0。
- **边界**：本次只改内置预设展示与默认列表，不改色带算法、Pie/XY 采样、皮肤或写回格式；已保存的旧两色预设仍可用，但不会自动转成 16 色 stops。

---

## 57. 0.22.0 的编辑器外观同步（`syncEditor` 默认关闭、四皮肤浅深 token、scope 与同步独立、设置预览、弹窗生命周期、focus ring、宿主与导出证据、边界）。

- **版本 0.22.0（重建摘要）**
- **配置**：`appearance` 新增 `syncEditor: boolean`，默认 `false`；旧 `data.json` 缺字段或值不是布尔 `true` 时按关闭处理。`appearance.scope` 继续只控制图表皮肤（app / editor），`syncEditor` 只控制编辑器外壳。
- **统一函数**：`applyEditorAppearance(el, skinId, syncEditor)` / `clearEditorAppearance(el)`；非 obsidian 皮肤加 `pele-skin-*`，仅在同步开启时加 `data-skin-sync=<skin>`；关闭或 close 时移除 attr，切换皮肤时更新值。`applyAppearance()` 仍负责图表皮肤、body 与已注入 style。
- **CSS**：`--pg-focus-ring` 浅色 `#2196f3` / 深色 `#64b5f6`；四套皮肤 × 浅/深共 8 组 `data-skin-sync` token（surface / panel / text / text-muted / border / color-info / gray 50/100/200/400/500/600/900 / radius）；[data-skin-sync] 容器把 Obsidian 的 primary/secondary/interactive/text 变量映射到 `--pg-*`；固定形状 `.pg-chip` 9999px、色块/圆点 50%、缩放条 6px。
- **生命周期**：Flow / Builder / Mindmap / Source / Templates / Help / Assist / Excalidraw 目标选择弹窗 onOpen 调统一函数，onClose 清理；设置页切皮肤/范围/开关同时更新主窗口与设置页所在文档，已打开弹窗即时更新；主题切换纯 CSS 级联。
- **设置预览**：`.pg-skin-preview` 与正式弹窗共用选择器，含示例按钮、输入框、面板、说明与 Pele 缩略图；不保存、不拖拽、不写回、无额外渲染循环。
- **测试/构建**：新增 `tests/editorSkinSync.test.ts` 8 例（默认/旧字段/字符串 true、属性显隐、即时更新、obsidian 不挂、scope 独立、四皮肤浅深 token、focus ring 与固定形状、preview）；全量 **552 例 / 50 文件**，tsc 干净。`main.js` **519,235 B** / `961369EF8ED093CABD33A1F2905077521F51F160AE4133159B73D8AA942FFF0C`；`styles.css` **68,706 B** / `1865A04C555B762CE9295A2AAD56E8B92B6567A7CB5F84E827336AB31625B3BF`；`manifest.json` **465 B** / `4CA3312137D5EDE09F44EBE23D712CF84D91215AA1937E7E1AB8DBC7951E562A`。备份 `_backup/test-vault-0.21.2`，三文件部署 `E:\test`。
- **宿主证据**：四皮肤浅/深 computed 与规范表一致（paper 4px、ink 0px、slate 6px、warm 8px）；ink 弹窗普通按钮 0px、chip 9999px、zoombar 6px；focus-visible outline `2px solid rgb(33,150,243)`（深色 `rgb(100,181,246)`）；scope editor 时 body 无皮肤类、弹窗仍有 attr；关闭同步 attr 即时移除、close 后 class/attr 均无；同源图同步开关前后 SVG SHA256 均 `52098CC0…`、PNG 均 `95479EE2…`。
- **边界**：设置页在 Obsidian popout 文档时需同时更新主窗口与 popout（0.22.0 已显式两处调用）；同步只改编辑器容器，不碰 Obsidian 原生 Modal 外壳与全局侧栏；导出仍只读源码与 `--pele-*`，snapshot 只复制 `pele-skin-*`；未做真实键盘 Tab 自动截图（用 `:focus-visible` computed 验证）。

---

## 58. 0.23.0 的 mindmap 多行 Markdown 标签（标签模型、textarea 交互、键盘语义、未闭合回退、测试构建、宿主保存/导出证据、画布复用评估与边界）。

- **版本 0.23.0（重建摘要）**
- **目标**：让 Pele 支持的 ``["`…`"]`` 物理多行 Markdown 标签进入 mindmap 可视化编辑，同时保留树语义、包装和未编辑部分的逐字节一致；不把 mindmap 转成 flowchart，也不新增第二套布局引擎。
- **模型**：`src/mindmapModel.ts` 新增 `MindmapUnsupportedError` 与 `readMultilineMarkdown`，从开头的 `["` 起拼后续物理行直到结束的 ``"]``，保留 prefix / 开闭符号 / 额外缩进 / 末行；`parseMindmap` 改为索引循环，先读多行标签再判断形状。`nodeLabelText` / `setNodeLabelText` 在包装内读写内容，内容里出现会提前结束标签的 ASCII 双引号序列时拒绝。复制分支的后缀加在 Markdown 内容里，不破坏包装。
- **交互**：`src/mindmapModal.ts` 对多行标签行渲染 `<textarea class="pg-mm-label-area">`，Enter 换行、Ctrl/Cmd+Enter 提交并失焦、Tab 切焦点、单独 Alt+↑/↓ 仍移动同级、输入法组词不触发结构快捷键；粘贴在 textarea 内保持原生。普通单行节点仍是 input，行为不变。
- **回退**：未闭合或缺少右方括号时抛 `MindmapUnsupportedError`，入口 Notice「这个思维导图的多行 Markdown 标签没有结束反引号或右方括号，暂不能结构化编辑，请直接编辑源码。」并打开源码面板，不写文件。
- **测试/构建**：新增 `tests/mindmapMultiline.test.ts` 10 例、`tests/mindmapLabelShortcuts.test.ts` 5 例；全量 **568 例 / 52 文件**，tsc 干净。`main.js` **524,485 B** / `FE973DC84AFF68FDE2697A7EBB1EE4E80E2FF614F24D5BC8F355C09F2E922586`；`styles.css` **69,015 B** / `E37A053F7E172E5A748C8CEC529A92E7E3A446CE1B853FE1CCF27AB42D54C39C`；`manifest.json` **465 B** / `C130FC77E84A9A62260106E5225478EEF4496C175F1502714AF58BB2FFF8E2A7`。备份 `_backup/test-vault-0.22.0`，三文件部署 `E:\test`。
- **宿主证据**：块3 未闭合打开源码面板并显示原因、文件不变；块4 单行标签 Enter 仍新增同级，放弃后文件不变；块1 多行标签保存后重开两行 textarea 值正确，导出 SVG 22,000 B / PNG 60,715 B（1476×309）均含三行文本与加粗/斜体/emoji。截图见 `D:/AIH/OAI/_probe/mindmap-multiline-export-023.png`。
- **边界**：首版继续现有大纲编辑器，不迁移 Flow 树形画布；只支持 Pele 已支持的 ``["`…`"]`` 形式；输入框不渲染行内 Markdown；未做真实触控、IME 全链路和大笔记虚拟滚动。

---

## 59. 0.24.0 的 mindmap 行内形状下拉（形状模型与开闭符号表、root/id/多行规则、行尾 select 交互、拒绝路径、测试构建、宿主证据与边界）。

- **版本 0.24.0（重建摘要）**
- **目标**：Mindmap 大纲每行都能看到并修改节点形状；不改树、不改标签，只把源码里的开闭符号换掉，让 root 与带 id 的节点共用同一套表达。
- **入口**：每行输入框右侧一个原生下拉，显示当前形状；选项为默认、矩形、圆角、圆形、云形、爆炸、六边形。源码是 Pele 可解析但非规范对（如 `((半开)`）时显示“自定义（保持）”，选中后会归一化。
- **模型**：`src/mindmapModel.ts` 新增 `MIND_SHAPES`、`nodeShape`、`canSetNodeShape`、`setNodeShape`。`nodeShape` 只按 open/close 精确匹配，多行 Markdown 标签固定返回矩形；`setNodeShape` 只重写 `open/close`，保留 prefix、label、extra、indent、children、leading、directives，未改动时仍逐字节一致。
- **规则**：带 id 前缀的节点不能选“默认”（Mermaid 没有保留 id 的无形状写法）；无前缀节点可以移除形状。标签为空，或含 `)` `]` `}` `"` 时拒绝套形状并提示原因。多行标签的下拉禁用，固定矩形。根节点在纵向/窄布局下只有矩形/圆角会保持，其它形状 Pele 会强制成胶囊。
- **交互**：改形状不重建树，只 markDirty + pushHistory + schedulePreview + 保持选中；改名后刷新下拉的 disabled / title。提示新增“行尾下拉改节点形状：只改源码开闭符号，不改标签和层级；多行标签固定矩形。根节点在窄布局下只有矩形/圆角会保持。”
- **测试/构建**：新增 `tests/mindmapShapes.test.ts` 9 例（六形状识别、只改符号、root/无前缀、默认移除、多行固定、custom 归一化、危险标签、空标签、CRLF）；全量 **577 例 / 53 文件**，tsc 干净。`main.js` **534,011 B** / `C0256AB99733E533A14CE0B92285A339BA59B883E557470FBABF38381E0ADD3A`；`styles.css` **69,960 B** / `7FFBAEB952B829C8C636918A65F705FFF899DAA15B268EB6ADFF991AB55C612B`；`manifest.json` **466 B** / `D3148F8FDFFE98F497A932C612984BD2863CCBF82D05C60CA6B1B27C94094D4E`。备份 `_backup/test-vault-0.23.0`，三文件部署 `E:\test`。
- **宿主证据**：`E:\test\_probe-mindmap-shapes-024.md`。块1 `root[根]` 改圆角 → `root(根)`，`a[矩形]` 改圆形 → `a((矩形))`，无前缀 `plain` 改矩形 → `[plain]`；块2 无前缀根选默认 → 裸行 `无前缀根`；块3 标签 `x)` 改圆形被拒绝并显示“标签里含有 ) ] } 或引号…”；块4 `custom((半开)` 显示“自定义（保持）”，改六边形 → `custom{{半开}}`。9 行下拉的值、选项和 disabled 状态与源码一一对应；截图 `_probe/mindmap-shapes-024.png`。
- **边界**：只覆盖 Pele 支持的六种规范形状与默认；不处理逐节点颜色/图标；不改 Pele 布局；多行标签仍固定矩形。

---

## 60. 0.25.0 的 mindmap 设为根（路径反向重挂、缩进/注释/directives 保留、按钮禁用与撤销、测试构建、宿主证据与边界）。

- **版本 0.25.0（重建摘要）**
- **目标**：选中任意非根节点，沿“根 → 选中节点”路径反向重挂，把它变成新根；旧根与路径上每一级成为子级，路径外的其它子级仍归原父级。
- **模型**：`src/mindmapModel.ts` 新增 `findPath`、`canPromoteToRoot`、`promoteToRoot`。先摘掉路径上的父子边，再从下往上反向接回；`doc.root` 换成选中节点，按旧根缩进与 `doc.unit` 递归重排每个节点的 `indent`、`leading` 和 `directives`，保留注释、`::icon`/`:::class`、子树顺序与 CRLF。
- **交互**：工具栏“降级”后新增「设为根」，当前根/未知节点 disabled。点击先提交输入框草稿，成功清空折叠状态并保持选中，可撤销；失败 Notice「这个节点不能设为根。」。提示说明新根保留自己的子树，原根成为它的子级。
- **测试/构建**：新增 `tests/mindmapRoot.test.ts` 6 例（直接子级、深层重挂、根/未知 id 禁用、注释/directives/缩进、CRLF、两次提升回原形）。全量 **583 例 / 54 文件**，tsc 干净。`main.js` **537,201 B** / `D45D27EDBBE22D0C8E7B2AF72A65B4FE247FBE69B9EFB7A5AD32D05228FD48EA`；`styles.css` **69,960 B** / `7FFBAEB952B829C8C636918A65F705FFF899DAA15B268EB6ADFF991AB55C612B`；`manifest.json` **466 B** / `9A559431C3EC5900D650DF3A6151645337FB6398B766367E72F27DDF5A22BF45`。备份 `_backup/test-vault-0.24.0`，三文件部署 `E:\test`。
- **宿主证据**：`E:\test\_probe-mindmap-root-025.md`。块1 `root[根]/a[甲]/b[乙]/c[丙]` 选中「乙」提升后源码变为 `b[乙]` 根、`c[丙]` 子级、`root[根]→a[甲]`；块2 深层 `丙` 提升后为 `c[丙]` 根、`a[甲]→root[根]→b[乙]` 与 `c1[丙1]` 两个子级，撤销恢复、重做再次提升；保存后源码与预览一致。
- **边界**：只支持单根树（Pele 本身不支持多根）；不重排兄弟顺序、不自动改标签；根节点不能提升；重新缩进会按 `doc.unit` 统一，极少数手写混合缩进会规范化。

---

## 61. 0.26.0 的 mindmap id ⇄ 纯标签写法转换（已撤回，保留为历史）。

- 0.26.0 曾按**选中子树**去/加 id（branchNodes、canRemoveIds、canAddIds、removeIds、addIds），目标是把“纯标签写法”和“带 id 写法”做成局部转换。
- 该方向被 0.27.0 的整图写法切换取代，0.28.0 又按真实渲染差异重做；上述函数已删除，保留本节仅作历史，不再代表当前能力。

---

## 62. 0.28.0 的 mindmap 整图 root ⇄ id 写法转换（Pele 语法事实、root=圆根+裸子级 / id=全方框、真实渲染差异、双向宿主证据、测试构建与边界）。

- **版本 0.28.0（重建摘要）**
- **目标**：0.27.0 只改前缀、保留形状，源码变了但 Pele SVG 基本不变；0.28.0 让“root 写法”和“id 写法”真正对应两种官方视觉约定，同时保持同一棵树。root 写法 = 根 `root((…))` 圆形 + 非根裸标签；id 写法 = 每个节点（含根）`idN` + `[...]` 方框。
- **Pele 事实**：`outline.ts:102` 的 `RE_ID` 表明前缀只是 nodeId；`getType` 只按开闭符号决定形状；`mindmap/render.ts:46-52` 只有一个 draw，`fit-width.ts:44-52` 按宽度选 down，与 root/id 前缀无关；`render.ts:90` 给无形状根用 stadium，`render.ts:93` 在 down 布局下把非 rect/rounded 根强制成 stadium。因此两种写法的差异来自形状/标签约定，不是第二套布局。
- **模型**：新增 `bareLabelIssue`、`labelCanShape`、`rootShapePlan`、`idShapePlan`；`mindmapNotation` 判定 root/id/mixed；`canConvertToRoot` 全量预检；`toRootNotation` 根改 circle、非根清前缀并裸标签（安全时）或 rounded；`toIdNotation` 根也补 id 并全部改 rect；失败返回原因且一个字符都不写。`canSetNodeShape(none)` 拒绝不安全裸标签。
- **规则**：Markdown 多行标签固定 `["`…`"]` 矩形；根标签无法安全套 `((`/`))`、裸标签含 `[](){}` 或 `::`/`%%` 开头、方框标签会提前闭合时整体拒绝；不改变标签、层级、注释、directives；纯标签节点 nodeId 仍是标签文本。
- **交互**：工具栏「root 写法 / id 写法」；当前写法 disabled+active，mixed 时都可点；点击先提交输入框，成功才标脏、压撤销并刷新按钮；提示写明会改形状、多行标签保持矩形。
- **测试/构建**：`tests/mindmapSyntax.test.ts` 重写为 13 例；`drawerFocusLine` 增加无 `localStorage` 1 例；`package.json` 补 `engines.node >=20`；全量 **597 例 / 55 文件**，tsc 干净。`main.js` **545,826 B** / `C4F44692ABFE01B14D23FC5472EB866D53B0932B8E07E041EE800516BC47C2F6`；`styles.css` **70,202 B** / `DFE111B3C4FB94D9090D04FA7701F5B65D26CFD833EBB7D394F491DAFD2EB6DB`；`manifest.json` **465 B** / `108008987B3C1BDD6201C05B43E8B8B4C869E4B75727D8017C0A20295EF23CCA`。备份 `_backup/test-vault-0.27.0`，三文件部署 `E:\test`。
- **宿主证据**：`E:\test\_probe-mindmap-notation-028.md` 两块。块1 root 初始 `194×294`、rect=3；点 id 后 modal `728×158`、rect=6，保存为 `id1[Hawaiʻi]`…`id6[Culture]`，重开宿主 `218×402`、rect=6；再点 root 后 modal `641×110`、rect=2+circle=1，保存恢复 `root((Hawaiʻi))` + 裸子级，重开 `194×294`、rect=3。块2 未动；初始 root 源码与最终 root 源码逐字节一致。按钮状态随源码切换。截图 `_probe/mindmap-028-id-all.png`、`_probe/mindmap-028-both.png`。
- **边界**：只做命名/形状约定，不做“设为根”、不改颜色/图标；root 的圆形在窄/纵向布局可能被 Pele 压成 stadium；多行标签固定矩形；重复裸标签会重复 nodeId；多根仍退源码；同文件多 leaf 的自动刷新与真实触控/IME 未覆盖。

---

## 63. 0.29.0 的 Quadrant 直接操作画布（拖动、键盘、删点、取消、单撤销步、布局与宿主证据）。

- **版本 0.29.0（重建摘要）**
- **目标**：从“填表”升级为“直接操作”。阶段一只做 quadrantChart：在表单上方拖点改坐标，而不是只在表格里输数字；外壳、中文、源码保真、撤销、安全回退不变。阶段二 Pie、阶段三 User journey、阶段四 Wardley 尚未开始。
- **画布**：`src/editor/quadrantCanvas.ts` 用 DOM 画点，x 取 `left%`、y 取 `1-top%`，四象限固定左上计划、右上先做、左下可选、右下放弃。拖动超过 3px 才进入拖拽，过程中同步坐标表并 200ms 防抖刷新 Pele 预览；pointerup 有位移才提交并记一个撤销步。方向键每次 0.01、Shift 0.1；Delete/Backspace 删点；Esc、pointercancel、窗口失焦、关闭表单都恢复本次拖动起点。
- **契约**：`src/editor/formCanvas.ts` 定义 `FormCanvasSpec` / `FormCanvasHost` / `FormCanvasController`；`src/editor/snapshotHistory.ts` 是 60 步快照历史，相同快照不重复、新编辑清 redo。`builderModal` 在 `FormSpec.canvas` 存在时挂画布与撤销/重做按钮，`Mod+Z` / `Mod+Shift+Z` / `Mod+Y` 生效，输入框内保留原生撤销；取消回到基线后不标脏。
- **模型**：`src/quadrantModel.ts` 新增 `QUADRANT_NUDGE`、`QUADRANT_BIG_NUDGE`、`quantizeQuadrant`、`formatQuadrant`、`nudgeQuadrant`、`quadrantKeyboardDelta`；空白/无效基值从 0.5 起算，落点 clamp 0–1 并保留两位小数。保存仍走原有逐行重写，只改点位所在的 `[x, y]`，样式、frontmatter、config、注释、行序不动。
- **布局**：宽屏画布跨两列、表单与预览左右；≤860px 变三行，画布高度 `clamp(160px,20vh,190px)`，表单滚动、预览固定底部；修了预览 SVG 溢出盖住 footer 的问题。
- **测试/构建**：新增 `tests/snapshotHistory.test.ts` 4、`tests/quadrantNudge.test.ts` 3、`tests/quadrantCanvas.test.ts` 7、`tests/builderQuadrantCanvas.test.ts` 4；全量 **615 例 / 59 文件**，tsc 干净。`main.js` **567,966 B** / `671EE21EC87221E78AD6CD327A1B2AEA873BD5B4D86AF7D9BBACBDE71693DF8A`；`styles.css` **74,975 B** / `F79C008B5CD6F21B2078E5BBD8D2894ED3FD55D62164B2BB467BE711865C5304`；`manifest.json` **465 B** / `262B8B1C97F71401BA746786999E2FB51AC44FCCEB902D5756371B0CEE11AA05`。备份 `_backup/test-vault-0.28.0`，三文件部署 `E:\test`。
- **宿主证据**：`E:\test\_probe-quadrant-canvas-029.md` 两块。块1 拖 (0.2,0.9)→(0.6,0.75)，表格 60%/25%、预览与标题 ● 同步；撤销回 (0.2,0.9)、重做回 (0.6,0.75)；ArrowRight→0.61、Shift+ArrowUp→0.85；pointercancel 与拖动中 Esc 都提示已取消并恢复；Delete 第三点剩 2 行，撤销恢复。保存只有第16行变成 `离线导出: [0.61, 0.85]`，其余逐字节不变。块2 带 frontmatter/config/注释与点样式，拖到 (0.55,0.65) 后只改该行，样式原样保留。宽屏/窄窗截图 `_probe/quadrant-029-wide-final.png`、`_probe/quadrant-029-narrow-final.png`。
- **边界**：只对能进表单的 quadrantChart 生效；命中 `classDef`、`:::`、未知点样式仍退回源码。画布只改坐标，不能拖出 0–1，也不做自由布局；真实触控、指针压力、IME 未覆盖。阶段二 Pie 的滑块/占比/拖排/按数值排序/色槽反馈尚未实现。

---

## 64. 0.29.1 的 Quadrant 表单抽屉化（默认收起、开合不改数据/脏/历史/源码、拖动中撤销键、宽窄窗测量与边界）。

- **版本 0.29.1（重建摘要）**
- **目标**：0.29.0 的字段与点位表常驻左下、预览被挤在右半栏；0.29.1 把字段和点位表收进默认收起的「编辑字段」抽屉，收起时画布与 Pele 预览优先，展开后仍能编辑标题、轴、四象限、点位名称/坐标/点样式。
- **不是源码编辑器**：抽屉里仍是表单字段与点位表，不改 Mermaid 源码语法；画布只改坐标，不做自由布局，也不改 Pele SVG 几何。
- **交互**：画布右上「编辑字段 / 收起字段」按钮，带 `aria-expanded` 与 `aria-controls`；默认收起，每次重新打开都收起；开合不写源码、不进撤销历史、不重置数据/选中点/脏状态；关闭抽屉时焦点回到按钮。
- **布局**：宽屏两列，收起时画布占左列全高、预览占右列全高；展开时预览仍占右列全高，抽屉在图下。≤860px 改单列，收起时画布+预览，展开后抽屉在预览下方、整体可滚动，预览 SVG 按比例缩放到可用高度，不再被 500×500 固定尺寸裁切。
- **拖动快捷键**：活动拖动期间 Ctrl/Cmd+Z、Ctrl/Cmd+Shift+Z 取消本次拖动，不撤销更早一步。宿主里 Obsidian scope 的按键处理可能先于画布捕获，最终仍走 `BuilderModal.undo/redo` 开头的 `canvas.cancel()`；单测覆盖画布侧捕获的 Ctrl/Meta/Shift 变体。
- **自动化**：`tests/quadrantCanvas.test.ts` 增 1 例，`tests/builderQuadrantCanvas.test.ts` 增 5 例（默认收起/aria、开合不脏/不改值/不改历史、展开编辑同步、开合保历史、Ctrl+Z 取消当前拖动）；全量 **621 例 / 59 文件**，tsc 干净。
- **构建/部署**：`main.js` **571,588 B** / `4EBE5D69ACEE1EEC2868C6D83CC90EDF44823B9FAD638D54077FB59BAF0B56A2`；`styles.css` **77,165 B** / `1B14D2C0296DD0808DA086CE011259ECC46BFBBC2F47861CB832A18731BC4B51`；`manifest.json` **465 B** / `47C6E3F549BE7D7EA8AE52DDE5B9A3A7ABD04A4C456BC4B27031DA2B28374DF2`。备份 `_backup/test-vault-0.29.0`；三文件部署 `E:\test`，宿主 0.29.1 enabled。
- **宿主证据**：临时探针 `_probe-quadrant-drawer-0291.md`（验收后已删除）。780×900 收起：canvas 542×299、preview 542×342、SVG 291×291；展开：body 657、canvas 530×220、preview 530×288、drawer 530×260、form 219，无横向溢出；1920×1080 收起：canvas 785×826、preview 582×826、SVG 500×500；展开：canvas 785×461、preview 582×826、drawer 785×347。开合前后 3 个点/4 行/输入值/撤销状态不变；拖动、展开、收起、撤销/重做、精确编辑保存、关闭重开均保持。截图 `D:/AIH/OAI/_probe/quadrant-drawer-0291-narrow-collapsed.png`、`quadrant-drawer-0291-narrow-open.png`、`quadrant-drawer-0291-narrow-open-scrolled.png`、`quadrant-drawer-0291-wide-collapsed.png`、`quadrant-drawer-0291-wide-open.png`。
- **边界**：抽屉状态只当前会话；不新增设置。真实触控、IME、虚拟滚动未覆盖。阶段二 Pie 尚未开始。

---

## 65. 0.29.2 的 Quadrant 空图零点位修正（`allowEmptyRows`、空状态添加点、frontmatter/尺寸/颜色键保真、缺类型行回退、测试与宿主证据）。

- **版本 0.29.2（重建摘要）**
- **目标**：在进入 Pie 阶段二前先修一个独立缺陷——没有点位行的 quadrantChart 被表单隐式补成两个示例点，打开/预览/未修改保存/重开都可能写入源码。0.29.2 让“解析已有空图”和“新建模板带示例”彻底分开。
- **根因**：`src/builderModal.ts:311` 旧逻辑在 rows 为空时用 `field.default` 补行，而 `src/formSpec.ts:470-473` 的 QUADRANT_SPEC 默认就是“离线导出 / 云端同步”。0.29.2 新增 `FormSpec.allowEmptyRows`，QUADRANT_SPEC 设为 true，仅 `!allowEmptyRows` 时仍使用默认行；新建模板仍自带示例。
- **空状态与添加点**：画布内新增 `.pg-quad-empty` 卡片（“还没有点位。点「添加点」开始。”）和 `.pg-quad-empty-add` 按钮；点击走 `host.addRow({label:"新点",x:"0.5",y:"0.5"})`，追加一行、标脏、记一个撤销步、刷新画布与 200ms 防抖预览，并播报“已添加一个点。”。零点位时画布不再画任何点。
- **保真与提示**：完整 frontmatter、`config.quadrantChart.chartWidth/chartHeight`、x/y 轴标签、四个象限名继续逐字节保留；未修改保存不写回。缺少 `quadrantChart` 类型行的独立源码按原能力判定退回源码面板。`quadrant1TextFill` 等 `quadrantNTextFill` 键在 Pele 1.13.0 中不被读取（象限文字固定 `var(--_fg)`），插件只原样保留并显示不阻断保存的黄色提示，不显示“已应用”。
- **自动化**：`tests/quadrantCanvas.test.ts` 增空状态/按钮调用 1 例（9 例）；`tests/builderQuadrantCanvas.test.ts` 增零点位 fixture、打开/预览/未修改保存不写源码、添加点后 1 行/1 点/脏/可撤销/预览含 `新点: [0.5, 0.5]` 共 11 例；`tests/formSpec.test.ts` 增空图 parse→generate 逐字节相同 + 颜色警告（29 例）；`tests/editCapability.test.ts` 增缺类型行回退源码（19 例）。全量 **626 例 / 59 文件**，tsc 干净。
- **构建/部署**：`main.js` **573,830 B** / `4F33E94C6F5AD3E04CAC782B84103F2E43FDA71DC8C704E4E523644CBDD11BD7`；`styles.css` **77,708 B** / `47D9D23BE95F0DF9898765021FB217A9B135DE27CB88201DE67BD98326C6BFC4`；`manifest.json` **465 B** / `5203D728C685A00EE4A2C5B5EA9F97EB8F14869850FE6F2CA2AF0210265658CA`。备份 `_backup/test-vault-0.29.1`；三文件部署 `E:\test`，宿主 0.29.2 enabled。
- **宿主证据**：临时探针 `_probe-quadrant-empty-0292.md`，块1 是用户样例（frontmatter + 400×400 + `quadrant1TextFill: "ff0000"` + 四象限，零点位）。打开后 rows 0 / dots 0 / 空状态可见 / 颜色黄条；预览 SVG `viewBox="0 0 400 400"`、实际 400×400，Plan 文本 computed fill `rgb(34, 34, 34)`（`var(--_fg)`），证明颜色键未应用。未修改保存前后文件 SHA256 均 `BAEE343DC8215E759B4642B3EC86A13A00B7EDC1949C62EA63798D69372961E0`。点添加点后保存只新增 `    新点: [0.5, 0.5]` 一行，frontmatter/config/轴/象限名逐字节不变。块2 缺类型行打开源码面板。截图 `D:/AIH/OAI/_probe/quadrant-0292-empty.png`。
- **边界**：空图只在“确实没有点位行”时保持空；用户显式添加才写源码。已有长 y 轴标签在画布边缘与象限文字轻微重叠，属既有画布标签布局，未在本轮修。真实触控/IME/虚拟滚动仍未覆盖。阶段二 Pie 仍未开始。

---

## 66. 0.30.0 的 Pie 阶段二（滑块/占比/拖动/键盘/按数值排序、一次操作一个撤销步、行保真序列化、>100/全零/合并、测试与宿主证据）。

- **版本 0.30.0（重建摘要）**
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

## 67. 0.30.1 Pie 保真、滑块与实时提交补丁（2026-12-06）

### 67.1 目标与复审

0.30.0 的 Pie 阶段二通过 648 例与宿主基础验收，但复审发现五个问题：撤销只恢复标签/数值、丢掉原始行与附属注释；`%% Note: preserve this` 被当数据行、`"A": 1 %% note` 改值丢行尾注释、`"A:B": 1` 按第一个冒号切分；`title    Test` 往返被压空格、`pie showData title Test` 零数据多写 title 行；滑块轨道与 thumb 视觉脱节；实时模式按住滑块超过 260ms 时就写中间值。0.30.1 只修这五项，保留 0.30.0 的表格、拖动/Alt/按数值排序、占比、合并提示与安全回退。

### 67.2 稳定行身份、解析与标题

- 稳定行身份：`src/dataEditors.ts` 新增 `pieRowPool`、`pieRowIds`、`pieRowSeq` 与 `ensurePieRowId`；`pieSnapshot()` 由 `PieRow[]` 改为 `{id,label,value}[]`；`initPieHistory()` 清空池并为当前行建 id 后 `reset`；`applyPieHistorySnapshot()` 按 id 从池中复用原 row 对象，找不到才新建并登记。撤销/重做不再重建行，`slotsByRow` 绑定保留，原始行、附属 `%%` 注释、缩进与格式一并恢复。
- 解析：`src/pieModel.ts` 新增 `findLabelColon(raw,from)`，逐字符扫描双引号、反斜杠，只认引号外冒号；`parseRow` 用其定位标签，并从冒号后跳过空白到首个空白得到 `valueStart/valueEnd`；`PieSlot` 增 `valueEnd`。`parsePie` 把 `trimmed.startsWith("%%")` 提前到 title/showData/acc 判断之前，整行注释只进 `attached`。
- 局部改写：`patchSlotRow` 改为 `next.slice(0,slot.valueStart)+value+next.slice(slot.valueEnd)`，只替换数值 token。`"A": 1 %% note` 保留行尾注释；`"A:B": 1` 的标签是 `A:B`；`%% Note: preserve this` 不再是数据行。
- 标题：`renderHeader` 只改行内标题时用 `/^(\s*pie\b[^]*?\btitle\b\s*)(.*)$/i` 保留原前缀空白，再 `trimEnd()`；`renderTitleLine` 用 `/^(\s*title\b\s*)(.*?)(\s*)$/i` 返回 `match[1]+title+match[3]`，保留独立 title 行的缩进、词后空格与行尾空格；零槽位分支只在 `!layout.inlineTitle && doc.title.trim()` 时补 title 行。

### 67.3 滑块视觉与实时提交

- 滑块：`src/dataEditors.ts` 在 `renderTable` 把 slider 放进 `.pg-pie-slider-wrap`，新增 `updatePieSliderFill(slider)`，按 `(value-min)/(max-min)` 设 wrapper 的 `--pg-pie-ratio`；初始化、`input`、数值输入改 max/value 时都调用。`styles.css` 用 wrapper `::before` 画全轨道（left/right 7px、border 色）、`::after` 画 info 色进度，宽度 `calc((100% - var(--pg-pie-thumb)) * var(--pg-pie-ratio))`；input 绝对定位 inset 0、轨道透明、thumb 14px。
- 实时提交：`touch(writeBack = true)` 拆出 `scheduleRealtimeFlush()`（原 260ms revision+enqueueFlush）；滑块 `input` 改 `this.touch(false)`，只更新草稿/预览与占比，不排写回；`change` 执行 `if (this.commitPieEdit()) this.scheduleRealtimeFlush();`，松手才写最终值。拖动/Alt 排序仍一次操作一个历史步。

### 67.4 测试与构建

- `tests/pieFidelity.test.ts` 16 例：新增整行注释带冒号不入数据、行尾注释改值保留、引号内冒号只改值且排序、独立 title 保留空白且零数据行内标题不补 title、排序保留注释与 quoted label。
- `tests/pieEditor.test.ts` 14 例：新增改值后 undo 恢复原始 attach 注释/格式、排序后 undo 恢复原文再 redo、实时按住滑块 320ms 两次中间值均不调 `onSave`、`change` 后 300ms 只写一次最终 25。
- `npx tsc --noEmit -skipLibCheck` 干净；`npm test -- --reporter=dot` **656 例 / 61 文件** 全过（Node v26.14.0、npm 11.7.0、vitest 2.1.9、jsdom 25.0.1）。
- 构建：manifest/package **0.30.1**；`main.js` **601,423 B** / `16242A206A084836D5F43A6850DAB7CF569FF249CE0135931D317B580AC5E1BB`；`styles.css` **82,124 B** / `E0E01DA2CBCB3990861B1AF3782621C15874D181D83B00F6CB5A2C4C40323E3A`；`manifest.json` **465 B** / `CF956711496F82EF81A5109D753F666096D0ABD65410C19FB6D3421A1B147248`。已部署 E:/test，三哈希一致；备份 `_backup/test-vault-0.30.0`。

### 67.5 宿主验收

探针 `_probe-pie-0301.md` 六块：1 独立 `title    Test   ` + `%% attached to A` + A10/B20；2 `"A": 1 %% note`/B2；3 `"A:B": 1`/C2；4 `%% Note: preserve this` + A30/B70；5 `pie showData title Test` 零数据；6 A20/B80 滑块视觉。

| 场景 | 结果 |
| --- | --- |
| 块1 改值 → undo → redo → 再 undo → 保存 | 文件逐字节等于原始，title 行尾 3 空格与 attach 注释保留；重开改 15 只改 A 行 |
| 块2 `"A": 1 %% note` → 7 | 保存为 `"A": 7 %% note`，注释保留 |
| 块3 `"A:B": 1` → 9 | 标签读为 `A:B`/`C`，保存为 `"A:B": 9` |
| 块4 整行注释 + A30/B70 → 35 | `%% Note: preserve this` 与 frontmatter 原样保留 |
| 块5 零数据行内标题 | rows 0/title Test；未改保存前后整文件 SHA256 均 `4BE8AFF739A2581D200C80ACB9D5AD918BE48308BDCBBF3C1C8F9CEB14DC9722`，无额外 title 行 |
| 块6 滑块几何 | 1500×950/DPR2，wrap 428.28125×20、value 20/max 120、ratio 0.1667、`::after` left 7/width 69.0391px、thumb 圆心 964.7656；截图 `_probe/pie-0301-slider-fill.png` |
| 实时按住 | realtime=true，pointerdown→30→input，等 450ms 文件仍 20；松手 25+change 后约 2.5s 文件写 25，30 未落盘；撤销 enabled、重做 disabled |

验收后探针恢复原文并删除；`settings.realtime` 恢复 false；modal 清理；CDP 视口覆盖清除。

### 67.6 边界

仍只有表格行操作，不提供直接拖扇区；同名标签仍按 Pele `Map` 只采用第一次出现的值，不提供拆分/合并数据操作；进度条是插件 UI，不写源码；Pie 的 1% 阈值仍由 Pele 决定；真实触控、IME、大笔记虚拟滚动、同文件多 leaf 自动刷新未覆盖。阶段三 User journey 1–5 整数首版尚未开始。

---

## 68. 0.30.2 Pie 滑块视觉重做（2026-12-06）

### 68.1 目标与根因

0.30.1 已把 Pie 滑块改成 wrapper 轨道 + `::after` 进度，并在宿主测出进度终点与 14px thumb 圆心一致；但用户复审截图仍是原生浅灰轨道、白色无边框 thumb，蓝条停在 thumb 左缘。宿主复核确认：`getComputedStyle(input, "::-webkit-slider-thumb")` 返回宽度 428.281px、背景透明，`document.styleSheets` 里 `.pg-pie-slider::-webkit-slider-thumb` 规则存在但不参与渲染。结论是 **Obsidian 宿主的原生 range thumb 不能作为可控视觉层**，继续调伪元素不会改变用户看到的样子。

0.30.2 只重做滑块视觉，不改 Pie 的行保真、排序、撤销/重做、实时提交或安全回退。

### 68.2 结构

- `src/dataEditors.ts` 的 `renderTable` 在每行 `.pg-pie-slider-wrap` 内先创建 `.pg-pie-slider-thumb`（`aria-hidden="true"`），再创建原生 `input[type=range]`；注释写清不能依赖 `::-webkit-slider-thumb`。
- 原生 input 绝对定位覆盖 wrapper，`opacity: 0`，继续承担 pointer、键盘方向键/Home/End、`input`/`change` 与可访问名称；视觉全部由 wrapper 与 thumb 承担。
- `updatePieSliderFill(slider)` 继续把 `(value - min) / (max - min)` 写到 wrapper 的 `--pg-pie-ratio`；初始化、`input`、数值输入改 max/value 时都刷新。

### 68.3 视觉

- `styles.css` 用 `.pg-pie-slider-wrap::before` 画全轨道（左右各 7px、4px 高、border 色），`::after` 画 info 色进度，宽度 `calc((100% - var(--pg-pie-thumb)) * var(--pg-pie-ratio))`。
- `.pg-pie-slider-thumb` 14×14、2px 白边、info 底、阴影，`left: calc((100% - 14px) * var(--pg-pie-ratio))`；进度终点与 thumb 圆心使用同一公式，因此逐像素对齐。
- wrapper `:has(.pg-pie-slider:focus-visible)` 给 2px info 焦点环，键盘焦点仍然可见；无新增 token，复用既有 info/border/surface 与 6px 圆角。

### 68.4 行为与保真

- `input` 仍只更新草稿/预览/占比，不排写回；`change` 才 `commitPieEdit()` 并 260ms 防抖写最终值。一次滑动仍只记一个撤销步，拖动中 Esc/pointercancel/失焦仍恢复原值。
- `src/pieModel.ts` 不动：稳定行身份、整行 `%%` 注释、引号外冒号、只替换数值 token、独立/行内 title 空白保留都沿用 0.30.1。
- 滑块只是插件 UI，不写源码，不改变 Pele 的 1% 扇区阈值、同名标签合并或色槽顺序。

### 68.5 测试、构建与宿主

- `tests/pieEditor.test.ts` 新增 1 例：每行应有 2 个 `.pg-pie-slider-thumb`；初始 ratio 0.5（60/120），滑块改 30 后 ratio 0.25。
- `npx tsc --noEmit -skipLibCheck` 干净；`npm test -- --reporter=dot` **657 例 / 61 文件全过**（Node v26.14.0、npm 11.7.0、vitest 2.1.9、jsdom 25.0.1）。
- 构建：manifest/package **0.30.2**；`main.js` **601,518 B** / `DCE1B7AE18113AE17AC4ED22E1287E86F7049326E2E152794F2335B6428B732A`；`styles.css` **81,850 B** / `FD972262CE28316DFD5EFFF81D8E8B25105117DE2FBFD36D94FA8B5EC7DF49A4`；`manifest.json` **465 B** / `4AF49997D9EF933C46BA0DDFCB264E82BEFE6A59A1AA1C6BDC0AC9BCFB3B4FFB`。已部署 E:/test，三哈希一致；备份 `_backup/test-vault-0.30.1`。

探针 `_probe-slider-fix.md` 三行 386/85/15，宿主 Obsidian 1.15.1、1500×950/DPR2：

| 场景 | 结果 |
| --- | --- |
| 三行自定义 thumb | 3 个 `.pg-pie-slider-thumb`，均 14×14、`rgb(59,130,246)` 底、`2px rgb(255,255,255)` 边；wrap 428.28125×20 |
| 进度终点 | 三行 thumb 圆心与 `::after` 终点：1025.953125/1025.95275、950.6796875/950.67975、698.9375/698.93755 |
| 真实拖动 | CDP 鼠标把第二行 85 拖到 300.6，数字框同步 300.6，thumb 圆心 950.6796875 与进度终点 950.67975 仍对齐 |
| 撤销/重做 | 以拖动前 85 为基线：拖后撤销回到 85、重做回到 300.6，历史与数值同步 |
| 保存保真 | 只把 `"Mahimahi": 85` 改为 `"Mahimahi": 300.6`，其余行、frontmatter 与行序逐字节不变 |

截图 `D:/AIH/OAI/_probe/pie-0302-custom-slider-final.png`；验收后恢复探针原文并删除，宿主 modal/视口清理。§68.5 的撤销/重做只保留 85 → 300.6 这条基线；0.30.2 的实现与三哈希不变。

### 68.6 边界

仍是表格内滑块的视觉/交互层，不提供画布或扇区直接拖动；原生 input 透明但保留键盘与可访问性，真实触控、IME、大笔记虚拟滚动、同文件多 leaf 自动刷新仍未覆盖；阶段三 User journey 1–5 整数首版尚未开始。

---

## 69. 0.31.0 User journey 首版（2026-12-06）

### 69.1 目标与范围

0.31.0 按四阶段计划进入阶段三，只做 User journey 专属编辑器，不扩图表类型、不改 Quadrant/Pie。首版范围严格限定在 Pele 1.13.0 已验证的 journey 语法：title、accTitle、单行/块 accDescr、section（空分段、重复名）、无分段任务、无参与者任务、中文/多参与者、1–5 整数评分，以及 frontmatter/注释/CRLF 保真。0/6/2.5/负数/非数字不静默 clamp；名称含 `:`/`#`/`;`、额外冒号、未知指令、重复 header、未闭合 accDescr、混合行尾一律带行号回退源码。

### 69.2 模型与保真

- 新增 `src/journeyModel.ts`：`parseJourney`、`journeyDraft`、`cloneJourneyDraft`、`journeyDraftEqual`、`journeySummary`、`validateJourneyDraft`、`serializeJourney`、`journeyLineCount`。
- `JourneyScore = 1 | 2 | 3 | 4 | 5`；`JourneyUnsupportedError(reason, line, text)` 同时保留原因、物理行号与原行文本。
- 头部保留 frontmatter/leading；body 保留 title、accTitle、单行 `accDescr: …` 与块 `accDescr { … }`、section 顺序与缩进、空分段、重复 section 名、无分段任务、无参与者任务、中文与多参与者、行尾 `#` 注释、CRLF 与最终换行。
- 未改节点复用原 `raw`；删除分段时把它的任务转成未分段任务，不丢任务；新增未分段任务的缩进取 `doc.sections[0]?.indent ?? "    "`。
- `serializeJourney` 只重写实际改动行；未编辑保存逐字节返回原文。

### 69.3 能力判定与安全回退

- `src/dataModel.ts:9` 的 `DataKind` 加 `journey`，`detectKind` 识别 `/^journey\b/i`。
- `src/editCapability.ts:27` 的 `EditorKind` 加 `journey`。journey 分支先 `parseJourney`：成功返回 `{editor:"journey", mode:"form", kind:"journey", safety:"full"}`；失败返回 `{editor:"none", mode:"source", kind:"journey", safety:"partial", unknown:[{text,line}], reason}`。
- reason 现在是 **`第${error.line}行：${error.reason}`**，不是只有原因文本；宿主三块 0/6/2.5 都能看到具体行号。
- `src/main.ts` 在通用 builder 之前分派 journey：构造 `JourneyModal` 并 open；异常时 Notice 原因后 `openSource`，不写文件。

### 69.4 编辑器与关键修复

- 新增 `src/journeyModal.ts`：`pg-modal pg-journey`，宽 `min(1080px, 94vw)` 高 `min(820px, 88vh)`；左表单右预览。
- 表单：标题、无障碍标题、无障碍描述；每个 section 一张卡片（名称、删除、添加任务）；任务行 name / 1–5 评分 / 参与者 / 删除；未分段任务区、添加分段、添加任务。
- `SnapshotHistory(60)` 撤销/重做；保存前 `validateJourneyDraft` + `pele.render`，成功 `withSaving` + toast + `guard.forceClose()`，失败保持打开；导出复用 `showExportMenu`。
- **关键缺陷**：`JourneyModal` 原字段写作 `private readonly doc: JourneyDoc`，与 Obsidian `Modal` 的只读 `doc` getter 冲突，宿主报 `Cannot set property doc of #<ei> which has only a getter`，导致编辑器永远回退源码。字段已改名 `private readonly journey: JourneyDoc`，所有 `this.doc` 改为 `this.journey`。`tests/stubs/obsidian.ts` 的 `Modal` 增加 `get doc(): Document { return document; }`，让 jsdom 与宿主行为一致。
- `src/i18n.ts` 补 journey 英文条目；`styles.css` 补 journey 布局。

### 69.5 布局

- 窄窗（780×900，DPR2）：`.pg-journey-body` 单列，行 `minmax(0,1fr) minmax(180px,30vh)`，`overflow:hidden`；表单内部滚动，预览固定底部。实测 modal 733×792，body 609，form 323 可视/918 内容，preview 270，SVG 542×219，无横向溢出。
- 宽窗（1500×950，DPR2）：两列 1.15fr/1fr，body 637；form 550 宽/637 可视/770 内容，preview 478×637，SVG 456×185，无横向溢出。
- 截图：`D:/AIH/OAI/_probe/journey-031-narrow.png`、`journey-031-narrow-tasks.png`、`journey-031-wide.png`。

### 69.6 测试、构建与部署

- `tests/journeyModel.test.ts` 25 例，`tests/journeyModal.test.ts` 6 例，`tests/editCapability.test.ts` 20 例（含 `expect(cap.reason).toContain("第3行")`）；GALLERY2 / FORM_TYPES / 允许 editor 列表已加 journey。
- `npx tsc --noEmit -skipLibCheck` 干净；`npm test -- --reporter=dot` **689 例 / 63 文件全过**（Node v26.14.0、npm 11.7.0、vitest 2.1.9、jsdom 25.0.1）。
- package/manifest **0.31.0**；`main.js` **638,999 B** / `B859C52425B5F4E4DDD1DC877AF2E4EC5F0A53136EFB24AFD6D49B0845EFA5B5`；`styles.css` **83,584 B** / `42C6CA639D454AA839C9E0BAEB27FB7A994D06EDC22B323B988B257F14AA31B3`；`manifest.json` **465 B** / `41D02CB9B88E944C8F700F0C8624BE42B4CBA58BD80B188DCFE5949FD2018609`。
- 已部署 `E:/test/.obsidian/plugins/pele-visual-workbench`，三哈希一致；备份 `_backup/test-vault-0.30.2`；宿主 0.31.0 enabled。

### 69.7 宿主验收

探针 `E:/test/_probe-journey-031.md` 七块：1 官方 `My working day`；2 未分段任务 + 空分段 + 无参与者 + 中文/多参与者；3 评分 0；4 评分 6；5 评分 2.5；6 frontmatter + accTitle + 块 accDescr + `%%` 注释；7 无标题。

| 场景 | 结果 |
| --- | --- |
| 官方样例 | 5 行、2 分段；未改保存 SHA 仍 `3BFC0943…8E5A4B`；评分 5→4 只改 `Make tea: 4: Me`，撤销回 5，恢复后 SHA 回原文 |
| 空分段 / 未分段 / 多参与者 | 分段弹窗 3 段：空分段 0 行、有任务 1 行、未分段 2 行；空分段加任务出现「新任务」、焦点与脏点，删除后撤销两次回基线 |
| 无标题 | title 空、1 行 `唯一任务`；未改保存 SHA 不变 |
| frontmatter + 块 accDescr | 未改保存 SHA 不变；accDescr 改单行只改该行，frontmatter/`%%` 注释/后续分段保留；恢复两行后 SHA 回原文 |
| 评分 0 / 6 / 2.5 | 不进表单，打开源码面板；Notice 分别含 `第3行：...评分 0/6/2.5...` |

### 69.8 边界

首版只接受 1–5 整数评分，不做自动 clamp；不做参与者多选 UI、分段拖拽排序或 journey 专属外观控件；真实触控、IME、大笔记虚拟滚动未覆盖；阶段四 Wardley 尚未开始。

## 70. 0.32.0 User journey 语义画布与源码重排（2026-12-06）

### 70.1 目标与范围

0.31.0 只交付了 journey 表单 + 预览，不是可接受的阶段三交互完整版。0.32.0 先补布局层：任务顺序与分段归属必须能正确写回源码；再做语义画布。范围只含同段排序、跨段移动、移入空分段、移到首个 section 之前成为未分段、删除分段并把任务按原顺序并入前一段（首个 section 删除则归未分段）；不做分段整体拖动、实时写回、语法扩展或 Wardley。

### 70.2 模型与源码重排

- `src/journeyModel.ts` 为 section/task 增加 `bodyIndex`/`blockStart`，任务块由行尾 `#` 与紧贴上方、无空行隔断的连续 `%%` 组成；`attachedCommentStart` 只向上吃连续 `%%`。
- 新增 `journeyTasksOf`、`moveJourneyTask`、`deleteJourneySection`。`serializeJourney` 不再原地替换，而是把所有任务块按目标分段分配到槽位：`desiredByGroup`/`slotsByGroup`、`blockFor`、`indentFor`、`effectiveSectionId`。
- 同段/跨段移动只重建受影响分段的任务块；section header、frontmatter、header、其它分段逐字节保留；移动行只改缩进。删除分段只删 header，任务按原顺序进前一段；新增分段追加正文末尾并带任务。CRLF 与最终换行保留。
- 非原分段的任务缩进用 `(originalSections.get(target)?.indent ?? newSectionIndent) + "  "`，`newSectionIndent = doc.sections[0]?.indent || layout.header[0]?.indent || "    "`，新增分段 header 同用该缩进。
- **关键修复**：`effectiveSectionId` 原先把 `sectionId === null` 落入删除分段回退逻辑，导致显式拖到未分段被写回前一段。现在先 `if (task.sectionId === null) return null;` 再判断 `draftSections.has`。
- 模型验收以保存后重新解析为准：分段归属、段内顺序、评分、参与者一致；未编辑保存逐字节不变，只改字段只改对应行。重复源码行、同名分段按稳定 id 区分。

### 70.3 画布、键盘与抽屉

- `src/editor/journeyCanvas.ts`：分段从左到右，未分段 lane 永远在最前；每个 lane 是 1–5 评分轴（5 上 1 下），卡片按评分定位，趋势线按全局任务顺序连接；空分段保留 lane。窄窗画布内部横向滚动，拖到左右 32px 边缘自动滚动。
- 拖动 3px 阈值后才进入拖动；纵向吸附 1–5，横向插入线提示落点；支持同段排序、跨段移动、移入空分段、移到首个 section 之前成为未分段。松手才 `replaceDraft(startDraft)` + `applyMove` + `markChanged({history:true,rebuild:true,focusTask})`，一次拖动一个撤销步。
- Esc/pointercancel/失焦/拖动中 Ctrl/Cmd+Z 恢复拖动前快照，焦点回卡片；拖动中历史快捷键只取消当前拖动，不撤销更早一步。
- 键盘：↑/↓ 评分 ±1；←/→ 当前分段内焦点；Alt+←/→ 同段或跨段边界移动；Alt+↑/↓ 移到上/下一分段相同序位；Delete 删除；Enter 打开字段抽屉并聚焦任务名；Home/End 当前分段首尾。
- `src/journeyModal.ts` 改为画布工作区 + 默认收起 `.pg-builder-form-drawer`（id `pg-journey-fields`，头 `字段与任务`），按钮「编辑字段/收起字段」带 `aria-expanded`/`aria-controls`。开合只改布局，不重置草稿、不标脏、不写源码、不进历史；关闭后焦点回按钮。
- `undo/redo` 开头先 `canvas.cancel()`；`onEscapeKey` 先取消拖动；`renderPreviewNow` 加 `if (!this.contentEl.isConnected) return;`，避免测试拆除后定时器访问 `document` 报错。

### 70.4 测试、构建与部署

- 新增 `tests/journeyLayout.test.ts` 15 例（跨段/空分段/未分段/删除分段/注释随任务/重解析）、`tests/journeyCanvas.test.ts` 6 例、`tests/journeyModal.test.ts` 10 例。
- `npx tsc --noEmit -skipLibCheck` 干净；`npm test -- --reporter=dot` **714 例 / 65 文件全过**（Node v26.14.0、npm 11.7.0、vitest 2.1.9、jsdom 25.0.1）。
- package/manifest **0.32.0**；`main.js` **669,726 B** / `7C6EF773D89189C5789E36116E7BA9A25C97E45594059CC60F72747F6A0CECE5`；`styles.css` **88,135 B** / `A03900C07B91E78A113E027E33745D457EC94135598747407688FABB6B2BAA3A`；`manifest.json` **465 B** / `3D582F7C741B49108B7D40B2109C956A267F244F895A244EFEB15A9D8A9DBAC8`。
- 已部署 `E:/test/.obsidian/plugins/pele-visual-workbench`，三哈希一致；备份 `_backup/test-vault-0.31.0`；宿主 reload 后 0.32.0 enabled、`obsidian dev:errors vault=test` 为 `No errors captured.`。

### 70.5 宿主验收

探针 `E:/test/_probe-journey-canvas-032.md`：第 1 块有效，第 2–4 块评分 0/6/2.5。原始文件 SHA256 `6C19282ADFDD7CEABBE912F6218523058BAF4FDC3E87676CA8F5110383B9464F`。

| 场景 | 结果 |
| --- | --- |
| 拖动带注释任务进空分段 | 保存后 `%% 起床的注释` 与 `起床: 2: 我` 一起进空分段，原分段只留 `洗漱`，其余逐字节不变 |
| 删除空分段 | 任务按原顺序并入前一段，header 删除；撤销恢复 4 lane，重做再次删除；保存源码符合规则 |
| 移回未分段 | 修复后从 `出门` 拖到未分段，保存为 `未分段任务: 5` / `%% 起床的注释` / `起床: 3: 我` 在首个 section 之前，不再回落 `出门` |
| 键盘 | ↑ 评分 4、↓ 回 3；Alt+→ 把「起床」移到 `出门` 且焦点保留；Enter 打开抽屉并聚焦任务名（`activeValue:"起床"`）；Delete 删除并可撤销；Home/End 到当前分段首尾 |
| 取消 | 拖动中 Esc 恢复原 lane/评分且 modal 不关；拖动中 Ctrl+Z 恢复且 `undoDisabled:true`，不撤销更早一步 |
| 抽屉 | 默认收起；开合两次 `undoDisabled:true`、不脏、文件不变；按钮 aria-expanded 正确 |
| 评分 0 / 6 / 2.5 | 三块都打开源码；Notice 分别为 `第3行：...评分 0 不是 1–5 的整数...`、`...评分 6...`、`...评分 2.5...` |

布局：窄 780×900 modal 733×792、canvas 699×323、scroll 673×224（scrollWidth 974，横向内部滚动）、preview 699×270；展开 drawer 687×260、form 219（内部滚动 910）。宽 1500×950 modal 1080×820、收起 canvas 564.5×581.5、preview 437.5×637.5；展开 canvas 564.5×308.5、drawer 590.5×255、form 214.4（内部滚动 694）、preview 437.5×637.5；均无横向溢出。截图 `D:/AIH/OAI/_probe/journey-032-narrow.png`、`journey-032-wide-collapsed.png`、`journey-032-wide-open.png`。

### 70.6 边界

不做分段整体拖动、实时写回、语法扩展；重复同名分段按 section id 区分，但 Pele 可能合并相邻同名带；空分段可保留、可拖入；真实触控、IME、大笔记虚拟滚动未覆盖；阶段四 Wardley 未开始。0.31.0 的 1–5 整数评分与带行号回退保持不变。

---

## 71. 0.32.1 Journey 画布修复（2026-12-06）

### 71.1 目标与缺陷

0.32.0 画布可改数据，但卡片没有贴住 5/4/3/2/1 评分线、纵向空档偏大；横向滚到最右后拖动任意卡片会把 `scrollLeft` 重置；左右没有浏览控件；弹窗尺寸锁死。0.32.1 只修交互与布局，不改源码模型、保存契约、任务块重排或安全回退。

### 71.2 画布

- `.pg-journey-lane-plot` 固定 `clamp(216px,23vh,232px)`，卡片 110×52，5 档等距；卡片垂直中心与评分线一致。
- 拖动 ghost 垂直中心吸附目标评分线，ghost 评分徽标同步；目标 lane 画 5→1 虚线 `.pg-journey-guide`。
- `render()` 保存 `scrollLeft`，重建后立即写回并在 rAF 再写回；拖动、撤销、重做不再重置横向位置。
- `ResizeObserver` 改为观察滚动容器并用 rAF 合并，销毁时取消帧，避免 ResizeObserver 循环警告。
- 新增 `.pg-journey-pan` 左右按钮，步长 `max(160, clientWidth*0.8)`；拖动靠近左右 36px 边缘时每帧自动滚 18px。
- `focusCard` 用 `scrollIntoView({block:"nearest",inline:"nearest"})`。

### 71.3 弹窗

- `JourneyModal.applySize()`：窄窗（<900）宽度 `min(1080px,94vw)`、高度 `min(860px,100vh-36px)`，忽略记住比例；宽窗高度 `${Math.min(vh-36, Math.max(800, vh*ratioH))}px`。
- `installResizer()` 复用 `.pg-resizer`：最小 620×420、最大窗口-48；松手 `onResize` 写回 `modalWidthRatio`/`modalHeightRatio` 并 `saveSettings()`。
- `is-form-open` 抽屉行 `minmax(150px,26%)`，保证画布 5 档完整可见；表单在剩余高度内滚动。
- `rebuild(focusTask)` 只重建表单区并 `canvas.refresh`，不重建画布 DOM，保留滚动与焦点。

### 71.4 测试与构建

`npx tsc --noEmit -skipLibCheck` 干净；`npm test -- --reporter=dot` **716 例 / 65 文件全过**（`journeyCanvas` 7、`journeyModal` 11）。`main.js` **676,629 B** / `187A9EDD2956FFE947D6DAC23224B85C57B2ED76FF61420EC6D80780C62AE682`；`styles.css` **89,328 B** / `0474DD5A10F2ADC48F4C20B895FAC2DB554459C1D539C28BA944061E9D5DBDAC`；`manifest.json` **465 B** / `0BEF34EDBFE517B0A325E45D87C5D1B6524211EFDC0578E0F361456D5E579BBF`；package/manifest 0.32.1；E:/test 三哈希一致；备份 `_backup/test-vault-0.32.0`。

### 71.5 宿主表

| 场景 | 结果 |
| --- | --- |
| 窄 780×900 收起 | modal 733×860；canvas 425；scroll 382（368=368）；plot 216；卡片 top 302/356/410/464/518 对应 5/4/3/2/1 |
| 横向滚到最右 | `scrollLeft=347`；拖动 `看手机` 1→3 后仍 347；撤销回 1 仍 347；redo 可用 |
| 拖拽缩放 | 733×860 → 620×730；settings `modalWidthRatio 0.79487`、`modalHeightRatio 0.81111` |
| 宽 1500×950 展开 | modal 1192×800；canvas 383；scroll 339（325=325）；drawer 161；form 120（内部滚动 830）；preview 617 |
| 0/6/2.5 回退 | 仍打开源码，Notice 带 `第3行`；未回归 |

截图：`D:/AIH/OAI/_probe/journey-0321-narrow-final.png`、`journey-0321-wide-open.png`。

### 71.6 边界

不改源码模型、任务块重排、注释归属、撤销粒度与安全回退；弹窗比例只写插件设置，不写入笔记；不做分段整体拖动、实时写回、语法扩展或 Wardley；真实触控、IME、大笔记虚拟滚动未覆盖。

---

## 72. 0.33.0 Wardley 核心版（2026-12-06）

### 72.1 目标与范围

把 `wardley-beta` 从源码/通用表单提升为专属语义编辑器：阶段带、锚点/组件、基础连线、evolve 趋势与 note 可编辑；画布与 Pele 预览同屏，字段默认收起。首版只覆盖核心语法，pipeline、annotations、annotation、accelerator/deaccelerator、forces 等高级语法一律带物理行号回退源码，不静默丢行。五项取舍：高级语法首版回退；改名自动同步 link/evolve 引用；连线只在抽屉编辑、画布不创建；label 偏移与 size 只读；阶段边界只在字段精确输入。

用户校正的三处契约（实现与测试都以此为准）：

- 坐标源码顺序是 `[visibility, evolution]`；`1.0`=100%、`0.01`=1%、`1.04`=1.04%，裸整数 `1` 被拒。拖到 1% 写 `0.01`；1.04 不得舍入成 1.0；只改一轴时必须保留另一轴的原始 token（fraction/percent 样式不混用）。
- 连线端点先按 id 查、再按 label 查；evolve 只按 id 查，缺失时 Pele 会静默省略趋势。`->`/`-->` 没有流向，只有 `+>`/`+<`/`+<>` 有流向；线型（实线/虚线）与流向是两个独立属性，可同时存在。改名只替换声明与引用 token，不重写其它行。
- 上游语料 19 份中 15 份可结构化编辑，4 份高级语法回退；支持样例必须未编辑逐字节往返、局部修改只动目标行；回退必须保留原文完整、给出物理行号与原因。

### 72.2 模型与保真

新增 `src/wardleyModel.ts`：

- `parseWardley` 保留 `leading`（frontmatter/头部注释）、原始行、标题/acc、阶段边界、节点 kind/strategy/inertia、link 的 dashed/flow/label/labelStyle、evolve、note；`WardleyUnsupportedError(reason, line, text)` 带物理行号与原文。
- `formatCoord` 以 0–100 表达语义值，写回时按原 token 样式：fraction 最多 4 位（1%→`0.01`、1.04%→`0.0104`），percent 且 >1 保留原值（1.04→`1.04`），100%→`1.0`，绝不输出裸整数。
- `readName` 支持裸名（含空格、连字符）、引号与转义；`parseEvolve` 从行尾坐标反向读名称。节点重写只替换名称/坐标区间，保留 `[[`、label 前空格、suffix 与行尾注释。
- `arrowFlow` 识别 `+>`/`+<`/`+<>`；`WardleyLink.labelStyle` 区分 `arrow` / `tail` / `none`。改箭头标签时保留 `+'label'>` 形式，不退化成行尾 `; label`。
- `serializeWardley` 未编辑返回原文；改名时同步所有 `link.from`/`link.to` 与 `evolve.component`，成功解析后才提交；节点增删、阶段边界全有或全无、note 越界、link label 含 `%%` 等进入 `validateWardleyDraft`。

### 72.3 画布、抽屉与布局

新增 `src/editor/wardleyCanvas.ts`：四段阶段带、SVG 连线（虚线/箭头 marker）、标签、note 菱形、节点按钮；拖动超过 3px 才开始，坐标按 0.1 量化，pointerup 一次 `markChanged({history:true})`；Esc/pointercancel/window blur/拖动中 Ctrl/Cmd+Z 恢复 `startDraft`；方向键 1、Shift 5，Delete 删除，Enter 打开抽屉并聚焦节点名，Home/End 到首尾。连线只在抽屉创建/编辑，画布不做自由连线。

新增 `src/wardleyModal.ts`：默认收起 `.pg-builder-form-drawer#pg-wardley-fields`（头「字段与图」，按钮「编辑字段/收起字段」+ aria）；画布 + Pele 预览 + footer；字段含标题/无障碍、阶段、节点（name/kind/visibility/evolution/strategy/inertia）、连线（from/to/dashed/flow/label）、evolve、note；撤销/重做先取消拖动；保存前 validate + render，失败禁用保存；导出用当前序列化；resizer 写回 `modalWidthRatio`/`modalHeightRatio`。

布局修复：`.pg-wardley-plot` 固定 `height: clamp(320px,48vh,620px)` 加 `max-height: calc(100% - 42px)`，展开抽屉后画布不再溢出内部滚动；`.pg-wardley-links` 从 `inset:0` 无显式尺寸改为 `width:100%;height:100%;overflow:visible`，修正 SVG 603×603 与 plot 603×348 不一致导致的连线端点偏移。

### 72.4 测试与构建

`npx tsc --noEmit -skipLibCheck` 干净；`npm test -- --reporter=dot` **753 例 / 68 文件全过**（Node v26.14.0、npm 11.7.0、vitest 2.1.9、jsdom 25.0.1；`wardleyModel` 24、`wardleyCanvas` 5、`wardleyModal` 6、`editCapability` 22）。`tests/wardleyModel.test.ts` 覆盖 19 份语料（15 支持逐字节、4 高级回退带行号）、CRLF/frontmatter/注释、单轴 token 保真、1%/1.04%、改名同步、中文引号与裸名、dashed×flow、箭头标签、阶段边界、增删节点/连线/注释、改后源码可被 Pele 解析。

manifest/package **0.33.0**；`main.js` **776,033 B** / `DAAF0EE6410DD42D9DACA02A08DFB4B843E21DFFE9BD530AC60D311A22E31C78`；`styles.css` **95,381 B** / `6656AFF6658AFE3F47D6B15A8D010F63C3E4609F20487BC1585F5BA5EAC00B11`；`manifest.json` **465 B** / `24BF8FA79BAC80E952313031EFB940BB3E080695C50524C13A9677F610EFD5BF`。已部署 E:/test，三哈希逐字节一致；备份 `_backup/test-vault-0.32.1`；宿主 0.33.0 enabled，`dev:errors` 无错误。

### 72.5 宿主表（E:/test，Obsidian 1.15.1）

| 场景 | 结果 |
| --- | --- |
| 宽 1500×950 收起 | modal 1115×769；canvas 629×610；plot 560×439；preview 433.9×610；SVG 411.9×297；无横向溢出 |
| 宽展开 | canvas 629×409；viewport 603×294；plot 560×238；drawer 629×183；form 142（内部滚动 2437）；preview 433.9×610 |
| 窄 780×900 收起 | canvas 673×435；plot 603×348；preview 699×198；SVG 204×147；抽屉 hidden、aria false |
| 窄展开 | body scroll 842/705；canvas 661×324；plot 603×236；drawer 687×280；form 239（内部滚动 2437）；preview 687×150 |
| 连线端点 | plot 615×348、`.pg-wardley-links` 615×348；三条线端点与节点中心一致（用户需求 334.5/245.5、自研模块2 456.9/297、采购组件 580.6/471.6） |
| 拖动/撤销 | `自研模块` → 59.9/80.2，标题变脏；撤销回 50/60；重做回 59.9/80.2 |
| 改名同步 | `自研模块`→`自研模块2`，link 与 evolve 同步；保存只动声明与引用行 |
| 箭头标签 | 标签「主流程」→「主流程 2」，源码保留 `"用户需求" +'主流程 2'> "自研模块2"` |
| 1.04% 保真 | 块3 `[0.95, 1.04]` 输入 1.04 保存仍为 1.04%，不改写 1.0；拖到 1% 写 `[0.95, 0.01]` |
| note / 阶段边界 | `标准电源 2` 保存为 `note "标准电源 2" [0.30, 0.49]`；边界改 0.2 后整行边界 token 归一化，已恢复 0.25/0.50 |
| pipeline 回退 | 块2 点编辑打开源码面板，Notice「第4行：这个 Wardley 图暂不支持结构化编辑：包含首版未支持的高级语法，请直接编辑源码。」 |

截图：`D:/AIH/OAI/_probe/wardley-033-wide-collapsed.png`、`wardley-033-wide-open.png`、`wardley-033-narrow-final.png`。

### 72.6 边界

首版只覆盖阶段/锚点/组件/基础连线/evolve/note；pipeline/annotations/annotation/accelerator/deaccelerator/forces 与未知指令带 `第N行` 回退源码；连线只在抽屉编辑，画布不创建新连线；label 偏移与 size 只读；阶段边界只能字段精确输入；真实触控、IME、大笔记虚拟滚动未覆盖。全语法拆到后续版本，不与核心版混批。

---
*本文档由当前实现状态生成；版本与测试数对应 **0.33.0**（2026-12-06），§4 与 §8.5 是历史快照，数字保留各自验收时口径。当前状态只看 §0。*

