/**
 * 发布入口：把站点仓库的改动提交并推送到 GitHub。
 *
 * 站点是从 github.com/xgnw/blog 部署的，所以「发布」这一步就是 git push：
 * 推送成功后由 Cloudflare Pages 那边的流程去构建上线。
 *
 * 用法：
 *   node tools/deploy.mjs             提交工作区改动并推送当前分支
 *   node tools/deploy.mjs --dry-run   只报告将要提交什么，不提交也不推送
 *   node tools/deploy.mjs -m "说明"    自定义提交说明（默认「站点更新：时间」）
 */
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run');
const msgIndex = argv.findIndex((a) => a === '-m' || a === '--message');
const customMessage = msgIndex >= 0 ? argv[msgIndex + 1] : '';

/* ------------------------------ 工具 ------------------------------ */

function log(line = '') {
  process.stdout.write(`${line}\n`);
}

/** git 不一定在应用的 PATH 里，按常见安装位置再找一遍。 */
function findGit() {
  const candidates = [
    process.env.GIT_EXE || '',
    'git',
    'C:\\Program Files\\Git\\cmd\\git.exe',
    'C:\\Program Files\\Git\\bin\\git.exe',
    'C:\\Program Files (x86)\\Git\\cmd\\git.exe',
  ].filter(Boolean);

  for (const exe of candidates) {
    const probe = spawnSync(exe, ['--version'], { cwd: ROOT, encoding: 'utf8' });
    if (!probe.error && probe.status === 0) return exe;
  }
  return null;
}

function git(exe, args, { allowFail = false } = {}) {
  const res = spawnSync(exe, args, { cwd: ROOT, encoding: 'utf8' });
  if (res.error) throw new Error(`git ${args.join(' ')} 跑不起来：${res.error.message}`);
  const out = `${res.stdout || ''}${res.stderr || ''}`.trim();
  if (res.status !== 0 && !allowFail) {
    throw new Error(`git ${args.join(' ')} 失败（退出码 ${res.status}）：\n${out}`);
  }
  return { code: res.status, out };
}

function stamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/* ------------------------------ 主流程 ------------------------------ */

function main() {
  log(`站点目录：${ROOT}`);

  const gitExe = findGit();
  if (!gitExe) {
    throw new Error(
      '找不到 git。发布要用它把改动推送到 GitHub：装一个 Git（https://git-scm.com/download/win）后重启星阁，或在 %APPDATA%\\Xignew\\config.json 里写 {"git_exe":"C:\\\\Program Files\\\\Git\\\\cmd\\\\git.exe"}',
    );
  }

  const inside = git(gitExe, ['rev-parse', '--is-inside-work-tree'], { allowFail: true });
  if (inside.code !== 0 || inside.out.trim() !== 'true') {
    throw new Error('这个目录不是 git 仓库，没法推送。检查站点路径是不是 github.com/xgnw/blog 的本地仓库。');
  }

  const branch = git(gitExe, ['rev-parse', '--abbrev-ref', 'HEAD'], { allowFail: true }).out.trim() || 'main';
  const remote = git(gitExe, ['remote', 'get-url', 'origin'], { allowFail: true }).out.trim();
  log(`分支：${branch}    远端：${remote || '(没有配置 origin)'}`);
  if (!remote) throw new Error('仓库没有配置 origin 远端，先手动加一次：git remote add origin https://github.com/xgnw/blog.git');

  log('');
  log('① 收集改动…');
  git(gitExe, ['add', '-A']);
  const staged = git(gitExe, ['diff', '--cached', '--name-status']).out;
  const changed = staged ? staged.split('\n').filter(Boolean) : [];

  if (changed.length === 0) {
    log('   工作区没有新改动，跳过提交。');
  } else {
    for (const line of changed) log(`   ${line}`);
    log(`   共 ${changed.length} 个文件。`);
  }

  const message = customMessage || `站点更新：${stamp()}`;

  if (dryRun) {
    log('');
    log(`② 提交（预演）：${message}`);
    log(`③ 推送（预演）：git push origin ${branch}`);
    log('');
    log('预演结束：没有提交，也没有推送。');
    return;
  }

  if (changed.length > 0) {
    log('');
    log(`② 提交：${message}`);
    git(gitExe, ['commit', '-m', message]);
  }

  log('');
  log(`③ 推送到 ${remote}（${branch}）…`);
  const pushed = git(gitExe, ['push', 'origin', branch], { allowFail: true });
  if (pushed.code !== 0) {
    if (/Everything up-to-date/i.test(pushed.out) || /已是最新/.test(pushed.out)) {
      log('   远端已经是最新的，没有需要推送的提交。');
    } else {
      throw new Error(
        `推送失败（退出码 ${pushed.code}）：\n${pushed.out}\n\n` +
          '常见原因：GitHub 凭据过期（在「凭据管理器 → Windows 凭据」里删掉 git:https://github.com 后重推会重新弹登录），或者远端被别处改过（先 git pull --rebase）。',
      );
    }
  } else {
    log(`   ${pushed.out.split('\n').slice(-1)[0]}`);
  }

  const head = git(gitExe, ['log', '-1', '--pretty=%h %s'], { allowFail: true }).out.trim();
  log('');
  log(`✅ 已推送到 GitHub：${head}`);
  log('   仓库已更新，等 Cloudflare Pages 那边构建完就会上线（一般 1 分钟左右）。');
}

try {
  main();
} catch (error) {
  log('');
  log(`❌ ${error.message}`);
  process.exit(1);
}
