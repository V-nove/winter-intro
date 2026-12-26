const BRIDGE_URL = 'https://mid-monkey-d0ghm6an98f9767bf-1564774246.tcloudbaseapp.com/winter-intro/engine-bridge.html?v=4';
const COLORS = [
  { label: '雪蓝', hex: '#9bd4f2' },
  { label: '暖金', hex: '#ffd28f' },
  { label: '粉', hex: '#ffadc7' }
];
const $ = (s) => document.querySelector(s);
const backend = { frame: null, ready: false, promise: null, welcome: null, pending: new Map(), seq: 0 };
let supportState = { total: 0, colors: [0, 0, 0], mine: null, lights: [] };
let selectedColor = 0;
let busy = false;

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
    const frame = document.createElement('iframe'); frame.src = BRIDGE_URL; frame.title = 'support-bridge';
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
    const id = `s${++backend.seq}_${Date.now()}`;
    const timer = window.setTimeout(() => { backend.pending.delete(id); reject(new Error('bridge timeout')); }, 16000);
    backend.pending.set(id, { resolve, reject, timer });
    backend.frame.contentWindow.postMessage({ source: 'snow-engine-parent', id, type, payload }, new URL(BRIDGE_URL).origin);
  });
}
function setStatus(text) { const el = $('#lightStatus'); if (el) el.textContent = text; }
function hashPos(id) {
  const n1 = parseInt(String(id).slice(0, 8), 16) || 0;
  const n2 = parseInt(String(id).slice(8, 16), 16) || 0;
  return { left: 7 + (n1 % 1000) / 1000 * 86, top: 8 + (n2 % 1000) / 1000 * 78 };
}
function setSelectedColor(color) {
  selectedColor = color;
  document.querySelectorAll('.colorPick').forEach((btn) => {
    const on = Number(btn.dataset.color) === color;
    btn.classList.toggle('is-on', on); btn.setAttribute('aria-pressed', String(on));
  });
}
function render(state) {
  supportState = state || { total: 0, colors: [0, 0, 0], mine: null, lights: [] };
  const sky = $('#lightSky'); if (sky) {
    sky.textContent = '';
    (Array.isArray(supportState.lights) ? supportState.lights : []).forEach((light) => {
      const p = hashPos(light.id);
      const el = document.createElement('span');
      el.className = 'supportLight' + (light.mine ? ' is-mine' : '');
      el.style.left = p.left.toFixed(2) + '%'; el.style.top = p.top.toFixed(2) + '%';
      el.style.setProperty('--c', COLORS[Number(light.color) % 3].hex);
      el.style.setProperty('--d', ((parseInt(String(light.id).slice(0, 4), 16) || 0) % 40) / 10 + 's');
      sky.appendChild(el);
    });
  }
  const empty = $('#lightEmpty'); if (empty) empty.hidden = supportState.total > 0;
  const total = $('#lightTotal'); if (total) total.textContent = supportState.total + ' 盏' + (supportState.total > supportState.lights.length ? `（显示最近 ${supportState.lights.length} 盏）` : '');
  const stats = $('#lightColorStats');
  if (stats) stats.textContent = `雪蓝 ${supportState.colors[0]} · 暖金 ${supportState.colors[1]} · 粉 ${supportState.colors[2]}`;
  if (supportState.mine) setSelectedColor(Number(supportState.mine.color) || 0);
  const btn = $('#lightBtn');
  if (btn) btn.textContent = supportState.mine ? '换一盏颜色' : '点亮我的应援灯';
  if (!busy) setStatus(supportState.mine ? '你的灯已经亮了。' : '选择灯色，点亮一盏。');
}
async function loadState() {
  const btn = $('#lightBtn'); if (btn) btn.disabled = true;
  try {
    if (!(await initBridge())) throw new Error('bridge offline');
    render(await call('support_state'));
    if (btn) btn.disabled = false;
  } catch (e) { setStatus('雪国灯海暂时没接通，等一会儿再试。'); if (btn) btn.disabled = false; }
}
async function lightMine() {
  if (busy) return;
  busy = true; const btn = $('#lightBtn'); if (btn) btn.disabled = true;
  try {
    if (!(await initBridge())) throw new Error('bridge offline');
    const state = await call('support_light', { color: selectedColor });
    busy = false; render(state); setStatus('你的应援灯亮了。');
  } catch (e) { busy = false; setStatus('这盏灯没点亮，再试一次。'); }
  finally { busy = false; if (btn) btn.disabled = false; }
}
function boot() {
  const bootBtn = $('#lightBtn'); if (bootBtn) bootBtn.disabled = true;
  document.querySelectorAll('.colorPick').forEach((btn) => btn.addEventListener('click', () => { setSelectedColor(Number(btn.dataset.color) || 0); if (!busy) setStatus('选中了' + COLORS[selectedColor].label + '。'); }));
  $('#lightBtn')?.addEventListener('click', lightMine);
  window.__SUPPORT_LIGHTS__ = {
    state: () => supportState,
    load: loadState,
    light: lightMine,
    setColor: setSelectedColor
  };
  loadState();
}
boot();
