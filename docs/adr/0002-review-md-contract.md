# REVIEW.md 采用本仓库自定契约，以两条判据验收

REVIEW.md 的字段名、顺序、frontmatter 与内嵌行为约定由本仓库定义并维护，不承诺与 anyi-doc-reviewer 1.3.1 逐字段兼容。设计上借鉴其 contentHash、行号区间、quote、prefix/suffix 与"把消费约定写进文件"的经验；验收以 §0 的两条判据为准。

**Consequences**: 现有 1.3.1 消费方若直接读取旧格式，需要适配本仓库契约；格式变更必须同步契约文档与验收测试。
