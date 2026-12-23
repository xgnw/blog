/**
 * 评论接口（Cloudflare Pages Functions，与站点同域，路径 /api/comments）
 *
 *   GET  /api/comments?path=/posts/hello/&limit=50
 *   POST /api/comments { path, name, content, trap }
 *
 * 为什么不放在 workers.dev：那张域名在国内多数网络下无法访问，
 * 同域挂在 Pages 上就跟着站点一起可达。
 */

const MAX_NAME = 24;
const MAX_CONTENT = 1000;
const RATE_WINDOW_MS = 30 * 1000;
const PATH_RE = /^\/[\w\-./]*$/;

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

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { allow: 'GET,POST,OPTIONS' } });
  }

  try {
    if (request.method === 'GET') {
      // 只读计数：?counts=1[&paths=/a,/b] → 全站评论总数 + 指定路径的评论数
      if (url.searchParams.get('counts') === '1') {
        const rawPaths = url.searchParams.get('paths') || '';
        const paths = [
          ...new Set(
            rawPaths
              .split(',')
              .map((item) => normalizePath(item))
              .filter((item) => PATH_RE.test(item)),
          ),
        ].slice(0, 200);

        const totalRow = await env.Gblog.prepare(
          'SELECT COUNT(*) AS n FROM comments WHERE hidden = 0',
        ).first();
        const counts = {};

        if (paths.length) {
          const placeholders = paths.map(() => '?').join(',');
          const { results } = await env.Gblog.prepare(
            `SELECT path, COUNT(*) AS n FROM comments WHERE hidden = 0 AND path IN (${placeholders}) GROUP BY path`,
          )
            .bind(...paths)
            .all();
          for (const row of results || []) counts[row.path] = Number(row.n || 0);
        }

        return json({ total: Number(totalRow?.n || 0), paths: counts });
      }

      const path = normalizePath(url.searchParams.get('path'));
      if (!PATH_RE.test(path)) return json({ error: 'path 不合法' }, 400);
      const limit = Math.min(Number(url.searchParams.get('limit')) || 50, 100);

      const { results } = await env.Gblog.prepare(
        'SELECT id, name, content, created_at FROM comments WHERE path = ? AND hidden = 0 ORDER BY created_at ASC LIMIT ?',
      )
        .bind(path, limit)
        .all();

      return json({
        total: results.length,
        items: results.map((row) => ({
          id: row.id,
          name: row.name,
          content: row.content,
          createdAt: row.created_at,
        })),
      });
    }

    if (request.method === 'POST') {
      const body = await request.json().catch(() => null);
      if (!body) return json({ error: '请求体不是 JSON' }, 400);

      // 蜜罐：真人看不到这个字段
      if (body.trap) return json({ ok: true });

      const path = normalizePath(body.path);
      const name = String(body.name || '').trim();
      const content = String(body.content || '').trim();

      if (!PATH_RE.test(path)) return json({ error: 'path 不合法' }, 400);
      if (!name || name.length > MAX_NAME) return json({ error: `昵称需在 1-${MAX_NAME} 字之间` }, 400);
      if (!content || content.length > MAX_CONTENT)
        return json({ error: `内容需在 1-${MAX_CONTENT} 字之间` }, 400);

      const ipHash = await hashIp(request, env);
      const now = Date.now();

      const recent = await env.Gblog.prepare(
        'SELECT COUNT(*) AS n FROM comments WHERE ip_hash = ? AND created_at > ?',
      )
        .bind(ipHash, now - RATE_WINDOW_MS)
        .first();
      if ((recent?.n || 0) >= 1) return json({ error: '发言太快了，30 秒后再试' }, 429);

      const info = await env.Gblog.prepare(
        'INSERT INTO comments (path, name, content, created_at, ip_hash, hidden) VALUES (?, ?, ?, ?, ?, 0)',
      )
        .bind(path, name, content, now, ipHash)
        .run();

      return json({ ok: true, item: { id: info.meta.last_row_id, name, content, createdAt: now } }, 201);
    }

    return json({ error: 'method not allowed' }, 405);
  } catch (error) {
    return json({ error: '服务器开小差了', detail: String(error).slice(0, 200) }, 500);
  }
}