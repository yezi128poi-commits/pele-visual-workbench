# 0.14 宿主稳定性验收清单

- 版本：pele-editor 0.14.4
- 宿主：Obsidian 1.15.1（桌面端），测试库 <test-vault>
- 日期：2026-11-23
- 范围：m09237 第 2 项“完成宿主使用稳定性验收”
- 结论：入口、分屏写回、Ctrl+S、Esc 层级、草稿关闭、实时写回、设置页、流程图 PNG 导出、quadrantChart 表单与 PNG/SVG/PDF 导出已通过；0.14.4 补验坐标精度、描边提示、导出说明、空白入口与 CRLF 入口；真实触控、设置页下拉鼠标点击、分屏下实时模式快速切色、Esc 偶发吞键仍未覆盖。

## 1. 验收矩阵

| 项目 | 方法 | 结果 | 证据 / 备注 |
| --- | --- | --- | --- |
| 阅读视图入口 | 8 个 mermaid 块，点击每个 `.pg-edit-badge`，核对弹窗图表类型 | 通过 8/8 | 阅读视图会虚拟化，未滚动时只渲染 7 个 badge；计数需过滤 `getClientRects().length > 0` |
| Live Preview 入口 | `mode:'source', source:false`，点击 8 个 `.pg-embed-edit` | 通过 8/8 | 类型依次为 flowchart/pie/gantt/timeline/kanban/quadrant/xychart/mindmap |
| 源码模式入口 | `mode:'source', source:true`，点击 8 个 `.pg-block-edit` | 通过 8/8 | 按钮挂在闭合围栏下一行 |
| 分屏入口 | 左右分屏各开一个笔记，active 在右，点击左 pane 的铅笔 | 0.14.0 修复后通过 | 修复前打开的是右侧笔记的图；修复后打开左侧 3 节点图，active 不变 |
| 分屏写回 | 在左 pane 弹窗改节点文字并保存，读两个文件 | 通过 | 只改 `_probe-stab-main.md`；`_probe-stab-other.md` 未变；Obsidian 落盘有约 2–3s 延迟 |
| Ctrl+S 提交当前输入 | 聚焦节点文字框，模拟输入后立即派发 Ctrl+S | 0.14.1 通过 | 保存后文件为新值，弹窗保持打开 |
| Esc 层级：输入框 | 聚焦输入框，按 Esc | 通过 | 第一次只 blur，弹窗不关 |
| Esc 层级：选择 | 再按 Esc | 通过 | `节点 → 图表外观` 变为 `图表外观 → 属性` |
| Esc 层级：脏关闭 | 修改后按 Esc | 通过 | 弹“有未保存的修改 / 保存 / 放弃 / 继续编辑” |
| Esc 无脏关闭 | 未修改按 Esc | 通过 | 直接关闭，modal 数 0 |
| 表单草稿保存 / 放弃 | Pie 数值改后保存；再改后关闭并放弃 | 通过 | 保存写盘；放弃保留旧值并关闭 |
| 实时写回 | 设置 `realtime=true`，连续输入 | 0.14.1 通过 | 260ms 防抖后写入；约 3.2s 后磁盘可见 |
| 实时快速关闭 | 输入后 60ms 内点关闭，选择保存 | 0.14.1 通过 | 最后一个值写入；revision 队列防止旧 flush 覆盖新草稿 |
| 设置页 | 打开插件设置，核对 9 项并切换实时写回 | 通过 | 语言/导出目录/皮肤/应用范围/颜色预设/色序列预设/实时写回/PNG 倍率/导出背景；toggle 落盘 |
| 导出（流程图） | 流程图工具栏“导出”，点 PNG（3×，跟随外观） | 通过 | Notice：已导出 PNG：可视化/_probe-stab-main.png；同菜单含透明 PNG/SVG/PDF/复制 PNG/复制源码 |
| 表单导出（quadrantChart） | 0.14.3 四象限表单底部“导出”，分别点 PNG 3× / SVG / PDF 2× | 通过 | `可视化/_probe-quadrant.png`（1500×1500，红点绿描边）、`.svg`（`circle r=9`、`fill:rgb(255, 0, 0)`、`stroke:rgb(0, 170, 0)`）、`.pdf`（28,221 B）均与笔记一致 |
| 四象限坐标精度 | 0.14.4 `_probe-quadrant-precision.md`：只改颜色、只改 X、只改 Y、三位以上小数 | 通过 | 颜色改动后 `[0.125, 0.876]` 原串保留；只改 X 后 Y 仍 `0.876`；只改 Y 后 X 仍 `0.1234`；B 不变 |
| 四象限描边提示 | 只填 `stroke-color`、不填 `stroke-width` | 通过 | 行 `is-warn`，`title` 提示“设置描边颜色后需填写描边粗细”；补 `2px` 后警告消失 |
| 表单导出说明 | 打开表单“导出”按钮与菜单 | 通过 | 按钮 `title` 与菜单首项均说明“包含尚未保存的修改”；首项为禁用说明 |
| 空白入口新建 | `_probe-quadrant-new.md` 只有 `quadrantChart` 的块 | 通过 | 表单预填两个示例点；填标题/轴/象限/两点后保存、重开回显、Pele 渲染与 PNG 导出一致（`可视化/_probe-quadrant-new.png`） |
| CRLF 入口 | `_probe-quadrant-crlf.md` 原文件 CRLF；宿主 buffer 与保存后磁盘 | 说明 | Obsidian 编辑器 buffer 已统一为 LF，保存后磁盘也是 LF；模型层 CRLF 往返由单测覆盖，不能宣传为插件跨宿主保留 CRLF |
| 真实触控 | 打开、滚动、选择、表单 | 未测 | 当前无触控设备；合成 pointer 事件不等于真实触控 |
| 设置页下拉鼠标点击 | 皮肤/范围/倍率/背景 | 未测 | 本轮只验证设置项存在与 toggle 落盘 |
| 分屏下实时快速切色 | 左右 pane + realtime | 未测 | 写回目标已在分屏草稿模式验证 |
| Esc 偶发吞键 | 浮层关闭后的下一次 Esc | 未解决 | 0.12.4 记录：selected=0 且 activeElement 为 toolbar BUTTON 时仍可能不关；宿主键盘路径无自动化 |
| SVG/PDF/复制 PNG 本轮重跑 | 0.14.1 流程图菜单 / 0.14.3 表单菜单 | 部分通过 | 0.14.3 表单已重跑 PNG/SVG/PDF；流程图工具栏的 SVG/PDF/复制 PNG 仍沿用 0.12.8 结论 |

## 2. 本轮修复的缺陷

### 2.1 分屏下铅笔打开另一篇笔记（0.14.0）

- 复现：左右分屏，右 pane 为 active；点击左 pane 的 `.pg-embed-edit`，弹窗显示右 pane 的 2 节点图。
- 根因：`src/entry.ts` 的铅笔在 `mousedown` 上 `preventDefault()+stopPropagation()`，所在 leaf 不会获得焦点；`src/main.ts` 的入口回调只拿行号，用 `activeMarkdown()` 取当前笔记。
- 修复：`OpenAt` 回调增加 `EditorView`；`markdownForEditor(view)` 遍历 `getLeavesOfType("markdown")`，用 `md.containerEl.contains(view.dom)` 找到铅笔所属的 `MarkdownView`，找不到才回退 active。
- 回归：左 pane 点击打开左图（3 节点/2 连线），active 仍是右 pane。

### 2.2 Ctrl+S 保存旧值（0.14.1）

- 复现：节点文字框输入后立即 Ctrl+S，文件仍是旧文字。
- 根因：Inspector 文本框只在 `change`/`blur` 提交；Ctrl+S 不触发 blur。
- 修复：`FlowEditorModal.save()` 先 `commitFocusedField()`，弹窗内 input/textarea 执行 `blur()`，再取 store。
- 回归：模拟输入后立即 Ctrl+S，文件为新值。

### 2.3 实时写回是死配置、且缺少 flush 时序（0.14.1）

- 现状：`DataEditorModal` 曾硬编码 `realtime: false`，设置页无开关，data.json 里的 `realtime` 不生效；HANDOFF/README 却写“实时写回默认开启”。
- 修复：设置页加“饼图 / 甘特表单实时写回”，默认关闭；`main.ts` 读取设置并传入。
- 时序：`revision + flushChain` 串行化，较旧的 flush 不能把较新的草稿写回；关闭时只清定时器，`save()` 会追到最新 revision。
- 回归：连续输入后 3.2s 落盘；输入后 60ms 关闭并保存，最后一个值落盘。

### 2.4 高级表单语法静默丢失（0.14.2）

- 问题：通用表单（timeline/kanban/quadrant）只认识自己暴露的字段。象限每点 `radius/color/stroke-color/stroke-width`、看板 `@{...}` 元数据、时间线 `timeline TD` 方向会在保存时被重新生成吞掉。
- 修复：`capabilityFor()` 检测这些不可往返语法，直接返回 `editor:"none"`、`mode:"source"`、`safety:"partial"`；打开源码面板并 Notice“这个图包含表单暂未覆盖的语法，已改用源码编辑，避免保存时丢失。”
- 回归：高级象限/看板/时间线打开源码面板；普通时间线/看板/象限仍打开表单。
- 0.14.3 后续：直接把点上的 `radius/color/stroke-color/stroke-width` 纳入表单，只把 `classDef`、`:::`、未知点样式留给源码；见 2.5。

### 2.5 quadrantChart 表单与导出（0.14.3）

- 新增 `src/quadrantModel.ts`：逐行解析/序列化，未改的 directive、point、注释、frontmatter、空行原样保留；只改操作命中的行。
- 表单字段改为任务语言：标题、X/Y 两端、四象限、点名称、位置、大小、颜色、描边；行级校验覆盖空名称、坐标 0–1、整数半径、合法颜色、描边宽度。
- 高级语法仍退源码：`classDef` 行、点上 `:::`、未知样式键；标签里的 `color:`/`radius:` 与注释不误判。
- 表单底部新增“导出”，复用当前预览 SVG；PNG/SVG/PDF 已实际导出并与预览一致。
- 宿主证据：单点写样式只改该行；frontmatter/config/注释/未改点保留；无修改重开保存 SHA256 不变；classDef/未知样式打开源码面板并提示。

### 2.6 四象限精度与提示（0.14.4）

- 精度：`clamp01()` 被替换为 `coordinate(raw, original)`；未改坐标复用原串，改动坐标按输入精度输出并 clamp 0–1，避免只改颜色也把 `[0.125, 0.876]` 四舍五入成 `[0.13, 0.88]`。
- 描边：只填 `stroke-color` 时 Pele 不画描边，表单现在标黄并提示补 `stroke-width`；这是提示，不阻止保存。
- 导出：按钮 `title` 与菜单禁用首项都说明导出的是当前预览、包含未保存修改。
- 空白入口：只有 `quadrantChart` 的块会预填两个示例点，轴/象限为空；填写后保存、重开、渲染与 PNG 导出均通过。
- CRLF：模型层单测保证 `\r\n` 往返；宿主实测 Obsidian buffer 已统一 LF，写回后磁盘也是 LF。

## 3. 剩余风险

1. 真实触控无设备，不能声称移动端或触屏体验已验证；manifest 仍是 `isDesktopOnly: true`。
2. Esc 偶发吞键仍缺宿主键盘自动化；复现需记录 `selected`、`selection.kind`、`edgeMenuOpen`、`activeElement`、`defaultPrevented` 与实际按键序列。
3. 分屏 + 实时模式 + 快速切色未组合验收。
4. 0.14.3 表单已重跑 PNG/SVG/PDF；0.14.4 补验空白入口导出的 PNG；流程图工具栏的 SVG/PDF/复制 PNG 仍沿用 0.12.8 结论，未逐项重跑。
5. 0.14.4 的 CRLF 只在模型层保真；宿主 Obsidian 已统一 LF，不能承诺插件跨宿主保留 CRLF。
6. 0.14.4 的描边提示只是校验，不自动补默认 `stroke-width`。
5. 阅读视图虚拟滚动只覆盖 8 个块，未覆盖上百块的大笔记滚动性能与重复挂载。

## 4. 复现与回归建议

- 宿主 CLI：`Obsidian.com vault=test`，插件重载用 `plugin:reload id=pele-editor`；复杂 DOM 检查用 `eval`，长脚本建议 base64 传入。
- 每次重载后先清残留弹窗：
  ```js
  document.querySelectorAll('.pg-modal,.pg-data-modal,.modal-container').forEach(m => m.remove());
  document.body.classList.remove('modal-open');
  ```
- 分屏检查用 `app.workspace.getLeaf('split','vertical')`，左右各开一个笔记，确认 active leaf；点击前记录 `app.workspace.activeLeaf.id`。
- 写回检查要等 2–3s 再读磁盘，避免把 Obsidian 落盘延迟误判为未保存。
- 自动化测试覆盖纯逻辑与 DOM 顺序；宿主生命周期（leaf/焦点/虚拟滚动/真实键盘）仍应保留手工验收记录。
