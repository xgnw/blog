/* window.api —— 把 Electron preload 暴露的同一套接口，用 Tauri 命令 + 前端 JS 重新实现。
   前端 app.js 一行不用改。 */
(function () {
  const invoke = window.__TAURI__.core.invoke;
  const listen = window.__TAURI__.event.listen;
  const yaml = window.jsyaml;

  if (window.YamlPatch) window.YamlPatch.setYaml(yaml);

  const SITE_YAML = "content/site.yaml";
  let previewUrl = null;

  const readSite = () => invoke("site_read");
  const writeSite = (raw) => invoke("site_write", { raw });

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

  const unquote = (v) => String(v || "").trim().replace(/^["']|["']$/g, "");

  const listMenu = (text) => {
    const lines = text.split("\n");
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

  const quoteYaml = (value) =>
    /^[^\s:#][^:#]*$/.test(value) && !/[{}[\],&*!|>'"%@`]/.test(value)
      ? value
      : `"${String(value).replace(/"/g, '\\"')}"`;

  window.api = {
    info: async () => {
      const info = await invoke("studio_info");
      let siteTitle = "";
      let siteUrl = "";
      try {
        const data = yaml.load(await readSite()) || {};
        siteTitle = data?.site?.title || "";
        siteUrl = data?.site?.url || "";
      } catch {
        /* 配置坏了也不该挡住界面 */
      }
      return {
        root: info.root,
        distExists: info.distExists,
        nodePath: info.nodePath,
        siteTitle,
        siteUrl,
        preview: previewUrl,
      };
    },

    posts: {
      list: () => invoke("md_list", { kind: "post" }),
      create: (title) => invoke("md_create", { kind: "post", title }),
    },

    pages: {
      list: () => invoke("md_list", { kind: "page" }),
      create: (title) => invoke("md_create", { kind: "page", title }),
    },

    md: {
      read: (kind, file) => invoke("md_read", { kind, file }),
      save: (kind, file, payload) =>
        invoke("md_save", { kind, file: file || null, data: payload.data || {}, body: payload.body || "" }),
      remove: (kind, file) => invoke("md_delete", { kind, file }),
      render: (md) => Promise.resolve(window.marked ? window.marked.parse(String(md || "")) : String(md || "")),
    },

    data: {
      read: (name) => invoke("data_read", { name }),
      write: (name, value) => invoke("data_write", { name, value }),
      loveTodosDefault: async () => {
        try {
          const raw = await invoke("read_raw", { rel: "content/data/love-todos.default.json" });
          const list = JSON.parse(raw);
          return Array.isArray(list) ? list.map((item) => String(item ?? "")) : [];
        } catch {
          return [];
        }
      },
    },

    menu: {
      list: async () => listMenu(await readSite()),
      add: async ({ name, href }) => {
        const target = String(href || "").trim();
        const label = String(name || "").trim() || target;
        if (!target) return { ok: false, error: "缺少 href" };
        if (listMenu(await readSite()).some((entry) => entry.href === target)) {
          return { ok: true, changed: false };
        }
        const lines = (await readSite()).split("\n");
        const range = menuRange(lines);
        if (!range) return { ok: false, error: "site.yaml 里没有 menu: 段" };
        let insertAt = range.start + 1;
        for (let i = range.start + 1; i < range.end; i += 1) {
          if (/^\s*-\s*name:/.test(lines[i]) || /^\s*href:\s*/.test(lines[i])) insertAt = i + 1;
        }
        lines.splice(insertAt, 0, `  - name: ${label}`, `    href: ${target}`);
        await writeSite(lines.join("\n"));
        return { ok: true, changed: true };
      },
      save: async (entries) => {
        const list = (Array.isArray(entries) ? entries : [])
          .map((entry) => ({ name: String(entry?.name || "").trim(), href: String(entry?.href || "").trim() }))
          .filter((entry) => entry.href);
        const lines = (await readSite()).split("\n");
        const range = menuRange(lines);
        if (!range) return { ok: false, error: "site.yaml 里没有 menu: 段" };
        const block = ["menu:"];
        for (const entry of list) {
          block.push(`  - name: ${quoteYaml(entry.name || entry.href)}`, `    href: ${quoteYaml(entry.href)}`);
        }
        block.push("");
        let end = range.end;
        while (end > range.start + 1 && !lines[end - 1].trim()) end -= 1;
        lines.splice(range.start, end - range.start, ...block);
        let next = range.start + block.length;
        while (next < lines.length && !lines[next].trim()) lines.splice(next, 1);
        await writeSite(lines.join("\n"));
        return { ok: true, changed: true, count: list.length };
      },
      remove: async ({ href }) => {
        const target = String(href || "").trim();
        const lines = (await readSite()).split("\n");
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
        await writeSite(lines.join("\n"));
        return { ok: true, changed: true };
      },
    },

    config: {
      load: async () => {
        const raw = await readSite();
        return { raw, data: yaml.load(raw) || {} };
      },
      saveRaw: async (raw) => {
        yaml.load(raw); // 先校验语法
        await writeSite(raw);
        return true;
      },
      patch: async (patch) => {
        let raw = await readSite();
        const failed = [];
        for (const [keyPath, value] of Object.entries(patch || {})) {
          const next = window.YamlPatch.patchYamlText(raw, keyPath, value);
          if (next === null) failed.push(keyPath);
          else raw = next;
        }
        yaml.load(raw);
        await writeSite(raw);
        return { patched: Object.keys(patch || {}).length - failed.length, failed };
      },
      patchBlock: async (blocks) => {
        let raw = await readSite();
        const failed = [];
        for (const [keyPath, value] of Object.entries(blocks || {})) {
          const next = window.YamlPatch.patchYamlBlock(raw, keyPath, value);
          if (next === null) failed.push(keyPath);
          else raw = next;
        }
        yaml.load(raw);
        await writeSite(raw);
        return { patched: Object.keys(blocks || {}).length - failed.length, failed };
      },
    },

    image: {
      pick: () => invoke("image_pick"),
    },

    tasks: {
      build: () => invoke("task_build"),
      deploy: () => invoke("task_deploy"),
      upload: () => invoke("task_upload"),
      kill: (id) => invoke("task_kill", { id }),
      onStart: (fn) => listen("task-start", (ev) => fn(ev.payload)),
      onLog: (fn) => listen("task-log", (ev) => fn(ev.payload)),
      onDone: (fn) => listen("task-done", (ev) => fn(ev.payload)),
    },

    preview: {
      start: async () => {
        const r = await invoke("preview_start");
        previewUrl = r.url;
        return r;
      },
      stop: async () => {
        previewUrl = null;
        return invoke("preview_stop");
      },
      open: (url) => invoke("open_external", { url }),
    },

    comments: {
      list: () => invoke("comments_list"),
      exec: (sql) => invoke("comments_exec", { sql }),
    },

    icons: {
      library: async () => {
        try {
          return JSON.parse(await invoke("read_raw", { rel: "tools/icons-library.json" }));
        } catch {
          return {};
        }
      },
    },

    shell: {
      openPath: (target) => invoke("open_path", { path: target }),
      openExternal: (url) => invoke("open_external", { url }),
    },

    siteYamlPath: SITE_YAML,
  };
})();
