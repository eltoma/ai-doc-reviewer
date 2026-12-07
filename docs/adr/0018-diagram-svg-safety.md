# 图表 SVG 与本地 HTTP 接口按不可信输入处理

图表源码来自被评审文档，PlantUML / Graphviz / 远程 Kroki 的输出可以包含脚本、事件属性、`javascript:` 链接与外部引用。所有图表 SVG 在插入 DOM 前经 DOMPurify 清洗；Mermaid 配置 `htmlLabels: false`，以 SVG `<text>` 输出标签，因为 DOMPurify 会整体丢弃 `foreignObject` 内的 HTML。页面 HTML 响应附带 CSP（`script-src 'self' 'wasm-unsafe-eval'`，Graphviz 需要 WebAssembly），远程图表端点额外校验 http(s)、无凭据、无 query/hash、可选来源白名单、超时与大小上限。HTTP 服务在 Host 校验之外增加 Origin 校验，仅接受本机来源。

**Consequences**: 图表标签样式从 HTML 标签改为 SVG 文本，复杂 HTML 标签的排版能力下降；远程图表端点必须显式配置且不能带 query/hash。任一端点不满足约束时图表降级为源码块，不阻塞文档。token 与跨机仍按 ADR-0006 留待二期，本地只读接口可读取当前用户可读路径这一边界保持不变。
