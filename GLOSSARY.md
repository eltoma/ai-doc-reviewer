# AI 文档审查（ai-doc-reviewer）

在渲染后的 Markdown 文档上划词批注，并导出带防漂移锚点的 REVIEW.md，供下游 AI 把批注精确落回原文；工具本身不改写被评审文档。

## Language

**批注（Annotation）**:
一条绑定到被评审文档某段原文的评审记录，由类型、正文与锚点组成；增删改与导出都以它为单位。
_Avoid_: 评论、意见、comment

**锚点（Anchor）**:
把一条批注绑定回被评审文档原文的定位证据；原文未变时靠行号区间，原文已变时靠引用与上下文。
_Avoid_: 位置、坐标、position

**行级锚定（Line-level anchoring）**:
图表元素能可靠映射到源码行时，锚点取该元素对应的源码行或行区间。
_Avoid_: 元素级锚定、精确锚定

**块级锚定（Block-level anchoring）**:
无法映射到图表元素内部时，锚点覆盖整个图表或图片块的源码行区间。
_Avoid_: 整块锚定、粗粒度锚定

**选中文本（Selected text）**:
用户在渲染页实际划中的文字；仅用于展示与人工核对，不作为定位证据。
_Avoid_: quote、定位文本

**防漂移（Drift resistance）**:
锚点的设计目标：原文被修改后，消费方仍能凭引用与上下文恢复定位；工具本身不做自动重定位。
_Avoid_: 自动重定位、位置同步

**contentHash**:
被评审文档全文（换行归一化后）的 SHA-256 指纹；用于草稿隔离和版本提示，不单独作为定位依据。
_Avoid_: 文档哈希、checksum、fingerprint

**REVIEW.md**:
工具按固定契约生成的评审文本，本期通过复制交付；包含全文 contentHash、按文档序编号的批注以及给消费方的行为约定。
_Avoid_: 评审报告、review file

**消费方（Consumer）**:
读取 REVIEW.md 与被评审文档、并把批注落回原文的 AI 或人；文档变化后的重定位是消费方的职责。
_Avoid_: 下游 AI、用户

**orphan（孤儿批注）**:
消费方无法在原文中可靠定位的批注；必须显式报告为 orphan，禁止猜测位置。
_Avoid_: 丢失批注、未匹配批注

**草稿（Draft）**:
尚未导出、按 contentHash 隔离并可在重新打开同一文档时恢复的批注集合。
_Avoid_: 缓存、临时数据

**被评审文档（Reviewed document）**:
正在被批注的原始 Markdown 文件；工具对它只读，永不回写。
_Avoid_: 源文件、目标文件
