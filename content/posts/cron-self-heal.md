---
title: 用 Cron + 脚本守住最后一公里
date: 2023-09-08 22:00:00
categories: [运维笔记]
tags: [Shell, 自动化, Linux]
cover: https://picsum.photos/seed/cron-script/1600/700
excerpt: 监控解决「知道出事了」，cron 脚本解决「出事之后自己先爬起来」。
---

## 一个最小的自愈脚本

```bash
#!/usr/bin/env bash
set -euo pipefail

if ! curl -fsS -m 5 http://127.0.0.1:8080/health > /dev/null; then
  echo "$(date -Is) health check failed, restarting" >> /var/log/self-heal.log
  systemctl restart my-app
fi
```

配到 crontab 里每分钟跑一次：

```cron
* * * * * /usr/local/bin/self-heal.sh
```

## 注意事项

- 脚本必须有超时，否则一次卡死会堆满进程；
- 重启要限流，否则后端起不来时会无限重启；
- 所有动作都要写日志，不然下次排障还是两眼一黑。

这套东西不优雅，但在小规模服务上非常好用。