/**
 * 抓取站点用到的 iconify 图标，只保留用到的子集，写入 tools/icons-subset.json。
 * 用法：node tools/fetch-icons.mjs
 * 需要能访问 cdn.jsdelivr.net（api.iconify.design 国内不可用，这里走 jsdelivr 镜像）。
 */
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync, mkdirSync } from "node:fs";
import { join, extname } from "node:path";

const ROOT = process.cwd();
const OUT = join(ROOT, "tools", "icons-subset.json");
const CACHE_DIR = join(ROOT, "tools", ".icon-cache");
if (!existsSync(CACHE_DIR)) mkdirSync(CACHE_DIR, { recursive: true });

const walk = (dir, acc = []) => {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, acc);
    else acc.push(full);
  }
  return acc;
};

// 1. 收集图标名：模板 + 已构建 HTML + 打包后的 JS
const used = new Set();
const ICON_RE = /icon="([a-z0-9-]+:[a-z0-9-]+)"/g;
const JS_SET = new Set([
  "octicon", "line-md", "mingcute", "lineicons", "ri", "tabler", "iconoven",
  "solar", "lucide", "ix", "material-symbols", "icon-park-outline", "ph",
  "carbon", "mdi", "simple-icons", "clarity", "devicon", "logos", "skill-icons",
]);

const scanDir = (dir, exts) => {
  if (!existsSync(dir)) return;
  for (const file of walk(dir)) {
    if (!exts.includes(extname(file))) continue;
    const text = readFileSync(file, "utf8");
    for (const m of text.matchAll(ICON_RE)) used.add(m[1]);
    if (extname(file) === ".js" || extname(file) === ".ts") {
      for (const m of text.matchAll(/"([a-z0-9-]+):([a-z0-9-]+)"/g)) {
        if (JS_SET.has(m[1])) used.add(`${m[1]}:${m[2]}`);
      }
      for (const m of text.matchAll(/'([a-z0-9-]+):([a-z0-9-]+)'/g)) {
        if (JS_SET.has(m[1])) used.add(`${m[1]}:${m[2]}`);
      }
    }
  }
};

scanDir(join(ROOT, "theme"), [".html", ".ts", ".js", ".css"]);
scanDir(join(ROOT, "content"), [".md", ".yaml", ".json"]);
scanDir(join(ROOT, "dist"), [".html", ".js"]);
scanDir(join(ROOT, "public"), [".html", ".js"]);

const bySet = new Map();
for (const key of used) {
  const [set, name] = key.split(":");
  if (!bySet.has(set)) bySet.set(set, new Set());
  bySet.get(set).add(name);
}
console.log(`收集到 ${used.size} 个图标，来自 ${bySet.size} 个图标集：`);
for (const [set, names] of [...bySet].sort()) console.log(`  ${set}: ${names.size}`);

// 2. 下载图标集 JSON（jsdelivr 镜像），只留用到的图标
const out = {};
const missing = [];
for (const [set, names] of [...bySet].sort()) {
  const cacheFile = join(CACHE_DIR, `${set}.json`);
  let data;
  if (existsSync(cacheFile)) {
    data = JSON.parse(readFileSync(cacheFile, "utf8"));
  } else {
    const urls = [
      `https://cdn.jsdelivr.net/npm/@iconify-json/${set}@latest/icons.json`,
      `https://unpkg.com/@iconify-json/${set}@latest/icons.json`,
    ];
    for (const url of urls) {
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        data = await res.json();
        break;
      } catch {
        /* 换下一个源 */
      }
    }
    if (!data) {
      console.log(`  ! ${set} 下载失败`);
      continue;
    }
    writeFileSync(cacheFile, JSON.stringify(data), "utf8");
  }
  const prefix = data.prefix || set;
  const icons = data.icons || {};
  const aliases = data.aliases || {};
  // Iconify 规范：图标集没写 width/height 时默认是 16×16（octicon 就是 16 网格），不是 24
  const setWidth = data.width || 16;
  const setHeight = data.height || setWidth;
  out[prefix] = {
    width: setWidth,
    height: setHeight,
    icons: {},
  };
  const pickSize = (src) => {
    const entry = {};
    for (const k of ["width", "height", "left", "top", "rotate", "hFlip", "vFlip"]) {
      if (src[k] !== undefined) entry[k] = src[k];
    }
    return entry;
  };
  for (const name of names) {
    let key = name;
    if (!icons[key] && aliases[key]) {
      // 别名指向真实图标
      const target = aliases[key].parent;
      if (target && icons[target]) {
        out[prefix].icons[name] = { ...pickSize(icons[target]), body: icons[target].body, ...(aliases[key].rotate ? { rotate: aliases[key].rotate } : {}) };
        continue;
      }
    }
    if (icons[key]) {
      out[prefix].icons[name] = { body: icons[key].body, ...pickSize(icons[key]) };
    } else {
      missing.push(`${set}:${name}`);
    }
  }
}

writeFileSync(OUT, JSON.stringify(out), "utf8");
const size = (readFileSync(OUT).length / 1024).toFixed(1);
console.log(`已写入 tools/icons-subset.json（${size} KB）`);
if (missing.length) console.log(`缺失 ${missing.length} 个：${missing.join(", ")}`);