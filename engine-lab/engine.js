import { createSnowEngineScene } from './engine-scene.js?v=16';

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
const MAX_CHAIN_DEPTH = 5;
const MAX_REACTIONS = 32;
const ACTION_LABEL = { lean: '偏转', snow: '落雪', brighten: '借光', pulse: '脉冲', gather: '成阵' };
const eventsState = { ready: false, active: false, loading: false, cursor: 0, head: 0, seen: new Set(), feed: [] };
const traceState = { loading: false, likeBusy: false, items: [], total: 0, strength: 0, fetchedAt: 0 };
const letterState = { data: null, loading: false, busy: false, lastSealedId: null, reading: null, readingTimer: 0 };
let currentProgram = 'letter';
const logicState = {
  tick: 0, seq: 0, entries: [], lastDepth: 0,
  chorusCounts: null, chorusReady: false, dateFired: false,
  letters: { ready: false, loaded: false, loading: false, seen: new Map(), count: 0, lastMessage: '' }
};
const SCORE_MAX = 6;
const DEFAULT_STUDIO_ACTS = [
  { text: '雪国在等你。', camera: 'wide', action: 'none', gate: 'time', duration: 4 },
  { text: '点亮一盏灯。', camera: 'heart', action: 'brighten', gate: 'signal', duration: 4 },
  { text: '所有灯，结成一片雪花。', camera: 'arms', action: 'gather', gate: 'time', duration: 6 }
];
const BUILTIN_SCORE = {
  score_id: 'builtin:first-snow',
  title: '初雪 · 一个人的放映',
  author: '雪国旧谱',
  acts: [
    { text: '雪国睡着了。', camera: 'wide', action: 'none', gate: 'time', duration: 4 },
    { text: '你来了。', camera: 'heart', action: 'brighten', gate: 'time', duration: 3 },
    { text: '点亮一盏灯，雪就落下来。', camera: 'arms', action: 'snow', gate: 'signal', duration: 6 },
    { text: '雪停在半空。', camera: 'sky', action: 'snow', gate: 'time', duration: 4 },
    { text: '今夜，所有灯结成一片雪花。', camera: 'wide', action: 'gather', gate: 'time', duration: 6 }
  ]
};
let film = { active: false, score: null, acts: [], index: 0, timer: 0, gate: 'time', ended: false, pending: null };
let studio = { opened: false, loaded: false, loading: false, title: '未命名雪谱', acts: [], edit: 0, scoreId: null };
let scoreList = [];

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

function normalizeAct(raw) {
  const a = raw && typeof raw === 'object' ? raw : {};
  const camera = ['wide', 'heart', 'arms', 'sky'].includes(a.camera) ? a.camera : 'wide';
  const action = ['none', 'lean', 'snow', 'brighten', 'pulse', 'gather'].includes(a.action) ? a.action : 'none';
  const gate = a.gate === 'signal' ? 'signal' : 'time';
  return {
    text: Array.from(String(a.text || '').replace(/\n+/g, ' ').trim()).slice(0, 60).join(''),
    camera, action, gate,
    duration: Math.max(2, Math.min(30, Math.round(Number(a.duration) || 4)))
  };
}
function normalizeActs(raw) { return Array.isArray(raw) ? raw.slice(0, SCORE_MAX).map(normalizeAct) : []; }
function defaultNewAct() { return { text: '', camera: 'wide', action: 'none', gate: 'time', duration: 4 }; }
function cameraLabel(c) { return { wide: '远景', heart: '推近机芯', arms: '六角冰晶', sky: '仰望雪夜' }[c] || '远景'; }
function actActionLabel(a) { return { none: '只留字', lean: '万灯向心', snow: '落雪', brighten: '亮起来', pulse: '一声回响', gather: '结成雪花' }[a] || '只留字'; }
function gateLabel(g) { return g === 'signal' ? '等观众点亮' : '停留几秒'; }
function scoreLink(id) { const u = new URL(location.href); u.search = ''; u.hash = ''; u.searchParams.set('score', id); return u.toString(); }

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
  else if (type === 'score_mine') res = await backend.db.rpc('snow_score_mine', {});
  else if (type === 'score_save') res = await backend.db.rpc('snow_score_save', { p_title: payload.title || '', p_acts: payload.acts || [] });
  else if (type === 'score_get') res = await backend.db.rpc('snow_score_get', { p_score_id: payload.score_id });
  else if (type === 'score_list') res = await backend.db.rpc('snow_score_list', {});
  else if (type === 'main_lamps') res = await backend.db.from('winter_lamps_public').select('*').limit(300);
  else if (type === 'events') res = await backend.db.rpc('snow_engine_events', { p_after: Number(payload.after) || 0, p_limit: Number(payload.limit) || 50 });
  else if (type === 'event_head') res = await backend.db.rpc('snow_engine_event_head', {});
  else if (type === 'traces') res = await backend.db.rpc('snow_engine_traces', { p_program: String(payload.program || 'lantern'), p_limit: Number(payload.limit) || 6 });
  else if (type === 'trace_like') res = await backend.db.rpc('snow_engine_trace_like', { p_trace: Number(payload.trace_id) || 0 });
  else if (type === 'letter_get') res = await backend.db.rpc('snow_engine_letter_get', {});
  else if (type === 'letter_add') res = await backend.db.rpc('snow_engine_letter_add', { p_text: String(payload.text || '') });
  else if (type === 'letter_seal') res = await backend.db.rpc('snow_engine_letter_seal', {});
  else if (type === 'letter_print') res = await backend.db.rpc('snow_engine_letter_print', { p_line: Number(payload.line_id) || 0 });
  else if (type === 'letter_archive') res = await backend.db.rpc('snow_engine_letter_archive', { p_limit: Number(payload.limit) || 12 });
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
  if (changed && !first && !eventsState.active) onSignal(changed);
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
  const addReaction = (owner, r, targetLamp, depth, ruleIndex) => {
    if (out.length >= MAX_REACTIONS) return false;
    if (r.action === 'pulse') { if (pulseAdded) return false; pulseAdded = true; }
    if (r.action === 'gather') { if (gatherAdded) return false; gatherAdded = true; }
    out.push({
      sourceId: owner.lamp_id, targetId: targetLamp.lamp_id, action: r.action,
      sourceName: owner.name, sourceMine: !!owner.mine, targetName: targetLamp.name, targetMine: !!targetLamp.mine,
      depth: depth, ruleIndex: ruleIndex, trigger: r.trigger, cond: r.cond
    });
    return true;
  };
  for (const owner of world.lamps) {
    const rules = rulesOf(owner);
    for (let ri = 0; ri < rules.length; ri++) {
      const r = rules[ri];
      if (r.trigger === 'signal' && ruleMatches(r, owner, target)) addReaction(owner, r, target, 1, ri);
    }
  }
  // Chain: a directed response is a gift. The receiver's gift-triggered laws answer back.
  // Bounded depth + edge dedupe: precise, terminating, and every hop keeps its depth/rule index.
  const queue = [];
  const seenGift = new Set();
  for (const rx of out) {
    if (isDirected(rx.action) && rx.sourceId !== rx.targetId) queue.push({ giverId: rx.sourceId, receiverId: rx.targetId, depth: 2 });
  }
  let guard = 0;
  while (queue.length && guard++ < 400) {
    const ev = queue.shift();
    if (ev.depth > MAX_CHAIN_DEPTH) continue;
    const key = `${ev.giverId}>${ev.receiverId}`;
    if (seenGift.has(key)) continue;
    seenGift.add(key);
    const receiver = lampById(ev.receiverId);
    const giver = lampById(ev.giverId);
    if (!receiver || !giver) continue;
    const rules = rulesOf(receiver);
    for (let ri = 0; ri < rules.length; ri++) {
      const r = rules[ri];
      if (r.trigger !== 'gift' || !ruleMatches(r, receiver, giver)) continue;
      const ok = addReaction(receiver, r, giver, ev.depth, ri);
      if (ok && isDirected(r.action)) queue.push({ giverId: receiver.lamp_id, receiverId: giver.lamp_id, depth: ev.depth + 1 });
    }
  }
  return out;
}

function relayFromFeed() {
  const feed = eventsState.feed || [];
  if (!feed.length) return { length: 0, people: 0 };
  const actors = new Set(); if (feed[0].actor) actors.add(feed[0].actor);
  let length = 1, last = Number(feed[0].created_at) || 0;
  for (let i = 1; i < feed.length; i++) {
    const t = Number(feed[i].created_at) || 0;
    if (last - t > 6000) break;
    length++; if (feed[i].actor) actors.add(feed[i].actor); last = t;
  }
  return { length, people: actors.size };
}
function letterTime(ms) {
  try { return new Date(Number(ms) || Date.now()).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Shanghai' }); }
  catch (e) { return ''; }
}
function letterStamp(ms) {
  try { return new Date(Number(ms) || Date.now()).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Shanghai' }); }
  catch (e) { return ''; }
}
function letterRelayCount(lines) {
  const human = (lines || []).filter(l => l.name !== '雪国旧档');
  if (human.length < 2) return 0;
  const ts = human.map(l => Number(l.created_at) || 0).sort((a, b) => a - b);
  let run = 1, best = 1;
  for (let i = 1; i < ts.length; i++) {
    if (ts[i] - ts[i - 1] <= 8000) run++; else run = 1;
    if (run > best) best = run;
  }
  return best >= 2 ? best : 0;
}
function letterCopy(mode) {
  const lead = $('.hero__lead'), intro = $('.hero__intro');
  if (lead) lead.textContent = mode === 'letter' ? '把一句话，写进雪里。' : '今夜，雪国听你的。';
  if (intro) intro.innerHTML = mode === 'letter'
    ? '所有人共用一封正在长出来的雪信。<br>写满，或被读完，机芯会把它读成一场雪。'
    : '写一条雪律。<br>有人点亮时，所有立过约的灯，<br>会一起回应。';
}
function letterAutoText() {
  const now = Date.now() + 8 * 3600 * 1000;
  const day = 24 * 3600 * 1000;
  const next = Math.ceil(now / day) * day;
  const ms = Math.max(0, next - now);
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000);
  return `有句子时：今晚 00:00（上海）自动封笺 · 还有 ${h} 小时 ${m} 分`;
}
function updateLetterAuto() {
  const el = $('#letterAuto'); if (el) el.textContent = letterAutoText();
}
async function refreshLetterArchive() {
  const list = $('#letterArchiveList'); if (!list) return;
  list.textContent = '';
  try {
    const rows = await rpcCall('letter_archive', { limit: 12 });
    const arr = Array.isArray(rows) ? rows : [];
    if (!arr.length) {
      const empty = document.createElement('div'); empty.className = 'letterArchive__empty'; empty.textContent = '雪地还是平的。还没有旧信沉下去。'; list.appendChild(empty); return;
    }
    for (const letter of arr) {
      const entry = document.createElement('article'); entry.className = 'letterArchive__entry';
      const head = document.createElement('div'); head.className = 'letterArchive__entryHead';
      const ht = document.createElement('span'); ht.textContent = letter.title || '雪信';
      const hs = document.createElement('span'); hs.textContent = `${letterStamp(letter.sealed_at)} · ${letter.lines ? letter.lines.length : 0} 句 · 雪印 ${Number(letter.prints_total) || 0}`;
      head.append(ht, hs); entry.appendChild(head);
      for (const line of (Array.isArray(letter.lines) ? letter.lines : [])) {
        const p = document.createElement('p'); p.className = 'letterArchive__line'; p.textContent = line.text || '';
        const by = document.createElement('span'); by.className = 'letterArchive__by'; by.textContent = `— ${line.name || '雪客'} · 雪印 ${Number(line.prints) || 0}`;
        p.appendChild(by); entry.appendChild(p);
      }
      list.appendChild(entry);
    }
  } catch (e) {
    const err = document.createElement('div'); err.className = 'letterArchive__empty'; err.textContent = '旧信被雪压住了，过一会儿再翻。'; list.appendChild(err);
  }
}
function openLetterArchive() {
  const box = $('#letterArchive'); if (!box) return;
  box.hidden = false; refreshLetterArchive();
}
function closeLetterArchive() { const box = $('#letterArchive'); if (box) box.hidden = true; }

function renderLetterPanel() {
  const active = letterState.data && letterState.data.active;
  const title = $('#letterTitle'), sealedTotal = $('#letterSealedTotal'), linesEl = $('#letterLines');
  const input = $('#letterInput'), quota = $('#letterQuota'), submit = $('#letterSubmit'), seal = $('#letterSeal'), relay = $('#letterRelay');
  if (!active) {
    if (title) title.textContent = '雪信';
    if (linesEl) linesEl.textContent = '';
    if (input) input.disabled = true;
    if (submit) submit.disabled = true;
    if (seal) seal.disabled = true;
    return;
  }
  if (title) title.textContent = active.title || '雪信';
  if (sealedTotal) sealedTotal.textContent = `已沉入雪地 ${Number(letterState.data.stats && letterState.data.stats.sealed) || 0} 封`;
  const lines = Array.isArray(active.lines) ? active.lines : [];
  if (linesEl) {
    linesEl.textContent = '';
    lines.forEach((line, i) => {
      const li = document.createElement('li');
      li.className = 'letterLine' + (line.mine ? ' is-mine' : '');
      const text = document.createElement('p'); text.className = 'letterLine__text'; text.textContent = line.text || '';
      const meta = document.createElement('div'); meta.className = 'letterLine__meta';
      const by = document.createElement('span'); by.textContent = `${String(i + 1).padStart(2, '0')} · ${line.name || '雪客'} · ${letterTime(line.created_at)}`;
      const print = document.createElement('button'); print.type = 'button'; print.className = 'letterLine__print'; print.dataset.lineId = String(line.line_id);
      print.textContent = line.mine ? '你的句子' : `雪印 ${Number(line.prints) || 0}`;
      print.disabled = !!line.mine || letterState.busy;
      if (line.mine) print.title = '自己的句子不能给自己留雪印';
      meta.append(by, print); li.append(text, meta); linesEl.appendChild(li);
    });
  }
  const myLine = lines.find(l => l.mine);
  if (input) {
    input.disabled = !!myLine;
    input.placeholder = myLine ? '你已经给这一封留下一句。等下一封雪信。' : '写一句给 WINTER，或给后来的人…';
  }
  if (quota) quota.textContent = myLine ? '这一封，你的句子已写上' : `每封可写一句 · 最多 80 字`;
  if (submit) submit.disabled = !!myLine || letterState.busy;
  if (seal) { seal.disabled = letterState.busy || !lines.length; seal.textContent = lines.length ? `读这一封 · ${lines.length} 句` : '读这一封'; }
  if (relay) {
    const n = letterRelayCount(lines);
    relay.textContent = n ? `${n} 人接力` : (lines.length ? `${lines.length} / ${active.max_lines || 8} 句` : '等待第一句');
  }
  updateLetterAuto();
}
function renderLetterStage() {
  const active = letterState.data && letterState.data.active;
  const reading = letterState.reading;
  const target = reading || active;
  const stage = $('#letterStage'), linesEl = $('#letterStageLines'), kick = $('#letterStageKick'), title = $('#letterStageTitle'), hint = $('#letterStageHint');
  if (!stage) return;
  stage.classList.toggle('is-reading', !!reading);
  if (kick) kick.textContent = reading ? 'SNOW LETTER // READING' : 'SNOW LETTER // LIVE';
  if (title) title.textContent = target ? (reading ? `${target.title || '雪信'} · 正在读` : (target.title || '雪信')) : '雪信';
  if (linesEl) {
    linesEl.textContent = '';
    const source = reading ? (Array.isArray(target.lines) ? target.lines.slice().sort((a, b) => (Number(b.prints) || 0) - (Number(a.prints) || 0)) : []) : (target && Array.isArray(target.lines) ? target.lines : []);
    if (!source.length) {
      const empty = document.createElement('div'); empty.className = 'letterStage__empty'; empty.textContent = '雪信还空着。写下第一句。'; linesEl.appendChild(empty);
    } else {
      for (const line of source) {
        const d = document.createElement('div'); d.className = 'letterStage__line';
        const t = document.createElement('div'); t.className = 'letterStage__text'; t.textContent = line.text || '';
        const by = document.createElement('div'); by.className = 'letterStage__by'; by.textContent = `— ${line.name || '雪客'} · 雪印 ${Number(line.prints) || 0}`;
        d.append(t, by); linesEl.appendChild(d);
      }
    }
  }
  if (hint) {
    if (reading) hint.textContent = `${target.lines ? target.lines.length : 0} 句 · 雪印 ${Number(target.prints_total) || 0} · 这一封已沉入雪地，下一封正在长出来`;
    else if (!target || !target.lines || !target.lines.length) hint.textContent = '这封雪信还空着。写下第一句，让它开始发光。';
    else hint.textContent = `${target.lines.length} / ${target.max_lines || 8} 句 · 每封每位来宾一句 · 读完或写满时，机芯会把它读成一场雪`;
  }
}
function playLetterReading(seal) {
  if (!seal || !Array.isArray(seal.lines)) return;
  letterState.reading = seal;
  window.clearTimeout(letterState.readingTimer);
  pulseProgram('letter');
  renderLetterStage();
  try {
    if (scene && typeof scene.playDirection === 'function') {
      scene.playDirection('snow');
      window.setTimeout(() => { try { scene.playDirection('brighten'); } catch (e) {} }, 180);
    }
  } catch (e) {}
  if (audio.on) {
    const notes = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99];
    const n = Math.min(notes.length, Math.max(2, seal.lines.length));
    for (let i = 0; i < n; i++) chime(notes[i], i * 0.12, 3.2 - i * 0.12, i % 2 ? 'sine' : 'triangle', 0.028);
  }
  letterState.readingTimer = window.setTimeout(() => {
    letterState.reading = null;
    if (currentProgram === 'letter') renderLetterStage();
  }, 8500);
}
async function refreshLetter() {
  if (letterState.loading || backend.mode === 'offline' || backend.mode === 'loading') return;
  letterState.loading = true;
  try {
    const res = await rpcCall('letter_get', {});
    if (res && res.active) {
      const first = letterState.lastSealedId === null;
      const seal = res.last_seal || null;
      letterState.data = res;
      if (first) letterState.lastSealedId = seal ? Number(seal.letter_id) : 0;
      else if (seal && Number(seal.letter_id) !== Number(letterState.lastSealedId)) {
        letterState.lastSealedId = Number(seal.letter_id);
        playLetterReading(seal);
      }
      renderLetterPanel();
      if (!letterState.reading) renderLetterStage();
    }
  } catch (e) { console.warn('snow letter', e); }
  finally { letterState.loading = false; }
}
async function submitLetter() {
  if (letterState.busy) return;
  const input = $('#letterInput');
  const text = String(input && input.value || '').trim();
  if (!text) { showToast('先写一句，再放进雪信。', 2200); return; }
  letterState.busy = true; renderLetterPanel();
  try {
    const res = await rpcCall('letter_add', { text });
    if (res && res.added) { if (input) input.value = ''; showToast('写进雪信了。', 2200); }
    else if (res && res.already) showToast('这一封里，你已经写过一句了。', 2400);
    else if (res && res.reason === 'empty') showToast('雪信没有接住空句子。', 2200);
    if (res && res.state) letterState.data = res.state;
    await refreshLetter();
  } catch (e) { showToast('雪信没有接住这句，再试一次。', 2400); }
  finally { letterState.busy = false; renderLetterPanel(); }
}
async function sealLetter() {
  if (letterState.busy) return;
  const lines = letterState.data && letterState.data.active && letterState.data.active.lines || [];
  if (!lines.length) { showToast('先写一句，再合上这一封。', 2200); return; }
  letterState.busy = true; renderLetterPanel();
  try {
    const res = await rpcCall('letter_seal', {});
    if (res && res.sealed) showToast('这一封合上了，雪会替我们读。', 2400);
    else if (res && res.result && res.result.reason === 'empty') showToast('这一封还没有句子。', 2200);
    if (res && res.state) letterState.data = res.state;
    await refreshLetter();
  } catch (e) { showToast('这一封没能合上，再试一次。', 2400); }
  finally { letterState.busy = false; renderLetterPanel(); }
}
async function printLetterLine(lineId) {
  if (!lineId || letterState.busy) return;
  letterState.busy = true; renderLetterPanel();
  try {
    const r = await rpcCall('letter_print', { line_id: lineId });
    if (r && r.printed) { showToast('雪印已留在这句上，也传到了作者的守夜灯。', 2600); window.setTimeout(refreshTraces, 400); }
    else if (r && r.reason === 'self') showToast('自己的句子不能给自己留雪印。', 2400);
    else if (r && r.reason === 'missing') showToast('这句已经被雪覆盖了。', 2400);
    else showToast('你已经给这句留过雪印。', 2200);
    await refreshLetter();
  } catch (e) { showToast('雪印没能送到，再试一次。', 2200); }
  finally { letterState.busy = false; renderLetterPanel(); }
}
function applyProgramMode(mode) {
  currentProgram = mode === 'lantern' ? 'lantern' : 'letter';
  if (app) app.classList.toggle('is-letter', currentProgram === 'letter');
  for (const b of $$('.programTab')) {
    const on = b.dataset.program === currentProgram;
    b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on));
  }
  letterCopy(currentProgram);
  closeLetterArchive();
  if (scene && typeof scene.setTraces === 'function') {
    if (currentProgram === 'lantern') scene.setTraces(traceState.items, traceState.total, traceState.strength);
    else scene.setTraces([], 0, 0);
  }
  if (currentProgram === 'letter') { refreshLetter(); renderLetterPanel(); renderLetterStage(); }
  else { updateWorldTicker(); refreshTraces(); }
}

function updateWorldTicker() {
  const line = $('#worldTickerLine'), cnt = $('#worldTickerCount'), chips = $('#traceChips');
  if (line) {
    if (!traceState.total) line.textContent = '雪路上还没有痕迹…';
    else line.textContent = `雪路 · ${traceState.total} 人留下痕迹 · 显影 ${traceState.items.length}/${traceState.total} · 路径强度 ${traceState.strength}`;
  }
  if (cnt) cnt.textContent = traceState.total ? `${traceState.items.length}/${traceState.total} SHOWN` : '0 SHOWN';
  if (chips) {
    chips.textContent = '';
    for (const t of traceState.items.slice(0, 3)) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'traceChip'; b.dataset.traceId = String(t.trace_id || '');
      b.title = `${t.name || '雪客'} · 雪印 ${t.likes || 0}${t.mine ? ' · 这是你的痕迹' : ''}`;
      b.textContent = `${t.name || '雪客'} · ♥${t.likes || 0}`;
      chips.appendChild(b);
    }
  }
}
async function refreshTraces() {
  if (traceState.loading || backend.mode === 'offline') return;
  traceState.loading = true;
  try {
    const res = await rpcCall('traces', { program: 'lantern', limit: 6 });
    if (res && typeof res === 'object') {
      traceState.items = Array.isArray(res.traces) ? res.traces : [];
      traceState.total = Number(res.total) || traceState.items.length;
      traceState.strength = Number(res.strength) || 0;
    }
    traceState.fetchedAt = Date.now();
    updateWorldTicker();
    if (scene && typeof scene.setTraces === 'function') {
      if (currentProgram === 'lantern') scene.setTraces(traceState.items, traceState.total, traceState.strength);
      else scene.setTraces([], 0, 0);
    }
  } catch (e) { console.warn('traces fetch', e); }
  finally { traceState.loading = false; }
}
async function likeTrace(traceId) {
  if (!traceId || traceState.likeBusy) return;
  traceState.likeBusy = true;
  try {
    const r = await rpcCall('trace_like', { trace_id: traceId });
    if (r && r.liked) showToast('雪印已留下。', 2200);
    else if (r && r.self) showToast('自己的痕迹不能给自己留雪印。', 2400);
    else if (r && r.missing) showToast('这段痕迹已经被雪覆盖了。', 2400);
    else showToast('你已经给这道痕迹留过雪印。', 2200);
    await refreshTraces();
  } catch (e) { showToast('雪印没能送到，再试一次。', 2200); }
  finally { traceState.likeBusy = false; }
}
function handleSharedSignal(ev) {
  const seq = Number(ev.seq) || 0;
  if (!seq) return;
  if (!world) return;
  const lamp = world.lamps.find(l => l.lamp_id === ev.lamp_id);
  if (!lamp) return;
  const target = { ...lamp, signal_seq: Number(ev.signal_seq) || lamp.signal_seq, signal_count: Number(ev.signal_count) || lamp.signal_count, last_signal_at: Number(ev.created_at) || lamp.last_signal_at };
  const savedToday = world.today_signals;
  if (ev.today_signals !== undefined && ev.today_signals !== null) world.today_signals = Number(ev.today_signals) || 0;
  lamp.signal_seq = target.signal_seq; lamp.signal_count = target.signal_count; lamp.last_signal_at = target.last_signal_at;
  try { if (lamp.mine) onSignal(target); } finally { world.today_signals = savedToday; }
  if (lamp.mine) window.setTimeout(refreshTraces, 500);
}
async function initEventStream() {
  if (eventsState.ready || eventsState.loading || backend.mode === 'offline') return;
  eventsState.loading = true;
  try {
    const head = Number(await rpcCall('event_head', {})) || 0;
    const recent = head > 0 ? await rpcCall('events', { after: Math.max(0, head - 24), limit: 24 }) : [];
    const arr = Array.isArray(recent) ? recent : [];
    eventsState.head = head; eventsState.cursor = head;
    eventsState.seen = new Set(arr.map(e => Number(e.seq)));
    eventsState.feed = arr.slice(-8).reverse();
    eventsState.ready = true; eventsState.active = true;
    updateWorldTicker();
  } catch (e) {
    console.warn('event stream init failed', e);
    eventsState.active = false;
  } finally { eventsState.loading = false; }
}
async function refreshEvents() {
  if (!eventsState.ready || eventsState.loading || backend.mode === 'offline') return;
  eventsState.loading = true;
  try {
    for (let pass = 0; pass < 4; pass++) {
      const list = await rpcCall('events', { after: eventsState.cursor, limit: 100 });
      const arr = Array.isArray(list) ? list : [];
      if (!arr.length) break;
      arr.sort((a, b) => Number(a.seq) - Number(b.seq));
      for (const ev of arr) {
        const seq = Number(ev.seq) || 0;
        if (!seq || eventsState.seen.has(seq)) continue;
        eventsState.seen.add(seq);
        eventsState.cursor = Math.max(eventsState.cursor, seq);
        handleSharedSignal(ev);
      }
      eventsState.head = Math.max(eventsState.head, eventsState.cursor);
      if (arr.length < 100) break;
    }
  } catch (e) { console.warn('event stream', e); }
  finally { eventsState.loading = false; }
}

function ruleActionLabel(action) { return ACTION_LABEL[action] || action; }
function pulseProgram(prog) {
  const card = $(`.logicCard[data-prog="${prog}"]`);
  if (!card) return;
  card.classList.add('is-firing');
  window.clearTimeout(card._fireTimer);
  card._fireTimer = window.setTimeout(() => card.classList.remove('is-firing'), 680);
}
function recordLogic(kind, target, reactions, note = '') {
  const targetName = target && typeof target === 'object' && target.name ? target.name : (typeof target === 'string' ? target : 'MACHINE');
  const list = Array.isArray(reactions) ? reactions : [];
  const depth = list.reduce((m, r) => Math.max(m, Number(r.depth) || 1), 0);
  const lines = [];
  if (note) lines.push(note);
  for (const r of list.slice(0, 3)) {
    const same = r.sourceId === r.targetId;
    lines.push(`D${r.depth || 1} R${(Number(r.ruleIndex) || 0) + 1} ${r.sourceName || '?'} → ${ruleActionLabel(r.action)} → ${same ? '自身' : (r.targetName || '?')}`);
  }
  if (list.length > 3) lines.push(`+${list.length - 3} more reactions`);
  logicState.entries.unshift({ seq: ++logicState.seq, tick: logicState.tick, kind, target: targetName, depth, lines: lines.slice(0, 4) });
  if (logicState.entries.length > 4) logicState.entries.length = 4;
  logicState.lastDepth = depth;
  updateLogicBus();
}
function is0101Day() {
  const d = String((world && world.day) || todayStr() || '');
  return d.slice(-5) === '01-01';
}
function updateLogicBus() {
  const tickEl = $('#logicTick');
  if (tickEl) tickEl.textContent = 'T' + String(logicState.tick).padStart(4, '0');
  const meta = $('#logicMeta');
  if (meta) meta.textContent = `CHAIN D${logicState.lastDepth} · ${logicState.entries.length} RUNS · ${world ? (world.today_signals || 0) : 0} SIG`;
  const trace = $('#logicTrace');
  if (trace) {
    trace.textContent = '';
    if (!logicState.entries.length) {
      const li = document.createElement('li'); li.className = 'logicTrace__empty'; li.textContent = 'NO EVENTS · 刻一条雪律，或用测试脉冲试演。'; trace.appendChild(li);
    } else {
      for (const e of logicState.entries.slice(0, 2)) {
        const li = document.createElement('li');
        const head = document.createElement('div'); head.className = 'logicEntry__head';
        head.textContent = `#${String(e.seq).padStart(3, '0')} ${e.kind} // ${e.target} · D${e.depth}`;
        li.appendChild(head);
        for (const line of e.lines) { const d = document.createElement('div'); d.className = 'logicEntry__line'; d.textContent = line; li.appendChild(d); }
        trace.appendChild(li);
      }
    }
  }
  const cards = $$('.logicCard');
  for (const c of cards) {
    const prog = c.dataset.prog;
    let on = false;
    if (prog === 'lamp') on = true;
    else if (prog === 'letter') { on = !!(letterState.data && letterState.data.active); }
    else if (prog === 'chorus') on = logicState.chorusReady;
    else if (prog === '0101') on = is0101Day();
    c.classList.toggle('is-on', on);
    c.classList.toggle('is-armed', !on);
  }
  const letterCard = $('.logicCard[data-prog="letter"]');
  if (letterCard) letterCard.title = letterState.data && letterState.data.active ? `程序 02：共享雪信 · ${(letterState.data.active.lines || []).length} 句` : '程序 02：共享雪信';
  const chorusCard = $('.logicCard[data-prog="chorus"]');
  if (chorusCard) chorusCard.title = `程序 03：同色灯共振 · ${logicState.chorusCounts ? logicState.chorusCounts.join('/') : '—'}`;
  const dateCard = $('.logicCard[data-prog="0101"]');
  if (dateCard) dateCard.title = is0101Day() ? '程序 04：0101 时钟阵已触发' : '程序 04：0101 时钟阵待命';
  const pulseBtn = $('#logicPulseBtn');
  if (pulseBtn) pulseBtn.disabled = !world || busy;
}
function dispatchReactions(target, reactions) {
  if (!scene || !target) return;
  const waves = new Map();
  for (const r of reactions || []) {
    const d = Math.max(1, Math.min(MAX_CHAIN_DEPTH, Number(r.depth) || 1));
    if (!waves.has(d)) waves.set(d, []);
    waves.get(d).push(r);
  }
  const depths = Array.from(waves.keys()).sort((a, b) => a - b);
  if (!depths.length) { try { scene.triggerEvent(target.lamp_id, []); } catch (e) {} return; }
  try { scene.triggerEvent(target.lamp_id, waves.get(depths[0]), { silent: false }); } catch (e) {}
  for (let i = 1; i < depths.length; i++) {
    const d = depths[i], wave = waves.get(d);
    window.setTimeout(() => { try { scene.triggerEvent(target.lamp_id, wave, { silent: true }); } catch (e) {} }, (d - 1) * 120);
  }
}
function simulatePulse() {
  if (!world) return;
  // Local probe: pick the node that currently produces the longest deterministic chain.
  let target = null, reactions = [], bestScore = -1;
  for (const lamp of world.lamps) {
    const rx = reactionsFor(lamp);
    const depth = rx.reduce((m, r) => Math.max(m, Number(r.depth) || 1), 0);
    const score = depth * 100 + rx.length;
    if (score > bestScore) { bestScore = score; target = lamp; reactions = rx; }
  }
  if (!target) return;
  recordLogic('TEST', target, reactions, '本机试演 · 自动选择最长链 · 不写入公共雪国');
  dispatchReactions(target, reactions);
  pulseProgram('lamp');
  if (audio.on) { try { playSignalSound(target, reactions); } catch (e) {} }
  showToast('测试脉冲：自动选择最长链，只在本机运行。', 2600);
}
function runChorusProgram() {
  if (!world) return;
  const counts = [0, 0, 0];
  for (const l of world.lamps || []) counts[clampHue(l.hue)]++;
  if (!logicState.chorusReady) { logicState.chorusReady = true; logicState.chorusCounts = counts; return; }
  const prev = logicState.chorusCounts || [0, 0, 0];
  let fired = -1;
  for (let i = 0; i < 3; i++) if (counts[i] >= 2 && counts[i] > prev[i]) { fired = i; break; }
  logicState.chorusCounts = counts;
  if (fired < 0) return;
  recordLogic('CHORUS', 'TONE ' + fired, [], `同色共振 · ${counts[fired]} 盏灯 · 程序 03`);
  pulseProgram('chorus');
  try { if (scene) scene.playDirection('pulse'); } catch (e) {}
  if (audio.on) {
    const base = [261.63, 329.63, 392.0][fired];
    chime(base, 0, 2.6, 'sine', 0.035); chime(base * 1.5, 0.14, 2.2, 'triangle', 0.022); chime(base * 2, 0.26, 2.0, 'sine', 0.016);
  }
}
function runDateProgram() {
  if (!world || !is0101Day() || logicState.dateFired) return;
  logicState.dateFired = true;
  recordLogic('0101', 'DATE 01-01', [], '时钟阵触发 · 程序 04');
  pulseProgram('0101');
  try { if (scene) scene.playDirection('gather'); } catch (e) {}
  if (audio.on) { chime(130.81, 0, 4.2, 'sine', 0.04); chime(196, 0.3, 3.4, 'sine', 0.03); }
}
function onLetter(lamp) {
  const msg = String((lamp && lamp.message) || '').trim().slice(0, 40);
  if (!msg) return;
  recordLogic('LETTER', lamp.name || '雪信', [], `读到雪信：「${msg}」`);
  pulseProgram('letter');
  try { if (scene) scene.playDirection('snow'); } catch (e) {}
  if (audio.on) { chime(523.25, 0, 1.6, 'triangle', 0.02); chime(659.25, 0.18, 1.4, 'sine', 0.016); }
}
async function refreshLetters() {
  const L = logicState.letters;
  if (L.loading || backend.mode === 'offline') return;
  L.loading = true;
  try {
    const list = await rpcCall('main_lamps', {});
    const arr = Array.isArray(list) ? list : [];
    const sigs = new Map();
    for (const l of arr) {
      const msg = String(l && l.message || '').trim();
      if (!msg) continue;
      const key = String(l.lamp_id || '') + '|' + msg;
      sigs.set(key, l);
    }
    if (!L.loaded) {
      L.seen = sigs; L.loaded = true; L.ready = true; L.count = sigs.size;
    } else {
      for (const [key, l] of sigs) {
        if (!L.seen.has(key)) { L.seen.set(key, l); L.count = L.seen.size; onLetter(l); }
      }
    }
    updateLogicBus();
  } catch (e) {
    L.ready = false;
    updateLogicBus();
  } finally { L.loading = false; }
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
  recordLogic('SIGNAL', target, reactions);
  dispatchReactions(target, reactions);
  pulseProgram('lamp');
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
  if (!film.active) showToast(text, 5600);
  playSignalSound(target, reactions);
  if (!film.active) flashLawRows(reactions.map(r => r.sourceId));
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
    logicState.tick += 1;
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
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { refreshWorld(); refreshLetters(); refreshEvents(); refreshTraces(); refreshLetter(); } });
  window.setTimeout(refreshLetters, 900);
  window.setInterval(() => { if (!document.hidden) refreshLetters(); }, 7000);
  window.setInterval(() => { if (!document.hidden) refreshEvents(); }, POLL_MS);
  window.setTimeout(refreshTraces, 1200);
  window.setInterval(() => { if (!document.hidden) refreshTraces(); }, 12000);
  window.setTimeout(refreshLetter, 800);
  window.setInterval(() => { if (!document.hidden) refreshLetter(); }, 4000);
  window.setInterval(updateLetterAuto, 60000);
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
  if (scene && typeof scene.setTelemetry === 'function') scene.setTelemetry({ lamps: lamps.length, laws: rulesCount, signals: world.today_signals || 0 });
  setText('#lampName', myLamp ? myLamp.name : '尚未落灯');
  const hint = $('#panelHint');
  if (hint) hint.textContent = myLamp ? '匿名。不用登录。雪国会记得你的灯。' : '点亮第一盏灯，雪国才会记住你。';
  const lightText = $('#lightBtnText');
  if (lightText) lightText.textContent = myLamp ? '点亮我的灯' : '写下这条律 · 点亮我的灯';
  applyRuleUI();
  const sig = JSON.stringify(lamps.map(l => ({ id: l.lamp_id, name: l.name, mine: l.mine, rules: rulesOf(l) })));
  if (sig !== lastLawSig) { lastLawSig = sig; renderLawList(); }
  runChorusProgram();
  runDateProgram();
  updateLogicBus();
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


// ---------------------------------------------------------------- snow scores: studio & interactive film

async function openStudio() {
  const el = $('#scoreStudio');
  if (!el) return;
  el.hidden = false; studio.opened = true;
  if (!studio.loaded && !studio.loading) {
    studio.loading = true;
    let saved = null;
    try { if (backend.mode !== 'offline') saved = await rpcCall('score_mine', {}); } catch (e) { console.warn(e); }
    if (saved && saved.acts && Array.isArray(saved.acts) && saved.acts.length) {
      studio.scoreId = saved.score_id || null;
      studio.title = saved.title || '未命名雪谱';
      studio.acts = normalizeActs(saved.acts);
      studio.edit = 0;
    } else {
      studio.scoreId = null; studio.title = '未命名雪谱'; studio.acts = normalizeActs(DEFAULT_STUDIO_ACTS); studio.edit = 0;
    }
    studio.loaded = true; studio.loading = false;
    if (backend.mode !== 'offline') refreshScoreGallery().catch(() => {});
  }
  renderStudio();
}

function closeStudio() {
  const el = $('#scoreStudio'); if (el) el.hidden = true;
  studio.opened = false;
}

async function refreshScoreGallery() {
  try { const list = await rpcCall('score_list', {}); scoreList = Array.isArray(list) ? list : []; } catch (e) { scoreList = []; }
  renderScoreGallery();
}

function renderStudio() {
  const ti = $('#scoreTitleInput'); if (ti) ti.value = studio.title || '';
  renderStudioActs(); renderStudioEditor(); renderScoreShare(); renderScoreGallery();
}

function renderStudioActs() {
  const el = $('#studioActs'); if (!el) return;
  el.textContent = '';
  studio.acts.forEach((act, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'studioAct' + (studio.edit === i ? ' is-on' : ''); b.dataset.actIndex = String(i);
    const no = document.createElement('span'); no.className = 'studioAct__no'; no.textContent = String(i + 1).padStart(2, '0');
    const wrap = document.createElement('span'); wrap.className = 'studioAct__text';
    const title = document.createElement('b'); title.textContent = act.text || '（无字幕）';
    const meta = document.createElement('small'); meta.textContent = `${cameraLabel(act.camera)} · ${actActionLabel(act.action)} · ${gateLabel(act.gate)}`;
    wrap.append(title, meta); b.append(no, wrap); li.appendChild(b); el.appendChild(li);
  });
}

function renderStudioEditor() {
  const ed = $('#studioActEditor'); if (!ed) return;
  const act = studio.acts[studio.edit];
  if (!act) { ed.style.opacity = '.35'; return; }
  ed.style.opacity = '1';
  const text = $('#actTextInput'); if (text) text.value = act.text || '';
  $$('#actCameraChips .chip').forEach(b => b.classList.toggle('is-on', b.dataset.cam === act.camera));
  $$('#actActionChips .chip').forEach(b => b.classList.toggle('is-on', b.dataset.act === act.action));
  $$('#actGateChips .chip').forEach(b => b.classList.toggle('is-on', b.dataset.gate === act.gate));
  const sel = $('#actDurationSelect');
  if (sel) {
    if (!Array.from(sel.options).some(o => Number(o.value) === act.duration)) { const o = document.createElement('option'); o.value = String(act.duration); o.textContent = String(act.duration); sel.appendChild(o); }
    sel.value = String(act.duration);
    sel.disabled = act.gate === 'signal';
  }
  const dur = $('#actDurWrap'); if (dur) dur.style.opacity = act.gate === 'signal' ? '.38' : '1';
}

function renderScoreShare() {
  const el = $('#scoreShare'); if (!el) return;
  el.textContent = '';
  if (studio.scoreId) {
    const a = document.createElement('a'); a.href = scoreLink(studio.scoreId); a.textContent = '打开这条雪谱的链接'; a.target = '_blank'; a.rel = 'noopener';
    const c = document.createElement('button'); c.type = 'button'; c.className = 'studioShare__copy'; c.textContent = '复制链接';
    c.addEventListener('click', async () => { try { await navigator.clipboard.writeText(scoreLink(studio.scoreId)); showToast('链接已复制。', 2200); } catch (e) { showToast('复制失败，长按链接复制。', 2600); } });
    el.append(document.createTextNode('已发布 · '), a, c);
  } else {
    el.textContent = '保存后会得到可分享的链接；别人点开就能看。';
  }
}

function renderScoreGallery() {
  const el = $('#scoreGalleryList'); if (!el) return;
  el.textContent = '';
  const add = (score) => {
    if (!score) return;
    const li = document.createElement('li');
    const b = document.createElement('button'); b.type = 'button'; b.className = 'studioGallery__item'; b.dataset.scoreId = score.score_id;
    const title = document.createElement('b'); title.textContent = score.title || '未命名雪谱';
    const small = document.createElement('small'); small.textContent = `${score.author || '雪国'} · ${score.act_count || (score.acts ? score.acts.length : 0)} 幕`;
    b.append(title, small); li.appendChild(b); el.appendChild(li);
  };
  add(BUILTIN_SCORE);
  for (const s of scoreList) add(s);
}

async function saveScore() {
  if (studio.loading) return;
  if (!studio.acts.length) { showToast('先加一幕再发布。', 2600); return; }
  const title = Array.from(String(studio.title || '').trim()).slice(0, 30).join('') || '未命名雪谱';
  studio.title = title;
  if (backend.mode === 'offline') { showToast('离线状态只能试演，发布需要连上雪国。', 3200); return; }
  try {
    const res = await rpcCall('score_save', { title, acts: normalizeActs(studio.acts) });
    if (!res || !res.score_id) throw new Error('empty score');
    studio.scoreId = res.score_id; studio.title = res.title || title; studio.acts = normalizeActs(res.acts || studio.acts);
    studio.loaded = true;
    renderStudio(); refreshScoreGallery().catch(() => {});
    showToast('雪谱刻进了雪国 · 已可分享。', 3000);
  } catch (e) {
    console.warn(e);
    showToast('雪谱没有刻上，再试一次。', 3000);
  }
}

function bindScoreAndFilm() {
  $('#scoreStudioOpen').addEventListener('click', openStudio);
  $('#studioClose').addEventListener('click', closeStudio);
  $('#scoreTitleInput').addEventListener('input', (e) => { studio.title = Array.from(String(e.target.value)).slice(0, 30).join(''); });
  $('#scoreAddAct').addEventListener('click', () => {
    if (studio.acts.length >= SCORE_MAX) { showToast('一条雪谱最多六幕。', 2400); return; }
    studio.acts.push(defaultNewAct()); studio.edit = studio.acts.length - 1; renderStudioActs(); renderStudioEditor();
  });
  $('#studioActs').addEventListener('click', (e) => {
    const b = e.target.closest('.studioAct'); if (!b) return;
    studio.edit = Math.max(0, Math.min(studio.acts.length - 1, Number(b.dataset.actIndex) || 0));
    renderStudioActs(); renderStudioEditor();
  });
  $('#actTextInput').addEventListener('input', (e) => {
    const a = studio.acts[studio.edit]; if (!a) return;
    a.text = Array.from(String(e.target.value)).slice(0, 60).join('');
    renderStudioActs();
  });
  $('#actCameraChips').addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return; const a = studio.acts[studio.edit]; if (!a) return;
    a.camera = b.dataset.cam; renderStudioActs(); renderStudioEditor();
  });
  $('#actActionChips').addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return; const a = studio.acts[studio.edit]; if (!a) return;
    a.action = b.dataset.act; renderStudioActs(); renderStudioEditor();
  });
  $('#actGateChips').addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return; const a = studio.acts[studio.edit]; if (!a) return;
    a.gate = b.dataset.gate; renderStudioActs(); renderStudioEditor();
  });
  $('#actDurationSelect').addEventListener('change', (e) => {
    const a = studio.acts[studio.edit]; if (!a) return;
    a.duration = Math.max(2, Math.min(30, Number(e.target.value) || 4)); renderStudioEditor();
  });
  $('#actUp').addEventListener('click', () => {
    const i = studio.edit; if (i <= 0) return;
    [studio.acts[i - 1], studio.acts[i]] = [studio.acts[i], studio.acts[i - 1]]; studio.edit = i - 1; renderStudio();
  });
  $('#actDown').addEventListener('click', () => {
    const i = studio.edit; if (i >= studio.acts.length - 1) return;
    [studio.acts[i + 1], studio.acts[i]] = [studio.acts[i], studio.acts[i + 1]]; studio.edit = i + 1; renderStudio();
  });
  $('#actDelete').addEventListener('click', () => {
    if (!studio.acts.length) return;
    studio.acts.splice(studio.edit, 1); studio.edit = Math.max(0, Math.min(studio.edit, studio.acts.length - 1)); renderStudio();
  });
  $('#scorePlayDraft').addEventListener('click', () => {
    if (!studio.acts.length) { showToast('先加一幕再试演。', 2400); return; }
    startFilm({ title: studio.title || '未命名雪谱', author: myLamp ? myLamp.name : '你', acts: normalizeActs(studio.acts), mine: true });
  });
  $('#scoreSaveBtn').addEventListener('click', saveScore);
  $('#scoreGalleryList').addEventListener('click', async (e) => {
    const b = e.target.closest('.studioGallery__item'); if (!b) return;
    const id = b.dataset.scoreId;
    if (id === 'builtin:first-snow') { startFilm(BUILTIN_SCORE); return; }
    try { const score = await rpcCall('score_get', { score_id: id }); if (score && score.acts && score.acts.length) startFilm(score); else showToast('这条雪谱没有找到。', 2400); }
    catch (err) { console.warn(err); showToast('这条雪谱没有找到。', 2400); }
  });
  $('#filmStartBtn').addEventListener('click', () => { if (film.pending) startFilm(film.pending); });
  $('#filmIntroClose').addEventListener('click', exitFilm);
  $('#playExitBtn').addEventListener('click', exitFilm);
  $('#playReplayBtn').addEventListener('click', () => { if (film.score) startFilm(film.score); });
  $('#playLightBtn').addEventListener('click', filmLightNext);
}

function startFilm(raw, opts = {}) {
  const acts = normalizeActs(raw && raw.acts);
  if (!acts.length) { showToast('这条雪谱还没有幕。', 2600); return; }
  closeStudio();
  const intro = $('#filmIntro'); if (intro) intro.hidden = true;
  film = { active: true, score: raw, acts, index: 0, timer: 0, gate: 'time', ended: false, pending: null };
  const layer = $('#filmLayer'); if (layer) layer.hidden = false;
  app.classList.add('is-playing');
  const title = raw.title || '未命名雪谱';
  const author = raw.author || (myLamp ? myLamp.name : '雪客');
  const pt = $('#playScoreTitle'); if (pt) pt.textContent = `${title} · ${author}`;
  const cap = $('#filmCaption'); if (cap) { cap.classList.remove('is-on'); cap.textContent = ''; }
  ensureAudio();
  scene.setCinematic(true);
  runFilmAct(0);
}

function runFilmAct(i) {
  window.clearTimeout(film.timer); film.timer = 0;
  if (!film.active) return;
  if (i >= film.acts.length) { endFilm(); return; }
  film.index = i;
  const act = film.acts[i]; film.gate = act.gate;
  scene.setCameraPreset(act.camera || 'wide');
  if (act.action && act.action !== 'none') scene.playDirection(act.action);
  const cap = $('#filmCaption');
  if (cap) {
    cap.classList.remove('is-on'); cap.textContent = act.text || '';
    if (act.text) { void cap.offsetWidth; cap.classList.add('is-on'); }
  }
  const prog = $('#playProgress'); if (prog) prog.textContent = `幕 ${i + 1} / ${film.acts.length}`;
  const lightBtn = $('#playLightBtn'); const replay = $('#playReplayBtn'); const exit = $('#playExitBtn');
  if (act.gate === 'signal') {
    if (lightBtn) { lightBtn.hidden = false; lightBtn.disabled = false; lightBtn.textContent = '点亮一盏灯 · 继续'; }
  } else {
    if (lightBtn) lightBtn.hidden = true;
    film.timer = window.setTimeout(() => { if (film.active) runFilmAct(film.index + 1); }, Math.max(2, act.duration || 4) * 1000);
  }
  if (replay) replay.hidden = false;
  if (exit) { exit.hidden = false; exit.textContent = '退出放映'; }
  if (audio.on) chime(261.63, 0, 1.5, 'sine', 0.018);
}

function endFilm() {
  window.clearTimeout(film.timer); film.timer = 0; film.ended = true;
  const cap = $('#filmCaption'); if (cap) { cap.textContent = '谢幕。'; cap.classList.add('is-on'); }
  const prog = $('#playProgress'); if (prog) prog.textContent = '完';
  const lightBtn = $('#playLightBtn'); if (lightBtn) lightBtn.hidden = true;
  scene.setCameraPreset('wide');
}

function exitFilm() {
  window.clearTimeout(film.timer); film.timer = 0;
  film.active = false; film.pending = null; film.ended = false;
  app.classList.remove('is-playing');
  const layer = $('#filmLayer'); if (layer) layer.hidden = true;
  const intro = $('#filmIntro'); if (intro) intro.hidden = true;
  const cap = $('#filmCaption'); if (cap) { cap.classList.remove('is-on'); cap.textContent = ''; }
  if (scene) { scene.setCinematic(false); scene.setCameraPreset('wide'); }
}

function showFilmIntro(score) {
  if (!score || !score.acts || !score.acts.length) return;
  film.pending = score;
  const layer = $('#filmLayer'); if (layer) layer.hidden = false;
  const intro = $('#filmIntro'); if (intro) intro.hidden = false;
  const it = $('#filmIntroTitle'); if (it) it.textContent = score.title || '未命名雪谱';
  const ia = $('#filmIntroAuthor'); if (ia) ia.textContent = score.author || '雪国';
  app.classList.add('is-playing');
  scene.setCinematic(true); scene.setCameraPreset('wide');
}

function maybeOpenSharedScore() {
  let id = '';
  try { id = new URLSearchParams(location.search).get('score') || ''; } catch (e) { /* ignore */ }
  if (!id) return;
  if (id === 'builtin:first-snow') { showFilmIntro(BUILTIN_SCORE); return; }
  (async () => {
    try { const score = await rpcCall('score_get', { score_id: id }); if (score && score.acts && score.acts.length) showFilmIntro(score); else showToast('这条雪谱没有找到。', 2600); }
    catch (e) { console.warn(e); showToast('这条雪谱没有找到。', 2600); }
  })();
}

async function filmLightNext() {
  if (!film.active) return;
  const act = film.acts[film.index];
  if (!act || act.gate !== 'signal' || busy) return;
  const btn = $('#playLightBtn'); if (btn) btn.disabled = true;
  const rules = myRules.length ? myRules.map(r => normalizeRule(r)) : [normalizeRule(DEFAULT_RULE)];
  let ok = false;
  ensureAudio(); setBusy(true);
  try {
    if (backend.mode === 'offline') {
      dirtyRule = false;
      const next = offlineAction('light', rules, hueSel);
      ingestWorld(next, { animate: true });
      ok = true;
    } else {
      const next = await rpcCall('light', { rule: rules, hue: hueSel });
      if (!next || !Array.isArray(next.lamps)) throw new Error('empty world');
      dirtyRule = false;
      ingestWorld(next, { animate: true });
      ok = true;
    }
  } catch (e) {
    console.warn(e); setSync('retry'); showToast('雪国没有听清，再试一次。', 2600);
  } finally {
    setBusy(false);
    if (btn) btn.disabled = false;
  }
  if (ok && film.active && film.acts[film.index] && film.acts[film.index].gate === 'signal') runFilmAct(film.index + 1);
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
  const pulseBtn = $('#logicPulseBtn'); if (pulseBtn) pulseBtn.addEventListener('click', simulatePulse);
  const traceChips = $('#traceChips');
  if (traceChips) traceChips.addEventListener('click', (e) => { const b = e.target.closest('.traceChip'); if (b) likeTrace(Number(b.dataset.traceId) || 0); });
  const logicToggle = $('#logicToggle'), logicBusEl = $('#logicBus');
  if (logicToggle && logicBusEl) logicToggle.addEventListener('click', () => { logicBusEl.hidden = !logicBusEl.hidden; logicToggle.setAttribute('aria-pressed', String(!logicBusEl.hidden)); });
  const progLantern = $('#progLantern'), progLetter = $('#progLetter');
  if (progLantern) progLantern.addEventListener('click', () => applyProgramMode('lantern'));
  if (progLetter) progLetter.addEventListener('click', () => applyProgramMode('letter'));
  const letterSubmit = $('#letterSubmit'); if (letterSubmit) letterSubmit.addEventListener('click', submitLetter);
  const letterSeal = $('#letterSeal'); if (letterSeal) letterSeal.addEventListener('click', sealLetter);
  const letterLinesEl = $('#letterLines');
  if (letterLinesEl) letterLinesEl.addEventListener('click', (e) => { const b = e.target.closest('.letterLine__print'); if (b && !b.disabled) printLetterLine(Number(b.dataset.lineId) || 0); });
  const archiveOpen = $('#letterArchiveOpen'), archiveClose = $('#letterArchiveClose'), archiveBox = $('#letterArchive');
  if (archiveOpen) archiveOpen.addEventListener('click', openLetterArchive);
  if (archiveClose) archiveClose.addEventListener('click', closeLetterArchive);
  if (archiveBox) archiveBox.addEventListener('click', (e) => { if (e.target === archiveBox) closeLetterArchive(); });
  const letterInputEl = $('#letterInput');
  if (letterInputEl) letterInputEl.addEventListener('input', () => {
    const quota = $('#letterQuota');
    if (quota && !letterState.busy) quota.textContent = `每封可写一句 · 还剩 ${Math.max(0, 80 - String(letterInputEl.value || '').length)} 字`;
  });
  bindScoreAndFilm();

  setBusy(false);
  applyRuleUI();
  updateLogicBus();
  applyProgramMode('letter');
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
        initEventStream();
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
    window.setTimeout(maybeOpenSharedScore, 900);
  })();
}

function updateBootState(text) {
  const el = $('#introText');
  if (el) el.textContent = text;
}

if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', startBoot);
else startBoot();
