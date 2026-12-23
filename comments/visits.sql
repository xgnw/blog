-- 访问统计表（functions/api/visit.js 用）
-- 执行：npx wrangler d1 execute halo-comments --remote --file comments/visits.sql

-- 每个路径的累计访问数
CREATE TABLE IF NOT EXISTS visits (
  path TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);

-- 去重日志：同一 IP 对同一页面每天只计一次（按北京时间切天）
CREATE TABLE IF NOT EXISTS visit_log (
  day TEXT NOT NULL,
  path TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  PRIMARY KEY (day, path, ip_hash)
);
