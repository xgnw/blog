---
title: 把 Halo 主题改成纯静态站
date: 2026-12-10 10:20:00
categories: [折腾记录]
tags: [Halo, 静态站点, 构建]
cover: https://picsum.photos/seed/halo-static/1600/700
excerpt: Halo 是 Java 写的动态博客系统，主题本身不能直接丢到 Netlify。这篇记录了把主题模板、配置和内容拆成静态构建的完整思路。
pinned: true
---

## 为什么要静态化

Halo 主题本质上是 Thymeleaf 模板包，渲染依赖 Halo 的 Java 后端。想把它部署到 Netlify、Vercel、Cloudflare Pages 这类纯静态托管平台，就要把「渲染」这一步从运行时搬到构建时。

改造后得到的站点结构是：

- **模板**：原封不动的 GitHub 风格 HTML，只是把 `th:*` 指令交给自己的渲染器执行；
- **内容**：Markdown + YAML，放在 `content/` 下，随时可以直接改；
- **数据**：构建时生成 `data/content.json`，前端 JS 读取它来画贡献图、标签云和搜索结果。

## 构建流程

```bash
npm install
npm run build     # 输出 dist/
npm run serve     # 本地预览
```

构建器做了三件事：

1. 展开 `<include>` / `<slot>` / `{{参数}}`，把 Halo 的模板组合语法还原成完整 HTML；
2. 执行 `th:each`、`th:if`、`th:text`、`th:href` 等指令，表达式里用到的 `#strings`、`#lists`、`#temporals` 也都实现了；
3. 生成首页、归档、分类、标签、文章、瞬间、图库、友链、关于和 404 页面。

> 静态化之后没有登录、点赞这些需要写接口的功能，它们会被安全降级；评论这块在项目里补了一套同域的轻量方案（Pages Functions + D1），具体见仓库 README。

## 一点取舍

贡献图原本是调用 Halo 的内容接口统计文章、瞬间、标签、分类和图库的发布时间。静态版把同一份数据在构建时导出成 JSON，前端逻辑一行没改，图表照样能画出来。

搜索同理：构建时生成 `data/search-index.json`，把原来的全文搜索接口换成前端打分排序。