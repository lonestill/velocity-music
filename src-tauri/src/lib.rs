mod db;
mod download;
mod scanner;
mod settings;

use db::{Db, Playlist, Track};
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Manager,
};

#[tauri::command]
fn get_tracks(db: tauri::State<Arc<Db>>) -> Result<Vec<Track>, String> {
    db.all_tracks().map_err(|e| e.to_string())
}

#[tauri::command]
fn get_playlists(db: tauri::State<Arc<Db>>) -> Result<Vec<Playlist>, String> {
    db.playlists().map_err(|e| e.to_string())
}

#[tauri::command]
fn get_playlist_tracks(db: tauri::State<Arc<Db>>, playlist_id: i64) -> Result<Vec<Track>, String> {
    db.playlist_tracks(playlist_id).map_err(|e| e.to_string())
}

#[tauri::command]
fn create_playlist(db: tauri::State<Arc<Db>>, name: String) -> Result<i64, String> {
    db.create_playlist(&name).map_err(|e| e.to_string())
}

#[tauri::command]
fn add_track_to_playlist(
    db: tauri::State<Arc<Db>>,
    playlist_id: i64,
    track_id: i64,
    position: i64,
) -> Result<(), String> {
    db.add_track_to_playlist(playlist_id, track_id, position)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn remove_track_from_playlist(
    db: tauri::State<Arc<Db>>,
    playlist_id: i64,
    track_id: i64,
) -> Result<(), String> {
    db.remove_track_from_playlist(playlist_id, track_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_playlist(db: tauri::State<Arc<Db>>, playlist_id: i64) -> Result<(), String> {
    db.delete_playlist(playlist_id).map_err(|e| e.to_string())
}

#[tauri::command]
async fn scan_folder_path(db: tauri::State<'_, Arc<Db>>, path: String) -> Result<usize, String> {
    let path = PathBuf::from(&path);
    if !path.is_dir() {
        return Err("Не является папкой".to_string());
    }
    let db_clone = db.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        scanner::scan_folder(&db_clone, &path).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn check_ytdlp() -> Option<String> {
    download::find_ytdlp().map(|p| p.to_string_lossy().into_owned())
}

#[tauri::command]
fn check_ffmpeg() -> Option<String> {
    download::find_ffmpeg().map(|p| p.to_string_lossy().into_owned())
}

#[tauri::command]
async fn install_ytdlp() -> Result<String, String> {
    let path = download::install_ytdlp().await?;
    Ok(path.to_string_lossy().into_owned())
}

#[tauri::command]
async fn install_ffmpeg() -> Result<String, String> {
    let path = download::install_ffmpeg().await?;
    Ok(path.to_string_lossy().into_owned())
}

/// Install yt-dlp and ffmpeg into app data if missing. Call on first run so the user has everything.
#[tauri::command]
async fn ensure_dependencies() -> Result<(), String> {
    if download::find_ytdlp().is_none() {
        let _ = download::install_ytdlp().await?;
    }
    if download::find_ffmpeg().is_none() {
        #[cfg(windows)]
        {
            let _ = download::install_ffmpeg().await?;
        }
        #[cfg(not(windows))]
        {
            // On non-Windows we don't auto-install ffmpeg; user must install via package manager
        }
    }
    Ok(())
}

#[tauri::command]
async fn download_from_url(
    app: tauri::AppHandle,
    db: tauri::State<'_, Arc<Db>>,
    url: String,
    playlist_id: Option<i64>,
) -> Result<(String, String, String), String> {
    let out_dir = settings::download_dir()?;
    let db_clone = db.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        download::download_with_ytdlp(app, db_clone, url, out_dir, playlist_id)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn get_download_dir() -> Result<String, String> {
    let dir = settings::download_dir()?;
    Ok(dir.to_string_lossy().into_owned())
}

#[tauri::command]
fn get_settings() -> Result<settings::AppSettings, String> {
    Ok(settings::load())
}

#[tauri::command]
fn set_settings(settings: settings::AppSettings) -> Result<(), String> {
    settings::save(&settings)
}

#[tauri::command]
fn refresh_zero_durations(db: tauri::State<Arc<Db>>) -> Result<usize, String> {
    let tracks = db.all_tracks().map_err(|e| e.to_string())?;
    let to_fix: Vec<_> = tracks
        .into_iter()
        .filter(|t| t.duration_secs <= 0.0)
        .collect();
    let mut updated = 0;
    for t in to_fix {
        let path = std::path::Path::new(&t.path);
        if path.exists() {
            let secs = download::duration_secs_for_path(path);
            if secs > 0.0 {
                db.update_track_duration(t.id, secs).map_err(|e| e.to_string())?;
                updated += 1;
            }
        }
    }
    Ok(updated)
}

#[tauri::command]
fn open_download_dir() -> Result<(), String> {
    let dir = settings::download_dir()?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    #[cfg(windows)]
    std::process::Command::new("explorer").arg(&dir).spawn().map_err(|e| e.to_string())?;
    #[cfg(target_os = "macos")]
    std::process::Command::new("open").arg(&dir).spawn().map_err(|e| e.to_string())?;
    #[cfg(not(any(windows, target_os = "macos")))]
    std::process::Command::new("xdg-open").arg(&dir).spawn().map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn remove_duplicate_tracks(db: tauri::State<Arc<Db>>) -> Result<usize, String> {
    db.remove_duplicate_tracks().map_err(|e| e.to_string())
}

pub fn main() {
    let conn = db::init_db().expect("init db");
    let db = Arc::new(db::Db::new(conn));

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .manage(db.clone())
        .invoke_handler(tauri::generate_handler![
            get_tracks,
            get_playlists,
            get_playlist_tracks,
            create_playlist,
            add_track_to_playlist,
            remove_track_from_playlist,
            delete_playlist,
            scan_folder_path,
            check_ytdlp,
            check_ffmpeg,
            install_ytdlp,
            install_ffmpeg,
            ensure_dependencies,
            download_from_url,
            get_download_dir,
            get_settings,
            set_settings,
            refresh_zero_durations,
            open_download_dir,
            remove_duplicate_tracks,
        ])
        .setup(move |app| {
            let quit_i = MenuItem::with_id(app, "quit", "Выход", true, None::<&str>)?;
            let show_i = MenuItem::with_id(app, "show", "Показать", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_i, &quit_i])?;

            let _tray = TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(move |app, event| {
                    if event.id.as_ref() == "quit" {
                        app.exit(0);
                    }
                    if event.id.as_ref() == "show" {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.set_focus();
                        }
                    }
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        if let Some(w) = tray.app_handle().get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.set_focus();
                        }
                    }
                })
                .build(app)?;

            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                window.hide().unwrap();
                api.prevent_close();
            }
        })
        .run(tauri::generate_context!())
        .expect("run tauri");
}
