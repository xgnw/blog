/**
 * 访问统计接口（Cloudflare Pages Functions，与站点同域，路径 /api/visit）
 *
 *   POST /api/visit { path }       记录一次访问，返回该页与全站计数
 *   GET  /api/visit?paths=/a,/b    只读查询，返回指定路径与全站计数
 *
 * 去重：同一 IP 对同一页面每天只计一次（visit_log 表主键去重），
 * 避免刷新页面把数字刷上天。IP 只存加盐哈希，不落明文。
 *
 * 需要的数据表（首次部署前执行一次）：
 *   CREATE TABLE IF NOT EXISTS visits (
 *     path TEXT PRIMARY KEY,
 *     count INTEGER NOT NULL DEFAULT 0,
 *     updated_at INTEGER NOT NULL DEFAULT 0
 *   );
 *   CREATE TABLE IF NOT EXISTS visit_log (
 *     day TEXT NOT NULL,
 *     path TEXT NOT NULL,
 *     ip_hash TEXT NOT NULL,
 *     PRIMARY KEY (day, path, ip_hash)
 *   );
 */

const PATH_RE = /^\/[\w\-./]*$/;
const MAX_QUERY_PATHS = 200;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

async function hashIp(request, env) {
  const ip = request.headers.get('cf-connecting-ip') || '0.0.0.0';
  const data = new TextEncoder().encode(`${env.IP_SALT || 'halo-comments'}${ip}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function normalizePath(raw) {
  let p = String(raw || '/').trim();
  if (!p.startsWith('/')) p = `/${p}`;
  p = p.replace(/\/{2,}/g, '/');
  if (p.length > 1) p = p.replace(/\/$/, '');
  return p;
}

// 以北京时间（UTC+8）切天
function todayKey() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

const queryPathsFrom = (url) =>
  (url.searchParams.get('paths') || '')
    .split(',')
    .map((item) => normalizePath(item))
    .filter((item) => PATH_RE.test(item));

async function readCounts(env, paths) {
  const totalRow = await env.Gblog.prepare('SELECT COALESCE(SUM(count), 0) AS total FROM visits').first();
  const result = { total: Number(totalRow?.total || 0), paths: {} };

  if (Array.isArray(paths) && paths.length) {
    const list = [...new Set(paths)].slice(0, MAX_QUERY_PATHS);
    const placeholders = list.map(() => '?').join(',');
    const { results } = await env.Gblog.prepare(
      `SELECT path, count FROM visits WHERE path IN (${placeholders})`,
    )
      .bind(...list)
      .all();
    for (const row of results || []) result.paths[row.path] = Number(row.count || 0);
  }

  return result;
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { allow: 'GET,POST,OPTIONS' } });
  }

  try {
    if (request.method === 'GET') {
      return json(await readCounts(env, queryPathsFrom(url)));
    }

    if (request.method === 'POST') {
      const body = await request.json().catch(() => null);
      if (!body) return json({ error: '请求体不是 JSON' }, 400);

      const path = normalizePath(body.path);
      if (!PATH_RE.test(path)) return json({ error: 'path 不合法' }, 400);

      const day = todayKey();
      const ipHash = await hashIp(request, env);
      const now = Date.now();

      const log = await env.Gblog.prepare(
        'INSERT OR IGNORE INTO visit_log (day, path, ip_hash) VALUES (?, ?, ?)',
      )
        .bind(day, path, ipHash)
        .run();

      const counted = Number(log?.meta?.changes || 0) > 0;
      if (counted) {
        await env.Gblog.prepare(
          `INSERT INTO visits (path, count, updated_at) VALUES (?, 1, ?)
           ON CONFLICT(path) DO UPDATE SET count = count + 1, updated_at = excluded.updated_at`,
        )
          .bind(path, now)
          .run();
      }

      const counts = await readCounts(env, [path, ...queryPathsFrom(url)]);
      return json({ ...counts, path, counted });
    }

    return json({ error: 'method not allowed' }, 405);
  } catch (error) {
    return json({ error: '统计服务暂时不可用', detail: String(error).slice(0, 200) }, 500);
  }
}