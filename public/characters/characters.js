/* 角色墙：气泡 / 网格 / 轨道三种布局
 * 数据来自 /characters/data.json（角色数据，头像在 /characters/avatars/）
 * 交互：点击选中，再点一次打开萌娘百科词条
 */
(function () {
  const DATA_URL = '/characters/data.json';
  const WIKI = 'https://zh.moegirl.org.cn/';

  const state = { all: [], view: [], index: 0, layout: 'bubbles', packed: [] };

  const $ = (sel) => document.querySelector(sel);
  const el = (tag, cls) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    return node;
  };

  function shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /* ---------- 圆形装箱（黄金角螺旋 + 网格碰撞检测） ---------- */
  const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
  const GAP = 0.28;
  const CELL = 12;
  const DENSITY = 0.65;
  const STEP = 0.18;

  function radiusAt(i, n) {
    if (i === 0) return 10.5;
    if (i === 1) return 8.4;
    if (i === 2) return 7.4;
    const t = (i - 2) / Math.max(1, n - 3);
    return 6.6 - Math.sqrt(t) * 2.7;
  }

  function collides(cells, pos, maxR) {
    const cx = Math.floor(pos.x / CELL);
    const cy = Math.floor(pos.y / CELL);
    const range = Math.ceil((pos.radius + maxR + GAP) / CELL);
    for (let dx = -range; dx <= range; dx++) {
      for (let dy = -range; dy <= range; dy++) {
        const cell = cells.get(cx + dx + ':' + (cy + dy));
        if (cell && cell.some((c) => Math.hypot(pos.x - c.x, pos.y - c.y) < pos.radius + c.radius + GAP)) {
          return true;
        }
      }
    }
    return false;
  }

  function placeCircle(cells, r, i, area, maxR) {
    const angle = i * GOLDEN_ANGLE;
    const baseDist = Math.max(r + GAP, Math.sqrt(area / DENSITY) - r);
    for (let step = 0; step < 10000; step++) {
      const d = baseDist + step * STEP;
      const pos = { radius: r, x: Math.cos(angle) * d, y: Math.sin(angle) * d };
      if (!collides(cells, pos, maxR)) return pos;
    }
    return { radius: r, x: i * (r * 2 + GAP), y: 0 };
  }

  function packCircles(n) {
    const cells = new Map();
    const maxR = radiusAt(0, n);
    const circles = [];
    let area = 0;
    for (let i = 0; i < n; i++) {
      const r = radiusAt(i, n);
      area += r * r;
      const pos = i === 0 ? { radius: r, x: 0, y: 0 } : placeCircle(cells, r, i, area, maxR);
      circles.push(pos);
      const key = Math.floor(pos.x / CELL) + ':' + Math.floor(pos.y / CELL);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(pos);
    }
    return normalize(circles);
  }

  function normalize(circles) {
    const minX = Math.min(...circles.map((c) => c.x - c.radius));
    const maxX = Math.max(...circles.map((c) => c.x + c.radius));
    const minY = Math.min(...circles.map((c) => c.y - c.radius));
    const maxY = Math.max(...circles.map((c) => c.y + c.radius));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const maxDist = Math.max(...circles.map((c) => Math.hypot(c.x - cx, c.y - cy) + c.radius));
    const scale = (circles.length === 1 ? 16 : circles.length <= 4 ? 32 : circles.length <= 8 ? 40 : 45) / maxDist;
    return circles.map((c, i) => ({
      delay: Math.min(i, 18) * 22,
      size: +(c.radius * scale * 2).toFixed(3),
      x: +(50 + (c.x - cx) * scale).toFixed(3),
      y: +(50 + (c.y - cy) * scale).toFixed(3),
    }));
  }

  /* ---------- 渲染 ---------- */
  function avatarImg(g, size) {
    const img = el('img');
    img.src = g.avatar;
    img.alt = g.name;
    img.loading = 'lazy';
    img.decoding = 'async';
    if (size) {
      img.width = size;
      img.height = size;
    }
    img.addEventListener('error', () => {
      img.style.visibility = 'hidden';
    });
    return img;
  }

  function renderBubbles() {
    const list = $('#char-list');
    if (!list) return;
    if (!state.packed.length) state.packed = packCircles(state.view.length);
    list.textContent = '';
    const frag = document.createDocumentFragment();
    state.packed.forEach((p, i) => {
      const g = state.view[i];
      const li = el('li', 'char-bubble' + (i === state.index ? ' is-selected' : ''));
      li.style.left = p.x + '%';
      li.style.top = p.y + '%';
      li.style.width = p.size + '%';
      li.style.height = p.size + '%';
      li.style.animationDelay = p.delay + 'ms';
      const btn = el('button', 'char-orb');
      btn.type = 'button';
      btn.title = g.name + ' · ' + (g.from || '');
      btn.setAttribute('aria-label', g.name);
      btn.appendChild(avatarImg(g));
      btn.addEventListener('click', () => select(i, 'bubbles'));
      li.appendChild(btn);
      frag.appendChild(li);
    });
    list.appendChild(frag);
  }

  function renderGrid() {
    const list = $('#char-grid');
    if (!list) return;
    list.textContent = '';
    const frag = document.createDocumentFragment();
    state.view.forEach((g, i) => {
      const card = el('button', 'char-card' + (i === state.index ? ' is-selected' : ''));
      card.type = 'button';
      card.appendChild(avatarImg(g, 64));
      const name = el('span', 'char-card-name');
      name.textContent = g.name;
      card.appendChild(name);
      const from = el('span', 'char-card-from');
      from.textContent = g.from || '';
      card.appendChild(from);
      card.addEventListener('click', () => select(i, 'grid'));
      card.addEventListener('dblclick', () => openWiki(i));
      frag.appendChild(card);
    });
    list.appendChild(frag);
  }

  function renderOrbit() {
    const view = $('#char-orbit');
    if (!view) return;
    view.querySelectorAll('.char-orbit-orb').forEach((n) => n.remove());
    const total = state.view.length;
    const shown = Math.min(total, 24);
    for (let i = 0; i < shown; i++) {
      const angle = (i / shown) * Math.PI * 2 - Math.PI / 2;
      const orb = el('button', 'char-orbit-orb');
      orb.type = 'button';
      orb.style.left = 50 + Math.cos(angle) * 42 + '%';
      orb.style.top = 50 + Math.sin(angle) * 32 + '%';
      orb.title = state.view[i].name;
      orb.setAttribute('aria-label', state.view[i].name);
      orb.appendChild(avatarImg(state.view[i]));
      orb.addEventListener('click', () => select(i, 'orbit'));
      if (i === state.index) orb.classList.add('is-selected');
      view.appendChild(orb);
    }
    renderOrbitCenter();
  }

  function renderOrbitCenter() {
    const center = $('#char-orbit-center');
    if (!center) return;
    const g = state.view[state.index];
    center.textContent = '';
    center.appendChild(avatarImg(g));
  }

  /* ---------- 详情 ---------- */
  // 数据里可以用 "wiki" 覆盖外链：填写其他 URL 即替换，填空字符串表示该角色不挂链接
  function wikiUrl(g) {
    if (typeof g.wiki === 'string') return g.wiki.trim();
    return WIKI + encodeURIComponent(g.name);
  }

  function renderDetail() {
    const g = state.view[state.index];
    if (!g) return;
    const name = $('#char-name');
    const from = $('#char-from');
    const link = $('#char-wiki');
    const url = wikiUrl(g);
    if (name) {
      name.textContent = g.name;
      if (url) {
        name.href = url;
        name.target = '_blank';
        name.rel = 'noopener noreferrer';
      } else {
        name.removeAttribute('href');
        name.removeAttribute('target');
        name.removeAttribute('rel');
      }
    }
    if (from) from.textContent = g.from || '';
    if (link) {
      if (url) {
        link.href = url;
        link.hidden = false;
      } else {
        link.removeAttribute('href');
        link.hidden = true;
      }
    }
  }

  function openWiki(i) {
    const url = wikiUrl(state.view[i]);
    if (url) window.open(url, '_blank', 'noopener');
  }

  function select(i, layout) {
    const again = i === state.index;
    state.index = i;
    if (layout === 'bubbles') {
      document.querySelectorAll('#char-list .char-bubble').forEach((node, idx) => {
        node.classList.toggle('is-selected', idx === i);
      });
    } else if (layout === 'grid') {
      document.querySelectorAll('#char-grid .char-card').forEach((node, idx) => {
        node.classList.toggle('is-selected', idx === i);
      });
    } else {
      document.querySelectorAll('#char-orbit .char-orbit-orb').forEach((node, idx) => {
        node.classList.toggle('is-selected', idx === i);
      });
      renderOrbitCenter();
    }
    renderDetail();
    if (again) openWiki(i);
  }

  /* ---------- 布局切换 ---------- */
  function switchLayout(layout) {
    state.layout = layout;
    document.querySelectorAll('[data-char-layout]').forEach((btn) => {
      const on = btn.dataset.charLayout === layout;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    ['bubbles', 'grid', 'orbit'].forEach((key) => {
      const panel = document.getElementById('char-view-' + key);
      if (panel) panel.classList.toggle('is-hidden', key !== layout);
    });
    if (layout === 'grid') renderGrid();
    if (layout === 'orbit') renderOrbit();
    if (layout === 'bubbles') renderBubbles();
  }

  function setCount() {
    const count = $('#char-count');
    if (count) count.textContent = String(state.all.length);
  }

  async function boot() {
    const shell = document.querySelector('[data-char-stage]');
    if (!shell) return;
    try {
      const res = await fetch(DATA_URL, { cache: 'no-cache' });
      if (!res.ok) throw new Error(res.status);
      const data = await res.json();
      state.all = Array.isArray(data) ? data.filter((g) => g && g.name) : [];
    } catch (err) {
      shell.innerHTML = '<p class="char-error">角色数据加载失败，刷新试试。</p>';
      return;
    }
    if (!state.all.length) {
      shell.innerHTML = '<p class="char-error">还没有角色数据。</p>';
      return;
    }
    state.view = state.all;
    state.index = 0;
    setCount();
    renderBubbles();
    renderDetail();
    document.querySelectorAll('[data-char-layout]').forEach((btn) => {
      btn.addEventListener('click', () => switchLayout(btn.dataset.charLayout));
    });
    let raf = 0;
    window.addEventListener('resize', () => {
      if (state.layout !== 'bubbles') return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        state.packed = packCircles(state.view.length);
        renderBubbles();
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
