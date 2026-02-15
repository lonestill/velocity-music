//! Scan local folders for audio files and import metadata into DB.

use crate::db::Db;
use crate::download;
use id3::{Tag, TagLike};
use std::path::Path;
use walkdir::WalkDir;

const EXTENSIONS: &[&str] = &["mp3", "m4a", "flac", "ogg", "wav", "aac"];

fn is_audio(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|e| EXTENSIONS.contains(&e.to_lowercase().as_str()))
        .unwrap_or(false)
}

fn read_metadata(path: &Path) -> (String, String, f64) {
    let title = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("Unknown")
        .to_string();
    let mut artist = String::from("Unknown");
    let mut duration_secs = 0.0_f64;

    if path.extension().and_then(|e| e.to_str()).map(|e| e.eq_ignore_ascii_case("mp3")) == Some(true) {
        if let Ok(tag) = Tag::read_from_path(path) {
            if let Some(a) = tag.artist() {
                artist = a.to_string();
            }
            if let Some(t) = tag.title() {
                return (t.to_string(), artist, duration_secs);
            }
            if let Some(d) = tag.duration() {
                duration_secs = (d as f64) / 1000.0;
            }
        }
    }

    (title, artist, duration_secs)
}

/// Scan a directory recursively and insert/update tracks in the database.
/// Returns count of added/updated tracks.
pub fn scan_folder(db: &Db, root: &Path) -> Result<usize, Box<dyn std::error::Error + Send + Sync>> {
    let root = root.canonicalize()?;
    let mut count = 0;
    for entry in WalkDir::new(&root).into_iter().filter_map(|e| e.ok()) {
        let path = entry.path();
        if !path.is_file() || !is_audio(path) {
            continue;
        }
        let path_str = path.to_string_lossy().into_owned();
        let (title, artist, mut duration_secs) = read_metadata(path);
        if duration_secs <= 0.0 {
            duration_secs = download::duration_secs_for_path(path);
        }
        db.insert_track(&path_str, &title, &artist, duration_secs, None)?;
        count += 1;
    }
    Ok(count)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;
    fn db() -> Db {
        Db::new(rusqlite::Connection::open_in_memory().unwrap())
    }
}
