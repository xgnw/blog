/**
 * 内容层：读取 content/ 下的 Markdown、JSON 与 site.yaml，
 * 组装成与 Halo 内容 API 结构一致的数据模型，供模板渲染与前端静态接口复用。
 */
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import yaml from 'js-yaml';
import { marked } from 'marked';

marked.setOptions({ mangle: false, headerIds: true });

/* ------------------------------ 工具 ------------------------------ */

const readJson = (file, fallback) => {
  if (!fs.existsSync(file)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    process.stderr.write(`[内容警告] ${file} 解析失败: ${error.message}\n`);
    return fallback;
  }
};

export const slugify = (input) =>
  String(input)
    .trim()
    .toLowerCase()
    .replace(/[^\w\u4e00-\u9fa5-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'item';

// 站点时区：内容里的日期（如「2026-12-21 22:07:39」）都是按北京时间手写的，
// 不带时区信息时必须按 +08:00 解析，否则在 UTC 机器（如 Cloudflare 构建机）上会被当成 UTC，
// 导致站点动态整体往后挪一天、当天的内容还会被当成「未来」而不显示。
const SITE_TZ_OFFSET = '+08:00';

const parseSiteDate = (value) => {
  if (value instanceof Date) return value;
  const text = String(value ?? '').trim();
  if (!text) return undefined;

  // 已带时区（Z / +08:00 / +0800）就按原样解析
  if (/[zZ]$/.test(text) || /[+-]\d{2}:?\d{2}$/.test(text)) return new Date(text);

  // 纯日期：按当天 00:00（北京时间）
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return new Date(`${text}T00:00:00${SITE_TZ_OFFSET}`);

  // 日期 + 时间：按北京时间解析
  return new Date(`${text.replace(/\s+/, 'T')}${SITE_TZ_OFFSET}`);
};

const toIso = (value) => {
  if (!value) return new Date().toISOString();
  const date = parseSiteDate(value);
  return !date || Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
};

const plainText = (html) =>
  String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const makeExcerpt = (html, limit = 120) => {
  const text = plainText(html);
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
};

/** Halo 风格的分页包装对象 */
export function pagedList(items, { page = 1, pageSize = 10, baseUrl = '', query = {} } = {}) {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), totalPages);
  const slice = items.slice((current - 1) * pageSize, current * pageSize);

  const buildUrl = (targetPage) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
    }
    const base = baseUrl.replace(/\/$/, '');
    if (targetPage <= 1) {
      const qs = params.toString();
      return qs ? `${base}/?${qs}` : `${base}/`;
    }
    params.set('page', String(targetPage));
    return `${base}/page/${targetPage}/?${params.toString()}`;
  };

  return {
    items: slice,
    page: current,
    size: pageSize,
    total,
    totalPages,
    first: current === 1,
    last: current === totalPages,
    hasNext: () => current < totalPages,
    hasPrevious: () => current > 1,
    nextUrl: buildUrl(current + 1),
    prevUrl: buildUrl(current - 1),
    _all: items,
  };
}

/* ------------------------- 主题默认配置 ------------------------- */

function loadThemeDefaults(settingsFile) {
  const config = {};
  if (!fs.existsSync(settingsFile)) return config;
  const doc = yaml.load(fs.readFileSync(settingsFile, 'utf8'));
  const forms = doc?.spec?.forms || [];
  for (const form of forms) {
    const group = form.group;
    const values = {};
    const walk = (fields) => {
      for (const field of fields || []) {
        if (!field || typeof field !== 'object') continue;
        if (field.name && field.value !== undefined) values[field.name] = field.value;
        if (field.children) walk(field.children);
      }
    };
    walk(form.formSchema);
    config[group] = { ...(config[group] || {}), ...values };
  }
  return config;
}

function deepMerge(base, extra) {
  if (!extra || typeof extra !== 'object' || Array.isArray(extra)) return extra === undefined ? base : extra;
  const out = { ...(base || {}) };
  for (const [key, value] of Object.entries(extra)) {
    if (value && typeof value === 'object' && !Array.isArray(value) && base?.[key] && typeof base[key] === 'object') {
      out[key] = deepMerge(base[key], value);
    } else if (value !== undefined) {
      out[key] = value;
    }
  }
  return out;
}

/* ------------------------------ 主加载 ------------------------------ */

export function loadContent(rootDir) {
  const contentDir = path.join(rootDir, 'content');
  const siteFile = path.join(contentDir, 'site.yaml');
  const raw = fs.existsSync(siteFile) ? yaml.load(fs.readFileSync(siteFile, 'utf8')) || {} : {};

  const siteInfo = {
    title: 'Monster',
    url: 'https://example.com',
    logo: '/assets/github-logo.png',
    description: '',
    ...(raw.site || {}),
  };

  const themeDefaults = loadThemeDefaults(path.join(rootDir, 'theme', 'settings.yaml'));
  const themeConfig = deepMerge(themeDefaults, raw.theme || {});

  const pagination = { pageSize: 10, ...(raw.pagination || {}) };
  const options = {
    comments: { enabled: false, provider: 'none', ...(raw.comments || {}) },
    features: { ...(raw.features || {}) },
    menu: raw.menu || [],
    footerText: raw.footerText || '由 Halo 强力驱动',
  };

  /* ---------------- 分类与标签 ---------------- */

  const categories = new Map();
  const tags = new Map();

  const ensureCategory = (name, extra = {}) => {
    // 同一个显示名只对应一个分类，允许在 taxonomy 里单独指定 slug
    const existing = [...categories.values()].find((item) => item.spec.displayName === name);
    if (existing) {
      if (extra.description && !existing.spec.description) existing.spec.description = extra.description;
      return existing;
    }
    const slug = extra.slug || slugify(name) || name;
    if (!categories.has(slug)) {
      categories.set(slug, {
        metadata: { name: slug, creationTimestamp: toIso(extra.creationTimestamp) },
        spec: {
          displayName: name,
          slug,
          description: extra.description || '',
          hideFromList: false,
          priority: 0,
        },
        status: { permalink: `/categories/${slug}.html`, postCount: 0 },
        _posts: [],
      });
    }
    return categories.get(slug);
  };

  const ensureTag = (name, extra = {}) => {
    const existing = [...tags.values()].find((item) => item.spec.displayName === name);
    if (existing) {
      if (extra.color) existing.spec.color = extra.color;
      return existing;
    }
    const slug = extra.slug || slugify(name) || name;
    if (!tags.has(slug)) {
      tags.set(slug, {
        metadata: { name: slug, creationTimestamp: toIso(extra.creationTimestamp) },
        spec: { displayName: name, slug, color: extra.color || '#0969da' },
        status: { permalink: `/tags/${slug}.html`, postCount: 0 },
        _posts: [],
      });
    }
    return tags.get(slug);
  };

  // 预注册分类/标签，让 taxonomy 里写的描述、颜色先于文章生效
  const taxonomy = raw.taxonomy || {};
  for (const item of taxonomy.categories || []) {
    if (item && item.name) ensureCategory(String(item.name), item);
  }
  for (const item of taxonomy.tags || []) {
    if (item && item.name) ensureTag(String(item.name), item);
  }

  /* ---------------- 文章 ---------------- */

  const postsDir = path.join(contentDir, 'posts');
  const posts = [];
  const postFiles = fs.existsSync(postsDir)
    ? fs.readdirSync(postsDir).filter((file) => /\.md$/i.test(file))
    : [];

  for (const file of postFiles.sort()) {
    const filePath = path.join(postsDir, file);
    const parsed = matter(fs.readFileSync(filePath, 'utf8'));
    const fm = parsed.data || {};
    if (fm.draft === true) continue; // 草稿不参与构建
    const slug = fm.slug || file.replace(/\.md$/i, '');
    const html = marked.parse(parsed.content || '');
    const publishTime = toIso(fm.date || fm.publishTime || fs.statSync(filePath).mtime);

    const categoryNames = fm.categories || fm.category || [];
    const tagNames = fm.tags || fm.tag || [];

    const postCategories = (Array.isArray(categoryNames) ? categoryNames : [categoryNames])
      .filter(Boolean)
      .map((name) => ensureCategory(String(name), {}));
    const postTags = (Array.isArray(tagNames) ? tagNames : [tagNames])
      .filter(Boolean)
      .map((name) => ensureTag(String(name), {}));

    const post = {
      metadata: { name: slug, creationTimestamp: publishTime },
      spec: {
        title: fm.title || slug,
        slug,
        publishTime,
        cover: fm.cover || '',
        pinned: Boolean(fm.pinned),
        allowComment: fm.allowComment !== false,
        excerpt: fm.excerpt || fm.description || '',
        categoryNames: postCategories.map((item) => item.spec.displayName),
        tagNames: postTags.map((item) => item.spec.displayName),
      },
      status: {
        permalink: `/${slug}.html`,
        excerpt: fm.excerpt || fm.description || makeExcerpt(html),
        lastModifyTime: publishTime,
        inProgress: false,
      },
      stats: {
        visit: Number(fm.visit ?? 0),
        comment: Number(fm.comment ?? 0),
        upvote: Number(fm.upvote ?? 0),
      },
      categories: postCategories,
      tags: postTags,
      content: { content: html, raw: parsed.content || '' },
      _plain: plainText(html),
    };

    postCategories.forEach((category) => {
      category._posts.push(post);
      category.status.postCount = category._posts.length;
    });
    postTags.forEach((tag) => {
      tag._posts.push(post);
      tag.status.postCount = tag._posts.length;
    });

    posts.push(post);
  }

  posts.sort((a, b) => new Date(b.spec.publishTime) - new Date(a.spec.publishTime));
  const pinned = posts.filter((post) => post.spec.pinned);
  const orderedPosts = [...pinned, ...posts.filter((post) => !post.spec.pinned)];

  // 分类/标签的创建时间取最早关联文章的时间，贡献图才不会全部堆在构建当天
  for (const collection of [categories, tags]) {
    for (const item of collection.values()) {
      const times = item._posts.map((post) => post.spec.publishTime).sort();
      if (times.length) item.metadata.creationTimestamp = times[0];
    }
  }

  /* ---------------- 页面 ---------------- */

  const pagesDir = path.join(contentDir, 'pages');
  const pageFiles = fs.existsSync(pagesDir)
    ? fs.readdirSync(pagesDir).filter((file) => /\.md$/i.test(file))
    : [];
  const pages = [];

  for (const file of pageFiles.sort()) {
    const parsed = matter(fs.readFileSync(path.join(pagesDir, file), 'utf8'));
    const fm = parsed.data || {};
    const slug = fm.slug || file.replace(/\.md$/i, '');
    const html = marked.parse(parsed.content || '');
    pages.push({
      metadata: { name: slug, creationTimestamp: toIso(fm.date) },
      spec: {
        title: fm.title || slug,
        slug,
        template: fm.template || 'page.html',
        allowComment: fm.allowComment === true,
        cover: fm.cover || '',
        priority: 0,
        excerpt: fm.excerpt || makeExcerpt(html, 80),
      },
      status: { permalink: `/${slug}.html`, excerpt: fm.excerpt || makeExcerpt(html, 80) },
      content: { content: html, raw: parsed.content || '' },
      _plain: plainText(html),
    });
  }

  /* ---------------- 瞬间 / 图库 / 友链 / 赞助 ---------------- */

  const dataDir = path.join(contentDir, 'data');

  const momentsRaw = readJson(path.join(dataDir, 'moments.json'), []);
  const moments = (Array.isArray(momentsRaw) ? momentsRaw : []).map((item, index) => {
    const id = slugify(item.id || item.slug || `moment-${index + 1}`);
    const html = item.html || (item.content ? marked.parse(item.content) : '');
    const medium = (item.media || []).map((media) => ({
      type: { name: () => String(media.type || 'PHOTO').toUpperCase() },
      url: media.url,
    }));
    return {
      metadata: { name: id, creationTimestamp: toIso(item.date) },
      spec: {
        content: { html, raw: item.content || '', medium },
        releaseTime: toIso(item.date),
        tags: item.tags || [],
        visible: 'PUBLIC',
      },
      owner: {
        name: 'monster',
        displayName: themeConfig.basic?.name || siteInfo.title,
        avatar: siteInfo.logo,
      },
      stats: { upvote: Number(item.upvote ?? 0), approvedComment: Number(item.comment ?? 0) },
      status: { permalink: `/moments/${id}.html` },
      _plain: plainText(html) || (item.content || ''),
    };
  });
  moments.sort((a, b) => new Date(b.spec.releaseTime) - new Date(a.spec.releaseTime));

  const photoGroupsRaw = readJson(path.join(dataDir, 'photos.json'), []);
  const photoGroups = [];
  const photos = [];
  const groupsInput = Array.isArray(photoGroupsRaw) ? photoGroupsRaw : [];
  for (const [groupIndex, group] of groupsInput.entries()) {
    // 影集目录名优先用 slug，避免中文目录出现在 URL 里
    const groupSlug = group.slug || slugify(group.name || '') || `album-${groupIndex + 1}`;
    const groupPhotos = [];
    for (const [index, photo] of (group.photos || []).entries()) {
      const photoItem = {
        metadata: { name: `${groupSlug}-${index + 1}`, creationTimestamp: toIso(group.date) },
        spec: {
          displayName: photo.name || '',
          url: photo.url,
          groupName: group.name || '',
          description: photo.description || '',
        },
        status: { permalink: `/photos/${groupSlug}/${index + 1}.html` },
      };
      photos.push(photoItem);
      groupPhotos.push(photoItem);
    }
    photoGroups.push({
      metadata: { name: groupSlug, creationTimestamp: toIso(group.date) },
      spec: { displayName: group.name || '未命名影集', description: group.description || '' },
      status: { permalink: `/photos/${groupSlug}.html`, photoCount: groupPhotos.length },
      photos: groupPhotos,
    });
  }

  const linksRaw = readJson(path.join(dataDir, 'links.json'), []);
  const linkGroups = (Array.isArray(linksRaw) ? linksRaw : []).map((group, groupIndex) => ({
    metadata: { name: slugify(group.name || `group-${groupIndex + 1}`) },
    spec: { displayName: group.name || '默认分组', priority: groupIndex },
    status: { permalink: '/links.html' },
    links: (group.links || []).map((link, index) => ({
      metadata: { name: slugify(`${link.name}-${index}`) },
      spec: {
        displayName: link.name || '',
        url: link.url || '',
        logo: link.logo || '',
        description: link.description || '',
        priority: index,
      },
      status: { permalink: link.url || '' },
    })),
  }));
  const allLinks = linkGroups.flatMap((group) => group.links);

  // 作品链接允许只填域名（yuyue.example.com），统一补成绝对地址
  const normalizeExternalUrl = (raw) => {
    const value = String(raw || '').trim();
    if (!value) return '';
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|\/|#)/i.test(value)) return value;
    return /^[\w-]+(?:\.[\w-]+)+/.test(value) ? `https://${value}` : value;
  };

  const worksRaw = readJson(path.join(dataDir, 'works.json'), []);
  const works = (Array.isArray(worksRaw) ? worksRaw : []).map((item, index) => ({
    name: item.name || '',
    url: normalizeExternalUrl(item.url),
    logo: item.logo || '',
    icon: item.icon || '',
    description: item.description || '',
    tags: (Array.isArray(item.tags) ? item.tags : []).filter((tag) => String(tag || '').trim()),
    status: item.status || '',
    date: item.date || '',
    priority: index,
  }));

  const sponsorsRaw = readJson(path.join(dataDir, 'sponsors.json'), []);
  const sponsors = (Array.isArray(sponsorsRaw) ? sponsorsRaw : []).map((item, index) => ({
    name: item.name || '',
    amount: item.amount !== undefined ? String(item.amount) : '',
    date: item.date || '',
    message: item.message || '',
    website: item.website || '',
    priority: index,
  }));

  const loveTodosRaw = readJson(path.join(dataDir, 'love-todos.json'), []);
  const loveTodos = (Array.isArray(loveTodosRaw) ? loveTodosRaw : [])
    .map((item, index) => ({
      id: index + 1,
      text: String((typeof item === 'string' ? item : item?.text) || '').trim(),
    }))
    .filter((item) => item.text);

  const cleanCategories = [...categories.values()].map((category) => ({
    ...category,
    _posts: undefined,
  }));
  const cleanTags = [...tags.values()].map((tag) => ({ ...tag, _posts: undefined }));

  return {
    rootDir,
    contentDir,
    siteInfo,
    themeConfig,
    options,
    pagination,
    posts: orderedPosts,
    pages,
    categories: cleanCategories,
    tags: cleanTags,
    categoryMap: categories,
    tagMap: tags,
    moments,
    photos,
    photoGroups,
    photoGroupsInput: groupsInput,
    linkGroups,
    links: allLinks,
    sponsors,
    works,
    loveTodos,
    stats: {
      post: posts.length,
      category: cleanCategories.length,
      tag: cleanTags.length,
      moment: moments.length,
      photo: photos.length,
      comment: posts.reduce((sum, post) => sum + post.stats.comment, 0),
      visit: posts.reduce((sum, post) => sum + post.stats.visit, 0),
    },
  };
}
