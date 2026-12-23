/**
 * 生成客户端「图标库」数据：tools/icons-library.json
 * 只收录常用、体积可控的图标集，供桌面客户端离线挑选（不依赖 api.iconify.design）。
 * 用法：node tools/build-icon-library.mjs [集合名...]
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const CACHE_DIR = join(ROOT, "tools", ".icon-cache");
if (!existsSync(CACHE_DIR)) mkdirSync(CACHE_DIR, { recursive: true });

const SETS = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ["octicon", "lucide", "simple-icons", "tabler"];

const out = {};
for (const set of SETS) {
  const cacheFile = join(CACHE_DIR, `${set}.json`);
  let data = null;
  if (existsSync(cacheFile)) {
    data = JSON.parse(readFileSync(cacheFile, "utf8"));
  } else {
    for (const url of [
      `https://cdn.jsdelivr.net/npm/@iconify-json/${set}@latest/icons.json`,
      `https://unpkg.com/@iconify-json/${set}@latest/icons.json`,
    ]) {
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
      console.log(`  ! ${set} 下载失败，跳过`);
      continue;
    }
    writeFileSync(cacheFile, JSON.stringify(data), "utf8");
  }

  const prefix = data.prefix || set;
  const icons = {};
  for (const [name, icon] of Object.entries(data.icons || {})) {
    const entry = { body: icon.body };
    for (const k of ["width", "height", "left", "top", "rotate", "hFlip", "vFlip"]) {
      if (icon[k] !== undefined) entry[k] = icon[k];
    }
    icons[name] = entry;
  }
  out[prefix] = { width: data.width || 24, height: data.height || 24, icons };
  console.log(`  ${prefix}: ${Object.keys(icons).length} 个图标`);
}

const file = join(ROOT, "tools", "icons-library.json");
writeFileSync(file, JSON.stringify(out), "utf8");
console.log(`已写入 tools/icons-library.json（${(readFileSync(file).length / 1024 / 1024).toFixed(2)} MB）`);