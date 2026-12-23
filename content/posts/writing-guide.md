---
title: 写作约定：Front Matter 字段说明
date: 2024-10-20 20:10:00
categories: [使用说明]
tags: [Markdown, 使用说明]
cover: https://picsum.photos/seed/frontmatter/1600/700
excerpt: 文章和页面都放在 content/ 下，用 Markdown + Front Matter 描述元信息，字段和 Halo 后台一一对应。
---

## 文章

文件放在 `content/posts/`，文件名就是 URL 的一部分（`/posts/<文件名>/`）。

```yaml
---
title: 文章标题
date: 2026-10-20 20:10:00
categories: [分类 A, 分类 B]
tags: [标签 1, 标签 2]
cover: https://example.com/cover.jpg
excerpt: 首页卡片和搜索结果里显示的摘要
pinned: false
---
```

- `date` 决定排序，也决定归档的年份分组；
- `categories` / `tags` 会自动创建对应的分类页和标签页，不需要额外配置；
- `cover` 留空时文章头部不显示封面；
- `pinned: true` 会让文章排到文章列表最前面。

## 页面

文件放在 `content/pages/`，默认使用 `page.html` 模板，路径是 `/<slug>/`：

```yaml
---
title: 关于
slug: about
template: page.html
---
```

`slug` 为 `about` 时，页面会自动套用主题的「关于」布局（技能、建站历程、十年之约、联系方式等，都在 `site.yaml` 的 `theme.about` 里配置）。

## 瞬间与图库

`content/data/moments.json` 和 `content/data/photos.json` 是数组，结构尽量贴近 Halo 插件导出的字段，方便以后迁移。

## 友链

`content/data/links.json` 按分组组织：

```json
[
  {
    "name": "朋友们",
    "links": [
      { "name": "Halo", "url": "https://halo.run", "logo": "", "description": "Halo 官网" }
    ]
  }
]
```