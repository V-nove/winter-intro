const WORKER = 'https://winter-fish-proxy.winterday0101.workers.dev/tts';
const BRIDGE_URL = 'https://mid-monkey-d0ghm6an98f9767bf-1564774246.tcloudbaseapp.com/winter-intro/engine-bridge.html?v=3';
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
const COLORS = ['#ffd28f', '#9bd4f2', '#ffadc7', '#b7f0e5', '#e7c58a', '#f0a6bf', '#c4a9ff', '#ffb18f', '#a9d8ff'];
const DEFAULT_TEXT = 'WINTER，生日快乐。愿你的每个冬天都有光。';
const $ = (s) => document.querySelector(s);
const selected = new Set(['warm', 'soft', 'story', 'heal', 'company']);
const rawCache = new Map();
const decodedCache = new Map();
let audioCtx = null;
let activeSources = [];
let activeMaster = null;
let activeEnded = 0;
let playTotal = 0;
let chorusBusy = false;
let chorusRunId = 0;
const backend = { frame: null, ready: false, promise: null, welcome: null, pending: new Map(), seq: 0 };

window.addEventListener('message', (event) => {
  if (!backend.frame || event.source !== backend.frame.contentWindow) return;
  if (event.origin !== new URL(BRIDGE_URL).origin) return;
  const msg = event.data || {};
  if (msg.source !== 'snow-engine-bridge') return;
  if (msg.type === 'ready') { const f = backend.welcome; if (f) f(!!msg.ok); return; }
  if (!msg.id) return;
  const p = backend.pending.get(msg.id); if (!p) return;
  backend.pending.delete(msg.id); window.clearTimeout(p.timer);
  if (msg.ok) p.resolve(msg.data); else p.reject(new Error(msg.error || 'bridge error'));
});
function initBridge() {
  if (backend.ready && backend.frame) return Promise.resolve(true);
  if (backend.promise) return backend.promise;
  backend.promise = new Promise((resolve) => {
    const frame = document.createElement('iframe'); frame.src = BRIDGE_URL; frame.title = 'choir-bridge';
    frame.setAttribute('aria-hidden', 'true'); frame.tabIndex = -1;
    frame.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;border:0;opacity:0;pointer-events:none;';
    document.body.appendChild(frame); backend.frame = frame;
    let settled = false; const timer = window.setTimeout(() => finish(false), 15000);
    function finish(ok) { if (settled) return; settled = true; window.clearTimeout(timer); backend.ready = ok; if (!ok) { backend.promise = null; try { frame.remove(); } catch (e) {} } resolve(ok); }
    backend.welcome = finish;
  });
  return backend.promise;
}
function call(type, payload = {}) {
  return new Promise((resolve, reject) => {
    if (!backend.ready || !backend.frame) { reject(new Error('bridge not ready')); return; }
    const id = `c${++backend.seq}_${Date.now()}`;
    const timer = window.setTimeout(() => { backend.pending.delete(id); reject(new Error('bridge timeout')); }, 16000);
    backend.pending.set(id, { resolve, reject, timer });
    backend.frame.contentWindow.postMessage({ source: 'snow-engine-parent', id, type, payload }, new URL(BRIDGE_URL).origin);
  });
}
function setStatus(text) { const el = $('#choirStatus'); if (el) el.textContent = text; }
function setSource(text) { const el = $('#choirSource'); if (el) el.textContent = text; }
function getAudioContext() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) throw new Error('no AudioContext');
  if (!audioCtx) audioCtx = new AC();
  return audioCtx;
}
function updateVoiceUI() {
  document.querySelectorAll('.choirVoice').forEach((btn) => {
    const on = selected.has(btn.dataset.voice);
    btn.classList.toggle('is-on', on);
    btn.setAttribute('aria-pressed', String(on));
  });
  if (!chorusBusy) setStatus(`已选 ${selected.size} / 9 个声线`);
}
function renderVoices() {
  const holder = $('#choirVoices'); if (!holder) return;
  holder.textContent = '';
  Object.entries(FISH_VOICES).forEach(([key, voice], i) => {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'choirVoice'; btn.dataset.voice = key; btn.title = voice.label;
    btn.setAttribute('aria-pressed', String(selected.has(key)));
    const dot = document.createElement('span'); dot.className = 'choirVoice__dot'; dot.style.color = COLORS[i % COLORS.length]; dot.style.background = COLORS[i % COLORS.length];
    const label = document.createElement('span'); label.textContent = voice.label;
    btn.append(dot, label);
    btn.addEventListener('click', () => {
      if (chorusBusy) stopChorus('声线改过了，重新开始。');
      if (selected.has(key)) selected.delete(key); else selected.add(key);
      updateVoiceUI();
    });
    holder.appendChild(btn);
  });
  updateVoiceUI();
}
async function fetchVoiceBytes(key, text) {
  const voice = FISH_VOICES[key]; if (!voice) throw new Error('unknown voice');
  const r = await fetch(WORKER, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, reference_id: voice.id }) });
  if (!r.ok) { let detail = ''; try { detail = (await r.text()).slice(0, 160); } catch (e) {} throw new Error('fish ' + r.status + ' ' + detail); }
  const buf = await r.arrayBuffer();
  if (!buf || buf.byteLength < 1000) throw new Error('empty fish audio');
  return buf;
}
async function getBuffer(ctx, key, text) {
  const cacheKey = text + '|' + key;
  if (decodedCache.has(cacheKey)) return decodedCache.get(cacheKey);
  let raw = rawCache.get(cacheKey);
  if (!raw) { raw = await fetchVoiceBytes(key, text); rawCache.set(cacheKey, raw); }
  const buffer = await ctx.decodeAudioData(raw.slice(0));
  decodedCache.set(cacheKey, buffer);
  return buffer;
}
function stopChorus(message = null) {
  chorusRunId++;
  for (const src of activeSources) { try { src.onended = null; src.stop(); } catch (e) {} }
  activeSources = []; activeEnded = 0; playTotal = 0;
  if (activeMaster) { try { activeMaster.disconnect(); } catch (e) {} activeMaster = null; }
  chorusBusy = false;
  const start = $('#choirStart'), stop = $('#choirStop');
  if (start) start.disabled = false; if (stop) stop.hidden = true;
  document.body.classList.remove('is-singing');
  if (message) setStatus(message); else updateVoiceUI();
}
async function startChorus() {
  if (chorusBusy) return;
  const ta = $('#choirText'), startBtn = $('#choirStart'), stopBtn = $('#choirStop');
  const text = ta ? ta.value.trim().slice(0, 160) : '';
  if (!text) { setStatus('先写一句合唱词。'); return; }
  const keys = Object.keys(FISH_VOICES).filter((key) => selected.has(key));
  if (!keys.length) { setStatus('至少选一个声线。'); return; }
  let ctx;
  try { ctx = getAudioContext(); await ctx.resume(); } catch (e) { setStatus('这个浏览器没有开启音频。'); return; }
  if (ctx.state === 'suspended') { try { await ctx.resume(); } catch (e) {} }
  stopChorus(null);
  const runId = ++chorusRunId;
  chorusBusy = true;
  if (startBtn) startBtn.disabled = true; if (stopBtn) stopBtn.hidden = false;
  document.body.classList.remove('is-singing');
  setStatus(`正在为 ${keys.length} 个声线取声…`);
  let done = 0, failed = 0;
  const results = await Promise.all(keys.map(async (key) => {
    try { const buf = await getBuffer(ctx, key, text); done++; setStatus(`正在取声 ${done} / ${keys.length}…`); return { key, buf }; }
    catch (e) { done++; failed++; setStatus(`正在取声 ${done} / ${keys.length}…`); return null; }
  }));
  if (runId !== chorusRunId) return;
  const ok = results.filter(Boolean);
  if (!ok.length) {
    chorusBusy = false; if (startBtn) startBtn.disabled = false; if (stopBtn) stopBtn.hidden = true;
    setStatus('这一轮没有声线取到声音，稍后再试。'); return;
  }
  const master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination); activeMaster = master;
  const startAt = ctx.currentTime + 0.2;
  const perVoice = Math.min(0.45, 0.9 / Math.sqrt(ok.length));
  activeEnded = 0; playTotal = ok.length; activeSources = [];
  ok.forEach(({ key, buf }, i) => {
    const src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = 0.99 + (i % 3) * 0.008;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startAt + i * 0.12);
    gain.gain.exponentialRampToValueAtTime(perVoice, startAt + i * 0.12 + 0.25);
    let node = src;
    if (typeof ctx.createStereoPanner === 'function') { const pan = ctx.createStereoPanner(); pan.pan.value = ok.length > 1 ? (i / (ok.length - 1)) * 1.2 - 0.6 : 0; src.connect(pan); node = pan; }
    node.connect(gain); gain.connect(master);
    src.onended = () => {
      if (runId !== chorusRunId) return;
      activeEnded++;
      if (activeEnded >= playTotal) {
        chorusBusy = false;
        if (startBtn) startBtn.disabled = false; if (stopBtn) stopBtn.hidden = true;
        document.body.classList.remove('is-singing');
        setStatus('合唱完成 · 再点一次可以重唱');
        activeSources = []; activeMaster = null; try { master.disconnect(); } catch (e) {}
      }
    };
    activeSources.push(src);
    src.start(startAt + i * 0.12);
  });
  document.body.classList.add('is-singing');
  setStatus(`合唱中 · ${ok.length} / ${keys.length} 个声线` + (failed ? ` · ${failed} 个没接通` : ''));
}
async function loadDefaultLyrics() {
  const ta = $('#choirText'); if (!ta) return;
  try {
    if (!(await initBridge())) { setSource('雪信暂时没接通，先用默认合唱词。'); return; }
    let letter = null, sealed = false;
    try { const seal = await call('letter_sealed', { letter_id: 0 }); if (seal && Array.isArray(seal.lines) && seal.lines.length) { letter = seal; sealed = true; } } catch (e) {}
    if (!letter) { try { const res = await call('letter_get', {}); const active = res && res.active; if (active && Array.isArray(active.lines) && active.lines.length) letter = active; } catch (e) {} }
    if (!letter) { setSource('雪国还没有雪信，先用默认合唱词。'); return; }
    if (!ta.dataset.edited) { ta.value = letter.lines.map((l) => String(l.text || '').trim()).filter(Boolean).join(' ').slice(0, 160); }
    setSource(sealed ? `取自第 ${letter.letter_id} 封已封存的雪信` : '取自正在写的雪信');
  } catch (e) { setSource('雪信暂时没接通，先用默认合唱词。'); }
}
function boot() {
  const ta = $('#choirText'); if (ta) { ta.value = DEFAULT_TEXT; ta.addEventListener('input', () => { ta.dataset.edited = '1'; if (chorusBusy) stopChorus('合唱词改过了，重新开始。'); }); }
  renderVoices();
  $('#choirStart')?.addEventListener('click', startChorus);
  $('#choirStop')?.addEventListener('click', () => stopChorus('合唱已停下。'));
  window.__CHOIR__ = {
    state: () => ({ busy: chorusBusy, playing: activeSources.length, ended: activeEnded, total: playTotal, selected: Array.from(selected), text: ta ? ta.value : '', source: $('#choirSource')?.textContent || '' }),
    toggleVoice: (key) => { if (selected.has(key)) selected.delete(key); else selected.add(key); updateVoiceUI(); },
    startChorus, stopChorus
  };
  loadDefaultLyrics();
}
boot();
