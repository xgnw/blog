/**
 * 把 iconify 图标本地化：
 * 1. 用 tools/icons-subset.json 生成 dist/assets/local-icons.js（自带 iconify-icon 组件，不联网）；
 * 2. 给 dist 下每个 html 的 <head> 插入这个脚本（在 main.js 之前执行，组件注册后 iconify 运行时不会重复注册）。
 * 由 tools/build.mjs 在构建末尾调用，也可单独运行：node tools/inline-icons.mjs
 */
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";

const component = (iconData) => `(function () {
  if (typeof window === "undefined" || customElements.get("iconify-icon")) return;
  var DATA = ${iconData};
  function buildSvg(name) {
    var seg = String(name || "").split(":");
    var set = DATA[seg[0]];
    if (!set) return "";
    var icon = set.icons[seg[1]];
    if (!icon) return "";
    var setW = set.width || 16;
    var vbW = icon.width || setW;
    var vbH = icon.height || vbW;
    var left = icon.left || 0;
    var top = icon.top || 0;
    var body = icon.body;
    var transform = [];
    if (left || top) transform.push("translate(" + left + " " + top + ")");
    if (icon.rotate) transform.push("rotate(" + icon.rotate + " " + vbW / 2 + " " + vbH / 2 + ")");
    if (icon.hFlip) transform.push("translate(" + vbW + " 0) scale(-1 1)");
    if (icon.vFlip) transform.push("translate(0 " + vbH + ") scale(1 -1)");
    if (transform.length) body = '<g transform="' + transform.join(" ") + '">' + body + "</g>";
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + vbW + " " + vbH +
      '" width="100%" height="100%" aria-hidden="true" focusable="false">' + body + "</svg>";
  }
  var style = document.createElement("style");
  style.textContent = "iconify-icon{display:inline-block;width:1em;height:1em;vertical-align:-0.125em;overflow:hidden;box-sizing:border-box}iconify-icon>svg{display:block;width:100%;height:100%}";
  document.head.appendChild(style);
  var Icon = function () { return Reflect.construct(HTMLElement, [], Icon); };
  Icon.prototype = Object.create(HTMLElement.prototype);
  Icon.prototype.constructor = Icon;
  Object.setPrototypeOf(Icon, HTMLElement);
  Icon.observedAttributes = ["icon"];
  Icon.prototype.connectedCallback = function () { this.renderIcon(); };
  Icon.prototype.attributeChangedCallback = function () { this.renderIcon(); };
  Icon.prototype.renderIcon = function () {
    var name = this.getAttribute("icon") || "";
    if (this.__iconName === name) return;
    this.__iconName = name;
    var svg = buildSvg(name);
    this.innerHTML = svg || "";
  };
  customElements.define("iconify-icon", Icon);
})();
`;

const walk = (dir, acc = []) => {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, acc);
    else if (name.endsWith(".html")) acc.push(full);
  }
  return acc;
};

export function localizeIcons(root = process.cwd()) {
  const subset = join(root, "tools", "icons-subset.json");
  if (!existsSync(subset)) {
    console.warn("⚠ 跳过图标本地化：缺少 tools/icons-subset.json（先运行 node tools/fetch-icons.mjs）");
    return;
  }
  const distDir = join(root, "dist");
  const assetsDir = join(distDir, "assets");
  if (!existsSync(assetsDir)) {
    console.warn("⚠ 跳过图标本地化：dist/assets 不存在");
    return;
  }
  const data = JSON.parse(readFileSync(subset, "utf8"));
  const out = join(assetsDir, "local-icons.js");
  writeFileSync(out, component(JSON.stringify(data)), "utf8");

  const TAG = '<script src="/assets/local-icons.js"></script>';
  let patched = 0;
  for (const file of walk(distDir)) {
    let html = readFileSync(file, "utf8");
    if (html.includes("/assets/local-icons.js")) continue;
    if (!html.includes("<head>")) continue;
    html = html.replace("<head>", "<head>\n" + TAG);
    writeFileSync(file, html, "utf8");
    patched += 1;
  }
  const kb = (readFileSync(out).length / 1024).toFixed(1);
  console.log(`✅ 图标已本地化：local-icons.js ${kb} KB，注入 ${patched} 个页面`);
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, "/")}` || process.argv[1].endsWith("inline-icons.mjs")) {
  localizeIcons();
}