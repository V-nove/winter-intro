import { createSnowEngineScene } from './engine-scene.js?v=16';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const BRIDGE_URL = 'https://mid-monkey-d0ghm6an98f9767bf-1564774246.tcloudbaseapp.com/winter-intro/engine-bridge.html?v=3';
const HUE_DOT = ['#ffc98a', '#9bd4f2', '#ffa7c0'];
const backend = { frame: null, ready: false, promise: null, welcome: null, pending: new Map(), seq: 0 };
const state = { data: null, loading: false, busy: false, lastLoad: 0, walkStation: 0, coreOpen: false, coreOpened: false, coreBusy: false, coreLetter: null, coreAudio: null, coreAudioUrl: '', coreTTSKey: '' };
const FISH_VOICES = {
  warm: 'faccba1a8ac54016bcfc02761285e67f', soft: '26c259f0f07247c98899ae4cfa1774be', story: '23632847285a487d8e0c6ae5bc593c71',
  heal: '18afff701c7c4e51b502bb6375a4914e', company: '5084f064482f40bcbc63193188c750dc', sweet: 'e752df7d20cd4576af9a207520349a33',
  jasmine: '6ce7ea8ada884bf3889fa7c7fb206691', elegant: '43bd0a767f694491bbf15f6361c9fae5', male: 'a7c968dd2be045b9af21fbaa5ddabe60'
};
const FISH_TTS_URL = 'https://winter-fish-proxy.winterday0101.workers.dev/tts';
function coreVoiceKey() { const el = $('#coreVoice'); return el && FISH_VOICES[el.value] ? el.value : 'warm'; }
function bytesToBase64(bytes) { let binary = ''; const chunk = 0x8000; for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk)); return btoa(binary); }
function coreLetterText(letter) { return (letter && Array.isArray(letter.lines) ? letter.lines : []).map(l => String(l.text || '')).filter(Boolean).join('\n').slice(0, 650); }
function clearCoreAudio() {
  if (state.coreAudio) { try { state.coreAudio.onended = null; state.coreAudio.onerror = null; state.coreAudio.pause(); } catch (e) {} state.coreAudio = null; }
  if (state.coreAudioUrl) { try { URL.revokeObjectURL(state.coreAudioUrl); } catch (e) {} state.coreAudioUrl = ''; }
  state.coreTTSKey = '';
  const b = $('#coreListen'); if (b) { b.disabled = false; b.textContent = '听这封信'; }
}
async function fetchCoreVoice(text) {
  const voice = FISH_VOICES[coreVoiceKey()] || FISH_VOICES.warm;
  const r = await fetch(FISH_TTS_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, reference_id: voice }) });
  if (!r.ok) throw new Error('fish ' + r.status);
  const buf = await r.arrayBuffer();
  if (!buf || buf.byteLength < 1000) throw new Error('empty fish audio');
  return { mime: r.headers.get('content-type') || 'audio/mpeg', audioBase64: bytesToBase64(new Uint8Array(buf)) };
}
function renderCoreLetter(letter, sealed) {
  clearCoreAudio();
  state.coreLetter = letter;
  const lines = Array.isArray(letter.lines) ? letter.lines : [];
  const title = $('#coreTitle'), meta = $('#coreMeta'), box = $('#coreLines'), controls = $('#coreControls'), share = $('#coreShare');
  if (title) title.textContent = '给 WINTER 的信';
  if (meta) {
    if (sealed) meta.textContent = `${letter.title || '雪信'} · 第 ${letter.letter_id} 封 · ${lines.length} 句 · 已封存 · 雪印 ${Number(letter.prints_total) || 0}`;
    else meta.textContent = `${letter.title || '雪信'} · 这一封还在写 · ${lines.length} 句`;
  }
  if (box) {
    box.textContent = '';
    lines.forEach((line, i) => {
      const p = document.createElement('p'); p.className = 'coreReading__line'; p.textContent = line.text || '';
      const by = document.createElement('span'); by.className = 'coreReading__by';
      by.textContent = `— ${line.name || '雪客'} · 第 ${i + 1} 句`;
      p.appendChild(by); box.appendChild(p);
    });
  }
  if (controls) controls.hidden = !lines.length;
  if (share) {
    if (sealed && letter.letter_id) { share.href = '../letter/?seal=' + encodeURIComponent(String(letter.letter_id)); share.textContent = '去分享 / 再听 →'; }
    else { share.href = '../letter/'; share.textContent = '也写一句 →'; }
  }
}
function renderCoreEmpty() {
  clearCoreAudio(); state.coreLetter = null;
  const title = $('#coreTitle'), meta = $('#coreMeta'), box = $('#coreLines'), controls = $('#coreControls'), share = $('#coreShare');
  if (title) title.textContent = '机芯里还没有一封雪信';
  if (meta) meta.textContent = '';
  if (box) { box.textContent = ''; const p = document.createElement('p'); p.className = 'coreReading__empty'; p.textContent = '这一夜，机芯没有从雪里翻出信来。去写第一句，让它下一次亮起来。'; box.appendChild(p); }
  if (controls) controls.hidden = true;
  if (share) { share.href = '../letter/'; share.textContent = '去写第一封 →'; }
}
async function openCoreReading() {
  if (state.coreOpen) return;
  state.coreOpen = true; document.body.classList.add('is-core-reading');
  const overlay = $('#coreReading'); if (overlay) { overlay.hidden = false; try { overlay.focus({ preventScroll: true }); } catch (e) {} }
  refreshWalkUI();
  const title = $('#coreTitle'), meta = $('#coreMeta'), box = $('#coreLines'), controls = $('#coreControls'), share = $('#coreShare');
  if (title) title.textContent = '机芯在雪里翻找一封雪信……';
  if (meta) meta.textContent = '';
  if (box) box.textContent = '';
  if (controls) controls.hidden = true;
  if (share) { share.href = '../letter/'; share.textContent = '去写一句 →'; }
  clearCoreAudio();
  try {
    let sealed = null, active = null;
    try { sealed = await call('letter_sealed', { letter_id: 0 }); } catch (e) {}
    if (!sealed || !Array.isArray(sealed.lines) || !sealed.lines.length) {
      try { const r = await call('letter_get', {}); active = r && r.active; } catch (e) {}
    }
    if (sealed && Array.isArray(sealed.lines) && sealed.lines.length) renderCoreLetter(sealed, true);
    else if (active && Array.isArray(active.lines) && active.lines.length) renderCoreLetter(active, false);
    else renderCoreEmpty();
  } catch (e) { renderCoreEmpty(); showToast('机芯暂时没有把信翻出来。', 2600); }
}
async function readCoreLetter() {
  if (state.coreBusy) return;
  const letter = state.coreLetter; if (!letter) return;
  const text = coreLetterText(letter); if (!text) return;
  const btn = $('#coreListen');
  const key = String(letter.letter_id || '') + '|' + coreVoiceKey() + '|' + text;
  if (state.coreAudio && state.coreTTSKey === key) {
    try { state.coreAudio.currentTime = 0; if (btn) { btn.disabled = true; btn.textContent = '正在朗读…'; } await state.coreAudio.play(); } catch (e) { if (btn) { btn.disabled = false; btn.textContent = '听这封信'; } showToast('声音暂时放不出来。', 2200); }
    return;
  }
  clearCoreAudio();
  state.coreBusy = true;
  if (btn) { btn.disabled = true; btn.textContent = '正在请机芯读信…'; }
  try {
    const res = await fetchCoreVoice(text);
    if (!state.coreOpen) return;
    const binary = atob(res.audioBase64); const bytes = new Uint8Array(binary.length); for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], { type: res.mime || 'audio/mpeg' }));
    const audio = new Audio(url); state.coreAudio = audio; state.coreAudioUrl = url; state.coreTTSKey = key;
    audio.onended = () => { if (btn) { btn.disabled = false; btn.textContent = '再听一遍'; } };
    audio.onerror = () => { showToast('机芯的声音断了，再试一次。', 2400); clearCoreAudio(); };
    await audio.play();
    if (btn) { btn.disabled = false; btn.textContent = '正在朗读…'; }
  } catch (e) { clearCoreAudio(); showToast('机芯里的 Fish 声线暂时没接通。', 2800); }
  finally { state.coreBusy = false; }
}
function closeCoreReading() {
  state.coreOpen = false;
  const overlay = $('#coreReading'); if (overlay) overlay.hidden = true;
  document.body.classList.remove('is-core-reading');
  clearCoreAudio(); refreshWalkUI();
  const step = $('#stepBtn'); if (step) { try { step.focus({ preventScroll: true }); } catch (e) {} }
}
function maybeCoreReading() {
  if (state.walkStation >= 7 && !state.coreOpened) { state.coreOpened = true; openCoreReading(); }
}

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
    frame.src = BRIDGE_URL; frame.title = 'snow-night-bridge'; frame.setAttribute('aria-hidden', 'true'); frame.tabIndex = -1;
    frame.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;border:0;opacity:0;pointer-events:none;';
    document.body.appendChild(frame); backend.frame = frame;
    let settled = false;
    const timer = window.setTimeout(() => finish(false), 15000);
    function finish(ok) {
      if (settled) return;
      settled = true; window.clearTimeout(timer); backend.ready = ok;
      if (!ok) { backend.promise = null; try { frame.remove(); } catch (e) {} if (backend.frame === frame) backend.frame = null; }
      resolve(ok);
    }
    backend.welcome = finish;
  });
  return backend.promise;
}
function call(type, payload = {}) {
  return new Promise((resolve, reject) => {
    if (!backend.ready || !backend.frame) { reject(new Error('bridge not ready')); return; }
    const id = `n${++backend.seq}_${Date.now()}`;
    const timer = window.setTimeout(() => { backend.pending.delete(id); reject(new Error('bridge timeout')); }, 16000);
    backend.pending.set(id, { resolve, reject, timer });
    backend.frame.contentWindow.postMessage({ source: 'snow-engine-parent', id, type, payload }, new URL(BRIDGE_URL).origin);
  });
}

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

/* ---------------- snow road with the lamps of people who came before ---------------- */
class SnowPathStage {
  constructor(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.W = 0; this.H = 0; this.dpr = 1; this.markers = []; this.last = 0; this.snow = []; this.walkerT = 0.30;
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
  setWalker(t) { this.walkerT = t; }
  frame(now) {
    requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, Math.max(0.001, (now - (this.last || now)) / 1000)); this.last = now;
    const ctx = this.ctx, W = this.W, H = this.H;
    ctx.clearRect(0, 0, W, H);
    for (const f of this.snow) {
      f.y += f.v * dt; f.x += Math.sin(now * 0.00035 + f.ph) * 0.004 * dt;
      if (f.y > 1.04) { f.y = -0.04; f.x = Math.random(); }
    }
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
    for (let i = 0; i < this.markers.length; i++) {
      const p = this.point(this.markers[i]);
      const R = 42 + (i % 2) * 14;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, R);
      const warm = i % 2 === 0;
      g.addColorStop(0, warm ? 'rgba(255, 220, 170, .21)' : 'rgba(180, 232, 249, .19)');
      g.addColorStop(0.32, warm ? 'rgba(255, 198, 124, .07)' : 'rgba(157, 222, 244, .06)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(p.x - R, p.y - R, R * 2, R * 2);
      const lampPulse = 0.72 + 0.28 * Math.sin(now * 0.0014 + i * 1.7);
      ctx.fillStyle = warm ? `rgba(255, 231, 193, ${0.62 + 0.2 * lampPulse})` : `rgba(201, 238, 250, ${0.56 + 0.2 * lampPulse})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, 1.8 + lampPulse * 0.55, 0, Math.PI * 2); ctx.fill();
    }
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
    // your own small lantern on the road
    {
      const wp = this.point(this.walkerT);
      const pulse = 0.8 + 0.2 * Math.sin(now * 0.0016);
      const R = 38 * pulse;
      const g = ctx.createRadialGradient(wp.x, wp.y, 0, wp.x, wp.y, R);
      g.addColorStop(0, 'rgba(255, 239, 205, .34)');
      g.addColorStop(0.3, 'rgba(255, 202, 130, .14)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(wp.x - R, wp.y - R, R * 2, R * 2);
      ctx.fillStyle = 'rgba(255, 238, 208, .92)';
      ctx.beginPath(); ctx.arc(wp.x, wp.y, 3.6, 0, Math.PI * 2); ctx.fill();
    }
    for (const f of this.snow) {
      ctx.fillStyle = `rgba(206, 232, 240, ${f.a * (0.65 + 0.35 * Math.sin(now * 0.0006 + f.ph))})`;
      ctx.fillRect(f.x * W, f.y * H, f.s, f.s);
    }
    ctx.globalCompositeOperation = 'source-over';
  }
}

const pathStage = new SnowPathStage($('#pathCanvas'));
pathStage.onResize = () => layoutTraces();
let bgScene = null;
try {
  bgScene = createSnowEngineScene({ canvas: $('#bgCanvas'), onLampClick() {} });
  if (bgScene && typeof bgScene.setLamps === 'function') bgScene.setLamps([], null);
} catch (e) { console.warn('snow night background', e); }

function allTraces() {
  const raw = state.data && Array.isArray(state.data.traces) ? state.data.traces.slice(0, 8) : [];
  const traces = raw.slice();
  const mine = state.data && state.data.mine;
  if (mine && !traces.some(t => String(t.trace_id) === String(mine.trace_id))) traces.push({ ...mine, mine: true });
  return traces.map(t => ({ ...t, station: Math.max(0, Math.min(7, Number(t.station) || 0)) }));
}
function stationLit(s) {
  const counts = state.data && Array.isArray(state.data.station_counts) ? state.data.station_counts : null;
  if (counts && counts.length >= 8) return Number(counts[s]) > 0;
  return allTraces().some(t => t.station === s);
}
function hasOwnLamp() { return !!(state.data && state.data.mine); }
function visibleTraces() {
  const all = allTraces();
  const sorted = all.slice().sort((a, b) => (Number(b.mine) - Number(a.mine)) || (a.station - b.station) || ((Number(b.likes) || 0) - (Number(a.likes) || 0)));
  const picks = new Map();
  for (const t of sorted) {
    if (picks.size >= 4) break;
    if (!picks.has(t.station)) picks.set(t.station, t);
  }
  return Array.from(picks.values()).sort((a, b) => a.station - b.station);
}
function stationT(s) { return 0.30 + (Math.max(0, Math.min(7, Number(s) || 0)) / 7) * 0.44; }
function hasOwnTrace() { return allTraces().some(t => t.mine); }
function refreshWalkUI() {
  const step = $('#stepBtn'), tag = $('#walkerTag'), hint = $('#quota'), meta = $('#letterCount'), cd = $('#letterCountdown'), bottom = $('#nightCount');
  const total = Number(state.data && state.data.total) || 0;
  const atEnd = state.walkStation >= 7;
  const ns = Math.min(7, state.walkStation + 1);
  const nextLit = stationLit(ns);
  const spare = !hasOwnLamp();
  if (step) {
    step.classList.remove('is-place');
    step.disabled = state.busy || (atEnd && state.coreOpen);
    if (atEnd) step.textContent = '再听机芯读信';
    else if (nextLit) step.textContent = '往前走 →';
    else if (spare) { step.textContent = `把灯留在第 ${ns + 1} 站`; step.classList.add('is-place'); }
    else { step.textContent = '摸黑往前走 →'; step.disabled = false; }
  }
  if (hint) {
    if (atEnd) hint.textContent = '你走到了机芯前。身后那些亮着的站，是别人留给你、也是你留给别人的。';
    else if (nextLit) hint.textContent = '前面的灯替你亮着。走过去。';
    else if (spare) hint.textContent = '前面这一格还没人点过。把你手里唯一的灯留在那里，路会多亮一格；你的灯会用掉。';
    else hint.textContent = '前面暗着，但你还走得过去。前人的灯只是让路更亮，不挡你。';
  }
  if (meta) meta.textContent = `雪路 · ${total} 盏灯`;
  if (cd) cd.textContent = `你在第 ${state.walkStation + 1} / 8 站`;
  if (bottom) {
    const shown = visibleTraces().length;
    bottom.textContent = total ? `这条路有 ${total} 盏灯。你看见的是 ${shown} 处光。` : '雪路上还没有灯。往前走，在某个地方把灯留下。';
  }
  if (tag) { const p = pathStage.point(stationT(state.walkStation)); tag.style.left = p.x + 'px'; tag.style.top = p.y + 'px'; tag.style.display = 'block'; }
  const coreTag = $('#coreTag');
  if (coreTag) { const p = pathStage.point(0.84); coreTag.style.left = p.x + 'px'; coreTag.style.top = p.y + 'px'; }
  document.body.classList.toggle('is-at-core', atEnd);
  pathStage.setWalker(stationT(state.walkStation));
}
function layoutTraces() {
  const box = $('#traceMap'); if (!box) return;
  const els = Array.from(box.querySelectorAll('.trace')).filter(el => !el.classList.contains('traceEmpty'));
  const all = allTraces();
  pathStage.setMarkers(Array.from({ length: 8 }, (_, s) => s).filter(s => stationLit(s)).map(s => stationT(s)));
  els.forEach((el, i) => {
    const station = Math.max(0, Math.min(7, Number(el.dataset.station) || 0));
    const t = stationT(station);
    const p = pathStage.point(t);
    const side = i % 2 === 0 ? -1 : 1;
    const off = Math.min(165, pathStage.W * 0.115) * side;
    el.style.left = Math.max(150, Math.min(pathStage.W - 150, p.x + off)) + 'px';
    el.style.top = p.y + 'px';
    el.style.textAlign = off < 0 ? 'right' : 'left';
  });
  refreshWalkUI();
}
function renderTraces() {
  const box = $('#traceMap'); if (!box) return;
  box.textContent = '';
  const items = visibleTraces();
  if (box.previousElementSibling === null) { /* no-op */ }
  if (!items.length) {
    const e = document.createElement('div'); e.className = 'trace traceEmpty';
    e.textContent = '雪地上还没有灯。往前走，在某个地方把灯留下。';
    box.appendChild(e);
  } else {
    items.forEach((trace) => {
      const el = document.createElement('div');
      el.className = 'trace trace--lamp' + (trace.mine ? ' is-own' : '');
      el.dataset.station = String(trace.station);
      const text = document.createElement('div'); text.className = 'trace__text';
      const dot = document.createElement('span'); dot.className = 'lampDot'; const color = HUE_DOT[Math.max(0, Math.min(2, Number(trace.hue) || 0))]; dot.style.color = color; dot.style.background = color;
      const name = document.createElement('span'); name.textContent = trace.name || '雪客';
      text.append(dot, name);
      const foot = document.createElement('div'); foot.className = 'trace__foot';
      const by = document.createElement('span'); by.textContent = trace.mine ? '这是你的灯' : `第 ${trace.station + 1} 站 · 雪印 ${Number(trace.likes) || 0}`;
      foot.appendChild(by);
      if (!trace.mine) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'trace__print'; b.dataset.traceId = String(trace.trace_id || '');
        b.textContent = `雪印 ${Number(trace.likes) || 0}`; foot.appendChild(b);
      }
      el.append(text, foot); box.appendChild(el);
    });
  }
  layoutTraces();
}
function applyTraces(res) {
  if (!res || typeof res !== 'object') return;
  state.data = res;
  renderTraces();
  refreshWalkUI();
}
async function loadTraces() {
  if (state.loading) return;
  state.loading = true;
  try {
    const res = await call('traces', { program: 'lantern', limit: 6 });
    applyTraces(res);
    state.lastLoad = Date.now();
  } catch (e) {
    if (!state.data) {
      state.data = { traces: [], total: 0, strength: 0, station_counts: [0,0,0,0,0,0,0,0], mine: null };
      renderTraces(); showToast('雪路暂时没有接通，等一会儿再试。', 3000);
    }
  } finally { state.loading = false; }
}
async function placeLampAt(station) {
  state.busy = true; refreshWalkUI();
  try {
    await call('light', { rule: null, hue: null });
    await call('trace_move', { station });
    state.walkStation = station;
    showToast(`你把灯留在第 ${station + 1} 站了。这一格亮了。`, 2600);
    try { if (bgScene) { bgScene.playDirection('snow'); bgScene.playDirection('brighten'); } } catch (e) {}
    await loadTraces();
    maybeCoreReading();
  } catch (e) { showToast('灯没有点亮，再试一次。', 2500); }
  finally { state.busy = false; refreshWalkUI(); }
}
function stepForward() {
  if (state.busy || state.coreOpen) return;
  if (state.walkStation >= 7) { openCoreReading(); return; }
  const ns = state.walkStation + 1;
  if (stationLit(ns)) {
    state.walkStation = ns;
    const at = allTraces().find(t => t.station === ns);
    if (at) showToast(`第 ${ns + 1} 站有 ${at.name} 留下的灯。`, 1800);
    refreshWalkUI(); layoutTraces(); maybeCoreReading();
    return;
  }
  if (hasOwnLamp()) {
    state.walkStation = ns;
    showToast('前面的灯没亮，你抱着自己的灯，摸黑走过了一站。', 2400);
    refreshWalkUI(); layoutTraces(); maybeCoreReading();
    return;
  }
  placeLampAt(ns);
}
async function printTrace(traceId) {
  if (!traceId || state.busy) return;
  state.busy = true;
  try {
    const r = await call('trace_like', { trace_id: traceId });
    if (r && r.liked) showToast('雪印已留在灯上。', 2200);
    else if (r && r.self) showToast('自己的灯不能给自己留雪印。', 2300);
    else showToast('你已经给这盏灯留过雪印。', 2200);
    await loadTraces();
  } catch (e) { showToast('雪印没能送到，再试一次。', 2200); }
  finally { state.busy = false; }
}

function bind() {
  $('#stepBtn')?.addEventListener('click', stepForward);
  $('#coreListen')?.addEventListener('click', readCoreLetter);
  $('#coreClose')?.addEventListener('click', closeCoreReading);
  const coreVoice = $('#coreVoice');
  if (coreVoice) {
    try { const saved = localStorage.getItem('winter_voice_key'); if (saved && FISH_VOICES[saved]) coreVoice.value = saved; } catch (e) {}
    coreVoice.addEventListener('change', () => { try { localStorage.setItem('winter_voice_key', coreVoice.value); } catch (e) {} clearCoreAudio(); });
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.coreOpen) { closeCoreReading(); return; }
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); stepForward(); }
  });
  $('#traceMap')?.addEventListener('click', (e) => { const b = e.target.closest('.trace__print'); if (b && !b.disabled) printTrace(Number(b.dataset.traceId) || 0); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loadTraces(); });
}
async function boot() {
  bind();
  renderTraces();
  refreshWalkUI();
  const ok = await initBridge().catch(() => false);
  if (!ok) { renderTraces(); showToast('雪路暂时没有接通，等一会儿再试。', 3200); return; }
  await loadTraces();
  window.setInterval(() => { if (!document.hidden) loadTraces(); }, 7000);
}
boot();
