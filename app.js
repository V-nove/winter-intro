/* WINTER · 入坑指南 — 独立站 app.js v1 */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  /* ---------- 雪岛导览 ---------- */
  const PLACES = [
    {
      num: 'PLACE 01 / 06',
      title: '初舞台',
      desc: '2020 年 11 月 17 日，aespa 以《Black Mamba》出道。很多人是从这个舞台开始认识 WINTER 的。',
      href: '#stages',
      label: '看 BLACK MAMBA',
      img: 'assets/img/hero-winter.webp',
      alt: 'WINTER 的面部特写'
    },
    {
      num: 'PLACE 02 / 06',
      title: '练歌房',
      desc: '《Spark》《BLUE》《Saddle Up》三首 solo 曲都放在这里。点一下播放，音频才会开始加载。',
      href: '#solo',
      label: '去听 solo',
      img: 'assets/img/solo-blue.webp',
      alt: 'WINTER 的 solo 曲 BLUE 封面'
    },
    {
      num: 'PLACE 03 / 06',
      title: '照相馆',
      desc: '舞台照、日常照，还有几帧 0101 的画面。点开可以看大图。',
      href: '#archive',
      label: '翻照片',
      img: 'assets/img/gallery-stage-blue.webp',
      alt: 'WINTER 蓝色舞台照片'
    },
    {
      num: 'PLACE 04 / 06',
      title: '雪道',
      desc: '从 2001 年的釜山，到 2020 年出道，再到 2026 年的《Saddle Up》。几条值得记住的时间线。',
      href: '#timeline',
      label: '看时间线',
      img: 'assets/img/archive/era-2020-a.webp',
      alt: 'WINTER 2020 年的照片'
    },
    {
      num: 'PLACE 05 / 06',
      title: '生日小屋',
      desc: '1 月 1 日是她的生日。生日站里有倒计时、祝福墙、应援素材，还有一封写给 WINTER 的信。',
      href: 'https://mid-monkey-d0ghm6an98f9767bf-1564774246.tcloudbaseapp.com/winter0101/index.html',
      label: '去生日站',
      img: 'assets/img/about-winter.webp',
      alt: 'WINTER 拿着麦克风抱着玩偶'
    },
    {
      num: 'PLACE 06 / 06',
      title: '3D 展厅',
      desc: '如果想把照片和每个时期连着看，可以进 3D 时间线；想看展馆，就去 360° 展厅。',
      href: 'https://mid-monkey-d0ghm6an98f9767bf-1564774246.tcloudbaseapp.com/winter0101/journey.html',
      label: '进入 3D 时间线',
      img: 'assets/img/museum-preview.webp',
      alt: 'WINTER 虚拟展馆预览'
    }
  ];

  const placeButtons = $$('.place');
  const placeCard = $('#placeCard');
  const placeImg = $('#placeImg');
  const placeNum = $('#placeNum');
  const placeTitle = $('#placeTitle');
  const placeDesc = $('#placeDesc');
  const placeLink = $('#placeLink');
  let placeFadeTimer = 0;

  function selectPlace(index) {
    const data = PLACES[index];
    if (!data) return;
    placeButtons.forEach((btn) => {
      const active = Number(btn.dataset.place) === index;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    placeImg.src = data.img;
    placeImg.alt = data.alt;
    placeNum.textContent = data.num;
    placeTitle.textContent = data.title;
    placeDesc.textContent = data.desc;
    placeLink.href = data.href;
    placeLink.innerHTML = `${data.label} <span aria-hidden="true">→</span>`;
    placeCard.classList.remove('is-fade');
    void placeCard.offsetWidth;
    placeCard.classList.add('is-fade');
    window.clearTimeout(placeFadeTimer);
    placeFadeTimer = window.setTimeout(() => placeCard.classList.remove('is-fade'), 360);
  }

  placeButtons.forEach((btn) => {
    btn.addEventListener('click', () => selectPlace(Number(btn.dataset.place)));
  });

  /* ---------- 弹窗通用 ---------- */
  const openModals = () => document.querySelectorAll('dialog[open]').length;
  function handleDialogOpen() {
    document.body.classList.add('modal-open');
  }
  function handleDialogClose() {
    if (!openModals()) document.body.classList.remove('modal-open');
  }
  function closeOnBackdrop(dialog) {
    dialog.addEventListener('click', (event) => {
      const box = dialog.querySelector('.modal__box');
      if (!box) return;
      const r = box.getBoundingClientRect();
      const inside = event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
      if (!inside) dialog.close();
    });
  }
  $$('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => btn.closest('dialog')?.close());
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
      videoTitle.textContent = btn.dataset.title || '';
      videoMeta.textContent = btn.dataset.meta || '';
      videoDesc.textContent = btn.dataset.desc || '';
      videoEl.src = btn.dataset.video;
      videoEl.load();
      handleDialogOpen();
      videoModal.showModal();
      const p = videoEl.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    });
  });

  if (videoModal && videoEl) {
    closeOnBackdrop(videoModal);
    videoModal.addEventListener('close', () => {
      videoEl.pause();
      videoEl.removeAttribute('src');
      videoEl.removeAttribute('poster');
      videoEl.load();
      handleDialogClose();
    });
  }

  /* ---------- 照片弹窗 ---------- */
  const photoModal = $('#photoModal');
  const photoBig = $('#photoBig');
  const photoCap = $('#photoCap');
  const photoButtons = $$('.shot');

  photoButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!photoModal || !photoBig) return;
      photoBig.src = btn.dataset.photo;
      photoBig.alt = btn.querySelector('img')?.alt || btn.dataset.cap || '';
      photoCap.textContent = btn.dataset.cap || '';
      handleDialogOpen();
      photoModal.showModal();
    });
  });

  if (photoModal && photoBig) {
    closeOnBackdrop(photoModal);
    photoModal.addEventListener('close', () => {
      photoBig.removeAttribute('src');
      handleDialogClose();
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
      const label = btn.querySelector('.track__label');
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
    audio.addEventListener('error', () => {
      syncTrackState();
    });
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
      currentTrack = -1;
      if (miniFill) miniFill.style.width = '0%';
      syncTrackState();
    });
  }

  function seekByPointer(event) {
    if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
    const rect = miniBar.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    audio.currentTime = ratio * audio.duration;
  }

  if (miniBar) {
    miniBar.addEventListener('click', seekByPointer);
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

  syncTrackState();
})();
