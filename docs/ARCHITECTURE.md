# Pele 可视化工作台架构（0.36.0）

Pele 可视化工作台是 Obsidian 桌面插件。插件使用宿主 Pele 渲染 Mermaid，将用户操作写回笔记中的 Mermaid 代码块。历史版本、宿主验收和构建记录见 [CHANGELOG.md](CHANGELOG.md)。

## 项目与构建

- 插件 ID 为 `pele-visual-workbench`，最低宿主版本由 `manifest.json` 声明为 Obsidian 1.15.0。
- 源码在 `src/`，单测在 `tests/`，宿主用例在 `tests/fixtures/vault/`，Pele 语法示例在 [docs/samples/](samples/)。历史基线标签为 `v0.33.0-baseline`。
- `npm run build` 先执行 TypeScript 检查，再由 esbuild 校验 `package.json` 与 `manifest.json` 的版本、生成压缩后的 `main.js`。发布时同步两个清单和 lockfile。
- `npm run build`、`npm run dev` 与 `npm run check:styles` 共用 `scripts/build-styles.mjs`，按显式顺序合并 `src/styles/*.css` 并用 esbuild 压缩。样式改动在分段源文件中完成，提交时带上重新生成的根目录 `styles.css`，由 `check:styles` 逐字节校验。
- 安装需要 `main.js`、`styles.css` 与 `manifest.json`。宿主验收目录为 `<test-vault>\.obsidian\plugins\pele-visual-workbench\`，工作库位于 `<work-vault>`。
- 仅当旧 `pele-editor` 确认为本项目版本时才迁移设置并停用旧插件。身份判定在 `src/migration.ts`。

## 编辑入口与数据流

1. 阅读视图的编辑按钮、Live Preview 铅笔和光标命令汇到 `main.ts` 的 `openBlock(file, index, editor?)`。`entry.ts` 处理 CM6 装饰与 Live Preview 的 DOM 生命周期。
2. `blocks.ts` 负责定位围栏、处理引用层和确认代码块数量。分屏时从发起操作的编辑器反查文件，读取时优先使用实际打开的编辑器缓冲区。
3. `editCapability.ts` 为编辑入口和模板画廊判定编辑能力。`editorRegistry.ts` 按判定结果开窗并透传预解析模型。模型无法安全往返时进入 `sourceModal.ts`，保留原文并尽量给出行号。
4. 编辑器维护本地草稿与编辑历史，使用保存按钮、Ctrl/Cmd+S 或关闭确认里的「保存」显式写回。实时预览继续更新，原实时写回设置已移除。
5. `writeback.ts` 在写入前核对目标块内容，在打开的笔记中用一次 `replaceRange` 替换，未打开时用 `vault.process`。写回成功后更新草稿基线，关闭时由 `DirtyCloseGuard` 处理未保存修改。

## 原生 SVG 工作台分派

`editCapability.ts` 判断入口与可编辑范围，`editorRegistry.ts` 将预解析模型交给弹窗。下图列出可直接操作原生 SVG 的 8 类图，其余入口见 [能力矩阵](CAPABILITY-MATRIX.md)。

```text
editorRegistry.ts
├─ FlowEditorModal → PeleCanvas + flow/* → flowchart / swimlane-beta
├─ QuadrantWorkbenchModal → SvgStage + quadrantSvgAdapter.ts → quadrantChart
├─ SvgStageModal → SvgStage
│  ├─ WardleyModal + wardleyCanvas.ts → wardley-beta
│  └─ DataEditorModal + pieStage.ts → pie
└─ OutlineWorkbench → TreeOutline + SvgStage + 属性面板
   ├─ TreeViewWorkbenchModal + treeView/* → treeView-beta
   ├─ IshikawaWorkbenchModal + ishikawa/* → ishikawa-beta
   └─ TreemapWorkbenchModal + treemap/* → treemap-beta
```

## 编辑器公共层

- `editor/modalHost.ts` 的 `EditorModalHost` 组合 `EditorRuntime`、`bindModalResizer`、尺寸记忆、保存与导出动作。`editor/runtime.ts` 按弹窗所属窗口管理皮肤、Ctrl/Cmd+S、预览调度和资源释放。各编辑器保留自己的 Esc 分层，最后由 `editor/dirtyClose.ts` 决定如何关闭。
- `editor/shell.ts` 提供底栏、状态栏、预览面板及顶部标题槽。`editor/svgStage.ts` 管理独立的 SVG 挂载槽和叠层，共用缩放平移变换，将输入事件交给图种适配器。
- `editor/svgStageModal.ts` 为 Wardley 和 Pie 管理视口、保存基线与弹窗生命周期。`editor/outlineWorkbench.ts` 为三个大纲编辑器组合 `editor/treeOutline.ts`、画布、检查器和源码抽屉。重绘后重新绑定 SVG，用 `stage.userRect()` 更新选中框。
- `editor/smartCodeEditor.ts` 服务于源码工作台、三栏大纲和四象限抽屉。宿主 CM6 由 `editor/cm6Runtime.ts` 按需加载，缺失时使用文本框。四象限通过 `scrollToLine(line, { focus: false })` 定位源码，画布保留键盘焦点。
- `editor/snapshotHistory.ts` 提供公共草稿快照历史，`editor/drawerSplitter.ts` 管理 Timeline / Gantt 的详情分隔条。`editor/floating.ts` 按触发控件所在窗口定位轻量编辑浮层。

## 各编辑器的职责与保真边界

| 图类型 | 实现与约束 |
| --- | --- |
| Flowchart | `model.ts` 汇总导出 `flow/` 的类型、解析、序列化与操作。`editor/store.ts` 管选择与历史。嵌套子图与节点变更优先锚定受影响的行，序列化后重新解析校验语义。 |
| Swimlane | `editor/modal.ts` 与 Flowchart 共用 `editor/canvas.ts` 和 `editor/store.ts`。`flow/parse.ts` 读取头行方向，`flow/serialize.ts` 校验 `diagramKind`。命中泳道时只接受模型中的分组。 |
| TreeView | `treeView/*` 处理多根和树线。`editor/treeViewSvgAdapter.ts` 按先序、名称和类型绑定节点。五字段检查器原位更新，合并同一次编辑的 change 和 blur。 |
| Ishikawa | `ishikawa/*` 限定单根，第二条节点语句决定基准缩进。`editor/ishikawaSvgAdapter.ts` 分别处理鱼骨布局与窄幅树形布局。 |
| Treemap | `treemap/*` 仅将分组压入父栈，叶子存数值。`editor/treemapSvgAdapter.ts` 按聚合权重与稳定层序绑定矩形，跳过零权重分支。 |
| Mindmap | `mindmapModel.ts` 汇总导出 `mindmap/` 的类型、解析、序列化与操作，`mindmapModal.ts` 管大纲。预览用 `data-id` 和同名出现序号定位，多根回退源码。root/id 转换遇到不安全标签时拒绝变更。 |
| Pie | `dataEditors.ts` 和 `editor/pieForm.ts` 管理草稿、滑块和配色。`editor/pieStage.ts` 将扇区和图例映射到数据行。拖动滑块期间延迟重绘，提交时记一步历史。 |
| Timeline / Kanban / Gantt | 各自的 `*Model.ts`、`*Modal.ts`、`editor/*Canvas.ts` 组成语义编辑器。使用内部身份和物理行局部更新。Gantt 改期或改依赖前校验依赖图与隐式前序绑定。 |
| Quadrant | `quadrantWorkbenchModal.ts` 使用 `editor/quadrantSvgAdapter.ts` 反算点位，拖动中仅更新叠层。旧 `editor/quadrantCanvas.ts` 和 `styles/quadrant.css` 已退役。 |
| XYChart | `formSpec.ts` 与 `builderModal.ts` 提供表单，`xychartModel.ts` 局部更新坐标轴、数据系列与配置。 |
| User Journey | `journeyModel.ts`、`journeyModal.ts`、`editor/journeyCanvas.ts`。评分为 1–5 整数，移动任务时保留相关注释，双击或 Enter 打开任务快捷编辑。 |
| Wardley | `wardleyModel.ts` 汇总导出 `wardley/`。`wardleyModal.ts` 和 `editor/wardleyCanvas.ts` 处理字段与手势。`wardley/parse.ts` 标记 `pipeline` 等只读块，序列化时保留原文。 |
| 源码与模板 | `sourceModal.ts` 和 `sourceSession.ts` 管源码草稿、实时预览和保存前校验。Sequence 辅助插入由 `sourceAssist.ts` 生成。模板画廊 2.0 由 `gallery2.ts` 和 `templatesModal.ts` 处理，宿主语法见 [SYNTAX-MATRIX.md](SYNTAX-MATRIX.md)。 |

Wardley 源码坐标顺序是 `[visibility, evolution]`。保留未修改轴的原始 token，区分 `1.0`（100%）、`0.01`（1%）和 `1.04`（1.04%）。连线先按 id、再按 label 寻址。改名同步 link/evolve 引用，箭头标签保留原写法。 [WARDLEY-DESIGN.md](WARDLEY-DESIGN.md)

## 宿主渲染与导出契约

- `contract.ts` 记录最低宿主版本和选择器。生产渲染由 `main.ts` 加载宿主 Pele，消费 `render(source, options).svg`。npm 中的 `pele@1.13.0` 提供测试基线。
- Flowchart 与 Swimlane 由 `editor/canvas.ts` 渲染并叠加命中层，使用 `autoDirection: false`。节点、连线和子图依靠 Pele 的 `data-id`。重复边按模型 key 映射，重新排序后需复核 `linkStyle` 索引。
- `flow/appearance.ts` 计算带类填充的节点。单点和批量上色在写入前排除这些填充，源码变化后同步清理受管理记录与色序列。安全条按当前草稿计算未知语句的物理行号，计入受管理外观块的行数。
- 预览、模板缩略图和离屏导出使用 `mountSvg.ts` 将 Pele 输出作为 `image/svg+xml` 解析，检查根节点并挂到目标文档。Flowchart 与 Swimlane 画布已有独立的 XML 解析流程，渲染失败时保留旧图和交互叠层。
- 笔记内链依赖 `internal-link` 类和节点文本匹配笔记名。修改宿主选择器后，在真实 Obsidian 检查命中和内链行为。
- `snapshot.ts` 按当前草稿重新渲染并捕获计算样式。`export.ts` 负责 PNG / SVG / PDF 和复制 PNG。PDF 使用 2× 位图。
- `excalidrawBridge.ts` 筛选目标 leaf，在异步发布前再次校验视图、路径和只读状态。独立 Automate 实例在 `finally` 中释放。

## 改动时的检查点

- 源码模型先测无修改往返，再测最小改动后的重解析。覆盖注释、frontmatter、行序与同名标识。Obsidian 缓冲区可能已把 CRLF 归一化为 LF。
- 支持新字段时同时复核 `editCapability.ts`、模型与模板入口。遇到未认识的语法，沿用对应模型的保留或源码回退规则。
- 流程图和泳道图的文本抽屉保留 `CodeDrawer`。源码行定位由 `editor/drawer.ts` 镜像软换行测量。滚动意图以输入事件为准，`scroll` 回调负责绘制。
- 图表皮肤使用 `--pele-*`，编辑器 UI 使用 `--pg-*`。Air Bloom 外壳同步通过 `data-skin-sync` 启用。
- JSDOM 单测覆盖模型和可自动化的 UI 契约。宿主命中、Obsidian 模式切换、内链和导出按改动范围在测试库复核。 [CAPABILITY-MATRIX.md](CAPABILITY-MATRIX.md) · [DESIGN.md](DESIGN.md) · [STABILITY.md](STABILITY.md)

## 本地验证

0.36.0 的 Vitest 基线为 113 个文件、1,352 项测试。依赖检查覆盖 282 个模块，包含类型导入，循环依赖为 0。CI 在 Node 20 和 22 下运行六道门禁。

```powershell
npx tsc --noEmit -skipLibCheck
npm run lint
npm run check:cycles
npm run check:styles
npm test -- --reporter=dot
npm run build
```

将构建产物复制到测试库插件目录，再执行 `Obsidian.com vault=test plugin:reload id=pele-visual-workbench`。按 [交接指南](HANDOVER.md) 复核 8 类原生 SVG 工作台的命中、撤销和写回。

`scripts/obsidian-pele-probe.js` 可在 Obsidian 开发者控制台执行，报告 Pele 接口、节点、连线和 XY 图选择器。手工夹具生成入口为 `scripts/vault-fixtures.mjs`，性能夹具由 `npm run fixtures:perf` 生成。
