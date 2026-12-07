# 图表行级锚定只承诺可验证子集：PlantUML、Graphviz、Mermaid flowchart

图表行级定位按明确子集实现：PlantUML 用原生 `data-source-line`；Graphviz 通过预处理 DOT 源码注入含行号的稳定 `id` 再映射；Mermaid 仅 flowchart 通过解析器/源码解析映射到行。其余图类型与渲染器（Mermaid 非 flowchart、d2、excalidraw）一律按整块锚定，不追求行级。任何映射缺失或歧义都降级整块，绝不猜测。

**Supersedes**: ADR-0010。

**Consequences**: 每个子集渲染器需要独立的映射器与验收用例；新增渲染器默认块级，除非补齐映射器与测试。
