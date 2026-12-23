---
title: Nginx 502 排查：一次被 upstream 坑掉的深夜
date: 2026-11-28 01:40:00
categories: [运维笔记]
tags: [Nginx, 排障, Linux]
cover: https://picsum.photos/seed/nginx-debug/1600/700
excerpt: 502 不一定是后端挂了，也可能是 upstream 配置里的一个 keepalive 参数。
---

## 现象

凌晨两点，监控开始刷 502。`nginx -t` 一切正常，后端进程活着，日志里只有一句：

```text
upstream prematurely closed connection while reading response header from upstream
```

## 排查路径

1. `curl -v` 直连后端端口，响应正常 → 问题在 Nginx 与后端之间；
2. 看 `upstream` 配置，发现 `keepalive 32` 但后端是短连接服务；
3. 连接复用后，后端按自己的超时把连接关掉，Nginx 正好读到半截响应。

## 解决

把 `keepalive` 去掉，或者让后端支持长连接并保证超时大于 Nginx 的 `keepalive_timeout`：

```nginx
upstream app {
    server 127.0.0.1:8080;
    keepalive 32;
}

server {
    location / {
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_read_timeout 60s;
    }
}
```

改完 `nginx -s reload`，502 消失。

> 记住：连接复用的两端超时必须对齐，否则就是「看起来都正常，实际每次都翻车」。