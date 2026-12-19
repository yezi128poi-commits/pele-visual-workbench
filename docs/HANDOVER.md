# 工程交接与第二台电脑构建指南

本文档面向需要在**第二台电脑**接手源码、完成本地构建与 Obsidian 测试库验证的开发者（或后续维护者）。

---

## 1. 当前仓库状态基线

- **插件 ID**：`pele-visual-workbench`（显示名：**Pele 可视化工作台**）
- **基线版本**：`0.33.0`（含后续工单 `8A/8B/8C` 交互/布局优化与 **模板画廊 2.0** 双语两级看板）
- **宿主要求**：Obsidian Desktop **>= 1.15.0**（内置 Pele 渲染器，仅桌面端）
- **构建产物**：`main.js`（已加入 `.gitignore`，需本地构建生成）、`styles.css`（由 `src/styles/*.css` 合并生成，仓库保留追踪）、`manifest.json`
- **质量门禁基线**：
  - `npx tsc --noEmit -skipLibCheck`：0 错误
  - `npm run lint`：Biome 静态检查通过
  - `npm run check:cycles`：0 循环依赖
  - `npm test`：Vitest **82 个测试文件 / 911 项测试通过**
  - `npm run build`：生产构建通过

---

## 2. 第二台电脑接手与构建步骤

### 第一步：准备基础环境

1. **Git**：安装 Git 客户端并配置好身份信息：
   ```powershell
   git config --global user.name "你的名字"
   git config --global user.email "你的邮箱"
   ```
2. **Node.js**：安装 **Node.js >= 20**（推荐 20 LTS 或 22 LTS）。
3. **Obsidian**：安装桌面端 Obsidian **>= 1.15.0**，并准备一个**独立的测试库**（例如 `D:\Obsidian-TestVault`），**切勿直接在日常工作库中调试未验证产物**。

### 第二步：从 GitHub 获取源码

方式 A（推荐，保留完整 Git 提交历史，便于后续继续提交）：

```powershell
git clone https://github.com/yezi128poi-commits/pele-visual-workbench.git
cd pele-visual-workbench
```

方式 B（直接下载 ZIP 压缩包）：

1. 在 GitHub 仓库页面点击 `Code` → `Download ZIP`，解压到本地工作目录；
2. 打开终端进入解压后的根目录（包含 `package.json` 的目录）。

### 第三步：安装依赖并跑通门禁

进入仓库根目录后，使用 `npm ci` 严格按照 `package-lock.json` 还原依赖（避免锁文件漂移）：

```powershell
npm ci
```

> 若网络/peer 依赖提示兼容警告，可改用 `npm ci --legacy-peer-deps`。

依次执行 5 道质量门禁与生产构建：

```powershell
npx tsc --noEmit -skipLibCheck
npm run lint
npm run check:cycles
npm test
npm run build
```

全部通过后，根目录会生成最新压缩产物 `main.js` 与 `styles.css`。

### 第四步：部署到第二台电脑的 Obsidian 测试库

在你的 Obsidian 测试库中创建插件目录（若不存在）：

```text
<你的测试库路径>\.obsidian\plugins\pele-visual-workbench\
```

将以下 **3 个文件** 复制到该目录：

1. `main.js`（刚构建生成）
2. `styles.css`（刚构建生成）
3. `manifest.json`（仓库根目录自带）

之后在 Obsidian 的 `设置 → 第三方插件` 中启用 **Pele 可视化工作台**（或点击重载插件）即可开始验证与开发。

---

## 3. 日常开发与双机防纠缠工作流

如果你同时保留第一台电脑作为“存档备份”，在第二台电脑继续开发：

1. **平时只做本地提交，不自动推远程**：
   - `git commit` 只会写入本地 `.git`，不会联网同步；
   - 在 VS Code 等 IDE 中**不要**点击“Sync Changes（同步更改）”，只在需要备份里程碑时于终端手动 `git push`。
2. **建议以单机为主推源**：
   - 交接完成后，固定由**第二台电脑**向 `origin/main` 推送；
   - 第一台电脑仅在需要同步查看时执行 `git pull`，避免双机同时改动产生分叉冲突。
3. **开发调试命令**：
   - `npm run dev`：监听模式，改动 `src/` 后自动输出 `main.js` 与 `styles.css`。
   - 修改样式时请编辑 `src/styles/*.css`，不要直接手改根目录的 `styles.css`（构建时会按 `esbuild.config.mjs` 的顺序重新合并覆盖）。

---

## 4. 源码目录与交接文档索引

### 核心源码分层

- `src/main.ts` / `src/entry.ts` / `src/blocks.ts`：插件入口、CM6 与阅读视图按钮挂载、代码块定位
- `src/editCapability.ts` / `src/writeback.ts` / `src/editSession.ts`：编辑能力分发、保存闸门与安全写回
- `src/model.ts` / `src/flow/` / `src/editor/`：Flowchart 结构画布、通用编辑器外壳、运行时与抽屉
- `src/mindmapModel.ts` / `src/mindmapModal.ts`：Mindmap 大纲编辑器
- `src/dataEditors.ts` / `src/editor/pieForm.ts` / `src/editor/ganttForm.ts`：Pie 与 Gantt 表单编辑器
- `src/journeyModel.ts` / `src/journeyModal.ts` / `src/editor/journeyCanvas.ts`：User Journey 语义画布
- `src/wardleyModel.ts` / `src/wardleyModal.ts` / `src/editor/wardleyCanvas.ts`：Wardley Map 语义画布
- `src/formSpec.ts` / `src/builderModal.ts` / `src/quadrantModel.ts` / `src/xychartModel.ts`：Timeline、Kanban、Quadrant、XYChart 表单
- `src/gallery2.ts` / `src/templatesModal.ts` / `src/i18n.ts`：模板画廊 2.0（两级双语模板看板）与中英词典
- `src/appearance.ts` / `src/snapshot.ts` / `src/export.ts` / `src/excalidrawBridge.ts`：皮肤、导出与 Excalidraw 桥接
- `src/styles/`：按功能拆分的样式源文件

### 设计与历史文档

- [ARCHITECTURE.md](ARCHITECTURE.md)：模块职责、数据流、Pele 宿主契约与本地验证说明
- [DESIGN.md](DESIGN.md)：编辑器 UI token 与视觉设计规范
- [CAPABILITY-MATRIX.md](CAPABILITY-MATRIX.md) / [SYNTAX-MATRIX.md](SYNTAX-MATRIX.md)：各图表编辑能力与宿主语法支持矩阵
- [WARDLEY-DESIGN.md](WARDLEY-DESIGN.md)：Wardley 编辑器专题设计
- [STABILITY.md](STABILITY.md)：保存一致性、回退与稳定性契约
- [CHANGELOG.md](CHANGELOG.md)：历史版本与宿主验收归档记录
