---
tags:
  - pele-editor/fixture
fixture: syntax-edges
---

# 夹具 02 · 边与标签的边界写法

覆盖：`flowchart-elk` 头、反引号 markdown 标签、`e1@` 边 id、`accDescr` 块、`;` 单行多语句、虚线/粗线、`--x` 与 `--o` 端点。

```mermaid
%% fixture: syntax-edges
flowchart-elk TD
    accDescr {
        这段是图表描述，编辑器必须整块保留。
    }
    A["`加粗`"] e1@--> B["普通"]
    B e2@-.->|是| C["结束"]
    A --> D["分支一"]; B --> E["分支二"]
    D --x E
    C --o A
```
