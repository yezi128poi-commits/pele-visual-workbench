# Pele 可视化工作台（pele-visual-workbench）

> 在 Obsidian 桌面端（`>= 1.15.0`）编辑 Mermaid 代码块。11 类图有专用可视化编辑器，32 类图都能在源码工作台中边写边看宿主 Pele 渲染的原生 SVG。

---

## v0.35.0 亮点

- **四象限单画布**。在 `quadrantChart` 的原生 SVG 上拖点，双击点位、象限名或轴标签就地编辑，双击绘图区空白处加点。拖动时只更新透明叠层，以 60fps 为目标，松手后一次渲染、一个撤销步。`Fail-Partial` 模式会提示并保留 `classDef`、`:::` 和未知样式，未修改的行逐字节保真。
- **目录树双模工作台**。`treeView-beta` 支持多根大纲与原生 SVG 双向选中。缩进和 `├──` / `└──` 树线写法都能编辑，调整层级或顺序后自动重算树线。按 `Ctrl/Cmd+/` 展开源码抽屉。
- **智能源码工作台**。复用宿主 CodeMirror 6（CM6），零新增运行时依赖。Pele Flexoki 七色着色区分节点、标签和标点。空行根据当前区块提示填法，语法出错时淡化保留上次成功的预览。移动光标可点亮关联节点，连续点击同一节点可在定义行和引用行间循环跳转。
- **双语语法指南和填空向导**。32 类图提供中英文速查和片段，20 类配有 Quicker 式声明式填空向导。例如，事件建模可自动找出待补的数据卡，桑基图支持中文和 Unicode 节点名，如 `广告,访问,100`。
- **模板画廊 2.0**。按使用场景或可视化能力筛选 48 个模板变体，中英文共 88 份去重源码。勾选「插入时附带 %% 语法提示注释」，可在图种声明下方看到格式与注意事项。
- **定位与写回**。按 CommonMark 围栏规则跳过 Markdown 示例中的 Mermaid 块。同一笔记分屏时优先写回发起编辑的窗格，窗格失效后回退到同文件的其他源码视图或磁盘。各可视化编辑器的「源码」入口会带上当前草稿和最近一次成功保存的版本。

## 核心功能

- **多层级可视化编辑**
  - **结构画布 / 大纲**：`flowchart`（节点/连线拖拽、子图打包、连线配色、节点外观批量配色）、`mindmap`（大纲编辑、形状下拉、多行标签、复制分支、设为根、root ⇄ id 转换）。
  - **原生 SVG 工作台**。`quadrantChart` 用画布和属性面板编辑点位，`treeView-beta` 用大纲编辑树结构。
  - **语义画布 + 详情抽屉**。`journey`（任务评分和分段）、`wardley-beta`（组件演进与连线）、`gantt`（排期与前置任务）、`timeline`（分组、时间点和事件）、`kanban`（多列看板与卡片元数据）。
  - **数据表单**：`pie`（滑块、占比、排序和配色）、`xychart`（坐标轴、系列数据和配色）。
  - **源码与实时预览**。其余 21 类图直接进入源码工作台。宿主缺少 CM6 能力时自动切换到纯文本框。保存修改前由 Pele 进行解析和渲染双重校验。
- **外观皮肤与高清导出**：跟随 Obsidian 或选择四套 Air Bloom 皮肤，支持整窗或仅弹窗。可导出 `1×–4×` PNG、自包含 SVG、`2×` PDF，或复制 PNG。
- **Excalidraw 桥接**：一键将当前草稿以 Mermaid 原生元素或 SVG 插入已打开的 Excalidraw 画布。
  - 发送到 Excalidraw（需 Excalidraw Extras 的 Mermaid 能力）以ex绘制样式插入。
  - svg 插入 Excalidraw 以看见的样式插入。

   <img width="2719" height="1753" alt="PixPin_2026-12-19_22-52-16" src="https://github.com/user-attachments/assets/d39f66e7-ee58-45a0-81d7-6afdb542b7d9" />

---

## 界面展示

> <img width="2792" height="1688" alt="PixPin_2026-12-19_22-40-11" src="https://github.com/user-attachments/assets/20b9f318-f08b-4518-b8a7-4580308ce2a5" />
<img width="1938" height="1692" alt="kanban" src="https://github.com/user-attachments/assets/1c97f854-f5ac-4de6-a9d6-6f3eba785429" />
<img width="2358" height="1524" alt="ex" src="https://github.com/user-attachments/assets/854da560-05c5-4e62-8887-fc31cab1cabe" />

> 1. **模板画廊 2.0**：一级能力星标筛选与二级双语模板预览
> 2. **Flowchart / Wardley 工作区**：画布编辑 + 右侧实时预览 / 属性面板
> 3. **表单编辑器与导出**：Gantt 依赖选择 / Pie 配色与高清导出

---

## 常用入口

| 入口 | 说明 |
| --- | --- |
| 命令面板 → `Pele 可视化工作台: 编辑 Mermaid 结构` | 光标停在 Mermaid 代码块内即可打开 |
| 左侧功能区 → 模板图标 | 打开「模板画廊 2.0」，在光标处插入 Mermaid 模板 |
| 编辑器右键菜单 → `在 Pele 可视化工作台中打开` | 从光标所在代码块直接进入 |
| Live Preview / 阅读视图 → 图表左上角铅笔 | 悬停渲染后的图表即可打开编辑器 |

修改先留在草稿。点击「保存」或按 `Ctrl/Cmd+S` 写回当前 Mermaid 块。预览区支持滚轮缩放、拖拽平移、适配和重置。

---

## 快速构建与交接

环境要求：**Node.js >= 20**、**Git**、**Obsidian Desktop >= 1.15.0**。

```powershell
git clone https://github.com/yezi128poi-commits/pele-visual-workbench.git
cd pele-visual-workbench
npm ci
npm test
npm run build
```

构建后将 `main.js`、`styles.css`、`manifest.json` 复制到测试库的 `.obsidian/plugins/pele-visual-workbench/` 目录即可启用。

> 详细的**接手流程、6 道门禁命令、双机 Git 防纠缠工作流及模块结构**，请参阅：  
> 👉 [工程交接与第二台电脑构建指南](docs/HANDOVER.md)

---

## 文档索引

- [docs/HANDOVER.md](docs/HANDOVER.md) — 接手、构建部署与交接说明
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — 模块架构、数据流与宿主契约
- [docs/DESIGN.md](docs/DESIGN.md) — 编辑器 UI Token 与设计规范
- [docs/CAPABILITY-MATRIX.md](docs/CAPABILITY-MATRIX.md) — 各图表编辑能力边界矩阵
- [docs/SYNTAX-MATRIX.md](docs/SYNTAX-MATRIX.md) — 宿主语法支持矩阵
- [docs/STABILITY.md](docs/STABILITY.md) — 宿主验收清单
- [Pele 官方语法示例](docs/samples/官方示例.md) — 仓库内的 Mermaid 示例
- [docs/CHANGELOG.md](docs/CHANGELOG.md) — 历史版本与宿主验收归档

---

## 使用声明与致谢
- 主要由AI工程开发。学习了不少大佬的插件交互和界面，融合了一份自己感觉还凑合的pele可视化编辑器。也希望后续有更好的pele-mermaid插件。
- 本仓库为**个人存档与非商用学习交流**公开项目，**禁止任何形式的商业用途或二次打包售卖**。
- 开发过程中参考了 Obsidian / Pele 生态公开文档及社区插件实践思路；部分内置模板精简整理自官方示例 [Examples · Pele](https://pele.run/examples)。
