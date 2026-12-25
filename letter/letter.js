import { createSnowEngineScene } from '../engine/engine-scene.js?v=16';

const $ = (s, el = document) => el.querySelector(s);
const BRIDGE_URL = 'https://mid-monkey-d0ghm6an98f9767bf-1564774246.tcloudbaseapp.com/winter-intro/engine-bridge.html';
const MAX_LINES = 8;
const backend = { frame: null, ready: false, promise: null, welcome: null, pending: new Map(), seq: 0 };
const state = { data: null, loading: false, busy: false, lastSealedId: null, reading: false, readingToken: 0, soundOn: false };
const audio = { ctx: null, master: null };

/* ---------------- shared letter backend (via the existing CloudBase bridge) ---------------- */
window.addEventListener('message', (event) => {
  if (!backend.frame || event.source !== backend.frame.contentWindow) return;
  if (event.origin !== new URL(BRIDGE_URL).origin) return;
  const msg = event.data || {};
  if (msg.source !== 'snow-engine-bridge') return;
  if (msg.type === 'ready') { const f = backend.welcome; if (f) f(!!msg.ok); return; }
  if (!msg.id) return;
  const p = backend.pending.get(msg.id);
  if (!p) return;
  backend.pending.delete(msg.id);
  window.clearTimeout(p.timer);
  if (msg.ok) p.resolve(msg.data); else p.reject(new Error(msg.error || 'bridge error'));
});
function initBridge() {
  if (backend.ready && backend.frame) return Promise.resolve(true);
  if (backend.promise) return backend.promise;
  backend.promise = new Promise((resolve) => {
    const frame = document.createElement('iframe');
    frame.src = BRIDGE_URL;
    frame.title = 'snow-letter-bridge';
    frame.setAttribute('aria-hidden', 'true'); frame.tabIndex = -1;
    frame.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;border:0;opacity:0;pointer-events:none;';
    document.body.appendChild(frame);
    backend.frame = frame;
    let settled = false;
    const timer = window.setTimeout(() => finish(false), 15000);
    function finish(ok) {
      if (settled) return;
      settled = true; window.clearTimeout(timer);
      backend.ready = ok;
      if (!ok) {
        backend.promise = null;
        try { frame.remove(); } catch (e) {}
        if (backend.frame === frame) backend.frame = null;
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
    const id = `l${++backend.seq}_${Date.now()}`;
    const timer = window.setTimeout(() => { backend.pending.delete(id); reject(new Error('bridge timeout')); }, 16000);
    backend.pending.set(id, { resolve, reject, timer });
    backend.frame.contentWindow.postMessage({ source: 'snow-engine-parent', id, type, payload }, new URL(BRIDGE_URL).origin);
  });
}

/* ---------------- sound: only a chord, never a spoken voice ---------------- */
function ensureAudio() {
  if (audio.ctx) { if (audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {}); return audio.ctx; }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    audio.ctx = new Ctx();
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = 0.7; audio.master.connect(audio.ctx.destination);
  } catch (e) { audio.ctx = null; }
  return audio.ctx;
}
function chime(freq, delay, dur, type, gain) {
  if (!audio.ctx || !audio.master || !state.soundOn) return;
  const ctx = audio.ctx, t = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.04);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g); g.connect(audio.master); osc.start(t); osc.stop(t + dur + 0.08);
}
function playReadingChord(letter) {
  if (!state.soundOn || !audio.ctx) return;
  const notes = [196, 261.63, 329.63, 392, 523.25, 659.25, 783.99];
  const n = Math.min(notes.length, Math.max(2, (letter.lines || []).length + 1));
  for (let i = 0; i < n; i++) chime(notes[i], i * 0.13, 3.4 - i * 0.16, i % 2 ? 'sine' : 'triangle', 0.028);
}

/* ---------------- snow-particle letter stage ---------------- */
class SnowLetterStage {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.burst = [];
    this.ambient = [];
    this.mode = 'idle';
    this.readStart = 0;
    this.readLetter = null;
    this.burstDone = false;
    this.currentLetter = null;
    this.displayKey = '';
    this.builtAt = 0;
    this.last = 0;
    this.core = { x: 0, y: 0 };
    this.W = 0; this.H = 0; this.dpr = 1;
    this.onReadingEnd = null;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    for (let i = 0; i < 80; i++) this.ambient.push({ x: Math.random(), y: Math.random(), vy: 0.012 + Math.random() * 0.025, ph: Math.random() * 6.28, s: 0.7 + Math.random() * 1.3, a: 0.10 + Math.random() * 0.2 });
    this.frame = this.frame.bind(this);
    requestAnimationFrame(this.frame);
  }
  resize() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = window.innerWidth; this.H = window.innerHeight;
    this.canvas.width = Math.max(1, Math.floor(this.W * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(this.H * this.dpr));
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.core = { x: this.W * 0.5, y: this.H * 0.445 };
    if (this.currentLetter) this.build(this.currentLetter, true);
  }
  setLetter(letter) {
    this.currentLetter = letter;
    this.mode = 'idle'; this.burstDone = false; this.readStart = 0;
    this.build(letter, false);
  }
  startReading(letter) {
    if (!letter || !Array.isArray(letter.lines)) return;
    this.currentLetter = letter; this.readLetter = letter;
    this.build(letter, true);
    this.mode = 'reading'; this.readStart = performance.now(); this.burstDone = false; this.burst = [];
  }
  /* sample glyph pixels into snow targets */
  build(letter, force) {
    const lines = letter && Array.isArray(letter.lines) ? letter.lines : [];
    const source = lines.length ? lines.map(l => String(l.text || '')).filter(Boolean) : ['雪信还空着。', '写下一句，让它开始下雪。'];
    const key = (letter && letter.letter_id ? letter.letter_id : 'empty') + '|' + source.join('\n');
    if (!force && key === this.displayKey) return;
    this.displayKey = key;
    const targets = this.sampleTargets(source);
    const previous = this.particles.slice();
    const next = [];
    const now = performance.now();
    for (let i = 0; i < targets.length; i++) {
      const old = previous[i];
      const a = Math.random() * Math.PI * 2;
      const r = 30 + Math.random() * Math.min(this.W, this.H) * 0.24;
      const p = old || { x: this.core.x + Math.cos(a) * r, y: this.core.y + Math.sin(a) * r };
      p.tx = targets[i].x; p.ty = targets[i].y;
      p.bornAt = now; p.delay = old ? 0 : Math.random() * 0.6 + (i / Math.max(1, targets.length)) * 0.35;
      p.size = 1.1 + Math.random() * 1.15;
      p.alpha = 0.62 + Math.random() * 0.36;
      p.ph = Math.random() * 6.28;
      p.tint = Math.random() < 0.22 ? 'cyan' : 'ice';
      p.rad = Math.hypot(p.x - this.core.x, p.y - this.core.y);
      p.ang = Math.atan2(p.y - this.core.y, p.x - this.core.x);
      next.push(p);
    }
    this.particles = next;
    this.builtAt = now;
  }
  sampleTargets(source) {
    const W = this.W, H = this.H;
    const maxW = Math.max(260, Math.min(W * 0.66, 900));
    const maxH = Math.max(180, Math.min(H * 0.52, 560));
    const fonts = [70, 62, 56, 50, 44, 39, 34, 30, 26, 22, 19, 16, 14];
    const oc = document.createElement('canvas'); const og = oc.getContext('2d');
    const wrap = (text) => {
      const rows = [];
      let row = '';
      for (const ch of Array.from(String(text || ''))) {
        const test = row + ch;
        if (row && og.measureText(test).width > maxW) { rows.push(row); row = ch; }
        else row = test;
      }
      if (row) rows.push(row);
      return rows.length ? rows : [''];
    };
    let pick = null;
    for (const size of fonts) {
      const font = `600 ${size}px "Noto Serif SC", "Songti SC", "STSong", "SimSun", serif`;
      og.font = font;
      const rows = [];
      for (const line of source) {
        for (const row of wrap(line)) rows.push(row);
      }
      const lineH = size * 1.58;
      if (rows.length * lineH <= maxH) { pick = { size, rows, lineH, font, totalH: rows.length * lineH }; break; }
    }
    if (!pick) {
      const size = 14;
      const font = `600 ${size}px "Noto Serif SC", "Songti SC", "STSong", "SimSun", serif`;
      og.font = font;
      const rows = [];
      for (const line of source) for (const row of wrap(line)) rows.push(row);
      pick = { size, rows, lineH: size * 1.58, font, totalH: Math.min(maxH, rows.length * size * 1.58) };
      // if a pathological letter is still too tall, keep its upper rows; ordinary letters always fit
      const keep = Math.max(1, Math.floor(maxH / pick.lineH));
      if (pick.rows.length > keep) pick.rows = pick.rows.slice(0, keep);
      pick.totalH = pick.rows.length * pick.lineH;
    }
    const w = Math.ceil(maxW), h = Math.ceil(pick.totalH);
    oc.width = w; oc.height = h;
    og.clearRect(0, 0, w, h);
    og.fillStyle = '#ffffff'; og.textAlign = 'center'; og.textBaseline = 'middle'; og.font = pick.font;
    pick.rows.forEach((row, i) => og.fillText(row, w / 2, i * pick.lineH + pick.lineH / 2));
    const data = og.getImageData(0, 0, w, h).data;
    const pts = [];
    const step = 2;
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        if (data[(y * w + x) * 4 + 3] > 136) pts.push({ x, y });
      }
    }
    const MAX_POINTS = 5400;
    if (pts.length > MAX_POINTS) {
      const stride = pts.length / MAX_POINTS;
      const picked = [];
      for (let i = 0; i < MAX_POINTS; i++) picked.push(pts[Math.floor(i * stride)]);
      pts.length = 0; pts.push(...picked);
    }
    const originX = (W - w) / 2;
    const originY = H * 0.44 - h / 2;
    return pts.map(p => ({ x: originX + p.x, y: originY + p.y }));
  }
  spawnBurst() {
    const prints = Math.min(8, Number(this.readLetter && this.readLetter.prints_total) || 0);
    const n = 980 + prints * 70;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 80 + Math.random() * 420;
      this.burst.push({ x: this.core.x, y: this.core.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed * 0.7 + 20, age: 0, life: 1.8 + Math.random() * 2.2, size: 0.8 + Math.random() * 1.8, tint: Math.random() < 0.25 ? 'cyan' : 'ice', ph: Math.random() * 6.28 });
    }
  }
  frame(now) {
    requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, Math.max(0.001, (now - (this.last || now)) / 1000));
    this.last = now;
    const elapsed = this.mode === 'reading' ? (now - this.readStart) / 1000 : 0;
    if (this.mode === 'reading') {
      if (elapsed > 2.35 && !this.burstDone) { this.spawnBurst(); this.burstDone = true; }
      if (elapsed > 6.4) {
        this.mode = 'idle'; this.burstDone = false; this.burst = []; this.readStart = 0;
        if (typeof this.onReadingEnd === 'function') this.onReadingEnd();
      }
    }
    this.update(dt, elapsed, now);
    this.draw(now, elapsed);
  }
  update(dt, elapsed, now) {
    for (const p of this.particles) {
      let tx = p.tx, ty = p.ty, k = 2.2;
      if (this.mode === 'reading') {
        const prog = Math.min(1, elapsed / 2.35);
        const ease = prog * prog * (3 - 2 * prog);
        const ang = p.ang + prog * 2.7;
        const rad = p.rad * (1 - ease);
        tx = this.core.x + Math.cos(ang) * rad; ty = this.core.y + Math.sin(ang) * rad * 0.72;
        k = 4.6;
      }
      if (this.mode !== 'reading' && now < p.bornAt + p.delay * 1000) continue;
      p.x += (tx - p.x) * Math.min(1, dt * k);
      p.y += (ty - p.y) * Math.min(1, dt * k);
    }
    for (let i = this.burst.length - 1; i >= 0; i--) {
      const b = this.burst[i]; b.age += dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= (1 - dt * 0.45); b.vy = b.vy * (1 - dt * 0.45) + 34 * dt;
      if (b.age >= b.life) this.burst.splice(i, 1);
    }
    for (const a of this.ambient) { a.y += a.vy * dt; if (a.y > 1.05) { a.y = -0.05; a.x = Math.random(); } }
  }
  draw(now, elapsed) {
    const ctx = this.ctx, W = this.W, H = this.H;
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    if (this.mode === 'reading' && elapsed < 5.6) {
      const pulse = Math.min(1, elapsed / 2.2);
      const fade = elapsed < 2.35 ? 1 : Math.max(0, 1 - (elapsed - 2.35) / 2.6);
      const R = Math.max(90, W * (0.12 + pulse * 0.16));
      const g = ctx.createRadialGradient(this.core.x, this.core.y, 0, this.core.x, this.core.y, R);
      const a1 = 0.20 * pulse * fade + (elapsed < 2.35 ? 0.03 : 0.42 * fade);
      g.addColorStop(0, `rgba(255,244,222,${Math.min(0.62, a1)})`);
      g.addColorStop(0.34, `rgba(178,231,249,${Math.min(0.3, a1 * 0.52)})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(this.core.x - R, this.core.y - R, R * 2, R * 2);
    }
    // letter particles
    const fadeOut = this.mode === 'reading' && elapsed > 3.0 ? Math.max(0, 1 - (elapsed - 3.0) / 1.4) : 1;
    if (fadeOut > 0.01) {
      for (const p of this.particles) {
        if (this.mode !== 'reading' && now < p.bornAt + p.delay * 1000) continue;
        const tw = 0.76 + 0.24 * Math.sin(now * 0.0014 + p.ph);
        const a = p.alpha * tw * fadeOut;
        if (a <= 0.02) continue;
        const sx = p.x + Math.sin(now * 0.0009 + p.ph) * (this.mode === 'reading' ? 0 : 1.2);
        ctx.globalAlpha = a;
        ctx.fillStyle = p.tint === 'cyan' ? '#b8e9f6' : '#eef4f3';
        ctx.fillRect(sx, p.y, p.size, p.size);
      }
    }
    // reading burst
    for (const b of this.burst) {
      const a = Math.max(0, 1 - b.age / b.life);
      if (a <= 0.01) continue;
      const tw = 0.8 + 0.2 * Math.sin(now * 0.002 + b.ph);
      ctx.globalAlpha = a * 0.8 * tw;
      ctx.fillStyle = b.tint === 'cyan' ? '#b8e9f6' : '#fff2dd';
      ctx.fillRect(b.x, b.y, b.size, b.size);
    }
    // barely-there ambient flakes
    for (const a of this.ambient) {
      ctx.globalAlpha = a.a * (0.7 + 0.3 * Math.sin(now * 0.0007 + a.ph));
      ctx.fillStyle = '#c6e5ef';
      ctx.fillRect(a.x * W + Math.sin(now * 0.0004 + a.ph) * 6, a.y * H, a.s, a.s);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}

/* ---------------- page state / UI ---------------- */
const stage = new SnowLetterStage($('#fxCanvas'));
window.__snowLetterStage = stage;
let bgScene = null;
try {
  bgScene = createSnowEngineScene({ canvas: $('#bgCanvas'), onLampClick() {} });
  if (bgScene && typeof bgScene.setLamps === 'function') bgScene.setLamps([], null);
} catch (e) { console.warn('snow letter background', e); }

let toastTimer = 0;
function showToast(text, ms = 2400) {
  const el = $('#toast'); if (!el) return;
  el.textContent = text; el.classList.add('is-on');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove('is-on'), ms);
}
function letterTime(ms) {
  try { return new Date(Number(ms) || Date.now()).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Shanghai' }); }
  catch (e) { return ''; }
}
function countdownText() {
  const utc8 = Date.now() + 8 * 3600 * 1000, day = 24 * 3600 * 1000;
  const next = Math.ceil(utc8 / day) * day, ms = Math.max(0, next - utc8);
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000);
  return `今晚 00:00 封笺 · 还有 ${h} 小时 ${m} 分`;
}
function updateUI() {
  const active = state.data && state.data.active;
  const lines = active && Array.isArray(active.lines) ? active.lines : [];
  const myLine = lines.find(l => l.mine);
  const input = $('#lineInput'), submit = $('#lineSubmit'), seal = $('#sealBtn');
  const title = $('#letterTitle'), count = $('#letterCount'), cd = $('#letterCountdown'), quota = $('#quota');
  if (title) title.textContent = active ? (active.title || '雪信') : '雪信';
  if (count) count.textContent = active ? `${lines.length} / ${active.max_lines || MAX_LINES} 句` : '0 / 8 句';
  if (cd) cd.textContent = countdownText();
  if (input) {
    input.disabled = !active || state.reading || state.busy || !!myLine;
    input.placeholder = state.reading ? '雪正在读这一封…' : (myLine ? '你已经把这一句留在这一封里。' : '给后来的人，接一句…');
  }
  if (submit) submit.disabled = !active || state.reading || state.busy || !!myLine;
  if (quota) quota.textContent = state.reading ? '雪正在读这一封…' : (myLine ? '这一封，你的句子已写上' : `每封每位来宾一句 · 最多 80 字`);
  if (seal) {
    seal.disabled = !active || state.reading || state.busy || !lines.length;
    seal.textContent = lines.length ? `读这一封 · ${lines.length} 句` : '读这一封';
  }
}
function updateSoundButton() {
  const b = $('#soundToggle'); if (!b) return;
  b.classList.toggle('is-on', state.soundOn);
  b.setAttribute('aria-pressed', String(state.soundOn));
}
function beginReading(seal) {
  if (!seal || !Array.isArray(seal.lines)) return;
  state.reading = true;
  const token = ++state.readingToken;
  const label = $('#readingLabel'); if (label) label.hidden = false;
  stage.onReadingEnd = () => {
    if (token !== state.readingToken) return;
    state.reading = false;
    if (label) label.hidden = true;
    if (state.data && state.data.active) stage.setLetter(state.data.active);
    updateUI();
  };
  stage.startReading(seal);
  try {
    if (bgScene) {
      bgScene.playDirection('snow');
      window.setTimeout(() => { try { bgScene.playDirection('brighten'); } catch (e) {} }, 220);
    }
  } catch (e) {}
  playReadingChord(seal);
  updateUI();
}
function applyState(res) {
  if (!res || !res.active) return;
  const first = state.lastSealedId === null;
  const seal = res.last_seal || null;
  state.data = res;
  if (first) {
    state.lastSealedId = seal ? Number(seal.letter_id) : 0;
    if (seal && Date.now() - Number(seal.sealed_at) < 30000) beginReading(seal);
    else if (!state.reading) stage.setLetter(res.active);
  } else if (seal && Number(seal.letter_id) !== Number(state.lastSealedId)) {
    state.lastSealedId = Number(seal.letter_id);
    beginReading(seal);
  } else if (!state.reading) {
    stage.setLetter(res.active);
  }
  updateUI();
}
async function loadState() {
  if (state.loading) return;
  state.loading = true;
  try {
    const res = await call('letter_get', {});
    applyState(res);
  } catch (e) {
    if (!state.data) {
      stage.setLetter({ lines: [] });
      showToast('雪信暂时没有接通，等一会儿再试。', 3000);
    }
  } finally { state.loading = false; }
}
async function submitLine() {
  if (state.busy || state.reading) return;
  const input = $('#lineInput');
  const text = String(input && input.value || '').trim();
  if (!text) { showToast('先写一句，再放进雪信。'); return; }
  state.busy = true; updateUI();
  try {
    const res = await call('letter_add', { text });
    if (res && res.added) { if (input) input.value = ''; showToast('写进雪信了。'); }
    else if (res && res.already) showToast('这一封里，你已经写过一句了。');
    else if (res && res.reason === 'empty') showToast('雪信没有接住空句子。');
    if (res && res.state) state.data = res.state;
    await loadState();
  } catch (e) { showToast('雪信没有接住这句，再试一次。'); }
  finally { state.busy = false; updateUI(); }
}
async function sealLetter() {
  if (state.busy || state.reading) return;
  const lines = state.data && state.data.active && state.data.active.lines || [];
  if (!lines.length) { showToast('先写一句，再合上这一封。'); return; }
  state.busy = true; updateUI();
  try {
    const res = await call('letter_seal', {});
    if (res && res.sealed) showToast('这一封合上了，雪会替我们读。');
    else if (res && res.result && res.result.reason === 'empty') showToast('这一封还没有句子。');
    if (res && res.state) state.data = res.state;
    await loadState();
  } catch (e) { showToast('这一封没能合上，再试一次。'); }
  finally { state.busy = false; updateUI(); }
}

/* ---------------- events / boot ---------------- */
function bindUI() {
  const input = $('#lineInput');
  $('#lineSubmit')?.addEventListener('click', submitLine);
  $('#sealBtn')?.addEventListener('click', sealLetter);
  input?.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitLine(); } });
  $('#soundToggle')?.addEventListener('click', () => {
    ensureAudio();
    state.soundOn = !state.soundOn;
    if (state.soundOn) showToast('读信时只响和弦，不朗读。');
    updateSoundButton();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loadState(); });
}
async function boot() {
  bindUI(); updateSoundButton(); updateUI();
  const ok = await initBridge().catch(() => false);
  if (!ok) {
    stage.setLetter({ lines: [] });
    showToast('雪信暂时没有接通，等一会儿再试。', 3200);
    return;
  }
  await loadState();
  window.setInterval(() => { if (!document.hidden) loadState(); }, 2600);
  window.setInterval(() => { updateUI(); }, 30000);
}
boot();
