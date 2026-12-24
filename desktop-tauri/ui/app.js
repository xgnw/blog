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

/** 字数：去掉 front-matter 和空白后的字符数 */
function updateStat() {
  const body = $("#editor").value.replace(/^---[\s\S]*?\n---\n?/, "").replace(/\s+/g, "");
  $("#stat").textContent = body.length ? `${body.length} 字` : "0 字";
}

async function reloadPosts(keepCurrent = true) {
  const cur = keepCurrent ? state.current : null;
  state.posts = await invoke("list_posts");
  state.current = cur;
  renderPosts();
}

function insertAtCaret(text) {
  const ed = $("#editor");
  const start = ed.selectionStart ?? ed.value.length;
  const end = ed.selectionEnd ?? start;
  ed.value = ed.value.slice(0, start) + text + ed.value.slice(end);
  const caret = start + text.length;
  ed.setSelectionRange(caret, caret);
  ed.focus();
  state.text = ed.value;
  markDirty();
  updateStat();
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
    updateStat();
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
    await reloadPosts(true);
    setStatus(msg + "（原文已备份为 .md.bak）", "ok");
  } catch (e) {
    setStatus(String(e), "error");
  }
}

const invokeSafe = async (cmd, args) => {
  try {
    return { ok: true, value: await invoke(cmd, args) };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
};

/* ---------------- 新建 / 删除 / 改标题 / 插图 ---------------- */

function openNewModal() {
  $("#npTitle").value = "";
  $("#npCats").value = "";
  $("#npTags").value = "";
  $("#newModal").classList.remove("is-hidden");
  $("#npTitle").focus();
}

function closeNewModal() {
  $("#newModal").classList.add("is-hidden");
}

async function createPost() {
  const title = $("#npTitle").value.trim();
  if (!title) {
    $("#npTitle").focus();
    return;
  }
  const r = await invokeSafe("new_post", { title, categories: $("#npCats").value, tags: $("#npTags").value });
  if (!r.ok) {
    setStatus(r.error, "error");
    return;
  }
  closeNewModal();
  await reloadPosts(false);
  await openPost(r.value);
  setStatus(`已创建 content/posts/${r.value}`, "ok");
}

async function deleteCurrentPost() {
  if (!state.current) {
    setStatus("先选一篇文章", "error");
    return;
  }
  if (!confirm(`把 ${state.current} 移到 content/.trash？\n（不会真删，之后想找回可以进这个目录）`)) return;
  const r = await invokeSafe("delete_post", { file: state.current });
  if (!r.ok) {
    setStatus(r.error, "error");
    return;
  }
  state.current = null;
  state.text = "";
  state.saved = "";
  $("#editor").value = "";
  $("#curFile").textContent = "未选择文章";
  markDirty();
  updateStat();
  await reloadPosts(false);
  setStatus(r.value, "ok");
}

function renameTitle() {
  if (!state.current) {
    setStatus("先选一篇文章", "error");
    return;
  }
  const m = $("#editor").value.match(/^---\n([\s\S]*?)\n---/);
  const old = m ? (m[1].match(/^title:\s*(.*)$/m) || [, ""])[1] : "";
  const next = prompt("改 front-matter 里的 title（文件名不变）：", old);
  if (next === null || !next.trim() || next === old) return;
  if (!m) {
    setStatus("这篇没有 front-matter，手动改吧", "error");
    return;
  }
  const block = m[1].replace(/^title:.*$/m, `title: ${next.trim()}`);
  const text = $("#editor").value.replace(/^---\n([\s\S]*?)\n---/, `---\n${block}\n---`);
  $("#editor").value = text;
  state.text = text;
  markDirty();
  updateStat();
  setStatus("标题已改，记得 Ctrl+S 保存", "ok");
}

function insertImageInto(ev) {
  const file = ev.target.files && ev.target.files[0];
  ev.target.value = "";
  if (!file) return;
  if (!state.current) {
    setStatus("先打开一篇文章再插图", "error");
    return;
  }
  const reader = new FileReader();
  setStatus(`正在上传 ${file.name}…`);
  reader.onload = async () => {
    const b64 = String(reader.result).split(",")[1] || "";
    const r = await invokeSafe("save_image", { fileName: file.name, dataB64: b64 });
    if (!r.ok) {
      setStatus(r.error, "error");
      return;
    }
    insertAtCaret(`\n![](${r.value})\n`);
    setStatus(`已插入 ${r.value}（记得 Ctrl+S 保存文章）`, "ok");
  };
  reader.onerror = () => setStatus("读不到这个文件", "error");
  reader.readAsDataURL(file);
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
  updateStat();
}

$("#postList").addEventListener("click", (ev) => {
  const li = ev.target.closest("li[data-file]");
  if (li) openPost(li.dataset.file);
});

$("#search").addEventListener("input", renderPosts);

$("#editor").addEventListener("input", () => {
  state.text = $("#editor").value;
  markDirty();
  updateStat();
});

$("#btnNew").addEventListener("click", openNewModal);
$("#npCancel").addEventListener("click", closeNewModal);
$("#npOk").addEventListener("click", createPost);
$("#newModal").addEventListener("click", (ev) => {
  if (ev.target.id === "newModal") closeNewModal();
});
$("#npTitle").addEventListener("keydown", (ev) => {
  if (ev.key === "Enter") createPost();
  if (ev.key === "Escape") closeNewModal();
});
$("#btnDelete").addEventListener("click", deleteCurrentPost);
$("#btnRename").addEventListener("click", renameTitle);
$("#btnImage").addEventListener("click", () => $("#imgPicker").click());
$("#imgPicker").addEventListener("change", insertImageInto);

$("#btnPreview").addEventListener("click", async () => {
  const r = await invokeSafe("open_preview");
  setStatus(r.ok ? r.value : r.error, r.ok ? "ok" : "error");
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
