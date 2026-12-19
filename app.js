/* WINTERLAND · 雪国来信 — 独立安利站 app.js v4 */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const pad2 = (n) => String(n).padStart(2, '0');

  /* ---------- 地点数据 ---------- */
  const PLACES = [
    { name: '初见码头', tag: '关于她', desc: '先认识 WINTER：金旼炡，2001 年 1 月 1 日出生在釜山，2020 年随 aespa 出道。', img: 'assets/img/about-winter.webp', alt: 'WINTER 拿着红色麦克风，怀里抱着白色玩偶' },
    { name: '雪国剧场', tag: '舞台放映室', desc: '八段影像，从童年到舞台。按类型筛一下，点开才加载视频。', img: 'assets/img/gallery-stage-blue.webp', alt: 'WINTER 舞台照片' },
    { name: '唱片店', tag: 'SOLO', desc: '三首 solo：《Spark》《BLUE》《Saddle Up》。点播放，音频才开始加载。', img: 'assets/img/solo-blue.webp', alt: 'WINTER solo 曲 BLUE 封面' },
    { name: '相片馆', tag: '相册', desc: '从童年到现在，按年份翻。二十多张照片，点开可以看大图。', img: 'assets/img/gallery-first-snow.webp', alt: 'WINTER 初雪主题照片' },
    { name: '雪道', tag: '时间线', desc: '从 2001 年的釜山，到 2020 年出道，再到 2026 年的《Saddle Up》。', img: 'assets/img/archive/era-2020-a.webp', alt: 'WINTER 2020 年的照片' },
    { name: '冬天小屋', tag: '生日站', desc: '1 月 1 日是她的生日。去生日站写祝福、许愿、下载应援素材。', img: 'assets/img/gallery-the-wish.webp', alt: 'WINTER 生日烛光照片' },
    { name: '天文台', tag: '3D 展厅', desc: '3D 时间线、虚拟展馆和 GOLDEN 房间，都在更远一点的雪国边缘。', img: 'assets/img/museum-preview.webp', alt: 'WINTER 虚拟展馆预览' },
    { name: '手帐屋', tag: '探索手帐', desc: '去过的地方会在这里盖一枚章。还有关于这座雪国的说明。', img: 'assets/img/gallery-letter.webp', alt: 'WINTER 与信笺的照片' }
  ];
  const TOTAL = PLACES.length;
  const STORAGE_KEY = 'winterland-visited-v1';

  let visited = new Set();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) JSON.parse(raw).forEach((n) => { if (Number.isInteger(n) && n >= 0 && n < TOTAL) visited.add(n); });
  } catch (e) { /* 忽略 */ }

  function saveVisited() {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...visited])); } catch (e) { /* ignore */ }
  }

  /* ---------- 元素 ---------- */
  const pins = $$('.pin');
  const hubCards = $$('.hub-card[data-open-place]');
  const stamps = $$('[data-stamp]');
  const dirStates = $$('[data-dir-state]');
  const previewNo = $('#previewNo');
  const previewState = $('#previewState');
  const previewImg = $('#previewImg');
  const previewTitle = $('#previewTitle');
  const previewDesc = $('#previewDesc');
  const enterBtn = $('#enterPlace');
  const progressNum = $('#progressNum');
  const stampCount = $('#stampCount');
  const stampFill = $('#stampFill');

  const placeLayer = $('#placeLayer');
  const sheetCount = $('#sheetCount');
  const sheetScroll = $('#sheetScroll');
  const sheetBack = $('.sheet__back');
  const contents = $$('.place-content');

  const directoryModal = $('#directoryModal');
  const randomBtn = $('#randomPlace');
  const fullscreenBtn = $('#fullscreenBtn');
  const dockPlay = $('#dockPlay');

  let currentPlace = 0;
  let lastFocus = null;

  /* ---------- 状态 ---------- */
  function updateVisitedUI() {
    pins.forEach((pin) => pin.classList.toggle('is-visited', visited.has(Number(pin.dataset.place))));
    hubCards.forEach((card) => card.classList.toggle('is-visited', visited.has(Number(card.dataset.openPlace))));
    stamps.forEach((stamp) => stamp.classList.toggle('is-stamped', visited.has(Number(stamp.dataset.stamp))));
    dirStates.forEach((el) => {
      const on = visited.has(Number(el.dataset.dirState));
      el.classList.toggle('is-visited', on);
      el.textContent = on ? '已探索' : '未探索';
    });
    if (progressNum) progressNum.textContent = String(visited.size);
    if (stampCount) stampCount.textContent = String(visited.size);
    if (stampFill) stampFill.style.width = `${(visited.size / TOTAL) * 100}%`;
    if (previewState) {
      const on = visited.has(currentPlace);
      previewState.classList.toggle('is-visited', on);
      previewState.textContent = on ? '已探索 · 点击重温' : '未探索';
    }
  }

  function markVisited(index) {
    if (!visited.has(index)) { visited.add(index); saveVisited(); }
    updateVisitedUI();
  }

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
    if (previewImg) { previewImg.src = data.img; previewImg.alt = data.alt; }
    updateVisitedUI();
  }

  pins.forEach((pin) => pin.addEventListener('click', () => selectPlace(Number(pin.dataset.place))));
  if (enterBtn) enterBtn.addEventListener('click', () => openPlace(currentPlace));

  function syncLock() {
    const layerOpen = placeLayer && !placeLayer.hidden;
    const dialogOpen = !!document.querySelector('dialog[open]');
    document.body.classList.toggle('is-locked', !!layerOpen || dialogOpen);
  }

  /* ---------- 地点内容层 ---------- */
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
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus({ preventScroll: true });
  }

  if (placeLayer) {
    $$('[data-close-sheet]').forEach((btn) => btn.addEventListener('click', closeLayer));
    placeLayer.addEventListener('click', (event) => { if (event.target === placeLayer) closeLayer(); });
    placeLayer.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        if (!document.querySelector('dialog[open]')) { event.preventDefault(); closeLayer(); }
        return;
      }
      if (event.key !== 'Tab') return;
      const focusables = $$('button, a[href], [tabindex]:not([tabindex="-1"])', placeLayer)
        .filter((el) => !el.disabled && el.offsetParent !== null);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });
  }

  $$('[data-open-place]').forEach((btn) => {
    btn.addEventListener('click', () => openPlace(Number(btn.dataset.openPlace)));
  });
  $$('[data-goto]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = Number(btn.dataset.goto);
      if (Number.isInteger(next)) openPlace(next);
    });
  });

  /* ---------- 地点志 ---------- */
  function openDirectory() {
    if (!directoryModal || directoryModal.open) return;
    directoryModal.showModal();
    syncLock();
  }
  $$('[data-open-directory]').forEach((btn) => btn.addEventListener('click', openDirectory));
  if (directoryModal) {
    directoryModal.addEventListener('click', (event) => { if (event.target === directoryModal) directoryModal.close(); });
    $$('[data-dir-place]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const index = Number(btn.dataset.dirPlace);
        directoryModal.close();
        window.requestAnimationFrame(() => openPlace(index));
      });
    });
  }

  /* ---------- 随机 / 全屏 ---------- */
  if (randomBtn) {
    randomBtn.addEventListener('click', () => {
      let next = currentPlace;
      if (TOTAL > 1) { do { next = Math.floor(Math.random() * TOTAL); } while (next === currentPlace); }
      openPlace(next);
    });
  }
  if (fullscreenBtn) {
    if (!document.fullscreenEnabled) fullscreenBtn.hidden = true;
    fullscreenBtn.addEventListener('click', () => {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      } else if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    });
  }

  /* ---------- 筛选（舞台 / 照片） ---------- */
  $$('.filter-bar').forEach((bar) => {
    bar.addEventListener('click', (event) => {
      const chip = event.target.closest('.filter-chip');
      if (!chip) return;
      const group = bar.dataset.filterGroup;
      const filter = chip.dataset.filter;
      $$('.filter-chip', bar).forEach((c) => c.classList.toggle('is-active', c === chip));
      $$(`[data-filter-item="${group}"]`).forEach((item) => {
        const match = filter === 'all' || item.dataset.cat === filter || item.dataset.year === filter;
        item.hidden = !match;
      });
    });
  });

  /* ---------- 生日倒计时 ---------- */
  const cdEls = {
    d: $('#cdDays'), h: $('#cdHours'), m: $('#cdMinutes'), s: $('#cdSeconds')
  };
  const birthdayTarget = new Date('2027-01-01T00:00:00+09:00').getTime();
  function updateCountdown() {
    if (!cdEls.d) return;
    const diff = Math.max(0, birthdayTarget - Date.now());
    const sec = Math.floor(diff / 1000);
    cdEls.d.textContent = pad2(Math.floor(sec / 86400));
    cdEls.h.textContent = pad2(Math.floor((sec % 86400) / 3600));
    cdEls.m.textContent = pad2(Math.floor((sec % 3600) / 60));
    cdEls.s.textContent = pad2(sec % 60);
  }
  updateCountdown();
  window.setInterval(updateCountdown, 1000);

  /* ---------- 原生弹窗：关闭 ---------- */
  $$('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dialog = btn.closest('dialog');
      if (dialog) dialog.close();
    });
  });
  $$('dialog.modal').forEach((dialog) => {
    dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
    dialog.addEventListener('close', syncLock);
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
  $$('.shot, .jp').forEach((btn) => {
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
        } else audio.pause();
        return;
      }
      currentTrack = index;
      audio.src = btn.dataset.src;
      if (miniTitle) miniTitle.textContent = btn.dataset.title || '';
      if (miniCover) { miniCover.src = btn.dataset.cover || ''; miniCover.alt = `${btn.dataset.title || ''} 封面`; }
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
    audio.addEventListener('ended', () => { syncTrackState(); updateProgress(); });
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
      } else audio.pause();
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
      if (event.key === 'ArrowRight') { event.preventDefault(); audio.currentTime = Math.min(audio.duration, audio.currentTime + 5); }
      else if (event.key === 'ArrowLeft') { event.preventDefault(); audio.currentTime = Math.max(0, audio.currentTime - 5); }
    });
  }

  if (dockPlay) {
    dockPlay.addEventListener('click', () => {
      const spark = $('.track__play[data-track="0"]');
      if (spark) spark.click();
    });
  }

  /* ---------- 3D 雪国小岛 ---------- */
  const islandCanvas = $('#islandCanvas');
  const worldEl = $('.world');
  if (islandCanvas && worldEl) {
    import('./assets/world3d.js').then((mod) => {
      const api = mod.initWorld({
        canvas: islandCanvas,
        worldEl,
        pins,
        onReady() { worldEl.classList.add('has-3d'); }
      });
      const bindZoom = (sel, fn) => { const b = $(sel); if (b) b.addEventListener('click', fn); };
      bindZoom('#zoomIn', () => api.zoomBy(0.9));
      bindZoom('#zoomOut', () => api.zoomBy(1.1));
      bindZoom('#resetView', () => api.reset());
    }).catch((err) => {
      console.warn('3D island fallback:', err);
    });
  }

  /* ---------- 初始化 ---------- */
  selectPlace(0);
  updateVisitedUI();
  syncTrackState();
  syncLock();
})();
