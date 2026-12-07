# 本期不实现跨机评审模式

第一版服务只监听 127.0.0.1，不提供 `--host 0.0.0.0`、局域网 token 与跨机复制降级；跨机评审留作 TODO。理由是本期以单机闭环为交付目标，跨机引入 token、安全边界与非 secure context 的复制问题，收益与当前阶段不匹配。

**TODO**（恢复跨机时补）：host 绑定与 token 默认开启、局域网 URL 打印、静态资源与 API 的 token 校验、非 secure context 的复制降级。
