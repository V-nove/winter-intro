import { createSnowEngineScene } from '../engine/engine-scene.js?v=16';

const $ = (s, el = document) => el.querySelector(s);
const BRIDGE_URL = 'https://mid-monkey-d0ghm6an98f9767bf-1564774246.tcloudbaseapp.com/winter-intro/engine-bridge.html?v=3';
const MAX_LINES = 8;
const READ_SEAL = Number(new URLSearchParams(window.location.search).get('seal') || 0);
const backend = { frame: null, ready: false, promise: null, welcome: null, pending: new Map(), seq: 0 };
const state = { data: null, archive: [], archiveKey: -1, archiveLoading: false, traces: [], loading: false, busy: false, lastSealedId: null, reading: false, readingToken: 0, soundOn: false, ttsLetter: null, ttsBusy: false, ttsAudio: null, ttsUrl: '', ttsKey: '', sharedMode: false };
const FISH_VOICES = {
  warm: { id: 'faccba1a8ac54016bcfc02761285e67f', label: '温柔动听' },
  soft: { id: '26c259f0f07247c98899ae4cfa1774be', label: '温柔女声' },
  story: { id: '23632847285a487d8e0c6ae5bc593c71', label: '温柔叙事' },
  heal: { id: '18afff701c7c4e51b502bb6375a4914e', label: '治愈少女' },
  company: { id: '5084f064482f40bcbc63193188c750dc', label: '陪伴少女' },
  sweet: { id: 'e752df7d20cd4576af9a207520349a33', label: '甜美女主播' },
  jasmine: { id: '6ce7ea8ada884bf3889fa7c7fb206691', label: '茉莉' },
  elegant: { id: '43bd0a767f694491bbf15f6361c9fae5', label: '雅致御姐' },
  male: { id: 'a7c968dd2be045b9af21fbaa5ddabe60', label: '温柔男声' },
};
function currentVoiceKey() { const el = $('#voiceSelect'); return el && FISH_VOICES[el.value] ? el.value : 'warm'; }
function bytesToBase64(bytes) { let binary = ''; const chunk = 0x8000; for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk)); return btoa(binary); }
function clearVoiceCache() {
  if (state.ttsAudio) { try { state.ttsAudio.pause(); } catch (e) {} state.ttsAudio = null; }
  if (state.ttsUrl) { try { URL.revokeObjectURL(state.ttsUrl); } catch (e) {} state.ttsUrl = ''; }
  state.ttsKey = ''; state.ttsLetterKey = '';
  const b = $('#listenBtn'); if (b) { b.classList.remove('is-voicing'); b.removeAttribute('aria-busy'); if (!b.hidden) b.textContent = '听这封信'; }
}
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
const READ_HOLD = 1.0;
const READ_GATHER = 3.4;
const READ_BURST = READ_HOLD + READ_GATHER;
const READ_FADE_START = READ_BURST + 0.35;
const READ_FADE = 2.0;
const READ_END = READ_BURST + 4.5;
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
    this.bridgeCount = 0;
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
      p.bornAt = now; p.delay = old ? 0 : Math.random() * 1.1 + (i / Math.max(1, targets.length)) * 0.55;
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
    const MAX_POINTS = W < 760 ? 3000 : 5400;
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
    const narrow = this.W < 760;
    const n = (narrow ? 600 : 980) + prints * (narrow ? 42 : 70);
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
      if (elapsed > READ_BURST && !this.burstDone) { this.spawnBurst(); this.burstDone = true; }
      if (elapsed > READ_END) {
        this.mode = 'idle'; this.burstDone = false; this.burst = []; this.readStart = 0;
        if (typeof this.onReadingEnd === 'function') this.onReadingEnd();
      }
    }
    this.update(dt, elapsed, now);
    this.draw(now, elapsed);
  }
  update(dt, elapsed, now) {
    for (const p of this.particles) {
      let tx = p.tx, ty = p.ty, k = 1.6;
      if (this.mode === 'reading') {
        const prog = Math.min(1, Math.max(0, (elapsed - READ_HOLD) / READ_GATHER));
        const ease = prog * prog * (3 - 2 * prog);
        const ang = p.ang + prog * 2.7;
        const rad = p.rad * (1 - ease);
        tx = this.core.x + Math.cos(ang) * rad; ty = this.core.y + Math.sin(ang) * rad;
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
    if (this.mode === 'reading' && elapsed < READ_BURST + 2.4) {
      const pulse = Math.min(1, elapsed / (READ_HOLD + 1.8));
      const fade = elapsed < READ_BURST ? 1 : Math.max(0, 1 - (elapsed - READ_BURST) / 2.4);
      const R = Math.max(90, W * (0.12 + pulse * 0.16));
      const g = ctx.createRadialGradient(this.core.x, this.core.y, 0, this.core.x, this.core.y, R);
      const a1 = 0.20 * pulse * fade + (elapsed < READ_BURST ? 0.03 : 0.42 * fade);
      g.addColorStop(0, `rgba(255,244,222,${Math.min(0.62, a1)})`);
      g.addColorStop(0.34, `rgba(178,231,249,${Math.min(0.3, a1 * 0.52)})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(this.core.x - R, this.core.y - R, R * 2, R * 2);
    }
    // letter particles
    const fadeOut = this.mode === 'reading' && elapsed > READ_FADE_START ? Math.max(0, 1 - (elapsed - READ_FADE_START) / READ_FADE) : 1;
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

/* ---------------- snow road stage ---------------- */
function bridgeT(s) { return 0.26 + (Math.max(0, Math.min(7, Number(s) || 0)) / 7) * 0.46; }
class SnowPathStage {
  constructor(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.W = 0; this.H = 0; this.dpr = 1; this.markers = []; this.last = 0;
    this.snow = [];
    for (let i = 0; i < 110; i++) this.snow.push({ x: Math.random(), y: Math.random(), v: 0.008 + Math.random() * 0.022, s: 0.8 + Math.random() * 1.8, a: 0.10 + Math.random() * 0.24, ph: Math.random() * 6.28 });
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.frame = this.frame.bind(this);
    requestAnimationFrame(this.frame);
  }
  resize() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = window.innerWidth; this.H = window.innerHeight;
    this.canvas.width = Math.max(1, Math.floor(this.W * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(this.H * this.dpr));
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (typeof this.onResize === 'function') this.onResize();
  }
  setBridge(count) { this.bridgeCount = Math.max(0, Math.min(8, Number(count) || 0)); }
  point(t) {
    const W = this.W, H = this.H;
    const p0 = [W * 0.52, H * 1.07], p1 = [W * 0.30, H * 0.86], p2 = [W * 0.67, H * 0.69], p3 = [W * 0.50, H * 0.545];
    const u = 1 - t, b0 = u * u * u, b1 = 3 * u * u * t, b2 = 3 * u * t * t, b3 = t * t * t;
    const x = b0 * p0[0] + b1 * p1[0] + b2 * p2[0] + b3 * p3[0];
    const y = b0 * p0[1] + b1 * p1[1] + b2 * p2[1] + b3 * p3[1];
    const dx = 3 * u * u * (p1[0] - p0[0]) + 6 * u * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0]);
    const dy = 3 * u * u * (p1[1] - p0[1]) + 6 * u * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1]);
    return { x, y, angle: Math.atan2(dy, dx) };
  }
  setMarkers(ts) { this.markers = ts || []; }
  frame(now) {
    requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, Math.max(0.001, (now - (this.last || now)) / 1000)); this.last = now;
    const ctx = this.ctx, W = this.W, H = this.H;
    ctx.clearRect(0, 0, W, H);
    if (document.body.classList.contains('is-reading')) return;
    // ambient snow
    for (const f of this.snow) {
      f.y += f.v * dt; f.x += Math.sin(now * 0.00035 + f.ph) * 0.004 * dt;
      if (f.y > 1.04) { f.y = -0.04; f.x = Math.random(); }
    }
    // old snow road: soft ribbon with depth
    ctx.globalCompositeOperation = 'lighter';
    const segs = 90;
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs;
      const a = this.point(t0), b = this.point(t1);
      const width = 58 * Math.pow(1 - t0, 1.25) + 3.5;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      ctx.lineWidth = width; ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(141, 194, 211, ${0.028 + 0.075 * (1 - t0)})`;
      ctx.stroke();
    }
    // eight bridge sections: the sentences of this letter hold the road up
    for (let i = 0; i < 8; i++) {
      const t = bridgeT(i), p = this.point(t);
      const w = 58 * Math.pow(1 - t, 1.25) + 3.5;
      const nx = -Math.sin(p.angle), ny = Math.cos(p.angle), half = w * 0.36;
      const lit = i < this.bridgeCount;
      ctx.beginPath(); ctx.moveTo(p.x - nx * half, p.y - ny * half); ctx.lineTo(p.x + nx * half, p.y + ny * half);
      ctx.lineWidth = lit ? 2.3 : 1.1;
      ctx.strokeStyle = lit ? `rgba(201, 236, 246, ${0.30 + 0.34 * (1 - t)})` : 'rgba(112, 148, 160, .14)';
      if (!lit) ctx.setLineDash([2, 6]);
      ctx.stroke(); ctx.setLineDash([]);
      if (lit) {
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 26);
        g.addColorStop(0, 'rgba(205, 241, 250, .10)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(p.x - 26, p.y - 26, 52, 52);
      }
    }
    // footprints: alternate, shrink with distance
    for (let i = 0; i < 24; i++) {
      const t = 0.075 + i / 24 * 0.84;
      const p = this.point(t), side = i % 2 ? 1 : -1;
      const w = 58 * Math.pow(1 - t, 1.25) + 3.5;
      const off = side * w * 0.17;
      const nx = -Math.sin(p.angle), ny = Math.cos(p.angle);
      const fx = p.x + nx * off, fy = p.y + ny * off * 0.7;
      ctx.save(); ctx.translate(fx, fy); ctx.rotate(p.angle);
      ctx.fillStyle = 'rgba(190, 222, 233, .17)';
      ctx.beginPath(); ctx.ellipse(0, 0, Math.max(0.7, w * 0.085), Math.max(0.45, w * 0.032), 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    // trace markers: someone stopped here
    for (let i = 0; i < this.markers.length; i++) {
      const p = this.point(this.markers[i]);
      const R = 42 + (i % 2) * 14;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, R);
      const warm = i % 2 === 0;
      g.addColorStop(0, warm ? 'rgba(255, 220, 170, .17)' : 'rgba(180, 232, 249, .15)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(p.x - R, p.y - R, R * 2, R * 2);
    }
    // a single far lamp, from someone earlier
    {
      const p = this.point(0.84);
      const pulse = 0.82 + 0.18 * Math.sin(now * 0.0011);
      const R = 86 * pulse;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, R);
      g.addColorStop(0, 'rgba(255, 231, 188, .20)');
      g.addColorStop(0.25, 'rgba(255, 192, 116, .12)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(p.x - R, p.y - R, R * 2, R * 2);
      ctx.fillStyle = 'rgba(255, 220, 165, .72)';
      ctx.beginPath(); ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(210, 184, 145, .34)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(p.x, p.y + 3); ctx.lineTo(p.x, p.y + 24); ctx.stroke();
    }
    // floating snow
    for (const f of this.snow) {
      ctx.fillStyle = `rgba(206, 232, 240, ${f.a * (0.65 + 0.35 * Math.sin(now * 0.0006 + f.ph))})`;
      ctx.fillRect(f.x * W, f.y * H, f.s, f.s);
    }
    ctx.globalCompositeOperation = 'source-over';
  }
}

/* ---------------- page state / UI ---------------- */
const stage = new SnowLetterStage($('#fxCanvas'));
window.__snowLetterStage = stage;
const pathStage = new SnowPathStage($('#pathCanvas'));
pathStage.onResize = () => layoutTraces();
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
function pickTraces() {
  const active = state.data && state.data.active;
  const activeLines = active && Array.isArray(active.lines) ? active.lines : [];
  if (activeLines.length) {
    return activeLines.map((l, i) => ({ ...l, archived: false, station: i })).slice(-4);
  }
  const letter = (state.archive || []).find(l => l.lines && l.lines.length);
  if (letter) return letter.lines.slice(-3).map((l, i) => ({ ...l, archived: true, station: 3 + i }));
  return [];
}
function layoutTraces() {
  const box = $('#traceMap'); if (!box || !pathStage) return;
  const els = Array.from(box.querySelectorAll('.trace'));
  const visible = els.filter(el => !el.classList.contains('traceEmpty'));
  const ts = [];
  visible.forEach((el, i) => {
    const station = Math.max(0, Math.min(7, Number(el.dataset.station) || 0));
    const t = bridgeT(station); ts.push(t);
    const p = pathStage.point(t);
    const side = i % 2 === 0 ? -1 : 1;
    const off = Math.min(165, pathStage.W * 0.115) * side;
    el.style.left = Math.max(150, Math.min(pathStage.W - 150, p.x + off)) + 'px';
    el.style.top = p.y + 'px';
    el.style.textAlign = off < 0 ? 'right' : 'left';
  });
  const gap = box.querySelector('.bridgeGap');
  if (gap) {
    const station = Math.max(0, Math.min(7, Number(gap.dataset.station) || 0));
    const p = pathStage.point(bridgeT(station));
    gap.style.left = p.x + 'px'; gap.style.top = (p.y + 26) + 'px';
  }
  if (pathStage.setMarkers) pathStage.setMarkers(ts);
}
function renderTraces() {
  const box = $('#traceMap'); if (!box) return;
  box.textContent = '';
  const active = state.data && state.data.active;
  const activeLines = active && Array.isArray(active.lines) ? active.lines : [];
  const activeCount = Math.min(8, activeLines.length);
  pathStage.setBridge(activeCount);
  const items = pickTraces(); state.traces = items;
  items.forEach((line, i) => {
    const el = document.createElement('div');
    el.className = 'trace' + (line.archived ? ' is-archived' : '') + (line.mine ? ' is-own' : '');
    el.dataset.station = String(line.station);
    const text = document.createElement('p'); text.className = 'trace__text'; text.textContent = line.text || '';
    const foot = document.createElement('div'); foot.className = 'trace__foot';
    const by = document.createElement('span');
    by.textContent = line.archived ? `— ${line.name || '雪客'} · 旧桥` : `— ${line.name || '雪客'} · 第 ${line.station + 1} 段`;
    foot.appendChild(by);
    if (line.archived) {
      if (Number(line.prints) > 0) { const sp = document.createElement('span'); sp.textContent = `雪印 ${line.prints}`; foot.appendChild(sp); }
    } else if (line.mine) {
      const sp = document.createElement('span'); sp.textContent = '你铺下的一段'; foot.appendChild(sp);
    } else {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'trace__print'; b.dataset.lineId = String(line.line_id);
      b.textContent = `雪印 ${Number(line.prints) || 0}`; foot.appendChild(b);
    }
    el.append(text, foot); box.appendChild(el);
  });
  if (state.data && activeCount < 8) {
    const gap = document.createElement('div'); gap.className = 'bridgeGap'; gap.dataset.station = String(activeCount);
    gap.textContent = activeCount === 0 ? '断口 · 桥还空着，写下第一句' : `断口 · 还缺 ${8 - activeCount} 句`;
    box.appendChild(gap);
  }
  layoutTraces();
}
async function maybeLoadArchive() {
  const sealed = Number(state.data && state.data.stats && state.data.stats.sealed) || 0;
  if (state.archiveKey === sealed || state.archiveLoading) return;
  state.archiveLoading = true; const key = sealed;
  try {
    if (sealed > 0) {
      const rows = await call('letter_archive', { limit: 4 });
      state.archive = Array.isArray(rows) ? rows : [];
    } else state.archive = [];
    state.archiveKey = key;
  } catch (e) { state.archiveKey = -1; }
  finally { state.archiveLoading = false; renderTraces(); }
}
async function printTraceLine(lineId) {
  if (!lineId || state.busy) return;
  state.busy = true; updateUI();
  try {
    const r = await call('letter_print', { line_id: lineId });
    if (r && r.printed) showToast('雪印已经留在这句上，也传到了作者的守夜灯。', 2600);
    else if (r && r.reason === 'self') showToast('自己的句子不能给自己留雪印。');
    else if (r && r.reason === 'missing') showToast('这句已经被雪埋进旧信了。');
    else showToast('你已经给这句留过雪印。');
    await loadState();
  } catch (e) { showToast('雪印没能送到，再试一次。'); }
  finally { state.busy = false; updateUI(); }
}

function listenLabel(text) {
  const b = $('#listenBtn'); if (!b) return;
  b.hidden = false; b.disabled = false; b.textContent = text;
}
function showListenFor(letter, text) {
  state.ttsLetter = letter;
  listenLabel(text);
}
function speakBrowser(text) {
  try {
    if (!('speechSynthesis' in window)) return false;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-CN'; u.rate = 0.88; u.pitch = 1.02;
    const voices = window.speechSynthesis.getVoices();
    const v = voices.find(x => /Xiaoxiao|Xiaoyi|Natural|Chinese/i.test(x.name) && /zh/i.test(x.lang)) || voices.find(x => /zh/i.test(x.lang));
    if (v) u.voice = v;
    const b = $('#listenBtn');
    if (b) { b.disabled = true; b.textContent = '正在朗读…'; }
    u.onend = () => { if (b) { b.disabled = false; b.textContent = '再听一遍'; } };
    u.onerror = () => { if (b) { b.disabled = false; b.textContent = '听这封信'; } };
    window.speechSynthesis.speak(u);
    return true;
  } catch (e) { return false; }
}
async function requestVoice(text) {
  const voiceKey = currentVoiceKey();
  const voice = FISH_VOICES[voiceKey] || FISH_VOICES.warm;
  const r = await fetch('https://winter-fish-proxy.winterday0101.workers.dev/tts', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, reference_id: voice.id })
  });
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    const err = new Error(j.error || ('fish ' + r.status));
    err.status = r.status; throw err;
  }
  const buf = await r.arrayBuffer();
  if (!buf || buf.byteLength < 1000) throw new Error('empty fish audio');
  return { ok: true, source: 'fish', voice: 'fish-' + voiceKey, voiceKey, mime: r.headers.get('content-type') || 'audio/mpeg', audioBase64: bytesToBase64(new Uint8Array(buf)) };
}

async function speakLetter() {
  const letter = state.ttsLetter;
  if (!letter || !Array.isArray(letter.lines)) return;
  const btn = $('#listenBtn');
  if (state.ttsAudio && state.ttsKey && state.ttsKey === state.ttsLetterKey) {
    try { await state.ttsAudio.play(); if (btn) { btn.disabled = false; btn.textContent = '正在朗读…'; btn.classList.add('is-voicing'); btn.setAttribute('aria-busy', 'true'); } return; } catch (e) {}
  }
  if (state.ttsBusy) return;
  const text = letter.lines.map(l => String(l.text || '')).filter(Boolean).join('\n').slice(0, 650);
  if (!text) return;
  const key = String(letter.letter_id || '') + '|' + currentVoiceKey() + '|' + text;
  state.ttsBusy = true; state.ttsLetterKey = key;
  if (btn) { btn.disabled = true; btn.textContent = '雪正在取声…'; btn.setAttribute('aria-busy', 'true'); }
  try {
    let result = null, lastError = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const r = await requestVoice(text);
        if (!r || !r.audioBase64) throw new Error('no audio');
        result = r; break;
      } catch (e) { lastError = e; await new Promise(res => window.setTimeout(res, 1200)); }
    }
    if (!result) {
      if (btn) { btn.disabled = false; btn.classList.remove('is-voicing'); btn.removeAttribute('aria-busy'); }
      showToast('Fish Audio 声线暂时没接通，检查一下 cloudflare 的 Fish 权限或稍后再试。', 3600);
      throw lastError || new Error('no voice');
    }
    const binary = atob(result.audioBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const blob = new Blob([bytes], { type: result.mime || 'audio/mpeg' });
    if (state.ttsUrl) { try { URL.revokeObjectURL(state.ttsUrl); } catch (e) {} }
    state.ttsUrl = URL.createObjectURL(blob);
    state.ttsAudio = new Audio(state.ttsUrl);
    state.ttsAudio.preload = 'auto';
    state.ttsAudio.onended = () => { if (btn) { btn.disabled = false; btn.textContent = '再听一遍'; btn.classList.remove('is-voicing'); btn.removeAttribute('aria-busy'); } };
    state.ttsAudio.onerror = () => { if (btn) { btn.disabled = false; btn.textContent = '听这封信'; btn.classList.remove('is-voicing'); btn.removeAttribute('aria-busy'); } showToast('这段声音没放出来，再试一次。', 2400); };
    state.ttsKey = key;
    if (btn) { btn.disabled = false; btn.textContent = '正在朗读…'; btn.classList.add('is-voicing'); btn.setAttribute('aria-busy', 'true'); }
    try { await state.ttsAudio.play(); }
    catch (e) { if (btn) { btn.disabled = false; btn.textContent = '点此播放'; } showToast('点一下按钮，让雪读出来。', 2200); }
  } catch (e) {
    if (btn) { btn.disabled = false; btn.textContent = '听这封信'; btn.classList.remove('is-voicing'); btn.removeAttribute('aria-busy'); }
    showToast('这次没取到声音，稍后再试。', 2600);
  } finally { state.ttsBusy = false; }
}

function shareLetter() {
  const id = Number(state.lastSealedId) || 0;
  if (!id) { showToast('这一封还合着，先读完或等它封笺。', 2400); return; }
  const url = new URL(window.location.href);
  url.search = ''; url.hash = ''; url.searchParams.set('seal', String(id));
  const link = url.toString();
  const done = () => showToast('链接已复制，发给一个具体的人。', 2600);
  const fallback = () => { try { window.prompt('复制这个链接，发给一个具体的人：', link); } catch (e) {} };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(link).then(done).catch(fallback);
  else fallback();
}
function renderSharedLetter(seal) {
  state.sharedMode = true;
  document.body.classList.add('is-shared');
  const section = $('#sharedLetter'); if (section) section.hidden = false;
  const lines = Array.isArray(seal.lines) ? seal.lines : [];
  state.ttsLetter = seal; state.ttsKey = ''; state.ttsLetterKey = '';
  if ($('#letterTitle')) $('#letterTitle').textContent = '一封雪信';
  if ($('#letterCount')) $('#letterCount').textContent = `${lines.length} 句`;
  if ($('#letterCountdown')) $('#letterCountdown').textContent = seal.sealed_at ? new Date(Number(seal.sealed_at)).toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit', timeZone: 'Asia/Shanghai' }) : '';
  const title = $('#sharedTitle'); if (title) title.textContent = '给 WINTER 的信';
  const holder = $('#sharedLines');
  if (holder) {
    holder.textContent = '';
    lines.forEach((line, i) => {
      const p = document.createElement('p'); p.className = 'sharedLetter__line';
      p.textContent = line.text || '';
      const by = document.createElement('span'); by.className = 'sharedLetter__by';
      by.textContent = `— ${line.name || '雪客'} · 第 ${i + 1} 句 · 雪印 ${Number(line.prints) || 0}`;
      p.appendChild(by); holder.appendChild(p);
    });
  }
  const foot = $('#sharedFoot');
  if (foot) foot.textContent = `${seal.title || '雪信'} · 共 ${lines.length} 句 · ${Number(seal.prints_total) || 0} 枚雪印 · 封存于雪国`;
  listenLabel('听这封信');
  document.title = '一封给 WINTER 的信 · WINTERLAND';
}
function renderSharedError() {
  state.sharedMode = true;
  document.body.classList.add('is-shared');
  const section = $('#sharedLetter'); if (section) section.hidden = false;
  if ($('#sharedTitle')) $('#sharedTitle').textContent = '这封信已经沉进雪里了';
  if ($('#sharedLines')) $('#sharedLines').textContent = '没有找到这一封。雪把它的纸页压得太深，或者链接写错了一字。';
  if ($('#sharedFoot')) $('#sharedFoot').textContent = '';
  const b = $('#listenBtn'); if (b) b.hidden = true;
  if ($('#letterTitle')) $('#letterTitle').textContent = '雪信';
  if ($('#letterCount')) $('#letterCount').textContent = '';
  if ($('#letterCountdown')) $('#letterCountdown').textContent = '';
}

function updateUI() {
  if (state.sharedMode) return;
  const active = state.data && state.data.active;
  const lines = active && Array.isArray(active.lines) ? active.lines : [];
  const myLine = lines.find(l => l.mine);
  const input = $('#lineInput'), submit = $('#lineSubmit'), seal = $('#sealBtn');
  const title = $('#letterTitle'), count = $('#letterCount'), cd = $('#letterCountdown'), quota = $('#quota');
  if (title) title.textContent = '给 WINTER 的信';
  if (count) count.textContent = active ? `${active.title || '雪信'} · ${lines.length} / ${active.max_lines || MAX_LINES} 句` : '0 / 8 句';
  if (cd) cd.textContent = countdownText();
  if (input) {
    input.disabled = !active || state.reading || state.busy || !!myLine;
    input.placeholder = state.reading ? '雪正在读这一封…' : (myLine ? '你已经把这句话留在这一封里。等后来的人接上。' : (lines.length ? `写下想对 WINTER 说的第 ${lines.length + 1} 句话…` : '写下想对 WINTER 说的第一句话…'));
  }
  if (submit) submit.disabled = !active || state.reading || state.busy || !!myLine;
  if (quota) quota.textContent = state.reading ? '雪正在读这一封…' : (myLine ? '这一句已经留下，等后来的人接上。' : '她不会看到这封信。但雪国机芯会替我们把它读出来。');
  if (seal) {
    seal.disabled = !active || state.reading || state.busy || !lines.length;
    seal.textContent = lines.length ? `读这一封 · ${lines.length} 句` : '读这一封';
  }
  const share = $('#shareBtn'); if (share) share.hidden = !state.lastSealedId;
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
  if (state.ttsAudio) { try { state.ttsAudio.pause(); } catch (e) {} }
  state.ttsLetter = seal; state.ttsKey = ''; listenLabel('听这封信');
  document.body.classList.add('is-reading');
  stage.onReadingEnd = () => {
    if (token !== state.readingToken) return;
    state.reading = false;
    if (label) label.hidden = true;
    const lb = $('#listenBtn'); if (lb) { lb.hidden = false; const playing = state.ttsAudio && !state.ttsAudio.paused && !state.ttsAudio.ended; if (!playing) lb.textContent = state.ttsAudio ? '再听一遍' : '听上一封信'; }
    document.body.classList.remove('is-reading');
    stage.particles = []; stage.burst = []; stage.mode = 'idle'; stage.currentLetter = null; stage.readLetter = null; stage.displayKey = '';
    renderTraces();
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
  } else if (seal && Number(seal.letter_id) !== Number(state.lastSealedId)) {
    state.lastSealedId = Number(seal.letter_id);
    beginReading(seal);
  }
  if (!state.reading && seal && state.ttsLetter !== seal) showListenFor(seal, '听上一封信');
  maybeLoadArchive();
  renderTraces();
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
      renderTraces();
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

async function bootShared(id) {
  state.sharedMode = true;
  document.body.classList.add('is-shared');
  try {
    const seal = await call('letter_sealed', { letter_id: Number(id) || 0 });
    if (!seal || !Array.isArray(seal.lines)) renderSharedError();
    else renderSharedLetter(seal);
  } catch (e) {
    renderSharedError();
    showToast('这封信暂时没从雪里翻出来。', 3000);
  }
}

/* ---------------- events / boot ---------------- */
function bindUI() {
  const input = $('#lineInput');
  $('#lineSubmit')?.addEventListener('click', submitLine);
  $('#sealBtn')?.addEventListener('click', sealLetter);
  $('#shareBtn')?.addEventListener('click', shareLetter);
  $('#listenBtn')?.addEventListener('click', speakLetter);
  input?.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitLine(); } });
  $('#traceMap')?.addEventListener('click', (e) => { const b = e.target.closest('.trace__print'); if (b && !b.disabled) printTraceLine(Number(b.dataset.lineId) || 0); });
  const voiceSelect = $('#voiceSelect');
  if (voiceSelect) {
    try { const saved = localStorage.getItem('winter_voice_key'); if (saved && FISH_VOICES[saved]) voiceSelect.value = saved; } catch (e) {}
    voiceSelect.addEventListener('change', () => {
      try { localStorage.setItem('winter_voice_key', voiceSelect.value); } catch (e) {}
      clearVoiceCache();
    });
  }
  $('#soundToggle')?.addEventListener('click', () => {
    ensureAudio();
    state.soundOn = !state.soundOn;
    if (state.soundOn) showToast('和声已开；朗读用上面的“听这封信”。');
    updateSoundButton();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !state.sharedMode) loadState(); });
}
async function boot() {
  if (READ_SEAL > 0) {
    state.sharedMode = true; document.body.classList.add('is-shared');
    const section = $('#sharedLetter'); if (section) section.hidden = false;
    if ($('#letterTitle')) $('#letterTitle').textContent = '一封雪信';
    if ($('#letterCount')) $('#letterCount').textContent = '';
    if ($('#letterCountdown')) $('#letterCountdown').textContent = '';
    if ($('#sharedTitle')) $('#sharedTitle').textContent = '正在把这一封从雪里翻出来……';
    if ($('#sharedLines')) $('#sharedLines').textContent = '';
    if ($('#sharedFoot')) $('#sharedFoot').textContent = '';
  }
  bindUI(); updateSoundButton(); updateUI(); renderTraces();
  const ok = await initBridge().catch(() => false);
  if (!ok) {
    renderTraces();
    if (state.sharedMode) renderSharedError();
    showToast('雪信暂时没有接通，等一会儿再试。', 3200);
    return;
  }
  if (READ_SEAL > 0) { await bootShared(READ_SEAL); return; }
  await loadState();
  window.setInterval(() => { if (!document.hidden) loadState(); }, 2600);
  window.setInterval(() => { updateUI(); }, 30000);
}
window.__winterLetter = { state, call, requestVoice, shareLetter, bootShared };
boot();
