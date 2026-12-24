// 与 Electron 版对齐的命令层：文件读写交给这里，YAML/菜单/Markdown 解析放在前端 JS。
// 这样 Rust 侧只碰文件、进程、对话框和本地静态服务，逻辑最少、体积最小。
use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::fs;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU16, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter};

use crate::site_root;

/* ============================ 通用小工具 ============================ */

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn kind_dir(kind: &str) -> PathBuf {
    let sub = if kind == "page" { "pages" } else { "posts" };
    site_root().join("content").join(sub)
}

/// 只允许纯文件名，挡住越界
fn safe_child(dir: &Path, file: &str) -> Result<PathBuf, String> {
    if file.is_empty() || file.contains('/') || file.contains('\\') || file.contains("..") {
        return Err(format!("文件名不合法：{}", file));
    }
    Ok(dir.join(file))
}

fn slugify(input: &str) -> String {
    let mut out = String::new();
    let mut last_dash = false;
    for ch in input.trim().chars() {
        if ch.is_alphanumeric() || (ch as u32) > 0x2E80 {
            out.extend(ch.to_lowercase());
            last_dash = false;
        } else if !last_dash {
            out.push('-');
            last_dash = true;
        }
    }
    let t: String = out.trim_matches('-').to_string();
    if t.is_empty() {
        "untitled".into()
    } else {
        t
    }
}

fn now_text() -> String {
    // UTC+8 的 YYYY-MM-DD HH:MM:SS
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
        + 8 * 3600;
    let days = (secs / 86400) as i64;
    let rem = secs % 86400;
    let (h, mi, s) = (rem / 3600, (rem % 3600) / 60, rem % 60);
    let (y, m, d) = civil_from_days(days);
    format!(
        "{:04}-{:02}-{:02} {:02}:{:02}:{:02}",
        y, m, d, h, mi, s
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

/* ============================ front-matter ============================ */

fn split_fm(text: &str) -> (Option<String>, String) {
    let t = text.replace("\r\n", "\n");
    let mut lines = t.split('\n');
    if lines.next().map(|l| l.trim()) != Some("---") {
        return (None, t);
    }
    let mut fm: Vec<&str> = Vec::new();
    for line in lines.by_ref() {
        if line.trim() == "---" {
            let body: Vec<&str> = lines.collect();
            return (Some(fm.join("\n")), body.join("\n"));
        }
        fm.push(line);
    }
    (None, t)
}

fn unquote(s: &str) -> String {
    let t = s.trim();
    if (t.starts_with('"') && t.ends_with('"') && t.len() > 1)
        || (t.starts_with('\'') && t.ends_with('\'') && t.len() > 1)
    {
        t[1..t.len() - 1].replace("\\\"", "\"")
    } else {
        t.to_string()
    }
}

fn parse_scalar(v: &str) -> Value {
    let t = v.trim();
    if t.starts_with('[') && t.ends_with(']') {
        let inner = &t[1..t.len() - 1];
        let arr: Vec<Value> = inner
            .split(',')
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .map(|s| Value::String(unquote(s)))
            .collect();
        return Value::Array(arr);
    }
    if t == "true" {
        return Value::Bool(true);
    }
    if t == "false" {
        return Value::Bool(false);
    }
    Value::String(unquote(t))
}

fn as_text(v: Option<&Value>) -> String {
    match v {
        Some(Value::String(s)) => s.clone(),
        Some(Value::Bool(b)) => b.to_string(),
        Some(Value::Number(n)) => n.to_string(),
        Some(Value::Array(a)) => a.iter().map(|i| as_text(Some(i))).collect::<Vec<_>>().join(", "),
        _ => String::new(),
    }
}

/// 把 front-matter 规整成前端认识的固定字段（和 Electron 版 parseFrontMatter 一致）
fn fm_normalize(fm: Option<String>) -> Map<String, Value> {
    let raw = fm.unwrap_or_default();
    let parsed = fm_parse(&raw);
    let list = |key: &str, alias: &str| -> Value {
        let src = parsed.get(key).or_else(|| parsed.get(alias));
        match src {
            Some(Value::Array(a)) => json!(a),
            Some(Value::String(s)) if !s.trim().is_empty() => json!([s]),
            _ => json!([]),
        }
    };
    let mut out = Map::new();
    out.insert("title".into(), json!(as_text(parsed.get("title"))));
    out.insert("date".into(), json!(as_text(parsed.get("date"))));
    out.insert("categories".into(), list("categories", "category"));
    out.insert("tags".into(), list("tags", "tag"));
    out.insert("cover".into(), json!(as_text(parsed.get("cover"))));
    let excerpt = {
        let e = as_text(parsed.get("excerpt"));
        if e.trim().is_empty() {
            as_text(parsed.get("description"))
        } else {
            e
        }
    };
    out.insert("excerpt".into(), json!(excerpt));
    out.insert(
        "pinned".into(),
        json!(matches!(parsed.get("pinned"), Some(Value::Bool(true)))),
    );
    out.insert(
        "draft".into(),
        json!(matches!(parsed.get("draft"), Some(Value::Bool(true)))),
    );
    out.insert("slug".into(), json!(as_text(parsed.get("slug"))));
    out.insert("template".into(), json!(as_text(parsed.get("template"))));
    out.insert(
        "allowComment".into(),
        json!(matches!(parsed.get("allowComment"), Some(Value::Bool(true)))),
    );
    out
}

fn fm_parse(fm: &str) -> Map<String, Value> {
    let mut map = Map::new();
    for line in fm.lines() {
        let l = line.trim_end();
        if l.trim().is_empty() || l.trim_start().starts_with('#') {
            continue;
        }
        if let Some(colon) = l.find(':') {
            let key = l[..colon].trim().to_string();
            let rest = l[colon + 1..].trim();
            // 只取顶层（无缩进）的标量键值
            let indented = l.starts_with(' ') || l.starts_with('\t');
            if indented {
                continue;
            }
            map.insert(key, parse_scalar(rest));
        }
    }
    map
}

fn need_quote(s: &str) -> bool {
    if s.is_empty() {
        return true;
    }
    let first = s.chars().next().unwrap();
    if " >|*&!%@`{}[],#?:-".contains(first) {
        return true;
    }
    if s.contains(": ") || s.contains(" #") || s.contains('\n') {
        return true;
    }
    matches!(
        s.to_lowercase().as_str(),
        "true" | "false" | "null" | "yes" | "no" | "on" | "off" | "~"
    ) || is_number(s)
}

fn is_number(s: &str) -> bool {
    let t = s.strip_prefix('-').unwrap_or(s);
    !t.is_empty() && t.chars().all(|c| c.is_ascii_digit() || c == '.') && t != "."
}

fn yaml_value(v: &Value) -> String {
    match v {
        Value::Bool(b) => (if *b { "true" } else { "false" }).to_string(),
        Value::Number(n) => n.to_string(),
        Value::Array(arr) => {
            let items: Vec<String> = arr.iter().map(yaml_value).collect();
            format!("[{}]", items.join(", "))
        }
        Value::Null => "\"\"".into(),
        Value::String(s) => {
            if need_quote(s) {
                format!("\"{}\"", s.replace('\\', "\\\\").replace('"', "\\\""))
            } else {
                s.clone()
            }
        }
        other => other.to_string(),
    }
}

fn build_front_matter(data: &Map<String, Value>) -> String {
    const ORDER: [&str; 11] = [
        "title",
        "date",
        "categories",
        "tags",
        "cover",
        "excerpt",
        "pinned",
        "draft",
        "slug",
        "template",
        "allowComment",
    ];
    let mut out = String::from("---\n");
    for key in ORDER {
        let Some(v) = data.get(key) else { continue };
        match v {
            Value::Null => continue,
            Value::Array(a) if a.is_empty() => continue,
            Value::String(s) if s.trim().is_empty() => continue,
            Value::Bool(false) => continue,
            _ => {}
        }
        out.push_str(&format!("{}: {}\n", key, yaml_value(v)));
    }
    out.push_str("---\n");
    out
}

/* ============================ 文章 / 页面 ============================ */

#[tauri::command]
pub fn md_list(kind: String) -> Result<Value, String> {
    let dir = kind_dir(&kind);
    let mut items: Vec<Value> = Vec::new();
    let Ok(rd) = fs::read_dir(&dir) else {
        return Ok(json!([]));
    };
    for entry in rd.filter_map(|e| e.ok()) {
        let path = entry.path();
        if path
            .extension()
            .map(|e| !e.to_string_lossy().eq_ignore_ascii_case("md"))
            .unwrap_or(true)
        {
            continue;
        }
        let file = match path.file_name().and_then(|x| x.to_str()) {
            Some(f) => f.to_string(),
            None => continue,
        };
        let raw = fs::read_to_string(&path).unwrap_or_default();
        let (fm, body) = split_fm(&raw);
        let mut obj = Map::new();
        obj.insert("file".into(), json!(file));
        obj.insert("kind".into(), json!(kind));
        let data = fm_normalize(fm);
        for (k, v) in data {
            obj.insert(k, v);
        }
        if as_text(obj.get("slug")).is_empty() {
            obj.insert(
                "slug".into(),
                json!(file.trim_end_matches(".md").to_string()),
            );
        }
        let words = body.chars().filter(|c| !c.is_whitespace()).count();
        obj.insert("words".into(), json!(words));
        let mt = fs::metadata(&path)
            .and_then(|m| m.modified())
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);
        obj.insert("mtime".into(), json!(mt));
        let preview: String = body
            .replace(['\n', '\r'], " ")
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" ")
            .chars()
            .take(120)
            .collect();
        obj.insert("bodyPreview".into(), json!(preview));
        items.push(Value::Object(obj));
    }
    items.sort_by(|a, b| {
        let da = a.get("date").map(|v| v.to_string()).unwrap_or_default();
        let db = b.get("date").map(|v| v.to_string()).unwrap_or_default();
        db.cmp(&da)
    });
    Ok(Value::Array(items))
}

#[tauri::command]
pub fn md_read(kind: String, file: String) -> Result<Value, String> {
    let p = safe_child(&kind_dir(&kind), &file)?;
    let raw = fs::read_to_string(&p).map_err(|e| format!("读不到 {}：{}", file, e))?;
    let (fm, body) = split_fm(&raw);
    let data = fm_normalize(fm);
    Ok(json!({
        "file": file,
        "kind": kind,
        "data": data,
        "body": body.trim_start_matches('\n').to_string()
    }))
}

#[tauri::command]
pub fn md_save(kind: String, file: Option<String>, data: Map<String, Value>, body: String) -> Result<Value, String> {
    let dir = kind_dir(&kind);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let slug = data
        .get("slug")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let title = data
        .get("title")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();

    let mut target = match (&file, slug.is_empty()) {
        (Some(f), _) if !f.is_empty() => f.clone(),
        _ => format!("{}.md", slugify(if slug.is_empty() { &title } else { &slug })),
    };

    // slug 改了 → 文件名跟着改，保证 URL 与文件名一致
    if let Some(old) = &file {
        if !old.is_empty() && !slug.is_empty() {
            let want = format!("{}.md", slugify(&slug));
            if want != *old {
                let old_full = dir.join(old);
                let new_full = dir.join(&want);
                if old_full.exists() && !new_full.exists() {
                    fs::rename(&old_full, &new_full).map_err(|e| format!("改名失败：{}", e))?;
                    target = want;
                }
            }
        }
    }

    let fm = build_front_matter(&data);
    let content = format!("{}{}", fm, body.replace("\r\n", "\n"));
    fs::write(dir.join(&target), content).map_err(|e| format!("写入失败：{}", e))?;
    Ok(json!({ "file": target, "slug": if slug.is_empty() { target.trim_end_matches(".md").to_string() } else { slug } }))
}

#[tauri::command]
pub fn md_create(kind: String, title: String) -> Result<Value, String> {
    let dir = kind_dir(&kind);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let base = slugify(if title.trim().is_empty() { "新文章" } else { &title });
    let mut name = format!("{}.md", base);
    let mut i = 2;
    while dir.join(&name).exists() {
        name = format!("{}-{}.md", base, i);
        i += 1;
    }
    let mut data = Map::new();
    data.insert("title".into(), json!(if title.trim().is_empty() { "新文章" } else { &title }));
    data.insert("date".into(), json!(now_text()));
    data.insert("slug".into(), json!(name.trim_end_matches(".md")));
    if kind == "page" {
        data.insert("cover".into(), json!(""));
    } else {
        data.insert("categories".into(), json!([]));
        data.insert("tags".into(), json!([]));
        data.insert("cover".into(), json!(""));
        data.insert("excerpt".into(), json!(""));
        data.insert("pinned".into(), json!(false));
        data.insert("draft".into(), json!(true));
    }
    let fm = build_front_matter(&data);
    fs::write(dir.join(&name), fm).map_err(|e| format!("写入失败：{}", e))?;
    Ok(json!({ "file": name }))
}

#[tauri::command]
pub fn md_delete(kind: String, file: String) -> Result<bool, String> {
    let p = safe_child(&kind_dir(&kind), &file)?;
    fs::remove_file(&p).map_err(|e| format!("删除失败：{}", e))?;
    Ok(true)
}

/* ============================ 站点文件 ============================ */

fn site_yaml_path() -> PathBuf {
    site_root().join("content").join("site.yaml")
}

#[tauri::command]
pub fn site_read() -> Result<String, String> {
    fs::read_to_string(site_yaml_path()).map_err(|e| format!("读不到 site.yaml：{}", e))
}

#[tauri::command]
pub fn site_write(raw: String) -> Result<bool, String> {
    let p = site_yaml_path();
    let _ = fs::write(p.with_extension("yaml.bak"), fs::read_to_string(&p).unwrap_or_default());
    fs::write(&p, raw).map_err(|e| format!("写入失败：{}", e))?;
    Ok(true)
}

#[tauri::command]
pub fn read_raw(rel: String) -> Result<String, String> {
    let p = site_root().join(&rel);
    fs::read_to_string(&p).map_err(|e| format!("读不到 {}：{}", rel, e))
}

#[tauri::command]
pub fn data_read(name: String) -> Result<Value, String> {
    let p = site_root()
        .join("content")
        .join("data")
        .join(format!("{}.json", name));
    let txt = fs::read_to_string(&p).unwrap_or_else(|_| "[]".into());
    Ok(serde_json::from_str(&txt).unwrap_or_else(|_| json!([])))
}

#[tauri::command]
pub fn data_write(name: String, value: Value) -> Result<bool, String> {
    let dir = site_root().join("content").join("data");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let body = format!(
        "{}\n",
        serde_json::to_string_pretty(&value).map_err(|e| e.to_string())?
    );
    fs::write(dir.join(format!("{}.json", name)), body).map_err(|e| format!("写入失败：{}", e))?;
    Ok(true)
}

/* ============================ 信息 ============================ */

#[tauri::command]
pub fn studio_info() -> Value {
    let root = site_root();
    json!({
        "root": root.to_string_lossy().replace("\\\\?\\", ""),
        "distExists": root.join("dist").join("index.html").exists(),
        "nodePath": node_exe().ok(),
    })
}

/* ============================ node / 进程 ============================ */

fn config_json() -> Value {
    let Some(p) = crate::config_file() else {
        return json!({});
    };
    fs::read_to_string(p)
        .ok()
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or_else(|| json!({}))
}

/// 读 node 主版本号（`node -v` → 18）。
fn node_major(p: &Path) -> Option<u32> {
    let out = Command::new(p).arg("-v").output().ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&out.stdout);
    text.trim()
        .trim_start_matches('v')
        .split('.')
        .next()
        .and_then(|s| s.parse::<u32>().ok())
}

fn node_exe() -> Result<String, String> {
    // 顺序：显式配置 → NODE_EXE → PATH → 常见安装目录 → 其它盘。
    // 每一项都要真的能跑、且主版本 >= 18（站点依赖的 cheerio/undici 在 16 上会直接崩）。
    let mut cands: Vec<PathBuf> = Vec::new();
    if let Some(p) = config_json().get("node_path").and_then(|v| v.as_str()) {
        cands.push(PathBuf::from(p));
    }
    if let Ok(p) = std::env::var("NODE_EXE") {
        cands.push(PathBuf::from(p));
    }
    if let Ok(path) = std::env::var("PATH") {
        for dir in path.split(';') {
            if dir.trim().is_empty() {
                continue;
            }
            cands.push(Path::new(dir).join("node.exe"));
        }
    }
    for key in ["ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"] {
        if let Some(base) = std::env::var_os(key) {
            let base = PathBuf::from(base);
            cands.push(base.join("nodejs").join("node.exe"));
            cands.push(base.join("Programs").join("nodejs").join("node.exe"));
        }
    }
    if let Some(appdata) = std::env::var_os("APPDATA") {
        let nvm = PathBuf::from(&appdata).join("nvm");
        cands.push(nvm.join("node.exe"));
        // nvm-windows 把各版本放在 %APPDATA%\nvm\v18.xx.x\node.exe
        if let Ok(entries) = fs::read_dir(&nvm) {
            for e in entries.flatten() {
                cands.push(e.path().join("node.exe"));
            }
        }
    }
    // 装在别的盘（如 D:\Program Files\node\node.exe）时上面的候选都找不到，扫一遍盘符
    for drive in 'C'..='Z' {
        let base = PathBuf::from(format!("{}:\\", drive));
        if !base.exists() {
            continue;
        }
        for sub in [
            "Program Files\\nodejs",
            "Program Files\\node",
            "Program Files (x86)\\nodejs",
            "nodejs",
            "node",
        ] {
            cands.push(base.join(sub).join("node.exe"));
        }
    }

    let mut stale: Option<(String, u32)> = None;
    let mut seen: Vec<String> = Vec::new();
    for c in cands {
        if !c.is_file() {
            continue;
        }
        let key = c.to_string_lossy().to_lowercase();
        if seen.contains(&key) {
            continue;
        }
        seen.push(key);
        match node_major(&c) {
            Some(major) if major >= 18 => return Ok(c.to_string_lossy().to_string()),
            Some(major) => {
                if stale.is_none() {
                    stale = Some((c.to_string_lossy().to_string(), major));
                }
            }
            None => {}
        }
    }
    let hint = "装一个 LTS（https://nodejs.org/zh-cn/download）后重启星阁，或在 %APPDATA%\\Xignew\\config.json 里写 {\"node_path\":\"D:\\\\Program Files\\\\node\\\\node.exe\"}";
    match stale {
        Some((path, major)) => Err(format!(
            "找到的 Node 太旧（v{}，在 {}），星阁需要 Node 18 或更新：{}",
            major, path, hint
        )),
        None => Err(format!("没找到 Node.js。构建、部署、评论都要用它：{}", hint)),
    }
}

fn wrangler_cli() -> Option<PathBuf> {
    let p = site_root()
        .join("node_modules")
        .join("wrangler")
        .join("wrangler-dist")
        .join("cli.js");
    if p.exists() {
        Some(p)
    } else {
        None
    }
}

static TASKS: OnceLock<Mutex<HashMap<String, Arc<Mutex<Option<Child>>>>>> = OnceLock::new();

fn tasks() -> &'static Mutex<HashMap<String, Arc<Mutex<Option<Child>>>>> {
    TASKS.get_or_init(|| Mutex::new(HashMap::new()))
}

fn spawn_task(
    app: AppHandle,
    id: &str,
    exe: &str,
    args: Vec<String>,
    cwd: PathBuf,
) -> Result<i32, String> {
    let _ = app.emit("task-start", json!({ "id": id, "command": format!("{} {}", exe, args.join(" ")) }));
    let mut cmd = Command::new(exe);
    cmd.args(&args)
        .current_dir(&cwd)
        .env("FORCE_COLOR", "0")
        .env("NO_COLOR", "1")
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    let mut child = match cmd.spawn() {
        Ok(c) => c,
        Err(e) => {
            let _ = app.emit("task-log", json!({ "id": id, "text": format!("启动失败：{}\n", e) }));
            let _ = app.emit("task-done", json!({ "id": id, "code": -1 }));
            return Err(format!("启动失败：{}", e));
        }
    };

    let slot: Arc<Mutex<Option<Child>>> = Arc::new(Mutex::new(None));
    for stream in [
        child.stdout.take().map(|s| Box::new(s) as Box<dyn Read + Send>),
        child.stderr.take().map(|s| Box::new(s) as Box<dyn Read + Send>),
    ]
    .into_iter()
    .flatten()
    {
        let app2 = app.clone();
        let id2 = id.to_string();
        thread::spawn(move || {
            let reader = BufReader::new(stream);
            for line in reader.lines().map_while(Result::ok) {
                let _ = app2.emit("task-log", json!({ "id": id2, "text": format!("{}\n", line) }));
            }
        });
    }

    *slot.lock().unwrap() = Some(child);
    tasks().lock().unwrap().insert(id.to_string(), slot.clone());

    let mut code = -1;
    loop {
        {
            let mut guard = slot.lock().unwrap();
            if let Some(c) = guard.as_mut() {
                match c.try_wait() {
                    Ok(Some(status)) => {
                        code = status.code().unwrap_or(0);
                        break;
                    }
                    Ok(None) => {}
                    Err(_) => break,
                }
            } else {
                break;
            }
        }
        thread::sleep(Duration::from_millis(120));
    }
    tasks().lock().unwrap().remove(id);
    let _ = app.emit("task-done", json!({ "id": id, "code": code }));
    Ok(code)
}

#[tauri::command]
pub fn task_build(app: AppHandle) -> Result<i32, String> {
    let root = site_root();
    let node = node_exe()?;
    spawn_task(app, "build", &node, vec!["tools/build.mjs".into()], root)
}

/// 发布 = 把工作区改动提交并推送到 GitHub（站点从 xgnw/blog 部署）。
#[tauri::command]
pub fn task_deploy(app: AppHandle) -> Result<i32, String> {
    let root = site_root();
    let node = node_exe()?;
    spawn_task(app, "deploy", &node, vec!["tools/deploy.mjs".into()], root)
}

/// 直传：跳过 git，直接把 dist/ 用 wrangler 传到 Cloudflare Pages。
/// 只在 Pages 项目没连仓库、或者想立刻上线时用。
#[tauri::command]
pub fn task_upload(app: AppHandle) -> Result<i32, String> {
    let root = site_root();
    let node = node_exe()?;
    match wrangler_cli() {
        Some(cli) => spawn_task(
            app,
            "upload",
            &node,
            vec![
                cli.to_string_lossy().to_string(),
                "pages".into(),
                "deploy".into(),
                "--branch".into(),
                "main".into(),
                "--commit-dirty=true".into(),
            ],
            root,
        ),
        None => Err("站点里没有 node_modules/wrangler，先在站点根目录跑 npm install".into()),
    }
}

#[tauri::command]
pub fn task_kill(id: String) -> bool {
    let map = tasks().lock().unwrap();
    if let Some(slot) = map.get(&id) {
        if let Some(child) = slot.lock().unwrap().as_mut() {
            let _ = child.kill();
            return true;
        }
    }
    false
}

/* ============================ 本地预览服务 ============================ */

static PREVIEW_FLAG: OnceLock<Arc<AtomicBool>> = OnceLock::new();
static PREVIEW_PORT: AtomicU16 = AtomicU16::new(0);

fn mime_of(p: &Path) -> &'static str {
    match p
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default()
        .as_str()
    {
        "html" => "text/html; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "js" => "text/javascript; charset=utf-8",
        "json" => "application/json; charset=utf-8",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "avif" => "image/avif",
        "ico" => "image/x-icon",
        "woff2" => "font/woff2",
        "woff" => "font/woff",
        "ttf" => "font/ttf",
        "txt" => "text/plain; charset=utf-8",
        "xml" => "application/xml",
        _ => "application/octet-stream",
    }
}

fn handle_conn(mut stream: TcpStream, dist: PathBuf) {
    let mut buf = [0u8; 4096];
    let n = stream.read(&mut buf).unwrap_or(0);
    if n == 0 {
        return;
    }
    let req = String::from_utf8_lossy(&buf[..n]);
    let mut path = req
        .lines()
        .next()
        .and_then(|l| l.split_whitespace().nth(1))
        .unwrap_or("/")
        .split('?')
        .next()
        .unwrap_or("/")
        .to_string();
    if path == "/" {
        path = "/index.html".into();
    }
    if !path.ends_with('/') && !path.contains('.') {
        path.push_str("/index.html");
    }
    let decoded = url_decode(&path);
    let mut file = dist.join(decoded.trim_start_matches('/'));
    if !file.starts_with(&dist) {
        file = dist.join("__nope__");
    }
    let (status, body) = match fs::read(&file) {
        Ok(b) => ("200 OK", b),
        Err(_) => match fs::read(dist.join("404.html")) {
            Ok(b) => ("404 Not Found", b),
            Err(_) => ("404 Not Found", b"404".to_vec()),
        },
    };
    let head = format!(
        "HTTP/1.1 {}\r\nContent-Type: {}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n",
        status,
        mime_of(&file),
        body.len()
    );
    let _ = stream.write_all(head.as_bytes());
    let _ = stream.write_all(&body);
    let _ = stream.flush();
}

fn url_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out: Vec<u8> = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            let hex = &s[i + 1..i + 3];
            if let Ok(v) = u8::from_str_radix(hex, 16) {
                out.push(v);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}

#[tauri::command]
pub fn preview_start() -> Result<Value, String> {
    if PREVIEW_PORT.load(Ordering::SeqCst) != 0 {
        if let Some(flag) = PREVIEW_FLAG.get() {
            flag.store(true, Ordering::SeqCst);
        }
        return Ok(json!({ "url": format!("http://localhost:{}/", PREVIEW_PORT.load(Ordering::SeqCst)), "port": PREVIEW_PORT.load(Ordering::SeqCst), "reused": true }));
    }
    let dist = site_root().join("dist");
    if !dist.join("index.html").exists() {
        return Err("还没有 dist/index.html，先点构建".into());
    }
    let flag = Arc::new(AtomicBool::new(true));
    let mut listener = None;
    let mut port = 4321u16;
    for p in 4321..4341u16 {
        if let Ok(l) = TcpListener::bind(("127.0.0.1", p)) {
            listener = Some(l);
            port = p;
            break;
        }
    }
    let listener = listener.ok_or("端口 4321-4340 都被占了")?;
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    let _ = PREVIEW_FLAG.set(flag.clone());
    PREVIEW_PORT.store(port, Ordering::SeqCst);

    let dist2 = dist.clone();
    thread::spawn(move || {
        while flag.load(Ordering::SeqCst) {
            match listener.accept() {
                Ok((stream, _)) => {
                    let d = dist2.clone();
                    thread::spawn(move || handle_conn(stream, d));
                }
                Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    thread::sleep(Duration::from_millis(60));
                }
                Err(_) => break,
            }
        }
    });
    Ok(json!({ "url": format!("http://localhost:{}/", port), "port": port, "reused": false }))
}

#[tauri::command]
pub fn preview_stop() -> bool {
    if let Some(flag) = PREVIEW_FLAG.get() {
        flag.store(false, Ordering::SeqCst);
        PREVIEW_PORT.store(0, Ordering::SeqCst);
        return true;
    }
    false
}

/* ============================ 系统交互 ============================ */

#[tauri::command]
pub fn open_external(url: String) -> bool {
    #[cfg(windows)]
    {
        let mut c = Command::new("cmd");
        c.args(["/C", "start", "", url.as_str()]);
        c.creation_flags_hidden();
        let _ = c.spawn();
    }
    #[cfg(not(windows))]
    {
        let _ = Command::new("open").arg(&url).spawn();
    }
    true
}

#[tauri::command]
pub fn open_path(path: String) -> bool {
    #[cfg(windows)]
    {
        let _ = Command::new("explorer").arg(&path).spawn();
    }
    #[cfg(not(windows))]
    {
        let _ = Command::new("open").arg(&path).spawn();
    }
    true
}

trait HiddenFlags {
    fn creation_flags_hidden(&mut self) -> &mut Self;
}

impl HiddenFlags for Command {
    fn creation_flags_hidden(&mut self) -> &mut Self {
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            self.creation_flags(0x0800_0000);
        }
        self
    }
}

/// 选图片 → 拷进 public/uploads/<时间戳>-<随机>.<ext>
#[tauri::command]
pub fn image_pick() -> Result<Value, String> {
    let script = r#"Add-Type -AssemblyName System.Windows.Forms
$d = New-Object System.Windows.Forms.OpenFileDialog
$d.Title = '选择图片'
$d.Multiselect = $true
$d.Filter = '图片|*.png;*.jpg;*.jpeg;*.gif;*.webp;*.svg;*.avif|所有文件|*.*'
if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { $d.FileNames | ForEach-Object { $_ } }"#;

    let out = Command::new("powershell")
        .args(["-NoProfile", "-STA", "-Command", script])
        .creation_flags_hidden()
        .output()
        .map_err(|e| format!("打不开选择框：{}", e))?;
    let stdout = String::from_utf8_lossy(&out.stdout);
    let picked: Vec<String> = stdout
        .lines()
        .map(|l| l.trim().to_string())
        .filter(|l| !l.is_empty())
        .collect();
    if picked.is_empty() {
        return Ok(json!({ "files": [] }));
    }

    let dir = site_root().join("public").join("uploads");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let mut files = Vec::new();
    for source in picked {
        let src = PathBuf::from(&source);
        let ext = src
            .extension()
            .map(|e| e.to_string_lossy().to_lowercase())
            .unwrap_or_default();
        let name = format!("{}-{:05}.{}", now_ms(), now_ms() % 100000, ext);
        let target = dir.join(&name);
        let copied = fs::copy(&src, &target).is_ok() || {
            // 跨盘或权限问题兜底：读出来再写
            fs::read(&src)
                .and_then(|b| fs::write(&target, b))
                .is_ok()
        };
        if copied {
            files.push(json!({ "path": target.to_string_lossy(), "url": format!("/uploads/{}", name) }));
        }
    }
    Ok(json!({ "files": files }))
}

/* ============================ 评论（D1） ============================ */

fn wrangler_run(args: &[String]) -> Result<(i32, String, String), String> {
    let root = site_root();
    let node = node_exe()?;
    let (exe, full_args) = match wrangler_cli() {
        Some(cli) => {
            let mut v = vec![cli.to_string_lossy().to_string()];
            v.extend(args.iter().cloned());
            (node, v)
        }
        None => {
            let mut v = vec!["wrangler".to_string()];
            v.extend(args.iter().cloned());
            ("npx".to_string(), v)
        }
    };
    let out = Command::new(&exe)
        .args(&full_args)
        .current_dir(&root)
        .creation_flags_hidden()
        .output()
        .map_err(|e| format!("跑不起来 wrangler：{}", e))?;
    Ok((
        out.status.code().unwrap_or(-1),
        String::from_utf8_lossy(&out.stdout).to_string(),
        String::from_utf8_lossy(&out.stderr).to_string(),
    ))
}

fn parse_wrangler_json(text: &str) -> Option<Value> {
    let start = text.find('[')?;
    let end = text.rfind(']')?;
    serde_json::from_str(&text[start..=end]).ok()
}

const D1_DB: &str = "Gblog";

#[tauri::command]
pub fn comments_list() -> Result<Value, String> {
    let sql = "SELECT id, path, name, content, created_at, hidden FROM comments ORDER BY id DESC LIMIT 300";
    let args: Vec<String> = vec![
        "d1".into(),
        "execute".into(),
        D1_DB.into(),
        "--remote".into(),
        "--json".into(),
        "--command".into(),
        sql.into(),
    ];
    let (code, out, err) = wrangler_run(&args)?;
    let data = parse_wrangler_json(&out).or_else(|| parse_wrangler_json(&err));
    let Some(data) = data else {
        let tail: String = format!("{}{}", err, out).trim().chars().rev().take(600).collect::<String>().chars().rev().collect();
        return Ok(json!({ "ok": false, "error": tail, "items": [] }));
    };
    let rows = data
        .as_array()
        .and_then(|a| a.first())
        .and_then(|f| f.get("results"))
        .cloned()
        .unwrap_or_else(|| json!([]));
    let count = rows.as_array().map(|a| a.len()).unwrap_or(0);
    Ok(json!({ "ok": code == 0 || count > 0, "items": rows }))
}

#[tauri::command]
pub fn comments_exec(sql: String) -> Result<Value, String> {
    let args: Vec<String> = vec![
        "d1".into(),
        "execute".into(),
        D1_DB.into(),
        "--remote".into(),
        "--command".into(),
        sql,
    ];
    let (code, out, err) = wrangler_run(&args)?;
    let message: String = format!("{}{}", err, out)
        .trim()
        .chars()
        .rev()
        .take(800)
        .collect::<String>()
        .chars()
        .rev()
        .collect();
    Ok(json!({ "ok": code == 0, "message": message }))
}
