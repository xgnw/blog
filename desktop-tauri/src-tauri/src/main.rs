// 星阁 Xignew —— 一个把想法点着、织成页、再发出去的地方
// 与 Electron 版对齐：文件/进程/对话框/本地服务在 Rust 里，YAML、菜单、Markdown 解析放在前端 JS。
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
#![allow(dead_code)]

mod studio;

use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};

/* ----------------------------- 站点根目录 ----------------------------- */

fn looks_like_site(p: &Path) -> bool {
    p.join("content").join("site.yaml").exists()
}

/// 配置目录：新名 %APPDATA%\Xignew，旧版 %APPDATA%\BlogStudio 仍兼容读取
pub(crate) fn config_dir() -> Option<PathBuf> {
    std::env::var_os("APPDATA").map(|d| PathBuf::from(d).join("Xignew"))
}

/// 读配置：优先新目录，读不到再退回旧目录（老用户的 site_root / node_path 不丢）
pub(crate) fn config_file() -> Option<PathBuf> {
    let appdata = std::env::var_os("APPDATA")?;
    let fresh = PathBuf::from(&appdata).join("Xignew").join("config.json");
    if fresh.exists() {
        return Some(fresh);
    }
    let legacy = PathBuf::from(appdata).join("BlogStudio").join("config.json");
    if legacy.exists() {
        return Some(legacy);
    }
    Some(fresh)
}

pub(crate) fn site_root() -> PathBuf {
    // 1) 环境变量
    if let Ok(v) = std::env::var("BLOG_SITE_ROOT") {
        let p = PathBuf::from(v);
        if looks_like_site(&p) {
            return p;
        }
    }
    // 2) %APPDATA%\Xignew\config.json（兼容旧的 BlogStudio\config.json）
    if let Some(cfg) = config_file() {
        if let Ok(txt) = fs::read_to_string(&cfg) {
            if let Ok(v) = serde_json::from_str::<serde_json::Value>(&txt) {
                if let Some(s) = v.get("site_root").and_then(|x| x.as_str()) {
                    let p = PathBuf::from(s);
                    if looks_like_site(&p) {
                        return p;
                    }
                }
            }
        }
    }
    // 3) 开发态：src-tauri 的上两级就是仓库根
    let dev = Path::new(env!("CARGO_MANIFEST_DIR")).join("..").join("..");
    if looks_like_site(&dev) {
        return dev.canonicalize().unwrap_or(dev);
    }
    // 4) 可执行文件所在目录（把 exe 丢进站点根目录时可直接工作）
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            let p = dir.to_path_buf();
            if looks_like_site(&p) {
                return p;
            }
        }
    }
    std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."))
}

fn posts_dir() -> PathBuf {
    site_root().join("content").join("posts")
}

/// 只接受纯文件名，挡住 ../ 之类的越界路径
fn safe_post_path(file: &str) -> Result<PathBuf, String> {
    if file.is_empty() || file.contains('/') || file.contains('\\') || file.contains("..") {
        return Err("文件名不合法".into());
    }
    let p = posts_dir().join(file);
    if !p.exists() {
        return Err(format!("文件不存在：{}", file));
    }
    Ok(p)
}

/* ----------------------------- 数据模型 ----------------------------- */

#[derive(Serialize)]
struct AppInfo {
    root: String,
    version: String,
    post_count: usize,
}

#[derive(Serialize)]
struct PostMeta {
    file: String,
    title: String,
    date: String,
    slug: String,
    draft: bool,
    size: u64,
}

#[derive(Serialize)]
struct SiteInfo {
    title: String,
    url: String,
    description: String,
    logo: String,
    name: String,
    tagline: String,
}

/* ----------------------------- 极简 YAML 读取 ----------------------------- */

/// 把 yaml 拍平成「点路径 -> 标量」的列表，够用即可（只认 key: value / 嵌套缩进）
fn yaml_flat(text: &str) -> Vec<(String, String)> {
    let mut out: Vec<(String, String)> = Vec::new();
    let mut stack: Vec<(usize, String)> = Vec::new();

    for raw in text.lines() {
        let trimmed_end = raw.trim_end();
        if trimmed_end.trim().is_empty() {
            continue;
        }
        let indent = trimmed_end.len() - trimmed_end.trim_start().len();
        let body = trimmed_end.trim_start();
        if body.starts_with('#') {
            continue;
        }
        while stack
            .last()
            .map(|(i, _)| *i >= indent)
            .unwrap_or(false)
        {
            stack.pop();
        }
        if body.starts_with("- ") {
            // 列表项，MVP 不需要，跳过
            continue;
        }
        if let Some(colon) = body.find(':') {
            let key = body[..colon].trim().to_string();
            let value = body[colon + 1..].trim().to_string();
            if value.is_empty() {
                stack.push((indent, key));
            } else {
                let mut path: Vec<String> = stack.iter().map(|(_, k)| k.clone()).collect();
                path.push(key);
                out.push((path.join("."), strip_quotes(&value)));
            }
        }
    }
    out
}

fn strip_quotes(v: &str) -> String {
    let t = v.trim();
    if t.len() >= 2 {
        let first = t.as_bytes()[0] as char;
        let last = t.as_bytes()[t.len() - 1] as char;
        if (first == '"' && last == '"') || (first == '\'' && last == '\'') {
            return t[1..t.len() - 1].to_string();
        }
    }
    t.to_string()
}

fn yaml_get(flat: &[(String, String)], key: &str) -> String {
    flat.iter()
        .find(|(k, _)| k == key)
        .map(|(_, v)| v.clone())
        .unwrap_or_default()
}

/* ----------------------------- 文章 front-matter ----------------------------- */

fn split_front_matter(text: &str) -> (String, String) {
    let normalized = text.replace("\r\n", "\n");
    if let Some(rest) = normalized.strip_prefix("---\n") {
        if let Some(pos) = rest.find("\n---") {
            let fm = rest[..pos].to_string();
            let body = rest[pos + 4..].trim_start_matches('\n').to_string();
            return (fm, body);
        }
    }
    (String::new(), normalized)
}

fn fm_value(fm: &str, key: &str) -> String {
    for line in fm.lines() {
        if let Some(colon) = line.find(':') {
            if line[..colon].trim() == key {
                return strip_quotes(line[colon + 1..].trim());
            }
        }
    }
    String::new()
}

/* ----------------------------- 命令 ----------------------------- */

#[tauri::command]
fn app_info() -> AppInfo {
    let root = site_root();
    let count = fs::read_dir(posts_dir())
        .map(|rd| {
            rd.filter_map(|e| e.ok())
                .filter(|e| e.path().extension().map(|x| x == "md").unwrap_or(false))
                .count()
        })
        .unwrap_or(0);
    let mut shown = root.to_string_lossy().to_string();
    for p in ["\\\\?\\UNC\\", "\\\\?\\"] {
        if let Some(rest) = shown.strip_prefix(p) {
            if p.ends_with("UNC\\") {
                shown = format!("\\\\{}", rest);
            } else {
                shown = rest.to_string();
            }
            break;
        }
    }
    AppInfo {
        root: shown,
        version: env!("CARGO_PKG_VERSION").to_string(),
        post_count: count,
    }
}

#[tauri::command]
fn list_posts() -> Result<Vec<PostMeta>, String> {
    let dir = posts_dir();
    let rd = fs::read_dir(&dir).map_err(|e| format!("读不到文章目录：{}（{}）", dir.display(), e))?;
    let mut items: Vec<PostMeta> = Vec::new();
    for entry in rd.filter_map(|e| e.ok()) {
        let path = entry.path();
        if path.extension().map(|x| x != "md").unwrap_or(true) {
            continue;
        }
        let file = match path.file_name().and_then(|x| x.to_str()) {
            Some(f) => f.to_string(),
            None => continue,
        };
        let text = fs::read_to_string(&path).unwrap_or_default();
        let (fm, _) = split_front_matter(&text);
        let title = {
            let t = fm_value(&fm, "title");
            if t.is_empty() {
                file.trim_end_matches(".md").to_string()
            } else {
                t
            }
        };
        items.push(PostMeta {
            file,
            title,
            date: fm_value(&fm, "date"),
            slug: fm_value(&fm, "slug"),
            draft: fm_value(&fm, "draft") == "true",
            size: fs::metadata(&path).map(|m| m.len()).unwrap_or(0),
        });
    }
    items.sort_by(|a, b| b.date.cmp(&a.date).then(a.title.cmp(&b.title)));
    Ok(items)
}

#[tauri::command]
fn read_post(file: String) -> Result<String, String> {
    let p = safe_post_path(&file)?;
    fs::read_to_string(&p).map_err(|e| format!("读取失败：{}", e))
}

#[tauri::command]
fn save_post(file: String, content: String) -> Result<String, String> {
    let p = safe_post_path(&file)?;
    if let Ok(old) = fs::read_to_string(&p) {
        let _ = fs::write(p.with_extension("md.bak"), old);
    }
    fs::write(&p, content.as_bytes()).map_err(|e| format!("保存失败：{}", e))?;
    Ok(format!("已保存 {}", file))
}

#[tauri::command]
fn read_site() -> Result<SiteInfo, String> {
    let p = site_root().join("content").join("site.yaml");
    let text = fs::read_to_string(&p).map_err(|e| format!("读不到 site.yaml：{}", e))?;
    let flat = yaml_flat(&text);
    Ok(SiteInfo {
        title: yaml_get(&flat, "site.title"),
        url: yaml_get(&flat, "site.url"),
        description: yaml_get(&flat, "site.description"),
        logo: yaml_get(&flat, "site.logo"),
        name: yaml_get(&flat, "theme.basic.name"),
        tagline: yaml_get(&flat, "theme.basic.description"),
    })
}

/// 只改标量、保留注释与顺序：按点路径定位那一行，替换冒号后的内容
#[tauri::command]
fn save_site_key(key: String, value: String) -> Result<String, String> {
    let path = site_root().join("content").join("site.yaml");
    let text = fs::read_to_string(&path).map_err(|e| format!("读不到 site.yaml：{}", e))?;
    let mut stack: Vec<(usize, String)> = Vec::new();
    let mut lines: Vec<String> = Vec::new();
    let mut changed = false;

    for raw in text.replace("\r\n", "\n").split('\n') {
        let mut replaced = raw.to_string();
        if !raw.trim().is_empty() && !raw.trim_start().starts_with('#') {
            let indent = raw.len() - raw.trim_start().len();
            let body = raw.trim_start().to_string();
            if let Some(colon) = body.find(':') {
                let k = body[..colon].trim().to_string();
                let rest = body[colon + 1..].trim().to_string();
                while stack
                    .last()
                    .map(|(i, _)| *i >= indent)
                    .unwrap_or(false)
                {
                    stack.pop();
                }
                if rest.is_empty() {
                    stack.push((indent, k));
                } else {
                    let mut p: Vec<String> = stack.iter().map(|(_, s)| s.clone()).collect();
                    p.push(k.clone());
                    if p.join(".") == key {
                        let pad = " ".repeat(indent);
                        replaced = format!("{}{}: {}", pad, k, value);
                        changed = true;
                    }
                }
            }
        }
        lines.push(replaced);
    }

    if !changed {
        return Err(format!("site.yaml 里没找到 {} 这一行", key));
    }
    let _ = fs::write(path.with_extension("yaml.bak"), &text);
    fs::write(&path, lines.join("\n")).map_err(|e| format!("写入失败：{}", e))?;
    Ok(format!("{} 已更新", key))
}

#[tauri::command]
fn build_site() -> Result<String, String> {
    let root = site_root();
    let out = if cfg!(windows) {
        Command::new("cmd")
            .args(["/C", "node tools/build.mjs"])
            .current_dir(&root)
            .output()
    } else {
        Command::new("node")
            .args(["tools/build.mjs"])
            .current_dir(&root)
            .output()
    };
    match out {
        Ok(o) => {
            let stdout = String::from_utf8_lossy(&o.stdout);
            let stderr = String::from_utf8_lossy(&o.stderr);
            let mut tail: Vec<String> = stdout
                .lines()
                .chain(stderr.lines())
                .filter(|l| !l.trim().is_empty())
                .map(|l| l.trim().to_string())
                .collect();
            let cut = tail.len().saturating_sub(6);
            let tail = tail.split_off(cut);
            if o.status.success() {
                Ok(tail.join("\n"))
            } else {
                Err(format!("构建失败：\n{}", tail.join("\n")))
            }
        }
        Err(e) => Err(format!("没找到 node，无法构建：{}", e)),
    }
}

#[tauri::command]
fn open_site_dir() -> Result<(), String> {
    let root = site_root();
    #[cfg(windows)]
    {
        Command::new("explorer")
            .arg(&root)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(not(windows))]
    {
        Command::new("open")
            .arg(&root)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn set_site_root(root: String) -> Result<(), String> {
    let p = PathBuf::from(&root);
    if !looks_like_site(&p) {
        return Err("这个目录里没有 content/site.yaml，不像是站点根目录".into());
    }
    let cfg_dir = config_dir().ok_or("拿不到 APPDATA")?;
    fs::create_dir_all(&cfg_dir).map_err(|e| e.to_string())?;
    // 只改 site_root，已有的 node_path 等键保留
    let mut body = config_file()
        .and_then(|p| fs::read_to_string(p).ok())
        .and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok())
        .unwrap_or_else(|| serde_json::json!({}));
    if !body.is_object() {
        body = serde_json::json!({});
    }
    body["site_root"] = serde_json::Value::String(p.to_string_lossy().to_string());
    fs::write(cfg_dir.join("config.json"), body.to_string()).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn stamp() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

/* ----------------------------- 新建 / 删除 / 插图 ----------------------------- */

/// UTC+8 下的 (日期, 日期时间, 紧凑日期)
fn now_parts() -> (String, String, String) {
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
        + 8 * 3600;
    let days = (secs / 86400) as i64;
    let rem = secs % 86400;
    let (h, mi, s) = (rem / 3600, (rem % 3600) / 60, rem % 60);
    let (y, m, d) = civil_from_days(days);
    (
        format!("{:04}-{:02}-{:02}", y, m, d),
        format!("{:04}-{:02}-{:02} {:02}:{:02}:{:02}", y, m, d, h, mi, s),
        format!("{:04}{:02}{:02}", y, m, d),
    )
}

fn civil_from_days(z: i64) -> (i64, u32, u32) {
    let z = z + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = (z - era * 146097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe as i64 + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    (if m <= 2 { y + 1 } else { y }, m, d)
}

/// 标题转 slug：保留字母数字与中日韩字符，其余折成 -
fn slugify(title: &str) -> String {
    let mut out = String::new();
    let mut last_dash = false;
    for ch in title.trim().chars() {
        if ch.is_alphanumeric() || (ch as u32) > 0x2E80 {
            out.push(ch);
            last_dash = false;
        } else if !last_dash {
            out.push('-');
            last_dash = true;
        }
    }
    let t: String = out.trim_matches('-').chars().take(40).collect();
    if t.is_empty() {
        "post".to_string()
    } else {
        t
    }
}

/// "运维, 折腾 脚本" -> "[运维, 折腾, 脚本]"
fn yaml_list(raw: &str) -> String {
    let items: Vec<&str> = raw
        .split(|c: char| c == ',' || c == '，' || c == ';' || c == '；')
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
        .collect();
    format!("[{}]", items.join(", "))
}

#[tauri::command]
fn new_post(title: String, categories: String, tags: String) -> Result<String, String> {
    let title = title.trim().to_string();
    if title.is_empty() {
        return Err("标题不能为空".into());
    }
    let dir = posts_dir();
    fs::create_dir_all(&dir).map_err(|e| format!("建不了文章目录：{}", e))?;
    let (_, dt, ymd) = now_parts();
    let slug = slugify(&title);
    let mut name = format!("{}-{}.md", ymd, slug);
    let mut n = 2;
    while dir.join(&name).exists() {
        name = format!("{}-{}-{}.md", ymd, slug, n);
        n += 1;
        if n > 99 {
            return Err("同名文件太多，换个标题".into());
        }
    }
    let body = format!(
        "---\ntitle: {}\ndate: {}\ncategories: {}\ntags: {}\nslug: {}\n---\n\n写点什么…\n",
        title,
        dt,
        yaml_list(&categories),
        yaml_list(&tags),
        slug
    );
    fs::write(dir.join(&name), body).map_err(|e| format!("写入失败：{}", e))?;
    Ok(name)
}

/// 删除=挪进 content/.trash，误删还能捞回来
#[tauri::command]
fn delete_post(file: String) -> Result<String, String> {
    let p = safe_post_path(&file)?;
    let trash = site_root().join("content").join(".trash");
    fs::create_dir_all(&trash).map_err(|e| format!("建不了回收站：{}", e))?;
    let target = trash.join(format!("{}.{}", file, stamp()));
    fs::rename(&p, &target).map_err(|e| format!("移动失败：{}", e))?;
    let _ = fs::remove_file(p.with_extension("md.bak"));
    Ok(format!("已把 {} 移到 content/.trash", file))
}

fn b64_decode(s: &str) -> Result<Vec<u8>, String> {
    let mut table = [255u8; 256];
    for (i, c) in b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
        .iter()
        .enumerate()
    {
        table[*c as usize] = i as u8;
    }
    let mut out: Vec<u8> = Vec::with_capacity(s.len() / 4 * 3);
    let mut buf: u32 = 0;
    let mut bits: u32 = 0;
    for ch in s.bytes() {
        if ch == b'=' || ch == b'\n' || ch == b'\r' || ch == b' ' {
            continue;
        }
        let v = table[ch as usize];
        if v == 255 {
            return Err("图片数据不是合法 base64".into());
        }
        buf = (buf << 6) | v as u32;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push(((buf >> bits) & 0xFF) as u8);
        }
    }
    Ok(out)
}

fn safe_name(name: &str) -> String {
    let base = name.rsplit(['/', '\\']).next().unwrap_or(name);
    let mut out = String::new();
    for ch in base.chars() {
        if ch.is_alphanumeric() || ch == '.' || ch == '-' || ch == '_' {
            out.push(ch);
        } else {
            out.push('-');
        }
    }
    let t: String = out.chars().take(60).collect();
    if t.is_empty() {
        "image.png".to_string()
    } else {
        t
    }
}

/// 图片落到 public/uploads/YYYY/MM/（构建时会整体拷进 dist），返回站内绝对路径
#[tauri::command]
fn save_image(file_name: String, data_b64: String) -> Result<String, String> {
    let bytes = b64_decode(&data_b64)?;
    if bytes.is_empty() {
        return Err("图片是空的".into());
    }
    if bytes.len() > 20 * 1024 * 1024 {
        return Err("图片超过 20MB，先压一下".into());
    }
    let (_, _, ymd) = now_parts();
    let (y, m) = (&ymd[0..4], &ymd[4..6]);
    let dir = site_root().join("public").join("uploads").join(y).join(m);
    fs::create_dir_all(&dir).map_err(|e| format!("建不了上传目录：{}", e))?;
    let mut name = format!("{}-{}", stamp(), safe_name(&file_name));
    let mut n = 2;
    while dir.join(&name).exists() {
        name = format!("{}-{}-{}", stamp(), n, safe_name(&file_name));
        n += 1;
    }
    fs::write(dir.join(&name), &bytes).map_err(|e| format!("写图片失败：{}", e))?;
    Ok(format!("/uploads/{}/{}/{}", y, m, name))
}

/// 打开本地已构建的 dist/index.html 看效果
#[tauri::command]
fn open_preview() -> Result<String, String> {
    let index = site_root().join("dist").join("index.html");
    if !index.exists() {
        return Err("还没有 dist/index.html，先点「构建站点」".into());
    }
    #[cfg(windows)]
    {
        Command::new("cmd")
            .args(["/C", "start", "", &index.to_string_lossy()])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(not(windows))]
    {
        Command::new("open").arg(&index).spawn().map_err(|e| e.to_string())?;
    }
    Ok("已在浏览器打开 dist/index.html".into())
}

/* ----------------------------- 单实例 / 崩溃日志 ----------------------------- */

/// 窗口标题必须和 tauri.conf.json 里的一致，用来找已开着的那个窗口
const APP_TITLE: &str = "星阁 · 一个把想法点着、织成页、再发出去的地方";

#[cfg(windows)]
fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

/// 用命名互斥量判断是否已有实例：第二个实例若继续初始化 WebView2，
/// 会因界面数据目录被占用而 panic → abort（0xc0000409），所以必须先挡住。
#[cfg(windows)]
fn already_running() -> bool {
    use windows_sys::Win32::Foundation::{GetLastError, ERROR_ALREADY_EXISTS};
    use windows_sys::Win32::System::Threading::CreateMutexW;
    let name = wide("Local\\Xignew.SingleInstance");
    unsafe {
        let handle = CreateMutexW(std::ptr::null(), 0, name.as_ptr());
        if handle.is_null() {
            // 建不出来就放行，宁可多开一个也别把人挡在门外
            return false;
        }
        // 句柄随进程释放，故意不关
        GetLastError() == ERROR_ALREADY_EXISTS
    }
}

/// 把已经开着的窗口叫到前台
#[cfg(windows)]
fn focus_running_window() {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        FindWindowW, SetForegroundWindow, ShowWindow, SW_RESTORE,
    };
    let title = wide(APP_TITLE);
    unsafe {
        let hwnd = FindWindowW(std::ptr::null(), title.as_ptr());
        if !hwnd.is_null() {
            ShowWindow(hwnd, SW_RESTORE);
            SetForegroundWindow(hwnd);
        }
    }
}

/// 启动失败时弹个原生提示，而不是直接闪退
#[cfg(windows)]
fn fatal_dialog(msg: &str) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONERROR, MB_OK};
    let text = wide(msg);
    let caption = wide("星阁 Xignew");
    unsafe {
        MessageBoxW(std::ptr::null_mut(), text.as_ptr(), caption.as_ptr(), MB_OK | MB_ICONERROR);
    }
}

#[cfg(not(windows))]
fn fatal_dialog(msg: &str) {
    eprintln!("{}", msg);
}

/// panic 时把原因落到 %APPDATA%\Xignew\crash.log，方便事后查
fn install_panic_hook() {
    let default_hook = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        let mut text = format!(
            "[{}] {}\n",
            now_parts().1,
            info
        );
        if let Some(loc) = info.location() {
            text.push_str(&format!("  位置：{}:{}:{}\n", loc.file(), loc.line(), loc.column()));
        }
        if let Some(dir) = config_dir() {
            let _ = fs::create_dir_all(&dir);
            if let Ok(mut f) = fs::OpenOptions::new()
                .create(true)
                .append(true)
                .open(dir.join("crash.log"))
            {
                use std::io::Write;
                let _ = f.write_all(text.as_bytes());
            }
        }
        default_hook(info);
    }));
}

fn main() {
    install_panic_hook();

    // 已有实例就把它叫到前台，然后安静退出（不要再来第二个 WebView2）
    #[cfg(windows)]
    {
        if already_running() {
            focus_running_window();
            return;
        }
    }

    let result = tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            app_info,
            list_posts,
            read_post,
            save_post,
            read_site,
            save_site_key,
            build_site,
            open_site_dir,
            set_site_root,
            open_preview,
            new_post,
            delete_post,
            save_image,
            stamp,
            // —— 与 Electron 版对齐的命令层 ——
            studio::studio_info,
            studio::md_list,
            studio::md_read,
            studio::md_save,
            studio::md_create,
            studio::md_delete,
            studio::site_read,
            studio::site_write,
            studio::read_raw,
            studio::data_read,
            studio::data_write,
            studio::task_build,
            studio::task_deploy,
            studio::task_kill,
            studio::preview_start,
            studio::preview_stop,
            studio::open_external,
            studio::open_path,
            studio::image_pick,
            studio::comments_list,
            studio::comments_exec
        ])
        .run(tauri::generate_context!());

    if let Err(err) = result {
        let msg = format!(
            "星阁启动失败：{err}\n\n常见原因：后台还留着 xignew.exe 占着界面数据目录。\n可以打开任务管理器结束它，再双击启动。"
        );
        eprintln!("{}", msg);
        fatal_dialog(&msg);
        std::process::exit(1);
    }
}
