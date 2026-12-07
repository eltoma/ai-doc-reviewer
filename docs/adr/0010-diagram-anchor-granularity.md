---
status: superseded by ADR-0011
---

# 图表锚定按渲染器能力分级：PlantUML 行级，其余块级

图表不再一律锚定整块。渲染器在 SVG 元素上提供源码行号时（PlantUML 开启 svginteractive 后 `<g>` 带 `data-source-line`），点击/选中元素锚定到对应源码行；元素跨行则取行区间。未提供该元数据的渲染器（Mermaid、Graphviz、d2/excalidraw）自动降级为整个图表块的整行区间。契约不变：仍是 lines + quote，消费方无需区分图表与文本。

**Consequences**: 需要为每个渲染器维护能力矩阵与降级测试；PlantUML 渲染必须启用 svginteractive，并验证 TeaVM 产物保留该属性。
