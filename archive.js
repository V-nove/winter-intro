(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  /* ---------- data ---------- */
  const ALBUMS = [
    { title: 'BLACK MAMBA', artist: 'aespa', date: '2020.11.17', type: '出道单曲', cover: 'assets/img/archive/covers/black-mamba.webp', colors: ['#0B1B2A', '#3E6F88'], note: 'aespa 的出道单曲。WINTER 以 aespa 成员身份出道。' },
    { title: 'FOREVER', artist: 'aespa', date: '2021.02.05', type: '单曲', cover: 'assets/img/archive/covers/forever.webp', colors: ['#3A2A31', '#C08D86'], note: 'aespa 的第二支单曲。' },
    { title: 'NEXT LEVEL', artist: 'aespa', date: '2021.05.17', type: '单曲', cover: 'assets/img/archive/covers/next-level.webp', colors: ['#12202B', '#5F9E9A'], note: 'aespa 的单曲，2021 年发行。' },
    { title: 'SAVAGE', artist: 'aespa', date: '2021.10.05', type: '第一张迷你专辑', cover: 'assets/img/archive/covers/savage.webp', colors: ['#1B1A2E', '#6D5A9E'], note: 'aespa 第一张迷你专辑。' },
    { title: 'GIRLS', artist: 'aespa', date: '2022.07.08', type: '第二张迷你专辑', cover: 'assets/img/archive/covers/girls.webp', colors: ['#291B20', '#B36A63'], note: 'aespa 第二张迷你专辑。' },
    { title: 'MY WORLD', artist: 'aespa', date: '2023.05.08', type: '第三张迷你专辑', cover: 'assets/img/archive/covers/my-world.webp', colors: ['#16242B', '#7CA88F'], note: 'aespa 第三张迷你专辑。' },
    { title: 'DRAMA', artist: 'aespa', date: '2023.11.10', type: '第四张迷你专辑', cover: 'assets/img/archive/covers/drama.webp', colors: ['#1D1828', '#9A6E8A'], note: 'aespa 第四张迷你专辑。' },
    { title: 'SUPERNOVA', artist: 'aespa', date: '2024.05.13', type: '单曲', cover: 'assets/img/archive/covers/supernova.webp', colors: ['#0E1B2A', '#4F7FB4'], note: 'aespa 单曲，收录于首张正规专辑《Armageddon》。' },
    { title: 'ARMAGEDDON', artist: 'aespa', date: '2024.05.27', type: '首张正规专辑', cover: 'assets/img/archive/covers/armageddon.webp', colors: ['#1A131A', '#8B5B4B'], note: 'aespa 首张正规专辑。' },
    { title: 'Spark', artist: 'WINTER', date: '2024.10.09', type: 'SOLO 01 · 单曲', cover: 'assets/img/spark-cover.webp', audio: 'assets/audio/solo-spark.mp3', colors: ['#5A2D40', '#D8A36D'], note: 'WINTER 的第一支 solo 曲。' },
    { title: 'WHIPLASH', artist: 'aespa', date: '2024.10.21', type: '第五张迷你专辑', cover: 'assets/img/archive/covers/whiplash.webp', colors: ['#121B27', '#5F86A6'], note: 'aespa 第五张迷你专辑。' },
    { title: 'BLUE', artist: 'WINTER', date: '2025.11.17', type: 'SOLO 02 · 单曲', cover: 'assets/img/solo-blue.webp', audio: 'assets/audio/solo-blue.mp3', colors: ['#0B2A4A', '#6EB6E8'], note: 'WINTER 的第二支 solo 曲，收录于《SYNK : aeXIS LINE》。' },
    { title: 'Saddle Up', artist: 'WINTER', date: '2026.09.14', type: 'SOLO 03 · 单曲', cover: 'assets/img/solo-saddle.webp', audio: 'assets/audio/solo-saddle-up.mp3', colors: ['#3E2633', '#D7B88D'], note: 'WINTER 的第三支 solo 曲，收录于《SYNK : COMPLæXITY》。' }
  ].sort((a, b) => a.date.localeCompare(b.date));

  const STAGES = [
    { title: 'PREDEBUT DANCE FILM', meta: '出道前影像', poster: 'assets/img/video-poster/predebut.webp', video: 'assets/video/predebut.mp4' },
    { title: 'CHILDHOOD TAPE', meta: '童年影像 · 约 111 秒', poster: 'assets/img/video-poster/childhood.webp', video: 'assets/video/childhood.mp4' },
    { title: 'BLACK MAMBA', meta: 'KBS K-Choreo 8K · 2020.11.27', poster: 'assets/img/video-poster/early.webp?v=2', video: 'assets/video/early.mp4?v=4' },
    { title: 'NEXT LEVEL', meta: 'SBS 人气歌谣 · 2021.05.30', poster: 'assets/img/video-poster/rise.webp?v=2', video: 'assets/video/rise.mp4?v=4' },
    { title: 'MILESTONES', meta: '2024 — 2025 · 影像片段', poster: 'assets/img/video-poster/milestones.webp', video: 'assets/video/milestones.mp4?v=1' },
    { title: 'LISTENING ROOM', meta: '聆听室 · 影像片段', poster: 'assets/img/video-poster/listening.webp', video: 'assets/video/listening.mp4?v=1' },
    { title: 'SPARK', meta: '《Spark》时期 · 影像片段', poster: 'assets/img/video-poster/entrance.webp', video: 'assets/video/spark.mp4?v=1' },
    { title: 'THE WISH', meta: '许愿 · 影像片段', poster: 'assets/img/video-poster/finale.webp', video: 'assets/video/finale.mp4?v=1' }
  ];

  const STATS = [
    { value: '13', label: '张唱片' },
    { value: '8', label: '段舞台 / 影像' },
    { value: '2', label: '支千万直拍' },
    { value: '3', label: '首 solo 曲' }
  ];

  const MILESTONES = [
    { date: '2001.01.01', title: '新年的第一天', desc: '金旼炡出生于釜山。' },
    { date: '2020.11.17', title: '以 aespa 出道', desc: '首支单曲《Black Mamba》发行。' },
    { date: '2022.02.24', title: '首支千万直拍《Step Back》', desc: 'GOT the beat《Step Back》M2 直拍上线 25 天播放量破千万。' },
    { date: '2023.05.08', title: '从《Savage》到《My World》', desc: '《Savage》《Girls》《My World》三张迷你专辑陆续发行。' },
    { date: '2024.10.09', title: 'WINTER solo《Spark》', desc: '首支 solo 曲《Spark》公开。' },
    { date: '2025.01.07', title: '《初雪》Cover：第二支千万直拍', desc: '《初雪》Cover 发布后播放量突破千万，成为她的第二支千万直拍。' },
    { date: '2025.11.17', title: 'WINTER solo《BLUE》', desc: '第二支 solo 曲《BLUE》发行。' },
    { date: '2026.09.14', title: 'WINTER solo《Saddle Up》', desc: '第三支 solo 曲《Saddle Up》发行。' }
  ];

  const TOURS = [
    { name: 'SYNK : HYPER LINE', years: '2023', desc: '第一轮世界巡演。从首尔开始，走到东京、雅加达、曼谷等城市。', cities: ['首尔', '东京', '雅加达', '曼谷', '东京巨蛋'] },
    { name: 'SYNK : PARALLEL LINE', years: '2024 — 2025', desc: '第二轮巡演。覆盖亚洲、澳大利亚与更多城市。', cities: ['首尔', '东京', '大阪', '雅加达', '悉尼', '墨尔本', '曼谷', '澳门', '台北'] },
    { name: 'SYNK : aeXIS LINE', years: '2025 — 2026', desc: '第三轮巡演。从首尔出发，继续走向北美、南美和欧洲。', cities: ['首尔', '北美', '南美', '欧洲'] }
  ];

  /* ---------- render ---------- */
  const albumsEl = $('#arAlbums');
  if (albumsEl) {
    ALBUMS.forEach((album, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ar-record';
      btn.dataset.index = String(index);
      btn.innerHTML = `
        <span class="ar-record__sleeve">
          <span class="ar-record__disc"></span>
          <span class="ar-record__cover">${album.cover ? `<img src="${album.cover}" alt="${album.title} 封面" loading="lazy" decoding="async">` : `<span>${album.title}</span>`}</span>
        </span>
        <strong>${album.title}</strong>
        <small>${album.artist} · ${album.date}</small>`;
      btn.style.setProperty('--c1', album.colors[0]);
      btn.style.setProperty('--c2', album.colors[1]);
      albumsEl.appendChild(btn);
    });
  }

  const stagesEl = $('#arStages');
  if (stagesEl) {
    STAGES.forEach((stage, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ar-stage';
      btn.dataset.index = String(index);
      btn.innerHTML = `
        <img src="${stage.poster}" alt="${stage.title} 封面" loading="lazy" decoding="async">
        <span class="ar-stage__shade" aria-hidden="true"></span>
        <span class="ar-stage__play" aria-hidden="true"></span>
        <span class="ar-stage__meta"><strong>${stage.title}</strong><small>${stage.meta}</small></span>`;
      stagesEl.appendChild(btn);
    });
  }

  const statsEl = $('#arStats');
  if (statsEl) {
    STATS.forEach((stat) => {
      const div = document.createElement('div');
      div.className = 'ar-stat';
      div.innerHTML = `<strong>${stat.value}</strong><span>${stat.label}</span>`;
      statsEl.appendChild(div);
    });
  }

  const milestonesEl = $('#arMilestones');
  if (milestonesEl) {
    MILESTONES.forEach((item) => {
      const li = document.createElement('li');
      li.className = 'ar-milestone';
      li.innerHTML = `<time>${item.date}</time><div><strong>${item.title}</strong><p>${item.desc}</p></div>`;
      milestonesEl.appendChild(li);
    });
  }

  const toursEl = $('#arTours');
  if (toursEl) {
    TOURS.forEach((tour) => {
      const article = document.createElement('article');
      article.className = 'ar-tour';
      article.innerHTML = `<span>${tour.years}</span><h3>${tour.name}</h3><p>${tour.desc}</p><div class="ar-tour__chips">${tour.cities.map((c) => `<i>${c}</i>`).join('')}</div>`;
      toursEl.appendChild(article);
    });
  }

  /* ---------- modals ---------- */
  const albumModal = $('#arAlbumModal');
  const albumAudio = $('#arAlbumAudio');
  let currentAlbum = null;

  function openAlbum(album) {
    if (!albumModal) return;
    currentAlbum = album;
    const cover = $('#arAlbumCover');
    if (cover) {
      cover.style.setProperty('--c1', album.colors[0]);
      cover.style.setProperty('--c2', album.colors[1]);
      cover.innerHTML = album.cover ? `<img src="${album.cover}" alt="${album.title} 封面">` : `<span>${album.title}</span>`;
    }
    const artist = $('#arAlbumArtist'); if (artist) artist.textContent = album.artist;
    const title = $('#arAlbumTitle'); if (title) title.textContent = album.title;
    const meta = $('#arAlbumMeta'); if (meta) meta.textContent = `${album.date} · ${album.type}`;
    const note = $('#arAlbumNote'); if (note) note.textContent = album.note;
    const hint = $('#arAlbumHint');
    if (albumAudio) {
      albumAudio.pause();
      if (album.audio) {
        albumAudio.hidden = false;
        albumAudio.src = album.audio;
        if (hint) hint.textContent = '点播放才会加载音频。';
      } else {
        albumAudio.hidden = true;
        albumAudio.removeAttribute('src');
        try { albumAudio.load(); } catch (err) { /* ignore */ }
        if (hint) hint.textContent = 'aespa 团体唱片；站内暂未收录音频。';
      }
    }
    albumModal.showModal();
  }

  function closeAlbum() {
    if (albumAudio) albumAudio.pause();
    if (albumModal && albumModal.open) albumModal.close();
  }
  if (albumsEl) {
    albumsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.ar-record');
      if (!btn) return;
      const album = ALBUMS[Number(btn.dataset.index)];
      if (album) openAlbum(album);
    });
  }
  if (albumModal) albumModal.addEventListener('click', (e) => { if (e.target === albumModal) closeAlbum(); });
  $$('[data-ar-close]', albumModal || document).forEach((btn) => btn.addEventListener('click', closeAlbum));

  /* ---------- video ---------- */
  const videoModal = $('#arVideoModal');
  const videoEl = $('#arVideo');
  let currentStage = null;
  function openStage(stage) {
    if (!videoModal || !videoEl) return;
    currentStage = stage;
    videoEl.pause();
    videoEl.src = stage.video;
    videoEl.poster = stage.poster;
    const title = $('#arVideoTitle'); if (title) title.textContent = stage.title;
    const meta = $('#arVideoMeta'); if (meta) meta.textContent = stage.meta;
    videoModal.showModal();
  }
  function closeVideo() {
    if (videoEl) {
      videoEl.pause();
      videoEl.removeAttribute('src');
      try { videoEl.load(); } catch (err) { /* ignore */ }
    }
    if (videoModal && videoModal.open) videoModal.close();
  }
  if (stagesEl) {
    stagesEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.ar-stage');
      if (!btn) return;
      const stage = STAGES[Number(btn.dataset.index)];
      if (stage) openStage(stage);
    });
  }
  if (videoModal) videoModal.addEventListener('click', (e) => { if (e.target === videoModal) closeVideo(); });
  $$('[data-ar-close]', videoModal || document).forEach((btn) => btn.addEventListener('click', closeVideo));

  /* ---------- countdown ---------- */
  const countdownEl = $('#arCountdown');
  const birthdayTarget = new Date('2027-01-01T00:00:00+09:00').getTime();
  function tickCountdown() {
    if (!countdownEl) return;
    const now = Date.now();
    let diff = birthdayTarget - now;
    if (diff <= 0) { countdownEl.textContent = '生日快乐'; return; }
    const days = Math.floor(diff / 86400000);
    diff -= days * 86400000;
    const hours = Math.floor(diff / 3600000);
    diff -= hours * 3600000;
    const minutes = Math.floor(diff / 60000);
    diff -= minutes * 60000;
    const seconds = Math.floor(diff / 1000);
    const p = (n) => String(n).padStart(2, '0');
    countdownEl.textContent = `${days} 天 ${p(hours)}:${p(minutes)}:${p(seconds)}`;
  }
  tickCountdown();
  window.setInterval(tickCountdown, 1000);

  /* ---------- scroll spy ---------- */
  const spyLinks = $$('.ar-nav a[data-spy]');
  const spySections = ['top', 'house', 'music', 'stage', 'honors', 'tour'].map((id) => document.getElementById(id)).filter(Boolean);
  if (spyLinks.length && spySections.length && 'IntersectionObserver' in window) {
    const setActive = (id) => {
      spyLinks.forEach((a) => a.classList.toggle('is-active', a.dataset.spy === id));
    };
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) setActive(entry.target.id);
      });
    }, { rootMargin: '-32% 0px -58% 0px', threshold: 0 });
    spySections.forEach((sec) => observer.observe(sec));
  }
})();
