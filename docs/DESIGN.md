# Pele 可视化工作台 · UI 设计基础层

> 目标风格：**Figma-inspired Professional**。工具感、精确、克制。浅色参考 Figma 属性面板 + Notion 高对比；深色参考 Linear 科学灰阶。明确不做 Excalidraw 手绘风。
> 当前版本：**0.33.0**（2026-12-06）。0.33.0 没有新增 token：Wardley 画布的阶段带、网格、节点、连线、note 与字段抽屉全部复用既有 `--pg-*`、surface/border/info、6px 圆角；节点拖动/键盘、SVG 连线与 Pele 预览分层，不覆盖 Pele SVG。0.32.1 没有新增 token：Journey 画布卡片固定 110×52、评分轴 5 档等距，ghost 吸附评分线并画虚线插入线；左右平移按钮、边缘自动滚动与 `scrollLeft` 保持复用既有 surface/border/info；弹窗右下角复用既有 `.pg-resizer`，抽屉高度用 `minmax(150px,26%)` 保证 5 档可见；不改 Pele SVG 或源码模型。0.32.0 没有新增 token：User journey 新增语义画布（分段 lane、1–5 评分轴、趋势线、卡片拖动/键盘）和默认收起字段抽屉；复用既有 `--pg-*`、6px 圆角、secondary 按钮与表格行；画布不改 Pele SVG，源码重排只重建受影响分段的任务块。0.31.0 没有新增 token：User journey 首版新增专属编辑器，左表单/右预览；窄窗单列，预览固定底部、表单内部滚动；评分只接受 1–5 整数，其余带行号回退源码；复用既有 `--pg-*` token、6px 圆角、secondary 按钮与表格行。0.30.2 没有新增 token：只把 Pie 滑块从原生 range 伪元素改为显式 DOM 轨道 + 进度 + thumb，透明 input 继续承担指针/键盘/可访问性，进度终点与 thumb 圆心逐像素对齐；涉及 `src/dataEditors.ts` 与 `styles.css`，不改 Pele SVG、源码模型或保存/撤销契约。0.30.1 没有新增 token：只把 Pie 滑块的轨道与进度改为 wrapper 伪元素、thumb 与进度终点对齐，并让滑块 input 只预览、change 才提交实时写回；涉及 `src/dataEditors.ts` 与 `styles.css`，不改 Pele SVG、源码模型或保存/撤销契约。0.30.0 没有新增 token：Pie 阶段二在数据编辑器表格内新增数值输入、滑块、占比列、色块与拖动把手，工具栏新增撤销/重做/按数值排序，全部复用既有 `--pg-*` token、6px 圆角、secondary 按钮与表格行；滑块轨道用 4px 高、4px 圆角，thumb 14px，颜色取插件既有 info/accent。预览 SVG 在窄窗按 viewBox 缩放，避免固定 500×500 被裁切。0.29.2 没有新增 token，只补 Quadrant 空图的空状态卡片与「添加点」按钮，并加一条不阻断保存的黄色提示：复用既有 `--pg-surface` / `--pg-border` / 6px 圆角，不碰 Pele SVG。0.29.1 只把象限表单的字段与点位表收进默认收起的抽屉，并补拖动期间的撤销快捷键行为：复用既有 `--pg-*` token、6px 圆角与抽屉分隔线。**0.29.0 没有新增 token**，新增的是 quadrantChart 表单里的点位画布与撤销/重做按钮：复用 6px 圆角、`--pg-color-info` 选中环、`--pg-surface` / `--pg-border`，画布只是表单上方的新布局块，不碰 Pele SVG。0.17.0–0.19.6 的 xychart 表单/配色、mindmap 日常操作、timeline/kanban/gantt 字段与源码定位条都记录在下面各节；**0.20.0 没有新增 UI token**，只改插件身份显示名、把导出/Excalidraw 两项追加到既有导出菜单、新增一个目标画布选择弹窗（复用 secondary 按钮、6px 圆角与 `--pg-*` 文本/表面色）和成功/失败 Notice。**0.20.1 也没有新增 token 或视觉控件**：只修导出取图时机（按当前草稿离屏渲染）、仅弹窗皮肤的离屏作用域、Excalidraw 写入隔离与旧版身份核验；目标选择弹窗、Notice 与撤销行为不变。**0.20.2 同样没有新增 token 或视觉控件**：只把目标复核放进 Excalidraw 的 `validateBeforePublish`（发布失败时才提示，UI 文案不变），并在写入结束/失败后释放 `getAPI` 实例；用户可见的变化只是目标在转换期间关闭时更可靠地显示取消 Notice。桥接不改 Pele SVG、Mermaid 源码模型或保存/撤销契约。**0.21.1 也没有新增 token**：只在图表外观的色序列区新增四组 16 色短路线 chip（16 段硬边渐变，复用既有 preset 按钮尺寸、6px 圆角与色块边界），新增一个「预设名称」命名弹窗（Obsidian Modal + secondary 按钮，替代宿主不支持的 window.prompt），并把 Pie/xychart 配色下拉扩到四组。**0.21.2 同样没有新增 token 或视觉控件**：只从内置预设列表移除 Outrun / Sunset / Flame / Iceberg，画布预设 chip 只剩四组 16 色短路线；已保存的旧两色预设仍按原格式读取，列表外观、尺寸与交互不变。**0.22.0 新增编辑器外观同步**：设置页外观区增加“编辑器同步皮肤”开关（默认关闭）和一张静态 `.pg-skin-preview` 预览；开启后非 obsidian 皮肤把纸感/墨线/石板/暖砂的 `--pg-*` token 与 `data-skin-sync` 挂到 Pele 编辑器容器。新增 `--pg-focus-ring`（浅 `#2196f3` / 深 `#64b5f6`），焦点环统一用它；四套皮肤 × 浅/深各一组 surface/panel/text/muted/border/info/gray/radius，固定形状 chip 9999px、色块圆点 50%、缩放条 6px 不随 radius。图表皮肤 `scope` 与编辑器同步完全独立，`obsidian` 不挂同步属性；导出仍不读 `data-skin-sync`。**0.23.0 没有新增 token**：mindmap 多行 Markdown 标签改为多行编辑框，复用既有 input 边框、focus ring 与 6px 圆角；新增 Enter 换行、Ctrl/Cmd+Enter 提交、Tab 切焦点、未闭合回退源码的交互。**0.24.0 也没有新增 token**：mindmap 每行输入框右侧新增 96px 原生形状下拉，复用既有 6px 圆角、低对比边框与 hover 状态；chevron 用 data URI 自绘，没有新颜色变量。形状下拉只改源码开闭符号，不改标签、层级或树外观。**0.27.0 也没有新增 token**：mindmap 工具栏在「设为根」之后新增「root 写法 / id 写法」两个中性按钮，当前写法用 accent 14% 底、42% 边高亮，disabled 时不出 hover；0.27.0 只切换整图命名方式，复用既有工具栏按钮、6px 圆角与 `.is-active` 状态色。**0.28.0 同样没有新增 token 或控件**：同一组按钮改成“root = 圆根+裸子级 / id = 全 id 方框”的真实形状约定，预览几何会按写法变化；按钮布局、accent 高亮、6px 圆角与 disabled 规则不变。**0.29.0 也没有新增 token**：quadrantChart 表单顶部新增点位画布、画布内撤销/重做两枚小按钮与删点后的焦点恢复；画布复用 `--pg-surface` / `--pg-border` / `--pg-color-info` / 6px 圆角，没有第二套颜色。这份文档只记录 **编辑器 UI 外壳**，不涉及 Pele 渲染出的 SVG 内容。

## 1. 两条边界

1. **UI 主题不碰图表皮肤**：编辑器 chrome 用 `--pg-*` token；五套图表皮肤继续用 `--pele-*`。两者互不引用，避免“换 UI 连带换图”的隐式耦合。
2. **UI 主题不碰 Pele SVG**：不向 `svg.pele` 注入颜色，不做显示层后处理。选中环只加在画布交互层的形状上，导出不包含它。

## 2. Token 层

Obsidian 插件只自动加载 `styles.css`，所以 token 放在 `styles.css` 顶部，而不是单独的 `src/appearance-tokens.css`。单独文件需要改构建/复制步骤，收益不足。

### 2.1 语义色

| Token | 浅色 | 深色 | 用途 |
| --- | --- | --- | --- |
| `--pg-color-info` | `#3b82f6` | `#60a5fa` | 选中环、连线目标、焦点环 |
| `--pg-color-success` | `#10b981` | `#34d399` | 保存成功、语法有效 |
| `--pg-color-warning` | `#f59e0b` | `#fbbf24` | 部分支持、行级警告 |
| `--pg-color-error` | `#ef4444` | `#f87171` | 错误、冲突 |
| `--pg-color-info-text` | `#1d4ed8` | `#93c5fd` | info 文字 |
| `--pg-color-success-text` | `#047857` | `#6ee7b7` | success 文字 |
| `--pg-color-warning-text` | `#b45309` | `#fcd34d` | warning 文字 |
| `--pg-color-error-text` | `#b91c1c` | `#fca5a5` | error 文字 |

基础色用于环/填充；`-text` 用于文字。背景用 `color-mix(… 12%, transparent)`，避免大块高饱和色。

### 2.2 中性色与表面

| Token | 浅色 | 深色 | 用途 |
| --- | --- | --- | --- |
| `--pg-gray-50` | `#fafafa` | `#18181b` | 页面底 |
| `--pg-gray-100` | `#f5f5f5` | `#27272a` | 次级底 |
| `--pg-gray-200` | `#e5e5e5` | `#3f3f46` | 分隔/边框 |
| `--pg-gray-400` | `#a3a3a3` | `#71717a` | 弱化图标 |
| `--pg-gray-500` | `#737373` | `#a1a1aa` | 辅助文字 |
| `--pg-gray-600` | `#525252` | `#aaaaaa` | 正文次色 |
| `--pg-gray-900` | `#171717` | `#fafafa` | 主文字 |
| `--pg-surface` | `#ffffff` | `#1f1f23` | 卡片/输入表面 |
| `--pg-panel` | `#fafafa` | `#18181b` | 面板底 |
| `--pg-text` | `#171717` | `#fafafa` | 主文字 |
| `--pg-text-muted` | `#525252` | `#aaaaaa` | 说明文字 |
| `--pg-text-faint` | `#737373` | `#aaaaaa` | ID/元数据 |
| `--pg-border` | `#e5e5e5` | `#3f3f46` | 边框 |

形状 token：`--pg-radius: 6px`、`--pg-shadow-card: 0 1px 2px rgb(0 0 0 / 5%)`、`--pg-shadow-overlay`（窄窗 inspector 浮层）。

### 2.3 对比度

`tests/uiTokens.test.ts` 读取 `styles.css` 的 token 值计算相对亮度：

- 浅色：text/muted/faint 在 surface/panel/gray-50 上 **≥4.5:1**；语义文字色 ≥4.5:1。
- 深色：text/muted/faint 在 surface/panel/gray-50 上 **≥7:1**；语义文字色 ≥7:1；panel 不是纯黑。

实测：浅色 text 17.93、muted 7.81、faint 4.74；深色 text 15.74、muted/faint 7.07；浅色语义文字 5.02–6.70，深色 8.65–11.39。

> 这是 token 层测试，不等价于对每个实际元素和 Obsidian 主题覆盖的运行时审计。

## 3. 选中态

SVG 子元素上的 CSS `outline` 在 Chromium 里不可靠，所以没有直接写 `outline`：

- 节点/子图选中：`filter: drop-shadow(±2px …) × 4`，视觉等价 2px 外环，不覆盖 Pele 画出的 fill/stroke。
- 连线选中：保留原线宽 + 1.2px 四向环。
- 连线目标：3px 四向环 + `pg-target-pulse` 1.05s 呼吸；`prefers-reduced-motion: reduce` 关闭动画。
- 连线禁止态（0.16.1）：拖回源节点时给源节点加 `pg-drop-forbidden`，四向 2px `--pg-color-error`，2dppx 下 1.5px，`cursor: not-allowed`；空白不画环，重复 A→B 仍是合法目标。
- 颜色来自 `--pg-selection-ring` / `--pg-connect-ring`，浅深主题各自映射 info。

## 4. 属性面板

Inspector 的每个顶层面板是 `.pg-inspector-section` 卡片：

- `--pg-surface` 背景、`--pg-border` 边框、6px 圆角、`--pg-shadow-card`。
- 面板底色 `--pg-panel`；卡片之间 8px 间距。
- Inspector 内部新增 `root` 与当前卡片 `el`；`section()` 临时切换 `this.el`，让现有 panel 方法无需重写。

五态卡片数量：无选择 2（图表外观→属性）、单选 2（节点→图表外观）、多选 2（已选中 N 个节点→图表外观）、连线 1（连线）、子图 1（子图）。

### 4.1 圆角与按钮三态（0.15.1）

- 圆角只作用在插件弹窗与弹窗外入口：四类弹窗里的按钮、文本输入、下拉、取色器统一 `var(--pg-radius)`（6px）；`.pg-embed-edit`、`.pg-block-edit`、`.pg-edit-badge`、连线/甘特菜单也统一。
- 有意保留例外：4 个药丸 chip/tag/status-action 为 `999px`，圆形色点 `50%`，分段器单元格 `0`（外层容器 6px），`.pg-code` 代码编辑器 `0`；复选框/单选框/滑块保留原生形状。
- 中性按钮 hover `--pg-gray-100`、active `--pg-gray-200`；主按钮 `.mod-cta` 只调 `filter: brightness(0.96/0.9)`；原生 `disabled` 统一 `opacity: 0.45` + `not-allowed`；工具栏 `.is-disabled` 保持 0.35 并禁 hover 背景。
- 色块/色点/预设按钮不套中性 hover，避免把颜色盖掉。

### 4.2 保存成功 Toast（0.15.2）

- 独立 `src/toast.ts`：`showToast()` 创建/复用 `.pg-toast-host`，挂 `document.body`，`aria-live="polite"`，固定底部居中，`pointer-events: none`。
- 每条 `.pg-toast` 用 `--pg-surface` / `--pg-border` / `--pg-text` / `--pg-shadow-toast`，6px 圆角；success 图标用 success token 的 16% `color-mix` 底。
- 进场 `.is-in`、出场 `.is-out`，160ms；2.2 秒自动消失，多 toast 纵向堆叠，`clearToasts()` 在插件 unload 时清理。
- 只在“有修改且保存成功”时出现；错误/冲突仍用状态条与 Obsidian `Notice`，不改成 Toast。
- `prefers-reduced-motion: reduce` 下 `.pg-toast` 关闭 transition；四类弹窗内动效压到 0.01ms。

### 4.3 色块、菜单与微交互（0.16.0）

- **色块 hover/active**：`.pg-appearance-swatch`、`.pg-color-preset`、`.pg-swatch` hover `scale(1.12)` + 双层阴影 + `z-index: 10`；active `scale(1.06)`、60ms；reduced-motion 只留阴影。选择器必须带弹窗作用域 `:is(.pg-modal, .pg-tpl-modal, .pg-data-modal, .pg-help-modal)`，否则会被通用按钮 `transition: ... 120ms`（特异性 0,2,1）覆盖，computed 会停在 0.12s。
- **窄窗 Toast**：`≤560px` host `bottom: 20px`、toast `max-width: calc(100vw - 24px)`、`padding: 8px 12px`、`gap: 6px`、小字号、icon 16/10px；`≤360px` 再收到 `calc(100vw - 16px)` 与 `7px 10px`。
- **自定义菜单**：`pg-menu-in` 从 `translateY(-6px)` + opacity 0 到 0/1，120ms `cubic-bezier(0.16,1,0.3,1)`；用于 `.pg-edge-menu` 与甘特格式菜单，深色阴影加强。原生 `<select>` 弹层由 OS 绘制，不能动画。
- **高 DPI 选中环**：`@media (min-resolution: 2dppx)` 下节点/cluster 四向 1.5px、连线 1px；1dppx 仍 2px/1.2px。
- **保存 loading**：`src/editor/shell.ts` 的 `withSaving()` 加 `is-saving` 与 `aria-busy`；CSS `::after` 11px spinner、2px 边框、0.65s linear；reduced-motion `steps(8)` 2s。五类编辑器普通保存接入，`dataEditors` 的 realtime `flush()` 未包。
- **输入框 hover**：未聚焦、未禁用的 input/textarea/select hover 边框 `--pg-gray-400`、120ms；焦点环优先。
- **Inspector 滚动**：`scroll-behavior: smooth`、`overscroll-behavior: contain`；reduced-motion 下 auto。

`--pg-shadow-toast` 实际定义在 `styles.css:84`（浅色 `0 10px 30px rgb(0 0 0 / 14%)`）与 `:114`（深色 55%），不在 token 块 54–83 行。

## 5. 路线与状态

| 阶段 | 内容 | 状态 |
| --- | --- | --- |
| Phase 1 | `--pg-*` 色彩/灰阶 token、状态色、对比度测试 | **0.15.0 已完成** |
| Phase 2a | 选中环、属性面板卡片、基础 focus-visible、窄窗阴影、全控件 6px 圆角 | **0.15.1 已完成** |
| Phase 2b | 按钮三态巡检、拖拽禁止态红色环 | 按钮三态 **0.15.1 已做**；拖拽禁止态 **0.16.1 已完成** |
| Phase 3 | 保存成功 Toast、全控件动效巡检 | 保存成功 Toast **0.15.2 已完成**；全控件动效巡检与其它动画未做 |
| Phase 4 | 色块 hover/active、自定义菜单展开、保存 loading、输入 hover | **0.16.0 已完成**（4-1/4-2/4-3/4-4） |
| Phase 5 | 窄窗 Toast、高 DPI 选中环、inspector 平滑滚动 | **0.16.0 已完成**（5-1/5-2/5-3） |
| 交互补充 | mindmap 同级快捷键（Alt+↑/↓） | **0.18.4 已完成**；方向键导航仍未做 |
| 外壳补充 | 窄窗属性栏避让、mindmap after 落点线、flowchart 源码定位高亮 | **0.19.1 已完成**；无新增 token |
| 外壳修正 | 源码条软换行镜像测量、140ms 淡入、mindmap 子级投放内阴影 | **0.19.2 已完成**；无新增 token |
| 外壳修正 2 | 源码定位条自动纵向避让（160ms 防抖、最小 `scrollTop`、超高范围锚定起始） | **0.19.3 已完成**；无新增 token |
| 外壳修正 3 | 区分程序化滚动与用户滚动意图（只认滚轮/触控/指针/键盘） | **0.19.4 已完成**；无新增 token |
| 数据保真 | timeline 事件留空写 period，不自动补“事件” | **0.19.5 已完成**；无新增 token |
| 数据编辑补充 | 甘特标签行内复选面板、`首个 +N` 回显、面板/表单两段 Esc | **0.19.6 已完成**；无新增 token |
| 导出与桥接 | 身份显示名、五类编辑器统一导出菜单、Excalidraw 目标画布选择弹窗、两路插入的 Notice | **0.20.0 已完成**；无新增 token |
| 发布前修复 | 导出始终按当前草稿离屏渲染；离屏快照继承弹窗 `pele-skin-*`；Excalidraw 按目标画布隔离并串行；旧版身份核验 | **0.20.1 已完成**；无新增 token |
| 发布前写入收口 | 目标复核移入 Excalidraw `validateBeforePublish`（异步文本解析后、更新画布前）；`getAPI` 独立实例在成功/失败后释放 | **0.20.2 已完成**；无新增 token |
| 色带预设 | 图表外观四组 16 色短路线、16 段硬边渐变 chip、完整 stops 保存/反转、Pie/XY 四组下拉、预设命名弹窗 | **0.21.1 已完成**；无新增 token |
| 内置预设收口 | 移除 Outrun / Sunset / Flame / Iceberg 四个内置项，只保留四组短路线；旧两色用户预设仍兼容读取 | **0.21.2 已完成**；无新增 token |
| 编辑器外观同步 | 设置页“编辑器同步皮肤”开关 + 静态预览；四皮肤浅深 `--pg-*` token；`data-skin-sync` 只挂编辑器容器；新增 `--pg-focus-ring`；固定形状不受 radius 影响 | **0.22.0 已完成**；新增 16 个外观 token（4 皮肤 × 浅/深）与 focus ring |
| 多行标签编辑 | mindmap 多行 Markdown 标签显示为多行编辑框；Enter 换行、Ctrl/Cmd+Enter 提交、Tab 切焦点；未闭合回退源码 | **0.23.0 已完成**；无新增 token，复用 input / focus ring / 6px 圆角 |
| 行内形状 | mindmap 每行尾部原生形状下拉；默认/矩形/圆角/圆形/云形/爆炸/六边形；只改源码开闭符号；custom 归一化与危险标签拒绝 | **0.24.0 已完成**；无新增 token，复用 6px 圆角与既有边框/hover |
| 设为根 | mindmap 选中非根节点，沿路径反向重挂；旧根成为新根的子级 | **0.25.0 已完成**；无新增 token，复用工具栏按钮 |
| 整图写法 | 工具栏「root 写法 / id 写法」切换整图约定；root = `root((…))` 圆根 + 非根裸标签，id = 每节点 `idN` + `[...]` 方框；两种写法渲染不同，保留标签/层级/注释/多行标签；当前写法 disabled + accent 高亮 | **0.28.0 已重做**；无新增 token（0.27.0 的“只改前缀、保留形状”方案已废弃） |
| 直接操作（阶段一） | quadrantChart 表单顶部点位画布：拖动、方向键 0.01/Shift 0.1、Delete 删点、Esc/pointercancel/失焦取消；画布/坐标表/预览同步，一次拖动一个撤销步；宽屏两列、≤860px 三行 | **0.29.0 已完成**；无新增 token，复用 surface/border/info/6px 圆角 |
| 表单抽屉（阶段一补丁） | 字段与点位表默认收起；画布 actions 右侧“编辑字段/收起字段”，aria-expanded 同步；收起时画布与预览占满，展开时抽屉在画布下方（宽屏）或第三行（窄窗）；开合不改数据/脏/历史/源码 | **0.29.1 已完成**；无新增 token |
| 空图空状态（阶段一补丁） | 没有点位行的象限图保持零行；画布居中虚线卡片“还没有点位。点「添加点」开始。”+「添加点」按钮；颜色键只给黄色提示，不显示为已生效 | **0.29.2 已完成**；无新增 token，复用 surface/border/6px 圆角 |
| Pie 阶段二（滑块/占比/排序） | 数据编辑表格 6 列：拖动把手、名称（合并徽标）、数值+滑块、占比、色块、删除；工具栏撤销/重做/按数值排序；滑块 input 只预览、change 提交，数字支持小数，拖动/Alt+↑↓/排序一次一个撤销步，Esc 取消拖动 | **0.30.0 已完成**；无新增 token，复用 secondary/表格行/info-accent，slider 轨道 4px、thumb 14px |
| Pie 保真与滑块进度（补丁） | 稳定行身份修复撤销丢原始行/附属注释；整行注释、引号外冒号、只替换数值区间；保留独立/行内 title 空白；滑块 wrapper 轨道+进度条，进度终点对齐 thumb 圆心；实时模式 input 不写、change 后才防抖写最终值 | **0.30.1 已完成**；无新增 token，进度条用 info 色、轨道用 border 色，thumb 14px |
| Pie 滑块视觉重做（补丁） | 原生 `::-webkit-slider-thumb` 在宿主不生效；改为每行显式 `.pg-pie-slider-thumb`，wrapper `::before` 全轨道、`::after` 进度、thumb 绝对定位 `calc((100% - 14px) * ratio)`；透明 input 保留指针/键盘/焦点 | **0.30.2 已完成**；无新增 token，thumb 14px/2px 白边/info 底，复用 surface/border/6px 圆角 |
| User journey 首版（阶段三） | 专属编辑器：标题、无障碍标题/描述、分段与任务、参与者、1–5 整数评分；左表单/右预览，窄窗单列且预览固定底部、表单内部滚动；撤销/重做、导出、保存/放弃复用既有契约 | **0.31.0 已完成**；无新增 token，复用 6px 圆角、secondary 按钮、表格行与 `--pg-*` 文本/表面/边框色 |
| User journey 语义画布（阶段三补强） | 分段 lane 从左到右、5 上 1 下、趋势线；拖动卡片改评分/同段排序/跨段/空分段/未分段；键盘完整；字段与任务抽屉默认收起；源码按任务块重排 | **0.32.0 已完成**；无新增 token，复用 surface/border/info、6px 圆角；画布不改 Pele SVG |
| Journey 画布修复（阶段三补丁） | 卡片贴 5/4/3/2/1 评分线、ghost 吸附目标评分与虚线插入线；左右平移/边缘自动滚动/scrollLeft 保持；弹窗可拖拽缩放并记忆比例，窄窗全高、宽窗高度下限 800px，抽屉展开 5 档可见 | **0.32.1 已完成**；无新增 token，复用 surface/border/info、6px 圆角与既有 `.pg-resizer` |
| Wardley 核心版（阶段四） | 阶段带 + 锚点/组件 + 基础连线 + evolve + note；`[visibility, evolution]` 坐标、只改一轴保留原 token、`+'label'>` 箭头标签保真；字段与图抽屉默认收起；pipeline/annotations/forces 带行号回退 | **0.33.0 已完成**；无新增 token，复用 surface/border/info、6px 圆角；画布不改 Pele SVG |

后续改 UI 的顺序：先改 token → 再改组件样式 → 最后截图验收。不要把颜色硬编码回组件；不要为了一个组件新增第二套变量。

## 6. 0.15.0 验收记录

- 环境：Obsidian 1.15.1，`<test-vault>`，插件 0.15.0。
- 测试：`npx tsc --noEmit -skipLibCheck` 干净；`npx vitest run` **400 例 / 31 文件**（`uiTokens` 4、`inspectorPanel` 12）。
- 宿主：`_probe-appearance.md` 第一块，浅色无选择/单选截图 `_probe/ui-cards-light.png`、`ui-selected-light.png`；深色 `ui-selected-dark.png`。
- 深色计算样式：inspector `rgb(24,24,27)`、卡片 `rgb(31,31,35)`、标题 `rgb(250,250,250)`；选中节点 filter 为四向 `drop-shadow(rgb(59,130,246) …)`。
- 未覆盖：子图/批量选择/边缘裁剪、键盘焦点环路径、窄窗三档、reduced-motion 动画、其它弹窗观感。

## 7. 0.15.1 验收记录

- 环境：Obsidian 1.15.1，`<test-vault>`，插件 0.15.1。
- 测试：tsc 干净；`npx vitest run` **402 例 / 31 文件**（`uiTokens` 6、`inspectorPanel` 12）。
- 宿主浅色：`还原` hover `rgb(245,245,245)`；主按钮 hover `brightness(0.96)`、active `brightness(0.9)`；`.pg-icon.is-disabled:hover` 透明、opacity 0.35；原生 disabled 0.45；输入框/取色器/下拉/缩放/卡片/分段器外框 6px，分段单元格 0。
- 宿主深色：中性 hover `rgb(39,39,42)`；卡片 `rgb(31,31,35)`、边框 `rgb(63,63,70)`；主按钮两档同浅色。
- 截图：`_probe/phase2-light-hover-real.png`、`phase2-light-base-final.png`、`phase2-light-active-final.png`、`phase2-dark-hover-final.png`、`phase2-dark-active-final.png`。
- 未覆盖：拖拽禁止态红色环、保存成功动画、窄窗三档、reduced-motion 真实动效、键盘逐控件焦点环；`.is-disabled` 仍可聚焦。

## 8. 0.15.2 验收记录

- 环境：Obsidian 1.15.1，`<test-vault>`，插件 0.15.2。
- 测试：tsc 干净；`npx vitest run` **406 例 / 32 文件**（`toast` 3、`uiTokens` 7、`inspectorPanel` 12）。
- 宿主浅色：打开 `_probe-appearance.md` 第一块，新建节点后保存；弹窗关闭，`.pg-toast` 文本“✓已保存到笔记”、class `pg-toast is-success is-in`、opacity 1；截图 `_probe/toast-save.png`。
- 宿主深色：同路径切 `theme-dark` 后重做，Toast 仍可读；截图 `_probe/toast-save-dark.png`。
- 未覆盖：拖拽禁止态、全控件动效巡检、其它 Phase 3 动画；Toast 无撤销/打开笔记操作。

## 9. 0.16.0 验收记录

- 环境：Obsidian 1.15.1，`<test-vault>`，插件 0.16.0；宿主默认 `prefers-reduced-motion: reduce`、`devicePixelRatio=2`，用 CDP `Emulation.setEmulatedMedia` 切到 no-preference 补测正常动效。
- 测试：tsc 干净；`npx vitest run` **411 例 / 32 文件**（`uiTokens` 12、`inspectorPanel` 12、`toast` 3）。
- 色块：`CSS.forcePseudoState` hover 后 computed `matrix(1.12)`、`0.14s`、双层阴影、`z-index 10`；hover+active 后 `matrix(1.06)`、`0.06s`。
- 窄窗 Toast：560 → `bottom 20`、`maxWidth 536`、`padding 8px 12px`、`font 12`、`gap 6`；360 → `maxWidth 344`、`padding 7px 10px`。
- 菜单 `pg-menu-in 0.12s cubic-bezier(0.16,1,0.3,1)`；spinner `pg-spin 0.65s`、`pointer-events: none`；输入 hover 边框 `rgb(163,163,163)`、120ms；inspector `smooth`/`contain`；2dppx 节点环四向 1.5px。
- 截图 `_probe/phase4-swatch-hover.png`、`phase4-swatch-hover-final.png` 受残留 Toast/窗口影响，不作为色块验收图；以 computed 值为准。
- 未覆盖：原生 `<select>` 弹层动画、realtime `flush()` 的 loading 状态、拖拽禁止态红色环、全控件动效巡检、真实触控。

## 10. 0.16.1 验收记录

- 环境：Obsidian 1.15.1，`<test-vault>`，插件 0.16.1；`devicePixelRatio=2`。
- 测试：tsc 干净；`npx vitest run` **415 例 / 33 文件**（新增 `connectTarget` 3 例；`uiTokens` 13 例）。
- 宿主：`_probe-appearance.md` 第一块，合成 `PointerEvent` 从 A 拖回 A——A 获 `pg-drop-forbidden`、stage 为 `pg-stage is-drop-forbidden`、computed 四向 `drop-shadow(rgb(239,68,68) 1.5px 0 0)`、`cursor: not-allowed`、无 `pg-connect-target`；`pointerup` 后清空。
- A→B：B 获 `pg-connect-target`、A 无红环；`pointercancel` 后目标与菜单清空。截图 `_probe/drag-forbidden-0161.png`。
- 构建：`main.js` 413,951 B / `44FCE5CE…`；`styles.css` 58,162 B / `A4D76E0C…`；manifest 393 B / `1AB850FB…`；已部署 `<test-vault>`。
- 未覆盖：1dppx 宿主（2px 仅由 CSS 保证）、真实鼠标/触控、全控件动效巡检。

## 11. 0.18.4 交互记录

- 环境：Obsidian 1.15.1，`<test-vault>`，插件 0.18.4。
- 内容：mindmap 节点输入框内单独 Alt+↑/↓ 触发同父级换位；普通方向键仍给文本光标，Ctrl/Meta/Shift 与 repeat 不触发；移动后标脏、压撤销并保持焦点。无新增 UI token 或外壳规则。
- 测试：tsc 干净；`npx vitest run` **485 例 / 40 文件**（新增 `mindmapShortcuts` 5 例）。
- 宿主：合成事件覆盖 Alt 上下、普通方向键、Shift 组合、repeat、根节点与撤销；真实键盘用 `AttachThreadInput` 抢回前台后 `SendKeys` 点验 Alt+Down/Up，顺序换位并恢复。截图 `_probe/mindmap-alt-0184.png`、`_probe/mindmap-alt-0184-window.png`（窗口截图被屏幕边缘截断，以 DOM 证据为主）。
- 边界：不支持方向键导航；repeat 被忽略；IME、不同键盘布局、真实触控未测。

## 12. 0.19.0 交互记录

- 环境：Obsidian 1.15.1，`<test-vault>`，插件 0.19.0。
- 内容：timeline 表单顶部新增方向（自动 / LR / TD）；显式方向写回首行，自动保留源码 `timeline`；`accTitle/accDescr`、内部 `%%` 注释、未知方向退源码。无新增 UI token 或外壳规则。
- 测试：tsc 干净；`npx vitest run` **489 例 / 40 文件**（净增 4）。
- 宿主：TD 预览纵向、标题修改后首行仍 TD；LR 往返；自动回空；无修改保存 SHA256 不变；acc/内部注释/kanban acc 三块退源码。截图 `_probe/timeline-019-td.png`、`_probe/timeline-019-form-td.png`。
- 边界：timeline 内部注释仍不能进表单；方向只支持自动 / LR / TD；真实触控、IME 未测。

## 13. 0.19.1 交互记录

- 环境：Obsidian 1.15.1，`<test-vault>`，插件 0.19.1；窗口尺寸用 user32 `MoveWindow` 调整。
- 窄窗：600px narrow 属性栏打开时选中节点 C 右边界 248.4 < 面板左边 268.4；切选 A 后 `visible:true, overlap:false`，500px tiny 与 450×620 下 A 位于面板上方且仍在画布内。实现是同一断点 resize 与 selection refresh 都延迟 refit，refit 不覆盖首次打开的面板前 pan 备份。
- mindmap：把“文档”拖到“前端”下沿时，标记移到整棵子树最后可见行“测试”下沿，`--pg-drop-left:60px`；drop 后文档落在后端之前，撤销恢复。模型仍是“整个子树之后”。
- flowchart：选中边 A→B2 时源码选区 66–76（第 5 行），未聚焦也显示 3px 左条 + 15% 蓝底，`startLine:"4"`（0 基）。高亮层只读，不改选区。
- 测试：tsc 干净；`npx vitest run` **493 例 / 41 文件**（`mindmapMoveRelative` +2、`drawerFocusLine` +2）。
- 构建：`main.js` 470,836 B / `78CE64F0…`；`styles.css` 59,234 B / `2A78914E…`；manifest 402 B / `72825E7B…`；已部署 `<test-vault>`。
- 截图：`_probe/narrow-refit-0191.png`、`_probe/mindmap-drop-after-0191-fixed.png`、`_probe/source-band-0191-final.png`。
- 边界：窄窗只测 600/500/450；mindmap 真实鼠标拖拽仍只验合成 drag 事件；源码条只覆盖 anchor 起止范围，不解析跨多行节点定义。

## 14. 0.19.2 交互记录

- 环境：Obsidian 1.15.1，`<test-vault>`，插件 0.19.2；测试笔记 `_probe-softwrap-0192.md`。
- 复现：6 行长链流程图，D→E 目标逻辑行在软换行后为 35px；旧条 top 722.6，镜像实测 786（delta -63.4px），滚到底部时完全移出 textarea。
- 修复：`src/editor/drawer.ts` 用与 textarea 同字体/同宽/同 `pre-wrap` 的离屏 div 包住目标逻辑行，读 `offsetTop/offsetHeight`；band 位置、高度与 `focusSelection` 居中都用这组值。没换 CodeMirror，输入控件不变。
- 淡入：`pg-focus-line-in 140ms ease-out`；`prefers-reduced-motion: reduce` 下 `animation: none`。
- 投放态：`.pg-mm-row.is-drop-target` 用 7% accent + hover 背景、3px 左条、1px 内描边；落点判定与模型不变。
- 测试/构建：`drawerFocusLine` 3 例、`uiTokens` 14 例；全量 **495 例 / 41 文件**，tsc 干净；`main.js` 474,077 B / `F5D2C95E…`，`styles.css` 59,545 B / `A921DC87…`，manifest 404 B / `34ACF362…`。
- 宿主：D→E band 705–740、height 35、delta 0；窄抽屉 clientWidth 234 时宽 210、height 55；滚回顶部位移 113；no-preference 下淡入 0.14s、reduce 下 none；深色 15% 蓝底 + 3px 蓝边；mindmap inside 4 次 dragover 稳定。截图 `_probe/softwrap-fixed-0192-v2.png`、`_probe/softwrap-fixed-dark-0192.png`、`_probe/mindmap-inside-0192.png`。
- 边界：已选中后只缩窄、不重选时，条会重测宽度但不会自动重居中，底部可能被裁约 13px；根因是 `.pg-code-drawer` 固定高度 + `overflow:hidden`，而 `scrollTop` 未随软换行后的条高同步。0.19.3 已按“最小 `scrollTop` 调整、不用 `scroll-margin`/`contain:layout`/宽度阈值、用户滚动或拖动抽屉时不抢滚动”实现，见 §15 与 HANDOFF §48。真实鼠标拖拽/触控、IME 未重跑；IME 组词与真实拖拽已列为 HANDOFF §47.6 的 P2 验收。

## 15. 0.19.3 交互记录

- 规则：定位范围本身高于 textarea 可视高度时固定到范围起始，不做上/下越界来回拉扯；用户主动滚动或拖抽屉高度期间不抢滚动。
- 实现：新增 `src/editor/focusLineScroll.ts` 的 `focusLineScrollTop()`；drawer 在窗口/抽屉宽度变化后 160ms 防抖重测，按条 content top/bottom 与可视范围比较，只做最小滚动；距上次用户滚动不足 200ms 或正在拖动时跳过，pointerup/pointercancel 后再 settle。
- 测试/构建：`focusLineScroll` 7 例；全量 **502 例 / 42 文件**，tsc 干净；`main.js` 477,249 B / `2F205719…`，`styles.css` 59,545 B / `A921DC87…`，manifest 403 B / `5107D53A…`。已部署 `<test-vault>`，三文件哈希一致。
- 宿主：正常 D→E 在 600px 缩窄后 scrollTop 112→132.5，band 701.5–736.5 完全可见；超高范围在 400px 下 band height 176 > viewport 84，contentTop=scrollTop=43，band 顶部锚定 textarea top+padding。
- 边界：只处理纵向滚动；真实触控/IME 未重跑；不改 Mermaid 源码、保存/撤销契约与 Pele SVG。

## 16. 0.19.4 交互记录

- 环境：Obsidian 1.15.1，`<test-vault>`，插件 0.19.4；测试笔记 `_probe-softwrap-0192.md`。
- 根因：0.19.3 的 textarea `scroll` 监听无条件写用户时间戳；`sync(true)` 自动居中与 `settleFocusLine()` 也直接写 `scrollTop`，同样触发 `scroll`，选中后 200ms 内缩窗时 settle 可能被误判为用户滚动而跳过。
- 复现：选中 D→E 后立即 600→500 + resize，等 340ms 仍是 scrollTop 173、band 721–776、不可见；再 resize 一次才 190 / 704–759 / 可见。
- 修复：新增 `src/editor/scrollIntent.ts`；`scroll` 只重绘，只有 `wheel` / `touchstart` / `pointerdown` / `keydown` 才 `markUser()`；`applyScrollTop()` 只 clamp 后赋值，不登记预期值。
- 测试/构建：`scrollIntent` 1 例、`drawerFocusLine` 4 例；全量 **504 例 / 43 文件**，tsc 干净；`main.js` 477,964 B / `BF868397…`，`styles.css` 59,545 B / `A921DC87…`，manifest 403 B / `847330BA…`。已部署 `<test-vault>` 并校验三文件哈希。
- 宿主：选中后立即缩窗的 settle 仍生效（190 / 704–759 / 可见）；手动滚轮 + scrollTop 80 后再缩到 450，scrollTop 保持 80 未被抢回。无新增视觉规则或截图。
- 边界：用户输入后 200ms 保护窗保留；真实触控板惯性、IME、所有平台键盘布局未重跑；不改 Mermaid 源码、保存/撤销契约与 Pele SVG。

## 17. 0.19.5 交互记录

- 环境：Obsidian 1.15.1，`<test-vault>`，插件 0.19.5；测试笔记 `_probe-timeline-period.md`。
- 缺口：旧 timeline 生成用 `row.text || "事件"` 兜底，事件留空时把 period `2023` 写成 `2023 : 事件`，语义改变。
- 修复：事件与补充都空只写日期；有事件写 `日期 : 事件`；只有补充写 `日期 : 事件 : 补充`。行字段提示“事件留空时写为只有时间的节点（period）”。
- 测试/构建：`formSpec` 新增 2 例；全量 **506 例 / 43 文件**，tsc 干净；`main.js` 478,449 B / `BFE40BCB…`，`styles.css` 59,545 B / `A921DC87…`，manifest 403 B / `B2A67158…`。已部署 `<test-vault>` 并校验三文件哈希。
- 宿主：只改标题保存后 `2023` / `2025` 仍是裸行；预览文本 `阶段验收 0.19.5 早期 2023 2024 立项 后期 2025`。
- 边界：没有新增“时期/事件”类型列；通用表单仍会规范化缩进与区域顺序，不承诺未改保存逐字节相同；只有补充没有事件时仍写“事件”占位。

## 18. 0.19.6 交互记录

- 环境：Obsidian 1.15.1，`<test-vault>`，插件 0.19.6；测试笔记 `_probe-gantt-tags.md`。
- 缺口：原标签单元格是单选，源码 `done, crit` 只显示 `done`，改成 `active` 保存后 `crit` 丢失。
- 实现：标签单元格改为按钮 + 行内 `.pg-tag-editor` 复选面板（5 个 checkbox），按钮显示 `首个 +N`、title 为完整列表；`normalizeGanttTags`/`toggleGanttTag` 保序去重，保存由既有 `serializeGantt` 写回全部合法标签。
- Esc：面板打开时 `DataEditorModal.onEscapeKey` 先 `preventDefault()` 只关面板，否则 `this.close()`；点面板外也只关面板。
- 测试/构建：新增 `ganttTags` 5 例；全量 **511 例 / 44 文件**，tsc 干净；`main.js` 482,468 B / `FDD06E36…`，`styles.css` 60,323 B / `28C11FD9…`，manifest 403 B / `BC326875…`。已部署 `<test-vault>` 并校验三文件哈希。
- 宿主：按钮 `done +1` / `active +1`；第一行勾选 milestone 后 `done +2`，保存只改该行为 `完成关键 :done, crit, milestone, t1, 2026-11-01, 2d`，第二行未动；重开回显；第 1 次 Esc 只关面板、第 2 次关表单。截图 `_probe/gantt-tags-0196.png`。
- 边界：标签组合仍是 Pele 原生语义，插件不改变状态优先级；面板不写源码、不进撤销历史；未重跑真实触控/IME 与其他图表。

## 19. 0.20.0 交互记录

- 环境：Obsidian 1.15.1，`<test-vault>`，插件 0.20.0；测试库只装 `pele-visual-workbench`，旧 `pele-editor` 已停用但目录保留。
- 身份：界面标题、设置页 h2、命令与右键菜单改用「Pele 可视化工作台」；旧名只在迁移提示与 `%% pele-editor appearance` 兼容标记里出现。首次加载带入旧设置并提示，旧版被停用时再提示一次。
- 导出口：流程图 toolbar、思维导图 footer、数据表单 footer、通用表单 footer、源码面板 footer 的「导出」都复用同一个 `showExportMenu()`；菜单末尾先加禁用标题「发送到 Excalidraw」，再列 Mermaid 原生与 SVG 两项。Mermaid 项在 Extras 缺失时禁用并改标题说明原因，SVG 项不受影响。
- 目标选择：`TargetPickerModal` 宽 540px / 窄窗 92vw；标题「选择 Excalidraw 画布」；每项显示 basename 与库内路径，同行说明同文件多分屏只列一次；按钮为 secondary，最后一项「取消」。不新增 token，沿用 `--pg-text` / `--pg-text-muted` / `--pg-border` / `--pg-surface`。
- 结果反馈：成功用既有 Toast「已插入到〈画布名〉」「已作为 SVG 元素插入到〈画布名〉…」「已作为图像插入到〈画布名〉」；失败用 Notice，前缀「发送失败：」「插入失败：」；零画布提示「请先打开一个 Excalidraw 画布」。
- 撤销：插入走 Excalidraw 既有 `updateScene(captureUpdate=IMMEDIATELY)`，进入画布历史；宿主用 `api.history.undo()` + 重开验证可撤销可保存。没有为桥接新增 UI 按钮或历史层。
- 测试/构建：`excalidrawTargets` 6 例、`migration` 5 例；全量 **522 例 / 46 文件**，tsc 干净；`main.js` 499,393 B / `7621563F…`，`styles.css` 61,464 B / `6936FF8C…`，manifest 466 B / `D62D7CD3…`。已部署 `<test-vault>` 并校验三文件哈希。
- 边界：目标选择弹窗只列已打开且非只读的画布；不改 Pele SVG 几何；不反向写回 Mermaid；真实鼠标/触控/Excalidraw 深色主题仍未覆盖。

## 20. 0.20.1 交互记录

- 环境：Obsidian 1.15.1，`<test-vault>`，插件 0.20.1；测试库启用 `pele-visual-workbench`，旧 `pele-editor` 目录保留但停用。
- 导出口：五类编辑器的「导出」位置和菜单项未变；变化只在取图：PNG/SVG/复制 PNG/PDF 不再优先用页面上可能滞后的 `svg.pele`，而是按点菜单时的草稿文本重新离屏渲染。源码面板的 240ms、思维导图 240ms、通用表单 200ms 防抖不再影响导出结果。
- 皮肤：离屏快照会复制当前弹窗的 `pele-skin-*` 类，所以「仅弹窗」皮肤下导出的 SVG 仍带该皮肤的前景/背景；整窗皮肤仍由 `body` 类生效。没有新增「导出时用哪套皮肤」控件。
- Excalidraw：目标选择弹窗、按钮、Notice 文案均未改；内部改为按目标 view 取独立 `getAPI(view)` 实例、同一画布串行、写入前复核。宿主确认 `getAPI` 每次返回新实例（`sameAsRoot:false`、`sameAcrossCalls:false`），两个画布并发时不再互相覆盖；失败仍走既有 Notice 前缀。
- 迁移：首次加载的提示文案未改，但只有核验为本项目旧版（id + author「本地构建」或 name「Pele 结构编辑器」）才带入设置/停用；同 id 上游 Pele Editor 不会看到迁移提示。
- 测试/构建：`excalidrawBridge` 3 例、`exportSnapshot` 2 例、重写 `migration`；全量 **530 例 / 48 文件**，tsc 干净；`main.js` 502,696 B / `BEA87539…`，`styles.css` 61,464 B / `6936FF8C…`，manifest 466 B / `2E0B52B7…`。已部署 `<test-vault>` 并校验三文件哈希。
- 宿主：XY 表单改标题后立即导出 SVG 含新标题；`ink` + `editor` 作用域下导出含皮肤前景/背景；上游 manifest 模拟时旧版仍启用；`getAPI` 每次调用返回独立实例。P1 双画布 UI 并发未做，由 jsdom 单测覆盖。
- 边界：导出多一次 Pele render，大图更慢；身份核验是特征判断不是签名；旧版 Excalidraw 无 `getAPI` 时全画布串行。

## 21. 0.20.2 交互记录

- 环境：Obsidian 1.15.1，`<test-vault>`，插件 0.20.2；测试库启用 `pele-visual-workbench`，一个 Excalidraw 画布，旧 `pele-editor` 目录保留但停用。
- 导出口：五类编辑器的「导出」按钮位置、菜单分组和两项 Excalidraw 菜单标题均未变；0.20.2 没有新增按钮、字段、弹窗或 token。
- 目标复核：0.20.1 在提交前复核，0.20.2 把同一句复核放进 Excalidraw 的 `validateBeforePublish`，发生在异步文本解析之后、`updateScene` 之前。用户可见差异只在“转换期间目标失效”：此时才显示「发送失败：目标画布已关闭、切换或变为只读，本次插入已取消。」，而不是先显示成功。宿主用 monkeypatch 在发布回调里把 `viewModeEnabled` 置 true，场景保持 452、`wrote:false`，Pele 弹窗仍开。
- 实例释放：`getAPI(view)` 的独立 Automate 实例在成功、转换失败、发布拒绝后都在 `finally` 中 `destroy()`；这是内部资源清理，界面无提示。宿主两次发送记录 `created:2 / destroyed:2`，画布仍只有 1 个 leaf。
- 撤销：没有新增历史层；插入仍进入 Excalidraw 既有历史。验收后用 `api.history.undo()` + `view.save(false)` 把场景从 462→457→452，最终 452；真实键盘 Ctrl+Z 仍受合成事件限制，不作为自动化证据。
- 测试/构建：新增发布前失效拒绝与转换失败释放 2 例；全量 **532 例 / 48 文件**，tsc 干净；`main.js` 503,514 B / `BFED8D09…`，`styles.css` 61,464 B / `6936FF8C…`，manifest 466 B / `CA35990E…`。已部署 `<test-vault>` 并校验三文件哈希。
- 边界：旧版 Excalidraw 没有 `view.addElements` 时只能走提交前复核，无法覆盖异步解析窗口；`destroy()` 只释放 `getAPI` 实例，不碰共享实例；宿主用 monkeypatch 模拟目标失效，真实鼠标关闭/换文件仍建议手工回归。

## 22. 0.21.1 交互记录

- 环境：Obsidian 1.15.1，<test-vault>，插件 0.21.1；测试库启用 pele-visual-workbench，旧 pele-editor 目录保留但停用。
- 色序列 chip：图表外观里新增「紫黄夕阳 / 蓝橙时刻 / 粉紫微光 / 青柠清晨」四项；0.21.1 当时排在旧 Outrun/Sunset/Flame/Iceberg 之前，0.21.2 起旧四组已从内置列表删除，chip 只剩这四组；多色 chip 用 16 段硬边 linear-gradient 作背景，title 为「16 色 · #首色 → #末色」，与两色 chip 同一尺寸、6px 圆角、无额外边框/阴影。点击后按选中节点数采样，不改变芯片本身样式。
- 首末色与反转：首色/末色输入框仍只改端点；反转按钮现在反转完整 stops 数组，预览和保存一致（粉紫反转后 A1 #8e7ad8、A16 #f7b5cd）。两色旧预设仍显示原样，不强制升级成多色。
- 命名弹窗：点「保存为色序列预设」或「把当前填充存为颜色预设」不再调用 window.prompt（宿主直接抛 “prompt() is not supported.”），改为 Modal：标题「预设名称」、单行输入、取消/确定；Enter 提交，空名视为取消。弹窗沿用 secondary 按钮与 6px 圆角，无新 token。
- Pie / xychart：配色下拉在旧四套后追加四组；Pie 仍写 config.themeVariables.pie1–pie8，xychart 仍写 config.themeVariables.xyChart.plotColorPalette；表单里的说明文字、预览与导出按钮不变。
- 预览与导出：多色 chip 预览、表单预览、画布应用、导出共用 seriesColorsFromStops，预览的离散色与写入源码的 HEX 一致；Flow 16 节点逐色使用原始 16 HEX，Pie/XY 采样 8 色并保留首尾。
- 测试/构建：新增 colorRoutes 10 例、Pie 同行 title 2 例；全量 **544 例 / 49 文件**，tsc 干净；main.js 513,117 B / DB7936E8…，styles.css 61,464 B / 6936FF8C…，manifest 465 B / 9FE99E68…。已部署 <test-vault> 并校验三文件哈希。
- 宿主：Flow 16 节点逐色、四组最小对比 4.98–7.18；Pie 四组 pie1–pie8 与 path 填充一致，标题保留；XY 8 系列四组逐柱一致；命名弹窗保存后 settings.seriesPresets 的 stops 为完整 16 个，chip 标题与硬边渐变正确；Flow/Pie/XY 导出 PNG/SVG 保留颜色与文字。
- 边界：浅色短路线相邻色差较小，分类区分度有限；固定 HEX 不随五套皮肤/明暗主题变化；16 节点逐色是特例，其它数量是整条带采样；未改五套皮肤，图标皮肤留到下一阶段。

## 23. 0.21.2 交互记录

- 环境：Obsidian 1.15.1，<test-vault>，插件 0.21.2；测试库启用 pele-visual-workbench，旧 pele-editor 目录保留但停用。
- 预设列表：图表外观「全部节点」的色序列区只剩紫黄夕阳 / 蓝橙时刻 / 粉紫微光 / 青柠清晨四个内置 chip；Outrun / Sunset / Flame / Iceberg 不再渲染。chip 的尺寸、16 段硬边渐变、title「16 色 · 首色 → 末色」与点击行为都不变。
- 兼容读取：旧两色预设仍按 {first,last} 读取并以两色插值显示；它们不出现在内置列表，但用户已保存项不会被删除或强制升级为 stops。
- 设置页文案：色序列说明改为“内置色序列只有四组 16 色短路线……旧的两色序列若已保存在设置里仍可读取”，不新增控件或 token。
- 测试/构建：只改 colorRoutes 的旧内置断言，全量仍 **544 例 / 49 文件**，tsc 干净；main.js 512,898 B / CA172EED…，styles.css 61,464 B / 6936FF8C…，manifest 465 B / 9F126CB8…。已部署 <test-vault> 并校验三文件哈希。
- 宿主：打开 `_probe-appearance.md` 第 8 行流程图，切“全部节点”，`.pg-preset-chip button` 只有四项，弹窗 innerHTML 不含 Outrun；宿主 version 0.21.2、modals 0、presets 0。
- 边界：只删内置列表，不改色带算法、Pie/XY 采样、皮肤或写回格式；浅色短路线仍只适合顺序/渐变语义，不适合强分类。

## 24. 0.22.0 交互记录

- 环境：Obsidian 1.15.1，<test-vault>，插件 0.22.0；测试库启用 pele-visual-workbench，旧 pele-editor 目录保留但停用。
- 设置页：外观区在“应用范围”后新增“编辑器同步皮肤”开关，默认关闭；说明“开启后 Pele 编辑器弹窗会同步当前图表皮肤；关闭后继续现有工作台样式；不影响 Mermaid 源码和导出图表”。下方新增 `.pg-skin-preview` 静态预览（标题、示例按钮、只读输入、面板说明、Pele 缩略图），与正式弹窗共用 `data-skin-sync` 选择器。
- 视觉：四套皮肤各浅/深一组 token；paper radius 4px、ink 0px、slate 6px、warm 8px；`--pg-focus-ring` 浅 `#2196f3` / 深 `#64b5f6`，focus-visible 统一 2px outline；ink 普通控件 0px、chip 9999px、圆点 50%、zoombar 6px；错误/成功/弱化文本/选中环/连线环/阴影保持工程值。
- 生命周期：弹窗 onOpen 调 `applyEditorAppearance`，onClose 调 `clearEditorAppearance`；设置页切皮肤/范围/开关同时更新主窗口与 popout 文档，已打开弹窗即时更新。关闭同步只移除 `data-skin-sync`，皮肤 class 保留；关闭弹窗后 class 与 attr 都清理。
- 宿主：四皮肤浅/深 computed 与规范一致；主题切换不重开弹窗即生效；focus-visible 浅/深 outline 分别为 `rgb(33,150,243)` / `rgb(100,181,246)`；scope=editor 时 body 无皮肤类、弹窗仍有 attr；preview 与正式弹窗 surface/panel/text/border/radius 一致；同源图同步开/关 SVG 均 10,596 B / `52098CC0…`，PNG 均 7,343 B / `95479EE2…`。
- 测试/构建：新增 `editorSkinSync` 8 例，全量 **552 例 / 50 文件**，tsc 干净；main.js 519,235 B / `961369EF…`，styles.css 68,706 B / `1865A04C…`，manifest 465 B / `4CA33121…`。已部署 <test-vault> 并校验三文件哈希。
- 边界：设置页在 popout 时必须同时更新主窗口；同步只作用于 Pele 编辑器容器，不改 Obsidian 原生 Modal 外壳；导出不读 `data-skin-sync`；未做真实键盘 Tab 截图，用 `:focus-visible` computed 验证。

## 25. 0.23.0 交互记录

- 环境：Obsidian 1.15.1，<test-vault>，插件 0.23.0；测试库启用 pele-visual-workbench，旧 pele-editor 目录保留但停用。
- 行内编辑：多行 Markdown 标签行由单行 input 改为 `<textarea rows="2">`，行容器加 `is-multiline`；textarea 自动高度、min 52px、`white-space: pre-wrap`、可纵向 resize，grip/fold 顶部对齐。普通单行节点仍是 input，视觉不变。
- 键盘：Enter 写入换行、不新增同级；Ctrl/Cmd+Enter 提交并失焦；Tab 正常切焦点、不拦截；单独 Alt+↑/↓ 仍移动同级；输入法组词中不触发结构快捷键。textarea 内粘贴保持原生，不进入“多行粘贴建子树”。
- 回退：未闭合或缺少右方括号时，入口 Notice 固定文案并打开源码面板；编辑框不显示，文件不被修改。
- 视觉：无新增 token；输入框复用既有边框、focus ring 与 6px 圆角；多行行只增加纵向布局与编辑框高度，不引入卡片、阴影或第二套状态色。
- 宿主：块1 保存后重开 2 个 textarea 值正确，id2 未动，撤销一次回到上一版；块2 中文/emoji/粗斜体与普通子节点并存，4 行；块3 未闭合 Notice + SourceModal，文件 24–30 行未变；块4 单行 Enter 新增「新节点」，放弃后文件 32–39 行未变；导出 SVG 22,000 B / PNG 60,715 B（1476×309）三行文本与样式均在。
- 测试/构建：新增 `mindmapMultiline` 10 例、`mindmapLabelShortcuts` 5 例，全量 **568 例 / 52 文件**，tsc 干净；main.js 524,485 B / `FE973DC8…`，styles.css 69,015 B / `E37A053F…`，manifest 465 B / `C130FC77…`。已部署 <test-vault> 并校验三文件哈希。
- 边界：只覆盖 Pele 支持的 <code>["`…`"]</code> 多行标签；首版继续现有大纲，不迁移树形画布；输入框不渲染行内 Markdown；未做真实触控、IME 全链路与大笔记虚拟滚动。

## 26. 0.24.0 交互记录

- 环境：Obsidian 1.15.1，<test-vault>，插件 0.24.0；测试库启用 pele-visual-workbench，旧 pele-editor 目录保留但停用。
- 行内形状：每行 `input.pg-mm-name` 之后新增 `select.pg-mm-shape`，宽 96px、高 24px、11px、低对比，6px 圆角；`appearance:none`，右侧 chevron 用 data URI 自绘（背景色与背景图分开设置，避免重置掉箭头）。多行行增加 `margin-top:4px`，不改变输入框高度。
- 选项：默认/矩形/圆角/圆形/云形/爆炸/六边形；custom 时追加“自定义（保持）”。带 id 前缀的“默认”disabled；多行标签整只 select disabled，title 说明固定矩形；无前缀根节点 title 说明窄布局只有矩形/圆角保持。
- 反馈：改形状先提交当前 input 草稿，再按 id 找节点并校验；成功保持选中并更新预览，失败 Notice 后回退显示。改名后同步刷新下拉的 value/disabled/title。
- 视觉：无新增 token；不引入卡片、阴影或第二套状态色，形状是几何而非颜色。
- 宿主：探针 9 行下拉值与源码一一对应，前 8 个带 prefix 的默认项 disabled；`root[根]`→`root(根)`、`a[矩形]`→`a((矩形))`、无前缀 `plain`→`[plain]`、块2 无前缀根→裸行、`custom((半开)`→`custom{{半开}}`；`bad[x)]` 被拒绝并 Notice，源码未变。截图 `<probe-dir>/mindmap-shapes-024.png`（2793×1501）。
- 测试/构建：新增 `mindmapShapes` 9 例，全量 **577 例 / 53 文件**，tsc 干净；main.js 534,011 B / `C0256AB9…`，styles.css 69,960 B / `7FFBAEB9…`，manifest 466 B / `D3148F8F…`。已部署 <test-vault> 并校验三文件哈希。
- 边界：只覆盖 Pele 支持的六种规范形状与默认；多行标签固定矩形；带 id 前缀不能选默认；危险标签不自动转义；根节点纵向/窄布局只有矩形/圆角保持；未覆盖真实触控、IME 全链路与大笔记虚拟滚动。

## 27. 0.25.0 / 0.26.0 交互记录（历史）

- 0.25.0「设为根」：工具栏「降级」之后新增一个中性按钮；当前根或未知节点 disabled。点击先提交输入草稿，成功后清空折叠、保持新根选中，可撤销；失败 Notice「这个节点不能设为根。」。无新增 token。
- 0.26.0「去 id / 加 id」：按选中节点及其子树改前缀；这个方向被 0.27.0 推翻，按钮与模型函数已删除。保留此条只用于解释为什么不再有按子树改 id 的入口。

## 28. 0.27.0 交互记录（历史）

- 环境：Obsidian 1.15.1，<test-vault>，插件 0.27.0；测试库启用 pele-visual-workbench，旧 pele-editor 目录保留但停用。
- 工具栏：mindmap 在「设为根」之后新增「root 写法」「id 写法」，两个原生 button 带 `.pg-mm-action.pg-mm-notation`；不做下拉、不占额外行。
- 状态：当前写法按钮 `disabled` + `.is-active`（accent 14% 底、42% 边、不出现 hover）；另一种写法可点；mixed 时两个都可点。`aria-pressed` 同步，读屏能判断当前写法。
- 反馈：点击先 `commitTextEdit()` 提交输入框草稿；已是目标写法直接返回；转换失败只 Notice 原因，不标脏、不写源码；有变化才进撤销栈并刷新预览。
- 视觉（历史）：无新增 token、无新颜色变量；复用工具栏按钮、6px 圆角与既有 accent 状态色。0.27.0 只换命名方式、不改非根形状，所以预览几何不跳；这条正是 0.28.0 要修掉的“源码变了、渲染不变”。
- 宿主：root→id 得到 `id1((Hawaiʻi))`…；id→root 保留 `(History)`/`[Nature]`/`((Ocean life))`，行内下拉形状与转换前一致；再点 id 逐字节恢复；多行标签保留 textarea 两行；mixed 归一化为 `root[根] / [已有 id] / (无 id 圆角)` 再补成 `id1/id2/id3`；截图 `<probe-dir>/mindmap-notation-027.png`（2793×1501）。
- 测试/构建：重写 `mindmapSyntax` 11 例，全量 **594 例 / 55 文件**，tsc 干净；main.js 543,460 B / `125FF17E…`，styles.css 70,202 B / `DFE111B3…`，manifest 465 B / `86D96C49…`。已部署 <test-vault> 并校验三文件哈希。
- 边界：整图切换不是节点 id 的稳定映射；纯标签 nodeId 仍是标签文本；根节点纵向/窄布局只有矩形/圆角保持；不做树形画布迁移、逐节点颜色/图标；真实触控、IME 全链路与大笔记虚拟滚动仍未覆盖。

## 29. 0.28.0 交互记录

- 环境：Obsidian 1.15.1，<test-vault>，插件 0.28.0；测试库启用 pele-visual-workbench，旧 pele-editor 目录保留但停用。
- 语义：root 写法 = 根 `root((…))` 圆形 + 非根裸标签；id 写法 = 每个节点（含根）`idN` + `[...]` 方框。两种写法会产生不同 Pele SVG，不是只换前缀；转换后标签、层级、顺序、注释、directives、多行标签内容不变。
- 按钮：沿用 0.27.0 的「root 写法 / id 写法」按钮和 `.is-active` 状态；当前写法 disabled+active，mixed 时都可点；点击先提交输入框草稿，失败只 Notice、不标脏，有变化才进撤销栈。
- 视觉：无新增 token；几何变化来自 Pele 对圆根/裸标签/方框的真实渲染。root 在窄/纵向布局可能被 Pele 压成 stadium，这是渲染器行为。多行 Markdown 标签固定矩形。
- 宿主：`_probe-mindmap-notation-028.md` 块1 root 初始 `194×294`/rect=3；点 id 后 modal `728×158`/rect=6，保存为 `id1[Hawaiʻi]`…`id6[Culture]`，重开 `218×402`/rect=6；再点 root 后 modal `641×110`/rect=2+circle=1，保存恢复 `root((Hawaiʻi))` + 裸子级，重开 `194×294`/rect=3；初始与最终 root 源码逐字节一致。块2 未动；按钮状态随源码。截图 `_probe/mindmap-028-id-all.png`、`_probe/mindmap-028-both.png`。
- 测试/构建：重写 `mindmapSyntax` 13 例 + drawer 无 localStorage 1 例 + `engines.node >=20`；全量 **597 例 / 55 文件**，tsc 干净；main.js 545,826 B / `C4F44692…`，styles.css 70,202 B / `DFE111B3…`，manifest 465 B / `10800898…`。已部署 <test-vault> 并校验三文件哈希。
- 边界：只做整图命名/形状约定，不做“设为根”；不安全标签整体拒绝；纯标签 nodeId 仍是文本，重复标签会重复；多根仍退源码；同文件多 leaf 自动刷新、真实触控/IME/大笔记虚拟滚动未覆盖。
## 30. 0.29.0 交互记录（阶段一基础，历史）

- 环境：Obsidian 1.15.1，<test-vault>，插件 0.29.0；测试库启用 pele-visual-workbench，旧 pele-editor 目录保留但停用。
- 布局：quadrantChart 表单从“表格 + 预览”变成“画布 + 表格 + 预览”。宽屏画布跨两列，表格与预览左右；≤860px 变三行，画布高度 `clamp(160px,20vh,190px)`，表单区可滚、预览固定在底部。画布区卡片复用既有 surface/border/6px 圆角，没有新 token。
- 画布：`.pg-quad` 内部用绝对定位点；四象限固定左上计划、右上先做、左下可选、右下放弃；坐标轴文案与表单轴两端同步，点标签跟随点。点内是 12px 圆点，选中用 info 色外环；拖动时点与标签一起移动。
- 交互：pointerdown 后移动超过 3px 才拖，拖动中同步表格并 200ms 防抖刷新 Pele 预览；pointerup 有位移才提交并压一个撤销步。方向键 0.01、Shift 0.1，Delete/Backspace 删点；Esc、pointercancel、窗口失焦、关闭表单都恢复本次拖动起点。删点后焦点回到相邻点，live 区说明“已删除这个点”。
- 撤销：画布右上两枚小按钮（撤销/重做），沿用工具栏按钮尺寸与 disabled 规则；`Mod+Z` / `Mod+Shift+Z` / `Mod+Y` 与表单同步，输入框内保留原生撤销。取消回基线后标题不再显示 ●。
- 视觉：没有新增 token；选中环是 info 色 2px 外环，不在 Pele SVG 上画；预览 SVG 被限制在预览卡片内，不再溢出盖住 footer。
- 宿主：`_probe-quadrant-canvas-029.md` 块1 拖 (0.2,0.9)→(0.6,0.75)，表格 60%/25%、预览同步；撤销/重做、ArrowRight 0.61、Shift+ArrowUp 0.85 均过；pointercancel 与拖动中 Esc 恢复；Delete 第三点剩 2 行并可撤销。保存只有第16行变 `离线导出: [0.61, 0.85]`；块2 frontmatter/config/注释/点样式与行序保留。窄窗 780×900：body 657、canvas 281、form 220、preview 140、footer 821；宽屏 1500×950：canvas 367、两列、preview 266。截图 `<probe-dir>/quadrant-029-narrow-final.png`、`<probe-dir>/quadrant-029-wide-final.png`。
- 测试/构建：新增 `snapshotHistory` 4、`quadrantNudge` 3、`quadrantCanvas` 7、`builderQuadrantCanvas` 4；全量 **615 例 / 59 文件**，tsc 干净；main.js 567,966 B / `671EE21E…`，styles.css 74,975 B / `F79C008B…`，manifest 465 B / `262B8B1C…`。已部署 <test-vault> 并校验三文件哈希。
- 边界：只对能进表单的 quadrantChart 生效，`classDef`/`:::`/未知点样式仍退源码；坐标 clamp 0–1，不做自由布局；真实触控、指针压力、IME 与大笔记虚拟滚动未覆盖。阶段二 Pie 尚未开始。

## 31. 0.29.1 交互记录

- 环境：Obsidian 1.15.1，<test-vault>，插件 0.29.1；临时探针 `_probe-quadrant-drawer-0291.md`（验收后已删除）。
- 布局：桌面表单仍两列，但字段与点位表包进 `.pg-builder-form-drawer`。收起时 `hidden`，画布占左列全高、预览占右列全高；展开时画布在左列上半、抽屉在左列下半，预览仍占右列全高。≤860px 单列，收起为画布+预览两行，展开为画布+预览+抽屉三行，body 可整体滚动，抽屉内部滚动。
- 控件：画布 actions 撤销/重做右侧新增抽屉按钮，文字“编辑字段/收起字段”，`aria-expanded` 与 `aria-controls="pg-builder-fields-<id>"` 同步；抽屉标题“字段与点位”。关闭抽屉时若焦点在抽屉内，先回到按钮。
- 开合：只切 `is-form-open`、`hidden` 与按钮文案，不调用 `markChanged`；因此不写源码、不标脏、不进历史。默认每次打开都收起，不持久化。
- 预览：`.pg-builder-preview .pg-preview-body svg` 改为按 viewBox 比例缩到可用高度并居中，修复窄窗固定 500×500 被裁切。
- 拖动快捷键：拖动中 Ctrl/Cmd+Z、Ctrl/Cmd+Shift+Z 取消当前拖动，不撤销更早一步。宿主里 Obsidian scope 先命中 `BuilderModal.undo/redo` 开头的 `canvas.cancel()`，提示“已取消本次拖动，坐标已恢复。”；画布自身 `onHistoryKey` 由单测覆盖，提示“已取消本次拖动；历史未改变。”。
- 视觉：无新增 token；抽屉顶部 1px 分隔线复用 `--pg-border`，字段内部沿用既有 input、6px 圆角与 focus ring。
- 宿主：780×900 收起 canvas 542×299 / preview 542×342 / SVG 291×291；展开 body scrollHeight 800/client 657、canvas 530×220、preview 530×288、drawer 530×260 / form 530×219（内部滚动 1162）。1920×1080 收起 canvas 785×826 / preview 582×826；展开 canvas 785×461、drawer 785×347。均无横向溢出，footer 不遮挡。开合、拖动、撤销/重做、精确编辑保存、关闭重开均过；文件 SHA256 在开合后未变。截图 `_probe/quadrant-drawer-0291-narrow-collapsed.png`、`-narrow-open.png`、`-narrow-open-scrolled.png`、`-wide-collapsed.png`、`-wide-open.png`。
- 测试/构建：新增 `quadrantCanvas` 1 例（拖动中 Ctrl/Meta/Shift 取消）、`builderQuadrantCanvas` 5 例（默认收起/aria、开合不脏不改历史、展开编辑同步、开合保历史、Ctrl+Z 只取消当前拖动）；全量 **621 例 / 59 文件**，tsc 干净；main.js 571,588 B / `4EBE5D69…`，styles.css 77,165 B / `1B14D2C0…`，manifest 465 B / `47C6E3F5…`。已部署 <test-vault> 并校验三文件哈希。
- 边界：只做 Quadrant 表单抽屉，不改画布模型、保存契约、Mermaid 源码；Pie 阶段二尚未开始。抽屉状态不持久化，不新增设置项。真实触控/IME/大笔记虚拟滚动/同文件多 leaf 自动刷新未覆盖。

## 32. 0.29.2 交互记录

- 环境：Obsidian 1.15.1，<test-vault>，插件 0.29.2；临时探针 `_probe-quadrant-empty-0292.md`，验收后恢复为零点位原文。
- 空状态：没有点位行时画布不再画点，plot 中央显示 `.pg-quad-empty` 虚线卡片与「添加点」按钮；卡片是画布覆盖层，不是 Pele SVG，也不改变布局引擎。
- 添加点：点击按钮才向点位表追加一行 `新点: [0.5, 0.5]`，同时标脏、记一个撤销步、刷新画布与 200ms 防抖预览；live 区播报“已添加一个点。”。打开、预览、未修改保存、关闭重开都不自动补点。
- 保真：完整 frontmatter、`chartWidth/chartHeight`、轴与象限名原样保留；未修改保存不写回。缺 `quadrantChart` 类型行走源码面板。
- 颜色提示：`quadrant1TextFill` 等键在 Pele 1.13.0 中不生效，插件只保留并显示不阻断保存的黄色状态条；不提供会骗人的颜色控件。
- 视觉：无新增 token；空状态卡片复用 `--pg-surface` 92% 背景、`--pg-border` 虚线、6px 圆角，按钮沿用既有 secondary 尺寸与 focus ring。
- 宿主：块1 零点位打开 rows 0 / dots 0 / 空状态可见，黄条显示颜色未应用；未修改保存前后 SHA256 均 `BAEE343D…61E0`。预览 `viewBox="0 0 400 400"`、实际 400×400，Plan 文本 computed fill `rgb(34, 34, 34)`。添加点后保存只新增 `    新点: [0.5, 0.5]` 一行；块2 缺类型行打开源码面板。截图 `_probe/quadrant-0292-empty.png`。
- 测试/构建：`quadrantCanvas` 增 1 例、`builderQuadrantCanvas` 增 1 例、`formSpec` 增 1 例、`editCapability` 增 1 例；全量 **626 例 / 59 文件**，tsc 干净；main.js 573,830 B / `4F33E94C…`，styles.css 77,708 B / `47D9D23B…`，manifest 465 B / `5203D728…`。已部署 <test-vault> 并校验三文件哈希。
- 边界：只有显式添加点才写源码；长轴标签与象限文字的轻微重叠是既有画布布局，未在本轮修；抽屉、拖动、撤销/重做、保存契约不变；Pie 阶段二尚未开始。

## 33. 0.30.0 交互记录

- 环境：Obsidian 1.15.1，<test-vault>，插件 0.30.0；探针 `_probe-pie-stage2-030.md` 四块（>100、全零、重复+注释、frontmatter/同行 title/accTitle），验收后块4 恢复 60。
- 表格：Pie 数据编辑器改为 6 列——拖动把手、名称（重复标签显示“合并”徽标）、数值 + 滑块、占比、色块、删除。表头保留插件的“名称/数值/占比/颜色”文案；窄窗表格 `max-height:34vh`，三行数据在 780×900 下仍全可见。
- 滑块/数字：滑块 `input` 只更新草稿与预览，`change` 提交；数字输入支持小数与精确值，超过当前 max 时自动抬高上限。两者共用同一行值，切换不丢精度。
- 工具栏：撤销/重做/按数值排序在标题行下方，复用 secondary 按钮；按数值排序按合并后的 slice 值降序，同名组整体移动。
- 拖动：把手 pointerdown 后直接重排 DOM，松手一次提交；`Esc`、`pointercancel`、`window.blur` 恢复原顺序，状态区提示“已取消拖动，顺序已恢复。”，不写历史。
- 反馈：总量 >100 显示“合计 N，占比按相对量计算”；全零时占比列 `—`、预览“暂无可绘制占比”；重复行显示“合并”徽标；负数/非数字行内警告，保存仍写原文。
- 预览：Pie 窗高 `min(860px,86vh)`（甘特仍 720px），宽窗预览随高度放大；窄窗 preview `max-height:38vh`，SVG 按 viewBox 缩放。
- 视觉：无新增 token；slider 用原生 `-webkit-appearance:none` + 4px 轨道/14px thumb，颜色取 `--pg-color-info`；占比与色块沿用表格小字/8px 色块；合并徽标用既有弱化文本底。
- 宿主：780×900 modal 624×765、table 156/156、preview 157、SVG 124×106、slider 158×20、footer 815<832；1920×1080 modal 1040×860、table 156/156、preview 275、SVG 290×248、footer 953<970。截图 `_probe/pie-030-narrow-final3.png`、`_probe/pie-030-wide-final.png`。
- 测试/构建：新增 `pieFidelity` 11、`pieEditor` 11；全量 **648 例 / 61 文件**，tsc 干净；main.js 598,582 B / `A43DF806…`，styles.css 80,756 B / `41CE45A9…`，manifest 465 B / `ED990D7A…`。已部署 <test-vault> 并校验三文件哈希。
- 边界：不提供直接拖扇区，不改变 Pele 的 Map 合并与 1% 阈值；同名“合并”只读提示，不提供拆分；真实触控/IME/大笔记虚拟滚动未覆盖；阶段三/四尚未开始。

## 34. 0.32.0 交互记录

- 环境：Obsidian 1.15.1，<test-vault>，插件 0.32.0；探针 `_probe-journey-canvas-032.md` 第 1 块有效、第 2–4 块评分 0/6/2.5；窄 780×900 与宽 1500×950/DPR2。
- 结构：`src/journeyModal.ts` 改为画布工作区 + 默认收起 `.pg-builder-form-drawer`（id `pg-journey-fields`，头「字段与任务」）；按钮「编辑字段/收起字段」带 `aria-expanded`/`aria-controls`，关闭时焦点回按钮。开合只换布局，不重置草稿、不标脏、不写源码、不进历史。
- 视觉：画布 `.pg-journey-canvas` 内分段 lane 从左到右，未分段 lane 永远在最前；每 lane 一条 1–5 评分轴（5 上 1 下），任务卡片按评分定位，SVG 趋势线按全局任务顺序连接；空分段保留 lane。无新增 token，复用 surface/border/info、6px 圆角与现有卡片阴影。
- 拖动：3px 阈值后才进入拖动；纵向吸附 1–5，横向插入线提示落点；支持同段排序、跨段移动、移入空分段、移到首个 section 之前成为未分段。松手才一次提交，一次拖动一个撤销步；Esc/pointercancel/失焦/拖动中 Ctrl/Cmd+Z 恢复，焦点回卡片。
- 键盘：↑/↓ 评分 ±1；←/→ 当前分段内焦点；Alt+←/→ 同段或跨段边界移动；Alt+↑/↓ 移到上/下一分段相同序位；Delete 删除；Enter 打开字段抽屉并聚焦任务名；Home/End 当前分段首尾。
- 源码重排：`serializeJourney` 按任务块（行尾 `#` + 紧贴上方、无空行隔断的连续 `%%`）分配到目标分段槽位；只重建受影响分段，section header/frontmatter/header/其它分段逐字节保留；移动行只改缩进；删除分段只删 header，任务按原顺序并入前一段（首个分段删除则归未分段）；CRLF/最终换行保留。
- 关键修复：`effectiveSectionId` 先处理 `sectionId === null`，避免显式移到未分段被写回前一段；新增分段缩进统一用原 section/header 缩进 + 两个空格；插入线不再用 2px 圆角；预览定时器在测试拆除后先判 `isConnected`，避免访问 `document` 报错。
- 宿主：窄 780×900 modal 733×792、canvas 699×323、scroll 673×224（scrollWidth 974）、preview 699×270；展开 drawer 687×260、form 219（内部滚动 910）。宽 1500×950 modal 1080×820、收起 canvas 564.5×581.5、preview 437.5×637.5；展开 canvas 564.5×308.5、drawer 590.5×255、form 214.4（内部滚动 694）、preview 437.5×637.5；无横向溢出。
- 测试/构建：`journeyLayout` 15 例、`journeyCanvas` 6 例、`journeyModal` 10 例；全量 **714 例 / 65 文件**，tsc 干净；main.js 669,726 B / `7C6EF773…`，styles.css 88,135 B / `A03900C0…`，manifest 465 B / `3D582F7C…`；已部署 <test-vault> 三哈希一致，宿主 0.32.0 enabled。
- 边界：不做分段整体拖动、实时写回、语法扩展；重复同名分段按 section id 区分，但 Pele 可能合并相邻同名带；真实触控/IME/大笔记虚拟滚动未覆盖；阶段四 Wardley 未开始。
## 35. 0.32.1 交互记录

### 问题

0.32.0 的 Journey 画布：卡片中心没有贴住评分线，纵向空档大；横向滚到最右后拖动会重置 `scrollLeft`；没有左右浏览控件；弹窗锁死尺寸。

### 结构

- `.pg-journey-lane-plot` 固定 `clamp(216px,23vh,232px)`，卡片 110×52，5 档等距；ghost 垂直中心吸附评分线，目标 lane 画 `.pg-journey-guide` 虚线。
- `.pg-journey-pan` 左右按钮，步长 `max(160, clientWidth*0.8)`；拖动靠近 36px 边缘时 rAF 自动滚 18px。
- `JourneyModal` 右下 `.pg-resizer`，最小 620×420、最大窗口-48；比例写回 settings。
- 窄窗宽度 `min(1080px,94vw)`、高度 `min(860px,100vh-36px)`；宽窗高度下限 800px；抽屉 `minmax(150px,26%)`。

### 视觉

沿用既有 `--pg-*`、6px 圆角、secondary 按钮、info 色；插入线为 info 62% 虚线 2px；卡片 1px 边框 + 轻阴影；ghost 半透明。不新增颜色变量，不覆盖 Pele SVG。

### 行为

拖动、撤销、重做保持横向 `scrollLeft`；`rebuild(focusTask)` 只重建表单区并 `canvas.refresh`，不重建画布 DOM；抽屉开合仍不脏/不写源码/不进历史；0/6/2.5 仍带行号回退源码。

### 宿主

窄 780×900：modal 733×860，canvas 425，scroll 382（368=368），卡片 top 302/356/410/464/518；`scrollLeft=347` 拖动后仍 347，撤销仍 347；缩放 620×730 写回 `0.79487/0.81111`。宽 1500×950：modal 1192×800，canvas 383，scroll 339（325=325），drawer 161，preview 617。截图 `journey-0321-narrow-final.png`、`journey-0321-wide-open.png`。

### 验证

tsc 干净；**716 例 / 65 文件全过**；`main.js` 676,629 B / `187A9EDD…E682`，`styles.css` 89,328 B / `0474DD5A…BDAC`，manifest 465 B / `0BEF34ED…9BBF`；<test-vault> 三哈希一致。

### 边界

不改源码模型、任务块重排、注释归属、撤销粒度或安全回退；弹窗比例只写设置；真实触控/IME/虚拟滚动未覆盖。
## 36. 0.31.0 交互记录

- 环境：Obsidian 1.15.1，<test-vault>，插件 0.31.0；探针 `_probe-journey-031.md` 七块（官方、无分段/空分段/无参与者/中文多参与者、评分 0/6/2.5、frontmatter+块 accDescr+注释、无标题），验收后恢复原文并删除。
- 结构：`src/journeyModal.ts` 用 `pg-modal pg-journey`，宽 `min(1080px,94vw)` 高 `min(820px,88vh)`；左表单右预览，底部还原/关闭/导出/保存。表单含标题、无障碍标题、无障碍描述、分段卡片（名称/删除/添加任务）、任务行（名称、1–5 评分、参与者、删除）、未分段任务、添加分段/任务；工具栏撤销/重做。
- 视觉：无新增 token；分段卡片与任务行复用既有 surface/border、6px 圆角、secondary 按钮与表格行；评分用紧凑数字输入，不引入单独滑杆或情绪图标；预览仍是 Pele 原生 SVG，占满右侧可用高度。
- 窄窗：`.pg-journey-body` 单列 `grid-template-rows:minmax(0,1fr) minmax(180px,30vh)`、`overflow:hidden`；`.pg-journey-form` 自身 `overflow:auto`，预览固定在底部，不再整体滚动。780×900 下 form 323 可视/918 内容，preview 270，footer 845，无横向溢出。
- 宽窗：两列 `1.15fr / 1fr`，form 自身滚动；1500×950 下 form 550 宽/637 可视/770 内容，preview 478×637，footer 833。
- 宿主：块1 未改保存 SHA 不变；评分 5→4 后撤销/重做正常；块2 空分段添加任务、焦点与脏点、删除后撤销回基线；块6 accDescr 两行↔单行保存只改该行，frontmatter/注释/分段保留；块7 无标题可编辑；块3/4/5 评分 0/6/2.5 均打开源码 modal，Notice 带 `第3行`。
- 关键修复：`JourneyModal` 的 `private readonly doc: JourneyDoc` 与 Obsidian `Modal.doc` 只读 getter 冲突，宿主抛 `Cannot set property doc of #<ei> which has only a getter`；改名为 `journey`，并在 `tests/stubs/obsidian.ts` 的 `Modal` 增加 `get doc()`，使测试与宿主一致。
- 测试/构建：`journeyModel` 25 例、`journeyModal` 6 例、`editCapability` 20 例；全量 **689 例 / 63 文件**，tsc 干净；main.js 638,999 B / `B859C524…`，styles.css 83,584 B / `42C6CA63…`，manifest 465 B / `41D02CB9…`；已部署 <test-vault> 三哈希一致，宿主 0.31.0 enabled。
- 边界：评分只接受 1–5 整数，0/6/2.5/负数/非数字不静默 clamp，带行号回退源码；名称含 `:` `#` `;`、额外冒号、未知指令、重复 header、未闭合块 accDescr、混合行尾同样回退；删除分段时任务转未分段；只覆盖 journey 首版，阶段四 Wardley 尚未开始。

## 37. 0.30.2 交互记录

- 环境：Obsidian 1.15.1，<test-vault>，插件 0.30.2；探针 `_probe-slider-fix.md`（386/85/15），1500×950/DPR2，验收后恢复原文（实际保存过 300.6）并删除。
- 问题：0.30.1 仍显示原生 range 外观。宿主 `getComputedStyle(input,"::-webkit-slider-thumb")` 宽度为整条轨道、背景透明，截图是白色无边框 thumb；规则在 stylesheet 中存在但不生效，因此不能继续依赖伪元素。
- 结构：`src/dataEditors.ts` 每行先建 `.pg-pie-slider-thumb`，再建原生 input；input `opacity:0` 绝对定位覆盖，负责 pointer/键鼠、Home/End、`input`/`change` 与可访问性。thumb 是普通 DOM，不再受原生 range 绘制影响。
- 视觉：wrapper `::before` 画全轨道（左右各 7px、4px 高、border 色）；`::after` 画 info 色进度，宽度 `calc((100% - 14px) * ratio)`；thumb 14×14、2px 白边、info 底、阴影，`left:calc((100% - 14px) * ratio)`。wrapper `:has(.pg-pie-slider:focus-visible)` 给 2px info 焦点环。无新增 token。
- 行为：`input` 仍只更新草稿/预览/占比，`change` 才提交历史并 260ms 防抖写最终值；拖动/键盘/撤销/重做/保存/放弃与 0.30.1 相同。
- 宿主几何：3 个自定义 thumb 均 14×14、`rgb(59,130,246)` 底、`2px rgb(255,255,255)` 边；三行 thumb 圆心与 `::after` 终点分别为 1025.953125/1025.95275、950.6796875/950.67975、698.9375/698.93755。CDP 真实拖动第二行 85→300.6，数字框同步、仍对齐；撤销/重做正常；保存只改 `"Mahimahi": 85` 行。截图 `<probe-dir>/pie-0302-custom-slider-final.png`。
- 测试/构建：`pieEditor` 新增 1 例（每行自定义 thumb、ratio 0.5→0.25）；全量 **657 例 / 61 文件**，tsc 干净；main.js 601,518 B / `DCE1B7AE…`，styles.css 81,850 B / `FD972262…`，manifest 465 B / `4AF49997…`；已部署 <test-vault> 三哈希一致，宿主 0.30.2 enabled。
- 边界：仍是表格内滑块的视觉/交互层，不新增扇区直接拖动；不改 Pele SVG、源码模型或保存/撤销契约；真实触控/IME/虚拟滚动未覆盖；阶段三 User journey 尚未开始。

## 38. 0.30.1 交互记录

- 环境：Obsidian 1.15.1，<test-vault>，插件 0.30.1；探针 `_probe-pie-0301.md` 六块（独立标题/附属注释、行尾注释、引号内冒号、整行注释、零数据行内标题、滑块视觉），验收后探针恢复原文并删除。
- 稳定行身份：Pie 行不再用临时对象代表历史；每行有稳定 id，快照只存 `{id,label,value}`，撤销/重做按 id 复用原 row。`slotsByRow` 绑定因此不会丢，恢复的是原始行、附属注释、缩进与格式，而不是重建的新行。
- 解析：先认整行 `%%` 注释，再在引号外找标签冒号；`PieSlot.valueEnd` 标出数值 token 边界，改值只替换该区间。`"A": 1 %% note` 保留行尾注释，`"A:B": 1` 的标签是 `A:B`，`%% Note: preserve this` 不再变成数据行。
- 标题：行内 `title` 保留原有前缀空白；独立 `title` 行保留缩进、词后空格和行尾空格；零槽位且没有行内 title 时才补一行，`pie showData title Test` 不会多写 title。
- 滑块：视觉由 `.pg-pie-slider-wrap` 的 `::before` 轨道与 `::after` 进度条组成，input 绝对定位覆盖；`--pg-pie-ratio` 由当前值计算，进度条从 thumb 半径处起、终点与 thumb 圆心对齐。轨道 4px、thumb 14px、info/accent 色，无新增 token。
- 实时：`input` 只更新草稿/预览与占比，不排实时写回；`change` 提交历史后才进入 260ms 防抖写回。按住滑块超过防抖时间也不会写中间值；松手只写最终值，撤销/重做以一次滑动为一个历史步。
- 宿主几何：1500×950/DPR2 下 modal 1040×807.5、wrap 428.28125×20、值 20/max 120、ratio 0.1667、进度条 left 7/width 69.04px、thumb 圆心 964.77px；截图 `_probe/pie-0301-slider-fill.png`。
- 宿主保真：块1 改值后 undo/redo/再 undo 保存逐字节回到原文；重开只改目标行，title 行尾空格与 `%%` 注释保留。块2/3/4 只改数值 token 并保留行尾注释、引号标签、整行注释与行序；块5 未改保存 SHA 不变。
- 宿主实时：realTime=true 时按住滑块到 30、等 450ms 文件仍为 20；松手到 25 后约 2.5s 文件写 25，30 未落盘；撤销可用、重做不可用，说明 change 已提交。验收后恢复 realtime=false。
- 测试/构建：`pieFidelity` 16 例、`pieEditor` 14 例；全量 **656 例 / 61 文件**，tsc 干净；main.js 601,423 B / `16242A20…`，styles.css 82,124 B / `E0E01DA2…`，manifest 465 B / `CF956711…`；0.30.1 已部署 <test-vault>，三哈希一致，宿主 enabled。
- 边界：仍只有表格行操作，不提供直接拖扇区；同名标签仍按 Pele `Map` 合并，不提供拆分；进度条是插件 UI，不写源码；真实触控/IME/大笔记虚拟滚动/同文件多 leaf 自动刷新未覆盖；阶段三 User journey 尚未开始。

## 39. 0.33.0 交互记录

### 结构

- `.pg-wardley-body` 两列：画布 + 预览；字段与图抽屉默认收起，展开后在画布下方，内部滚动；窄窗单列，画布、预览、抽屉按行排布。
- `.pg-wardley-plot` 高度 `clamp(320px, 48vh, 620px)` 且 `max-height: calc(100% - 42px)`，展开抽屉时 plot 收缩不溢出；`.pg-wardley-links` 必须 `width/height:100%`，SVG 与 plot 同尺寸，连线端点按百分比准确落到节点中心。
- 画布与 Pele 预览分层：画布只画语义交互，不改 Pele SVG；节点中心按 visibility/evolution 百分比定位。

### 视觉

沿用既有 `--pg-*`、6px 圆角、secondary 按钮、info 色；阶段带用 5% 透明 border 背景，网格 10% 等分，节点 1px 边框 + 轻阴影；连线 dashed/流向由 SVG stroke-dasharray 与 marker 表达；note 为 0 圆角菱形；不新增颜色变量。

### 行为

拖动节点 3px 阈值、0.1 量化，一次 pointerup 只记一个撤销步；Esc/pointercancel/失焦/拖动中 Ctrl/Cmd+Z 恢复；方向键 1、Shift 5，Delete、Enter、Home/End；改名同步 anchor/component/link/evolve 为一个撤销步；箭头标签改值保留 `+'label'>`；抽屉开合不脏/不写源码/不进历史；高级语法回退源码。

### 宿主

宽 1500×950：modal 1115×769；收起 canvas 629×610、plot 560×439、preview 434×610；展开 canvas 629×409、viewport 603×294、plot 560×238、drawer 629×183、form 内部滚动 2437。窄 780×900：收起 canvas 673×435、viewport 673×392、plot 603×348、preview 699×198；展开 canvas 661×324、viewport 661×280、plot 603×236、drawer 687×280、form 239（内部滚动 2437）。SVG 与 plot 同为 615×348 后，连线端点与节点中心一致。截图 `wardley-033-narrow-final.png`、`wardley-033-wide-collapsed.png`、`wardley-033-wide-open.png`。

### 验证

tsc 干净；**753 例 / 68 文件全过**；`main.js` 776,033 B / `DAAF0EE6…31C78`，`styles.css` 95,381 B / `6656AFF6…00B11`，manifest 465 B / `24BF8FA7…FD5BF`；<test-vault> 三哈希一致。

### 边界

首版不覆盖 pipeline/annotations/forces/accelerator/deaccelerator；连线只在抽屉编辑；label 偏移与 size 只读；阶段边界只在字段精确输入；真实触控/IME/虚拟滚动未覆盖。

## 40. 约束

1. 不改 Pele SVG 本身；选择/交互层只叠在画布上。
2. 保持图表皮肤的零特异性 `:where(svg.pele)`，UI token 不参与 SVG 级联。
3. 响应式断点仍是 ≥900 / 560–899 / <560 三档。
4. 动画尊重 `prefers-reduced-motion`。
5. 每次 UI 改动 bump manifest version；部署只到 `<test-vault>`，不覆盖用户工作库。
