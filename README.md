# ai-doc-reviewer

在渲染后的 Markdown 文档上划词批注，生成带防漂移锚点的 REVIEW.md，供消费方 AI 把每条意见精确落回原文。工具只读，不修改被评审文件。

## 使用

### CLI

```bash
npm i -g ai-doc-reviewer

ai-doc-reviewer open docs/example.md   # 单文件
ai-doc-reviewer open docs/             # 目录
ai-doc-reviewer status --json
ai-doc-reviewer stop all
```

`open` 复用或启动本地服务（默认从 1223 起顺延），只绑定 `127.0.0.1`，并以 `--json` 返回可点击 URL。

### 浏览器形态

- 静态 Web：`npm run dev` 或构建后的 `dist/`；支持打开文件、拖拽、粘贴、选择目录。
- CLI 服务：`open` / `serve`；支持单文件与目录，相对图片由服务端解析。
- 批注完成后用工具栏的「复制 REVIEW.md」复制当前文档的评审文件；目录模式切换文件逐个复制。

远程图表（d2 / excalidraw）默认关闭，需在构建时显式配置内部 Kroki 端点：

```bash
VITE_ADR_KROKI_ENDPOINT=https://kroki.internal \
VITE_ADR_KROKI_ALLOWED_ORIGINS=https://kroki.internal \
npm run build
```

端点必须是 http(s)、无凭据、无 query/hash；配置了 `VITE_ADR_KROKI_ALLOWED_ORIGINS` 时只允许其中列出的来源。远程请求有 15 秒超时、拒绝重定向、仅接受 SVG 且上限 5MB。

### 评审契约

REVIEW.md 包含 frontmatter（`schema`、`contentHash`、可选 `target.path`、`generator`）、可见的 `## 消费约定`，以及按文档序编号的 fenced JSON 批注块。消费方先校验记录行号处的 `quote`；不匹配再按 `quote` + `prefix`/`suffix` 搜索；仍失败必须报 orphan，不得猜测。

### AI skill

The npm package ships a Claude Code skill at `skills/ai-doc-reviewer/SKILL.md`.
Install it into your user skills:

```bash
mkdir -p ~/.claude/skills
cp -R "$(npm root -g)/ai-doc-reviewer/skills/ai-doc-reviewer" ~/.claude/skills/
```

Or copy the folder into a project's `.claude/skills/`. Then ask your AI session
to open a Markdown document; the skill runs `ai-doc-reviewer open --json` and
returns the URL from the CLI without constructing it itself.

## 开发

要求 Node.js >= 22.13。

```bash
npm install
npm run dev        # 静态 Web 开发服务器
npm test           # 单元 / 集成测试
npm run build      # 类型检查 + Web 构建 + 服务端构建
npm run test:e2e   # Playwright 端到端测试（Chromium）
PW_ALL_BROWSERS=1 npx playwright test  # 追加 WebKit / Firefox（需先 npx playwright install webkit firefox）
```

## 范围

- 本版本不做：文件导出/另存为、跨机评审、TUI、Electron、文档变更后的自动重定位、评审状态机、内置 AI 调用。
- 验收记录：`docs/acceptance.md`。

## 许可

MIT
