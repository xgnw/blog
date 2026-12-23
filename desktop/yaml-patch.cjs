/**
 * site.yaml 的原地修补工具。
 * 目标：只改用户动过的字段，保留注释、空行与原始顺序；
 * 遇到 site.yaml 里还不存在的键（比如第一次开启恩爱计时的 theme.sidebar.love），
 * 在父块末尾补一段，而不是报错。
 */
// 开发态直接 require；打包成 exe 后 app 目录里没有 node_modules，
// 由 main.cjs 用站点自己的 require 注入同一个 js-yaml 实例。
let yaml = null;
try {
  yaml = require("js-yaml");
} catch {
  yaml = null;
}
const setYaml = (lib) => {
  if (lib) yaml = lib;
};

const yamlScalar = (v) => {
  if (typeof v === "boolean" || typeof v === "number") return String(v);
  const s = String(v ?? "");
  if (s === "") return '""';
  if (
    /^[\s>|*&!%@`{}[\],#?:-]/.test(s) ||
    /: | #|\n/.test(s) ||
    /^(true|false|null|yes|no|on|off|~)$/i.test(s) ||
    /^\d+(\.\d+)?$/.test(s) ||
    /^\d{4}-\d{2}-\d{2}([T ][\d:.+Z-]*)?$/.test(s)
  ) {
    return `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
  }
  return s;
};

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 在 [scopeStart, scopeEnd) 里找到比 parentIndent 更深的 key 行，找不到返回 -1 */
const findKeyLine = (lines, key, scopeStart, scopeEnd, parentIndent) => {
  const re = new RegExp(`^(\\s*)${escapeRe(key)}:(\\s|$)`);
  for (let i = scopeStart; i < scopeEnd; i += 1) {
    const match = lines[i].match(re);
    if (!match) continue;
    if (match[1].length <= parentIndent) continue;
    return i;
  }
  return -1;
};

/** 某个键所在块的结束位置（不含），空块时等于 key 行的下一行 */
const blockEnd = (lines, keyLine) => {
  const indent = lines[keyLine].match(/^(\s*)/)[1].length;
  let lastContent = keyLine;
  let k = keyLine + 1;
  while (k < lines.length) {
    const line = lines[k];
    if (!line.trim()) {
      k += 1;
      continue;
    }
    if (line.match(/^(\s*)/)[1].length <= indent) break;
    lastContent = k;
    k += 1;
  }
  return lastContent + 1;
};

/** 构造嵌套对象：["love","enabled"] + value → { love: { enabled: value } } */
const nest = (keys, value) =>
  keys.reduceRight((acc, key) => ({ [key]: acc }), value);

/** 把缺失的键链写到父块末尾 */
const insertMissing = (lines, keys, value, scopeEnd, parentIndent) => {
  const baseIndent = parentIndent < 0 ? 0 : parentIndent + 2;
  const pad = " ".repeat(baseIndent);
  const body = yaml
    .dump(nest(keys, value), { lineWidth: -1, noRefs: true })
    .replace(/\n$/, "")
    .split("\n")
    .map((line) => (line.trim() ? pad + line : line));

  const insert = [];
  const prev = lines[scopeEnd - 1];
  if (prev !== undefined && prev.trim()) insert.push("");
  lines.splice(scopeEnd, 0, ...insert, ...body);
};

/**
 * 就地改一个标量：theme.sidebar.love.enabled = true
 * 键不存在时自动补一段；成功返回新文本，失败返回 null。
 */
const patchYamlText = (raw, keyPath, value) => {
  const parts = keyPath.split(".");
  const lines = raw.split(/\r?\n/);
  let scopeStart = 0;
  let scopeEnd = lines.length;
  let parentIndent = -1;

  for (let depth = 0; depth < parts.length; depth += 1) {
    const key = parts[depth];
    const found = findKeyLine(lines, key, scopeStart, scopeEnd, parentIndent);

    if (found === -1) {
      insertMissing(lines, parts.slice(depth), value, scopeEnd, parentIndent);
      return lines.join("\n");
    }

    if (depth === parts.length - 1) {
      const indent = lines[found].match(/^(\s*)/)[1].length;
      lines[found] = `${" ".repeat(indent)}${key}: ${yamlScalar(value)}`;
      return lines.join("\n");
    }

    parentIndent = lines[found].match(/^(\s*)/)[1].length;
    scopeStart = found + 1;
    scopeEnd = blockEnd(lines, found);
  }

  return null;
};

/**
 * 整块替换（菜单、标签、技能、恩爱设置这类列表/对象）；
 * 同样支持键不存在时自动创建。
 */
const patchYamlBlock = (raw, keyPath, value) => {
  const lines = raw.split(/\r?\n/);
  const parts = keyPath.split(".");
  let scopeStart = 0;
  let scopeEnd = lines.length;
  let parentIndent = -1;
  let found = -1;
  let indent = 0;

  for (let depth = 0; depth < parts.length; depth += 1) {
    const key = parts[depth];
    found = findKeyLine(lines, key, scopeStart, scopeEnd, parentIndent);

    if (found === -1) {
      insertMissing(lines, parts.slice(depth), value, scopeEnd, parentIndent);
      return lines.join("\n");
    }

    indent = lines[found].match(/^(\s*)/)[1].length;
    parentIndent = indent;
    scopeStart = found + 1;
    scopeEnd = blockEnd(lines, found);
  }

  const pad = " ".repeat(indent + 2);
  const body = yaml
    .dump(value, { lineWidth: -1, noRefs: true })
    .replace(/\n$/, "")
    .split("\n")
    .map((line) => (line.trim() ? pad + line : line));

  return [...lines.slice(0, found + 1), ...body, ...lines.slice(scopeEnd)].join("\n");
};

module.exports = { yamlScalar, patchYamlText, patchYamlBlock, setYaml };