# 星阁 Xignew —— 博客桌面客户端（Tauri 2）

**星阁 Xignew**：一个把想法点着、织成页、再发出去的地方。`../desktop`（Electron 版）保留不动作为参照；这里是同一套界面用 **Tauri 2 + 系统 WebView2** 重做的版本，功能已与 Electron 版对齐，体积只有它的百分之几。

## 体积对比

| | Electron 版 `../desktop` | Tauri 版 `desktop-tauri` |
| --- | --- | --- |
| 运行时 | 自带 Chromium + Node（`desktop/node_modules` ≈ 343 MB） | 复用 Windows 预装 WebView2，Rust 编译成单个 exe |
| 单文件 exe | — | **3.38 MB**（`target/release/xignew.exe`，`opt-level="s" + lto + strip`） |
| 安装后 | 200 MB 以上 | 单 exe 免安装；NSIS 安装包预计 5–10 MB（未实测） |

## 功能对齐表

| 能力 | Electron 版 | Tauri 版 |
| --- | --- | --- |
| 文章列表 / 打开 / 编辑 / `Ctrl+S` 保存（自动 `*.md.bak`） | ✅ | ✅ |
| 新建文章（标题+分类+标签，中文标题自动 slug，重名加 `-2`） | ✅ | ✅ |
| 删除文章（移到 `content/.trash/`，不真删） | ✅ | ✅ |
| 改标题 / slug（slug 改动会同步重命名文件） | ✅ | ✅ |
| 插入图片（落盘 `public/uploads/`，光标处插入 Markdown） | ✅ | ✅ |
| 独立页面 `content/pages`（角色/留言/Love/赞助/关于） | ✅ | ✅ |
| 瞬间 / 图库 / 作品 / 友链 / 情侣清单（JSON 数据读写） | ✅ | ✅ |
| 顶部菜单增删改（写回 `site.yaml` 的 `menu`） | ✅ | ✅ |
| 页脚顺序 / 站点设置（67 个配置项，逐行 patch，注释与顺序保留） | ✅ | ✅ |
| YAML 原文编辑（整段写回） | ✅ | ✅ |
| 评论管理（Cloudflare D1，`wrangler d1 execute`） | ✅ | ✅ |
| 构建 / 部署（`node tools/build.mjs`、`wrangler pages deploy`，日志流式回传） | ✅ | ✅ |
| 本地预览服务（`dist/` 静态服务器，404 回落 `404.html`） | ✅ | ✅ |
| 打开目录 / 外部链接 | ✅ | ✅ |

界面完全复用 Electron 版的渲染层（`ui/index.html|app.js|style.css`），前端只依赖 `window.api`，由 `ui/bridge.js` 把 `window.api.*` 映射到 Tauri 命令，因此两端行为一致。

## 目录结构

```
desktop-tauri/
├─ ui/                        # 渲染层（静态文件，frontendDist 直接指向这里）
│  ├─ index.html             # 界面骨架（品牌区：星 · Xignew）
│  ├─ style.css
│  ├─ app.js                  # 与 Electron 版同一份
│  ├─ bridge.js               # window.api → Tauri invoke / 事件桥
│  └─ vendor/                 # js-yaml、marked、yaml-patch（离线）
└─ src-tauri/
   ├─ Cargo.toml
   ├─ build.rs
   ├─ tauri.conf.json         # productName / identifier / 窗口 / NSIS 打包
   ├─ icons/
   └─ src/
      ├─ main.rs              # 窗口、命令注册、站点根定位
      └─ studio.rs            # 文件 / 进程 / 对话框 / 本地预览 / D1 全部实现
```

## 为什么需要 Node

Tauri 不内嵌 Node，而「构建」「部署」「D1 评论」都要跑 `tools/build.mjs` 和 `wrangler`。程序按下面顺序找 `node.exe`：

1. `%APPDATA%\Xignew\config.json` 里的 `node_path`
2. 环境变量 `NODE_EXE`
3. `%ProgramFiles%` / `%ProgramFiles(x86)%` / `%LOCALAPPDATA%` 下的 `nodejs\node.exe`、`Programs\nodejs\node.exe`、nvm 默认位置
4. `PATH` 里扫一遍

都找不到时，界面会直接提示去 nodejs.org 安装，并给出 `config.json` 的写法：

```json
{ "node_path": "C:\\Program Files\\nodejs\\node.exe" }
```

同一个文件里还可以写 `site_root` 指定站点目录。旧版留下的 `%APPDATA%\BlogStudio\config.json` 仍会被读取（新目录优先），所以升级不用重新配。

## 站点目录怎么找

优先级：环境变量 `BLOG_SITE_ROOT` → `%APPDATA%\Xignew\config.json` 的 `site_root` → exe 所在目录（必须是含 `content/site.yaml` 的站点根）。开发态从 `src-tauri/target/release/` 往上找仓库根也能命中。

## 开发与构建

前提：Rust（`x86_64-pc-windows-gnu` 或 `msvc`）+ C 链接器（GNU 目标需要 mingw-w64 的 gcc）。前端是静态文件，不需要打包工具。

```bash
cd desktop-tauri/src-tauri
cargo build --release        # 产物 target/release/xignew.exe
```

生成 NSIS 安装包：

```bash
cargo install tauri-cli --version "^2"
cd desktop-tauri/src-tauri && cargo tauri build
```

调试界面：在 `tauri.conf.json` 的窗口配置里临时加 `"additionalBrowserArgs": "--remote-debugging-port=9222"`，重编后即可用 DevTools / CDP 连接；正式版不要保留（不认 `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` 环境变量）。

## 已知限制

- 文件选择对话框走 PowerShell（`System.Windows.Forms.OpenFileDialog`），未做自动化点击验证
- 本地预览固定监听 `4321–4340` 里第一个空端口
- 列表是单选操作，没有批量选择
- 部署 / 评论依赖 wrangler 的 OAuth 登录态，过期时界面会明确报错，需先在命令行 `wrangler login`
