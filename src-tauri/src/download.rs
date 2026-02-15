//! Download audio from YouTube/SoundCloud via yt-dlp and write ID3 tags.
//! Supports auto-install of yt-dlp into app data dir (with user consent).
//! Emits download-progress events: { current, total } for UI.

use crate::db::Db;
use id3::TagLike;
use std::io::{BufRead, BufReader};
use std::path::Path;
use std::process::{Command, Stdio};
use std::sync::Arc;
use tauri::{AppHandle, Emitter};

/// Directory where we install yt-dlp if user agrees (e.g. %LocalAppData%\Velocity).
fn ytdlp_install_dir() -> Option<std::path::PathBuf> {
    dirs::data_local_dir().map(|d| d.join("Velocity"))
}

#[cfg(windows)]
const YTDLP_FILENAME: &str = "yt-dlp.exe";
#[cfg(not(windows))]
const YTDLP_FILENAME: &str = "yt-dlp";

/// Directory for our ffmpeg install (e.g. %LocalAppData%\Velocity\ffmpeg\bin).
fn ffmpeg_install_dir() -> Option<std::path::PathBuf> {
    dirs::data_local_dir().map(|d| d.join("Velocity").join("ffmpeg").join("bin"))
}

/// Detect ffmpeg (required for MP3 conversion). Returns path to ffmpeg binary.
/// First checks our install dir, then PATH.
pub fn find_ffmpeg() -> Option<std::path::PathBuf> {
    // 1) Our install dir (auto-installed or user-installed via app)
    if let Some(dir) = ffmpeg_install_dir() {
        let exe = dir.join(ffmpeg_exe_name());
        if exe.is_file() {
            return Some(exe);
        }
    }
    // 2) PATH
    #[cfg(windows)]
    {
        which::which("ffmpeg.exe").ok().or_else(|| which::which("ffmpeg").ok())
    }
    #[cfg(not(windows))]
    {
        which::which("ffmpeg").ok()
    }
}

#[cfg(windows)]
fn ffmpeg_exe_name() -> &'static str {
    "ffmpeg.exe"
}
#[cfg(not(windows))]
fn ffmpeg_exe_name() -> &'static str {
    "ffmpeg"
}

/// Detect a JS runtime for yt-dlp (node or deno). Returns runtime name for --js-runtimes.
fn find_js_runtime() -> Option<String> {
    if which::which("node").is_ok() {
        return Some("node".to_string());
    }
    if which::which("deno").is_ok() {
        return Some("deno".to_string());
    }
    #[cfg(windows)]
    {
        if which::which("node.exe").is_ok() {
            return Some("node".to_string());
        }
        if which::which("deno.exe").is_ok() {
            return Some("deno".to_string());
        }
    }
    None
}

/// Detect yt-dlp binary: installed by us, next to exe, or in PATH.
pub fn find_ytdlp() -> Option<std::path::PathBuf> {
    // 1) Our install dir (user chose "Install yt-dlp")
    if let Some(dir) = ytdlp_install_dir() {
        let exe = dir.join(YTDLP_FILENAME);
        if exe.is_file() {
            return Some(exe);
        }
    }
    #[cfg(windows)]
    {
        // 2) Same directory as exe
        if let Ok(exe) = std::env::current_exe() {
            if let Some(dir) = exe.parent() {
                let local = dir.join("yt-dlp.exe");
                if local.is_file() {
                    return Some(local);
                }
            }
        }
        // 3) PATH
        which::which("yt-dlp.exe").ok().or_else(|| which::which("yt-dlp").ok())
    }
    #[cfg(not(windows))]
    {
        // 2) Same directory as executable (AppImage / portable)
        if let Ok(exe) = std::env::current_exe() {
            if let Some(dir) = exe.parent() {
                let local = dir.join("yt-dlp");
                if local.is_file() {
                    return Some(local);
                }
            }
        }
        // 3) PATH
        which::which("yt-dlp").ok()
    }
}

/// Download latest yt-dlp from GitHub releases and save to app data dir.
/// Call only after user confirmation.
pub async fn install_ytdlp() -> Result<std::path::PathBuf, String> {
    let dir = ytdlp_install_dir().ok_or_else(|| "Cannot determine install directory".to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let dest = dir.join(YTDLP_FILENAME);

    let api_url = "https://api.github.com/repos/yt-dlp/yt-dlp/releases/latest";
    let client = reqwest::Client::builder()
        .user_agent("Velocity/1.0")
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client
        .get(api_url)
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("GitHub API error: {}", resp.status()));
    }

    let json: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
    let assets = json
        .get("assets")
        .and_then(|a| a.as_array())
        .ok_or("Invalid GitHub release response")?;

    let download_url = assets
        .iter()
        .find(|a| {
            a.get("name")
                .and_then(|n| n.as_str())
                .map(|n| n == YTDLP_FILENAME)
                .unwrap_or(false)
        })
        .and_then(|a| a.get("browser_download_url").and_then(|u| u.as_str()))
        .ok_or_else(|| format!("{} not found in release assets", YTDLP_FILENAME))?;

    let bytes = client
        .get(download_url)
        .send()
        .await
        .map_err(|e| e.to_string())?
        .bytes()
        .await
        .map_err(|e| e.to_string())?;

    std::fs::write(&dest, &bytes).map_err(|e| e.to_string())?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let mut perms = std::fs::metadata(&dest).map_err(|e| e.to_string())?.permissions();
        perms.set_mode(0o755);
        std::fs::set_permissions(&dest, perms).map_err(|e| e.to_string())?;
    }
    Ok(dest)
}

#[cfg(windows)]
/// Sync extraction of ffmpeg/ffprobe from zip bytes into bin_dir. Runs in spawn_blocking to avoid freezing UI.
fn extract_ffmpeg_bin_from_zip(bytes: &[u8], bin_dir: &std::path::Path) -> Result<std::path::PathBuf, String> {
    use std::io::Read;

    std::fs::create_dir_all(bin_dir).map_err(|e| e.to_string())?;
    let mut archive = zip::ZipArchive::new(std::io::Cursor::new(bytes))
        .map_err(|e| e.to_string())?;

    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(|e| e.to_string())?;
        let name = entry.name().to_string();
        let name_lower = name.replace('\\', "/");
        if !name_lower.contains("/bin/ffmpeg.exe") && !name_lower.contains("/bin/ffprobe.exe") {
            continue;
        }
        let file_name = entry
            .name()
            .split(&['/', '\\'])
            .last()
            .unwrap_or("");
        if file_name.is_empty() || entry.is_dir() {
            continue;
        }
        let dest_path = bin_dir.join(file_name);
        let mut buf = Vec::new();
        entry.read_to_end(&mut buf).map_err(|e| e.to_string())?;
        std::fs::write(&dest_path, &buf).map_err(|e| e.to_string())?;
    }

    let ffmpeg_exe = bin_dir.join("ffmpeg.exe");
    if !ffmpeg_exe.is_file() {
        return Err("ffmpeg.exe not found in archive".to_string());
    }
    Ok(ffmpeg_exe)
}

#[cfg(windows)]
/// Download FFmpeg (BtbN win64-gpl) and extract to app data so find_ffmpeg() finds it.
pub async fn install_ffmpeg() -> Result<std::path::PathBuf, String> {
    let base_dir = dirs::data_local_dir()
        .ok_or_else(|| "Cannot determine install directory".to_string())?
        .join("Velocity");
    let bin_dir = base_dir.join("ffmpeg").join("bin");

    let api_url = "https://api.github.com/repos/BtbN/FFmpeg-Builds/releases/latest";
    let client = reqwest::Client::builder()
        .user_agent("Velocity/1.0")
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client
        .get(api_url)
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("GitHub API error: {}", resp.status()));
    }

    let json: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
    let assets = json
        .get("assets")
        .and_then(|a| a.as_array())
        .ok_or("Invalid GitHub release response")?;

    let download_url = assets
        .iter()
        .find(|a| {
            a.get("name")
                .and_then(|n| n.as_str())
                .map(|n| n.contains("win64-gpl") && n.ends_with(".zip") && !n.contains("shared"))
                .unwrap_or(false)
        })
        .or_else(|| {
            assets.iter().find(|a| {
                a.get("name")
                    .and_then(|n| n.as_str())
                    .map(|n| n.contains("win64-gpl") && n.ends_with(".zip"))
                    .unwrap_or(false)
            })
        })
        .and_then(|a| a.get("browser_download_url").and_then(|u| u.as_str()))
        .ok_or("No win64-gpl zip found in release")?;

    let bytes = client
        .get(download_url)
        .send()
        .await
        .map_err(|e| e.to_string())?
        .bytes()
        .await
        .map_err(|e| e.to_string())?;

    let bytes_vec = bytes.to_vec();
    let result = tauri::async_runtime::spawn_blocking(move || {
        extract_ffmpeg_bin_from_zip(&bytes_vec, &bin_dir)
    })
    .await
    .map_err(|e| e.to_string())?;
    result
}

#[cfg(not(windows))]
pub async fn install_ffmpeg() -> Result<std::path::PathBuf, String> {
    Err("Auto-install ffmpeg is supported only on Windows. Install ffmpeg via your package manager.".to_string())
}

/// Get number of items (1 for single video, N for playlist). Uses yt-dlp -s -J --flat-playlist.
fn get_playlist_count(ytdlp: &std::path::Path, url: &str) -> u32 {
    let out = Command::new(ytdlp)
        .args(["-s", "-J", "--flat-playlist", "--no-warnings", url])
        .output();
    let out = match out {
        Ok(o) if o.status.success() => o,
        _ => return 1,
    };
    let json: serde_json::Value = match serde_json::from_slice(&out.stdout) {
        Ok(j) => j,
        _ => return 1,
    };
    if let Some(n) = json.get("playlist_count").and_then(|v| v.as_u64()) {
        return n as u32;
    }
    if let Some(arr) = json.get("entries").and_then(|v| v.as_array()) {
        let len = arr.len() as u32;
        if len > 0 {
            return len;
        }
    }
    1
}

fn emit_progress(app: &AppHandle, current: u32, total: u32, percent: Option<f64>) {
    let payload = serde_json::json!({ "current": current, "total": total, "percent": percent });
    let _ = app.emit("download-progress", payload);
}

/// Download from URL with yt-dlp into `out_dir`, then add/update track(s) in DB.
/// If `playlist_id` is Some, each new track is also added to that playlist.
/// Emits download-progress events. Returns (path_or_empty, title, artist) — for playlist returns ("", "Playlist", "N tracks").
pub fn download_with_ytdlp(
    app: AppHandle,
    db: Arc<Db>,
    url: String,
    out_dir: std::path::PathBuf,
    playlist_id: Option<i64>,
) -> Result<(String, String, String), String> {
    let ytdlp = find_ytdlp().ok_or_else(|| "yt-dlp не найден. Установите yt-dlp (кнопка «Установить yt-dlp» или добавьте в PATH).".to_string())?;

    let ffmpeg = find_ffmpeg().ok_or_else(|| {
        "ffmpeg не найден. Установите ffmpeg для конвертации в MP3: https://ffmpeg.org/download.html — добавьте ffmpeg в PATH или поместите рядом с программой.".to_string()
    })?;

    std::fs::create_dir_all(&out_dir).map_err(|e| e.to_string())?;

    let total = get_playlist_count(&ytdlp, &url);
    emit_progress(&app, 0, total, None);

    let mut cmd = Command::new(&ytdlp);
    if total <= 1 {
        cmd.arg("--no-playlist");
    }
    cmd.arg("-x")
        .arg("--audio-format")
        .arg("mp3")
        .arg("--audio-quality")
        .arg("320K")
        .arg("--add-metadata")
        .arg("--embed-thumbnail")
        .arg("--convert-thumbnails")
        .arg("jpg")
        .arg("--ffmpeg-location");
    if let Some(ffmpeg_dir) = ffmpeg.parent() {
        cmd.arg(ffmpeg_dir);
    } else {
        cmd.arg(&ffmpeg);
    }
    if let Some(runtime) = find_js_runtime() {
        cmd.arg("--js-runtimes").arg(runtime);
    }
    let output_template = if total > 1 {
        "%(playlist_index)s - %(title)s.%(ext)s"
    } else {
        "%(title)s.%(ext)s"
    };
    cmd.arg("-o")
        .arg(out_dir.join(output_template))
        .arg(&url)
        .current_dir(&out_dir)
        .stdout(Stdio::null())
        .stderr(Stdio::piped());

    let existing_mp3: std::collections::HashSet<_> = std::fs::read_dir(&out_dir)
        .map_err(|e| e.to_string())?
        .filter_map(|e| e.ok())
        .map(|e| e.path())
        .filter(|p| p.extension().map(|x| x == "mp3") == Some(true))
        .filter_map(|p| p.canonicalize().ok())
        .collect();
    let run_start = std::time::SystemTime::now();

    let mut child = cmd.spawn().map_err(|e| e.to_string())?;
    let stderr = child.stderr.take().ok_or("No stderr")?;
    let reader = BufReader::new(stderr);
    let mut current: u32 = 0;

    for line in reader.lines().filter_map(|l| l.ok()) {
        if total > 1 {
            if line.contains("Downloading item ") && line.contains(" of ") {
                if let Some((a, _total_m)) = parse_downloading_item(&line) {
                    current = a;
                    emit_progress(&app, current, total, None);
                }
            } else if line.contains("[download] 100%") || line.contains("[download] 100.0%") {
                current = current.saturating_add(1).min(total);
                emit_progress(&app, current, total, None);
            }
        } else {
            if line.contains("[download] 100%") || line.contains("[download] 100.0%") {
                emit_progress(&app, 1, 1, Some(100.0));
                break;
            }
            if let Some(pct) = parse_download_percent(&line) {
                emit_progress(&app, 0, 1, Some(pct));
            }
        }
    }

    let status = child.wait().map_err(|e| e.to_string())?;
    if !status.success() {
        return Err("yt-dlp завершился с ошибкой.".to_string());
    }

    let new_mp3s: Vec<_> = std::fs::read_dir(&out_dir)
        .map_err(|e| e.to_string())?
        .filter_map(|e| e.ok())
        .map(|e| e.path())
        .filter(|p| p.extension().map(|x| x == "mp3") == Some(true))
        .filter(|p| {
            let canonical = p.canonicalize().unwrap_or(p.clone());
            let is_new = !existing_mp3.contains(&canonical);
            let modified = std::fs::metadata(p)
                .and_then(|m| m.modified())
                .map(|t| t > run_start)
                .unwrap_or(false);
            is_new || modified
        })
        .collect();

    if new_mp3s.is_empty() {
        return Err("Файл MP3 не создан. Проверьте ссылку и повторите.".to_string());
    }

    let mut last_path = String::new();
    let mut last_title = String::new();
    let mut last_artist = String::new();
    for path in &new_mp3s {
        let path_str = path.to_string_lossy().into_owned();
        let (title, artist) = read_id3_after_download(path);
        let duration = get_duration_secs(path);
        if let Ok(track_id) = db.insert_track(&path_str, &title, &artist, duration, None) {
            last_path = path_str;
            last_title = title;
            last_artist = artist;
            if let Some(pid) = playlist_id {
                let position = db
                    .playlist_tracks(pid)
                    .map(|v| v.len() as i64)
                    .unwrap_or(0);
                let _ = db.add_track_to_playlist(pid, track_id, position);
            }
        }
    }

    if total > 1 {
        emit_progress(&app, total, total, Some(100.0));
        Ok((
            String::new(),
            "Playlist".to_string(),
            format!("{} tracks", new_mp3s.len()),
        ))
    } else {
        Ok((last_path, last_title, last_artist))
    }
}

fn parse_downloading_item(line: &str) -> Option<(u32, u32)> {
    let start = line.find("Downloading item ")?.saturating_add("Downloading item ".len());
    let rest = line.get(start..)?;
    let space = rest.find(' ')?;
    let n: u32 = rest.get(..space)?.trim().parse().ok()?;
    let of_rest = rest.get(space..)?;
    let after_of = of_rest.find(" of ")?.saturating_add(" of ".len());
    let rest2 = of_rest.get(after_of..)?;
    let end = rest2.find(' ').unwrap_or(rest2.len());
    let m: u32 = rest2.get(..end)?.trim().parse().ok()?;
    Some((n, m))
}

fn parse_download_percent(line: &str) -> Option<f64> {
    if !line.contains("[download]") || !line.contains('%') {
        return None;
    }
    let pct_pos = line.find('%')?;
    let before = line.get(..pct_pos)?;
    let mut end = before.len();
    while end > 0 {
        let c = before.chars().nth(end - 1)?;
        if c.is_ascii_digit() || c == '.' {
            end -= 1;
        } else {
            break;
        }
    }
    let num_str = before.get(end..)?.trim();
    num_str.parse::<f64>().ok().filter(|&x| x >= 0.0 && x <= 100.0)
}

fn read_id3_after_download(path: &Path) -> (String, String) {
    let tag = id3::Tag::read_from_path(path).ok();
    let title = tag
        .as_ref()
        .and_then(|t| t.title().map(String::from))
        .unwrap_or_else(|| path.file_stem().and_then(|s| s.to_str()).unwrap_or("Unknown").to_string());
    let artist = tag
        .as_ref()
        .and_then(|t| t.artist().map(String::from))
        .unwrap_or_else(|| "Unknown".to_string());
    (title, artist)
}

/// Публичная обёртка для сканера и др.: длительность по пути (ID3 + ffprobe при 0).
pub fn duration_secs_for_path(path: &Path) -> f64 {
    get_duration_secs(path)
}

/// Длительность в секундах: сначала из ID3 (TLEN), если 0 — через ffprobe по файлу.
fn get_duration_secs(path: &Path) -> f64 {
    let from_id3 = id3::Tag::read_from_path(path)
        .ok()
        .and_then(|t| t.duration())
        .map(|d| (d as f64) / 1000.0)
        .unwrap_or(0.0);
    if from_id3 > 0.0 {
        return from_id3;
    }
    // yt-dlp/ffmpeg не всегда пишут TLEN в ID3 — получаем длительность через ffprobe
    get_duration_secs_via_ffprobe(path).unwrap_or(0.0)
}

fn get_duration_secs_via_ffprobe(path: &Path) -> Option<f64> {
    let ffmpeg_path = find_ffmpeg()?;
    let ffprobe = ffmpeg_path.parent()?.join(ffprobe_name());
    if !ffprobe.is_file() {
        return None;
    }
    let out = Command::new(&ffprobe)
        .args([
            "-v", "error", "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1",
        ])
        .arg(path)
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let s = String::from_utf8_lossy(&out.stdout);
    s.trim().parse::<f64>().ok().filter(|&x| x > 0.0)
}

#[cfg(windows)]
fn ffprobe_name() -> &'static str {
    "ffprobe.exe"
}
#[cfg(not(windows))]
fn ffprobe_name() -> &'static str {
    "ffprobe"
}
