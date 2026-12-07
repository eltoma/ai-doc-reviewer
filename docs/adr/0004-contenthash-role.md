# contentHash 只作版本提示与草稿 key，不作定位权威

REVIEW.md 中的 contentHash 用于文档版本提示与草稿隔离 key；消费方必须先校验记录行号处的 quote，匹配才按行号落位，不匹配再按 quote + prefix/suffix 搜索，仍失败则报 orphan。理由是全局 hash 全有或全无：文档任何一处无关改动都会让所有批注失去精确路径，而逐条 quote 校验更稳。

**Consequences**: 消费协议与验收测试不以 hash 一致作为定位正确的前提；草稿 key 仍依赖跨机可用的哈希计算（含非 secure context 的降级路径）。
