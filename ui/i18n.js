/* Velocity — многоязычность (ru / en) */

const LANG_KEY = 'velocity-lang';

const translations = {
  ru: {
    appTitle: 'Velocity',
    import: 'Импорт',
    urlPlaceholder: 'YouTube / SoundCloud ссылка',
    download: 'Скачать',
    addFolder: 'Добавить папку',
    library: 'Библиотека',
    playlists: 'Плейлисты',
    newPlaylist: '+ Новый плейлист',
    title: 'Название',
    artist: 'Исполнитель',
    duration: 'Длительность',
    progress: 'Прогресс',
    prev: 'Предыдущий',
    playPause: 'Старт / Пауза',
    next: 'Следующий',
    shuffle: 'Перемешать',
    loop: 'Повтор',
    volume: 'Громкость',
    emptyTracks: 'Добавьте треки по ссылке или выберите папку',
    ytdlpNotFound: 'yt-dlp не найден. Установите для загрузки по ссылке.',
    ffmpegFound: 'ffmpeg: найден',
    ffmpegNotFound: 'ffmpeg не найден. Нужен для загрузки с YouTube. Установите: https://ffmpeg.org',
    installYtdlp: 'Установить yt-dlp',
    installYtdlpConfirm: 'Скачать и установить yt-dlp в папку приложения?',
    installingYtdlp: 'Установка yt-dlp…',
    ytdlpInstalled: 'yt-dlp установлен.',
    enterUrl: 'Введите ссылку YouTube или SoundCloud',
    downloading: 'Загрузка…',
    added: 'Добавлено',
    downloadTarget: 'Куда добавить:',
    downloadToLibraryOnly: 'Только в библиотеку',
    scanning: 'Сканирование…',
    addedTracks: 'Добавлено треков',
    dialogUnavailable: 'Диалог выбора папки недоступен',
    playlistName: 'Название плейлиста',
    newPlaylistDefault: 'Новый плейлист',
    lang: 'Язык',
    show: 'Показать',
    quit: 'Выход',
    loading: 'Загрузка…',
    preparing: 'Подготовка Velocity…',
    downloadDirLabel: 'Папка загрузок:',
    openDownloadDir: 'Открыть папку загрузок',
    settings: 'Настройки',
    settingsPaths: 'Пути',
    settingsAudio: 'Звук',
    settingsAppearance: 'Внешний вид',
    browse: 'Обзор…',
    settingsDownloadDirHint: 'Пустая строка — папка «Музыка» или «Загрузки» / Velocity',
    audioOutput: 'Устройство вывода:',
    audioDefault: 'По умолчанию',
    animationsEnabled: 'Включить анимации',
    save: 'Сохранить',
    refreshDurations: 'Обновить длительности треков с 0:00',
    wizardTitle: 'Быстрая настройка',
    wizardSubtitle: 'Где лежит твоя музыка?',
    wizardDropHint: 'Перетащи папку сюда или нажми «Обзор»',
    wizardFfmpeg: 'Подтянуть ffmpeg автоматически',
    wizardYtdlp: 'Подтянуть yt-dlp автоматически',
    wizardAccent: 'Цвет акцента',
    wizardLetsRock: 'Поехали',
    pasteLink: 'Вставить ссылку YouTube',
    wizardFolderOptional: 'Можно пропустить — по умолчанию будет папка «Музыка / Velocity»',
    addToPlaylist: 'Добавить в плейлист',
    removeFromPlaylist: 'Удалить из плейлиста',
    addedToPlaylist: 'Добавлено в «{name}»',
    importFromLink: 'Импорт по ссылке',
    settingsAddFolderDesc: 'Сканировать папку с MP3 и добавить треки в библиотеку. Один и те же файлы можно раскладывать по разным плейлистам.',
    dependencies: 'Зависимости',
    playlistEmpty: 'пусто',
    tracksCount: 'треков',
    searchPlaceholder: 'Поиск по названию или артисту…',
    removeDuplicates: 'Удалить дубликаты (артист + название)',
    removeDuplicatesConfirm: 'Удалить дубликаты? Для каждой пары «артист + название» останется один трек (первый по id).',
    removeDuplicatesDone: 'Удалено дубликатов: {n}',
  },
  en: {
    appTitle: 'Velocity',
    import: 'Import',
    urlPlaceholder: 'YouTube / SoundCloud link',
    download: 'Download',
    addFolder: 'Add folder',
    library: 'Library',
    playlists: 'Playlists',
    newPlaylist: '+ New playlist',
    title: 'Title',
    artist: 'Artist',
    duration: 'Duration',
    progress: 'Progress',
    prev: 'Previous',
    playPause: 'Play / Pause',
    next: 'Next',
    shuffle: 'Shuffle',
    loop: 'Repeat',
    volume: 'Volume',
    emptyTracks: 'Add tracks via link or choose a folder',
    ytdlpNotFound: 'yt-dlp not found. Install it to download by link.',
    ffmpegFound: 'ffmpeg: found',
    ffmpegNotFound: 'ffmpeg not found. Required for YouTube download. Install: https://ffmpeg.org',
    installYtdlp: 'Install yt-dlp',
    installYtdlpConfirm: 'Download and install yt-dlp to the app folder?',
    installingYtdlp: 'Installing yt-dlp…',
    ytdlpInstalled: 'yt-dlp installed.',
    enterUrl: 'Enter YouTube or SoundCloud link',
    downloading: 'Downloading…',
    added: 'Added',
    downloadTarget: 'Add to:',
    downloadToLibraryOnly: 'Library only',
    scanning: 'Scanning…',
    addedTracks: 'Tracks added',
    dialogUnavailable: 'Folder dialog unavailable',
    playlistName: 'Playlist name',
    newPlaylistDefault: 'New playlist',
    lang: 'Language',
    show: 'Show',
    quit: 'Quit',
    loading: 'Loading…',
    preparing: 'Preparing Velocity…',
    downloadDirLabel: 'Download folder:',
    openDownloadDir: 'Open download folder',
    settings: 'Settings',
    settingsPaths: 'Paths',
    settingsAudio: 'Audio',
    settingsAppearance: 'Appearance',
    browse: 'Browse…',
    settingsDownloadDirHint: 'Leave empty for Music or Downloads / Velocity',
    audioOutput: 'Output device:',
    audioDefault: 'Default',
    animationsEnabled: 'Enable animations',
    save: 'Save',
    refreshDurations: 'Refresh track durations showing 0:00',
    wizardTitle: 'Quick setup',
    wizardSubtitle: 'Where is your music?',
    wizardDropHint: 'Drag a folder here or click Browse',
    wizardFfmpeg: 'Install ffmpeg automatically',
    wizardYtdlp: 'Install yt-dlp automatically',
    wizardAccent: 'Accent color',
    wizardLetsRock: "Let's rock",
    pasteLink: 'Paste YouTube link',
    wizardFolderOptional: 'Optional — default is Music / Velocity',
    addToPlaylist: 'Add to playlist',
    removeFromPlaylist: 'Remove from playlist',
    addedToPlaylist: 'Added to «{name}»',
    importFromLink: 'Import from link',
    settingsAddFolderDesc: 'Scan a folder for MP3s and add tracks to the library. You can organize the same files into different playlists.',
    dependencies: 'Dependencies',
    playlistEmpty: 'empty',
    tracksCount: 'tracks',
    searchPlaceholder: 'Search by title or artist…',
    removeDuplicates: 'Remove duplicates (artist + title)',
    removeDuplicatesConfirm: 'Remove duplicate tracks? For each artist+title pair one track will be kept (lowest id).',
    removeDuplicatesDone: 'Removed duplicates: {n}',
  },
};

function getLang() {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved && translations[saved]) return saved;
  } catch (_) {}
  return 'ru';
}

function setLang(code) {
  if (!translations[code]) return;
  try {
    localStorage.setItem(LANG_KEY, code);
  } catch (_) {}
  document.documentElement.lang = code === 'ru' ? 'ru' : 'en';
  document.documentElement.setAttribute('data-lang', code);
  applyTranslations();
  window.dispatchEvent(new CustomEvent('langchange', { detail: { lang: code } }));
}

function t(key) {
  const lang = getLang();
  return translations[lang][key] ?? translations.ru[key] ?? key;
}

function applyTranslations() {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (!key) return;
    const value = t(key);
    if (el.hasAttribute('data-i18n-placeholder')) el.placeholder = value;
    else if (el.hasAttribute('data-i18n-title')) el.title = value;
    else el.textContent = value;
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key) el.placeholder = t(key);
  });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const key = el.getAttribute('data-i18n-title');
    if (key) el.title = t(key);
  });
  const titleEl = document.querySelector('title');
  if (titleEl) titleEl.textContent = t('appTitle');
}

window.i18n = { getLang, setLang, t, applyTranslations };

(function init() {
  const lang = getLang();
  document.documentElement.lang = lang === 'ru' ? 'ru' : 'en';
  document.documentElement.setAttribute('data-lang', lang);
  applyTranslations();
})();
