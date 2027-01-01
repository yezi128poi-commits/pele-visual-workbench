/**
 * 模板画廊 2.0 —— 两级结构：一级按“常见工作方式 / 决策和复盘 / 工程产品数据 / 策略与专门图”选语法，
 * 二级为该语法下的精选经典通用模板（源自 Pele 官方 examples 精简去重）。
 *
 * 每条模板均提供中文与英文两套源码（按插件当前语言切换），并经 Pele 渲染与编辑能力校验。
 */

import { getLang, t, type Lang } from "./i18n";

export type GalleryCat = "work" | "review" | "eng" | "strategy";

export interface TemplateVariant {
	id: string;
	name: string;
	desc: string;
	tag: string;
	source: string;
	sourceEn: string;
}

export interface GalleryItem {
	id: string;
	cat: GalleryCat;
	type: string;
	name: string;
	desc: string;
	tag: string;
	source: string;
	sourceEn: string;
	variants: TemplateVariant[];
}

export const GALLERY_CATS: Array<{ id: GalleryCat; title: string; hint: string }> = [
	{ id: "work", get title() { return t("高频工作方式"); }, get hint() { return t("每天都会用到的 6 类"); } },
	{ id: "review", get title() { return t("决策和复盘"); }, get hint() { return t("取舍、归因、复盘时用"); } },
	{ id: "eng", get title() { return t("工程、产品、数据"); }, get hint() { return t("协作与建模时用"); } },
	{ id: "strategy", get title() { return t("策略与专门图"); }, get hint() { return t("判断与专门领域"); } },
];

export function resolveTemplateSource(item: { source: string; sourceEn: string }, lang: Lang = getLang()): string {
	return lang === "en" ? item.sourceEn : item.source;
}

const FLOW = `flowchart TB
    apply["报名"] --> review{"审核"}
    review -->|通过| publish["发布"]
    review -->|驳回| apply
    publish --> archive["归档"]`;

const FLOW_EN = `flowchart TB
    apply["Apply"] --> review{"Review"}
    review -->|Approved| publish["Publish"]
    review -->|Rejected| apply
    publish --> archive["Archive"]`;

const FLOW_PIPELINE = `flowchart LR
    subgraph 收集
        in["需求收集"] --> triage["初步筛选"]
    end
    subgraph 交付
        triage --> build["开发实现"] --> verify["验收上线"]
    end`;

const FLOW_PIPELINE_EN = `flowchart LR
    subgraph Intake
        in["Collect"] --> triage["Triage"]
    end
    subgraph Delivery
        triage --> build["Build"] --> verify["Release"]
    end`;

const FLOW_DECISION = `flowchart TD
    start(["开始排查"]) --> cache{"命中缓存?"}
    cache -->|是| fast["直接返回"]
    cache -->|否| db[("查询数据库")]
    db -.->|超时告警| fallback["降级兜底"]`;

const FLOW_DECISION_EN = `flowchart TD
    start(["Start"]) --> cache{"Cache hit?"}
    cache -->|Yes| fast["Return fast"]
    cache -->|No| db[("Query DB")]
    db -.->|Timeout| fallback["Fallback"]`;

const MINDMAP = `mindmap
  root((一本书))
    核心论点
      论据一
      论据二
    方法
      步骤一
      步骤二
    待验证`;

const MINDMAP_EN = `mindmap
  root((A Book))
    Core Thesis
      Point one
      Point two
    Method
      Step one
      Step two
    Open Questions`;

const MINDMAP_SHAPES = `mindmap
  root((知识整理))
    概念[方框节点]
    案例(圆角节点)
    灵感)云朵节点(
    结论{{六边形节点}}`;

const MINDMAP_SHAPES_EN = `mindmap
  root((Knowledge))
    Concept[Square]
    Example(Rounded)
    Idea)Cloud(
    Summary{{Hexagon}}`;

const MINDMAP_SIMPLE = `mindmap
  项目复盘
    做得好的
      交付准时
      沟通顺畅
    待改进
      自动化测试不足`;

const MINDMAP_SIMPLE_EN = `mindmap
  Retrospective
    Went Well
      On-time delivery
      Clear sync
    To Improve
      More automated tests`;

const SEQUENCE = `sequenceDiagram
    participant C as 客户端
    participant S as 服务端
    participant D as 数据库
    C->>S: 请求
    S->>D: 查询
    D-->>S: 结果
    S-->>C: 响应`;

const SEQUENCE_EN = `sequenceDiagram
    participant C as Client
    participant S as Server
    participant D as Database
    C->>S: Request
    S->>D: Query
    D-->>S: Result
    S-->>C: Response`;

const SEQUENCE_ORDER = `sequenceDiagram
    autonumber
    actor Customer as 用户
    participant Web as 前端
    participant API as 接口网关
    participant Bank as 支付通道
    Customer->>Web: 提交订单
    Web->>API: POST /orders
    activate API
    API->>Bank: 发起扣款
    Bank-->>API: 扣款成功
    API-->>Web: 201 Created
    deactivate API
    Web-->>Customer: 订单已确认
    Note over Customer,Bank: 单笔订单对应一次交易`;

const SEQUENCE_ORDER_EN = `sequenceDiagram
    autonumber
    actor Customer
    participant Web as Web app
    participant API as API gateway
    participant Bank
    Customer->>Web: Place order
    Web->>API: POST /orders
    activate API
    API->>Bank: Authorize payment
    Bank-->>API: Approved
    API-->>Web: 201 Created
    deactivate API
    Web-->>Customer: Order confirmed
    Note over Customer,Bank: One order, one transaction`;

const STATE = `stateDiagram-v2
    [*] --> 草稿
    草稿 --> 审核
    审核 --> 草稿: 退回
    审核 --> 上线
    上线 --> 归档
    归档 --> [*]`;

const STATE_EN = `stateDiagram-v2
    [*] --> Draft
    Draft --> Review
    Review --> Draft: Reject
    Review --> Live
    Live --> Archived
    Archived --> [*]`;

const STATE_COMPOSITE = `stateDiagram-v2
    [*] --> 编辑中
    state 编辑中 {
        [*] --> 输入
        输入 --> 暂存: 停顿
        暂存 --> 输入: 继续键入
    }
    编辑中 --> 已保存: 保存
    已保存 --> 编辑中: 修改
    已保存 --> [*]`;

const STATE_COMPOSITE_EN = `stateDiagram-v2
    [*] --> Active
    state Active {
        [*] --> Typing
        Typing --> Waiting: pause
        Waiting --> Typing: key
    }
    Active --> Saved: save
    Saved --> Active: edit
    Saved --> [*]`;

const GANTT = `gantt
    title 发布排期
    dateFormat YYYY-MM-DD
    section 设计
    需求分析 :a1, 2025-01-06, 5d
    原型设计 :a2, after a1, 4d
    section 开发
    编码实现 :b1, after a2, 10d
    测试回归 :b2, after b1, 5d`;

const GANTT_EN = `gantt
    title Release Schedule
    dateFormat YYYY-MM-DD
    section Design
    Analysis :a1, 2025-01-06, 5d
    Prototype :a2, after a1, 4d
    section Engineering
    Implementation :b1, after a2, 10d
    Regression QA :b2, after b1, 5d`;

const GANTT_CRIT = `gantt
    title 里程碑与关键路径
    dateFormat YYYY-MM-DD
    excludes weekends
    section 核心链路
    方案冻结 :done, d1, 2025-02-03, 3d
    核心开发 :crit, active, d2, after d1, 5d
    上线里程碑 :milestone, m1, after d2, 0d`;

const GANTT_CRIT_EN = `gantt
    title Critical Path & Milestones
    dateFormat YYYY-MM-DD
    excludes weekends
    section Core Track
    Spec Freeze :done, d1, 2025-02-03, 3d
    Core Build :crit, active, d2, after d1, 5d
    Launch :milestone, m1, after d2, 0d`;

const GANTT_HOURLY = `gantt
    dateFormat HH:mm
    axisFormat %H:%M
    开始演练 :milestone, m1, 09:00, 2m
    故障注入 :a1, 09:05, 15m
    恢复验证 :a2, after a1, 10m
    演练结束 :milestone, m2, after a2, 2m`;

const GANTT_HOURLY_EN = `gantt
    dateFormat HH:mm
    axisFormat %H:%M
    Initial milestone :milestone, m1, 17:49, 2m
    Task A :a1, 17:51, 10m
    Task B :a2, after a1, 5m
    Final milestone :milestone, m2, after a2, 2m`;

const KANBAN = `kanban
    todo[待写]
      选题池
      大纲
    doing[写作中]
      初稿
    done[已发布]
      归档`;

const KANBAN_EN = `kanban
    todo[Todo]
      Backlog
      Outline
    doing[In Progress]
      First Draft
    done[Done]
      Archived`;

const KANBAN_META = `kanban
    todo[待办]
      t1[补充接口文档]@{ ticket: DOC-102, assigned: 'alice', priority: 'High' }
    doing[进行中]
      t2[修复导出样式]@{ ticket: BUG-208, assigned: 'bob', priority: 'Very High' }
    done[已完成]
      t3[发布 1.0 版本]@{ ticket: REL-100, assigned: 'team', priority: 'Low' }`;

const KANBAN_META_EN = `kanban
    todo[Todo]
      t1[Update API docs]@{ ticket: DOC-102, assigned: 'alice', priority: 'High' }
    doing[In Progress]
      t2[Fix export layout]@{ ticket: BUG-208, assigned: 'bob', priority: 'Very High' }
    done[Done]
      t3[Ship v1.0]@{ ticket: REL-100, assigned: 'team', priority: 'Low' }`;

const TIMELINE = `timeline
    title 产品复盘
    section 2024
        Q1 : 立项
        Q2 : 内测
    section 2025
        Q3 : 公测
        Q4 : 复盘`;

const TIMELINE_EN = `timeline
    title Product Review
    section 2024
        Q1 : Kickoff
        Q2 : Closed Beta
    section 2025
        Q3 : Public Beta
        Q4 : Retrospective`;

const TIMELINE_MULTI = `timeline
    title 平台演进史
    2022 : 需求调研 : 原型验证
    2023 : 正式上线
         : 开放插件市场
    2024 : 移动端适配`;

const TIMELINE_MULTI_EN = `timeline
    title Platform History
    2022 : Discovery : Prototype
    2023 : Public Launch
         : Plugin Store
    2024 : Mobile Support`;

const TIMELINE_TD = `timeline TD
    title 季度发布节奏
    section Q1
      1月 : 架构升级
      2月 : 性能优化
    section Q2
      4月 : 模板中心
      5月 : 导出增强`;

const TIMELINE_TD_EN = `timeline TD
    title Quarterly Releases
    section Q1
      Jan : Core Upgrade
      Feb : Speedups
    section Q2
      Apr : Template Hub
      May : Export Polish`;

const PIE = `pie title 工时构成
    "开发" : 45
    "会议" : 20
    "文档" : 15
    "测试" : 20`;

const PIE_EN = `pie title Time Allocation
    "Engineering" : 45
    "Meetings" : 20
    "Docs" : 15
    "Testing" : 20`;

const PIE_SHOWDATA = `pie showData
    title 线上缺陷来源
    "边界条件" : 42
    "配置变更" : 28
    "第三方超时" : 18
    "其他" : 12`;

const PIE_SHOWDATA_EN = `pie showData
    title Incident Breakdown
    "Edge cases" : 42
    "Config drift" : 28
    "Upstream timeout" : 18
    "Other" : 12`;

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

const QUADRANT_EN = `quadrantChart
    title Value vs Cost
    x-axis Low Cost --> High Cost
    y-axis Low Value --> High Value
    quadrant-1 Quick Wins
    quadrant-2 Major Projects
    quadrant-3 Drop
    quadrant-4 Delegate
    Item A: [0.2, 0.8]
    Item B: [0.8, 0.6]
    Item C: [0.3, 0.3]`;

const QUADRANT_EISENHOWER = `quadrantChart
    title 重要与紧急矩阵
    x-axis 紧急 --> 不紧急
    y-axis 不重要 --> 重要
    quadrant-1 计划安排
    quadrant-2 立即执行
    quadrant-3 授权委派
    quadrant-4 减少或删除
    系统重构: [0.75, 0.85]
    线上告警: [0.15, 0.90]
    常规例会: [0.25, 0.30]`;

const QUADRANT_EISENHOWER_EN = `quadrantChart
    title Eisenhower Matrix
    x-axis Urgent --> Not Urgent
    y-axis Not Important --> Important
    quadrant-1 Schedule
    quadrant-2 Do First
    quadrant-3 Delegate
    quadrant-4 Eliminate
    Refactor: [0.75, 0.85]
    Outage: [0.15, 0.90]
    Routine Sync: [0.25, 0.30]`;

const VENN = `venn-beta
    title 团队能力重叠
    set A["Engineering"]
    set B["Design"]
    union A,B["Shared"]`;

const VENN_EN = `venn-beta
    title Team Skill Overlap
    set A["Engineering"]
    set B["Design"]
    union A,B["Shared"]`;

const RADAR = `radar-beta
    title 候选人评估
    axis tech["Tech"], comm["Comm"], prod["Product"]
    curve a["Candidate A"]{4, 3, 5}
    curve b["Candidate B"]{3, 4, 3}
    max 5`;

const RADAR_EN = `radar-beta
    title Candidate Evaluation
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

const TREEMAP_EN = `treemap-beta
"Budget"
    "Operations": 35
        "Staff": 30
        "Tools": 5
    "R&D": 65
        "Servers": 40
        "Licenses": 25`;

const SANKEY = `sankey
    预算,人力,40
    预算,设备,25
    人力,研发,30
    人力,运营,10
    设备,研发,25`;

const SANKEY_EN = `sankey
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

const JOURNEY_EN = `journey
    title Discovery to Repeat
    section Discovery
      See note: 5: User
      Open link: 4: User
    section Conversion
      Checkout: 3: User
      Repeat: 4: User`;

const JOURNEY_WORK = `journey
    title 工作日体验
    section 上班
      泡茶: 5: 我
      处理邮件: 3: 我
      开会对齐: 2: 我, 同事
    section 下班
      散步回家: 5: 我`;

const JOURNEY_WORK_EN = `journey
    title My Working Day
    section Go to work
      Make tea: 5: Me
      Check email: 3: Me
      Sync meeting: 2: Me, Team
    section Go home
      Walk home: 5: Me`;

const ISHIKAWA = `ishikawa-beta
    上线失败
    流程
        缺少灰度
        回滚太慢
    技术
        配置错误
        依赖冲突`;

const ISHIKAWA_EN = `ishikawa-beta
    Release Failure
    Process
        No canary
        Slow rollback
    Tech
        Config error
        Dependency clash`;

const XY = `xychart
    title "月度产出"
    x-axis [Jan, Feb, Mar, Apr]
    y-axis "Output" 0 --> 100
    bar [12, 45, 78, 90]
    line [10, 40, 70, 84]`;

const XY_EN = `xychart
    title "Monthly Output"
    x-axis [Jan, Feb, Mar, Apr]
    y-axis "Output" 0 --> 100
    bar [12, 45, 78, 90]
    line [10, 40, 70, 84]`;

const XY_LINES = `xychart
    title "响应耗时趋势"
    x-axis [W1, W2, W3, W4, W5]
    y-axis "ms" 0 --> 200
    line [48, 42, 56, 72, 59]
    line [112, 85, 103, 165, 109]`;

const XY_LINES_EN = `xychart
    title "Latency Trend"
    x-axis [W1, W2, W3, W4, W5]
    y-axis "ms" 0 --> 200
    line [48, 42, 56, 72, 59]
    line [112, 85, 103, 165, 109]`;

const BLOCK = `block-beta
    columns 3
    client["客户端"] api["接口"] db["数据库"]
    client --> api
    api --> db`;

const BLOCK_EN = `block-beta
    columns 3
    client["Client"] api["API"] db["Database"]
    client --> api
    api --> db`;

const C4 = `C4Context
    title 笔记系统上下文
    Person(user, "用户")
    System(sys, "笔记系统")
    Rel(user, sys, "使用")`;

const C4_EN = `C4Context
    title Note System Context
    Person(user, "User")
    System(sys, "Note System")
    Rel(user, sys, "Uses")`;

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

const SWIMLANE_EN = `swimlane-beta LR
    subgraph Customer
        request["Submit"]
    end
    subgraph Support
        triage["Triage"]
        reply["Reply"]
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

const AGENTFLOW_EN = `agentflow-beta TB
    flow intake["Intake"]
        receive["Receive"]@{ shape: input }
    end
    flow answer["Answer"]
        reply["Reply"]@{ shape: task }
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

const CYNEFIN_EN = `cynefin-beta
    title Cynefin Sensemaking
    complex
        "Probe"
    complicated
        "Analyze"
    clear
        "Execute"
    chaotic
        "Act"`;

const WARDLEY = `wardley-beta
    title 自研 vs 采购
    anchor "用户需求" [0.95, 0.63]
    component "自研模块" [0.60, 0.50]
    component "采购组件" [0.30, 0.80]
    "用户需求" --> "自研模块"
    "用户需求" --> "采购组件"`;

const WARDLEY_EN = `wardley-beta
    title Build vs Buy
    anchor "User Need" [0.95, 0.63]
    component "Custom Core" [0.60, 0.50]
    component "Commodity" [0.30, 0.80]
    "User Need" --> "Custom Core"
    "User Need" --> "Commodity"`;

const WARDLEY_EVOLVE = `wardley-beta
    title 茶馆价值链
    anchor "顾客需求" [0.95, 0.63]
    component "一杯茶" [0.79, 0.61]
    component "热水" [0.52, 0.80]
    component "水壶" [0.43, 0.35]
    "顾客需求" -> "一杯茶"
    "一杯茶" -> "热水"
    "热水" -> "水壶"
    evolve "水壶" 0.68
    note "标准化供电加速水壶演化" [0.28, 0.48]`;

const WARDLEY_EVOLVE_EN = `wardley-beta
    title Tea Shop Value Chain
    anchor Business [0.95, 0.63]
    component Cup of Tea [0.79, 0.61]
    component Hot Water [0.52, 0.80]
    component Kettle [0.43, 0.35]
    Business -> Cup of Tea
    Cup of Tea -> Hot Water
    Hot Water -> Kettle
    evolve Kettle 0.62
    note "Standardizing power accelerates evolution" [0.28, 0.48]`;

const TREE = `treeView-beta
src/
├── main.ts
├── model.ts
└── styles.css`;

const PACKET = `packet
0-15: "源端口"
16-31: "目的端口"
32-63: "序号"`;

const PACKET_EN = `packet
0-15: "Source Port"
16-31: "Destination Port"
32-63: "Sequence Number"`;

const RAILROAD = `railroad-ebnf-beta
title "表达式语法"
expression = term ( ( "+" | "-" ) term )* ;
term = factor ;
factor = number ;`;

const RAILROAD_EN = `railroad-ebnf-beta
title "Expression Grammar"
expression = term ( ( "+" | "-" ) term )* ;
term = factor ;
factor = number ;`;

function item(
	id: string,
	cat: GalleryCat,
	type: string,
	name: () => string,
	desc: () => string,
	tag: () => string,
	source: string,
	sourceEn: string,
	variants?: TemplateVariant[],
): GalleryItem {
	const primary: TemplateVariant = {
		id: `${id}-basic`,
		get name() { return name(); },
		get desc() { return desc(); },
		get tag() { return tag(); },
		source,
		sourceEn,
	};
	return {
		id,
		cat,
		type,
		get name() { return name(); },
		get desc() { return desc(); },
		get tag() { return tag(); },
		source,
		sourceEn,
		variants: variants && variants.length > 0 ? [primary, ...variants] : [primary],
	};
}

export const GALLERY2: GalleryItem[] = [
	item("flow-branch", "work", "flowchart", () => t("报名、审核、发布的分支"), () => t("带驳回回流的审批流，最适合画“谁在哪一步卡住”。"), () => t("决策分支"), FLOW, FLOW_EN, [
		{ id: "flow-pipeline", get name() { return t("分阶段流水线（子图）"); }, get desc() { return t("按收集与交付拆分子图，适合展示跨阶段流转。"); }, get tag() { return t("子图阶段"); }, source: FLOW_PIPELINE, sourceEn: FLOW_PIPELINE_EN },
		{ id: "flow-decision", get name() { return t("排查决策与降级分支"); }, get desc() { return t("包含圆角起止、数据库与虚线兜底路径。"); }, get tag() { return t("异常兜底"); }, source: FLOW_DECISION, sourceEn: FLOW_DECISION_EN },
	]),
	item("mind-book", "work", "mindmap", () => t("拆书、梳理复杂任务"), () => t("把一本书或一个任务摊成树，先看结构再看细节。"), () => t("发散联想"), MINDMAP, MINDMAP_EN, [
		{ id: "mind-shapes", get name() { return t("多形状区分节点"); }, get desc() { return t("用方框、圆角、云朵、六边形区分不同信息层级。"); }, get tag() { return t("多形状"); }, source: MINDMAP_SHAPES, sourceEn: MINDMAP_SHAPES_EN },
		{ id: "mind-simple", get name() { return t("简洁大纲树（裸标签）"); }, get desc() { return t("纯缩进层级，无需记忆括号符号，适合快速记录。"); }, get tag() { return t("极简大纲"); }, source: MINDMAP_SIMPLE, sourceEn: MINDMAP_SIMPLE_EN },
	]),
	item("seq-api", "work", "sequenceDiagram", () => t("API 调用、故障响应"), () => t("按时序排消息，排查“谁先谁后”的问题。"), () => t("消息时序"), SEQUENCE, SEQUENCE_EN, [
		{ id: "seq-order", get name() { return t("订单支付时序（自动编号）"); }, get desc() { return t("含角色、激活条与跨参与者备注，适合接口全链路。"); }, get tag() { return t("完整链路"); }, source: SEQUENCE_ORDER, sourceEn: SEQUENCE_ORDER_EN },
	]),
	item("state-doc", "work", "stateDiagram-v2", () => t("草稿、审核、上线、归档"), () => t("文档或需求的生命周期，一眼看出退回路径。"), () => t("状态机"), STATE, STATE_EN, [
		{ id: "state-composite", get name() { return t("复合嵌套状态机"); }, get desc() { return t("在父状态内部嵌套子状态流转，适合复杂交互。"); }, get tag() { return t("复合状态"); }, source: STATE_COMPOSITE, sourceEn: STATE_COMPOSITE_EN },
	]),
	item("gantt-release", "work", "gantt", () => t("发布排期、间隔复习"), () => t("有依赖关系的任务排期，自动算起始日。"), () => t("任务依赖"), GANTT, GANTT_EN, [
		{ id: "gantt-crit", get name() { return t("关键路径与里程碑"); }, get desc() { return t("标记 crit/active/done、里程碑与排除周末。"); }, get tag() { return t("关键路径"); }, source: GANTT_CRIT, sourceEn: GANTT_CRIT_EN },
		{ id: "gantt-hourly", get name() { return t("分钟/小时级演练排期"); }, get desc() { return t("使用 HH:mm 时间刻度，适合应急演练或日程安排。"); }, get tag() { return t("小时刻度"); }, source: GANTT_HOURLY, sourceEn: GANTT_HOURLY_EN },
	]),
	item("kanban-content", "work", "kanban", () => t("内容排期、交付流向"), () => t("列即状态，卡片即任务，适合看板式推进。"), () => t("任务执行"), KANBAN, KANBAN_EN, [
		{ id: "kanban-meta", get name() { return t("带工单与负责人元数据"); }, get desc() { return t("卡片附带 ticket、assigned、priority，支持面板编辑。"); }, get tag() { return t("元数据卡片"); }, source: KANBAN_META, sourceEn: KANBAN_META_EN },
	]),

	item("timeline-review", "review", "timeline", () => t("产品复盘、成长轨迹"), () => t("把关键节点按时间铺开，复盘时对齐上下文。"), () => t("里程碑"), TIMELINE, TIMELINE_EN, [
		{ id: "timeline-multi", get name() { return t("单时期多事件并行"); }, get desc() { return t("同一时间点挂接多个事件，适合版本大事记。"); }, get tag() { return t("多事件"); }, source: TIMELINE_MULTI, sourceEn: TIMELINE_MULTI_EN },
		{ id: "timeline-td", get name() { return t("纵向时间线（TD）"); }, get desc() { return t("自上而下排布，适合窄屏阅读或长文本事件。"); }, get tag() { return t("纵向布局"); }, source: TIMELINE_TD, sourceEn: TIMELINE_TD_EN },
	]),
	item("pie-hours", "review", "pie", () => t("工时构成、故障占比"), () => t("看比例关系，不适合看趋势。"), () => t("相对权重"), PIE, PIE_EN, [
		{ id: "pie-showdata", get name() { return t("带具体数值的饼图"); }, get desc() { return t("启用 showData，在扇区上直接显示原始数值。"); }, get tag() { return t("数值展示"); }, source: PIE_SHOWDATA, sourceEn: PIE_SHOWDATA_EN },
	]),
	item("quadrant-need", "review", "quadrantChart", () => t("需求价值 vs 成本"), () => t("二维取舍，把“做不做”变成位置问题。"), () => t("二维取舍"), QUADRANT, QUADRANT_EN, [
		{ id: "quadrant-eisenhower", get name() { return t("重要-紧急四象限"); }, get desc() { return t("经典 Eisenhower 时间管理矩阵，聚焦优先级。"); }, get tag() { return t("优先级"); }, source: QUADRANT_EISENHOWER, sourceEn: QUADRANT_EISENHOWER_EN },
	]),
	item("venn-team", "review", "venn-beta", () => t("团队能力重叠"), () => t("看交集与空白，判断谁该补位。"), () => t("交集"), VENN, VENN_EN),
	item("radar-candidate", "review", "radar-beta", () => t("能力差距、候选人评估"), () => t("多维打分，形状比数字更直观。"), () => t("多维画像"), RADAR, RADAR_EN),
	item("treemap-budget", "review", "treemap-beta", () => t("时间分配、预算占比"), () => t("面积即占比，适合层级化的构成。"), () => t("面积占比"), TREEMAP, TREEMAP_EN),
	item("sankey-flow", "review", "sankey", () => t("预算、能耗、流量去向"), () => t("用连线的宽度对比各项预算的分配与去向。"), () => t("流向分配"), SANKEY, SANKEY_EN),
	item("journey-buy", "review", "journey", () => t("从看到到复购"), () => t("用户旅程的情绪曲线，找体验低谷。"), () => t("用户旅程"), JOURNEY, JOURNEY_EN, [
		{ id: "journey-work", get name() { return t("工作日角色体验"); }, get desc() { return t("含多参与者协作步骤，对比不同环节满意度。"); }, get tag() { return t("多角色"); }, source: JOURNEY_WORK, sourceEn: JOURNEY_WORK_EN },
	]),
	item("ishikawa-root", "review", "ishikawa-beta", () => t("上线失败、质量根因"), () => t("鱼骨图归因，先列大类再往下钻。"), () => t("根因分析"), ISHIKAWA, ISHIKAWA_EN),
	item("xy-output", "review", "xychart", () => t("指标走势、产出量"), () => t("柱线组合，看总量也看趋势。"), () => t("趋势对比"), XY, XY_EN, [
		{ id: "xy-lines", get name() { return t("多折线指标对比"); }, get desc() { return t("双折线对照均值与分位耗时趋势。"); }, get tag() { return t("多折线"); }, source: XY_LINES, sourceEn: XY_LINES_EN },
	]),

	item("block-layers", "eng", "block-beta", () => t("系统分层、模块关系"), () => t("块状布局，适合画分层与边界。"), () => t("分层拆解"), BLOCK, BLOCK_EN),
	item("c4-context", "eng", "C4Context", () => t("架构评审、API 文档"), () => t("系统上下文，先讲清“谁和谁说话”。"), () => t("抽象层级"), C4, C4_EN),
	item("class-domain", "eng", "classDiagram", () => t("领域模型、对象关系"), () => t("类与关系，适合先建模再写代码。"), () => t("对象建模"), CLASS, CLASS),
	item("er-schema", "eng", "erDiagram", () => t("数据表、字段关系"), () => t("实体关系，建表前先画一遍。"), () => t("实体关系"), ER, ER),
	item("req-trace", "eng", "requirementDiagram", () => t("需求追踪、合规审计"), () => t("需求与实现的满足关系，可追溯。"), () => t("可追溯性"), REQUIREMENT, REQUIREMENT),
	item("git-branch", "eng", "gitGraph", () => t("发布流、热修复分支"), () => t("分支与合并的可视化，讲清发布策略。"), () => t("分支管理"), GIT, GIT),
	item("swimlane-approve", "eng", "swimlane-beta", () => t("跨部门审批、交接"), () => t("按角色分道，找交接处的等待。"), () => t("职责边界"), SWIMLANE, SWIMLANE_EN),
	item("usecase-scope", "eng", "usecase-beta", () => t("功能范围、权限边界"), () => t("参与者与用例，界定系统边界。"), () => t("用户目标"), USECASE, USECASE),
	item("arch-topology", "eng", "architecture-beta", () => t("云拓扑、消息队列"), () => t("服务与依赖，适合画部署拓扑。"), () => t("依赖拓扑"), ARCHITECTURE, ARCHITECTURE),
	item("event-model", "eng", "eventmodeling", () => t("事件驱动、业务埋点"), () => t("命令与事件的时序，定位业务真相。"), () => t("事件流"), EVENTMODELING, EVENTMODELING),
	item("agent-flow", "eng", "agentflow-beta", () => t("AI 助手、工具调用"), () => t("智能体编排，看每一步交给谁。"), () => t("智能体编排"), AGENTFLOW, AGENTFLOW_EN),

	item("cynefin-judge", "strategy", "cynefin-beta", () => t("危机应对、复杂项目"), () => t("先判断问题属于哪类情境，再选打法。"), () => t("情境判断"), CYNEFIN, CYNEFIN_EN),
	item("wardley-build", "strategy", "wardley-beta", () => t("自研、采购与战略"), () => t("价值与演化，决定自建还是买。"), () => t("战略演化"), WARDLEY, WARDLEY_EN, [
		{ id: "wardley-evolve", get name() { return t("含演化箭头与战略注解"); }, get desc() { return t("使用 evolve 标示组件演化方向并添加画布注释。"); }, get tag() { return t("演化标注"); }, source: WARDLEY_EVOLVE, sourceEn: WARDLEY_EVOLVE_EN },
	]),
	item("tree-kb", "strategy", "treeView-beta", () => t("知识库目录"), () => t("目录树，适合贴项目结构。"), () => t("树状分解"), TREE, TREE),
	item("packet-tcp", "strategy", "packet", () => t("协议字段、二进制格式"), () => t("按位看字段，写解析器前用。"), () => t("字段布局"), PACKET, PACKET_EN),
	item("railroad-grammar", "strategy", "railroad-ebnf-beta", () => t("语法规则、查询解析"), () => t("文法可视化，讲清表达式结构。"), () => t("文法结构"), RAILROAD, RAILROAD_EN),
];
