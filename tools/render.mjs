/**
 * Halo 主题模板 → 静态 HTML 渲染器。
 * 负责 1) 展开 <include>/<slot>/{{参数}}；2) 处理 th:* 等 Thymeleaf 指令。
 */
import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';
import { evaluateExpression, Scope, truthy, toText } from './expr.mjs';

/* ---------------------------- 工具函数 ---------------------------- */

/** 从 str[start]（应为 '{'）开始找到配对的 '}'，返回 [内容, 结束下标] */
function readBraced(str, start) {
  let depth = 0;
  let i = start;
  let quote = null;
  while (i < str.length) {
    const ch = str[i];
    if (quote) {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i += 1;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      i += 1;
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return [str.slice(start + 1, i), i + 1];
    }
    i += 1;
  }
  return [str.slice(start + 1), str.length];
}

/** 把字符串里所有 ${...} 替换为求值结果 */
function substituteExpressions(str, scope) {
  let out = '';
  let i = 0;
  while (i < str.length) {
    const idx = str.indexOf('${', i);
    if (idx === -1) {
      out += str.slice(i);
      break;
    }
    out += str.slice(i, idx);
    const [inner, end] = readBraced(str, idx + 1);
    try {
      out += toText(evaluateExpression(inner, scope));
    } catch (error) {
      reportExpressionError(inner, error);
      out += '';
    }
    i = end;
  }
  return out;
}

const warnings = new Set();

export function reportExpressionError(expr, error) {
  const key = `${expr} :: ${error.message}`;
  if (warnings.has(key)) return;
  warnings.add(key);
  process.stderr.write(`[表达式警告] ${expr} → ${error.message}\n`);
}

export function resetWarnings() {
  warnings.clear();
}

const ABSOLUTE_RE = /^(?:https?:|mailto:|tel:|#|\/\/|data:)/i;

export function resolveLink(raw) {
  let value = String(raw ?? '').trim();
  if (!value) return '';
  if (ABSOLUTE_RE.test(value)) return value;

  const hashIndex = value.indexOf('#');
  const hash = hashIndex === -1 ? '' : value.slice(hashIndex);
  let rest = hashIndex === -1 ? value : value.slice(0, hashIndex);

  const queryIndex = rest.indexOf('?');
  const query = queryIndex === -1 ? '' : rest.slice(queryIndex);
  const pathname = queryIndex === -1 ? rest : rest.slice(0, queryIndex);

  if (!pathname.startsWith('/')) return value;

  const lastSegment = pathname.split('/').filter(Boolean).pop() || '';
  const looksLikeFile = /\.[a-z0-9]+$/i.test(lastSegment);
  let normalized = pathname;
  if (!looksLikeFile && !normalized.endsWith('/')) normalized += '/';
  return normalized + query + hash;
}

/** 计算一个 th:* 属性值 */
export function evalAttributeValue(raw, scope) {
  if (raw === undefined) return undefined;
  const value = raw.trim();

  if (value.startsWith('|') && value.endsWith('|') && value.length >= 2) {
    return substituteExpressions(value.slice(1, -1), scope);
  }

  if (value.startsWith('@{') && value.endsWith('}')) {
    const inner = value.slice(2, -1).trim();
    if (inner.startsWith('|') && inner.endsWith('|')) {
      return resolveLink(substituteExpressions(inner.slice(1, -1), scope));
    }
    // @{/photos?group=${x}} / @{/moments(tag=${tag})}
    const paramMatch = /^(.*?)\(([^()]*)\)$/.exec(inner);
    if (paramMatch) {
      const base = substituteExpressions(paramMatch[1], scope);
      const pairs = splitTopLevel(substituteExpressions(paramMatch[2], scope), ',')
        .map((pair) => {
          const [key, ...rest] = pair.split('=');
          return `${key.trim()}=${rest.join('=').trim()}`;
        })
        .filter((pair) => pair && !pair.endsWith('='));
      return resolveLink(pairs.length ? `${base}?${pairs.join('&')}` : base);
    }
    if (inner.includes('${')) {
      let evaluated;
      try {
        evaluated = toText(evaluateExpression(inner.replace(/\$\{([\s\S]*?)\}/g, '($1)'), scope));
      } catch (error) {
        reportExpressionError(inner, error);
        evaluated = substituteExpressions(inner, scope);
      }
      return resolveLink(evaluated);
    }
    return resolveLink(inner);
  }

  if (value.startsWith('${') && value.endsWith('}')) {
    const [inner, end] = readBraced(value, 1);
    if (end === value.length) {
      try {
        return evaluateExpression(inner, scope);
      } catch (error) {
        reportExpressionError(inner, error);
        return '';
      }
    }
  }

  if (value.includes('${')) return substituteExpressions(value, scope);
  return value;
}

/** 按顶层分隔符切分（忽略括号/引号内） */
function splitTopLevel(str, separator) {
  const parts = [];
  let depth = 0;
  let quote = null;
  let current = '';
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (quote) {
      current += ch;
      if (ch === '\\') {
        current += str[i + 1] ?? '';
        i += 1;
      } else if (ch === quote) quote = null;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === '{' || ch === '(' || ch === '[') depth += 1;
    if (ch === '}' || ch === ')' || ch === ']') depth -= 1;
    if (ch === separator && depth === 0) {
      parts.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim()) parts.push(current);
  return parts.map((part) => part.trim()).filter((part) => part.length);
}

/* ------------------------- include / slot 展开 ------------------------- */

function parseAttrs(raw) {
  const attrs = {};
  const re = /([A-Za-z_:][-A-Za-z0-9_:.]*)\s*=\s*"([^"]*)"/g;
  let match;
  while ((match = re.exec(raw))) attrs[match[1]] = match[2];
  return attrs;
}

function findTagEnd(html, from) {
  let i = from;
  let quote = null;
  while (i < html.length) {
    const ch = html[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '>') {
      return i;
    }
    i += 1;
  }
  return -1;
}

/** 从 html[from] 处的 <include 开始，找到配对的 </include> */
function findIncludeBlock(html, from) {
  const tagEnd = findTagEnd(html, from);
  if (tagEnd === -1) return null;
  let depth = 1;
  let pos = tagEnd + 1;
  while (pos < html.length) {
    const openIdx = html.indexOf('<include', pos);
    const closeIdx = html.indexOf('</include>', pos);
    if (closeIdx === -1) return null;
    if (openIdx !== -1 && openIdx < closeIdx) {
      depth += 1;
      pos = openIdx + 8;
      continue;
    }
    depth -= 1;
    if (depth === 0) {
      return { tagEnd, bodyEnd: closeIdx, blockEnd: closeIdx + '</include>'.length };
    }
    pos = closeIdx + '</include>'.length;
  }
  return null;
}

const SLOT_NAMED_RE = /<slot\s+name="([^"]+)"\s*>([\s\S]*?)<\/slot>/g;
const SLOT_DEFAULT_RE = /<slot\s*\/>|<slot\s*><\/slot>/g;
const TEMPLATE_RE = /<template\s+name="([^"]+)"\s*>([\s\S]*?)<\/template>/g;

/** 展开模板文件中的 include，并填充 slot / {{参数}} */
export function expandTemplate(filePath, params = {}, cache = new Map()) {
  const html = fs.readFileSync(filePath, 'utf8');
  return expandIncludesInString(html, path.dirname(filePath), params, cache);
}

/** Halo 主题的 include 路径会在「当前目录 → 主题根 → partials」中查找 */
function locateInclude(src, baseDir) {
  const candidates = [
    path.resolve(baseDir, src),
    path.resolve(baseDir, path.basename(src)),
    path.resolve(baseDir, 'partials', path.basename(src)),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return candidates[0];
}

function expandIncludesInString(html, baseDir, params, cache) {
  let out = '';
  let cursor = 0;

  for (;;) {
    const start = html.indexOf('<include', cursor);
    if (start === -1) {
      out += html.slice(cursor);
      break;
    }
    const block = findIncludeBlock(html, start);
    if (!block) {
      out += html.slice(cursor);
      break;
    }

    out += html.slice(cursor, start);

    const tagText = html.slice(start, block.tagEnd + 1);
    const attrs = parseAttrs(tagText);
    const body = html.slice(block.tagEnd + 1, block.bodyEnd);

    // include 内部可能还有 include（如页面里嵌 partial）
    const expandedBody = expandIncludesInString(body, baseDir, {}, cache);

    // 拆出 <template name="x"> 与默认内容
    const templates = {};
    let rest = expandedBody;
    for (const match of expandedBody.matchAll(TEMPLATE_RE)) {
      templates[match[1]] = match[2];
    }
    rest = expandedBody.replace(TEMPLATE_RE, '');

    const targetPath = locateInclude(attrs.src || '', baseDir);
    let target = cache.get(targetPath);
    if (target === undefined) {
      if (!fs.existsSync(targetPath)) {
        process.stderr.write(`[模板警告] ${filePathSafe(targetPath)} 不存在\n`);
        target = '';
      } else {
        target = fs.readFileSync(targetPath, 'utf8');
      }
      cache.set(targetPath, target);
    }

    // 目标文件里的 include 也可能存在（如 partials 里再 include）
    let merged = expandIncludesInString(target, path.dirname(targetPath), {}, cache);

    // 填充具名 slot：有对应 template 用 template，否则保留默认内容
    merged = merged.replace(SLOT_NAMED_RE, (all, name, fallback) =>
      Object.prototype.hasOwnProperty.call(templates, name) ? templates[name] : fallback,
    );
    merged = merged.replace(SLOT_DEFAULT_RE, rest);

    // 替换 {{参数}}：include 标签上的属性就是参数值
    const slotParams = { ...params };
    for (const [key, value] of Object.entries(attrs)) {
      if (key !== 'src') slotParams[key] = value;
    }
    merged = merged.replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (_all, key) =>
      Object.prototype.hasOwnProperty.call(slotParams, key) ? String(slotParams[key] ?? '') : '',
    );

    out += merged;
    cursor = block.blockEnd;
  }

  return out;
}

function filePathSafe(p) {
  return p;
}

/* --------------------------- Thymeleaf 渲染 --------------------------- */

const EACH_RE = /^\s*([A-Za-z_$][\w$]*)\s*(?:,\s*([A-Za-z_$][\w$]*)\s*)?:\s*([\s\S]+)$/;

function parseEach(raw) {
  const match = EACH_RE.exec(raw);
  if (!match) throw new Error(`th:each 无法解析: ${raw}`);
  return { varName: match[1], statName: match[2] || null, expression: match[3] };
}

export class Renderer {
  constructor({ comments = { enabled: false }, footer = '', resolveAsset } = {}) {
    this.comments = comments;
    this.footer = footer;
    this.resolveAsset = resolveAsset || ((src) => src);
  }

  render(html, scope) {
    const $ = cheerio.load(html, { decodeEntities: false }, true);
    this.$ = $;
    this.scope = scope;
    const root = $.root();
    this.processChildren(root[0] ?? root, scope, $);
    let output = $.html();
    if (!/^<!doctype/i.test(output.trim())) {
      output = `<!doctype html>\n${output}`;
    }
    return output;
  }

  processChildren(parentNode, scope, $) {
    const children = [...(parentNode.childNodes || [])];
    for (const child of children) {
      if (!child.parentNode && !$(child).parent().length) continue;
      this.processNode(child, scope, $);
    }
  }

  processNode(node, scope, $) {
    if (node.type === 'text' || node.type === 'comment' || node.type === 'directive') return;
    if (node.type !== 'tag' && node.type !== 'script' && node.type !== 'style') {
      // 文档/块级容器
      this.processChildren(node, scope, $);
      return;
    }
    this.processElement(node, scope, $);
  }

  processElement(el, scope, $) {
    const attribs = el.attribs || {};

    if (attribs['th:each']) {
      this.expandEach(el, scope, $);
      return;
    }

    if (attribs['th:if'] !== undefined) {
      const value = evalAttributeValue(attribs['th:if'], scope);
      delete el.attribs['th:if'];
      if (!truthy(value)) {
        $(el).remove();
        return;
      }
    }
    if (attribs['th:unless'] !== undefined) {
      const value = evalAttributeValue(attribs['th:unless'], scope);
      delete el.attribs['th:unless'];
      if (truthy(value)) {
        $(el).remove();
        return;
      }
    }

    if (attribs['th:replace'] !== undefined) {
      // 插件片段（plugin:xxx）在静态构建中不可用
      $(el).remove();
      return;
    }

    let localScope = scope;
    if (attribs['th:with']) {
      // th:with 里的变量对后面声明的变量可见，逐条累积
      let withScope = scope;
      for (const pair of splitTopLevel(attribs['th:with'], ',')) {
        const idx = pair.indexOf('=');
        if (idx === -1) continue;
        const name = pair.slice(0, idx).trim();
        const value = evalAttributeValue(pair.slice(idx + 1).trim(), withScope);
        withScope = withScope.child({ [name]: value });
      }
      localScope = withScope;
      delete el.attribs['th:with'];
    }

    // th:text / th:utext
    if (attribs['th:text'] !== undefined) {
      const value = evalAttributeValue(attribs['th:text'], localScope);
      $(el).text(toText(value));
      delete el.attribs['th:text'];
    }
    if (attribs['th:utext'] !== undefined) {
      const value = evalAttributeValue(attribs['th:utext'], localScope);
      $(el).html(toText(value));
      delete el.attribs['th:utext'];
    }

    // th:style / th:classappend 等
    let extraStyle = '';
    if (attribs['th:style'] !== undefined) {
      extraStyle = toText(evalAttributeValue(attribs['th:style'], localScope));
      delete el.attribs['th:style'];
      el.attribs.style = extraStyle;
    }
    if (attribs['th:styleappend'] !== undefined) {
      const append = toText(evalAttributeValue(attribs['th:styleappend'], localScope));
      delete el.attribs['th:styleappend'];
      if (append) {
        el.attribs.style = `${el.attribs.style ? `${el.attribs.style.trim().replace(/;$/, '')};` : ''} ${append}`.trim();
      }
    }
    if (attribs['th:classappend'] !== undefined) {
      const append = toText(evalAttributeValue(attribs['th:classappend'], localScope));
      delete el.attribs['th:classappend'];
      const current = el.attribs.class || '';
      el.attribs.class = append ? `${current} ${append}`.trim() : current;
    }
    if (attribs['th:attr'] !== undefined) {
      const raw = attribs['th:attr'];
      delete el.attribs['th:attr'];
      for (const pair of splitTopLevel(raw, ',')) {
        const idx = pair.indexOf('=');
        if (idx === -1) continue;
        const name = pair.slice(0, idx).trim();
        const value = evalAttributeValue(pair.slice(idx + 1).trim(), localScope);
        if (value === undefined || value === null || value === '') {
          delete el.attribs[name];
        } else {
          el.attribs[name] = toText(value);
        }
      }
    }

    // 其余 th:xxx 直接映射到同名属性
    for (const key of Object.keys(el.attribs)) {
      if (!key.startsWith('th:')) continue;
      const name = key.slice(3);
      const value = evalAttributeValue(el.attribs[key], localScope);
      delete el.attribs[key];
      if (name === 'inline') continue;
      if (value === undefined || value === null) {
        delete el.attribs[name];
      } else if (name === 'src' || name === 'href') {
        el.attribs[name] = String(value);
      } else {
        el.attribs[name] = toText(value);
      }
    }

    // 脚本入口：./js/xxx.ts → 构建产物
    if (el.tagName === 'script' && el.attribs && el.attribs.src) {
      el.attribs.src = this.resolveAsset(el.attribs.src);
    }
    if (el.tagName === 'link' && el.attribs && el.attribs.href) {
      el.attribs.href = this.resolveAsset(el.attribs.href);
    }

    // Halo 专用标签
    if (el.tagName === 'halo:comment') {
      this.renderComment(el, localScope, $);
      return;
    }
    if (el.tagName === 'halo:footer') {
      if (this.footer) $(el).replaceWith(this.footer);
      else $(el).remove();
      return;
    }

    this.processChildren(el, localScope, $);

    if (el.tagName === 'th:block') {
      // th:block 只是逻辑标签，渲染后去掉自身
      $(el).replaceWith($(el).html() || '');
    }
  }

  expandEach(el, scope, $) {
    const raw = el.attribs['th:each'];
    delete el.attribs['th:each'];

    let spec;
    try {
      spec = parseEach(raw);
    } catch (error) {
      reportExpressionError(raw, error);
      $(el).remove();
      return;
    }

    let list;
    try {
      list = evalAttributeValue(spec.expression, scope);
    } catch (error) {
      reportExpressionError(spec.expression, error);
      list = [];
    }

    const items = Array.isArray(list) ? list : list instanceof Set ? [...list] : [];
    if (!items.length) {
      $(el).remove();
      return;
    }

    const parts = [];
    items.forEach((item, index) => {
      const clone = $(el).clone();
      const target = clone[0];
      const holder = $('<div></div>');
      holder.append(clone);

      const values = { [spec.varName]: item };
      if (spec.statName) {
        values[spec.statName] = {
          index,
          count: index + 1,
          size: items.length,
          first: index === 0,
          last: index === items.length - 1,
          odd: (index + 1) % 2 === 1,
          even: (index + 1) % 2 === 0,
          current: item,
        };
      }
      const childScope = scope.child(values);
      this.processElement(target, childScope, $);
      if (target.parentNode || holder.children().length) {
        parts.push(holder.html() || '');
      }
    });

    $(el).replaceWith(parts.join(''));
  }

  renderComment(el, scope, $) {
    const options = this.comments || {};
    if (!options.enabled) {
      $(el).remove();
      return;
    }
    if (options.provider === 'giscus') {
      const container = `<div class="static-comments" data-giscus data-repo="${options.repo || ''}" data-repo-id="${options.repoId || ''}" data-category="${options.category || 'General'}" data-category-id="${options.categoryId || ''}" data-mapping="${options.mapping || 'pathname'}" data-lang="${options.lang || 'zh-CN'}"></div>`;
      $(el).replaceWith(container);
      return;
    }
    if (options.provider === 'builtin') {
      // 自带评论：前端 theme/js/comments.ts 渲染，接口是同域 /api/comments（Pages Functions + D1）
      const endpoint = options.endpoint || '/api/comments';
      $(el).replaceWith(`<div class="static-comments" data-comments data-endpoint="${endpoint}"></div>`);
      return;
    }
    $(el).remove();
  }
}