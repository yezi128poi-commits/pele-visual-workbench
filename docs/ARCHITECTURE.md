# Pele 可视化工作台架构

Pele 可视化工作台是 Obsidian 桌面插件。插件使用宿主 Pele 渲染 Mermaid，将用户操作写回笔记中的 Mermaid 代码块。历史版本、宿主验收和构建记录见 [CHANGELOG.md](CHANGELOG.md)。

## 项目与构建

- 插件 ID 为 `pele-visual-workbench`，最低宿主版本由 `manifest.json` 声明为 Obsidian 1.15.0。
- 源码在 `src/`，单测在 `tests/`，宿主用例在 `tests/fixtures/vault/`。基线标签是 `v0.33.0-baseline`。
- `npm run build` 先执行 TypeScript 检查，再由 esbuild 校验 `package.json` 与 `manifest.json` 的版本、生成压缩后的 `main.js`。发布时同步两个清单和 lockfile。
- `npm run build`、`npm run dev` 与 `npm run check:styles` 共用 `scripts/build-styles.mjs`，按显式顺序合并 `src/styles/*.css` 并用 esbuild 压缩。样式改动在分段源文件中完成，提交时带上重新生成的根目录 `styles.css`，由 `check:styles` 逐字节校验。
- 安装需要 `main.js`、`styles.css` 与 `manifest.json`。宿主验收目录为 `<test-vault>\.obsidian\plugins\pele-visual-workbench\`，工作库位于 `<work-vault>`。
- 仅当旧 `pele-editor` 确认为本项目版本时才迁移设置并停用旧插件。身份判定在 `src/migration.ts`。

## 编辑入口与数据流

1. 阅读视图的编辑按钮、Live Preview 铅笔和光标命令汇到 `main.ts` 的 `openBlock(file, index)`。`entry.ts` 处理 CM6 装饰与 Live Preview 的 DOM 生命周期。
2. `blocks.ts` 负责定位围栏、处理引用层和确认代码块数量。分屏时从发起操作的编辑器反查文件，读取时优先使用实际打开的编辑器缓冲区。
3. `editCapability.ts` 是编辑能力的分发入口，`main.ts` 与模板画廊共用。模型无法安全往返时进入 `sourceModal.ts`，保留原文并尽量给出行号。
4. 编辑器维护草稿与本地撤销栈，保存时调用 `writeback.ts`。写入前核对目标块内容，在打开的笔记中用一次 `replaceRange` 替换，未打开时用 `vault.process` 缩小竞态窗口。
5. 所有编辑器都维护本地草稿，使用底部保存按钮或 Ctrl/Cmd+S 显式写回。保存成功后更新基线，关闭前由 `DirtyCloseGuard` 处理脏草稿确认。

## 各编辑器的职责与保真边界

| 图类型 | 实现与约束 |
| --- | --- |
| Flowchart | `model.ts`、`flow/syntax.ts` 与 `flow/ops.ts` 管模型，`editor/store.ts` 管选择与历史。锚定序列化优先改写受影响的行，重新解析校验语义后才采用结果。整体重排也要通过复核。 |
| Mindmap | `mindmapModel.ts` 与 `mindmapModal.ts` 管大纲、树结构和序列化。预览用 `data-id` 和同名出现序号定位。多根回退源码。整图 root/id 写法转换会改变形状，遇到不安全标签原子拒绝。 |
| Pie / Gantt | `dataEditors.ts` 保留 Pie 公共入口，`editor/pieForm.ts` 与 `ganttModal.ts` 管理草稿及表单交互。Pie 的行身份关联注释与撤销，同名扇区采用首次出现的值，滑块在 `change` 时提交历史，最终由显式保存写回。 |
| Timeline / Kanban / Quadrant / XY | `formSpec.ts` 和 `builderModal.ts` 承接表单。Quadrant、XY 有专属模型，坐标和配置按安全边界局部更新。空 Quadrant 只有显式添加才生成点位。 |
| User journey | `journeyModel.ts`、`journeyModal.ts`、`editor/journeyCanvas.ts`。评分为 1–5 整数，布局操作按任务块搬移相关注释，按保存后重解析验收。 |
| Wardley | `wardleyModel.ts`、`wardleyModal.ts`、`editor/wardleyCanvas.ts`。首版支持阶段、锚点、组件、基础连线、evolve 和 note。高级指令带行号回退。 |
| 源码与模板 | `sourceModal.ts` 和 `sourceSession.ts` 管源码草稿、实时预览和校验。Sequence 辅助插入由 `sourceAssist.ts` 生成。模板在 `gallery2.ts`，宿主契约见 [SYNTAX-MATRIX.md](SYNTAX-MATRIX.md)。 |

Wardley 源码坐标顺序是 `[visibility, evolution]`。保留未修改轴的原始 token，区分 `1.0`（100%）、`0.01`（1%）和 `1.04`（1.04%）。连线先按 id、再按 label 寻址。改名同步 link/evolve 引用，箭头标签保留原写法。 [WARDLEY-DESIGN.md](WARDLEY-DESIGN.md)

## 宿主渲染与导出契约

- `contract.ts` 记录最低宿主版本和选择器。生产渲染由 `main.ts` 加载宿主 Pele，消费 `render(source, options).svg`。npm 中的 `pele@1.13.0` 提供测试基线。
- Flowchart 由 `editor/canvas.ts` 渲染并叠加命中层，使用 `autoDirection: false`。节点、连线和子图依靠 Pele 的 `data-id`。重复边按模型 key 映射，重新排序后需复核 `linkStyle` 索引。
- 预览、模板缩略图和离屏导出使用 `mountSvg.ts` 将 Pele 输出作为 `image/svg+xml` 解析，检查根节点并挂到目标文档。Flowchart 画布已有独立的 XML 解析流程，渲染失败时保留旧图和交互叠层。
- 笔记内链依赖 `internal-link` 类和节点文本匹配笔记名。修改宿主选择器后，在真实 Obsidian 检查命中和内链行为。
- `snapshot.ts` 按当前草稿重新渲染并捕获计算样式。`export.ts` 负责 PNG / SVG / PDF 和复制 PNG。PDF 使用 2× 位图。
- `excalidrawBridge.ts` 筛选目标 leaf，在异步发布前再次校验视图、路径和只读状态。独立 Automate 实例在 `finally` 中释放。

## 改动时的检查点

- 源码模型先测无修改往返，再测最小改动后的重解析。覆盖注释、frontmatter、行序与同名标识。Obsidian 缓冲区可能已把 CRLF 归一化为 LF。
- 支持新字段时同时复核 `editCapability.ts`、模型与模板入口。遇到未认识的语法，沿用对应模型的保留或源码回退规则。
- `editor/runtime.ts` 管理一次开窗的皮肤、关闭确认、防抖预览、导出菜单与资源释放。各编辑器保留自己的 Esc 层次，最终关闭交给 `DirtyCloseGuard`。
- 源码行定位由 `editor/drawer.ts` 镜像软换行测量。滚动意图以输入事件为准，`scroll` 回调负责绘制。
- 图表皮肤使用 `--pele-*`，编辑器 UI 使用 `--pg-*`。复用 `editor/shell.ts` 的状态栏、预览、底部操作区和导出入口。
- JSDOM 单测覆盖模型和可自动化的 UI 契约。宿主命中、Obsidian 模式切换、内链和导出按改动范围在测试库复核。 [CAPABILITY-MATRIX.md](CAPABILITY-MATRIX.md) · [DESIGN.md](DESIGN.md) · [STABILITY.md](STABILITY.md)

## 本地验证

```powershell
npx tsc --noEmit -skipLibCheck
npm run lint
npm run check:cycles
npm test
npm run build
```

将构建产物复制到测试库插件目录，再执行 `Obsidian.com vault=test plugin:reload id=pele-visual-workbench`。在笔记中打开 Flowchart、Wardley、Pie、Gantt 的编辑器，确认 SVG 尺寸、状态条与主要控件。

`scripts/obsidian-pele-probe.js` 可在 Obsidian 开发者控制台执行，报告 Pele 接口、节点、连线和 XY 图选择器。手工夹具生成入口为 `scripts/vault-fixtures.mjs`，性能夹具由 `npm run fixtures:perf` 生成。历史临时探针和一次性改写脚本存放于 `scripts/archive/`。
