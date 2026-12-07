# ai-doc-reviewer

在渲染后的 Markdown 文档上划词批注，生成带防漂移锚点的 REVIEW.md，供消费方 AI 把每条意见精确落回原文。工具只读，不修改被评审文件。

## 状态

第一版开发中。

- 需求与契约：`docs/specs/first-version.md`（跟踪 issue [#1](https://github.com/eltoma/ai-doc-reviewer/issues/1)）
- 实施计划：`docs/plans/first-version.md`
- 术语：`GLOSSARY.md`
- 决策记录：`docs/adr/`

## AI skill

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

要求 Node.js >= 22。

```bash
npm install
npm run dev        # 启动静态 Web 开发服务器
npm test           # 单元测试
npm run build      # 类型检查 + 构建
npm run test:e2e   # Playwright 端到端测试
```

## 许可

MIT
