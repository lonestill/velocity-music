/* Velocity — фронтенд: воспроизведение, библиотека, плейлисты, i18n, глобальные клавиши */

(function () {
  const core = window.__TAURI__?.core;
  const dialog = window.__TAURI__?.dialog;
  const globalShortcut = window.__TAURI__?.plugin?.globalShortcut || window.__TAURI__?.globalShortcut;
  const t = window.i18n ? window.i18n.t.bind(window.i18n) : (k) => k;

  if (!core) {
    console.error('Tauri API not available');
    return;
  }

  const invoke = core.invoke;
  const convertFileSrc = core.convertFileSrc || (() => (path) => path);

  const audio = document.getElementById('audio');
  const trackListEl = document.getElementById('trackList');
  const playlistListEl = document.getElementById('playlistList');
  const urlInput = document.getElementById('urlInput');
  const downloadBtn = document.getElementById('downloadBtn');
  const addFolderBtn = document.getElementById('addFolderBtn');
  const newPlaylistBtn = document.getElementById('newPlaylistBtn');
  const ytdlpStatus = document.getElementById('ytdlpStatus');
  const ytdlpStatusDeps = document.getElementById('ytdlpStatusDeps');
  const ffmpegStatus = document.getElementById('ffmpegStatus');
  const openDownloadDirBtn = document.getElementById('openDownloadDirBtn');
  const refreshDurationsBtn = document.getElementById('refreshDurationsBtn');
  const ytdlpInstallWrap = document.getElementById('ytdlpInstallWrap');
  const installYtdlpBtn = document.getElementById('installYtdlpBtn');
  const progressInput = document.getElementById('progress');
  const volumeInput = document.getElementById('volume');
  const timeCurrent = document.getElementById('timeCurrent');
  const timeTotal = document.getElementById('timeTotal');
  const btnPlay = document.getElementById('btnPlay');
  const btnPrev = document.getElementById('btnPrev');
  const btnNext = document.getElementById('btnNext');
  const btnShuffle = document.getElementById('btnShuffle');
  const btnLoop = document.getElementById('btnLoop');
  const trackListWrap = document.getElementById('trackListWrap');
  const trackListLoading = document.getElementById('trackListLoading');
  const trackListSkeleton = document.getElementById('trackListSkeleton');
  const trackTable = document.getElementById('trackTable');
  const globalLoading = document.getElementById('globalLoading');
  const globalLoadingText = document.getElementById('globalLoadingText');
  const settingsView = document.getElementById('settingsView');
  const settingsDownloadDir = document.getElementById('settingsDownloadDir');
  const settingsBrowseDownloadDir = document.getElementById('settingsBrowseDownloadDir');
  const settingsAudioDevice = document.getElementById('settingsAudioDevice');
  const settingsAnimations = document.getElementById('settingsAnimations');
  const settingsSaveBtn = document.getElementById('settingsSaveBtn');
  const sidebarCollapseBtn = document.getElementById('sidebarCollapseBtn');
  const sidebarEl = document.getElementById('sidebar');
  const viewGridBtn = document.getElementById('viewGridBtn');
  const viewTableBtn = document.getElementById('viewTableBtn');
  const searchInput = document.getElementById('searchInput');
  const libraryEmpty = document.getElementById('libraryEmpty');
  const libraryGrid = document.getElementById('libraryGrid');
  const libraryTableWrap = document.getElementById('libraryTableWrap');
  const emptyAddLinkBtn = document.getElementById('emptyAddLinkBtn');
  const emptyAddFolderBtn = document.getElementById('emptyAddFolderBtn');
  const sidebarDownloadProgress = document.getElementById('sidebarDownloadProgress');
  const removeDuplicatesBtn = document.getElementById('removeDuplicatesBtn');
  const trackContextMenu = document.getElementById('trackContextMenu');
  const trackContextMenuAdd = document.getElementById('trackContextMenuAdd');
  const trackContextMenuPlaylists = document.getElementById('trackContextMenuPlaylists');
  const trackContextMenuRemove = document.getElementById('trackContextMenuRemove');
  const sidebarDownloadProgressText = document.getElementById('sidebarDownloadProgressText');
  const downloadTargetPlaylist = document.getElementById('downloadTargetPlaylist');

  let tracks = [];
  let playlists = [];
  let currentView = 'library';
  let currentPlaylistId = null;
  let libraryView = 'grid';
  let searchQuery = '';
  let currentIndex = -1;
  let shuffle = false;
  let loop = false;
  let order = [];
  let currentSettings = { animationsEnabled: true, audioDeviceId: null };

  function formatTime(secs) {
    if (secs == null || isNaN(secs)) return '0:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function getDisplayTracks() {
    if (currentView === 'library') return tracks;
    if (currentPlaylistId != null) {
      const pl = playlists.find(p => p.id === currentPlaylistId);
      if (!pl) return tracks;
      return getPlaylistTracksSync(pl.id) || [];
    }
    return tracks;
  }

  let playlistTracksCache = {};
  function getPlaylistTracksSync(playlistId) {
    return playlistTracksCache[playlistId] || [];
  }

  function setPlayPauseIcon(playing) {
    if (!btnPlay) return;
    const playSpan = btnPlay.querySelector('.icon-play');
    const pauseSpan = btnPlay.querySelector('.icon-pause');
    if (playSpan) playSpan.hidden = !!playing;
    if (pauseSpan) pauseSpan.hidden = !playing;
  }

  function showTrackListLoading(show) {
    if (trackListLoading) trackListLoading.hidden = !show;
    if (trackTable) trackTable.style.visibility = show ? 'hidden' : '';
  }

  function showGlobalLoading(show, text) {
    if (globalLoading) globalLoading.hidden = !show;
    if (globalLoadingText && text) globalLoadingText.textContent = text;
  }

  function loadTracks() {
    showTrackListLoading(true);
    invoke('get_tracks').then(list => {
      tracks = list || [];
      renderTrackList();
    }).catch(console.error).finally(() => showTrackListLoading(false));
  }

  function loadPlaylists() {
    invoke('get_playlists').then(list => {
      playlists = list || [];
      renderPlaylistList();
      populateDownloadTargetPlaylist();
    }).catch(console.error);
  }

  function loadPlaylistTracks(playlistId) {
    return invoke('get_playlist_tracks', { playlist_id: playlistId }).then(list => {
      playlistTracksCache[playlistId] = list || [];
      return playlistTracksCache[playlistId];
    });
  }

  function populateDownloadTargetPlaylist() {
    if (!downloadTargetPlaylist) return;
    const current = downloadTargetPlaylist.value;
    downloadTargetPlaylist.innerHTML = '<option value="">' + escapeHtml(t('downloadToLibraryOnly')) + '</option>';
    playlists.forEach(pl => {
      const opt = document.createElement('option');
      opt.value = String(pl.id);
      opt.textContent = pl.name;
      downloadTargetPlaylist.appendChild(opt);
    });
    if (current && playlists.some(p => String(p.id) === current)) downloadTargetPlaylist.value = current;
  }

  const nowPlayingTitleEl = document.getElementById('nowPlayingTitle');
  const nowPlayingArtistEl = document.getElementById('nowPlayingArtist');
  const contentTitleEl = document.getElementById('contentTitle');

  function updateNowPlaying(track) {
    if (nowPlayingTitleEl) nowPlayingTitleEl.textContent = track ? track.title : '—';
    if (nowPlayingArtistEl) nowPlayingArtistEl.textContent = track ? track.artist : '—';
  }

  function updateContentTitle() {
    if (!contentTitleEl) return;
    if (currentView === 'settings') {
      contentTitleEl.textContent = t('settings');
      return;
    }
    if (currentView === 'library') contentTitleEl.textContent = t('library');
    else if (currentPlaylistId != null) {
      const pl = playlists.find(p => p.id === currentPlaylistId);
      contentTitleEl.textContent = pl ? pl.name : t('library');
    } else contentTitleEl.textContent = t('library');
  }

  function renderTrackList() {
    const list = currentView === 'library' ? tracks : getPlaylistTracksSync(currentPlaylistId) || [];
    const playingId = list[currentIndex]?.id;
    const q = (searchQuery || '').trim().toLowerCase();
    const display = q
      ? list.filter(t => (t.title && t.title.toLowerCase().includes(q)) || (t.artist && t.artist.toLowerCase().includes(q)))
      : list;
    currentIndex = playingId != null ? display.findIndex(t => t.id === playingId) : -1;
    if (currentIndex < 0) currentIndex = -1;
    order = display.map((_, i) => i);
    const isEmpty = display.length === 0;
    if (libraryEmpty) {
      libraryEmpty.hidden = !isEmpty;
      libraryEmpty.style.display = isEmpty ? '' : 'none';
    }
    const showGrid = !isEmpty && libraryView === 'grid';
    const showTable = !isEmpty && libraryView === 'table';
    if (libraryGrid) {
      libraryGrid.hidden = !showGrid;
      libraryGrid.style.display = showGrid ? 'grid' : 'none';
      if (showGrid) {
        libraryGrid.innerHTML = display.map((tr, i) => `
          <button type="button" class="library-grid-card ${currentIndex === i ? 'playing' : ''}" data-index="${i}" data-id="${tr.id}">
            <div class="library-grid-card-art"><svg class="icon"><use href="#icon-music"/></svg></div>
            <div class="library-grid-card-info">
              <div class="library-grid-card-title">${escapeHtml(tr.title)}</div>
              <div class="library-grid-card-artist">${escapeHtml(tr.artist)}</div>
            </div>
          </button>`).join('');
        libraryGrid.querySelectorAll('.library-grid-card').forEach(card => {
          card.addEventListener('click', () => playTrack(parseInt(card.dataset.index, 10)));
        });
      }
    }
    if (libraryTableWrap) {
      libraryTableWrap.hidden = !showTable;
      libraryTableWrap.style.display = showTable ? 'block' : 'none';
    }
    if (trackListEl) {
      trackListEl.innerHTML = display.length === 0
        ? ''
        : display.map((tr, i) => `
          <tr data-index="${i}" data-id="${tr.id}">
            <td class="col-num">${i + 1}</td>
            <td class="track-title">${escapeHtml(tr.title)}</td>
            <td>${escapeHtml(tr.artist)}</td>
            <td class="col-duration">${formatTime(tr.duration_secs)}</td>
          </tr>`).join('');
    }
    updateTimeTotal();
    updateContentTitle();
  }

  function escapeHtml(s) {
    const div = document.createElement('div');
    div.textContent = s;
    return div.innerHTML;
  }

  function renderPlaylistList() {
    if (!playlistListEl) return;
    playlistListEl.innerHTML = playlists.map(p => {
      const count = playlistTracksCache[p.id] ? playlistTracksCache[p.id].length : null;
      const countStr = count !== null ? (count === 0 ? t('playlistEmpty') : (count + ' ' + t('tracksCount'))) : '';
      return `
        <button type="button" class="playlist-item ${currentPlaylistId === p.id ? 'active' : ''}" data-playlist-id="${p.id}" role="listitem">
          <span class="playlist-item-icon" aria-hidden="true"><svg class="icon"><use href="#icon-library"/></svg></span>
          <span class="playlist-item-name">${escapeHtml(p.name)}</span>
          ${countStr ? `<span class="playlist-item-count">${countStr}</span>` : ''}
        </button>`;
    }).join('');
    playlistListEl.querySelectorAll('.playlist-item').forEach(btn => {
      btn.addEventListener('click', () => selectPlaylist(Number(btn.dataset.playlistId)));
    });
  }

  function selectView(view) {
    currentView = view;
    currentPlaylistId = null;
    document.querySelectorAll('.sidebar .nav-item[data-view]').forEach(el => el.classList.toggle('active', el.dataset.view === view));
    const showSettings = view === 'settings';
    if (trackListWrap) {
      trackListWrap.hidden = showSettings;
      trackListWrap.style.display = showSettings ? 'none' : '';
    }
    if (settingsView) {
      settingsView.hidden = !showSettings;
      settingsView.style.display = showSettings ? 'flex' : 'none';
    }
    if (view === 'library') {
      renderTrackList();
    }
    if (view === 'settings') {
      loadSettingsForm();
      populateAudioDevices();
      switchSettingsTab('import');
    }
    updateContentTitle();
  }

  function switchSettingsTab(tabId) {
    document.querySelectorAll('.settings-tabs .settings-tab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tabId);
    });
    document.querySelectorAll('.settings-tab-panel').forEach(panel => {
      const show = panel.dataset.tab === tabId;
      panel.classList.toggle('active', show);
      panel.hidden = !show;
    });
  }

  function selectPlaylist(playlistId) {
    currentPlaylistId = playlistId;
    currentView = null;
    if (trackListWrap) {
      trackListWrap.hidden = false;
      trackListWrap.style.display = '';
    }
    if (settingsView) {
      settingsView.hidden = true;
      settingsView.style.display = 'none';
    }
    document.querySelectorAll('.sidebar .nav-item[data-view]').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.playlist-list .playlist-item').forEach(el => el.classList.toggle('active', Number(el.dataset.playlistId) === playlistId));
    loadPlaylistTracks(playlistId).then(() => {
      renderTrackList();
      renderPlaylistList();
    }).catch(console.error);
  }

  function updateTimeTotal() {
    const list = getDisplayTracks();
    const idx = currentIndex >= 0 && currentIndex < list.length ? currentIndex : 0;
    const t = list[idx];
    timeTotal.textContent = t ? formatTime(t.duration_secs) : '0:00';
  }

  function setPlayingRow() {
    if (trackListEl) trackListEl.querySelectorAll('tr').forEach(row => row.classList.toggle('playing', Number(row.dataset.index) === currentIndex));
    if (libraryGrid) libraryGrid.querySelectorAll('.library-grid-card').forEach(card => card.classList.toggle('playing', Number(card.dataset.index) === currentIndex));
  }

  function playTrack(index) {
    const list = getDisplayTracks();
    if (index < 0 || index >= list.length) return;
    currentIndex = index;
    const track = list[index];
    const path = track.path;
    const url = convertFileSrc(path);
    audio.src = url;
    if (currentSettings.audioDeviceId && typeof audio.setSinkId === 'function') {
      audio.setSinkId(currentSettings.audioDeviceId).catch(() => {});
    }
    audio.play().catch(console.error);
    setPlayPauseIcon(true);
    setPlayingRow();
    updateTimeTotal();
    updateNowPlaying(track);
  }

  function getNextIndex() {
    const list = getDisplayTracks();
    if (list.length === 0) return -1;
    if (shuffle) {
      const next = Math.floor(Math.random() * list.length);
      return next;
    }
    if (currentIndex + 1 >= list.length) return loop ? 0 : -1;
    return currentIndex + 1;
  }

  function getPrevIndex() {
    const list = getDisplayTracks();
    if (list.length === 0) return -1;
    if (audio.currentTime > 2) return currentIndex;
    if (currentIndex <= 0) return loop ? list.length - 1 : 0;
    return currentIndex - 1;
  }

  function onEnded() {
    const next = getNextIndex();
    if (next >= 0) playTrack(next);
    else {
      setPlayPauseIcon(false);
      currentIndex = -1;
      setPlayingRow();
      updateNowPlaying(null);
    }
  }

  audio.addEventListener('ended', onEnded);
  audio.addEventListener('timeupdate', () => {
    timeCurrent.textContent = formatTime(audio.currentTime);
    const pct = audio.duration ? (audio.currentTime / audio.duration) * 100 : 0;
    progressInput.value = pct;
  });
  audio.addEventListener('loadedmetadata', () => {
    timeTotal.textContent = formatTime(audio.duration);
  });

  progressInput.addEventListener('input', () => {
    const pct = Number(progressInput.value);
    if (audio.duration) audio.currentTime = (pct / 100) * audio.duration;
  });

  volumeInput.addEventListener('input', () => {
    const v = Number(volumeInput.value) / 100;
    audio.volume = v;
  });
  audio.volume = Number(volumeInput.value) / 100;

  btnPlay.addEventListener('click', () => {
    if (audio.paused) {
      if (currentIndex >= 0) {
        audio.play();
        updateNowPlaying(getDisplayTracks()[currentIndex]);
      } else if (getDisplayTracks().length > 0) playTrack(0);
    } else audio.pause();
    setPlayPauseIcon(!audio.paused);
  });

  btnPrev.addEventListener('click', () => {
    const prev = getPrevIndex();
    if (prev >= 0) playTrack(prev);
  });

  btnNext.addEventListener('click', () => {
    const next = getNextIndex();
    if (next >= 0) playTrack(next);
  });

  btnShuffle.addEventListener('click', () => {
    shuffle = !shuffle;
    btnShuffle.classList.toggle('active', shuffle);
  });

  btnLoop.addEventListener('click', () => {
    loop = !loop;
    btnLoop.classList.toggle('active', loop);
  });

  trackListEl.addEventListener('click', (e) => {
    const row = e.target.closest('tr[data-index]');
    if (!row) return;
    const index = parseInt(row.dataset.index, 10);
    playTrack(index);
  });

  function closeTrackContextMenu() {
    if (trackContextMenu) { trackContextMenu.hidden = true; trackContextMenu.setAttribute('hidden', ''); }
  }

  function showTrackContextMenu(clientX, clientY, trackId) {
    if (!trackContextMenu || !trackContextMenuAdd || !trackContextMenuPlaylists || !trackContextMenuRemove) return;
    trackContextMenuRemove.hidden = true;
    trackContextMenuRemove.classList.remove('context-menu-item-danger');
    if (currentPlaylistId != null) {
      trackContextMenuAdd.hidden = true;
      trackContextMenuRemove.hidden = false;
      trackContextMenuRemove.classList.add('context-menu-item-danger');
      trackContextMenuRemove.onclick = () => {
        invoke('remove_track_from_playlist', { playlist_id: currentPlaylistId, track_id: trackId }).then(() => {
          loadPlaylistTracks(currentPlaylistId).then(() => renderTrackList());
        }).catch(console.error);
        closeTrackContextMenu();
      };
    } else {
      trackContextMenuAdd.hidden = false;
      trackContextMenuRemove.hidden = true;
      trackContextMenuPlaylists.innerHTML = '';
      if (playlists.length === 0) {
        const empty = document.createElement('span');
        empty.className = 'context-menu-item';
        empty.style.pointerEvents = 'none';
        empty.style.color = 'var(--text-dim)';
        empty.textContent = t('newPlaylist');
        trackContextMenuPlaylists.appendChild(empty);
      } else {
        playlists.forEach(pl => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'context-menu-item';
          btn.textContent = pl.name;
          btn.addEventListener('click', () => {
            invoke('get_playlist_tracks', { playlist_id: pl.id }).then(list => {
              const position = (list && list.length) ? list.length : 0;
              return invoke('add_track_to_playlist', { playlist_id: pl.id, track_id: trackId, position });
            }).then(() => {
              return loadPlaylistTracks(pl.id);
            }).then(() => {
              renderPlaylistList();
              if (ytdlpStatus) ytdlpStatus.textContent = t('addedToPlaylist').replace('{name}', pl.name);
              closeTrackContextMenu();
            }).catch(console.error);
          });
          trackContextMenuPlaylists.appendChild(btn);
        });
      }
    }
    trackContextMenu.style.left = clientX + 'px';
    trackContextMenu.style.top = clientY + 'px';
    trackContextMenu.hidden = false;
    trackContextMenu.removeAttribute('hidden');
  }

  if (trackListWrap) {
    trackListWrap.addEventListener('contextmenu', (e) => {
      const row = e.target.closest('tr[data-index]');
      const card = e.target.closest('.library-grid-card');
      const trackId = row ? row.dataset.id : (card ? card.dataset.id : null);
      if (!trackId) return;
      e.preventDefault();
      showTrackContextMenu(e.clientX, e.clientY, Number(trackId));
    });
  }
  document.addEventListener('click', closeTrackContextMenu);
  document.addEventListener('scroll', closeTrackContextMenu, true);

  document.querySelectorAll('.nav-item[data-view]').forEach(el => {
    el.addEventListener('click', () => selectView(el.dataset.view));
  });

  function checkYtdlp() {
    invoke('check_ytdlp').then(path => {
      if (path) {
        if (ytdlpStatusDeps) ytdlpStatusDeps.textContent = 'yt-dlp: ' + path;
        if (ytdlpInstallWrap) ytdlpInstallWrap.hidden = true;
      } else {
        if (ytdlpStatus) ytdlpStatus.textContent = t('ytdlpNotFound');
        if (ytdlpStatusDeps) ytdlpStatusDeps.textContent = t('ytdlpNotFound');
        if (ytdlpInstallWrap) ytdlpInstallWrap.hidden = false;
      }
    }).catch(() => { if (ytdlpStatusDeps) ytdlpStatusDeps.textContent = ''; if (ytdlpInstallWrap) ytdlpInstallWrap.hidden = true; });
  }

  function checkFfmpeg() {
    if (!ffmpegStatus) return;
    invoke('check_ffmpeg').then(path => {
      ffmpegStatus.textContent = path ? t('ffmpegFound') + ': ' + path : t('ffmpegNotFound');
    }).catch(() => { ffmpegStatus.textContent = ''; });
  }

  function loadDownloadDir() {
    invoke('get_download_dir').then(() => {}).catch(() => {});
  }

  function loadSettingsForm() {
    invoke('get_settings').then(s => {
      if (settingsDownloadDir) settingsDownloadDir.value = s.downloadDirOverride || '';
      if (settingsAudioDevice) {
        const id = s.audioDeviceId || '';
        if (settingsAudioDevice.value !== id) settingsAudioDevice.value = id;
      }
      if (settingsAnimations) settingsAnimations.checked = s.animationsEnabled !== false;
      document.querySelectorAll('.settings-accent-dot').forEach(dot => {
        dot.classList.toggle('active', dot.getAttribute('data-accent') === (s.accentColor || 'red'));
      });
    }).catch(console.error);
  }

  function saveSettingsFromForm() {
    const accentDot = document.querySelector('.settings-accent-dot.active');
    const accentColor = accentDot ? (accentDot.getAttribute('data-accent') || 'red') : 'red';
    invoke('get_settings').then(s => {
      s.downloadDirOverride = (settingsDownloadDir && settingsDownloadDir.value.trim()) || null;
      s.audioDeviceId = (settingsAudioDevice && settingsAudioDevice.value) || null;
      s.animationsEnabled = settingsAnimations ? settingsAnimations.checked : true;
      s.accentColor = accentColor;
      return invoke('set_settings', { settings: s });
    }).then(() => {
      currentSettings = { animationsEnabled: settingsAnimations?.checked !== false, audioDeviceId: (settingsAudioDevice && settingsAudioDevice.value) || null };
      applyAnimations(currentSettings.animationsEnabled);
      if (typeof applyAccent === 'function') applyAccent(accentColor);
      loadDownloadDir();
    }).catch(console.error);
  }

  document.querySelectorAll('.settings-accent-dot').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.settings-accent-dot').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  function applyAnimations(enabled) {
    document.body.classList.toggle('no-animations', !enabled);
  }

  function populateAudioDevices() {
    if (!settingsAudioDevice) return;
    const defaultOption = settingsAudioDevice.querySelector('option[value=""]');
    while (settingsAudioDevice.options.length > 1) settingsAudioDevice.remove(1);
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
    navigator.mediaDevices.enumerateDevices()
      .then(devices => {
        devices.filter(d => d.kind === 'audiooutput').forEach(d => {
          const opt = document.createElement('option');
          opt.value = d.deviceId;
          opt.textContent = d.label || (t('audioDefault') + ' (' + d.deviceId.slice(0, 8) + '…)');
          settingsAudioDevice.appendChild(opt);
        });
      })
      .catch(() => {});
  }

  if (openDownloadDirBtn) {
    openDownloadDirBtn.addEventListener('click', () => {
      invoke('open_download_dir').catch(console.error);
    });
  }

  if (settingsSaveBtn) {
    settingsSaveBtn.addEventListener('click', () => saveSettingsFromForm());
  }
  document.querySelectorAll('.settings-tabs .settings-tab').forEach(btn => {
    btn.addEventListener('click', () => switchSettingsTab(btn.dataset.tab));
  });
  if (refreshDurationsBtn) {
    refreshDurationsBtn.addEventListener('click', () => {
      showGlobalLoading(true, t('refreshDurations'));
      invoke('refresh_zero_durations')
        .then(() => loadTracks())
        .catch((err) => { if (ytdlpStatus) ytdlpStatus.textContent = String(err); })
        .finally(() => showGlobalLoading(false));
    });
  }
  if (settingsBrowseDownloadDir && dialog && dialog.open) {
    settingsBrowseDownloadDir.addEventListener('click', () => {
      dialog.open({ directory: true, multiple: false })
        .then(path => { if (path && settingsDownloadDir) settingsDownloadDir.value = path; })
        .catch(console.error);
    });
  }

  if (installYtdlpBtn) {
    installYtdlpBtn.addEventListener('click', () => {
      if (!window.confirm(t('installYtdlpConfirm'))) return;
      showGlobalLoading(true, t('installingYtdlp'));
      installYtdlpBtn.disabled = true;
      invoke('install_ytdlp')
        .then(() => {
          ytdlpStatus.textContent = t('ytdlpInstalled');
          checkYtdlp();
        })
        .catch((err) => {
          ytdlpStatus.textContent = String(err);
        })
        .finally(() => { installYtdlpBtn.disabled = false; showGlobalLoading(false); });
    });
  }

  function setDownloadProgressText(current, total, percent) {
    if (!sidebarDownloadProgressText) return;
    if (total <= 1 && percent != null) {
      sidebarDownloadProgressText.textContent = percent >= 100 ? '1/1' : Math.round(percent) + '%';
    } else {
      sidebarDownloadProgressText.textContent = current + '/' + total;
    }
  }

  const eventListen = window.__TAURI__?.event?.listen || window.__TAURI__?.core?.event?.listen;
  if (eventListen) {
    eventListen('download-progress', function (ev) {
      const p = ev.payload;
      if (p && typeof p.current === 'number' && typeof p.total === 'number') {
        setDownloadProgressText(p.current, p.total, p.percent);
      }
    }).catch(function () {});
  }

  downloadBtn.addEventListener('click', () => {
    const url = (urlInput.value || '').trim();
    if (!url) {
      ytdlpStatus.textContent = t('enterUrl');
      return;
    }
    if (sidebarDownloadProgress) { sidebarDownloadProgress.hidden = false; sidebarDownloadProgress.removeAttribute('aria-hidden'); }
    setDownloadProgressText(0, 1, null);
    const playlistId = (downloadTargetPlaylist && downloadTargetPlaylist.value) ? Number(downloadTargetPlaylist.value) : null;
    invoke('download_from_url', { url, playlist_id: playlistId })
      .then(([path, title, artist]) => {
        ytdlpStatus.textContent = t('added') + ': ' + (path ? title : (artist || title));
        urlInput.value = '';
        loadTracks();
        if (playlistId) loadPlaylists();
      })
      .catch(err => {
        ytdlpStatus.textContent = String(err);
      })
      .finally(() => {
        if (sidebarDownloadProgress) { sidebarDownloadProgress.hidden = true; sidebarDownloadProgress.setAttribute('aria-hidden', 'true'); }
      });
  });

  addFolderBtn.addEventListener('click', () => {
    if (!dialog || !dialog.open) {
      ytdlpStatus.textContent = t('dialogUnavailable');
      return;
    }
    dialog.open({ directory: true, multiple: false })
      .then(path => {
        if (path) {
          showGlobalLoading(true, t('scanning'));
          invoke('scan_folder_path', { path: path })
            .then(count => {
              ytdlpStatus.textContent = t('addedTracks') + ': ' + count;
              loadTracks();
            })
            .catch(err => { ytdlpStatus.textContent = String(err); })
            .finally(() => showGlobalLoading(false));
        }
      })
      .catch(console.error);
  });

  newPlaylistBtn.addEventListener('click', () => {
    const defaultName = t('newPlaylistDefault');
    const name = window.prompt(t('playlistName'), defaultName);
    if (!name) return;
    invoke('create_playlist', { name })
      .then(() => loadPlaylists())
      .catch(console.error);
  });

  if (sidebarCollapseBtn && sidebarEl) {
    sidebarCollapseBtn.addEventListener('click', () => {
      sidebarEl.classList.toggle('collapsed');
      document.body.classList.toggle('sidebar-collapsed');
    });
  }

  function setLibraryView(view) {
    libraryView = view;
    if (viewGridBtn) {
      viewGridBtn.classList.toggle('active', view === 'grid');
      viewGridBtn.setAttribute('aria-pressed', view === 'grid' ? 'true' : 'false');
    }
    if (viewTableBtn) {
      viewTableBtn.classList.toggle('active', view === 'table');
      viewTableBtn.setAttribute('aria-pressed', view === 'table' ? 'true' : 'false');
    }
    renderTrackList();
  }
  if (viewGridBtn) viewGridBtn.addEventListener('click', () => setLibraryView('grid'));
  if (viewTableBtn) viewTableBtn.addEventListener('click', () => setLibraryView('table'));

  if (searchInput) {
    searchInput.addEventListener('input', () => {
      searchQuery = searchInput.value || '';
      renderTrackList();
    });
  }

  if (removeDuplicatesBtn) {
    removeDuplicatesBtn.addEventListener('click', () => {
      if (!window.confirm(t('removeDuplicatesConfirm'))) return;
      invoke('remove_duplicate_tracks')
        .then(count => {
          if (ytdlpStatus) ytdlpStatus.textContent = t('removeDuplicatesDone').replace('{n}', String(count));
          loadTracks();
          loadPlaylists();
          renderPlaylistList();
        })
        .catch(err => { if (ytdlpStatus) ytdlpStatus.textContent = String(err); });
    });
  }

  if (emptyAddLinkBtn) {
    emptyAddLinkBtn.addEventListener('click', () => {
      selectView('settings');
      switchSettingsTab('import');
      if (urlInput) urlInput.focus();
    });
  }
  if (emptyAddFolderBtn && dialog && dialog.open) {
    emptyAddFolderBtn.addEventListener('click', () => {
      dialog.open({ directory: true, multiple: false })
        .then(path => {
          if (path) {
            showGlobalLoading(true, t('scanning'));
            invoke('scan_folder_path', { path })
              .then(count => { loadTracks(); })
              .catch(err => { if (ytdlpStatus) ytdlpStatus.textContent = String(err); })
              .finally(() => showGlobalLoading(false));
          }
        })
        .catch(console.error);
    });
  }

  if (globalShortcut && globalShortcut.register) {
    globalShortcut.register('MediaPlayPause', () => btnPlay.click()).catch(console.error);
    globalShortcut.register('MediaNext', () => btnNext.click()).catch(console.error);
    globalShortcut.register('MediaPrevious', () => btnPrev.click()).catch(console.error);
    globalShortcut.register('MediaStop', () => { audio.pause(); setPlayPauseIcon(false); }).catch(console.error);
  }

  /* Язык: переключатель и обновление при смене */
  const langBtns = document.querySelectorAll('.lang-btn');
  function updateLangButtons() {
    const lang = window.i18n ? window.i18n.getLang() : 'ru';
    langBtns.forEach((btn) => btn.classList.toggle('active', btn.dataset.lang === lang));
  }
  langBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (window.i18n) window.i18n.setLang(btn.dataset.lang);
      updateLangButtons();
    });
  });
  window.addEventListener('langchange', () => {
    updateLangButtons();
    renderTrackList();
  });

  if (window.i18n) {
    window.i18n.applyTranslations();
    updateLangButtons();
  }

  function startApp() {
    invoke('get_settings').then(s => {
      currentSettings = { animationsEnabled: s.animationsEnabled !== false, audioDeviceId: s.audioDeviceId || null };
      applyAnimations(currentSettings.animationsEnabled);
      if (typeof applyAccent === 'function') applyAccent(s.accentColor);
    }).catch(() => {});
    loadTracks();
    loadPlaylists();
    checkYtdlp();
    checkFfmpeg();
    updateContentTitle();
    updateNowPlaying(null);
    setPlayPauseIcon(false);
    selectView('library');
  }

  /* Cold start: splash 1.5s then main or wizard */
  const splashEl = document.getElementById('splash');
  const wizardModal = document.getElementById('wizardModal');
  const mainApp = document.getElementById('mainApp');
  const wizardFolderInput = document.getElementById('wizardFolderInput');
  const wizardBrowseBtn = document.getElementById('wizardBrowseBtn');
  const wizardFolderPath = document.getElementById('wizardFolderPath');
  const wizardFfmpeg = document.getElementById('wizardFfmpeg');
  const wizardYtdlp = document.getElementById('wizardYtdlp');
  const wizardLetsRock = document.getElementById('wizardLetsRock');
  const wizardDropZone = document.getElementById('wizardDropZone');

  function applyAccent(accent) {
    const v = (accent && ['red', 'blue', 'green'].includes(accent)) ? accent : 'red';
    document.body.setAttribute('data-accent', v);
  }

  function runAfterSplash() {
    if (splashEl) {
      splashEl.classList.add('hidden');
      setTimeout(() => {
        if (splashEl) splashEl.hidden = true;
        if (mainApp) mainApp.hidden = false;
        invoke('get_settings').then(settings => {
          applyAccent(settings.accentColor);
          if (settings.firstRunDone) {
            startApp();
          } else {
            if (wizardModal) { wizardModal.removeAttribute('hidden'); wizardModal.style.display = 'flex'; }
            startApp();
          }
        }).catch(() => { if (mainApp) mainApp.hidden = false; startApp(); });
      }, 400);
    } else {
      if (mainApp) mainApp.hidden = false;
      invoke('get_settings').then(settings => { applyAccent(settings.accentColor); startApp(); }).catch(() => startApp());
    }
  }

  if (splashEl) {
    splashEl.hidden = false;
    if (mainApp) mainApp.hidden = true;
    if (wizardModal) { wizardModal.setAttribute('hidden', ''); wizardModal.style.display = 'none'; }
    setTimeout(runAfterSplash, 1500);
  } else {
    if (mainApp) mainApp.hidden = false;
    runAfterSplash();
  }

  if (wizardBrowseBtn && wizardFolderPath && dialog && dialog.open) {
    function setWizardFolderPath(path) {
      wizardFolderPath.textContent = path;
      wizardFolderPath.hidden = !path;
    }
    wizardBrowseBtn.addEventListener('click', () => {
      dialog.open({ directory: true, multiple: false })
        .then(path => { if (path) setWizardFolderPath(path); })
        .catch(console.error);
    });
    if (wizardDropZone) wizardDropZone.addEventListener('click', (e) => {
      if (e.target === wizardDropZone || e.target.closest('.wizard-dropzone')) wizardBrowseBtn.click();
    });
    if (wizardFolderInput) wizardFolderInput.addEventListener('change', () => {
      const f = wizardFolderInput.files && wizardFolderInput.files[0];
      if (f && f.path) setWizardFolderPath(f.path);
    });
  }

  if (wizardModal) {
    document.querySelectorAll('.wizard-accent-dot').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.wizard-accent-dot').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });
  }

  if (wizardLetsRock) {
    wizardLetsRock.addEventListener('click', () => {
      const accentBtn = wizardModal && wizardModal.querySelector('.wizard-accent-dot.active');
      const accent = accentBtn ? (accentBtn.getAttribute('data-accent') || 'red') : 'red';
      const folderPath = wizardFolderPath && wizardFolderPath.textContent ? wizardFolderPath.textContent.trim() : null;
      const doFfmpeg = wizardFfmpeg ? wizardFfmpeg.checked : true;
      const doYtdlp = wizardYtdlp ? wizardYtdlp.checked : true;

      if (wizardModal) {
        wizardModal.setAttribute('hidden', '');
        wizardModal.style.display = 'none';
      }
      applyAccent(accent);

      invoke('get_settings').then(s => {
        const payload = {
          downloadDirOverride: s.downloadDirOverride ?? null,
          audioDeviceId: s.audioDeviceId ?? null,
          animationsEnabled: s.animationsEnabled !== false,
          firstRunDone: true,
          accentColor: accent,
          initialMusicFolder: folderPath || null,
        };
        return invoke('set_settings', { settings: payload });
      }).then(() => {
        const ensure = (doYtdlp || doFfmpeg) ? invoke('ensure_dependencies') : Promise.resolve();
        ensure.then(() => {
          if (folderPath) return invoke('scan_folder_path', { path: folderPath }).then(() => loadTracks());
        }).catch(console.error).finally(() => { loadTracks(); });
      }).catch((err) => {
        console.error('Wizard set_settings:', err);
        if (wizardModal) {
          wizardModal.removeAttribute('hidden');
          wizardModal.style.display = '';
        }
      });
    });
  }
})();
