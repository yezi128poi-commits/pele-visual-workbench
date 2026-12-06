---
tags:
  - pele-editor/fixture
fixture: flowchart-core
---

# 夹具 01 · 流程图核心写法

覆盖：方向、内联/独立节点定义、14 形状中的常用几种、边标签与三种线型、子图、classDef/class、style 行、原生内链、`%%` 注释。

```mermaid
%% fixture: flowchart-core
flowchart TB
    %% 起点
    start(["开始"]) -->|发起| check{"需要审批?"}

    subgraph 审批组
        direction TB
        reviewer["审批人"] --> approve{"同意?"}
        approve -->|同意| passed["通过"]
        approve -->|驳回| rejected["驳回"]
    end

    check -->|是| reviewer
    check -->|否| direct["直接发布"]

    passed --> publish["发布"]
    rejected -.-> start
    direct ==> publish
    publish --> done(["结束"])

    classDef decision fill:#fff4e6,stroke:#e67700,color:#7a3d00,stroke-width:1.5px
    classDef done fill:#ebfbee,stroke:#2f9e44,color:#1b5e20,stroke-width:2px
    class check,approve decision
    class start,done done
    class publish internal-link
    style publish fill:#e7f5ff,stroke:#1971c2,color:#0b3d66
```
