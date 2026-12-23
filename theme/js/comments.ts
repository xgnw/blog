/**
 * 自带评论：渲染 /api/comments（Cloudflare Pages Functions + D1）
 * 只在页面里存在 [data-comments] 时才生效，其它页面零开销。
 */

type CommentItem = { id: number; name: string; content: string; createdAt: number };

const PATH_RE = /\/$/;

function currentPath(): string {
  const p = location.pathname.replace(/\/{2,}/g, '/');
  return PATH_RE.test(p) && p.length > 1 ? p.slice(0, -1) : p;
}

function relativeTime(ts: number): string {
  const diff = Date.now() - ts;
  const min = Math.floor(diff / 60000);
  if (min < 1) return '刚刚';
  if (min < 60) return `${min} 分钟前`;
  const hour = Math.floor(min / 60);
  if (hour < 24) return `${hour} 小时前`;
  const day = Math.floor(hour / 24);
  if (day < 30) return `${day} 天前`;
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function avatarColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) % 360;
  return `hsl(${hash} 65% 45%)`;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** 评论发表成功后，把侧栏等处的总评论数同步 +1，省得用户刷新 */
function bumpGlobalCommentCount(): void {
  document.querySelectorAll<HTMLElement>('[data-comment-total]').forEach((node) => {
    const n = Number.parseInt(node.textContent || '0', 10);
    node.textContent = String((Number.isNaN(n) ? 0 : n) + 1);
  });
  document.querySelectorAll<HTMLElement>('[data-comment-path]').forEach((node) => {
    if (node.dataset.commentPath !== currentPath()) return;
    const n = Number.parseInt(node.dataset.engagementCount || '0', 10);
    const next = (Number.isNaN(n) ? 0 : n) + 1;
    node.dataset.engagementCount = String(next);
    const value = node.querySelector<HTMLElement>('.repository-engagement-value');
    if (value) value.textContent = next > 99 ? '99+' : String(next);
  });
}

function renderItem(item: CommentItem): HTMLLIElement {
  const li = el('li', 'comment-item');
  const avatar = el('span', 'comment-avatar');
  avatar.textContent = (item.name[0] || '?').toUpperCase();
  avatar.style.background = avatarColor(item.name);

  const body = el('div', 'comment-body');
  const meta = el('div', 'comment-meta');
  meta.append(el('strong', 'comment-name', item.name));
  const time = el('time', 'comment-time', relativeTime(item.createdAt));
  time.dateTime = new Date(item.createdAt).toISOString();
  meta.append(time);

  const content = el('p', 'comment-content', item.content);
  body.append(meta, content);
  li.append(avatar, body);
  return li;
}

async function mount(root: HTMLElement) {
  const endpoint = (root.dataset.endpoint || '/api/comments').replace(/\/$/, '');
  const path = currentPath();

  const shell = el('section', 'comments-shell');
  const title = el('h2', 'comments-title');
  title.append(document.createTextNode('评论 '));
  const count = el('span', 'comments-count', '0');
  title.append(count);

  const form = el('form', 'comment-form');
  form.noValidate = true;

  const row = el('div', 'comment-form-row');
  const nameInput = el('input', 'comment-input');
  nameInput.name = 'name';
  nameInput.placeholder = '昵称';
  nameInput.maxLength = 24;
  nameInput.autocomplete = 'nickname';

  const submit = el('button', 'comment-submit', '发表评论');
  submit.type = 'submit';
  row.append(nameInput, submit);

  const textarea = el('textarea', 'comment-textarea');
  textarea.name = 'content';
  textarea.placeholder = '说点什么…（纯文本，最多 1000 字）';
  textarea.maxLength = 1000;
  textarea.rows = 3;

  const meta = el('div', 'comment-form-meta');
  const hint = el('span', 'comment-hint', '');
  meta.append(hint);

  // 蜜罐：真人不会填
  const trap = el('input', 'comment-trap');
  trap.name = 'trap';
  trap.tabIndex = -1;
  trap.autocomplete = 'off';
  trap.setAttribute('aria-hidden', 'true');

  form.append(row, textarea, meta, trap);

  const list = el('ul', 'comment-list');
  const empty = el('p', 'comment-empty', '还没有评论，来说两句？');

  shell.append(title, form, list, empty);
  root.append(shell);

  const savedName = localStorage.getItem('halo-comment-name');
  if (savedName) nameInput.value = savedName;

  const updateState = () => {
    const n = list.children.length;
    count.textContent = String(n);
    empty.hidden = n > 0;
  };

  try {
    const res = await fetch(`${endpoint}?path=${encodeURIComponent(path)}`);
    if (res.ok) {
      const data = (await res.json()) as { items?: CommentItem[] };
      for (const item of data.items || []) list.append(renderItem(item));
    }
  } catch {
    hint.textContent = '评论加载失败，稍后再试';
  }
  updateState();

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = nameInput.value.trim();
    const content = textarea.value.trim();

    if (!name) {
      hint.textContent = '先填个昵称';
      nameInput.focus();
      return;
    }
    if (!content) {
      hint.textContent = '内容不能为空';
      textarea.focus();
      return;
    }

    submit.disabled = true;
    hint.textContent = '发送中…';

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ path, name, content, trap: trap.value }),
      });
      const data = (await res.json().catch(() => ({}))) as { item?: CommentItem; error?: string };

      if (!res.ok || !data.item) {
        hint.textContent = data.error || '发送失败，稍后再试';
        return;
      }

      list.append(renderItem(data.item));
      updateState();
      bumpGlobalCommentCount();
      textarea.value = '';
      localStorage.setItem('halo-comment-name', name);
      hint.textContent = '已发布';
      setTimeout(() => {
        if (hint.textContent === '已发布') hint.textContent = '';
      }, 2500);
    } catch {
      hint.textContent = '网络异常，稍后再试';
    } finally {
      submit.disabled = false;
    }
  });
}

for (const root of document.querySelectorAll<HTMLElement>('[data-comments]')) {
  void mount(root);
}