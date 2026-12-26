const BRIDGE_URL = 'https://mid-monkey-d0ghm6an98f9767bf-1564774246.tcloudbaseapp.com/winter-intro/engine-bridge.html?v=3';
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
    const frame = document.createElement('iframe'); frame.src = BRIDGE_URL; frame.title = 'archive-bridge';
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
    const id = `a${++backend.seq}_${Date.now()}`;
    const timer = window.setTimeout(() => { backend.pending.delete(id); reject(new Error('bridge timeout')); }, 16000);
    backend.pending.set(id, { resolve, reject, timer });
    backend.frame.contentWindow.postMessage({ source: 'snow-engine-parent', id, type, payload }, new URL(BRIDGE_URL).origin);
  });
}
function fmtDate(ms) {
  if (!ms) return '';
  return new Date(Number(ms)).toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Shanghai' });
}
function noText(s) { return document.createTextNode(String(s == null ? '' : s)); }
function announce(retry) {
  const list = document.querySelector('#archiveList'), stats = document.querySelector('#archiveStats');
  if (stats) stats.textContent = '';
  if (!list) return;
  list.textContent = '';
  const box = document.createElement('div'); box.className = 'archive__empty';
  const p = document.createElement('p'); p.textContent = '雪还没有合上第一封信。'; box.appendChild(p);
  const a = document.createElement('a'); a.href = './'; a.textContent = '去写第一封 →'; box.appendChild(a);
  list.appendChild(box);
  if (retry) window.setTimeout(() => loadArchive(), 6000);
}
function renderArchive(items) {
  const list = document.querySelector('#archiveList'), stats = document.querySelector('#archiveStats');
  if (!Array.isArray(items) || !items.length) { announce(false); return; }
  let lineTotal = 0, printTotal = 0;
  items.forEach(l => { lineTotal += Number(l.line_count) || (Array.isArray(l.lines) ? l.lines.length : 0); printTotal += Number(l.prints_total) || 0; });
  if (stats) stats.textContent = `已封存 ${items.length} 封 · ${lineTotal} 句 · ${printTotal} 枚雪印`;
  if (!list) return;
  list.textContent = '';
  items.forEach((letter) => {
    const lines = Array.isArray(letter.lines) ? letter.lines : [];
    const last = lines[lines.length - 1] || {};
    const a = document.createElement('a'); a.className = 'letterCard'; a.href = './?seal=' + encodeURIComponent(String(letter.letter_id || ''));
    const top = document.createElement('div'); top.className = 'letterCard__top';
    const no = document.createElement('span'); no.textContent = 'NO. ' + String(letter.letter_id || 0).padStart(3, '0');
    const date = document.createElement('span'); date.textContent = fmtDate(letter.sealed_at);
    top.append(no, date);
    const title = document.createElement('h2'); title.className = 'letterCard__title'; title.textContent = letter.title || '给 WINTER 的信';
    const quote = document.createElement('p'); quote.className = 'letterCard__quote'; quote.textContent = last.text || '（无句）';
    const by = document.createElement('p'); by.className = 'letterCard__by'; by.textContent = last.name ? '— ' + last.name : '';
    const foot = document.createElement('div'); foot.className = 'letterCard__foot';
    const count = document.createElement('span'); count.textContent = `${Number(letter.line_count) || lines.length} 句 · 雪印 ${Number(letter.prints_total) || 0}`;
    const go = document.createElement('span'); go.className = 'letterCard__go'; go.textContent = '听这封信 →';
    foot.append(count, go);
    a.append(top, title, quote, by, foot); list.appendChild(a);
  });
}
async function loadArchive() {
  try {
    if (!(await initBridge())) { announce(true); return; }
    const items = await call('letter_archive', { limit: 200 });
    renderArchive(items);
  } catch (e) { announce(true); }
}
loadArchive();
