---
title: GitHub Actions 自动构建并部署静态站
date: 2025-11-15 09:30:00
categories: [折腾记录]
tags: [GitHub, 自动化, CI]
cover: https://picsum.photos/seed/gh-actions/1600/700
excerpt: 用一份 workflow 同时兼容三个平台：构建产物推送到 Pages 分支，或者交给平台自己的构建。
---

## 思路

静态站的好处是构建结果就是一个目录，CI 里只需要 `npm ci && npm run build`，剩下的交给平台。

## 推送到 GitHub Pages 的写法

```yaml
name: Deploy

on:
  push:
    branches: [main]

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - run: npm ci
      - run: npm run build
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist
```

## 三个平台的差异

- **Netlify / Vercel**：仓库连上去之后平台自己构建，CI 只负责跑测试；
- **Cloudflare Pages**：可以用 `wrangler pages deploy dist` 在 Actions 里直接推；
- **GitHub Pages**：需要额外的 Pages 权限与 `deploy` job。

不管哪种方式，`dist/` 都是唯一产物，这点让迁移成本非常低。