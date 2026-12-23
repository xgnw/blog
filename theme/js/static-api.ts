/**
 * 静态站点接口兼容层。
 *
 * 原主题依赖 Halo 的公开内容接口（/apis/...）。静态部署没有后端，
 * 这里把 fetch 拦截到构建产物 /data/*.json，让贡献图、标签云、
 * 侧边栏分类、分类/标签列表、站内搜索这些前端功能照常工作。
 * 评论、点赞、登录、通知等需要写接口的功能会被安全降级。
 */

type PagedResult = {
  page: number;
  size: number;
  total: number;
  totalPages: number;
  first: boolean;
  last: boolean;
  hasNext: boolean;
  hasPrevious: boolean;
  items: unknown[];
};

const CONTENT_URL = "/data/content.json";
const SEARCH_URL = "/data/search-index.json";

const json = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });

const originalFetch: typeof window.fetch = window.fetch.bind(window);

/* ------------------------------ 数据加载 ------------------------------ */

let contentPromise: Promise<any> | undefined;
let searchPromise: Promise<any[]> | undefined;

const loadContent = (): Promise<any> => {
  if (!contentPromise) {
    contentPromise = originalFetch(CONTENT_URL)
      .then((response) => (response.ok ? response.json() : { items: [] }))
      .catch(() => ({}));
  }
  return contentPromise;
};

const loadSearchIndex = (): Promise<any[]> => {
  if (!searchPromise) {
    searchPromise = originalFetch(SEARCH_URL)
      .then((response) => (response.ok ? response.json() : []))
      .catch(() => []);
  }
  return searchPromise;
};

/* ------------------------------ 分页 ------------------------------ */

const paginate = (items: unknown[], url: URL): PagedResult => {
  const size = Math.max(1, Number.parseInt(url.searchParams.get("size") || "10", 10) || 10);
  const page = Math.max(1, Number.parseInt(url.searchParams.get("page") || "1", 10) || 1);
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(page, totalPages);
  return {
    page: current,
    size,
    total,
    totalPages,
    first: current === 1,
    last: current === totalPages,
    hasNext: current < totalPages,
    hasPrevious: current > 1,
    items: items.slice((current - 1) * size, current * size),
  };
};

const sortItems = (items: any[], url: URL, fallbackField: string) => {
  const sort = url.searchParams.get("sort");
  if (!sort) {
    return [...items].sort(
      (left, right) =>
        new Date(right?.metadata?.creationTimestamp || 0).getTime() -
        new Date(left?.metadata?.creationTimestamp || 0).getTime(),
    );
  }
  const [field, direction = "desc"] = sort.split(",");
  const read = (item: any) =>
    field.split(".").reduce((value: any, key: string) => (value == null ? value : value[key]), item) ??
    item?.[fallbackField];
  return [...items].sort((left, right) => {
    const a = read(left);
    const b = read(right);
    const compared = typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), "zh-CN");
    return direction.trim() === "asc" ? compared : -compared;
  });
};

/* ------------------------------ 搜索 ------------------------------ */

type SearchBody = { keyword?: string; limit?: number };

const search = async (body: SearchBody): Promise<Response> => {
  const keyword = (body.keyword || "").trim();
  if (!keyword) {
    return json({ hits: [], total: 0, limit: 0, page: 1 });
  }
  const docs = await loadSearchIndex();
  const terms = keyword.toLowerCase().split(/\s+/).filter(Boolean);

  const scored = docs
    .map((doc) => {
      const title = String(doc.title || "").toLowerCase();
      const description = String(doc.description || "").toLowerCase();
      const content = String(doc.content || "").toLowerCase();
      let score = 0;
      for (const term of terms) {
        if (title.includes(term)) score += 6;
        if (description.includes(term)) score += 3;
        if (content.includes(term)) score += 1;
      }
      return { doc, score };
    })
    .filter((item) => item.score > 0)
    .sort((left, right) => right.score - left.score);

  const limit = Math.max(1, Math.min(50, body.limit || 10));
  return json({
    hits: scored.slice(0, limit).map(({ doc }) => ({
      title: doc.title,
      description: doc.description,
      permalink: doc.permalink,
      content: String(doc.content || "").slice(0, 160),
    })),
    total: scored.length,
    limit,
    page: 1,
  });
};

/* ------------------------------ 路由 ------------------------------ */

const handleApi = async (url: URL, init?: RequestInit): Promise<Response> => {
  const pathname = url.pathname;
  const data = await loadContent();

  if (pathname.endsWith("/indices/-/search")) {
    let body: SearchBody = {};
    try {
      body = init?.body ? JSON.parse(String(init.body)) : {};
    } catch {
      body = {};
    }
    return search(body);
  }

  if (pathname.endsWith("/v1alpha1/posts")) {
    const posts = Array.isArray(data.posts) ? data.posts : [];
    return json(paginate(sortItems(posts, url, "publishTime"), url));
  }

  if (pathname.endsWith("/v1alpha1/singlepages")) {
    const pages = Array.isArray(data.singlePages) ? data.singlePages : [];
    return json(paginate(pages, url));
  }

  if (pathname.endsWith("/v1alpha1/tags")) {
    const tags = Array.isArray(data.tags) ? data.tags : [];
    return json(paginate(sortItems(tags, url, "postCount"), url));
  }

  if (pathname.endsWith("/v1alpha1/categories")) {
    const categories = Array.isArray(data.categories) ? data.categories : [];
    return json(paginate(sortItems(categories, url, "postCount"), url));
  }

  if (pathname.endsWith("/v1alpha1/moments")) {
    const moments = Array.isArray(data.moments) ? data.moments : [];
    return json(paginate(sortItems(moments, url, "releaseTime"), url));
  }

  if (pathname.endsWith("/v1alpha1/photos")) {
    const photos = Array.isArray(data.photos) ? data.photos : [];
    return json(paginate(photos, url));
  }

  // 需要后端的能力（登录态、评论、点赞、通知）：直接返回 404，前端会自行隐藏
  return json({ error: "static-site", message: "该接口在静态站点中不可用" }, 404);
};

const patchedFetch: typeof window.fetch = (input, init) => {
  const rawUrl =
    typeof input === "string" ? input : input instanceof URL ? input.toString() : (input as Request).url;
  if (rawUrl.includes("/apis/")) {
    try {
      const url = new URL(rawUrl, window.location.origin);
      return handleApi(url, init);
    } catch {
      // 落到原始请求
    }
  }
  return originalFetch(input as any, init);
};

window.fetch = patchedFetch;

/* ------------------------------ Giscus 评论 ------------------------------ */

const mountGiscus = () => {
  const container = document.querySelector<HTMLElement>("[data-giscus]");
  if (!container || container.dataset.mounted) return;
  container.dataset.mounted = "true";

  const script = document.createElement("script");
  script.src = "https://giscus.app/client.js";
  script.async = true;
  script.crossOrigin = "anonymous";
  script.setAttribute("data-repo", container.dataset.repo || "");
  script.setAttribute("data-repo-id", container.dataset.repoId || "");
  script.setAttribute("data-category", container.dataset.category || "General");
  script.setAttribute("data-category-id", container.dataset.categoryId || "");
  script.setAttribute("data-mapping", container.dataset.mapping || "pathname");
  script.setAttribute("data-strict", "0");
  script.setAttribute("data-reactions-enabled", "1");
  script.setAttribute("data-emit-metadata", "0");
  script.setAttribute("data-input-position", "top");
  script.setAttribute("data-theme", "light");
  script.setAttribute("data-lang", container.dataset.lang || "zh-CN");
  container.append(script);
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", mountGiscus);
} else {
  mountGiscus();
}

export {};