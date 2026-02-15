//! Настройки приложения: пути, устройство вывода, анимации.
//! Windows: %LocalAppData%\Velocity\settings.json; Linux: ~/.local/share/Velocity/settings.json

use serde::{Deserialize, Serialize};

fn settings_path() -> Option<std::path::PathBuf> {
    dirs::data_local_dir().map(|d| d.join("Velocity").join("settings.json"))
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    /// Переопределение папки загрузок (если пусто — Музыка/Velocity или Загрузки/Velocity)
    pub download_dir_override: Option<String>,
    /// ID устройства вывода звука (для setSinkId), пусто = системный по умолчанию
    pub audio_device_id: Option<String>,
    /// Включены ли анимации в интерфейсе
    #[serde(default = "default_true")]
    pub animations_enabled: bool,
    /// Пройден ли quick setup при первом запуске
    #[serde(default)]
    pub first_run_done: bool,
    /// Акцент: "red" | "blue" | "green"
    #[serde(default = "default_accent")]
    pub accent_color: String,
    /// Папка с музыкой из визарда (для скана при первом запуске)
    pub initial_music_folder: Option<String>,
}

fn default_accent() -> String {
    "red".to_string()
}

fn default_true() -> bool {
    true
}

pub fn load() -> AppSettings {
    let path = match settings_path() {
        Some(p) => p,
        None => return AppSettings::default(),
    };
    let data = match std::fs::read_to_string(&path) {
        Ok(s) => s,
        Err(_) => return AppSettings::default(),
    };
    serde_json::from_str(&data).unwrap_or_default()
}

pub fn save(settings: &AppSettings) -> Result<(), String> {
    let path = settings_path().ok_or("Не удалось определить путь к настройкам")?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let data = serde_json::to_string_pretty(settings).map_err(|e| e.to_string())?;
    std::fs::write(&path, data).map_err(|e| e.to_string())
}

/// Папка загрузок: из настроек или по умолчанию (Музыка/Velocity или Загрузки/Velocity).
pub fn download_dir() -> Result<std::path::PathBuf, String> {
    let s = load();
    if let Some(ref dir) = s.download_dir_override {
        let p = std::path::PathBuf::from(dir);
        if p.is_absolute() && (p.is_dir() || std::fs::create_dir_all(&p).is_ok()) {
            return Ok(p);
        }
    }
    dirs::audio_dir()
        .or_else(dirs::download_dir)
        .ok_or_else(|| "Не удалось определить папку".to_string())
        .map(|d| d.join("Velocity"))
}
