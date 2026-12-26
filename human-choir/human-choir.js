const BRIDGE_URL = 'https://mid-monkey-d0ghm6an98f9767bf-1564774246.tcloudbaseapp.com/winter-intro/engine-bridge.html?v=5';
const $ = (s) => document.querySelector(s);
const MAX_RECORD_MS = 8000;
const MAX_UPLOAD_BYTES = 400000;
const ALLOWED_MIME = /^audio\/(webm|ogg|mp4|mpeg|wav|x-wav|aac|x-m4a)(;.*)?$/i;
const backend = { frame: null, ready: false, promise: null, welcome: null, pending: new Map(), seq: 0 };
let voicesState = { total: 0, voices: [] };
let recorded = null;
let recorder = null;
let recorderStream = null;
let recorderChunks = [];
let recordStart = 0;
let recTimer = null;
let saving = false;
let currentPlayback = null;
let humAudioCtx = null;
let activeSources = [];
let activeMaster = null;
let chorusBusy = false;
let chorusRunId = 0;
let activeEnded = 0;
let playTotal = 0;
let lastSaveError = '';
let bridgeOnline = false;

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
    const frame = document.createElement('iframe'); frame.src = BRIDGE_URL; frame.title = 'human-choir-bridge';
    frame.setAttribute('aria-hidden', 'true'); frame.tabIndex = -1;
    frame.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;border:0;opacity:0;pointer-events:none;';
    document.body.appendChild(frame); backend.frame = frame;
    let settled = false; const timer = window.setTimeout(() => finish(false), 30000);
    function finish(ok) { if (settled) return; settled = true; window.clearTimeout(timer); backend.ready = ok; if (!ok) { backend.promise = null; try { frame.remove(); } catch (e) {} } resolve(ok); }
    backend.welcome = finish;
  });
  return backend.promise;
}
function call(type, payload = {}) {
  return new Promise((resolve, reject) => {
    if (!backend.ready || !backend.frame) { reject(new Error('bridge not ready')); return; }
    const id = `h${++backend.seq}_${Date.now()}`;
    const timer = window.setTimeout(() => { backend.pending.delete(id); reject(new Error('bridge timeout')); }, 30000);
    backend.pending.set(id, { resolve, reject, timer });
    backend.frame.contentWindow.postMessage({ source: 'snow-engine-parent', id, type, payload }, new URL(BRIDGE_URL).origin);
  });
}
function setRecordStatus(text) { const el = $('#recordStatus'); if (el) el.textContent = text; }
function setChorusStatus(text) { const el = $('#humanChorusStatus'); if (el) el.textContent = text; }
function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result || '').split(',')[1] || '');
    fr.onerror = () => reject(new Error('read error'));
    fr.readAsDataURL(blob);
  });
}
function b64ToBuffer(b64) {
  const bin = atob(b64); const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}
function normalizeMime(type, name) {
  const raw = String(type || '').trim();
  if (ALLOWED_MIME.test(raw)) return raw;
  const lower = String(name || '').toLowerCase();
  if (raw === 'audio/m4a' || lower.endsWith('.m4a')) return 'audio/x-m4a';
  if (raw === 'audio/x-m4a' || lower.endsWith('.m4a')) return 'audio/x-m4a';
  if (lower.endsWith('.webm')) return 'audio/webm';
  if (lower.endsWith('.ogg') || lower.endsWith('.oga')) return 'audio/ogg';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.mp4')) return 'audio/mp4';
  return '';
}
function stopCurrentPlayback() { if (currentPlayback) { try { currentPlayback.pause(); } catch (e) {} currentPlayback = null; } }
function renderVoices(state) {
  voicesState = state || { total: 0, voices: [] };
  const list = $('#voiceList'); if (!list) return;
  const voices = Array.isArray(voicesState.voices) ? voicesState.voices : [];
  list.textContent = '';
  if (!voices.length) { const p = document.createElement('p'); p.className = 'voiceEmpty'; p.textContent = '还没有人留下声音。你可以是第一段。'; list.appendChild(p); }
  voices.forEach((v) => {
    const row = document.createElement('div'); row.className = 'voiceRow';
    const main = document.createElement('div'); main.className = 'voiceRow__main';
    const name = document.createElement('div'); name.className = 'voiceRow__name'; name.textContent = v.name || '雪客';
    if (v.mine) { const mine = document.createElement('span'); mine.className = 'voiceRow__mine'; mine.textContent = '我的'; name.appendChild(mine); }
    const meta = document.createElement('div'); meta.className = 'voiceRow__meta';
    const dur = Number(v.duration_ms) ? (Number(v.duration_ms) / 1000).toFixed(1) + ' 秒' : '时长未知';
    meta.textContent = dur + ' · ' + (v.created_at ? new Date(Number(v.created_at)).toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' }) : '');
    main.append(name, meta);
    const play = document.createElement('button'); play.type = 'button'; play.className = 'voiceRow__play'; play.textContent = '听';
    play.addEventListener('click', () => {
      stopCurrentPlayback();
      currentPlayback = new Audio(`data:${v.mime};base64,${v.data}`);
      currentPlayback.play().catch(() => setChorusStatus('这段声音暂时放不出来。'));
    });
    row.append(main, play); list.appendChild(row);
  });
  const count = $('#voiceCount'); if (count) count.textContent = voicesState.total + ' 段';
  const chorusBtn = $('#humanChorusBtn'); if (chorusBtn) chorusBtn.disabled = voices.length === 0 || chorusBusy;
  if (!voices.length) setChorusStatus('还没有声音。你可以先留下第一段。');
  else if (!chorusBusy) setChorusStatus(`最近 ${voices.length} 段声音可以一起听。`);
}
function updateSaveButton() {
  const btn = $('#saveBtn'); if (btn) btn.disabled = !bridgeOnline || saving;
}
async function loadVoices() {
  try {
    if (!(await initBridge())) throw new Error('offline');
    bridgeOnline = true;
    renderVoices(await call('choir_voices'));
    updateSaveButton();
  } catch (e) {
    bridgeOnline = false; updateSaveButton();
    setChorusStatus('雪国暂时接不上；录音功能仍可使用。');
  }
}
async function startRecording() {
  if (recordingInProgress()) return;
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { setRecordStatus('这个浏览器不能直接录音，请用“上传音频”。'); return; }
  try {
    stopCurrentPlayback();
    recorderStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/ogg'];
    const mime = candidates.find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
    recorder = mime ? new MediaRecorder(recorderStream, { mimeType: mime }) : new MediaRecorder(recorderStream);
    recorderChunks = []; recordStart = performance.now();
    recorder.ondataavailable = (e) => { if (e.data && e.data.size) recorderChunks.push(e.data); };
    recorder.onstop = finishRecording;
    recorder.start();
    $('#recordBtn').disabled = true; $('#recordStop').hidden = false;
    setRecordStatus('正在录音… 0.0 / 8 秒');
    recTimer = window.setInterval(() => {
      const elapsed = Math.round(performance.now() - recordStart);
      setRecordStatus(`正在录音… ${(elapsed / 1000).toFixed(1)} / 8 秒`);
      if (elapsed >= MAX_RECORD_MS) stopRecording();
    }, 100);
  } catch (e) {
    cleanupRecorder(); $('#recordBtn').disabled = false; $('#recordStop').hidden = true;
    setRecordStatus(e?.name === 'NotAllowedError' ? '麦克风权限没有打开，可以允许权限或改用“上传音频”。' : '麦克风暂时用不了，请改成“上传音频”。');
  }
}
function recordingInProgress() { return !!(recorder && recorder.state !== 'inactive'); }
function stopRecording() { if (recorder && recorder.state !== 'inactive') recorder.stop(); }
function cleanupRecorder() {
  if (recTimer) { window.clearInterval(recTimer); recTimer = null; }
  if (recorderStream) { try { recorderStream.getTracks().forEach((t) => t.stop()); } catch (e) {} recorderStream = null; }
  const stopBtn = $('#recordStop'); if (stopBtn) stopBtn.hidden = true;
  const recBtn = $('#recordBtn'); if (recBtn) recBtn.disabled = false;
}
function finishRecording() {
  const duration = Math.min(MAX_RECORD_MS, Math.max(0, Math.round(performance.now() - recordStart)));
  const mime = recorder?.mimeType || 'audio/webm';
  const chunks = recorderChunks.slice(); recorderChunks = [];
  cleanupRecorder(); recorder = null;
  if (!chunks.length) { setRecordStatus('没有录到声音，再说一次。'); return; }
  const blob = new Blob(chunks, { type: mime });
  if (duration < 300 || blob.size < 500) { setRecordStatus('太短了，再说一次。'); return; }
  if (blob.size > MAX_UPLOAD_BYTES) { setRecordStatus('这段声音太长了，控制在 8 秒以内。'); return; }
  useCandidate(blob, mime, duration);
  setRecordStatus('录好了，先听一遍；满意再留下。');
}
function useCandidate(blob, mime, durationMs) {
  if (recorded && recorded.url) { try { URL.revokeObjectURL(recorded.url); } catch (e) {} }
  const url = URL.createObjectURL(blob);
  recorded = { blob, mime, durationMs: Math.max(0, Math.round(durationMs || 0)), url };
  const preview = $('#audioPreview'); if (preview) { preview.src = url; preview.hidden = false; preview.load(); }
  const saveBtn = $('#saveBtn'); if (saveBtn) { saveBtn.hidden = false; updateSaveButton(); }
  const recBtn = $('#recordBtn'); if (recBtn) recBtn.textContent = '重新录一段';
}
function handleFile(file) {
  if (!file) return;
  if (file.size > MAX_UPLOAD_BYTES) { setRecordStatus('这段音频超过大小限制，请上传 8 秒以内的短音频。'); return; }
  const mime = normalizeMime(file.type, file.name);
  if (!mime) { setRecordStatus('这个文件格式暂时不支持，请换成 webm、ogg、mp4、mp3 或 wav。'); return; }
  const blob = new Blob([file], { type: mime });
  const url = URL.createObjectURL(blob);
  const probe = new Audio(url);
  probe.onloadedmetadata = () => {
    const dur = Number.isFinite(probe.duration) ? Math.round(probe.duration * 1000) : 0;
    if (dur > 12000) { URL.revokeObjectURL(url); setRecordStatus('请上传 12 秒以内的短音频。'); return; }
    useCandidate(blob, mime, dur);
    setRecordStatus('音频已选好，先听一遍；满意再留下。');
  };
  probe.onerror = () => { URL.revokeObjectURL(url); setRecordStatus('这个音频读不出来，换一个文件再试。'); };
  probe.load();
}
async function saveVoice() {
  if (saving || !recorded) { if (!recorded) setRecordStatus('先录一段或上传一段音频。'); return; }
  if (!bridgeOnline) { setRecordStatus('雪国还在连接，等它接通再留下这段声音。'); return; }
  saving = true; updateSaveButton();
  try {
    const b64 = await blobToBase64(recorded.blob);
    if (!b64 || b64.length > 600000) { setRecordStatus('这段声音太大了，换短一点的录音。'); return; }
    if (!(await initBridge())) throw new Error('offline');
    setRecordStatus('正在把这段声音留在雪国…');
    const state = await call('choir_voice_save', { name: $('#voiceName')?.value || '', mime: recorded.mime, duration_ms: recorded.durationMs, data: b64 });
    renderVoices(state);
    setRecordStatus('你的声音已经留在雪国。');
    const saveBtn = $('#saveBtn'); if (saveBtn) saveBtn.hidden = true;
  } catch (e) { lastSaveError = String(e && e.message || e); console.warn('human choir save:', lastSaveError); setRecordStatus(e.message && e.message.includes('BAD_') ? '这段声音没有被接收，请换短一点的录音。' : '这段声音没有送到雪国，再试一次。'); }
  finally { saving = false; updateSaveButton(); }
}
function stopChorusPlayback(message = null) {
  chorusRunId++;
  for (const src of activeSources) { try { src.onended = null; src.stop(); } catch (e) {} }
  activeSources = []; activeEnded = 0; playTotal = 0;
  if (activeMaster) { try { activeMaster.disconnect(); } catch (e) {} activeMaster = null; }
  chorusBusy = false;
  const stopBtn = $('#humanChorusStop'); if (stopBtn) stopBtn.hidden = true;
  const chorusBtn = $('#humanChorusBtn'); if (chorusBtn) chorusBtn.disabled = (voicesState.voices || []).length === 0;
  if (message) setChorusStatus(message);
}
async function playHumanChorus() {
  if (chorusBusy) return;
  const voices = Array.isArray(voicesState.voices) ? voicesState.voices : [];
  if (!voices.length) { setChorusStatus('还没有声音可以先听。'); return; }
  let ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) throw new Error('no audio');
    if (!humAudioCtx) humAudioCtx = new AC(); ctx = humAudioCtx; await ctx.resume();
  } catch (e) { setChorusStatus('这个浏览器没有开启音频。'); return; }
  stopChorusPlayback(null);
  const runId = ++chorusRunId;
  chorusBusy = true; const chorusBtn = $('#humanChorusBtn'), stopBtn = $('#humanChorusStop');
  if (chorusBtn) chorusBtn.disabled = true; if (stopBtn) stopBtn.hidden = false;
  setChorusStatus('正在把最近 ' + voices.length + ' 段声音合在一起…');
  const decoded = [];
  for (const v of voices) {
    try { const buf = await ctx.decodeAudioData(b64ToBuffer(v.data)); decoded.push({ v, buf }); } catch (e) {}
  }
  if (runId !== chorusRunId) return;
  if (!decoded.length) { chorusBusy = false; if (chorusBtn) chorusBtn.disabled = false; if (stopBtn) stopBtn.hidden = true; setChorusStatus('这些声音暂时没能合在一起。'); return; }
  const master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination); activeMaster = master;
  activeEnded = 0; playTotal = decoded.length; activeSources = [];
  const startAt = ctx.currentTime + 0.2;
  const gainValue = Math.min(0.42, 0.9 / Math.sqrt(decoded.length));
  decoded.forEach(({ v, buf }, i) => {
    const src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = 0.99 + (i % 3) * 0.008;
    const gain = ctx.createGain(); gain.gain.setValueAtTime(0.0001, startAt + i * 0.1);
    gain.gain.exponentialRampToValueAtTime(gainValue, startAt + i * 0.1 + 0.2);
    let node = src;
    if (typeof ctx.createStereoPanner === 'function') { const pan = ctx.createStereoPanner(); pan.pan.value = decoded.length > 1 ? (i / (decoded.length - 1)) * 1.2 - 0.6 : 0; src.connect(pan); node = pan; }
    node.connect(gain); gain.connect(master);
    src.onended = () => {
      if (runId !== chorusRunId) return;
      activeEnded++;
      if (activeEnded >= playTotal) {
        chorusBusy = false; if (chorusBtn) chorusBtn.disabled = false; if (stopBtn) stopBtn.hidden = true;
        setChorusStatus('真人合唱完成 · 再点一次可以重听'); activeSources = []; activeMaster = null;
        try { master.disconnect(); } catch (e) {}
      }
    };
    activeSources.push(src); src.start(startAt + i * 0.1);
  });
  setChorusStatus('真人合唱中 · ' + decoded.length + ' 个声音');
}
function boot() {
  $('#recordBtn')?.addEventListener('click', startRecording);
  $('#recordStop')?.addEventListener('click', stopRecording);
  $('#audioFile')?.addEventListener('change', (e) => { handleFile(e.target.files && e.target.files[0]); e.target.value = ''; });
  $('#saveBtn')?.addEventListener('click', saveVoice);
  $('#humanChorusBtn')?.addEventListener('click', playHumanChorus);
  $('#humanChorusStop')?.addEventListener('click', () => stopChorusPlayback('合唱已停下。'));
  window.__HUMAN_CHOIR__ = {
    state: () => ({ voices: voicesState, recorded: !!recorded, saving, chorusBusy, bridgeOnline, lastSaveError }),
    load: loadVoices
  };
  loadVoices();
}
boot();
