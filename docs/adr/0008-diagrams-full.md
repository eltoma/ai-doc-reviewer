# 图表按 P0 全量渲染，本地优先、远程外发 fail-closed

本期实现 mermaid、graphviz/dot、plantuml/puml 的本地 SVG 渲染；d2/excalidraw 仅在显式配置内部 kroki 端点且用户开启"远程图表"开关时才外发，二者缺一即保持源码块。端点校验 fail-closed：非 http(s)、带凭据或不在允许范围一律拒绝；渲染失败降级为源码块，不阻塞其他内容。

**Consequences**: plantuml 会引入约 5MB 的独立懒加载 chunk；远程请求属于数据外发，默认关闭且需逐会话开启。
