// 博客客户端 · Tauri 最小版
// 只做四件事：找站点目录、列文章、读写文章、读写 site.yaml 的标量配置；外加一键构建与打开目录。
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};

/* ----------------------------- 站点根目录 ----------------------------- */

fn looks_like_site(p: &Path) -> bool {
    p.join("content").join("site.yaml").exists()
}

fn site_root() -> PathBuf {
    // 1) 环境变量
    if let Ok(v) = std::env::var("BLOG_SITE_ROOT") {
        let p = PathBuf::from(v);
        if looks_like_site(&p) {
            return p;
        }
    }
    // 2) %APPDATA%\BlogStudio\config.json
    if let Some(appdata) = std::env::var_os("APPDATA") {
        let cfg = PathBuf::from(appdata).join("BlogStudio").join("config.json");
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
    let cfg_dir = std::env::var_os("APPDATA")
        .map(|d| PathBuf::from(d).join("BlogStudio"))
        .ok_or("拿不到 APPDATA")?;
    fs::create_dir_all(&cfg_dir).map_err(|e| e.to_string())?;
    let body = serde_json::json!({ "site_root": p.to_string_lossy() });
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

fn main() {
    tauri::Builder::default()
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
            stamp
        ])
        .run(tauri::generate_context!())
        .expect("启动失败");
}
