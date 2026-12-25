import { createSnowEngineScene } from './engine-scene.js?v=16';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const BRIDGE_URL = 'https://mid-monkey-d0ghm6an98f9767bf-1564774246.tcloudbaseapp.com/winter-intro/engine-bridge.html';
const HUE_DOT = ['#ffc98a', '#9bd4f2', '#ffa7c0'];
const backend = { frame: null, ready: false, promise: null, welcome: null, pending: new Map(), seq: 0 };
const state = { data: null, loading: false, busy: false, lastLoad: 0 };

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
    this.W = 0; this.H = 0; this.dpr = 1; this.markers = []; this.last = 0; this.snow = [];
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
      g.addColorStop(0, warm ? 'rgba(255, 220, 170, .17)' : 'rgba(180, 232, 249, .15)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(p.x - R, p.y - R, R * 2, R * 2);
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

function traceItems() {
  const traces = state.data && Array.isArray(state.data.traces) ? state.data.traces : [];
  return traces.slice(0, 4);
}
function layoutTraces() {
  const box = $('#traceMap'); if (!box) return;
  const els = Array.from(box.querySelectorAll('.trace')).filter(el => !el.classList.contains('traceEmpty'));
  const n = els.length, ts = [];
  els.forEach((el, i) => {
    const t = n === 1 ? 0.44 : 0.24 + (i / (n - 1)) * 0.50;
    ts.push(t);
    const p = pathStage.point(t);
    const side = i % 2 === 0 ? -1 : 1;
    const off = Math.min(165, pathStage.W * 0.115) * side;
    el.style.left = Math.max(150, Math.min(pathStage.W - 150, p.x + off)) + 'px';
    el.style.top = p.y + 'px';
    el.style.textAlign = off < 0 ? 'right' : 'left';
  });
  pathStage.setMarkers(ts);
}
function renderTraces() {
  const box = $('#traceMap'), meta = $('#letterCount'), bottom = $('#nightCount'), cd = $('#letterCountdown'), btn = $('#lightBtn');
  if (!box) return;
  box.textContent = '';
  const items = traceItems();
  const total = Number(state.data && state.data.total) || 0;
  if (meta) meta.textContent = `雪路 · ${total} 盏灯`;
  if (cd) cd.textContent = state.data ? `路径强度 ${Number(state.data.strength) || 0}` : '';
  if (bottom) bottom.textContent = total ? `这条路上已经有 ${total} 盏灯。你看到的是最近被记住的 ${items.length} 盏。` : '雪路上还没有灯。点亮第一盏。';
  if (btn) btn.textContent = items.some(t => t.mine) ? '再添一盏灯' : '点亮我的灯';
  if (!items.length) {
    const e = document.createElement('div'); e.className = 'trace traceEmpty';
    e.textContent = '雪地上还没有灯。点亮一盏，让它在后来人的雪路上亮着。';
    box.appendChild(e);
  } else {
    items.forEach((trace) => {
      const el = document.createElement('div');
      el.className = 'trace trace--lamp' + (trace.mine ? ' is-own' : '');
      const text = document.createElement('div'); text.className = 'trace__text';
      const dot = document.createElement('span'); dot.className = 'lampDot'; dot.style.color = HUE_DOT[Math.max(0, Math.min(2, Number(trace.hue) || 0))]; dot.style.background = HUE_DOT[Math.max(0, Math.min(2, Number(trace.hue) || 0))];
      const name = document.createElement('span'); name.textContent = trace.name || '雪客';
      text.append(dot, name);
      const foot = document.createElement('div'); foot.className = 'trace__foot';
      const by = document.createElement('span');
      const n = Number(trace.likes) || 0;
      by.textContent = trace.mine ? '这是你的灯' : `最近 · ${letterTime(trace.last_seen_at)}`;
      foot.appendChild(by);
      if (!trace.mine) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'trace__print'; b.dataset.traceId = String(trace.trace_id || '');
        b.textContent = `雪印 ${n}`; foot.appendChild(b);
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
      state.data = { traces: [], total: 0, strength: 0 };
      renderTraces(); showToast('雪路暂时没有接通，等一会儿再试。', 3000);
    }
  } finally { state.loading = false; }
}
async function lightMyLamp() {
  if (state.busy) return;
  state.busy = true; const btn = $('#lightBtn'); if (btn) btn.disabled = true;
  try {
    await call('light', { rule: null, hue: null });
    showToast('你的灯留在雪路上了。', 2400);
    try { if (bgScene) { bgScene.playDirection('snow'); bgScene.playDirection('brighten'); } } catch (e) {}
    window.setTimeout(loadTraces, 450);
  } catch (e) { showToast('灯没有点上，再试一次。', 2400); }
  finally { state.busy = false; if (btn) btn.disabled = false; }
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
  $('#lightBtn')?.addEventListener('click', lightMyLamp);
  $('#traceMap')?.addEventListener('click', (e) => { const b = e.target.closest('.trace__print'); if (b && !b.disabled) printTrace(Number(b.dataset.traceId) || 0); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loadTraces(); });
}
async function boot() {
  bind();
  renderTraces();
  const ok = await initBridge().catch(() => false);
  if (!ok) { renderTraces(); showToast('雪路暂时没有接通，等一会儿再试。', 3200); return; }
  await loadTraces();
  window.setInterval(() => { if (!document.hidden) loadTraces(); }, 7000);
}
boot();
