---
title: Netlify、Vercel、Cloudflare Pages 到底选哪个
date: 2026-12-06 21:05:00
categories: [运维笔记]
tags: [部署, Netlify, Vercel, Cloudflare]
cover: https://picsum.photos/seed/deploy-compare/1600/700
excerpt: 三个平台都能一本正经地把 dist/ 托管出去，差别在免费额度、构建环境和国内访问速度。
---

## 一句话结论

如果你只是放一个博客，三个平台都能胜任。国内访问优先 Cloudflare Pages（配合自有域名）或 Vercel；追求构建简单、功能齐全选 Netlify。

| 平台 | 构建配置 | 免费带宽 | 备注 |
| --- | --- | --- | --- |
| Netlify | `netlify.toml` | 100 GB/月 | 表单、函数、重定向规则齐全 |
| Vercel | `vercel.json` | 100 GB/月 | 构建快，预览部署体验好 |
| Cloudflare Pages | 控制台或 `wrangler` | 不限（有公平使用条款） | 全球节点多，国内相对稳 |

## 三个平台的最小配置

项目里已经放好了三份配置文件，导入仓库后基本不用再填：

```toml
# netlify.toml
[build]
  command = "npm run build"
  publish = "dist"
```

```json
// vercel.json
{
  "buildCommand": "npm run build",
  "outputDirectory": "dist"
}
```

Cloudflare Pages 在控制台里填 `npm run build` 和 `dist` 即可，或者用 `wrangler.toml` 走 CLI。

## 几个容易踩的坑

- **Node 版本**：构建环境默认 Node 18/20，如果本地用了新语法，记得在平台里指定 `NODE_VERSION`。
- **404 页面**：三个平台都会自动读取根目录的 `404.html`，所以构建产物里必须有它。
- **尾部斜杠**：本项目生成的链接统一以 `/` 结尾，平台侧的「Pretty URLs」保持默认即可。