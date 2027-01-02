# 工程交接与第二台电脑构建指南

本文档面向需要在**第二台电脑**接手源码、完成本地构建与 Obsidian 测试库验证的开发者（或后续维护者）。

---

## 1. 当前仓库状态基线

- **插件 ID**：`pele-visual-workbench`（显示名：**Pele 可视化工作台**）
- **基线版本** `0.36.0`，32 类图都有智能源码指南，其中 14 类有专用可视化编辑器，8 类可直接操作原生 SVG。模板画廊 2.0 有 48 个变体，中英文源码去重后共 88 份。能力边界见 [CAPABILITY-MATRIX.md](CAPABILITY-MATRIX.md)。
- **本地门禁基线** 六道门禁全部通过。Vitest 为 113 个测试文件、1,352 项测试。依赖检查覆盖 282 个模块，包含类型导入，循环依赖为 0。测试使用 `pele@1.13.0`，运行时由 Obsidian 提供 Pele。
- **宿主要求**：Obsidian Desktop **>= 1.15.0**（内置 Pele 渲染器，仅桌面端）
- **构建产物**：`main.js`（本地生成）、`styles.css`（按顺序合并并压缩，仓库追踪）、`manifest.json`。
- **写回行为** 预览随草稿更新。点击「保存」、按 `Ctrl/Cmd+S` 或在关闭确认中选「保存」才写回当前块。切换「源码」时传递草稿和最近一次保存成功的基线。分屏优先使用发起编辑的窗格，失效时查找同文件的源码视图，再回退到 `vault.process`。

---

## 2. 第二台电脑接手与构建步骤

### 第一步：准备基础环境

1. **Git**：安装 Git 客户端并配置好身份信息：
   ```powershell
   git config --global user.name "你的名字"
   git config --global user.email "你的邮箱"
   ```
2. **Node.js** 安装 **Node.js >= 20**。仓库 CI 使用 Node 20 和 22。
3. **Obsidian**：安装桌面端 Obsidian **>= 1.15.0**，并准备一个**独立的测试库**（例如 `D:\Obsidian-TestVault`），**切勿直接在日常工作库中调试未验证产物**。

### 第二步：从 GitHub 获取源码

方式 A（推荐，保留完整 Git 提交历史，便于后续继续提交）：

```powershell
git clone https://github.com/yezi128poi-commits/pele-visual-workbench.git
cd pele-visual-workbench
```

方式 B（直接下载 ZIP 压缩包）：

1. 在 GitHub 仓库页面点击 `Code` → `Download ZIP`，解压到本地工作目录；
2. 打开终端进入解压后的根目录（包含 `package.json` 的目录）。

### 第三步：安装依赖并跑通门禁

进入仓库根目录后，使用 `npm ci` 严格按照 `package-lock.json` 还原依赖（避免锁文件漂移）：

```powershell
npm ci
```

> 若网络/peer 依赖提示兼容警告，可改用 `npm ci --legacy-peer-deps`。

按 CI 顺序运行六道门禁。下列测试命令使用精简输出。

```powershell
npx tsc --noEmit -skipLibCheck
npm run lint
npm run check:cycles
npm run check:styles
npm test -- --reporter=dot
npm run build
```

`check:styles` 先逐字节检查仓库中的 `styles.css`。改过样式源文件时，先运行 `npm run build:styles`，并将生成的 `styles.css` 与样式源文件一起提交。

生产构建由 `esbuild.config.mjs` 检查 `package.json` 与 `manifest.json` 的版本号，空值或版本不一致会中止构建。升级版本时同步 `package-lock.json` 顶层和 `packages[""]` 的版本号。构建成功后根目录会生成压缩后的 `main.js` 与 `styles.css`。

### 第四步：部署到第二台电脑的 Obsidian 测试库

在你的 Obsidian 测试库中创建插件目录（若不存在）：

```text
<你的测试库路径>\.obsidian\plugins\pele-visual-workbench\
```

将以下 **3 个文件** 复制到该目录：

1. `main.js`（刚构建生成）
2. `styles.css`（刚构建生成）
3. `manifest.json`（仓库根目录自带）

之后在 Obsidian 的 `设置 → 第三方插件` 中启用 **Pele 可视化工作台**（或点击重载插件）即可开始验证与开发。

### v0.36.0 宿主复核

- 在测试库的 Obsidian 开发者工具中运行 `scripts/obsidian-pele-probe.js`。它采集 12 类图的 SVG 结构，并调用插件的 `probeCm6Exports()`。CM6 可用性以插件 CommonJS 作用域的结果为准。
- 在主窗口和独立窗口缩放、平移四象限图后拖点，检查准星与单步撤销。打开 CM6 抽屉后点选图上的点，确认滚动定位后画布仍响应方向键。输入源码后直接保存或切换源码，核对草稿。
- 检查 Wardley 的 `pipeline` 只读保留和组件拖动。点击饼图图例定位数据行，拖动滑块后单步撤销。
- 在三栏工作台分别验证目录树的同名文件和五项属性、鱼骨图的同名原因与单根限制、矩形树图的零值节点与删空保存。重命名和撤销后检查选中框位置。
- 在泳道图中新建泳道并跨泳道连线，核对头行方向。在流程图和泳道图混选带类填充的节点进行配色，保存重开。修掉最后一条未知语句后立即从安全条切到源码，检查最新草稿。
- 用 [官方示例](samples/官方示例.md) 的 EventModeling 图连续点击同一张 `AddItem` 卡片，核对时间框和数据卡间的循环跳行。输入错误后检查旧图淡化与保存拦截，修复后确认聚光恢复，导出图中无交互光环。

---

## 3. 日常开发与双机防纠缠工作流

如果你同时保留第一台电脑作为“存档备份”，在第二台电脑继续开发：

1. **平时只做本地提交，不自动推远程**：
   - `git commit` 只会写入本地 `.git`，不会联网同步；
   - 在 VS Code 等 IDE 中**不要**点击“Sync Changes（同步更改）”，只在需要备份里程碑时于终端手动 `git push`。
2. **建议以单机为主推源**：
   - 交接完成后，固定由**第二台电脑**向 `origin/main` 推送；
   - 第一台电脑仅在需要同步查看时执行 `git pull`，避免双机同时改动产生分叉冲突。
3. **开发调试命令**：
   - `npm run dev` 运行一次开发构建，输出带 sourcemap 的 `main.js` 和压缩后的 `styles.css`。
   - 在 `src/styles/*.css` 修改样式。`scripts/build-styles.mjs` 按固定顺序合并和压缩，由 `npm run check:styles` 逐字节校验根目录产物。

---

## 4. 源码目录与交接文档索引

### 核心源码分层

- `src/main.ts` / `src/entry.ts` / `src/blocks.ts`：插件入口、CM6 与阅读视图按钮挂载、代码块定位
- `src/editCapability.ts` / `src/editorRegistry.ts` / `src/editSession.ts` / `src/writeback.ts`：编辑能力判定、预解析结果分发、保存闸门与安全写回
- `src/editor/modalHost.ts` / `runtime.ts` / `modalResize.ts` / `shell.ts`：通用弹窗宿主、生命周期、尺寸记忆、预览、顶部标题和底栏动作
- `src/model.ts` / `src/mindmapModel.ts` / `src/wardleyModel.ts`：模型兼容入口，类型、解析、序列化与操作分别位于 `src/flow/`、`src/mindmap/`、`src/wardley/`
- `src/editor/modal.ts` / `src/editor/canvas.ts` / `src/editor/store.ts` 负责 Flowchart 与 Swimlane 的结构画布、选择及历史。Mindmap 的大纲由 `src/mindmapModal.ts` 管理。
- `src/dataEditors.ts` / `src/editor/pieForm.ts` / `src/editor/pieStage.ts` 负责饼图数据、配色、扇区与图例定位。
- `src/ganttModal.ts` / `src/timelineModal.ts` / `src/kanbanModal.ts`：Gantt、Timeline、Kanban 语义编辑器，各有专属模型与画布
- `src/journeyModel.ts` / `src/journeyModal.ts` / `src/editor/journeyCanvas.ts`：User Journey 语义画布
- `src/wardleyModel.ts` / `src/wardleyModal.ts` / `src/editor/wardleyCanvas.ts` 负责 Wardley 原生 SVG 交互、字段抽屉和高级语法只读保护。
- `src/formSpec.ts` / `src/builderModal.ts` / `src/xychartModel.ts` 负责 XYChart 表单。四象限由 `src/editCapability.ts` 优先分发到独立结构工作台。
- `src/gallery2.ts` / `src/templatesModal.ts` / `src/i18n.ts`：模板画廊 2.0（两级双语模板看板）与中英词典
- `src/appearance.ts` / `src/snapshot.ts` / `src/export.ts` / `src/excalidrawBridge.ts`：皮肤、导出与 Excalidraw 桥接
- `src/styles/`：按功能拆分的样式源文件

### v0.36.0 核心模块地图

旧四象限画布 `src/editor/quadrantCanvas.ts`、样式 `src/styles/quadrant.css` 和两份旧画布测试已退役。点位编辑回归用例见 `tests/quadrantWorkbench.test.ts`。

| 入口与模块 | 职责与定位线索 |
| --- | --- |
| `src/editor/svgStage.ts`、`src/mountSvg.ts` | 安全挂载原生 SVG，管理独立叠层、缩放平移、坐标反算、手势取消和失败时的旧图 |
| `src/editor/svgStageModal.ts`、`src/editor/pieStage.ts`、`src/editor/wardleyCanvas.ts` | Pie 与 Wardley 共用弹窗和视口管理，分别实现扇区定位和地图交互 |
| `src/editor/outlineWorkbench.ts`、`src/editor/treeOutline.ts` | 共用三栏布局、大纲操作、SVG 选中框、属性面板、撤销与智能抽屉 |
| `src/ishikawaWorkbenchModal.ts`、`src/ishikawaModel.ts`、`src/ishikawa/*`、`src/editor/ishikawaSvgAdapter.ts` | 单根鱼骨图、原因显示顺序、鱼骨和窄幅树形两种 SVG 布局 |
| `src/treemapWorkbenchModal.ts`、`src/treemapModel.ts`、`src/treemap/*`、`src/editor/treemapSvgAdapter.ts` | 分组、叶子、数值与样式类，按权重顺序核对同名矩形 |
| `src/flow/parse.ts`、`src/flow/serialize.ts`、`src/flow/appearance.ts`、`src/editor/modal.ts` | 以 `diagramKind` 区分泳道和流程图。校验头行，保护 `classDef` 填充，按草稿物理行更新安全条 |
| `src/editor/partialBanner.ts` | 显示部分支持提示、保留行示例和源码入口，供编辑器扫描保留行中的引用 |
| `src/quadrantWorkbenchModal.ts`、`src/editor/quadrantSvgAdapter.ts`、`src/quadrantModel.ts` | 点位与文字命中、绘图区反投影、拖动提交、检查器和逐行保真序列化 |
| `src/treeViewWorkbenchModal.ts`、`src/editor/treeOutline.ts`、`src/editor/treeViewSvgAdapter.ts` | 多根大纲、键盘操作、原生 SVG 反选和重命名。绑定前核对整棵树的先序、名称和节点类型 |
| `src/treeViewModel.ts`、`src/treeView/{types,parse,serialize,ops}.ts` | 目录树模型入口及实现，处理缩进、树线、节点属性和层级变更 |
| `src/cm6Probe.ts`、`src/editor/cm6Runtime.ts` | 前者只读探测宿主导出，后者按需加载 `view`、`state`、`language`、`autocomplete` 和 `commands`。构建时 `@codemirror/*` 保持外部依赖 |
| `src/editor/smartCodeEditor.ts`、`src/editor/peleTokens.ts` | SourceModal、四象限抽屉与三栏大纲抽屉共用的 CM6 编辑器、Flexoki 七色词法、行装饰与光标通知。加载或初始化失败时回退到 `textarea` |
| `src/syntaxGuides.ts`、`src/syntaxWizards.ts`、`src/sourceAssist.ts`、`src/assistModal.ts` | 32 类双语速查、片段和 `%%` 注释，20 类声明式向导及独立的时序图向导 |
| `src/editor/sourceContext.ts` | 识别物理行、嵌套区块和邻近语句，生成空行提示并查找尚未定义的数据卡 |
| `src/sourceModal.ts`、`src/sourceSession.ts`、`src/editor/sourceFocusSync.ts` | 管理草稿、预览与保存闸门。成功渲染后构建行与 SVG 节点的索引，过滤跳行回声，输入或预览失效时清理索引 |

### 设计与历史文档

- [ARCHITECTURE.md](ARCHITECTURE.md)：模块职责、数据流、Pele 宿主契约与本地验证说明
- [DESIGN.md](DESIGN.md)：编辑器 UI token 与视觉设计规范
- [CAPABILITY-MATRIX.md](CAPABILITY-MATRIX.md) / [SYNTAX-MATRIX.md](SYNTAX-MATRIX.md)：各图表编辑能力与宿主语法支持矩阵
- [WARDLEY-DESIGN.md](WARDLEY-DESIGN.md)：Wardley 编辑器专题设计
- [STABILITY.md](STABILITY.md)：保存一致性、回退与稳定性契约
- [CHANGELOG.md](CHANGELOG.md)：历史版本与宿主验收归档记录
