/* WINTER ISLAND — 独立安利站 app.js v2（地图探索版） */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const pad2 = (n) => String(n).padStart(2, '0');

  /* ---------- 地点数据 ---------- */
  const PLACES = [
    {
      name: '初见码头',
      tag: '关于她',
      desc: '先认识 WINTER：金旼炡，2001 年 1 月 1 日出生在釜山，2020 年随 aespa 出道。',
      img: 'assets/img/about-winter.webp',
      alt: 'WINTER 拿着红色麦克风，怀里抱着白色玩偶'
    },
    {
      name: '初舞台',
      tag: '舞台',
      desc: '三个现场：出道前的影像、《Black Mamba》和《Next Level》直拍。点开才加载。',
      img: 'assets/img/gallery-stage-blue.webp',
      alt: 'WINTER 舞台照片'
    },
    {
      name: '唱片店',
      tag: 'solo',
      desc: '三首 solo：《Spark》《BLUE》《Saddle Up》。点播放，音频才开始加载。',
      img: 'assets/img/solo-blue.webp',
      alt: 'WINTER solo 曲 BLUE 封面'
    },
    {
      name: '相片馆',
      tag: '照片',
      desc: '舞台和日常里的几帧，点开可以看大图。',
      img: 'assets/img/gallery-first-snow.webp',
      alt: 'WINTER 初雪主题照片'
    },
    {
      name: '雪道',
      tag: '时间线',
      desc: '从 2001 年的釜山，到 2020 年出道，再到 2026 年的《Saddle Up》。',
      img: 'assets/img/archive/era-2020-a.webp',
      alt: 'WINTER 2020 年的照片'
    },
    {
      name: '冬天小屋',
      tag: '生日站',
      desc: '1 月 1 日是她的生日。去生日站写祝福、许愿、下载应援素材。',
      img: 'assets/img/gallery-the-wish.webp',
      alt: 'WINTER 生日烛光照片'
    },
    {
      name: '天文台',
      tag: '3D 展厅',
      desc: '3D 时间线、虚拟展馆和 GOLDEN 房间，都在更远一点的岛上。',
      img: 'assets/img/museum-preview.webp',
      alt: 'WINTER 虚拟展馆预览'
    }
  ];
  const TOTAL = PLACES.length;
  const STORAGE_KEY = 'winter-island-visited-v1';

  let visited = new Set();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      JSON.parse(raw).forEach((n) => {
        if (Number.isInteger(n) && n >= 0 && n < TOTAL) visited.add(n);
      });
    }
  } catch (e) { /* 隐私模式或禁用存储时忽略 */ }

  function saveVisited() {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...visited])); } catch (e) { /* ignore */ }
  }

  /* ---------- 元素 ---------- */
  const pins = $$('.pin');
  const previewNo = $('#previewNo');
  const previewState = $('#previewState');
  const previewImg = $('#previewImg');
  const previewTitle = $('#previewTitle');
  const previewDesc = $('#previewDesc');
  const preview = $('#placePreview');
  const enterBtn = $('#enterPlace');
  const progressNum = $('#progressNum');
  const dirStates = $$('[data-dir-state]');

  const placeLayer = $('#placeLayer');
  const sheetCount = $('#sheetCount');
  const sheetScroll = $('#sheetScroll');
  const sheetBack = $('.sheet__back');
  const contents = $$('.place-content');

  const directoryModal = $('#directoryModal');
  const randomBtn = $('#randomPlace');

  let currentPlace = 0;
  let lastFocus = null;

  /* ---------- 状态显示 ---------- */
  function updateVisitedUI() {
    pins.forEach((pin) => {
      pin.classList.toggle('is-visited', visited.has(Number(pin.dataset.place)));
    });
    dirStates.forEach((el) => {
      const on = visited.has(Number(el.dataset.dirState));
      el.classList.toggle('is-visited', on);
      el.textContent = on ? '已探索' : '未探索';
    });
    if (progressNum) progressNum.textContent = String(visited.size);
    if (previewState) {
      const on = visited.has(currentPlace);
      previewState.classList.toggle('is-visited', on);
      previewState.textContent = on ? '已探索 · 点击重温' : '未探索';
    }
  }

  function markVisited(index) {
    if (!visited.has(index)) {
      visited.add(index);
      saveVisited();
    }
    updateVisitedUI();
  }

  /* ---------- 选择图钉 / 预览卡 ---------- */
  function selectPlace(index) {
    const data = PLACES[index];
    if (!data) return;
    currentPlace = index;
    pins.forEach((pin) => {
      const active = Number(pin.dataset.place) === index;
      pin.classList.toggle('is-active', active);
      pin.setAttribute('aria-pressed', String(active));
    });
    if (previewNo) previewNo.textContent = `PLACE ${pad2(index + 1)} / ${pad2(TOTAL)}`;
    if (previewTitle) previewTitle.textContent = data.name;
    if (previewDesc) previewDesc.textContent = data.desc;
    if (previewImg) {
      previewImg.src = data.img;
      previewImg.alt = data.alt;
    }
    updateVisitedUI();
  }

  pins.forEach((pin) => {
    pin.addEventListener('click', () => selectPlace(Number(pin.dataset.place)));
  });

  /* ---------- 锁滚动 ---------- */
  function syncLock() {
    const layerOpen = placeLayer && !placeLayer.hidden;
    const dialogOpen = !!document.querySelector('dialog[open]');
    document.body.classList.toggle('is-locked', !!layerOpen || dialogOpen);
  }

  /* ---------- 地点详情层 ---------- */
  function openPlace(index) {
    const data = PLACES[index];
    if (!data || !placeLayer) return;
    if (placeLayer.hidden) lastFocus = document.activeElement;
    selectPlace(index);
    markVisited(index);
    contents.forEach((el) => { el.hidden = el.dataset.content !== String(index); });
    if (sheetCount) sheetCount.textContent = `PLACE ${pad2(index + 1)} / ${pad2(TOTAL)}`;
    placeLayer.hidden = false;
    if (sheetScroll) sheetScroll.scrollTop = 0;
    syncLock();
    if (sheetBack) sheetBack.focus({ preventScroll: true });
  }

  function closeLayer() {
    if (!placeLayer || placeLayer.hidden) return;
    placeLayer.hidden = true;
    syncLock();
    if (lastFocus && typeof lastFocus.focus === 'function') {
      lastFocus.focus({ preventScroll: true });
    }
  }

  if (placeLayer) {
    $$('[data-close-sheet]').forEach((btn) => btn.addEventListener('click', closeLayer));
    placeLayer.addEventListener('click', (event) => {
      if (event.target === placeLayer) closeLayer();
    });
    placeLayer.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        if (!document.querySelector('dialog[open]')) {
          event.preventDefault();
          closeLayer();
        }
        return;
      }
      if (event.key !== 'Tab') return;
      const focusables = $$('button, a[href], [tabindex]:not([tabindex="-1"])', placeLayer)
        .filter((el) => !el.disabled && el.offsetParent !== null);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
  }

  if (enterBtn) enterBtn.addEventListener('click', () => openPlace(currentPlace));

  $$('[data-goto]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = Number(btn.dataset.goto);
      if (Number.isInteger(next)) openPlace(next);
    });
  });

  /* ---------- 地点目录 ---------- */
  function openDirectory() {
    if (!directoryModal || directoryModal.open) return;
    directoryModal.showModal();
    syncLock();
  }
  $$('[data-open-directory]').forEach((btn) => btn.addEventListener('click', openDirectory));

  if (directoryModal) {
    directoryModal.addEventListener('click', (event) => {
      if (event.target === directoryModal) directoryModal.close();
    });
    directoryModal.addEventListener('close', syncLock);
    $$('[data-dir-place]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const index = Number(btn.dataset.dirPlace);
        directoryModal.close();
        window.requestAnimationFrame(() => openPlace(index));
      });
    });
  }

  if (randomBtn) {
    randomBtn.addEventListener('click', () => {
      let next = currentPlace;
      if (TOTAL > 1) {
        do { next = Math.floor(Math.random() * TOTAL); } while (next === currentPlace);
      }
      openPlace(next);
    });
  }

  /* ---------- 原生弹窗：关闭按钮 / 点遮罩关闭 ---------- */
  $$('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dialog = btn.closest('dialog');
      if (dialog) dialog.close();
    });
  });
  $$('dialog.modal').forEach((dialog) => {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
  });

  /* ---------- 视频弹窗 ---------- */
  const videoModal = $('#videoModal');
  const videoEl = $('#videoPlayer');
  const videoTitle = $('#videoTitle');
  const videoMeta = $('#videoMeta');
  const videoDesc = $('#videoDesc');

  $$('[data-video]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!videoModal || !videoEl) return;
      videoEl.poster = btn.dataset.poster || '';
      if (videoTitle) videoTitle.textContent = btn.dataset.title || '';
      if (videoMeta) videoMeta.textContent = btn.dataset.meta || '';
      if (videoDesc) videoDesc.textContent = btn.dataset.desc || '';
      videoEl.src = btn.dataset.video;
      videoEl.load();
      videoModal.showModal();
      syncLock();
      const p = videoEl.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    });
  });

  if (videoModal && videoEl) {
    videoModal.addEventListener('close', () => {
      videoEl.pause();
      videoEl.removeAttribute('src');
      videoEl.removeAttribute('poster');
      videoEl.load();
      syncLock();
    });
  }

  /* ---------- 照片弹窗 ---------- */
  const photoModal = $('#photoModal');
  const photoBig = $('#photoBig');
  const photoCap = $('#photoCap');

  $$('.shot').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!photoModal || !photoBig) return;
      photoBig.src = btn.dataset.photo;
      photoBig.alt = $('img', btn)?.alt || btn.dataset.cap || '';
      if (photoCap) photoCap.textContent = btn.dataset.cap || '';
      photoModal.showModal();
      syncLock();
    });
  });

  if (photoModal && photoBig) {
    photoModal.addEventListener('close', () => {
      photoBig.removeAttribute('src');
      syncLock();
    });
  }

  /* ---------- solo 播放器 ---------- */
  const audio = $('#soloAudio');
  const trackButtons = $$('.track__play');
  const miniPlayer = $('#miniPlayer');
  const miniTitle = $('#miniTitle');
  const miniCover = $('#miniCover');
  const miniBar = $('#miniBar');
  const miniFill = $('#miniFill');
  const miniCur = $('#miniCur');
  const miniDur = $('#miniDur');
  const miniToggle = $('#miniToggle');
  const miniClose = $('#miniClose');

  let currentTrack = -1;

  function fmt(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function syncTrackState() {
    const playing = !audio.paused && !audio.ended;
    trackButtons.forEach((btn) => {
      const isCurrent = Number(btn.dataset.track) === currentTrack;
      const active = isCurrent && playing;
      const card = btn.closest('.track');
      const label = $('.track__label', btn);
      btn.setAttribute('aria-pressed', String(active));
      if (card) card.classList.toggle('is-playing', active);
      if (label) label.textContent = isCurrent && !audio.paused ? '暂停' : (isCurrent && audio.currentTime > 0 && !audio.ended ? '继续' : '播放');
    });
    if (miniToggle) {
      miniToggle.setAttribute('aria-pressed', String(playing));
      miniToggle.setAttribute('aria-label', playing ? '暂停' : '播放');
    }
  }

  function updateProgress() {
    if (!miniFill || !miniBar) return;
    const dur = audio.duration;
    const pct = Number.isFinite(dur) && dur > 0 ? Math.min(100, (audio.currentTime / dur) * 100) : 0;
    miniFill.style.width = `${pct}%`;
    miniBar.setAttribute('aria-valuenow', String(Math.round(pct)));
    if (miniCur) miniCur.textContent = fmt(audio.currentTime);
    if (miniDur) miniDur.textContent = fmt(dur);
  }

  trackButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const index = Number(btn.dataset.track);
      if (index === currentTrack) {
        if (audio.paused) {
          const p = audio.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } else {
          audio.pause();
        }
        return;
      }
      currentTrack = index;
      audio.src = btn.dataset.src;
      if (miniTitle) miniTitle.textContent = btn.dataset.title || '';
      if (miniCover) {
        miniCover.src = btn.dataset.cover || '';
        miniCover.alt = `${btn.dataset.title || ''} 封面`;
      }
      if (miniPlayer) miniPlayer.hidden = false;
      document.body.classList.add('has-player');
      if (miniFill) miniFill.style.width = '0%';
      if (miniCur) miniCur.textContent = '0:00';
      if (miniDur) miniDur.textContent = '0:00';
      audio.load();
      const p = audio.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
      syncTrackState();
    });
  });

  if (audio) {
    audio.addEventListener('play', syncTrackState);
    audio.addEventListener('pause', syncTrackState);
    audio.addEventListener('ended', () => {
      syncTrackState();
      updateProgress();
    });
    audio.addEventListener('loadedmetadata', updateProgress);
    audio.addEventListener('durationchange', updateProgress);
    audio.addEventListener('timeupdate', updateProgress);
    audio.addEventListener('error', syncTrackState);
  }

  if (miniToggle) {
    miniToggle.addEventListener('click', () => {
      if (!audio.src) return;
      if (audio.paused) {
        const p = audio.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } else {
        audio.pause();
      }
    });
  }

  if (miniClose) {
    miniClose.addEventListener('click', () => {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      if (miniPlayer) miniPlayer.hidden = true;
      document.body.classList.remove('has-player');
      currentTrack = -1;
      if (miniFill) miniFill.style.width = '0%';
      syncTrackState();
    });
  }

  if (miniBar) {
    miniBar.addEventListener('click', (event) => {
      if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
      const rect = miniBar.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
      audio.currentTime = ratio * audio.duration;
    });
    miniBar.addEventListener('keydown', (event) => {
      if (!Number.isFinite(audio.duration)) return;
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        audio.currentTime = Math.min(audio.duration, audio.currentTime + 5);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        audio.currentTime = Math.max(0, audio.currentTime - 5);
      }
    });
  }

  /* ---------- 初始化 ---------- */
  selectPlace(0);
  updateVisitedUI();
  syncTrackState();
  syncLock();
})();
