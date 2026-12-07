# ai-doc-reviewer 第一版需求与契约

状态：**已确认**（2026-12-08）。跟踪 issue：[#1](https://github.com/eltoma/ai-doc-reviewer/issues/1)。标注【契约】的条目是硬约束；未标注的是实现建议，可在不破坏契约的前提下调整。

## 1. 目标与范围

### 1.1 核心闭环

在渲染后的 Markdown 文档上划词批注，生成一份带防漂移锚点的 REVIEW.md 并复制到剪贴板，让消费方 AI 能把每条意见精确落回原文。全程不修改被评审文件。

### 1.2 本期做

- 渲染 Markdown 阅读（只读；表格、代码、公式、图片、图表）。
- 划词创建批注：4 类型（必改 / 疑问 / 建议 / 标记）；建议类型可附替换文本。
- 锚点四件套：1-based 闭区间行号 + 整行 quote + prefix/suffix + 全文 contentHash。
- REVIEW.md 生成与**复制**（不导出文件）；目录模式逐文件复制。
- 批注增删改、类型切换、按文档序展示、原文↔侧栏双向定位。
- 按 contentHash 隔离的本地草稿。
- 目录评审：文件树 + 大纲；逐篇评审。
- 图表：mermaid / graphviz / plantuml 本地渲染；d2 / excalidraw 远程开关。
- 图片与相对路径图片渲染。
- CLI（open / serve / status / stop / restart / doctor）+ 静态 Web 两种运行形态。
- 配套 Claude Code AI skill。
- 移动端按 P0 全量（≤768px）。
- 公共 npm 发布。

### 1.3 本期不做

- 不导出文件、不另存为、不下载（只复制）。
- 不做跨机评审（`--host 0.0.0.0`、局域网 token 留 TODO）。
- 不做 TUI。
- 不做 Electron 桌面壳。
- 不修改、不回写被评审文件。
- 不做多人协同、账号体系、分享链接。
- 不做文档变更后的自动重定位（消费方职责）。
- 不做评审状态机（open/resolved/wontfix）。
- 不做轮次制评审、AI 回执解析、MCP server。
- 不内置 AI 调用；不抓取远程 Markdown / 远程图片。
- 不做图表内部文本的细粒度选择（行级锚定只到图表元素对应的源码行）。

## 2. 验收标准

1. **流程可用**：打开文档 → 划词 → 选类型 → 提交 → 复制 REVIEW.md，端到端无阻塞。不设时间门槛。
2. **定位正确**：消费方按约定能定位每条批注；原文改动后仍能按 quote + prefix/suffix 定位；定位失败必须报 orphan，不得猜测。

验收实现见 §14。

## 3. 领域词汇

见根目录 `GLOSSARY.md`。核心词：批注、锚点、防漂移、contentHash、REVIEW.md、消费方、orphan、草稿、被评审文档、行级锚定、块级锚定、选中文本。

## 4. REVIEW.md 契约

### 4.1 frontmatter【契约】

```yaml
schema: review/v1
contentHash: <64 位 hex>
target:
  path: docs/example.md   # 可选；只存相对路径或文件名，绝不写绝对路径
generator: ai-doc-reviewer@<version>
```

- `annotationCount` 不写，可由批注块数量推导。
- 不写时间戳，保证输出确定、便于测试与 diff。

### 4.2 消费约定【契约】

文件顶部是可见的 `## 消费约定` 小节，正文约 8–10 行：

1. 先读取 `contentHash`，判断这是哪一版文档。
2. 对每条批注，先在原文 `lines` 区间内逐字校验 `quote`；匹配则按 `lines` 定位。
3. 不匹配时在原文中搜索 `quote`，用 `prefix`/`suffix` 消歧；仍无法唯一定位则报 orphan（批注 ID + 原因），**不得猜测**。
4. 按 `type` 处理：`fix` 必改；`question` 回答/说明；`suggestion` 可采纳（`replacement` 为建议文本）；`highlight` 标记，无需修改。
5. 同一行可能有多条批注；用 `selectedText` 与 `comment` 辅助区分，但定位以 `quote` 为准。
6. `quote` 与 `contentHash` 基于规范化原文：UTF-8 解码、去除 BOM、CRLF/CR 统一为 LF；校验前先做同样处理。

### 4.3 批注块【契约】

每条批注 = 一个 Markdown 标题 + 一个 fenced JSON 块；JSON 是权威数据。

````md
## R1 · suggestion · lines 12–14

```review
{
  "id": "R1",
  "type": "suggestion",
  "lines": [12, 14],
  "quote": "原文逐字内容",
  "prefix": "前文最多 64 个码点",
  "suffix": "后文最多 64 个码点",
  "selectedText": "用户实际选中的文字",
  "comment": "批注正文",
  "replacement": "建议替换文本"
}
```
````

字段规则：

- `id`：导出时按文档序重编为 `R1`…`Rn`。
- `type` ∈ `fix | question | suggestion | highlight`。
- `lines`：`[start, end]`，1-based 闭区间，`start ≤ end`。
- `quote`：原文整行逐字内容，不取自 DOM 或 `selection.toString()`。
- `prefix` / `suffix`：原文中与 quote 紧邻的连续文本，各最多 64 个 Unicode 码点；可为空串。
- `selectedText`：展示辅助，可为空串；消费方不得用它定位。
- `comment`：必填、可为空串；UI 对 fix/question/suggestion 要求非空，highlight 允许空。
- `replacement`：仅 `suggestion` 可带，其余类型省略。
- 不写 `status` / `resolved` / `createdAt`。

### 4.4 空批注

允许复制零批注的 REVIEW.md：仍包含 frontmatter 与消费约定，表示"已评审、无意见"。

## 5. 锚点规则【契约】

- 选区先映射为 1-based 闭区间行号；跨块取首尾区间；无法解析返回 `null`，不产出坏锚点。
- `quote` = 这些行的完整原文（行内换行保留，不含末行行尾换行）。
- `prefix + quote + suffix` 必须是原文中的连续子串。
- 图表按 §7.2 的粒度规则；图片统一块级。
- `contentHash` = 严格 UTF-8 解码 → 去开头 BOM → `\r\n`/`\r` 归一为 `\n` → SHA-256。不做其他规范化。
- `contentHash` 只作版本提示与草稿 key，不作定位权威。

## 6. 草稿【契约】

- localStorage key：`adr:draft:<contentHash 前 12 位>`。
- 值为带 `version` 的批注数组；读取时逐条形状校验，坏条目丢弃，不抛异常。
- 空数组删除 key；文档内容变化 → hash 变 → 旧草稿不自动迁移（本期接受）。
- 刷新、重开同文档恢复；同一内容不同路径共享草稿。

## 7. 交互

### 7.1 划词批注

- 桌面左键 `mouseup` 或移动端 `selectionchange` 防抖 350ms 触发。
- 选区上方浮出气泡：4 类型、批注正文、建议类型的替换文本、复制选中文字、提交/取消。
- 提交后侧栏新增卡片；对应块加 `.adr-marked`。
- 批注可改类型、改正文、删除；清空全部需内联二次确认。
- 不抢焦点：桌面气泡可聚焦；移动端不自动聚焦，避免软键盘收走系统复制菜单。
- 复制选中文字：气泡内一步完成；不拦截 Cmd/Ctrl+C；桌面选区已塌缩时使用选区快照。

### 7.2 图片与图表

- **图片**：块级悬停按钮创建批注；锚点取图片所在块的整行区间；`selectedText` 为空串。
- **图表行级子集**：PlantUML（`data-source-line`）、Graphviz（源码注入含行号的稳定 id）、Mermaid flowchart（解析器/源码映射）。
- **其余图表**（Mermaid 非 flowchart、d2、excalidraw）：块级锚定。
- 任何映射缺失/歧义 → 降级块级，绝不猜测；UI 标明"行级/块级"粒度。

### 7.3 双向定位

- 点侧栏卡片 → 滚到原文并闪烁；点原文高亮/已批注图片 → 滚到侧栏卡片；hover 卡片有虚线连到原文。
- 侧栏按 `startLine` / `endLine` 排序；导出时重编 `R1`…`Rn`。

### 7.4 移动端（P0 全量）

- 断点 768px；桌面侧栏变为"底部索引签 + 72vh 抽屉"。
- 气泡不自动 focus；触摸目标 ≥38px；无横向滚动；图片禁用系统长按菜单。
- 动画尊重 `prefers-reduced-motion`。
- 验收视口：390×844、844×390、768×1024。

### 7.5 复制

- 复制按钮生成 REVIEW.md 并写入剪贴板。
- 优先 `navigator.clipboard.writeText`；失败退 `document.execCommand('copy')`；再失败弹出全选文本框提示手动复制。
- 目录模式：切换文件后逐个复制；每次复制只含当前文档。

## 8. 输入与运行形态

### 8.1 输入

- CLI `open <path>`：单文件或目录；一次只接受一个目标。
- 静态 Web：单文件、拖拽、粘贴、目录选择（File System Access API / `webkitdirectory` 可用时）。
- 相对图片：CLI 形态由服务端解析；静态形态仅在选择了目录时解析，单文件模式显示占位与提示。
- URL 仅作本地入口（`?path=`）；不抓取远程 Markdown / 图片。

### 8.2 运行形态

- **静态 Web**：Vite 构建，无服务端；File/Clipboard API。
- **CLI 本地服务**：`127.0.0.1`，默认端口 1223，占用时顺序重试。
- 同一套渲染器与 UI，IO 通过 bridge 抽象分流。
- 不实现 Electron。

## 9. CLI

### 9.1 子命令

- `open <path>`：打开文件/目录；无实例则后台启动；支持 `--json`。
- `serve`：前台起服务，不自动开浏览器。
- `status`：实例状态；支持 `--json`。
- `stop [pid|all]`：停止实例。
- `restart`：重启实例。
- `doctor`：环境自检；支持 `--json`。
- 全局 `--help` / `--version`。

### 9.2 实例模型

- 单实例、默认复用；实例注册表 + stale 清理；`open` 立即返回 URL。
- 注册目录权限 0700、文件 0600、原子写。

### 9.3 `--json` 契约【契约】

- 统一信封：成功 `{ "ok": true, "data": { … } }`；失败 `{ "ok": false, "error": { "code": "…", "message": "…" } }`，非 0 退出码。
- `open.data`：`url`、`reused`、`pid`；`url` 是唯一入口，skill 不得自行拼接。
- `status.data`：实例列表（`pid`、`port`、`startedAt`、`root`）。
- `doctor.data`：检查项数组（`name`、`ok`、`detail`）；自检项失败时仍返回该数组，进程退出码为 1，表示"命令执行成功但环境未通过"。
- `stop.data`：`stopped` 数组；若存在存活但无法验证进程身份的实例，额外返回 `unhealthy`，保留其注册并以退出码 1 报错，不静默删除。
- 稳定错误码：`FILE_NOT_FOUND`、`NOT_MARKDOWN`、`TOO_LARGE`、`SERVER_START_FAILED`、`INSTANCE_CONFLICT`、`INVALID_ARGS` 等。

## 10. 渲染

- Markdown：markdown-it，`html: false`，禁内嵌 HTML。
- 行号：token 层注入 `data-line` / `data-line-end`；KaTeX `math_block` 与 Shiki fence 覆写渲染器补行号；图表替换后搬运行号。
- 代码高亮：Shiki；公式：KaTeX。
- 图表：mermaid 本地；graphviz `@viz-js/viz`；plantuml `@plantuml/core` 懒加载；d2/excalidraw 仅显式配置内部 kroki 端点且用户开启"远程图表"开关时外发，端点校验 fail-closed（非 http(s)、带凭据、带 query/hash、不在允许范围一律拒绝；`VITE_ADR_KROKI_ALLOWED_ORIGINS` 可进一步限定来源）。远程请求 15s 超时、拒绝重定向、仅接受 `image/svg+xml`、上限 5MB。
- 所有渲染出的图表 SVG 在插入 DOM 前经 DOMPurify 清洗（脚本、事件属性、`javascript:` URL 移除）；Mermaid 以 `htmlLabels: false` 输出 `<text>` 标签，避免不可清洗的 `foreignObject` HTML。
- 远程图片（`http(s)://`、协议相对 URL）不生成 `<img>`，渲染为"远程图片已跳过"占位，避免浏览器发起未声明的外发请求。
- 失败降级为源码块，不阻塞其他块。
- 构建关闭 JS 压缩（`build.minify: false`）：Vite 8 默认 oxc minify 会改写 TeaVM（PlantUML）标签；保留回归测试。
- 非 secure context 下 crypto 降级：`crypto.subtle` → `js-sha256`；随机 id 三级兜底。

## 11. 安全与只读

- 被评审文件只读，绝不回写。
- 文件读取：`resolve` 消 `../` → `realpath` 防符号链接穿越 → 扩展名白名单（`.md/.markdown/.mdown/.txt`）→ 8MB 上限 → 严格 UTF-8。
- 图片：扩展名白名单（png/jpg/jpeg/gif/svg/webp/avif/ico）+ 同套 realpath/大小校验；SVG 响应加 `Content-Security-Policy: default-src 'none'`。
- 目录枚举：realpath + 文件数上限 2000；UI 按需加载子目录，不做递归遍历，因此符号链接不会形成遍历环。
- 静态托管拒绝含 `..` 的路径；页面 HTML 响应带 CSP（`script-src 'self' 'wasm-unsafe-eval'`、禁 object/frame，允许内联样式与远程图片/图表连接）。
- 浏览器选择的文件与目录输入同样校验扩展名、8MB 上限和严格 UTF-8。
- 服务只绑 `127.0.0.1`；Host 与 Origin 均只接受本机来源（防 DNS rebinding 与 CSRF）；本期不做 token / 跨机（见 ADR-0006）。
- `/api/file`、`/api/asset`、`/api/dir` 只读且仅服务当前用户可读的路径；这是本地评审工具的设计边界，跨机与 token 校验留待二期。
- 实例注册目录拒绝符号链接与非当前用户所有；锁文件记录持有者 PID，仅在持有者已退出或超时后回收，释放前校验所有权。`open` 在锁内等待服务完成注册后才返回成功；注册失败或注册不可见时终止子进程并报错，不留未注册实例。`stop`/`restart` 仅在健康检查 PID 或 OS 启动时间匹配时发送信号；存活但无法验证的实例保留注册并报错，不静默遗忘。

## 12. AI skill

- 交付形态：Claude Code skill（随 npm 包分发），只调用 `ai-doc-reviewer open --json` 并回传 `url`，不自行拼 URL。
- 职责：校验目标文档（存在、扩展名、大小）→ 保鲜 CLI（可选版本检查）→ 调用 `open --json` → 回传可点击 URL。
- 不内置 AI 调用；不读取或修改文档内容。

## 13. 分发

- 包名 / CLI：`ai-doc-reviewer`（npm 当前可用）。
- 公共 npm 发布；MIT License，版权人 `eltoma`。
- Node ≥ 22。
- 桌面 Chrome/Edge/Firefox/Safari 最新两个大版本；移动 iOS Safari 16+ / Android Chrome 最新。
- 版本从 `0.1.0` 开始。

## 14. 验收实现

- **参考定位器**（测试专用，非 AI）：按消费约定实现"行号处校验 quote → 搜索 quote + 上下文 → 报 orphan"；fixtures 覆盖原文未改、无关改动、目标段改动、quote 多处重复、目标被删除。
- **Playwright E2E**：打开文档 → 划词 → 选类型 → 提交 → 复制；覆盖静态与 CLI 两种形态的冒烟。
- **契约测试**：批注 JSON schema 校验；REVIEW.md 快照测试。
- 发布前用真实 AI 做一次定位冒烟。

## 15. 本期不做 / TODO

- 文件导出 / 另存为（只复制）。
- 跨机评审：host 绑定、token、局域网 URL、非 secure context 复制降级。
- TUI。
- Electron 桌面壳。
- 文档变更后的自动重定位。
- 评审状态机、多人协同、MCP server。

## 16. ADR 索引

- `0001-core-scope.md` — 第一版以 P0 清单为产品核心，其余仅作参考
- `0002-review-md-contract.md` — REVIEW.md 采用本仓库自定契约
- `0003-anchor-authority.md` — 整行原文为权威，选中文本仅作展示
- `0004-contenthash-role.md` — contentHash 只作版本提示与草稿 key
- `0005-copy-only-delivery.md` — 只交付复制，不提供文件导出
- `0006-defer-cross-machine.md` — 本期不实现跨机评审
- `0007-cli-no-tui.md` — 只实现 CLI 与 Web UI，不做 TUI
- `0008-diagrams-full.md` — 图表按 P0 全量渲染
- `0009-review-md-block-format.md` — 标题 + fenced JSON 块
- `0010-diagram-anchor-granularity.md` — （已被 0011 取代）
- `0011-diagram-line-subset.md` — 图表行级只承诺可验证子集
- `0012-acceptance-no-time-limit.md` — 验收去掉 5 分钟时限
- `0013-local-url-only.md` — URL 只作本地入口
- `0014-cli-single-instance.md` — CLI 单实例后台服务
- `0015-dual-runtime-forms.md` — 静态 Web + CLI 本地服务
- `0016-tech-stack.md` — 技术栈与参考实现同构
- `0017-public-npm-release.md` — 本期通过公共 npm 发布
