import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve('dist');
const files = [];
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith('.html')) files.push(full);
  }
};
walk(dist);

const problems = [];
for (const file of files) {
  // 代码块里的 th: / {{ }} 是文章正文的示例文本，不算残留
  const html = fs
    .readFileSync(file, 'utf8')
    .replace(/<pre[\s\S]*?<\/pre>/g, '')
    .replace(/<code[\s\S]*?<\/code>/g, '');
  const checks = [
    ['th:', /th:[a-zA-Z]+/g],
    ['twobrace', /\{\{/g],
    ['dollar', /\$\{/g],
    ['halo-tag', /<halo:/g],
    ['include', /<include/g],
    ['slot', /<slot/g],
  ];
  for (const [name, re] of checks) {
    const count = (html.match(re) || []).length;
    if (count) problems.push(`${path.relative(dist, file)}: ${name} x${count}`);
  }
}

const size = files.reduce((sum, file) => sum + fs.statSync(file).size, 0);
console.log(`HTML 文件 ${files.length} 个，共 ${(size / 1024).toFixed(1)} KB`);
console.log(problems.length ? `残留问题:\n${problems.join('\n')}` : '没有残留的模板标记 ✅');