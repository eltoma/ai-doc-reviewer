# REVIEW.md 以 Markdown 标题 + 每条一个 fenced JSON 块承载批注

每条批注由人类可读的标题（如 `## R1 · fix · lines 12–14`）和一个 fenced `review` JSON 对象组成；JSON 是权威数据，标题只是索引。这样多行 quote/comment 不需要 Markdown 转义，消费方与验收测试都能按固定 schema 解析，同时保留人读能力。

**Consequences**: 消费方必须解析 fenced JSON 块；字段变更需要同时更新 schema 版本与验收测试。
