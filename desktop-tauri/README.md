# desktop-tauri —— 博客客户端（Tauri 最小版）

Electron 版（`../desktop`）保留不动，这里是用 **Tauri 2 + 系统 WebView2** 重做的最小可用版本，目标是验证「体积能不能压到几 MB」以及核心功能（读写站点配置、编辑文章）能不能跑通。

## 体积对比

| | Electron 版 `../desktop` | Tauri 版 `desktop-tauri` |
| --- | --- | --- |
| 运行时 | 自带 Chromium + Node（`node_modules/electron` ≈ 269 MB，`desktop/node_modules` ≈ 343 MB） | 复用 Windows 预装 WebView2，Rust 编译成单个 exe |
| 单文件 exe | — | **3.20 MB**（`target/release/blog-studio.exe`，`opt-level="s" + lto + strip`） |
| 安装后 | 200 MB 以上 | 单个 exe 免安装；打 NSIS 安装包预计 5–10 MB（未实测） |

参考对照：同类 Tauri 客户端 HexoHub 的安装包 5.8 MB / 安装后 20 MB。

## 已实测通过的行为（Windows 11 + WebView2 159）

- 启动即定位到站点根目录并列出 15 篇文章，侧栏徽标与状态栏计数一致
- 点击文章 → 编辑器载入全文（`androidapp.md` 42058 字符），脏标记 `已保存`
- 搜索框按标题/文件名过滤（`android` → 1 条）
- 文章改动 → 点「保存」/`Ctrl+S` → 落盘并生成 `*.md.bak`，脏标记回到 `已保存`
- 站点设置改一项 → 失焦即写入 `site.yaml`，**只改目标那一行**，同时生成 `site.yaml.bak`（在站点副本上验证，主站文件未被误改）
- 站点根路径用 `canonicalize` 解析后去掉了 Windows 的 `\\?\` 前缀，标题栏显示干净路径

## 已实现（MVP）

- 定位站点根目录：环境变量 `BLOG_SITE_ROOT` → `%APPDATA%\BlogStudio\config.json` → 开发态自动取 `src-tauri` 的上两级 → exe 所在目录（必须含 `content/site.yaml`）
- 文章：列出 `content/posts/*.md`（读 front-matter 的 title/date/slug/draft，按日期倒序），打开、编辑、`Ctrl+S` 保存；保存前把原文备份成 `*.md.bak`
- 站点设置：读 `content/site.yaml` 的 `site.title / site.url / site.description / site.logo / theme.basic.name / theme.basic.description`，改一项存一项，**只替换目标行、注释与顺序原样保留**，写前备份 `site.yaml.bak`
- 一键构建：调用 `node tools/build.mjs`，把最后几行输出显示在状态栏
- 打开目录：资源管理器定位到站点根目录

### 第二轮补齐（本轮）

- **新建文章**：填标题 + 分类 + 标签，生成 `content/posts/日期-slug.md`，front-matter 按本站约定写好（中文标题自动做 slug，重名自动加 `-2`）
- **删除文章**：不真删，移到 `content/.trash/<文件名>.<时间戳>`，顺带清掉 `*.md.bak`
- **改标题**：只改 front-matter 里的 `title`，文件名和 slug 不动
- **插入图片**：选本地图片 → 落在 `public/uploads/YYYY/MM/<时间戳>-<文件名>`（构建时 `public/` 整体拷进 `dist/`）→ 光标处插入 `![](/uploads/...)`；单张上限 20 MB
- **看效果**：浏览器打开 `dist/index.html`
- 编辑器头部加了字数（去掉 front-matter 与空白后的字符数）、脏标记、批量入口

尚未实现（留在 Electron 版）：评论管理（D1）、Git 提交推送、wrangler 部署、页脚/导航可视化排序。

## 已知限制

- 文章列表按点击切换，多选/批量操作没有
- 站点设置只覆盖 6 个常用键，其余仍在 `site.yaml` 里手工改（或去 Electron 版）
- 想调试界面时，在 `tauri.conf.json` 的窗口配置里临时加 `"additionalBrowserArgs": "--remote-debugging-port=9222"`，重编后可用 DevTools / CDP 连上去；正式版已移除该端口。

## 目录结构

```
desktop-tauri/
├─ ui/                     # 前端（纯 HTML/CSS/JS，用 window.__TAURI__ 调命令）
│  ├─ index.html
│  ├─ style.css
│  └─ app.js
└─ src-tauri/
   ├─ Cargo.toml
   ├─ build.rs
   ├─ tauri.conf.json      # productName / identifier / 窗口 / 打包目标
   ├─ icons/               # 32x32.png、128x128.png、icon.ico
   └─ src/main.rs          # 全部命令（无第三方插件依赖）
```

## 开发与构建

前提：Rust（`x86_64-pc-windows-gnu` 或 `msvc` 都可）+ 一个 C 链接器（GNU 目标需要 mingw-w64 的 gcc）。前端是静态文件，`frontendDist` 直接指向 `../ui`，不需要 Node 打包。

```bash
cd desktop-tauri/src-tauri
cargo build --release        # 产物 target/release/blog-studio.exe
```

想生成安装包（NSIS），装 `tauri-cli` 后：

```bash
cargo install tauri-cli --version "^2"
cd desktop-tauri/src-tauri && cargo tauri build
```

## 站点目录怎么找

开发态下 `src-tauri` 的上两级就是本仓库根，所以 `cargo build && ./target/release/blog-studio.exe` 直接就能读到当前仓库的 `content/`。
如果把 exe 拷到别处，在 `%APPDATA%\BlogStudio\config.json` 里写 `{"site_root": "D:\\path\\to\\blog"}`，或者设置环境变量 `BLOG_SITE_ROOT` 指向站点根目录（该目录下必须有 `content/site.yaml`）。
