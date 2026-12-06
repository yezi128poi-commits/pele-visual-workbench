# 手动验收夹具

给 `pele-editor` 做真实 Obsidian 验收用的笔记，**不要**拿日常工作笔记当测试对象。

| 文件 | 覆盖内容 |
| --- | --- |
| `01-flowchart-core.md` | 方向、内联/独立定义、形状、边标签与线型、子图、classDef/class、style、原生内链、`%%` 注释 |
| `02-syntax-edges.md` | `flowchart-elk` 头、反引号 markdown 标签、`e1@` 边 id、`accDescr {}`、`;` 单行、`--x` / `--o` |
| `03-data-forms.md` | pie `showData`、gantt（section + after）、timeline、kanban、quadrantChart，走表单编辑器 |
| `04-perf-120.md` | 由 `scripts/gen-perf-fixture.mjs` 生成的 120 节点图，用于拖拽/缩放/命中耗时 |

## 同步到 vault

```bash
node scripts/vault-fixtures.mjs --vault "D:\NoteALL\笔记"
# 验收结束清理
node scripts/vault-fixtures.mjs --vault "D:\NoteALL\笔记" --clean
```

同步后落在 `<vault>/_pele-editor-test/`，整个目录可随时删除。

## 注释与元数据的约定

- 图表关键字**之前**可以写 `%%` 注释或空行，表单解析器会保留并放回块首（0.11.27 起）；不要依赖注释承载字段值。
- 早先的 `%% fixture: <name>` 标记已从夹具正文移除：它会被当成图表内容（kanban 甚至会当成标题）。夹具身份现在只由**文件名**表达。
- kanban 的标题用真正的 `title` 字段；列/卡片才是 `%%` 之外的结构行。

## 自动化守卫

`tests/fixtures.test.ts` 会在每次 `npm test` 时：

1. 确认夹具清单没有意外增删；
2. 用 npm `pele` 解析每个 mermaid 块，失败即报错；
3. 对流程图夹具做 `parseFlowchart → serializeFlowchart` 的**逐字节原样**校验——任何解析/写回漂移都会红；
4. 对表单夹具（pie / gantt / timeline / kanban / quadrant）做 `parse → generate → pele.parse` 往返，并断言 pie 的 title/showData/行数、gantt 的 title/dateFormat/行数/`after` 依赖——防止“原文能渲染、改一下就坏”。

新增夹具时同步更新这份表与测试里的文件清单。
