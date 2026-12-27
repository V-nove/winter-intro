const BRIDGE_URL = 'https://mid-monkey-d0ghm6an98f9767bf-1564774246.tcloudbaseapp.com/winter-intro/engine-bridge.html?v=6';
const SEED_URL = 'assets/seed-bed-5.mp3';
const SEED_COUNT = 5;
const PUBLIC_SAMPLE_COUNT = 2;
const FIRST_EDITION_TARGET = 101;
const SLOT_SECONDS = 2.7;
const LEAD_SECONDS = 0.2;
const MAX_RECORD_MS = 2550;
const MIN_RECORD_MS = 800;
const RESULT_SR = 24000;
const BRIDGE_ORIGIN = new URL(BRIDGE_URL).origin;
const PART_CONFIG = {
  bass: { baseHz: 110.0, label: '低音 A', color: '#e3b36e' },
  harmony: { baseHz: 138.59, label: '和声 C#', color: '#8bd3df' },
  main: { baseHz: 164.81, label: '主旋律 E', color: '#f1d9c2' }
};
const SEED_LIGHTS = [
  { x: 28, y: 18, color: '#e3b36e', size: 5 }, { x: 37, y: 12, color: '#8bd3df', size: 4 },
  { x: 50, y: 16, color: '#f1d9c2', size: 5 }, { x: 63, y: 11, color: '#9edbe2', size: 4 },
  { x: 72, y: 18, color: '#f0cfa9', size: 4 }
];
const GATE_HINT = '请戴耳机。101 张空椅，哼一声亮一席；声音会留在雪国，后来的人会听见。';
const READY_HINT = '你只负责哼一个音。松手后，页面会立刻修音、对齐，把它叠进合唱。你的声音会留在雪国，后来的人会听见。';
const $ = (s) => document.querySelector(s);
const el = {
  mic: $('#mic'), ring: $('#ring'), ringFill: $('#ringFill'), parts: $('#parts'),
  verse: $('#verse'), result: $('#result'), voiceNo: $('#voiceNo'), resultSub: $('#resultSub'),
  prompt: $('#prompt'), hint: $('#hint'), status: $('#status'), peopleCount: $('#peopleCount'),
  listenNow: $('#listenNow'), replay: $('#replay'), soloMine: $('#soloMine'), singAgain: $('#singAgain'),
  shareCard: $('#shareCard'), deleteMine: $('#deleteMine'),
  flash: $('#flash'), snow: $('#snow'), constellation: $('#constellation')
};
const app = {
  phase: 'gate',
  part: 'main',
  entering: false,
  ctx: null,
  seedArray: null,
  seedBuffer: null,
  seedPromise: null,
  micStream: null,
  recorder: null,
  chunks: [],
  recording: false,
  recordStart: 0,
  recordElapsed: 0,
  recordMime: '',
  lastBlob: null,
  lastAnalysis: null,
  maxTimer: null,
  raf: 0,
  state: null,
  bridgeOnline: false,
  legacy: false,
  serverMine: null,
  ownVoiceNo: null,
  lastBuilt: null,
  lightsPrimed: false,
  stateLoaded: false,
  lightSeen: new Set(),
  seatsBuilt: false,
  seatElements: [],
  lightTimer: null,
  shareBusy: false,
  ownBuffer: null,
  ownWav: null,
  ownSamples: null,
  hasMix: false,
  saving: false,
  skipSave: false,
  deleteArmed: false,
  deleteTimer: null,
  lastError: '',
  bridgeAttempts: 0,
  voiceCache: new Map(),
  ir: null,
  mix: { runId: 0, sources: [], nodes: [], active: false, mode: '', count: 0 },
  guide: { nodes: [], timer: null },
  snowBoost: 0,
  keysDown: new Set()
};

/* ---------- bridge ---------- */
const backend = { frame: null, ready: false, promise: null, welcome: null, pending: new Map(), seq: 0 };
window.addEventListener('message', (event) => {
  if (!backend.frame || event.source !== backend.frame.contentWindow) return;
  if (event.origin !== BRIDGE_ORIGIN) return;
  const msg = event.data || {};
  if (msg.source !== 'snow-engine-bridge') return;
  if (msg.type === 'ready') { const f = backend.welcome; if (f) f(!!msg.ok); return; }
  if (!msg.id) return;
  const p = backend.pending.get(msg.id);
  if (!p) return;
  backend.pending.delete(msg.id);
  window.clearTimeout(p.timer);
  if (msg.ok) p.resolve(msg.data);
  else p.reject(new Error(msg.error || 'bridge error'));
});
function initBridge() {
  if (backend.ready && backend.frame) return Promise.resolve(true);
  if (backend.promise) return backend.promise;
  backend.promise = new Promise((resolve) => {
    const frame = document.createElement('iframe');
    frame.src = BRIDGE_URL;
    frame.title = 'snow-choir-bridge';
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;border:0;opacity:0;pointer-events:none;';
    document.body.appendChild(frame);
    backend.frame = frame;
    let settled = false;
    const timer = window.setTimeout(() => finish(false), 45000);
    function finish(ok) {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      backend.ready = ok;
      if (!ok) {
        backend.promise = null;
        if (backend.frame === frame) backend.frame = null;
        try { frame.remove(); } catch (e) {}
      }
      resolve(ok);
    }
    backend.welcome = finish;
  });
  return backend.promise;
}
function call(type, payload = {}) {
  return new Promise((resolve, reject) => {
    if (!backend.ready || !backend.frame) { reject(new Error('bridge not ready')); return; }
    const id = `sc${++backend.seq}_${Date.now()}`;
    const timer = window.setTimeout(() => {
      backend.pending.delete(id);
      reject(new Error('bridge timeout'));
    }, 30000);
    backend.pending.set(id, { resolve, reject, timer });
    backend.frame.contentWindow.postMessage({ source: 'snow-engine-parent', id, type, payload }, BRIDGE_ORIGIN);
  });
}
async function loadState() {
  try {
    const ok = await initBridge();
    if (!ok) throw new Error('offline');
    let state;
    try {
      state = await call('snow_choir_state');
      state.legacy = false;
      app.legacy = false;
    } catch (first) {
      state = mapLegacyState(await call('choir_voices'));
      app.legacy = true;
    }
    app.bridgeOnline = true;
    applyState(state);
  } catch (err) {
    app.bridgeOnline = false;
    el.peopleCount.textContent = '正在接上雪国';
    if (app.bridgeAttempts < 2) {
      app.bridgeAttempts++;
      window.setTimeout(loadState, 12000);
    }
  }
}
function mapLegacyState(raw) {
  const total = Math.max(0, Number(raw?.total) || 0);
  const list = Array.isArray(raw?.voices) ? raw.voices : [];
  const voices = list.map((v, idx) => {
    const found = /^(main|harmony|bass)\|([0-9]+(?:\.[0-9]+)?)$/.exec(String(v.name || ''));
    return {
      id: v.id, voice_no: Math.max(1, total - idx), part: found ? found[1] : 'main',
      f0: found ? Number(found[2]) : 0, duration_ms: Number(v.duration_ms) || 0,
      data: v.data, created_at: v.created_at, mine: !!v.mine
    };
  });
  const mine = voices.find((v) => v.mine) || null;
  return { total, shown: voices.length, limit: 12, voices, mine, legacy: true };
}

/* ---------- state / UI ---------- */
function fmtNo(n) {
  const num = Number(n);
  if (!Number.isFinite(num) || num <= 0) return '…';
  return String(Math.round(num)).padStart(3, '0');
}
function setStatus(text, tone = '') {
  el.status.textContent = text || '';
  el.status.classList.toggle('is-error', tone === 'error');
  el.status.classList.toggle('is-good', tone === 'good');
}
function setPrompt(text) { el.prompt.textContent = text || ''; }
function setHint(text) { el.hint.textContent = text || ''; }
function editionFull() {
  return !!(app.state && (Number(app.state.total) || 0) >= FIRST_EDITION_TARGET && !app.serverMine);
}
function setPhase(phase) {
  app.phase = phase;
  document.body.dataset.phase = phase;
  const joined = phase === 'joined';
  el.verse.hidden = joined;
  el.result.hidden = !joined;
  el.parts.hidden = !(phase === 'ready' || phase === 'recording' || phase === 'analyzing');
  el.listenNow.hidden = !(phase === 'gate' || phase === 'ready');
  el.replay.hidden = !joined;
  el.singAgain.hidden = !joined;
  if (!joined) {
    el.deleteMine.hidden = true;
    el.soloMine.hidden = true;
    el.shareCard.hidden = true;
  }
  el.mic.tabIndex = joined ? -1 : 0;
  if (phase === 'gate') {
    el.mic.setAttribute('aria-label', '轻触麦克风');
    setPrompt('轻触麦克风');
    if (editionFull()) setHint('第一辑的 101 席已经满了。你可以先听这一辑，等下一辑再唱。');
    else setHint(app.state?.mine ? `你已经留下过第 ${fmtNo(app.state.mine.voice_no)} 个声音。轻触麦克风，听现在的合唱。` : GATE_HINT);
  } else if (phase === 'ready') {
    el.mic.setAttribute('aria-label', '按住麦克风，哼一个音');
  } else if (phase === 'recording') {
    el.mic.setAttribute('aria-label', '正在听你，松手结束');
  } else if (phase === 'analyzing') {
    el.mic.setAttribute('aria-label', '正在把你放进雪国');
  } else if (joined) {
    el.mic.setAttribute('aria-label', '已经留在雪国');
    renderJoinedActions();
    updateResult();
  }
  if (!joined) resetDeleteArm();
}
function applyState(state) {
  const s = state && typeof state === 'object' ? state : {};
  const total = Math.max(0, Number(s.total) || 0);
  const voices = Array.isArray(s.voices) ? s.voices : [];
  const shown = Math.max(0, Number(s.shown) || voices.length);
  const limit = Math.max(1, Number(s.limit) || 12);
  app.state = { total, shown, limit, voices, mine: s.mine || null, legacy: !!s.legacy };
  app.legacy = !!s.legacy;
  app.serverMine = s.mine || null;
  if (app.serverMine) app.ownVoiceNo = app.serverMine.voice_no;
  else if (!app.saving && !app.ownBuffer) app.ownVoiceNo = null;
  el.peopleCount.textContent = total > FIRST_EDITION_TARGET
    ? `${total} 个来唱歌的人`
    : `${total} / ${FIRST_EDITION_TARGET} 个来唱歌的人`;
  document.body.style.setProperty('--voices', String(Math.min(total, 20)));
  renderLights();
  if (app.phase === 'gate') {
    if (editionFull()) setHint('第一辑的 101 席已经满了。你可以先听这一辑，等下一辑再唱。');
    else setHint(app.serverMine ? `你已经留下过第 ${fmtNo(app.serverMine.voice_no)} 个声音。轻触麦克风，听现在的合唱。` : GATE_HINT);
  } else if (app.phase === 'ready' && editionFull()) {
    stopGuide();
    setPrompt('第一辑的 101 席已经满了');
    setHint('你可以先听这一辑，等下一辑再唱。');
  } else if (app.phase === 'ready' && app.serverMine && !app.ownBuffer) {
    setHint('你的声音还在雪国。可以先听，也可以重唱。');
  }
  if (app.phase === 'joined') {
    renderJoinedActions();
    if (!app.saving) updateResult();
  }
}
function renderJoinedActions() {
  const joined = app.phase === 'joined';
  el.replay.hidden = !joined;
  el.soloMine.hidden = !joined;
  el.singAgain.hidden = !joined;
  el.singAgain.disabled = !!app.saving;
  el.shareCard.hidden = !(joined && app.ownVoiceNo && !app.saving);
  el.shareCard.disabled = !!app.shareBusy;
  el.deleteMine.hidden = !(joined && app.serverMine && app.ownVoiceNo && !app.legacy);
}
function updateResult() {
  const no = app.ownVoiceNo || app.serverMine?.voice_no;
  el.voiceNo.textContent = no ? fmtNo(no) : '…';
  const total = app.state?.total || 0;
  if (app.saving) {
    el.resultSub.textContent = '正在把你的声音留在雪国…';
    return;
  }
  if (!no) {
    el.resultSub.textContent = app.ownBuffer
      ? '这段声音已经唱进这一刻的合唱；编号还没有送到雪国。'
      : '你的声音已经唱进这一场；编号还没有送到雪国。';
    return;
  }
  if (total > 1 && app.state && total > app.state.shown) {
    el.resultSub.textContent = `现在叠着最近 ${app.state.shown} 个来唱歌的人，还有 ${SEED_COUNT} 个种子声部。`;
  } else if (total <= 1) {
    el.resultSub.textContent = `现在有 ${SEED_COUNT} 个种子声部（${PUBLIC_SAMPLE_COUNT} 个公开样本），和你的声音。`;
  } else {
    el.resultSub.textContent = `现在有 ${total} 个来唱歌的人，和 ${SEED_COUNT} 个种子声部。`;
  }
}
function makeLight(className, x, y, color, size, alpha, voiceNo = null) {
  const node = document.createElement('span');
  node.className = `voiceLight ${className}`;
  node.style.left = `${x}%`;
  node.style.top = `${y}%`;
  node.style.setProperty('--c', color);
  node.style.setProperty('--s', `${size}px`);
  node.style.setProperty('--o', String(alpha));
  if (voiceNo != null) node.dataset.voice = String(voiceNo);
  return node;
}
function buildSeats() {
  if (app.seatsBuilt || !el.constellation) return;
  app.seatsBuilt = true;
  const rows = [
    { y: 83.8, outer: 49, aisle: 13.75, left: 10, right: 10 },
    { y: 77.8, outer: 44.25, aisle: 13.9, left: 10, right: 9 },
    { y: 72.4, outer: 40, aisle: 13.75, left: 9, right: 8 },
    { y: 67.6, outer: 36.1, aisle: 13.6, left: 8, right: 8 },
    { y: 63.2, outer: 32.75, aisle: 13.6, left: 8, right: 7 },
    { y: 59.2, outer: 30, aisle: 13.6, left: 7, right: 7 }
  ];
  for (const row of rows) {
    const positions = [];
    const leftStart = 50 - row.outer;
    const blockWidth = row.outer - row.aisle;
    for (let i = 0; i < row.left; i++) positions.push(leftStart + ((i + 0.5) * blockWidth) / row.left);
    const rightStart = 100 - (leftStart + blockWidth);
    for (let i = 0; i < row.right; i++) positions.push(rightStart + ((i + 0.5) * blockWidth) / row.right);
    positions.sort((a, b) => Math.abs(a - 50) - Math.abs(b - 50));
    for (const x of positions) {
      const node = document.createElement('span');
      node.className = 'seatLight';
      node.dataset.voice = String(app.seatElements.length + 1);
      node.style.left = `${x}%`;
      node.style.top = `${row.y}%`;
      el.constellation.appendChild(node);
      app.seatElements.push(node);
    }
  }
}
function renderLights() {
  if (!el.constellation) return;
  if (!el.constellation.querySelector('.voiceLight--seed')) {
    for (const s of SEED_LIGHTS) {
      el.constellation.appendChild(makeLight('voiceLight--seed', s.x, s.y, s.color, s.size, 0.58));
    }
  }
  buildSeats();
  el.constellation.querySelectorAll('.voiceLight--visitor').forEach((node) => node.remove());
  const voices = Array.isArray(app.state?.voices) ? app.state.voices : [];
  const byNo = new Map();
  for (const v of voices) {
    const n = Number(v.voice_no);
    if (Number.isFinite(n) && n > 0) byNo.set(n, v);
  }
  if (app.serverMine) byNo.set(Number(app.serverMine.voice_no), app.serverMine);
  const total = Math.max(0, Number(app.state?.total) || 0);
  const lit = Math.min(total, app.seatElements.length);
  const seen = new Set();
  for (let i = 0; i < app.seatElements.length; i++) {
    const seat = app.seatElements[i];
    const n = i + 1;
    seat.classList.remove('is-on', 'is-mine', 'is-new');
    if (n > lit) continue;
    const v = byNo.get(n);
    const cfg = v && v.part ? (PART_CONFIG[v.part] || PART_CONFIG.main) : null;
    seat.style.setProperty('--c', cfg ? cfg.color : '#d9c4a2');
    seat.classList.add('is-on');
    if (v && v.mine) seat.classList.add('is-mine');
    if (app.stateLoaded && !app.lightSeen.has(n)) seat.classList.add('is-new');
    seen.add(n);
  }
  app.lightSeen = seen;
  if (app.state) app.stateLoaded = true;
}
function pulseLights() {
  if (!el.constellation) return;
  el.constellation.classList.remove('is-singing');
  void el.constellation.offsetWidth;
  el.constellation.classList.add('is-singing');
  if (app.lightTimer) window.clearTimeout(app.lightTimer);
  app.lightTimer = window.setTimeout(() => el.constellation.classList.remove('is-singing'), 2900);
}
function stopPulseLights() {
  if (app.lightTimer) { window.clearTimeout(app.lightTimer); app.lightTimer = null; }
  el.constellation?.classList.remove('is-singing');
}
function flash() {
  el.flash.classList.remove('is-on');
  void el.flash.offsetWidth;
  el.flash.classList.add('is-on');
  app.snowBoost = Math.max(app.snowBoost, 2.4);
}
function resetDeleteArm() {
  app.deleteArmed = false;
  if (app.deleteTimer) { window.clearTimeout(app.deleteTimer); app.deleteTimer = null; }
  el.deleteMine.textContent = '收回我的声音';
}
function partLabel(part) {
  return (PART_CONFIG[part] || PART_CONFIG.main).label;
}
function drawGlow(ctx, x, y, r, color, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(0.22, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
}
function makeVoiceCard() {
  const canvas = document.createElement('canvas');
  canvas.width = 1080; canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  const no = Number(app.ownVoiceNo || app.serverMine?.voice_no) || 0;
  const partKey = app.serverMine?.part || app.part;
  const serif = '"Noto Serif SC", "Songti SC", "STSong", "SimSun", serif';
  const mono = '"Cascadia Code", "SF Mono", Consolas, monospace';
  const bg = ctx.createLinearGradient(0, 0, 0, 1350);
  bg.addColorStop(0, '#0b2936'); bg.addColorStop(0.48, '#04131c'); bg.addColorStop(1, '#02080e');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 1080, 1350);
  const topGlow = ctx.createRadialGradient(540, 250, 10, 540, 250, 620);
  topGlow.addColorStop(0, 'rgba(85, 151, 164, .34)');
  topGlow.addColorStop(0.48, 'rgba(37, 82, 99, .14)');
  topGlow.addColorStop(1, 'rgba(2, 8, 14, 0)');
  ctx.fillStyle = topGlow; ctx.fillRect(0, 0, 1080, 1000);
  let seed = 37 + no * 13;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 86; i++) {
    const x = rand() * 1080; const y = rand() * 1350; const r = 0.7 + rand() * 1.8;
    ctx.globalAlpha = 0.12 + rand() * 0.32;
    ctx.fillStyle = '#dff1f5';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const lightXs = [330, 435, 540, 645, 750];
  const lightYs = [118, 92, 112, 88, 120];
  for (let i = 0; i < 5; i++) {
    drawGlow(ctx, lightXs[i], lightYs[i], 48, SEED_LIGHTS[i].color, 0.6);
    ctx.fillStyle = '#fff7e8';
    ctx.beginPath(); ctx.arc(lightXs[i], lightYs[i], 3.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(232, 189, 131, .68)';
  ctx.font = `400 22px ${mono}`;
  ctx.fillText('WINTER BIRTHDAY · 0101', 540, 182);
  ctx.fillStyle = '#f2f8f7';
  ctx.font = `400 86px ${serif}`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '8px';
  ctx.fillText('雪国合唱团', 540, 290);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  ctx.fillStyle = 'rgba(232, 189, 131, .78)';
  ctx.font = `400 28px ${mono}`;
  ctx.fillText('第 一 辑', 540, 350);
  ctx.strokeStyle = 'rgba(157, 205, 216, .2)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(410, 405); ctx.lineTo(670, 405); ctx.stroke();

  const prefix = '第 '; const suffix = ' 个声音';
  ctx.font = `400 52px ${serif}`; const preW = ctx.measureText(prefix).width;
  const postW = ctx.measureText(suffix).width;
  ctx.font = `400 158px ${serif}`; const numW = ctx.measureText(fmtNo(no)).width;
  const totalW = preW + numW + postW;
  let x = (1080 - totalW) / 2;
  ctx.textAlign = 'left';
  ctx.font = `400 52px ${serif}`; ctx.fillStyle = '#f2f8f7';
  ctx.fillText(prefix, x, 635);
  x += preW;
  ctx.font = `400 158px ${serif}`; ctx.fillStyle = '#e8bd83';
  ctx.fillText(fmtNo(no), x, 635);
  x += numW;
  ctx.font = `400 52px ${serif}`; ctx.fillStyle = '#f2f8f7';
  ctx.fillText(suffix, x, 635);

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(174, 210, 219, .76)';
  ctx.font = `400 30px ${mono}`;
  ctx.fillText(partLabel(partKey), 540, 738);
  ctx.fillStyle = 'rgba(232, 189, 131, .66)';
  ctx.font = `400 25px ${mono}`;
  ctx.fillText('2027.01.01', 540, 812);

  const quoteGlow = ctx.createRadialGradient(540, 1025, 20, 540, 1025, 360);
  quoteGlow.addColorStop(0, 'rgba(232, 189, 131, .08)');
  quoteGlow.addColorStop(1, 'rgba(232, 189, 131, 0)');
  ctx.fillStyle = quoteGlow; ctx.fillRect(160, 865, 760, 330);
  ctx.fillStyle = 'rgba(228, 242, 243, .88)';
  ctx.font = `400 33px ${serif}`;
  ctx.fillText('唱一句，和陌生人一起唱给她听。', 540, 1012);
  ctx.fillStyle = 'rgba(160, 197, 207, .56)';
  ctx.font = `400 22px ${serif}`;
  ctx.fillText('这一声留在雪国，成为第一辑的一层。', 540, 1070);

  ctx.strokeStyle = 'rgba(157, 205, 216, .14)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(360, 1198); ctx.lineTo(720, 1198); ctx.stroke();
  ctx.fillStyle = 'rgba(159, 197, 207, .42)';
  ctx.font = `400 19px ${mono}`;
  ctx.fillText('雪国合唱团 · 第一辑', 540, 1252);
  ctx.fillStyle = 'rgba(159, 197, 207, .3)';
  ctx.font = `400 16px ${mono}`;
  ctx.fillText('v-nove.github.io/winter-intro/snow-choir', 540, 1296);
  return canvas;
}
async function shareVoiceCard() {
  const no = Number(app.ownVoiceNo || app.serverMine?.voice_no) || 0;
  if (!no) { setStatus('编号还在路上。等它出现再保存。'); return; }
  if (app.shareBusy) return;
  app.shareBusy = true;
  renderJoinedActions();
  try {
    const canvas = makeVoiceCard();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('card');
    const filename = `雪国合唱团-第一辑-第${fmtNo(no)}个声音.png`;
    let shared = false;
    const coarsePointer = window.matchMedia?.('(pointer: coarse)')?.matches || false;
    if (coarsePointer && typeof File !== 'undefined' && navigator.canShare) {
      const file = new File([blob], filename, { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: '雪国合唱团 · 第一辑', text: `我把第 ${fmtNo(no)} 个声音留在雪国了。` });
          setStatus('声部卡已打开分享。', 'good');
          shared = true;
        } catch (e) {
          if (e && e.name === 'AbortError') { setStatus(''); shared = true; }
        }
      }
    }
    if (!shared) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 8000);
      setStatus('声部卡已经保存。', 'good');
    }
  } catch (e) {
    setStatus('声部卡没有生成。再试一次。', 'error');
  } finally {
    app.shareBusy = false;
    renderJoinedActions();
  }
}

/* ---------- audio context / guide ---------- */
async function ensureAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) throw new Error('NO_AUDIO');
  if (!app.ctx) app.ctx = new AC();
  if (app.ctx.state === 'suspended') await app.ctx.resume();
  return app.ctx;
}
async function decodeSeed() {
  if (app.seedBuffer) return app.seedBuffer;
  if (app.seedArray) {
    const copy = app.seedArray.slice(0);
    app.seedBuffer = await app.ctx.decodeAudioData(copy);
    return app.seedBuffer;
  }
  if (!app.seedPromise) {
    app.seedPromise = fetch(SEED_URL, { cache: 'force-cache' })
      .then((r) => { if (!r.ok) throw new Error('seed'); return r.arrayBuffer(); })
      .then((buf) => { app.seedArray = buf; return buf.slice(0); })
      .then((buf) => app.ctx.decodeAudioData(buf))
      .then((decoded) => { app.seedBuffer = decoded; return decoded; });
  }
  try { return await app.seedPromise; } catch (e) { app.seedPromise = null; throw e; }
}
function stopGuide() {
  if (app.guide.timer) { window.clearTimeout(app.guide.timer); app.guide.timer = null; }
  for (const node of app.guide.nodes) {
    try { if (node.stop) node.stop(); } catch (e) {}
    try { node.disconnect(); } catch (e) {}
  }
  app.guide.nodes = [];
}
function playGuide(part, duration = 1.6, level = 0.1) {
  stopGuide();
  if (!app.ctx) return;
  const cfg = PART_CONFIG[part] || PART_CONFIG.main;
  const ctx = app.ctx;
  const t0 = ctx.currentTime + 0.04;
  const out = ctx.createGain();
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 1800;
  out.gain.setValueAtTime(0.0001, t0);
  out.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), t0 + 0.14);
  out.gain.setValueAtTime(Math.max(0.0002, level), t0 + Math.max(0.2, duration - 0.36));
  out.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  lowpass.connect(out);
  out.connect(ctx.destination);
  const parts = [[1, 'sine', 1], [2, 'triangle', 0.16], [3, 'sine', 0.055]];
  const nodes = [];
  for (const [mult, type, gainValue] of parts) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(cfg.baseHz * mult, t0);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gainValue, t0);
    osc.connect(g);
    g.connect(lowpass);
    osc.start(t0);
    osc.stop(t0 + duration + 0.04);
    nodes.push(osc, g);
  }
  app.guide.nodes = nodes.concat([lowpass, out]);
}
function selectPart(part, { silent = false } = {}) {
  if (!PART_CONFIG[part]) return;
  app.part = part;
  document.body.dataset.part = part;
  el.parts.querySelectorAll('button').forEach((btn) => {
    const on = btn.dataset.part === part;
    btn.classList.toggle('is-on', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  if (silent || app.phase !== 'ready') return;
  setPrompt(`正在听：${PART_CONFIG[part].label}`);
  setHint('听完就按住麦克风，跟着这个高度哼。');
  playGuide(part, 1.7, 0.11);
  app.guide.timer = window.setTimeout(() => {
    if (app.phase === 'ready' && !app.recording) {
      setPrompt('按住麦克风，哼这个音');
      setHint(READY_HINT);
    }
  }, 1750);
}

/* ---------- entering / microphone ---------- */
async function enter() {
  if (app.entering || app.phase !== 'gate') return;
  app.entering = true;
  stopMix();
  stopGuide();
  setPrompt('正在接上雪国…');
  setHint('第一下只是接通耳朵，不会开始录音。');
  try {
    await ensureAudio();
    try { await decodeSeed(); } catch (e) {}
    if (editionFull()) {
      setPhase('gate');
      setPrompt('第一辑的 101 席已经满了');
      setHint('你可以先听这一辑，等下一辑再唱。');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('NO_MIC');
    app.micStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false, channelCount: 1 }
    });
    if (app.state?.mine) {
      app.ownBuffer = null;
      app.ownWav = null;
      app.ownVoiceNo = app.state.mine.voice_no;
      app.hasMix = true;
      setPhase('joined');
      setStatus('你的声音还在雪国。');
      await playMix({});
    } else {
      setPhase('ready');
      setHint(READY_HINT);
      selectPart(app.part);
    }
  } catch (err) {
    const code = String(err?.name || err?.message || '');
    setPhase('gate');
    if (code === 'NO_AUDIO') {
      setPrompt('这个浏览器没有开启声音。');
      setHint('换一个浏览器再进来。');
    } else if (code === 'NO_MIC') {
      setPrompt('这个浏览器没有麦克风接口。');
      setHint('换一个浏览器再进来。');
    } else if (/NotAllowed|Permission|denied/i.test(code)) {
      setPrompt('麦克风还没有打开。');
      setHint('允许麦克风权限后，再轻触一次。');
    } else {
      setPrompt('这次没有接上麦克风。');
      setHint('再轻触一次。');
    }
  } finally {
    app.entering = false;
  }
}
function pickMime() {
  if (!window.MediaRecorder) return '';
  const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/ogg'];
  return types.find((t) => window.MediaRecorder.isTypeSupported?.(t)) || '';
}
function startRecording() {
  if (app.phase !== 'ready' || app.recording) return;
  if (editionFull()) {
    setStatus('第一辑的 101 席已经满了。你可以先听这一辑，等下一辑再唱。', 'good');
    setPrompt('第一辑的 101 席已经满了');
    setHint('你可以先听这一辑，等下一辑再唱。');
    return;
  }
  if (!window.MediaRecorder) {
    setStatus('这个浏览器没有直接录音接口。换一个浏览器再试。', 'error');
    return;
  }
  if (!app.micStream) {
    setStatus('麦克风还没有准备好。回到门口，再轻触一次。', 'error');
    return;
  }
  stopMix();
  stopGuide();
  try {
    const mime = pickMime();
    const rec = mime ? new window.MediaRecorder(app.micStream, { mimeType: mime }) : new window.MediaRecorder(app.micStream);
    app.recorder = rec;
    app.chunks = [];
    app.recordMime = rec.mimeType || mime || 'audio/webm';
    app.recordElapsed = 0;
    rec.ondataavailable = (e) => { if (e.data && e.data.size) app.chunks.push(e.data); };
    rec.onstop = finishRecording;
    rec.onerror = () => { app.recordElapsed = Math.max(app.recordElapsed, 1); try { rec.stop(); } catch (e) {} };
    rec.start(80);
    app.recording = true;
    app.recordStart = performance.now();
    setPhase('recording');
    setPrompt('别松手，哼——');
    setHint('正在听你。松手就算唱完。');
    el.ring.style.setProperty('--p', '0');
    playGuide(app.part, SLOT_SECONDS + 0.05, 0.038);
    app.maxTimer = window.setTimeout(() => stopRecording('max'), MAX_RECORD_MS);
    tickRecording();
  } catch (err) {
    app.recording = false;
    setPhase('ready');
    setPrompt('麦克风没有开起来。');
    setHint('再按住一次。');
  }
}
function tickRecording() {
  if (!app.recording) return;
  const elapsed = performance.now() - app.recordStart;
  const p = Math.max(0, Math.min(1, elapsed / MAX_RECORD_MS));
  el.ring.style.setProperty('--p', p.toFixed(3));
  app.raf = window.requestAnimationFrame(tickRecording);
}
function stopRecording(reason = 'user') {
  if (!app.recording) return;
  app.recording = false;
  app.recordElapsed = Math.max(0, Math.min(MAX_RECORD_MS, performance.now() - app.recordStart));
  if (app.maxTimer) { window.clearTimeout(app.maxTimer); app.maxTimer = null; }
  if (app.raf) { window.cancelAnimationFrame(app.raf); app.raf = 0; }
  stopGuide();
  setPrompt('正在收好你的声音…');
  setHint(reason === 'max' ? '够了。雪国正在听。' : '');
  try {
    if (app.recorder && app.recorder.state !== 'inactive') app.recorder.stop();
  } catch (e) {
    app.recorder = null;
    app.recording = false;
    setPhase('ready');
    setPrompt('再哼一次');
    setHint('这次没有录上。');
  }
}
async function finishRecording() {
  const duration = app.recordElapsed || Math.max(0, performance.now() - app.recordStart);
  const chunks = app.chunks.slice();
  app.chunks = [];
  app.recorder = null;
  if (duration < MIN_RECORD_MS || !chunks.length) {
    recordingFailed('SHORT', '太短了。按住久一点，哼满一秒。');
    return;
  }
  const blob = new Blob(chunks, { type: app.recordMime });
  app.lastBlob = blob;
  app.lastAnalysis = null;
  setPhase('analyzing');
  setPrompt('正在把你放进雪国…');
  setHint('先听一下你的音高，再把你放进和弦里。');
  try {
    const built = await buildVoice(blob);
    await joinBuilt(built);
  } catch (err) {
    const code = err?.code || 'AUDIO';
    const map = {
      SHORT: '太短了。按住久一点，哼满一秒。',
      QUIET: '声音太轻了。靠近麦克风一点，再哼一次。',
      NO_VOICE: '没听清这个音。靠近麦克风，闭着嘴哼长一点。',
      SPREAD: '这个音滑得有点远。尽量哼平一个音，再试一次。',
      AUDIO: '这段录音没有读出来。再哼一次。'
    };
    recordingFailed(code, map[code] || '这次没有接住你的声音。再哼一次。');
  }
}
function recordingFailed(code, message) {
  app.recording = false;
  app.ownBuffer = null;
  app.ownWav = null;
  app.ownSamples = null;
  setPhase('ready');
  el.parts.hidden = false;
  setPrompt('再哼一次');
  setHint(message);
  setStatus(message, 'error');
}

/* ---------- pitch analysis ---------- */
function averageChannels(buffer) {
  const n = buffer.length;
  const channels = buffer.numberOfChannels;
  const out = new Float32Array(n);
  if (channels === 1) { out.set(buffer.getChannelData(0)); return out; }
  for (let c = 0; c < channels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < n; i++) out[i] += data[i] / channels;
  }
  return out;
}
function resampleLinear(src, srcRate, dstRate) {
  if (srcRate === dstRate) return src;
  const ratio = srcRate / dstRate;
  const outLen = Math.max(1, Math.floor((src.length - 1) / ratio) + 1);
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const p = i * ratio;
    const i0 = Math.floor(p);
    const i1 = Math.min(src.length - 1, i0 + 1);
    const f = p - i0;
    out[i] = src[i0] * (1 - f) + src[i1] * f;
  }
  return out;
}
function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const i = Math.max(0, Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p)));
  return sorted[i];
}
function findActiveRegion(samples, sr) {
  const frame = Math.max(64, Math.round(sr * 0.03));
  const hop = Math.max(16, Math.round(sr * 0.01));
  const count = Math.floor((samples.length - frame) / hop) + 1;
  if (count < 4) return null;
  const rms = new Float32Array(count);
  for (let k = 0; k < count; k++) {
    let sum = 0;
    const off = k * hop;
    for (let j = 0; j < frame; j++) { const v = samples[off + j]; sum += v * v; }
    rms[k] = Math.sqrt(sum / frame);
  }
  const sorted = Array.from(rms).sort((a, b) => a - b);
  const p5 = percentile(sorted, 0.05);
  const p95 = percentile(sorted, 0.95);
  const threshold = Math.max(0.0025, p95 * 0.1, Math.min(p5 * 3, p95 * 0.25));
  const runs = [];
  let runStart = -1;
  for (let k = 0; k <= count; k++) {
    const on = k < count && rms[k] > threshold;
    if (on && runStart < 0) runStart = k;
    if (!on && runStart >= 0) {
      const len = k - runStart;
      if (len >= 4) runs.push({ start: runStart, end: k, len });
      runStart = -1;
    }
  }
  if (!runs.length) return null;
  runs.sort((a, b) => b.len - a.len);
  const r = runs[0];
  const start = Math.max(0, (r.start * hop) / sr - 0.025);
  const end = Math.min(samples.length / sr, (r.end * hop + frame) / sr + 0.04);
  if (end - start < 0.52) return null;
  return { start, end, threshold, p95 };
}
function yinEstimate(samples, sr) {
  const frame = 1024;
  const hop = 256;
  const fmin = 70;
  const fmax = 500;
  const tauMin = Math.max(2, Math.floor(sr / fmax));
  const tauMax = Math.min(frame - 2, Math.floor(sr / fmin));
  const count = Math.floor((samples.length - frame) / hop) + 1;
  if (count < 3) return null;
  const rms = new Float32Array(count);
  for (let k = 0; k < count; k++) {
    let sum = 0;
    const off = k * hop;
    for (let j = 0; j < frame; j++) { const v = samples[off + j]; sum += v * v; }
    rms[k] = Math.sqrt(sum / frame);
  }
  const sortedRms = Array.from(rms).sort((a, b) => a - b);
  const rmsThresh = Math.max(0.0025, percentile(sortedRms, 0.95) * 0.16);
  const diff = new Float32Array(tauMax + 1);
  const cmnd = new Float32Array(tauMax + 1);
  const centered = new Float32Array(frame);
  const f0s = [];
  const confs = [];
  for (let k = 0; k < count; k++) {
    if (rms[k] < rmsThresh) continue;
    const off = k * hop;
    let mean = 0;
    for (let j = 0; j < frame; j++) mean += samples[off + j];
    mean /= frame;
    for (let j = 0; j < frame; j++) centered[j] = samples[off + j] - mean;
    diff[0] = 0;
    let running = 0;
    for (let tau = 1; tau <= tauMax; tau++) {
      let sum = 0;
      const limit = frame - tau;
      for (let j = 0; j < limit; j++) { const d = centered[j] - centered[j + tau]; sum += d * d; }
      diff[tau] = sum;
      running += sum;
      cmnd[tau] = (sum * tau) / (running || 1e-12);
    }
    let best = -1;
    let bestVal = 1;
    for (let tau = tauMin; tau < tauMax; tau++) {
      if (cmnd[tau] < 0.2 && cmnd[tau] <= cmnd[tau - 1] && cmnd[tau] < cmnd[tau + 1]) { best = tau; bestVal = cmnd[tau]; break; }
    }
    if (best < 0) {
      for (let tau = tauMin; tau < tauMax; tau++) {
        if (cmnd[tau] < bestVal && cmnd[tau] <= cmnd[tau - 1] && cmnd[tau] < cmnd[tau + 1]) { best = tau; bestVal = cmnd[tau]; }
      }
      if (best < 0 || bestVal > 0.34) continue;
    }
    let tau = best;
    const a = cmnd[best - 1], b = cmnd[best], c = cmnd[best + 1];
    const denom = a - 2 * b + c;
    if (Math.abs(denom) > 1e-12) {
      const shift = Math.max(-1, Math.min(1, 0.5 * (a - c) / denom));
      tau = best + shift;
    }
    const f0 = sr / tau;
    if (f0 > 62 && f0 < 540) { f0s.push(f0); confs.push(bestVal); }
  }
  if (f0s.length < 6) return null;
  const sorted = f0s.slice().sort((a, b) => a - b);
  let median = percentile(sorted, 0.5);
  const kept = [];
  const keptConf = [];
  for (let i = 0; i < f0s.length; i++) {
    if (f0s[i] > median * 0.75 && f0s[i] < median * 1.33) { kept.push(f0s[i]); keptConf.push(confs[i]); }
  }
  if (kept.length < 5) return null;
  kept.sort((a, b) => a - b);
  median = percentile(kept, 0.5);
  const p10 = percentile(kept, 0.1);
  const p90 = percentile(kept, 0.9);
  const cents = 1200 * Math.log2(p90 / p10);
  const meanConf = keptConf.reduce((a, b) => a + b, 0) / keptConf.length;
  if (cents > 420) return { f0: median, frames: kept.length, cents, confidence: meanConf, spread: true };
  return { f0: median, frames: kept.length, cents, confidence: meanConf, spread: false };
}
function analyzeAudioBuffer(buffer) {
  const mono = averageChannels(buffer);
  const x16 = resampleLinear(mono, buffer.sampleRate, 16000);
  const region = findActiveRegion(x16, 16000);
  if (!region) { const e = new Error('no voice'); e.code = 'NO_VOICE'; throw e; }
  if (region.end - region.start < 0.52) { const e = new Error('short'); e.code = 'SHORT'; throw e; }
  const start = Math.max(0, Math.floor(region.start * 16000));
  const end = Math.min(x16.length, Math.ceil(region.end * 16000));
  const slice = x16.slice(start, end);
  const pitch = yinEstimate(slice, 16000);
  if (!pitch) { const e = new Error('no pitch'); e.code = 'NO_VOICE'; throw e; }
  if (pitch.cents > 420) { const e = new Error('spread'); e.code = 'SPREAD'; throw e; }
  return { f0: pitch.f0, start: region.start, end: region.end, pitch };
}
function targetForPart(part, f0) {
  const base = (PART_CONFIG[part] || PART_CONFIG.main).baseHz;
  const candidates = [base / 2, base, base * 2, base * 4].filter((hz) => hz >= 75 && hz <= 900);
  let best = candidates[0];
  let bestDist = Infinity;
  for (const hz of candidates) {
    const dist = Math.abs(Math.log2(f0 / hz));
    if (dist < bestDist) { bestDist = dist; best = hz; }
  }
  return best;
}
function sliceMono(buffer, startSec, endSec) {
  const mono = averageChannels(buffer);
  const sr = buffer.sampleRate;
  const start = Math.max(0, Math.floor(startSec * sr));
  const end = Math.min(mono.length, Math.ceil(endSec * sr));
  return { samples: mono.slice(start, end), sampleRate: sr };
}
function encodeWav(samples, sampleRate) {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const writeStr = (off, text) => { for (let i = 0; i < text.length; i++) view.setUint8(off + i, text.charCodeAt(i)); };
  writeStr(0, 'RIFF'); view.setUint32(4, 36 + samples.length * 2, true); writeStr(8, 'WAVE');
  writeStr(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  writeStr(36, 'data'); view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff), true);
  }
  return bytes;
}
function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}
function base64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}
async function buildVoice(blob) {
  let decoded;
  try { decoded = await app.ctx.decodeAudioData(await blob.arrayBuffer()); }
  catch (e) { const err = new Error('audio decode'); err.code = 'AUDIO'; throw err; }
  const analysis = analyzeAudioBuffer(decoded);
  app.lastAnalysis = { start: analysis.start, end: analysis.end, f0: analysis.f0, frames: analysis.pitch.frames, cents: analysis.pitch.cents };
  const targetHz = targetForPart(app.part, analysis.f0);
  const ratio = targetHz / analysis.f0;
  if (ratio < 0.6 || ratio > 1.65) { const e = new Error('ratio'); e.code = 'SPREAD'; throw e; }
  const raw = sliceMono(decoded, analysis.start, analysis.end);
  const maxRawSeconds = (SLOT_SECONDS - LEAD_SECONDS - 0.17) * ratio;
  if (raw.samples.length / raw.sampleRate > maxRawSeconds) {
    raw.samples = raw.samples.slice(0, Math.floor(maxRawSeconds * raw.sampleRate));
  }
  const srcBuffer = app.ctx.createBuffer(1, raw.samples.length, raw.sampleRate);
  srcBuffer.getChannelData(0).set(raw.samples);
  const outLen = Math.round(SLOT_SECONDS * RESULT_SR);
  const offline = new OfflineAudioContext(1, outLen, RESULT_SR);
  const src = offline.createBufferSource();
  src.buffer = srcBuffer;
  src.playbackRate.value = ratio;
  const high = offline.createBiquadFilter();
  high.type = 'highpass'; high.frequency.value = 72; high.Q.value = 0.7;
  const low = offline.createBiquadFilter();
  low.type = 'lowpass'; low.frequency.value = 5200; low.Q.value = 0.7;
  const gain = offline.createGain();
  const duration = raw.samples.length / raw.sampleRate / ratio;
  const t0 = LEAD_SECONDS;
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(1, t0 + 0.045);
  gain.gain.setValueAtTime(1, t0 + Math.max(0.06, duration - 0.09));
  gain.gain.linearRampToValueAtTime(0.0001, t0 + duration);
  src.connect(high); high.connect(low); low.connect(gain); gain.connect(offline.destination);
  src.start(t0);
  const renderedBuffer = await offline.startRendering();
  const rendered = new Float32Array(renderedBuffer.getChannelData(0));
  let peak = 0;
  for (let i = 0; i < rendered.length; i++) peak = Math.max(peak, Math.abs(rendered[i]));
  if (peak < 0.012) { const e = new Error('quiet'); e.code = 'QUIET'; throw e; }
  const scale = 0.62 / peak;
  for (let i = 0; i < rendered.length; i++) rendered[i] = Math.max(-1, Math.min(1, rendered[i] * scale));
  const wav = encodeWav(rendered, RESULT_SR);
  const playback = app.ctx.createBuffer(1, rendered.length, RESULT_SR);
  playback.getChannelData(0).set(rendered);
  return {
    buffer: playback, wav, base64: bytesToBase64(wav), samples: rendered,
    f0: analysis.f0, targetHz, ratio, analysis
  };
}

/* ---------- joining / saving ---------- */
async function joinBuilt(built) {
  app.lastBuilt = { f0: built.f0, targetHz: built.targetHz, ratio: built.ratio };
  app.ownBuffer = built.buffer;
  app.ownWav = built.wav;
  app.ownSamples = built.samples;
  app.ownVoiceNo = app.serverMine?.voice_no || app.ownVoiceNo || null;
  app.hasMix = true;
  app.saving = true;
  flash();
  setPhase('joined');
  updateResult();
  await playMix({ ownBuffer: app.ownBuffer, excludeNo: app.ownVoiceNo });
  if (app.skipSave) {
    app.saving = false;
    renderJoinedActions();
    updateResult();
    setStatus('试音模式：这一段只在此时响过，没有写进雪国。', 'good');
    return;
  }
  setStatus('正在给你编号…');
  saveVoice(built);
}
async function saveVoice(built) {
  try {
    const ok = await initBridge();
    if (!ok) throw new Error('offline');
    let state;
    try {
      state = await call('snow_choir_save', {
        part: app.part,
        f0: Number(built.targetHz.toFixed(2)),
        duration_ms: Math.round(SLOT_SECONDS * 1000),
        data: built.base64
      });
      state.legacy = false;
      app.legacy = false;
    } catch (first) {
      const label = `${app.part}|${built.targetHz.toFixed(2)}`;
      state = mapLegacyState(await call('choir_voice_save', {
        name: label,
        mime: 'audio/wav',
        duration_ms: Math.round(SLOT_SECONDS * 1000),
        data: built.base64
      }));
      app.legacy = true;
    }
    app.bridgeOnline = true;
    applyState(state);
    app.saving = false;
    renderJoinedActions();
    updateResult();
    if (app.ownVoiceNo) {
      const no = fmtNo(app.ownVoiceNo);
      setStatus(`第 ${no} 个声音，已经留在雪国。`, 'good');
    } else {
      setStatus('声音已经唱进雪国。', 'good');
    }
  } catch (err) {
    app.saving = false;
    app.lastError = String(err?.message || err || 'save error');
    renderJoinedActions();
    updateResult();
    setStatus('这一段已经唱进了现在的合唱；编号还没有送到雪国。网络好后可以再唱一次。', 'error');
  }
}
async function deleteMine() {
  if (!app.serverMine) return;
  if (app.legacy) {
    setStatus('收回入口还在接通。现在可以先离开这一页，你的声音仍会留在雪国。', 'error');
    return;
  }
  if (!app.deleteArmed) {
    app.deleteArmed = true;
    el.deleteMine.textContent = '再点一次收回';
    setStatus('再点一次，就会把你的声音从雪国收回。');
    app.deleteTimer = window.setTimeout(() => {
      resetDeleteArm();
      setStatus('');
    }, 4000);
    return;
  }
  resetDeleteArm();
  stopMix();
  setStatus('正在收回你的声音…');
  try {
    const state = await call('snow_choir_delete');
    app.bridgeOnline = true;
    applyState(state);
    app.ownBuffer = null; app.ownWav = null; app.ownSamples = null;
    app.ownVoiceNo = null; app.hasMix = false; app.saving = false;
    setPhase('ready');
    setPrompt('按住麦克风，哼这个音');
    setHint('你的声音已经收回。想再唱，随时可以。');
    setStatus('已经把你的声音收回雪国。', 'good');
    playGuide(app.part, 1.4, 0.08);
  } catch (err) {
    setStatus('这次没有收回成功。网络好时再点一下。', 'error');
  }
}
async function singAgain() {
  stopMix();
  stopGuide();
  app.ownBuffer = null;
  app.ownWav = null;
  app.ownSamples = null;
  app.hasMix = false;
  app.saving = false;
  resetDeleteArm();
  setPhase('ready');
  setHint(READY_HINT);
  selectPart(app.part);
  if (app.serverMine) setStatus(`第 ${fmtNo(app.serverMine.voice_no)} 个声音还在雪国；唱完会替换它。`);
  else setStatus('');
}

/* ---------- mixing ---------- */
function getImpulse() {
  if (app.ir) return app.ir;
  const ctx = app.ctx;
  const sr = ctx.sampleRate;
  const length = Math.floor(2.1 * sr);
  const ir = ctx.createBuffer(2, length, sr);
  for (let ch = 0; ch < 2; ch++) {
    const data = ir.getChannelData(ch);
    let smooth = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const decay = Math.pow(1 - t, 2.7) * Math.pow(Math.min(1, t * 28), 2);
      const noise = Math.random() * 2 - 1;
      smooth = smooth * 0.55 + noise * 0.45;
      data[i] = smooth * decay * 0.36;
    }
  }
  app.ir = ir;
  return ir;
}
function stopMix() {
  app.mix.runId++;
  for (const src of app.mix.sources) {
    src.onended = null;
    try { src.stop(); } catch (e) {}
  }
  for (const node of app.mix.nodes) { try { node.disconnect(); } catch (e) {} }
  app.mix.sources = [];
  app.mix.nodes = [];
  app.mix.active = false;
  app.mix.mode = '';
  app.mix.count = 0;
  stopPulseLights();
}
async function getVoiceBuffer(v) {
  if (!v || !v.data) return null;
  if (app.voiceCache.has(v.voice_no)) return app.voiceCache.get(v.voice_no);
  try {
    const bytes = base64ToBytes(v.data);
    const buffer = await app.ctx.decodeAudioData(bytes.buffer);
    app.voiceCache.set(v.voice_no, buffer);
    return buffer;
  } catch (e) { return null; }
}
async function playMix({ ownBuffer = null, excludeNo = null, onlyOwn = false } = {}) {
  try { await ensureAudio(); } catch (e) { return; }
  if (!app.ctx) return;
  if (!app.seedBuffer) { try { await decodeSeed(); } catch (e) {} }
  stopMix();
  const runId = app.mix.runId;
  let own = ownBuffer;
  if (!own && onlyOwn && app.serverMine) own = await getVoiceBuffer(app.serverMine);
  const voices = [];
  if (!onlyOwn) {
    const list = Array.isArray(app.state?.voices) ? app.state.voices : [];
    for (const v of list) {
      if (excludeNo != null && Number(v.voice_no) === Number(excludeNo)) continue;
      const buffer = await getVoiceBuffer(v);
      if (buffer) voices.push({ v, buffer });
    }
  }
  if (runId !== app.mix.runId) return;
  const n = voices.length + (own ? 1 : 0);
  const any = (onlyOwn ? false : app.seedBuffer) || own || voices.length;
  if (!any) {
    setStatus('这里还没有声音。你哼一声，就会是第一层。');
    return;
  }
  const ctx = app.ctx;
  const start = ctx.currentTime + 0.2;
  const master = ctx.createGain(); master.gain.value = 0.85;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -20; comp.knee.value = 24; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.28;
  master.connect(comp); comp.connect(ctx.destination);
  const dry = ctx.createGain(); dry.gain.value = 0.9; dry.connect(master);
  const bus = ctx.createGain(); bus.gain.value = 1; bus.connect(dry);
  const conv = ctx.createConvolver(); conv.buffer = getImpulse();
  const wet = ctx.createGain(); wet.gain.value = 0.17; bus.connect(conv); conv.connect(wet); wet.connect(master);
  app.mix.nodes.push(master, comp, dry, bus, conv, wet);
  const sources = [];
  let ended = 0;
  let total = 0;
  const register = (source) => { sources.push(source); total++; };
  const attach = (buffer, gainValue, panValue) => {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const g = ctx.createGain(); g.gain.value = gainValue;
    let tail = src;
    if (typeof ctx.createStereoPanner === 'function') {
      const pan = ctx.createStereoPanner(); pan.pan.value = Math.max(-1, Math.min(1, panValue));
      src.connect(pan); tail = pan; app.mix.nodes.push(pan);
    }
    tail.connect(g); g.connect(bus); app.mix.nodes.push(g);
    src.onended = () => {
      ended++;
      if (ended >= total && app.mix.runId === runId) app.mix.active = false;
    };
    src.start(start);
    register(src);
  };
  if (!onlyOwn && app.seedBuffer) attach(app.seedBuffer, 0.36, 0);
  for (const { v, buffer } of voices) {
    const pan = ((Number(v.voice_no) % 9) / 8) * 0.94 - 0.47;
    attach(buffer, 0.48 / Math.sqrt(Math.max(1, n)), pan);
  }
  if (own) attach(own, 0.74, 0);
  app.mix.sources = sources;
  app.mix.active = true;
  app.mix.mode = onlyOwn ? 'own' : 'all';
  app.mix.count = sources.length;
  app.hasMix = true;
  pulseLights();
  if (onlyOwn) setStatus('只听见你自己的那一声。');
  else if (app.phase === 'gate' || app.phase === 'ready') setStatus('先听听现在的雪国。你哼一声，就会多一层。');
}

/* ---------- events ---------- */
function bindEvents() {
  el.mic.addEventListener('contextmenu', (e) => e.preventDefault());
  el.mic.addEventListener('pointerdown', (e) => {
    if (e.button != null && e.button !== 0) return;
    if (app.phase === 'gate') { enter(); return; }
    if (app.phase === 'ready' && !app.recording) {
      e.preventDefault();
      try { el.mic.setPointerCapture?.(e.pointerId); } catch (err) {}
      startRecording();
    }
  });
  const release = () => { if (app.recording) stopRecording('user'); };
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
  el.mic.addEventListener('keydown', (e) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    if (app.phase === 'gate' && !e.repeat) { e.preventDefault(); enter(); return; }
    if (app.phase === 'ready' && !app.recording) {
      e.preventDefault();
      app.keysDown.add(e.key);
      if (!e.repeat) startRecording();
    }
  });
  const keyUp = (e) => {
    if ((e.key === ' ' || e.key === 'Enter') && app.recording) {
      e.preventDefault();
      app.keysDown.delete(e.key);
      stopRecording('user');
    }
  };
  el.mic.addEventListener('keyup', keyUp);
  el.parts.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (app.phase !== 'ready' || app.recording) return;
      selectPart(btn.dataset.part);
    });
  });
  el.listenNow.addEventListener('click', async () => {
    if (app.phase !== 'gate' && app.phase !== 'ready') return;
    try {
      await ensureAudio();
      stopGuide();
      await playMix({});
    } catch (err) {
      setStatus('声音还没有接上。再试一次。', 'error');
    }
  });
  el.replay.addEventListener('click', async () => {
    if (app.phase !== 'joined') return;
    if (app.ownBuffer) await playMix({ ownBuffer: app.ownBuffer, excludeNo: app.ownVoiceNo });
    else await playMix({});
  });
  el.soloMine.addEventListener('click', async () => {
    if (app.phase !== 'joined') return;
    let buffer = app.ownBuffer;
    if (!buffer && app.serverMine) buffer = await getVoiceBuffer(app.serverMine);
    if (!buffer) { setStatus('还没有可单独听的声音。', 'error'); return; }
    await playMix({ ownBuffer: buffer, onlyOwn: true });
  });
  el.singAgain.addEventListener('click', () => { if (!app.saving) singAgain(); });
  el.shareCard.addEventListener('click', () => { if (!app.saving) shareVoiceCard(); });
  el.deleteMine.addEventListener('click', deleteMine);
  window.addEventListener('pagehide', () => {
    stopMix();
    stopGuide();
    if (app.micStream) { try { app.micStream.getTracks().forEach((t) => t.stop()); } catch (e) {} }
  });
}

/* ---------- snow ---------- */
const snow = { ctx: null, flakes: [], w: 0, h: 0, dpr: 1, reduced: false, last: 0 };
function initSnow() {
  snow.ctx = el.snow.getContext('2d');
  snow.reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches || false;
  resizeSnow();
  if (snow.reduced) { drawSnowOnce(); return; }
  snow.last = performance.now();
  requestAnimationFrame(snowFrame);
}
function resizeSnow() {
  if (!snow.ctx) return;
  snow.dpr = Math.min(2, window.devicePixelRatio || 1);
  snow.w = window.innerWidth;
  snow.h = window.innerHeight;
  el.snow.width = Math.round(snow.w * snow.dpr);
  el.snow.height = Math.round(snow.h * snow.dpr);
  snow.ctx.setTransform(snow.dpr, 0, 0, snow.dpr, 0, 0);
  const count = snow.w < 760 ? 46 : 78;
  snow.flakes = Array.from({ length: count }, () => makeFlake(true));
  snow.ctx.clearRect(0, 0, snow.w, snow.h);
  if (snow.reduced) drawSnowOnce();
}
function makeFlake(initial = false) {
  return {
    x: Math.random() * snow.w,
    y: initial ? Math.random() * snow.h : -10,
    r: 0.5 + Math.random() * 1.9,
    vy: 13 + Math.random() * 28,
    vx: -8 + Math.random() * 17,
    a: 0.18 + Math.random() * 0.5,
    p: Math.random() * Math.PI * 2,
    sway: 4 + Math.random() * 13
  };
}
function drawSnowOnce() {
  const ctx = snow.ctx;
  if (!ctx) return;
  ctx.clearRect(0, 0, snow.w, snow.h);
  for (const f of snow.flakes) {
    ctx.globalAlpha = f.a;
    ctx.fillStyle = '#dff1f5';
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function snowFrame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - snow.last) / 1000));
  snow.last = now;
  if (app.snowBoost > 0) app.snowBoost = Math.max(0, app.snowBoost - dt * 0.8);
  const boost = 1 + app.snowBoost * 0.22;
  const ctx = snow.ctx;
  // draw with speed boost by scaling dt; flake drift stays soft
  if (ctx) {
    ctx.clearRect(0, 0, snow.w, snow.h);
    const t = now / 1000;
    for (const f of snow.flakes) {
      f.y += f.vy * dt * boost;
      f.x += (f.vx + Math.sin(t * 0.7 + f.p) * f.sway) * dt * boost;
      if (f.y > snow.h + 12) { f.y = -12; f.x = Math.random() * snow.w; }
      if (f.x < -14) f.x = snow.w + 10;
      if (f.x > snow.w + 14) f.x = -10;
      ctx.globalAlpha = f.a * (0.76 + 0.24 * Math.sin(t * 0.9 + f.p));
      ctx.fillStyle = '#dff1f5';
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  requestAnimationFrame(snowFrame);
}

/* ---------- boot ---------- */
function boot() {
  bindEvents();
  initSnow();
  window.addEventListener('resize', resizeSnow);
  el.parts.querySelector('[data-part="main"]')?.classList.add('is-on');
  setPhase('gate');
  renderLights();
  fetch(SEED_URL, { cache: 'force-cache' }).then((r) => r.ok ? r.arrayBuffer() : null).then((buf) => { if (buf) app.seedArray = buf; }).catch(() => {});
  loadState();
  window.__SNOW_CHOIR__ = {
    state: () => ({
      phase: app.phase, part: app.part, bridgeOnline: app.bridgeOnline, total: app.state?.total ?? null,
      shown: app.state?.shown ?? null, hasMine: !!(app.serverMine || app.ownVoiceNo), voiceNo: app.ownVoiceNo,
      ownWavSize: app.ownWav?.length || 0, seedReady: !!app.seedBuffer, mixActive: app.mix.active,
      mixMode: app.mix.mode, mixCount: app.mix.count,
      saving: app.saving, legacy: app.legacy, lastBuilt: app.lastBuilt, lastAnalysis: app.lastAnalysis, lastError: app.lastError
    }),
    setPart: (part) => { if (app.phase === 'ready') selectPart(part); },
    play: (opts = {}) => playMix(opts),
    stop: stopMix,
    debug: {
      analyzeBuffer: analyzeAudioBuffer,
      buildVoice,
      targetForPart,
      pause: () => { app.saving = false; },
      skipSave: (v) => { app.skipSave = v !== false; },
      lastBlob: () => app.lastBlob,
      lastAnalysis: () => app.lastAnalysis,
      makeVoiceCard,
      forceState: applyState
    }
  };
}
boot();
