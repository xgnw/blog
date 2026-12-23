// 博客客户端 · Tauri 最小版前端
const invoke = window.__TAURI__.core.invoke;

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

const state = {
  view: "posts",
  posts: [],
  current: null, // 当前文章文件名
  text: "",       // 编辑器里的内容
  saved: "",      // 服务端已保存的内容（用来判断脏）
  site: {},
};

const statusBar = $(".statusbar");

function setStatus(msg, kind = "") {
  $("#status").textContent = msg;
  statusBar.classList.toggle("is-error", kind === "error");
  statusBar.classList.toggle("is-ok", kind === "ok");
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function isDirty() {
  return state.current !== null && state.text !== state.saved;
}

function markDirty() {
  const d = isDirty();
  const el = $("#dirty");
  el.textContent = d ? "有改动未保存" : "已保存";
  el.classList.toggle("is-dirty", d);
  $$("#postList li").forEach((li) => li.classList.toggle("is-dirty", li.dataset.file === state.current && d));
}

/* ---------------- 文章 ---------------- */

function renderPosts() {
  const kw = $("#search").value.trim().toLowerCase();
  const list = state.posts.filter(
    (p) => !kw || p.title.toLowerCase().includes(kw) || p.file.toLowerCase().includes(kw),
  );
  $("#postList").innerHTML = list
    .map(
      (p) => `<li data-file="${escapeHtml(p.file)}" class="${p.file === state.current ? "is-active" : ""}">
        <div class="title">${escapeHtml(p.title)}</div>
        <div class="meta">${escapeHtml((p.date || "").slice(0, 10))}${p.draft ? " · 草稿" : ""} · ${(p.size / 1024).toFixed(0)} KB</div>
      </li>`,
    )
    .join("");
  $("#postCount").textContent = state.posts.length;
}

async function openPost(file) {
  if (isDirty() && !confirm("当前文章有未保存改动，确定切换？")) return;
  try {
    const text = await invoke("read_post", { file });
    state.current = file;
    state.text = text;
    state.saved = text;
    $("#editor").value = text;
    $("#curFile").textContent = "content/posts/" + file;
    renderPosts();
    markDirty();
    setStatus(`已打开 ${file}`);
  } catch (e) {
    setStatus(String(e), "error");
  }
}

async function savePost() {
  if (state.current === null) {
    setStatus("还没选文章", "error");
    return;
  }
  const text = $("#editor").value;
  try {
    const msg = await invoke("save_post", { file: state.current, content: text });
    state.text = text;
    state.saved = text;
    markDirty();
    setStatus(msg + "（原文已备份为 .md.bak）", "ok");
  } catch (e) {
    setStatus(String(e), "error");
  }
}

/* ---------------- 站点设置 ---------------- */

async function loadSite() {
  try {
    const s = await invoke("read_site");
    state.site = s;
    $$("#siteForm input").forEach((input) => {
      const key = input.dataset.key;
      input.value = s[key.split(".").pop()] ?? "";
      input.addEventListener("change", async () => {
        try {
          const msg = await invoke("save_site_key", { key, value: input.value });
          setStatus(msg + "（已备份 site.yaml.bak）", "ok");
        } catch (e) {
          setStatus(String(e), "error");
        }
      });
    });
  } catch (e) {
    setStatus(String(e), "error");
  }
}

/* ---------------- 视图切换 ---------------- */

function switchView(view) {
  state.view = view;
  $$(".tab").forEach((t) => t.classList.toggle("is-active", t.dataset.view === view));
  $("#sidePosts").classList.toggle("is-hidden", view !== "posts");
  $("#sideSite").classList.toggle("is-hidden", view !== "site");
  $("#mainPosts").classList.toggle("is-hidden", view !== "posts");
  $("#mainSite").classList.toggle("is-hidden", view !== "site");
  $("#btnSave").style.visibility = view === "posts" ? "visible" : "hidden";
}

/* ---------------- 事件 ---------------- */

async function boot() {
  try {
    const info = await invoke("app_info");
    $("#rootPath").textContent = info.root;
    $("#rootPath").title = info.root;
    $("#ver").textContent = "v" + info.version;
  } catch (e) {
    setStatus("定位站点目录失败：" + e, "error");
  }

  try {
    state.posts = await invoke("list_posts");
    renderPosts();
    setStatus(`已加载 ${state.posts.length} 篇文章`);
  } catch (e) {
    setStatus(String(e), "error");
  }

  loadSite();
}

$("#postList").addEventListener("click", (ev) => {
  const li = ev.target.closest("li[data-file]");
  if (li) openPost(li.dataset.file);
});

$("#search").addEventListener("input", renderPosts);

$("#editor").addEventListener("input", () => {
  state.text = $("#editor").value;
  markDirty();
});

$$(".tab").forEach((tab) => tab.addEventListener("click", () => switchView(tab.dataset.view)));

$("#btnSave").addEventListener("click", savePost);

$("#btnBuild").addEventListener("click", async () => {
  setStatus("正在构建…");
  try {
    const out = await invoke("build_site");
    setStatus("构建完成：" + out.split("\n").slice(-1)[0], "ok");
    console.log(out);
  } catch (e) {
    setStatus(String(e).slice(0, 300), "error");
  }
});

$("#btnOpen").addEventListener("click", async () => {
  try {
    await invoke("open_site_dir");
  } catch (e) {
    setStatus(String(e), "error");
  }
});

window.addEventListener("keydown", (ev) => {
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "s") {
    ev.preventDefault();
    if (state.view === "site") setStatus("站点设置是逐项保存的，改完失焦即保存");
    else savePost();
  }
});

window.addEventListener("beforeunload", (ev) => {
  if (isDirty()) {
    ev.preventDefault();
    ev.returnValue = "";
  }
});

boot();
switchView(state.view);
