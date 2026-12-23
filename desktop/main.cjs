const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const http = require("node:http");
const { spawn } = require("node:child_process");
const { createRequire } = require("node:module");

/**
 * 项目根目录：
 * - 开发时（npm start）：仓库根，也就是 desktop 的上一级
 * - 打包后：把内置的项目模板释放到用户数据目录，之后所有读写都在那里，
 *   这样 exe 放在任何电脑上双击就能用，不依赖安装 Node 或仓库位置。
 */
// 独立的用户数据目录：旧客户端（halo-theme-github-static/desktop）和本客户端同名同 productName，
// 共用同一个 Chromium profile 时，两者先后启动会因目录锁而静默退出，所以这里换成独立目录。
app.setPath("userData", path.join(app.getPath("appData"), "GblogStudio"));

const PACKAGED = app.isPackaged;
const ROOT = PACKAGED ? path.join(app.getPath("userData"), "site") : path.resolve(__dirname, "..");
const TEMPLATE_DIR = PACKAGED ? path.join(process.resourcesPath, "site-template") : "";

const seedSite = () => {
  if (!PACKAGED) return;
  if (fs.existsSync(path.join(ROOT, "package.json"))) return;
  fs.mkdirSync(ROOT, { recursive: true });
  if (fs.existsSync(TEMPLATE_DIR)) fs.cpSync(TEMPLATE_DIR, ROOT, { recursive: true });
};

seedSite();

// 依赖（gray-matter / js-yaml / marked）跟着项目走，打包后从释放出来的 node_modules 解析
const siteRequire = createRequire(path.join(ROOT, "package.json"));
const matter = siteRequire("gray-matter");
const yaml = siteRequire("js-yaml");
const { marked } = siteRequire("marked");
const CONTENT = path.join(ROOT, "content");
const POSTS = path.join(CONTENT, "posts");
const PAGES = path.join(CONTENT, "pages");
const DATA = path.join(CONTENT, "data");
const DIST = path.join(ROOT, "dist");
const PUBLIC = path.join(ROOT, "public");

let win = null;
let previewServer = null;
let previewPort = 4321;

/* ------------------------------ 工具 ------------------------------ */

const slugify = (input) =>
  String(input || "")
    .trim()
    .toLowerCase()
    .replace(/[^\w\u4e00-\u9fa5-]+/g, "-")
    .replace(/^-+|-+$/g, "") || "untitled";

const ensureDir = (dir) => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
};

const readJson = async (file, fallback) => {
  try {
    return JSON.parse(await fsp.readFile(file, "utf8"));
  } catch {
    return fallback;
  }
};

const writeJson = async (file, value) => {
  ensureDir(path.dirname(file));
  await fsp.writeFile(file, `${JSON.stringify(value, null, 2)}\n`, "utf8");
};

const fmtDate = (value) => {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};

const needQuote = (v) =>
  typeof v === "string" &&
  (v === "" ||
    /^[\s>|*&!%@`{}[\],#?:-]/.test(v) ||
    /: | #|\n/.test(v) ||
    /^(true|false|null|yes|no|on|off|~)$/i.test(v) ||
    /^-?\d+(\.\d+)?$/.test(v));

const yamlValue = (v) => {
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "number") return String(v);
  if (Array.isArray(v)) return `[${v.map((i) => yamlValue(i)).join(", ")}]`;
  if (v === null || v === undefined) return '""';
  const s = String(v);
  if (!needQuote(s)) return s;
  return `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
};

const buildFrontMatter = (data) => {
  const order = [
    "title",
    "date",
    "categories",
    "tags",
    "cover",
    "excerpt",
    "pinned",
    "draft",
    "slug",
    "template",
    "allowComment",
  ];
  const lines = ["---"];
  for (const key of order) {
    const v = data[key];
    if (v === undefined || v === null) continue;
    if (Array.isArray(v) && v.length === 0) continue;
    if (typeof v === "string" && v.trim() === "") continue;
    if (typeof v === "boolean" && !v) continue;
    lines.push(`${key}: ${yamlValue(v)}`);
  }
  lines.push("---", "", "");
  return lines.join("\n");
};

const parseFrontMatter = (raw) => {
  const parsed = matter(raw);
  const fm = parsed.data || {};
  // gray-matter 会把 `2026-12-10 10:20:00` 解析成 Date，再格式化会产生时区漂移，
  // 所以这里优先取原文里的字符串。
  const dateLine = raw.match(/^date:\s*(.+)$/m);
  const rawDate = dateLine ? dateLine[1].trim().replace(/^["']|["']$/g, "") : "";
  return {
    data: {
      title: fm.title || "",
      date: rawDate || fmtDate(fm.date || fm.publishTime),
      categories: [].concat(fm.categories || fm.category || []).filter(Boolean).map(String),
      tags: [].concat(fm.tags || fm.tag || []).filter(Boolean).map(String),
      cover: fm.cover || "",
      excerpt: fm.excerpt || fm.description || "",
      pinned: Boolean(fm.pinned),
      draft: Boolean(fm.draft),
      slug: fm.slug || "",
      template: fm.template || "",
      allowComment: fm.allowComment === true,
    },
    body: parsed.content.replace(/^\n+/, ""),
  };
};

/* --------------------------- 文章 / 页面 --------------------------- */

const listMarkdown = async (dir, kind) => {
  if (!fs.existsSync(dir)) return [];
  const files = (await fsp.readdir(dir)).filter((f) => /\.md$/i.test(f));
  const items = [];
  for (const file of files) {
    const full = path.join(dir, file);
    const raw = await fsp.readFile(full, "utf8");
    const { data, body } = parseFrontMatter(raw);
    const stat = await fsp.stat(full);
    items.push({
      file,
      kind,
      ...data,
      slug: data.slug || file.replace(/\.md$/i, ""),
      words: body.replace(/\s/g, "").length,
      mtime: stat.mtimeMs,
      bodyPreview: body.slice(0, 120).replace(/\n+/g, " "),
    });
  }
  items.sort((a, b) => (String(b.date) > String(a.date) ? 1 : -1));
  return items;
};

const saveMarkdown = async (dir, file, payload) => {
  ensureDir(dir);
  const fm = buildFrontMatter(payload.data);
  const target = file || `${slugify(payload.data.slug || payload.data.title)}.md`;
  const full = path.join(dir, target);
  await fsp.writeFile(full, `${fm}${String(payload.body || "").replace(/\r\n/g, "\n")}`, "utf8");
  return { file: target, slug: payload.data.slug || target.replace(/\.md$/i, "") };
};

/* ------------------------------ 任务 ------------------------------ */

const runningTasks = new Map();

const killTask = (id) => {
  const child = runningTasks.get(id);
  if (!child) return false;
  try {
    if (process.platform === "win32") {
      spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true });
    } else {
      child.kill("SIGTERM");
    }
  } catch {
    /* ignore */
  }
  return true;
};

const quoteWin = (part) => {
  const s = String(part);
  if (!/[\s"&|<>^]/.test(s)) return s;
  return `"${s.replace(/"/g, '""')}"`;
};

/**
 * Windows 上不能直接 spawn .cmd，也不能用 shell:true 让 Node 自己拼参数
 * （它不会给含空格的参数加引号，SQL 会被拆成十几个参数）。
 * 这里自己按 cmd 的规则加引号，再整行交给 shell。
 */
const spawnCmd = (command, args, options = {}) => {
  if (process.platform === "win32") {
    const line = [command, ...args].map(quoteWin).join(" ");
    return spawn(line, [], { ...options, shell: true, windowsHide: true });
  }
  return spawn(command, args, { ...options, windowsHide: true });
};

/**
 * 用户机器上不一定装了全局 Node.js（本机就没有），所以构建和 wrangler
 * 一律用 Electron 自带的那个 Node 跑（ELECTRON_RUN_AS_NODE），
 * 这样只要客户端能打开，构建和部署就一定可用。
 */
const NODE_EXE = process.execPath;
const nodeEnv = (extra = {}) => ({
  ...process.env,
  ELECTRON_RUN_AS_NODE: "1",
  FORCE_COLOR: "0",
  NO_COLOR: "1",
  ...extra,
});
const WRANGLER_CLI = path.join(ROOT, "node_modules", "wrangler", "wrangler-dist", "cli.js");
const NO_ELECTRON = path.join(__dirname, "no-electron.cjs");
const hasLocalWrangler = () => fs.existsSync(WRANGLER_CLI);

const spawnNode = (script, args, options = {}) =>
  spawn(NODE_EXE, [...(options.nodeArgs || []), script, ...args], {
    cwd: options.cwd || ROOT,
    env: nodeEnv(),
    windowsHide: true,
  });

const runTask = (id, command, args, options = {}) =>
  new Promise((resolve) => {
    const send = (channel, payload) => {
      if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
    };
    send("task:start", { id, command: `${command} ${args.join(" ")}` });
    let child;
    try {
      child = options.viaNode
        ? spawnNode(command, args, { cwd: options.cwd || ROOT, nodeArgs: options.nodeArgs })
        : spawnCmd(command, args, {
            cwd: options.cwd || ROOT,
            env: { ...process.env, FORCE_COLOR: "0", NO_COLOR: "1" },
          });
    } catch (error) {
      send("task:log", { id, text: `启动失败：${error.message}\n` });
      send("task:done", { id, code: -1 });
      resolve(-1);
      return;
    }
    runningTasks.set(id, child);
    // Electron 自己会往 stderr 打 Chromium 的管道噪音，跟构建无关，直接滤掉
    const tidy = (text) =>
      text
        .replace(/^.*registration_protocol_win.*\r?\n?/gm, "")
        .replace(/^.*TransactNamedPipe.*\r?\n?/gm, "");
    child.stdout.on("data", (buf) => {
      const text = tidy(buf.toString("utf8"));
      if (text) send("task:log", { id, text });
    });
    child.stderr.on("data", (buf) => {
      const text = tidy(buf.toString("utf8"));
      if (text) send("task:log", { id, text });
    });
    child.on("error", (error) => {
      send("task:log", { id, text: `执行失败：${error.message}\n` });
    });
    child.on("close", (code) => {
      runningTasks.delete(id);
      send("task:done", { id, code: typeof code === "number" ? code : -1 });
      resolve(typeof code === "number" ? code : -1);
    });
  });

const execCapture = (command, args, cwd = ROOT) =>
  new Promise((resolve) => {
    const child = spawnCmd(command, args, {
      cwd,
      env: { ...process.env, FORCE_COLOR: "0", NO_COLOR: "1" },
    });
    let out = "";
    let err = "";
    child.stdout.on("data", (b) => (out += b.toString("utf8")));
    child.stderr.on("data", (b) => (err += b.toString("utf8")));
    child.on("close", (code) => resolve({ code, out, err }));
    child.on("error", (e) => resolve({ code: -1, out, err: e.message }));
  });

const execNode = (script, args, cwd = ROOT, nodeArgs = []) =>
  new Promise((resolve) => {
    const child = spawnNode(script, args, { cwd, nodeArgs });
    let out = "";
    let err = "";
    child.stdout.on("data", (b) => (out += b.toString("utf8")));
    child.stderr.on("data", (b) => (err += b.toString("utf8")));
    child.on("close", (code) => resolve({ code, out, err }));
    child.on("error", (e) => resolve({ code: -1, out, err: e.message }));
  });

/* ---------------------------- 静态预览 ---------------------------- */

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
};

const startPreview = () =>
  new Promise((resolve, reject) => {
    if (previewServer) {
      resolve({ url: `http://localhost:${previewPort}/`, port: previewPort, reused: true });
      return;
    }
    if (!fs.existsSync(DIST)) {
      reject(new Error("还没有 dist，先点一下「构建」"));
      return;
    }
    const server = http.createServer(async (req, res) => {
      try {
        const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
        let filePath = path.join(DIST, urlPath);
        if (!filePath.startsWith(DIST)) {
          res.writeHead(403).end("forbidden");
          return;
        }
        let stat = null;
        try {
          stat = await fsp.stat(filePath);
        } catch {
          stat = null;
        }
        if (stat && stat.isDirectory()) filePath = path.join(filePath, "index.html");
        if (!stat || stat.isDirectory()) {
          if (!path.extname(filePath)) {
            const candidate = path.join(filePath, "index.html");
            if (fs.existsSync(candidate)) filePath = candidate;
            else {
              const html = path.join(filePath, ".html");
              if (fs.existsSync(html)) filePath = html;
            }
          }
        }
        const content = await fsp.readFile(filePath);
        res.writeHead(200, {
          "Content-Type": MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream",
          "Cache-Control": "no-store",
        });
        res.end(content);
      } catch {
        try {
          const notFound = await fsp.readFile(path.join(DIST, "404.html"));
          res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
          res.end(notFound);
        } catch {
          res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
          res.end("404");
        }
      }
    });
    const tryListen = (port, attempt = 0) => {
      server.once("error", (err) => {
        if (err.code === "EADDRINUSE" && attempt < 6) {
          tryListen(port + 1, attempt + 1);
        } else {
          reject(err);
        }
      });
      server.listen(port, "127.0.0.1", () => {
        previewServer = server;
        previewPort = port;
        resolve({ url: `http://localhost:${port}/`, port, reused: false });
      });
    };
    tryListen(previewPort);
  });

const stopPreview = () => {
  if (!previewServer) return false;
  previewServer.close();
  previewServer = null;
  return true;
};

/* ------------------------------ 窗口 ------------------------------ */

const createWindow = () => {
  win = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 1040,
    minHeight: 680,
    backgroundColor: "#ffffff",
    title: "Halo Static Studio",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  win.loadFile(path.join(__dirname, "renderer", "index.html"));

  // 调试用：electron . --shot=输出.png [--act=post|build|settings|comments] 截一张窗口图后退出
  const shotArg = process.argv.find((arg) => arg.startsWith("--shot="));
  const actArg = process.argv.find((arg) => arg.startsWith("--act="));
  if (shotArg) {
    win.webContents.on("console-message", (_event, level, message, line, source) => {
      console.log(`[renderer:${level}] ${message} (${source}:${line})`);
    });
    win.webContents.on("preload-error", (_event, preloadPath, error) => {
      console.error("[preload]", preloadPath, error);
    });
    win.webContents.on("did-finish-load", () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      setTimeout(async () => {
        try {
          const act = actArg ? actArg.slice("--act=".length) : "post";
          const run = (code) => win.webContents.executeJavaScript(`${code}; true`);
          if (act === "post") {
            await run("document.querySelector('.list-item')?.click()");
            await sleep(1200);
          } else if (act === "build") {
            await run("document.querySelector('[data-view=\"deploy\"]')?.click()");
            await sleep(700);
            await run("document.querySelector('#btn-build')?.click()");
            await sleep(9000);
          } else if (act === "save") {
            await run("document.querySelector('.list-item')?.click()");
            await sleep(1000);
            await run(
              `(() => { const i = document.querySelector('[data-field="title"]'); if (!i) return false; i.value = i.value + ' · 测试'; i.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#btn-save')?.click(); return true; })()`,
            );
            await sleep(1500);
          } else if (act === "settings") {
            await run("document.querySelector('[data-view=\"settings\"]')?.click()");
            await sleep(1500);
          } else if (act === "settings-save") {
            await run("document.querySelector('[data-view=\"settings\"]')?.click()");
            await sleep(1200);
            await run(
              `(() => { const i = document.querySelector('[data-cfg="pagination.pageSize"]'); if (!i) return false; i.value = '9'; document.querySelector('#btn-save-settings')?.click(); return true; })()`,
            );
            await sleep(1800);
          } else if (act === "comments") {
            await run("document.querySelector('[data-view=\"comments\"]')?.click()");
            await sleep(700);
            await run("document.querySelector('#btn-reload-comments')?.click()");
            await sleep(15000);
          } else if (act === "moments" || act === "photos" || act === "links" || act === "pages") {
            await run(`document.querySelector('[data-view="${act}"]')?.click()`);
            await sleep(1200);
          }
          const image = await win.webContents.capturePage();
          await fsp.writeFile(shotArg.slice("--shot=".length), image.toPNG());
        } catch (error) {
          console.error("截图失败", error);
        }
        app.quit();
      }, 1800);
    });
  }

  win.on("closed", () => {
    win = null;
  });
};

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  stopPreview();
  if (process.platform !== "darwin") app.quit();
});

/* ------------------------------- IPC ------------------------------- */

ipcMain.handle("app:info", async () => {
  let siteTitle = "";
  let siteUrl = "";
  try {
    const raw = yaml.load(await fsp.readFile(path.join(CONTENT, "site.yaml"), "utf8")) || {};
    siteTitle = raw.site?.title || "";
    siteUrl = raw.site?.url || "";
  } catch {
    /* ignore */
  }
  return {
    root: ROOT,
    distExists: fs.existsSync(DIST),
    siteTitle,
    siteUrl,
    preview: previewServer ? `http://localhost:${previewPort}/` : null,
  };
});

ipcMain.handle("posts:list", () => listMarkdown(POSTS, "post"));
ipcMain.handle("pages:list", () => listMarkdown(PAGES, "page"));

ipcMain.handle("md:read", async (_e, { kind, file }) => {
  const dir = kind === "page" ? PAGES : POSTS;
  const raw = await fsp.readFile(path.join(dir, file), "utf8");
  return { ...parseFrontMatter(raw), file, kind };
});

ipcMain.handle("md:save", async (_e, { kind, file, payload }) => {
  const dir = kind === "page" ? PAGES : POSTS;
  if (file && payload.data.slug && payload.data.slug !== file.replace(/\.md$/i, "")) {
    // slug 改了 → 跟着改文件名，保证 URL 与文件名一致
    const next = `${slugify(payload.data.slug)}.md`;
    const oldFull = path.join(dir, file);
    const newFull = path.join(dir, next);
    if (oldFull !== newFull && fs.existsSync(oldFull)) {
      await fsp.rename(oldFull, newFull);
      await saveMarkdown(dir, next, payload);
      return { file: next };
    }
  }
  return saveMarkdown(dir, file, payload);
});

ipcMain.handle("md:render", (_e, md) => marked.parse(String(md || "")));

/* --------------------- 顶部菜单（content/site.yaml 的 menu 段） --------------------- */

const SITE_YAML = path.join(CONTENT, "site.yaml");

const readSiteYaml = () => (fs.existsSync(SITE_YAML) ? fs.readFileSync(SITE_YAML, "utf8") : "");

const unquote = (v) => String(v || "").trim().replace(/^["']|["']$/g, "");

const menuRange = (lines) => {
  const start = lines.findIndex((line) => /^menu:\s*$/.test(line));
  if (start < 0) return null;
  let end = start + 1;
  while (end < lines.length) {
    const line = lines[end];
    if (line.trim() && !/^\s/.test(line)) break;
    end += 1;
  }
  return { start, end };
};

const listMenuEntries = () => {
  const lines = readSiteYaml().split("\n");
  const range = menuRange(lines);
  if (!range) return [];
  const entries = [];
  let current = null;
  for (let i = range.start + 1; i < range.end; i += 1) {
    const line = lines[i];
    const nameMatch = /^\s*-\s*name:\s*(.+)$/.exec(line);
    if (nameMatch) {
      current = { name: unquote(nameMatch[1]), href: "" };
      entries.push(current);
      continue;
    }
    const hrefMatch = /^\s*href:\s*(.+)$/.exec(line);
    if (hrefMatch && current && !current.href) current.href = unquote(hrefMatch[1]);
  }
  return entries.filter((entry) => entry.href);
};

ipcMain.handle("menu:list", () => listMenuEntries());

ipcMain.handle("menu:add", (_e, { name, href }) => {
  const target = String(href || "").trim();
  const label = String(name || "").trim() || target;
  if (!target) return { ok: false, error: "缺少 href" };
  if (listMenuEntries().some((entry) => entry.href === target)) return { ok: true, changed: false };

  const text = readSiteYaml();
  const lines = text.split("\n");
  const range = menuRange(lines);
  if (!range) return { ok: false, error: "site.yaml 里没有 menu: 段" };

  // 插到最后一条菜单项的子字段之后，保持缩进一致
  let insertAt = range.start + 1;
  for (let i = range.start + 1; i < range.end; i += 1) {
    if (/^\s*-\s*name:/.test(lines[i]) || /^\s*href:\s*/.test(lines[i])) insertAt = i + 1;
  }
  lines.splice(insertAt, 0, `  - name: ${label}`, `    href: ${target}`);
  fs.writeFileSync(SITE_YAML, lines.join("\n"), "utf8");
  return { ok: true, changed: true };
});

ipcMain.handle("menu:save", (_e, entries) => {
  const list = (Array.isArray(entries) ? entries : [])
    .map((entry) => ({
      name: String(entry?.name || "").trim(),
      href: String(entry?.href || "").trim(),
    }))
    .filter((entry) => entry.href);

  const lines = readSiteYaml().split("\n");
  const range = menuRange(lines);
  if (!range) return { ok: false, error: "site.yaml 里没有 menu: 段" };

  const quote = (value) => (/^[^\s:#][^:#]*$/.test(value) && !/[{}[\],&*!|>'"%@`]/.test(value) ? value : `"${value.replace(/"/g, '\\"')}"`);
  const block = ["menu:"];
  for (const entry of list) {
    block.push(`  - name: ${quote(entry.name || entry.href)}`, `    href: ${quote(entry.href)}`);
  }
  block.push("");

  let end = range.end;
  while (end > range.start + 1 && !lines[end - 1].trim()) end -= 1;
  lines.splice(range.start, end - range.start, ...block);

  // 保证 menu 段与后面内容之间只留一个空行
  let next = range.start + block.length;
  while (next < lines.length && !lines[next].trim()) lines.splice(next, 1);
  fs.writeFileSync(SITE_YAML, lines.join("\n"), "utf8");
  return { ok: true, changed: true, count: list.length };
});

ipcMain.handle("menu:remove", (_e, { href }) => {
  const target = String(href || "").trim();
  const lines = readSiteYaml().split("\n");
  const range = menuRange(lines);
  if (!range) return { ok: false, error: "site.yaml 里没有 menu: 段" };

  let hrefLine = -1;
  for (let i = range.start + 1; i < range.end; i += 1) {
    const match = /^\s*href:\s*(.+)$/.exec(lines[i]);
    if (match && unquote(match[1]) === target) {
      hrefLine = i;
      break;
    }
  }
  if (hrefLine < 0) return { ok: true, changed: false };

  let nameLine = hrefLine;
  while (nameLine > range.start && !/^\s*-\s*name:/.test(lines[nameLine])) nameLine -= 1;
  const removeFrom = /^\s*-\s*name:/.test(lines[nameLine]) ? nameLine : hrefLine;
  lines.splice(removeFrom, hrefLine - removeFrom + 1);
  fs.writeFileSync(SITE_YAML, lines.join("\n"), "utf8");
  return { ok: true, changed: true };
});

ipcMain.handle("md:delete", async (_e, { kind, file }) => {
  const dir = kind === "page" ? PAGES : POSTS;
  await fsp.unlink(path.join(dir, file));
  return true;
});

ipcMain.handle("md:create", async (_e, { kind, title }) => {
  const dir = kind === "page" ? PAGES : POSTS;
  const base = slugify(title || "新文章");
  let file = `${base}.md`;
  let i = 2;
  while (fs.existsSync(path.join(dir, file))) {
    file = `${base}-${i++}.md`;
  }
  const data =
    kind === "page"
      ? { title: title || "新页面", date: fmtDate(new Date()), slug: file.replace(/\.md$/i, ""), cover: "" }
      : {
          title: title || "新文章",
          date: fmtDate(new Date()),
          categories: [],
          tags: [],
          cover: "",
          excerpt: "",
          pinned: false,
          draft: true,
        };
  await saveMarkdown(dir, file, { data, body: "" });
  return { file };
});

/* -------------------------- 瞬间 / 图库 / 友链 -------------------------- */

ipcMain.handle("data:read", async (_e, name) => {
  const file = path.join(DATA, `${name}.json`);
  return readJson(file, name === "sponsors" ? [] : []);
});

ipcMain.handle("data:write", async (_e, { name, value }) => {
  await writeJson(path.join(DATA, `${name}.json`), value);
  return true;
});

ipcMain.handle("data:loveTodosDefault", async () => {
  const list = await readJson(path.join(DATA, "love-todos.default.json"), []);
  return Array.isArray(list) ? list.map((item) => String(item ?? "")) : [];
});

/* ------------------------------ 图标库 ------------------------------ */

let iconLibraryCache = null;
ipcMain.handle("icons:library", async () => {
  if (iconLibraryCache) return iconLibraryCache;
  const file = path.join(ROOT, "tools", "icons-library.json");
  try {
    iconLibraryCache = JSON.parse(await fsp.readFile(file, "utf8"));
  } catch {
    iconLibraryCache = {};
  }
  return iconLibraryCache;
});

/* ------------------------------ 配置 ------------------------------ */

ipcMain.handle("config:load", async () => {
  const raw = await fsp.readFile(path.join(CONTENT, "site.yaml"), "utf8");
  return { raw, data: yaml.load(raw) || {} };
});

ipcMain.handle("config:saveRaw", async (_e, raw) => {
  yaml.load(raw); // 先校验
  await fsp.writeFile(path.join(CONTENT, "site.yaml"), raw, "utf8");
  return true;
});

const yamlPatch = require("./yaml-patch.cjs");
yamlPatch.setYaml(yaml);
const { patchYamlText, patchYamlBlock } = yamlPatch;

ipcMain.handle("config:patchBlock", async (_e, blocks) => {
  const file = path.join(CONTENT, "site.yaml");
  let raw = await fsp.readFile(file, "utf8");
  const failed = [];
  for (const [keyPath, value] of Object.entries(blocks || {})) {
    const next = patchYamlBlock(raw, keyPath, value);
    if (next === null) failed.push(keyPath);
    else raw = next;
  }
  yaml.load(raw);
  await fsp.writeFile(file, raw, "utf8");
  return { patched: Object.keys(blocks || {}).length - failed.length, failed };
});

ipcMain.handle("config:patch", async (_e, patch) => {
  const file = path.join(CONTENT, "site.yaml");
  let raw = await fsp.readFile(file, "utf8");
  const failed = [];
  for (const [keyPath, value] of Object.entries(patch || {})) {
    const next = patchYamlText(raw, keyPath, value);
    if (next === null) failed.push(keyPath);
    else raw = next;
  }
  yaml.load(raw); // 语法校验，出错直接抛给界面
  await fsp.writeFile(file, raw, "utf8");
  return { patched: Object.keys(patch || {}).length - failed.length, failed };
});

/* ------------------------------ 图片 ------------------------------ */

ipcMain.handle("image:pick", async (_e, { copy = true } = {}) => {
  const result = await dialog.showOpenDialog(win, {
    title: "选择图片",
    properties: ["openFile", "multiSelections"],
    filters: [{ name: "图片", extensions: ["png", "jpg", "jpeg", "gif", "webp", "svg", "avif"] }],
  });
  if (result.canceled || !result.filePaths.length) return { files: [] };
  if (!copy) return { files: result.filePaths.map((f) => ({ path: f, url: "" })) };
  const dir = path.join(PUBLIC, "uploads");
  ensureDir(dir);
  const files = [];
  for (const source of result.filePaths) {
    const ext = path.extname(source).toLowerCase();
    const name = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}${ext}`;
    const target = path.join(dir, name);
    await fsp.copyFile(source, target);
    files.push({ path: target, url: `/uploads/${name}` });
  }
  return { files };
});

/* ------------------------------ 任务入口 ------------------------------ */

ipcMain.handle("task:build", () => runTask("build", path.join(ROOT, "tools", "build.mjs"), [], { viaNode: true }));

ipcMain.handle("task:deploy", () =>
  hasLocalWrangler()
    ? runTask(
        "deploy",
        WRANGLER_CLI,
        ["pages", "deploy", "--branch", "main", "--commit-dirty=true"],
        { viaNode: true, nodeArgs: ["--require", NO_ELECTRON] },
      )
    : runTask("deploy", process.platform === "win32" ? "npx.cmd" : "npx", [
        "wrangler",
        "pages",
        "deploy",
        "--branch",
        "main",
        "--commit-dirty=true",
      ]),
);

ipcMain.handle("task:kill", (_e, id) => killTask(id));

ipcMain.handle("preview:start", () => startPreview());
ipcMain.handle("preview:stop", () => stopPreview());
ipcMain.handle("preview:open", async (_e, url) => {
  await shell.openExternal(url);
  return true;
});

ipcMain.handle("shell:openPath", (_e, target) => shell.openPath(target));
ipcMain.handle("shell:openExternal", (_e, url) => shell.openExternal(url));

/* ------------------------------ 评论 ------------------------------ */

const parseWranglerJson = (text) => {
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  if (start === -1 || end === -1) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
};

const D1_DB = "Gblog";

const wranglerArgs = (args) =>
  hasLocalWrangler()
    ? execNode(WRANGLER_CLI, args, ROOT, ["--require", NO_ELECTRON])
    : execCapture(process.platform === "win32" ? "npx.cmd" : "npx", ["wrangler", ...args]);

ipcMain.handle("comments:list", async () => {
  const sql =
    "SELECT id, path, name, content, created_at, hidden FROM comments ORDER BY id DESC LIMIT 300";
  const { code, out, err } = await wranglerArgs([
    "d1",
    "execute",
    D1_DB,
    "--remote",
    "--json",
    "--command",
    sql,
  ]);
  const data = parseWranglerJson(out) || parseWranglerJson(err);
  if (process.env.STUDIO_DEBUG) {
    console.log("[comments:list] code=", code, "\nOUT:", out.slice(0, 400), "\nERR:", err.slice(0, 400));
  }
  if (!data) {
    return { ok: false, error: (err || out || "没有拿到返回数据").trim().slice(-600), items: [] };
  }
  const first = Array.isArray(data) ? data[0] : data;
  const rows = first?.results || [];
  return { ok: code === 0 || rows.length > 0, items: rows };
});

ipcMain.handle("comments:exec", async (_e, sql) => {
  const { code, out, err } = await wranglerArgs([
    "d1",
    "execute",
    D1_DB,
    "--remote",
    "--command",
    sql,
  ]);
  return { ok: code === 0, message: (err || out || "").trim().slice(-800) };
});