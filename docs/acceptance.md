# v0.1.0 验收记录

日期：2026-12-08
规格：`docs/specs/first-version.md`（issue [#1](https://github.com/eltoma/ai-doc-reviewer/issues/1)）
计划：`docs/plans/first-version.md`

> **状态：第二轮独立复验 PASS（0.1.0 可合并，发布仍待维护者批准）。** 首轮独立验收 FAIL 的 B1–B5 已修复；第二轮独立验收/评审发现的 B4 内层行级锚点、Mermaid 平行边错误映射、CLI 注册孤儿/重复实例、WebKit select 触摸目标等亦已修复。第二轮独立验收结论为 PASS，独立评审结论为 READY TO MERGE；唯一新 minor（失效加载后“加载中…”残留）已在报告后修复，并由新增的确定性 Chromium/WebKit/Firefox E2E 覆盖。真实 AI 定位冒烟、真机与 Windows/Linux 行为仍为 CANNOT VERIFY。`npm publish` 未执行。

## 自动化验收

| 项 | 命令 | 结果 |
|---|---|---|
| 单元 / 集成 | `npm test` | 111 passed / 24 files（第二轮修复后） |
| 端到端（Chromium） | `npm run test:e2e` | 23 passed（含 stale/busy 回归） |
| 端到端（WebKit） | `PW_ALL_BROWSERS=1 … --project=webkit` | 20 passed / 3 skipped（剪贴板读取受限） |
| 端到端（Firefox） | `PW_ALL_BROWSERS=1 … --project=firefox` | 20 passed / 3 skipped（剪贴板读取受限） |
| 构建 | `npm run build` | passed |
| CLI 打包内容 | `npm pack` + `tar -tzf` | 6.6MB，462 entries；bin/dist/dist-server/skills/README/LICENSE 均在包内 |
| 临时安装冒烟 | 安装 tarball 后 `--version` + `open --json` | 0.1.0；health/file API 正常；stop 正常 |

## 第二轮独立复验

独立会话分别对 PR #27 HEAD `0ba461c`（实际复验 HEAD `0f9287b`，增量仅为 SIGCONT 容错）完成复验：

- 独立验收：**PASS**。B4 部分映射内层点击为 L3–11 整块；Mermaid 平行边映射 L5/L6/L7 且第二条 quote 正确；CLI 注册失败/锁占用/并发/SIGSTOP/不可验证 PID 五类场景通过；三浏览器 E2E 60 passed / 6 skipped（剪贴板限制）；temp install 冒烟通过。
- 独立评审：**READY TO MERGE**。上轮 2 blocker、1 major 与 8 项 minor 均复验通过；唯一新问题为 stale 加载失效后 busy 残留（报告后已修，并补确定性 Chromium E2E 回归）。
- 增量独立复审：**READY TO MERGE**（`0f9287b...d55013f`，真实 Chromium A/B 复现确认 busy 不再残留；后续测试提交补上自动化覆盖）。
- 残余未验证：真实 AI 消费方定位冒烟、真机 iOS/Android、Windows/Linux CLI、运行期 http.Server error 注入。
- 残余已接受风险：PlantUML partial 徽标口径（无错误锚点）、SVG `<a>`/`@import` 外链（CSP/需用户点击）、Mermaid 平行边依赖固定版本 DOM 顺序、端口 bind 竞争理论窗口。

## 覆盖矩阵

- **契约**：锚点四件套、contentHash 规范化、REVIEW.md 生成/排序/重编号、草稿 schema、参考定位器；fixtures 覆盖未改、位移、删除、重复与歧义。
- **复制**：有批注、零批注、Clipboard API 失败时的手动对话框；目录模式逐文件复制与 `target.path`。
- **输入形态**：静态单文件/拖拽/粘贴/目录选择；CLI 服务 `?path=` / `?dir=`。
- **目录**：懒加载文件树、嵌套目录、大纲、逐文件草稿与复制；空目录提示。
- **图表**：mermaid、graphviz、plantuml 本地渲染；PlantUML/Graphviz/Mermaid flowchart 行级锚定；部分映射整体降级块级（内层元素不再产生行级锚点）；Mermaid 平行边按 DOM/源码顺序映射，数量不一致时降级；失败降级源码块；d2/excalidraw 端点 fail-closed。
- **图片**：服务端相对图片解析、静态目录 blob URL、块级批注按钮。
- **移动端**：390×844、844×390、768×1024；底部索引签、72vh 抽屉、气泡不抢焦点、38px 触摸目标（含 select）、无横向滚动、Escape 关闭抽屉、图片长按抑制。
- **CLI**：open（文件/目录）、serve、status、stop、restart、doctor、`--json` 信封与稳定错误码、单实例复用、注册闭环（注册失败不留孤儿）、PID/启动时间身份校验、SIGSTOP 实例可停止、无法验证的存活实例保留注册并报错。
- **安全**：图表 SVG DOMPurify 清洗、页面 CSP、Host/Origin 校验、Kroki 端点 fail-closed、远程图片不发起请求。
- **交互**：侧栏卡片 hover 虚线连到原文；点已批注图表元素跳转卡片；行号/块级标记取最具体载体。
- **AI skill**：`open --json` 调用契约、URL 不自行拼接、错误码说明。

## 未覆盖 / 后续

- 跨机评审、TUI、Electron、文件导出为本期明确不做（见 ADR-0005/0006/0007）。
- 远程图表端点未在验收中配置；端点校验由单测覆盖，默认关闭。
- WebKit / Firefox 的剪贴板读取对自动化不可见，复制内容由 Chromium 与手动复制回退路径覆盖。
- 真实 AI 定位冒烟未纳入自动化；参考定位器按消费约定覆盖判据②。
- Shiki 当前使用完整 bundle，打包体积 6.3MB（448 个资源 chunk）；后续可改为按需语言/主题导入以减小安装体积。
- `npm publish` 尚未执行，需维护者显式批准。

## 发布检查

- [x] MIT LICENSE，版权人 `eltoma`
- [x] 包名 `ai-doc-reviewer` 当前在 npm 可用
- [x] 版本 `0.1.0`
- [x] Node >= 22.13（本机 Node 24.14 验证；engines 约束）
- [x] Chromium / WebKit / Firefox Playwright E2E（非真机）
- [ ] 真机 iOS Safari 16+ / Android Chrome / Edge / Safari
- [ ] 规格 §14 真实 AI 定位冒烟
- [ ] `npm publish`（待批准）
