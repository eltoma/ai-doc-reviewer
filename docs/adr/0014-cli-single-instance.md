# CLI 采用单实例后台服务并默认复用

`open <path>` 在已有实例时复用，否则后台启动服务并立即返回 URL（支持 `--json`）；`serve` 前台运行；`status/stop/restart` 管理实例；默认端口 1223，占用时顺序重试。理由是 AI skill 必须用一条命令拿到可点击 URL，前台阻塞模型无法满足，而每次 open 独立实例会让 URL 与文件状态不稳定。

**Consequences**: 需要实例注册表、stale 清理与信号处理；本期只绑 127.0.0.1，不引入 token/跨机。
