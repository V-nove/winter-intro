/* WINTERLAND · 金旼炡 — 独立安利站 app.js */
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
  const osLayer = $('#osLayer');
  const sheetCount = $('#sheetCount');
  const sheetScroll = $('#sheetScroll');
  const sheetBack = $('.sheet__back');
  const sheetPrev = $('#sheetPrev');
  const sheetNext = $('#sheetNext');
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
    const osOpen = osLayer && !osLayer.hidden;
    const dialogOpen = !!document.querySelector('dialog[open]');
    document.body.classList.toggle('is-locked', !!layerOpen || dialogOpen || !!osOpen);
  }

  /* ---------- 地点内容层 ---------- */
  function placeHash(index) { return `#place-${index + 1}`; }
  function hashPlace() {
    const m = window.location.hash.match(/^#place-(\d+)$/);
    if (!m) return null;
    const i = Number(m[1]) - 1;
    return i >= 0 && i < TOTAL ? i : null;
  }
  function setPlaceHash(index) {
    const want = placeHash(index);
    if (window.location.hash !== want) window.history.replaceState(null, '', window.location.pathname + window.location.search + want);
  }
  function clearPlaceHash() {
    if (hashPlace() !== null) window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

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
    setPlaceHash(index);
    syncLock();
    if (sheetBack) sheetBack.focus({ preventScroll: true });
    syncGuideBar();
  }

  function closeLayer() {
    if (!placeLayer || placeLayer.hidden) return;
    placeLayer.hidden = true;
    clearPlaceHash();
    syncLock();
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus({ preventScroll: true });
    syncGuideBar();
  }

  if (sheetPrev) sheetPrev.addEventListener('click', () => openPlace((currentPlace - 1 + TOTAL) % TOTAL));
  if (sheetNext) sheetNext.addEventListener('click', () => openPlace((currentPlace + 1) % TOTAL));
  window.addEventListener('hashchange', () => {
    const idx = hashPlace();
    if (idx !== null) {
      if (!placeLayer || placeLayer.hidden || currentPlace !== idx) openPlace(idx);
    } else if (placeLayer && !placeLayer.hidden) closeLayer();
  });
  document.addEventListener('keydown', (e) => {
    if (!placeLayer || placeLayer.hidden) return;
    if (document.querySelector('dialog[open]')) return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); openPlace((currentPlace - 1 + TOTAL) % TOTAL); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); openPlace((currentPlace + 1) % TOTAL); }
  });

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
      const idx = dockPlay.dataset.track || '0';
      const track = $(`.track__play[data-track="${idx}"]`);
      if (track) track.click();
    });
  }

  /* ---------- 三色雪国天气（原创） ---------- */
  const MOOD_NAMES = { snow: '雪夜', spark: 'Spark · 暖金', blue: 'BLUE · 冰蓝', saddle: 'Saddle Up · 暮粉' };
  const MOOD_TRACKS = { snow: 0, spark: 0, blue: 1, saddle: 2 };
  const MOOD_THEME = { snow: '#081C2B', spark: '#2A1620', blue: '#071B2E', saddle: '#26162C' };
  const MOOD_KEY = 'winterland-mood-v1';
  let worldApi = null;
  let currentMood = 'snow';

  /* ---------- 雪国电台：Web Audio 分析 + 音频驱动效果 ---------- */
  let radioGraph = null, radioRaf = 0;
  const RADIO_THEME = [
    { a: '#ffd08a', b: '#ff9fb6' },
    { a: '#79d3ff', b: '#7b9cff' },
    { a: '#ffb3d4', b: '#b68cff' }
  ];
  function setRadioTheme(idx) {
    const th = RADIO_THEME[Math.max(0, Math.min(RADIO_THEME.length - 1, Number(idx) || 0))];
    const root = document.documentElement;
    root.style.setProperty('--radio-a', th.a);
    root.style.setProperty('--radio-b', th.b);
  }
  function ensureRadioGraph() {
    if (radioGraph) return radioGraph;
    if (!audio) return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      const ctx = new AC();
      const source = ctx.createMediaElementSource(audio);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256; analyser.smoothingTimeConstant = 0.82;
      source.connect(analyser); analyser.connect(ctx.destination);
      radioGraph = { ctx, analyser, data: new Uint8Array(analyser.frequencyBinCount), energy: 0, bass: 0 };
    } catch (e) { radioGraph = null; }
    return radioGraph;
  }
  function toggleSoloPlayback() {
    if (!audio) return;
    if (!audio.src) {
      const idx = dockPlay && dockPlay.dataset.track != null ? Number(dockPlay.dataset.track) : 0;
      const btn = document.querySelector(`.track__play[data-track="${idx}"]`);
      if (btn) btn.click();
      return;
    }
    ensureRadioGraph();
    if (audio.paused) {
      const p = audio.play(); if (p && typeof p.catch === 'function') p.catch(() => {});
    } else audio.pause();
  }
  function startRadioLoop() {
    ensureRadioGraph();
    setRadioTheme(currentTrack);
    if (radioGraph && radioGraph.ctx.state === 'suspended') radioGraph.ctx.resume().catch(() => {});
    if (!radioRaf) radioRaf = requestAnimationFrame(radioFrame);
  }
  function radioFrame() {
    radioRaf = 0;
    if (!audio) return;
    const active = !audio.paused && !audio.ended;
    if (active && radioGraph) {
      if (radioGraph.ctx.state === 'suspended') radioGraph.ctx.resume().catch(() => {});
      radioGraph.analyser.getByteFrequencyData(radioGraph.data);
      const d = radioGraph.data, n = d.length;
      let b = 0, m = 0;
      const bEnd = Math.min(8, n), mEnd = Math.min(48, n);
      for (let i = 1; i < bEnd; i++) b += d[i];
      for (let i = bEnd; i < mEnd; i++) m += d[i];
      b /= Math.max(1, bEnd - 1); m /= Math.max(1, mEnd - bEnd);
      const bass = Math.min(1, b / 255), level = Math.min(1, (b * 0.7 + m * 0.3) / 255);
      radioGraph.bass += (bass - radioGraph.bass) * 0.35;
      radioGraph.energy += (level - radioGraph.energy) * 0.28;
    } else if (radioGraph) {
      radioGraph.bass *= 0.9; radioGraph.energy *= 0.9;
    }
    const energy = radioGraph ? radioGraph.energy : 0;
    const bass = radioGraph ? radioGraph.bass : 0;
    window.__winterAudio = { active, bass, energy, track: currentTrack };
    const world = document.getElementById('world');
    if (world) world.classList.toggle('is-radio-on', active);
    const root = document.documentElement;
    root.style.setProperty('--radio-level', energy.toFixed(3));
    root.style.setProperty('--radio-bass', bass.toFixed(3));
    if (active || energy > 0.012) radioRaf = requestAnimationFrame(radioFrame);
    else {
      window.__winterAudio = { active: false, bass: 0, energy: 0, track: currentTrack };
      if (world) world.classList.remove('is-radio-on');
    }
  }
  if (audio) {
    audio.addEventListener('play', startRadioLoop);
    audio.addEventListener('pause', () => { if (!radioRaf) radioRaf = requestAnimationFrame(radioFrame); });
    audio.addEventListener('ended', () => { if (!radioRaf) radioRaf = requestAnimationFrame(radioFrame); });
  }
  setRadioTheme(currentMood === 'blue' ? 1 : currentMood === 'saddle' ? 2 : 0);

  try {
    const savedMood = window.localStorage.getItem(MOOD_KEY);
    if (savedMood && MOOD_NAMES[savedMood]) currentMood = savedMood;
  } catch (e) { /* ignore */ }

  function applyMood(mood, persist = true) {
    if (!MOOD_NAMES[mood]) mood = 'snow';
    currentMood = mood;
    document.documentElement.dataset.mood = mood;
    $$('.mood-dot').forEach((dot) => {
      const on = dot.dataset.mood === mood;
      dot.classList.toggle('is-active', on);
      dot.setAttribute('aria-pressed', String(on));
    });
    const nameEl = $('#moodName');
    if (nameEl) nameEl.textContent = MOOD_NAMES[mood];
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute('content', MOOD_THEME[mood]);
    if (persist) { try { window.localStorage.setItem(MOOD_KEY, mood); } catch (e) { /* ignore */ } }
    // 让底部试听条也跟着配色换歌（正在播放/迷你播放器打开时不打断）
    if (dockPlay && !(audio && !audio.paused) && (!miniPlayer || miniPlayer.hidden)) {
      const idx = MOOD_TRACKS[mood] ?? 0;
      const titles = ['Spark', 'BLUE', 'Saddle Up'];
      dockPlay.dataset.track = String(idx);
      dockPlay.setAttribute('aria-label', `播放 ${titles[idx]}`);
      const dockTitle = $('#dockTitle');
      if (dockTitle) dockTitle.textContent = titles[idx];
    }
    if (worldApi && typeof worldApi.setMood === 'function') worldApi.setMood(mood);
  }
  $$('.mood-dot').forEach((dot) => dot.addEventListener('click', () => applyMood(dot.dataset.mood)));

  /* ---------- 一盒 WINTER（原创入坑礼包） ---------- */
  const BOX = {
    stages: [
      { title: 'BLACK MAMBA', sub: 'KBS K-Choreo 8K · 2020.11.27', img: 'assets/img/video-poster/early.webp' },
      { title: 'NEXT LEVEL', sub: 'SBS 人气歌谣 · 2021.05.30', img: 'assets/img/video-poster/rise.webp' },
      { title: 'PREDEBUT DANCE FILM', sub: '出道前影像 · 100 秒', img: 'assets/img/video-poster/predebut.webp' },
      { title: 'SPARK', sub: '《Spark》时期 · 影像片段', img: 'assets/img/video-poster/entrance.webp' },
      { title: 'THE WISH', sub: '许愿 · 影像片段', img: 'assets/img/video-poster/finale.webp' }
    ],
    solos: [
      { title: 'Spark', sub: 'SOLO 01 · 2024.10.09', img: 'assets/img/spark-cover.webp' },
      { title: 'BLUE', sub: 'SOLO 02 · 2025.11.17', img: 'assets/img/solo-blue.webp' },
      { title: 'Saddle Up', sub: 'SOLO 03 · 2026.09.14', img: 'assets/img/solo-saddle.webp' }
    ],
    photos: [
      { title: '初雪', img: 'assets/img/gallery-first-snow.webp' },
      { title: '烛光', img: 'assets/img/gallery-the-wish.webp' },
      { title: '舞台上的光', img: 'assets/img/gallery-stage-wide.webp' },
      { title: '日光之下', img: 'assets/img/gallery-daylight.webp' },
      { title: '蓝色瞬间', img: 'assets/img/gallery-stage-blue.webp' },
      { title: '写给 WINTER', img: 'assets/img/gallery-letter.webp' }
    ],
    facts: [
      'WINTER 的生日是 1 月 1 日，新年的第一天。',
      '她 2001 年出生在釜山。',
      '2020 年 11 月 17 日，她随 aespa 以《Black Mamba》出道。',
      '《Spark》是她的首支 solo 曲，公开于 2024 年 10 月 9 日。',
      '《初雪》Cover 是她的第二支千万直拍。',
      '《BLUE》发行于 2025 年 11 月 17 日。',
      '《Saddle Up》发行于 2026 年 9 月 14 日。',
      '第一次知道她，可以是任何一个舞台。'
    ]
  };
  const snowboxModal = $('#snowboxModal');
  const snowbox = $('#snowbox');
  const snowboxIntro = $('#snowboxIntro');
  const snowboxResult = $('#snowboxResult');
  const snowboxOpenBtn = $('#snowboxOpen');
  const snowboxAgainBtn = $('#snowboxAgain');
  const snowboxSaveBtn = $('#snowboxSave');
  const snowboxGoBtn = $('#snowboxGo');
  const snowboxCopyBtn = $('#snowboxCopy');
  let boxPick = null;

  function pickOne(list, previous) {
    let value = list[Math.floor(Math.random() * list.length)];
    if (list.length > 1 && previous) {
      let guard = 0;
      while (value === previous && guard++ < 12) value = list[Math.floor(Math.random() * list.length)];
    }
    return value;
  }

  function rollBox() {
    const prev = boxPick || {};
    const stage = pickOne(BOX.stages, prev.stage);
    const solo = pickOne(BOX.solos, prev.solo);
    const photo = pickOne(BOX.photos, prev.photo);
    const fact = pickOne(BOX.facts, prev.fact);
    boxPick = { stage, solo, photo, fact };
    const setImg = (id, src, alt) => { const el = $(id); if (el) { el.src = src; el.alt = alt; } };
    setImg('#boxStageImg', stage.img, `${stage.title} 封面`);
    setImg('#boxSoloImg', solo.img, `${solo.title} 封面`);
    setImg('#boxPhotoImg', photo.img, `WINTER ${photo.title} 照片`);
    const st = $('#boxStageTitle'); if (st) st.textContent = stage.title;
    const ss = $('#boxStageSub'); if (ss) ss.textContent = stage.sub;
    const ot = $('#boxSoloTitle'); if (ot) ot.textContent = solo.title;
    const os = $('#boxSoloSub'); if (os) os.textContent = solo.sub;
    const pc = $('#boxPhotoCap'); if (pc) pc.textContent = photo.title;
    const bf = $('#boxFact'); if (bf) bf.textContent = fact;
    if (snowboxResult) {
      snowboxResult.style.animation = 'none';
      void snowboxResult.offsetWidth;
      snowboxResult.style.animation = '';
    }
  }

  function openSnowbox() {
    if (!snowboxModal) return;
    if (snowboxIntro) snowboxIntro.hidden = false;
    if (snowboxResult) snowboxResult.hidden = true;
    if (snowbox) snowbox.classList.remove('is-opening');
    if (snowboxOpenBtn) snowboxOpenBtn.disabled = false;
    snowboxModal.showModal();
    syncLock();
  }
  $$('[data-open-snowbox]').forEach((btn) => btn.addEventListener('click', openSnowbox));
  if (snowboxOpenBtn) {
    snowboxOpenBtn.addEventListener('click', () => {
      if (!snowbox) return;
      rollBox();
      snowboxOpenBtn.disabled = true;
      snowbox.classList.add('is-opening');
      window.setTimeout(() => {
        if (snowboxIntro) snowboxIntro.hidden = true;
        if (snowboxResult) snowboxResult.hidden = false;
        snowboxOpenBtn.disabled = false;
        snowbox.classList.remove('is-opening');
      }, 620);
    });
  }
  if (snowboxAgainBtn) snowboxAgainBtn.addEventListener('click', rollBox);
  if (snowboxGoBtn) snowboxGoBtn.addEventListener('click', () => snowboxModal && snowboxModal.close());

  function loadBoxImage(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }
  function canvasRoundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }
  function drawCover(ctx, img, x, y, w, h) {
    if (!img || !img.width) return;
    const scale = Math.max(w / img.width, h / img.height);
    const sw = w / scale, sh = h / scale;
    const sx = (img.width - sw) / 2, sy = (img.height - sh) / 2;
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  }
  function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    let line = '', lines = 0;
    for (const ch of text) {
      if (ctx.measureText(line + ch).width > maxWidth && line) {
        ctx.fillText(line, x, y + lines * lineHeight);
        line = ch; lines++;
        if (lines >= maxLines) return;
      } else line += ch;
    }
    if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
  }
  async function saveBoxCard() {
    if (!boxPick) return;
    const canvas = document.createElement('canvas');
    canvas.width = 1080; canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    const bg = ctx.createLinearGradient(0, 0, 1080, 1350);
    bg.addColorStop(0, '#0A1C2B'); bg.addColorStop(0.55, '#15293B'); bg.addColorStop(1, '#2A1E33');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 1080, 1350);
    for (let i = 0; i < 150; i++) {
      ctx.fillStyle = `rgba(255,255,255,${(0.1 + Math.random() * 0.5).toFixed(2)})`;
      ctx.beginPath(); ctx.arc(Math.random() * 1080, Math.random() * 1350, Math.random() * 1.7 + 0.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#E8B9A6'; ctx.font = '600 22px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillText('WINTERLAND · 金旼炡', 64, 86);
    ctx.fillStyle = '#F8F4EA'; ctx.font = '600 68px "SimSun", "Songti SC", serif';
    ctx.fillText('一盒 WINTER', 60, 178);
    ctx.fillStyle = 'rgba(244,239,228,.72)'; ctx.font = '24px "Microsoft YaHei", sans-serif';
    ctx.fillText('随机抽到的一盒内容', 64, 224);
    const items = [
      { label: '一个舞台', title: boxPick.stage.title, sub: boxPick.stage.sub, img: boxPick.stage.img },
      { label: '一首歌', title: boxPick.solo.title, sub: boxPick.solo.sub, img: boxPick.solo.img },
      { label: '一张照片', title: boxPick.photo.title, sub: 'WINTER · 0101', img: boxPick.photo.img }
    ];
    const images = await Promise.all(items.map((it) => loadBoxImage(it.img)));
    items.forEach((it, i) => {
      const x = 64 + i * 320, y = 270, w = 300, h = 430;
      canvasRoundRect(ctx, x, y, w, h, 24);
      ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.save();
      canvasRoundRect(ctx, x + 1, y + 1, w - 2, 205, 23); ctx.clip();
      ctx.fillStyle = '#0B1A24'; ctx.fillRect(x, y, w, 205);
      drawCover(ctx, images[i], x, y, w, 205);
      ctx.restore();
      ctx.fillStyle = '#E8B9A6'; ctx.font = '600 16px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillText(it.label, x + 20, y + 242);
      ctx.fillStyle = '#F8F4EA'; ctx.font = '600 29px "SimSun", "Songti SC", serif';
      ctx.fillText(it.title, x + 20, y + 288, 260);
      ctx.fillStyle = 'rgba(244,239,228,.6)'; ctx.font = '15px "Microsoft YaHei", sans-serif';
      ctx.fillText(it.sub, x + 20, y + 318, 260);
    });
    ctx.fillStyle = '#F2E4CE'; canvasRoundRect(ctx, 64, 744, 952, 300, 28); ctx.fill();
    ctx.fillStyle = '#A9684B'; ctx.font = '600 16px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillText('一条小事', 100, 800);
    ctx.fillStyle = '#1B2B35'; ctx.font = '600 40px "SimSun", "Songti SC", serif';
    wrapCanvasText(ctx, boxPick.fact, 100, 872, 876, 60, 3);
    ctx.fillStyle = 'rgba(244,239,228,.55)'; ctx.font = '20px "Microsoft YaHei", sans-serif';
    ctx.fillText('WINTERLAND · 0101', 64, 1268);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `winterland-box-${Date.now()}.jpg`;
    document.body.appendChild(a); a.click(); a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    if (snowboxSaveBtn) {
      const old = snowboxSaveBtn.textContent;
      snowboxSaveBtn.textContent = '已保存 ✓';
      window.setTimeout(() => { snowboxSaveBtn.textContent = old; }, 1600);
    }
  }
  if (snowboxSaveBtn) snowboxSaveBtn.addEventListener('click', saveBoxCard);
  if (snowboxCopyBtn) snowboxCopyBtn.addEventListener('click', async () => {
    if (!boxPick) return;
    const url = window.location.href.split('?')[0].split('#')[0];
    const text = `我在 WINTERLAND 抽到一盒 WINTER：舞台《${boxPick.stage.title}》、歌曲《${boxPick.solo.title}》、照片「${boxPick.photo.title}」。${url}`;
    const markDone = () => { const old = snowboxCopyBtn.textContent; snowboxCopyBtn.textContent = '已复制 ✓'; window.setTimeout(() => { snowboxCopyBtn.textContent = old; }, 1500); };
    try {
      if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); markDone(); return; }
      throw new Error('clipboard unavailable');
    } catch (e) {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (err) { /* ignore */ }
      ta.remove();
      if (ok) markDone(); else window.prompt('复制这段文案：', text);
    }
  });

  /* ---------- 雪国明信片工坊（原创） ---------- */
  const POSTCARD_PHOTOS = [
    { src: 'assets/img/gallery-first-snow.webp', label: '初雪' },
    { src: 'assets/img/gallery-the-wish.webp', label: '烛光' },
    { src: 'assets/img/gallery-stage-wide.webp', label: '舞台' },
    { src: 'assets/img/about-winter.webp', label: 'WINTER' },
    { src: 'assets/img/gallery-daylight.webp', label: '日光' }
  ];
  const POSTCARD_TONES = {
    snow: { paper: '#F5EFE4', accent: '#BE6A78', ink: '#1B2B35' },
    spark: { paper: '#F7EFDF', accent: '#C18449', ink: '#2B2222' },
    blue: { paper: '#EDF3F8', accent: '#4B7FA8', ink: '#142430' },
    saddle: { paper: '#F5EBEA', accent: '#B35E7C', ink: '#2A1E26' }
  };
  const postcardModal = $('#postcardModal');
  const postcardCanvas = $('#postcardCanvas');
  const postcardCtx = postcardCanvas ? postcardCanvas.getContext('2d') : null;
  const postcardMessage = $('#postcardMessage');
  const postcardSign = $('#postcardSign');
  const postcardCount = $('#postcardCount');
  const postcardSaveBtn = $('#postcardSave');
  const postcardRandomBtn = $('#postcardRandom');
  let postcardPhoto = 0;
  let postcardTone = 'snow';
  let postcardTimer = null;
  let postcardDrawToken = 0;

  function updatePostcardCount() {
    if (postcardCount && postcardMessage) postcardCount.textContent = String(postcardMessage.value.length);
  }
  function syncPostcardChoosers() {
    $$('.postcard-photo').forEach((b) => b.classList.toggle('is-active', Number(b.dataset.postcardPhoto) === postcardPhoto));
    $$('.postcard-tone').forEach((b) => b.classList.toggle('is-active', b.dataset.postcardTone === postcardTone));
  }
  function wrapPostcardParagraph(ctx, text, maxWidth) {
    const lines = [];
    String(text || '').replace(/\r/g, '').split('\n').forEach((para) => {
      if (!para.trim()) { lines.push(''); return; }
      let line = '';
      for (const ch of para) {
        if (ctx.measureText(line + ch).width > maxWidth && line) { lines.push(line); line = ch; } else line += ch;
      }
      if (line) lines.push(line);
    });
    return lines;
  }
  async function drawPostcard() {
    if (!postcardCanvas || !postcardCtx) return;
    const token = ++postcardDrawToken;
    const c = postcardCtx, W = postcardCanvas.width, H = postcardCanvas.height;
    const tone = POSTCARD_TONES[postcardTone] || POSTCARD_TONES.snow;
    const photo = POSTCARD_PHOTOS[postcardPhoto] || POSTCARD_PHOTOS[0];
    const img = await loadBoxImage(photo.src);
    if (token !== postcardDrawToken) return;
    c.clearRect(0, 0, W, H); c.fillStyle = tone.paper; c.fillRect(0, 0, W, H);
    const PW = 720;
    c.save(); c.beginPath(); c.rect(0, 0, PW, H); c.clip(); c.fillStyle = '#0B1A24'; c.fillRect(0, 0, PW, H);
    if (img) drawCover(c, img, 0, 0, PW, H);
    else { const grad = c.createLinearGradient(0, 0, PW, H); grad.addColorStop(0, '#25445a'); grad.addColorStop(1, '#9bbccf'); c.fillStyle = grad; c.fillRect(0, 0, PW, H); }
    const vg = c.createLinearGradient(0, 0, PW, 0);
    vg.addColorStop(0, 'rgba(4,14,22,.10)'); vg.addColorStop(.45, 'rgba(4,14,22,0)'); vg.addColorStop(.86, 'rgba(4,14,22,.08)'); vg.addColorStop(1, 'rgba(4,14,22,.38)');
    c.fillStyle = vg; c.fillRect(0, 0, PW, H);
    c.fillStyle = 'rgba(255,255,255,.72)'; c.font = '600 15px "Segoe UI","Microsoft YaHei",sans-serif'; c.fillText('WINTER · 0101', 34, H - 30);
    c.restore();
    for (let i = 0; i < 160; i++) { c.fillStyle = `rgba(30,40,50,${(0.015 + Math.random() * 0.035).toFixed(3)})`; c.fillRect(PW + 10 + Math.random() * (W - PW - 20), 10 + Math.random() * (H - 20), 1.2, 1.2); }
    c.fillStyle = tone.accent; c.fillRect(PW - 5, 0, 5, H);
    c.strokeStyle = tone.accent + '66'; c.lineWidth = 1.5; c.strokeRect(PW + 22, 24, W - PW - 46, H - 48);
    c.fillStyle = tone.accent; c.font = '700 20px "Segoe UI","Microsoft YaHei",sans-serif'; c.fillText('WINTERLAND', PW + 44, 78);
    c.fillStyle = tone.ink; c.font = '600 24px "SimSun","Songti SC",serif'; c.fillText('金旼炡 · POSTCARD', PW + 44, 112);
    c.strokeStyle = tone.accent + '55'; c.lineWidth = 1; c.beginPath(); c.moveTo(PW + 44, 134); c.lineTo(W - 44, 134); c.stroke();
    // postage stamp
    const sx = W - 146, sy = 50, sw = 90, sh = 112;
    c.fillStyle = tone.accent + '22'; c.fillRect(sx, sy, sw, sh);
    c.strokeStyle = tone.accent; c.lineWidth = 2; c.setLineDash([5, 4]); c.strokeRect(sx, sy, sw, sh); c.setLineDash([]);
    c.textAlign = 'center'; c.fillStyle = tone.accent; c.font = '700 36px "Bodoni MT","Didot","Times New Roman",serif'; c.fillText('0101', sx + sw / 2, sy + 58);
    c.font = '600 11px "Segoe UI","Microsoft YaHei",sans-serif'; c.fillText('WINTER·ISSUE', sx + sw / 2, sy + 82);
    c.font = '23px serif'; c.fillText('❄', sx + sw / 2, sy + 104); c.textAlign = 'left';
    // postmark
    c.save(); c.translate(W - 206, 188); c.rotate(-0.18); c.globalAlpha = 0.55; c.strokeStyle = tone.accent; c.lineWidth = 2.2;
    c.beginPath(); c.arc(0, 0, 36, 0, Math.PI * 2); c.stroke(); c.beginPath(); c.arc(0, 0, 28, 0, Math.PI * 2); c.stroke();
    c.fillStyle = tone.accent; c.textAlign = 'center'; c.font = '700 17px "Segoe UI","Microsoft YaHei",sans-serif'; c.fillText('0101', 0, 5); c.font = '700 6.5px "Segoe UI",sans-serif'; c.fillText('WINTERLAND', 0, -14);
    for (let i = 0; i < 3; i++) { c.beginPath(); for (let x = -98; x <= -42; x += 3) { const y = (i - 1) * 10 + Math.sin(x * 0.35 + i) * 3; if (x === -98) c.moveTo(x, y); else c.lineTo(x, y); } c.lineWidth = 1.5; c.stroke(); }
    c.restore(); c.textAlign = 'left'; c.globalAlpha = 1;
    // message with auto-fit
    const text = (postcardMessage ? postcardMessage.value : '').trim() || '冬天快乐。';
    const maxW = W - PW - 88, areaTop = 252, areaBottom = 632;
    let fontSize = 29, lines = [], lineH = 0;
    do {
      c.font = `500 ${fontSize}px "Noto Serif SC","Songti SC","STSong","SimSun",serif`;
      lineH = Math.round(fontSize * 1.6); lines = wrapPostcardParagraph(c, text, maxW);
      if (lines.length * lineH <= areaBottom - areaTop) break;
      fontSize -= 2;
    } while (fontSize >= 20);
    c.fillStyle = tone.ink;
    const maxLines = Math.floor((areaBottom - areaTop) / lineH);
    lines.slice(0, maxLines).forEach((line, i) => c.fillText(line, PW + 44, areaTop + i * lineH));
    // signature + footer
    const sign = (postcardSign ? postcardSign.value : '').trim() || '—— 一位粉丝';
    c.font = 'italic 500 24px "Noto Serif SC","Songti SC","STSong","SimSun",serif'; c.fillStyle = tone.ink; c.textAlign = 'right'; c.fillText(sign, W - 44, 664); c.textAlign = 'left';
    c.strokeStyle = tone.accent + '44'; c.beginPath(); c.moveTo(PW + 44, 710); c.lineTo(W - 44, 710); c.stroke();
    c.fillStyle = tone.accent; c.font = '600 11px "Segoe UI","Microsoft YaHei",sans-serif'; c.fillText('FAN-MADE POSTCARD · WINTERLAND', PW + 44, 738);
    c.fillStyle = tone.ink + '99'; c.font = '11px "Microsoft YaHei",sans-serif'; c.textAlign = 'right'; c.fillText('WINTER · 金旼炡 · ISSUE 0101', W - 44, 738); c.textAlign = 'left';
  }
  function schedulePostcard() { window.clearTimeout(postcardTimer); postcardTimer = window.setTimeout(drawPostcard, 100); }
  function openPostcard() {
    if (!postcardModal || postcardModal.open) return;
    postcardTone = POSTCARD_TONES[currentMood] ? currentMood : 'snow';
    syncPostcardChoosers(); updatePostcardCount();
    postcardModal.showModal(); syncLock(); drawPostcard();
  }
  $$('[data-open-postcard]').forEach((btn) => btn.addEventListener('click', openPostcard));
  $$('.postcard-photo').forEach((btn) => btn.addEventListener('click', () => { postcardPhoto = Number(btn.dataset.postcardPhoto) || 0; syncPostcardChoosers(); drawPostcard(); }));
  $$('.postcard-tone').forEach((btn) => btn.addEventListener('click', () => { postcardTone = btn.dataset.postcardTone; syncPostcardChoosers(); drawPostcard(); }));
  if (postcardMessage) postcardMessage.addEventListener('input', () => { updatePostcardCount(); schedulePostcard(); });
  if (postcardSign) postcardSign.addEventListener('input', schedulePostcard);
  if (postcardRandomBtn) postcardRandomBtn.addEventListener('click', () => {
    postcardPhoto = Math.floor(Math.random() * POSTCARD_PHOTOS.length);
    const keys = Object.keys(POSTCARD_TONES); postcardTone = keys[Math.floor(Math.random() * keys.length)];
    syncPostcardChoosers(); drawPostcard();
  });
  if (postcardSaveBtn) postcardSaveBtn.addEventListener('click', async () => {
    if (!postcardCanvas) return;
    const blob = await new Promise((res) => postcardCanvas.toBlob(res, 'image/jpeg', 0.93));
    if (!blob) return;
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `winterland-postcard-${Date.now()}.jpg`;
    document.body.appendChild(a); a.click(); a.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    const old = postcardSaveBtn.textContent; postcardSaveBtn.textContent = '已保存 ✓'; window.setTimeout(() => { postcardSaveBtn.textContent = old; }, 1600);
  });
  updatePostcardCount(); syncPostcardChoosers();

  /* ---------- 初见纪念票（原创） ---------- */
  const ticketModal = $('#ticketModal');
  const ticketForm = $('#ticketForm');
  const ticketPreview = $('#ticketPreview');
  const ticketCanvas = $('#ticketCanvas');
  const ticketError = $('#ticketError');
  const ticketYear = $('#ticketYear');
  const ticketFirst = $('#ticketFirst');
  const ticketNote = $('#ticketNote');
  const ticketName = $('#ticketName');
  let ticketCoverPromise = null;
  function loadTicketImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('ticket image load failed'));
      img.src = src;
    });
  }

  function ticketRoundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }
  function ticketSpaced(ctx, text, x, y, spacing) {
    let cx = x;
    for (const ch of String(text)) {
      ctx.fillText(ch, cx, y);
      cx += ctx.measureText(ch).width + spacing;
    }
  }
  function ticketFontSize(ctx, text, weight, size, family, maxWidth) {
    let fs = size;
    for (; fs >= 15; fs -= 2) {
      ctx.font = `${weight} ${fs}px ${family}`;
      if (ctx.measureText(text).width <= maxWidth) return fs;
    }
    return 15;
  }
  function ticketWrap(ctx, text, maxWidth, maxLines) {
    const lines = [];
    let line = '';
    for (const ch of String(text)) {
      if (ch === '\n') { lines.push(line); line = ''; continue; }
      if (line && ctx.measureText(line + ch).width > maxWidth) { lines.push(line); line = ch; }
      else line += ch;
    }
    if (line) lines.push(line);
    if (lines.length > maxLines) {
      lines.length = maxLines;
      lines[maxLines - 1] = lines[maxLines - 1].slice(0, -1) + '…';
    }
    return lines;
  }
  function ticketHash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(16).toUpperCase().padStart(8, '0').slice(0, 4);
  }

  async function drawFirstTicket(info) {
    if (!ticketCanvas) return;
    const ctx = ticketCanvas.getContext('2d');
    if (!ctx) return;
    const W = 1200, H = 800;
    ctx.clearRect(0, 0, W, H);
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#081C2B'); bg.addColorStop(.52, '#103449'); bg.addColorStop(1, '#06131F');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

    let glow = ctx.createRadialGradient(950, 70, 20, 950, 70, 520);
    glow.addColorStop(0, 'rgba(122,196,238,.28)'); glow.addColorStop(1, 'rgba(122,196,238,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    glow = ctx.createRadialGradient(140, 760, 20, 140, 760, 420);
    glow.addColorStop(0, 'rgba(217,139,143,.16)'); glow.addColorStop(1, 'rgba(217,139,143,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);

    let seed = (Number(info.year) || 2020) * 7919 + 104729;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    for (let i = 0; i < 110; i++) {
      const x = rnd() * 840, y = rnd() * H, r = 0.6 + rnd() * 1.8, a = 0.15 + rnd() * 0.35;
      ctx.fillStyle = `rgba(235,246,255,${a.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }

    ctx.fillStyle = 'rgba(255,255,255,.055)'; ctx.fillRect(840, 0, 360, H);
    ctx.save();
    ctx.strokeStyle = 'rgba(244,234,219,.32)'; ctx.lineWidth = 2; ctx.setLineDash([8, 8]);
    ctx.beginPath(); ctx.moveTo(840, 36); ctx.lineTo(840, 764); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#06131F';
    ctx.beginPath(); ctx.arc(840, 0, 22, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(840, H, 22, 0, Math.PI * 2); ctx.fill();

    if (!ticketCoverPromise) ticketCoverPromise = loadTicketImage('assets/img/about-winter.webp').catch(() => null);
    const img = await ticketCoverPromise;
    const px = 58, py = 148, pw = 220, ph = 292;
    ctx.save();
    ticketRoundRect(ctx, px, py, pw, ph, 18); ctx.clip();
    if (img && img.width) {
      const targetAspect = pw / ph, srcAspect = img.width / img.height;
      let sw = img.width, sh = img.height, sx = 0, sy = 0;
      if (srcAspect > targetAspect) { sw = img.height * targetAspect; sx = (img.width - sw) / 2; }
      else { sh = img.width / targetAspect; sy = (img.height - sh) * 0.22; }
      ctx.drawImage(img, sx, sy, sw, sh, px, py, pw, ph);
    } else {
      const pg = ctx.createLinearGradient(px, py, px + pw, py + ph);
      pg.addColorStop(0, '#2C6D91'); pg.addColorStop(1, '#0C2639');
      ctx.fillStyle = pg; ctx.fillRect(px, py, pw, ph);
      ctx.fillStyle = 'rgba(244,234,219,.8)'; ctx.font = '600 80px Georgia,serif';
      ctx.textAlign = 'center'; ctx.fillText('W', px + pw / 2, py + 180); ctx.textAlign = 'left';
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(244,234,219,.3)'; ctx.lineWidth = 1.5;
    ticketRoundRect(ctx, px, py, pw, ph, 18); ctx.stroke();

    ctx.fillStyle = '#DCC19B'; ctx.font = '600 22px Georgia,"Times New Roman",serif'; ctx.fillText('WINTER', px, 474);
    ctx.fillStyle = 'rgba(244,234,219,.58)'; ctx.font = '400 14px "Microsoft YaHei","PingFang SC",sans-serif'; ctx.fillText('0101 · aespa', px, 498);

    ctx.fillStyle = '#D9B7A7'; ctx.font = '700 16px "Microsoft YaHei","PingFang SC",sans-serif';
    ticketSpaced(ctx, 'WINTERLAND · FIRST MEETING TICKET', 316, 88, 2);
    ctx.fillStyle = '#F7F0E4'; ctx.font = '600 112px Georgia,"Times New Roman",serif'; ctx.fillText(String(info.year), 310, 208);
    ctx.fillStyle = 'rgba(244,234,219,.58)'; ctx.font = '400 19px "Microsoft YaHei","PingFang SC",sans-serif'; ctx.fillText('认识金旼炡的那一年', 316, 246);

    ctx.fillStyle = '#D9B7A7'; ctx.font = '700 14px "Microsoft YaHei","PingFang SC",sans-serif';
    ticketSpaced(ctx, 'FIRST SONG / STAGE', 316, 302, 1.6);
    const fam = 'Georgia,"Times New Roman","Songti SC","SimSun",serif';
    const firstSize = ticketFontSize(ctx, info.first, '600', 32, fam, 494);
    ctx.fillStyle = '#F7F0E4'; ctx.font = `600 ${firstSize}px ${fam}`; ctx.fillText(info.first, 316, 344);

    ctx.strokeStyle = 'rgba(244,234,219,.16)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(316, 376); ctx.lineTo(806, 376); ctx.stroke();
    ctx.fillStyle = '#D9B7A7'; ctx.font = '700 14px "Microsoft YaHei","PingFang SC",sans-serif';
    ticketSpaced(ctx, 'A LINE FROM THAT TIME', 316, 408, 1.6);
    ctx.fillStyle = 'rgba(244,234,219,.86)'; ctx.font = '400 22px "Microsoft YaHei","PingFang SC",sans-serif';
    const noteLines = ticketWrap(ctx, info.note || '在冬天，第一次认识了她。', 490, 3);
    noteLines.forEach((line, i) => ctx.fillText(line, 316, 442 + i * 34));

    ctx.fillStyle = '#F7F0E4'; ctx.font = '500 22px "Microsoft YaHei","PingFang SC",sans-serif';
    ctx.fillText(`署名 — ${info.name}`, 316, 696);
    ctx.fillStyle = 'rgba(244,234,219,.52)'; ctx.font = '400 13px "Microsoft YaHei","PingFang SC",sans-serif';
    ticketSpaced(ctx, 'WINTERLAND · 金旼炡 · 粉丝自制纪念票', 316, 736, 0.6);

    ctx.fillStyle = '#D9B7A7'; ctx.font = '700 15px "Microsoft YaHei","PingFang SC",sans-serif';
    ticketSpaced(ctx, 'ADMIT ONE', 872, 64, 2.2);
    ctx.fillStyle = '#F7F0E4'; ctx.font = '600 50px "SimSun","Songti SC",serif';
    ['初', '见', '纪', '念', '票'].forEach((ch, i) => ctx.fillText(ch, 985, 150 + i * 74));

    ctx.save(); ctx.translate(985, 548); ctx.strokeStyle = 'rgba(244,234,219,.45)'; ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -22); ctx.moveTo(0, -12); ctx.lineTo(-5, -17); ctx.moveTo(0, -12); ctx.lineTo(5, -17); ctx.stroke();
    }
    ctx.restore();

    const serial = ticketHash(`${info.year}|${info.first}|${info.name}|${info.note}`);
    ctx.fillStyle = '#F4EADB';
    let bx = 872, bs = (Number(info.year) || 2020) * 131 + 37;
    const brnd = () => { bs = (bs * 9301 + 49297) % 233280; return bs / 233280; };
    while (bx < 1162) {
      const bw = 2 + Math.floor(brnd() * 4);
      if (brnd() > 0.42) ctx.fillRect(bx, 608, bw, 62);
      bx += bw + 2 + Math.floor(brnd() * 3);
    }
    ctx.fillStyle = 'rgba(244,234,219,.8)'; ctx.font = '400 14px "Courier New",monospace';
    ctx.fillText(`No. WN-${info.year}-${serial}`, 872, 700);
    ctx.fillStyle = 'rgba(244,234,219,.55)'; ctx.font = '400 14px "Microsoft YaHei","PingFang SC",sans-serif';
    ctx.fillText('只作纪念 · 不可入场', 872, 728);
  }

  function openTicketModal() {
    if (!ticketModal) return;
    if (ticketForm) ticketForm.hidden = false;
    if (ticketPreview) ticketPreview.hidden = true;
    if (ticketError) ticketError.textContent = '';
    if (!ticketModal.open) ticketModal.showModal();
    syncLock();
  }
  const openFirstTicketBtn = $('#openFirstTicket');
  if (openFirstTicketBtn) openFirstTicketBtn.addEventListener('click', openTicketModal);
  if (ticketModal) ticketModal.addEventListener('close', syncLock);

  if (ticketForm) {
    ticketForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (ticketError) ticketError.textContent = '';
      if (ticketYear) ticketYear.classList.remove('is-invalid');
      const year = ticketYear ? ticketYear.value : '';
      if (!year) {
        if (ticketError) ticketError.textContent = '先选一年，再生成纪念票。';
        if (ticketYear) { ticketYear.classList.add('is-invalid'); ticketYear.focus(); }
        return;
      }
      const info = {
        year,
        first: (ticketFirst && ticketFirst.value || '').trim().slice(0, 40) || '还没想起来',
        note: (ticketNote && ticketNote.value || '').trim().slice(0, 70),
        name: (ticketName && ticketName.value || '').trim().slice(0, 18) || '一位粉丝'
      };
      try {
        await drawFirstTicket(info);
        ticketForm.hidden = true;
        if (ticketPreview) ticketPreview.hidden = false;
        const dl = $('#ticketDownload'); if (dl) dl.focus({ preventScroll: true });
      } catch (err) {
        console.warn('[FirstTicket]', err);
        if (ticketError) ticketError.textContent = '纪念票生成失败，请再试一次。';
      }
    });
  }
  const ticketResetBtn = $('#ticketReset');
  if (ticketResetBtn) ticketResetBtn.addEventListener('click', () => {
    if (ticketForm) ticketForm.reset();
    if (ticketError) ticketError.textContent = '';
    if (ticketYear) ticketYear.classList.remove('is-invalid');
    if (ticketPreview) ticketPreview.hidden = true;
    if (ticketForm) ticketForm.hidden = false;
  });
  const ticketEditBtn = $('#ticketEdit');
  if (ticketEditBtn) ticketEditBtn.addEventListener('click', () => {
    if (ticketPreview) ticketPreview.hidden = true;
    if (ticketForm) ticketForm.hidden = false;
    if (ticketYear) ticketYear.focus();
  });
  const ticketDownloadBtn = $('#ticketDownload');
  if (ticketDownloadBtn) ticketDownloadBtn.addEventListener('click', () => {
    if (!ticketCanvas) return;
    ticketCanvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `winter-first-ticket-${ticketYear && ticketYear.value || '0101'}.png`;
      document.body.appendChild(a); a.click(); a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    }, 'image/png');
  });

  /* ---------- 夜游小岛（原创 3D 镜头导览） ---------- */
  const TOUR_DESC = [
    '先从名字和生日开始。金旼炡，2001 年 1 月 1 日，釜山。',
    '八段视频，从出道前到舞台。按类型筛，点开后才加载。',
    '三首 solo：Spark、BLUE、Saddle Up。',
    '从童年到现在的照片，按年份放好了。',
    '2001 到 2026，按年份排的几条时间线。',
    '生日是 1 月 1 日。这里也通向生日站。',
    '3D 时间线、虚拟展馆和 GOLDEN 房间。',
    '印章、几个小彩蛋，还有关于这个页面。'
  ];
  const tourWorldEl = $('.world');
  const tourCard = $('#tourCard');
  const tourKicker = $('#tourKicker');
  const tourTitle = $('#tourTitle');
  const tourDesc = $('#tourDesc');
  const tourDots = $('#tourDots');
  const tourPrev = $('#tourPrev');
  const tourNext = $('#tourNext');
  const tourExit = $('#tourExit');
  const tourOpen = $('#tourOpen');
  let touring = false;
  let tourIndex = 0;
  let tourTimer = null;

  function updateTourCard() {
    if (!tourCard) return;
    const name = (PLACES[tourIndex] && PLACES[tourIndex].name) || '';
    if (tourKicker) tourKicker.textContent = `NIGHT TOUR · ${pad2(tourIndex + 1)} / ${pad2(TOTAL)}`;
    if (tourTitle) tourTitle.textContent = name;
    if (tourDesc) tourDesc.textContent = TOUR_DESC[tourIndex] || '';
    if (tourDots) {
      tourDots.innerHTML = '';
      for (let i = 0; i < TOTAL; i++) {
        const d = document.createElement('i'); if (i === tourIndex) d.className = 'is-active'; tourDots.appendChild(d);
      }
    }
    if (tourPrev) tourPrev.disabled = tourIndex === 0;
    if (tourNext) tourNext.textContent = tourIndex === TOTAL - 1 ? '回到第一站 ↺' : '下一站 →';
  }
  function startTour() {
    if (!tourCard || !tourWorldEl) return;
    if (!worldApi || typeof worldApi.flyToPlace !== 'function') {
      if (!window.__winterTourQueued) {
        window.__winterTourQueued = true;
        window.addEventListener('winter-world-ready', () => { window.__winterTourQueued = false; startTour(); }, { once: true });
      }
      return;
    }
    touring = true; tourIndex = 0;
    tourWorldEl.classList.add('is-touring');
    tourCard.hidden = false;
    tourGo(0);
  }
  function stopTour(home = true) {
    if (!touring) return;
    touring = false;
    window.clearTimeout(tourTimer); tourTimer = null;
    if (tourWorldEl) tourWorldEl.classList.remove('is-touring');
    if (tourCard) { tourCard.hidden = true; tourCard.classList.remove('is-auto'); }
    if (home && worldApi && typeof worldApi.flyHome === 'function') worldApi.flyHome();
  }
  function tourGo(index) {
    if (!touring) return;
    tourIndex = (index + TOTAL) % TOTAL;
    selectPlace(tourIndex); markVisited(tourIndex); updateTourCard();
    if (worldApi && typeof worldApi.flyToPlace === 'function') worldApi.flyToPlace(tourIndex, 2800);
    if (tourCard) {
      tourCard.classList.remove('is-auto');
      void tourCard.offsetWidth;
      tourCard.classList.add('is-auto');
    }
    window.clearTimeout(tourTimer);
    tourTimer = window.setTimeout(() => { if (touring) tourGo(tourIndex + 1); }, 5400);
  }
  const startTourBtn = $('#startTour');
  if (startTourBtn) startTourBtn.addEventListener('click', startTour);
  if (tourNext) tourNext.addEventListener('click', () => tourGo(tourIndex + 1));
  if (tourPrev) tourPrev.addEventListener('click', () => tourGo(tourIndex - 1));
  if (tourExit) tourExit.addEventListener('click', () => stopTour(true));
  if (tourOpen) tourOpen.addEventListener('click', () => {
    const idx = tourIndex; stopTour(false);
    window.requestAnimationFrame(() => openPlace(idx));
  });
  document.addEventListener('keydown', (e) => {
    if (!touring) return;
    if (document.querySelector('dialog[open]') || (placeLayer && !placeLayer.hidden)) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); tourGo(tourIndex + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); tourGo(tourIndex - 1); }
    else if (e.key === 'Escape') { e.preventDefault(); stopTour(true); }
  });

  /* ---------- 三题入坑向导（原创） ---------- */
  const GUIDE_QUESTIONS = [
    {
      title: '你最容易因为什么开始了解一个艺人？',
      options: [
        { label: '舞台和直拍', desc: '先看跳得怎么样，现场是什么感觉', scores: { stage: 2 } },
        { label: '歌和声音', desc: '先听歌，再慢慢认识人', scores: { sound: 2 } },
        { label: '照片和氛围', desc: '一张照片顺眼，就愿意多看两眼', scores: { photo: 2 } },
        { label: '性格和经历', desc: '先知道她是谁、经历过什么', scores: { story: 2 } }
      ]
    },
    {
      title: '如果只有三分钟，你会先点开哪个？',
      options: [
        { label: '一段舞台', desc: '看完大概就知道她的舞台是什么样', scores: { stage: 2 } },
        { label: '一首歌', desc: '戴上耳机听一首完整版', scores: { sound: 2 } },
        { label: '几张照片', desc: '翻几张不同年份的照片', scores: { photo: 2 } },
        { label: '个人介绍', desc: '先把名字、生日、出道时间对上', scores: { story: 2 } }
      ]
    },
    {
      title: '你平时更喜欢哪种内容？',
      options: [
        { label: '有现场感的', desc: '舞台、直拍、现场', scores: { stage: 1 } },
        { label: '可以边听边做事的', desc: 'solo、歌单、翻唱', scores: { sound: 1 } },
        { label: '能安静翻看的', desc: '照片、杂志图、花絮', scores: { photo: 1 } },
        { label: '有时间线的', desc: '出道、回归、solo 的年份和节点', scores: { story: 1 } }
      ]
    }
  ];
  const GUIDE_ROUTES = {
    stage: {
      title: '先看舞台吧',
      desc: '比起先听别人怎么介绍，你更容易被现场吸引。先看两段直拍，再听一首歌就够了。',
      route: [
        { place: 1, kicker: '雪国剧场', title: '先看 NEXT LEVEL', note: '2021 年的舞台，动作和表情都清楚。' },
        { place: 2, kicker: '唱片店', title: '听 Saddle Up', note: '看完舞台，再听听她自己的歌。' },
        { place: 4, kicker: '雪道', title: '看 2021 年之后的几个节点', note: '把舞台放回时间里看，会更好记。' }
      ]
    },
    sound: {
      title: '先从歌开始',
      desc: '你更在意耳朵听到的东西。先听一首完整 solo，再顺着看舞台。',
      route: [
        { place: 2, kicker: '唱片店', title: '先听 BLUE', note: '一首完整的 solo，适合戴耳机听。' },
        { place: 1, kicker: '雪国剧场', title: '看 THE WISH', note: '听完歌，再看一个舞台。' },
        { place: 3, kicker: '相片馆', title: '翻 2024 年之后的照片', note: 'solo 时期的照片都在这。' }
      ]
    },
    photo: {
      title: '先翻照片',
      desc: '照片更容易让你记住一个人。从不同年份挑几张看，比一次补完所有物料轻松。',
      route: [
        { place: 3, kicker: '相片馆', title: '从《初雪》开始', note: '先看一张顺眼的，再按年份翻。' },
        { place: 0, kicker: '初见码头', title: '认识金旼炡', note: '名字、生日、出道时间，先对上。' },
        { place: 1, kicker: '雪国剧场', title: '看 BLACK MAMBA', note: '出道舞台，和照片里的她不太一样。' }
      ]
    },
    story: {
      title: '先认识她是谁',
      desc: '你喜欢先知道来龙去脉。把生日、出道、solo 的时间顺一遍，后面看舞台会更有意思。',
      route: [
        { place: 0, kicker: '初见码头', title: '先看基本资料', note: '名字、生日、出生地、出道时间。' },
        { place: 4, kicker: '雪道', title: '从 2001 看到 2026', note: '按年份排的八条时间线。' },
        { place: 5, kicker: '冬天小屋', title: '看 0101 倒计时', note: '生日是 1 月 1 日，这里也通向生日站。' }
      ]
    }
  };
  const guideModal = $('#guideModal');
  const guideQuiz = $('#guideQuiz');
  const guideResultEl = $('#guideResult');
  const guideOptionsEl = $('#guideOptions');
  const guideRouteList = $('#guideRoute');
  const routeBar = $('#routeBar');
  const routeBarStep = $('#routeBarStep');
  const routeBarTitle = $('#routeBarTitle');
  const routeBarNext = $('#routeBarNext');
  const routeBarExit = $('#routeBarExit');
  let guideStep = 0;
  let guideScores = { stage: 0, sound: 0, photo: 0, story: 0 };
  let guideRoute = null;
  let guideTour = null;

  function syncGuideBar() {
    if (!routeBar) return;
    if (!guideTour || !placeLayer || placeLayer.hidden) { routeBar.hidden = true; return; }
    const stop = guideTour.route[guideTour.index];
    if (!stop || stop.place !== currentPlace) { routeBar.hidden = true; return; }
    routeBar.hidden = false;
    if (routeBarStep) routeBarStep.textContent = `${guideTour.index + 1} / ${guideTour.route.length}`;
    if (routeBarTitle) routeBarTitle.textContent = stop.title;
    if (routeBarNext) routeBarNext.textContent = guideTour.index < guideTour.route.length - 1
      ? `下一站：${guideTour.route[guideTour.index + 1].title} →`
      : '路线走完，退出导览';
  }
  function startGuideStop(index) {
    if (!guideRoute || !guideModal) return;
    const item = guideRoute.route[index];
    if (!item) return;
    guideTour = { route: guideRoute.route.slice(), index };
    guideModal.close();
    window.requestAnimationFrame(() => openPlace(item.place));
  }

  function renderGuideQuestion() {
    const q = GUIDE_QUESTIONS[guideStep];
    if (!q) return;
    const kicker = $('#guideKicker'); if (kicker) kicker.textContent = `QUESTION ${guideStep + 1} / ${GUIDE_QUESTIONS.length}`;
    const title = $('#guideTitle'); if (title) title.textContent = q.title;
    const bar = $('#guideBar'); if (bar) bar.style.width = `${((guideStep + 1) / GUIDE_QUESTIONS.length) * 100}%`;
    if (!guideOptionsEl) return;
    guideOptionsEl.innerHTML = '';
    q.options.forEach((opt, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'guide-option';
      b.innerHTML = `<span class="guide-option__key">${'ABCD'[i]}</span><span><strong>${opt.label}</strong><small>${opt.desc}</small></span>`;
      b.addEventListener('click', () => {
        Object.entries(opt.scores).forEach(([k, v]) => { guideScores[k] += v; });
        if (guideStep < GUIDE_QUESTIONS.length - 1) { guideStep++; renderGuideQuestion(); }
        else showGuideResult();
      });
      guideOptionsEl.appendChild(b);
    });
  }
  function showGuideResult() {
    const order = ['stage', 'sound', 'photo', 'story'];
    let best = order[0];
    for (const k of order) if (guideScores[k] > guideScores[best]) best = k;
    guideRoute = GUIDE_ROUTES[best];
    const rt = $('#guideResultTitle'); if (rt) rt.textContent = guideRoute.title;
    const rd = $('#guideResultDesc'); if (rd) rd.textContent = guideRoute.desc;
    if (guideRouteList) {
      guideRouteList.innerHTML = '';
      guideRoute.route.forEach((item, i) => {
        const li = document.createElement('li');
        li.innerHTML = `<span class="guide-route__no">${i + 1}</span><div class="guide-route__main"><span>${item.kicker}</span><strong>${item.title}</strong><small>${item.note}</small></div><button class="guide-route__go" type="button" data-guide-index="${i}">打开</button>`;
        guideRouteList.appendChild(li);
      });
    }
    if (guideQuiz) guideQuiz.hidden = true;
    if (guideResultEl) guideResultEl.hidden = false;
  }
  function resetGuide() {
    guideStep = 0; guideScores = { stage: 0, sound: 0, photo: 0, story: 0 }; guideRoute = null; guideTour = null;
    if (guideResultEl) guideResultEl.hidden = true;
    if (guideQuiz) guideQuiz.hidden = false;
    renderGuideQuestion();
  }
  function openGuide() {
    if (!guideModal) return;
    resetGuide(); guideModal.showModal(); syncLock();
  }
  $$('[data-open-guide]').forEach((btn) => btn.addEventListener('click', openGuide));
  if (guideRouteList) guideRouteList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-guide-index]');
    if (!btn || !guideRoute || !guideModal) return;
    startGuideStop(Number(btn.dataset.guideIndex));
  });
  const guideStartBtn = $('#guideStart');
  if (guideStartBtn) guideStartBtn.addEventListener('click', () => startGuideStop(0));
  const guideCopyBtn = $('#guideCopy');
  if (guideCopyBtn) guideCopyBtn.addEventListener('click', async () => {
    if (!guideRoute) return;
    const url = window.location.href.split('?')[0].split('#')[0];
    const text = `我的 WINTERLAND 路线：${guideRoute.route.map((x, i) => `${i + 1}. ${x.kicker} · ${x.title}`).join('；')}。${url}`;
    const markDone = () => { const old = guideCopyBtn.textContent; guideCopyBtn.textContent = '已复制 ✓'; window.setTimeout(() => { guideCopyBtn.textContent = old; }, 1500); };
    try {
      if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); markDone(); return; }
      throw new Error('clipboard unavailable');
    } catch (e) {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (err) { /* ignore */ }
      ta.remove();
      if (ok) markDone(); else window.prompt('复制这段路线：', text);
    }
  });
  const guideAgainBtn = $('#guideAgain');
  if (guideAgainBtn) guideAgainBtn.addEventListener('click', resetGuide);
  if (routeBarNext) routeBarNext.addEventListener('click', () => {
    if (!guideTour) return;
    if (guideTour.index < guideTour.route.length - 1) {
      guideTour.index++;
      const item = guideTour.route[guideTour.index];
      if (item) openPlace(item.place);
    } else {
      guideTour = null;
      syncGuideBar();
      closeLayer();
    }
  });
  if (routeBarExit) routeBarExit.addEventListener('click', () => {
    guideTour = null;
    syncGuideBar();
    closeLayer();
  });
  renderGuideQuestion();

  /* ---------- WINTER 的旧电脑（原创桌面模式） ---------- */
  const OS_TRACKS = [
    { title: 'Spark', sub: '2024.10.09', cover: 'assets/img/spark-cover.webp', src: 'assets/audio/solo-spark.mp3' },
    { title: 'BLUE', sub: '2025', cover: 'assets/img/solo-blue.webp', src: 'assets/audio/solo-blue.mp3' },
    { title: 'Saddle Up', sub: '2026', cover: 'assets/img/solo-saddle.webp', src: 'assets/audio/solo-saddle-up.mp3' }
  ];
  const OS_THEMES = ['snow', 'spark', 'blue', 'saddle'];
  const osBootEl = $('#osBoot'), osLoginEl = $('#osLogin'), osDesktopEl = $('#osDesktop');
  const osIconsEl = $('#osIcons'), osWindowsEl = $('#osWindows'), osTasksEl = $('#osTasks'), osMenuEl = $('#osStart');
  const osAudioEl = $('#osAudio'), osCdEl = $('#osCd'), osVideoEl = $('#osVideo');
  const osStartBtnEl = $('#osStartBtn');
  let osLoggedIn = false, osIsOpen = false, osBootTimer = null, osExitTimer = null, osZ = 10;
  let osDrag = null, osTrackIdx = 0, osGameBuilt = false, osGameFirst = null, osGameSecond = null, osGameLock = false, osGameMoves = 0, osGameMatched = 0;

  function osSetStage(stage) {
    if (osBootEl) osBootEl.hidden = stage !== 'boot';
    if (osLoginEl) osLoginEl.hidden = stage !== 'login';
    if (osDesktopEl) osDesktopEl.hidden = stage !== 'desktop';
  }
  function osStartBoot() {
    osSetStage('boot');
    if (osBootTimer) window.clearTimeout(osBootTimer);
    osBootTimer = window.setTimeout(() => { if (osIsOpen && !osLoggedIn) osShowLogin(); }, 1300);
  }
  function osShowLogin() {
    if (osBootTimer) window.clearTimeout(osBootTimer);
    osBootTimer = null; osSetStage('login');
    const p = $('#osPassword'); if (p) p.value = '';
  }
  function osTickClocks() {
    const now = new Date();
    const text = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    ['#osClock', '#osTopClock'].forEach((sel) => { const el = $(sel); if (el) el.textContent = text; });
  }
  function osEnterDesktop() {
    osLoggedIn = true;
    if (osBootTimer) window.clearTimeout(osBootTimer);
    osBootTimer = null;
    osSetStage('desktop');
    osTickClocks(); osUpdateTasks();
    if (osMenuEl) osMenuEl.hidden = true;
  }
  function osOpenLayer() {
    if (!osLayer) return;
    if (touring) stopTour(false);
    if (audio && !audio.paused) audio.pause();
    osLayer.hidden = false; osLayer.classList.remove('is-off'); osIsOpen = true;
    const savedTheme = window.localStorage.getItem('winter-os-theme-v1');
    if (savedTheme && OS_THEMES.includes(savedTheme)) osLayer.dataset.theme = savedTheme;
    osTickClocks();
    if (osLoggedIn) { osSetStage('desktop'); osUpdateTasks(); }
    else osStartBoot();
    syncLock();
  }
  function osExitLayer() {
    if (!osLayer || osLayer.hidden || !osIsOpen) return;
    if (osAudioEl && !osAudioEl.paused) osAudioEl.pause();
    if (osVideoEl) osVideoEl.pause();
    osIsOpen = false;
    osCloseWindows();
    if (osMenuEl) osMenuEl.hidden = true;
    osLayer.classList.add('is-off');
    const finish = () => {
      osLayer.hidden = true; osLayer.classList.remove('is-off');
      osSetStage('boot'); osLoggedIn = false; syncLock();
    };
    if (osExitTimer) window.clearTimeout(osExitTimer);
    osExitTimer = window.setTimeout(finish, 300);
  }
  const osPwdEl = $('#osPassword');
  if ($('#osBootSkip')) $('#osBootSkip').addEventListener('click', osShowLogin);
  if ($('#osLoginBtn')) $('#osLoginBtn').addEventListener('click', osEnterDesktop);
  if ($('#osLoginSkip')) $('#osLoginSkip').addEventListener('click', osEnterDesktop);
  if (osPwdEl) osPwdEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); osEnterDesktop(); } });
  $$('[data-open-os]').forEach((btn) => btn.addEventListener('click', osOpenLayer));
  if ($('#osBack')) $('#osBack').addEventListener('click', osExitLayer);
  if ($('#osShutdown')) $('#osShutdown').addEventListener('click', osExitLayer);

  function osWinEl(id) { return osWindowsEl ? osWindowsEl.querySelector(`.os-window[data-os-window="${id}"]`) : null; }
  function osBringFront(win) { if (!win) return; win.style.zIndex = String(++osZ); }
  function osTopWindow() {
    if (!osWindowsEl) return null;
    const arr = [...osWindowsEl.querySelectorAll('.os-window')].filter((w) => !w.hidden);
    arr.sort((a, b) => Number(b.style.zIndex || 0) - Number(a.style.zIndex || 0));
    return arr[0] || null;
  }
  function osUpdateTasks() {
    if (!osTasksEl || !osWindowsEl) return;
    osTasksEl.innerHTML = '';
    const top = osTopWindow();
    [...osWindowsEl.querySelectorAll('.os-window')].forEach((win) => {
      if (win.hidden) return;
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = win.dataset.title || win.dataset.osWindow;
      if (win === top) b.classList.add('is-active');
      b.addEventListener('click', () => { win.hidden = false; osBringFront(win); osUpdateTasks(); });
      osTasksEl.appendChild(b);
    });
  }
  function osCloseWin(win) {
    if (!win) return;
    win.hidden = true;
    if (win.dataset.osWindow === 'cd' && osAudioEl) osAudioEl.pause();
    if (win.dataset.osWindow === 'stage' && osVideoEl) osVideoEl.pause();
    osUpdateTasks();
  }
  function osCloseWindows() {
    if (osWindowsEl) [...osWindowsEl.querySelectorAll('.os-window')].forEach((w) => { w.hidden = true; });
    if (osAudioEl) osAudioEl.pause();
    if (osVideoEl) osVideoEl.pause();
    osUpdateTasks();
  }
  function osOpenWin(id) {
    const win = osWinEl(id); if (!win) return;
    if (typeof window.innerWidth === 'number' && window.innerWidth <= 700) {
      [...osWindowsEl.querySelectorAll('.os-window')].forEach((w) => { if (w !== win) w.hidden = true; });
    }
    win.hidden = false; osBringFront(win);
    if (osMenuEl) osMenuEl.hidden = true;
    if (id === 'cd') osSyncCdUi();
    if (id === 'game') osEnsureGame();
    osUpdateTasks();
  }
  if (osIconsEl) osIconsEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-os-window]'); if (b) osOpenWin(b.dataset.osWindow);
    if (e.target.closest('[data-os-exit]')) osExitLayer();
  });
  if (osMenuEl) osMenuEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-os-window]'); if (b) osOpenWin(b.dataset.osWindow);
  });
  if (osStartBtnEl && osMenuEl) osStartBtnEl.addEventListener('click', (e) => { e.stopPropagation(); osMenuEl.hidden = !osMenuEl.hidden; });
  document.addEventListener('click', (e) => {
    if (!osMenuEl || osMenuEl.hidden) return;
    if (e.target.closest('#osStart') || e.target.closest('#osStartBtn')) return;
    osMenuEl.hidden = true;
  });

  if (osWindowsEl) {
    osWindowsEl.addEventListener('pointerdown', (e) => {
      const win = e.target.closest('.os-window'); if (!win) return;
      osBringFront(win);
      const bar = e.target.closest('.os-window__bar');
      if (!bar || e.target.closest('.os-window__btns') || window.innerWidth <= 700) return;
      const rect = win.getBoundingClientRect();
      osDrag = { win, offX: e.clientX - rect.left, offY: e.clientY - rect.top };
      try { bar.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      osUpdateTasks();
    });
    osWindowsEl.addEventListener('pointermove', (e) => {
      if (!osDrag) return;
      const win = osDrag.win, w = win.offsetWidth, h = win.offsetHeight;
      const left = Math.max(6, Math.min(e.clientX - osDrag.offX, window.innerWidth - w - 6));
      const top = Math.max(6, Math.min(e.clientY - osDrag.offY, window.innerHeight - 56 - Math.min(h, window.innerHeight - 60)));
      win.style.left = `${left}px`; win.style.top = `${top}px`;
    });
    const osDragEnd = () => { osDrag = null; };
    osWindowsEl.addEventListener('pointerup', osDragEnd);
    osWindowsEl.addEventListener('pointercancel', osDragEnd);

    osWindowsEl.addEventListener('click', (e) => {
      const win = e.target.closest('.os-window'); if (!win) return;
      if (e.target.closest('[data-os-close]')) { osCloseWin(win); return; }
      if (e.target.closest('[data-os-min]')) { win.hidden = true; osUpdateTasks(); return; }
      const placeBtn = e.target.closest('[data-os-open-place]');
      if (placeBtn) {
        const idx = Number(placeBtn.dataset.osOpenPlace);
        osExitLayer(); window.setTimeout(() => openPlace(idx), 320); return;
      }
      const stageItem = e.target.closest('.os-stage-item');
      if (stageItem) { osPlayStage(stageItem); return; }
      const trackBtn = e.target.closest('[data-os-track]');
      if (trackBtn) { osLoadTrack(Number(trackBtn.dataset.osTrack), true); return; }
      const photoBtn = e.target.closest('[data-os-photo]');
      if (photoBtn) {
        const big = $('#osPhotoBig'); if (big) { big.src = photoBtn.dataset.osPhoto; big.alt = photoBtn.dataset.osCap || ''; }
        const cap = $('#osPhotoCap'); if (cap) cap.textContent = photoBtn.dataset.osCap || '';
        [...document.querySelectorAll('#osPhotoGrid [data-os-photo]')].forEach((b) => b.classList.toggle('is-active', b === photoBtn));
        return;
      }
      const card = e.target.closest('.os-card');
      if (card) { osClickCard(card); }
    });
  }

  function osPlayStage(item) {
    if (!osVideoEl) return;
    const src = item.dataset.osVideo, poster = item.dataset.osPoster || '', title = item.dataset.osTitle || '';
    osVideoEl.pause(); osVideoEl.src = src; osVideoEl.poster = poster;
    try { osVideoEl.load(); } catch (err) { /* ignore */ }
    const cap = $('#osVideoTitle'); if (cap) cap.textContent = title;
    [...document.querySelectorAll('.os-stage-item')].forEach((b) => b.classList.toggle('is-active', b === item));
    osVideoEl.play().catch(() => {});
  }

  function osFmt(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  }
  function osSyncCdUi() {
    if (!osAudioEl) return;
    const t = OS_TRACKS[osTrackIdx];
    if (t) {
      const title = $('#osCdTitle'); if (title) title.textContent = t.title;
      const sub = $('#osCdSub'); if (sub) sub.textContent = t.sub;
      const cover = $('#osCdCover'); if (cover) cover.src = t.cover;
    }
    [...document.querySelectorAll('#osCdTracks [data-os-track]')].forEach((b) => b.classList.toggle('is-active', Number(b.dataset.osTrack) === osTrackIdx));
    const playing = !!(osAudioEl && !osAudioEl.paused && !osAudioEl.ended);
    const btn = $('#osCdPlay'); if (btn) btn.textContent = playing ? '⏸' : '▶';
    if (osCdEl) osCdEl.classList.toggle('is-playing', playing);
  }
  function osLoadTrack(i, autoplay) {
    if (!osAudioEl) return;
    osTrackIdx = (i + OS_TRACKS.length) % OS_TRACKS.length;
    const t = OS_TRACKS[osTrackIdx];
    osAudioEl.src = t.src; osAudioEl.load(); osSyncCdUi();
    const cur = $('#osCdCur'), dur = $('#osCdDur'), fill = $('#osCdFill');
    if (cur) cur.textContent = '0:00';
    if (dur) dur.textContent = '0:00';
    if (fill) fill.style.width = '0%';
    if (autoplay) {
      if (audio && !audio.paused) audio.pause();
      osAudioEl.play().catch(() => {});
    }
  }
  const osCdPlayBtn = $('#osCdPlay');
  if (osCdPlayBtn) osCdPlayBtn.addEventListener('click', () => {
    if (!osAudioEl) return;
    if (!osAudioEl.getAttribute('src')) { osLoadTrack(osTrackIdx, true); return; }
    if (osAudioEl.paused) {
      if (audio && !audio.paused) audio.pause();
      osAudioEl.play().catch(() => {});
    } else osAudioEl.pause();
  });
  if ($('#osCdPrev')) $('#osCdPrev').addEventListener('click', () => osLoadTrack(osTrackIdx - 1, true));
  if ($('#osCdNext')) $('#osCdNext').addEventListener('click', () => osLoadTrack(osTrackIdx + 1, true));
  const osViz = $('#osCdViz');
  if (osViz) {
    for (let i = 0; i < 18; i++) {
      const bar = document.createElement('i');
      bar.style.animationDelay = `${(i * 0.07).toFixed(2)}s`;
      bar.style.animationDuration = `${(0.7 + (i % 5) * 0.12).toFixed(2)}s`;
      osViz.appendChild(bar);
    }
  }
  if (osAudioEl) {
    osAudioEl.addEventListener('play', () => {
      if (audio && !audio.paused) audio.pause();
      if (osCdEl) osCdEl.classList.add('is-playing');
      const btn = $('#osCdPlay'); if (btn) btn.textContent = '⏸';
    });
    osAudioEl.addEventListener('pause', () => {
      if (osCdEl) osCdEl.classList.remove('is-playing');
      const btn = $('#osCdPlay'); if (btn) btn.textContent = '▶';
    });
    osAudioEl.addEventListener('ended', () => osLoadTrack(osTrackIdx + 1, true));
    osAudioEl.addEventListener('loadedmetadata', () => { const dur = $('#osCdDur'); if (dur) dur.textContent = osFmt(osAudioEl.duration); });
    osAudioEl.addEventListener('timeupdate', () => {
      const d = osAudioEl.duration || 0;
      if (!isFinite(d) || d <= 0) return;
      const cur = $('#osCdCur'), dur = $('#osCdDur'), fill = $('#osCdFill');
      if (cur) cur.textContent = osFmt(osAudioEl.currentTime);
      if (dur) dur.textContent = osFmt(d);
      if (fill) fill.style.width = `${Math.min(100, (osAudioEl.currentTime / d) * 100)}%`;
    });
  }
  if (audio) audio.addEventListener('play', () => { if (osAudioEl && !osAudioEl.paused) osAudioEl.pause(); });

  const OS_GAME_SRCS = [
    'assets/img/archive/child-teddy.webp', 'assets/img/gallery-first-snow.webp', 'assets/img/gallery-the-wish.webp',
    'assets/img/gallery-stage-blue.webp', 'assets/img/archive/era-2022-a.webp', 'assets/img/about-winter.webp'
  ];
  function osEnsureGame() {
    if (osGameBuilt || !$('#osGameGrid')) return;
    osGameBuilt = true;
    const winRow = $('#osGameWin');
    if (winRow && !$('#osGameReset')) {
      const rb = document.createElement('button');
      rb.type = 'button'; rb.id = 'osGameReset'; rb.className = 'os-link'; rb.textContent = '再玩一次';
      winRow.appendChild(rb);
      rb.addEventListener('click', () => osStartGame(true));
    }
    const unlock = $('#osGameUnlock');
    if (unlock) unlock.addEventListener('click', () => { const h = $('#osGameHidden'); if (h) h.hidden = false; });
    osStartGame(false);
  }
  function osStartGame(reset) {
    osGameFirst = null; osGameSecond = null; osGameLock = false; osGameMoves = 0; osGameMatched = 0;
    const deck = [...OS_GAME_SRCS, ...OS_GAME_SRCS];
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const grid = $('#osGameGrid'); if (!grid) return;
    grid.innerHTML = '';
    deck.forEach((src, idx) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'os-card'; b.dataset.src = src;
      b.setAttribute('aria-label', `卡片 ${idx + 1}`);
      const img = document.createElement('img'); img.src = src; img.alt = ''; img.loading = 'lazy';
      const back = document.createElement('span'); back.className = 'os-card__face os-card__back'; back.textContent = '❄';
      const front = document.createElement('span'); front.className = 'os-card__face os-card__front'; front.appendChild(img);
      b.appendChild(back); b.appendChild(front); grid.appendChild(b);
    });
    const moves = $('#osGameMoves'); if (moves) moves.textContent = '步数 0';
    const winRow = $('#osGameWin'); if (winRow) winRow.hidden = true;
    const hidden = $('#osGameHidden');
    if (hidden) hidden.hidden = reset ? true : window.localStorage.getItem('winter-os-game-v1') !== 'won';
  }
  function osClickCard(card) {
    if (!card || osGameLock || card.classList.contains('is-open') || card.classList.contains('is-matched')) return;
    card.classList.add('is-open');
    if (!osGameFirst) { osGameFirst = card; return; }
    osGameSecond = card;
    osGameMoves++;
    const moves = $('#osGameMoves'); if (moves) moves.textContent = `步数 ${osGameMoves}`;
    const a = osGameFirst, b = osGameSecond;
    if (a.dataset.src === b.dataset.src) {
      a.classList.add('is-matched'); b.classList.add('is-matched');
      osGameMatched++; osGameFirst = null; osGameSecond = null;
      if (osGameMatched === 6) {
        const winRow = $('#osGameWin'); if (winRow) winRow.hidden = false;
        try { window.localStorage.setItem('winter-os-game-v1', 'won'); } catch (err) { /* ignore */ }
      }
    } else {
      osGameLock = true;
      window.setTimeout(() => {
        a.classList.remove('is-open'); b.classList.remove('is-open');
        osGameFirst = null; osGameSecond = null; osGameLock = false;
      }, 620);
    }
  }

  const osNoteEl = $('#osNote');
  if (osNoteEl) {
    try { osNoteEl.value = window.localStorage.getItem('winter-os-note-v1') || ''; } catch (err) { /* ignore */ }
    osNoteEl.addEventListener('input', () => {
      try { window.localStorage.setItem('winter-os-note-v1', osNoteEl.value); } catch (err) { /* ignore */ }
      const st = $('#osNoteStatus'); if (st) st.textContent = '已保存 · 仅此设备';
    });
  }
  if ($('#osNoteClear')) $('#osNoteClear').addEventListener('click', () => {
    if (osNoteEl) osNoteEl.value = '';
    try { window.localStorage.removeItem('winter-os-note-v1'); } catch (err) { /* ignore */ }
  });
  if ($('#osWallpaper')) $('#osWallpaper').addEventListener('click', () => {
    if (!osLayer) return;
    const cur = osLayer.dataset.theme || 'snow';
    const next = OS_THEMES[(OS_THEMES.indexOf(cur) + 1) % OS_THEMES.length];
    osLayer.dataset.theme = next;
    try { window.localStorage.setItem('winter-os-theme-v1', next); } catch (err) { /* ignore */ }
  });

  document.addEventListener('keydown', (e) => {
    if (!osIsOpen || !osLayer || osLayer.hidden) return;
    if (document.querySelector('dialog[open]')) return;
    if (e.key !== 'Escape') return;
    e.preventDefault();
    if (osMenuEl && !osMenuEl.hidden) { osMenuEl.hidden = true; return; }
    if (osBootEl && !osBootEl.hidden) { osShowLogin(); return; }
    if (osLoginEl && !osLoginEl.hidden) { osExitLayer(); return; }
    const top = osTopWindow();
    if (top) osCloseWin(top); else osExitLayer();
  });
  if (osAudioEl) osSyncCdUi();
  window.setInterval(osTickClocks, 30000);

  /* ---------- 岛上彩蛋（原创） ---------- */
  const EGG_KEY = 'winterland-eggs-v1';
  const EGG_DONE_KEY = 'winterland-eggs-done-v1';
  const EGG_GIFT_CODE = '六盏灯';
  const EGG_NAMES = { tree: '圣诞树', snowman: '雪人', stage: '剧场', lighthouse: '灯塔', windmill: '风车', moon: '月亮' };
  const eggGiftContactMeta = document.querySelector('meta[name="winter-gift-contact"]');
  const eggGiftUrlMeta = document.querySelector('meta[name="winter-gift-url"]');
  const EGG_GIFT_CONTACT = String(eggGiftContactMeta && eggGiftContactMeta.content || '').trim();
  const EGG_GIFT_URL = String(eggGiftUrlMeta && eggGiftUrlMeta.content || '').trim();
  const foundEggs = new Set();
  try {
    const rawEggs = window.localStorage.getItem(EGG_KEY);
    if (rawEggs) JSON.parse(rawEggs).forEach((id) => { if (EGG_NAMES[id]) foundEggs.add(id); });
  } catch (e) { /* ignore */ }
  const eggToastEl = document.createElement('div');
  eggToastEl.className = 'egg-toast'; eggToastEl.setAttribute('role', 'status'); eggToastEl.setAttribute('aria-live', 'polite');
  document.body.appendChild(eggToastEl);
  let eggToastTimer = null;
  function showEggToast(text) {
    eggToastEl.textContent = text; eggToastEl.classList.add('is-show');
    window.clearTimeout(eggToastTimer); eggToastTimer = window.setTimeout(() => eggToastEl.classList.remove('is-show'), 2600);
  }
  function syncEggUI() {
    $$('[data-egg]').forEach((el) => el.classList.toggle('is-found', foundEggs.has(el.dataset.egg)));
    const c = $('#eggCount'); if (c) c.textContent = String(foundEggs.size);
    const all = $('#eggAll'); if (all) all.hidden = foundEggs.size < 6;
    syncEggGiftUI();
  }

  function eggGiftRecord() {
    const names = Object.keys(EGG_NAMES).filter((id) => foundEggs.has(id)).map((id) => EGG_NAMES[id]);
    const url = window.location.href.split('#')[0].split('?')[0];
    return `我在 WINTERLAND 集齐了 6 个彩蛋：${names.join('、')}。兑换暗号：${EGG_GIFT_CODE}。${url}`;
  }

  function syncEggGiftUI() {
    const allFound = foundEggs.size >= 6;
    const all = $('#eggAll'); if (all) all.hidden = !allFound;
    if (!allFound) return;
    let done = 0;
    try {
      done = Number(window.localStorage.getItem(EGG_DONE_KEY) || 0);
      if (!done) { done = Date.now(); window.localStorage.setItem(EGG_DONE_KEY, String(done)); }
    } catch (e) { done = done || Date.now(); }
    const dateEl = $('#eggGiftDate');
    if (dateEl) {
      const d = new Date(done);
      dateEl.textContent = `集齐于 ${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
    }
    const list = $('#eggGiftList');
    if (list && !list.childElementCount) {
      Object.keys(EGG_NAMES).forEach((id) => {
        const item = document.createElement('span');
        item.className = 'egg-gift__item'; item.textContent = EGG_NAMES[id];
        list.appendChild(item);
      });
    }
    const lead = $('#eggGiftLead');
    if (lead) {
      lead.textContent = EGG_GIFT_CONTACT
        ? `截图这一页，私信 ${EGG_GIFT_CONTACT}，备注「${EGG_GIFT_CODE}」，来领一份小礼物。`
        : `截图这一页，私信发布这个页面的账号，备注「${EGG_GIFT_CODE}」，来领一份小礼物。`;
    }
    const contact = $('#eggGiftContact');
    if (contact) {
      if (EGG_GIFT_URL) { contact.href = EGG_GIFT_URL; contact.hidden = false; }
      else contact.hidden = true;
    }
  }

  const eggGiftModal = $('#eggGiftModal');
  function openEggGift() {
    if (!eggGiftModal) return;
    syncEggGiftUI();
    if (!eggGiftModal.open) eggGiftModal.showModal();
    syncLock();
  }
  const eggGiftOpenBtn = $('#eggGiftOpen');
  if (eggGiftOpenBtn) eggGiftOpenBtn.addEventListener('click', openEggGift);
  if (eggGiftModal) eggGiftModal.addEventListener('close', syncLock);
  const eggGiftCopyBtn = $('#eggGiftCopy');
  if (eggGiftCopyBtn) eggGiftCopyBtn.addEventListener('click', async () => {
    const text = eggGiftRecord();
    const done = () => {
      const previous = eggGiftCopyBtn.textContent;
      eggGiftCopyBtn.textContent = '已复制 ✓';
      window.setTimeout(() => { eggGiftCopyBtn.textContent = previous; }, 1600);
    };
    try {
      if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); done(); return; }
      throw new Error('clipboard unavailable');
    } catch (e) {
      const ta = document.createElement('textarea'); ta.value = text;
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (err) { /* ignore */ }
      ta.remove();
      if (ok) done(); else window.prompt('复制这段完成记录：', text);
    }
  });
  function collectEgg(id) {
    if (!EGG_NAMES[id]) return;
    if (!foundEggs.has(id)) {
      foundEggs.add(id);
      try { window.localStorage.setItem(EGG_KEY, JSON.stringify([...foundEggs])); } catch (e) { /* ignore */ }
      syncEggUI();
      showEggToast(`已发现 ${foundEggs.size} / 6：${EGG_NAMES[id]}`);
      if (foundEggs.size === 6) {
        syncEggGiftUI();
        window.setTimeout(() => {
          showEggToast('六个彩蛋都找到了 · 截图领小礼物');
          if (worldApi && worldApi.shakeSnow) worldApi.shakeSnow();
          if (!document.querySelector('dialog[open]') && (!placeLayer || placeLayer.hidden)) openEggGift();
        }, 1300);
      }
    } else {
      showEggToast(`已发现：${EGG_NAMES[id]}`);
    }
  }
  function spawnShootingStar() {
    const worldEl = $('.world'); if (!worldEl) return;
    const star = document.createElement('span'); star.className = 'shooting-star';
    star.style.left = `${56 + Math.random() * 26}%`; star.style.top = `${8 + Math.random() * 16}%`;
    worldEl.appendChild(star); window.setTimeout(() => star.remove(), 1600);
  }
  const moonEl = $('.moon');
  if (moonEl) {
    moonEl.title = '点一下月亮'; moonEl.setAttribute('role', 'button'); moonEl.tabIndex = 0; moonEl.removeAttribute('aria-hidden');
    moonEl.addEventListener('click', () => {
      if (worldApi && worldApi.triggerEgg) worldApi.triggerEgg('moon');
      spawnShootingStar(); collectEgg('moon');
    });
    moonEl.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); moonEl.click(); } });
  }

  /* ---------- 3D 雪国小岛 ---------- */
  const islandCanvas = $('#islandCanvas');
  const worldEl = $('.world');
  if (islandCanvas && worldEl) {
    // Controls are bound immediately. If the 3D module is still idle-loading,
    // their actions queue until the world is ready instead of being dropped.
    const runWithWorld = (fn) => {
      if (worldApi) { fn(worldApi); return; }
      const onReady = () => { window.removeEventListener('winter-world-ready', onReady); if (worldApi) fn(worldApi); };
      window.addEventListener('winter-world-ready', onReady);
    };
    const bindZoom = (sel, fn) => { const b = $(sel); if (b) b.addEventListener('click', () => runWithWorld(fn)); };
    bindZoom('#zoomIn', (api) => api.zoomBy(0.9));
    bindZoom('#zoomOut', (api) => api.zoomBy(1.1));
    bindZoom('#resetView', (api) => api.reset());
    const shakeBtn = $('#shakeSnow');
    if (shakeBtn) {
      shakeBtn.addEventListener('click', () => runWithWorld((api) => {
        if (typeof api.shakeSnow === 'function') {
          api.shakeSnow();
          shakeBtn.classList.remove('is-shaking');
          void shakeBtn.offsetWidth;
          shakeBtn.classList.add('is-shaking');
        }
      }));
    }
    const startWorld = () => {
      import('./assets/world3d.js?v=84').then((mod) => {
      worldApi = mod.initWorld({
        canvas: islandCanvas,
        worldEl,
        pins,
        onEgg: collectEgg,
        onRadioToggle: () => toggleSoloPlayback(),
        onLanternTap: showLanternToast,
        onReady() { worldEl.classList.add('has-3d'); }
      });
      window.dispatchEvent(new Event('winter-world-ready'));
      applyMood(currentMood, false);
      }).catch((err) => {
        console.warn('3D island fallback:', err);
      });
    };
    const scheduleWorld = () => {
      if ('requestIdleCallback' in window) requestIdleCallback(startWorld, { timeout: 900 });
      else window.setTimeout(startWorld, 80);
    };
    if (document.readyState === 'complete') scheduleWorld();
    else window.addEventListener('load', scheduleWorld, { once: true });
  }

  /* ---------- 雪国雪信 ---------- */
  const SNOW_LETTER_SENT_KEY = 'winterland-snow-letter-sent-v1';
  const SNOW_LETTER_FROM_KEY = 'winterland-snow-letter-from-v1';
  const snowLetterCompose = $('#snowLetterCompose');
  const snowLetterForm = $('#snowLetterForm');
  const snowLetterText = $('#snowLetterText');
  const snowLetterFrom = $('#snowLetterFrom');
  const snowLetterCount = $('#snowLetterCount');
  const snowLetterError = $('#snowLetterError');
  const snowLetterCancel = $('#snowLetterCancel');
  const snowLetterRecent = $('#snowLetterRecent');
  const snowLetterRecentList = $('#snowLetterRecentList');
  const snowLetterLayer = $('#snowLetterLayer');
  const snowLetterCanvas = $('#snowLetterCanvas');
  const snowLetterStageBy = $('#snowLetterStageBy');
  const snowLetterSkip = $('#snowLetterSkip');
  const snowLetterPanel = $('#snowLetterPanel');
  const snowLetterQuote = $('#snowLetterQuote');
  const snowLetterBy = $('#snowLetterBy');
  const snowLetterLinkEl = $('#snowLetterLink');
  const snowLetterCopy = $('#snowLetterCopy');
  const snowLetterAgain = $('#snowLetterAgain');
  const snowLetterClose = $('#snowLetterClose');
  const openSnowLetterBtn = $('#openSnowLetter');
  const letterCtx = snowLetterCanvas ? snowLetterCanvas.getContext('2d') : null;
  const LETTER_FULL_TL = { gather: 2.45, holdEnd: 5.4, dissolveEnd: 7.4 };
  const LETTER_FAST_TL = { gather: 0.35, holdEnd: 2.2, dissolveEnd: 2.8 };
  let letterReducedMotion = false;
  try { letterReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* ignore */ }
  let letterRaf = 0, letterStart = 0, letterPanelShown = false, letterState = null;
  let letterW = 0, letterH = 0, letterDpr = 1, letterStars = [], letterAmbient = [], letterGlowSprite = null;

  function letterBase64UrlEncode(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    bytes.forEach((b) => { binary += String.fromCharCode(b); });
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function letterBase64UrlDecode(str) {
    let s = String(str).replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    const binary = atob(s);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  function normalizeLetterMessage(raw) {
    return Array.from(String(raw || '').replace(/\s+/g, ' ').trim()).slice(0, 24).join('');
  }
  function normalizeLetterFrom(raw) {
    return Array.from(String(raw || '').replace(/\s+/g, ' ').trim()).slice(0, 10).join('') || '雪国旅人';
  }
  function encodeSnowLetter(data) {
    return letterBase64UrlEncode(JSON.stringify({ m: data.m, f: data.f || '雪国旅人', t: data.t || Date.now() }));
  }
  function decodeSnowLetter(code) {
    try {
      const obj = JSON.parse(letterBase64UrlDecode(code));
      if (!obj || typeof obj.m !== 'string') return null;
      const m = normalizeLetterMessage(obj.m);
      if (!m) return null;
      return { m, f: normalizeLetterFrom(obj.f), t: Number(obj.t) || Date.now() };
    } catch (e) { return null; }
  }
  function makeSnowLetterLink(data) {
    return `${window.location.href.split('#')[0]}#letter=${encodeSnowLetter(data)}`;
  }
  function letterTimeline() { return letterReducedMotion ? LETTER_FAST_TL : LETTER_FULL_TL; }

  /* compose */
  function updateLetterCount() {
    if (!snowLetterCount || !snowLetterText) return;
    snowLetterCount.textContent = `${Array.from(snowLetterText.value).length} / 24`;
  }
  function readSentLetters() {
    try {
      const raw = JSON.parse(window.localStorage.getItem(SNOW_LETTER_SENT_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter((x) => x && typeof x.m === 'string').slice(0, 5) : [];
    } catch (e) { return []; }
  }
  function saveSentLetter(data) {
    try {
      const list = readSentLetters().filter((x) => !(x.m === data.m && x.f === data.f));
      list.unshift({ m: data.m, f: data.f, t: data.t });
      window.localStorage.setItem(SNOW_LETTER_SENT_KEY, JSON.stringify(list.slice(0, 5)));
    } catch (e) { /* ignore */ }
  }
  function renderRecentLetters() {
    if (!snowLetterRecent || !snowLetterRecentList) return;
    const list = readSentLetters();
    snowLetterRecent.hidden = !list.length;
    snowLetterRecentList.innerHTML = '';
    list.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.textContent = `“${item.m}”`; btn.title = `${item.f} · 再放一次`;
      btn.addEventListener('click', () => {
        if (snowLetterCompose && snowLetterCompose.open) snowLetterCompose.close();
        syncLock();
        startSnowLetter(item, false);
      });
      snowLetterRecentList.appendChild(btn);
    });
  }
  function openLetterCompose() {
    if (!snowLetterCompose) return;
    if (snowLetterError) snowLetterError.textContent = '';
    updateLetterCount();
    renderRecentLetters();
    if (!snowLetterCompose.open) snowLetterCompose.showModal();
    syncLock();
    window.setTimeout(() => { if (snowLetterText) snowLetterText.focus(); }, 60);
  }
  try {
    const savedFrom = window.localStorage.getItem(SNOW_LETTER_FROM_KEY);
    if (savedFrom && snowLetterFrom) snowLetterFrom.value = savedFrom;
  } catch (e) { /* ignore */ }
  if (snowLetterText) {
    snowLetterText.addEventListener('input', updateLetterCount);
    snowLetterText.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (snowLetterForm) snowLetterForm.requestSubmit(); }
    });
  }
  if (snowLetterCancel) snowLetterCancel.addEventListener('click', () => { if (snowLetterCompose) snowLetterCompose.close(); });
  if (snowLetterCompose) {
    snowLetterCompose.addEventListener('close', () => syncLock());
    const closeBtn = snowLetterCompose.querySelector('[data-close]');
    if (closeBtn) closeBtn.addEventListener('click', () => snowLetterCompose.close());
  }
  if (snowLetterForm) snowLetterForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const message = normalizeLetterMessage(snowLetterText ? snowLetterText.value : '');
    if (!message) {
      if (snowLetterError) snowLetterError.textContent = '先写一句话，再让它下雪。';
      if (snowLetterText) snowLetterText.focus();
      return;
    }
    const from = normalizeLetterFrom(snowLetterFrom ? snowLetterFrom.value : '');
    if (snowLetterText) snowLetterText.value = message;
    try { window.localStorage.setItem(SNOW_LETTER_FROM_KEY, from); } catch (err) { /* ignore */ }
    const data = { m: message, f: from, t: Date.now() };
    saveSentLetter(data);
    if (snowLetterCompose && snowLetterCompose.open) snowLetterCompose.close();
    syncLock();
    startSnowLetter(data, false);
  });
  if (openSnowLetterBtn) openSnowLetterBtn.addEventListener('click', openLetterCompose);

  /* canvas scene */
  function makeLetterGlow() {
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
    const x = cv.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.28, 'rgba(224,243,255,.62)'); g.addColorStop(1, 'rgba(200,230,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64); return cv;
  }
  function seedLetterSky() {
    let seed = 20260101; const rng = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    letterStars = Array.from({ length: 130 }, () => ({ x: rng(), y: rng() * 0.82, r: 0.5 + rng() * 1.2, a: 0.12 + rng() * 0.46, p: rng() * 6.28 }));
    letterAmbient = Array.from({ length: 86 }, () => ({ x: rng(), y: rng(), r: 0.8 + rng() * 2.2, sp: 0.006 + rng() * 0.026, drift: 0.006 + rng() * 0.022, a: 0.14 + rng() * 0.4, p: rng() * 6.28 }));
  }
  function resizeLetterCanvas(rebuild) {
    if (!letterCtx || !snowLetterCanvas) return;
    letterW = Math.max(320, window.innerWidth);
    letterH = Math.max(480, window.innerHeight);
    letterDpr = Math.min(window.devicePixelRatio || 1, 1.5);
    snowLetterCanvas.width = Math.round(letterW * letterDpr);
    snowLetterCanvas.height = Math.round(letterH * letterDpr);
    if (!letterStars.length) seedLetterSky();
    if (rebuild && letterState && !letterPanelShown) buildLetterParticles(letterState.m);
  }
  function buildLetterParticles(message) {
    if (!letterState) return;
    const lines = (() => {
      const chars = Array.from(message);
      const maxPerLine = letterW < 640 ? 7 : letterW < 1050 ? 11 : 15;
      const lineCount = Math.max(1, Math.ceil(chars.length / maxPerLine));
      const perLine = Math.ceil(chars.length / lineCount);
      const out = [];
      for (let i = 0; i < chars.length; i += perLine) out.push(chars.slice(i, i + perLine).join(''));
      return out;
    })();
    const fontSize = 150, lineH = 178, pad = 28;
    const fontCss = `700 ${fontSize}px "Songti SC", "STSong", "SimSun", "Noto Serif SC", Georgia, serif`;
    const probe = document.createElement('canvas'); const pc = probe.getContext('2d');
    pc.font = fontCss;
    let maxW = 0; for (const line of lines) maxW = Math.max(maxW, pc.measureText(line).width);
    const mw = Math.max(120, Math.ceil(maxW + pad * 2)), mh = lines.length * lineH + pad * 2;
    probe.width = mw; probe.height = mh;
    pc.font = fontCss; pc.fillStyle = '#fff'; pc.textAlign = 'center'; pc.textBaseline = 'middle';
    lines.forEach((line, i) => pc.fillText(line, mw / 2, pad + lineH * i + lineH / 2));
    const data = pc.getImageData(0, 0, mw, mh).data;
    const step = mw > 1400 ? 5 : 4;
    let pts = [];
    for (let y = 0; y < mh; y += step) for (let x = 0; x < mw; x += step) {
      if (data[(y * mw + x) * 4 + 3] > 110) pts.push([x + step / 2, y + step / 2]);
    }
    const maxP = letterReducedMotion ? 1200 : (letterW < 640 ? 2800 : 3900);
    if (pts.length > maxP) {
      const stride = pts.length / maxP, out = [];
      for (let i = 0; i < maxP; i++) out.push(pts[Math.floor(i * stride)]);
      pts = out;
    }
    if (pts.length < 650) {
      // fall back to a denser sample so short/rare glyphs still read
      pts = [];
      for (let y = 0; y < mh; y += 3) for (let x = 0; x < mw; x += 3) {
        if (data[(y * mw + x) * 4 + 3] > 90) pts.push([x + 1.5, y + 1.5]);
      }
    }
    const maxWidth = letterW * (letterW < 640 ? 0.9 : 0.8), maxHeight = letterH * (letterW < 640 ? 0.3 : 0.3);
    const scale = Math.min(maxWidth / mw, maxHeight / mh);
    const ox = letterW / 2 - mw * scale / 2;
    const oy = letterH * (letterW < 640 ? 0.31 : 0.35) - mh * scale / 2;
    let seed = 99117; const rng = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    letterState.particles = pts.map(([px, py]) => {
      const fromBottom = rng() < 0.78;
      return {
        tx: ox + px * scale, ty: oy + py * scale,
        sx: fromBottom ? (0.12 + rng() * 0.76) * letterW + (rng() - 0.5) * letterW * 0.12 : (rng() < 0.5 ? -40 : letterW + 40),
        sy: fromBottom ? letterH + 24 + rng() * letterH * 0.25 : (0.35 + rng() * 0.55) * letterH,
        delay: rng() * 0.52, dur: 1.45 + rng() * 0.55,
        size: 0.9 + Math.pow(rng(), 1.6) * 2.2, alpha: 0.46 + rng() * 0.54,
        phase: rng() * 6.28, warm: rng() < 0.07, glow: rng() < 0.1,
        swirlDir: rng() < 0.5 ? -1 : 1, curl: 16 + rng() * 46,
        drift: (rng() - 0.5) * 1.5, fall: 0.16 + rng() * 0.75
      };
    });
    letterState.scale = scale;
  }
  function drawLetterHills(c, time) {
    const W = letterW, H = letterH, base = H * 0.86;
    c.save();
    let g = c.createLinearGradient(0, base - H * 0.06, 0, H); g.addColorStop(0, 'rgba(11,33,52,.86)'); g.addColorStop(1, '#020912');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(0, H); c.lineTo(0, base);
    c.bezierCurveTo(W * 0.18, base - H * 0.07, W * 0.32, base + H * 0.015, W * 0.5, base - H * 0.03);
    c.bezierCurveTo(W * 0.66, base - H * 0.07, W * 0.82, base + H * 0.01, W, base - H * 0.025);
    c.lineTo(W, H); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(159,205,238,.13)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(0, base);
    c.bezierCurveTo(W * 0.18, base - H * 0.07, W * 0.32, base + H * 0.015, W * 0.5, base - H * 0.03);
    c.bezierCurveTo(W * 0.66, base - H * 0.07, W * 0.82, base + H * 0.01, W, base - H * 0.025); c.stroke();
    const firs = [[0.12, 0.94], [0.2, 0.9], [0.31, 0.915], [0.74, 0.895], [0.83, 0.93], [0.91, 0.9]];
    firs.forEach(([fx, fy], i) => {
      const x = W * fx, y = H * fy, h = H * (0.06 + 0.02 * (i % 2)), w = h * 0.42;
      c.fillStyle = 'rgba(3,13,22,.92)';
      for (let k = 0; k < 3; k++) { const yy = y - k * h * 0.28; c.beginPath(); c.moveTo(x, yy - h * 0.48); c.lineTo(x - w + k * w * 0.28, yy); c.lineTo(x + w - k * w * 0.28, yy); c.closePath(); c.fill(); }
    });
    for (let i = 0; i < 8; i++) {
      const lx = W * (0.1 + 0.11 * i), ly = base + Math.sin(time * 0.6 + i) * 2 + H * 0.015;
      const grd = c.createRadialGradient(lx, ly, 0, lx, ly, 15); grd.addColorStop(0, 'rgba(255,207,140,.4)'); grd.addColorStop(1, 'rgba(255,207,140,0)');
      c.fillStyle = grd; c.fillRect(lx - 17, ly - 17, 34, 34);
    }
    c.restore();
  }
  function drawLetterBackdrop(c, time) {
    const W = letterW, H = letterH;
    let g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#03101c'); g.addColorStop(0.42, '#071b2e'); g.addColorStop(0.78, '#0b263c'); g.addColorStop(1, '#071827');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.save(); c.globalCompositeOperation = 'lighter';
    const ax = W * 0.32 + Math.sin(time * 0.14) * W * 0.05, ay = H * 0.22;
    g = c.createRadialGradient(ax, ay, 10, ax, ay, Math.max(W * 0.46, H * 0.28)); g.addColorStop(0, 'rgba(74,137,188,.26)'); g.addColorStop(0.45, 'rgba(55,100,140,.12)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H * 0.82);
    const bx = W * 0.72 + Math.cos(time * 0.11) * W * 0.05, by = H * 0.2;
    g = c.createRadialGradient(bx, by, 10, bx, by, Math.max(W * 0.38, H * 0.25)); g.addColorStop(0, 'rgba(57,106,168,.22)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H * 0.82);
    c.restore();
    c.save();
    for (const s of letterStars) {
      c.globalAlpha = s.a * (0.65 + 0.35 * Math.sin(time * 1.1 + s.p)); c.fillStyle = '#e4f3ff';
      c.beginPath(); c.arc(s.x * W, s.y * H, s.r, 0, 6.283); c.fill();
    }
    c.restore();
    drawLetterHills(c, time);
    c.save();
    for (const f of letterAmbient) {
      const y = ((f.y + time * f.sp) % 1.12) - 0.04;
      const x = ((f.x + Math.sin(time * 0.22 + f.p) * f.drift * 4) % 1 + 1) % 1;
      c.globalAlpha = f.a * (0.6 + 0.4 * Math.sin(time * 0.9 + f.p)); c.fillStyle = '#e9f6ff';
      c.beginPath(); c.arc(x * W, y * H, f.r, 0, 6.283); c.fill();
    }
    c.restore();
  }
  function drawLetterGlyphs(c, elapsed, time) {
    if (!letterState || !letterState.particles || !letterState.particles.length) return;
    const TL = letterTimeline();
    if (elapsed >= TL.dissolveEnd) return;
    if (!letterGlowSprite) letterGlowSprite = makeLetterGlow();
    c.save(); c.globalCompositeOperation = 'lighter';
    for (let pass = 0; pass < 2; pass++) {
      const warm = pass === 1;
      c.fillStyle = warm ? '#ffe5b8' : '#f5fbff';
      for (const p of letterState.particles) {
        if (!!p.warm !== warm) continue;
        let x, y, alpha, size;
        if (elapsed < TL.holdEnd) {
          const k = Math.min(1, Math.max(0, (elapsed - p.delay) / p.dur));
          const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
          const inv = 1 - e;
          const ang = p.phase + inv * p.swirlDir * 1.7;
          x = p.tx + (p.sx - p.tx) * inv + Math.sin(ang) * p.curl * inv;
          y = p.ty + (p.sy - p.ty) * inv + Math.cos(ang) * p.curl * 0.35 * inv;
          if (e > 0.86) {
            const settle = (e - 0.86) / 0.14;
            x += Math.sin(time * 1.2 + p.phase) * 0.7 * settle;
            y += Math.cos(time * 1.0 + p.phase * 1.7) * 0.9 * settle;
          }
          alpha = p.alpha * Math.min(1, e * 1.6);
          size = p.size * (0.55 + 0.45 * e);
        } else {
          const k = Math.min(1, (elapsed - TL.holdEnd) / (TL.dissolveEnd - TL.holdEnd));
          const e = k * k * (3 - 2 * k);
          x = p.tx + Math.sin(time * 0.9 + p.phase) * 10 * e + p.drift * letterW * e;
          y = p.ty + p.fall * letterH * (e * 0.5 + e * e * 0.5) + Math.cos(time * 0.8 + p.phase) * 8 * e;
          alpha = p.alpha * Math.pow(1 - e, 1.15);
          size = p.size * (1 - 0.35 * e);
        }
        if (alpha <= 0.015) continue;
        if (p.glow) {
          c.globalAlpha = Math.min(1, alpha * 0.42);
          c.drawImage(letterGlowSprite, x - size * 5, y - size * 5, size * 10, size * 10);
        }
        c.globalAlpha = Math.min(1, alpha);
        if (size > 2.5) { c.beginPath(); c.arc(x, y, size * 0.62, 0, 6.283); c.fill(); }
        else c.fillRect(x - size / 2, y - size / 2, size, size);
      }
    }
    c.restore();
  }
  function letterFrame(now) {
    if (!letterState || !letterCtx || !snowLetterCanvas || !snowLetterLayer || snowLetterLayer.hidden) { letterRaf = 0; return; }
    letterRaf = requestAnimationFrame(letterFrame);
    if (!letterStart) letterStart = now;
    const elapsed = (now - letterStart) / 1000;
    const time = now / 1000;
    letterCtx.setTransform(letterDpr, 0, 0, letterDpr, 0, 0);
    letterCtx.clearRect(0, 0, letterW, letterH);
    drawLetterBackdrop(letterCtx, time);
    drawLetterGlyphs(letterCtx, elapsed, time);
    if (!letterPanelShown && elapsed >= letterTimeline().dissolveEnd) showSnowLetterPanel();
  }

  /* play / share */
  function showSnowLetterPanel() {
    if (!letterState || letterPanelShown) return;
    letterPanelShown = true;
    if (snowLetterSkip) snowLetterSkip.hidden = true;
    if (snowLetterQuote) snowLetterQuote.textContent = `“${letterState.m}”`;
    let ds = '';
    try { ds = new Date(letterState.t || Date.now()).toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }); }
    catch (e) { ds = new Date(letterState.t || Date.now()).toLocaleDateString(); }
    if (snowLetterBy) snowLetterBy.textContent = `${letterState.f} · ${ds}`;
    if (snowLetterLinkEl) {
      snowLetterLinkEl.value = makeSnowLetterLink(letterState);
      snowLetterLinkEl.onfocus = () => snowLetterLinkEl.select();
    }
    if (snowLetterCopy) snowLetterCopy.textContent = '复制链接';
    if (snowLetterPanel) snowLetterPanel.hidden = false;
    if (snowLetterLayer) snowLetterLayer.classList.add('is-panel');
  }
  function startSnowLetter(data, shared) {
    if (!letterCtx || !snowLetterLayer) return;
    if (!snowLetterLayer.hidden) finishSnowLetter(false);
    letterState = { m: data.m, f: data.f || '雪国旅人', t: data.t || Date.now(), particles: [] };
    letterPanelShown = false; letterStart = 0;
    resizeLetterCanvas(false);
    buildLetterParticles(letterState.m);
    if (snowLetterPanel) snowLetterPanel.hidden = true;
    if (snowLetterSkip) snowLetterSkip.hidden = false;
    if (snowLetterLayer) {
      snowLetterLayer.hidden = false;
      snowLetterLayer.classList.remove('is-panel', 'is-visible');
      requestAnimationFrame(() => { if (snowLetterLayer && !snowLetterLayer.hidden) snowLetterLayer.classList.add('is-visible'); });
    }
    if (snowLetterStageBy) snowLetterStageBy.textContent = `${letterState.f} 寄自雪国`;
    document.body.classList.add('is-letter-open');
    if (!shared) {
      try { window.history.replaceState(null, '', `${window.location.href.split('#')[0]}#letter=${encodeSnowLetter(letterState)}`); } catch (e) { /* ignore */ }
    }
    if (letterRaf) cancelAnimationFrame(letterRaf);
    letterRaf = requestAnimationFrame(letterFrame);
  }
  function finishSnowLetter(clearHash) {
    if (letterRaf) cancelAnimationFrame(letterRaf);
    letterRaf = 0;
    if (letterCtx && snowLetterCanvas) {
      letterCtx.setTransform(1, 0, 0, 1, 0, 0);
      letterCtx.clearRect(0, 0, snowLetterCanvas.width, snowLetterCanvas.height);
    }
    if (snowLetterLayer) { snowLetterLayer.hidden = true; snowLetterLayer.classList.remove('is-visible', 'is-panel'); }
    if (snowLetterPanel) snowLetterPanel.hidden = true;
    if (snowLetterSkip) snowLetterSkip.hidden = false;
    document.body.classList.remove('is-letter-open');
    letterState = null; letterPanelShown = false; letterStart = 0;
    if (clearHash) {
      try { if (window.location.hash.indexOf('#letter=') === 0) window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`); } catch (e) { /* ignore */ }
    }
  }
  function copyLetterText(text, done) {
    const fallback = () => {
      const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.top = '0';
      document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove(); done(ok);
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(() => done(true)).catch(fallback);
    } else fallback();
  }
  if (snowLetterSkip) snowLetterSkip.addEventListener('click', showSnowLetterPanel);
  if (snowLetterCopy) snowLetterCopy.addEventListener('click', () => {
    if (!snowLetterLinkEl || !snowLetterLinkEl.value) return;
    const btn = snowLetterCopy;
    copyLetterText(snowLetterLinkEl.value, (ok) => {
      btn.textContent = ok ? '已复制 ✓' : '请手动复制';
      window.setTimeout(() => { if (btn) btn.textContent = '复制链接'; }, 1800);
    });
  });
  if (snowLetterAgain) snowLetterAgain.addEventListener('click', () => { finishSnowLetter(true); openLetterCompose(); });
  if (snowLetterClose) snowLetterClose.addEventListener('click', () => finishSnowLetter(true));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && letterState && snowLetterLayer && !snowLetterLayer.hidden) {
      e.preventDefault(); finishSnowLetter(true);
    }
  });
  window.addEventListener('resize', () => {
    if (letterState && snowLetterLayer && !snowLetterLayer.hidden) resizeLetterCanvas(!letterPanelShown);
  });
  function startLetterFromHash() {
    const m = (window.location.hash || '').match(/^#letter=(.+)$/);
    if (!m) return false;
    const data = decodeSnowLetter(m[1]);
    if (!data) return false;
    window.setTimeout(() => { if (snowLetterLayer && snowLetterLayer.hidden) startSnowLetter(data, true); }, 950);
    return true;
  }
  window.addEventListener('hashchange', () => {
    if (window.location.hash.indexOf('#letter=') === 0) startLetterFromHash();
  });
  if (window.location.hash.indexOf('#letter=') === 0) startLetterFromHash();

  /* ---------- 雪国守夜灯（跨访客共享的夜空） ---------- */
  const LANTERN_ENV = 'mid-monkey-d0ghm6an98f9767bf';
  const LANTERN_REGION = 'ap-shanghai';
  const LANTERN_KEY = 'eyJhbGciOiJSUzI1NiIsImtpZCI6ImFhODU1NWU2LWMzZjMtNDdjNi1hNDI3LTdiNzA0NDNlMGJiZCJ9.eyJpc3MiOiJodHRwczovL21pZC1tb25rZXktZDBnaG02YW45OGY5NzY3YmYuYXAtc2hhbmdoYWkudGNiLWFwaS50ZW5jZW50Y2xvdWRhcGkuY29tIiwic3ViIjoiYW5vbiIsImF1ZCI6Im1pZC1tb25rZXktZDBnaG02YW45OGY5NzY3YmYiLCJleHAiOjQxMDE4MTAxNzAsImlhdCI6MTc5ODEyNjk3MCwibm9uY2UiOiJTQjBTZzlaTVM2YW41SjM5b0hzMUlRIiwiYXRfaGFzaCI6IlNCMFNnOVpNUzZhbjVKMzlvSHMxSVEiLCJuYW1lIjoiQW5vbnltb3VzIiwic2NvcGUiOiJhbm9ueW1vdXMiLCJwcm9qZWN0X2lkIjoibWlkLW1vbmtleS1kMGdobTZhbjk4Zjk3NjdiZiIsIm1ldGEiOnsicGxhdGZvcm0iOiJQdWJsaXNoYWJsZUtleSJ9LCJyb2xlIjoiYW5vbiIsImlzX2Fub255bW91cyI6dHJ1ZSwiYXBwX21ldGFkYXRhIjp7InByb3ZpZGVyIjoiYW5vbnltb3VzIiwicHJvdmlkZXJzIjpbImFub255bW91cyJdfSwidXNlcl9tZXRhZGF0YSI6eyJuYW1lIjoiQW5vbnltb3VzIn0sInVzZXJfdHlwZSI6IiIsImNsaWVudF90eXBlIjoiY2xpZW50X3VzZXIiLCJpc19zeXN0ZW1fYWRtaW4iOmZhbHNlfQ.kGy4jCR4epCAI2R8PJeWJrCkX34AwCu53boqTVDKcBbf2TZRidjd7Oq6NMG-IOjzod2IKEghNrQm57pvvHVPolYjpomG05J0VvCqJDquWV-JgkVUGrgqfQKvcK2eOdgCsnvOIlzSWoLPJ4aWvBbQURcYUc26E9VhjmARnMhncB_DWAo0HGXhphwuIpuHotY_E7NsRMWZIIYjTNE3jxa2g-isMjWSo4O2-qQ_trlr6WkOIF5FytRgUzdm1222EWMiAAF_2WJLOklu43PB7iWU49kiZmtJdCz0Wf54OyBooPthbtneDZO9KLEO9q7n2OLlv7DpGquC1bJ6kOA3Wn3_2A';
  const LANTERN_CLOUD_URL = 'https://mid-monkey-d0ghm6an98f9767bf-1564774246.tcloudbaseapp.com/winter-intro/';
  const LANTERN_MIRROR = /(^|\.)github\.io$/i.test(window.location.hostname);
  const LANTERN_BRIDGE_ORIGIN = 'https://mid-monkey-d0ghm6an98f9767bf-1564774246.tcloudbaseapp.com';
  const LANTERN_BRIDGE_URL = LANTERN_CLOUD_URL + 'api-bridge.html';
  let lanternBridgeFrame = null, lanternBridgeReady = false, lanternBridgePromise = null, lanternBridgeSeq = 0;
  const lanternBridgePending = new Map();
  let lanternBridgeWelcome = null;
  const LANTERN_PROFILE_KEY = 'winterland-lantern-profile-v1';
  const lanternDock = $('#lanternDock');
  const lanternTodayEl = $('#lanternToday');
  const lanternTotalEl = $('#lanternTotal');
  const lanternMine = $('#lanternMine');
  const lanternLightBtn = $('#lanternLightBtn');
  const lanternEditBtn = $('#lanternEditBtn');
  const lanternStatus = $('#lanternStatus');
  const lanternModal = $('#lanternModal');
  const lanternForm = $('#lanternForm');
  const lanternModalTitle = $('#lanternModalTitle');
  const lanternNameInput = $('#lanternNameInput');
  const lanternFormError = $('#lanternFormError');
  const lanternSubmit = $('#lanternSubmit');
  const lanternMessageInput = $('#lanternMessageInput');
  const lanternMessageCount = $('#lanternMessageCount');
  const lanternMini = $('#lanternMini');
  const lanternMiniText = $('#lanternMiniText');
  const lanternBackdrop = $('#lanternBackdrop');
  const lanternDockClose = $('#lanternDockClose');
  const lanternToneBtns = $$('.lantern-tone');
  let lanternApp = null, lanternDb = null, lanternSdkPromise = null, lanternBackend = 'loading';
  let lanternProfile = null, lanternSelectedTone = 0, lanternModalMode = 'light';
  let lanternMe = null, lanternServerDay = '', lanternTodayCount = 0, lanternTotalCount = 0;
  let lanternCache = [], lanternBusy = false, lanternPolling = false, lanternPollTimer = 0;
  function normalizeLanternName(raw) {
    return Array.from(String(raw || '').replace(/\s+/g, ' ').trim()).slice(0, 24).join('') || '守夜人';
  }
  function clampLanternTone(t) {
    const n = Number(t);
    return Number.isFinite(n) ? Math.max(0, Math.min(2, Math.round(n))) : 0;
  }
  function normalizeLanternMessage(raw) {
    return Array.from(String(raw || '').replace(/\s+/g, ' ').trim()).slice(0, 60).join('');
  }
  function loadLanternProfile() {
    try {
      const o = JSON.parse(window.localStorage.getItem(LANTERN_PROFILE_KEY) || 'null');
      if (o && typeof o.name === 'string') return { name: normalizeLanternName(o.name), tone: clampLanternTone(o.tone), message: normalizeLanternMessage(o.message) };
    } catch (e) { /* ignore */ }
    return null;
  }
  function saveLanternProfile(name, tone, message) {
    lanternProfile = { name: normalizeLanternName(name), tone: clampLanternTone(tone), message: normalizeLanternMessage(message) };
    try { window.localStorage.setItem(LANTERN_PROFILE_KEY, JSON.stringify(lanternProfile)); } catch (e) { /* ignore */ }
  }
  lanternProfile = loadLanternProfile();

  function loadLanternSdk() {
    if (window.cloudbase) return Promise.resolve(true);
    if (lanternSdkPromise) return lanternSdkPromise;
    lanternSdkPromise = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = 'assets/vendor/cloudbase.full.js?v=1'; s.async = true;
      s.onload = () => resolve(!!window.cloudbase);
      s.onerror = () => { lanternSdkPromise = null; resolve(false); };
      document.head.appendChild(s);
    });
    return lanternSdkPromise;
  }
  function resetLanternBridge() {
    lanternBridgeReady = false; lanternBridgePromise = null; lanternBridgeWelcome = null;
    for (const p of lanternBridgePending.values()) {
      window.clearTimeout(p.timer);
      try { p.reject(new Error('bridge reset')); } catch (e) { /* ignore */ }
    }
    lanternBridgePending.clear();
    if (lanternBridgeFrame) { try { lanternBridgeFrame.remove(); } catch (e) { /* ignore */ } lanternBridgeFrame = null; }
  }
  function initLanternBridge() {
    if (lanternBridgeReady && lanternBridgeFrame) return Promise.resolve(true);
    if (lanternBridgePromise) return lanternBridgePromise;
    lanternBridgePromise = new Promise((resolve) => {
      const frame = document.createElement('iframe');
      frame.src = LANTERN_BRIDGE_URL;
      frame.title = '雪国灯海桥';
      frame.setAttribute('aria-hidden', 'true'); frame.tabIndex = -1;
      frame.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;border:0;opacity:0;pointer-events:none;';
      document.body.appendChild(frame);
      lanternBridgeFrame = frame;
      let settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        lanternBridgeWelcome = null;
        if (!ok) {
          lanternBridgeReady = false; lanternBridgePromise = null;
          if (lanternBridgeFrame === frame) { try { frame.remove(); } catch (e) { /* ignore */ } lanternBridgeFrame = null; }
        } else lanternBridgeReady = true;
        resolve(ok);
      };
      const timer = window.setTimeout(() => finish(false), 16000);
      lanternBridgeWelcome = finish;
    });
    return lanternBridgePromise;
  }
  function lanternBridgeCall(type, payload) {
    if (!lanternBridgeReady || !lanternBridgeFrame) return Promise.reject(new Error('bridge not ready'));
    return new Promise((resolve, reject) => {
      const id = `l${++lanternBridgeSeq}_${Date.now()}`;
      const timer = window.setTimeout(() => { lanternBridgePending.delete(id); reject(new Error('bridge timeout')); }, 18000);
      lanternBridgePending.set(id, { resolve, reject, timer });
      lanternBridgeFrame.contentWindow.postMessage({ source: 'winter-lantern-parent', id, type, payload: payload || null }, LANTERN_BRIDGE_ORIGIN);
    });
  }
  window.addEventListener('message', (event) => {
    if (!lanternBridgeFrame || event.source !== lanternBridgeFrame.contentWindow) return;
    if (event.origin !== LANTERN_BRIDGE_ORIGIN) return;
    const msg = event.data || {};
    if (msg.source !== 'winter-lantern-bridge') return;
    if (msg.type === 'ready') { const finish = lanternBridgeWelcome; if (finish) finish(!!msg.ok); return; }
    if (!msg.id) return;
    const p = lanternBridgePending.get(msg.id); if (!p) return;
    lanternBridgePending.delete(msg.id); window.clearTimeout(p.timer);
    if (msg.ok) p.resolve(msg.data); else p.reject(new Error(msg.error || 'bridge error'));
  });
  async function initLanternBackend() {
    if (LANTERN_MIRROR) {
      if (lanternBridgeReady) return true;
      lanternBackend = 'loading'; updateLanternUI();
      const ok = await initLanternBridge();
      lanternBackend = ok ? 'ready' : 'offline';
      if (!ok) updateLanternUI();
      return ok;
    }
    if (lanternDb) return true;
    lanternBackend = 'loading'; updateLanternUI();
    const ok = await loadLanternSdk();
    if (!ok || !window.cloudbase) { lanternBackend = 'offline'; updateLanternUI(); return false; }
    try {
      const app = window.cloudbase.init({ env: LANTERN_ENV, region: LANTERN_REGION, accessKey: LANTERN_KEY });
      const signed = await app.auth.signInAnonymously();
      if (signed && signed.error) throw signed.error;
      lanternApp = app; lanternDb = app.rdb();
      return true;
    } catch (err) {
      console.warn('守夜灯连接失败:', err);
      lanternBackend = 'offline'; lanternDb = null; lanternApp = null; updateLanternUI();
      return false;
    }
  }
  function currentLanternEvent() {
    try {
      const forced = new URLSearchParams(window.location.search).get('lantern_event');
      if (forced === '0101' || forced === 'snowflake') return forced;
    } catch (e) { /* ignore */ }
    const md = String(lanternServerDay || '').slice(5);
    if (md === '01-01') return '0101';
    if (md === '11-17' || md === '12-21') return 'snowflake';
    return '';
  }
  function applyLanternsToWorld() {
    if (!worldApi || typeof worldApi.setLanterns !== 'function') return false;
    const meta = { today: lanternTodayCount, total: lanternTotalCount, event: currentLanternEvent() };
    let lampsToRender = lanternCache;
    if (window.WinterMachine && typeof window.WinterMachine.shape === 'function') {
      try {
        const shaped = window.WinterMachine.shape(lanternCache, {
          today: lanternTodayCount, total: lanternTotalCount, event: meta.event,
          day: lanternServerDay, ownId: lanternMe && lanternMe.lamp_id
        });
        if (shaped && Array.isArray(shaped.lanterns)) {
          lampsToRender = shaped.lanterns;
          if (shaped.event === 'snowflake' || shaped.event === '0101') meta.event = shaped.event;
        }
      } catch (err) { console.warn('machine shaper:', err); }
    }
    worldApi.setLanterns(lampsToRender, meta, lanternMe && lanternMe.lamp_id);
    updateLanternGlow();
    return true;
  }
  let lanternToastTimer = 0;
  function showLanternToast(meta) {
    const el = document.getElementById('lanternToast'); if (!el) return;
    if (!meta) return;
    if (meta.old) el.textContent = '雪国的旧灯 · 一直亮着';
    else {
      const who = meta.own ? '你的灯' : `「${meta.name || '守夜人'}」的灯`;
      const streak = Number(meta.streak) || 0;
      const lit = meta.litToday ? '今晚亮着' : '今晚还没亮';
      const message = String(meta.message || '').trim();
      el.textContent = `${who} · 已亮 ${Number(meta.light_days) || 0} 夜${streak > 0 ? ` · 连续 ${streak} 晚` : ''} · ${lit}${message ? `\n“${message}”` : ''}`;
    }
    el.hidden = false; el.classList.remove('is-visible'); void el.offsetWidth; el.classList.add('is-visible');
    window.clearTimeout(lanternToastTimer);
    lanternToastTimer = window.setTimeout(() => {
      el.classList.remove('is-visible');
      window.setTimeout(() => { el.hidden = true; }, 260);
    }, 3400);
  }
  function updateLanternGlow() {
    const world = document.getElementById('world'); if (!world) return;
    const level = Math.min(1, 0.06 + Math.min(0.55, lanternTodayCount / 32) + Math.min(0.4, Math.log10(1 + lanternTotalCount) * 0.18));
    world.style.setProperty('--lantern-level', level.toFixed(2));
    world.classList.add('has-lanterns');
  }
  function updateLanternUI() {
    const ready = lanternBackend === 'ready';
    const myLit = !!(lanternMe && lanternServerDay && lanternMe.last_lit_day === lanternServerDay);
    if (lanternTodayEl) lanternTodayEl.textContent = ready ? String(lanternTodayCount) : '—';
    if (lanternTotalEl) lanternTotalEl.textContent = ready ? String(lanternTotalCount) : '—';
    if (lanternMine) {
      if (!ready) lanternMine.textContent = '灯海暂时没连上，旧灯还亮着。';
      else if (lanternMe) {
        const nm = (lanternProfile && lanternProfile.name) || lanternMe.name;
        lanternMine.textContent = `${nm} · 已亮 ${Number(lanternMe.light_days) || 0} 夜 · 连续 ${Number(lanternMe.streak) || 0} 晚${myLit ? ' · 今晚已亮' : ''}`;
      } else lanternMine.textContent = '八盏旧灯亮着，等你的那一盏。';
    }
    if (lanternLightBtn) {
      let label = '点亮我的灯', disabled = false;
      if (lanternBackend === 'loading') { label = '正在连接…'; disabled = true; }
      else if (!ready) { label = '重试连接'; disabled = false; }
      else if (lanternBusy) { label = '正在点灯…'; disabled = true; }
      else if (myLit) { label = '今晚已亮 ✓'; disabled = true; }
      lanternLightBtn.textContent = label; lanternLightBtn.disabled = disabled;
    }
    if (lanternStatus) {
      if (lanternBackend === 'loading') lanternStatus.textContent = '正在连接灯海…';
      else if (!ready) {
        if (LANTERN_MIRROR) lanternStatus.innerHTML = '灯海没有连上，<a href="' + LANTERN_CLOUD_URL + '" target="_blank" rel="noopener">去主站守夜 →</a>';
        else lanternStatus.textContent = '没连上灯海，稍后会自动重试。';
      }
      else if (currentLanternEvent()) lanternStatus.textContent = currentLanternEvent() === '0101' ? '灯海正在排成 0101' : '灯海正在排成雪花';
      else if (myLit) lanternStatus.textContent = '你的灯正在夜空里，明晚可以再点一次。';
      else if (lanternMe) lanternStatus.textContent = '点亮后，别人也会在夜空里看见它。';
      else lanternStatus.textContent = '点亮后，你的灯会留在同一片夜空里。';
    }
    if (lanternEditBtn) lanternEditBtn.disabled = !ready || lanternBusy;
    if (lanternMiniText) lanternMiniText.textContent = ready ? `${lanternTodayCount} 人亮灯` : '守夜灯';
  }
  function setLanternSheet(open) {
    if (lanternDock) lanternDock.classList.toggle('is-mobile-open', !!open);
    if (lanternBackdrop) lanternBackdrop.hidden = !open;
  }
  async function refreshLanterns(force) {
    if (lanternPolling) return;
    if (!lanternDb && !(LANTERN_MIRROR && lanternBridgeReady)) { const ok = await initLanternBackend(); if (!ok) return; }
    if (document.hidden && !force) return;
    lanternPolling = true;
    try {
      let meData, pubData;
      if (LANTERN_MIRROR) {
        meData = await lanternBridgeCall('me');
        pubData = await lanternBridgeCall('lamps');
      } else {
        const meRes = await lanternDb.rpc('winter_lamp_me', {});
        if (meRes && meRes.error) throw meRes.error;
        const pubRes = await lanternDb.from('winter_lamps_public').select('*').limit(600).order('created_at', { ascending: false });
        if (pubRes && pubRes.error) throw pubRes.error;
        meData = meRes && meRes.data;
        pubData = pubRes && pubRes.data;
      }
      const info = meData || {};
      lanternBackend = 'ready';
      lanternMe = info.lamp || null;
      lanternServerDay = info.server_day || lanternServerDay || '';
      lanternTodayCount = Math.max(0, Number(info.today) || 0);
      lanternTotalCount = Math.max(0, Number(info.total) || 0);
      const rows = Array.isArray(pubData) ? pubData : [];
      lanternCache = rows.map((r) => ({
        lamp_id: r.lamp_id, name: r.name, tone: r.tone,
        x: Number(r.x), y: Number(r.y), z: Number(r.z), seed: Number(r.seed) || 0,
        light_days: Number(r.light_days) || 0, streak: Number(r.streak) || 0, message: r.message || '', last_lit_day: r.last_lit_day || '',
        litToday: r.last_lit_day === lanternServerDay
      })).filter((l) => Number.isFinite(l.x) && Number.isFinite(l.y) && Number.isFinite(l.z));
      applyLanternsToWorld();
      updateLanternUI();
      window.dispatchEvent(new Event('winter-lanterns-changed'));
    } catch (err) {
      console.warn('守夜灯同步失败:', err);
      lanternBackend = 'offline';
      if (LANTERN_MIRROR) resetLanternBridge(); else { lanternDb = null; lanternApp = null; }
      updateLanternUI();
    } finally {
      lanternPolling = false;
    }
  }
  async function lightMyLantern(name, tone, message) {
    if (lanternBusy) return;
    if (!lanternDb && !(LANTERN_MIRROR && lanternBridgeReady)) { const ok = await initLanternBackend(); if (!ok) return; }
    const msg = normalizeLanternMessage(message);
    const wasLitToday = !!(lanternMe && lanternServerDay && lanternMe.last_lit_day === lanternServerDay);
    let newLampId = '';
    lanternBusy = true; updateLanternUI();
    try {
      let info;
      if (LANTERN_MIRROR) {
        info = (await lanternBridgeCall('light', { name: normalizeLanternName(name), tone: clampLanternTone(tone), message: msg })) || {};
      } else {
        const res = await lanternDb.rpc('winter_lamp_light', { p_name: normalizeLanternName(name), p_tone: clampLanternTone(tone), p_message: msg });
        if (res && res.error) throw res.error;
        info = (res && res.data) || {};
      }
      if (info.lamp) {
        const srvDay = info.server_day || lanternServerDay;
        lanternMe = info.lamp;
        lanternServerDay = srvDay;
        lanternTodayCount = Math.max(0, Number(info.today) || 0);
        lanternTotalCount = Math.max(0, Number(info.total) || 0);
        if (!wasLitToday && info.lamp.last_lit_day === srvDay) newLampId = info.lamp.lamp_id;
      }
      lanternBusy = false;
      await refreshLanterns(true);
      if (newLampId && worldApi && typeof worldApi.lanternAscend === 'function') {
        worldApi.lanternAscend(newLampId);
      }
    } catch (err) {
      lanternBusy = false;
      console.warn('点灯失败:', err);
      lanternBackend = 'offline';
      if (LANTERN_MIRROR) resetLanternBridge(); else { lanternDb = null; lanternApp = null; }
      updateLanternUI();
    }
  }

  function setLanternTone(t) {
    lanternSelectedTone = clampLanternTone(t);
    lanternToneBtns.forEach((btn) => {
      const on = Number(btn.dataset.lanternTone) === lanternSelectedTone;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
  }
  function updateLanternMessageCount() {
    if (!lanternMessageCount || !lanternMessageInput) return;
    lanternMessageCount.textContent = `${Array.from(lanternMessageInput.value).length} / 60`;
  }
  if (lanternMessageInput) lanternMessageInput.addEventListener('input', updateLanternMessageCount);
  function openLanternModal(mode) {
    if (!lanternModal) return;
    lanternModalMode = mode === 'edit' ? 'edit' : 'light';
    const p = lanternProfile || (lanternMe ? { name: lanternMe.name, tone: lanternMe.tone, message: lanternMe.message || '' } : null);
    if (lanternNameInput) lanternNameInput.value = p && p.name ? p.name : '';
    if (lanternMessageInput) lanternMessageInput.value = p && p.message ? p.message : '';
    setLanternTone(p ? p.tone : 0);
    updateLanternMessageCount();
    if (lanternFormError) lanternFormError.textContent = '';
    if (lanternModalTitle) lanternModalTitle.textContent = lanternModalMode === 'edit' ? '改一盏你的守夜灯' : '给自己留一盏灯';
    if (lanternSubmit) lanternSubmit.textContent = lanternModalMode === 'edit' ? '保存这盏灯' : '点亮这盏灯';
    if (!lanternModal.open) lanternModal.showModal();
    syncLock();
    window.setTimeout(() => { if (lanternNameInput) { lanternNameInput.focus(); lanternNameInput.select(); } }, 60);
  }
  lanternToneBtns.forEach((btn) => btn.addEventListener('click', () => setLanternTone(btn.dataset.lanternTone)));
  if (lanternLightBtn) lanternLightBtn.addEventListener('click', async () => {
    if (lanternBackend !== 'ready') {
      const ok = await initLanternBackend();
      if (ok) await refreshLanterns(true);
      if (!ok) return;
    }
    const p = lanternProfile || (lanternMe ? { name: lanternMe.name, tone: lanternMe.tone, message: lanternMe.message || '' } : null);
    if (!p) { openLanternModal('light'); return; }
    if (lanternMe && lanternServerDay && lanternMe.last_lit_day === lanternServerDay) return;
    lightMyLantern(p.name, p.tone, p.message);
  });
  if (lanternEditBtn) lanternEditBtn.addEventListener('click', () => openLanternModal('edit'));
  if (lanternModal) {
    lanternModal.addEventListener('close', () => syncLock());
    const closeBtn = lanternModal.querySelector('[data-close]');
    if (closeBtn) closeBtn.addEventListener('click', () => lanternModal.close());
  }
  if (lanternForm) lanternForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = normalizeLanternName(lanternNameInput ? lanternNameInput.value : '');
    const tone = clampLanternTone(lanternSelectedTone);
    const message = normalizeLanternMessage(lanternMessageInput ? lanternMessageInput.value : '');
    saveLanternProfile(name, tone, message);
    if (lanternModal && lanternModal.open) lanternModal.close();
    syncLock();
    const myLit = !!(lanternMe && lanternServerDay && lanternMe.last_lit_day === lanternServerDay);
    if (lanternModalMode === 'light') lightMyLantern(name, tone, message);
    else if (myLit) lightMyLantern(name, tone, message);
    else updateLanternUI();
  });
  if (lanternMini) lanternMini.addEventListener('click', () => setLanternSheet(true));
  if (lanternDockClose) lanternDockClose.addEventListener('click', () => setLanternSheet(false));
  if (lanternBackdrop) lanternBackdrop.addEventListener('click', () => setLanternSheet(false));
  if (lanternDock) {
    window.setInterval(() => { if (!document.hidden) refreshLanterns(); }, 16000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshLanterns(); });
    window.addEventListener('winter-world-ready', () => { applyLanternsToWorld(); });
    const kick = () => { refreshLanterns(); };
    if ('requestIdleCallback' in window) requestIdleCallback(kick, { timeout: 2200 });
    else window.setTimeout(kick, 1200);
  }
  updateLanternUI();

  window.WinterMachineHost = {
    getSnapshot() {
      return {
        lamps: lanternCache.map((l) => ({ ...l })),
        today: lanternTodayCount, total: lanternTotalCount, day: lanternServerDay,
        event: currentLanternEvent(), ownId: (lanternMe && lanternMe.lamp_id) || '', mirror: LANTERN_MIRROR
      };
    },
    apply() { applyLanternsToWorld(); },
    refresh() { return refreshLanterns(true); },
    shakeSnow() { if (worldApi && typeof worldApi.shakeSnow === 'function') worldApi.shakeSnow(); },
    kick() { worldApi.shakeSnow(); },
    async getLaws(program) {
      if (LANTERN_MIRROR) {
        if (!lanternBridgeReady) { const ok = await initLanternBackend(); if (!ok) throw new Error('lantern bridge offline'); }
        return lanternBridgeCall('machine_get', { program });
      }
      if (!lanternDb) { const ok = await initLanternBackend(); if (!ok) throw new Error('lantern backend offline'); }
      const res = await lanternDb.rpc('winter_machine_get', { p_program: program });
      if (res && res.error) throw res.error;
      return (res && res.data) || null;
    },
    async saveLaws(program, laws) {
      if (LANTERN_MIRROR) {
        if (!lanternBridgeReady) { const ok = await initLanternBackend(); if (!ok) throw new Error('lantern bridge offline'); }
        return lanternBridgeCall('machine_save', { program, laws });
      }
      if (!lanternDb) { const ok = await initLanternBackend(); if (!ok) throw new Error('lantern backend offline'); }
      const res = await lanternDb.rpc('winter_machine_save', { p_program: program, p_laws: laws });
      if (res && res.error) throw res.error;
      return (res && res.data) || null;
    }
  };

  /* ---------- 初始化 ---------- */
  applyMood(currentMood, false);
  syncEggUI();
  selectPlace(0);
  updateVisitedUI();
  syncTrackState();
  syncLock();
  const initialPlaceFromHash = hashPlace();
  if (initialPlaceFromHash !== null) openPlace(initialPlaceFromHash);
  if (/[?&]ticket=1(?:&|$)/.test(window.location.search)) {
    window.setTimeout(() => {
      if (typeof openTicketModal === 'function' && !document.querySelector('dialog[open]')) openTicketModal();
    }, 360);
  }
})();
