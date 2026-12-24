const ipcApi = window.api;

/* ------------------------------ 小工具 ------------------------------ */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const esc = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[ch]);

const prettyDate = (value) =>
  String(value || "")
    .replace("T", " ")
    .replace(/\.\d+/, "")
    .replace(/([+-]\d{2}:\d{2}|Z)$/, "");

const toast = (message, isError = false) => {
  const node = $("#toast");
  node.textContent = message;
  node.classList.toggle("is-error", isError);
  node.hidden = false;
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => {
    node.hidden = true;
  }, 2600);
};

const state = {
  view: "posts",
  info: null,
  posts: [],
  pages: [],
  moments: [],
  photos: [],
  links: [],
  works: [],
  loveTodos: [],
  menu: [],
  menuDraft: [],
  footerOrder: ["copyright", "halo", "records", "provider", "runtime"],
  todoSelected: new Set(),
  current: null,
  search: "",
  showPreview: false,
  task: { id: null, running: false, log: "" },
  busy: false,
};

const PAGE_TEMPLATES = [
  { value: "page.html", label: "普通页面" },
  { value: "message.html", label: "留言板" },
  { value: "sponsor.html", label: "赞助名单" },
  { value: "business.html", label: "服务页" },
  { value: "love.html", label: "恩爱页" },
];

const VIEW_META = {
  posts: { title: "文章", action: '<button class="btn btn-primary" id="btn-new">新建文章</button>' },
  pages: { title: "页面", action: '<button class="btn btn-primary" id="btn-new">新建页面</button>' },
  moments: { title: "瞬间", action: '<button class="btn btn-primary" id="btn-new-moment">写一条瞬间</button>' },
  photos: { title: "图库", action: '<button class="btn btn-primary" id="btn-new-album">新建影集</button>' },
  links: { title: "友链", action: "" },
  works: { title: "作品", action: '<button class="btn btn-primary" id="btn-new-work">新建作品</button>' },
  "love-todos": {
    title: "情侣清单",
    action:
      '<button class="btn" id="btn-reset-love-todos">恢复默认</button><button class="btn" id="btn-add-love-todo">加一条</button><button class="btn btn-primary" id="btn-save-love-todos">保存清单</button>',
  },
  comments: { title: "评论", action: '<button class="btn" id="btn-reload-comments">刷新</button>' },
  deploy: { title: "构建与部署", action: "" },
  menu: {
    title: "顶部菜单",
    action: '<button class="btn" id="btn-add-menu">加一项</button><button class="btn btn-primary" id="btn-save-menu">保存菜单</button>',
  },
  footer: {
    title: "页脚顺序",
    action:
      '<button class="btn" id="btn-reset-footer">恢复默认</button><button class="btn btn-primary" id="btn-save-footer">保存顺序</button>',
  },
  settings: { title: "站点设置", action: "" },
};

/* ------------------------------ 顶部/导航 ------------------------------ */

const switchView = (view) => {
  if (state.current?.dirty && !confirm("当前内容还没保存，确定要离开吗？")) return;
  state.view = view;
  state.current = null;
  state.showPreview = false;
  $$(".nav-item").forEach((item) => item.classList.toggle("is-active", item.dataset.view === view));
  $("#view-title").textContent = VIEW_META[view].title;
  $("#topbar-actions").innerHTML = VIEW_META[view].action;
  render();
  bindTopbar();
};

const bindTopbar = () => {
  const newBtn = $("#btn-new");
  if (newBtn) {
    newBtn.addEventListener("click", async () => {
      const kind = state.view === "pages" ? "page" : "post";
      const created = kind === "page" ? await ipcApi.pages.create("新页面") : await ipcApi.posts.create("新文章");
      await reloadCurrentKind(kind);
      openEditor(kind, created.file);
    });
  }
  const momentBtn = $("#btn-new-moment");
  if (momentBtn) momentBtn.addEventListener("click", () => openMomentModal(-1));
  const albumBtn = $("#btn-new-album");
  if (albumBtn) albumBtn.addEventListener("click", () => openAlbumModal(-1));
  const reloadBtn = $("#btn-reload-comments");
  if (reloadBtn) reloadBtn.addEventListener("click", loadComments);
  const workBtn = $("#btn-new-work");
  if (workBtn) workBtn.addEventListener("click", () => openWorkModal(-1));

  const addTodoBtn = $("#btn-add-love-todo");
  if (addTodoBtn) {
    addTodoBtn.addEventListener("click", () => {
      state.loveTodos.push("");
      updateCounts();
      render();
      const inputs = $$("[data-love-todo-text]");
      inputs[inputs.length - 1]?.focus();
    });
  }

  const saveTodoBtn = $("#btn-save-love-todos");
  if (saveTodoBtn) {
    saveTodoBtn.addEventListener("click", async () => {
      const list = state.loveTodos.map((text) => String(text || "").trim()).filter(Boolean);
      await ipcApi.data.write("love-todos", list);
      state.loveTodos = list;
      updateCounts();
      render();
      toast(`已保存 ${list.length} 条`);
    });
  }

  const resetTodoBtn = $("#btn-reset-love-todos");
  if (resetTodoBtn) {
    resetTodoBtn.addEventListener("click", async () => {
      const defaults = await ipcApi.data.loveTodosDefault();
      if (!Array.isArray(defaults) || !defaults.length) {
        toast("没找到默认清单");
        return;
      }
      if (!confirm(`用默认的 ${defaults.length} 条覆盖当前清单？会立即保存。`)) return;
      await ipcApi.data.write("love-todos", defaults);
      state.loveTodos = defaults.slice();
      updateCounts();
      render();
      toast(`已恢复 ${defaults.length} 条默认清单`);
    });
  }

  const addMenuBtn = $("#btn-add-menu");
  if (addMenuBtn) {
    addMenuBtn.addEventListener("click", () => {
      state.menuDraft.push({ name: "", href: "" });
      updateCounts();
      render();
      const inputs = $$("[data-menu-name]");
      inputs[inputs.length - 1]?.focus();
    });
  }

  const saveMenuBtn = $("#btn-save-menu");
  if (saveMenuBtn) {
    saveMenuBtn.addEventListener("click", async () => {
      const list = state.menuDraft
        .map((entry) => ({ name: String(entry.name || "").trim(), href: String(entry.href || "").trim() }))
        .filter((entry) => entry.href);
      if (!list.length) {
        toast("至少要保留一项菜单");
        return;
      }
      const result = await ipcApi.menu.save(list);
      if (!result || !result.ok) {
        toast(result?.error || "保存失败");
        return;
      }
      state.menu = list;
      state.menuDraft = list.map((entry) => ({ ...entry }));
      updateCounts();
      render();
      toast(`已保存 ${list.length} 项菜单，记得去构建部署`);
    });
  }

  const saveFooterBtn = $("#btn-save-footer");
  if (saveFooterBtn) {
    saveFooterBtn.addEventListener("click", async () => {
      const order = normalizeFooterOrder(state.footerOrder);
      try {
        const result = await ipcApi.config.patchBlock({ "theme.footer.order": order });
        if (result?.failed?.length) {
          toast(`写入失败：${result.failed.join("、")}`, true);
          return;
        }
        state.footerOrder = order;
        toast("已保存页脚顺序，记得去构建部署");
        render();
      } catch (error) {
        toast(`保存失败：${error.message}`, true);
      }
    });
  }

  const resetFooterBtn = $("#btn-reset-footer");
  if (resetFooterBtn) {
    resetFooterBtn.addEventListener("click", () => {
      state.footerOrder = [...FOOTER_DEFAULT_ORDER];
      render();
      toast("已恢复默认顺序，别忘了保存");
    });
  }
};

/* ------------------------------ 渲染入口 ------------------------------ */

const render = () => {
  const box = $("#workspace");
  box.innerHTML = "";
  const renderers = {
    posts: renderPosts,
    pages: renderPages,
    moments: renderMoments,
    photos: renderPhotos,
    links: renderLinks,
    works: renderWorks,
    "love-todos": renderLoveTodos,
    comments: renderComments,
    deploy: renderDeploy,
    menu: renderMenu,
    footer: renderFooterOrder,
    settings: renderSettings,
  };
  renderers[state.view](box);
};

const reloadCurrentKind = async (kind) => {
  if (kind === "page") state.pages = await ipcApi.pages.list();
  else state.posts = await ipcApi.posts.list();
  updateCounts();
};

const updateCounts = () => {
  $("#count-posts").textContent = state.posts.length;
  $("#count-pages").textContent = state.pages.length;
  $("#count-moments").textContent = state.moments.length;
  $("#count-photos").textContent = state.photos.reduce((sum, group) => sum + (group.photos?.length || 0), 0);
  const worksCount = $("#count-works");
  if (worksCount) worksCount.textContent = state.works.length;
  const loveCount = $("#count-love-todos");
  if (loveCount) loveCount.textContent = state.loveTodos.length;
  const menuCount = $("#count-menu");
  if (menuCount) menuCount.textContent = state.menuDraft.length || state.menu.length;
};

/* ------------------------------ 文章/页面 ------------------------------ */

const menuHref = (slug) => `/${String(slug || "").replace(/^\/+|\/+$/g, "")}`;
const menuHas = (slug) => {
  const target = menuHref(slug);
  return state.menu.some((entry) => String(entry.href || "").replace(/\/+$/, "") === target);
};

const markdownItem = (item, active) => {
  const isPage = item.kind === "page";
  const url = menuHref(item.slug);
  const template = item.template || "page.html";
  const templateLabel = PAGE_TEMPLATES.find((tpl) => tpl.value === template)?.label || template;
  const inMenu = isPage && menuHas(item.slug);
  const meta = isPage
    ? `${esc(url)} · ${esc(templateLabel)}${inMenu ? " · 已在菜单" : ""}`
    : `${esc(item.date || item.slug)}${item.draft ? ' · <span class="badge is-draft">草稿</span>' : ""}`;
  return `
  <button class="list-item ${active ? "is-active" : ""}" data-file="${esc(item.file)}">
    <strong>${esc(item.title || item.slug)}</strong>
    <small>${meta}</small>
  </button>
`;
};

const renderPosts = (box) => {
  const kind = "post";
  const list = state.posts.filter((item) => {
    if (!state.search) return true;
    const q = state.search.toLowerCase();
    return (
      String(item.title).toLowerCase().includes(q) ||
      String(item.slug).toLowerCase().includes(q) ||
      item.categories.join(",").toLowerCase().includes(q) ||
      item.tags.join(",").toLowerCase().includes(q)
    );
  });

  box.innerHTML = `
    <div class="split">
      <div class="list-pane">
        <div class="list-tools">
          <input class="input" id="list-search" placeholder="搜索标题 / 分类 / 标签" value="${esc(state.search)}" />
        </div>
        <div class="list-scroll" id="list-scroll">
          ${list.map((item) => markdownItem(item, state.current?.file === item.file)).join("") ||
            '<div class="empty">还没有文章</div>'}
        </div>
      </div>
      <div class="edit-pane" id="edit-pane">${
        state.current?.kind === kind ? "" : '<div class="empty">从左边选一篇文章，或点右上角新建</div>'
      }</div>
    </div>`;

  $("#list-search").addEventListener("input", (event) => {
    state.search = event.target.value;
    const scroll = $("#list-scroll");
    const filtered = state.posts.filter((item) => {
      if (!state.search) return true;
      const q = state.search.toLowerCase();
      return (
        String(item.title).toLowerCase().includes(q) ||
        String(item.slug).toLowerCase().includes(q) ||
        item.categories.join(",").toLowerCase().includes(q) ||
        item.tags.join(",").toLowerCase().includes(q)
      );
    });
    scroll.innerHTML =
      filtered.map((item) => markdownItem(item, state.current?.file === item.file)).join("") ||
      '<div class="empty">没有匹配的文章</div>';
    bindListItems(kind);
  });

  bindListItems(kind);

  if (state.current?.kind === kind) renderEditor($("#edit-pane"), kind);
};

const renderPages = (box) => {
  const kind = "page";
  box.innerHTML = `
    <div class="split">
      <div class="list-pane">
        <div class="list-tools">
          <input class="input" id="list-search" placeholder="搜索页面" value="${esc(state.search)}" />
        </div>
        <div class="list-scroll" id="list-scroll">
          ${state.pages
            .filter((item) => !state.search || String(item.title).toLowerCase().includes(state.search.toLowerCase()))
            .map((item) => markdownItem(item, state.current?.file === item.file))
            .join("") || '<div class="empty">还没有页面</div>'}
        </div>
      </div>
      <div class="edit-pane" id="edit-pane">${
        state.current?.kind === kind ? "" : '<div class="empty">页面对应 /slug/ 地址，比如「关于」</div>'
      }</div>
    </div>`;

  $("#list-search").addEventListener("input", (event) => {
    state.search = event.target.value;
    render();
  });
  bindListItems(kind);
  if (state.current?.kind === kind) renderEditor($("#edit-pane"), kind);
};

const bindListItems = (kind) => {
  $$(".list-item").forEach((item) => {
    item.addEventListener("click", () => openEditor(kind, item.dataset.file));
  });
};

const openEditor = async (kind, file) => {
  if (state.current?.dirty && !confirm("当前内容还没保存，切换会丢掉修改，继续吗？")) return;
  const loaded = await ipcApi.md.read(kind, file);
  state.current = { kind, file, data: loaded.data, body: loaded.body, dirty: false };
  state.showPreview = false;
  render();
  if (kind === "page") {
    const titleEl = $("#view-title");
    if (titleEl && state.view === "pages") titleEl.textContent = `页面 · ${loaded.data?.title || file}`;
  }
};

const renderEditor = (pane, kind) => {
  if (!pane) return;
  const { data, body } = state.current;
  const isPost = kind === "post";
  const currentSlug = data.slug || state.current.file.replace(/\.md$/i, "");
  const inMenuNow = menuHas(currentSlug);
  const currentTemplate = data.template || "page.html";
  pane.innerHTML = `
    <div class="edit-body">
      <div class="toolbar">
        <button class="btn btn-primary" id="btn-save">保存</button>
        <button class="btn" id="btn-toggle-preview">${state.showPreview ? "继续编辑" : "预览"}</button>
        <div class="divider"></div>
        <button class="btn btn-ghost" id="btn-upload">插入图片</button>
        <button class="btn btn-ghost" id="btn-open-web">在站点打开</button>
        <div style="flex:1"></div>
        <button class="btn btn-danger" id="btn-delete">删除</button>
      </div>

      <div class="field-row">
        <div class="field" style="flex:2">
          <label>标题</label>
          <input class="input" data-field="title" value="${esc(data.title)}" />
        </div>
        <div class="field">
          <label>${isPost ? "发布时间" : "日期"}</label>
          <input class="input" data-field="date" value="${esc(data.date)}" placeholder="2026-12-13 10:00:00" />
        </div>
      </div>

      <div class="field-row">
        <div class="field">
          <label>地址（slug）</label>
          <input class="input" data-field="slug" value="${esc(data.slug)}" placeholder="${esc(
          state.current.file.replace(/\.md$/i, ""),
        )}" />
        </div>
        <div class="field">
          <label>封面图</label>
          <input class="input" data-field="cover" value="${esc(data.cover)}" placeholder="https://… 或 /uploads/…" />
        </div>
      </div>

      ${
        isPost
          ? `<div class="field-row">
              <div class="field">
                <label>分类（逗号分隔）</label>
                <input class="input" data-field="categories" value="${esc(data.categories.join(", "))}" />
              </div>
              <div class="field">
                <label>标签（逗号分隔）</label>
                <input class="input" data-field="tags" value="${esc(data.tags.join(", "))}" />
              </div>
            </div>
            <div class="field">
              <label>摘要（留空自动截取正文）</label>
              <textarea class="textarea" rows="2" data-field="excerpt">${esc(data.excerpt)}</textarea>
            </div>
            <div class="row-gap" style="margin-bottom:14px">
              <label class="checkline"><input type="checkbox" data-field="pinned" ${data.pinned ? "checked" : ""} /> 置顶</label>
              <label class="checkline"><input type="checkbox" data-field="draft" ${data.draft ? "checked" : ""} /> 草稿（不参与构建）</label>
            </div>`
          : `<div class="field-row">
              <div class="field">
                <label>页面模板</label>
                <select class="input" data-field="template">
                  ${PAGE_TEMPLATES.map(
                    (tpl) =>
                      `<option value="${tpl.value}" ${currentTemplate === tpl.value ? "selected" : ""}>${tpl.label}（${tpl.value}）</option>`,
                  ).join("")}
                </select>
              </div>
              <div class="field">
                <label>顶部菜单</label>
                <label class="checkline"><input type="checkbox" data-field="inMenu" ${
                  inMenuNow ? "checked" : ""
                } /> 在导航里显示这个页面</label>
                <p class="hint">勾选后写进 site.yaml 的 menu，菜单名用页面标题</p>
              </div>
            </div>
            <div class="row-gap" style="margin-bottom:14px">
              <label class="checkline"><input type="checkbox" data-field="allowComment" ${data.allowComment ? "checked" : ""} /> 允许评论（留言板需要勾上）</label>
            </div>`
      }

      <div class="field">
        <label>正文（Markdown）</label>
        ${
          state.showPreview
            ? `<div class="preview-box" id="preview-box">渲染中…</div>`
            : `<textarea class="textarea editor-area" id="body-input" spellcheck="false">${esc(body)}</textarea>`
        }
      </div>
      <p class="hint">快捷键 Ctrl+S 保存。保存后要生效，去「构建与部署」点一次构建。</p>
    </div>`;

  const collect = () => {
    const get = (field) => $(`[data-field="${field}"]`, pane);
    const payload = {
      data: {
        title: get("title")?.value.trim() || "未命名",
        date: get("date")?.value.trim(),
        slug: get("slug")?.value.trim(),
        cover: get("cover")?.value.trim(),
        categories: (get("categories")?.value || "")
          .split(/[,，]/)
          .map((s) => s.trim())
          .filter(Boolean),
        tags: (get("tags")?.value || "")
          .split(/[,，]/)
          .map((s) => s.trim())
          .filter(Boolean),
        excerpt: get("excerpt")?.value.trim() || "",
        pinned: Boolean(get("pinned")?.checked),
        draft: Boolean(get("draft")?.checked),
        allowComment: Boolean(get("allowComment")?.checked),
        template: get("template")?.value || "",
      },
      body: $("#body-input", pane)?.value ?? state.current.body,
      inMenu: Boolean(get("inMenu")?.checked),
    };
    return payload;
  };

  pane.addEventListener("input", () => {
    if (state.current) state.current.dirty = true;
  });

  $("#btn-save", pane).addEventListener("click", async () => {
    const payload = collect();
    const prevSlug = state.current.data.slug || state.current.file.replace(/\.md$/i, "");
    state.current.body = payload.body;
    const saved = await ipcApi.md.save(kind, state.current.file, payload);
    state.current.file = saved.file;
    state.current.data = payload.data;
    state.current.dirty = false;

    // 独立页面：同步顶部菜单（site.yaml 的 menu 段）
    if (kind === "page") {
      const oldSlug = prevSlug;
      const nextSlug = payload.data.slug || prevSlug;
      const oldUrl = menuHref(oldSlug);
      const newUrl = menuHref(nextSlug);
      if (payload.inMenu) {
        if (oldUrl !== newUrl && menuHas(oldSlug)) await ipcApi.menu.remove({ href: oldUrl });
        const result = await ipcApi.menu.add({ name: payload.data.title, href: newUrl });
        if (result && result.ok === false) toast(result.error || "写入菜单失败", true);
      } else {
        if (menuHas(oldSlug)) await ipcApi.menu.remove({ href: oldUrl });
        if (newUrl !== oldUrl && menuHas(nextSlug)) await ipcApi.menu.remove({ href: newUrl });
      }
      state.menu = await ipcApi.menu.list();
      state.menuDraft = state.menu.map((item) => ({ name: item.name || "", href: item.href || "" }));
      updateCounts();
    }

    await reloadCurrentKind(kind);
    toast("已保存到 content/" + (kind === "page" ? "pages" : "posts"));
    render();
  });

  $("#btn-toggle-preview", pane).addEventListener("click", async () => {
    const payload = collect();
    state.current.body = payload.body;
    state.current.data = payload.data;
    state.showPreview = !state.showPreview;
    render();
  });

  $("#btn-upload", pane).addEventListener("click", async () => {
    const { files } = await ipcApi.image.pick();
    if (!files.length) return;
    const textarea = $("#body-input", pane);
    const snippet = files.map((f) => `![](${f.url})`).join("\n");
    if (textarea) {
      const start = textarea.selectionStart;
      textarea.value = `${textarea.value.slice(0, start)}${snippet}${textarea.value.slice(textarea.selectionEnd)}`;
      textarea.dispatchEvent(new Event("input"));
    }
    toast(`已复制 ${files.length} 张图到 public/uploads`);
  });

  $("#btn-open-web", pane).addEventListener("click", () => {
    const slug = state.current.data.slug || state.current.file.replace(/\.md$/i, "");
    const base = state.info?.siteUrl || "https://xgnw-blog.pages.dev";
    const url = kind === "post" ? `${base}/${slug}.html` : `${base}/${slug}/`;
    ipcApi.shell.openExternal(url);
  });

  $("#btn-delete", pane).addEventListener("click", async () => {
    if (!confirm(`删除「${state.current.data.title}」？这一步不能撤销。`)) return;
    await ipcApi.md.remove(kind, state.current.file);
    state.current = null;
    await reloadCurrentKind(kind);
    toast("已删除");
    render();
  });

  if (state.showPreview) {
    const box = $("#preview-box", pane);
    ipcApi.md.render(state.current.body).then((html) => {
      box.innerHTML = html;
    });
  }

  const textarea = $("#body-input", pane);
  if (textarea) {
    textarea.addEventListener("keydown", (event) => {
      if (event.key === "Tab") {
        event.preventDefault();
        const start = textarea.selectionStart;
        textarea.value = `${textarea.value.slice(0, start)}  ${textarea.value.slice(textarea.selectionEnd)}`;
        textarea.selectionStart = textarea.selectionEnd = start + 2;
      }
    });
  }
};

/* ------------------------------ 瞬间 ------------------------------ */

const renderMoments = (box) => {
  box.innerHTML = `
    <div class="stack">
      ${
        state.moments.length
          ? state.moments
              .map(
                (item, index) => `
        <div class="card">
          <div class="card-head">
            <strong>${esc(prettyDate(item.date))}</strong>
            <div class="row-gap">
              <button class="btn btn-sm" data-edit-moment="${index}">编辑</button>
              <button class="btn btn-sm btn-danger" data-del-moment="${index}">删除</button>
            </div>
          </div>
          <p style="margin:0 0 10px; white-space:pre-wrap">${esc(item.content || "")}</p>
          ${
            (item.media || []).length
              ? `<div class="photo-grid" style="margin-bottom:8px">${item.media
                  .map(
                    (m) =>
                      `<div class="photo-card"><img src="${esc(m.url)}" alt="" /><div class="photo-meta"><span>${esc(
                        m.type || "PHOTO",
                      )}</span></div></div>`,
                  )
                  .join("")}</div>`
              : ""
          }
          <div class="row-gap">${(item.tags || [])
            .map((tag) => `<span class="tag-chip">#${esc(tag)}</span>`)
            .join("")}</div>
        </div>`,
              )
              .join("")
          : '<div class="empty">还没有瞬间</div>'
      }
    </div>`;

  $$("[data-edit-moment]").forEach((btn) =>
    btn.addEventListener("click", () => openMomentModal(Number(btn.dataset.editMoment))),
  );
  $$("[data-del-moment]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      const index = Number(btn.dataset.delMoment);
      if (!confirm("删除这条瞬间？")) return;
      state.moments.splice(index, 1);
      await ipcApi.data.write("moments", state.moments);
      updateCounts();
      render();
      toast("已删除");
    }),
  );
};

const openMomentModal = (index) => {
  const item = index >= 0 ? state.moments[index] : { date: nowText(), content: "", tags: [], media: [] };
  const mask = openModal(
    index >= 0 ? "编辑瞬间" : "写一条瞬间",
    `
    <div class="field">
      <label>时间</label>
      <input class="input" id="m-date" value="${esc(prettyDate(item.date) || nowText())}" />
    </div>
    <div class="field">
      <label>内容</label>
      <textarea class="textarea" id="m-content" rows="5">${esc(item.content || "")}</textarea>
    </div>
    <div class="field">
      <label>标签（逗号分隔）</label>
      <input class="input" id="m-tags" value="${esc((item.tags || []).join(", "))}" />
    </div>
    <div class="field">
      <label>图片 / 媒体地址（每行一个）</label>
      <textarea class="textarea" id="m-media" rows="3">${esc(
        (item.media || []).map((m) => m.url).join("\n"),
      )}</textarea>
      <div class="row-gap" style="margin-top:6px">
        <button class="btn btn-sm" id="m-pick">从本地选择图片</button>
      </div>
    </div>
  `,
  );

  $("#m-pick", mask).addEventListener("click", async () => {
    const { files } = await ipcApi.image.pick();
    if (!files.length) return;
    const area = $("#m-media", mask);
    area.value = [area.value.trim(), ...files.map((f) => f.url)].filter(Boolean).join("\n");
  });

  const foot = document.createElement("div");
  foot.className = "modal-foot";
  foot.innerHTML = `<button class="btn" id="m-cancel">取消</button><button class="btn btn-primary" id="m-save">保存</button>`;
  $(".modal", mask).append(foot);

  $("#m-cancel", mask).addEventListener("click", () => mask.remove());
  $("#m-save", mask).addEventListener("click", async () => {
    const next = {
      ...item,
      date: $("#m-date", mask).value.trim() || nowText(),
      content: $("#m-content", mask).value.trim(),
      tags: $("#m-tags", mask)
        .value.split(/[,，]/)
        .map((s) => s.trim())
        .filter(Boolean),
      media: $("#m-media", mask)
        .value.split("\n")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((url) => ({ type: /\.(mp4|webm|mov)$/i.test(url) ? "VIDEO" : "PHOTO", url })),
    };
    if (!next.id) next.id = `${next.date.slice(0, 10)}-${Math.random().toString(36).slice(2, 6)}`;
    if (index >= 0) state.moments[index] = next;
    else state.moments.unshift(next);
    await ipcApi.data.write("moments", state.moments);
    mask.remove();
    updateCounts();
    render();
    toast("已保存");
  });
};

/* ------------------------------ 图库 ------------------------------ */

const renderPhotos = (box) => {
  box.innerHTML = `
    <div class="stack">
      ${
        state.photos.length
          ? state.photos
              .map(
                (group, gi) => `
        <div class="card">
          <div class="card-head">
            <div>
              <strong>${esc(group.name || "未命名影集")}</strong>
              <div class="muted">/${esc(group.slug || "album")} · ${(group.photos || []).length} 张</div>
            </div>
            <div class="row-gap">
              <button class="btn btn-sm" data-add-photo="${gi}">添加照片</button>
              <button class="btn btn-sm" data-edit-album="${gi}">编辑影集</button>
              <button class="btn btn-sm btn-danger" data-del-album="${gi}">删除</button>
            </div>
          </div>
          ${
            (group.photos || []).length
              ? `<div class="photo-grid">${group.photos
                  .map(
                    (photo, pi) => `
                <div class="photo-card">
                  <img src="${esc(photo.url)}" alt="" loading="lazy" />
                  <div class="photo-meta">
                    <strong>${esc(photo.name || "未命名")}</strong>
                    <span>${esc(photo.description || "")}</span>
                    <div class="row-gap" style="margin-top:4px">
                      <button class="btn btn-sm btn-ghost" data-del-photo="${gi}:${pi}">移除</button>
                    </div>
                  </div>
                </div>`,
                  )
                  .join("")}</div>`
              : '<div class="empty">这个影集还没有照片</div>'
          }
        </div>`,
              )
              .join("")
          : '<div class="empty">还没有影集，点右上角新建</div>'
      }
    </div>`;

  const save = async () => {
    await ipcApi.data.write("photos", state.photos);
    updateCounts();
    render();
  };

  $$("[data-edit-album]").forEach((btn) =>
    btn.addEventListener("click", () => openAlbumModal(Number(btn.dataset.editAlbum))),
  );
  $$("[data-add-photo]").forEach((btn) =>
    btn.addEventListener("click", () => addPhotos(Number(btn.dataset.addPhoto), save)),
  );
  $$("[data-del-album]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      if (!confirm("删除这个影集（含全部照片记录）？")) return;
      state.photos.splice(Number(btn.dataset.delAlbum), 1);
      await save();
      toast("已删除");
    }),
  );
  $$("[data-del-photo]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      const [gi, pi] = btn.dataset.delPhoto.split(":").map(Number);
      state.photos[gi].photos.splice(pi, 1);
      await save();
    }),
  );
};

const openAlbumModal = (index) => {
  const group = index >= 0 ? state.photos[index] : { name: "", slug: "", description: "", date: nowText(), photos: [] };
  const mask = openModal(
    index >= 0 ? "编辑影集" : "新建影集",
    `
    <div class="field-row">
      <div class="field">
        <label>影集名称</label>
        <input class="input" id="a-name" value="${esc(group.name || "")}" placeholder="旅途" />
      </div>
      <div class="field">
        <label>地址（slug）</label>
        <input class="input" id="a-slug" value="${esc(group.slug || "")}" placeholder="travel" />
      </div>
    </div>
    <div class="field">
      <label>描述</label>
      <input class="input" id="a-desc" value="${esc(group.description || "")}" />
    </div>
    <p class="hint">新影集建好后，在列表里点「添加照片」逐个补充图片和说明。</p>
  `,
  );
  const foot = document.createElement("div");
  foot.className = "modal-foot";
  foot.innerHTML = `<button class="btn" id="a-cancel">取消</button><button class="btn btn-primary" id="a-save">保存</button>`;
  $(".modal", mask).append(foot);

  $("#a-cancel", mask).addEventListener("click", () => mask.remove());
  $("#a-save", mask).addEventListener("click", async () => {
    const name = $("#a-name", mask).value.trim() || "未命名影集";
    const slug =
      $("#a-slug", mask).value.trim() ||
      name
        .toLowerCase()
        .replace(/[^\w\u4e00-\u9fa5-]+/g, "-")
        .replace(/^-+|-+$/g, "");
    const next = { ...group, name, slug, description: $("#a-desc", mask).value.trim() };
    if (index >= 0) state.photos[index] = next;
    else state.photos.push(next);
    await ipcApi.data.write("photos", state.photos);
    mask.remove();
    updateCounts();
    render();
    toast("已保存");
  });
};

const addPhotos = (groupIndex, done) => {
  const mask = openModal(
    "添加照片",
    `
    <div class="field">
      <label>标题</label>
      <input class="input" id="p-name" placeholder="日落" />
    </div>
    <div class="field">
      <label>图片地址</label>
      <input class="input" id="p-url" placeholder="https://… 或点下面选择本地图片" />
      <div class="row-gap" style="margin-top:6px">
        <button class="btn btn-sm" id="p-pick">选择本地图片</button>
      </div>
    </div>
    <div class="field">
      <label>说明</label>
      <input class="input" id="p-desc" />
    </div>
  `,
  );
  $("#p-pick", mask).addEventListener("click", async () => {
    const { files } = await ipcApi.image.pick();
    if (files.length) $("#p-url", mask).value = files[0].url;
  });

  const foot = document.createElement("div");
  foot.className = "modal-foot";
  foot.innerHTML = `<button class="btn" id="p-cancel">取消</button><button class="btn btn-primary" id="p-save">添加</button>`;
  $(".modal", mask).append(foot);

  $("#p-cancel", mask).addEventListener("click", () => mask.remove());
  $("#p-save", mask).addEventListener("click", async () => {
    const url = $("#p-url", mask).value.trim();
    if (!url) {
      toast("还没填图片地址", true);
      return;
    }
    state.photos[groupIndex].photos = state.photos[groupIndex].photos || [];
    state.photos[groupIndex].photos.push({
      name: $("#p-name", mask).value.trim(),
      url,
      description: $("#p-desc", mask).value.trim(),
    });
    mask.remove();
    await done();
    toast("已添加");
  });
};

/* ------------------------------ 友链 ------------------------------ */

/* ------------------------------ 作品 ------------------------------ */

const workIconHtml = (work, size = 20) =>
  work.logo
    ? `<img src="${esc(work.logo)}" alt="" />`
    : iconSvgUrl(work.icon)
      ? `<img src="${iconSvgUrl(work.icon, size)}" alt="" />`
      : `<span>${esc((work.name || "?").slice(0, 1))}</span>`;

const renderWorks = (box) => {
  box.innerHTML = `
    <div class="stack">
      ${
        state.works.length
          ? state.works
              .map(
                (work, index) => `
        <div class="card work-row">
          <div class="work-row-icon">${workIconHtml(work, 18)}</div>
          <div class="work-row-body">
            <div class="work-row-head">
              <strong>${esc(work.name || "未命名")}</strong>
              ${work.status ? `<span class="badge">${esc(work.status)}</span>` : ""}
              <span class="muted">${work.url ? esc(work.url) : "暂未公开"}</span>
            </div>
            <p class="work-row-desc">${esc(work.description || "还没有写介绍")}</p>
            <div class="work-row-meta">
              ${(work.tags || []).map((tag) => `<span class="badge">${esc(tag)}</span>`).join("")}
              ${work.date ? `<span class="muted">${esc(work.date)}</span>` : ""}
            </div>
          </div>
          <div class="work-row-actions">
            <button class="btn btn-sm btn-ghost" data-edit-work="${index}">编辑</button>
            <button class="btn btn-sm btn-danger" data-del-work="${index}">删除</button>
          </div>
        </div>`,
              )
              .join("")
          : '<div class="empty">还没有作品，点右上角「新建作品」加一个</div>'
      }
    </div>`;

  $$("[data-edit-work]", box).forEach((btn) =>
    btn.addEventListener("click", () => openWorkModal(Number(btn.dataset.editWork))),
  );
  $$("[data-del-work]", box).forEach((btn) =>
    btn.addEventListener("click", async () => {
      const index = Number(btn.dataset.delWork);
      if (!confirm(`删除「${state.works[index]?.name || "这个作品"}」？`)) return;
      state.works.splice(index, 1);
      await ipcApi.data.write("works", state.works);
      render();
      toast("已删除");
    }),
  );
};

/* ------------------------------ 情侣清单 ------------------------------ */

/* ------------------------------ 顶部菜单 ------------------------------ */

const datasetKey = (attr) => attr.replace(/^data-/, "").replace(/-([a-z])/g, (_, char) => char.toUpperCase());

const bindRowDrag = (box, { rowAttr, handleAttr, onDrop }) => {
  let dragFrom = -1;
  const clearMarks = () =>
    $$(`[${rowAttr}]`, box).forEach((item) => item.classList.remove("is-drop-before", "is-drop-after"));

  $$(`[${handleAttr}]`, box).forEach((handle) => {
    const row = handle.closest(`[${rowAttr}]`);
    handle.addEventListener("dragstart", (event) => {
      dragFrom = Number(handle.dataset[datasetKey(handleAttr)]);
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", String(dragFrom));
      row?.classList.add("is-dragging");
    });
    handle.addEventListener("dragend", () => {
      dragFrom = -1;
      row?.classList.remove("is-dragging");
      clearMarks();
    });
  });

  $$(`[${rowAttr}]`, box).forEach((row) => {
    row.addEventListener("dragover", (event) => {
      if (dragFrom < 0) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      const rect = row.getBoundingClientRect();
      const before = event.clientY < rect.top + rect.height / 2;
      row.classList.toggle("is-drop-before", before);
      row.classList.toggle("is-drop-after", !before);
    });
    row.addEventListener("dragleave", () => row.classList.remove("is-drop-before", "is-drop-after"));
    row.addEventListener("drop", (event) => {
      if (dragFrom < 0) return;
      event.preventDefault();
      const target = Number(row.dataset[datasetKey(rowAttr)]);
      const rect = row.getBoundingClientRect();
      const before = event.clientY < rect.top + rect.height / 2;
      let insert = before ? target : target + 1;
      if (dragFrom < insert) insert -= 1;
      if (insert === dragFrom) {
        clearMarks();
        return;
      }
      const from = dragFrom;
      dragFrom = -1;
      onDrop(from, insert);
    });
  });
};

const FOOTER_SLOTS = [
  ["copyright", "版权", "© 年份 + 站点名称 + 保留所有权利"],
  ["halo", "版权说明", "「由 Halo 主题改造」这类说明文字"],
  ["records", "备案信息", "ICP 备案号与公安备案号，没填就不显示"],
  ["provider", "托管服务商", "云服务商名称 / Logo 与链接"],
  ["runtime", "运行时长", "按建站时间算出来的已运行天数"],
];

const FOOTER_DEFAULT_ORDER = FOOTER_SLOTS.map(([key]) => key);

const normalizeFooterOrder = (order) => {
  const given = Array.isArray(order) ? order.map((item) => String(item)) : [];
  const seen = [];
  given.forEach((key) => {
    if (FOOTER_DEFAULT_ORDER.includes(key) && !seen.includes(key)) seen.push(key);
  });
  return [...seen, ...FOOTER_DEFAULT_ORDER.filter((key) => !seen.includes(key))];
};

const renderFooterOrder = (box) => {
  const order = normalizeFooterOrder(state.footerOrder);
  const total = order.length;
  const rows = order
    .map((key, index) => {
      const slot = FOOTER_SLOTS.find(([name]) => name === key) || [key, key, ""];
      return `
      <div class="love-todo-row" data-footer-row="${index}" data-footer-key="${key}">
        <span class="love-todo-handle" draggable="true" data-footer-handle="${index}" title="拖动排序">⠿</span>
        <span class="love-todo-index">${index + 1}</span>
        <div class="footer-order-label">
          <strong>${esc(slot[1])}</strong>
          <small class="muted">${esc(slot[2])}</small>
        </div>
        <div class="love-todo-moves">
          <button class="btn btn-sm btn-ghost" data-footer-up="${index}" title="上移" ${index === 0 ? "disabled" : ""}>↑</button>
          <button class="btn btn-sm btn-ghost" data-footer-down="${index}" title="下移" ${index === total - 1 ? "disabled" : ""}>↓</button>
        </div>
      </div>`;
    })
    .join("");

  box.innerHTML = `
    <div class="stack">
      <div class="card love-todo-note">
        <strong>页脚显示顺序</strong>
        <p class="muted">按住左侧 ⠿ 拖动，或者用 ↑ ↓ 调顺序，从上到下就是页脚从左到右的排列（手机上是自上而下逐行）。这里只控制顺序，具体内容去「站点设置 → 页脚」里改。改完点右上角「保存顺序」，再到「构建与部署」跑一次才会生效。</p>
      </div>
      <div class="card">
        <div class="love-todo-rows">${rows}</div>
        <p class="muted footer-order-preview">顺序：${order
          .map((key) => esc((FOOTER_SLOTS.find(([name]) => name === key) || [key, key])[1]))
          .join(" → ")}</p>
      </div>
    </div>`;

  const move = (from, to) => {
    if (to < 0 || to >= total) return;
    const [item] = state.footerOrder.splice(from, 1);
    state.footerOrder.splice(to, 0, item);
    render();
  };

  $$("[data-footer-up]", box).forEach((btn) =>
    btn.addEventListener("click", () => move(Number(btn.dataset.footerUp), Number(btn.dataset.footerUp) - 1)),
  );

  $$("[data-footer-down]", box).forEach((btn) =>
    btn.addEventListener("click", () => move(Number(btn.dataset.footerDown), Number(btn.dataset.footerDown) + 1)),
  );

  bindRowDrag(box, {
    rowAttr: "data-footer-row",
    handleAttr: "data-footer-handle",
    onDrop: (from, insert) => {
      const [item] = state.footerOrder.splice(from, 1);
      state.footerOrder.splice(insert, 0, item);
      render();
    },
  });
};

const renderMenu = (box) => {
  const total = state.menuDraft.length;
  const rows = state.menuDraft
    .map(
      (entry, index) => `
      <div class="love-todo-row" data-menu-row="${index}">
        <span class="love-todo-handle" draggable="true" data-menu-handle="${index}" title="拖动排序">⠿</span>
        <span class="love-todo-index">${index + 1}</span>
        <input class="input" data-menu-name="${index}" value="${esc(entry.name)}" placeholder="显示名称" />
        <input class="input" data-menu-href="${index}" value="${esc(entry.href)}" placeholder="/archives" />
        <div class="love-todo-moves">
          <button class="btn btn-sm btn-ghost" data-menu-up="${index}" title="上移" ${index === 0 ? "disabled" : ""}>↑</button>
          <button class="btn btn-sm btn-ghost" data-menu-down="${index}" title="下移" ${index === total - 1 ? "disabled" : ""}>↓</button>
        </div>
        <button class="btn btn-sm btn-ghost" data-menu-del="${index}">删除</button>
      </div>`,
    )
    .join("");

  box.innerHTML = `
    <div class="stack">
      <div class="card love-todo-note">
        <strong>顶部导航</strong>
        <p class="muted">这里就是网站顶栏那一排链接，从上到下对应从左到右。左边是显示名称，右边是链接，站内页面写成 /about 这种不带域名的形式。改完点右上角「保存菜单」，再到「构建与部署」跑一次才会生效。页面的「在导航里显示」勾选会同步到这里。</p>
      </div>
      <div class="card">
        ${
          total
            ? `<div class="love-todo-rows">${rows}</div>`
            : '<div class="empty">菜单还是空的，点右上角「加一项」开始</div>'
        }
      </div>
    </div>`;

  $$("[data-menu-name]", box).forEach((input) =>
    input.addEventListener("input", () => {
      state.menuDraft[Number(input.dataset.menuName)].name = input.value;
    }),
  );

  $$("[data-menu-href]", box).forEach((input) =>
    input.addEventListener("input", () => {
      state.menuDraft[Number(input.dataset.menuHref)].href = input.value;
    }),
  );

  const moveMenu = (from, to) => {
    if (to < 0 || to >= state.menuDraft.length) return;
    const [item] = state.menuDraft.splice(from, 1);
    state.menuDraft.splice(to, 0, item);
    render();
  };

  $$("[data-menu-up]", box).forEach((btn) =>
    btn.addEventListener("click", () => moveMenu(Number(btn.dataset.menuUp), Number(btn.dataset.menuUp) - 1)),
  );

  $$("[data-menu-down]", box).forEach((btn) =>
    btn.addEventListener("click", () => moveMenu(Number(btn.dataset.menuDown), Number(btn.dataset.menuDown) + 1)),
  );

  $$("[data-menu-del]", box).forEach((btn) =>
    btn.addEventListener("click", () => {
      state.menuDraft.splice(Number(btn.dataset.menuDel), 1);
      updateCounts();
      render();
    }),
  );

  bindRowDrag(box, {
    rowAttr: "data-menu-row",
    handleAttr: "data-menu-handle",
    onDrop: (from, insert) => {
      const [item] = state.menuDraft.splice(from, 1);
      state.menuDraft.splice(insert, 0, item);
      render();
    },
  });
};

const renderLoveTodos = (box) => {
  const total = state.loveTodos.length;
  const selected = state.todoSelected;
  const rows = state.loveTodos
    .map(
      (text, index) => `
      <div class="love-todo-row${selected.has(index) ? " is-picked" : ""}" data-love-todo-row="${index}">
        <span class="love-todo-handle" draggable="true" data-love-todo-handle="${index}" title="拖动排序">⠿</span>
        <input type="checkbox" class="love-todo-pick" data-love-todo-pick="${index}" ${selected.has(index) ? "checked" : ""} title="选中这条" />
        <span class="love-todo-index">${index + 1}</span>
        <input class="input" data-love-todo-text="${index}" value="${esc(text)}" placeholder="一起做点什么" />
        <div class="love-todo-moves">
          <button class="btn btn-sm btn-ghost" data-love-todo-up="${index}" title="上移" ${index === 0 ? "disabled" : ""}>↑</button>
          <button class="btn btn-sm btn-ghost" data-love-todo-down="${index}" title="下移" ${index === total - 1 ? "disabled" : ""}>↓</button>
        </div>
        <button class="btn btn-sm btn-ghost" data-love-todo-del="${index}">删除</button>
      </div>`,
    )
    .join("");

  box.innerHTML = `
    <div class="stack">
      <div class="card love-todo-note">
        <strong>一起想做的事</strong>
        <p class="muted">这就是 love 页下方那份清单，一条一行。改完点右上角「保存清单」，再到「构建与部署」跑一次，线上才会更新；页面上的勾选进度存在访客自己的浏览器里，不受这里影响。按住左侧 ⠿ 可以拖动排序，勾选多条能一起置顶或置底。</p>
      </div>
      <div class="card">
        ${
          total
            ? `<div class="love-todo-toolbar">
                <label class="love-todo-selectall">
                  <input type="checkbox" id="love-todo-select-all" ${selected.size === total && total > 0 ? "checked" : ""} />
                  全选
                </label>
                <span class="muted" id="love-todo-picked-count">已选 ${selected.size} 条</span>
                <span class="love-todo-toolbar-spacer"></span>
                <button class="btn btn-sm" id="btn-todo-move-top" ${selected.size ? "" : "disabled"}>置顶</button>
                <button class="btn btn-sm" id="btn-todo-move-bottom" ${selected.size ? "" : "disabled"}>置底</button>
              </div>
              <div class="love-todo-rows">${rows}</div>`
            : '<div class="empty">清单还是空的，点右上角「加一条」开始</div>'
        }
      </div>
    </div>`;

  $$("[data-love-todo-text]", box).forEach((input) =>
    input.addEventListener("input", () => {
      state.loveTodos[Number(input.dataset.loveTodoText)] = input.value;
    }),
  );

  $$("[data-love-todo-del]", box).forEach((btn) =>
    btn.addEventListener("click", () => {
      state.loveTodos.splice(Number(btn.dataset.loveTodoDel), 1);
      state.todoSelected.clear();
      updateCounts();
      render();
    }),
  );

  const moveTodo = (from, to) => {
    if (to < 0 || to >= state.loveTodos.length) return;
    const [item] = state.loveTodos.splice(from, 1);
    state.loveTodos.splice(to, 0, item);
    state.todoSelected.clear();
    render();
  };

  $$("[data-love-todo-up]", box).forEach((btn) =>
    btn.addEventListener("click", () => moveTodo(Number(btn.dataset.loveTodoUp), Number(btn.dataset.loveTodoUp) - 1)),
  );

  $$("[data-love-todo-down]", box).forEach((btn) =>
    btn.addEventListener("click", () => moveTodo(Number(btn.dataset.loveTodoDown), Number(btn.dataset.loveTodoDown) + 1)),
  );

  /* 多选 + 批量置顶/置底 */
  const syncToolbar = () => {
    const countLabel = $("#love-todo-picked-count", box);
    if (countLabel) countLabel.textContent = `已选 ${selected.size} 条`;
    const topBtn = $("#btn-todo-move-top", box);
    const bottomBtn = $("#btn-todo-move-bottom", box);
    if (topBtn) topBtn.disabled = selected.size === 0;
    if (bottomBtn) bottomBtn.disabled = selected.size === 0;
    const allBox = $("#love-todo-select-all", box);
    if (allBox) allBox.checked = total > 0 && selected.size === total;
  };

  $$("[data-love-todo-pick]", box).forEach((input) =>
    input.addEventListener("change", () => {
      const index = Number(input.dataset.loveTodoPick);
      if (input.checked) selected.add(index);
      else selected.delete(index);
      input.closest(".love-todo-row")?.classList.toggle("is-picked", input.checked);
      syncToolbar();
    }),
  );

  const selectAll = $("#love-todo-select-all", box);
  if (selectAll) {
    selectAll.addEventListener("change", () => {
      selected.clear();
      if (selectAll.checked) for (let i = 0; i < total; i += 1) selected.add(i);
      render();
    });
  }

  const moveSelected = (toTop) => {
    if (!selected.size) return;
    const picked = [...selected].sort((a, b) => a - b).map((index) => state.loveTodos[index]);
    const rest = state.loveTodos.filter((_, index) => !selected.has(index));
    state.loveTodos = toTop ? [...picked, ...rest] : [...rest, ...picked];
    selected.clear();
    render();
  };

  const topBtn = $("#btn-todo-move-top", box);
  if (topBtn) topBtn.addEventListener("click", () => moveSelected(true));
  const bottomBtn = $("#btn-todo-move-bottom", box);
  if (bottomBtn) bottomBtn.addEventListener("click", () => moveSelected(false));

  /* 拖动排序 */
  bindRowDrag(box, {
    rowAttr: "data-love-todo-row",
    handleAttr: "data-love-todo-handle",
    onDrop: (from, insert) => {
      const [item] = state.loveTodos.splice(from, 1);
      state.loveTodos.splice(insert, 0, item);
      state.todoSelected.clear();
      render();
    },
  });
};

const openWorkModal = (index) => {
  const work =
    index >= 0
      ? state.works[index]
      : { name: "", url: "", logo: "", icon: "", description: "", tags: [], status: "", date: "" };
  const today = new Date().toISOString().slice(0, 10);

  const mask = openModal(
    index >= 0 ? "编辑作品" : "新建作品",
    `
    <div class="field-row">
      <div class="field"><label>名称</label><input class="input" id="w-name" value="${esc(work.name)}" placeholder="愉阅阅读" /></div>
      <div class="field"><label>状态</label><input class="input" id="w-status" value="${esc(work.status || "")}" placeholder="已上线 / 自用 / 持续迭代" /></div>
    </div>
    <div class="field-row">
      <div class="field"><label>项目地址</label><input class="input" id="w-url" value="${esc(work.url || "")}" placeholder="留空显示「暂未公开」" /></div>
      <div class="field"><label>日期</label><input class="input" id="w-date" value="${esc(work.date || today)}" placeholder="2026-12-14" /></div>
    </div>
    <div class="field-row">
      <div class="field">
        <label>图标</label>
        <div class="icon-input">
          <button type="button" class="icon-trigger" id="w-icon-trigger" title="选择图标">
            <img src="${iconSvgUrl(work.icon)}" alt="" />
          </button>
          <input class="input" id="w-icon" value="${esc(work.icon || "")}" placeholder="点左侧图标选择" />
        </div>
      </div>
      <div class="field"><label>Logo 地址（可选）</label><input class="input" id="w-logo" value="${esc(work.logo || "")}" placeholder="填了会替代图标" /></div>
    </div>
    <div class="field"><label>描述</label><textarea class="textarea" rows="3" id="w-desc">${esc(work.description || "")}</textarea></div>
    <div class="field"><label>标签</label><input class="input" id="w-tags" value="${esc((work.tags || []).join("，"))}" placeholder="用逗号隔开：阅读，书源" /></div>
  `,
  );

  const foot = document.createElement("div");
  foot.className = "modal-foot";
  foot.innerHTML = `<button class="btn" id="w-cancel">取消</button><button class="btn btn-primary" id="w-save">保存</button>`;
  $(".modal", mask).append(foot);

  const iconInput = $("#w-icon", mask);
  const iconPreview = $("#w-icon-trigger img", mask);
  $("#w-icon-trigger", mask).addEventListener("click", () =>
    openIconPicker(iconInput.value, (name) => {
      iconInput.value = name;
      iconPreview.src = iconSvgUrl(name);
    }),
  );
  iconInput.addEventListener("input", () => {
    iconPreview.src = iconSvgUrl(iconInput.value);
  });

  $("#w-cancel", mask).addEventListener("click", () => mask.remove());
  $("#w-save", mask).addEventListener("click", async () => {
    const name = $("#w-name", mask).value.trim();
    if (!name) {
      toast("名称不能为空", true);
      return;
    }
    const next = {
      name,
      url: $("#w-url", mask).value.trim(),
      logo: $("#w-logo", mask).value.trim(),
      icon: $("#w-icon", mask).value.trim(),
      description: $("#w-desc", mask).value.trim(),
      tags: $("#w-tags", mask)
        .value.split(/[,，]/)
        .map((tag) => tag.trim())
        .filter(Boolean),
      status: $("#w-status", mask).value.trim(),
      date: $("#w-date", mask).value.trim(),
    };
    if (index >= 0) state.works[index] = next;
    else state.works.push(next);
    mask.remove();
    await ipcApi.data.write("works", state.works);
    updateCounts();
    render();
    toast("已保存，记得去构建部署");
  });
};

const renderLinks = (box) => {
  box.innerHTML = `
    <div class="stack">
      ${
        state.links.length
          ? state.links
              .map(
                (group, gi) => `
        <div class="card">
          <div class="card-head">
            <strong>${esc(group.name || "默认分组")}</strong>
            <div class="row-gap">
              <button class="btn btn-sm" data-add-link="${gi}">添加友链</button>
              <button class="btn btn-sm btn-danger" data-del-group="${gi}">删除分组</button>
            </div>
          </div>
          ${
            (group.links || []).length
              ? `<table class="table">
                  <thead><tr><th>名称</th><th>地址</th><th>描述</th><th class="col-actions"></th></tr></thead>
                  <tbody>
                    ${group.links
                      .map(
                        (link, li) => `
                      <tr>
                        <td><strong>${esc(link.name)}</strong></td>
                        <td class="muted">${esc(link.url)}</td>
                        <td class="muted">${esc(link.description || "")}</td>
                        <td class="col-actions">
                          <button class="btn btn-sm btn-ghost" data-edit-link="${gi}:${li}">编辑</button>
                          <button class="btn btn-sm btn-ghost" data-del-link="${gi}:${li}">删除</button>
                        </td>
                      </tr>`,
                      )
                      .join("")}
                  </tbody>
                </table>`
              : '<div class="empty">这个分组还没有友链</div>'
          }
        </div>`,
              )
              .join("")
          : '<div class="empty">还没有友链分组</div>'
      }
    </div>`;

  const commit = async () => {
    await ipcApi.data.write("links", state.links);
    render();
  };

  $$("[data-add-link]").forEach((btn) =>
    btn.addEventListener("click", () => openLinkModal(Number(btn.dataset.addLink), -1, commit)),
  );
  $$("[data-edit-link]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const [gi, li] = btn.dataset.editLink.split(":").map(Number);
      openLinkModal(gi, li, commit);
    }),
  );
  $$("[data-del-link]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      const [gi, li] = btn.dataset.delLink.split(":").map(Number);
      if (!confirm("删除这条友链？")) return;
      state.links[gi].links.splice(li, 1);
      await commit();
    }),
  );
  $$("[data-del-group]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      if (!confirm("删除整个分组？")) return;
      state.links.splice(Number(btn.dataset.delGroup), 1);
      await commit();
    }),
  );

  if (!state.links.length) {
    const box2 = $(".stack", box);
    const btn = document.createElement("button");
    btn.className = "btn btn-primary";
    btn.textContent = "新建友链分组";
    btn.style.alignSelf = "flex-start";
    btn.addEventListener("click", () => {
      state.links.push({ name: "新分组", links: [] });
      commit();
    });
    box2.prepend(btn);
  }
};

const openLinkModal = (groupIndex, linkIndex, done) => {
  const link =
    linkIndex >= 0 ? state.links[groupIndex].links[linkIndex] : { name: "", url: "", logo: "", description: "" };
  const mask = openModal(
    linkIndex >= 0 ? "编辑友链" : "添加友链",
    `
    <div class="field-row">
      <div class="field"><label>名称</label><input class="input" id="l-name" value="${esc(link.name)}" /></div>
      <div class="field"><label>地址</label><input class="input" id="l-url" value="${esc(link.url)}" placeholder="https://…" /></div>
    </div>
    <div class="field"><label>Logo 地址</label><input class="input" id="l-logo" value="${esc(link.logo || "")}" /></div>
    <div class="field"><label>描述</label><input class="input" id="l-desc" value="${esc(link.description || "")}" /></div>
  `,
  );
  const foot = document.createElement("div");
  foot.className = "modal-foot";
  foot.innerHTML = `<button class="btn" id="l-cancel">取消</button><button class="btn btn-primary" id="l-save">保存</button>`;
  $(".modal", mask).append(foot);

  $("#l-cancel", mask).addEventListener("click", () => mask.remove());
  $("#l-save", mask).addEventListener("click", async () => {
    const next = {
      name: $("#l-name", mask).value.trim() || "未命名",
      url: $("#l-url", mask).value.trim(),
      logo: $("#l-logo", mask).value.trim(),
      description: $("#l-desc", mask).value.trim(),
    };
    if (!next.url) {
      toast("地址不能为空", true);
      return;
    }
    state.links[groupIndex].links = state.links[groupIndex].links || [];
    if (linkIndex >= 0) state.links[groupIndex].links[linkIndex] = next;
    else state.links[groupIndex].links.push(next);
    mask.remove();
    await done();
    toast("已保存");
  });
};

/* ------------------------------ 评论 ------------------------------ */

let commentsCache = [];

const loadComments = async () => {
  const table = $("#comments-table");
  if (table) table.innerHTML = '<tbody><tr><td class="empty">正在从 D1 读取…</td></tr></tbody>';
  const result = await ipcApi.comments.list();
  commentsCache = result.items || [];
  renderComments($("#workspace"));
  if (!result.ok) {
    toast(result.error || "读取评论失败，检查 wrangler 登录状态", true);
  }
};

const renderComments = (box) => {
  box.innerHTML = `
    <div class="stack">
      <div class="card-head" style="margin-bottom:0">
        <div>
          <strong>评论管理</strong>
          <div class="muted">数据来自 Cloudflare D1（Gblog），隐藏后前台不再显示</div>
        </div>
      </div>
      <div class="card" style="padding:0; overflow:auto">
        <table class="table" id="comments-table">
          ${
            commentsCache.length
              ? `<thead><tr><th>ID</th><th>页面</th><th>昵称</th><th>内容</th><th>时间</th><th>状态</th><th class="col-actions"></th></tr></thead>
                 <tbody>${commentsCache
                   .map(
                     (row) => `
                  <tr>
                    <td class="muted">${esc(row.id)}</td>
                    <td class="muted">${esc(row.path)}</td>
                    <td><strong>${esc(row.name)}</strong></td>
                    <td>${esc(row.content)}</td>
                    <td class="muted">${esc(row.created_at)}</td>
                    <td>${
                      row.hidden
                        ? '<span class="badge is-draft">已隐藏</span>'
                        : '<span class="badge is-live">显示中</span>'
                    }</td>
                    <td class="col-actions">
                      <button class="btn btn-sm btn-ghost" data-toggle-comment="${row.id}" data-hidden="${
                        row.hidden ? 1 : 0
                      }">${row.hidden ? "恢复" : "隐藏"}</button>
                      <button class="btn btn-sm btn-ghost" data-del-comment="${row.id}">删除</button>
                    </td>
                  </tr>`,
                   )
                   .join("")}</tbody>`
              : '<tbody><tr><td class="empty">还没有评论，或点击右上角「刷新」拉取</td></tr></tbody>'
          }
        </table>
      </div>
    </div>`;

  $$("[data-toggle-comment]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      const id = Number(btn.dataset.toggleComment);
      const nextHidden = btn.dataset.hidden === "1" ? 0 : 1;
      const res = await ipcApi.comments.exec(`UPDATE comments SET hidden = ${nextHidden} WHERE id = ${id}`);
      if (res.ok) {
        toast(nextHidden ? "已隐藏" : "已恢复");
        loadComments();
      } else {
        toast(res.message || "操作失败", true);
      }
    }),
  );

  $$("[data-del-comment]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      const id = Number(btn.dataset.delComment);
      if (!confirm(`删除评论 #${id}？`)) return;
      const res = await ipcApi.comments.exec(`DELETE FROM comments WHERE id = ${id}`);
      if (res.ok) {
        toast("已删除");
        loadComments();
      } else {
        toast(res.message || "操作失败", true);
      }
    }),
  );
};

/* ------------------------------ 构建与部署 ------------------------------ */

const appendLog = (text) => {
  state.task.log += text;
  const consoleBox = $("#console");
  if (consoleBox) {
    consoleBox.textContent = state.task.log;
    consoleBox.scrollTop = consoleBox.scrollHeight;
  }
};

const setStatus = (text, kind) => {
  const pill = $("#task-status");
  if (!pill) return;
  pill.textContent = text;
  pill.className = `status-pill${kind ? ` is-${kind}` : ""}`;
};

const renderDeploy = (box) => {
  const running = !!state.task.running;
  box.innerHTML = `
    <div class="deploy-layout">
      <p class="deploy-intro">
        构建：把 <code>content/</code> 和 <code>theme/</code> 渲染成 <code>dist/</code>，约 2 秒，不联网。<br />
        本地预览：在本机起一个静态服务并用浏览器打开，改完样式先在这里看，不影响线上。<br />
        推送：把工作区改动提交并推送到 <code>github.com/xgnw/blog</code>，线上从仓库构建，推送完等构建跑完就上线。<br />
        直接上传：不走 git，把 <code>dist/</code> 直接传到 Cloudflare Pages 生产分支，只用来应急或仓库还没接 Pages 时。
      </p>
      <div class="deploy-actions">
        <button class="btn" id="btn-build" data-task-action>构建站点</button>
        <button class="btn" id="btn-preview" data-task-action>本地预览</button>
        <button class="btn btn-primary" id="btn-deploy" data-task-action>推送到 GitHub</button>
        <button class="btn btn-ghost" id="btn-upload" data-task-action title="不走 git，直接把 dist/ 传到 Cloudflare Pages">直接上传</button>
        <span class="deploy-spacer"></span>
        <button class="btn btn-danger" id="btn-stop" title="只在任务进行中可用"${running ? "" : " disabled"}>中止</button>
        <span class="status-pill${running ? " is-busy" : ""}" id="task-status">${running ? "正在执行…" : "空闲"}</span>
      </div>
      <div class="deploy-console-card">
        <div class="console-head">
          <span>运行日志</span>
          <button class="btn btn-ghost btn-sm" id="btn-clear-log"${running ? " disabled" : ""}>清空</button>
        </div>
        <div class="console" id="console">${esc(state.task.log) || '<span class="console-empty">还没有运行记录，点上面任意一个按钮开始。</span>'}</div>
      </div>
      <p class="deploy-preview-hint" id="preview-hint" hidden></p>
    </div>`;

  $("#btn-build").addEventListener("click", () => startTask("build"));
  $("#btn-deploy").addEventListener("click", () => {
    if (!confirm("会把工作区改动提交并推送到 github.com/xgnw/blog，继续？")) return;
    startTask("deploy");
  });
  $("#btn-upload").addEventListener("click", () => {
    if (!confirm("会把现在 dist/ 里的内容直接传到 Cloudflare Pages 生产分支（跳过 git），继续？")) return;
    startTask("upload");
  });
  $("#btn-stop").addEventListener("click", async () => {
    if (!state.task.id) return;
    await ipcApi.tasks.kill(state.task.id);
  });
  $("#btn-clear-log").addEventListener("click", () => {
    if (state.task.running) return;
    state.task.log = "";
    $("#console").innerHTML = '<span class="console-empty">还没有运行记录，点上面任意一个按钮开始。</span>';
  });
  $("#btn-preview").addEventListener("click", async () => {
    try {
      const result = await ipcApi.preview.start();
      const hint = $("#preview-hint");
      hint.textContent = `预览服务已启动：${result.url}`;
      hint.hidden = false;
      await ipcApi.preview.open(result.url);
      toast("已在浏览器打开 " + result.url);
    } catch (error) {
      toast(error.message || "预览启动失败", true);
    }
  });

  setTaskButtons(running);
};

/** 三类任务各自的说法，省得每处都写一遍三元表达式 */
const TASK_META = {
  build: { verb: "构建", busy: "正在构建…", ok: "构建成功", fail: "构建失败" },
  deploy: { verb: "推送", busy: "正在推送到 GitHub…", ok: "已推送到 GitHub", fail: "推送失败" },
  upload: { verb: "上传", busy: "正在直传到 Cloudflare…", ok: "直传完成", fail: "直传失败" },
};

const startTask = async (kind) => {
  if (state.task.running) {
    toast("还有任务在跑", true);
    return;
  }
  const meta = TASK_META[kind] || TASK_META.build;
  state.task.log = "";
  $("#console").textContent = "";
  setStatus(meta.busy, "busy");
  state.task.running = true;
  setTaskButtons(true);
  let code = -1;
  let failure = "";
  try {
    code = await ipcApi.tasks[kind]();
  } catch (error) {
    // 任务没跑起来（例如找不到 Node/git、没有 wrangler）：后端会 reject，这里必须自己收尾，
    // 否则界面会一直停在「正在执行…」并且按钮全灰。
    failure = (error && (error.message || error.toString())) || "未知错误";
  } finally {
    state.task.running = false;
    setTaskButtons(false);
    state.task.id = null;
  }
  if (!failure && code === 0) {
    setStatus(meta.ok, "ok");
    try {
      state.info = await ipcApi.info();
    } catch {
      /* 信息刷新失败不影响结论 */
    }
    if (kind === "deploy") {
      appendLog("\n✅ 已经推送到 GitHub，等 Cloudflare 那边构建完成（通常 1 分钟左右）就上线了\n");
    } else if (kind === "upload" && state.info && state.info.siteUrl) {
      appendLog(`\n✅ 已直接发布到线上：${state.info.siteUrl}\n`);
    }
  } else if (failure) {
    setStatus(`${meta.verb}没跑起来`, "err");
    appendLog(`\n❌ ${meta.verb}没能启动：${failure}\n`);
  } else {
    setStatus(meta.fail, "err");
    appendLog(`\n❌ ${meta.verb}失败（退出码 ${code}），看上面的错误信息\n`);
  }
};

/** 任务进行中：禁用三个动作按钮、放开「中止」；结束后反过来 */
const setTaskButtons = (running) => {
  $$(".deploy-actions [data-task-action]").forEach((btn) => (btn.disabled = running));
  const stop = $("#btn-stop");
  if (stop) stop.disabled = !running;
  const clear = $("#btn-clear-log");
  if (clear) clear.disabled = running;
};

/* ------------------------------ 设置 ------------------------------ */

let settingsRaw = "";
// 保存时保留图标块里表单覆盖不到的字段（如 custom_menu_icons），避免被整体覆盖丢数据
let settingsIconBase = {};

/* ------------------------------ 站点设置 ------------------------------ */

const cfgInput = (label, path, value, opts = {}) =>
  `<div class="field"><label>${label}</label><input class="input" data-cfg="${path}"${
    opts.type ? ` data-type="${opts.type}"` : ""
  } value="${esc(value)}"${
    opts.placeholder ? ` placeholder="${esc(opts.placeholder)}"` : ""
  } />${opts.hint ? `<div class="hint">${opts.hint}</div>` : ""}</div>`;

const cfgArea = (label, path, value, opts = {}) =>
  `<div class="field"><label>${label}</label><textarea class="textarea" rows="${opts.rows || 4}" data-cfg="${path}">${esc(
    value,
  )}</textarea>${opts.hint ? `<div class="hint">${opts.hint}</div>` : ""}</div>`;

const cfgCheck = (label, path, value, hint = "") =>
  `<label class="checkline" style="margin-bottom:12px"><input type="checkbox" data-cfg="${path}" data-type="bool"${
    value ? " checked" : ""
  } /><span>${label}</span>${hint ? `<span class="hint">${hint}</span>` : ""}</label>`;

const cfgSelect = (label, path, value, options, type = "") =>
  `<div class="field"><label>${label}</label><select class="select" data-cfg="${path}"${
    type ? ` data-type="${type}"` : ""
  }>${options
    .map(([v, t]) => `<option value="${v}"${String(value ?? "") === v ? " selected" : ""}>${t}</option>`)
    .join("")}</select></div>`;

const cfgRow = (...items) => `<div class="field-row">${items.join("")}</div>`;

// 侧栏头像角上的在线状态：emoji + 悬停提示文案（与站点主题的映射保持一致）
const STATUS_LABELS = [
  ["😊", "开心"],
  ["🤔", "思考"],
  ["💻", "写代码"],
  ["🚀", "发布"],
  ["☕", "喝咖啡"],
  ["📚", "学习"],
  ["🎧", "听歌"],
  ["🌙", "夜间模式"],
  ["🔥", "忙碌"],
  ["✨", "灵感"],
];

const statusLabelOf = (emoji) =>
  STATUS_LABELS.find(([key]) => key === String(emoji).trim())?.[1] || "状态 Emoji";

const cfgStatus = (label, path, value) => {
  const current = String(value ?? "").trim();
  return `<div class="field">
    <label>${label}</label>
    <div class="status-field" data-status-field>
      <input class="input" data-cfg="${path}" data-status-input value="${esc(current)}" placeholder="💻" />
      <div class="status-preview" aria-hidden="true">
        <span class="status-dot" data-status-dot>${esc(current) || "☺"}</span>
        <span class="status-tip" data-status-tip>${esc(statusLabelOf(current))}</span>
      </div>
    </div>
    <div class="status-choices">${STATUS_LABELS.map(
      ([emoji, text]) =>
        `<button type="button" class="status-choice${
          current === emoji ? " is-active" : ""
        }" data-status-pick="${emoji}" title="${text}">${emoji}<span>${text}</span></button>`,
    ).join("")}</div>
    <div class="hint">点一个直接填入，也可以自己输入任意 emoji 或单个字符；右边是侧栏头像右下角的实际效果</div>
  </div>`;
};

const bindStatusField = () => {
  const field = $("[data-status-field]");
  if (!field) return;
  const input = field.querySelector("[data-status-input]");
  const dot = field.querySelector("[data-status-dot]");
  const tip = field.querySelector("[data-status-tip]");
  if (!input || !dot || !tip) return;

  const sync = () => {
    const value = input.value.trim();
    dot.textContent = value || "☺";
    tip.textContent = statusLabelOf(value);
    $$("[data-status-pick]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.statusPick === value);
    });
  };

  $$("[data-status-pick]").forEach((btn) => {
    btn.addEventListener("click", () => {
      input.value = btn.dataset.statusPick || "";
      sync();
    });
  });
  input.addEventListener("input", sync);
  sync();
};

const cfgCard = (title, note, body) =>
  `<div class="card"><div class="card-head"><strong>${title}</strong><span class="muted">${note}</span></div>${body}</div>`;

// 本地图标库（tools/icons-library.json，由 npm run icons 生成），不再依赖 api.iconify.design
let ICON_LIB = {};

const loadIconLibrary = async () => {
  try {
    ICON_LIB = (await ipcApi.icons.library()) || {};
  } catch {
    ICON_LIB = {};
  }
};

const iconDataUrl = (name, size = 16, color = "59636e") => {
  const text = String(name ?? "").trim();
  const index = text.indexOf(":");
  if (index <= 0) return "";
  const prefix = text.slice(0, index);
  const rest = text.slice(index + 1).trim();
  const set = ICON_LIB[prefix];
  if (!set || !rest) return "";
  const icon = set.icons?.[rest];
  if (!icon) return "";
  const vbW = icon.width || set.width;
  const vbH = icon.height || set.height;
  const transform = [];
  if (icon.left || icon.top) transform.push(`translate(${icon.left || 0} ${icon.top || 0})`);
  if (icon.rotate) transform.push(`rotate(${icon.rotate} ${set.width / 2} ${set.height / 2})`);
  if (icon.hFlip) transform.push(`translate(${set.width} 0) scale(-1 1)`);
  if (icon.vFlip) transform.push(`translate(0 ${set.height}) scale(1 -1)`);
  const body = transform.length ? `<g transform="${transform.join(" ")}">${icon.body}</g>` : icon.body;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbW} ${vbH}" width="${size}" height="${size}" fill="currentColor" style="color:#${color}">${body}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
};

const iconSvgUrl = (name, size = 16, color = "59636e") => {
  const local = iconDataUrl(name, size, color);
  if (local) return local;
  const text = String(name ?? "").trim();
  const index = text.indexOf(":");
  if (index <= 0) return "";
  const prefix = text.slice(0, index);
  const rest = text.slice(index + 1).trim();
  if (!rest) return "";
  return `https://api.iconify.design/${prefix}/${encodeURIComponent(rest)}.svg?height=${size}&color=%23${color}`;
};

const ICON_COLLECTIONS = [
  ["octicon", "Octicons（GitHub，16px）"],
  ["lucide", "Lucide"],
  ["simple-icons", "Simple Icons（品牌 logo）"],
];

const ICON_FEATURED = [
  "octicon:person-16", "octicon:organization-16", "octicon:location-16", "octicon:mail-16",
  "octicon:link-16", "octicon:mark-github-16", "octicon:code-16", "octicon:verified-16",
  "octicon:star-16", "octicon:heart-16", "octicon:rocket-16", "octicon:globe-16",
  "octicon:book-16", "octicon:calendar-16", "octicon:clock-16", "octicon:terminal-16",
  "octicon:cpu-16", "octicon:database-16", "octicon:gear-16", "octicon:rss-16",
  "octicon:tag-16", "octicon:comment-16", "octicon:pencil-16", "octicon:mortar-board-16",
  "simple-icons:linux", "simple-icons:docker", "simple-icons:github", "simple-icons:cloudflare",
  "simple-icons:nginx", "simple-icons:python", "simple-icons:typescript", "simple-icons:react",
  "simple-icons:windows", "simple-icons:apple", "simple-icons:android", "simple-icons:mysql",
  "simple-icons:redis", "simple-icons:git", "simple-icons:markdown", "simple-icons:vercel",
  "lucide:home", "lucide:user", "lucide:settings", "lucide:search",
  "tabler:brand-docker", "tabler:brand-ubuntu", "tabler:brand-debian", "tabler:brand-npm",
];

const openIconPicker = (current, onPick) => {
  const mask = document.createElement("div");
  mask.className = "modal-mask";
  mask.innerHTML = `<div class="modal icon-modal">
    <div class="icon-modal-head">
      <strong>选择图标</strong>
      <input class="input" id="icon-search" placeholder="搜索图标：linux、home、github…" />
      <select class="select" id="icon-collection">${ICON_COLLECTIONS.map(
        ([p, t]) => `<option value="${p}">${t}</option>`,
      ).join("")}</select>
      <button class="btn btn-ghost btn-sm" id="icon-cancel">关闭</button>
    </div>
    <div class="icon-grid" id="icon-grid"></div>
    <div class="icon-foot">
      <span class="hint" id="icon-note">图标来自 Iconify，格式「集合:图标名」</span>
      <span class="hint">当前：<code>${esc(current || "未设置")}</code></span>
    </div>
  </div>`;
  document.body.append(mask);

  const grid = mask.querySelector("#icon-grid");
  const note = mask.querySelector("#icon-note");
  const search = mask.querySelector("#icon-search");
  const collection = mask.querySelector("#icon-collection");

  const paint = (names, emptyText) => {
    grid.innerHTML = names.length
      ? names
          .map(
            (name) =>
              `<button class="icon-cell${name === current ? " is-active" : ""}" data-icon="${esc(
                name,
              )}" title="${esc(name)}"><img src="${iconSvgUrl(name, 20)}" alt="" /><span>${esc(
                name.split(":").slice(1).join(":"),
              )}</span></button>`,
          )
          .join("")
      : `<div class="icon-empty">${emptyText || "没有找到图标"}</div>`;
    grid.scrollTop = 0;
  };

  const loadCollection = async (prefix) => {
    const set = ICON_LIB[prefix];
    const names = set ? Object.keys(set.icons || {}).map((n) => `${prefix}:${n}`) : [];
    if (!names.length) {
      note.textContent = "本地图标库里没有这个集合";
      paint([], "没有图标");
      return;
    }
    paint(names.slice(0, 600));
    note.textContent = `${prefix} 共 ${names.length} 个图标${names.length > 600 ? "，只显示前 600 个，可用搜索" : ""}`;
  };

  const doSearch = async (query) => {
    const q = query.toLowerCase();
    const hits = [];
    for (const [prefix, set] of Object.entries(ICON_LIB)) {
      for (const name of Object.keys(set.icons || {})) {
        if (`${prefix}:${name}`.toLowerCase().includes(q)) hits.push(`${prefix}:${name}`);
        if (hits.length >= 120) break;
      }
      if (hits.length >= 120) break;
    }
    paint(hits);
    note.textContent = hits.length
      ? `「${query}」找到 ${hits.length} 个${hits.length >= 120 ? "（最多 120）" : ""}`
      : "本地图标库里没有匹配的图标，可以换个关键词";
  };

  paint(ICON_FEATURED.filter((name) => iconDataUrl(name, 20)));
  note.textContent = "本地图标库（Octicons / Lucide / Simple Icons），支持关键词搜索";
  if (current) loadCollection(current.split(":")[0]);

  let timer = 0;
  search.addEventListener("input", () => {
    clearTimeout(timer);
    const value = search.value.trim();
    timer = setTimeout(() => {
      if (value) doSearch(value);
      else {
        paint(ICON_FEATURED);
        note.textContent = "常用图标精选，输入关键词可以搜全部 Iconify 图标";
      }
    }, 320);
  });

  collection.addEventListener("change", () => {
    search.value = "";
    loadCollection(collection.value);
  });

  grid.addEventListener("click", (event) => {
    const cell = event.target.closest("[data-icon]");
    if (!cell) return;
    onPick(cell.dataset.icon);
    close();
  });

  const onKey = (event) => {
    if (event.key === "Escape") close();
  };
  const close = () => {
    document.removeEventListener("keydown", onKey);
    mask.remove();
  };

  mask.querySelector("#icon-cancel").addEventListener("click", close);
  mask.addEventListener("mousedown", (event) => {
    if (event.target === mask) close();
  });
  document.addEventListener("keydown", onKey);
  search.focus();
};

const cfgListRow = (cols, item) =>
  `<div class="list-row">${cols
    .map((c) => {
      const value = item?.[c.key] ?? "";
      if (c.type === "icon") {
        return `<div class="list-cell"><span>${c.label}</span><div class="icon-input">
          <button type="button" class="icon-trigger" data-icon-trigger title="选择图标">
            <img src="${iconSvgUrl(value)}" alt="" />
          </button>
          <input class="input" data-col="${c.key}" data-coltype="icon" value="${esc(
            value,
          )}" placeholder="${esc(c.placeholder || "")}" />
        </div></div>`;
      }
      return `<label class="list-cell"><span>${c.label}</span><input class="input" data-col="${c.key}"${
        c.type === "num" ? ' data-coltype="num"' : ""
      } value="${esc(value)}" placeholder="${esc(c.placeholder || "")}" /></label>`;
    })
    .join("")}<button class="btn btn-ghost btn-sm" data-del-row title="删除这项">✕</button></div>`;

const cfgListBody = (path, cols, items) =>
  `<div class="list-editor" data-list="${path}" data-cols="${esc(JSON.stringify(cols))}">${(items || [])
    .map((item) => cfgListRow(cols, item))
    .join("")}</div><button class="btn btn-sm btn-ghost" data-add-row="${path}">+ 添加一行</button>`;

const cfgList = (title, path, cols, items, note) =>
  cfgCard(title, note, cfgListBody(path, cols, items));

const ICON_SLOTS = [
  ["home", "首页", "octicon:home-16"],
  ["posts", "文章", "octicon:repo-16"],
  ["works", "作品", "octicon:apps-16"],
  ["photos", "图库", "lineicons:photos"],
  ["moments", "瞬间", "mingcute:moment-line"],
  ["links", "友链", "ri:links-line"],
  ["message", "留言", "tabler:message"],
  ["sponsor", "赞助", "iconoven:sponsor-tag"],
  ["love", "Love", "octicon:heart-16"],
  ["about", "关于", "octicon:person-16"],
  ["business", "服务", "octicon:briefcase-16"],
  ["default_category", "默认分类", "octicon:bookmark-16"],
  ["category", "分类", "octicon:file-directory-16"],
  ["tags", "标签", "octicon:tag-16"],
  ["fallback", "其它菜单", "octicon:star-16"],
];

const cfgIcons = (values) => {
  const current = values || {};
  return cfgCard(
    "菜单与页面图标",
    "留空用默认图标；点左边的图标可以直接从图标库里挑",
    `<div class="icon-rows" data-icons="theme.icons">${ICON_SLOTS.map(([key, label, fallback]) => {
      const value = String(current[key] ?? "");
      return `<div class="icon-row" data-icon-slot="${key}">
        <span class="icon-row-label">${label}</span>
        <div class="icon-input">
          <button type="button" class="icon-trigger" data-icon-trigger title="选择图标">
            <img src="${iconSvgUrl(value || fallback)}" alt="" />
          </button>
          <input class="input" data-icon-field data-coltype="icon" value="${esc(value)}" placeholder="${esc(fallback)}" />
        </div>
      </div>`;
    }).join("")}</div>`,
  );
};

const collectIcons = () => {
  const box = $("[data-icons]");
  if (!box) return null;
  const out = {};
  ICON_SLOTS.forEach(([key]) => {
    const input = box.querySelector(`[data-icon-slot="${key}"] [data-icon-field]`);
    out[key] = input ? input.value.trim() : "";
  });
  return out;
};

const collectLists = () => {
  const blocks = {};
  $$("[data-list]").forEach((editor) => {
    const cols = JSON.parse(editor.dataset.cols);
    const rows = [];
    editor.querySelectorAll(".list-row").forEach((row) => {
      const item = {};
      let filled = false;
      cols.forEach((c) => {
        const el = row.querySelector(`[data-col="${c.key}"]`);
        const text = el ? el.value.trim() : "";
        if (text) filled = true;
        item[c.key] = c.type === "num" ? Number(text) || 0 : text;
      });
      if (filled) rows.push(item);
    });
    blocks[editor.dataset.list] = rows;
  });
  return blocks;
};

const renderSettings = async (box) => {
  const { raw, data } = await ipcApi.config.load();
  settingsRaw = raw;
  settingsIconBase = data.theme?.icons || {};
  const site = data.site || {};
  const basic = data.theme?.basic || {};
  const ann = data.theme?.announcement || {};
  const side = data.theme?.sidebar || {};
  const love = side.love || {};
  const signpost = side.signpost || {};
  const styles = data.theme?.styles || {};
  const business = data.theme?.business || {};
  const sponsor = data.theme?.sponsor || {};
  const about = data.theme?.about || {};
  const footer = data.theme?.footer || {};
  const taxonomy = data.taxonomy || {};
  const comments = data.comments || {};

  box.innerHTML = `
    <div class="settings-view">
    <div class="settings-bar">
      <div class="settings-bar-text">
        <span class="settings-bar-hint">表单和下面的「site.yaml 原文」改的是同一个文件；保存只写入你动过的字段，注释与字段顺序都会保留。</span>
        <span class="muted">保存后要去「构建与部署」跑一次构建，改动才会上线。</span>
      </div>
      <button class="btn btn-primary" id="btn-save-settings">保存设置</button>
    </div>
    <div class="stack settings-page">
      ${cfgCard(
        "基础信息",
        "全站标题、地址与头像",
        [
          cfgRow(
            cfgInput("站点标题", "site.title", site.title),
            cfgInput("站点地址", "site.url", site.url),
          ),
          cfgInput("站点描述", "site.description", site.description),
          cfgInput("头像 / Logo", "site.logo", site.logo, {
            placeholder: "/avatar.svg",
            hint: "建议放在 public/ 下，用绝对路径引用",
          }),
        ].join(""),
      )}

      ${cfgCard(
        "主题 · 基本信息",
        "首页侧栏与个人资料",
        [
          cfgInput("侧栏名称", "theme.basic.name", basic.name),
          cfgStatus("在线状态", "theme.basic.status", basic.status),
          cfgInput("侧栏简介", "theme.basic.description", basic.description),
          cfgRow(
            cfgInput("动态条数", "theme.basic.activity_limit", basic.activity_limit, {
              type: "num",
            }),
            cfgCheck("显示统计", "theme.basic.show_stats", basic.show_stats),
            cfgCheck(
              "贡献图用英文",
              "theme.basic.contribution_graph_english",
              basic.contribution_graph_english,
            ),
          ),
        ].join(""),
      )}

      ${cfgList(
        "社交图标",
        "theme.basic.social_links",
        [
          { key: "icon", label: "图标", type: "icon", placeholder: "octicon:mark-github-16" },
          { key: "label", label: "名称", placeholder: "GitHub" },
          { key: "url", label: "链接", placeholder: "https://github.com/xgnw" },
        ],
        basic.social_links,
        "侧栏名字下方的一排社交图标，鼠标悬停显示名称；图标可用 octicon:mark-github-16 / mail-16 / rss-16 / link-16、simple-icons:wechat / qq / gitee / alipay",
      )}

      ${cfgIcons(data.theme?.icons)}

      ${cfgCard(
        "公告",
        "顶部公告条",
        [
          cfgRow(
            cfgCheck("开启公告", "theme.announcement.enabled", ann.enabled),
            cfgCheck("祈福模式", "theme.announcement.prayer_mode", ann.prayer_mode),
          ),
          cfgArea("公告内容", "theme.announcement.content", ann.content, { rows: 3 }),
        ].join(""),
      )}

      ${cfgCard(
        "侧栏标签云",
        "首页侧栏的标签与分类栏",
        [
          cfgRow(
            cfgCheck("显示标签", "theme.sidebar.show_site_tags", side.show_site_tags),
            cfgCheck("显示分类", "theme.sidebar.show_site_categories", side.show_site_categories),
          ),
          cfgRow(
            cfgSelect("标签动画", "theme.sidebar.tag_animation", side.tag_animation, [
              ["globe", "球体旋转 globe"],
              ["float", "漂浮 float"],
              ["marquee", "跑马灯 marquee"],
              ["wave", "波浪 wave"],
              ["shuffle", "随机漂浮 shuffle"],
            ]),
            cfgInput("标签数量上限", "theme.sidebar.site_tag_limit", side.site_tag_limit, {
              type: "num",
            }),
            cfgInput("分类数量上限", "theme.sidebar.site_category_limit", side.site_category_limit, {
              type: "num",
            }),
          ),
        ].join(""),
      )}

      ${cfgCard(
        "恩爱计时",
        "首页侧栏的相恋计时器，同时决定 /love 页面头部",
        [
          cfgCheck("显示恩爱计时", "theme.sidebar.love.enabled", love.enabled),
          cfgInput("在一起的时间", "theme.sidebar.love.start_date", love.start_date, {
            placeholder: "2024-01-01T00:00",
            hint: "年-月-日T时:分，从这一刻开始计时",
          }),
          cfgRow(
            cfgInput("第一位名称", "theme.sidebar.love.person_one_name", love.person_one_name, {
              placeholder: "小明",
            }),
            cfgInput("第一位 QQ", "theme.sidebar.love.person_one_qq", love.person_one_qq, {
              placeholder: "选填，填了自动用 QQ 头像",
            }),
          ),
          cfgRow(
            cfgInput("第二位名称", "theme.sidebar.love.person_two_name", love.person_two_name, {
              placeholder: "小红",
            }),
            cfgInput("第二位 QQ", "theme.sidebar.love.person_two_qq", love.person_two_qq, {
              placeholder: "选填，填了自动用 QQ 头像",
            }),
          ),
          cfgRow(
            cfgInput("第一位头像", "theme.sidebar.love.person_one_avatar", love.person_one_avatar, {
              placeholder: "留空则用站点 Logo",
            }),
            cfgInput("第二位头像", "theme.sidebar.love.person_two_avatar", love.person_two_avatar, {
              placeholder: "留空则用站点 Logo",
            }),
          ),
        ].join(""),
      )}

      ${cfgCard(
        "站点路牌",
        "首页侧栏的路牌：「西 / 东」循环切换站点，手机上收在「更多信息」里",
        [
          cfgCheck("显示站点路牌", "theme.sidebar.signpost.enabled", signpost.enabled !== false),
          cfgListBody(
            "theme.sidebar.signpost.locations",
            [
              { key: "text", label: "牌头文字", placeholder: "我在武汉很想你" },
              { key: "name", label: "站点名", placeholder: "爸比娃娃的自留地" },
              { key: "sub", label: "副标题", placeholder: "留空则不显示" },
              { key: "url", label: "站点链接", placeholder: "留空则不可点" },
              { key: "avatar", label: "小头像", placeholder: "留空则不显示" },
            ],
            signpost.locations,
          ),
          '<p class="hint" style="margin-top:10px">列表顺序就是点击「东」的切换顺序，第一项是默认显示的站点。</p>',
        ].join(""),
      )}

      ${cfgCard(
        "服务页",
        "独立页面 /services/，不在导航里也直接可访问",
        [
          cfgCheck("启用服务页", "theme.business.enabled", business.enabled !== false),
          cfgInput("页面标题", "theme.business.title", business.title, {
            placeholder: "留空用主题默认：我可以为你做什么",
          }),
          cfgArea("页面介绍", "theme.business.intro", business.intro, {
            rows: 3,
            hint: "服务卡片（项目、报价、联系方式）数量多，请在下方 site.yaml 原文里改 theme.business.services",
          }),
        ].join(""),
      )}

      ${cfgCard(
        "赞助页",
        "独立页面 /sponsor/，收款码与赞助名单",
        [
          cfgRow(
            cfgInput("微信收款码", "theme.sponsor.wechat_qrcode", sponsor.wechat_qrcode, {
              placeholder: "/uploads/wechat.png 或 https://…",
            }),
            cfgInput("支付宝收款码", "theme.sponsor.alipay_qrcode", sponsor.alipay_qrcode, {
              placeholder: "/uploads/alipay.png 或 https://…",
            }),
          ),
          cfgArea("赞助名单", "theme.sponsor.supporter_lines", sponsor.supporter_lines, {
            rows: 6,
            hint: "每行一笔：赞助者 | 金额 | 日期 | 留言 | 网站地址；后四项可留空，但 | 要留着",
          }),
        ].join(""),
      )}

      ${cfgCard(
        "样式与开关",
        "配色、背景与顶栏小部件",
        [
          cfgRow(
            cfgInput("主色", "theme.styles.accent_color", styles.accent_color, {
              placeholder: "#0969da",
            }),
            cfgInput("背景色", "theme.styles.background_color", styles.background_color, {
              placeholder: "#ffffff",
            }),
          ),
          cfgInput("背景图", "theme.styles.background_image", styles.background_image, {
            placeholder: "留空则用纯色",
          }),
          cfgRow(
            cfgCheck("顶栏时钟", "theme.styles.header_clock_enabled", styles.header_clock_enabled),
            cfgCheck("天气", "theme.styles.weather_enabled", styles.weather_enabled),
            cfgCheck("归档封面", "theme.styles.archive_cover_enabled", styles.archive_cover_enabled),
          ),
          cfgRow(
            cfgCheck("音乐播放器", "theme.styles.music_player_enabled", styles.music_player_enabled),
            cfgInput("歌单 ID", "theme.styles.music_playlist_id", styles.music_playlist_id),
          ),
          cfgInput("天气地点", "theme.styles.weather_location", styles.weather_location, {
            placeholder: "安庆",
            hint: "不填会显示深圳",
          }),
          cfgCheck(
            "按 IP 自动定位",
            "theme.styles.weather_auto_location",
            styles.weather_auto_location !== false,
          ),
        ].join(""),
      )}

      ${cfgCard(
        "关于页",
        "自我介绍与十年之约",
        [
          cfgArea("自我介绍", "theme.about.intro", about.intro, { rows: 3 }),
          cfgArea("经历 / 说明", "theme.about.history", about.history, { rows: 3 }),
          cfgRow(
            cfgInput("约定标题", "theme.about.promise_title", about.promise_title),
            cfgInput("约定副标题", "theme.about.promise_subtitle", about.promise_subtitle),
          ),
          cfgRow(
            cfgInput("开始日期", "theme.about.promise_start", about.promise_start, {
              placeholder: "2026-12-12",
            }),
            cfgInput("结束日期", "theme.about.promise_end", about.promise_end, {
              placeholder: "2036-12-12",
            }),
          ),
        ].join(""),
      )}

      ${cfgList(
        "关于页 · 标签",
        "theme.about.tags",
        [{ key: "text", label: "文字", placeholder: "💻 运维开发" }],
        about.tags,
        "关于页顶部的标签",
      )}

      ${cfgList(
        "关于页 · 技能",
        "theme.about.skills",
        [
          { key: "name", label: "名称", placeholder: "Linux / 容器运维" },
          { key: "icon", label: "图标", type: "icon", placeholder: "点左侧图标选择" },
          { key: "level", label: "熟练度", type: "num", placeholder: "90" },
        ],
        about.skills,
        "熟练度填 0-100",
      )}

      ${cfgList(
        "关于页 · 联系方式",
        "theme.about.contacts",
        [
          { key: "label", label: "名称", placeholder: "GitHub" },
          { key: "url", label: "链接", placeholder: "https://github.com/xgnw" },
          { key: "icon", label: "图标", type: "icon", placeholder: "点左侧图标选择" },
        ],
        about.contacts,
        "关于页底部的联系按钮",
      )}

      ${cfgCard(
        "友链",
        "申请入口",
        cfgCheck(
          "显示友链申请",
          "theme.links.link_application_enabled",
          data.theme?.links?.link_application_enabled,
        ),
      )}

      ${cfgCard(
        "页脚",
        "底部的版权、备案与运行时长",
        [
          cfgInput("版权说明", "footerText", data.footerText, {
            hint: "显示在版权行后面，例如「由 Halo 主题改造」",
          }),
          cfgRow(
            cfgInput("托管服务商", "theme.footer.provider_name", footer.provider_name),
            cfgInput("服务商链接", "theme.footer.provider_url", footer.provider_url),
          ),
          cfgRow(
            cfgInput("服务商图标", "theme.footer.provider_logo", footer.provider_logo, {
              placeholder: "留空则不显示",
            }),
            cfgInput("建站时间", "theme.footer.site_start_time", footer.site_start_time, {
              placeholder: "2026-12-12",
            }),
          ),
          cfgRow(
            cfgInput("ICP 备案号", "theme.footer.icp_number", footer.icp_number, {
              placeholder: "留空则不显示",
            }),
            cfgInput(
              "公安备案号",
              "theme.footer.public_security_number",
              footer.public_security_number,
              { placeholder: "留空则不显示" },
            ),
          ),
        ].join(""),
      )}

      ${cfgCard(
        "评论",
        "自带评论走 Cloudflare D1，也可以换成 giscus",
        [
          cfgSelect("评论开关", "comments.enabled", comments.enabled ? "true" : "false", [
            ["true", "开启"],
            ["false", "关闭"],
          ], "bool"),
          cfgRow(
            cfgSelect("评论服务", "comments.provider", comments.provider, [
              ["builtin", "自带（D1）"],
              ["giscus", "giscus"],
            ]),
            cfgInput("请求地址", "comments.endpoint", comments.endpoint, {
              placeholder: "/api/comments",
            }),
          ),
          cfgRow(
            cfgInput("仓库", "comments.repo", comments.repo, { placeholder: "user/repo" }),
            cfgInput("仓库 ID", "comments.repoId", comments.repoId),
          ),
          cfgRow(
            cfgInput("讨论分类", "comments.category", comments.category),
            cfgInput("分类 ID", "comments.categoryId", comments.categoryId),
          ),
          cfgRow(
            cfgSelect("映射方式", "comments.mapping", comments.mapping, [
              ["pathname", "pathname"],
              ["url", "url"],
              ["title", "title"],
              ["og:title", "og:title"],
              ["number", "number"],
            ]),
            cfgInput("语言", "comments.lang", comments.lang, { placeholder: "zh-CN" }),
          ),
        ].join(""),
        )}

      ${cfgCard(
        "分页",
        "列表每页条数",
        cfgInput("每页文章数", "pagination.pageSize", data.pagination?.pageSize ?? 10, {
          type: "num",
        }),
      )}

      ${cfgList(
        "顶部菜单",
        "menu",
        [
          { key: "name", label: "名称", placeholder: "首页" },
          { key: "href", label: "路径", placeholder: "/" },
        ],
        data.menu,
        "顺序就是这个顺序，路径以 / 开头",
      )}

      ${cfgList(
        "分类",
        "taxonomy.categories",
        [
          { key: "name", label: "名称", placeholder: "运维笔记" },
          { key: "slug", label: "slug", placeholder: "ops" },
          { key: "description", label: "描述", placeholder: "显示在分类页" },
        ],
        taxonomy.categories,
        "描述会显示在分类列表页",
      )}

      ${cfgList(
        "标签",
        "taxonomy.tags",
        [
          { key: "name", label: "名称", placeholder: "Halo" },
          { key: "color", label: "颜色", placeholder: "#0969da" },
        ],
        taxonomy.tags,
        "颜色用于标签云高亮",
      )}

      <div class="card">
        <div class="card-head"><strong>site.yaml 原文</strong><span class="muted">表单覆盖不到的字段在这里改，注释会保留</span></div>
        <textarea class="textarea editor-area" id="raw-yaml" spellcheck="false">${esc(raw)}</textarea>
        <div class="row-gap" style="margin-top:10px">
          <button class="btn btn-primary" id="btn-save-raw">保存原文</button>
          <span class="muted">保存前会做一次 YAML 语法校验</span>
        </div>
      </div>
      </div>
    </div>`;

  box.querySelectorAll("[data-add-row]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const editor = box.querySelector(`[data-list="${btn.dataset.addRow}"]`);
      if (!editor) return;
      const cols = JSON.parse(editor.dataset.cols);
      editor.insertAdjacentHTML("beforeend", cfgListRow(cols, {}));
    });
  });

  if (!box.dataset.bound) {
    box.dataset.bound = "1";

    box.addEventListener("click", (event) => {
      const trigger = event.target.closest("[data-icon-trigger]");
      if (trigger) {
        const input = trigger.closest(".icon-input")?.querySelector("input");
        if (!input) return;
        openIconPicker(input.value, (name) => {
          input.value = name;
          const img = trigger.querySelector("img");
          if (img) img.src = iconSvgUrl(name);
        });
        return;
      }

      const del = event.target.closest("[data-del-row]");
      if (!del) return;
      const editor = del.closest(".list-editor");
      del.closest(".list-row").remove();
      if (editor && !editor.querySelector(".list-row")) {
        const cols = JSON.parse(editor.dataset.cols);
        editor.insertAdjacentHTML("beforeend", cfgListRow(cols, {}));
      }
    });

    box.addEventListener("input", (event) => {
      const input = event.target.closest("[data-coltype='icon']");
      if (!input) return;
      const img = input.closest(".icon-input")?.querySelector("img");
      if (img) img.src = iconSvgUrl(input.value);
    });
  }

  bindStatusField();

  $("#btn-save-settings").addEventListener("click", async () => {
    const patch = {};
    $$("[data-cfg]").forEach((el) => {
      const key = el.dataset.cfg;
      const type = el.dataset.type;
      if (type === "bool") patch[key] = el.type === "checkbox" ? el.checked : el.value === "true";
      else if (type === "num") patch[key] = Number(el.value) || 0;
      else patch[key] = el.value;
    });
    const blocks = collectLists();
    const icons = collectIcons();
    if (icons) {
      // 只有真的改过图标才重写整块，避免无谓丢掉块内注释与自定义项
      const changed = Object.keys(icons).some(
        (key) => String(icons[key] ?? "") !== String(settingsIconBase[key] ?? ""),
      );
      if (changed) blocks["theme.icons"] = { ...settingsIconBase, ...icons };
    }
    try {
      const scalars = await ipcApi.config.patch(patch);
      const lists = await ipcApi.config.patchBlock(blocks);
      const failed = [...(scalars.failed || []), ...(lists.failed || [])];
      if (failed.length) {
        toast(`这些键在 site.yaml 里没找到，请用原文改：${failed.join("、")}`, true);
      } else {
        toast("已写入 site.yaml");
      }
      await render();
    } catch (error) {
      toast(`保存失败：${error.message}`, true);
    }
  });

  $("#btn-save-raw").addEventListener("click", async () => {
    try {
      await ipcApi.config.saveRaw($("#raw-yaml").value);
      toast("已保存");
    } catch (error) {
      toast(`YAML 有问题：${error.message}`, true);
    }
  });
};

/* ------------------------------ 通用 ------------------------------ */

const openModal = (title, contentHtml) => {
  const mask = document.createElement("div");
  mask.className = "modal-mask";
  mask.innerHTML = `<div class="modal"><h2>${esc(title)}</h2><div class="modal-body">${contentHtml}</div></div>`;
  document.body.append(mask);
  mask.addEventListener("mousedown", (event) => {
    if (event.target === mask) mask.remove();
  });
  return mask;
};

const nowText = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};

/* ------------------------------ 启动 ------------------------------ */

const refreshAll = async () => {
  const [posts, pages, moments, photos, links, works, loveTodos, menu] = await Promise.all([
    ipcApi.posts.list(),
    ipcApi.pages.list(),
    ipcApi.data.read("moments"),
    ipcApi.data.read("photos"),
    ipcApi.data.read("links"),
    ipcApi.data.read("works"),
    ipcApi.data.read("love-todos"),
    ipcApi.menu.list(),
  ]);
  state.posts = posts;
  state.pages = pages;
  state.moments = moments;
  state.photos = photos;
  state.links = links;
  state.works = Array.isArray(works) ? works : [];
  state.loveTodos = Array.isArray(loveTodos) ? loveTodos.map((item) => String(item ?? "")) : [];
  state.menu = Array.isArray(menu) ? menu : [];
  state.menuDraft = state.menu.map((item) => ({ name: item.name || "", href: item.href || "" }));
  try {
    const config = await ipcApi.config.load();
    state.footerOrder = normalizeFooterOrder(config?.data?.theme?.footer?.order);
  } catch {
    state.footerOrder = [...FOOTER_DEFAULT_ORDER];
  }
  updateCounts();
};

const init = async () => {
  await loadIconLibrary();
  state.info = await ipcApi.info();
  $("#site-title").textContent = state.info.siteTitle || "未命名站点";
  $("#site-url").textContent = state.info.siteUrl || state.info.root;
  if (state.info.distExists) $("#site-dot").classList.add("is-ok");

  $$(".nav-item").forEach((item) => item.addEventListener("click", () => switchView(item.dataset.view)));

  ipcApi.tasks.onLog(({ text }) => appendLog(text));
  ipcApi.tasks.onStart(({ id }) => {
    state.task.id = id;
    state.task.running = true;
  });
  ipcApi.tasks.onDone(({ code }) => {
    state.task.running = false;
  });

  await refreshAll();
  switchView("posts");

  document.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      const saveBtn = $("#btn-save");
      if (saveBtn) saveBtn.click();
      else if (state.view === "settings") $("#btn-save-settings")?.click();
    }
  });
};

init();