/**
 * 配合 wrangler 使用：在 Electron 自带的 Node 里，yargs 的 hideBin() 会因为
 * process.versions.electron 存在而把"第二个参数"当成可执行文件，导致
 * cli.js 路径被当作未知参数。删掉这个标记即可按普通 node 解析。
 *
 * 用法：electron.exe --require desktop/no-electron.cjs <script> [args...]
 */
try {
  delete process.versions.electron;
} catch {
  /* ignore */
}