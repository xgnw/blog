/**
 * 让 /<slug>.html 这类地址直接 200 返回，避免 Cloudflare Pages 把 .html 308 掉。
 *
 * 背景：Pages 默认会把 /foo.html 以 308 重定向到 /foo（"美化 URL"），
 * 而本站的文章地址就是 /<slug>.html。这里对以 .html 结尾的请求做一次兜底：
 * 先按原样取静态资源，如果被 Pages 重定向，就取重定向目标的内容，
 * 再以 200 原样返回，浏览器地址栏因此保持 xxx.html。
 *
 * 其它请求一律 next()，不改变原有静态资源与 API 的行为。
 */

export async function onRequest(context) {
  const { request, next, env } = context;
  const url = new URL(request.url);

  if (!/\.html$/i.test(url.pathname)) return next();

  const asset = await env.ASSETS.fetch(request);
  if (asset.status < 300 || asset.status >= 400) return asset;

  const location = asset.headers.get('Location');
  if (!location) return asset;

  const target = new URL(location, url.origin).toString();
  const followed = await env.ASSETS.fetch(new Request(target, request));

  const headers = new Headers(followed.headers);
  headers.delete('Location');
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('X-Html-Passthrough', '1');
  return new Response(followed.body, { status: 200, headers });
}
