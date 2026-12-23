/**
 * 本地预览：构建 + 静态服务（默认 http://localhost:4321）
 * 支持 --watch：监听 theme/ 与 content/ 变化自动重建。
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './build.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT || 4321);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  let pathname = decodeURIComponent(url.pathname);
  let filePath = path.join(DIST, pathname);

  if (pathname.endsWith('/')) filePath = path.join(filePath, 'index.html');
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    const htmlVariant = `${filePath.replace(/\/$/, '')}/index.html`;
    if (fs.existsSync(htmlVariant)) filePath = htmlVariant;
    else if (fs.existsSync(path.join(DIST, '404.html'))) filePath = path.join(DIST, '404.html');
  }

  if (!fs.existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

await build();
server.listen(PORT, () => {
  console.log(`\n🚀 预览地址：http://localhost:${PORT}\n`);
});

if (process.argv.includes('--watch')) {
  let timer;
  const trigger = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      build().catch((error) => console.error(error.message));
    }, 200);
  };
  for (const dir of ['theme', 'content']) {
    fs.watch(path.resolve(__dirname, '..', dir), { recursive: true }, trigger);
  }
  console.log('👀 监听 theme/ 与 content/ 变化中…\n');
}