/* WINTERLAND · 雪国机芯 — 程序 01：守夜灯
   碎雪粒子：光（灯）、人（持灯者）、字（留言）、声（灯色）、时（日期）
   雪律：对粒子做筛选 → 响应。机器写进公共雪国，所有来访者的灯场一起执行。
*/
(() => {
  'use strict';

  const PROGRAM = 'lantern';
  const MAX_LAWS = 8;
  const STORAGE_KEY = 'winterland-machine-lantern-laws-v1';
  const DEFAULT_LAWS = [
    { when: 'lit', then: 'brighten' },
    { when: 'total', n: 1, then: 'gather' }
  ];
  const WHEN_LABEL = {
    all: '所有灯', lit: '今夜已亮', unlit: '今夜未亮', old: '亮灯满 N 天',
    streak: '连续 N 晚', has_text: '留过字', total: '总灯数 ≥ N', date: '日期是'
  };
  const THEN_LABEL = {
    brighten: '点亮', dim: '压暗', lean: '偏转', gather: '聚成雪花',
    form0101: '聚成 0101', snow: '落雪', chime: '响一声'
  };
  const WHEN_LIST = ['all', 'lit', 'unlit', 'old', 'streak', 'has_text', 'total', 'date'];
  const THEN_LIST = ['brighten', 'dim', 'lean', 'gather', 'form0101', 'snow', 'chime'];

  let laws = DEFAULT_LAWS.map((l) => ({ ...l }));
  let lawMeta = null;
  let saving = false, saveTimer = 0, dirtyUntil = 0, lastFireSig = '';
  let audioCtx = null;
  let lastRemoteFetch = 0;
  let polling = 0;
  let booted = false;
  let currentOpen = false;

  const $ = (sel, root = document) => root.querySelector(sel);
  const host = () => window.WinterMachineHost;

  function cleanLaws(raw) {
    if (!Array.isArray(raw)) return null;
    const out = [];
    for (const r of raw.slice(0, MAX_LAWS)) {
      if (!r || typeof r !== 'object') return null;
      const when = String(r.when || '');
      const then = String(r.then || '');
      if (!WHEN_LABEL[when] || !THEN_LABEL[then]) return null;
      const o = { when, then };
      if (when === 'old' || when === 'streak' || when === 'total') {
        const n = Number(r.n);
        if (!Number.isFinite(n)) return null;
        o.n = Math.max(1, Math.min(99, Math.round(n)));
      }
      if (when === 'date') {
        const d = String(r.date || '01-01');
        if (!/^\d{2}-\d{2}$/.test(d)) return null;
        o.date = d;
      }
      out.push(o);
    }
    return out;
  }
  function lawDefaultsForWhen(when) {
    if (when === 'old' || when === 'streak' || when === 'total') return 3;
    if (when === 'date') return '01-01';
    return null;
  }
  function normalizeLaw(law) {
    const when = WHEN_LABEL[law.when] ? law.when : 'all';
    const then = THEN_LABEL[law.then] ? law.then : 'brighten';
    const o = { when, then };
    if (when === 'old' || when === 'streak' || when === 'total') o.n = Math.max(1, Math.min(99, Number(law.n) || 3));
    if (when === 'date') o.date = /^\d{2}-\d{2}$/.test(String(law.date || '')) ? law.date : '01-01';
    return o;
  }
  function loadLocal() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      const clean = cleanLaws(raw);
      if (clean && clean.length) laws = clean;
    } catch (e) { /* keep defaults */ }
  }
  function storeLocal() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(laws)); } catch (e) { /* ignore */ }
  }

  /* ---------- particle / law runtime ---------- */
  function matchLamp(law, l) {
    switch (law.when) {
      case 'all': return true;
      case 'lit': return l.litToday === true;
      case 'unlit': return l.litToday !== true;
      case 'old': return (Number(l.light_days) || 0) >= (law.n || 3);
      case 'streak': return (Number(l.streak) || 0) >= (law.n || 3);
      case 'has_text': return String(l.message || '').trim().length > 0;
      default: return false;
    }
  }
  function lastTs(lamps) {
    // signature for one-shot reactions; no repeated snow/chime on every lantern poll
    return lamps.length + ':' + (lawMeta && lawMeta.updated_at ? lawMeta.updated_at : '');
  }
  function shapeLanterns(list, meta) {
    const snap = meta || {};
    const out = (Array.isArray(list) ? list : []).map((l) => ({ ...l }));
    let event = snap.event || '';
    const fired = [];
    const sig = [];
    for (const raw of laws) {
      const law = normalizeLaw(raw);
      let matched = [];
      if (law.when === 'total') matched = out.length >= (law.n || 1) ? out : [];
      else if (law.when === 'date') matched = String(snap.day || '').endsWith(law.date || '') ? out : [];
      else matched = out.filter((l) => matchLamp(law, l));
      if (!matched.length) continue;
      sig.push(law.when + '>' + law.then);
      if (law.then === 'brighten') {
        for (const l of matched) { l.litToday = true; l.light_days = Math.max(1, Number(l.light_days) || 0); }
      } else if (law.then === 'dim') {
        for (const l of matched) l.litToday = false;
      } else if (law.then === 'lean') {
        const a = 0.16, cs = Math.cos(a), sn = Math.sin(a);
        for (const l of matched) {
          const x = Number(l.x) || 0, z = Number(l.z) || 0;
          l.x = x * cs - z * sn;
          l.z = x * sn + z * cs;
          l.y = (Number(l.y) || 0) + 0.35;
        }
      } else if (law.then === 'gather') {
        // natural 0101 keeps priority on her birthday; otherwise the machine folds a snowflake
        if (event !== '0101') event = 'snowflake';
      } else if (law.then === 'form0101') {
        event = '0101';
      } else if (law.then === 'snow') {
        fired.push('snow');
      } else if (law.then === 'chime') {
        fired.push('chime');
      }
    }
    const fireSig = (lawMeta && lawMeta.updated_at ? lawMeta.updated_at : 'local') + '|' + sig.join('|') + '|' + (snap.day || '');
    if (fired.length && fireSig !== lastFireSig) {
      lastFireSig = fireSig;
      const f = fired.slice();
      setTimeout(() => { if (f.includes('snow')) { try { host().shakeSnow(); } catch (e) {} } if (f.includes('chime')) playChime(); }, 0);
    }
    return { lanterns: out, event };
  }
  window.WinterMachine = { shape: shapeLanterns };

  /* ---------- sound for 'chime' laws ---------- */
  function ensureAudio() {
    if (audioCtx) { if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {}); return audioCtx; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    } catch (e) { audioCtx = null; }
    return audioCtx;
  }
  function playChime() {
    const ctx = ensureAudio(); if (!ctx || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.045, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
      osc.connect(g); g.connect(ctx.destination); osc.start(now); osc.stop(now + 1.7);
    } catch (e) { /* ignore */ }
  }

  /* ---------- machine console UI ---------- */
  let root, panel, statusEl, lawsEl, lawCountEl, addBtn, openBtn;
  const readouts = {};
  function injectUI() {
    if (document.getElementById('machineRoot')) return;
    const wrap = document.createElement('div');
    wrap.className = 'machine'; wrap.id = 'machineRoot'; wrap.hidden = true;
    wrap.innerHTML = `
      <div class="machine__scrim" data-machine-close></div>
      <aside class="machine__panel" role="dialog" aria-modal="true" aria-label="雪国机芯 · 守夜灯">
        <div class="machine__head">
          <div>
            <p class="machine__eyebrow">SNOW ENGINE // PUBLIC PROGRAM</p>
            <h2>雪国机芯</h2>
          </div>
          <button class="machine__close" type="button" data-machine-close aria-label="关闭机芯">×</button>
        </div>
        <div class="machine__program">
          <span class="machine__program-no">PROGRAM 01</span>
          <div><b>守夜灯</b><small>光 · 人 · 字 · 声 · 时 的公共机芯程序</small></div>
          <span class="machine__live"><i></i>LIVE</span>
        </div>
        <div class="machine__readouts">
          <div class="machine__readout"><span>光 / LIGHT</span><b data-m="light">—</b></div>
          <div class="machine__readout"><span>人 / PERSON</span><b data-m="person">—</b></div>
          <div class="machine__readout"><span>字 / TEXT</span><b data-m="text">—</b></div>
          <div class="machine__readout"><span>声 / TONE</span><b data-m="sound">—</b></div>
          <div class="machine__readout"><span>时 / DAY</span><b data-m="time">—</b></div>
        </div>
        <div class="machine__section-head"><span>雪律 / SNOW LAWS</span><span id="machineLawCount">0 / 8</span></div>
        <div class="machine__laws" id="machineLaws"></div>
        <button class="machine__add" id="machineAddLaw" type="button">＋ 再加一条雪律</button>
        <div class="machine__foot">
          <p class="machine__status" id="machineStatus">正在接入公共机芯…</p>
          <p class="machine__note">这些雪律不只改你的屏幕：写进公共机芯后，所有来访者的守夜灯都会照它运行。规则自上而下执行。</p>
        </div>
      </aside>`;
    document.body.appendChild(wrap);
    root = wrap; panel = $('.machine__panel', wrap); statusEl = $('#machineStatus', wrap); lawsEl = $('#machineLaws', wrap); lawCountEl = $('#machineLawCount', wrap); addBtn = $('#machineAddLaw', wrap);
    for (const el of wrap.querySelectorAll('[data-m]')) readouts[el.dataset.m] = el;
    wrap.addEventListener('click', (e) => { if (e.target.closest('[data-machine-close]')) close(); });
    addBtn.addEventListener('click', () => {
      if (laws.length >= MAX_LAWS) { setStatus('最多八条雪律。', true); return; }
      laws.push({ when: 'old', n: 3, then: 'lean' });
      afterLocalEdit();
    });
  }
  function setStatus(text, warn) {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.classList.toggle('is-warn', !!warn);
  }
  function makeSelect(values, labels, current, cls) {
    const sel = document.createElement('select');
    sel.className = cls || '';
    for (const v of values) {
      const o = document.createElement('option'); o.value = v; o.textContent = labels[v]; sel.appendChild(o);
    }
    sel.value = current;
    return sel;
  }
  function renderLaws() {
    if (!lawsEl) return;
    lawsEl.textContent = '';
    laws.forEach((raw, i) => {
      const law = normalizeLaw(raw); laws[i] = law;
      const row = document.createElement('div'); row.className = 'mLaw';
      const no = document.createElement('span'); no.className = 'mLaw__no'; no.textContent = String(i + 1).padStart(2, '0');
      const body = document.createElement('div'); body.className = 'mLaw__body';
      const l1 = document.createElement('div'); l1.className = 'mLaw__line';
      l1.append(text('当'));
      const whenSel = makeSelect(WHEN_LIST, WHEN_LABEL, law.when, 'mLaw__when');
      l1.append(whenSel);
      if (law.when === 'old' || law.when === 'streak' || law.when === 'total') {
        const num = document.createElement('label'); num.className = 'mLaw__num';
        num.append(text('N'));
        const inp = document.createElement('input'); inp.type = 'number'; inp.min = '1'; inp.max = '99'; inp.value = String(law.n || 3);
        inp.addEventListener('change', () => { law.n = Math.max(1, Math.min(99, Number(inp.value) || 3)); afterLocalEdit(false); });
        num.append(inp); l1.append(num);
      }
      if (law.when === 'date') {
        const inp = document.createElement('input'); inp.type = 'text'; inp.maxLength = 5; inp.className = 'mLaw__date'; inp.placeholder = '01-01'; inp.value = law.date || '01-01';
        inp.addEventListener('change', () => {
          const v = String(inp.value || '').trim();
          if (!/^\d{2}-\d{2}$/.test(v)) { inp.value = law.date || '01-01'; return; }
          law.date = v; afterLocalEdit(false);
        });
        l1.append(inp);
      }
      const l2 = document.createElement('div'); l2.className = 'mLaw__line';
      l2.append(text('→'));
      const thenSel = makeSelect(THEN_LIST, THEN_LABEL, law.then, 'mLaw__then');
      l2.append(thenSel);
      const tools = document.createElement('span'); tools.className = 'mLaw__tools';
      const up = document.createElement('button'); up.type = 'button'; up.title = '上移'; up.textContent = '↑'; up.disabled = i === 0;
      const down = document.createElement('button'); down.type = 'button'; down.title = '下移'; down.textContent = '↓'; down.disabled = i === laws.length - 1;
      const del = document.createElement('button'); del.type = 'button'; del.title = '删除'; del.textContent = '×';
      tools.append(up, down, del); l2.append(tools);
      up.addEventListener('click', () => { if (i > 0) { [laws[i - 1], laws[i]] = [laws[i], laws[i - 1]]; afterLocalEdit(); } });
      down.addEventListener('click', () => { if (i < laws.length - 1) { [laws[i + 1], laws[i]] = [laws[i], laws[i + 1]]; afterLocalEdit(); } });
      del.addEventListener('click', () => { laws.splice(i, 1); afterLocalEdit(); });
      whenSel.addEventListener('change', () => {
        law.when = whenSel.value;
        if (law.when === 'old' || law.when === 'streak' || law.when === 'total') { law.n = law.n || 3; delete law.date; }
        else if (law.when === 'date') { law.date = law.date || '01-01'; delete law.n; }
        else { delete law.n; delete law.date; }
        afterLocalEdit();
      });
      thenSel.addEventListener('change', () => { law.then = thenSel.value; afterLocalEdit(false); });
      body.append(l1, l2); row.append(no, body); lawsEl.appendChild(row);
    });
    if (lawCountEl) lawCountEl.textContent = `${laws.length} / ${MAX_LAWS}`;
    if (addBtn) addBtn.disabled = laws.length >= MAX_LAWS;
  }
  function text(s) { const el = document.createElement('span'); el.textContent = s; return el; }

  function currentLawsSnapshot() { return laws.map((l) => normalizeLaw(l)); }
  function afterLocalEdit(rerender = true) {
    laws = currentLawsSnapshot();
    dirtyUntil = performance.now() + 2500;
    lastFireSig = '';
    storeLocal();
    if (rerender) renderLaws(); else renderLaws();
    applyToWorld();
    scheduleSave();
  }
  function applyToWorld() {
    try { if (host()) host().apply(); } catch (e) { console.warn('[machine] apply', e); }
    refreshReadouts();
  }
  function refreshReadouts() {
    try {
      const h = host(); if (!h) return;
      const s = h.getSnapshot();
      const lamps = Array.isArray(s.lamps) ? s.lamps : [];
      const tones = new Set(lamps.map((l) => Number(l.tone) || 0));
      if (readouts.light) readouts.light.textContent = String(lamps.length);
      if (readouts.person) readouts.person.textContent = String(lamps.length);
      if (readouts.text) readouts.text.textContent = String(lamps.filter((l) => String(l.message || '').trim()).length);
      if (readouts.sound) readouts.sound.textContent = `${tones.size}`;
      if (readouts.time) { readouts.time.textContent = s.day ? String(s.day).slice(5) : '—'; readouts.time.title = s.day || ''; }
    } catch (e) { /* ignore */ }
  }

  /* ---------- shared laws (CloudBase, same machine program) ---------- */
  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveLaws, 480);
  }
  async function saveLaws() {
    if (saving) { scheduleSave(); return; }
    const h = host();
    if (!h || typeof h.saveLaws !== 'function') { setStatus('本地试演 · 公共机芯暂未接通', true); return; }
    saving = true;
    setStatus('正在写入公共机芯…');
    try {
      const snap = currentLawsSnapshot();
      const res = await h.saveLaws(PROGRAM, snap);
      if (res && Array.isArray(res.laws)) {
        const clean = cleanLaws(res.laws);
        if (clean && JSON.stringify(clean) !== JSON.stringify(laws) && performance.now() >= dirtyUntil) {
          laws = clean; renderLaws(); applyToWorld();
        }
        lawMeta = res;
        dirtyUntil = 0;
        setStatus('已写入公共机芯 · 所有来访者同步');
      } else {
        setStatus('本地试演 · 未连上公共机芯', true);
      }
    } catch (e) {
      console.warn('[machine] save laws', e);
      setStatus('本地试演 · 公共机芯暂时没接上', true);
    } finally { saving = false; }
  }
  async function pullRemoteLaws(initial) {
    const h = host();
    if (!h || typeof h.getLaws !== 'function') { if (initial) setStatus('本地试演 · 公共机芯暂未接通', true); return; }
    lastRemoteFetch = performance.now();
    try {
      const res = await h.getLaws(PROGRAM);
      const clean = cleanLaws(res && res.laws);
      if (!clean) { if (initial) setStatus('本地试演 · 程序还没有公共雪律', true); return; }
      lawMeta = res;
      if (!saving && performance.now() >= dirtyUntil && JSON.stringify(clean) !== JSON.stringify(laws)) {
        laws = clean; renderLaws(); applyToWorld();
      }
      if (!initial) setStatus('公共雪律已同步');
      else setStatus('公共雪律已同步 · 所有来访者看到同一套规则');
    } catch (e) {
      console.warn('[machine] get laws', e);
      if (initial) setStatus('本地试演 · 公共机芯暂未接通', true);
    }
  }

  /* ---------- open / boot ---------- */
  function open() {
    if (!root) injectUI();
    ensureAudio();
    root.hidden = false;
    currentOpen = true;
    requestAnimationFrame(() => root.classList.add('is-open'));
    renderLaws(); refreshReadouts(); pullRemoteLaws(false);
    if (location.hash === '#machine') { /* already here */ }
  }
  function close() {
    if (!root) return;
    currentOpen = false;
    root.classList.remove('is-open');
    setTimeout(() => { if (!currentOpen && root) root.hidden = true; }, 320);
  }
  function bindEntry() {
    const entry = document.querySelector('.world__engine');
    if (entry) entry.addEventListener('click', (e) => { e.preventDefault(); open(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && currentOpen) close(); });
    window.addEventListener('winter-lanterns-changed', () => { refreshReadouts(); });
    window.addEventListener('hashchange', () => { if (location.hash === '#machine') open(); });
  }
  function boot() {
    if (booted) return;
    booted = true;
    injectUI(); loadLocal(); bindEntry();
    if (!host()) {
      let tries = 0;
      const t = setInterval(() => {
        tries++;
        if (host() || tries > 60) { clearInterval(t); if (host()) pullRemoteLaws(true); }
      }, 100);
      setTimeout(() => { window.WinterMachine = { shape: shapeLanterns }; }, 0);
    } else {
      pullRemoteLaws(true);
    }
    // install immediate host hook even if the backend takes a moment
    window.WinterMachine = { shape: shapeLanterns };
    // schedule first apply after app.js has had a chance to register worldApi
    setTimeout(() => { try { if (host()) host().apply(); } catch (e) {} }, 800);
    polling = setInterval(() => {
      if (document.hidden) return;
      refreshReadouts();
      if (performance.now() - lastRemoteFetch > 8000 && performance.now() >= dirtyUntil) pullRemoteLaws(false);
    }, 3200);
    if (location.hash === '#machine') open();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
