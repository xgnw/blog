/**
 * 一个精简的 Thymeleaf 标准表达式求值器。
 * 覆盖本主题用到的语法：#strings / #lists / #temporals 工具对象、属性访问（含 ?.）、
 * 方法调用、三元运算、?: 安全导航、and/or/not、比较、字符串拼接、集合选择（.?[] / .^[] / .![]）。
 */

class EvalError extends Error {}

const isNullish = (v) => v === null || v === undefined;

const truthy = (v) => {
  if (isNullish(v)) return false;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (typeof v === 'string') return v.length > 0;
  if (Array.isArray(v)) return v.length > 0;
  return true;
};

const toText = (v) => {
  if (isNullish(v)) return '';
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (v instanceof Date) return v.toISOString();
  if (Array.isArray(v)) return v.map(toText).join(',');
  return String(v);
};

const toNumber = (v) => {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const n = Number(v);
  return Number.isNaN(n) ? 0 : n;
};

/* ------------------------------ 词法分析 ------------------------------ */

const PUNCT = [
  '.?[', '.^[', '.![', '?:', '?.', '==', '!=', '<=', '>=', '&&', '||',
  '+', '-', '*', '/', '%', '!', '<', '>', '(', ')', '[', ']', ',', ':', '?', '.', '=',
];

function tokenize(src) {
  const tokens = [];
  let i = 0;

  while (i < src.length) {
    const ch = src[i];

    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if (ch === "'" || ch === '"') {
      const quote = ch;
      let value = '';
      i += 1;
      while (i < src.length) {
        const c = src[i];
        if (c === '\\') {
          const next = src[i + 1];
          if (next === 'n') value += '\n';
          else if (next === 't') value += '\t';
          else if (next === 'r') value += '\r';
          else value += next;
          i += 2;
          continue;
        }
        if (c === quote) {
          i += 1;
          break;
        }
        value += c;
        i += 1;
      }
      tokens.push({ type: 'string', value });
      continue;
    }

    if (/[0-9]/.test(ch)) {
      let raw = '';
      while (i < src.length && /[0-9.]/.test(src[i])) {
        raw += src[i];
        i += 1;
      }
      tokens.push({ type: 'number', value: Number(raw) });
      continue;
    }

    if (/[A-Za-z_$#]/.test(ch)) {
      let raw = '';
      while (i < src.length && /[A-Za-z0-9_$#]/.test(src[i])) {
        raw += src[i];
        i += 1;
      }
      tokens.push({ type: 'ident', value: raw });
      continue;
    }

    let matched = null;
    for (const p of PUNCT) {
      if (src.startsWith(p, i)) {
        matched = p;
        break;
      }
    }
    if (!matched) {
      throw new EvalError(`无法识别的字符: ${ch} @ ${i} in ${src}`);
    }
    tokens.push({ type: 'punct', value: matched });
    i += matched.length;
  }

  tokens.push({ type: 'eof', value: null });
  return tokens;
}

/* ------------------------------ 语法分析 ------------------------------ */

const KEYWORDS = new Set(['and', 'or', 'not', 'true', 'false', 'null', 'eq', 'ne', 'lt', 'gt', 'le', 'ge', 'div', 'mod']);

class Parser {
  constructor(tokens, scope) {
    this.tokens = tokens;
    this.pos = 0;
    this.scope = scope;
  }

  peek(offset = 0) {
    return this.tokens[this.pos + offset];
  }

  next() {
    return this.tokens[this.pos++];
  }

  isPunct(value, offset = 0) {
    const t = this.peek(offset);
    return t.type === 'punct' && t.value === value;
  }

  isKeyword(value, offset = 0) {
    const t = this.peek(offset);
    return t.type === 'ident' && t.value === value;
  }

  expectPunct(value) {
    const t = this.next();
    if (t.type !== 'punct' || t.value !== value) {
      throw new EvalError(`期望 ${value}，实际 ${JSON.stringify(t)}`);
    }
    return t;
  }

  parse() {
    const node = this.parseConditional();
    if (this.peek().type !== 'eof') {
      throw new EvalError(`表达式未完全解析: ${JSON.stringify(this.peek())}`);
    }
    return node;
  }

  parseConditional() {
    let test = this.parseOr();
    if (this.isPunct('?:')) {
      this.next();
      const fallback = this.parseConditional();
      test = { type: 'elvis', test, fallback };
    } else if (this.isPunct('?')) {
      this.next();
      const consequent = this.parseConditional();
      this.expectPunct(':');
      const alternate = this.parseConditional();
      test = { type: 'conditional', test, consequent, alternate };
    }
    return test;
  }

  parseOr() {
    let left = this.parseAnd();
    while (this.isKeyword('or') || this.isPunct('||')) {
      this.next();
      left = { type: 'logical', op: 'or', left, right: this.parseAnd() };
    }
    return left;
  }

  parseAnd() {
    let left = this.parseEquality();
    while (this.isKeyword('and') || this.isPunct('&&')) {
      this.next();
      left = { type: 'logical', op: 'and', left, right: this.parseEquality() };
    }
    return left;
  }

  parseEquality() {
    let left = this.parseRelational();
    for (;;) {
      if (this.isPunct('==') || this.isKeyword('eq')) {
        this.next();
        left = { type: 'compare', op: 'eq', left, right: this.parseRelational() };
      } else if (this.isPunct('!=') || this.isKeyword('ne')) {
        this.next();
        left = { type: 'compare', op: 'ne', left, right: this.parseRelational() };
      } else {
        return left;
      }
    }
  }

  parseRelational() {
    let left = this.parseAdditive();
    for (;;) {
      if (this.isPunct('<') || this.isKeyword('lt')) {
        this.next();
        left = { type: 'compare', op: 'lt', left, right: this.parseAdditive() };
      } else if (this.isPunct('>') || this.isKeyword('gt')) {
        this.next();
        left = { type: 'compare', op: 'gt', left, right: this.parseAdditive() };
      } else if (this.isPunct('<=') || this.isKeyword('le')) {
        this.next();
        left = { type: 'compare', op: 'le', left, right: this.parseAdditive() };
      } else if (this.isPunct('>=') || this.isKeyword('ge')) {
        this.next();
        left = { type: 'compare', op: 'ge', left, right: this.parseAdditive() };
      } else {
        return left;
      }
    }
  }

  parseAdditive() {
    let left = this.parseMultiplicative();
    for (;;) {
      if (this.isPunct('+')) {
        this.next();
        left = { type: 'binary', op: '+', left, right: this.parseMultiplicative() };
      } else if (this.isPunct('-')) {
        this.next();
        left = { type: 'binary', op: '-', left, right: this.parseMultiplicative() };
      } else {
        return left;
      }
    }
  }

  parseMultiplicative() {
    let left = this.parseUnary();
    for (;;) {
      if (this.isPunct('*') || this.isKeyword('div')) {
        this.next();
        left = { type: 'binary', op: '*', left, right: this.parseUnary() };
      } else if (this.isPunct('/')) {
        this.next();
        left = { type: 'binary', op: '/', left, right: this.parseUnary() };
      } else if (this.isPunct('%') || this.isKeyword('mod')) {
        this.next();
        left = { type: 'binary', op: '%', left, right: this.parseUnary() };
      } else {
        return left;
      }
    }
  }

  parseUnary() {
    if (this.isKeyword('not') || this.isPunct('!')) {
      this.next();
      return { type: 'not', operand: this.parseUnary() };
    }
    if (this.isPunct('-')) {
      this.next();
      return { type: 'negate', operand: this.parseUnary() };
    }
    return this.parsePostfix();
  }

  parsePostfix() {
    let node = this.parsePrimary();
    for (;;) {
      if (this.isPunct('.')) {
        this.next();
        const name = this.next();
        if (name.type !== 'ident') throw new EvalError('属性名不合法');
        node = { type: 'property', object: node, name: name.value };
      } else if (this.isPunct('?.')) {
        this.next();
        const name = this.next();
        if (name.type !== 'ident') throw new EvalError('属性名不合法');
        node = { type: 'property', object: node, name: name.value, safe: true };
      } else if (this.isPunct('(') && node.type === 'property') {
        this.next();
        const args = [];
        if (!this.isPunct(')')) {
          for (;;) {
            args.push(this.parseConditional());
            if (this.isPunct(',')) {
              this.next();
              continue;
            }
            break;
          }
        }
        this.expectPunct(')');
        node = {
          type: 'call',
          object: node.object,
          name: node.name,
          safe: node.safe,
          args,
        };
      } else if (this.isPunct('[')) {
        this.next();
        const index = this.parseConditional();
        this.expectPunct(']');
        node = { type: 'index', object: node, index };
      } else if (this.isPunct('.?[') || this.isPunct('.^[') || this.isPunct('.![')) {
        const kind = this.next().value;
        const inner = this.parseConditional();
        this.expectPunct(']');
        node = { type: 'selection', object: node, inner, mode: kind };
      } else {
        return node;
      }
    }
  }

  parsePrimary() {
    const t = this.peek();

    if (t.type === 'number' || t.type === 'string') {
      this.next();
      return { type: 'literal', value: t.value };
    }

    if (t.type === 'punct' && t.value === '(') {
      this.next();
      const node = this.parseConditional();
      this.expectPunct(')');
      return node;
    }

    if (t.type === 'ident') {
      this.next();
      const name = t.value;
      if (KEYWORDS.has(name) && !this.scope.has(name)) {
        if (name === 'true') return { type: 'literal', value: true };
        if (name === 'false') return { type: 'literal', value: false };
        if (name === 'null') return { type: 'literal', value: null };
      }
      return { type: 'identifier', name };
    }

    throw new EvalError(`无法解析的记号: ${JSON.stringify(t)}`);
  }
}

/* ------------------------------ 求值 ------------------------------ */

const resolveIdentifier = (name, scope) => {
  let current = scope;
  while (current) {
    if (current.values.has(name)) return current.values.get(name);
    current = current.parent;
  }
  // 集合选择表达式里，未定义的标识符视为当前元素（#this）的属性
  current = scope;
  while (current) {
    if (current.values.has('#this')) {
      const target = current.values.get('#this');
      if (target && typeof target === 'object' && name in target) return target[name];
      break;
    }
    current = current.parent;
  }
  return undefined;
};

function readProperty(object, name, { safe }) {
  if (isNullish(object)) {
    if (safe) return undefined;
    return undefined;
  }
  const value = object[name];
  if (typeof value === 'function' && object && Object.prototype.hasOwnProperty.call(object, name)) {
    return value;
  }
  return value;
}

function callMethod(object, name, args) {
  if (isNullish(object)) return undefined;
  const fn = object[name];
  if (typeof fn === 'function') return fn.apply(object, args);
  // 允许把函数当作属性直接调用（如 #temporals.format）
  if (typeof object === 'function') return object(...args);
  return undefined;
}

function evaluateNode(node, scope) {
  switch (node.type) {
    case 'literal':
      return node.value;
    case 'identifier': {
      const value = resolveIdentifier(node.name, scope);
      if (value === undefined && /^#/.test(node.name)) {
        throw new EvalError(`未定义的工具对象: ${node.name}`);
      }
      return value;
    }
    case 'property':
    case 'call': {
      const object = evaluateNode(node.object, scope);
      if (node.type === 'property') return readProperty(object, node.name, node);
      const args = node.args.map((arg) => evaluateNode(arg, scope));
      return callMethod(object, node.name, args);
    }
    case 'index': {
      const object = evaluateNode(node.object, scope);
      const index = evaluateNode(node.index, scope);
      if (isNullish(object)) return undefined;
      return object[index];
    }
    case 'logical': {
      const left = evaluateNode(node.left, scope);
      if (node.op === 'and') {
        return truthy(left) ? evaluateNode(node.right, scope) : left;
      }
      return truthy(left) ? left : evaluateNode(node.right, scope);
    }
    case 'not':
      return !truthy(evaluateNode(node.operand, scope));
    case 'negate':
      return -toNumber(evaluateNode(node.operand, scope));
    case 'compare': {
      const left = evaluateNode(node.left, scope);
      const right = evaluateNode(node.right, scope);
      // null/undefined 不等于空字符串，避免未定义变量被误判为相等
      const emptyish = (v) => v === null || v === undefined;
      const same = () => {
        if (emptyish(left) || emptyish(right)) return emptyish(left) && emptyish(right);
        return left === right || toText(left) === toText(right);
      };
      switch (node.op) {
        case 'eq':
          return same();
        case 'ne':
          return !same();
        case 'lt':
          return toNumber(left) < toNumber(right);
        case 'gt':
          return toNumber(left) > toNumber(right);
        case 'le':
          return toNumber(left) <= toNumber(right);
        case 'ge':
          return toNumber(left) >= toNumber(right);
        default:
          return false;
      }
    }
    case 'binary': {
      const left = evaluateNode(node.left, scope);
      const right = evaluateNode(node.right, scope);
      if (node.op === '+') {
        if (typeof left === 'number' && typeof right === 'number') return left + right;
        return toText(left) + toText(right);
      }
      const a = toNumber(left);
      const b = toNumber(right);
      if (node.op === '-') return a - b;
      if (node.op === '*') return a * b;
      if (node.op === '/') return b === 0 ? 0 : a / b;
      if (node.op === '%') return b === 0 ? 0 : a % b;
      return undefined;
    }
    case 'elvis': {
      const value = evaluateNode(node.test, scope);
      return truthy(value) ? value : evaluateNode(node.fallback, scope);
    }
    case 'conditional':
      return truthy(evaluateNode(node.test, scope))
        ? evaluateNode(node.consequent, scope)
        : evaluateNode(node.alternate, scope);
    case 'selection': {
      const object = evaluateNode(node.object, scope);
      const list = Array.isArray(object) ? object : [];
      const child = new Scope(scope);
      const matched = list.filter((item) => {
        child.set('#this', item);
        return truthy(evaluateNode(node.inner, child));
      });
      if (node.mode === '.^[') return matched[0];
      if (node.mode === '.![') return matched;
      return matched;
    }
    default:
      throw new EvalError(`未知节点类型: ${node.type}`);
  }
}

export class Scope {
  constructor(parent = null, values = {}) {
    this.parent = parent;
    this.values = new Map(Object.entries(values));
  }

  set(name, value) {
    this.values.set(name, value);
    return this;
  }

  has(name) {
    if (this.values.has(name)) return true;
    return this.parent ? this.parent.has(name) : false;
  }

  get(name) {
    if (this.values.has(name)) return this.values.get(name);
    return this.parent ? this.parent.get(name) : undefined;
  }

  child(values = {}) {
    return new Scope(this, values);
  }
}

export function evaluateExpression(source, scope) {
  const parser = new Parser(tokenize(source), scope);
  return evaluateNode(parser.parse(), scope);
}

export { EvalError, truthy, toText };