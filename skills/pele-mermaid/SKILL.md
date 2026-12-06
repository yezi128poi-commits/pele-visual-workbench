---
name: pele-mermaid
description: 为 Obsidian 1.15+（Pele 渲染器）撰写可直接渲染的 Mermaid 图表。凡是要在 Obsidian 笔记里写 mermaid 代码块、或需要生成/修复 Mermaid 源码（flowchart、pie、gantt、timeline、sankey、mindmap、C4、state、sequence、ER 等 32 类），并且目标环境是 Pele 而不是标准 Mermaid 时使用。包含 Pele 与官方 Mermaid 的行为差异清单、每类最小可渲染样例、以及基于 window.pele.parse/render 的验证闭环。
---

# Pele Mermaid 写作技能

目标环境：Obsidian 1.15+，图表由 **Pele** 渲染（`window.pele`），不是 mermaid.js。

> **维护来源**：本文件是唯一维护源（`pele-editor/skills/pele-mermaid/SKILL.md`）。`.DSH/skills/pele-mermaid/SKILL.md` 是镜像，修改后必须整份复制过去，不要在两处分别改。

## 铁律（Pele 与标准 Mermaid 的差异，均已实测）

1. **sankey 的字段名只能是 ASCII**：`Budget,Staff,40` 可以；`预算,人力,40` 会报 `NON_ESCAPED_TEXT`。
2. **pie 的 `showData` 必须写在标题行**：`pie showData`；单独一行 `showData` 会报 `Parse error on line 2`。
3. **treemap-beta 的叶子必须带数值**：`"人力": 30`；只写 `"人力"` 会渲染成 0 个矩形（空白图）。
4. **wardley-beta 的中文名要加引号**：`component "产品功能" [0.70, 0.55]`；不加引号报 `Lexical error`。
5. **eventmodeling 的 id 只能 ASCII，中文放尾部引号**：`tf 01 ui OrderUI "订单界面"`。
6. **venn-beta / radar-beta / xychart 的坐标轴与标签要显式**：`set A["Alpha"]`、`axis tech["Tech"]`、`x-axis [Jan, Feb]`。
7. **usecase-beta 建议显式方向**：`direction LR`，否则布局可能过窄。
8. **ZenUML 不支持**（`pele.supports("zenuml") === false`），改用 sequenceDiagram。
9. **内链只能靠 `internal-link` 类**：节点文字必须与笔记文件名完全一致，再 `class X internal-link`；别名不参与解析。
10. **`click X "[[笔记]]"` 不是内链**：Pele 会把它当外链 URL，点击报「无法打开链接」。
11. **图表代码块必须自带闭合围栏**，且前一个块没闭合时会把后一个吞进去（表现为"后一个图渲染报错"）。

## 验证闭环（写完必须跑）

```js
const src = `flowchart TB\n  A["开始"] --> B["结束"]`;
try {
  window.pele.parse(src);            // 只校验语法；报错带行号
  const { svg } = window.pele.render(src); // 真渲染
  const ok = svg.length > 400;       // 太短通常意味着空图
} catch (e) {
  console.error(e.message);          // Parse error on line N / Lexical error / NON_ESCAPED_TEXT
}
```

- 报错行号以源码第一行为 1；代码块内容不要带前导空行。
- 渲染结果为空（`svg` 只有几百字节、无 `<text>`）通常不是语法问题，而是"语义缺参数"（例如 treemap 缺数值）。
- 能力判断用 `window.pele.supports("pie")`，不要凭记忆。

## 选型：成本级别 ≠ 语义适配性

先把两件事分开，再决定用不用 Mermaid：

- **成本级别**（低 / 中 / 高）：作者后续维护和读者理解这张图大概要花多少精力。节点数、边数只是提示，不是判据；100 个节点以内也可能是复杂机制图，数百节点的 flowchart 则可能同时有排版和编辑成本。
- **语义适配性**（适合 / 勉强 / 不适合）：Mermaid 能不能保留原图真正要表达的关系、方向、层级和空间含义。这一项与节点数无关，必须单独判断。

历史上的 120 节点 / 179 条边同步渲染数据只说明当时机器上的性能，不证明图容易读、容易改，也不证明适合用 Mermaid 表达。

## 决策指南：不做语义替代

Mermaid 是结构图工具，不是通用绘图工具。**不要为了“能画出来”而把原图换成一种丢失信息的图形。**

| 原始表达 | 优先类型 | 前提 |
| --- | --- | --- |
| 数据曲线 / 柱状对比 | `xychart` | 数值能对齐到同一坐标轴；先按下面的 xychart 已验证范围写 |
| 分支流程 / 判定 | `flowchart` | 分支与合流关系是重点 |
| 层级 / 分类 | `mindmap` | 只有一个根；层级本身就是信息 |
| 时序交互 | `sequenceDiagram` | 参与者与消息顺序是重点 |
| 状态迁移 | `stateDiagram-v2` | 状态与转移是重点 |
| 实体关系 | `erDiagram` | 实体、属性、基数关系是重点 |

以下情况**先检查，不要直接套图类型**：机制示意、阶段演进、解剖/空间布局、带比例或位置含义的示意图。

- 如果 Mermaid 能保留关系、方向和空间含义，再用对应类型。
- 如果不能保留，**用原图 + 文字要点**，不要用 flowchart 假装它还是原图。
- 拿不准时，先写出“这张图必须保留的三条关系”，再检查候选类型能否全部表达；缺一条就说明它在做语义替代。

## xychart：Pele 已验证的写法与限制

以下写法已在 npm `pele@1.13.0` 中实际渲染通过（jsdom 环境，SVG 结构有效）；**宿主内仍需用目标 Obsidian 版本的 `window.pele.supports/parse/render` 实测**，不要把标准 Mermaid 的行为直接套过来。

```mermaid
xychart
    title "月度产出"
    x-axis [Jan, Feb, Mar, Apr]
    y-axis "Output" 0 --> 100
    bar [12, 45, 78, 90]
    line [10, 40, 70, 84]
```

已验证变体：

- 轴标签加引号：`x-axis ["一月", "二月", "三月"]`。
- `y-axis` 不带范围：`y-axis "V"`。
- 横向：首行写 `xychart horizontal`。
- 只画柱：省略 `line` 行。

**未验证 / 不要写成已支持**：单独的 line-only 图、多系列、负值、时间轴、非数值分类轴、复杂 `axis` 配置。这些需要先在目标宿主里跑通 `supports → parse → render`，再把结论补进本节；不要凭标准 Mermaid 文档补写。

## 每类最小可渲染样例

```mermaid
flowchart TB
    A["开始"] --> B{"判断"}
    B -->|是| C["处理"]
    B -->|否| D["结束"]
```

```mermaid
pie showData
    title 时间分配
    "工作" : 40
    "休息" : 25
```

```mermaid
gantt
    title 项目排期
    dateFormat YYYY-MM-DD
    section 设计
    需求分析 :a1, 2025-01-06, 5d
    原型设计 :a2, after a1, 4d
```

```mermaid
timeline
    title 版本复盘
    2024 : 立项
    2025 : 上线 : 复盘
```

```mermaid
sankey
    Budget,Staff,40
    Budget,Equipment,25
    Staff,R&D,30
```

```mermaid
treemap-beta
"预算"
    "运营": 35
        "人力": 30
        "工具": 5
    "研发": 65
        "服务器": 40
```

```mermaid
mindmap
  root((知识体系))
    理论
      基础
    实践
      案例
```

```mermaid
C4Context
    title 系统上下文
    Person(user, "用户")
    System(sys, "业务系统")
    Rel(user, sys, "使用")
```

```mermaid
stateDiagram-v2
    [*] --> 草稿
    草稿 --> 审核中 : 提交
    审核中 --> 已发布 : 通过
    已发布 --> [*]
```

```mermaid
sequenceDiagram
    participant U as 用户
    participant S as 服务
    U->>S: 请求
    S-->>U: 响应
```

```mermaid
erDiagram
    NOTE ||--o{ TAG : 标注
    NOTE {
        string title
        date created
    }
```

## 甘特：Pele 已验证的写法与限制

**已验证可渲染**（npm `pele@1.13.0`，jsdom；宿主内仍需用目标 Obsidian 的 `parse/render` 复测）：

- 时间制：`dateFormat HH:mm` + `axisFormat %H:%M`，任务行写 `滴一轮 : 11:00, 30m`。
- 任务行可带前缀标签：`done` / `active` / `crit` / `milestone` / `vert`。
- 依赖：`after a1`；分区：`section 滴眼药`。
- 头部指令：`axisFormat`、`excludes`、`includes`、`tickInterval`、`weekday`、`todayMarker`、`inclusiveEndDates`、`topAxis`。
- 代码块开头可以写 `---` frontmatter / `config`（含 `themeCSS`、`gantt` 设置）；Pele 能渲染，pele-editor 0.12.7 起会原样保留并允许表单编辑任务行。

**语义与外观限制**：

- `milestone` 会在任务开始时间画一个**菱形**，这是官方语义，不是渲染错误；不想要菱形就去掉该标签。
- `section` 只决定背景条（`.pele-section-0/1`）和分区文字，**不决定任务条颜色**。Pele 1.13 的所有任务条统一用 `var(--_c)`；`crit` 用固定强调色，`done` 用 `var(--_a)`，`active` 半透明。官方 CSS 只单列了 `--pele-critical`（crit）和通用 `--pele-accent`，没有按 section 分组的变量。
- 任务 `<g class="pele-task ...">` 带 `data-id`（显式 id），但**没有** `data-section`，也不是 HTML `id` 属性（宿主 DOM 实测 `id=null`）；样例里的 `#item36 { ... }` 这类选择器不命中，只能按 `[data-id="item36"]` 或统一变量处理。
- 甘特不支持 `classDef` / `style` / `linkStyle` 这类源码级样式入口。要按分区上色只能在渲染后改 SVG，这会让编辑器与笔记里的颜色不一致，不建议当成 Mermaid 源码能力。
- 跨天、时区、夏令时不在 Pele 的 gantt 语义里自动推断；一天内的排程用 `HH:mm` 最稳。

## 与 Obsidian 的交互约定

- 写进笔记时用围栏 ```` ```mermaid ````，块内不要留前导空行；插入后确认前后围栏数量平衡。
- 想做成"可点击跳转"的节点，用第 9 条的内链写法，而不是 `click`。
- 在 `pele-editor` 里打开 flowchart 时，如果顶部出现“部分支持”，说明有解析器没认出的源码行；复杂语法优先直接用源码面板，不要假设结构编辑后语义一定不变。
- 需要 PDF/PNG 时优先用插件导出（Pele 快照），不要依赖第三方 Mermaid 渲染器——它们不认 Pele 的 CSS 变量。

## 模板与更多样例

完整 32 类可渲染模板见插件源码 `src/gallery2.ts`（每条都经过 `pele.render` 验证）。本技能只保证"最小可跑"，复杂样式（classDef、style、linkStyle）在 Pele 下同样可用，但改样式后要再跑一次验证闭环。
