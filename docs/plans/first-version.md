# ai-doc-reviewer 第一版实施计划

- 需求与契约：`docs/specs/first-version.md`，跟踪 issue [#1](https://github.com/eltoma/ai-doc-reviewer/issues/1)
- 原则：契约先行；纯逻辑核心可脱离浏览器测试；先做高风险 spike，再铺 UI；每个里程碑可独立验收。
- 版本目标：`0.1.0`。

## 里程碑

### M0 — 工程基线与文档落库

- 初始化 `package.json`（`name: ai-doc-reviewer`、`bin`、`engines.node >= 22`、ESM）、TypeScript、Vite、Vitest、Playwright。
- 目录骨架：`src/core`、`src/md`、`src/ui`、`server/`、`bin/`、`tests/`。
- 构建约束：Vite 8 关闭 JS 压缩（`build.minify: false`）+ 回归测试。
- `LICENSE`（MIT，`eltoma`）、`README`、`.gitignore`。
- 提交 `GLOSSARY.md`、`docs/adr/`、`docs/specs/`、本计划，spec 链接 issue #1。

**验收**：`npm test`、`npm run build` 通过；`ai-doc-reviewer --version` 可执行。

### M1 — 高风险 spike（先验证再承诺）

- S1：markdown-it 行号注入覆盖段落、列表、表格、代码块、分隔线；KaTeX `math_block` 与 Shiki fence 覆写后仍带 `data-line`。
- S2：`@plantuml/core` 开启 svginteractive，确认 TeaVM 产物保留 `data-source-line`。
- S3：Graphviz `@viz-js/viz` + DOT 源码注入稳定 id，验证 node/edge 可映射到行。
- S4：Mermaid flowchart 元素 → 源码行映射可行性。

**验收**：每个 spike 有最小可运行验证或书面结论；若 S2–S4 任一不可行，回到 ADR-0011 调整子集并记录。

### M2 — 契约核心（纯逻辑）

- `src/core`：选区→行区间、quote/prefix/suffix 截取、contentHash 归一化与计算、批注模型、REVIEW.md 生成、草稿读写校验、参考定位器（测试专用）。
- schema 校验与快照测试。

**验收**：单测覆盖跨块选区、非法选区返回 null、hash 稳定性、空批注、orphan 判定；REVIEW.md 快照稳定。

### M3 — 渲染集成

- markdown-it 装配（`html: false`）、行号注入、Shiki、KaTeX、图片占位、图表后处理的行号搬运。
- 渲染 fixtures 与 `data-line` 断言。

**验收**：所有块类型可被锚定；KaTeX/代码块不静默丢行号。

### M4 — Web UI 核心闭环

- App 编排、DocView、划词捕获、气泡、4 类型、替换文本、侧栏、增删改/类型切换、双向定位、复制选中文字、草稿恢复。
- 移动端基础响应式（完整验收在 M9）。

**验收**：Playwright 走通「打开→划词→批注→侧栏→删除/修改」；刷新恢复草稿。

### M5 — REVIEW.md 复制

- 生成 + 复制（Clipboard API → execCommand → 手动文本框）。
- 空批注可复制；目录模式逐文件复制。

**验收**：E2E 校验剪贴板内容与 schema；零批注输出正确。

### M6 — 运行形态与 CLI

- bridge 抽象：静态形态（单文件/拖拽/粘贴/目录选择）与 CLI 形态（本地 HTTP API）。
- 零依赖 Node http：文件、目录、图片、静态托管、路径安全。
- 单实例后台服务、六个子命令、统一 `--json` 信封、端口 1223 顺延、实例注册表与 stale 清理。

**验收**：CLI 集成测试覆盖成功/失败信封与错误码；静态与 CLI 两形态冒烟；路径穿越/超限/非白名单被拒。

### M7 — 目录模式

- 文件树 + 大纲、空目录/无 Markdown 提示、2000 文件上限、符号链接环检测、移动端抽屉入口。

**验收**：目录 fixtures E2E；边界提示正确。

### M8 — 图表与图片

- mermaid、graphviz、plantuml 本地渲染；d2/excalidraw 远程开关与 fail-closed 校验；失败降级源码块。
- 行级锚定子集：PlantUML、Graphviz、Mermaid flowchart；其余块级；粒度标识。

**验收**：每个渲染器 fixtures；行级映射测试；失败降级不阻塞其他块。

### M9 — 移动端全量

- ≤768px 布局、底部索引签 + 72vh 抽屉、气泡不抢焦点、触摸目标 ≥38px、无横向滚动、`prefers-reduced-motion`。

**验收**：390×844、844×390、768×1024 三视口 E2E。

### M10 — AI skill

- `skills/ai-doc-reviewer/SKILL.md`：校验文档 → 可选版本保鲜 → `open --json` → 回传 `url`；禁止自行拼 URL。
- 与 npm 包一起分发。

**验收**：按 skill 走通一次真实会话；错误路径（文件不存在、非 Markdown、超大）给出正确提示。

### M11 — 验收与发布

- 参考定位器 fixtures、schema/快照、E2E 全绿；真实 AI 定位冒烟。
- README、LICENSE、`package.json` 元数据、`npm pack` 内容检查。
- 发布检查清单；**发布动作需维护者显式批准**。

**验收**：全部测试通过；`npm pack` 包含 `dist/`、`dist-server/`、`bin/`、`skills/`；验收记录归档。

## 依赖关系

```
M0 → M1 → M2 → M3 → M4 → M5
        └────────────→ M8
M0 → M6 → M7
M4 → M9
M6 → M10
全部 → M11
```

M1 的 spike 只阻塞 M8 的行级子集，不阻塞 M2–M5。

## 风险与对策

| 风险 | 对策 |
|---|---|
| KaTeX/Shiki 覆写渲染器静默丢 `data-line` | S1 spike + 每块类型断言；新增渲染器必须带行号测试 |
| PlantUML TeaVM 产物不含 `data-source-line` | S2 spike 提前验证；不可行则回退块级并更新 ADR-0011 |
| Graphviz id 注入覆盖不全（边/子图） | S3 spike 覆盖 node/edge/subgraph；不可行则回退块级 |
| Mermaid 非 flowchart 无法可靠映射 | 契约已限定 flowchart；其余块级，不做猜测 |
| 静态形态目录/图片受浏览器限制 | 明确能力边界；Chromium 完整、Safari/Firefox 降级并提示 |
| 非 secure context 剪贴板不可用 | 三级降级链；本期只绑 localhost，风险低 |
| 单实例注册表竞态/stale | 集成测试覆盖并发启动、崩溃残留、端口顺延 |
| 同行多条批注不可区分 | `selectedText` 仅展示；契约接受该限制，测试记录 |
| 公共 npm 发布不可撤回 | 发布前检查清单 + 维护者显式批准 |

## 下一步

1. 确认本计划与里程碑顺序。
2. 将里程碑拆成 GitHub 子 issue（按 AGENTS.md 的 issue tracker 约定）。
3. 从 M0 开始实施。
