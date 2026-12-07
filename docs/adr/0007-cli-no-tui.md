# 本期只实现 CLI 与 Web UI，不做 TUI

第一版保留 CLI 子命令（open/serve/status/stop/restart/doctor 等）与 Web UI，不实现 TUI。实例与文件管理通过 `--json` 输出和 Web UI 完成。理由是 TUI 不服务两条成败判据，且终端表格交互的维护成本高。

**TODO**: TUI 可在 CLI 稳定后基于同一实例管理 API 后续实现。
