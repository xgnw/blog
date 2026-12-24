# xgnw-blog

把 [halo-theme-github](https://github.com/dengchuanfu/halo-theme-github)（Halo 2 的 GitHub 风格主题）改造成**纯静态站点**，一次构建，可直接部署到 Netlify / Vercel / Cloudflare Pages，不需要 Halo 服务端、不需要 Java、不需要数据库。

构建产物 `dist/` 是纯 HTML + JS + CSS + JSON，任何静态托管都能跑。

## 为什么不能直接把原主题丢上去

原主题是 Halo 的 Thymeleaf 模板：页面由 Halo 后端渲染，前端还会调用 `/apis/api.content.halo.run/...`、`api.moment.halo.run`、`api.photo.halo.run`、`/trackers/upvote`、搜索接口等。静态托管上这些接口都不存在，页面会白屏或缺数据。

所以这里改了两处：

1. **模板在构建时渲染**：`tools/` 里实现了一个精简的 Thymeleaf 子集（`<include>` / `<slot>` / `{{参数}}` / `th:each` / `th:if` / `th:text` / `th:attr` / `@{...}` / `${...}` / `#strings` 等），把 `theme/templates/*.html` 在 Node 里跑成静态 HTML。
2. **前端接口换成静态数据**：`theme/js/static-api.ts` 拦截主题原有的 `fetch('/apis/...')`，改从构建生成的 `data/content.json`、`data/search-index.json` 读数据。贡献图、站点动态、标签云、搜索、分类/标签列表因此都还在。

主题本身的 HTML/CSS/JS 几乎没动，视觉与原主题一致。

## 快速开始

```bash
npm install
npm run dev      # 构建 + 本地预览 http://localhost:4321（带 --watch 可自动重建）
npm run build    # 只构建，产物在 dist/
npm run serve    # 用 serve 起一个静态服务器预览 dist/
```

命令行方式要求 Node 18+（推荐 20）。

## 桌面客户端

现在的客户端叫**星阁（Xignew）**，在 `desktop-tauri/`（Tauri 2，单个 exe，约 3.5 MB）。写成文章、页面、瞬间、图库、友链、评论都能在界面里改，「构建与部署」页三步走：

- **构建站点**：把 `content/` + `theme/` 渲染成 `dist/`，约 2 秒，不联网。
- **本地预览**：本机起静态服务并用浏览器打开，不影响线上。
- **推送到 GitHub**：把工作区改动提交并推送到 `github.com/xgnw/blog`；线上是 Git 集成构建，推送完等 Cloudflare 跑完构建就上线，不需要再手动传 `dist`。

用法见 `desktop-tauri/README.md`。更早的 Electron 版还在 `desktop/`，可以打开、能构建，但发布请统一走「推送到 GitHub」。

客户端可以管理：站点信息、菜单与图标、侧栏社交图标、页脚显示顺序（拖拽 / ↑↓ 调整后写回 `content/site.yaml` 的 `theme.footer.order`）、侧栏站点路牌（牌头 / 站点名 / 副标题 / 链接 / 头像，可增删排序）、在线状态 emoji 选择器（带气泡预览）等。

星阁自带界面，用系统里的 Node 18+ 跑构建和 `tools/deploy.mjs`（git 推送）；找不到会自动在常见安装目录和其它盘符里找，也可以在 `%APPDATA%\Xignew\config.json` 里用 `node_path` / `git_exe` 指定。

## 目录结构

```
content/                  内容（等价于 Halo 后台里写的东西）
  site.yaml               站点信息 + 主题设置 + 菜单 + 分页 + 评论
  posts/*.md              文章
  pages/*.md              独立页面（about、留言板等）
  data/moments.json       瞬间
  data/photos.json        图库影集
  data/links.json         友链
public/                   原样复制到 dist/ 根（头像、_headers、_redirects 等）
theme/
  templates/              原主题模板（只改了极小部分，见下）
  css/  js/  assets/      原主题样式、脚本、图片
  settings.yaml           原主题的设置项定义（作为主题默认值）
tools/
  expr.mjs                Thymeleaf 表达式求值
  render.mjs              模板 include/slot 展开 + th:* 处理
  content.mjs             内容 → Halo 形状的数据对象
  build.mjs               构建主流程（页面路由、打包、sitemap、rss）
  check.mjs               构建后自检（残留 th: / {{}} / <halo:）
  dev.mjs                 本地预览服务器
functions/api/            Pages Functions：comments.js（评论）、visit.js（访问统计）
comments/                 D1 建表脚本（schema.sql 评论、visits.sql 访问统计）
desktop/                  Electron 客户端（管理内容 / 构建 / 部署）
dist/                     构建产物（可直接发布）
```

## 写内容

### 文章 `content/posts/*.md`

文件名即 URL slug（`hello-world.md` → `/hello-world.html`）。Front matter 支持：

```yaml
---
title: 文章标题
date: 2026-12-01 10:00:00
categories: [运维笔记]        # 对应 site.yaml 里 taxonomy 的 name
tags: [Nginx, 排障]
description: 列表页和搜索里显示的摘要
cover: https://example.com/cover.jpg   # 可选，有封面时归档页显示卡片
draft: false                 # true 则跳过
---
```

正文是标准 Markdown。

### 独立页面 `content/pages/*.md`

```yaml
---
title: 关于
slug: about                  # 输出到 /about/
template: page               # 可选
---
```

### 瞬间 / 图库 / 友链

- `content/data/moments.json`：`[{ "content": "...", "date": "2026-12-01", "images": [] }]`
- `content/data/photos.json`：`[{ "name": "旅途", "slug": "travel", "description": "...", "date": "2026-11-01", "photos": [{ "name": "...", "url": "..." }] }]`
  - `slug` 决定影集目录 `/photos/travel/`，不填就按 `name` 生成；中文名建议显式给 slug。
- `content/data/links.json`：`[{ "name": "朋友们", "links": [{ "name": "Halo", "url": "...", "description": "..." }] }]`

### 站点与主题配置 `content/site.yaml`

字段和 Halo 主题设置一一对应（`theme.basic`、`theme.sidebar`、`theme.about`、`theme.footer` …），没写的项回落到 `theme/settings.yaml` 的默认值。菜单、分页条数、评论开关也在这里。

分类/标签的描述、标签色写在 `taxonomy` 下：

```yaml
taxonomy:
  categories:
    - name: 运维笔记
      slug: ops              # 影响 URL：/categories/ops/
      description: 服务器与排障记录
```

## 部署

三个平台的产物完全相同，都是 `dist/`。当前线上跑在 **Cloudflare Pages** 上，**直连 GitHub 仓库 [`xgnw/blog`](https://github.com/xgnw/blog) 自动构建**：推送 `main` 就上线，不用再手动传 `dist`。

- 线上地址：**https://blog.432600.xyz**
- 预览地址：`https://<deployment-id>.xgnw-blog.pages.dev`

### 线上部署实况

| 项目 | 值 |
| --- | --- |
| 平台 | Cloudflare Pages（Git 集成） |
| 项目名 | `xgnw-blog` |
| 代码来源 | `github.com/xgnw/blog`，生产分支 `main` |
| 自定义域名 | `https://blog.432600.xyz` |
| 预览域名 | `https://<deployment-id>.xgnw-blog.pages.dev` |
| 构建命令 | `npm run build`（= `node tools/build.mjs`） |
| 输出目录 | `dist`（`wrangler.toml` → `pages_build_output_dir = "dist"`） |
| 构建环境变量 | `NODE_VERSION=20`（已在项目里设好，无需手工加） |
| 兼容日期 | `compatibility_date = "2026-01-01"` |
| Pages Functions | `functions/api/comments.js`、`functions/api/visit.js`、`functions/_middleware.js`（`.html` 地址直出） |
| D1 数据库 | `Gblog`（`72c39686-5340-48ac-8a06-c480c913aea3`），binding `Gblog`（旧库 `halo-comments` 保留作冷备份，不再被项目引用） |
| 缓存 / 安全头 | `public/_headers` → `dist/_headers` |
| 旧链接重定向 | `public/_redirects` → `/archives/:name`、`/posts/:name/` 一律 301 到 `/:name.html` |
| 404 | `dist/404.html`（由 `theme/templates/404.html` 构建，与其他页同一套页脚） |

#### 文章地址为什么能带 `.html`

本站文章地址就是 `/<slug>.html`，但 Cloudflare Pages 默认会把 `/foo.html` **308 重定向**到 `/foo`（它把这叫「美化 URL」）。这个开关在面板里叫 HTML handling，但**通过 API 读写会被静默忽略**（`GET` 项目接口根本不返回该字段，`PATCH` 回 success 也不生效，换新部署同样无效），所以只能从代码层兜住：

- `functions/_middleware.js` 拦截所有以 `.html` 结尾的请求：先直接取静态资源，若 Pages 返回 3xx，就取重定向目标的内容，再以 **200** 原样吐出，浏览器地址栏保持 `xxx.html`。
- 非 `.html` 请求一律 `next()`，静态资源和 `/api/*` 行为不变，代价只是这些请求多进一层 Functions。
- 响应头带 `X-Html-Passthrough: 1`，线上自检看到它就知道中间件在工作。
- 旧地址仍然由 `_redirects` 先 301 到 `/:name.html`，再由中间件 200 直出，所以老链接一步到位、不绕圈。

**迁移进度（2026-12-23）**

- 已完成：项目 `xgnw-blog` 已创建并连上 `github.com/xgnw/blog`；`NODE_VERSION=20`、D1 `Gblog` 绑定已写入；Git 构建已跑通（deployment `5a4be0c3`），`https://xgnw-blog.pages.dev` 内容、`/api/comments`、`/api/visit` 全部正常，历史评论与访问数随 D1 一起沿用。
- 已完成（同日晚）：D1 从 `halo-comments` 迁到新建的 `Gblog`（`72c39686-5340-48ac-8a06-c480c913aea3`）——表结构按 `comments/schema.sql`、`comments/visits.sql` 重建，`comments` / `visits` / `visit_log` 三张表数据全量复制，绑定名同步改成 `Gblog`（代码 `env.Gblog`、`wrangler.toml`、面板绑定一致），旧库保留作冷备份。
- 待完成：DNS 两条记录（见下面第 4 步和第「旧站迁移」第 1 步）。`blog` 已挂在 `xgnw-blog` 上、`old` 已挂在 `halo-theme-github-static` 上，都在等 DNS 指过来；`a.432600.xyz` 暂时仍绑在旧项目，等 `old` 通后再摘。

### 首次接入：新建项目并连仓库

1. Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**，授权 GitHub 后选 `xgnw/blog`。
2. 构建设置：Framework preset 选 **None**，Build command 填 `npm run build`，Build output directory 填 `dist`，环境变量加一条 `NODE_VERSION=20`（本项目已加好）。
3. **Settings → Functions → D1 database bindings**：Variable name 填 `Gblog`，选 `Gblog`（变量名和库名一致；代码里读的是 `env.Gblog`）。**Git 构建只认面板里的绑定**，`wrangler.toml` 里的 `[[d1_databases]]` 只在下面「wrangler 直传」时生效；不绑的话评论和访问统计都会报错。
4. **Custom domains** → Set up a custom domain → `blog.432600.xyz`。若 `432600.xyz` 的 DNS 也在 Cloudflare：加一条 `CNAME  blog  →  xgnw-blog.pages.dev`（开橙色云）。**注意**：如果 `blog` 这个主机名以前给别的应用用过（DNS 里已有 `blog` 记录、指向别处），Cloudflare 不会自动改它，必须把那条旧记录的内容改成 `xgnw-blog.pages.dev`，否则域名一直停在 pending、打开的还是旧应用。
5. 首次构建成功后，wrangler 直传方式依然可用（`wrangler.toml` 里的 `name` / D1 已按新项目名写好）。

### 旧站迁移（保留，不删）

旧的 Pages 项目是 `halo-theme-github-static`，旧域名 `a.432600.xyz`。改名为 `old.432600.xyz`、`a` 停用但解析不删，按顺序做：

1. 旧项目 **Custom domains** → 添加 `old.432600.xyz`，DNS 加 `CNAME  old  →  halo-theme-github-static.pages.dev`。
2. 打开 `https://old.432600.xyz` 确认看到旧站内容。
3. 回旧项目，把 `a.432600.xyz` 这条自定义域名**删除绑定**；**DNS 里的 `a` 记录保持原样不删**（只是不再指向任何 Pages 项目，将来要恢复重新加绑定即可）。
4. 旧项目本体、旧 D1 库（含历史评论 / 访问数据）都不动，随时可以回滚。

> 顺序很重要：先让 `old` 能用，再摘 `a`，不然中间会有一段两个域名都打不开。

### 每次发版流程

```bash
# 1. 把改动提交并推上去，Cloudflare 自动构建（1 分钟左右）
git add -A && git commit -m "..." && git push origin main
```

本地想先看成品：`npm run build` 后用 `npm run serve`（`dist`，端口 4321）。

需要绕过 Git、直接从本机推 `dist` 时（应急）：

```bash
npm run build
npx wrangler pages deploy dist --branch main --commit-dirty=true
```

本机没有全局 Node 时，用仓库内置的那份：

```bash
node node_modules/wrangler/bin/wrangler.js pages deploy dist --branch main --commit-dirty=true
```

部署成功后先访问 `<deployment-id>.xgnw-blog.pages.dev` 验证，再看自定义域名。自定义域名若还是旧内容，是 Cloudflare 边缘缓存，加随机参数访问一次即可（`https://blog.432600.xyz/?v=1`）。

### Netlify

连接仓库即可，`netlify.toml` 已声明构建命令、发布目录、缓存头和 `/archives/:name`、`/posts/:name/` → `/:name.html` 301。命令行：

```bash
npm run build
npx netlify deploy --prod --dir=dist
```

### Vercel

导入仓库，`vercel.json` 已声明 `buildCommand`、`outputDirectory: dist`、`trailingSlash: true` 和重定向。命令行：

```bash
npm run build
npx vercel deploy --prod
```

> 三个平台都自带 404 处理：根目录的 `404.html` 会被识别为自定义错误页。文章/影集地址统一带尾斜杠，务必保留 `trailingSlash` 类配置，否则子路径资源会 404。

## 与原 Halo 主题的差异

静态化之后有些服务端能力没法保留，处理方式如下：

| 原功能 | 静态站处理 |
| --- | --- |
| 评论 `<halo:comment>` | 换成自带评论（Pages Functions + D1，见下文「评论」一节），也可切回 giscus |
| 点赞 `/trackers/upvote` | 只展示统计数字，不提供点击 |
| 阅读量 | 自带 `/api/visit` + D1 实时统计（同 IP 同页每天只计一次），侧栏显示全站总数、列表页显示单篇 |
| 登录态、`sec:authorize`、通知、发布菜单 | 构建时整块移除 |
| 插件片段（`~{plugin:personalassets:...}`） | 移除，个人资产页不生成 |
| 留言板 | 默认不生成；需要就复制一份独立页模板 |
| 文章搜索 | 改用构建时生成的 `data/search-index.json`，本地打分（标题 6 / 摘要 3 / 正文 1） |
| 图库相册链接 | 由 `/photos?group=xxx` 改成 `/photos/<slug>/` |
| 分页 | 归档分页为真实静态页 `/archives/page/2/`；分类/标签/瞬间分页在客户端完成 |

主题模板只改了两处：`photos.html` 的相册链接规则，以及新增的 `templates/404.html`。

## 评论

评论默认是**自带的**，不依赖 GitHub、不需要装任何第三方应用：接口是同域的 `/api/comments`（`functions/api/comments.js`，Cloudflare Pages Functions），数据存在 D1 里，前端在 `theme/js/comments.ts`。

首次部署需要两步（本仓库已经配好，换账号/换项目时照做）：

```bash
# 1. 建库（记下返回的 database_id，填进根目录 wrangler.toml 的 [[d1_databases]]）
npx wrangler d1 create Gblog

# 2. 建表
npx wrangler d1 execute Gblog --remote --file comments/schema.sql
```

之后部署要带上 Functions，用**不带目录参数**的命令（它读 `wrangler.toml` 的 `pages_build_output_dir` 并把 `functions/` 一起打包）：

```bash
npm run build
npx wrangler pages deploy --branch main
```

本地预览评论要用 `npx wrangler pages dev dist`（`npm run dev` 只有静态服务器，没有 Functions，评论区会显示加载失败）。

防护是轻量级的：昵称 1–24 字、内容 1–1000 字、同一 IP 30 秒只能发一条、蜜罐字段拦机器人；没有登录和审核后台，`comments` 表里有 `hidden` 字段，想删某条直接：

```bash
npx wrangler d1 execute Gblog --remote --command "UPDATE comments SET hidden = 1 WHERE id = 12"
```

### 想换成 giscus

`content/site.yaml` 里把 `provider` 改成 `giscus`，补上 `repo` / `repoId` / `category` / `categoryId`（在 [giscus.app](https://giscus.app/zh-CN) 填仓库名就能生成），重新构建即可；原来的 builtin 代码不参与。

## 访问统计

同样是自带的，不接第三方统计（不蒜子 / Umami / GA 都没装）：

| 接口 | 说明 |
| --- | --- |
| `POST /api/visit` | 记录一次访问，body `{ "path": "/xxx.html" }`，返回该页与全站计数 |
| `GET /api/visit?paths=/a,/b` | 只读查询，最多 200 个路径 |

- 数据在 D1 的 `visits`（path → count）和 `visit_log`（`day + path + ip_hash` 主键）两张表，建表语句见 `comments/visits.sql`。
- 去重：同一 IP 对同一页面**每天只计一次**，按北京时间（UTC+8）切天；IP 只存 `SHA-256(salt + ip)` 哈希，不落明文（salts 用环境变量 `IP_SALT`）。
- 前端在 `theme/js/main.ts` 的 `setupVisitStats()`：`[data-visit-total]` 是侧栏全站数，`[data-visit-path]` 是列表页单篇数；`sessionStorage` 保证一次会话只上报一次。

评论数同理：`GET /api/comments?counts=1` 返回 `{ total, paths }`（只统计 `hidden = 0`），前端 `setupCommentStats()` + 发表成功后 `bumpGlobalCommentCount()` 即时 +1。

直接查线上数据：

```bash
npx wrangler d1 execute Gblog --remote --command "SELECT path, count FROM visits ORDER BY count DESC"
```

## 改主题样式 / 脚本

- 样式在 `theme/css/*.css`，脚本在 `theme/js/*.ts`，构建时用 esbuild 打包成 `dist/assets/{main,index,post,business,sponsor}.js|css`，模板里的 `./js/main.ts` 在渲染时会自动映射到 `/assets/main.js`。
- 改完执行 `npm run build`；`node tools/check.mjs` 会提示模板里是否有没被渲染掉的 `th:`、`{{}}`、`<halo:`。
- 需要新的 Halo 标签支持时，改 `tools/render.mjs` 与 `tools/expr.mjs`，两者都是纯字符串/DOM 处理，不依赖 cheerio 之外的运行时。

### 侧栏站点路牌

首页左栏「更多信息」区第一块是站点路牌（`.sidebar-locnav`），和「恩爱计时 / 站点标签 / 站点分类」同一套分区块样式。数据在 `content/site.yaml` 的 `theme.sidebar.signpost` 下：

```yaml
theme:
  sidebar:
    signpost:
      enabled: true
      locations:
        - { text: 我在武汉很想你, name: 爸比娃娃的自留地, sub: 主站 · 记录生活灵感, url: https://888333.xyz/, avatar: "" }
```

字段：`text` 牌头 / `name` 站点名 / `sub` 副标题（空则隐藏）/ `url` 链接（空则不可点）/ `avatar` 头像（空则隐藏）。切换逻辑在 `theme/js/main.ts` 的 `setupLocationSignage()`，桌面客户端「站点设置」里也能直接改（含增删排序）。

### 侧栏社交图标

侧栏头像名字下方是一排 28×28 的社交图标（`.profile-social`，18px 单色线性图标，悬停变主题蓝并带浅灰底，和整站 GitHub 风一致）。数据在 `content/site.yaml` 的 `theme.basic.social_links`：

```yaml
theme:
  basic:
    social_links:
      - { icon: octicon:mark-github-16, label: GitHub, url: https://github.com/xgnw }
      - { icon: octicon:mail-16, label: 邮箱, url: mailto:admin@432600.xyz }
      - { icon: octicon:rss-16, label: RSS, url: /rss.xml }
```

字段：`icon` 图标名（**必须在本站离线图标包内**，否则显示空白）/ `label` 鼠标悬停显示的名称 / `url` 链接（`http(s)` 开头会新窗口打开）。原来那三行文字资料（工作室 / 城市 / 邮箱，`theme.basic.profile_meta`）已经并入这块，旧配置以注释形式保留在 `site.yaml` 里，取消注释即可恢复。桌面客户端「站点设置 → 社交图标」可增删排序。
### 顶栏菜单的自适应

顶栏是「Logo + 标题 + 导航 + 工具按钮」一行排开的 flex 布局，菜单项一多，笔记本宽度（尤其 125%/150% 缩放后 1200–1366 的可视宽度）就会把最后几项挤出可视区，只露出半个图标，看起来像图标坏了。规则按宽度逐级让位，`theme/css/main.css` 里搜「顶栏工具按钮一律不参与挤压」即可找到：

| 宽度 | 行为 |
| --- | --- |
| > 1440 | 全部保留：11 个菜单项 + 搜索 + 天气 + 时间 + 主题按钮 |
| ≤ 1440 | 导航内边距 12→10px、间隙归零，先靠密度省出空间 |
| ≤ 1320 | 收起时间胶囊（和系统任务栏重复），导航仍带文字 |
| ≤ 1120 | 再收起天气胶囊 |
| 721–1000 | 导航转纯图标（文字保留在 DOM 里供读屏，悬停有 `title` 提示） |
| ≤ 720 | 原来的汉堡菜单形态 |

另外 `.search-box / .weather-widget / .header-clock / .header-actions / .menu-toggle` 都加了 `flex: 0 0 auto`，任何宽度下都不会被压成一条缝。想换让位顺序（比如保留时间、先收起天气），把这两个 `@media` 块里的 `display: none` 互换即可。

## 配套的 Hexo / Hugo 主题

同一套界面和功能已经移植成两个能独立使用的主题，**各自单独一个仓库**，不在本仓库内：

| 仓库 | 说明 |
| --- | --- |
| [`hexo-theme-github`](https://github.com/xgnw/hexo-theme-github) | Hexo 主题，自带 generator 生成 `/archives/`、`/tags/`、`/categories/`、`/characters/`、`404.html` 和 `/data/*.json`，不依赖 `hexo-generator-*` 插件 |
| [`hugo-theme-github`](https://github.com/xgnw/hugo-theme-github) | Hugo 主题（0.120+），`layouts/partials/publish-data.html` 用 `resources.FromString` 在构建时写出 `/data/content.json`、`/data/search-index.json` |

两套主题的安装、配置字段、菜单/图标规则、页脚顺序、角色墙数据、评论接法、与 Halo 版的差异清单，见各自仓库的 `README.md`。功能覆盖面与本站一致：首页贡献图、站点动态、归档筛选、站内搜索、标签云、分类列表、角色墙、页脚顺序、404 版式。

## 验证过的页面

首页、`/archives/`（含分页）、`/categories/`、`/categories/<slug>/`、`/tags/`、`/tags/<slug>/`、`/<slug>.html`、独立页、`/moments/` + 详情、`/photos/` + 影集、`/links/`、`/about/`、`404.html`，以及 `sitemap.xml`、`rss.xml`、`robots.txt`、`data/content.json`、`data/search-index.json`。

## 常见问题

**构建报“找不到 include 文件”**：`<include src="...">` 会在当前目录、`theme/templates/`、`theme/templates/partials/` 三级里找，检查文件名是否拼错。

**构建报 `ENOTEMPTY: directory not empty, rmdir ...dist\tags`**：不是模板问题，是 Windows 上有进程占着 `dist` 里的文件（杀毒软件扫描、资源管理器缩略图预览、客户端自带的预览服务、或者同时点了两次构建），导致递归删除失败。`tools/build.mjs` 的 `cleanDir()` 已经处理：先带退避重试三次，仍不行就把目录改名为 `dist.stale-<时间戳>` 再照常构建（`.gitignore` 已忽略这类目录），控制台会打一行 `⚠️ 输出目录有文件被占用`。如果这行警告反复出现，关掉预览窗口或资源管理器里的 `dist` 目录再构建即可。

**页面里出现了没被替换的 `{{xxx}}`**：说明这个参数没在 include 标签上声明，在 `<include>` 上补 `xxx="值"` 即可。

**图片/头像不显示**：放在 `public/` 下的文件用绝对路径引用（`/avatar.svg`），外部图片直接用完整 URL。

**想换成自己的域名**：改 `content/site.yaml` 的 `site.url`，它决定 sitemap 和 rss 里的绝对链接。

## 备份包

`xgnw-blog-backup-<日期>.zip` 是整站备份，解压后即可还原或迁走。当前包体约 9.4 MB / 162 个文件；上传 GitHub 建议用仓库的 **Releases → 附件**，或直接提交到仓库里（远低于 100 MB 单文件限制）。

| 包含 | 说明 |
| --- | --- |
| `theme/` `tools/` `content/` `public/` `functions/` `comments/` | 源码、模板、内容、Functions、D1 建表脚本 |
| `desktop/`（除 `node_modules`、`release`） | Electron 客户端源码 |
| `dist/` | 已构建好的可发布产物（45 个页面 + assets、data、sitemap、rss、404） |
| 根目录配置 | `package.json`、`package-lock.json`、`wrangler.toml`、`netlify.toml`、`vercel.json`、`.gitignore`、`启动客户端.bat` |

**没有打包**的东西（体积或敏感原因）：

- `node_modules/`、`desktop/node_modules/`：`npm install` 重装即可；
- `desktop/release/HaloStaticStudio-1.0.0.exe`：118 MB，超过 GitHub 单文件 100 MB 限制，需要时按 `desktop/README.md` 重新打包；
- `.git/`、`.wrangler/`：本地版本库与 wrangler 登录缓存；
- `tools/` 下的图标下载缓存（`solar.json`、`mdi.json` 等约 45 MB），`node tools/fetch-icons.mjs` 可重新生成。

还原步骤：

```bash
unzip xgnw-blog-backup-<日期>.zip
cd xgnw-blog
npm install
npm run build          # 重新生成 dist/
npx wrangler login
npx wrangler pages deploy dist --branch main
```

> 备份包只含代码与构建产物，**不含 D1 里的评论和访问数据**。要一起备份线上数据，导出：

```bash
npx wrangler d1 export Gblog --remote --output Gblog-backup.sql
```
