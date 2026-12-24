/* site.yaml 原地修补（从 Electron 版 yaml-patch.cjs 移植，挂在 window.YamlPatch） */
(function () {
  let yaml = null;
  const setYaml = (lib) => { if (lib) yaml = lib; };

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

  const blockEnd = (lines, keyLine) => {
    const indent = lines[keyLine].match(/^(\s*)/)[1].length;
    let lastContent = keyLine;
    let k = keyLine + 1;
    while (k < lines.length) {
      const line = lines[k];
      if (!line.trim()) { k += 1; continue; }
      if (line.match(/^(\s*)/)[1].length <= indent) break;
      lastContent = k;
      k += 1;
    }
    return lastContent + 1;
  };

  const nest = (keys, value) => keys.reduceRight((acc, key) => ({ [key]: acc }), value);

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

  window.YamlPatch = { yamlScalar, patchYamlText, patchYamlBlock, setYaml };
})();
