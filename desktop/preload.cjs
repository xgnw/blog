const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("api", {
  info: () => ipcRenderer.invoke("app:info"),
  posts: {
    list: () => ipcRenderer.invoke("posts:list"),
    create: (title) => ipcRenderer.invoke("md:create", { kind: "post", title }),
  },
  pages: {
    list: () => ipcRenderer.invoke("pages:list"),
    create: (title) => ipcRenderer.invoke("md:create", { kind: "page", title }),
  },
  md: {
    read: (kind, file) => ipcRenderer.invoke("md:read", { kind, file }),
    save: (kind, file, payload) => ipcRenderer.invoke("md:save", { kind, file, payload }),
    remove: (kind, file) => ipcRenderer.invoke("md:delete", { kind, file }),
    render: (md) => ipcRenderer.invoke("md:render", md),
  },
  data: {
    read: (name) => ipcRenderer.invoke("data:read", name),
    write: (name, value) => ipcRenderer.invoke("data:write", { name, value }),
    loveTodosDefault: () => ipcRenderer.invoke("data:loveTodosDefault"),
  },
  menu: {
    list: () => ipcRenderer.invoke("menu:list"),
    add: (entry) => ipcRenderer.invoke("menu:add", entry),
    save: (entries) => ipcRenderer.invoke("menu:save", entries),
    remove: (entry) => ipcRenderer.invoke("menu:remove", entry),
  },
  config: {
    load: () => ipcRenderer.invoke("config:load"),
    saveRaw: (raw) => ipcRenderer.invoke("config:saveRaw", raw),
    patch: (patch) => ipcRenderer.invoke("config:patch", patch),
    patchBlock: (blocks) => ipcRenderer.invoke("config:patchBlock", blocks),
  },
  image: {
    pick: () => ipcRenderer.invoke("image:pick", { copy: true }),
  },
  tasks: {
    build: () => ipcRenderer.invoke("task:build"),
    deploy: () => ipcRenderer.invoke("task:deploy"),
    kill: (id) => ipcRenderer.invoke("task:kill", id),
    onStart: (fn) => ipcRenderer.on("task:start", (_e, p) => fn(p)),
    onLog: (fn) => ipcRenderer.on("task:log", (_e, p) => fn(p)),
    onDone: (fn) => ipcRenderer.on("task:done", (_e, p) => fn(p)),
  },
  preview: {
    start: () => ipcRenderer.invoke("preview:start"),
    stop: () => ipcRenderer.invoke("preview:stop"),
    open: (url) => ipcRenderer.invoke("preview:open", url),
  },
  comments: {
    list: () => ipcRenderer.invoke("comments:list"),
    exec: (sql) => ipcRenderer.invoke("comments:exec", sql),
  },
  icons: {
    library: () => ipcRenderer.invoke("icons:library"),
  },
  shell: {
    openPath: (target) => ipcRenderer.invoke("shell:openPath", target),
    openExternal: (url) => ipcRenderer.invoke("shell:openExternal", url),
  },
});