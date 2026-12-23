/**
 * yaml-patch 自测：直接跑 `node desktop/test-yaml-patch.cjs`
 * 覆盖「已有键改写」与「缺失键自动补段」两类场景。
 */
const fs = require("node:fs");
const path = require("node:path");
const yaml = require("js-yaml");
const { patchYamlText, patchYamlBlock } = require("./yaml-patch.cjs");

const raw = fs.readFileSync(path.join(__dirname, "..", "content", "site.yaml"), "utf8");
let pass = 0;
let fail = 0;

const check = (name, ok, detail = "") => {
  if (ok) {
    pass += 1;
    console.log(`  ok   ${name}`);
  } else {
    fail += 1;
    console.log(`  FAIL ${name}${detail ? ` → ${detail}` : ""}`);
  }
};

/* 1. 已有键：改主题名 */
{
  const out = patchYamlText(raw, "theme.basic.name", "测试站名");
  const data = yaml.load(out);
  check("已有键替换生效", data.theme.basic.name === "测试站名");
  check("已有键替换保留其余字段", data.theme.basic.description === yaml.load(raw).theme.basic.description);
  check("已有键替换保留注释", out.includes("# ") === raw.includes("# "));
}

/* 2. 缺失三级键：theme.sidebar.love.enabled */
{
  const out = patchYamlText(raw, "theme.sidebar.love.enabled", true);
  const data = yaml.load(out);
  check("缺失键自动创建 love.enabled", data.theme.sidebar.love?.enabled === true);
  check("创建后同级兄弟键仍在", data.theme.sidebar.show_site_tags === yaml.load(raw).theme.sidebar.show_site_tags);
  check("创建后后续顶层键仍在", data.taxonomy !== undefined && data.site?.title === yaml.load(raw).site.title);
}

/* 3. 缺失顶层键：business.enabled */
{
  const out = patchYamlText(raw, "theme.business.enabled", false);
  const data = yaml.load(out);
  check("缺失顶层键创建", data.theme.business?.enabled === false);
}

/* 4. 空字符串写入（要变成 ""，不能变成空值） */
{
  const out = patchYamlText(raw, "theme.styles.weather_location", "");
  const data = yaml.load(out);
  check("空字符串写成空串", data.theme.styles.weather_location === "");
}

/* 5. 日期字符串带引号，不被解析成 Date */
{
  const out = patchYamlText(raw, "theme.sidebar.love.start_date", "2024-01-01T00:00");
  const data = yaml.load(out);
  check("日期不被转成 Date", typeof data.theme.sidebar.love.start_date === "string");
}

/* 6. 缺失块（对象）整体写入 */
{
  const out = patchYamlBlock(raw, "theme.sidebar.love", {
    enabled: true,
    start_date: "2024-01-01T00:00",
    person_one_name: "小明",
    person_two_name: "小红",
  });
  const data = yaml.load(out);
  const love = data.theme.sidebar.love;
  check("块创建成功", love?.enabled === true && love.person_one_name === "小明");
  check("块创建保留兄弟键", data.theme.sidebar.show_site_categories === yaml.load(raw).theme.sidebar.show_site_categories);
}

/* 7. 已有块替换（菜单） */
{
  const before = yaml.load(raw).theme;
  const menu = [{ name: "首页", href: "/" }, { name: "作品", href: "/works" }];
  const out = patchYamlBlock(raw, "theme.menu", menu);
  const after = yaml.load(out);
  check("已有块替换", after.theme.menu?.length === 2 && after.theme.menu[1].name === "作品");
  check("已有块替换不影响其它键", after.theme.basic.name === yaml.load(raw).theme.basic.name);
}

/* 8. 幂等：连续两次同样的写入结果一致 */
{
  const once = patchYamlText(raw, "theme.sidebar.love.enabled", true);
  const twice = patchYamlText(once, "theme.sidebar.love.enabled", true);
  check("重复写入幂等", once === twice);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);