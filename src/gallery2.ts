/**
 * 模板画廊 2.0 —— 按“常见工作方式 / 思维模型 / 实际任务”分四组。
 *
 * 每条模板都带：
 *  - name：说明性短句（报名、审核、发布的分支）
 *  - desc：一句话用途
 *  - tag：用途标签（决策分支 / 发散联想 / 消息时序 …）
 *  - source：Pele 原生 Mermaid 语法，插入后即可渲染
 *
 * 语法来源：Pele 官方 examples 与 tests/corpus，均按 Pele 实际支持的写法裁剪。
 */

export type GalleryCat = "work" | "review" | "eng" | "strategy";

export interface GalleryItem {
	id: string;
	cat: GalleryCat;
	type: string;
	name: string;
	desc: string;
	tag: string;
	source: string;
}

export const GALLERY_CATS: Array<{ id: GalleryCat; title: string; hint: string }> = [
	{ id: "work", title: "高频工作方式", hint: "每天都会用到的 6 类" },
	{ id: "review", title: "决策和复盘", hint: "取舍、归因、复盘时用" },
	{ id: "eng", title: "工程、产品、数据", hint: "协作与建模时用" },
	{ id: "strategy", title: "策略与专门图", hint: "判断与专门领域" },
];

const FLOW = `flowchart TB
    apply["报名"] --> review{"审核"}
    review -->|通过| publish["发布"]
    review -->|驳回| apply
    publish --> archive["归档"]`;

const MINDMAP = `mindmap
  root((一本书))
    核心论点
      论据一
      论据二
    方法
      步骤一
      步骤二
    待验证`;

const SEQUENCE = `sequenceDiagram
    participant C as 客户端
    participant S as 服务端
    participant D as 数据库
    C->>S: 请求
    S->>D: 查询
    D-->>S: 结果
    S-->>C: 响应`;

const STATE = `stateDiagram-v2
    [*] --> 草稿
    草稿 --> 审核
    审核 --> 草稿: 退回
    审核 --> 上线
    上线 --> 归档
    归档 --> [*]`;

const GANTT = `gantt
    title 发布排期
    dateFormat YYYY-MM-DD
    section 设计
    需求分析 :a1, 2025-01-06, 5d
    原型设计 :a2, after a1, 4d
    section 开发
    编码实现 :b1, after a2, 10d
    测试回归 :b2, after b1, 5d`;

const KANBAN = `kanban
    todo[待写]
      选题池
      大纲
    doing[写作中]
      初稿
    done[已发布]
      归档`;

const TIMELINE = `timeline
    title 产品复盘
    section 2024
        Q1 : 立项
        Q2 : 内测
    section 2025
        Q3 : 公测
        Q4 : 复盘`;

const PIE = `pie title 工时构成
    "开发" : 45
    "会议" : 20
    "文档" : 15
    "测试" : 20`;

const QUADRANT = `quadrantChart
    title 需求价值 vs 成本
    x-axis 低成本 --> 高成本
    y-axis 低价值 --> 高价值
    quadrant-1 优先做
    quadrant-2 谨慎做
    quadrant-3 不做
    quadrant-4 可外包
    需求A: [0.2, 0.8]
    需求B: [0.8, 0.6]
    需求C: [0.3, 0.3]`;

const VENN = `venn-beta
    title 团队能力重叠
    set A["Engineering"]
    set B["Design"]
    union A,B["Shared"]`;

const RADAR = `radar-beta
    title 候选人评估
    axis tech["Tech"], comm["Comm"], prod["Product"]
    curve a["Candidate A"]{4, 3, 5}
    curve b["Candidate B"]{3, 4, 3}
    max 5`;

const TREEMAP = `treemap-beta
"预算"
    "运营": 35
        "人力": 30
        "工具": 5
    "研发": 65
        "服务器": 40
        "授权": 25`;

const SANKEY = `sankey
    Budget,Staff,40
    Budget,Equipment,25
    Staff,R&D,30
    Staff,Ops,10
    Equipment,R&D,25`;

const JOURNEY = `journey
    title 从看到到复购
    section 发现
      看到笔记: 5: 用户
      点开链接: 4: 用户
    section 转化
      下单: 3: 用户
      复购: 4: 用户`;

const ISHIKAWA = `ishikawa-beta
    上线失败
    流程
        缺少灰度
        回滚太慢
    技术
        配置错误
        依赖冲突`;

const XY = `xychart
    title "月度产出"
    x-axis [Jan, Feb, Mar, Apr]
    y-axis "Output" 0 --> 100
    bar [12, 45, 78, 90]
    line [10, 40, 70, 84]`;

const BLOCK = `block-beta
    columns 3
    client["客户端"] api["接口"] db["数据库"]
    client --> api
    api --> db`;

const C4 = `C4Context
    title 笔记系统上下文
    Person(user, "用户")
    System(sys, "笔记系统")
    Rel(user, sys, "使用")`;

const CLASS = `classDiagram
    class Note {
        +String title
        +save()
    }
    class Attachment
    Note --> Attachment : has`;

const ER = `erDiagram
    NOTE ||--o{ ATTACHMENT : has
    NOTE {
        string title
        string path
    }`;

const REQUIREMENT = `requirementDiagram
    requirement r1 {
        id: 1
        text: export
        risk: high
        verifymethod: test
    }
    element editor {
        type: component
    }
    editor - satisfies -> r1`;

const GIT = `gitGraph
    commit id: "init"
    branch feature
    commit id: "feat"
    checkout main
    merge feature`;

const SWIMLANE = `swimlane-beta LR
    subgraph Customer
        request["提交申请"]
    end
    subgraph Support
        triage["分诊"]
        reply["回复"]
    end
    request --> triage
    triage --> reply`;

const USECASE = `usecase-beta
    direction LR
    actor User
    Export("Export")
    Share("Share")
    User --> Export
    User --> Share`;

const ARCHITECTURE = `architecture-beta
    service api(server)["API"]
    service db(database)["DB"]
    api:R --> L:db`;

const EVENTMODELING = `eventmodeling

    timeframe 01 ui CartUI
    timeframe 02 command AddItem [[AddItem]]
    timeframe 03 event ItemAdded [[ItemAdded]]`;

const AGENTFLOW = `agentflow-beta TB
    flow intake["入口"]
        receive["接收"]@{ shape: input }
    end
    flow answer["回答"]
        reply["回复"]@{ shape: task }
    end
    receive --> reply`;

const CYNEFIN = `cynefin-beta
    title 情境判断
    complex
        "探索"
    complicated
        "分析"
    clear
        "照做"
    chaotic
        "止损"`;

const WARDLEY = `wardley-beta
    title 自研 vs 采购
    anchor "用户需求" [0.95, 0.63]
    component "自研模块" [0.60, 0.50]
    component "采购组件" [0.30, 0.80]
    "用户需求" --> "自研模块"
    "用户需求" --> "采购组件"`;

const TREE = `treeView-beta
src/
├── main.ts
├── model.ts
└── styles.css`;

const PACKET = `packet
0-15: "源端口"
16-31: "目的端口"
32-63: "序号"`;

const RAILROAD = `railroad-ebnf-beta
title "表达式语法"
expression = term ( ( "+" | "-" ) term )* ;
term = factor ;
factor = number ;`;

export const GALLERY2: GalleryItem[] = [
	{ id: "flow-branch", cat: "work", type: "flowchart", name: "报名、审核、发布的分支", desc: "带驳回回流的审批流，最适合画“谁在哪一步卡住”。", tag: "决策分支", source: FLOW },
	{ id: "mind-book", cat: "work", type: "mindmap", name: "拆书、梳理复杂任务", desc: "把一本书或一个任务摊成树，先看结构再看细节。", tag: "发散联想", source: MINDMAP },
	{ id: "seq-api", cat: "work", type: "sequenceDiagram", name: "API 调用、故障响应", desc: "按时序排消息，排查“谁先谁后”的问题。", tag: "消息时序", source: SEQUENCE },
	{ id: "state-doc", cat: "work", type: "stateDiagram-v2", name: "草稿、审核、上线、归档", desc: "文档或需求的生命周期，一眼看出退回路径。", tag: "状态机", source: STATE },
	{ id: "gantt-release", cat: "work", type: "gantt", name: "发布排期、间隔复习", desc: "有依赖关系的任务排期，自动算起始日。", tag: "任务依赖", source: GANTT },
	{ id: "kanban-content", cat: "work", type: "kanban", name: "内容排期、交付流向", desc: "列即状态，卡片即任务，适合看板式推进。", tag: "任务执行", source: KANBAN },

	{ id: "timeline-review", cat: "review", type: "timeline", name: "产品复盘、成长轨迹", desc: "把关键节点按时间铺开，复盘时对齐上下文。", tag: "里程碑", source: TIMELINE },
	{ id: "pie-hours", cat: "review", type: "pie", name: "工时构成、故障占比", desc: "看比例关系，不适合看趋势。", tag: "相对权重", source: PIE },
	{ id: "quadrant-need", cat: "review", type: "quadrantChart", name: "需求价值 vs 成本", desc: "二维取舍，把“做不做”变成位置问题。", tag: "二维取舍", source: QUADRANT },
	{ id: "venn-team", cat: "review", type: "venn-beta", name: "团队能力重叠", desc: "看交集与空白，判断谁该补位。", tag: "交集", source: VENN },
	{ id: "radar-candidate", cat: "review", type: "radar-beta", name: "能力差距、候选人评估", desc: "多维打分，形状比数字更直观。", tag: "多维画像", source: RADAR },
	{ id: "treemap-budget", cat: "review", type: "treemap-beta", name: "时间分配、预算占比", desc: "面积即占比，适合层级化的构成。", tag: "面积占比", source: TREEMAP },
	{ id: "sankey-flow", cat: "review", type: "sankey", name: "预算、能耗、流量去向", desc: "看流向与流失，节点名用英文（Pele 限制）。", tag: "流向分配", source: SANKEY },
	{ id: "journey-buy", cat: "review", type: "journey", name: "从看到到复购", desc: "用户旅程的情绪曲线，找体验低谷。", tag: "用户旅程", source: JOURNEY },
	{ id: "ishikawa-root", cat: "review", type: "ishikawa-beta", name: "上线失败、质量根因", desc: "鱼骨图归因，先列大类再往下钻。", tag: "根因分析", source: ISHIKAWA },
	{ id: "xy-output", cat: "review", type: "xychart", name: "指标走势、产出量", desc: "柱线组合，看总量也看趋势。", tag: "趋势对比", source: XY },

	{ id: "block-layers", cat: "eng", type: "block-beta", name: "系统分层、模块关系", desc: "块状布局，适合画分层与边界。", tag: "分层拆解", source: BLOCK },
	{ id: "c4-context", cat: "eng", type: "C4Context", name: "架构评审、API 文档", desc: "系统上下文，先讲清“谁和谁说话”。", tag: "抽象层级", source: C4 },
	{ id: "class-domain", cat: "eng", type: "classDiagram", name: "领域模型、对象关系", desc: "类与关系，适合先建模再写代码。", tag: "对象建模", source: CLASS },
	{ id: "er-schema", cat: "eng", type: "erDiagram", name: "数据表、字段关系", desc: "实体关系，建表前先画一遍。", tag: "实体关系", source: ER },
	{ id: "req-trace", cat: "eng", type: "requirementDiagram", name: "需求追踪、合规审计", desc: "需求与实现的满足关系，可追溯。", tag: "可追溯性", source: REQUIREMENT },
	{ id: "git-branch", cat: "eng", type: "gitGraph", name: "发布流、热修复分支", desc: "分支与合并的可视化，讲清发布策略。", tag: "分支管理", source: GIT },
	{ id: "swimlane-approve", cat: "eng", type: "swimlane-beta", name: "跨部门审批、交接", desc: "按角色分道，找交接处的等待。", tag: "职责边界", source: SWIMLANE },
	{ id: "usecase-scope", cat: "eng", type: "usecase-beta", name: "功能范围、权限边界", desc: "参与者与用例，界定系统边界。", tag: "用户目标", source: USECASE },
	{ id: "arch-topology", cat: "eng", type: "architecture-beta", name: "云拓扑、消息队列", desc: "服务与依赖，适合画部署拓扑。", tag: "依赖拓扑", source: ARCHITECTURE },
	{ id: "event-model", cat: "eng", type: "eventmodeling", name: "事件驱动、业务埋点", desc: "命令与事件的时序，定位业务真相。", tag: "事件流", source: EVENTMODELING },
	{ id: "agent-flow", cat: "eng", type: "agentflow-beta", name: "AI 助手、工具调用", desc: "智能体编排，看每一步交给谁。", tag: "智能体编排", source: AGENTFLOW },

	{ id: "cynefin-judge", cat: "strategy", type: "cynefin-beta", name: "危机应对、复杂项目", desc: "先判断问题属于哪类情境，再选打法。", tag: "情境判断", source: CYNEFIN },
	{ id: "wardley-build", cat: "strategy", type: "wardley-beta", name: "自研、采购与战略", desc: "价值与演化，决定自建还是买。", tag: "战略演化", source: WARDLEY },
	{ id: "tree-kb", cat: "strategy", type: "treeView-beta", name: "知识库目录", desc: "目录树，适合贴项目结构。", tag: "树状分解", source: TREE },
	{ id: "packet-tcp", cat: "strategy", type: "packet", name: "协议字段、二进制格式", desc: "按位看字段，写解析器前用。", tag: "字段布局", source: PACKET },
	{ id: "railroad-grammar", cat: "strategy", type: "railroad-ebnf-beta", name: "语法规则、查询解析", desc: "文法可视化，讲清表达式结构。", tag: "文法结构", source: RAILROAD },
];
