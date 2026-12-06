---
tags:
  - pele-editor/fixture
fixture: data-forms
---

# 夹具 03 · 表单类图表

覆盖：`pie showData`、`gantt`（section + after 依赖）、`timeline`、`kanban`、`quadrantChart`。这四个走表单编辑器，不经流程图画布。

```mermaid
%% 数据来源：本周时间记录
pie showData
    title 每周时间分配
    "工作" : 40
    "学习" : 25
    "休息" : 25
    "运动" : 10
```

```mermaid
%% 排期来源：项目计划
gantt
    title 项目排期
    dateFormat YYYY-MM-DD
    section 设计
        需求分析 :a1, 2025-01-06, 5d
        原型设计 :a2, after a1, 4d
    section 开发
        编码实现 :b1, after a2, 10d
        测试发布 :b2, after b1, 5d
```

```mermaid
%% 里程碑来自季度复盘
timeline
    title 版本里程碑
    2025-01 : 立项
    2025-03 : 内测
    2025-06 : 公测
    2025-09 : 正式版
```

```mermaid
%% 看板用于发布流程
kanban
    待办[待办]
        卡片1[补齐夹具]
        卡片2[回归测试]
    进行中[进行中]
        卡片3[写文档]
    完成[完成]
        卡片4[发布 0.11.26]
```

```mermaid
%% 象限说明：按价值 / 成本排序
quadrantChart
    title 需求价值 vs 成本
    x-axis 低成本 --> 高成本
    y-axis 低价值 --> 高价值
    quadrant-1 优先做
    quadrant-2 谨慎做
    quadrant-3 不做
    quadrant-4 可外包
    需求A: [0.3, 0.8]
    需求B: [0.8, 0.7]
    需求C: [0.4, 0.2]
```


