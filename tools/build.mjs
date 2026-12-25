/**
 * 构建入口：把 Halo 主题模板渲染成静态站点，输出到 dist/。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import * as cheerio from 'cheerio';
import { loadContent, pagedList, slugify } from './content.mjs';
import { expandTemplate, Renderer, resetWarnings, resolveLink } from './render.mjs';
import { localizeIcons } from './inline-icons.mjs';
import { Scope } from './expr.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const TEMPLATE_DIR = path.join(ROOT, 'theme', 'templates');
const DIST = path.join(ROOT, 'dist');
const ASSETS_DIR = path.join(ROOT, 'dist', 'assets');

const isDev = process.argv.includes('--dev');

/* ------------------------------ 工具 ------------------------------ */

function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/**
 * 清空构建输出目录。
 *
 * Windows 上 dist 里的文件很容易被杀毒软件、资源管理器缩略图、或者客户端自带的
 * 预览服务短暂占住，rmSync 会抛 ENOTEMPTY / EPERM（"directory not empty"）。
 * 这里先带退避重试，仍然不行就把目录改名挪开——被占用的句柄跟着旧目录走，
 * 本次构建照常往新目录里写，不会因为一个临时句柄就整体失败。
 */
function cleanDir(dir) {
  if (!fs.existsSync(dir)) return;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 120 });
      return;
    } catch (error) {
      if (attempt < 2) {
        sleep(200 * (attempt + 1));
        continue;
      }

      const trash = `${dir}.stale-${Date.now()}`;
      try {
        fs.renameSync(dir, trash);
        console.warn(`⚠️ 输出目录有文件被占用（${error.code || error.message}），已改名为 ${path.basename(trash)} 后继续`);
        try {
          fs.rmSync(trash, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
        } catch {
          /* 旧目录删不掉就留在磁盘上，不影响本次产物 */
        }
      } catch {
        console.warn('⚠️ 输出目录被占用且无法改名，改为在原目录上覆盖写入，可能残留旧文件');
      }
      return;
    }
  }
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function writeOutput(urlPath, html) {
  let relative = urlPath;
  if (relative.endsWith('/')) relative = `${relative}index.html`;
  else if (!/\.[a-z0-9]+$/i.test(relative)) relative = `${relative}/index.html`;
  const filePath = path.join(DIST, relative.replace(/^\//, ''));
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, applyFooterOrder(html));
  return `/${relative.replace(/\\/g, '/')}`;
}

/* --------------------------- 全站 .html 地址 --------------------------- */

/** 所有页面统一以 .html 结尾：/archives/ → /archives.html，/photos/山/ → /photos/山.html */
function htmlRoute(urlPath) {
  if (!urlPath) return urlPath;
  let p = String(urlPath);
  if (/\.html$/i.test(p)) return p;
  if (p === '/' || p === '') return '/index.html';
  if (p.endsWith('/')) p = p.slice(0, -1);
  if (!/\.[a-z0-9]+$/i.test(p)) p += '.html';
  return p;
}

/** 列表第 N 页：/archives → /archives.html，第 2 页 → /archives/page/2.html */
function pageRoute(base, page) {
  const first = htmlRoute(base);
  if (!page || page <= 1) return first;
  return `${first.replace(/\.html$/i, '')}/page/${page}.html`;
}

/* --------------------------- 页脚显示顺序 --------------------------- */

const FOOTER_PARTS = ['copyright', 'halo', 'records', 'provider', 'runtime'];
let footerOrder = null;

/** 把 site.yaml 的 theme.footer.order 规整成合法顺序，缺的补在后面 */
function normalizeFooterOrder(order) {
  const given = Array.isArray(order) ? order.map((item) => String(item)) : [];
  const seen = [];
  for (const key of given) {
    if (FOOTER_PARTS.includes(key) && !seen.includes(key)) seen.push(key);
  }
  return [...seen, ...FOOTER_PARTS.filter((key) => !seen.includes(key))];
}

/** 按 order 重排页脚内部节点，改成 footer-inner 的直接子元素，保证任意顺序都能正确分隔 */
function applyFooterOrder(html) {
  if (!footerOrder) return html;
  const order = normalizeFooterOrder(footerOrder);
  if (order.join(',') === FOOTER_PARTS.join(',')) return html;

  const $ = cheerio.load(html);
  const inner = $('.footer-inner').first();
  if (!inner.length) return html;

  const pick = {
    copyright: () => inner.find('.footer-copyright').first(),
    halo: () => inner.find('.footer-halo').first(),
    records: () => inner.find('.footer-records').first(),
    provider: () => inner.find('.footer-provider-service').first(),
    runtime: () => inner.find('.footer-runtime').first(),
  };

  const nodes = {};
  for (const key of FOOTER_PARTS) {
    const node = pick[key]();
    if (!node.length) continue;
    if (!node.text().trim() && !node.find('img').length) continue;
    nodes[key] = node;
  }
  if (!Object.keys(nodes).length) return html;

  const frags = {};
  for (const key of Object.keys(nodes)) {
    frags[key] = $.html(nodes[key]);
    nodes[key].remove();
  }

  // 搬空的容器清掉，避免留下多余间距
  inner.find('.footer-primary, .footer-provider, .footer-records').each((_, el) => {
    const $el = $(el);
    if (!$el.children().length) $el.remove();
  });

  for (const key of order) {
    if (frags[key]) inner.append(frags[key]);
  }

  return $.html();
}

const escapeXml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const MONTHS_SHORT = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// 统一按站点时区（北京时间）取年月日时分秒，
// 避免在 UTC 构建机（Cloudflare Pages）上把「晚上发的文章」算成前一天。
const SITE_TIME_ZONE = 'Asia/Shanghai';
const sitePartsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: SITE_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

function siteParts(input) {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return undefined;
  const parts = {};
  for (const part of sitePartsFormatter.formatToParts(date)) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value);
  }
  if (parts.hour === 24) parts.hour = 0;
  return parts;
}

function formatDate(input, pattern = 'yyyy-MM-dd') {
  const date = siteParts(input);
  if (!date) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return pattern
    .replace(/yyyy/g, String(date.year))
    .replace(/yy/g, String(date.year).slice(2))
    .replace(/MMMM/g, MONTHS_EN[date.month - 1])
    .replace(/MMM/g, MONTHS_SHORT[date.month - 1])
    .replace(/MM/g, pad(date.month))
    .replace(/\bM\b/g, String(date.month))
    .replace(/dd/g, pad(date.day))
    .replace(/\bd\b/g, String(date.day))
    .replace(/HH/g, pad(date.hour))
    .replace(/mm/g, pad(date.minute))
    .replace(/ss/g, pad(date.second));
}

/* --------------------------- 表达式工具对象 --------------------------- */

const createUtilities = () => ({
  '#strings': {
    isEmpty: (value) => value === null || value === undefined || String(value).trim() === '',
    size: (value) => (value === null || value === undefined ? 0 : String(value).length),
    contains: (value, part) => String(value ?? '').includes(String(part ?? '')),
    startsWith: (value, part) => String(value ?? '').startsWith(String(part ?? '')),
    endsWith: (value, part) => String(value ?? '').endsWith(String(part ?? '')),
    arraySplit: (value, separator) => String(value ?? '').split(separator),
    toLowerCase: (value) => String(value ?? '').toLowerCase(),
    toUpperCase: (value) => String(value ?? '').toUpperCase(),
    substring: (value, start, end) => String(value ?? '').slice(start, end),
    abbreviate: (value, limit) => {
      const text = String(value ?? '');
      return text.length > limit ? `${text.slice(0, limit)}…` : text;
    },
  },
  '#lists': {
    isEmpty: (value) => !Array.isArray(value) || value.length === 0,
    size: (value) => (Array.isArray(value) ? value.length : 0),
    contains: (value, item) => Array.isArray(value) && value.includes(item),
    sort: (value) => (Array.isArray(value) ? [...value] : []),
  },
  '#temporals': {
    createNow: () => new Date(),
    year: (value) => siteParts(value)?.year ?? '',
    format: (value, pattern) => formatDate(value, pattern),
    day: (value) => siteParts(value)?.day ?? '',
    month: (value) => siteParts(value)?.month ?? '',
  },
});

/* ------------------------------ 站点数据 ------------------------------ */

function buildSiteScope(data) {
  const { siteInfo, themeConfig, options } = data;

  const site = {
    title: siteInfo.title,
    url: siteInfo.url,
    logo: siteInfo.logo,
    description: siteInfo.description || '',
    subtitle: siteInfo.description || '',
  };

  const menuItems = (options.menu || []).map((item) => {
    const href = item.href === '/' ? '/' : htmlRoute(item.href || '/');

    return {
      metadata: { name: slugify(item.name || item.displayName || 'menu') },
      spec: {
        displayName: item.name || item.displayName || '',
        priority: 0,
        target: { value: item.target || '_self' },
      },
      status: {
        href,
        // 去掉 .html 后缀的路径：模板用它判断「这是哪个菜单」来决定图标，
        // 这样 href 写成 /about.html 也能匹配到 /about 的图标。
        hrefNoExt: href === '/' ? '/' : href.replace(/\.html$/i, ''),
        displayName: item.name || item.displayName || '',
      },
    };
  });

  const menuFinder = {
    getPrimary: () =>
      menuItems.length
        ? { metadata: { name: 'primary' }, spec: { displayName: '主菜单' }, menuItems }
        : null,
  };

  const siteStatsFinder = { getStats: () => ({ ...data.stats }) };

  const postFinder = {
    cursor: (name) => {
      const index = data.posts.findIndex((post) => post.metadata.name === name);
      if (index === -1) {
        return { hasPrevious: () => false, hasNext: () => false, previous: undefined, next: undefined };
      }
      const previous = index > 0 ? data.posts[index - 1] : undefined;
      const next = index < data.posts.length - 1 ? data.posts[index + 1] : undefined;
      return {
        hasPrevious: () => Boolean(previous),
        hasNext: () => Boolean(next),
        previous,
        next,
      };
    },
  };

  const photoFinder = {
    groupBy: () => data.photoGroups,
    listAll: () => data.photos,
  };

  return {
    site,
    theme: { config: themeConfig },
    posts: data.posts,
    pages: data.pages,
    categories: data.categories,
    tags: data.tags,
    moments: data.moments,
    photos: data.photos,
    links: data.links,
    groups: data.linkGroups,
    sponsors: data.sponsors,
    works: data.works,
    loveTodos: data.loveTodos || [],
    menus: menuItems,
    siteStatsFinder,
    menuFinder,
    postFinder,
    photoFinder,
    haloCommentEnabled: Boolean(options.comments?.enabled),
    param: {},
  };
}

/* ------------------------------ 资源映射 ------------------------------ */

const JS_ENTRIES = ['main', 'index', 'post', 'business', 'sponsor'];

async function buildAssets() {
  ensureDir(ASSETS_DIR);
  const entryPoints = JS_ENTRIES.map((name) => path.join(ROOT, 'theme', 'js', `${name}.ts`)).filter((file) =>
    fs.existsSync(file),
  );

  const result = await esbuild.build({
    entryPoints,
    outdir: ASSETS_DIR,
    bundle: true,
    minify: !isDev,
    sourcemap: false,
    format: 'esm',
    splitting: true,
    chunkNames: 'chunks/[name]-[hash]',
    entryNames: '[name]',
    assetNames: '[name]-[hash]',
    target: ['es2020', 'chrome90', 'safari14'],
    loader: { '.woff2': 'file', '.woff': 'file', '.ttf': 'file', '.png': 'file', '.svg': 'file' },
    logLevel: 'warning',
    metafile: true,
  });

  const cssFiles = fs
    .readdirSync(ASSETS_DIR)
    .filter((file) => file.endsWith('.css'));

  return { cssFiles, metafile: result.metafile };
}

const resolveAsset = (src) => {
  const match = /^\.?\/?js\/([A-Za-z0-9_-]+)\.ts$/.exec(src.trim());
  if (match) return `/assets/${match[1]}.js`;
  if (src.startsWith('http') || src.startsWith('//')) return src;
  if (src.startsWith('/')) return src;
  return `/${src.replace(/^\.\//, '')}`;
};

/* ------------------------------ 页面渲染 ------------------------------ */

function renderTemplate(name, scope, renderer) {
  const filePath = path.join(TEMPLATE_DIR, name);
  const flat = expandTemplate(filePath, {});
  return renderer.render(flat, scope);
}

function injectHeadExtras(html, { css = [], preload = [] } = {}) {
  const $ = cheerio.load(html, {}, true);
  const head = $('head');
  if (!head.length) return html;

  for (const file of css) {
    head.append(`<link rel="stylesheet" href="/assets/${file}">`);
  }

  return $.html();
}

/* ------------------------------ 主流程 ------------------------------ */

export async function build() {
  resetWarnings();
  const startedAt = Date.now();
  const data = loadContent(ROOT);
  footerOrder = data.themeConfig?.footer?.order || null;
  const baseScope = new Scope(null, {
    ...createUtilities(),
    ...buildSiteScope(data),
  });

  cleanDir(DIST);
  ensureDir(DIST);

  const { cssFiles } = await buildAssets();
  const hasCss = (name) => cssFiles.includes(name);
  const baseCss = hasCss('main.css') ? ['main.css'] : [];
  const cssFor = (extra) => [...baseCss, ...(hasCss(`${extra}.css`) ? [`${extra}.css`] : [])];

  const renderer = new Renderer({
    comments: data.options.comments,
    footer: data.options.footerText,
    resolveAsset,
  });

  const routes = [];
  const publish = (urlPath, html, cssExtras = {}) => {
    const finalHtml = injectHeadExtras(html, cssExtras);
    const written = writeOutput(htmlRoute(urlPath), finalHtml);
    routes.push(written);
    return written;
  };

  const pageSize = data.pagination.pageSize || 10;

  /* ---- 首页 ---- */
  {
    const scope = baseScope.child({
      posts: pagedList(data.posts.slice(0, Math.max(4, pageSize)), { pageSize: Math.max(4, pageSize) }),
      archives: null,
      category: null,
      singlePage: null,
      linksTitle: null,
      moment: null,
      moments: null,
    });
    const html = renderTemplate('index.html', scope, renderer);
    publish('/', html, { css: cssFor('index') });
  }

  /* ---- 归档 ---- */
  {
    // 用完整文章列表进 pagedList，它自己会切页并算对总页数；再切会算成「总页数=1」
    const archivesModel = pagedList(data.posts, { page: 1, pageSize, baseUrl: '/archives' });
    const totalPages = archivesModel.totalPages;
    for (let page = 1; page <= totalPages; page += 1) {
      const archives = { ...archivesModel };
      const slice = data.posts.slice((page - 1) * pageSize, page * pageSize);
      archives.page = page;
      archives.items = groupPostsByMonth(slice);
      archives.nextUrl = page < totalPages ? pageRoute('/archives', page + 1) : '';
      archives.prevUrl = page > 1 ? pageRoute('/archives', page - 1) : '';
      archives.hasNext = () => page < totalPages;
      archives.hasPrevious = () => page > 1;

      const scope = baseScope.child({
        archives,
        posts: null,
        singlePage: null,
        linksTitle: null,
        category: null,
        moment: null,
        moments: null,
      });
      const html = renderTemplate('archives.html', scope, renderer);
      publish(pageRoute('/archives', page), html, { css: baseCss });
    }
  }

  /* ---- 分类 ---- */
  {
    const scope = baseScope.child({
      categories: data.categories,
      posts: null,
      singlePage: null,
      linksTitle: null,
      category: null,
      moment: null,
      moments: null,
    });
    const html = renderTemplate('categories.html', scope, renderer);
    publish('/categories/', html, { css: baseCss });
  }

  for (const category of data.categories) {
    const categoryPosts = data.posts.filter((post) =>
      post.categories.some((item) => item.status.permalink === category.status.permalink),
    );
    const model = pagedList(categoryPosts, { page: 1, pageSize, baseUrl: category.status.permalink });
    const totalPages = model.totalPages;
    for (let page = 1; page <= totalPages; page += 1) {
      const posts = { ...model };
      posts.page = page;
      posts.items = categoryPosts.slice((page - 1) * pageSize, page * pageSize);
      posts.nextUrl = page < totalPages ? pageRoute(category.status.permalink, page + 1) : '';
      posts.prevUrl = page > 1 ? pageRoute(category.status.permalink, page - 1) : '';
      posts.hasNext = () => page < totalPages;
      posts.hasPrevious = () => page > 1;

      const scope = baseScope.child({
        category,
        posts,
        pages: null,
        singlePage: null,
        linksTitle: null,
        moments: null,
        moment: null,
        archives: null,
      });
      const html = renderTemplate('category.html', scope, renderer);
      publish(pageRoute(category.status.permalink, page), html, {
        css: baseCss,
      });
    }
  }

  /* ---- 标签 ---- */
  {
    const scope = baseScope.child({
      categories: null,
      posts: null,
      singlePage: null,
      linksTitle: null,
      category: null,
      moment: null,
      moments: null,
    });
    const html = renderTemplate('tags.html', scope, renderer);
    publish('/tags/', html, { css: baseCss });
  }

  for (const tag of data.tags) {
    const tagPosts = data.posts.filter((post) =>
      post.tags.some((item) => item.status.permalink === tag.status.permalink),
    );
    const model = pagedList(tagPosts, { page: 1, pageSize, baseUrl: tag.status.permalink });
    const totalPages = model.totalPages;
    for (let page = 1; page <= totalPages; page += 1) {
      const posts = { ...model };
      posts.page = page;
      posts.items = tagPosts.slice((page - 1) * pageSize, page * pageSize);
      posts.nextUrl = page < totalPages ? pageRoute(tag.status.permalink, page + 1) : '';
      posts.prevUrl = page > 1 ? pageRoute(tag.status.permalink, page - 1) : '';
      posts.hasNext = () => page < totalPages;
      posts.hasPrevious = () => page > 1;

      const scope = baseScope.child({
        tag,
        posts,
        categories: null,
        singlePage: null,
        linksTitle: null,
        category: null,
        moment: null,
        moments: null,
        archives: null,
      });
      const html = renderTemplate('tag.html', scope, renderer);
      publish(pageRoute(tag.status.permalink, page), html, { css: baseCss });
    }
  }

  /* ---- 文章详情 ---- */
  for (const post of data.posts) {
    const scope = baseScope.child({
      post,
      posts: null,
      archives: null,
      categories: null,
      singlePage: null,
      linksTitle: null,
      category: null,
      moment: null,
      moments: null,
    });
    const html = renderTemplate('post.html', scope, renderer);
    publish(post.status.permalink, html, { css: cssFor('post') });
  }

  /* ---- 独立页面 ---- */
  const pageList = [...data.pages];
  const hasPage = (slug) => pageList.some((page) => page.spec.slug === slug);
  if (!hasPage('about')) {
    pageList.push({
      metadata: { name: 'about', creationTimestamp: new Date().toISOString() },
      spec: { title: '关于', slug: 'about', template: 'page.html', allowComment: false, cover: '' },
      status: { permalink: '/about/', excerpt: '' },
      content: { content: '', raw: '' },
    });
  }

  for (const page of pageList) {
    const template = page.spec.template || 'page.html';
    const templateFile = fs.existsSync(path.join(TEMPLATE_DIR, template)) ? template : 'page.html';
    const scope = baseScope.child({
      singlePage: page,
      posts: null,
      archives: null,
      categories: null,
      category: null,
      linksTitle: null,
      moment: null,
      moments: null,
      currentPage: page,
    });
    const html = renderTemplate(templateFile, scope, renderer);
    const cssExtras =
      templateFile === 'sponsor.html'
        ? { css: cssFor('sponsor') }
        : templateFile === 'business.html'
          ? { css: cssFor('business') }
          : { css: cssFor(page.spec.slug === 'about' ? 'index' : 'main') };
    publish(page.status.permalink || `/${page.spec.slug}/`, html, cssExtras);
  }

  /* ---- 服务页（business 模板） ---- */
  if (fs.existsSync(path.join(TEMPLATE_DIR, 'business.html')) && data.themeConfig.business?.enabled !== false) {
    const servicesPage = {
      metadata: { name: 'services', creationTimestamp: new Date().toISOString() },
      spec: { title: data.themeConfig.business?.title || '服务', slug: 'services', template: 'business.html' },
      status: { permalink: '/services/' },
      content: { content: '', raw: '' },
    };
    const scope = baseScope.child({
      singlePage: servicesPage,
      posts: null,
      archives: null,
      categories: null,
      category: null,
      linksTitle: null,
      moment: null,
      moments: null,
    });
    const html = renderTemplate('business.html', scope, renderer);
    publish('/services/', html, { css: cssFor('business') });
  }

  /* ---- 友链 ---- */
  {
    const scope = baseScope.child({
      links: data.links,
      groups: data.linkGroups,
      linksTitle: '友链',
      posts: null,
      archives: null,
      categories: null,
      category: null,
      singlePage: null,
      moment: null,
      moments: null,
    });
    const html = renderTemplate('links.html', scope, renderer);
    publish('/links/', html, { css: baseCss });
  }

  /* ---- 作品 ---- */
  {
    const scope = baseScope.child({
      title: '作品',
      works: data.works,
      posts: null,
      archives: null,
      categories: null,
      category: null,
      singlePage: null,
      linksTitle: null,
      moment: null,
      moments: null,
    });
    const html = renderTemplate('works.html', scope, renderer);
    publish('/works/', html, { css: baseCss });
  }

  /* ---- 瞬间 ---- */
  {
    const momentTags = [...new Set(data.moments.flatMap((moment) => moment.spec.tags || []))].map((name) => ({
      name,
      permalink: `/moments.html?tag=${encodeURIComponent(name)}`,
    }));
    const model = pagedList(data.moments, { page: 1, pageSize, baseUrl: '/moments' });
    const totalPages = model.totalPages;
    for (let page = 1; page <= totalPages; page += 1) {
      const moments = { ...model };
      moments.page = page;
      moments.items = data.moments.slice((page - 1) * pageSize, page * pageSize);
      moments.total = data.moments.length;
      moments.nextUrl = page < totalPages ? pageRoute('/moments', page + 1) : '';
      moments.prevUrl = page > 1 ? pageRoute('/moments', page - 1) : '';
      moments.hasNext = () => page < totalPages;
      moments.hasPrevious = () => page > 1;

      const scope = baseScope.child({
        title: '瞬间',
        moments,
        tags: momentTags,
        posts: null,
        archives: null,
        categories: null,
        category: null,
        singlePage: null,
        linksTitle: null,
        moment: null,
      });
      const html = renderTemplate('moments.html', scope, renderer);
      publish(pageRoute('/moments', page), html, { css: baseCss });
    }

    for (const moment of data.moments) {
      const scope = baseScope.child({
        title: '瞬间',
        moment,
        moments: null,
        posts: null,
        archives: null,
        categories: null,
        category: null,
        singlePage: null,
        linksTitle: null,
      });
      const html = renderTemplate('moment.html', scope, renderer);
      publish(moment.status.permalink, html, { css: baseCss });
    }
  }

  /* ---- 图库 ---- */
  {
    const overviewScope = baseScope.child({
      title: '图库',
      photos: data.photos.length ? pagedList(data.photos, { pageSize: 1000 }) : null,
      photoFinder: {
        groupBy: () => data.photoGroups,
      },
      param: {},
      posts: null,
      archives: null,
      categories: null,
      category: null,
      singlePage: null,
      linksTitle: null,
      moment: null,
      moments: null,
    });
    const html = renderTemplate('photos.html', overviewScope, renderer);
    publish('/photos/', html, { css: baseCss });

    for (const group of data.photoGroups) {
      const gmodel = pagedList(group.photos, { page: 1, pageSize: 60, baseUrl: group.status.permalink });
      const groupPages = gmodel.totalPages;
      for (let page = 1; page <= groupPages; page += 1) {
        const list = { ...gmodel };
        list.page = page;
        list.items = group.photos.slice((page - 1) * 60, page * 60);
        list.nextUrl = page < groupPages ? pageRoute(group.status.permalink, page + 1) : '';
        list.prevUrl = page > 1 ? pageRoute(group.status.permalink, page - 1) : '';
        list.hasNext = () => page < groupPages;
        list.hasPrevious = () => page > 1;

        const scope = baseScope.child({
          title: '图库',
          photos: list,
          photoFinder: { groupBy: () => data.photoGroups },
          param: { group: [group.metadata.name], ungrouped: [] },
          posts: null,
          archives: null,
          categories: null,
          category: null,
          singlePage: null,
          linksTitle: null,
          moment: null,
          moments: null,
        });
        const htmlGroup = renderTemplate('photos.html', scope, renderer);
        publish(pageRoute(group.status.permalink, page), htmlGroup, { css: baseCss });
      }
    }
  }

  /* ---- 404 ---- */
  if (fs.existsSync(path.join(TEMPLATE_DIR, '404.html'))) {
    const scope = baseScope.child({
      posts: null,
      archives: null,
      categories: null,
      category: null,
      singlePage: null,
      linksTitle: null,
      moment: null,
      moments: null,
    });
    const html = renderTemplate('404.html', scope, renderer);
    const finalHtml = injectHeadExtras(html, { css: baseCss });
    // 走 writeOutput，确保 404 页与其它页一样应用页脚顺序
    const outPath = writeOutput('/404.html', finalHtml);
    routes.push(outPath);
  }

  /* ---- 静态接口数据（供前端 JS 使用） ---- */
  const apiPayload = {
    site: data.siteInfo,
    posts: data.posts.map((post) => ({
      metadata: post.metadata,
      spec: {
        title: post.spec.title,
        slug: post.spec.slug,
        publishTime: post.spec.publishTime,
        cover: post.spec.cover,
        categoryNames: post.spec.categoryNames,
        tagNames: post.spec.tagNames,
        pinned: post.spec.pinned,
      },
      status: { permalink: post.status.permalink, excerpt: post.status.excerpt },
      stats: post.stats,
      categories: post.categories.map((item) => ({
        spec: { displayName: item.spec.displayName },
        status: { permalink: item.status.permalink },
      })),
      tags: post.tags.map((item) => ({
        spec: { displayName: item.spec.displayName },
        status: { permalink: item.status.permalink },
      })),
    })),
    tags: data.tags.map((tag) => ({
      metadata: tag.metadata,
      spec: { displayName: tag.spec.displayName },
      status: { permalink: tag.status.permalink, postCount: tag.status.postCount },
      postCount: tag.status.postCount,
    })),
    categories: data.categories.map((category) => ({
      metadata: category.metadata,
      spec: { displayName: category.spec.displayName, description: category.spec.description },
      status: { permalink: category.status.permalink, postCount: category.status.postCount },
      postCount: category.status.postCount,
    })),
    moments: data.moments.map((moment) => ({
      metadata: moment.metadata,
      spec: {
        content: { html: moment.spec.content.html, raw: moment.spec.content.raw },
        releaseTime: moment.spec.releaseTime,
      },
      stats: moment.stats,
      status: moment.status,
    })),
    photos: data.photos.map((photo) => ({
      metadata: photo.metadata,
      spec: photo.spec,
      status: photo.status,
    })),
    singlePages: data.pages.map((page) => ({
      metadata: page.metadata,
      spec: page.spec,
      status: page.status,
    })),
  };

  ensureDir(path.join(DIST, 'data'));
  fs.writeFileSync(path.join(DIST, 'data', 'content.json'), JSON.stringify(apiPayload));

  const searchDocs = [
    ...data.posts.map((post) => ({
      title: post.spec.title,
      permalink: post.status.permalink,
      description: post.status.excerpt,
      content: post._plain.slice(0, 2000),
      categories: post.spec.categoryNames,
      tags: post.spec.tagNames,
    })),
    ...data.pages.map((page) => ({
      title: page.spec.title,
      permalink: page.status.permalink,
      description: page.status.excerpt,
      content: page._plain.slice(0, 2000),
      categories: [],
      tags: [],
    })),
  ];
  fs.writeFileSync(path.join(DIST, 'data', 'search-index.json'), JSON.stringify(searchDocs));

  /* ---- sitemap / rss / robots ---- */
  const siteUrl = (data.siteInfo.url || 'https://example.com').replace(/\/+$/, '');
  const pageUrls = routes.filter(
    (route) =>
      route.endsWith('index.html') ||
      route.endsWith('.html') || // 文章现在是 /<slug>.html
      route === '/404.html' ||
      route === '/',
  );
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pageUrls
  .filter((route) => !route.includes('page/') && route !== '/404.html')
  .map(
    (route) =>
      `  <url><loc>${escapeXml(`${siteUrl}/${route.replace(/^\/+/, '').replace(/index\.html$/, '')}`)}</loc></url>`,
  )
  .join('\n')}
</urlset>
`;
  fs.writeFileSync(path.join(DIST, 'sitemap.xml'), sitemap);

  const rssItems = data.posts
    .slice(0, 20)
    .map(
      (post) => `    <item>
      <title>${escapeXml(post.spec.title)}</title>
      <link>${escapeXml(siteUrl + post.status.permalink)}</link>
      <guid>${escapeXml(siteUrl + post.status.permalink)}</guid>
      <pubDate>${new Date(post.spec.publishTime).toUTCString()}</pubDate>
      <description>${escapeXml(post.status.excerpt)}</description>
    </item>`,
    )
    .join('\n');

  const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeXml(data.siteInfo.title)}</title>
    <link>${escapeXml(siteUrl)}</link>
    <description>${escapeXml(data.siteInfo.description || data.siteInfo.title)}</description>
    <language>zh-CN</language>
${rssItems}
  </channel>
</rss>
`;
  fs.writeFileSync(path.join(DIST, 'rss.xml'), rss);
  fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${siteUrl}/sitemap.xml\n`);

  /* ---- 静态资源 ---- */
  const themeAssets = path.join(ROOT, 'theme', 'assets');
  if (fs.existsSync(themeAssets)) {
    fs.cpSync(themeAssets, path.join(DIST, 'assets'), { recursive: true });
  }
  const publicDir = path.join(ROOT, 'public');
  if (fs.existsSync(publicDir)) {
    fs.cpSync(publicDir, DIST, { recursive: true });
  }

  /* ---- 图标本地化：把 iconify 图标换成内联 SVG，不再依赖 api.iconify.design ---- */
  localizeIcons();

  const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
  process.stdout.write(
    `✅ 构建完成：${routes.length} 个页面，${(data.posts.length + 0).toString()} 篇文章，耗时 ${elapsed}s → dist/\n`,
  );
}

function groupPostsByMonth(posts) {
  const byYear = new Map();
  for (const post of posts) {
    const parts = siteParts(post.spec.publishTime);
    if (!parts) continue;
    const year = parts.year;
    const month = `${year}-${String(parts.month).padStart(2, '0')}`;
    if (!byYear.has(year)) byYear.set(year, new Map());
    const months = byYear.get(year);
    if (!months.has(month)) months.set(month, []);
    months.get(month).push(post);
  }

  return [...byYear.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([year, months]) => ({
      year,
      label: String(year),
      months: [...months.entries()]
        .sort((a, b) => b[0].localeCompare(a[0]))
        .map(([month, monthPosts]) => ({
          month,
          label: `${Number(month.slice(5))} 月`,
          count: monthPosts.length,
          posts: monthPosts,
        })),
    }));
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1].endsWith('build.mjs')) {
  build().catch((error) => {
    process.stderr.write(`构建失败: ${error.stack || error.message}\n`);
    process.exit(1);
  });
}