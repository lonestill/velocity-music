# Velocity

Десктопный музыкальный плеер для **Windows** и **Linux** на **Rust** и **Tauri 2**.

- Минимальное потребление RAM и CPU
- Локальная база **SQLite** для путей к файлам и метаданных
- **Скачивание по ссылке**: YouTube, SoundCloud (через yt-dlp), MP3 320kbps, обложка и теги
- **Импорт папки**: сканирование локальных аудиофайлов
- Воспроизведение: Play, Pause, Next, Prev, Shuffle, Loop, громкость
- **Глобальные медиа-клавиши** (когда окно не в фокусе)
- Сворачивание в **системный трей** (закрытие — в трей, двойной клик по трею — открыть)

## Требования

- **Rust** (rustup)
- **Node.js** и npm (для `tauri dev` / `tauri build`)
- **yt-dlp** — для загрузки по ссылкам (в PATH или рядом с исполняемым файлом)
- **ffmpeg** — для конвертации в MP3 (в PATH; на Windows можно установить через приложение)

### Linux (дополнительно)

- **Зависимости для сборки и запуска** (Debian/Ubuntu):
  ```bash
  sudo apt install libwebkit2gtk-4.1-0 libgtk-3-0 libappindicator3-1 libssl3
  ```
- **ffmpeg** и **yt-dlp** — установите через пакетный менеджер или вручную:
  ```bash
  sudo apt install ffmpeg
  # yt-dlp: https://github.com/yt-dlp/yt-dlp#installation
  ```

## Сборка и запуск

```bash
# Установка CLI Tauri (один раз)
npm install

# Разработка
npm run dev

# Сборка приложения и установщика
npm run build
```

### Артефакты сборки

- **Windows**
  - Исполняемый файл: `src-tauri/target/release/velocity.exe`
  - **NSIS**: `src-tauri/target/release/bundle/nsis/Velocity_0.1.0_x64-setup.exe`
  - **MSI**: `src-tauri/target/release/bundle/msi/Velocity_0.1.0_x64_*.msi`  
  При первом запуске установщика может потребоваться интернет для загрузки WebView2.

- **Linux** (сборка только на Linux)
  - Исполняемый файл: `src-tauri/target/release/velocity`
  - **AppImage**: `src-tauri/target/release/bundle/appimage/*.AppImage`
  - **Deb**: `src-tauri/target/release/bundle/deb/*.deb`  
  Зависимости (webkit2gtk, gtk3, appindicator) подтягиваются при установке .deb или должны быть установлены в системе для AppImage.

## Иконки

Иконки для установщика и приложения уже сгенерированы в `src-tauri/icons/` из `icon.png`. Чтобы обновить их после изменения логотипа:

```bash
npx tauri icon icon.png
```

## Использование

1. **Загрузка по ссылке** — вставьте ссылку YouTube или SoundCloud, нажмите кнопку загрузки. Файлы сохраняются в папку «Музыка» или «Загрузки» → `Velocity`.
2. **Добавить папку** — выберите папку с MP3/другими аудиофайлами для добавления в библиотеку.
3. **Плейлисты** — «+ Новый плейлист», затем перетаскивание треков или добавление через контекст (при наличии в UI).
4. **Медиа-клавиши** — Play/Pause, Next, Previous работают глобально, если зарегистрированы плагином (при первом запуске может потребоваться разрешение).

## Структура проекта

- `src-tauri/` — Rust (Tauri, SQLite, yt-dlp, сканер папок, трей, плагины)
- `ui/` — фронтенд (HTML/CSS/JS, тёмная тема, список треков, плейлисты, плеер)

- **Данные приложения**
  - Windows: `%LocalAppData%\Velocity\` (library.db, settings.json, папка загрузок yt-dlp).
  - Linux: `~/.local/share/Velocity/` (аналогично).
