# sequence / state / class / ER 可用性复核样例

> 四份真实样例，用于判断这四类图当前“只能改源码”的可用性，以及是否值得做专用编辑器。
> 渲染环境：Obsidian 1.15 内嵌 Pele 1.13。全部只用 CommonMark 代码块，未加自定义 CSS。

## 1. sequenceDiagram · 门诊接诊

```mermaid
sequenceDiagram
  autonumber
  actor 主人
  participant 前台
  participant 医生
  participant 检验科
  主人->>前台: 挂号
  前台->>医生: 分诊
  alt 需要化验
    医生->>检验科: 开检验单
    检验科-->>医生: 检验报告
  else 直接处置
    医生-->>主人: 开药并交代
  end
  Note over 医生,检验科: 报告异常时电话通知
  医生-->>主人: 复诊安排
```

## 2. stateDiagram-v2 · 病例状态

```mermaid
stateDiagram-v2
  [*] --> 待接诊
  待接诊 --> 诊疗中: 分配医生
  诊疗中 --> 待检验: 开检验
  待检验 --> 诊疗中: 报告回传
  诊疗中 --> 已完成: 结诊
  已完成 --> [*]
  state 诊疗中 {
    [*] --> 问诊
    问诊 --> 处置
    处置 --> [*]
  }
  note right of 待检验: 超过 24 小时提醒
```

## 3. classDiagram · 知识库模型

```mermaid
classDiagram
  class 笔记 {
    +String 路径
    +String 标题
    +打开() void
  }
  class 标签
  class 图谱节点 {
    <<interface>>
    +关联() void
  }
  笔记 "1" --> "0..*" 标签 : 标注
  笔记 <|-- 附件笔记
  图谱节点 <|.. 笔记
  note for 笔记 "一条笔记对应一个文件"
```

## 4. erDiagram · 病例库

```mermaid
erDiagram
  主人 ||--o{ 宠物 : 拥有
  宠物 ||--o{ 病例 : 就诊
  病例 ||--|{ 处方 : 开具
  主人 {
    string 姓名 PK
    string 电话
  }
  宠物 {
    string 编号 PK
    string 品种
  }
  病例 {
    string 病历号 PK
    date 就诊日期
  }
  处方 {
    string 处方号 PK
    string 用药
  }
```
