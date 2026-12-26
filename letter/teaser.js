const BRIDGE_URL = 'https://mid-monkey-d0ghm6an98f9767bf-1564774246.tcloudbaseapp.com/winter-intro/engine-bridge.html?v=3';
const LETTER_BASE = 'https://mid-monkey-d0ghm6an98f9767bf-1564774246.tcloudbaseapp.com/winter-intro/letter/';
const params = new URLSearchParams(location.search);
document.body.dataset.theme = params.get('theme') === 'light' ? 'light' : 'dark';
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
    const frame = document.createElement('iframe'); frame.src = BRIDGE_URL; frame.title = 'teaser-bridge';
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
    const id = `t${++backend.seq}_${Date.now()}`;
    const timer = window.setTimeout(() => { backend.pending.delete(id); reject(new Error('bridge timeout')); }, 16000);
    backend.pending.set(id, { resolve, reject, timer });
    backend.frame.contentWindow.postMessage({ source: 'snow-engine-parent', id, type, payload }, new URL(BRIDGE_URL).origin);
  });
}
function renderLetter(seal, active) {
  const lineEl = document.querySelector('#teaserLine'), byEl = document.querySelector('#teaserBy'), linkEl = document.querySelector('#teaserLink');
  let line = null, source = '';
  if (seal && Array.isArray(seal.lines) && seal.lines.length) { line = seal.lines[seal.lines.length - 1]; source = 'sealed'; }
  else if (active && Array.isArray(active.lines) && active.lines.length) { line = active.lines[active.lines.length - 1]; source = 'writing'; }
  if (!line) { lineEl.textContent = '雪地上还没有字。去写第一句。'; byEl.textContent = '雪国夜信'; linkEl.href = LETTER_BASE; linkEl.textContent = '去写信 →'; return; }
  lineEl.textContent = line.text || '';
  if (source === 'sealed') { byEl.textContent = `— ${line.name || '雪客'} · 已封存`; linkEl.href = LETTER_BASE + '?seal=' + encodeURIComponent(String(seal.letter_id)); linkEl.textContent = '听这封信 →'; }
  else { byEl.textContent = `— ${line.name || '雪客'} · 还在写`; linkEl.href = LETTER_BASE; linkEl.textContent = '去接一句 →'; }
}
(async () => {
  try {
    if (!(await initBridge())) throw new Error('offline');
    const seal = await call('letter_sealed', { letter_id: 0 });
    let active = null;
    if (!seal || !seal.lines || !seal.lines.length) { try { active = await call('letter_get', {}); active = active && active.active; } catch (e) {} }
    renderLetter(seal, active);
  } catch (e) {
    document.querySelector('#teaserLine').textContent = '雪国夜信暂时没接通。'; document.querySelector('#teaserBy').textContent = '';
  }
})();
