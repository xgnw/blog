# Halo Static Studio（桌面客户端）

管理 `xgnw-blog` 这个静态站点的小工具，定位和 [HexoHub](https://github.com/forever218/HexoHub) 类似：把改 Markdown、跑命令、发布这些事挪到一个窗口里。

技术栈是 Electron + 原生 JS，没有构建步骤，改完代码直接重启即可。

## 启动

```bash
# 方式一：双击项目根目录的「启动客户端.bat」
# 方式二：命令行
npm --prefix desktop start
```

首次启动前如果没装依赖：

```bash
cd desktop && npm install
```

## 能做什么

| 模块 | 能力 |
| --- | --- |
| 文章 | 列表 / 搜索 / 新建 / 编辑（标题、时间、分类、标签、封面、摘要、置顶、草稿）/ 预览 / 删除 |
| 页面 | 同文章，对应 `/slug/` 地址，比如「关于」 |
| 瞬间 | 卡片式浏览，新增、编辑、删除，支持多张图片与标签 |
| 图库 | 影集增删改，照片按 URL 或本地选图添加 |
| 友链 | 分组与链接的增删改 |
| 评论 | 直接读写 Cloudflare D1，可隐藏 / 恢复 / 删除 |
| 构建与部署 | 一键 `node tools/build.mjs`、本地预览、`wrangler pages deploy`，日志实时输出 |
| 站点设置 | 常用字段表单化 + `site.yaml` 原文编辑（表单保存只改对应那一行，注释不丢） |

## 几个约定

- 文章文件名就是 URL 的 slug（`content/posts/<slug>.md` → `/slug.html`）。在编辑器里改「地址」会同步重命名文件。
- 新建文章默认 `draft: true`，不会进构建；确认要发再取消勾选。
- 拖入/选择图片会复制到 `public/uploads/`，正文里插入 `/uploads/xxx.png`。
- 保存只写文件，不会自动部署——改完去「构建与部署」点构建，再点部署。
- 评论模块需要本机 `wrangler` 已登录（`npx wrangler whoami` 能认到账号），否则会提示读取失败。

## 关于打包

现在是源码方式运行（Electron 直接加载 `desktop/`），因为客户端默认管理「本仓库」这一份站点，用 `启动客户端.bat` 打开最省事。

如果要做成可分发的 exe，需要先补一件事：让程序在启动时自己选站点目录（把 `ROOT` 从 `__dirname/..` 改成配置项），否则装到别的机器上找不到内容目录。这一步没做之前不建议打包。

## 调试

```bash
# 启动后自动截一张窗口图，用来确认界面
npx electron . --shot=../_shot.png --act=post
# act 可选：post / build / settings / settings-save / comments / moments / photos / links / pages
```