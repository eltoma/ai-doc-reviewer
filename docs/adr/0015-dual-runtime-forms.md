# 保留两种运行形态：静态 Web 与 CLI 本地服务，共享同一 UI

本期交付静态 Web 构建与 CLI 本地服务两种形态，渲染器与 UI 单源，文件 IO 通过 bridge 抽象分流：静态形态用 File/Clipboard API（单文件、拖拽、粘贴、可选目录），CLI 形态走本地 HTTP API（文件、目录、图片）。不实现 Electron。

**Consequences**: 需要 bridge 的双实现与两形态冒烟测试；静态形态的目录读取与相对图片能力受浏览器 API 限制，行为边界需在文档中写明。
