import { createSnowEngineScene } from './engine-scene.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const ENV = 'mid-monkey-d0ghm6an98f9767bf';
const REGION = 'ap-shanghai';
const KEY = 'eyJhbGciOiJSUzI1NiIsImtpZCI6ImFhODU1NWU2LWMzZjMtNDdjNi1hNDI3LTdiNzA0NDNlMGJiZCJ9.eyJpc3MiOiJodHRwczovL21pZC1tb25rZXktZDBnaG02YW45OGY5NzY3YmYuYXAtc2hhbmdoYWkudGNiLWFwaS50ZW5jZW50Y2xvdWRhcGkuY29tIiwic3ViIjoiYW5vbiIsImF1ZCI6Im1pZC1tb25rZXktZDBnaG02YW45OGY5NzY3YmYiLCJleHAiOjQxMDE4MTAxNzAsImlhdCI6MTc5ODEyNjk3MCwibm9uY2UiOiJTQjBTZzlaTVM2YW41SjM5b0hzMUlRIiwiYXRfaGFzaCI6IlNCMFNnOVpNUzZhbjVKMzlvSHMxSVEiLCJuYW1lIjoiQW5vbnltb3VzIiwic2NvcGUiOiJhbm9ueW1vdXMiLCJwcm9qZWN0X2lkIjoibWlkLW1vbmtleS1kMGdobTZhbjk4Zjk3NjdiZiIsIm1ldGEiOnsicGxhdGZvcm0iOiJQdWJsaXNoYWJsZUtleSJ9LCJyb2xlIjoiYW5vbiIsImlzX2Fub255bW91cyI6dHJ1ZSwiYXBwX21ldGFkYXRhIjp7InByb3ZpZGVyIjoiYW5vbnltb3VzIiwicHJvdmlkZXJzIjpbImFub255bW91cyJdfSwidXNlcl9tZXRhZGF0YSI6eyJuYW1lIjoiQW5vbnltb3VzIn0sInVzZXJfdHlwZSI6IiIsImNsaWVudF90eXBlIjoiY2xpZW50X3VzZXIiLCJpc19zeXN0ZW1fYWRtaW4iOmZhbHNlfQ.kGy4jCR4epCAI2R8PJeWJrCkX34AwCu53boqTVDKcBbf2TZRidjd7Oq6NMG-IOjzod2IKEghNrQm57pvvHVPolYjpomG05J0VvCqJDquWV-JgkVUGrgqfQKvcK2eOdgCsnvOIlzSWoLPJ4aWvBbQURcYUc26E9VhjmARnMhncB_DWAo0HGXhphwuIpuHotY_E7NsRMWZIIYjTNE3jxa2g-isMjWSo4O2-qQ_trlr6WkOIF5FytRgUzdm1222EWMiAAF_2WJLOklu43PB7iWU49kiZmtJdCz0Wf54OyBooPthbtneDZO9KLEO9q7n2OLlv7DpGquC1bJ6kOA3Wn3_2A';
const MIRROR = /(^|\.)github\.io$/i.test(location.hostname);
const BRIDGE_URL = 'https://mid-monkey-d0ghm6an98f9767bf-1564774246.tcloudbaseapp.com/winter-intro/engine-bridge.html';
const POLL_MS = 1300;
const HUE_COLORS = ['#ffd08f', '#a9d8ff', '#ffa9c4'];
const DEFAULT_RULE = { trigger: 'signal', cond: 'always', action: 'lean', threshold: 3 };
const SEEDS = [
  { lamp_id: 'seed:engine:1', name: '初雪·壹', hue: 2, is_seed: true, mine: false, signal_seq: 0, signal_count: 0, last_signal_at: 0, created_at: 1,
    rules: [{ trigger: 'signal', cond: 'always', action: 'lean', threshold: 3 }, { trigger: 'gift', cond: 'always', action: 'brighten', threshold: 3 }] },
  { lamp_id: 'seed:engine:2', name: '初雪·贰', hue: 1, is_seed: true, mine: false, signal_seq: 0, signal_count: 0, last_signal_at: 0, created_at: 2,
    rules: [{ trigger: 'signal', cond: 'first_time', action: 'snow', threshold: 3 }, { trigger: 'gift', cond: 'always', action: 'snow', threshold: 3 }] },
  { lamp_id: 'seed:engine:3', name: '初雪·叁', hue: 0, is_seed: true, mine: false, signal_seq: 0, signal_count: 0, last_signal_at: 0, created_at: 3,
    rules: [{ trigger: 'signal', cond: 'many', action: 'brighten', threshold: 3 }, { trigger: 'gift', cond: 'always', action: 'lean', threshold: 3 }] },
  { lamp_id: 'seed:engine:4', name: '初雪·肆', hue: 1, is_seed: true, mine: false, signal_seq: 0, signal_count: 0, last_signal_at: 0, created_at: 4,
    rules: [{ trigger: 'signal', cond: 'many', action: 'gather', threshold: 5 }] }
];

const app = $('#app');
const canvas = $('#engineCanvas');
const audio = { ctx: null, master: null, pad: [], on: false };
let scene = null;
let backend = { mode: 'loading', db: null, bridgeReady: false, bridgeFrame: null, bridgePromise: null, bridgePending: new Map(), bridgeSeq: 0 };
let world = null;
let myLamp = null;
let myRules = [];
let editIndex = -1;          // -1 = editing a new rule; 0..2 = editing myRules[index]
let draft = { ...DEFAULT_RULE };
let hueSel = 0;
let dirtyRule = false;
let busy = false;
let polling = false;
let pollTimer = 0;
let knownSeq = new Map();
let lastLawSig = '';
let toastTimer = 0;
let localId = 'local:me';
let localName = '雪客·LOCAL';
let localSeq = 0;

function clampHue(v) { const n = Number(v); return Number.isFinite(n) ? Math.max(0, Math.min(2, Math.round(n))) : 0; }
function normalizeRule(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const trigger = ['signal', 'gift'].includes(r.trigger) ? r.trigger : 'signal';
  const cond = ['always', 'first_time', 'many', 'mine'].includes(r.cond) ? r.cond : 'always';
  const action = ['lean', 'snow', 'brighten', 'pulse', 'gather'].includes(r.action) ? r.action : 'lean';
  const t = Math.max(2, Math.min(99, Math.round(Number(r.threshold) || 3)));
  return { trigger, cond, action, threshold: t };
}
function rulesOf(lamp) {
  if (!lamp) return [];
  const arr = Array.isArray(lamp.rules) ? lamp.rules : (lamp.rule ? [lamp.rule] : []);
  return arr.slice(0, 3).map(normalizeRule);
}
function cloneRule(r) { return { ...normalizeRule(r) }; }
function triggerText(t) { return t === 'gift' ? '有人回应我的灯' : '有人点亮一盏灯'; }
function conditionText(r) {
  if (r.cond === 'first_time') return '那人第一次来';
  if (r.cond === 'mine') return `我的灯已亮 ≥ ${r.threshold} 次`;
  if (r.cond === 'many') return `今夜已亮 ≥ ${r.threshold} 次`;
  return '总是';
}
function actionText(action) {
  return {
    lean: '我的灯，向他偏一下',
    snow: '我为他，落一场雪',
    brighten: '把光，借给他一点',
    pulse: '所有灯，一起应一声',
    gather: '所有灯，结成一片雪花'
  }[action] || '我的灯，向他偏一下';
}
function sentenceOf(rule) {
  const r = normalizeRule(rule);
  return `当${triggerText(r.trigger)}，若 ${conditionText(r)}，${actionText(r.action)}。`;
}
function ruleLines(rule) {
  const r = normalizeRule(rule);
  return `当  ${triggerText(r.trigger)}\n若  ${conditionText(r)}\n那么  ${actionText(r.action)}`;
}
function hueName(i) { return ['暖金', '霜蓝', '雪粉'][clampHue(i)]; }
function todayStr() { return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' }); }

// ---------------------------------------------------------------- toast & sound

function showToast(text, ms = 4200) {
  const el = $('#eventToast');
  if (!el) return;
  el.textContent = text;
  el.classList.remove('is-visible');
  void el.offsetWidth;
  el.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove('is-visible'), ms);
}

function setSync(kind) {
  const el = $('#syncState');
  if (!el) return;
  el.dataset.state = kind;
  el.textContent = {
    online: '已接上雪国 · 实时同步中',
    connecting: '正在听雪…',
    offline: '离线 · 只在本机',
    retry: '信号有雪 · 正在重试'
  }[kind] || '正在听雪…';
}

function setSound(on) {
  audio.on = !!on;
  const btn = $('#soundToggle');
  if (btn) {
    btn.classList.toggle('is-on', audio.on);
    btn.setAttribute('aria-pressed', String(audio.on));
    btn.textContent = audio.on ? '声 · 开' : '声';
  }
  if (audio.ctx && audio.master) {
    const t = audio.ctx.currentTime;
    audio.master.gain.cancelScheduledValues(t);
    audio.master.gain.setTargetAtTime(audio.on ? 0.8 : 0, t, 0.18);
  }
}

function ensureAudio() {
  if (audio.ctx) { if (audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {}); return true; }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return false;
  try {
    const ctx = new Ctx();
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 520;
    filter.connect(master);
    const pads = [[73.42, 0.012], [110, 0.009], [146.83, 0.006], [174.61, 0.004]].map(([freq, gain]) => {
      const osc = ctx.createOscillator(); const g = ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = freq; g.gain.value = gain;
      osc.connect(g); g.connect(filter); osc.start();
      return { osc, g };
    });
    audio.ctx = ctx; audio.master = master; audio.pad = pads;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    setSound(true);
    return true;
  } catch (e) { return false; }
}

function toggleSound() {
  if (!audio.ctx) { ensureAudio(); return; }
  setSound(!audio.on);
}

function chime(freq, delay = 0, dur = 2.2, type = 'sine', gain = 0.055) {
  if (!audio.ctx || !audio.master || !audio.on) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator(); const g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.025);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g); g.connect(audio.master);
  osc.start(t); osc.stop(t + dur + 0.08);
}

const NOTES = [196, 220, 261.63, 293.66, 329.63, 392, 440, 523.25];
function lampIndex(id) {
  const i = world ? world.lamps.findIndex(l => l.lamp_id === id) : -1;
  return i < 0 ? 0 : i;
}
function playSignalSound(target, reactions) {
  if (!audio.on) return;
  const base = NOTES[(lampIndex(target.lamp_id) + Number(target.hue || 0) * 2) % NOTES.length];
  chime(base, 0, 2.8, 'sine', 0.06);
  const seen = new Set();
  for (const r of reactions.slice(0, 6)) {
    const key = r.action;
    if (seen.has(key)) continue;
    seen.add(key);
    if (key === 'lean') chime(base * 1.5, 0.08, 1.8, 'triangle', 0.032);
    else if (key === 'snow') { chime(base * 2.0, 0.12, 2.1, 'sine', 0.026); chime(base * 2.5, 0.24, 2.2, 'sine', 0.018); }
    else if (key === 'brighten') chime(base * 1.25, 0.1, 2.0, 'triangle', 0.03);
    else if (key === 'pulse') { chime(98, 0, 3.6, 'sine', 0.05); chime(base * 2, 0.3, 2.6, 'sine', 0.022); }
    else if (key === 'gather') { chime(73.42, 0, 4.4, 'sine', 0.06); chime(146.83, 0.25, 3.8, 'sine', 0.03); chime(base * 2, 0.45, 3.2, 'sine', 0.022); }
  }
}

// ---------------------------------------------------------------- backend

function loadSdk() {
  if (window.cloudbase) return Promise.resolve(true);
  return new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = '../assets/vendor/cloudbase.full.js?v=1';
    s.async = true;
    s.onload = () => resolve(!!window.cloudbase);
    s.onerror = () => resolve(false);
    document.head.appendChild(s);
  });
}

async function initDirect() {
  if (!(await loadSdk()) || !window.cloudbase) throw new Error('SDK unavailable');
  const cb = window.cloudbase.init({ env: ENV, region: REGION, accessKey: KEY });
  const signed = await cb.auth.signInAnonymously();
  if (signed && signed.error) throw signed.error;
  backend.db = cb.rdb();
  backend.mode = 'direct';
  return true;
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = window.setTimeout(() => reject(new Error('timeout')), ms);
    Promise.resolve(promise).then(v => { window.clearTimeout(t); resolve(v); }, e => { window.clearTimeout(t); reject(e); });
  });
}

function initBridge() {
  if (backend.bridgeReady && backend.bridgeFrame) return Promise.resolve(true);
  if (backend.bridgePromise) return backend.bridgePromise;
  backend.bridgePromise = new Promise((resolve) => {
    const frame = document.createElement('iframe');
    frame.src = BRIDGE_URL;
    frame.title = '雪国机芯桥';
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;border:0;opacity:0;pointer-events:none;';
    document.body.appendChild(frame);
    backend.bridgeFrame = frame;
    let settled = false;
    const timer = window.setTimeout(() => finish(false), 15000);
    function finish(ok) {
      if (settled) return;
      settled = true; window.clearTimeout(timer);
      backend.bridgeReady = ok;
      if (!ok) {
        backend.bridgePromise = null;
        try { frame.remove(); } catch (e) {}
        if (backend.bridgeFrame === frame) backend.bridgeFrame = null;
      } else backend.mode = 'bridge';
      resolve(ok);
    }
    backend.bridgeWelcome = finish;
  });
  return backend.bridgePromise;
}

window.addEventListener('message', (event) => {
  if (!backend.bridgeFrame || event.source !== backend.bridgeFrame.contentWindow) return;
  if (event.origin !== new URL(BRIDGE_URL).origin) return;
  const msg = event.data || {};
  if (msg.source !== 'snow-engine-bridge') return;
  if (msg.type === 'ready') { const f = backend.bridgeWelcome; if (f) f(!!msg.ok); return; }
  if (!msg.id) return;
  const p = backend.bridgePending.get(msg.id);
  if (!p) return;
  backend.bridgePending.delete(msg.id);
  window.clearTimeout(p.timer);
  if (msg.ok) p.resolve(msg.data); else p.reject(new Error(msg.error || 'bridge error'));
});

function bridgeCall(type, payload) {
  return new Promise((resolve, reject) => {
    if (!backend.bridgeReady || !backend.bridgeFrame) { reject(new Error('bridge not ready')); return; }
    const id = `e${++backend.bridgeSeq}_${Date.now()}`;
    const timer = window.setTimeout(() => { backend.bridgePending.delete(id); reject(new Error('bridge timeout')); }, 16000);
    backend.bridgePending.set(id, { resolve, reject, timer });
    backend.bridgeFrame.contentWindow.postMessage({ source: 'snow-engine-parent', id, type, payload: payload || null }, new URL(BRIDGE_URL).origin);
  });
}

async function rpcCall(type, payload = {}) {
  if (backend.mode === 'bridge') return bridgeCall(type, payload);
  if (backend.mode === 'offline') throw new Error('offline');
  if (!backend.db) throw new Error('no db');
  let res;
  if (type === 'world') res = await backend.db.rpc('snow_engine_world', {});
  else if (type === 'save') res = await backend.db.rpc('snow_engine_save', { p_rule: payload.rule || null, p_hue: payload.hue ?? null });
  else if (type === 'light') res = await backend.db.rpc('snow_engine_light', { p_rule: payload.rule || null, p_hue: payload.hue ?? null });
  else throw new Error('unknown op');
  if (res && res.error) throw res.error;
  return res ? res.data : null;
}

async function initBackend() {
  setSync('connecting');
  try {
    if (MIRROR) {
      const ok = await withTimeout(initBridge(), 15000);
      if (!ok) throw new Error('mirror bridge failed');
      backend.mode = 'bridge';
    } else {
      await withTimeout(initDirect(), 16000);
    }
    return true;
  } catch (e) {
    console.warn('雪国机芯连接失败，进入离线试演', e);
    backend.mode = 'offline';
    return false;
  }
}

// ---------------------------------------------------------------- world state

function offlineWorld() {
  return {
    server_now: Date.now(), day: todayStr(), people: 0, today_signals: 0,
    lamps: SEEDS.map(s => ({ ...s, rules: s.rules.map(r => ({ ...r })) }))
  };
}

function enterOffline() {
  backend.mode = 'offline';
  myLamp = null;
  myRules = []; editIndex = -1; draft = cloneRule(DEFAULT_RULE);
  world = offlineWorld();
  knownSeq.clear();
  world.lamps.forEach(l => knownSeq.set(l.lamp_id, l.signal_seq || 0));
  lastLawSig = '';
  dirtyRule = false;
  scene.setLamps(world.lamps, null);
  updateUI();
  setSync('offline');
}

function ingestWorld(next, { animate = true } = {}) {
  if (!next || !Array.isArray(next.lamps)) return;
  const first = !world;
  const hadLamp = !!myLamp;
  let changed = null, changedAt = -1;
  if (world && animate) {
    for (const l of next.lamps) {
      const prev = knownSeq.get(l.lamp_id);
      const seq = Number(l.signal_seq) || 0;
      if ((prev !== undefined && seq > prev) || (prev === undefined && !l.is_seed && seq > 0)) {
        const at = Number(l.last_signal_at) || 0;
        if (at >= changedAt) { changedAt = at; changed = l; }
      }
    }
  }
  world = next;
  knownSeq.clear();
  next.lamps.forEach(l => knownSeq.set(l.lamp_id, Number(l.signal_seq) || 0));
  myLamp = next.lamps.find(l => l.mine) || null;
  myRules = rulesOf(myLamp);

  if (!dirtyRule) {
    if (myLamp) {
      if (editIndex < 0) {
        if (!hadLamp && myRules.length) { editIndex = 0; draft = cloneRule(myRules[0]); }
        else draft = cloneRule(DEFAULT_RULE);
      } else if (editIndex < myRules.length) {
        draft = cloneRule(myRules[editIndex]);
      } else {
        editIndex = myRules.length ? 0 : -1;
        draft = myRules.length ? cloneRule(myRules[0]) : cloneRule(DEFAULT_RULE);
      }
      hueSel = clampHue(myLamp.hue);
    } else {
      editIndex = -1;
      draft = cloneRule(DEFAULT_RULE);
    }
  }
  scene.setLamps(next.lamps, myLamp && myLamp.lamp_id);
  updateUI();
  if (changed && !first) onSignal(changed);
}

function isDirected(action) { return action === 'lean' || action === 'snow' || action === 'brighten'; }
function lampById(id) { return world ? world.lamps.find(l => l.lamp_id === id) || null : null; }
function ruleMatches(rule, owner, eventPerson) {
  const r = normalizeRule(rule);
  if (r.cond === 'always') return true;
  if (r.cond === 'first_time') return Number(eventPerson && eventPerson.signal_count) === 1;
  if (r.cond === 'many') return Number(world && world.today_signals) >= r.threshold;
  if (r.cond === 'mine') return Number(owner && owner.signal_count) >= r.threshold;
  return false;
}

function reactionsFor(target) {
  if (!world) return [];
  const out = [];
  let pulseAdded = false, gatherAdded = false;
  const MAX = 18;
  const addReaction = (owner, r, targetLamp) => {
    if (out.length >= MAX) return false;
    if (r.action === 'pulse') { if (pulseAdded) return false; pulseAdded = true; }
    if (r.action === 'gather') { if (gatherAdded) return false; gatherAdded = true; }
    out.push({
      sourceId: owner.lamp_id, targetId: targetLamp.lamp_id, action: r.action,
      sourceName: owner.name, sourceMine: !!owner.mine, targetName: targetLamp.name, targetMine: !!targetLamp.mine
    });
    return true;
  };
  for (const owner of world.lamps) {
    for (const r of rulesOf(owner)) {
      if (r.trigger === 'signal' && ruleMatches(r, owner, target)) addReaction(owner, r, target);
    }
  }
  // Chain: a directed response is a gift. The receiver's gift-triggered laws may answer back.
  const queue = [];
  const seenGift = new Set();
  for (const rx of out) {
    if (isDirected(rx.action) && rx.sourceId !== rx.targetId) queue.push({ giverId: rx.sourceId, receiverId: rx.targetId, depth: 1 });
  }
  let guard = 0;
  while (queue.length && guard++ < 60) {
    const ev = queue.shift();
    if (ev.depth > 2) continue;
    const key = `${ev.giverId}>${ev.receiverId}`;
    if (seenGift.has(key)) continue;
    seenGift.add(key);
    const receiver = lampById(ev.receiverId);
    const giver = lampById(ev.giverId);
    if (!receiver || !giver) continue;
    for (const r of rulesOf(receiver)) {
      if (r.trigger !== 'gift' || !ruleMatches(r, receiver, giver)) continue;
      const before = out.length;
      const ok = addReaction(receiver, r, giver);
      if (ok && isDirected(r.action)) queue.push({ giverId: receiver.lamp_id, receiverId: giver.lamp_id, depth: ev.depth + 1 });
    }
  }
  return out;
}

function describeReaction(r) {
  const src = lampById(r.sourceId);
  const tgt = lampById(r.targetId);
  if (!src || !tgt) return '';
  const srcLabel = src.mine ? '你的灯' : `「${src.name}」的灯`;
  const tgtLabel = tgt.mine ? '你的灯' : `「${tgt.name}」的灯`;
  if (r.action === 'pulse') return `${srcLabel}，带着所有灯应了一声`;
  if (r.action === 'gather') return `${srcLabel}，让所有灯结成一片雪花`;
  if (src.lamp_id === tgt.lamp_id) return `${srcLabel}也应了一声`;
  if (r.action === 'lean') return `${srcLabel}向${tgtLabel}偏了一下`;
  if (r.action === 'snow') return `${srcLabel}为${tgtLabel}落了一场雪`;
  if (r.action === 'brighten') return `${srcLabel}把光借给了${tgtLabel}一点`;
  return `${srcLabel}应了一声`;
}

function onSignal(target) {
  const reactions = reactionsFor(target);
  scene.triggerEvent(target.lamp_id, reactions);
  const isMine = !!target.mine;
  let text = isMine ? '你的灯亮了。' : `「${target.name}」点亮了。`;
  if (reactions.length) {
    const ranked = reactions.slice().sort((a, b) => {
      const pa = (a.sourceMine || a.targetMine) ? 1 : 0;
      const pb = (b.sourceMine || b.targetMine) ? 1 : 0;
      return pb - pa;
    });
    const chunks = ranked.slice(0, 3).map(describeReaction).filter(Boolean);
    text += ' ' + chunks.join(' · ');
    if (reactions.length > 3) text += ` · 连锁 ${reactions.length} 次`;
  } else {
    text += ' 雪国安静了一拍。';
  }
  showToast(text, 5600);
  playSignalSound(target, reactions);
  flashLawRows(reactions.map(r => r.sourceId));
}

function flashLawRows(ids) {
  const set = new Set(ids);
  $$('.lawItem').forEach(row => {
    row.classList.toggle('is-firing', set.has(row.dataset.lawId));
    if (set.has(row.dataset.lawId)) {
      row.classList.remove('fire-pop'); void row.offsetWidth; row.classList.add('fire-pop');
    }
  });
  window.setTimeout(() => { $$('.lawItem.is-firing').forEach(r => r.classList.remove('is-firing')); }, 1900);
}

async function refreshWorld() {
  if (polling || backend.mode === 'offline') return;
  polling = true;
  try {
    const next = await rpcCall('world', {});
    ingestWorld(next, { animate: true });
    setSync('online');
  } catch (e) {
    setSync('retry');
  } finally {
    polling = false;
  }
}

function startPolling() {
  window.clearInterval(pollTimer);
  pollTimer = window.setInterval(() => { if (!document.hidden) refreshWorld(); }, POLL_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshWorld(); });
}

// ---------------------------------------------------------------- UI

function renderRuleSlots() {
  const el = $('#ruleSlots');
  if (!el) return;
  el.textContent = '';
  const addSlot = (slot, label, extraClass = '') => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ruleSlot' + extraClass + (editIndex === slot ? ' is-on' : '');
    b.dataset.slot = String(slot);
    b.textContent = label;
    el.appendChild(b);
  };
  if (!myRules.length) {
    addSlot(-1, '＋ 第一条雪律', ' ruleSlot--new');
    return;
  }
  myRules.forEach((r, i) => addSlot(i, `律 ${i + 1}`));
  if (myRules.length < 3) addSlot(-1, '＋ 新律', ' ruleSlot--new');
}

function applyRuleUI() {
  $$('#tonePicker .tone').forEach(b => b.classList.toggle('is-on', Number(b.dataset.hue) === hueSel));
  $$('#triggerChips .chip').forEach(b => b.classList.toggle('is-on', b.dataset.trigger === draft.trigger));
  $$('#condChips .chip').forEach(b => b.classList.toggle('is-on', b.dataset.cond === draft.cond));
  $$('#actionChips .chip').forEach(b => b.classList.toggle('is-on', b.dataset.action === draft.action));
  const sel = $('#thresholdSelect');
  if (sel) {
    const needs = draft.cond === 'many' || draft.cond === 'mine';
    sel.disabled = !needs;
    if (!Array.from(sel.options).some(o => Number(o.value) === draft.threshold)) {
      const o = document.createElement('option'); o.value = String(draft.threshold); o.textContent = String(draft.threshold); sel.appendChild(o);
    }
    sel.value = String(draft.threshold);
  }
  const lp = $('#lawPreview');
  if (lp) lp.textContent = ruleLines(draft);
  const rb = $('#removeRuleBtn');
  if (rb) rb.hidden = editIndex < 0 || !myRules[editIndex];
  renderRuleSlots();
}

function renderLawList() {
  const el = $('#lawList');
  if (!el || !world) return;
  el.textContent = '';
  const ordered = world.lamps.slice().sort((x, y) => {
    const rank = l => l.mine ? 0 : (l.is_seed ? 2 : 1);
    return rank(x) - rank(y) || (Number(x.created_at) || 0) - (Number(y.created_at) || 0);
  });
  let count = 0;
  for (const l of ordered) {
    const rules = rulesOf(l);
    if (!rules.length) continue;
    for (const r of rules) {
      count++;
      const li = document.createElement('li');
      li.className = 'lawItem' + (l.mine ? ' is-mine' : '') + (l.is_seed ? ' is-seed' : '');
      li.dataset.lawId = l.lamp_id;
      const dot = document.createElement('span');
      dot.className = 'lawItem__dot';
      dot.style.background = HUE_COLORS[clampHue(l.hue)];
      const main = document.createElement('div');
      main.className = 'lawItem__main';
      const top = document.createElement('div');
      top.className = 'lawItem__name';
      top.textContent = l.name || '守夜人';
      const tagText = l.mine ? '你' : (l.is_seed ? '旧律' : '');
      if (tagText) {
        const tag = document.createElement('span');
        tag.className = 'lawItem__tag';
        tag.textContent = tagText;
        top.appendChild(tag);
      }
      const sentence = document.createElement('p');
      sentence.className = 'lawItem__sentence';
      sentence.textContent = sentenceOf(r);
      main.append(top, sentence);
      li.append(dot, main);
      el.appendChild(li);
    }
  }
  const lc = $('#lawCount');
  if (lc) lc.textContent = `${count} 条`;
  const sl = $('#statLaws');
  if (sl) sl.textContent = String(count);
}

function updateUI() {
  if (!world) return;
  const lamps = world.lamps || [];
  const rulesCount = lamps.reduce((n, l) => n + rulesOf(l).length, 0);
  const setText = (id, v) => { const e = $(id); if (e) e.textContent = String(v); };
  setText('#statLamps', lamps.length);
  setText('#statLaws', rulesCount);
  setText('#statSignals', world.today_signals || 0);
  setText('#lampName', myLamp ? myLamp.name : '尚未落灯');
  const hint = $('#panelHint');
  if (hint) hint.textContent = myLamp ? '匿名。不用登录。雪国会记得你的灯。' : '点亮第一盏灯，雪国才会记住你。';
  const lightText = $('#lightBtnText');
  if (lightText) lightText.textContent = myLamp ? '点亮我的灯' : '写下这条律 · 点亮我的灯';
  applyRuleUI();
  const sig = JSON.stringify(lamps.map(l => ({ id: l.lamp_id, name: l.name, mine: l.mine, rules: rulesOf(l) })));
  if (sig !== lastLawSig) { lastLawSig = sig; renderLawList(); }
}

function setBusy(v) {
  busy = v;
  ['#saveRuleBtn', '#lightBtn', '#previewBtn', '#removeRuleBtn'].forEach(sel => { const b = $(sel); if (b) b.disabled = v; });
  const lb = $('#lightBtn');
  if (lb) lb.classList.toggle('is-busy', v);
}

function candidateRules() {
  const base = myRules.map(r => normalizeRule(r));
  const r = normalizeRule(draft);
  if (editIndex >= 0 && editIndex < base.length) {
    base[editIndex] = r;
    return { rules: base, nextEdit: editIndex };
  }
  if (base.length >= 3) return null;
  base.push(r);
  return { rules: base, nextEdit: base.length - 1 };
}

async function commit(kind, options = {}) {
  if (busy) return;
  let cand;
  if (Array.isArray(options.rules)) {
    cand = { rules: options.rules.map(normalizeRule).slice(0, 3), nextEdit: Number.isInteger(options.nextEdit) ? options.nextEdit : (options.rules.length ? 0 : -1) };
  } else {
    cand = candidateRules();
    if (!cand) { showToast('一盏灯最多刻三条雪律。先选中一条旧律改写它。', 3600); return; }
  }
  if (kind === 'light') ensureAudio();
  setBusy(true);
  try {
    if (backend.mode === 'offline') {
      dirtyRule = false;
      editIndex = cand.nextEdit;
      const next = offlineAction(kind, cand.rules, hueSel);
      ingestWorld(next, { animate: true });
      if (kind === 'save') showToast(options.message || '雪律刻进了本机。');
      return;
    }
    const next = await rpcCall(kind, { rule: cand.rules, hue: hueSel });
    if (!next || !Array.isArray(next.lamps)) throw new Error('empty world');
    dirtyRule = false;
    editIndex = cand.nextEdit;
    ingestWorld(next, { animate: true });
    if (kind === 'save') showToast(options.message || '雪律刻进了机芯。', 3200);
  } catch (e) {
    console.warn(e);
    setSync('retry');
    showToast('雪国没有听清，再试一次。');
  } finally {
    setBusy(false);
  }
}

async function removeCurrentRule() {
  if (editIndex < 0 || !myRules[editIndex]) return;
  const remaining = myRules.filter((_, i) => i !== editIndex).map(r => normalizeRule(r));
  const nextEdit = remaining.length ? Math.min(editIndex, remaining.length - 1) : -1;
  await commit('save', { rules: remaining, nextEdit, message: '已从机芯抹去这条雪律。' });
}

function offlineAction(kind, rules, hue) {
  const now = Date.now();
  let me = world.lamps.find(l => l.mine);
  if (!me) {
    me = { lamp_id: localId, name: localName, hue: clampHue(hue), rules: rules.map(r => ({ ...r })), is_seed: false, mine: true, signal_seq: 0, signal_count: 0, last_signal_at: 0, created_at: 100 + now };
    world.lamps.push(me);
    world.people = 1;
  }
  me.hue = clampHue(hue);
  me.rules = rules.map(r => normalizeRule(r));
  if (kind === 'light') {
    me.signal_seq = ++localSeq; me.signal_count += 1; me.last_signal_at = now;
    world.today_signals += 1;
  }
  return { ...world, server_now: now, lamps: world.lamps.map(l => ({ ...l, rules: (l.rules || []).map(r => ({ ...r })) })) };
}

function previewCurrent() {
  if (!myLamp) { showToast('先点亮你的灯，雪国才会让风替你试演。'); return; }
  const res = scene.previewAction(myLamp.lamp_id, normalizeRule(draft).action);
  if (res) {
    const what = draft.trigger === 'gift' ? '假如下一次有人回应你的灯' : '假如现在有人点亮';
    showToast(`试演 · ${what}（条件按已满足演示，只有你看得见）。`, 3200);
  }
}

function startBoot() {
  if (startBoot.done) return;
  startBoot.done = true;
  scene = createSnowEngineScene({ canvas, onLampClick: (lamp) => {
    if (!lamp) return;
    const rs = rulesOf(lamp);
    if (!rs.length) { showToast(`${lamp.mine ? '你的灯' : '「' + lamp.name + '」'} · 还没有雪律`, 3600); return; }
    const more = rs.length > 1 ? ` · 另有 ${rs.length - 1} 条` : '';
    showToast(`${lamp.mine ? '你的灯' : '「' + lamp.name + '」'} · ${sentenceOf(rs[0])}${more}`, 4600);
  } });

  $('#ruleSlots').addEventListener('click', (e) => {
    const b = e.target.closest('.ruleSlot'); if (!b) return;
    const slot = Number(b.dataset.slot);
    if (slot === -1) { editIndex = -1; draft = cloneRule(DEFAULT_RULE); dirtyRule = false; }
    else if (myRules[slot]) { editIndex = slot; draft = cloneRule(myRules[slot]); dirtyRule = false; }
    applyRuleUI();
  });
  $('#tonePicker').addEventListener('click', (e) => {
    const b = e.target.closest('.tone'); if (!b) return;
    hueSel = clampHue(b.dataset.hue); dirtyRule = true; applyRuleUI();
  });
  $('#triggerChips').addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    draft.trigger = normalizeRule({ ...draft, trigger: b.dataset.trigger }).trigger; dirtyRule = true; applyRuleUI();
  });
  $('#condChips').addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    draft.cond = normalizeRule({ ...draft, cond: b.dataset.cond }).cond; dirtyRule = true; applyRuleUI();
  });
  $('#thresholdSelect').addEventListener('change', (e) => {
    draft.threshold = Math.max(2, Math.min(99, Number(e.target.value) || 3));
    if (draft.cond !== 'mine' && draft.cond !== 'many') draft.cond = 'many';
    dirtyRule = true; applyRuleUI();
  });
  $('#actionChips').addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    draft.action = normalizeRule({ ...draft, action: b.dataset.action }).action; dirtyRule = true; applyRuleUI();
  });
  $('#saveRuleBtn').addEventListener('click', () => commit('save'));
  $('#lightBtn').addEventListener('click', () => commit('light'));
  $('#previewBtn').addEventListener('click', previewCurrent);
  $('#removeRuleBtn').addEventListener('click', removeCurrentRule);
  $('#soundToggle').addEventListener('click', toggleSound);

  setBusy(false);
  applyRuleUI();
  updateBootState('正在听雪…');

  (async () => {
    const ok = await initBackend();
    if (ok) {
      try {
        const next = await rpcCall('world', {});
        dirtyRule = false;
        world = null;
        ingestWorld(next, { animate: false });
        setSync('online');
        startPolling();
      } catch (e) {
        console.warn(e);
        enterOffline();
      }
    } else {
      enterOffline();
    }
    app.classList.remove('is-loading');
    requestAnimationFrame(() => app.classList.add('is-ready'));
    const intro = $('#intro');
    if (intro) window.setTimeout(() => { intro.classList.add('is-gone'); }, 620);
    if (!world) updateBootState('雪国暂时安静');
  })();
}

function updateBootState(text) {
  const el = $('#introText');
  if (el) el.textContent = text;
}

if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', startBoot);
else startBoot();
